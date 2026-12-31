/*
 * Aura Tasks — l'avviso delle scadenze: logica pura (P-021, passo 21.1; specifica in docs/promemoria-e-siri.md).
 * Il giorno prima, all'ora scelta, «Scade domani». L'ultimo giorno alle 9, se non è ancora fatta, «Scade oggi»: ma non quando ha
 * un'ora, perché ha già i suoi avvisi, né quando lo dice già il buongiorno.
 * Al server vanno il titolo e l'ora dell'avviso. La riga sotto il titolo la scrive il service worker (sw.js) quando la notifica
 * arriva: il nome dell'avviso porta l'ultimo giorno («--scade20270115»).
 * Niente DOM, niente localStorage, niente rete.
 */
(function (Aura) {
  'use strict';

  const { utils, deadline: DL, reminders: RM, morning: MO } = Aura;

  const MINUTE_MS = 60 * 1000;
  const DAY_MS = 24 * 60 * MINUTE_MS;
  /**
   * - time: l'ora dell'avviso del giorno prima, finché non se ne sceglie un'altra;
   * - last: quella dell'ultimo giorno;
   * - grace: minuti in cui un avviso resta nell'elenco dopo la sua ora. Il server lo manda al primo giro: con Aura aperta in
   *   quel momento, toglierlo subito vorrebbe dire perderlo.
   */
  const DUE = { time: '18:00', last: '09:00', grace: 5 };

  /** L'ora dell'avviso del giorno prima, o null se è spento. È acceso finché non lo si spegne: `due` c'è solo da cambiato. */
  function timeOf(reminders) {
    if (!reminders || reminders.due === false) return null;
    return utils.isTime(reminders.due) ? reminders.due : DUE.time;
  }

  /**
   * Gli avvisi della scadenza di un'attività che devono ancora arrivare, in ordine, come elementi dell'elenco per il server.
   * `time` è l'ora del giorno prima (null: spenti) e `morning` quella del buongiorno, se è acceso: nei giorni che prepara
   * l'ultimo giorno lo dice lui, tranne di un'attività aggiunta dopo.
   * - `at` è fino a quando serve, se il telefono è spento: mai dopo la scadenza, né oltre le 24 ore, che il server rifiuta.
   * - Il nome porta l'ultimo giorno, e l'ora se ce n'è una: cambiandoli, l'avviso è un altro.
   * - Aggiunta quando il momento era già passato («entro domani», la sera), quell'avviso non c'è più: resta l'ultimo giorno.
   * `now` (Date o ms) è un parametro, così i test non dipendono dall'orologio.
   */
  function alertsOf(task, { time, morning = null, now }) {
    const day = !time || !task || task.done || RM.isSilent(task) || !RM.serverTitle(task.title) ? null : DL.of(task);
    if (day === null) return [];
    const nowMs = typeof now === 'number' ? now : now.getTime();
    const own = task.date === day && utils.isTime(task.time) ? task.time : null;
    const said = morning && MO.covers(day, nowMs) && !(task.createdAt >= RM.taskMoment({ date: day, time: morning }));
    const end = RM.taskMoment({ date: day, time: own || '23:59' });
    const name = 'scade' + day.replace(/-/g, '') + (own ? own.replace(':', '') : '');
    const items = [{ name, fireAt: RM.taskMoment({ date: utils.addDays(day, -1), time }) }];
    if (!own && !said) items.push({ name: '2' + name, fireAt: RM.taskMoment({ date: day, time: DUE.last }) });
    const isAhead = ({ fireAt }) => fireAt > nowMs || (fireAt > nowMs - DUE.grace * MINUTE_MS && !(task.createdAt >= fireAt));
    return items.filter(isAhead).map(item => ({
      id: RM.noticeId(task.id, item.name),
      at: Math.min(item.fireAt + DAY_MS, end),
      fireAt: item.fireAt,
      title: task.title.slice(0, RM.TITLE_MAX),
      time: own || (item.name === name ? time : DUE.last)
    }));
  }

  /** Gli avvisi di tutte, per Aura.reminders.planReminders: [{ notice, taskId }]. */
  function notices(tasks, options) {
    return tasks.flatMap(task => alertsOf(task, options).map(notice => ({ notice, taskId: task.id })));
  }

  /** «domani alle 18:00», «giovedì alle 18:00», «ven 15 gen alle 09:00». */
  function momentText(moment, today) {
    const date = new Date(moment);
    return DL.dayWords(utils.toISODate(date), today) + ' alle ' + utils.formatTime(date);
  }

  /**
   * La riga sotto l'interruttore, nel foglio «Promemoria e Siri»: il prossimo avviso e di che cosa. Con i promemoria spenti
   * (`enabled` false) non può arrivare, e la riga dice questo. '' se non c'è niente da ricordare.
   */
  function hint(tasks, { enabled, ...options }) {
    if (!enabled) return 'Arriva con i promemoria attivi.';
    const list = notices(tasks, options).map(item => item.notice).sort((a, b) => a.fireAt - b.fireAt);
    if (!list.length) return '';
    const more = list.filter(item => item.fireAt === list[0].fireAt).length - 1;
    const others = !more ? '' : more === 1 ? ' e un\'altra' : ' e altre ' + more;
    return 'Il prossimo arriva ' + momentText(list[0].fireAt, utils.todayISO(options.now)) + ': «' + list[0].title.trim() + '»' + others + '.';
  }

  /**
   * Nel foglio, sotto la «Scadenza» di un'attività com'è scritta lì (il titolo può mancare): «Ti avviso giovedì alle 18:00 e il
   * giorno dopo alle 09:00.»; '' se non arriva niente.
   */
  function taskHint(task, { enabled, ...options }) {
    const list = enabled ? alertsOf({ ...task, title: 'Attività' }, options) : [];
    if (!list.length) return '';
    const after = list.length > 1 ? ' e il giorno dopo alle ' + DUE.last : ''; // il primo è sempre quello del giorno prima
    return 'Ti avviso ' + momentText(list[0].fireAt, utils.todayISO(options.now)) + after + '.';
  }

  /**
   * «Vuoi un avviso?» dopo aver aggiunto un'attività con la scadenza: con i promemoria spenti, e con le stesse regole delle
   * altre (Aura.reminders.mayAsk). `offerQuestion` è la domanda, con il giorno del primo avviso.
   */
  function shouldOffer(task, { reminders, now, canEnable }) {
    if (!canEnable || !reminders || reminders.enabled === true || !RM.mayAsk(reminders, now)) return false;
    return alertsOf(task, { time: timeOf(reminders), now }).length > 0;
  }

  function offerQuestion(task, { reminders, now }) {
    const first = alertsOf(task, { time: timeOf(reminders), now })[0];
    return utils.todayISO(first.fireAt) < DL.of(task) ? 'Vuoi un avviso il giorno prima che scada?' : 'Vuoi un avviso l\'ultimo giorno, alle 9?';
  }

  Aura.dueNotice = { DUE, timeOf, alertsOf, notices, hint, taskHint, shouldOffer, offerQuestion };
})(window.Aura = window.Aura || {});
