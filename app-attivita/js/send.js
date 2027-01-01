/*
 * Aura Tasks — «Invia» (P-015, passo 15.3; specifica in docs/invia.md): un'attività, una lista o un giorno scritti come un
 * messaggio, da mandare a chi si vuole. Qui il testo e le frasi; il foglio, la condivisione e la copia sono in js/ui-send.js.
 * Il testo è per chi lo legge, ma js/many.js lo sa rileggere: incollato in un'altra Aura torna un'attività per riga, con il
 * giorno, l'ora, la nota e i passi. Niente «oggi» né «domani»: chi riceve può leggere dopo. Solo funzioni pure, niente DOM.
 */
(function (Aura) {
  'use strict';

  const { utils, repeat: RP, steps: ST, note: NT, tasks: T, lists: LS, deadline: DL, agenda: A, checklist: CK, aisles: AI } = Aura;

  const SEND = { recent: 7 }; // di una lista, quelle già fatte da mandare sono degli ultimi sette giorni
  const INDENT = '  ';        // la nota e i passi stanno sotto la loro attività
  const BOX = { open: '☐ ', done: '☑ ' };

  const lower = text => text.charAt(0).toLowerCase() + text.slice(1);

  /* ---------- Una riga ---------- */

  /**
   * Quando: "venerdì 18 dicembre alle 15:00", "ogni giovedì alle 18:00"; dentro il suo giorno (`inDay`) solo "alle 15:00". Con
   * una scadenza (P-021), "entro venerdì 18 dicembre", dopo il giorno in cui si fa se è un altro. '' senza data, e per un
   * giorno passato: a chi riceve interessa che è da fare.
   */
  function whenText(task, today, inDay = false) {
    const { date, time, repeat } = task;
    const hour = time ? 'alle ' + time : '';
    const due = DL.of(task);
    const last = due && due >= today ? 'entro ' + A.dayLong(due, today) : '';
    if (inDay) return [hour, last && due !== date ? last : ''].filter(Boolean).join(', ');
    if (!repeat && (!date || date < today)) return last;
    const day = repeat ? lower(RP.label(repeat, today).replace(/ \([^)]*\)/, '')) : A.dayLong(date, today); // senza «(a febbraio l'ultimo)»
    if (last && due === date) return [last, hour].filter(Boolean).join(' ');
    return [[day, hour].filter(Boolean).join(' '), last].filter(Boolean).join(', ');
  }

  /** Il titolo senza i due punti in fondo: rileggendolo sembrerebbe il titolo di un elenco. */
  const titleOf = task => task.title.replace(/\s*[:：]+\s*$/, '') || task.title;

  /** Sotto un'attività: la nota, con le righe dopo la prima rientrate, e i passi. `done`: anche quelli già fatti. */
  function under(task, { notes, done }, indent) {
    const [first, ...rest] = notes ? NT.of(task).split('\n').map(line => line.trim()).filter(Boolean) : [];
    const note = first ? [indent + 'Nota: ' + first].concat(rest.map(line => INDENT + line)) : [];
    const steps = ST.of(task).filter(step => done || !step.done);
    return note.concat(steps.map(step => INDENT + (step.done ? BOX.done : BOX.open) + step.title));
  }

  /** Un'attività in una riga: "Dentista, venerdì 18 dicembre alle 15:00"; dentro il suo giorno, "Dentista alle 15:00". */
  function line(task, today, inDay) {
    const title = titleOf(task);
    const when = whenText(task, today, inDay);
    const comma = when && !inDay && /[\p{L}\p{N})»"]$/u.test(title) ? ',' : ''; // «Chi porta il vino?» resta com'è
    return title + comma + (when ? ' ' + when : '');
  }

  /** In un elenco: la sua riga con il trattino, e sotto la nota e i passi. */
  const item = (task, today, inDay, options) => ['- ' + line(task, today, inDay)].concat(under(task, options, INDENT));

  /* ---------- Il testo ---------- */

  /** I titoli già fatti, dal primo completato, ognuno una volta sola: una che si ripete può esserci più volte. */
  function doneTitles(tasks) {
    const sorted = tasks.slice().sort((a, b) => (a.completedAt || 0) - (b.completedAt || 0));
    return Array.from(new Set(sorted.map(titleOf)));
  }

  const hasNote = task => NT.of(task) !== '';

  /**
   * Un elenco: { text, open, notes, done }. `open`, `notes` e `done` dicono quante sono da fare, quante hanno una nota e
   * quante già fatte ci sono, anche se nel testo non si mettono. Senza niente da fare le già fatte ci sono comunque. Con
   * `options.tick`, una lista da spuntare (P-016), le parole sono le sue, «Già spuntate:», «5 cose», e c'è anche `tick`.
   */
  function listed(title, tasks, finished, today, inDay, options) {
    const tick = options.tick === true;
    const already = tick ? 'spuntate' : 'fatte';
    const done = doneTitles(finished).map(name => '- ' + name);
    const blocks = [];
    if (tasks.length) blocks.push([title + ':'].concat(...tasks.map(task => item(task, today, inDay, options))));
    if (done.length && (options.done || !tasks.length)) blocks.push([(tasks.length ? 'Già ' : title + ', già ') + already + ':'].concat(done));
    return {
      text: blocks.map(rows => rows.join('\n')).join('\n\n'),
      open: tasks.length, notes: tasks.filter(hasNote).length, done: done.length, ...(tick ? { tick } : {})
    };
  }

  /**
   * Un'attività da sola: la sua riga, la nota e tutti i passi, anche quelli già fatti. `options.notes`: con la nota.
   * Restituisce come le altre { text, open, notes, done }.
   */
  function ofTask(task, today, { notes = true } = {}) {
    const rows = [line(task, today, false)].concat(under(task, { notes, done: true }, ''));
    return { text: rows.join('\n'), open: 1, notes: hasNote(task) ? 1 : 0, done: 0 };
  }

  /**
   * Una lista: prima quelle con un giorno, in ordine, poi quelle con una scadenza e le altre; e quelle fatte negli ultimi sette giorni. Di una da
   * spuntare anche le sue cose, nell'ordine in cui si vedono, e tutte le spuntate; `items` sono quelle di tutte le liste.
   */
  function ofList(list, tasks, today, { notes = false, done = false, items = [] } = {}) {
    const mine = LS.only(tasks, list);
    const open = mine.filter(task => !task.done);
    const dated = open.filter(task => task.date).sort(T.compareByDate);
    const loose = open.filter(task => !task.date && !DL.of(task)).sort(T.compareByPlace);
    const due = open.filter(task => !task.date && DL.of(task)).sort(DL.byDeadline(T.compareByPlace));
    const from = utils.addDays(today, 1 - SEND.recent);
    const finished = mine.filter(task => task.done && Number.isFinite(task.completedAt) && utils.todayISO(task.completedAt) >= from);
    const things = CK.ofList(items, list.id);
    const got = things.got.map(({ title, got: completedAt }) => ({ title, completedAt }));
    return listed(list.name, dated.concat(due, loose, AI.inOrder(list, things.open)), finished.concat(got), today, false, { notes, done, tick: LS.isTick(list) });
  }

  /**
   * Un giorno dell'Agenda, nello stesso ordine: prima quelle senza ora. Ci sono anche quelle che si ripetono e tornano lì, e in
   * fondo quelle che scadono quel giorno.
   * Con una lista scelta (`list`) solo le sue, e il titolo la dice: "Casa, venerdì 18 dicembre".
   */
  function ofDay(day, tasks, today, { list = null, notes = false, done = false } = {}) {
    const mine = LS.only(tasks, list);
    // Quelle che si ripetono e tornano lì: quella volta i loro passi ripartono
    const back = (day > today ? A.returnsByDay(mine, today, day)[day] || [] : []).map(task => ST.withSteps(task, ST.reset(task.steps)));
    const open = mine.filter(task => !task.done && task.date === day).concat(back);
    const untimed = open.filter(task => !task.time).sort(T.compareByPlace);
    const timed = open.filter(task => task.time).sort(T.compareByTime);
    const due = A.dueOn(mine, day);
    // Di oggi le completate oggi, come in Focus; degli altri giorni quelle che l'Agenda mostra lì
    const finished = day === today ? T.completedOn(mine, today) : mine.filter(task => task.done && A.doneDay(task) === day);
    const label = A.dayLong(day, today);
    return listed(list ? list.name + ', ' + label : utils.capitalize(label), untimed.concat(timed, due), finished, today, true, { notes, done });
  }

  /* ---------- Le frasi ---------- */

  /** Quante attività ci sono in un elenco: "5 attività"; senza niente da fare, "3 già fatte". Da spuntare: "5 cose", "3 già spuntate". */
  function countText({ open, done, tick = false }) {
    if (open) return tick ? CK.countText(open) : open + ' attività';
    return done + ' già ' + (tick ? 'spuntat' : 'fatt') + (done === 1 ? 'a' : 'e');
  }

  /** I due pulsanti sotto il testo: "Con la nota", "Con le note (2)"; "Con quella già fatta", "Con quelle già spuntate (3)". */
  const notesText = count => (count === 1 ? 'Con la nota' : 'Con le note\u00a0(' + count + ')');
  function doneText(count, tick = false) {
    const word = tick ? 'spuntat' : 'fatt';
    return count === 1 ? 'Con quella già ' + word + 'a' : 'Con quelle già ' + word + 'e\u00a0(' + count + ')';
  }

  Aura.send = { SEND, whenText, ofTask, ofList, ofDay, countText, notesText, doneText };
})(window.Aura = window.Aura || {});
