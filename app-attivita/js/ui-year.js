/*
 * Aura Tasks — il foglio «Il tuo anno» (P-018, passi 18.1 e 18.2; specifica in docs/anno.md): in alto il cielo dell'anno con
 * il numero di attività completate, sotto le parti che hanno qualcosa da dire. Con più anni da raccontare si cambia con due
 * frecce, o con ← e → della tastiera. Si apre dalla riga in fondo a «I tuoi numeri» (js/ui-motivation.js) e dalla striscia
 * di Focus, quando l'anno finisce (js/ui-avatar.js). Da qui il cielo diventa un'immagine (js/ui-picture.js) e, a fine anno,
 * un'idea per quello nuovo apre «Nuova attività» già scritta.
 * Tocca la pagina come app.js, che con init() gli passa quello che serve: lo stato e i fogli. La logica sta in js/year.js;
 * i grafici e le barre delle liste li disegna js/ui-weeks.js. Il foglio da solo non cambia nessun dato.
 */
(function (Aura) {
  'use strict';

  const { utils, habits: H, year: Y, weeksUI: WU, motion: M } = Aura;

  const byId = id => document.getElementById(id);
  const SVG = 'http://www.w3.org/2000/svg';
  const SLIDE = 24; // px da cui entra l'anno nuovo
  const KEYS = { ArrowLeft: -1, ArrowRight: 1 };
  const BIG = { r: 3, halo: 13, glint: 8.5 }; // le stelle dei mesi, in unità del viewBox: raggio, alone, punte di quella più in alto

  let ctx = null;
  const els = {};
  let year = null;     // l'anno nel foglio
  let histories = [];  // la storia delle abitudini, letta una volta e buona per tutti gli anni
  let drawn = {};      // attività, registro, liste e giorno dell'ultimo disegno: se non cambiano, non si rifà
  let ideas = new Map(); // i pulsanti delle idee per l'anno nuovo, per `say`: restano gli stessi finché si guarda quest'anno

  const make = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  };

  const svg = (name, attrs) => {
    const node = document.createElementNS(SVG, name);
    Object.keys(attrs).forEach(key => node.setAttribute(key, attrs[key]));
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
    // Con i dati di un altro backup l'anno aperto può non esserci più: si va su uno che c'è, o il foglio si chiude
    if (!Y.yearsOf(stats, today).includes(year)) year = Y.startYear(stats, today);
    if (year === null) {
      ctx.closeSheet(els.sheet);
      return;
    }
    drawn = { tasks, stats, lists, today };
    histories = H.histories(tasks, stats, today, true);
    draw();
  }

  function draw() {
    const view = Y.describe(ctx.getState(), year, drawn.today, histories);
    els.title.textContent = view.title;
    els.nav.hidden = !view.hasBefore && !view.hasAfter;
    // Ai due capi le frecce restano toccabili (aria-disabled, non disabled): il fuoco della tastiera non si perde
    els.prev.setAttribute('aria-disabled', String(!view.hasBefore));
    els.next.setAttribute('aria-disabled', String(!view.hasAfter));

    els.done.textContent = view.done;
    els.doneLabel.textContent = view.doneLabel;
    els.days.textContent = view.days;
    els.sky.setAttribute('aria-label', view.skyLabel);
    els.layer.replaceChildren(...skyOf(view.sky));
    els.months.replaceChildren(...view.months.map(name => make('span', '', name)));
    els.note.textContent = view.skyNote;

    fill(els.tiles, view.tiles.map(tileOf), els.tiles);
    fill(els.momentsList, view.moments.map(rowOf), els.moments);
    fill(els.when, view.when ? whenOf(view.when) : [], els.when);
    fill(els.habitsList, view.habits.map(row => rowOf({ value: row.title, count: row.count })), els.habits);
    fill(els.listsList, view.lists.map(WU.listOf), els.lists);
    drawIdeas();
    els.end.hidden = !view.closing;
    els.endTitle.textContent = view.closing ? view.closing.title : '';
    els.endText.textContent = view.closing ? view.closing.text : '';
    return view;
  }

  /** «E nel 2027?»: qualche idea, tra quelle che non ci sono già. Una aggiunta resta al suo posto, e lo dice. */
  function drawIdeas() {
    const next = Y.ideas(ctx.getState().tasks, year, drawn.today, Array.from(ideas.keys()));
    els.ideasTitle.textContent = next ? next.title : '';
    fill(els.ideasList, next ? next.items.map(ideaOf) : [], els.ideas);
  }

  /** La riga di un'idea, con il suo pulsante. */
  function ideaOf({ say, phrase, isOwn }) {
    const row = ideas.get(say) || make('li');
    if (!row.firstChild) {
      const button = make('button', 'year-idea');
      button.type = 'button';
      button.append(make('span', 'year-idea__text', say), ' ', make('span', 'year-idea__go'));
      ideas.set(say, row);
      row.append(button);
      button.addEventListener('click', () => {
        if (button.getAttribute('aria-disabled') !== 'true') ctx.tryIdea(button.dataset.phrase, year + 1);
      });
    }
    const button = row.firstChild;
    button.dataset.phrase = phrase;
    button.classList.toggle('is-own', isOwn);
    button.setAttribute('aria-disabled', String(isOwn));
    button.lastChild.textContent = isOwn ? 'Aggiunta' : 'Prova';
    return row;
  }

  /** Mette `nodes` in un contenitore; senza, `part` (la parte intera, con il suo titolo) non si vede. */
  function fill(box, nodes, part) {
    box.replaceChildren(...nodes);
    part.hidden = !nodes.length;
  }

  /** Il cielo: le stelle delle attività in tre tracciati, dal più tenue; poi la linea dei mesi e le loro stelle con l'alone. */
  function skyOf(sky) {
    const nodes = sky.layers.map((stars, i) => svg('path', { class: 'year-stars', 'data-light': i + 1, d: Y.pathOf(stars) }));
    if (sky.line) nodes.push(svg('path', { class: 'sky-line year-line', d: sky.line }));
    const months = svg('g', { class: 'year-months' });
    sky.months.forEach(({ x, y, isBest }) => {
      months.append(svg('circle', { class: 'year-halo', cx: x, cy: y, r: BIG.halo }), svg('circle', { class: 'sky-dot', cx: x, cy: y, r: BIG.r }));
      if (isBest) months.append(svg('path', { class: 'sky-dot', d: glint(x, y, BIG.glint) }));
    });
    nodes.push(months);
    return nodes;
  }

  /** Le quattro punte della stella del mese più pieno. */
  function glint(x, y, size) {
    const at = (dx, dy) => (x + dx * size) + ' ' + (y + dy * size);
    const center = x + ' ' + y;
    return 'M' + at(0, -1) + 'Q' + center + ' ' + at(1, 0) + 'Q' + center + ' ' + at(0, 1) + 'Q' + center + ' ' + at(-1, 0) + 'Q' + center + ' ' + at(0, -1) + 'z';
  }

  /** «48 h 20 min», «di focus», «Il tempo di 24 film». */
  function tileOf(tile) {
    const node = make('li', 'week-tile year-tile');
    node.dataset.measure = tile.key;
    node.append(make('strong', 'week-tile__value', tile.value), ' ', make('span', 'week-tile__label', tile.label));
    if (tile.note) node.append(' ', make('span', 'week-tile__note', tile.note));
    return node;
  }

  /** «Il giorno», «martedì 15 settembre», «14 attività»; per un'abitudine, senza la prima. */
  function rowOf({ label, value, count }) {
    const node = make('li', 'year-row');
    const text = make('span', 'year-row__text');
    if (label) text.append(make('span', 'year-row__label', label), ' ');
    text.append(make('span', 'year-row__value', value));
    node.append(text, ' ', make('span', 'year-row__count', count));
    return node;
  }

  /** Il grafico dei giorni della settimana, come in «Le tue settimane», e sotto la frase. */
  function whenOf(when) {
    const chart = WU.chartOf({ ...when, key: 'done' });
    return when.text ? [chart, make('p', 'week-notes', when.text)] : [chart];
  }

  /* ---------- Gesti e movimenti ---------- */

  /** Apre il foglio sull'anno da raccontare adesso; senza, non fa niente. `now` (Date) è adesso. */
  function open(now = new Date()) {
    const today = utils.toISODate(now);
    const start = Y.startYear(ctx.getState().stats, today);
    if (start === null) return;
    year = start;
    drawn = {};
    ideas = new Map();
    refresh(today);
    els.live.textContent = '';
    ctx.setAutofocus(els.sheet, els.title);
    ctx.openSheet(els.sheet);
    els.body.scrollTop = 0;
    lightUp();
  }

  /** Il cielo si accende: prima le stelle, dalle più tenui, poi la linea e i mesi. Solo opacity; con «Riduci movimento» niente. */
  function lightUp() {
    if (!M.canAnimate()) return;
    const animations = Array.from(els.layer.children, (node, i) => node.animate([{ opacity: 0 }, { opacity: 1 }], {
      duration: M.ms('celebrate') / 2, delay: M.ms('quick') + i * M.ms('quick'), easing: M.ease('out'), fill: 'backwards'
    }));
    // Rete di sicurezza: se i fotogrammi si fermano (pagina nascosta), il cielo arriva comunque acceso
    setTimeout(() => animations.forEach(animation => {
      if (animation.playState === 'running' || animation.playState === 'paused') animation.finish();
    }), M.ms('celebrate') + M.ms('quick') * animations.length);
  }

  /** L'anno prima (-1) o dopo (1), tra quelli da raccontare: entra dalla parte da cui arriva. Ai due capi non succede niente. */
  function go(step) {
    const target = Y.move(ctx.getState().stats, year, step, drawn.today);
    if (target === year) return;
    year = target;
    ideas = new Map();
    const view = draw();
    els.body.scrollTop = 0;
    els.live.textContent = view.say;
    M.slideIn(els.content, step * SLIDE);
  }

  function onKey(event) {
    const step = KEYS[event.key];
    if (!step || els.nav.hidden || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    event.preventDefault();
    go(step);
  }

  /* ---------- Avvio ---------- */

  function init(context) {
    ctx = context;
    Object.assign(els, {
      sheet: byId('year-sheet'),
      title: byId('year-sheet-title'),
      nav: byId('year-nav'),
      prev: byId('year-prev'),
      next: byId('year-next'),
      live: byId('year-live'),
      body: byId('year-body'),
      content: byId('year'),
      done: byId('year-done'),
      doneLabel: byId('year-done-label'),
      days: byId('year-days'),
      sky: byId('year-sky'),
      layer: byId('year-sky-layer'),
      months: byId('year-months'),
      note: byId('year-note'),
      tiles: byId('year-tiles'),
      moments: byId('year-moments'),
      momentsList: byId('year-moments-list'),
      when: byId('year-when'),
      habits: byId('year-habits'),
      habitsList: byId('year-habits-list'),
      lists: byId('year-lists'),
      listsList: byId('year-lists-list'),
      ideas: byId('year-ideas'),
      ideasTitle: byId('year-ideas-title'),
      ideasList: byId('year-ideas-list'),
      end: byId('year-end'),
      endTitle: byId('year-end-title'),
      endText: byId('year-end-text')
    });
    ctx.setupSheet(els.sheet);
    els.prev.addEventListener('click', () => go(-1));
    els.next.addEventListener('click', () => go(1));
    byId('year-picture').addEventListener('click', () => ctx.openPicture(Y.picture(ctx.getState().stats, year, drawn.today)));
    els.sheet.addEventListener('keydown', onKey);
    /** Il foglio, se è aperto: gli avvisi vanno lì sopra. */
    const host = () => (els.sheet.open ? els.sheet : null);
    return { open, render, host };
  }

  Aura.yearUI = { init };
})(window.Aura = window.Aura || {});
