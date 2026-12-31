/*
 * Aura Tasks — il buongiorno di Aura: logica pura (P-011, passo 11.4; specifica in docs/promemoria-e-siri.md).
 * Una notifica al mattino, all'ora scelta, con le cose di oggi: anche quelle senza un'ora, che non hanno nessun altro avviso.
 * Al server va solo l'ora, con un titolo uguale per tutti (Aura.reminders.planReminders). Il testo di ogni giorno lo prepara
 * l'app e lo lascia sul dispositivo (syncMorning in js/app.js): quando la notifica arriva, il service worker lo mette sotto
 * il titolo (sw.js).
 * Niente DOM, niente localStorage, niente rete.
 */
(function (Aura) {
  'use strict';

  const { utils, repeat: RP, note: NT, vacation: V, tasks: T, agenda: A, reminders: RM, deadline: DL } = Aura;

  const MINUTE_MS = 60 * 1000;
  /**
   * - time: l'ora proposta;
   * - days: per quanti giorni dopo oggi. Chi non apre più Aura non riceve notifiche per sempre;
   * - late: minuti dopo l'ora in cui, con il telefono spento, il buongiorno serve ancora; mai però il giorno dopo;
   * - name: caratteri di un'attività nella notifica, che è corta;
   * - named: quante attività si dicono per nome. Se sono di più, le prime due «e altre N».
   */
  const MORNING = { time: '08:00', days: 14, late: 4 * 60, name: 40, named: 3 };
  const TITLE = 'Buongiorno';

  /** true se il buongiorno è acceso (`morning` è l'ora, e c'è solo da acceso). */
  const isOn = reminders => Boolean(reminders) && utils.isTime(reminders.morning);

  /** La serie di un'attività: le volte di una che si ripete ne hanno una sola. */
  const seriesOf = task => task.seriesId || task.id;

  /** Il nome di un'attività nella notifica: su una riga, corto, senza la punteggiatura che chiude una frase. */
  function nameOf(task) {
    const name = String(task.title).replace(/[\s\u0000-\u001f\u007f]+/g, ' ').replace(/[\s.,;:]+$/, '').trim();
    return NT.shorten(name, MORNING.name) || 'un\'attività senza nome';
  }

  const withTime = task => nameOf(task) + (task.time ? ' alle ' + task.time : '');

  /** «a», «a e b», «a, b e c»; da quattro in su «a, b e altre 2». */
  function listed(names) {
    return names.length > MORNING.named ? names.slice(0, 2).join(', ') + ' e altre ' + (names.length - 2) : RM.joined(names);
  }

  /** Una frase con il punto alla fine, se non ha già il suo segno («Chiamare Luca?»). */
  const sentence = text => text + (/[.!?…]$/.test(text) ? '' : '.');

  /**
   * Il testo della notifica: «Oggi hai una cosa: Dentista alle 10:00.», «Oggi hai 5 cose: Dentista alle 10:00, Riunione alle
   * 15:00 e altre 3.» Poi quelle in ritardo (`late`): «In ritardo: Bolletta.», «Altre 2 sono in ritardo.»; se di oggi non
   * c'è niente, per nome. Quelle che scadono (`due`; P-021, passo 21.1) si dicono sempre: «Bolletta (scade oggi)», e in fondo
   * «Scade oggi: Relazione.» se non ce n'è già il nome. Gli elenchi sono già in ordine.
   */
  function textOf(tasks, late, due) {
    const parts = [];
    const named = new Set();
    const names = (list, text) => listed(list.map((task, n) => {
      if (list.length <= MORNING.named || n < 2) named.add(task); // le altre sono in «e altre 3»
      return text(task) + (due.includes(task) ? ' (scade oggi)' : '');
    }));
    if (tasks.length) {
      parts.push(sentence('Oggi hai ' + (tasks.length === 1 ? 'una cosa' : tasks.length + ' cose') + ': ' + names(tasks, withTime)));
      if (late.length === 1) parts.push(sentence('In ritardo: ' + names(late, nameOf)));
      if (late.length > 1) parts.push('Altre ' + late.length + ' sono in ritardo.');
    } else {
      parts.push('Oggi niente in programma.');
      if (late.length) parts.push(sentence('In ritardo: ' + names(late, nameOf)));
    }
    const rest = due.filter(task => !named.has(task));
    if (rest.length) parts.push(sentence((rest.length === 1 ? 'Scade' : 'Scadono') + ' oggi: ' + listed(rest.map(nameOf))));
    return parts.join(' ');
  }

  /**
   * I giorni del buongiorno, da oggi a MORNING.days giorni dopo: [{ date, moment, tasks, late, due, text }], solo quelli con
   * qualcosa da fare. `moment` è l'istante in ora locale, anche quando è già passato (il testo di oggi serve ancora, se la
   * notifica arriva in ritardo).
   * - `tasks`: le attività di quel giorno e quelle che si ripetono e tornano quel giorno, come nell'Agenda. Una volta rimasta
   *   indietro di un'attività di ogni giorno è quella di oggi: completandola si passa a domani. Una senza data con una
   *   scadenza (P-021, passo 21.1) è del suo ultimo giorno.
   * - `late`: le altre rimaste indietro. Solo fino al primo buongiorno che deve ancora arrivare: per i giorni dopo non si sa
   *   che cosa sarà stato fatto, e ripeterle ogni mattina a chi non apre Aura non serve. Con `lateBefore` (un giorno)
   *   contano solo quelle di prima. Nei giorni di vacanza (`vacations`; P-018, passo 18.3) non se ne parla.
   * - `due`: quelle che scadono quel giorno, anche quando le si era messe in un altro.
   * `now` (Date o ms) è un parametro, così i test non dipendono dall'orologio.
   */
  function plan(tasks, { now, time = MORNING.time, lateBefore = null, vacations = [] }) {
    const nowMs = typeof now === 'number' ? now : now.getTime();
    const today = utils.todayISO(nowMs);
    const settled = DL.settle(tasks, utils.addDays(today, MORNING.days));
    const own = A.openByDay(settled);
    const back = A.returnsByDay(tasks, utils.addDays(today, -1), utils.addDays(today, MORNING.days));
    const days = [];
    let waiting = true; // finché non si passa il primo buongiorno che deve ancora arrivare
    for (let n = 0; n <= MORNING.days; n++) {
      const date = utils.addDays(today, n);
      const moment = RM.taskMoment({ date, time });
      const here = (own[date] || []).concat(back[date] || []).sort(T.compareByTime);
      const series = new Set((back[date] || []).map(seriesOf));
      const limit = lateBefore && lateBefore < date ? lateBefore : date;
      const late = waiting && !V.current(vacations, date)
        ? tasks.filter(task => !task.done && task.date && task.date < limit && !series.has(seriesOf(task))).sort(T.compareByDate)
        : [];
      const due = settled.filter(task => !task.done && DL.of(task) === date).sort(T.compareByDate);
      if (moment > nowMs) waiting = false;
      if (here.length || late.length || due.length) days.push({ date, moment, tasks: here, late, due, text: textOf(here, late, due) });
    }
    return days;
  }

  /** true se di quel giorno Aura prepara il buongiorno: allora le scadenze le dice lui (Aura.dueNotice). */
  function covers(day, now) {
    const left = utils.daysBetween(utils.todayISO(now), day);
    return left >= 0 && left <= MORNING.days;
  }

  /** I testi da lasciare sul dispositivo, uno per giorno: { 'AAAA-MM-GG': testo }. */
  function texts(tasks, options) {
    const found = {};
    plan(tasks, options).forEach(day => { found[day.date] = day.text; });
    return found;
  }

  /**
   * I buongiorno che devono ancora arrivare, come elementi dell'elenco per il server: l'id è «giorno-» e il giorno
   * («giorno-20261226»), il titolo è uguale per tutti, e nessuna attività è nominata. `at` dice fino a quando serve: con il
   * telefono spento la notifica può arrivare più tardi, ma nello stesso giorno.
   */
  function notices(tasks, { now, time = MORNING.time, vacations = [] }) {
    const nowMs = typeof now === 'number' ? now : now.getTime();
    return plan(tasks, { now: nowMs, time, vacations }).filter(day => day.moment > nowMs).map(({ date, moment }) => ({
      id: RM.MORNING_PREFIX + date.replace(/-/g, ''),
      at: Math.max(moment, Math.min(moment + MORNING.late * MINUTE_MS, RM.taskMoment({ date, time: '23:59' }))),
      fireAt: moment,
      title: TITLE,
      time
    }));
  }

  /**
   * La riga sotto l'interruttore, nel foglio «Promemoria e Siri»: quando arriva il prossimo e che cosa dirà. Le cose di oggi
   * ancora da fare non ci sono come «in ritardo»: oggi si possono ancora fare. Se domani ci sarebbero solo quelle, lo dice.
   * Con i promemoria spenti (`enabled` false) il buongiorno non può arrivare, e la riga dice anche questo.
   */
  function hint(tasks, { now, time, enabled, vacations = [] }) {
    if (!enabled) return 'Arriva con i promemoria attivi, nei giorni con qualcosa da fare.';
    const nowMs = typeof now === 'number' ? now : now.getTime();
    const today = utils.todayISO(nowMs);
    const nextOf = options => plan(tasks, { now: nowMs, time, vacations, ...options }).find(day => day.moment > nowMs);
    const next = nextOf();
    if (!next) return 'Arriva solo nei giorni con qualcosa da fare: per ora non ce ne sono.';
    const seen = nextOf({ lateBefore: today });
    return 'Arriva nei giorni con qualcosa da fare. ' + utils.capitalize(RP.dayLabel(next.date, today)) +
      (seen && seen.date === next.date ? ' ti scriverà: «' + seen.text + '»' : ' ti ricorderà quello che oggi resta da fare.');
  }

  /**
   * «Vuoi un buongiorno…?» dopo aver aggiunto un'attività: true se conviene chiederlo. Una volta sola (`morningAsked`, che c'è
   * anche se l'interruttore è già stato toccato), con i promemoria attivi e qualcosa da fare domani.
   */
  function shouldAsk(tasks, { reminders, now }) {
    if (!reminders || reminders.enabled !== true || isOn(reminders) || reminders.morningAsked === true) return false;
    const tomorrow = utils.addDays(utils.todayISO(now), 1);
    return plan(tasks, { now }).some(day => day.date === tomorrow && day.tasks.length > 0);
  }

  const QUESTION = 'Vuoi un buongiorno alle 8, con le cose del giorno?';

  Aura.morning = { MORNING, QUESTION, isOn, plan, covers, texts, notices, hint, shouldAsk };
})(window.Aura = window.Aura || {});
