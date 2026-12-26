/*
 * Aura Tasks — le liste (P-013, passi 13.1 e 13.2; specifica in docs/liste.md): «Casa», «Lavoro», ognuna con un nome e un
 * colore. Solo funzioni pure: le liste (state.lists), la lista di un'attività (il suo campo facoltativo `list`, l'id della
 * lista), i limiti, la pulizia dei dati letti, le frasi e che cosa si vede con una lista scelta. Niente DOM, niente
 * localStorage: l'interfaccia sta in js/ui-lists.js, e quella di «una lista alla volta» in js/ui-list-filter.js.
 * Eliminare una lista non tocca le sue attività: tengono l'id, che senza la lista non dice più niente. Così «Annulla»
 * rimette la lista con tutte le sue attività, e un altro dispositivo riceve una modifica sola.
 */
(function (Aura) {
  'use strict';

  const { utils, repeat: RP } = Aura;

  /**
   * Regole e limiti:
   * - max: liste al massimo (solo per aggiungerne una: quelle che arrivano da un backup restano tutte); nameMax: caratteri;
   * - colors: gli otto colori, nell'ordine del foglio. La chiave è quella salvata nei dati, il nome lo legge il lettore di
   *   schermo; i colori veri, uno per tema, stanno in css/style.css (`--list-…`);
   * - order: con quale colore nasce una lista nuova, i più diversi tra loro per primi;
   * - ready: le liste proposte a chi non ne ha; `tick`, quella che nasce da spuntare (P-016, js/checklist.js).
   */
  const LISTS = {
    max: 20,
    nameMax: 24,
    colors: [
      { key: 'red', name: 'Rosso' },
      { key: 'orange', name: 'Arancio' },
      { key: 'gold', name: 'Oro' },
      { key: 'green', name: 'Verde' },
      { key: 'teal', name: 'Acqua' },
      { key: 'blue', name: 'Blu' },
      { key: 'violet', name: 'Viola' },
      { key: 'pink', name: 'Rosa' }
    ],
    order: ['blue', 'orange', 'green', 'pink', 'violet', 'gold', 'teal', 'red'],
    ready: [
      { name: 'Casa', color: 'orange' },
      { name: 'Lavoro', color: 'blue' },
      { name: 'Studio', color: 'violet' },
      { name: 'Spesa', color: 'green', tick: true }
    ]
  };
  const ID_MAX = 100; // come gli id dei record della sincronizzazione
  // Le scelte di una lista che possono mancare: da spuntare, in ordine di reparto (P-016; js/checklist.js, js/aisles.js)
  const CHOICES = ['tick', 'aisles'];
  const FIELDS = ['name', 'color'].concat(CHOICES);

  const has = (object, key) => Object.prototype.hasOwnProperty.call(object, key);
  const isObject = value => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
  const isId = value => typeof value === 'string' && value.length > 0 && value.length <= ID_MAX;
  const isColor = value => LISTS.colors.some(color => color.key === value);

  /** Il nome ripulito: su una riga, senza spazi ai lati, al massimo 24 caratteri e mai mezza emoji. */
  function cleanName(value) {
    const text = String(value == null ? '' : value).replace(/\s+/g, ' ').trim().slice(0, LISTS.nameMax);
    return (/[\uD800-\uDBFF]$/.test(text) ? text.slice(0, -1) : text).trim();
  }

  /** Il nome per il confronto: «Casa», «casa» e «CASÀ» sono la stessa lista. */
  function fold(name) {
    return cleanName(name).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f\ufe0e\ufe0f]/g, '');
  }

  /* ---------- Pulizia dei dati letti ---------- */

  /**
   * Una lista letta dall'archivio, da un backup o da un altro dispositivo, ripulita; null senza un nome o un id. Un colore
   * che non c'è (di una versione più nuova) resta com'è scritto, e colorOf() ne mostra un altro. `tick` (da spuntare) e
   * `aisles` (in ordine di reparto) sono facoltativi: restano solo se sono veri o falsi. I campi sconosciuti vengono conservati.
   */
  function sanitizeList(raw) {
    if (!isObject(raw) || !isId(raw.id)) return null;
    const name = typeof raw.name === 'string' ? cleanName(raw.name) : '';
    if (!name) return null;
    const list = {
      ...raw,
      name,
      color: typeof raw.color === 'string' && raw.color ? raw.color.slice(0, 20) : LISTS.order[0],
      createdAt: Number.isFinite(raw.createdAt) ? raw.createdAt : 0
    };
    CHOICES.forEach(field => { if (typeof raw[field] !== 'boolean') delete list[field]; });
    return list;
  }

  /** L'elenco ripulito: con un id doppio resta la prima, a cui le attività appartengono già. Non un elenco → []. */
  function sanitizeLists(raw) {
    if (!Array.isArray(raw)) return [];
    const seen = new Set();
    return raw.map(sanitizeList).filter(list => {
      if (!list || seen.has(list.id)) return false;
      seen.add(list.id);
      return true;
    });
  }

  /* ---------- Le liste ---------- */

  const canAdd = lists => lists.length < LISTS.max;

  /** La lista è da spuntare (P-016): `tick` manca finché nessuno ha scelto, ed è falso dopo un «No» alla domanda di Aura. */
  const isTick = list => Boolean(list) && list.tick === true;

  /** La lista con questo id; null se non c'è. */
  function find(lists, id) {
    return (isId(id) && lists.find(list => list.id === id)) || null;
  }

  /** La lista con questo nome (senza badare a maiuscole e accenti), tranne `exceptId`; null se non c'è. */
  function named(lists, name, exceptId = null) {
    const folded = fold(name);
    return (folded && lists.find(list => list.id !== exceptId && fold(list.name) === folded)) || null;
  }

  /** La chiave del colore da mostrare: la sua, o il primo se questa versione non lo conosce. */
  const colorOf = list => (isColor(list.color) ? list.color : LISTS.order[0]);

  /** Il colore di una lista nuova: il meno usato, e tra questi il primo di LISTS.order. */
  function nextColor(lists) {
    const used = key => lists.filter(list => colorOf(list) === key).length;
    return LISTS.order.reduce((best, key) => (used(key) < used(best) ? key : best));
  }

  /** Il colore proposto per una lista nuova con questo nome: quello della lista pronta («Lavoro» è blu), se è ancora libero. */
  function colorFor(name, lists) {
    const ready = LISTS.ready.find(item => fold(item.name) === fold(name));
    return ready && !lists.some(list => colorOf(list) === ready.color) ? ready.color : nextColor(lists);
  }

  /** Le liste pronte che non ci sono ancora, per il nome: tutte e quattro a chi non ne ha. */
  function readyFor(lists) {
    return LISTS.ready.filter(item => !named(lists, item.name));
  }

  /**
   * Controlla il foglio della lista. Restituisce { value: { name, color, tick, aisles }, errors }: `errors.name` se il nome
   * manca o se è già di un'altra lista; `tick` e `aisles` ci sono solo se sono in `input`. `exceptId` è la lista che si modifica.
   */
  function validateInput(input, lists, exceptId = null) {
    const errors = {};
    const name = cleanName(input.name);
    if (!name) errors.name = 'Scrivi il nome della lista.';
    else {
      const twin = named(lists, name, exceptId);
      if (twin) errors.name = 'C\'è già una lista «' + twin.name + '».';
    }
    const value = { name, color: isColor(input.color) ? input.color : nextColor(lists) };
    CHOICES.forEach(field => { if (typeof input[field] === 'boolean') value[field] = input[field]; });
    return { value, errors };
  }

  /**
   * L'id di una lista nuova: si ricava dal nome, così «Casa» creata sul telefono e sul computer prima dell'accesso è la
   * stessa lista, e la sincronizzazione non ne fa due. Se quell'id è già di una lista (che intanto ha cambiato nome), o di
   * un'attività o di una cosa da spuntare, tutte in `tasks` (una «Casa» eliminata: quello che aveva non deve ricomparire in
   * quella nuova), un id nuovo.
   */
  function newId(name, lists, tasks) {
    const id = 'l-' + utils.fingerprint(fold(name));
    return find(lists, id) || tasks.some(task => task.list === id) ? utils.uid() : id;
  }

  /**
   * Aggiunge una lista già controllata (validateInput). Restituisce { lists, list }; con venti liste, o con un'altra dallo
   * stesso nome (creata intanto in un'altra scheda), `lists` è lo stesso elenco e `list` è quella che c'è già, o null.
   */
  function addList(lists, value, now, tasks = []) {
    const twin = named(lists, value.name);
    if (twin || !canAdd(lists)) return { lists, list: twin };
    const list = { id: newId(value.name, lists, tasks), name: value.name, color: value.color, createdAt: now };
    CHOICES.forEach(field => { if (typeof value[field] === 'boolean') list[field] = value[field]; });
    return { lists: lists.concat(list), list };
  }

  /**
   * Cambia nome e colore, e le scelte che ci sono in `value`: `tick` e `aisles` (undefined le toglie, per «Annulla»).
   * Restituisce { lists, previous, changed }: `previous` è la lista di prima, null se non c'è.
   */
  function updateList(lists, id, value) {
    const previous = find(lists, id);
    if (!previous) return { lists, previous: null, changed: false };
    const next = { ...previous, name: value.name, color: value.color };
    CHOICES.forEach(field => {
      if (has(value, field)) next[field] = value[field];
      if (next[field] === undefined) delete next[field];
    });
    if (FIELDS.every(field => next[field] === previous[field])) return { lists, previous, changed: false };
    return { lists: lists.map(list => (list === previous ? next : list)), previous, changed: true };
  }

  /** Toglie una lista: le sue attività restano. Restituisce { lists, removed, index } per restoreList(). */
  function removeList(lists, id) {
    const index = lists.findIndex(list => list.id === id);
    if (index < 0) return { lists, removed: null, index: -1 };
    return { lists: lists.filter((list, i) => i !== index), removed: lists[index], index };
  }

  /**
   * «Annulla» di una modifica che aveva creato una lista (`created`, dal foglio di un'attività): la toglie, se è ancora
   * com'è nata e se nessun'altra attività o cosa da spuntare (tutte in `tasks`) la usa. Senza, o se non si può,
   * restituisce lo stesso elenco.
   */
  function dropUnused(lists, created, tasks) {
    const list = created ? find(lists, created.id) : null;
    if (!list || FIELDS.some(field => list[field] !== created[field]) || tasks.some(task => task.list === list.id)) return lists;
    return lists.filter(item => item !== list);
  }

  /** «Annulla»: la lista torna al suo posto, se intanto non è già tornata da sola (un altro dispositivo). */
  function restoreList(lists, list, index) {
    if (!list || find(lists, list.id)) return lists;
    const next = lists.slice();
    next.splice(Math.min(index, next.length), 0, list);
    return next;
  }

  /* ---------- La lista di un'attività ---------- */

  /** L'attività ha il campo `list`: un id, o null quando la lista è stata tolta a mano. */
  function hasField(task) {
    return isObject(task) && has(task, 'list');
  }

  /** Il campo `list` letto da fuori: un id valido o null; undefined (niente campo) per qualunque altra cosa. */
  function cleanField(value) {
    return value === null || isId(value) ? value : undefined;
  }

  /** L'id scritto nell'attività, anche di una lista che non c'è più; null senza. */
  function idOf(task) {
    return hasField(task) && isId(task.list) ? task.list : null;
  }

  /** La lista in cui si vede un'attività; null senza lista, o se la sua lista non c'è più. */
  function ofTask(lists, task) {
    return find(lists, idOf(task));
  }

  /**
   * L'attività con questa lista. Non cambia l'originale. Come per gli altri campi facoltativi (Aura.tasks.withLead):
   * - un id: il campo `list`;
   * - null («Nessuna»): il campo resta vuoto se c'era, così la volta dopo di una ripetizione non riprende quella di prima
   *   (recover); se non c'era, l'attività resta com'è;
   * - undefined: senza il campo, per l'«Annulla» di una modifica a un'attività che non l'aveva.
   */
  function withList(task, id) {
    const value = cleanField(id);
    if (value === undefined) {
      if (!hasField(task)) return task;
      const next = { ...task };
      delete next.list;
      return next;
    }
    if (hasField(task) ? task.list === value : value === null) return task;
    return { ...task, list: value };
  }

  /**
   * La volta dopo di una ripetizione creata da una versione dell'app di prima, che non conosce le liste: riprende quella
   * della volta da cui è nata (Aura.repeat.inheritField, la regola di passi, nota e anticipo). Restituisce lo stesso
   * elenco se non cambia niente.
   */
  function recover(tasks) {
    return RP.inheritField(tasks, 'list', value => (isId(value) ? value : undefined));
  }

  /* ---------- Le frasi ---------- */

  /** Quante attività da fare, e cose da spuntare (`items`), ha ogni lista: Map id → numero, con tutte le liste, anche a zero. */
  function openCounts(lists, tasks, items = []) {
    const counts = new Map(lists.map(list => [list.id, 0]));
    const count = ({ list }) => { if (counts.has(list)) counts.set(list, counts.get(list) + 1); };
    tasks.forEach(task => { if (!task.done) count(task); });
    items.forEach(item => { if (item.got === null) count(item); });
    return counts;
  }

  /** «3 da fare», «Niente da fare»; di una lista da spuntare «3 da spuntare», «Niente da spuntare». */
  const countText = (count, tick = false) => (count ? utils.formatNumber(count) : 'Niente') + (tick === true ? ' da spuntare' : ' da fare');

  /** Con venti liste, perché non se ne aggiunge un'altra. */
  const fullText = count => 'Hai ' + count + ' liste, il massimo: per farne un\'altra eliminane una';

  /** Le liste in una riga, per «Impostazioni»: «Casa, Lavoro e altre 2». */
  function summary(lists) {
    const names = lists.map(list => list.name);
    if (!names.length) return 'Per dividere casa, lavoro, studio';
    if (names.length === 1) return names[0];
    if (names.length <= 3) return names.slice(0, -1).join(', ') + ' e ' + names[names.length - 1];
    return names.slice(0, 2).join(', ') + ' e altre ' + (names.length - 2);
  }

  /* ---------- Una lista alla volta (passo 13.2) ---------- */

  /** true se con questa lista scelta l'attività si vede; senza una lista scelta (null) si vedono tutte. */
  const isShown = (task, list) => !list || task.list === list.id;

  /** Le attività che si vedono con questa lista scelta; senza, lo stesso elenco. */
  const only = (tasks, list) => (list ? tasks.filter(task => isShown(task, list)) : tasks);

  /**
   * Le scelte: «Tutte» e poi le liste, nell'ordine in cui sono nate, [{ id, name, color, count, pressed }], con `tick` in
   * quelle da spuntare. Sul telefono solo quelle con qualcosa da fare, quelle da spuntare, che si aprono anche vuote per
   * scriverci, e quella scelta (`chosen`) anche quando ha finito; con `every`, sul computer, tutte: su una vuota si porta
   * un'attività con il mouse. Un elenco vuoto se non c'è niente da scegliere. `items` sono le cose da spuntare.
   */
  function choices(lists, tasks, chosen, { every = false, items = [] } = {}) {
    const counts = openCounts(lists, tasks, items);
    const shown = lists.filter(list => every || counts.get(list.id) > 0 || isTick(list) || list === chosen);
    if (!shown.length) return [];
    return [{ id: null, name: 'Tutte', color: null, count: null, pressed: !chosen }]
      .concat(shown.map(list => ({
        id: list.id, name: list.name, color: colorOf(list), count: counts.get(list.id), pressed: list === chosen, ...(isTick(list) ? { tick: true } : {})
      })));
  }

  /** Quello che il lettore di schermo dice di una scelta: «Tutte le attività», «Lavoro, 4 da fare», «Spesa, 5 da spuntare». */
  const choiceLabel = choice => (choice.id ? choice.name + ', ' + countText(choice.count, choice.tick).toLowerCase() : 'Tutte le attività');

  /** Le attività che con una lista scelta non si vedono: «Altre 6 attività per oggi non sono in «Lavoro»». '' se non ce ne sono. */
  function restText(count, list, when) {
    if (!count) return '';
    return (count === 1 ? 'Un\'altra attività ' + when + ' non è' : 'Altre ' + utils.formatNumber(count) + ' attività ' + when + ' non sono') + ' in «' + list.name + '»';
  }

  /**
   * Focus vuoto con una lista scelta: { title, text }. `done` sono le attività della lista completate oggi, `later` quelle
   * nei prossimi giorni.
   */
  function emptyText(list, { done, later }) {
    return {
      title: done ? 'In «' + list.name + '» hai fatto tutto 🎉' : 'Niente in «' + list.name + '» ✨',
      text: later
        ? (later === 1 ? 'C\'è 1 attività nei prossimi giorni.' : 'Ci sono ' + utils.formatNumber(later) + ' attività nei prossimi giorni.')
        : 'Con «Nuova\u00a0attività» ne aggiungi una in questa lista.'
    };
  }

  /** Dove è finita un'attività che con la lista scelta non si vede: «in «Casa»», «senza lista». */
  function placeText(lists, task) {
    const list = ofTask(lists, task);
    return list ? 'in «' + list.name + '»' : 'senza lista';
  }

  /** Perché un'attività non può andare in una lista con il mouse: 'gone', 'done', 'same'; null se può. */
  function dropRefusal(task, id) {
    if (!task) return 'gone';
    if (task.done) return 'done';
    return task.list === id ? 'same' : null;
  }

  /** Mette un'attività in una lista: { tasks, previous, changed }. Con `id` undefined toglie il campo, per «Annulla». */
  function moveTask(tasks, taskId, id) {
    const previous = tasks.find(task => task.id === taskId) || null;
    const next = previous && withList(previous, id);
    if (!previous || next === previous) return { tasks, previous, changed: false };
    return { tasks: tasks.map(task => (task === previous ? next : task)), previous, changed: true };
  }

  Aura.lists = {
    LISTS, cleanName, fold, sanitizeList, sanitizeLists, canAdd, isTick, find, named, colorOf, nextColor, colorFor, readyFor,
    validateInput, addList, updateList, removeList, dropUnused, restoreList, hasField, cleanField, idOf, ofTask, withList,
    recover, openCounts, countText, fullText, summary, isShown, only, choices, choiceLabel, restText, emptyText, placeText,
    dropRefusal, moveTask
  };
})(window.Aura = window.Aura || {});
