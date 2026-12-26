/*
 * Aura Tasks — «Le solite» nella pagina (P-016, passo 16.4; specifica in docs/le-solite.md): sotto il campo di una lista da
 * spuntare, in una riga, le cose che tornano sempre e adesso non sono da prendere. Un tocco le rimette in lista, un altro le
 * ritoglie. Quali sono lo dice js/usual.js; la riga la disegna js/ui-checklist.js insieme alla sua lista.
 * Toccando, la riga resta com'è: si va avanti a scegliere senza che le altre si spostino sotto il dito. Quelle messe in
 * lista escono tutte insieme, un momento dopo l'ultimo tocco, come le righe spuntate.
 */
(function (Aura) {
  'use strict';

  const { checklist: CK, usual: US, motion: M } = Aura;

  const byId = id => document.getElementById(id);
  const STAY_MS = 1600; // come le righe spuntate (js/ui-checklist.js)

  let ctx = null;
  let listId = null;        // la lista di cui si vede la riga
  let timer = null;
  const els = {};
  const chips = new Map();  // id → il suo pulsante: resta lo stesso da un disegno all'altro, con il suo fuoco
  const chosen = new Map(); // id → com'era la cosa prima del tocco

  function newChip(id) {
    const chip = els.template.content.firstElementChild.cloneNode(true);
    chip.dataset.usual = id;
    chip.dataset.flip = 'usual:' + id;
    chips.set(id, chip);
    return chip;
  }

  /** Scrive solo quello che è cambiato: la riga si ridisegna a ogni spunta, e di solito i suoi pulsanti sono gli stessi. */
  function fill(chip, item) {
    const name = chip.querySelector('.usual__name');
    if (name.textContent !== item.title) name.textContent = item.title;
    const pressed = String(item.got === null);
    if (chip.getAttribute('aria-pressed') === pressed) return;
    chip.setAttribute('aria-pressed', pressed);
    chip.querySelector('use').setAttribute('href', item.got === null ? '#i-check' : '#i-plus');
  }

  /** Il fuoco della tastiera è nella riga: finché non va avanti, quelle scelte restano, perché il fuoco si perderebbe. */
  const hasKeyboard = () => els.root.contains(document.activeElement) && document.activeElement.matches(':focus-visible');

  /** La riga della lista scelta in Focus, o niente (null). Mentre si sceglie cambia solo chi è premuto. true se si vede. */
  function draw(list) {
    const id = list ? list.id : null;
    const { items } = ctx.getState();
    if (id !== listId) {
      listId = id;
      chosen.clear();
      clearTimeout(timer);
      timer = null;
    }
    const still = timer !== null || (chosen.size > 0 && hasKeyboard());
    const here = () => Array.from(els.row.children, chip => CK.find(items, chip.dataset.usual)).filter(item => item && item.list === id);
    const shown = !id ? [] : still ? here() : US.of(items, id, Date.now());
    const ids = new Set(shown.map(item => item.id));
    chips.forEach((chip, key) => {
      if (ids.has(key)) return;
      chip.remove(); // se torna è un altro: questo diventa la sua uscita (js/motion.js)
      chips.delete(key);
    });
    shown.forEach((item, index) => {
      const chip = chips.get(item.id) || newChip(item.id);
      fill(chip, item);
      if (els.row.children[index] !== chip) els.row.insertBefore(chip, els.row.children[index] || null);
    });
    els.root.hidden = !shown.length;
    return shown.length > 0;
  }

  function wait() {
    clearTimeout(timer);
    timer = setTimeout(move, STAY_MS);
  }

  /** Passato il momento, quelle messe in lista lasciano il posto alle altre. */
  function move() {
    timer = null;
    if (!chosen.size || hasKeyboard()) return; // la riprende onFocusOut
    const hadFocus = els.root.contains(document.activeElement);
    const before = M.snapshot(ctx.root);
    chosen.clear();
    draw(ctx.shown());
    M.play(ctx.root, before);
    if (hadFocus && !els.root.contains(document.activeElement)) ctx.root.focus({ preventScroll: true });
  }

  function onFocusOut() {
    if (chosen.size && !timer) wait();
  }

  function onTap(event) {
    const chip = event.target.closest('[data-usual]');
    if (!chip) return;
    const id = chip.dataset.usual;
    const { items } = ctx.getState();
    const item = CK.find(items, id);
    if (!item) return;
    wait();
    if (item.got !== null) {
      chosen.set(id, item);
      ctx.put(CK.putBack(items, id, Date.now()), id);
      return;
    }
    const was = chosen.get(id); // senza, l'ha messa in lista un altro dispositivo mentre si sceglieva
    chosen.delete(id);
    ctx.take(was ? CK.restore(items, [was]) : CK.remove(items, [id]), item);
  }

  /**
   * `context`: getState, shown() (la lista scelta in Focus, o null), root (la pagina, per le animazioni), put(items, id) e
   * take(items, item), che salvano l'elenco con una cosa rimessa o ritolta e lo dicono al lettore di schermo.
   */
  function init(context) {
    ctx = context;
    chips.clear();
    chosen.clear();
    clearTimeout(timer);
    timer = null;
    listId = null;
    Object.assign(els, { root: byId('usual'), row: byId('usual-row'), template: byId('usual-chip-template') });
    els.root.addEventListener('click', onTap);
    els.root.addEventListener('focusout', onFocusOut);
    return { draw };
  }

  Aura.usualUI = { init };
})(window.Aura = window.Aura || {});
