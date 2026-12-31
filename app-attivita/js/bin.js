/*
 * Aura Tasks — «Eliminate di recente» (P-019, passo 19.3; specifica in docs/eliminate.md): un'attività eliminata resta trenta
 * giorni in un elenco a parte, e da lì torna com'era. L'elenco sta in `aura-tasks:bin`, solo su questo dispositivo: mai nel
 * backup, mai nell'account, mai al server. Il foglio è in js/ui-bin.js. Qui niente DOM.
 */
(function (Aura) {
  'use strict';

  const { utils, deadline: DL, tasks: T, agenda: A, search: SE } = Aura;

  const KEY = 'aura-tasks:bin';
  const DAY = 24 * 60 * 60 * 1000;
  /** `days`: per quanto restano; `entries` e `tasks`: quante righe e quante attività si tengono, prima le più recenti. */
  const LIMITS = { days: 30, entries: 200, tasks: 1000 };
  const SOON = 7; // negli ultimi giorni la riga dice quanto manca

  const isObject = value => Boolean(value) && typeof value === 'object' && !Array.isArray(value);

  /* ---------- L'elenco: [{ id, at, tasks: [{ task, index }] }], dalla più recente ---------- */

  /** Quante attività ci sono: la riga di uno «Svuota» ne tiene tante. */
  const count = entries => entries.reduce((sum, { tasks }) => sum + tasks.length, 0);

  /**
   * Senza quelle di trenta giorni fa e, se sono troppe, senza le più vecchie. L'ultima riga resta sempre intera: può essere uno
   * «Svuota» dopo un anno di abitudini. Se non cambia niente restituisce lo stesso elenco.
   */
  function trim(entries, now) {
    let room = LIMITS.tasks;
    const kept = entries.filter(({ at }) => now - at < LIMITS.days * DAY).slice(0, LIMITS.entries)
      .filter(({ tasks }, i) => (room -= tasks.length) >= 0 || i === 0);
    return kept.length === entries.length ? entries : kept;
  }

  /** Con quelle appena eliminate in cima, in una riga sola: `removed` è [{ task, index }], come lo danno le regole di js/tasks.js. */
  function add(entries, removed, now) {
    if (!removed.length) return entries;
    return trim([{ id: utils.uid(), at: now, tasks: removed.map(({ task, index }) => ({ task, index })) }].concat(entries), now);
  }

  /**
   * Senza quelle che ci sono di nuovo: riprese da qui, con «Annulla», o arrivate da un altro dispositivo. `there`: le attività
   * di adesso, e le cose da spuntare, perché intanto la sua lista può essere diventata una lista della spesa.
   */
  function settle(entries, there) {
    if (!entries.length) return entries;
    const alive = new Set(there.map(({ id }) => id));
    let changed = false;
    const kept = entries.map(entry => {
      const left = entry.tasks.filter(({ task }) => !alive.has(task.id));
      if (left.length === entry.tasks.length) return entry;
      changed = true;
      return { ...entry, tasks: left };
    }).filter(({ tasks: left }) => left.length);
    return changed ? kept : entries;
  }

  /**
   * «Ripristina»: { tasks, restored }, le attività con in più quelle della riga `id` (o solo `taskId`), com'erano e al loro posto.
   * Se intanto la sua serie è ripartita, una ripetizione da fare torna senza regola, come in T.toggleDone(): ce n'è una sola
   * per volta. Dall'elenco le toglie settle(). null se la riga non c'è più.
   */
  function restore(entries, id, tasks, taskId = null) {
    const entry = entries.find(one => one.id === id);
    const again = task => !task.done && task.repeat && T.openInSeries(tasks, task.seriesId || task.id, task.id);
    const back = (entry ? entry.tasks : []).filter(({ task }) => !taskId || task.id === taskId)
      .map(({ task, index }) => ({ task: again(task) ? { ...task, repeat: null } : task, index }));
    return back.length ? { tasks: T.restoreMany(tasks, back), restored: back.map(({ task }) => task) } : null;
  }

  /* ---------- Quello che si salva ---------- */

  function sanitize(raw, now) {
    const clean = Aura.storage.sanitizeTask;
    const place = index => (Number.isInteger(index) && index >= 0 ? index : 0);
    return (Array.isArray(raw) ? raw : []).filter(entry => isObject(entry) && Number.isFinite(entry.at) && Array.isArray(entry.tasks))
      .map(({ id, at, tasks }) => ({
        id: typeof id === 'string' && id ? id : utils.uid(),
        at: Math.min(at, now), // l'orologio era avanti: non deve restare più di trenta giorni
        tasks: tasks.filter(isObject).map(({ task, index }) => ({ task: clean(task), index: place(index) })).filter(({ task }) => task)
      }))
      .filter(({ tasks }) => tasks.length)
      .sort((a, b) => b.at - a.at);
  }

  function parse(text, now) {
    try {
      return sanitize(JSON.parse(text), now);
    } catch (err) {
      return [];
    }
  }

  /**
   * L'elenco nella memoria del browser. Si rilegge ogni volta, perché un'altra scheda può averlo cambiato, ma si interpreta solo
   * se è diverso da prima. `read(there)`: quello di adesso, senza le scadute e senza quelle che ci sono di nuovo. `write(entries)`:
   * lo salva, e vuoto non lascia niente; false se non c'è spazio (resta fino a quando si chiude l'app).
   */
  function open(area = window.localStorage, clock = Date.now) {
    let seen = null;  // com'era scritto l'ultima volta…
    let entries = []; // …e che cosa c'era

    function read(there) {
      let text = seen;
      try {
        text = area.getItem(KEY);
      } catch (err) { /* senza la memoria del browser vale quello che c'è qui */ }
      if (text !== seen) entries = parse(text, clock());
      seen = text;
      const next = settle(trim(entries, clock()), there);
      if (next !== entries || (seen && !next.length)) write(next); // vuoto, o scritto male: nella memoria non resta niente
      return entries;
    }

    function write(next) {
      entries = next;
      try {
        const text = next.length ? JSON.stringify(next) : null;
        if (text) area.setItem(KEY, text);
        else area.removeItem(KEY);
        seen = text;
        return true;
      } catch (err) {
        return false;
      }
    }

    return { read, write };
  }

  /* ---------- Le parole ---------- */

  /** Quanti giorni restano: 30 appena eliminata, 1 l'ultimo giorno. */
  const daysLeft = ({ at }, now) => Math.max(1, Math.ceil((at + LIMITS.days * DAY - now) / DAY));

  /** Quando è stata eliminata: «oggi», «ieri», «lun 28 dic». */
  function dayText(at, now) {
    const day = utils.toISODate(new Date(at));
    const today = utils.toISODate(new Date(now));
    return utils.daysBetween(day, today) === 1 ? 'ieri' : A.dayShort(day, today);
  }

  const countText = total => (total === 1 ? '1 attività' : utils.formatNumber(total) + ' attività');

  /** Il titolo di una riga: quello dell'attività, o quante sono. */
  const titleOf = ({ tasks }) => (tasks.length === 1 ? tasks[0].task.title : countText(tasks.length) + ' completate');

  /** Che attività era, per riconoscerla: «era per mar 12 gen, 15:00», «da fare entro ven 15», «completata mer 6»; niente se non aveva né un giorno né una scadenza. */
  function wasText(task, now) {
    const today = utils.toISODate(new Date(now));
    const short = day => (utils.daysBetween(day, today) === 1 ? 'ieri' : A.dayShort(day, today));
    if (task.done) return Number.isFinite(task.completedAt) ? 'completata ' + short(utils.todayISO(task.completedAt)) : 'completata';
    if (task.date) return 'era per ' + short(task.date) + (task.time ? ', ' + task.time : '');
    return DL.of(task) ? 'da fare entro ' + short(DL.of(task)) : '';
  }

  /** Sotto il titolo, a pezzi: quando è stata eliminata, che attività era e, negli ultimi giorni, quanto manca. */
  function detailOf(entry, now) {
    const one = entry.tasks.length === 1;
    const left = daysLeft(entry, now);
    return [
      (one ? 'Eliminata ' : 'Eliminate ') + dayText(entry.at, now),
      one ? wasText(entry.tasks[0].task, now) : '',
      left > SOON ? '' : left === 1 ? 'ultimo giorno' : 'ancora ' + left + ' giorni'
    ].filter(Boolean);
  }

  /** Dopo «Ripristina». */
  const restoredText = restored => (restored.length === 1 ? '«' + restored[0].title + '» è tornata al suo posto.' : countText(restored.length) + ' sono tornate al loro posto.');

  /** Quelle che hanno tutte le parole di `query`, come in «Cerca» (js/search.js): [{ entry, task }], dalla più recente. */
  function find(entries, query, lists = []) {
    const owner = new Map();
    entries.forEach(entry => entry.tasks.forEach(({ task }) => owner.set(task, entry)));
    const { open: todo, done } = SE.find(Array.from(owner.keys()), query, lists);
    return todo.concat(done).map(task => ({ entry: owner.get(task), task })).sort((a, b) => b.entry.at - a.entry.at);
  }

  Aura.bin = { KEY, LIMITS, count, trim, add, settle, restore, sanitize, open, daysLeft, dayText, countText, titleOf, wasText, detailOf, restoredText, find };
})(window.Aura = window.Aura || {});
