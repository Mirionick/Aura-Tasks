/*
 * Aura Tasks — il foglio «Le tue settimane» (P-013, passo 13.5; specifica in docs/settimane.md): una settimana alla volta,
 * con i suoi numeri, i grafici giorno per giorno, le abitudini e le liste. Si cambia con le due frecce, scorrendo di lato
 * con il dito o con ← e → della tastiera. Si apre dalla riga in fondo a «La tua settimana» (js/ui-motivation.js) e dalla
 * striscia di Focus, quando Aura la propone (js/ui-avatar.js).
 * Tocca la pagina come app.js, che con init() gli passa quello che serve: lo stato e i fogli. La logica sta in js/weeks.js;
 * qui solo il disegno. Il foglio si guarda e basta: non cambia nessun dato. Con attività senza data, un pulsante in fondo
 * porta a quello che dà un giorno a ognuna (js/ui-catchup.js; P-015, passo 15.2).
 */
(function (Aura) {
  'use strict';

  const { utils, habits: H, weeks: W, motion: M } = Aura;

  const byId = id => document.getElementById(id);
  const SVG = 'http://www.w3.org/2000/svg';
  // Uno scorrimento di lato cambia settimana, come nel calendario dell'Agenda: abbastanza lungo, e più di lato che in giù
  const SWIPE = { min: 40, ratio: 1.3 };
  const SLIDE = 24; // px da cui entra la settimana nuova
  const KEYS = { ArrowLeft: -1, ArrowRight: 1 };

  let ctx = null;
  const els = {};
  let monday = null;     // la settimana nel foglio
  let histories = [];    // la storia delle abitudini, letta una volta e buona per tutte le settimane
  let drawn = {};        // attività, registro, liste e giorno dell'ultimo disegno: se non cambiano, non si rifà
  let swipe = null;      // dove si è appoggiato il dito: { x, y }

  const make = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  };

  /* ---------- Disegno ---------- */

  /**
   * Il foglio aperto, adesso `now` (Date): lo ridisegna se è cambiato qualcosa, anche su un altro dispositivo. La chiama
   * render() di app.js, dentro commit(); a foglio chiuso non fa niente.
   */
  function render(now) {
    if (els.sheet.open) refresh(utils.toISODate(now));
  }

  function refresh(today) {
    const { tasks, stats, lists } = ctx.getState();
    if (drawn.tasks === tasks && drawn.stats === stats && drawn.lists === lists && drawn.today === today) return;
    drawn = { tasks, stats, lists, today };
    histories = H.histories(tasks, stats, today, true);
    // I dati di un altro backup possono cominciare dopo: la settimana aperta resta tra quelle che ci sono
    monday = W.move(stats, monday, 0, today);
    draw();
  }

  function draw() {
    const view = W.describe(ctx.getState(), monday, drawn.today, histories);
    els.when.textContent = view.when;
    els.range.textContent = view.range;
    // Ai due capi le frecce restano toccabili (aria-disabled, non disabled): il fuoco della tastiera non si perde
    els.prev.setAttribute('aria-disabled', String(!view.hasBefore));
    els.next.setAttribute('aria-disabled', String(!view.hasAfter));

    els.empty.hidden = !view.empty;
    els.emptyTitle.textContent = view.empty ? view.empty.title : '';
    els.emptyText.textContent = view.empty ? view.empty.text : '';
    fill(els.tiles, view.tiles.map(tileOf), els.tiles);
    els.record.hidden = !view.record;
    els.recordText.textContent = view.record;
    els.notes.hidden = !view.notes.length;
    els.notes.textContent = view.notes.join(' ');
    fill(els.charts, view.charts.map(chartOf), els.charts);
    fill(els.habitsList, view.habits.map(habitOf), els.habits);
    fill(els.listsList, view.lists.map(listOf), els.lists);
    els.footer.hidden = !view.plan;
    els.plan.textContent = view.plan;
    return view;
  }

  /** Mette `nodes` in un contenitore; senza, `part` (la parte intera, con il suo titolo) non si vede. */
  function fill(box, nodes, part) {
    box.replaceChildren(...nodes);
    part.hidden = !nodes.length;
  }

  /** «23 attività», «5 in più della settimana prima». */
  function tileOf(tile) {
    const node = make('li', 'week-tile');
    node.dataset.measure = tile.key;
    node.append(make('strong', 'week-tile__value', tile.value), ' ', make('span', 'week-tile__label', tile.label));
    if (tile.note) node.append(' ', make('span', 'week-tile__note', tile.note));
    return node;
  }

  /** Un grafico: sette colonne, ognuna con il numero, la barra e la lettera del giorno. Al lettore di schermo una frase. */
  function chartOf(chart) {
    const node = make('section', 'week-chart');
    node.dataset.measure = chart.key;
    node.appendChild(make('h3', 'week-part__title', chart.title));
    const plot = make('div', 'week-chart__plot' + (chart.bars.some(bar => bar.isBest) ? ' has-star' : ''));
    plot.setAttribute('role', 'img');
    plot.setAttribute('aria-label', chart.label);
    chart.bars.forEach(bar => {
      const column = make('div', 'week-col' + (bar.isToday ? ' is-today' : '') + (bar.isBest ? ' is-best' : ''));
      column.setAttribute('aria-hidden', 'true');
      const stack = make('div', 'week-col__stack');
      if (bar.isBest) stack.appendChild(star());
      stack.appendChild(make('span', 'week-col__value' + (bar.share ? '' : ' is-none'), bar.value));
      if (bar.share) {
        const fillNode = make('span', 'week-col__bar');
        fillNode.style.setProperty('--share', bar.share.toFixed(3));
        stack.appendChild(fillNode);
      }
      column.append(stack, make('span', 'week-col__day', bar.letter));
      plot.appendChild(column);
    });
    node.appendChild(plot);
    return node;
  }

  /** La stella sopra il giorno migliore. */
  function star() {
    const svg = document.createElementNS(SVG, 'svg');
    svg.setAttribute('class', 'week-col__star');
    svg.setAttribute('viewBox', '0 0 24 24');
    const path = document.createElementNS(SVG, 'path');
    path.setAttribute('d', 'M12 2.6l2.83 5.73 6.32.92-4.57 4.46 1.08 6.29L12 17.03l-5.66 2.97 1.08-6.29-4.57-4.46 6.32-.92z');
    svg.appendChild(path);
    return svg;
  }

  /** «Camminata · 6 su 7» e sotto i sette giorni, con gli stessi pallini di «Le tue abitudini». */
  function habitOf(row) {
    const node = make('li', 'week-habit');
    const head = make('span', 'week-habit__head');
    head.append(make('span', 'week-habit__title', row.title), make('span', 'week-habit__count' + (row.isKept ? ' is-kept' : ''), row.countText));
    head.lastChild.setAttribute('aria-hidden', 'true'); // lo dice già la frase per il lettore di schermo
    const days = make('span', 'week-habit__days');
    days.setAttribute('aria-hidden', 'true');
    row.days.forEach(state => {
      const dot = document.createElementNS(SVG, 'svg');
      dot.setAttribute('class', 'week-habit__day');
      dot.setAttribute('viewBox', '0 0 12 12');
      const circle = document.createElementNS(SVG, 'circle');
      circle.setAttribute('class', state ? 'habit__dot is-' + state : 'week-habit__none');
      circle.setAttribute('cx', '6');
      circle.setAttribute('cy', '6');
      circle.setAttribute('r', state === 'done' ? '5.5' : state ? '4.6' : '1.5');
      dot.appendChild(circle);
      days.appendChild(dot);
    });
    node.append(head, days, make('span', 'sr-only', row.text));
    return node;
  }

  /** «Lavoro 9» e sotto la barra nel suo colore. */
  function listOf(row) {
    const node = make('li', 'week-list');
    if (row.color) node.dataset.color = row.color;
    const bar = make('span', 'week-list__bar');
    const fillNode = make('span', 'week-list__fill');
    fillNode.style.setProperty('--share', row.share.toFixed(3));
    bar.appendChild(fillNode);
    node.append(make('span', 'week-list__name', row.name), ' ', make('span', 'week-list__count', utils.formatNumber(row.count)), bar);
    return node;
  }

  /* ---------- Gesti ---------- */

  /** Apre il foglio sulla settimana scorsa (o sull'ultima di prima con qualcosa). `now` (Date) è adesso. */
  function open(now = new Date()) {
    const today = utils.toISODate(now);
    const { stats } = ctx.getState();
    monday = W.startWeek(stats, today) || W.bounds(stats, today).last;
    drawn = {};
    refresh(today);
    els.live.textContent = '';
    ctx.setAutofocus(els.sheet, els.title);
    ctx.openSheet(els.sheet);
    els.body.scrollTop = 0;
  }

  /** La settimana prima (-1) o dopo (1): entra dalla parte da cui arriva. Ai due capi non succede niente. */
  function go(step) {
    const target = W.move(ctx.getState().stats, monday, step, drawn.today);
    if (target === monday) return;
    monday = target;
    const view = draw();
    els.body.scrollTop = 0;
    els.live.textContent = view.say;
    M.slideIn(els.content, step * SLIDE);
  }

  function onKey(event) {
    const step = KEYS[event.key];
    if (!step || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    event.preventDefault();
    go(step);
  }

  function onPointerDown(event) {
    swipe = event.isPrimary && event.pointerType !== 'mouse' ? { x: event.clientX, y: event.clientY } : null;
  }

  function onPointerUp(event) {
    if (!swipe) return;
    const dx = event.clientX - swipe.x;
    const dy = event.clientY - swipe.y;
    swipe = null;
    if (Math.abs(dx) >= SWIPE.min && Math.abs(dx) >= Math.abs(dy) * SWIPE.ratio) go(dx < 0 ? 1 : -1);
  }

  function onPlan() {
    ctx.closeSheet(els.sheet);
    ctx.openPlan();
  }

  /* ---------- Avvio ---------- */

  function init(context) {
    ctx = context;
    Object.assign(els, {
      sheet: byId('weeks-sheet'),
      title: byId('weeks-sheet-title'),
      prev: byId('weeks-prev'),
      next: byId('weeks-next'),
      when: byId('weeks-when'),
      range: byId('weeks-range'),
      live: byId('weeks-live'),
      body: byId('weeks-body'),
      content: byId('weeks'),
      empty: byId('weeks-empty'),
      emptyTitle: byId('weeks-empty-title'),
      emptyText: byId('weeks-empty-text'),
      tiles: byId('week-tiles'),
      record: byId('week-record'),
      recordText: byId('week-record-text'),
      notes: byId('week-notes'),
      charts: byId('week-charts'),
      habits: byId('week-habits'),
      habitsList: byId('week-habits-list'),
      lists: byId('week-lists'),
      listsList: byId('week-lists-list'),
      footer: byId('weeks-footer'),
      plan: byId('weeks-plan')
    });
    ctx.setupSheet(els.sheet);
    els.prev.addEventListener('click', () => go(-1));
    els.next.addEventListener('click', () => go(1));
    els.plan.addEventListener('click', onPlan);
    els.sheet.addEventListener('keydown', onKey);
    els.body.addEventListener('pointerdown', onPointerDown);
    els.body.addEventListener('pointerup', onPointerUp);
    els.body.addEventListener('pointercancel', () => { swipe = null; });
    return { open, render };
  }

  Aura.weeksUI = { init, chartOf, listOf }; // i due disegni servono anche a «Il tuo anno» (js/ui-year.js)
})(window.Aura = window.Aura || {});
