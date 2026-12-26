/*
 * Aura Tasks — una lista alla volta (P-013, passo 13.2; specifica in docs/liste.md, «Una lista alla volta»).
 * Sul telefono una riga di pulsanti in Focus e nell'Agenda: «Tutte», le liste con qualcosa da fare e quelle da spuntare. Sul
 * computer le liste stanno nella barra laterale, e su una si porta anche un'attività con il mouse (js/ui-drag.js). In fondo
 * alle due schede, con una lista scelta, quante attività restano fuori, con «Mostra tutte».
 * Qui solo la pagina: la lista scelta sta in prefs.onlyList e la cambia app.js, che poi ridisegna. La logica è in js/lists.js.
 */
(function (Aura) {
  'use strict';

  const { lists: L, motion: M } = Aura;

  const byId = id => document.getElementById(id);
  // Il pulsante della lista scelta resta staccato dal bordo della riga, così si vede che dopo ce n'è un altro
  const PEEK = 36;

  let ctx = null;
  const els = {};
  const drawn = new Map(); // gruppo di pulsanti → quello che mostra: si ridisegna solo quando cambia

  /* ---------- I pulsanti ---------- */

  function part(cls, text) {
    const el = document.createElement('span');
    el.className = cls;
    if (text) el.textContent = text;
    return el;
  }

  /** Il pulsante di una scelta (Aura.lists.choices): lo stato premuto e quello che legge il lettore di schermo. */
  function choiceButton(choice, cls) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = cls;
    button.dataset.only = choice.id || '';
    button.setAttribute('aria-pressed', String(choice.pressed));
    button.setAttribute('aria-label', L.choiceLabel(choice));
    return button;
  }

  /** Sul telefono: una pillola con il puntino, il nome e quante ne ha da fare. */
  function chip(choice) {
    const button = choiceButton(choice, 'only');
    const pill = part('only__pill');
    if (choice.color) {
      pill.classList.add('list-mark');
      pill.dataset.color = choice.color;
    }
    pill.append(part('only__name', choice.name));
    if (choice.count) pill.append(part('only__count', String(choice.count)));
    button.append(pill);
    return button;
  }

  /** Sul computer: una riga della barra laterale; su una lista si può lasciare un'attività (data-drop-list). */
  function sideRow(choice) {
    const button = choiceButton(choice, 'side-list');
    if (choice.color) {
      button.dataset.color = choice.color;
      button.dataset.dropList = choice.id;
    }
    button.append(part('side-list__dot'), part('side-list__name', choice.name));
    if (choice.count) button.append(part('side-list__count', String(choice.count)));
    return button;
  }

  /** I pulsanti di `box`, con il fuoco sulla stessa scelta di prima. Restituisce true se sono cambiati. */
  function draw(box, choices, make) {
    const signature = JSON.stringify(choices);
    if (drawn.get(box) === signature) return false;
    drawn.set(box, signature);
    const active = document.activeElement;
    const focused = active && box.contains(active) ? active.dataset.only : null;
    box.replaceChildren(...choices.map(make));
    if (focused !== null) focusIn(box, focused);
    return true;
  }

  /** Il fuoco sul pulsante di una lista (`id` vuoto: «Tutte»), o su «Tutte» se quella lista non c'è più. */
  function focusIn(box, id) {
    const buttons = Array.from(box.querySelectorAll('[data-only]'));
    const target = buttons.find(button => button.dataset.only === (id || '')) || buttons[0];
    if (target) target.focus({ preventScroll: true });
  }

  /** Porta il pulsante scelto nella parte della riga che si vede: scorre solo la riga, mai la pagina. */
  function reveal(row, smooth) {
    const button = row.querySelector('[aria-pressed="true"]');
    const space = row.getBoundingClientRect();
    if (!button || !space.width || row.scrollWidth <= row.clientWidth) return;
    const place = button.getBoundingClientRect();
    const before = place.left - space.left - PEEK;
    const after = place.right - space.right + PEEK;
    const move = before < 0 ? before : after > 0 ? Math.min(after, before) : 0;
    if (move) row.scrollBy({ left: move, behavior: smooth && M.canAnimate() ? 'smooth' : 'auto' });
  }

  /* ---------- Per app.js ---------- */

  /** Con i dati di adesso: le righe del telefono, oppure la barra laterale. Senza liste non c'è niente. */
  function render() {
    const { lists, tasks, items } = ctx.getState();
    const chosen = ctx.shown();
    const wide = ctx.isWide();
    const chips = wide ? [] : L.choices(lists, tasks, chosen, { items });
    els.rows.forEach(row => {
      row.hidden = !chips.length;
      if (draw(row, chips, chip)) reveal(row, true);
    });
    // Motivazione mostra sempre tutte le liste: lì nella barra laterale nessuna è scelta, e un clic porta a Focus
    const all = wide ? L.choices(lists, tasks, chosen, { every: true, items }) : [];
    els.side.hidden = !all.length;
    draw(els.sideRows, ctx.filters() ? all : all.map(choice => ({ ...choice, pressed: false })), sideRow);
    els.add.hidden = !L.canAdd(lists);
  }

  /** Una scheda si apre: la sua riga parte dalla lista scelta. */
  function enter() {
    render();
    els.rows.forEach(row => reveal(row, false));
  }

  /** In fondo a una scheda (`tab`: 'focus' o 'agenda'): quello che non si vede (Aura.lists.restText), o niente. */
  function rest(tab, text) {
    const { box, words } = els.rest[tab];
    box.hidden = !text;
    words.textContent = text;
  }

  /** Il fuoco sulla lista `id` (null per «Tutte»): quella appena creata, o «Tutte» dopo «Mostra tutte», che sparisce. */
  function focus(id) {
    const box = ctx.isWide() ? els.sideRows : els.rows.find(row => row.getClientRects().length);
    if (box) focusIn(box, id);
  }

  function onTap(event) {
    const button = event.target.closest('[data-only]');
    if (button) ctx.choose(button.dataset.only || null);
  }

  /**
   * `context`: getState(), shown() (la lista scelta, o null), filters() (la scheda aperta mostra una lista alla volta),
   * choose(id) (null per «Tutte»; la lista già scelta torna a «Tutte»), showAll() («Mostra tutte»), isWide() (la barra
   * laterale del computer), newList() e openLists().
   */
  function init(context) {
    ctx = context;
    drawn.clear();
    const restOf = tab => {
      const box = byId(tab + '-rest');
      box.querySelector('button').addEventListener('click', () => ctx.showAll());
      return { box, words: box.firstElementChild };
    };
    Object.assign(els, {
      rows: [byId('focus-lists'), byId('agenda-lists')],
      rest: { focus: restOf('focus'), agenda: restOf('agenda') },
      side: byId('side-lists'),
      sideRows: byId('side-lists-rows'),
      add: byId('side-lists-add')
    });
    els.rows.concat(els.sideRows).forEach(box => box.addEventListener('click', onTap));
    els.add.addEventListener('click', () => ctx.newList());
    byId('side-lists-edit').addEventListener('click', () => ctx.openLists());
    return { render, enter, rest, focus };
  }

  Aura.listFilterUI = { init };
})(window.Aura = window.Aura || {});
