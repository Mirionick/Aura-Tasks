/*
 * Aura Tasks — rimandare un'attività con un gesto (P-014, passo 14.1; specifica in docs/rimandare.md).
 * Solo funzioni pure: in che giorno va, come si chiama quel giorno, e «Annulla». Cambia solo il giorno (Aura.agenda.moveTask):
 * ora, durata, energia, avviso, ripetizione, lista, passi e nota restano. Il gesto sta in js/ui-swipe.js, il pulsante sulla
 * card e l'avviso in js/app.js. Niente DOM.
 */
(function (Aura) {
  'use strict';

  const { utils, tasks: T, agenda: A } = Aura;

  /** Il giorno in cui va: domani; per un'attività di un giorno che deve ancora venire, il giorno dopo il suo. */
  function nextDay(task, today) {
    return utils.addDays(task.date && task.date > today ? task.date : today, 1);
  }

  /** La scritta sotto la card che scorre: "Domani", "Sab 19", "Gio 3 dic". */
  function dayLabel(task, today) {
    return utils.capitalize(A.dayShort(nextDay(task, today), today));
  }

  /**
   * Il nome del pulsante sulla card, con il mouse: "Rimanda a domani", "Rimanda a sab 19"; senza un giorno, "Metti a domani".
   * Il giorno è scritto come nella scritta che si vede (dayLabel): chi comanda il computer con la voce dice quello che legge.
   */
  function actionLabel(task, today) {
    return (task.date ? 'Rimanda a ' : 'Metti a ') + A.dayShort(nextDay(task, today), today);
  }

  /**
   * Rimanda un'attività da fare. Restituisce { tasks, previous, changed, date }: `date` è il giorno nuovo, `previous`
   * com'era prima. Una completata, o che non c'è più, resta com'è.
   */
  function postpone(tasks, id, today) {
    const task = tasks.find(item => item.id === id);
    if (!task || task.done) return { tasks, previous: task || null, changed: false, date: null };
    const date = nextDay(task, today);
    const { tasks: next, previous, changed } = A.moveTask(tasks, id, date, today);
    return { tasks: next, previous, changed, date };
  }

  /**
   * «Annulla»: l'attività torna al giorno di prima (`from`, anche nessuno), se è ancora da fare e sta ancora in quello in cui
   * era andata (`to`). Il resto resta com'è adesso.
   */
  function undo(tasks, id, from, to) {
    const task = tasks.find(item => item.id === id);
    if (!task || task.done || task.date !== to) return { tasks, changed: false };
    const { tasks: next, changed } = T.updateTask(tasks, id, { ...T.editableFields(task), date: from });
    return { tasks: next, changed };
  }

  Aura.later = { nextDay, dayLabel, actionLabel, postpone, undo };
})(window.Aura = window.Aura || {});
