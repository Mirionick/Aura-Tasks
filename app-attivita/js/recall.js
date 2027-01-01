/*
 * Aura Tasks — Aura si ricorda (P-014, passo 14.3; specifica in docs/si-ricorda.md): un titolo già usato riporta la durata,
 * l'energia e la lista dell'ultima volta; mentre si scrive, i titoli già usati che cominciano così; «Fai di nuovo» rifà
 * un'attività completata, e «Duplica» (P-021, passo 21.3) ne fa un'altra uguale a una da fare. Tutto si legge dalle attività
 * che ci sono già: niente dati nuovi, e niente esce dal dispositivo. Il foglio sta in js/ui-recall.js. Solo funzioni pure,
 * niente DOM.
 */
(function (Aura) {
  'use strict';

  const { utils, tasks: T, steps: ST, note: NT, lists: LS, repeat: RP } = Aura;

  /** `min`: lettere da scrivere prima di proporre un titolo; `inside`: per cercarle anche dentro il titolo; `shown`: quanti. */
  const RECALL = { min: 2, inside: 3, shown: 3 };
  const FIELDS = ['duration', 'energy', 'list'];

  /* ---------- Lo stesso titolo ---------- */

  /** Un titolo per il confronto: «Caffè con Anna!» e «caffe con anna» sono lo stesso. */
  function key(title) {
    return String(title == null ? '' : title).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f\ufe0e\ufe0f]/g, '')
      .replace(/[^\p{L}\p{N}\p{Extended_Pictographic}]+/gu, ' ').trim();
  }

  // Preparati una volta: un'attività modificata è un oggetto nuovo, e così l'elenco dopo ogni salvataggio
  const keys = new WeakMap();
  const books = new WeakMap();

  function keyOf(task) {
    if (!keys.has(task)) keys.set(task, key(task.title));
    return keys.get(task);
  }

  /** I titoli usati: per ognuno l'ultima volta che è stata completata, l'ultima da fare e quante volte è stata fatta. */
  function bookOf(tasks) {
    let book = books.get(tasks);
    if (book) return book;
    book = new Map();
    tasks.forEach(task => {
      const id = keyOf(task);
      if (!id) return;
      let used = book.get(id);
      if (!used) book.set(id, used = { key: id, done: null, open: null, times: 0 });
      if (task.done) {
        used.times++;
        if (!used.done || (task.completedAt || 0) >= (used.done.completedAt || 0)) used.done = task;
      } else if (!used.open || (task.createdAt || 0) >= (used.open.createdAt || 0)) {
        used.open = task;
      }
    });
    books.set(tasks, book);
    return book;
  }

  /** L'attività con questo titolo da cui riprendere: l'ultima completata o, se non ce n'è, l'ultima da fare. null se non c'è. */
  function find(tasks, title) {
    const used = bookOf(tasks).get(key(title));
    return used ? used.done || used.open : null;
  }

  /**
   * Quello che un'attività riporta: { duration, energy, list }, senza i campi già scelti o detti (`taken`: quelli a true).
   * La lista solo se l'attività ne aveva una, e se c'è ancora.
   */
  function details(task, lists, taken = {}) {
    const values = { duration: task.duration, energy: task.energy };
    const list = LS.ofTask(lists, task);
    if (list) values.list = list.id;
    FIELDS.forEach(field => { if (taken[field]) delete values[field]; });
    return values;
  }

  /* ---------- Mentre si scrive ---------- */

  /** 2 se il titolo comincia con quello che si è scritto, 1 se ogni parola scritta ne comincia una, nell'ordine; 0 se no. */
  function rankOf(title, typed) {
    if (title.startsWith(typed)) return 2;
    if (typed.replace(/ /g, '').length < RECALL.inside) return 0;
    const rest = title.split(' ');
    return typed.split(' ').every(word => {
      const at = rest.findIndex(other => other.startsWith(word));
      if (at === -1) return false;
      rest.splice(0, at + 1);
      return true;
    }) ? 1 : 0;
  }

  /**
   * I titoli già fatti da proporre mentre si scrive `typed`, al massimo tre: di ognuno l'ultima attività completata. Prima
   * quelli che cominciano così, poi quelli fatti più di una volta, poi i più recenti. Con il titolo già scritto intero non
   * c'è niente da proporre.
   */
  function suggest(tasks, typed) {
    const text = key(typed);
    const book = bookOf(tasks);
    if (text.replace(/ /g, '').length < RECALL.min || book.has(text)) return [];
    const found = [];
    book.forEach(used => {
      const rank = used.done ? rankOf(used.key, text) : 0;
      if (rank) found.push({ used, rank });
    });
    return found
      .sort((a, b) => b.rank - a.rank || (b.used.times > 1) - (a.used.times > 1) || (b.used.done.completedAt || 0) - (a.used.done.completedAt || 0))
      .slice(0, RECALL.shown)
      .map(({ used }) => used.done);
  }

  /* ---------- «Fai di nuovo» ---------- */

  /**
   * La stessa attività, da fare: titolo, durata, energia, avvisi, lista, nota e passi (tutti da fare). Senza giorno, ora né
   * ripetizione: si scelgono nel foglio. Quella completata non cambia.
   */
  function again(task, lists) {
    const { title, duration, energy, alerts = 1, lead = null } = T.editableFields(task);
    const list = LS.ofTask(lists, task);
    return { title, duration, energy, alerts, lead, list: list ? list.id : null, steps: ST.reset(ST.of(task)), note: NT.of(task) };
  }

  /* ---------- «Duplica» ---------- */

  /**
   * I campi del foglio di un'attività da fare, per farne un'altra uguale. I passi sono tutti da fare, e una ripetizione
   * ricomincia dalla prima volta. Un giorno già passato diventa oggi o, se si ripete, il prossimo della sua regola; una fine e una
   * scadenza già passate non ci sono più.
   */
  function copy(fields, today) {
    const { date, repeat, deadline } = fields;
    const late = Boolean(date) && date < today;
    const day = !late ? date : repeat && !repeat.from ? RP.onOrAfter(repeat, today) : today;
    return {
      ...fields,
      date: day,
      repeat: repeat ? RP.withEnd(repeat, repeat.until && repeat.until < day ? {} : { ...repeat, nth: 1 }) : null,
      deadline: deadline && deadline < today ? '' : deadline,
      steps: ST.reset(ST.fromSheet(fields.steps))
    };
  }

  /* ---------- Le frasi ---------- */

  const COPY = 'Copia: l\'originale resta com\'è'; // in cima al foglio di «Duplica»

  const lowerFirst = text => text.charAt(0).toLowerCase() + text.slice(1);

  /** ["45 min", "energia bassa", "lista «Spesa»"], solo per i campi che ci sono in `values`. */
  function parts(values, lists) {
    const list = LS.find(lists, values.list);
    return [
      values.duration && utils.formatDuration(values.duration),
      values.energy && 'energia ' + T.ENERGY[values.energy].label.toLowerCase(),
      list && 'lista «' + list.name + '»'
    ].filter(Boolean);
  }

  /**
   * "Come l'ultima volta: 45 min · energia bassa · lista «Spesa»". Per un titolo mai completato "Come quella per domani: …",
   * o "Come quella che hai già: …" se non ha un giorno. '' se quello che riporta (`values`) è uguale a com'era già (`plain`).
   */
  function line(task, values, plain, { lists, today }) {
    if (FIELDS.every(field => !(field in values) || values[field] === plain[field])) return '';
    const from = task.done ? 'Come l\'ultima volta'
      : task.date ? 'Come quella per ' + lowerFirst(utils.formatDateLabel(task.date, today)) : 'Come quella che hai già';
    return from + ': ' + parts(values, lists).join('\u00a0· ');
  }

  /** Lo stesso testo, per il lettore dello schermo: le virgole al posto dei punti. */
  const spoken = text => text.replace(/\u00a0· /g, ', ');

  /** "Aggiungi anche la nota e i 6 passi": quello che l'ultima volta c'era in più; '' se non c'era niente. */
  function extraText({ note, steps }) {
    const count = steps.length;
    const what = [note && 'la nota', count && (count === 1 ? 'il passo' : 'i ' + count + ' passi')].filter(Boolean);
    return what.length ? 'Aggiungi anche ' + what.join(' e ') : '';
  }

  /** "Di nuovo · fatta ieri": in cima al foglio di «Fai di nuovo». */
  function againText(task, today) {
    const day = Number.isFinite(task.completedAt) ? utils.todayISO(task.completedAt) : null;
    return 'Di nuovo' + (day ? '\u00a0· fatta ' + lowerFirst(utils.formatDateLabel(day, today)) : '');
  }

  Aura.recall = { RECALL, key, find, details, suggest, again, copy, COPY, line, spoken, extraText, againText };
})(window.Aura = window.Aura || {});
