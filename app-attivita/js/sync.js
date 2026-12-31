/*
 * Aura Tasks — sincronizzazione tra dispositivi (P-002, passo 5b; specifica in docs/sincronizzazione.md): la logica.
 * I dati divisi in record (tipo, id, corpo) e rimessi insieme; la base, cioè l'ultima versione di ogni record avuta dal
 * server o accettata da lui; le modifiche da mandare, ognuna con il suo `op`; l'unione per tipo; il giro intero di una
 * sincronizzazione (run), con le richieste al server date da chi chiama. Niente DOM e niente rete qui: quando parte e
 * che cosa si vede lo decide js/ui-sync.js, le richieste stanno in js/remote.js.
 * Lo stato della sincronizzazione sta in `aura-tasks:sync`, fuori dal backup, come la sessione dell'account.
 */
(function (Aura) {
  'use strict';

  const { utils, storage, steps: ST, note: NT, lists: LS, deadline: DL, checklist: CK, vacation: VC, points: P, rewards: RW, shop: SH } = Aura;

  const KEY = 'aura-tasks:sync';
  const KINDS = ['task', 'list', 'item', 'reward', 'done', 'focus', 'spent', 'shop', 'vacation', 'challenge', 'milestone', 'look', 'legacy'];
  /**
   * - body: byte di un corpo, come sul server; spare: byte da lasciare liberi in un'attività (vedi fits); request: byte
   *   di un invio, sotto i 256 KB del server;
   * - changes: modifiche in un invio, come sul server; rounds: invii con conflitti in una sincronizzazione;
   * - cycles: giri di GET e POST in una sincronizzazione; pages: pagine di un GET (500 record l'una, e un account ne ha
   *   al massimo 20.000).
   */
  const LIMITS = { body: 4096, spare: 40, request: 240 * 1024, changes: 200, rounds: 3, cycles: 3, pages: 60 };
  const RECORD_ID = /^[A-Za-z0-9_.:-]{1,100}$/; // come sul server
  const OP = /^[A-Za-z0-9_-]{8,64}$/;
  // Tipi che non si cancellano mai («Che cosa si sincronizza»): un record che qui manca e che la base ha (dopo un backup
  // importato, per esempio) torna dalla base, e la sua cancellazione non parte. `legacy` tiene sempre il più alto.
  const KEPT = new Set(['focus', 'milestone', 'challenge', 'look', 'legacy']);
  // Campi di un'attività che si uniscono come uno solo, e i campi dell'orario (vedi mergeTask). Il giorno va con `pause`, che
  // dice se lo ha scelto una vacanza (Aura.vacation.settle); di una vacanza vanno insieme il primo giorno e l'ultimo.
  const DONE_GROUP = ['done', 'completedAt', 'pointsAwarded'];
  const TASK_GROUPS = [DONE_GROUP, ['date', 'pause']];
  const VACATION_GROUPS = [['from', 'to']];
  const SCHEDULE = ['date', 'pause', 'time', 'repeat', 'alerts', 'lead', 'seriesId', 'deadline'];

  const encoder = new TextEncoder();
  const isObject = value => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
  const isCount = value => Number.isInteger(value) && value >= 0;
  const count = value => (isCount(value) ? value : 0);
  const number = value => (Number.isFinite(value) ? value : 0);
  const compareText = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
  const bytes = text => encoder.encode(text).length;
  // Gli id dei record arrivano da fuori e quelli dei dati possono essere un testo qualsiasi, anche «__proto__»: le mappe
  // per id si leggono e si scrivono solo come proprietà proprie (come in js/points.js).
  const has = (map, key) => Object.prototype.hasOwnProperty.call(map, key);
  const own = (map, key) => (has(map, key) ? map[key] : undefined);
  const put = (map, key, value) => {
    Object.defineProperty(map, key, { value, enumerable: true, writable: true, configurable: true });
    return map;
  };

  /* ---------- Record ---------- */

  /** JSON con le chiavi in ordine: lo stesso dato dà sempre lo stesso testo, in qualunque ordine abbia le chiavi. */
  function canonical(value) {
    if (Array.isArray(value)) return '[' + value.map(item => (item === undefined ? 'null' : canonical(item))).join(',') + ']';
    if (isObject(value)) {
      return '{' + Object.keys(value).sort().filter(key => value[key] !== undefined)
        .map(key => JSON.stringify(key) + ':' + canonical(value[key])).join(',') + '}';
    }
    return value === undefined ? 'null' : JSON.stringify(value);
  }

  const same = (a, b) => canonical(a) === canonical(b);

  /**
   * L'id di un record: quello del dato, se il server lo accetta; altrimenti «x.» e la sua impronta, e il vero id resta
   * nel corpo. Anche un id che comincia con «x.» diventa un'impronta, così le due specie non si confondono mai.
   */
  function recordId(id) {
    const text = String(id);
    return RECORD_ID.test(text) && !text.startsWith('x.') ? text : 'x.' + utils.fingerprint(text);
  }

  /** L'id del dato di un record: quello del corpo se è suo, altrimenti quello del record; null se non si può sapere. */
  function realId(id, body) {
    if (typeof body.id === 'string' && body.id && recordId(body.id) === id) return body.id;
    return id.startsWith('x.') ? null : id;
  }

  /** 'tipo:id' → { kind, id }. L'id può avere i due punti (`days:2026-11`), il tipo no. */
  function splitKey(key) {
    const at = key.indexOf(':');
    return { kind: key.slice(0, at), id: key.slice(at + 1) };
  }

  /** I dati di prima divisi in record: un mese di giorni o di minuti di focus per record (sotto i 4 KB), più i punti. */
  function legacyRecords(legacy) {
    const records = new Map();
    const month = (prefix, day) => {
      const id = prefix + ':' + day.slice(0, 7);
      if (!records.has(id)) records.set(id, {});
      return records.get(id);
    };
    Object.keys(legacy.days).forEach(day => { month('days', day)[day] = legacy.days[day]; });
    Object.keys(legacy.focus).forEach(day => { month('focus', day)[day] = legacy.focus[day]; });
    if (legacy.points > 0) records.set('points', { points: legacy.points });
    return records;
  }

  /** I record dei dati (specifica, «Che cosa si sincronizza»): Map 'tipo:id' → { kind, id, body }. */
  function toRecords(state) {
    const records = new Map();
    const add = (kind, id, body) => records.set(kind + ':' + id, { kind, id, body });
    const stats = isObject(state.stats) ? state.stats : {};
    state.tasks.forEach(task => add('task', recordId(task.id), task));
    (state.lists || []).forEach(list => add('list', recordId(list.id), list));
    (state.items || []).forEach(item => add('item', recordId(item.id), item));
    (state.rewards || []).forEach(reward => add('reward', recordId(reward.id), reward));
    const done = P.doneOf(stats);
    Object.keys(done).forEach(taskId => {
      const id = recordId(taskId);
      add('done', id, id === taskId ? done[taskId] : { ...done[taskId], id: taskId });
    });
    P.logOf(stats).forEach(entry => add('focus', recordId(entry.id), entry));
    (Array.isArray(stats.spent) ? stats.spent : []).forEach(entry => add('spent', recordId(entry.id), entry));
    (Array.isArray(stats.shop) ? stats.shop : []).forEach(entry => add('shop', recordId(entry.id), entry));
    VC.listOf(stats).forEach(vacation => add('vacation', recordId(vacation.id), vacation));
    const challenges = isObject(stats.challenges) ? stats.challenges : {};
    Object.keys(challenges).forEach(day => add('challenge', day, challenges[day]));
    (Array.isArray(stats.milestones) ? stats.milestones : []).forEach(value => add('milestone', String(value), {}));
    if (isObject(state.look)) add('look', 'look', state.look);
    legacyRecords(P.legacyOf(stats)).forEach((body, id) => add('legacy', id, body));
    return records;
  }

  /** Un record `legacy` dentro i dati di prima in costruzione: i giorni o i minuti del suo mese, o i punti. */
  function addLegacy(legacy, id, body) {
    if (id === 'points') {
      if (isCount(body.points)) legacy.points = body.points;
      return;
    }
    const match = /^(days|focus):(\d{4}-\d{2})$/.exec(id);
    if (!match) return;
    const target = match[1] === 'days' ? legacy.days : legacy.focus;
    Object.keys(body).forEach(day => {
      if (utils.isISODate(day) && day.slice(0, 7) === match[2]) target[day] = body[day];
    });
  }

  /**
   * I dati dai record (come da toRecords). Di `state` restano le cose di ogni dispositivo (versione, campi sconosciuti) e
   * l'ordine delle attività e dei premi che c'erano già; quelli nuovi vanno dopo, per data di creazione. I focus vanno in
   * ordine di giorno, riscatti e acquisti in ordine di istante: così ogni dispositivo scarta lo stesso acquisto doppio
   * (Aura.shop.sanitizeShop).
   * Giorni, minuti, totale e record si ricavano da capo dagli eventi uniti (Aura.points.settle con i numeri a zero), mai
   * dai numeri salvati qui, che conterebbero ancora un completamento tolto su un altro dispositivo.
   */
  function fromRecords(state, records) {
    const found = { task: [], list: [], item: [], reward: [], focus: [], spent: [], shop: [], vacation: [] };
    const done = {};
    const challenges = {};
    const milestones = [];
    const legacy = { ...P.legacyOf(state.stats), days: {}, focus: {}, points: 0 };
    let look = null;
    records.forEach(({ kind, id, body }) => {
      if (!isObject(body)) return;
      if (has(found, kind)) {
        const real = realId(id, body);
        if (real !== null) found[kind].push(body.id === real ? body : { ...body, id: real });
        return;
      }
      if (kind === 'done') {
        const real = realId(id, body);
        if (real === null) return;
        const event = { ...body };
        delete event.id;
        put(done, real, event);
      } else if (kind === 'challenge') {
        if (utils.isISODate(id)) challenges[id] = body;
      } else if (kind === 'milestone') {
        if (/^[1-9]\d{0,8}$/.test(id)) milestones.push(Number(id));
      } else if (kind === 'look') {
        if (id === 'look') look = body;
      } else if (kind === 'legacy') {
        addLegacy(legacy, id, body);
      }
    });

    const inOrder = (previous, tie) => {
      const place = new Map((previous || []).map((item, index) => [item && item.id, index]));
      const rank = item => (place.has(item.id) ? place.get(item.id) : place.size);
      return (a, b) => rank(a) - rank(b) || tie(a, b) || compareText(a.id, b.id);
    };
    const byCreation = (a, b) => number(a.createdAt) - number(b.createdAt);
    const byMoment = (a, b) => number(a.at) - number(b.at) || compareText(a.id, b.id);
    const stats = isObject(state.stats) ? state.stats : {};
    const next = {
      ...stats,
      done,
      focusLog: found.focus.sort((a, b) => compareText(a.day, b.day) || compareText(a.id, b.id)),
      spent: found.spent.sort(byMoment),
      shop: found.shop.sort(byMoment),
      vacations: found.vacation,
      challenges,
      milestones: milestones.sort((a, b) => a - b),
      legacy,
      days: {},
      focus: {},
      totalPoints: 0,
      bestStreak: 0
    };
    return storage.fromData({
      ...state,
      tasks: found.task.sort(inOrder(state.tasks, byCreation)),
      lists: found.list.sort(inOrder(state.lists, byCreation)),
      items: found.item.sort(inOrder(state.items, byCreation)),
      rewards: found.reward.sort(inOrder(state.rewards, byCreation)),
      stats: next,
      look: look || SH.defaultLook()
    });
  }

  /**
   * L'attività ci sta in un record del server (4 KB in byte)? Se no, diff() la lascia solo su questo dispositivo: con
   * l'accesso fatto il foglio lo dice mentre si scrive la nota (P-010). Deve starci anche dopo, con `spare` byte liberi:
   * completandola si aggiungono l'istante e i punti, e la volta dopo di una ripetizione ha un id più lungo e i passi di
   * nuovo da fare. Se no una che ci sta per un pelo smetterebbe di sincronizzarsi proprio quando la si completa.
   */
  function fits(task) {
    return bytes(JSON.stringify(task)) + LIMITS.spare <= LIMITS.body;
  }

  /* ---------- Unione ---------- */

  /**
   * Unione campo per campo con la base (specifica, «Conflitti»): per ogni campo, o gruppo di campi che vanno insieme, se
   * qui è come nella base vale il remoto, altrimenti vale questo, che al server arriva dopo.
   */
  function mergeFields(base, local, remote, groups) {
    const result = {};
    const groupOf = new Map();
    (groups || []).forEach(group => group.forEach(name => groupOf.set(name, group)));
    const handled = new Set();
    new Set([...Object.keys(local), ...Object.keys(remote), ...Object.keys(base)]).forEach(name => {
      if (handled.has(name)) return;
      const group = groupOf.get(name) || [name];
      group.forEach(field => handled.add(field));
      const from = group.some(field => !same(own(local, field), own(base, field))) ? local : remote;
      group.forEach(field => { if (has(from, field)) put(result, field, from[field]); });
    });
    return result;
  }

  /**
   * Un'attività: campo per campo, con completamento, istante e punti come un campo solo. I passi (P-009), se sono cambiati
   * da tutte e due le parti, si uniscono passo per passo (Aura.steps.merge). Poi l'orario (giorno, ora, ripetizione,
   * avvisi, serie): se Aura.storage.sanitizeTask ne cambierebbe un campo (un'ora o una ripetizione senza giorno, 2 o 3
   * avvisi o un anticipo senza ora), vale tutto l'orario di qui, che è sempre valido.
   */
  function mergeTask(base, given, remote) {
    // Il giorno che qui le ha dato la scadenza (Aura.deadline.settle) non conta come una scelta: vale quello scelto altrove
    const local = !own(base, 'date') && own(remote, 'date') && given.date === DL.of(given) ? { ...given, date: remote.date } : given;
    const merged = mergeFields(base, local, remote, TASK_GROUPS);
    if (!same(own(local, 'steps'), own(base, 'steps')) && !same(own(remote, 'steps'), own(base, 'steps'))) {
      merged.steps = ST.merge(own(base, 'steps'), own(local, 'steps'), own(remote, 'steps')); // anche vuoto: tolti a mano
    }
    const clean = storage.sanitizeTask(merged);
    if (clean && SCHEDULE.every(name => same(own(clean, name), own(merged, name)))) return merged;
    SCHEDULE.forEach(name => {
      if (has(local, name)) merged[name] = local[name];
      else delete merged[name];
    });
    return merged;
  }

  /**
   * Le sfide di un giorno: un giorno ha un solo insieme, quello arrivato prima al server (vale il remoto se `at` è
   * diverso); con lo stesso `at` si unisce sfida per sfida, come i campi di un'attività.
   */
  function mergeChallenge(base, local, remote) {
    if (local.at !== remote.at || !Array.isArray(local.items) || !Array.isArray(remote.items)) return remote;
    const common = isObject(base) && base.at === local.at && Array.isArray(base.items) ? base : local;
    const withoutItems = entry => {
      const copy = { ...entry };
      delete copy.items;
      return copy;
    };
    const merged = mergeFields(withoutItems(common), withoutItems(local), withoutItems(remote));
    const items = [];
    for (let i = 0; i < Math.max(local.items.length, remote.items.length); i++) {
      const item = same(local.items[i], common.items[i]) ? remote.items[i] : local.items[i];
      if (item !== undefined) items.push(item);
    }
    merged.items = items;
    return merged;
  }

  /**
   * Una cosa da spuntare (P-016): campo per campo. Tolta da una parte e cambiata dall'altra, resta se è da prendere: una
   * riga in più si spunta, una che manca si dimentica. Spuntata, invece, vince la cancellazione. Vale come tolta anche quella
   * di cui resta il ricordo (`away`). Le volte in cui è stata spuntata valgono tutte, di qui e di là.
   */
  function mergeItem(base, local, remote) {
    const gone = [local, remote].map(item => item === null || own(item, 'away') === true);
    if (gone[0] === gone[1]) return local === null || remote === null ? null : withPast(mergeFields(base || {}, local, remote), local, remote);
    const [left, removed] = gone[0] ? [remote, local] : [local, remote];
    const item = own(left, 'got') === null ? left : removed;
    return item && withPast(item, local, remote);
  }

  /** Una cosa con le altre volte (`past`, passo 16.4) di tutte e due le sue versioni. */
  function withPast(item, ...versions) {
    const past = CK.joinPast(...versions.map(version => version && own(version, 'past')));
    return !past.length || same(past, own(item, 'past')) ? item : { ...item, past };
  }

  /** I dati di prima: per ogni giorno e per ogni numero il più alto dei due (vale anche per i campi di un giorno). */
  function maxLegacy(id, a, b) {
    if (!isObject(a)) return isObject(b) ? b : a;
    if (!isObject(b)) return a;
    if (id === 'points') return { ...b, ...a, points: Math.max(count(a.points), count(b.points)) };
    const result = {};
    const isDays = id.startsWith('days:');
    new Set([...Object.keys(b), ...Object.keys(a)]).forEach(day => {
      const x = own(a, day);
      const y = own(b, day);
      let value;
      if (!isDays) value = Math.max(count(x), count(y));
      else if (!isObject(x)) value = y;
      else if (!isObject(y)) value = x;
      else value = { ...y, ...x, done: Math.max(count(x.done), count(y.done)), points: Math.max(count(x.points), count(y.points)) };
      put(result, day, value);
    });
    return result;
  }

  /**
   * Un record cambiato qui e sul server (specifica, «Conflitti»). `base`, `local` e `remote` sono corpi, oppure null per
   * un record cancellato o che non c'è. Restituisce il corpo da tenere qui, oppure null.
   */
  function merge(kind, id, base, local, remote) {
    if (kind === 'legacy') return maxLegacy(id, local, remote);
    if (same(local, base)) return remote; // qui non è cambiato: vale il remoto, anche una cancellazione
    switch (kind) {
      case 'task':
      case 'list':
      case 'reward':
      case 'look':
      case 'vacation':
        if (local === null || remote === null) return null; // cancellazione contro modifica: vince la cancellazione
        if (kind === 'task') return mergeTask(base || {}, local, remote);
        return mergeFields(base || {}, local, remote, kind === 'vacation' ? VACATION_GROUPS : []);
      case 'item':
        return mergeItem(base, local, remote);
      case 'done':
        return local; // tutto insieme, vince l'ultimo arrivato: questo arriva dopo
      case 'challenge':
        return local === null || remote === null ? remote || local : mergeChallenge(base, local, remote);
      default:
        return remote; // focus, spent, shop, milestone: un id per evento, quindi è lo stesso invio ripetuto
    }
  }

  /**
   * Una cosa scritta sia qui sia altrove, con lo stesso id perché la lista e il nome sono gli stessi: vale quella
   * dell'account, con la nota e il reparto di qui se non ne ha, e con le volte di tutte e due. Se nell'account resta solo il
   * ricordo di una tolta (`away`), qui ne serve ancora: resta quella di qui, nel reparto che si era scelto.
   */
  function adoptItem(local, remote) {
    const back = own(remote, 'away') === true && own(local, 'got') === null;
    const result = { ...(back ? local : remote) };
    ['note', 'aisle'].forEach(field => {
      const value = own(back ? remote : local, field);
      if (!has(result, field) && typeof value === 'string') put(result, field, value);
    });
    return withPast(result, local, remote);
  }

  /**
   * Un record senza base, qui e nell'account (primo accesso, o nato insieme qui e altrove, come la volta dopo di una
   * ripetizione): non si sa chi l'ha cambiato, quindi vale quello dell'account; `legacy` prende il più alto. Un'attività
   * completata qui e da fare nell'account resta completata (completamento, istante e punti di qui): è nata da fare da
   * tutte e due le parti, quindi il completamento è una modifica di qui, e un completamento non si perde. Per lo stesso
   * motivo un passo spuntato qui e da fare nell'account resta spuntato (Aura.steps.adopt, P-009); se l'attività
   * dell'account non ha il campo dei passi, quello della nota (P-010) o quello della lista (P-013), resta quello di qui.
   * Per le cose da spuntare vedi adoptItem().
   */
  function adopt(kind, id, local, remote) {
    if (kind === 'legacy') return maxLegacy(id, local, remote);
    if (kind === 'item' && isObject(local) && isObject(remote)) return adoptItem(local, remote);
    if (kind !== 'task' || !isObject(local) || !isObject(remote)) return remote;
    let result = remote;
    if (local.done === true && remote.done !== true) {
      result = { ...remote };
      DONE_GROUP.forEach(field => {
        if (has(local, field)) put(result, field, local[field]);
        else delete result[field];
      });
    }
    if (Array.isArray(own(remote, 'steps'))) {
      const steps = ST.adopt(own(local, 'steps'), own(remote, 'steps'));
      if (!same(steps, ST.sanitize(own(remote, 'steps')))) {
        if (result === remote) result = { ...remote };
        result.steps = steps;
      }
    } else if (Array.isArray(own(local, 'steps'))) {
      // L'account non ha il campo dei passi: non li ha mai avuti, o li ha persi una versione di prima (P-009 v3). Restano
      // quelli di qui: un campo che manca non dice niente, i passi tolti a mano lasciano il campo vuoto.
      result = { ...result, steps: ST.sanitize(own(local, 'steps')) };
    }
    if (typeof own(remote, 'note') !== 'string' && typeof own(local, 'note') === 'string') {
      result = { ...result, note: NT.clean(own(local, 'note')) }; // la nota: come i passi, un campo che manca non dice niente
    }
    if (LS.cleanField(own(remote, 'list')) === undefined && LS.cleanField(own(local, 'list')) !== undefined) {
      result = { ...result, list: local.list }; // la lista: lo stesso; null, tolta a mano, invece dice qualcosa
    }
    return result;
  }

  /**
   * Questo dispositivo sa leggere il corpo? Un record che qui non si legge (scritto da una versione più nuova dell'app,
   * o rovinato) sparisce dai dati di qui, ma la sua cancellazione non parte: sugli altri dispositivi resta.
   */
  function readable(kind, id, body) {
    if (!isObject(body) || realId(id, body) === null) return false;
    switch (kind) {
      case 'task': return storage.sanitizeTask(body) !== null;
      case 'list': return LS.sanitizeList(body) !== null;
      case 'item': return CK.sanitizeItem(body) !== null;
      case 'reward': return RW.sanitizeReward(body) !== null;
      case 'done': return utils.isISODate(body.day) && isCount(body.points);
      case 'spent': return RW.sanitizeSpent([body]).length === 1;
      case 'shop': return SH.sanitizeShop([body]).length === 1;
      case 'vacation': return VC.sanitizeVacation(body) !== null;
      default: return true;
    }
  }

  /**
   * I record che non si cancellano mai (KEPT): quelli che qui mancano tornano dalla base, e `legacy` tiene il più alto
   * tra qui e la base. Cambia `records`; restituisce true se cambia qualcosa.
   */
  function restoreKept(records, base) {
    let changed = false;
    Object.keys(base).forEach(key => {
      const entry = base[key];
      const { kind, id } = splitKey(key);
      if (entry.body === null || !KEPT.has(kind)) return;
      const record = records.get(key);
      const body = !record ? entry.body : kind === 'legacy' ? maxLegacy(id, record.body, entry.body) : record.body;
      if (record && same(body, record.body)) return;
      records.set(key, { kind, id, body });
      changed = true;
    });
    return changed;
  }

  /* ---------- Modifiche da mandare ---------- */

  /** L'`op` di una modifica: l'impronta di tipo, id, baseRev e corpo. La stessa modifica ha sempre lo stesso `op`. */
  function opOf(change) {
    const text = [change.kind, change.id, change.baseRev, change.deleted ? '-' : canonical(change.body)].join('\n');
    return 'o' + utils.fingerprint(text);
  }

  /**
   * Le modifiche da mandare (specifica, «Versioni»): i record diversi dalla loro base, nuovi, cambiati o cancellati, ognuno
   * con `baseRev` e `op`. `base` è { 'tipo:id': { rev, body } }, con body null per una cancellazione. Un corpo oltre i 4 KB
   * del server resta solo qui (`skipped`): mandarlo fermerebbe tutto l'invio. `legacy` non scende mai sotto la base.
   * Un'attività e il suo completamento partono insieme: se uno dei due resta qui perché troppo grande, resta qui anche la
   * modifica dell'altro, tranne la cancellazione dell'attività. Da solo il completamento, sugli altri dispositivi dove
   * l'attività è ancora da fare, sparirebbe (Aura.points.settle) e la sua cancellazione tornerebbe qui; da sola l'attività
   * completata riceverebbe lì un completamento nuovo, che poi prenderebbe il posto di quello di qui.
   */
  function diff(records, base) {
    const changes = [];
    const big = new Set();
    const add = (kind, id, entry, body) => {
      const change = { kind, id, baseRev: entry ? entry.rev : 0 };
      if (body === null) change.deleted = true;
      else if (bytes(JSON.stringify(body)) > LIMITS.body) {
        big.add(kind + ':' + id);
        return;
      } else change.body = body;
      change.op = opOf(change);
      changes.push(change);
    };
    records.forEach((record, key) => {
      const entry = own(base, key);
      const body = record.kind === 'legacy' && entry && entry.body ? maxLegacy(record.id, record.body, entry.body) : record.body;
      if (entry && entry.body !== null && same(body, entry.body)) return;
      add(record.kind, record.id, entry, body);
    });
    Object.keys(base).forEach(key => {
      const entry = base[key];
      if (entry.body === null || records.has(key)) return;
      const { kind, id } = splitKey(key);
      if (KEPT.has(kind) || !readable(kind, id, entry.body)) return;
      add(kind, id, entry, null);
    });
    const held = change => (change.kind === 'done' && big.has('task:' + change.id))
      || (change.kind === 'task' && !change.deleted && big.has('done:' + change.id));
    return { changes: changes.filter(change => !held(change)), skipped: big.size };
  }

  /** Le modifiche divise in invii: al massimo 200 l'uno e sotto i 256 KB del server. */
  function chunks(changes) {
    const list = [];
    let current = [];
    let size = 0;
    changes.forEach(change => {
      const length = bytes(JSON.stringify(change)) + 1;
      if (current.length && (current.length >= LIMITS.changes || size + length > LIMITS.request)) {
        list.push(current);
        current = [];
        size = 0;
      }
      current.push(change);
      size += length;
    });
    if (current.length) list.push(current);
    return list;
  }

  /* ---------- Su questo dispositivo ---------- */

  /** Lo stato di partenza: nessun account, nessuna base. `lastAt` è l'ultima sincronizzazione finita (0 = mai). */
  function emptySync() {
    return { tag: '', since: 0, base: {}, pending: [], lastAt: 0 };
  }

  /** Una modifica salvata in `pending`, fatta come il server la vuole. */
  function validChange(change) {
    if (!isObject(change) || typeof change.op !== 'string' || !OP.test(change.op) || !KINDS.includes(change.kind) ||
      typeof change.id !== 'string' || !RECORD_ID.test(change.id) || !Number.isSafeInteger(change.baseRev) || change.baseRev < 0) {
      return false;
    }
    return change.deleted === true ? !has(change, 'body') : change.deleted === undefined && isObject(change.body);
  }

  /** Lo stato letto da `aura-tasks:sync`, ripulito. Senza segno dell'account non c'è base, né modifiche in sospeso. */
  function normalize(raw) {
    const sync = emptySync();
    if (!isObject(raw)) return sync;
    sync.lastAt = Number.isFinite(raw.lastAt) && raw.lastAt > 0 ? raw.lastAt : 0;
    if (typeof raw.tag !== 'string' || !raw.tag) return sync;
    sync.tag = raw.tag;
    sync.since = Number.isSafeInteger(raw.since) && raw.since > 0 ? raw.since : 0;
    if (isObject(raw.base)) {
      Object.keys(raw.base).forEach(key => {
        const entry = raw.base[key];
        const { kind, id } = splitKey(key);
        if (!KINDS.includes(kind) || !RECORD_ID.test(id) || !isObject(entry) || !Number.isSafeInteger(entry.rev) || entry.rev < 1) return;
        if (entry.body === null || isObject(entry.body)) put(sync.base, key, { rev: entry.rev, body: entry.body });
      });
    }
    const keys = new Set();
    sync.pending = (Array.isArray(raw.pending) ? raw.pending : []).filter(change => {
      if (!validChange(change) || keys.has(change.kind + ':' + change.id)) return false;
      keys.add(change.kind + ':' + change.id);
      return true;
    });
    return sync;
  }

  function load(area) {
    try {
      return normalize(JSON.parse((area || window.localStorage).getItem(KEY)));
    } catch (err) {
      return emptySync();
    }
  }

  /** Salva lo stato; false se non riesce (memoria piena o disattivata). */
  function save(sync, area) {
    try {
      (area || window.localStorage).setItem(KEY, JSON.stringify(sync));
      return true;
    } catch (err) {
      return false;
    }
  }

  function clear(area) {
    try {
      (area || window.localStorage).removeItem(KEY);
    } catch (err) {
      // Niente da togliere.
    }
  }

  /* ---------- Una sincronizzazione ---------- */

  /**
   * Perché una sincronizzazione si ferma: `status` per js/ui-sync.js ('offline', 'signedOut', 'notReady', 'full',
   * 'limited', 'busy', 'odd', 'storage', 'otherAccount') e il testo del server, se c'è.
   */
  class Stop extends Error {
    constructor(status, text) {
      super(status);
      this.status = status;
      this.text = text || '';
    }
  }

  /** Una risposta che non va: perché. Senza risposta (rete) lo stato HTTP è 0. */
  function stopFor(result) {
    const status = result && Number.isInteger(result.status) ? result.status : 0;
    const data = result ? result.data : null;
    const text = isObject(data) && typeof data.error === 'string' ? data.error.trim() : '';
    const reasons = { 0: 'offline', 401: 'signedOut', 404: 'notReady', 413: 'full', 429: 'limited', 503: 'busy' };
    return new Stop(has(reasons, status) ? reasons[status] : 'odd', text);
  }

  /** Un record di una risposta del server, ripulito; null se non è fatto bene. */
  function readEntry(item) {
    if (!isObject(item) || !KINDS.includes(item.kind) || typeof item.id !== 'string' || !RECORD_ID.test(item.id) ||
      !Number.isSafeInteger(item.rev) || item.rev < 1) return null;
    const deleted = item.deleted === true;
    if (!deleted && !isObject(item.body)) return null;
    return { kind: item.kind, id: item.id, rev: item.rev, deleted, body: deleted ? null : item.body };
  }

  /** Una pagina di GET /api/sync, ripulita; null se non è fatta bene. */
  function readPage(data) {
    if (!isObject(data) || typeof data.tag !== 'string' || !data.tag || !Number.isSafeInteger(data.seq) || data.seq < 0 ||
      typeof data.more !== 'boolean' || !Array.isArray(data.changes)) return null;
    const changes = data.changes.map(readEntry);
    if (changes.some(entry => entry === null)) return null;
    return { tag: data.tag, seq: data.seq, full: data.full === true, more: data.more, changes };
  }

  /** La risposta di POST /api/sync per l'invio `chunk`, ripulita; null se non è fatta bene. */
  function readResults(data, chunk) {
    if (!isObject(data) || !Number.isSafeInteger(data.seq) || !Array.isArray(data.results) || data.results.length !== chunk.length) {
      return null;
    }
    const results = [];
    for (let i = 0; i < chunk.length; i++) {
      const item = data.results[i];
      if (!isObject(item) || item.kind !== chunk[i].kind || item.id !== chunk[i].id || !Number.isSafeInteger(item.rev)) return null;
      if (item.status === 'ok' && item.rev >= 1) {
        results.push({ status: 'ok', rev: item.rev });
        continue;
      }
      if (item.status !== 'conflict') return null;
      const current = item.current === null || item.current === undefined ? null : readEntry({ ...item.current, kind: item.kind, id: item.id });
      if (current === null && item.current !== null && item.current !== undefined) return null;
      results.push({ status: 'conflict', current });
    }
    return { seq: data.seq, results };
  }

  function keep(ctx, sync) {
    if (!ctx.saveSync(sync)) throw new Stop('storage');
  }

  async function getPage(ctx, since) {
    const result = await ctx.get(since);
    if (!result || !result.ok) throw stopFor(result);
    const page = readPage(result.data);
    if (!page) throw new Stop('odd');
    return page;
  }

  /**
   * Manda `changes`, un invio alla volta. Un «fatto» diventa la base (mai più vecchia di quella che c'è); un conflitto
   * mette in `conflicts` il record di adesso del server (rev 0 e cancellato se il server non l'ha). Dopo ogni invio le
   * modifiche con la risposta escono da `pending` e lo stato si salva. `track` raccoglie il seq del server e le rev date
   * a questo dispositivo.
   */
  async function send(ctx, sync, changes, conflicts, track) {
    for (const chunk of chunks(changes)) {
      const result = await ctx.post(chunk);
      if (!result || !result.ok) throw stopFor(result);
      const answer = readResults(result.data, chunk);
      if (!answer) throw new Stop('odd');
      track.seq = Math.max(track.seq, answer.seq);
      answer.results.forEach((outcome, i) => {
        const change = chunk[i];
        const key = change.kind + ':' + change.id;
        if (outcome.status === 'ok') {
          track.ours.add(outcome.rev);
          const entry = own(sync.base, key);
          if (!entry || outcome.rev >= entry.rev) put(sync.base, key, { rev: outcome.rev, body: change.deleted ? null : change.body });
          return;
        }
        // Un record compare una volta sola nelle modifiche di un invio (diff e normalize non ne fanno due)
        conflicts.set(key, outcome.current || { kind: change.kind, id: change.id, rev: 0, deleted: true, body: null });
      });
      sync.pending = sync.pending.filter(change => !chunk.includes(change));
      keep(ctx, sync);
    }
  }

  /**
   * Unisce ai dati di adesso i record arrivati dal server (`remote`: 'tipo:id' → { kind, id, rev, deleted, body }; rev 0
   * vuol dire che il server non l'ha più) e li fa diventare la base. Un record con una rev non più nuova della base c'è
   * già. Poi i dati si salvano (ctx.setState), e solo dopo lo stato della sincronizzazione: se l'app si chiude in mezzo, la
   * prossima volta si rimanda quello che qui è diverso dalla base vecchia, e l'unione lo rimette a posto.
   * Al primo accesso (`first`) conta le attività di qui e dell'account, per l'avviso «Dati uniti».
   */
  function absorb(ctx, sync, remote, first, outcome) {
    const state = ctx.getState();
    const records = toRecords(state);
    if (first) {
      let here = 0;
      let account = 0;
      records.forEach((record, key) => { if (record.kind === 'task' && !remote.has(key)) here++; });
      remote.forEach(entry => { if (entry.kind === 'task' && !entry.deleted) account++; });
      if (here) outcome.joined = { here, account };
    }
    let changed = false;
    remote.forEach((entry, key) => {
      const base = own(sync.base, key);
      if (entry.rev > 0 && base && entry.rev <= base.rev) return;
      const record = records.get(key);
      const local = record ? record.body : null;
      const body = first || !base
        ? adopt(entry.kind, entry.id, local, entry.body)
        : merge(entry.kind, entry.id, base.body, local, entry.body);
      if (body === null) records.delete(key);
      else records.set(key, { kind: entry.kind, id: entry.id, body });
      if (entry.rev > 0) put(sync.base, key, { rev: entry.rev, body: entry.body });
      else delete sync.base[key];
      changed = true;
    });
    if (restoreKept(records, sync.base)) changed = true;
    if (changed) {
      const next = fromRecords(state, records);
      if (storage.serialize(next) !== storage.serialize(state) && !ctx.setState(next)) throw new Stop('storage');
    }
    keep(ctx, sync);
  }

  /** Manda le modifiche di qui; con i conflitti unisce e rimanda, al massimo LIMITS.rounds volte. */
  async function sendLocal(ctx, sync, outcome, track) {
    for (let round = 0; round < LIMITS.rounds; round++) {
      const { changes, skipped } = diff(toRecords(ctx.getState()), sync.base);
      outcome.skipped = skipped;
      if (!changes.length) return;
      sync.pending = changes;
      keep(ctx, sync);
      const conflicts = new Map();
      await send(ctx, sync, changes, conflicts, track);
      if (!conflicts.size) return;
      absorb(ctx, sync, conflicts, false, outcome);
    }
  }

  /**
   * Un giro: la prima pagina (che dice di quale account è il server), le modifiche rimaste senza risposta, le altre
   * pagine, l'unione, l'invio di quello che è cambiato qui. Restituisce true se intanto un altro dispositivo ha scritto
   * qualcosa che qui non c'è ancora (serve un altro giro).
   */
  async function cycle(ctx, sync, outcome) {
    let from = sync.since;
    let page = await getPage(ctx, from);
    if (sync.tag && page.tag !== sync.tag) {
      // Un altro account. Con una base (i dati di qui sono già andati a quell'account) decide l'utente.
      if (Object.keys(sync.base).length) throw new Stop('otherAccount');
      Object.assign(sync, emptySync(), { lastAt: sync.lastAt });
    }
    const first = !sync.tag;
    const remote = new Map();
    const track = { seq: page.seq, ours: new Set() };
    if (first) {
      sync.tag = page.tag;
      sync.since = 0;
    } else if (sync.pending.length) {
      // Prima le modifiche mandate senza risposta, uguali (stesso `op`): così si sa che cosa il server ha già.
      await send(ctx, sync, sync.pending, remote, track);
      sync.pending = [];
      keep(ctx, sync);
    }
    if (first ? from > 0 : page.full && from > 0) {
      // Da capo: il primo accesso, o un dispositivo fermo da più di 180 giorni (cancellazioni già tolte dal server).
      from = 0;
      page = await getPage(ctx, 0);
    }
    const seen = new Set();
    let since = from;
    for (let pages = 1; ; pages++) {
      page.changes.forEach(entry => {
        const key = entry.kind + ':' + entry.id;
        seen.add(key);
        const before = remote.get(key);
        if (!before || before.rev <= entry.rev) remote.set(key, entry);
        since = Math.max(since, entry.rev);
      });
      track.seq = Math.max(track.seq, page.seq);
      if (!page.more) {
        since = Math.max(since, page.seq); // l'ultima pagina ha tutti i record fino al seq che dice
        break;
      }
      if (pages >= LIMITS.pages) throw new Stop('odd');
      page = await getPage(ctx, since);
    }
    if (from === 0) {
      // Tutto da capo: un record della base che il server non ha più (e che c'era quando ha risposto) è stato cancellato,
      // e la pulizia ha tolto la sua cancellazione.
      Object.keys(sync.base).forEach(key => {
        if (seen.has(key) || remote.has(key) || sync.base[key].rev > page.seq) return;
        remote.set(key, { ...splitKey(key), rev: 0, deleted: true, body: null });
      });
    }
    sync.since = since;
    absorb(ctx, sync, remote, first, outcome);
    await sendLocal(ctx, sync, outcome, track);
    // Le rev date a questo dispositivo, una dopo l'altra, non serve scaricarle: sono le modifiche di qui.
    while (track.ours.has(sync.since + 1)) sync.since++;
    keep(ctx, sync);
    return sync.since < track.seq;
  }

  /**
   * Una sincronizzazione intera (specifica, «Quando parte»). `ctx`:
   * - get(since) e post(changes): le richieste, che restituiscono { ok, status, data } come Aura.remote (status 0 senza
   *   rete) e non lanciano;
   * - getState() e setState(next): i dati di adesso, e quelli nuovi da salvare e ridisegnare (true se salvati);
   * - loadSync() e saveSync(sync): lo stato della sincronizzazione (saveSync restituisce false se non riesce);
   * - now(): l'istante.
   * `join`: l'utente ha scelto «Unisci» per un account diverso da quello della base, che si dimentica.
   * Restituisce { status, text, joined, skipped, at }: status 'ok' oppure il motivo dello stop (vedi Stop); `joined`
   * ({ here, account }) dopo un primo accesso con attività qui; `skipped` i record troppo grandi rimasti qui.
   */
  async function run(ctx, { join = false } = {}) {
    const sync = join ? { ...emptySync(), lastAt: normalize(ctx.loadSync()).lastAt } : normalize(ctx.loadSync());
    const outcome = { status: 'ok', text: '', joined: null, skipped: 0 };
    try {
      for (let i = 0; i < LIMITS.cycles; i++) {
        if (!await cycle(ctx, sync, outcome)) break;
      }
      sync.lastAt = ctx.now();
      keep(ctx, sync);
      return { ...outcome, at: sync.lastAt };
    } catch (err) {
      if (!(err instanceof Stop)) throw err;
      return { ...outcome, status: err.status, text: err.text, at: 0 };
    }
  }

  Aura.sync = {
    KEY,
    KINDS,
    LIMITS,
    fits,
    canonical,
    recordId,
    toRecords,
    fromRecords,
    merge,
    adopt,
    restoreKept,
    diff,
    opOf,
    emptySync,
    normalize,
    load,
    save,
    clear,
    run
  };
})(window.Aura = window.Aura || {});
