/*
 * Aura Tasks — dare un giorno alle attività senza data (P-015, passo 15.2; specifica in docs/pianificale.md). Una alla
 * volta, nello stesso foglio di «Rimettiamoci in pari» (js/ui-catchup.js). Qui: quali attività, i prossimi giorni con quanto
 * è già pieno ognuno, «Scegli tu» che le mette nei più liberi, com'è venuta la settimana, e le frasi. Spostare, eliminare e
 * tornare indietro sono quelli di js/catchup.js. Solo funzioni pure: `now` (ms o Date) è sempre un parametro. Niente DOM.
 */
(function (Aura) {
  'use strict';

  const { utils, tasks: T, lists: LS, deadline: DL, avatar: AV, agenda: A, catchUp: C } = Aura;

  const PLAN = {
    min: 2,       // «Pianificale» accanto a «Da pianificare»: per una sola basta «Metti a…»
    days: 7,      // i giorni da toccare, da oggi
    full: 8 * 60, // minuti: da qui in su la barra di un giorno è piena
    morning: 9    // per «Scegli tu», le ore di oggi passate da quest'ora sono già prese
  };

  const find = (tasks, id) => tasks.find(task => task.id === id) || null;

  /**
   * Le attività senza giorno: prima quelle con una scadenza, dalla più vicina (P-021, passo 21.1), poi le altre come in «Da
   * pianificare». Con una lista scelta (`list`), solo le sue.
   * `today` qui non conta: c'è perché js/ui-catchup.js le chiede allo stesso modo di quelle in ritardo.
   */
  const waiting = (tasks, today, list = null) => A.unplanned(LS.only(tasks, list)).sort(DL.byDeadline(T.compareByPlace));

  /* ---------- I prossimi giorni ---------- */

  const nextDays = today => Array.from({ length: PLAN.days }, (_, i) => utils.addDays(today, i));

  /** Quanti minuti sono già presi in ognuno dei giorni `dates`: le attività da fare, e quelle che si ripetono e tornano lì. */
  function loads(tasks, dates, today) {
    const open = A.openByDay(tasks);
    const back = A.returnsByDay(tasks, today);
    return dates.map(date => T.totalMinutes((open[date] || []).concat(back[date] || [])));
  }

  // «2 h 30 min»: a capo, se proprio serve, solo tra le ore e i minuti
  const lengthOf = minutes => utils.formatDuration(minutes).replace(/([0-9]) /g, '$1\u00a0');

  /**
   * I sette giorni da toccare: [{ date, label: "Oggi" | "Domani" | "Sab 19", text: "2 h 30 min" | "libero", spoken, share }].
   * `spoken` è quello che dice il lettore di schermo ("già 2 h 30 min"), `share` quanto è pieno, da 0 a 1.
   */
  function dayChoices(tasks, today) {
    const dates = nextDays(today);
    return loads(tasks, dates, today).map((minutes, i) => ({
      date: dates[i],
      label: utils.capitalize(A.dayShort(dates[i], today)),
      text: minutes ? lengthOf(minutes) : 'libero',
      spoken: minutes ? 'già ' + lengthOf(minutes) : 'libero',
      share: Math.min(1, minutes / PLAN.full)
    }));
  }

  /* ---------- Le risposte ---------- */

  /** «Senza data»: resta com'è, e in questo giro non si chiede più. */
  const keep = (tasks, id) => ({ tasks, step: { kind: 'keep', id, changes: [] } });

  /**
   * «Scegli tu»: le attività `ids` che non hanno ancora un giorno, una dopo l'altra, ognuna nel più libero dei prossimi
   * sette, a parità nel primo, e mai dopo la sua scadenza. Di oggi contano come prese anche le ore già passate; dalle 18 oggi non
   * si propone più.
   */
  function spread(tasks, ids, now) {
    const today = utils.todayISO(now);
    const clock = new Date(now);
    const evening = clock.getHours() >= AV.AVATAR.eveningHour;
    const dates = nextDays(today).slice(evening ? 1 : 0);
    const taken = loads(tasks, dates, today);
    if (!evening) taken[0] += Math.max(0, clock.getHours() * 60 + clock.getMinutes() - PLAN.morning * 60);
    const changes = [];
    const next = ids.reduce((list, id) => {
      const task = find(list, id);
      if (!task || task.done || task.date) return list;
      const inTime = taken.filter((minutes, i) => !DL.of(task) || dates[i] <= DL.of(task)); // i giorni sono in ordine: sono i primi
      const freest = inTime.indexOf(Math.min(...inTime));
      const { tasks: moved, step } = C.move(list, id, dates[freest], now);
      if (!step) return list;
      taken[freest] += task.duration;
      changes.push(...step.changes);
      return moved;
    }, tasks);
    return { tasks: next, step: changes.length ? { kind: 'all', changes } : null };
  }

  /* ---------- Com'è venuta la settimana ---------- */

  /**
   * Alla fine: { days, later }. `days` sono i sette giorni di dayChoices(), ognuno con `added`, i titoli delle attività che
   * queste risposte (`steps`) hanno messo lì; `later` i giorni più avanti, scelti con «Altro giorno»: [{ date, label, added }].
   */
  function week(tasks, steps, today) {
    const moved = new Set(steps.flatMap(step => step.changes.map(change => change.id)));
    const placed = tasks.filter(task => moved.has(task.id) && !task.done && task.date).sort(T.compareByDate);
    const days = dayChoices(tasks, today)
      .map(day => ({ ...day, added: placed.filter(task => task.date === day.date).map(task => task.title) }));
    const later = [];
    placed.filter(task => task.date > days[days.length - 1].date).forEach(task => {
      const last = later[later.length - 1];
      if (last && last.date === task.date) last.added.push(task.title);
      else later.push({ date: task.date, label: utils.capitalize(A.dayShort(task.date, today)), added: [task.title] });
    });
    return { days, later };
  }

  /* ---------- Le frasi ---------- */

  /** Da quanto è lì: "Aggiunta oggi", "Aggiunta ieri", "Aggiunta 3 settimane fa". */
  function addedText(task, today) {
    if (!Number.isFinite(task.createdAt)) return '';
    const days = utils.daysBetween(utils.todayISO(task.createdAt), today);
    return 'Aggiunta ' + (days < 1 ? 'oggi' : days === 1 ? 'ieri' : C.agoText(days));
  }

  /** Sotto il titolo: "Aggiunta 3 settimane fa"; con una scadenza conta di più quella, "Scade venerdì". */
  const whenText = (task, today) => DL.aloneText(task, today) || addedText(task, today);

  /** Che cosa è successo all'attività di prima: "per sab 19", "resta senza data", "già fatta, +20 punti", "5 nei giorni più liberi". */
  function answerText(step, today) {
    if (step.kind === 'keep') return 'resta senza data';
    if (step.kind === 'all') return step.changes.length + (step.changes.length === 1 ? ' nel giorno più libero' : ' nei giorni più liberi');
    return C.answerText(step, today);
  }

  /** Quello che dice il lettore di schermo di un'attività: "2 di 7: Comprare il latte. Aggiunta 3 giorni fa, 30 min, lista Casa." */
  function sayText(task, { position, total, today, list = null }) {
    const parts = [whenText(task, today), utils.formatDuration(task.duration), list ? 'lista ' + list.name : ''].filter(Boolean);
    return position + ' di ' + total + ': ' + task.title + '. ' + utils.capitalize(parts.join(', ')) + '.';
  }

  /** Alla fine: "1 per oggi, 3 per i prossimi giorni e 1 senza data." */
  function summaryText(steps, today) {
    const one = (date, change) => ({ kind: 'move', date, changes: [change] });
    return C.summaryText(steps.flatMap(step => {
      if (step.kind === 'keep') return [one(null, step)];
      return step.kind === 'all' ? step.changes.map(change => one(change.after.date, change)) : [step];
    }), today);
  }

  /** Con una lista scelta, quelle senza data che non sono sue: "Fuori da «Lavoro» ne restano 2 senza data." */
  const elsewhereText = (count, list) => C.elsewhereText(count, list, 'senza data');

  /** L'avviso dopo aver chiuso il foglio prima della fine: "Sistemate 3 attività · ne restano 4 senza data". */
  const closedText = (steps, left) => C.closedText(steps.filter(step => step.kind !== 'keep'), left) + (left ? ' senza data' : '');

  /** Il pulsante in fondo a «Le tue settimane»: "Pianifica 4 attività senza data". */
  const weekText = count => 'Pianifica ' + utils.formatNumber(count) + ' attività senza\u00a0data';

  Aura.planner = {
    PLAN, waiting, nextDays, loads, dayChoices, keep, spread, week, whenText, answerText, sayText, summaryText, elsewhereText, closedText, weekText
  };
})(window.Aura = window.Aura || {});
