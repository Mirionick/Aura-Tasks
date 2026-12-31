/*
 * Aura Tasks — «Le tue settimane» (P-013, passo 13.5; specifica in docs/settimane.md): com'è andata una settimana, questa
 * o una di prima. Solo funzioni pure: quali settimane ci sono, il confronto con quella prima, i grafici, le frasi, le
 * abitudini tenute e le attività di ogni lista. Niente DOM, niente localStorage: l'interfaccia sta in js/ui-weeks.js.
 * Nessun numero si tiene a parte: tutto viene dal registro (stats) e dalle abitudini (js/habits.js), quindi «Svuota» non
 * toglie niente e le settimane di prima di questo passo ci sono già.
 * Si dice solo quello che c'è stato: quello che manca, o una settimana con meno di quella prima, non è un rimprovero.
 */
(function (Aura) {
  'use strict';

  const { utils, lists: LS, points: P, agenda: AG, planner: PL, motivation: Mo, habits: H } = Aura;

  /** «La tua settimana migliore» si dice solo con almeno altre due settimane in cui è stato completato qualcosa. */
  const RECORD_OVER = 2;

  const addWeeks = (monday, count) => utils.addDays(monday, 7 * count);
  const hasAny = week => week.done > 0 || week.focus > 0;

  /* ---------- Quali settimane ---------- */

  /** I lunedì tra cui ci si muove: `first`, la settimana della prima cosa nel registro, e `last`, questa. */
  function bounds(stats, today) {
    const days = stats.days || {};
    const focus = stats.focus || {};
    const first = Object.keys(days).filter(day => days[day].done > 0)
      .concat(Object.keys(focus).filter(day => focus[day] > 0))
      .reduce((min, day) => (day < min ? day : min), today);
    return { first: AG.mondayOf(first), last: AG.mondayOf(today) };
  }

  /** Il lunedì a cui porta una freccia (`step` -1 o 1): la settimana accanto, senza uscire da bounds(). */
  function move(stats, monday, step, today) {
    const { first, last } = bounds(stats, today);
    const target = addWeeks(monday, step);
    if (target < first) return first;
    return target > last ? last : target;
  }

  /** La settimana con cui si apre il foglio: la scorsa o, se è vuota, l'ultima di prima con qualcosa. null se non ce n'è. */
  function startWeek(stats, today) {
    const { first, last } = bounds(stats, today);
    for (let monday = addWeeks(last, -1); monday >= first; monday = addWeeks(monday, -1)) {
      if (hasAny(Mo.weekFrom(stats, monday))) return monday;
    }
    return null;
  }

  /** La riga in fondo a «La tua settimana», che apre il foglio: { tag, text }. null se prima di questa non c'è niente. */
  function entry(stats, today) {
    const text = Mo.lastWeekText(Mo.lastWeek(stats, today));
    if (text) return { tag: 'Settimana scorsa', text };
    return startWeek(stats, today) ? { tag: 'Le tue settimane', text: 'Riguarda quelle di prima' } : null;
  }

  /**
   * Aura propone la settimana scorsa? Una volta sola per settimana, e solo se c'è qualcosa da raccontare. `shownOn` è il
   * giorno in cui l'ha proposta l'ultima volta (prefs.avatar.weekOn), oppure null.
   */
  function isDue(stats, shownOn, today) {
    const shown = shownOn && AG.mondayOf(shownOn) === AG.mondayOf(today);
    return !shown && hasAny(Mo.lastWeek(stats, today));
  }

  /** «Questa settimana», «Settimana scorsa», «3 settimane fa». */
  function whenText(monday, today) {
    const weeks = Math.round(utils.daysBetween(monday, AG.mondayOf(today)) / 7);
    if (weeks < 2) return weeks < 1 ? 'Questa settimana' : 'Settimana scorsa';
    return utils.formatNumber(weeks) + ' settimane fa';
  }

  /* ---------- Attività e focus ---------- */

  const MEASURES = [
    { key: 'done', title: 'Attività completate', format: utils.formatNumber, label: 'attività' },
    { key: 'focus', title: 'Minuti di focus', format: utils.formatDuration, label: 'di focus' }
  ];

  /** Il confronto con la settimana prima: quanto in più, oppure uguale; se è meno, soltanto quant'era. */
  function compareText(value, before, format) {
    const text = number => format(number).replace(/ /g, '\u00a0'); // «4 h 10 min» non si divide a fine riga
    if (value > before) return text(value - before) + ' in più della settimana prima';
    return value === before ? 'Come la settimana prima' : 'La settimana prima: ' + text(before);
  }

  /** I riquadri in cima, solo per quello che c'è stato: [{ key, value, label, note }]. Dopo una settimana vuota niente confronto. */
  function tiles(week, previous) {
    return MEASURES.filter(({ key }) => week[key] > 0).map(({ key, format, label }) => ({
      key,
      value: format(week[key]),
      label,
      note: hasAny(previous) ? compareText(week[key], previous[key], format) : ''
    }));
  }

  /**
   * I grafici, uno per misura e solo per quello che c'è stato: [{ key, title, label, bars }]. Una colonna per giorno,
   * { letter, value, share, isToday, isBest }: `share` va da 0 a 1, il giorno più alto. Un giorno che deve ancora venire ha
   * un puntino, come sotto il cielo. `label` è quello che ne dice il lettore di schermo.
   */
  function charts(week, today) {
    return MEASURES.filter(({ key }) => week[key] > 0).map(({ key, title }) => {
      const top = Math.max(...week.days.map(entry => entry[key]));
      const past = week.days.filter(entry => entry.day <= today || entry[key] > 0);
      return {
        key,
        title,
        label: title + ': ' + past.map(entry => Mo.dayName(entry.day) + ' ' + entry[key]).join(', ') + '.',
        bars: week.days.map(entry => ({
          letter: entry.letter,
          value: past.includes(entry) ? String(entry[key]) : '·',
          share: entry[key] / top,
          isToday: entry.day === today,
          isBest: key === 'done' && week.activeDays > 1 && entry.day === week.best
        }))
      };
    });
  }

  /** Nessun'altra settimana ha avuto tante attività completate, e ce ne sono abbastanza per dirlo. */
  function isRecord(stats, week) {
    const totals = new Map();
    Object.keys(stats.days || {}).forEach(day => {
      const monday = AG.mondayOf(day);
      if (monday !== week.start) totals.set(monday, (totals.get(monday) || 0) + stats.days[day].done);
    });
    const others = Array.from(totals.values()).filter(done => done > 0);
    return others.length >= RECORD_OVER && others.every(done => done < week.done);
  }

  /** «La tua settimana migliore», in evidenza sotto i riquadri; '' se non lo è. */
  function recordText(stats, week) {
    if (!week.done || !isRecord(stats, week)) return '';
    return week.isCurrent ? 'È già la tua settimana migliore' : 'La tua settimana migliore';
  }

  /** Le frasi sotto i riquadri: in quanti giorni e il giorno migliore, quando hanno senso. */
  function notes(week) {
    const { activeDays, best, isCurrent } = week;
    const lines = [];
    if (activeDays === 7) lines.push('Hai completato qualcosa ogni giorno.');
    else if (activeDays > 1 && !isCurrent) lines.push('Hai completato qualcosa in ' + activeDays + ' giorni su 7.');
    if (activeDays > 1) {
      const { done } = week.days.find(entry => entry.day === best);
      lines.push((isCurrent ? 'Finora il giorno migliore è ' : 'Il giorno migliore è stato ') + Mo.dayName(best) + ', con ' + utils.formatNumber(done) + ' attività.');
    }
    return lines;
  }

  /** Al posto di tutto il resto, in una settimana senza niente. */
  function emptyText(isCurrent) {
    return isCurrent
      ? { title: 'Una settimana tutta da scrivere', text: 'Quello che completi da adesso compare qui.' }
      : { title: 'Una settimana di pausa', text: 'In questi giorni non c\'è niente di segnato, e va bene così.' };
  }

  /* ---------- Abitudini e liste ---------- */

  /**
   * Le abitudini fatte almeno una volta nella settimana: [{ series, title, days, countText, isKept, text }]. `histories`
   * viene da Aura.habits.histories() con tutta la storia; `days` è lo stato di ogni giorno ('done', 'missed', 'open' o null),
   * `isKept` se sono state fatte tutte le volte. Una volta conta nel giorno per cui era, come nei pallini di Motivazione.
   */
  function habitRows(histories, week, today) {
    const until = utils.addDays(week.start, 6);
    const rows = [];
    histories.forEach(({ habit, series, history }) => {
      const turns = history.filter(turn => turn.day >= week.start && turn.day <= until);
      const past = turns.filter(turn => turn.state !== 'open');
      const done = past.filter(turn => turn.state === 'done').length;
      if (!done) return;
      const stateOn = day => {
        const states = turns.filter(turn => turn.day === day).map(turn => turn.state);
        return ['done', 'open', 'missed'].find(state => states.includes(state)) || null;
      };
      rows.push({
        series,
        title: habit.title,
        days: week.days.map(entry => stateOn(entry.day)),
        countText: done + ' su ' + past.length,
        isKept: done === past.length,
        text: H.dotsText(turns, today)
      });
    });
    return rows;
  }

  /**
   * Quante attività completate per ogni lista, dalla più usata, e in fondo quelle senza: [{ id, name, color, count, share }],
   * con `share` da 0 a 1. Il periodo va da `start` a `end` (senza, una settimana) e `done` è quante sono in tutto: vale
   * anche per un anno (js/year.js). La lista sta nel completamento (Aura.points.keepLists), quindi vale anche dopo «Svuota»;
   * quelle di una lista eliminata sono senza lista, come ovunque. Senza nessuna attività in una lista, un elenco vuoto.
   */
  function listRows(stats, lists, { start, end = utils.addDays(start, 6), done }) {
    const events = P.doneOf(stats);
    const counts = new Map(lists.map(list => [list.id, 0]));
    Object.keys(events).forEach(id => {
      const { day, list } = events[id];
      if (day >= start && day <= end && counts.has(list)) counts.set(list, counts.get(list) + 1);
    });
    const rows = lists.filter(list => counts.get(list.id) > 0)
      .map(list => ({ id: list.id, name: list.name, color: LS.colorOf(list), count: counts.get(list.id) }))
      .sort((a, b) => b.count - a.count);
    if (!rows.length) return [];
    const rest = done - rows.reduce((sum, row) => sum + row.count, 0);
    if (rest > 0) rows.push({ id: null, name: 'Senza lista', color: null, count: rest });
    const top = Math.max(...rows.map(row => row.count));
    return rows.map(row => ({ ...row, share: row.count / top }));
  }

  /* ---------- Tutto insieme ---------- */

  /**
   * In fondo, guardando questa settimana o la scorsa, se ci sono almeno due attività senza data (P-015, passo 15.2):
   * "Pianifica 4 attività senza data". '' se non serve: più indietro si va solo a riguardare.
   */
  function planText(tasks, monday, today) {
    const count = PL.waiting(tasks).length;
    return monday >= addWeeks(AG.mondayOf(today), -1) && count >= PL.PLAN.min ? PL.weekText(count) : '';
  }

  /**
   * La settimana del lunedì `monday`, pronta da disegnare. `histories` è la storia delle abitudini (vedi habitRows).
   * - range, when: «7 – 13 dicembre», «Settimana scorsa»; hasBefore, hasAfter: se le frecce portano da qualche parte;
   * - tiles, record, notes, charts, habits, lists: le parti del foglio, vuote se non c'è niente da dire;
   * - empty: titolo e frase al posto delle parti, se la settimana è vuota; altrimenti null;
   * - plan: il testo del pulsante in fondo (planText), vuoto se non serve;
   * - say: quello che il lettore di schermo dice arrivandoci con una freccia.
   */
  function describe({ tasks = [], stats, lists }, monday, today, histories) {
    const { first, last } = bounds(stats, today);
    const week = { ...Mo.weekFrom(stats, monday), isCurrent: monday === last };
    const found = hasAny(week);
    const range = AG.weekTitle(monday, today);
    const when = whenText(monday, today);
    const numbers = tiles(week, Mo.weekFrom(stats, addWeeks(monday, -1)));
    const empty = found ? null : emptyText(week.isCurrent);
    return {
      range,
      when,
      hasBefore: monday > first,
      hasAfter: monday < last,
      tiles: numbers,
      record: recordText(stats, week),
      notes: notes(week),
      charts: charts(week, today),
      habits: found ? habitRows(histories, week, today) : [],
      lists: listRows(stats, lists, week),
      empty,
      plan: planText(tasks, monday, today),
      say: when + ', ' + range + ': ' + (empty ? empty.title.toLowerCase() : numbers.map(tile => tile.value + ' ' + tile.label).join(' e ')) + '.'
    };
  }

  Aura.weeks = {
    bounds, move, startWeek, entry, isDue, whenText, compareText, tiles, charts, isRecord, recordText, notes, emptyText, habitRows, listRows,
    planText, describe
  };
})(window.Aura = window.Aura || {});
