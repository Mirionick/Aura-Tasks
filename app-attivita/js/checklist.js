/*
 * Aura Tasks — le liste da spuntare (P-016, passo 16.1; specifica in docs/da-spuntare.md): la spesa, la valigia, i libri da
 * leggere. Una lista di solo nomi, che si scrivono in un attimo e si spuntano con un tocco. Le sue cose stanno in
 * state.items e non tra le attività: così quello che conta, propone o premia le attività non le vede.
 * Una cosa è { id, list, title, got, createdAt }: `got` è quando è stata spuntata, null se è da prendere. In più, se servono,
 * `note`; `was`, quello che aveva l'attività da cui viene (durata, energia…), per tornare com'era; `aisle`, il reparto scelto
 * a mano (passo 16.2, js/aisles.js); `past`, quando è stata spuntata le altre volte, e `usual`, falso se non va proposta tra
 * le solite (passo 16.4, js/usual.js); `away`, vero in una cosa tolta di cui resta solo il ricordo: non si vede.
 * Solo funzioni pure: niente DOM, niente localStorage. L'interfaccia sta in js/ui-checklist.js.
 */
(function (Aura) {
  'use strict';

  const { utils, repeat: RP, steps: ST, note: NT, lists: LS, deadline: DL, tasks: T } = Aura;

  /**
   * - titleMax: caratteri di un nome, come il titolo di un'attività;
   * - perList: cose in una lista, contando le spuntate; oltre, le spuntate da più tempo lasciano il posto a quelle nuove;
   * - preview: quanti nomi si leggono nella riga di «Tutte».
   */
  const LIMITS = { titleMax: T.LIMITS.titleMax, perList: 300, preview: 8 };

  // Delle volte in cui una cosa è stata spuntata restano le ultime `max`. Due a meno di mezza giornata sono una sola
  const PAST = { max: 6, same: 12 * 60 * 60 * 1000 };

  const isObject = value => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
  const isId = value => typeof value === 'string' && LS.cleanField(value) !== undefined;

  const { isTick } = LS;
  const AISLE_MAX = 20; // caratteri della chiave di un reparto

  /* ---------- I nomi ---------- */

  /** Un nome ripulito: su una riga, senza spazi ai lati, al massimo 120 caratteri e mai mezza emoji. */
  function cleanTitle(value) {
    const text = String(value == null ? '' : value).replace(/\s+/g, ' ').trim().slice(0, LIMITS.titleMax);
    return (/[\uD800-\uDBFF]$/.test(text) ? text.slice(0, -1) : text).trim();
  }

  // «(6)» in fondo è una quantità come «x6»; il resto della punteggiatura non conta
  const fold = text => text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[’`]/g, '\'').replace(/\((\d+)\)\s*$/, 'x$1').replace(/[^\p{L}\p{N}'%+,.]+/gu, ' ').trim();

  // Le quantità, sul testo già piegato da fold(): quante («6», «1,5», «mezzo») e in che cosa si contano («kg», «bottiglie»)
  const NUMBER = '(?:\\d+(?:[.,]\\d+)?|un|uno|una|due|tre|quattro|cinque|sei|sette|otto|nove|dieci|dodici|mezzo|mezza)';
  const UNIT = '(?:kg|hg|g|gr|grammi|grammo|chili|chilo|etti|etto|l|lt|litri|litro|dl|cl|ml|pz|pezzi|pezzo|confezioni|confezione|conf|' +
    'pacchi|pacco|pacchetti|pacchetto|bottiglie|bottiglia|lattine|lattina|scatole|scatola|scatolette|scatoletta|buste|busta|' +
    'vasetti|vasetto|barattoli|barattolo|rotoli|rotolo|fette|fetta|mazzi|mazzo|sacchetti|sacchetto|cespi|cespo|casse|cassa|' +
    'paia|paio|dozzina|dozzine)';
  const MEASURE = '(?:\\d+(?:[.,]\\d+)? ?' + UNIT + '|' + NUMBER + ' ' + UNIT + ')(?: e mezzo| e mezza)?';
  const TIMES = '(?:x ?\\d+|\\d+ ?x)';
  // Davanti: «6 uova», «due bottiglie di vino», «mezzo chilo di pane», «un'insalata»
  const BEFORE = new RegExp('^(?:(?:' + MEASURE + '|' + NUMBER + ')(?: di | d\'| )|un\')');
  // In fondo: «mele 1 kg», «latte x2», «latte 2x», «uova (6)». Un numero da solo no: «Toy Story 2» e «Toy Story 3» sono due film
  const AFTER = new RegExp(',? (?:' + TIMES + '|' + MEASURE + ')$');
  const ONLY_AMOUNT = new RegExp('^(?:' + TIMES + '|' + MEASURE + '|' + NUMBER + ')$');
  const ARTICLE = /^(?:(?:il|lo|la|i|gli|le|del|dello|della|dei|degli|delle|qualche|un po'? di) |(?:l|dell)')/;
  const EDGE = /^[,. ]+|[,. ]+$/g;

  /**
   * Il nome per il confronto, senza maiuscole, accenti, articoli e quantità: «6 uova», «Uova» e «uova (12)» sono la stessa
   * cosa. Di un nome che è solo una quantità («2 kg») resta tutto.
   */
  function keyOf(title) {
    const text = fold(cleanTitle(title)).replace(EDGE, '');
    if (ONLY_AMOUNT.test(text)) return text;
    const key = text.replace(ARTICLE, '').replace(BEFORE, '').replace(AFTER, '').replace(EDGE, '');
    return key || text || cleanTitle(title);
  }

  /** Nel nome c'è una quantità: «6 uova», «mele 1 kg». */
  function hasAmount(title) {
    const text = fold(cleanTitle(title)).replace(EDGE, '');
    return !ONLY_AMOUNT.test(text) && (BEFORE.test(text) || AFTER.test(text));
  }

  /** «latte» → «Latte»; «iPhone» e «6 uova» restano come sono scritti. */
  function tidyCase(title) {
    const word = title.split(' ')[0];
    return word === word.toLowerCase() ? title.charAt(0).toUpperCase() + title.slice(1) : title;
  }

  // Il segno davanti a una riga incollata: «- », «• », «☐ », «[x] », «1. », «2) »
  const BULLET = /^\s*(?:[-–—*•·▪◦‣☐☑☒✓✔✅]\s*|(?:\[[ xX]?\]|\d{1,3}[.)])\s+)+/;
  const DONE_HEAD = /(?:^|[\s,])gi[aà] (?:fatt|spuntat)[aeio]\s*[:：]$/i; // sopra quelle già spuntate, in un testo di «Invia»

  const nameOf = text => tidyCase(cleanTitle(text.replace(BULLET, '').replace(/[\s.,;:]+$/, '')));

  const isDigit = char => char >= '0' && char <= '9';

  /** Una riga divisa dove c'è una virgola o un punto e virgola; quella di «1,5 l» sta in mezzo a due cifre, e resta. */
  function cut(line) {
    const parts = [''];
    Array.from(line).forEach((char, i, all) => {
      const comma = char === ',' && !(i > 0 && isDigit(all[i - 1]) && i + 1 < all.length && isDigit(all[i + 1]));
      if (char === ';' || comma) parts.push('');
      else parts[parts.length - 1] += char;
    });
    return parts.map(part => part.trim()).filter(Boolean);
  }

  /** Un pezzo che è solo una quantità è del nome prima: «mele, 1 kg». */
  const joinAmounts = parts => parts.reduce((list, part) => {
    if (list.length && ONLY_AMOUNT.test(fold(part))) list[list.length - 1] += ', ' + part;
    else list.push(part);
    return list;
  }, []);

  /** I pezzi di una riga. Se c'è almeno una divisione, anche « e » nell'ultimo: «latte, pane e uova». */
  function pieces(line) {
    const parts = cut(line);
    return joinAmounts(parts.length < 2 ? parts : parts.slice(0, -1).concat(parts[parts.length - 1].split(/\s+ed?\s+(?!mezz[oa]\b)/i)));
  }

  /**
   * Quello che è scritto nel campo, o incollato, in nomi. Su una riga li dividono le virgole. Su più righe ogni riga è una
   * cosa, tranne quelle con due virgole o più («latte, pane, uova»); una riga che finisce con i due punti («Spesa:») è un
   * titolo, e quelle sotto «Già fatte:» restano fuori.
   */
  function split(text) {
    const lines = String(text == null ? '' : text).split(/[\r\n\u2028\u2029]+/).filter(line => line.trim());
    if (lines.length < 2) return pieces(lines[0] || '').map(nameOf).filter(Boolean);
    const names = [];
    let skip = false;
    lines.forEach(line => {
      const bare = line.replace(BULLET, '').trim();
      if (/[:：]$/.test(bare)) {
        skip = DONE_HEAD.test(bare);
        return;
      }
      if (skip) return;
      const parts = pieces(bare);
      (parts.length > 2 ? parts : [bare]).forEach(part => names.push(nameOf(part)));
    });
    return names.filter(Boolean);
  }

  // Le liste che di solito si spuntano, dal nome: «Spesa», «Da comprare», «Valigia per il mare»
  const SHOPPING = /(^|[ '])(spesa|supermercato|comprare|acquisti)( |$)/;
  const LUGGAGE = /(^|[ '])(valigi[ae]|bagaglio?|zaino)( |$)/;
  const MARKET = /(^|[ '])(spesa|supermercato)( |$)/; // e quelle che si fanno al supermercato
  const named = (pattern, name) => pattern.test(fold(LS.cleanName(name)));
  const looksShopping = name => named(SHOPPING, name);
  const looksTick = name => looksShopping(name) || named(LUGGAGE, name);
  const looksMarket = name => named(MARKET, name);

  /** La lista si vede in ordine di reparto (passo 16.2): se nessuno ha scelto (`aisles`), lo dice il nome. */
  const byAisle = list => isTick(list) && (typeof list.aisles === 'boolean' ? list.aisles : looksMarket(list.name));

  /* ---------- Le altre volte (passo 16.4) ---------- */

  /** Le volte di uno o più elenchi, dalla più vecchia: quelle vicine sono una sola, e restano le ultime. */
  function joinPast(...lists) {
    return [].concat(...lists.filter(Array.isArray)).filter(Number.isFinite).sort((a, b) => a - b)
      .reduce((times, time) => (times.length && time - times[times.length - 1] < PAST.same ? times : times.concat(time)), []).slice(-PAST.max);
  }

  /** Quando una cosa è stata spuntata: le altre volte e, se lo è adesso, questa. */
  const timesOf = item => (item.got === null || item.away ? joinPast(item.past) : joinPast(item.past, [item.got]));

  /** I campi di una cosa spuntata che torna da prendere, o se ne va: si ricorda anche di questa volta. */
  function withTimes(item) {
    const past = timesOf(item);
    return past.length ? { ...item, past } : item;
  }

  /* ---------- Pulizia dei dati letti ---------- */

  /**
   * Una cosa letta dall'archivio, da un backup o da un altro dispositivo, ripulita; null senza un nome, un id o una lista.
   * I campi sconosciuti vengono conservati. La lista può non esserci: può ancora arrivare da un altro dispositivo.
   */
  function sanitizeItem(raw) {
    if (!isObject(raw) || !isId(raw.id) || !isId(raw.list)) return null;
    const title = typeof raw.title === 'string' ? cleanTitle(raw.title) : '';
    if (!title) return null;
    const item = {
      ...raw,
      title,
      got: Number.isFinite(raw.got) ? raw.got : null,
      createdAt: Number.isFinite(raw.createdAt) ? raw.createdAt : 0
    };
    const note = typeof raw.note === 'string' ? NT.clean(raw.note) : '';
    if (note) item.note = note;
    else delete item.note;
    if (!isObject(raw.was)) delete item.was;
    if (typeof raw.aisle !== 'string' || !raw.aisle || raw.aisle.length > AISLE_MAX) delete item.aisle;
    const past = joinPast(raw.past);
    if (past.length) item.past = past;
    else delete item.past;
    if (raw.usual !== false) delete item.usual;
    if (raw.away !== true || item.got === null) delete item.away;
    return item;
  }

  /** L'elenco ripulito: con un id doppio resta la prima. Non un elenco → []. */
  function sanitizeItems(raw) {
    if (!Array.isArray(raw)) return [];
    const seen = new Set();
    return raw.map(sanitizeItem).filter(item => {
      if (!item || seen.has(item.id)) return false;
      seen.add(item.id);
      return true;
    });
  }

  /* ---------- Le cose di una lista ---------- */

  const find = (items, id) => items.find(item => item.id === id) || null;

  /** Le cose che si vedono: senza quelle tolte, di cui resta solo il ricordo del reparto. */
  const visible = items => items.filter(item => !item.away);

  /**
   * Le cose di una lista: { open, got }. Da prendere, l'ultima scritta per prima, sotto il campo; di quelle scritte insieme
   * resta l'ordine. Spuntate, l'ultima spuntata per prima.
   */
  function ofList(items, listId) {
    const mine = visible(items).filter(item => item.list === listId);
    return {
      open: mine.filter(item => item.got === null).sort((a, b) => b.createdAt - a.createdAt),
      got: mine.filter(item => item.got !== null).sort((a, b) => b.got - a.got || b.createdAt - a.createdAt)
    };
  }

  /** Quante cose da prendere ha una lista. */
  const openCount = (items, listId) => items.reduce((sum, item) => sum + (item.list === listId && item.got === null ? 1 : 0), 0);

  /**
   * L'id di una cosa nuova si ricava dalla lista e dal nome: «Latte» scritto sul telefono e sul computer, senza internet, è
   * la stessa cosa, e la sincronizzazione non ne fa due. Se quell'id c'è già, uno nuovo: è di una cosa che ha cambiato nome,
   * oppure di un'attività, o di un completamento, che prima era una cosa e adesso sta in una lista che non si spunta.
   */
  function newId({ items, tasks, stats }, mine, listId, key) {
    const id = 'i-' + utils.fingerprint(listId + '|' + key);
    const taken = mine.has(id) || [items, tasks].some(list => list.some(({ id: other }) => other === id)) || Boolean(stats && stats.done && stats.done[id]);
    return taken ? utils.uid() : id;
  }

  /** Chi lascia il posto in una lista piena: prima un ricordo, poi la spuntata da più tempo; undefined se è tutto da prendere. */
  const leaving = items => items.filter(item => item.got !== null)
    .sort((a, b) => (b.away === true) - (a.away === true) || a.got - b.got || a.createdAt - b.createdAt)[0];

  /**
   * Aggiunge a una lista delle cose, { title, note, was, aisle }, nell'ordine in cui sono scritte; `state` ha { items, tasks,
   * stats } di adesso. Una che c'è già non raddoppia: se era spuntata, o tolta, torna da prendere con il suo reparto, se
   * adesso c'è una quantità («6 uova») prende il nome nuovo, e la nota se non ne aveva.
   * Con la lista piena escono le spuntate da più tempo. Restituisce { items, added, back, same, left }: gli id di quelle
   * nuove, di quelle rimesse e di quelle che c'erano già, e quante non ci stanno.
   */
  function place(state, listId, things, now) {
    const { items } = state;
    const result = { added: [], back: [], same: [], left: 0 };
    const mine = new Map(items.filter(item => item.list === listId).map(item => [item.id, item])); // quelle della lista, come sono adesso
    const keys = new Map(Array.from(mine.values(), item => [item.id, keyOf(item.title)]));
    const base = Math.max(now, ...Array.from(mine.values(), item => item.createdAt + 1));
    const out = new Set(); // le spuntate che hanno lasciato il posto
    things.forEach(({ title, ...more }, index) => {
      const key = keyOf(title);
      const createdAt = base + things.length - 1 - index;
      const twins = Array.from(mine.values()).filter(item => keys.get(item.id) === key);
      const twin = twins.find(item => item.got === null) || visible(twins)[0] || twins[0];
      if (twin) {
        if (['added', 'back', 'same'].some(name => result[name].includes(twin.id))) return; // scritta due volte adesso
        const change = twin.got !== null ? { title, got: null, createdAt } : hasAmount(title) ? { title } : {};
        const next = { ...more, ...(twin.got !== null ? withTimes(twin) : twin), ...change };
        delete next.away;
        const isChanged = Object.keys({ ...next, ...twin }).some(field => next[field] !== twin[field]);
        mine.set(twin.id, isChanged ? next : twin);
        result[twin.got !== null ? 'back' : 'same'].push(twin.id);
        return;
      }
      if (mine.size >= LIMITS.perList) {
        const oldest = leaving(Array.from(mine.values()));
        if (!oldest) {
          result.left += 1;
          return;
        }
        mine.delete(oldest.id);
        out.add(oldest.id);
      }
      const id = newId(state, mine, listId, key);
      mine.set(id, { id, list: listId, title, got: null, createdAt, ...more });
      keys.set(id, key);
      result.added.push(id);
    });
    const next = items.filter(item => !out.has(item.id)).map(item => mine.get(item.id) || item).concat(result.added.map(id => mine.get(id)));
    return { items: next.length === items.length && next.every((item, index) => item === items[index]) ? items : next, ...result };
  }

  /** Aggiunge dei nomi (split) a una lista. Restituisce quello che dice place(). */
  const add = (state, listId, titles, now) => place(state, listId, titles.map(title => ({ title })), now);

  /**
   * Aggiunge le attività nuove che in una lista da spuntare sono solo cose (isThing), anche di liste diverse: come add(), con
   * la nota e quello che avevano in più.
   */
  function addTasks(state, tasks, now) {
    const result = { items: state.items, added: [], back: [], same: [], left: 0 };
    new Set(tasks.map(LS.idOf)).forEach(listId => {
      const things = tasks.filter(task => LS.idOf(task) === listId).map(task => {
        const { title, note, was, aisle } = fromTask(task);
        return { title, ...(note ? { note } : {}), ...(was ? { was } : {}), ...(aisle ? { aisle } : {}) };
      });
      const { items: next, left, ...ids } = place({ ...state, items: result.items }, listId, things, now);
      result.items = next;
      result.left += left;
      Object.keys(ids).forEach(name => result[name].push(...ids[name]));
    });
    return result;
  }

  // Chi cambia l'elenco restituisce quello nuovo, o lo stesso se non cambia niente; per «Annulla» c'è undo()

  /** Una cosa spuntata, o tolta, torna da prendere, sopra le altre: con il suo reparto, e ricordandosi di quella volta. */
  function putBack(items, id, now) {
    const item = find(items, id);
    if (!item || item.got === null) return items;
    const createdAt = Math.max(now, ...items.filter(other => other.list === item.list).map(other => other.createdAt + 1));
    const next = { ...withTimes(item), got: null, createdAt };
    delete next.away;
    return items.map(other => (other === item ? next : other));
  }

  /** Spunta una cosa, o la rimette da prendere: se era spuntata da poco era uno sbaglio, e non conta tra le volte. */
  function setGot(items, id, got, now) {
    const item = find(items, id);
    if (!item || (item.got !== null) === got) return items;
    const from = got || now - item.got < PAST.same ? item : withTimes(item);
    return items.map(other => (other === item ? { ...from, got: got ? now : null } : other));
  }

  /**
   * Cambia nome, nota, lista, reparto (null: quello di Aura) e se è tra le solite. Quello che non c'è in `change`, e un nome
   * vuoto, resta com'è.
   */
  function update(items, id, { title, note, list, aisle, usual }) {
    const previous = find(items, id);
    if (!previous) return items;
    const next = { ...previous, title: cleanTitle(title) || previous.title };
    if (list !== undefined) next.list = list;
    if (note !== undefined) {
      const text = NT.clean(note);
      if (text) next.note = text;
      else delete next.note;
    }
    if (aisle) next.aisle = aisle;
    else if (aisle === null) delete next.aisle;
    if (usual === false) next.usual = false;
    else if (usual) delete next.usual;
    if (['title', 'list', 'note', 'aisle', 'usual'].every(field => next[field] === previous[field])) return items;
    return items.map(item => (item === previous ? next : item));
  }

  /** Toglie delle cose, senza lasciarne niente. */
  function drop(items, ids) {
    const gone = new Set(ids);
    const next = items.filter(item => !gone.has(item.id));
    return next.length === items.length ? items : next;
  }

  /**
   * Toglie delle cose dalla lista. Di quelle spuntate almeno una volta, e di quelle con un reparto scelto a mano, resta il
   * ricordo, da parte: il nome, il reparto e le volte, senza la nota. Così, riscritte, tornano al loro posto, e Aura sa quali
   * sono le solite.
   */
  function remove(items, ids) {
    const kept = items.filter(item => ids.includes(item.id)).map(withTimes)
      .filter(item => item.aisle || item.past || item.usual === false)
      .map(({ id, list, title, got, createdAt, aisle, past, usual }) => ({
        id, list, title, got: got === null ? createdAt : got, createdAt,
        ...(aisle ? { aisle } : {}), ...(past ? { past } : {}), ...(usual === false ? { usual } : {}), away: true
      }));
    const next = drop(items, ids);
    return next === items ? items : next.concat(kept);
  }

  /** «Rimettile tutte»: le spuntate di una lista tornano da prendere, ognuna al suo posto. */
  function reset(items, listId) {
    const back = item => item.list === listId && item.got !== null && !item.away;
    return items.some(back) ? items.map(item => (back(item) ? { ...withTimes(item), got: null } : item)) : items;
  }

  /** Le cose di `old` tornano com'erano lì, quelle che ci sono ancora e quelle tolte. */
  function restore(items, old) {
    if (!old.length) return items;
    const byId = new Map(old.map(item => [item.id, item]));
    const here = new Set(items.map(item => item.id));
    return items.map(item => byId.get(item.id) || item).concat(old.filter(item => !here.has(item.id)));
  }

  /**
   * «Annulla» di una modifica che ha portato le cose da `before` a `after`: tra quelle di adesso (`items`) tornano com'erano
   * quelle che aveva cambiato o tolto, ed escono quelle che aveva aggiunto. Le altre restano, anche se intanto sono cambiate.
   */
  function undo(items, before, after) {
    const old = new Set(before.map(item => item.id));
    const kept = new Set(after);
    return restore(drop(items, after.filter(item => !old.has(item.id)).map(item => item.id)), before.filter(item => !kept.has(item)));
  }

  /* ---------- Attività e cose ---------- */

  // I campi di un'attività che una cosa non ha: di un'attività senza giorno, da fare, si sanno già
  const PLAIN = { date: null, time: null, done: false, completedAt: null, pointsAwarded: null, repeat: null, seriesId: null };

  /** In una lista da spuntare un'attività è solo una cosa: da fare, senza un giorno, una ripetizione, una scadenza né passi. */
  const isThing = task => !task.done && !task.date && !task.repeat && !DL.of(task) && !ST.of(task).length;

  /** Con queste liste un'attività è solo una cosa: sta in una da spuntare, e non ha altro. */
  const willTick = (task, lists) => isTick(LS.ofTask(lists, task)) && isThing(task);

  /** Un'attività diventata una cosa, con lo stesso id. `was` tiene quello che aveva in più, se non è quello di sempre. */
  function fromTask(task) {
    const item = { id: isId(task.id) ? task.id : utils.uid(), list: LS.idOf(task), title: cleanTitle(task.title), got: null, createdAt: task.createdAt };
    const note = NT.of(task);
    if (note) item.note = note;
    if (typeof task.aisle === 'string') item.aisle = task.aisle;
    const was = { ...task };
    ['id', 'list', 'title', 'createdAt', 'note', 'steps', 'aisle'].concat(Object.keys(PLAIN)).forEach(field => { delete was[field]; });
    if (was.duration === T.DEFAULTS.duration) delete was.duration;
    if (was.energy === T.DEFAULTS.energy) delete was.energy;
    if (Object.keys(was).length) item.was = was;
    return item;
  }

  /** Una cosa tornata un'attività senza data, com'era: durata, energia e nota comprese. Il reparto lo tiene per quando torna. */
  function toTask(item) {
    const { duration, energy, ...rest } = { ...T.DEFAULTS, ...(isObject(item.was) ? item.was : {}) };
    const task = { id: item.id, title: item.title, duration, energy, createdAt: item.createdAt, ...rest, ...PLAIN };
    if (item.aisle) task.aisle = item.aisle;
    return LS.withList(item.note ? NT.withNote(task, item.note) : task, item.list);
  }

  /**
   * Mette d'accordo le attività, le cose e le liste, a ogni modifica e quando si leggono i dati. In una lista da spuntare
   * quello che è solo una cosa sta tra le cose; in una che non lo è più le cose da prendere tornano attività, e quelle
   * spuntate se ne vanno. Una cosa la cui attività è tornata (un «Annulla») esce, e quelle di una lista che non c'è restano
   * da parte: la lista può ancora arrivare da un altro dispositivo. Se non cambia niente restituisce lo stesso stato.
   */
  function settle(state) {
    const items = state.items || [];
    const lists = new Map(state.lists.map(list => [list.id, isTick(list)]));
    const moving = new Set(state.tasks.filter(task => lists.get(LS.idOf(task)) === true && isThing(task)));
    if (!moving.size && !items.length) return state;
    const taskIds = new Set(state.tasks.map(task => task.id));
    const back = [];
    const kept = items.filter(item => {
      if (taskIds.has(item.id)) return false;
      if (lists.get(item.list) !== false) return true;
      if (item.got === null) back.push(toTask(item));
      return false;
    });
    if (!moving.size && kept.length === items.length) return state;
    return {
      ...state,
      tasks: moving.size || back.length ? state.tasks.filter(task => !moving.has(task)).concat(back) : state.tasks,
      items: kept.concat(Array.from(moving, fromTask))
    };
  }

  /**
   * Per «Annulla», che cerca le attività per id: { tasks, items } con quelle che intanto sono diventate cose da prendere di
   * nuovo tra le attività. Chi resta com'era torna una cosa da sola, con settle().
   */
  function asTasks(state, ids) {
    const items = state.items || [];
    const back = items.filter(item => item.got === null && ids.includes(item.id));
    return back.length ? { tasks: state.tasks.concat(back.map(toTask)), items: drop(items, back.map(item => item.id)) } : { tasks: state.tasks, items };
  }

  /**
   * Che cosa succede accendendo (`on`) o spegnendo l'interruttore di una lista: { move, lose }, quante attività diventano
   * cose o viceversa, e quante cose già spuntate se ne vanno.
   */
  function switchEffect(state, listId, on) {
    if (on) return { move: state.tasks.filter(task => LS.idOf(task) === listId && isThing(task)).length, lose: 0 };
    const { open, got } = ofList(state.items || [], listId);
    return { move: open.length, lose: got.length };
  }

  /* ---------- Le frasi ---------- */

  const plural = (count, one, many) => (count === 1 ? one : many.replace(/%/g, utils.formatNumber(count)));

  /** «1 cosa», «5 cose». */
  const countText = count => plural(count, '1 cosa', '% cose');

  /** Un esempio per la lista, dal suo nome: fa vedere che su una riga ne stanno anche più di una. '' per le altre liste. */
  const example = name => (named(SHOPPING, name) ? 'latte, pane, uova' : named(LUGGAGE, name) ? 'calzini, caricatore' : '');

  /** L'esempio nel campo vuoto. */
  const placeholder = name => 'Aggiungi: ' + (example(name) || 'una cosa, un\'altra');

  /**
   * Al posto delle righe, quando non c'è niente da prendere: { title, text }. `got` è quante ne sono già spuntate; `usual` se
   * sotto il campo ci sono le solite cose (js/ui-usual.js).
   */
  function emptyText(name, got, usual = false) {
    if (got) return { title: 'Hai spuntato tutto 🎉', text: 'Quando serve altro, scrivilo qui sopra' + (usual ? ' o tocca una delle solite.' : '.') };
    const how = usual ? ', o tocca le solite.' : example(name) ? ', anche più cose insieme: «' + example(name) + '».' : ', anche più cose insieme, divise da una virgola.';
    return { title: 'Niente da spuntare', text: 'Scrivi qui sopra quello che serve' + how };
  }

  /** I primi nomi, per la riga di «Tutte»: «Latte, Pane integrale, Uova». Quelli che non ci stanno li taglia il CSS. */
  const preview = open => open.slice(0, LIMITS.preview).map(item => item.title).join(', ');

  /** Per quelle che in una lista piena restano fuori. */
  const fullText = left => plural(left, 'Una cosa non ci sta', '% cose non ci stanno') + ': in una lista ce ne sono al massimo ' + LIMITS.perList;

  /** Sotto il campo, dopo aver aggiunto: quello che non si vede già da solo. '' se le cose sono tutte nuove o rimesse. */
  function addedText(items, { same, left }) {
    const names = same.map(id => find(items, id).title);
    const here = !names.length ? '' : 'Già in lista: ' + (names.length > 3 ? names.length + ' cose' : names.join(', '));
    return [here, left ? fullText(left) : ''].filter(Boolean).map(text => text + '.').join(' ');
  }

  /** Quello che il lettore di schermo dice in più, delle nuove e delle rimesse: «Aggiunto: Latte», «3 cose aggiunte». */
  function addedSpoken(items, { added, back }) {
    const ids = added.concat(back);
    if (!ids.length) return '';
    return ids.length === 1 ? 'Aggiunto: ' + find(items, ids[0]).title : ids.length + ' cose aggiunte';
  }

  /** L'avviso di «Rimettile tutte» e quello di «Togli le spuntate». */
  const resetText = count => plural(count, '1 cosa rimessa in lista', '% cose rimesse in lista');
  const clearedText = count => plural(count, 'Tolta 1 cosa spuntata', 'Tolte % cose spuntate');

  /** La domanda di Aura per una lista nata prima (looksTick), con quello che cambia: { title, text }. */
  function offerText(name, effect) {
    return {
      title: 'Una lista da spuntare?',
      text: ['Di «' + name + '» basta scrivere i nomi, anche più insieme, e con un tocco li spunti.',
        looksMarket(name) ? 'Aura li mette in ordine di reparto.' : '', effectText(effect, true)].filter(Boolean).join(' ')
    };
  }

  /** L'avviso dopo un'aggiunta da «Nuova attività», da dove la lista può non vedersi: «3 cose aggiunte a «Spesa»». */
  function placedText(items, result, name) {
    const here = '«' + name + '»';
    const { added, back, same } = result;
    const count = added.length + back.length;
    const nameOfItem = ids => find(items, ids[0]).title;
    if (count) return count === 1 ? 'Aggiunto a ' + here + ': ' + nameOfItem(added.concat(back)) : count + ' cose aggiunte a ' + here;
    if (same.length) return 'Già in ' + here + ': ' + (same.length === 1 ? nameOfItem(same) : same.length + ' cose');
    return here + ' è piena: ci stanno al massimo ' + LIMITS.perList + ' cose';
  }

  /** Sotto «Elimina lista»: che cosa succede a quello che c'è dentro. */
  function keptText(state, list) {
    const count = visible(state.items || []).filter(item => item.list === list.id).length;
    const gone = count ? plural(count, 'se ne va anche la sua cosa', 'se ne vanno anche le sue % cose') : '';
    const stay = !count || state.tasks.some(task => LS.idOf(task) === list.id) ? 'le sue attività restano, senza lista' : '';
    return 'Se la elimini, ' + [gone, stay].filter(Boolean).join('; ') + '.';
  }

  /** Nel foglio della lista, sotto l'interruttore: che cosa succede salvando. '' se non succede niente. */
  function effectText({ move, lose }, on) {
    if (on) return move ? plural(move, 'La sua attività senza un giorno diventa una cosa da spuntare.', 'Le sue % attività senza un giorno diventano cose da spuntare.') : '';
    const stay = move ? plural(move, 'La cosa da prendere torna un\'attività.', 'Le % cose da prendere tornano attività.') : '';
    const gone = lose ? plural(lose, 'Quella già spuntata se ne va.', 'Le % già spuntate se ne vanno.') : '';
    return [stay, gone].filter(Boolean).join(' ');
  }

  Aura.checklist = {
    LIMITS, NUMBER, UNIT, isTick, cleanTitle, keyOf, nameOf, cut, joinAmounts, split, looksTick, looksShopping, looksMarket, byAisle, joinPast, timesOf, sanitizeItem, sanitizeItems, find, visible, ofList,
    openCount, add, addTasks, putBack, setGot, update, drop, remove, reset, restore, undo, isThing, willTick, fromTask, toTask, settle, asTasks,
    switchEffect, countText, placeholder, emptyText, preview, fullText, addedText, addedSpoken, resetText, clearedText, offerText, placedText,
    keptText, effectText
  };
})(window.Aura = window.Aura || {});
