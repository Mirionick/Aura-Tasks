/*
 * Aura Tasks — «Completate» in Motivazione (P-012, passo 12.1; specifica in docs/completate.md): logica pura.
 * Le attività completate, giorno per giorno e un pezzo alla volta, e le parole della sezione. Niente DOM.
 */
(function (Aura) {
  'use strict';

  const { utils } = Aura;

  /** Attività per volta: prima di «Mostra altre» e a ogni suo tocco. I giorni restano interi, quindi possono essere di più. */
  const PAGE = 30;

  /** Il giorno in cui un'attività è stata completata. */
  const dayOf = task => utils.todayISO(task.completedAt);

  /** Il posto in `completed` della prima attività completata in `day` o prima; 0 se non ce n'è nessuna. */
  function indexOfDay(completed, day) {
    const end = utils.parseISODate(utils.addDays(day, 1)).getTime(); // la mezzanotte che chiude il giorno
    return Math.max(0, completed.findIndex(task => task.completedAt < end));
  }

  /**
   * Un pezzo di `completed`, tutte le completate dalla più recente: { days, before, rest }.
   * - `days`: [{ day, tasks, minutes }], giorni interi, finché le attività sono almeno `shown`. Si comincia da `from`
   *   ('AAAA-MM-GG'), o dalla più recente se è null;
   * - `before` e `rest`: quante restano fuori, più recenti e più vecchie.
   * Legge solo le attività che mostra: con migliaia di completate costa uguale.
   */
  function slice(completed, { from = null, shown = PAGE } = {}) {
    const first = from ? indexOfDay(completed, from) : 0;
    const days = [];
    let at = first;
    for (; at < completed.length; at++) {
      const task = completed[at];
      const day = dayOf(task);
      let last = days[days.length - 1];
      if (!last || last.day !== day) {
        if (at - first >= shown) break;
        last = { day, tasks: [], minutes: 0 };
        days.push(last);
      }
      last.tasks.push(task);
      last.minutes += task.duration;
    }
    return { days, before: first, rest: completed.length - at };
  }

  /**
   * Da dove cominciare perché si veda l'attività `id`: null se sta già nel pezzo { from, shown } mostrato adesso, il suo
   * giorno se è fuori, undefined se non è tra le completate.
   */
  function dayToShow(completed, id, options) {
    const task = completed.find(item => item.id === id);
    if (!task) return undefined;
    return slice(completed, options).days.some(({ tasks }) => tasks.includes(task)) ? null : dayOf(task);
  }

  /** Il titolo di un giorno: «Oggi», «Ieri», «Martedì 15 dicembre»; con l'anno, se non è quello di oggi. */
  function title(day, today) {
    if (day === today) return 'Oggi';
    if (day === utils.addDays(today, -1)) return 'Ieri';
    const year = day.slice(0, 4);
    return utils.formatLongDate(utils.parseISODate(day)) + (year === today.slice(0, 4) ? '' : ' ' + year);
  }

  /** Accanto al titolo: «3 attività · 1 h 20 min». */
  function info({ tasks, minutes }) {
    return tasks.length + ' attività · ' + utils.formatDuration(minutes);
  }

  /** La conferma di «Svuota»: { question, detail }. `synced`: con l'accesso fatto si eliminano anche dagli altri dispositivi. */
  function clearText(count, synced) {
    const one = count === 1;
    return {
      question: one ? 'Eliminare l\'attività completata?' : 'Eliminare ' + utils.formatNumber(count) + ' attività completate?',
      detail: (one ? 'Sparisce' : 'Spariscono') + ' da qui e dall\'Agenda' + (synced ? ', anche sugli altri dispositivi' : '') +
        '. Per trenta giorni ' + (one ? 'la' : 'le') + ' riprendi da «Eliminate di recente», nelle Impostazioni. Punti, serie e abitudini restano.'
    };
  }

  Aura.history = { PAGE, slice, dayToShow, title, info, clearText };
})(window.Aura = window.Aura || {});
