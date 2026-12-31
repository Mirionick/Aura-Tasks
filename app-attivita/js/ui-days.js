/*
 * Aura Tasks — scegliere un giorno: i pulsanti dei giorni, con quanto sono già pieni, e il calendario di «Altro giorno». Li usano
 * «Rimettiamoci in pari» e «Un giorno per ognuna» (js/ui-catchup.js; docs/in-pari.md e docs/pianificale.md) e «Sposta» di più
 * attività insieme (js/ui-pick.js; docs/scegliere.md). Le regole dei giorni stanno in js/catchup.js e js/planner.js; che cosa
 * succede scegliendone uno lo decide chi li usa.
 */
(function (Aura) {
  'use strict';

  const { utils, deadline: DL, agenda: A, vacation: V, agendaUI: AgendaUI, motion: M } = Aura;

  const SLIDE = 24; // px da cui entra il mese che segue
  const SWIPE = { min: 40, ratio: 1.3, clickMs: 400 }; // di lato si cambia mese, come nel calendario dell'Agenda
  const KEY_STEPS = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }; // e così le frecce tra i giorni

  const isDisabled = node => node.getAttribute('aria-disabled') === 'true';

  /* ---------- I pulsanti ---------- */

  /** Le due righe di un pulsante: che cosa fa e, sotto, un dettaglio. */
  function write(btn, label, note) {
    btn.querySelector('.catchup-answer__label').textContent = label;
    btn.querySelector('.catchup-answer__note').textContent = note;
  }

  /** Quanto è pieno un giorno (`share`, da 0 a 1), nella sua barra: di un giorno libero si vede solo il fondo. */
  function fillBar(bar, share) {
    const fill = bar.firstElementChild;
    fill.hidden = !share;
    fill.style.setProperty('--share', share.toFixed(3));
  }

  /**
   * Il pulsante di un giorno (`choice`, da js/catchup.js o js/planner.js; senza, si nasconde). `words`: come lo dice la voce. Di
   * un'attività sola (`task`) i giorni dopo la sua scadenza dicono «scaduta»; si scelgono lo stesso.
   */
  function fillDay(btn, choice, today, words, task = null) {
    btn.hidden = !choice;
    if (!choice) return;
    const late = task !== null && DL.isAfter({ ...task, date: choice.date }, today);
    btn.dataset.date = choice.date;
    btn.classList.toggle('is-late', late);
    // "Sabato 19 dicembre, libero", "Lunedì 21 dicembre, già 1 h, scaduta"
    btn.setAttribute('aria-label', utils.capitalize(A.dayWords(choice.date, today)) + ', ' + words + (late ? ', scaduta' : ''));
    write(btn, choice.label, late ? 'scaduta' : choice.text);
    if (choice.share !== undefined) fillBar(btn.querySelector('.day-load'), choice.share);
  }

  /* ---------- «Altro giorno» ---------- */

  /**
   * Il calendario di un foglio: un mese da oggi in poi, con gli stessi giorni dell'Agenda e i puntini di quello che c'è già; quelli
   * passati non si scelgono. `els`: { month, prev, next, grid }; `ctx`: { getState, today, pick(date) }.
   */
  function calendar(els, ctx) {
    let month = null; // 'AAAA-MM'; null quando il calendario non si vede
    let swipe = null; // dove si è appoggiato il dito: { x, y }
    let swipedAt = 0; // quando è finito l'ultimo scorrimento: il clic che lo segue non sceglie un giorno

    const days = () => Array.from(els.grid.querySelectorAll('.cal__day'));

    function draw() {
      if (!month) return;
      const { tasks, stats } = ctx.getState();
      const today = ctx.today();
      const title = A.monthTitle(month);
      if (els.month.textContent !== title) els.month.textContent = title; // annunciato (aria-live) solo quando cambia
      els.prev.setAttribute('aria-disabled', String(month <= A.monthOf(today)));
      const focused = els.grid.contains(document.activeElement) ? document.activeElement.dataset.date : null;
      const resting = V.restDays(V.listOf(stats));
      const cells = A.calendar(tasks, { mode: 'month', month, selected: null }, today, undefined, resting).rows.flat();
      els.grid.replaceChildren(...cells.map(cell => {
        if (!cell) return AgendaUI.blankCell();
        const node = AgendaUI.dayButton(cell, today);
        node.removeAttribute('aria-pressed'); // qui un tocco sceglie il giorno e basta
        if (cell.isPast) node.setAttribute('aria-disabled', 'true');
        return node;
      }));
      // Con Tab si raggiunge un giorno solo, con le frecce gli altri; se il giorno con il fuoco è stato ridisegnato, resta lì
      const open = days().filter(node => !isDisabled(node));
      const again = open.find(node => node.dataset.date === focused);
      if (open.length) (again || open[0]).tabIndex = 0;
      if (again) again.focus({ preventScroll: true });
    }

    /** Il mese prima (-1) o dopo (1); prima di questo non si va. */
    function go(side) {
      const today = ctx.today();
      const target = A.navigate({ mode: 'month', month }, side, today).month;
      if (target < A.monthOf(today)) return;
      month = target;
      draw();
      M.slideIn(els.grid, side * SLIDE);
    }

    function onClick(event) {
      const node = event.target.closest('.cal__day');
      if (!node || isDisabled(node) || Date.now() - swipedAt < SWIPE.clickMs) return;
      ctx.pick(node.dataset.date);
    }

    /** Le frecce della tastiera: il giorno accanto o la settimana accanto, da oggi in poi, anche nel mese dopo. */
    function onKey(event) {
      const step = KEY_STEPS[event.key];
      const from = event.target.closest('.cal__day');
      if (!step || !from || event.altKey || event.ctrlKey || event.metaKey) return;
      event.preventDefault();
      const date = utils.addDays(from.dataset.date, step);
      if (date < ctx.today()) return;
      if (A.monthOf(date) !== month) go(Math.sign(step));
      days().forEach(node => { node.tabIndex = node.dataset.date === date ? 0 : -1; });
      focusDay();
    }

    function onDown(event) {
      swipe = event.isPrimary && event.pointerType !== 'mouse' ? { x: event.clientX, y: event.clientY } : null;
    }

    function onUp(event) {
      if (!swipe) return;
      const dx = event.clientX - swipe.x;
      const dy = event.clientY - swipe.y;
      swipe = null;
      if (Math.abs(dx) < SWIPE.min || Math.abs(dx) < Math.abs(dy) * SWIPE.ratio) return;
      swipedAt = Date.now();
      go(dx < 0 ? 1 : -1);
    }

    /** Il fuoco sul giorno che si raggiunge con Tab: aprendo, il primo che si può scegliere. */
    function focusDay(options) {
      const node = els.grid.querySelector('.cal__day[tabindex="0"]');
      if (node) node.focus(options);
    }

    els.prev.addEventListener('click', () => go(-1));
    els.next.addEventListener('click', () => go(1));
    els.grid.addEventListener('click', onClick);
    els.grid.addEventListener('keydown', onKey);
    els.grid.addEventListener('pointerdown', onDown);
    els.grid.addEventListener('pointerup', onUp);
    els.grid.addEventListener('pointercancel', () => { swipe = null; });

    return {
      isOpen: () => month !== null,
      /** Dal mese di oggi: chi lo apre poi lo disegna (draw) e ci porta il fuoco (focusDay). */
      open: () => { month = A.monthOf(ctx.today()); },
      close: () => { month = null; },
      draw,
      focusDay
    };
  }

  Aura.daysUI = { write, fillBar, fillDay, calendar };
})(window.Aura = window.Aura || {});
