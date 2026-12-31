/*
 * Aura Tasks — «Completate», in fondo a Motivazione (P-012, passo 12.1; specifica in docs/completate.md): i giorni con le
 * loro card, «Mostra altre», «Mostra le più recenti» e la conferma di «Svuota».
 * Le card si costruiscono solo a sezione aperta, un pezzo alla volta: render() di app.js passa da qui a ogni tocco, e con
 * migliaia di completate rifarle tutte costava secondi. Quali giorni mostrare, e con quali parole, lo decide js/history.js.
 */
(function (Aura) {
  'use strict';

  const { utils, history: H } = Aura;

  /**
   * `ctx` viene da app.js: buildTask(task, now), la card di sempre; clear(), che elimina le completate e lascia «Annulla»;
   * isSynced(), se l'accesso è fatto; moving(change), che esegue `change` e fa scivolare quello che si sposta; now(),
   * l'istante di adesso (Date), per «Oggi» e «Ieri».
   * Restituisce:
   * - render(completed, now): le completate di adesso, dalla più recente;
   * - draw(): ridisegna, per esempio dopo aver aperto la sezione;
   * - openTo(id): apre la sezione dove sta la card di `id`.
   */
  function init(ctx) {
    const byId = id => document.getElementById(id);
    const card = byId('history');
    const count = byId('history-count');
    const list = byId('history-list');
    const newer = byId('history-newer');
    const older = byId('history-older');
    const tools = byId('history-tools');
    const clear = byId('clear-completed');
    const confirm = byId('history-confirm');
    const confirmText = byId('history-confirm-text');
    let completed = [];
    let from = null;      // il primo giorno mostrato; null: dalla più recente
    let shown = H.PAGE;   // quante attività almeno, a giorni interi
    let asking = false;   // la conferma di «Svuota» è aperta

    /** Un giorno: il titolo con quante attività e quanto tempo, e le sue card. */
    function buildDay(day, today, now) {
      const section = document.createElement('section');
      section.className = 'history__day';
      section.dataset.flip = 'history:' + day.day; // il giorno scivola come un blocco, come le sezioni di Focus
      const header = document.createElement('div');
      header.className = 'section__header';
      const title = document.createElement('h3');
      title.className = 'section__title';
      title.id = 'history-' + day.day;
      title.tabIndex = -1; // «Mostra altre» porta qui il fuoco
      title.textContent = H.title(day.day, today);
      const info = document.createElement('span');
      info.className = 'section__info';
      info.textContent = H.info(day);
      header.append(title, info);
      const tasks = document.createElement('ul');
      tasks.setAttribute('role', 'list');
      tasks.className = 'task-list';
      tasks.append(...day.tasks.map(task => ctx.buildTask(task, now)));
      section.setAttribute('aria-labelledby', title.id);
      section.append(header, tasks);
      return section;
    }

    function drawConfirm() {
      tools.hidden = asking;
      confirm.hidden = !asking;
      if (!asking) return;
      const text = H.clearText(completed.length, ctx.isSynced());
      confirmText.firstElementChild.textContent = text.question;
      confirmText.lastElementChild.textContent = text.detail;
    }

    function draw(now = ctx.now()) {
      card.hidden = !completed.length;
      count.textContent = utils.formatNumber(completed.length);
      if (!card.open || !completed.length) {
        reset();
        return;
      }
      const { days, before, rest } = H.slice(completed, { from, shown });
      if (!before) from = null;
      const today = utils.toISODate(now);
      list.replaceChildren(...days.map(day => buildDay(day, today, now)));
      newer.hidden = !before;
      older.hidden = !rest;
      drawConfirm();
    }

    /** Chiusa (o vuota): niente card, e alla prossima apertura si ricomincia dalla più recente. */
    function reset() {
      from = null;
      shown = H.PAGE;
      asking = false;
      if (list.firstChild) list.replaceChildren();
      newer.hidden = true;
      older.hidden = true;
      drawConfirm();
    }

    function render(tasks, now) {
      completed = tasks;
      draw(now);
    }

    /** Il fuoco sul titolo di un giorno: il lettore dello schermo dice dove si è arrivati, e con Tab si va alle sue card. */
    function focusDay(index) {
      const section = list.children[index];
      if (section) section.querySelector('.section__title').focus({ preventScroll: true });
    }

    function openTo(id) {
      const day = card.open ? H.dayToShow(completed, id, { from, shown }) : H.dayToShow(completed, id);
      if (day === undefined) return;
      if (day) {
        from = day;
        shown = H.PAGE;
      }
      card.open = true;
      draw();
    }

    function ask(open) {
      asking = open;
      ctx.moving(drawConfirm);
      (open ? confirmText : clear).focus({ preventScroll: true });
    }

    older.addEventListener('click', () => {
      const first = list.children.length;
      shown += H.PAGE;
      ctx.moving(() => draw());
      focusDay(first);
    });
    newer.addEventListener('click', () => {
      from = null;
      shown = H.PAGE;
      ctx.moving(() => draw());
      focusDay(0);
    });
    clear.addEventListener('click', () => ask(true));
    byId('history-confirm-cancel').addEventListener('click', () => ask(false));
    byId('history-confirm-ok').addEventListener('click', () => {
      asking = false;
      ctx.clear();
      drawConfirm(); // se non si è potuto salvare, le attività sono ancora qui
    });
    // Chiusa: le card se ne vanno dopo l'uscita animata (js/motion.js ne ha già fatto una copia). Se nel frattempo è
    // stata riaperta, vale l'apertura nuova.
    card.addEventListener('toggle', () => {
      if (!card.open) reset();
      else if (!list.firstChild) draw(); // aperta dal browser, senza passare da app.js
    });

    return { render, draw, openTo };
  }

  Aura.historyUI = { init };
})(window.Aura = window.Aura || {});
