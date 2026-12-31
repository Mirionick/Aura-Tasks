/*
 * Aura Tasks — l'ordine che si vuole, nella pagina (P-020, passo 20.3; specifica in docs/ordine.md):
 * - open(): il posto che si apre mentre si trascina una card (il gesto è di js/ui-drag.js). Le altre si spostano per farle spazio,
 *   e un riquadro dice dove starebbe;
 * - la tastiera: Alt con ↑ o ↓ sposta l'attività che ha il fuoco, e il lettore di schermo sente «2ª di 5».
 * Gli elenchi dove l'ordine si sceglie hanno `data-order` con il loro giorno (vuoto: senza data); con `data-loose` tengono solo le
 * attività senza ora, con `data-far` solo quelle che non scadono nei prossimi giorni. I conti e le regole stanno in js/order.js. Le card si spostano solo con transform.
 */
(function (Aura) {
  'use strict';

  const { utils, deadline: DL, order: OR, motion: M } = Aura;

  const FOCUSABLE = 'a[href], button, input';

  let ctx = null;
  let live = null;
  let timer = 0;

  const seen = el => el.getClientRects().length > 0;
  /** Le attività di un elenco, come si vedono: né i segni di uno scorrimento, né quelle piegate. */
  const cardsOf = list => Array.from(list.children).filter(el => el.dataset.id && seen(el));
  const tasksOf = (cards, tasks) => cards.map(card => tasks.find(task => task.id === card.dataset.id));

  /* ---------- Il posto che si apre ---------- */

  /**
   * Prende le misure della scheda `root` per la card `node` dell'attività `id`; `block` è quello che si toglie dall'elenco (la card, o la
   * sua riga in «Con orario»), `getTasks()` le attività di adesso. Le misure sono in px dall'inizio della pagina. Restituisce:
   * - at(y, x): il posto più vicino a quel punto, o null se resta dov'è (con `x`, il mouse, solo se è lì vicino);
   * - show(spot): le altre card le fanno posto; con null tornano dov'erano;
   * - has(el): in quella parte della pagina c'è un posto per lei, o è da lì che viene; dayAt(y, x): l'elenco in quel punto;
   * - home(): dov'era la card, nello schermo; box(spot): dove starebbe;
   * - again(node, block): dopo un ridisegno, le misure nuove; ready(): da qui in poi le card scivolano; close().
   */
  function open({ root, node, block, id, getTasks }) {
    const hole = document.createElement('div');
    hole.className = 'drag-hole';
    hole.setAttribute('aria-hidden', 'true');
    document.body.appendChild(hole);

    let els = [];     // gli elementi dei blocchi, uno per uno
    let blocks = [];  // e le loro misure (vedi push() in js/order.js)
    let card = null;  // { index, height, gap }
    let lists = [];   // gli elenchi con un ordine: { el, date, top, bottom }
    let zones = [];   // e i posti che ci sono per questa card (vedi zones() in js/order.js)
    let shown = null;
    let origin = null; // dov'è la card nella pagina

    const inPage = el => {
      const rect = el.getBoundingClientRect();
      return { top: rect.top + window.scrollY, left: rect.left + window.scrollX, width: rect.width, height: rect.height };
    };

    /** I blocchi di `parent`: quelli con dentro un elenco si aprono, gli altri si muovono interi. */
    function walk(el, parent, inside) {
      Array.from(el.children).forEach(child => {
        const opens = child !== block && inside.some(item => child.contains(item));
        if (!seen(child)) { // un contenitore che non conta (display: contents): valgono i suoi
          if (opens) walk(child, parent, inside);
          return;
        }
        els.push(child);
        blocks.push({ ...inPage(child), parent });
        if (opens) walk(child, blocks.length - 1, inside);
      });
    }

    function measure() {
      release();
      const now = Date.now();
      const tasks = getTasks();
      const ordered = Array.from(root.querySelectorAll('[data-order]')).filter(seen);
      els = [];
      blocks = [];
      walk(root, -1, ordered.concat(block));
      const index = els.indexOf(block);
      const from = index < 0 ? null : blocks[index];
      origin = inPage(node);
      card = { index, height: from ? from.height : origin.height, gap: parseFloat(getComputedStyle(block.parentElement).rowGap) || 10 };
      lists = ordered.map(el => ({ el, date: el.dataset.order || null, ...inPage(el) }));
      zones = OR.zones(blocks, card, lists.map(({ el, date }) => {
        const task = OR.landing(tasks, id, date, now);
        const cards = cardsOf(el).filter(other => other !== block);
        const rest = tasksOf(cards, tasks);
        const fits = task && !(task.time && 'loose' in el.dataset) && !('far' in el.dataset && DL.isNear(task, utils.todayISO(now))) && !rest.includes(undefined);
        return { el, date, task, rest, list: els.indexOf(el), cards: cards.map(other => els.indexOf(other)), ...(fits ? OR.slots(task, rest) : OR.NOWHERE) };
      }));
    }

    /** Senza scivolare: per misurare, e quando è finita. */
    function release() {
      els.forEach(el => {
        el.classList.remove('makes-room');
        if (el !== block) el.style.transform = '';
      });
      shown = null;
    }

    function ready() {
      void root.offsetHeight; // quello che è già cambiato resta com'è: scivolano solo gli spostamenti che vengono
      els.forEach(el => el.classList.add('makes-room'));
    }

    const at = (y, x = null) => OR.nearest(zones, { height: card.height, y, x, reach: x === null ? Infinity : Math.max(card.height, 64) });

    function show(spot) {
      if (spot === shown) return false;
      const jump = !shown;
      shown = spot;
      const moves = spot ? OR.shifts(blocks, card, spot) : [];
      els.forEach((el, i) => {
        const to = moves[i] ? 'translateY(' + moves[i] + 'px)' : '';
        if (el !== block && el.style.transform !== to) el.style.transform = to;
      });
      block.classList.toggle('is-away', Boolean(spot));
      if (jump || !spot) hole.classList.remove('is-ready');
      if (!spot) return true;
      hole.style.width = spot.width + 'px';
      hole.style.height = card.height + 'px';
      hole.style.transform = 'translate(' + spot.left + 'px, ' + spot.top + 'px)';
      if (jump) void hole.offsetHeight; // compare già al suo posto, e poi scivola da uno all'altro
      hole.classList.add('is-ready');
      return true;
    }

    const onScreen = ({ top, left }) => ({ top: top - window.scrollY, left: left - window.scrollX });

    measure();
    ready();
    return {
      at,
      show,
      ready,
      has: el => zones.some(({ group, home, spots }) => group.el && el.contains(group.el) && (home !== null || spots.length > 0)),
      dayAt: (y, x = null) => lists.find(({ top, left, width, height }) => y >= top && y <= top + height && (x === null || (x >= left && x <= left + width))) || null,
      home: () => onScreen(origin),
      box: onScreen,
      between: ({ group: { date, task, rest }, at: place }) => ({ date, ...OR.neighbours(task, rest, place) }),
      again(newNode, newBlock) {
        [node, block] = [newNode, newBlock];
        measure();
      },
      close() {
        release();
        block.classList.remove('is-away');
        hole.remove();
      }
    };
  }

  const SHOW = 1500; // ms: quanto dura il gesto fatto vedere dalla guida

  /** «Mostrami» della guida: la card si solleva, va un poco più su e torna al suo posto. */
  function show(card) {
    if (!M.canAnimate()) return;
    const up = { transform: 'translateY(-14px) scale(1.02)' };
    card.classList.add('is-landing'); // sopra le altre
    const done = () => card.classList.remove('is-landing');
    card.animate([{ transform: 'none', easing: M.ease('out') }, { ...up, offset: .3 }, { ...up, offset: .7, easing: M.ease('out') }, { transform: 'none' }], { duration: SHOW })
      .finished.then(done, done);
  }

  /* ---------- La tastiera ---------- */

  function say(text) {
    clearTimeout(timer);
    live.textContent = ''; // lo stesso testo di prima si sente di nuovo
    timer = setTimeout(() => { live.textContent = text; }, 60);
  }

  /** La card nello schermo, là dove sta arrivando: scrollIntoView() conterebbe il punto in cui è mentre scivola. */
  function reveal(card) {
    const moves = typeof card.getAnimations === 'function' ? card.getAnimations() : [];
    const times = moves.map(move => move.currentTime);
    moves.forEach(move => { move.currentTime = move.effect.getComputedTiming().endTime; });
    card.scrollIntoView({ block: 'nearest' });
    moves.forEach((move, i) => { move.currentTime = times[i]; });
  }

  function onKey(event) {
    const way = event.key === 'ArrowUp' ? -1 : event.key === 'ArrowDown' ? 1 : 0;
    if (!way || !event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.defaultPrevented) return;
    const node = event.target.closest('.task');
    const { tasks } = ctx.getState();
    const task = node && tasks.find(item => item.id === node.dataset.id);
    if (!task || task.done || !ctx.canOrder()) return;
    event.preventDefault();
    const home = ctx.homeOf(node);
    const spot = Array.from(node.querySelectorAll(FOCUSABLE)).indexOf(document.activeElement);
    const text = move(node, task, tasks, way);
    // La card è stata ridisegnata: il fuoco resta dov'era, su di lei
    const again = node.isConnected ? null : Array.from(home.querySelectorAll('.task')).find(card => card.dataset.id === task.id);
    const target = again && again.querySelectorAll(FOCUSABLE)[Math.max(0, spot)];
    if (target) {
      target.focus({ preventScroll: true });
      reveal(again);
    }
    say(text);
  }

  /** Un posto più su o più giù, e la frase per il lettore di schermo. */
  function move(node, task, tasks, way) {
    const list = node.closest('[data-order]');
    if (!list || task.time) return task.time && node.closest('[data-order], .sched') ? OR.timedText(task) : OR.TEXTS.byDay;
    const all = cardsOf(list);
    const rest = tasksOf(all.filter(card => card !== node), tasks);
    const { from, to } = OR.slots(task, rest);
    const place = all.indexOf(node) + way;
    if (place > to) return OR.TEXTS.ends.down;
    if (place < from) return from ? OR.TEXTS.belowTimed : OR.TEXTS.ends.up;
    const { tasks: next, step } = OR.drop(tasks, task.id, { date: task.date || null, ...OR.neighbours(task, rest, place) }, Date.now());
    if (step) ctx.commit(next);
    return OR.placeText(place + 1, all.length);
  }

  /** `context`: { root (dove stanno le card), getState, commit(tasks), canOrder(), homeOf(node) (la parte che la contiene e resta) }. */
  function init(context) {
    ctx = context;
    live = document.getElementById('order-live');
    ctx.root.addEventListener('keydown', onKey);
  }

  Aura.orderUI = { init, open, show };
})(window.Aura = window.Aura || {});
