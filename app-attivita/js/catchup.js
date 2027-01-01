/*
 * Aura Tasks — rimettersi in pari con le attività in ritardo (P-014, passo 14.2; specifica in docs/in-pari.md).
 * Una attività alla volta, una risposta con un tocco. Qui: quali attività e in che ordine, i giorni da proporre e quante ne
 * hanno già, che cosa cambia ogni risposta, come si torna indietro, e le frasi. Il foglio sta in js/ui-catchup.js, la proposta
 * nella striscia di Focus in js/ui-avatar.js. Solo funzioni pure: `now` (ms o Date) è sempre un parametro. Niente DOM.
 */
(function (Aura) {
  'use strict';

  const { utils, repeat: RP, steps: ST, deadline: DL, vacation: V, tasks: T, lists: LS, avatar: AV, agenda: A, organize: O } = Aura;

  const CATCHUP = {
    min: 2,             // «Sistemale» accanto a «In ritardo»: con una sola attività basta il gesto sulla card
    propose: 3,         // da quante attività in ritardo lo propone Aura
    weekdays: [1, 3, 6] // i giorni utili dopo domani: lunedì, mercoledì e sabato
  };

  /* ---------- Quali attività ---------- */

  const isLate = (task, today) => Boolean(task) && !task.done && Boolean(task.date) && task.date < today;

  /** Le attività in ritardo, come in Focus: dalla più vecchia. Con una lista scelta (`list`), solo le sue. */
  function overdue(tasks, today, list = null) {
    return LS.only(tasks, list).filter(task => isLate(task, today)).sort(T.compareByDate);
  }

  /**
   * Se Aura lo propone adesso: almeno tre attività in ritardo, una volta al giorno (`lateOn`, l'ultimo giorno in cui l'ha
   * fatto) e mai la sera, quando chiede com'è andata e non parla di quello che è rimasto (P-002).
   */
  function isDue(tasks, lateOn, now) {
    const today = utils.todayISO(now);
    return lateOn !== today && new Date(now).getHours() < AV.AVATAR.eveningHour && overdue(tasks, today).length >= CATCHUP.propose;
  }

  /* ---------- I giorni da proporre ---------- */

  /**
   * I due giorni dopo «Oggi» e «Domani»: i primi due tra lunedì, mercoledì e sabato, da dopodomani. Di venerdì, con il sabato
   * già in «Domani», la domenica e il lunedì.
   */
  function usefulDays(today) {
    const days = [];
    for (let ahead = 2; days.length < 2; ahead++) {
      const date = utils.addDays(today, ahead);
      const weekday = RP.weekdayOf(date);
      if (CATCHUP.weekdays.includes(weekday) || (ahead === 2 && weekday === 7)) days.push(date);
    }
    return days;
  }

  /** Quanto è già pieno un giorno: "libero", "1 attività", "3 attività". */
  const busyText = count => (count ? utils.formatNumber(count) + ' attività' : 'libero');

  /** I quattro giorni da toccare: [{ date, label: "Oggi" | "Domani" | "Sab 19" | "Lun 21", text: "3 attività" }]. */
  function dayChoices(tasks, today) {
    const byDay = A.openByDay(tasks);
    return [today, utils.addDays(today, 1), ...usefulDays(today)].map(date => ({
      date,
      label: utils.capitalize(A.dayShort(date, today)),
      text: busyText((byDay[date] || []).length)
    }));
  }

  /* ---------- Le risposte ---------- */

  const find = (tasks, id) => tasks.find(task => task.id === id) || null;

  /**
   * L'attività va nel giorno `date`, o resta senza giorno (null). Cambia solo il giorno, come «Metti a…» (Aura.agenda.moveTask).
   * Per oggi se ne va anche l'ora, se è già passata: era quella di un altro giorno, e l'attività sembrerebbe ancora in ritardo.
   * Di una che si ripete l'ora resta, perché vale anche per le prossime volte.
   * Restituisce { tasks, step }: `step` serve a tornare indietro (revert) e a dire che cosa è successo; null se non cambia niente.
   */
  function move(tasks, id, date, now) {
    const before = find(tasks, id);
    const moved = A.moveTask(tasks, id, date, utils.todayISO(now));
    if (!moved.changed) return { tasks, step: null };
    const task = find(moved.tasks, id);
    const timeless = !task.repeat && T.isTimePassed(task, now);
    const result = timeless ? T.updateTask(moved.tasks, id, { ...T.editableFields(task), time: null }) : moved;
    return { tasks: result.tasks, step: { kind: 'move', date, timeless, changes: [{ id, before, after: find(result.tasks, id) }] } };
  }

  /**
   * «Salta questa volta», per un'attività che si ripete: torna nel suo prossimo giorno, con i passi da rifare. Se era l'ultima
   * (P-021, passo 21.2) esce, come con «Elimina»: `date` è null.
   */
  function skip(tasks, id, now) {
    const { tasks: next, previous, date, index } = T.skipOccurrence(tasks, id, utils.todayISO(now));
    if (!previous) return { tasks, step: null };
    return { tasks: next, step: { kind: 'skip', date, changes: [{ id, before: previous, after: find(next, id), index }] } };
  }

  /** «Elimina». */
  function remove(tasks, id) {
    const { tasks: next, removed, index } = T.removeTask(tasks, id);
    if (!removed) return { tasks, step: null };
    return { tasks: next, step: { kind: 'remove', changes: [{ id, before: removed, after: null, index }] } };
  }

  /** «Tutte a oggi»: le attività `ids` ancora in ritardo, ognuna come con «Oggi». */
  function moveAll(tasks, ids, now) {
    const today = utils.todayISO(now);
    const changes = [];
    const next = ids.reduce((list, id) => {
      if (!isLate(find(list, id), today)) return list;
      const result = move(list, id, today, now);
      if (result.step) changes.push(...result.step.changes);
      return result.tasks;
    }, tasks);
    return { tasks: next, step: changes.length ? { kind: 'all', date: today, changes } : null };
  }

  /** Un'attività in una riga di testo, per sapere se due sono uguali in ogni campo. */
  const asText = task => JSON.stringify(Object.keys(task).sort().map(key => [key, task[key]]));

  /**
   * «Indietro», e «Annulla» dopo aver chiuso il foglio: rimette le attività com'erano, in ogni campo. Una cambiata nel
   * frattempo, qui o su un altro dispositivo, riprende il giorno, l'ora e gli avvisi di prima e tiene il resto; se è stata
   * completata, eliminata o spostata ancora, resta com'è. Restituisce { tasks, count }: quante ne ha rimesse.
   */
  function revert(tasks, step) {
    let count = 0;
    const next = step.changes.slice().reverse().reduce((list, { id, before, after, index }) => {
      const current = find(list, id);
      let result = list;
      if (!after) {
        result = T.restoreTask(list, before, index);
      } else if (current && asText(current) === asText(after)) {
        result = list.map(task => (task.id === id ? before : task));
      } else if (current && !current.done && current.date === after.date && (current.time || null) === (after.time || null)) {
        const { title, duration, energy, repeat } = T.editableFields(current);
        const value = { ...T.editableFields(before), title, duration, energy, repeat };
        if (ST.same(ST.of(current), ST.of(after))) value.steps = ST.of(before); // rimessi da fare da «Salta questa volta»
        result = T.updateTask(list, id, value).tasks;
      }
      if (result !== list) count += 1;
      return result;
    }, tasks);
    return { tasks: next, count };
  }

  /* ---------- Le frasi ---------- */

  /** "3 giorni fa", "2 settimane fa", "4 mesi fa", con il numero attaccato alla sua parola; '' per ieri, che lo dice già il giorno. */
  function agoText(days) {
    if (days < 2) return '';
    if (days < 14) return days + '\u00a0giorni fa';
    if (days < 60) return Math.floor(days / 7) + '\u00a0settimane fa';
    return days < 365 ? Math.floor(days / 30) + '\u00a0mesi fa' : 'più di un anno fa';
  }

  /** La scadenza, quando non è il giorno che è già passato: "entro venerdì", "scade oggi"; '' se è quello, o se non c'è. */
  const dueText = (task, today) => (DL.of(task) && DL.of(task) !== task.date ? DL.dayText(DL.of(task), today) : '');

  /** Sotto il titolo: "Era per ieri alle 15:00", "Era per lun 14 · 3 giorni fa · entro venerdì", "Scadeva ieri". */
  function whenText(task, today) {
    const parts = [O.lateText(task, today) + (task.time ? ' alle ' + task.time : ''), agoText(utils.daysBetween(task.date, today)), dueText(task, today)];
    return parts.filter(Boolean).join(' · ');
  }

  /** Sotto «Salta questa volta»: "torna oggi", "torna lunedì", "torna lunedì 4 gennaio"; "è l'ultima volta" se non torna più. */
  function skipText(task, today) {
    const day = V.afterRest(task, RP.afterSkip(task.repeat, task.date, today));
    return day ? 'torna ' + RP.returnLabel(day, today) : 'è l\'ultima volta';
  }

  /**
   * Che cosa è successo all'attività di prima: "per oggi, senza ora", "per sab 19 · scade venerdì", "saltata, torna lunedì",
   * "già fatta, +20 punti"; di una ripetizione che finiva lì anche "era l'ultima volta" (step.ended).
   */
  function answerText(step, today) {
    if (step.kind === 'done') return 'già fatta, +' + step.points + ' punti' + (step.ended ? ' · ' + RP.endedText(step.ended) : '');
    if (step.kind === 'remove') return 'eliminata';
    if (step.kind === 'skip') return 'saltata, ' + (step.date ? 'torna ' + RP.returnLabel(step.date, today) : 'era l\'ultima volta');
    if (step.kind === 'all') return step.changes.length + ' per oggi';
    const due = DL.moveNote(step.changes[0].before, step.date, today);
    if (step.date === null) return 'senza data' + due;
    return 'per ' + A.dayShort(step.date, today) + (step.timeless ? ', senza ora' : '') + due;
  }

  /** Quello che dice il lettore di schermo di un'attività: "2 di 7: Comprare il latte. Era per lunedì 14 dicembre, 3 giorni fa, 30 min". */
  function sayText(task, { position, total, today, list = null }) {
    const days = utils.daysBetween(task.date, today);
    const was = DL.of(task) === task.date ? 'Scadeva ' : 'Era per ';
    const parts = [was + (days === 1 ? 'ieri' : A.dayWords(task.date, today)) + (task.time ? ' alle ' + task.time : '')];
    if (days > 1) parts.push(agoText(days));
    if (dueText(task, today)) parts.push(dueText(task, today));
    parts.push(utils.formatDuration(task.duration));
    if (list) parts.push('lista ' + list.name);
    if (task.repeat) parts.push('si ripete');
    return position + ' di ' + total + ': ' + task.title + '. ' + parts.join(', ') + '.';
  }

  /** Quante per oggi, per i giorni dopo e così via, da tutte le risposte. */
  function tally(steps, today) {
    const total = { today: 0, later: 0, someday: 0, done: 0, removed: 0 };
    steps.forEach(step => {
      if (step.kind === 'done') total.done += 1;
      else if (step.kind === 'remove' || (step.kind === 'skip' && !step.date)) total.removed += 1;
      else total[step.date === null ? 'someday' : step.date > today ? 'later' : 'today'] += step.changes.length;
    });
    return total;
  }

  /** Quante attività hanno avuto una risposta. Senza cambiamenti ce n'è comunque una: «Già fatta», o lasciata senza data. */
  const answered = steps => steps.reduce((sum, step) => sum + (step.changes.length || 1), 0);

  /** Alla fine: "3 per oggi, 2 per i prossimi giorni, 1 senza data e 1 già fatta." */
  function summaryText(steps, today) {
    const count = tally(steps, today);
    const parts = [
      [count.today, 'per oggi', 'per oggi'],
      [count.later, 'per i prossimi giorni', 'per i prossimi giorni'],
      [count.someday, 'senza data', 'senza data'],
      [count.done, 'già fatta', 'già fatte'],
      [count.removed, 'eliminata', 'eliminate']
    ].filter(([n]) => n).map(([n, one, many]) => n + '\u00a0' + (n === 1 ? one : many)); // il numero resta con la sua parola
    if (!parts.length) return '';
    return (parts.length === 1 ? parts[0] : parts.slice(0, -1).join(', ') + ' e ' + parts[parts.length - 1]) + '.';
  }

  /** Alla fine, quanto c'è da fare oggi: "Oggi hai 5 attività, 2 h 30 min in tutto." '' se non c'è niente. */
  function todayText(tasks, today) {
    const list = tasks.filter(task => !task.done && task.date === today);
    return list.length ? 'Oggi hai ' + list.length + ' attività, ' + utils.formatDuration(T.totalMinutes(list)) + ' in tutto.' : '';
  }

  /**
   * Con una lista scelta, quelle in ritardo che non sono sue: "Fuori da «Lavoro» ne restano 2 in ritardo." '' se non ce ne
   * sono. `how`: come sono, per js/planner.js «senza data».
   */
  function elsewhereText(count, list, how = 'in ritardo') {
    return count ? 'Fuori da «' + list.name + '» ne ' + (count === 1 ? 'resta 1 ' : 'restano ' + count + ' ') + how + '.' : '';
  }

  /** L'avviso dopo aver chiuso il foglio prima della fine: "Sistemate 3 attività · ne restano 4". */
  function closedText(steps, left) {
    const count = answered(steps);
    return (count === 1 ? 'Sistemata 1 attività' : 'Sistemate ' + count + ' attività') +
      (left ? ' · ne ' + (left === 1 ? 'resta 1' : 'restano ' + left) : '');
  }

  /** La proposta di Aura nella striscia di Focus: riga piccola e riga grande. */
  const stripText = count => ({ kicker: count + ' attività aspettano', title: AV.STRIP.late.title });

  Aura.catchUp = {
    CATCHUP, isLate, overdue, isDue, usefulDays, dayChoices, move, skip, remove, moveAll, revert, agoText, whenText, skipText,
    answerText, sayText, tally, answered, summaryText, todayText, elsewhereText, closedText, stripText
  };
})(window.Aura = window.Aura || {});
