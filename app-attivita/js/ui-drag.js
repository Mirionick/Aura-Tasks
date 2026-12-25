/*
 * Aura Tasks — trascinare con il mouse, sul computer (P-007, passo 7.2; vedi docs/computer.md, «Trascinare»).
 * Nell'Agenda si preme su una card, la si porta su un giorno (una colonna della settimana o un giorno del calendario del
 * mese) oppure su «Da pianificare», e la si lascia; dall'Agenda e da Focus, anche su una lista della barra laterale (P-013,
 * passo 13.2). Solo con il mouse o il trackpad (Aura.agenda.dragAccepts): con il dito e con la penna si scorre la pagina e
 * si scorrono le card come sempre (js/ui-swipe.js). Il trascinamento parte dopo 6 px: prima è un clic, e la card si apre
 * come sempre.
 * Qui solo il gesto: la card che segue il mouse, il posto che si accende dove si può lasciare, Esc, il ritorno al suo
 * posto e il clic da non contare. Che cosa si trascina, dove si può lasciare e che cosa succede lo dice js/ui-agenda.js,
 * che lo avvia con init(). Movimenti solo con transform e opacity (Aura.motion); niente con «Riduci movimento».
 */
(function (Aura) {
  'use strict';

  const { agenda: A, motion: M } = Aura;

  // Una card larga (il giorno scelto nella vista del mese) segue il mouse in piccolo, come una card della settimana.
  const CHIP_MAX = 260;
  // Sopra un posto più piccolo della card (un giorno del calendario) la card si sposta sotto a destra del mouse, a questa
  // distanza: il giorno acceso resta visibile.
  const ASIDE = { x: 16, y: 20 };

  let ctx = null;
  let press = null;  // il tasto premuto su una card: { id, node, home, x, y, pointerId, cancelled }
  let drag = null;   // il trascinamento in corso: { id, node, home, chip, shift, card, size, offsetX, offsetY, zone, refusal, lit, aside }
  let swallow = false; // il clic che il browser manda subito dopo aver lasciato il tasto di un trascinamento (o dopo Esc)

  /* ---------- Il gesto ---------- */

  function onDown(event) {
    if (press || drag || !A.dragAccepts(event) || !ctx.enabled()) return;
    const found = ctx.source(event.target);
    if (!found) return;
    press = { ...found, x: event.clientX, y: event.clientY, pointerId: event.pointerId, cancelled: false };
    listen(true);
  }

  function listen(on) {
    const method = on ? 'addEventListener' : 'removeEventListener';
    window[method]('pointermove', onMove, true);
    window[method]('pointerup', onUp, true);
    window[method]('pointercancel', onCancel, true);
    window[method]('keydown', onKey, true);
    window[method]('dragstart', onNativeDrag, true);
    window[method]('blur', onCancel);
  }

  function onMove(event) {
    if (!press || event.pointerId !== press.pointerId || press.cancelled) return;
    if (!drag) {
      if (!A.dragStarted(event.clientX - press.x, event.clientY - press.y)) return;
      if (!start()) {
        stop();
        return;
      }
    }
    event.preventDefault();
    follow(event.clientX, event.clientY);
  }

  function onUp(event) {
    if (!press || event.pointerId !== press.pointerId) return;
    if (press.cancelled) {
      swallowClick(); // dopo Esc: il clic di questo tasto non apre la card
      stop();
      return;
    }
    if (!drag) {
      stop(); // un clic: la card si apre come sempre
      return;
    }
    event.preventDefault();
    follow(event.clientX, event.clientY);
    swallowClick();
    const { id, zone, refusal } = drag;
    if (zone && !refusal) land(zone);
    else {
      goBack();
      if (zone && refusal) ctx.refuse(id, zone, refusal);
    }
    stop();
  }

  /** Esc durante il trascinamento: la card torna al suo posto. Il tasto è ancora premuto: il suo clic non conterà. */
  function onKey(event) {
    if (event.key !== 'Escape' || !drag) return;
    event.preventDefault();
    event.stopPropagation();
    goBack();
    press.cancelled = true;
  }

  /** Il tasto non arriva più (finestra lasciata, gesto interrotto dal sistema): la card torna al suo posto. */
  function onCancel() {
    if (drag) goBack();
    stop();
  }

  // Il trascinamento del browser (testo selezionato, immagini) non parte mentre si trascina una card
  function onNativeDrag(event) {
    if (press) event.preventDefault();
  }

  /**
   * Il clic che chiude un trascinamento non apre la card. Il browser lo manda subito dopo pointerup, nello stesso giro: un
   * clic che arriva dopo (anche solo un attimo dopo, per esempio su «Annulla» dell'avviso) vale come sempre.
   */
  function swallowClick() {
    swallow = true;
    setTimeout(() => { swallow = false; }, 0);
  }

  function onClick(event) {
    if (!swallow) return;
    swallow = false;
    event.preventDefault();
    event.stopPropagation();
  }

  /* ---------- La card che segue il mouse ---------- */

  /** La card da cui si parte, com'è adesso: la stessa, o quella nuova se intanto la pagina è stata ridisegnata. */
  const current = from => (from.node && from.node.isConnected ? from.node : ctx.find(from.id, from.home));

  function start() {
    // La card premuta può essere stata ridisegnata intanto (un minuto che passa): si cerca quella nuova
    press.node = current(press);
    const card = press.node ? ctx.chip(press.id) : null;
    if (!card) return false;
    const rect = press.node.getBoundingClientRect();
    // Tre strati: chip segue il mouse, shift la sposta di lato sopra un posto piccolo, card si solleva
    const chip = document.createElement('div');
    chip.className = 'drag-chip';
    chip.setAttribute('aria-hidden', 'true');
    chip.style.width = Math.min(rect.width, CHIP_MAX) + 'px';
    const shift = document.createElement('div');
    card.classList.add('drag-chip__card');
    shift.appendChild(card);
    chip.appendChild(shift);
    document.body.appendChild(chip);
    const size = chip.getBoundingClientRect();
    // Il punto della card sotto il mouse resta lo stesso; se la card è più piccola dell'originale, resta dentro di lei
    drag = {
      id: press.id,
      node: press.node,
      home: press.home,
      chip,
      shift,
      card,
      size: { width: size.width, height: size.height },
      offsetX: Math.max(8, Math.min(press.x - rect.left, size.width - 12)),
      offsetY: Math.max(8, Math.min(press.y - rect.top, size.height - 8)),
      zone: null,
      refusal: null,
      lit: null,
      aside: false
    };
    press.node.classList.add('is-drag-source');
    document.documentElement.classList.add('is-dragging');
    const selection = typeof window.getSelection === 'function' ? window.getSelection() : null;
    if (selection) selection.removeAllRanges(); // il testo che il mouse stava selezionando
    if (M.canAnimate()) {
      card.animate([{ transform: 'none' }, { transform: 'rotate(2deg) scale(1.03)' }],
        { duration: M.ms('quick'), easing: M.ease('out'), fill: 'forwards' });
    }
    return true;
  }

  /** La card va sotto il mouse; il posto sotto di lei si accende se ci si può lasciare. */
  function follow(x, y) {
    drag.chip.style.transform = 'translate(' + (x - drag.offsetX) + 'px, ' + (y - drag.offsetY) + 'px)';
    const hit = document.elementFromPoint(x, y);
    const zone = hit ? ctx.zone(hit) : null;
    const refusal = zone ? ctx.check(drag.id, zone) : null;
    const lit = zone && !refusal ? zone.el : null;
    if (drag.lit !== lit) {
      if (drag.lit) drag.lit.classList.remove('is-drop');
      if (lit) lit.classList.add('is-drop');
      drag.lit = lit;
    }
    // Un posto che dice di no (un giorno passato, una ripetizione su «Da pianificare»): il puntatore lo dice subito
    document.documentElement.classList.toggle('is-refused', Boolean(zone && refusal && refusal !== 'same'));
    const aside = Boolean(zone) && smallerThanCard(zone.el);
    if (aside !== drag.aside) moveAside(aside);
    drag.zone = zone;
    drag.refusal = refusal;
  }

  /** true se il posto è più stretto o più basso della card che segue il mouse: la card lo coprirebbe. */
  function smallerThanCard(el) {
    const rect = el.getBoundingClientRect();
    return rect.width < drag.size.width || rect.height < drag.size.height;
  }

  /** La card va sotto a destra del mouse (`on`), o torna sotto il mouse; scivolando, se il movimento non è ridotto. */
  function moveAside(on) {
    drag.aside = on;
    slide(drag.shift, on ? 'translate(' + (drag.offsetX + ASIDE.x) + 'px, ' + (drag.offsetY + ASIDE.y) + 'px)' : 'none');
  }

  /** Porta `shift` alla trasformazione `to`, da dove si trova adesso (anche a metà di uno spostamento). */
  function slide(shift, to, duration = M.ms('quick')) {
    const from = getComputedStyle(shift).transform;
    if (typeof shift.getAnimations === 'function') shift.getAnimations().forEach(animation => animation.cancel());
    shift.style.transform = to === 'none' ? '' : to;
    if (M.canAnimate() && from !== to) {
      shift.animate([{ transform: from }, { transform: to }], { duration, easing: M.ease('out') });
    }
  }

  /**
   * Lasciata dove si può. Se la card nel posto nuovo è grande come quella che segue il mouse (una card della settimana),
   * parte da lì e scivola al suo posto: prima del ridisegno quella vecchia va dove sta la card sotto il mouse, così il
   * movimento delle card (Aura.motion, in commit()) la prende da lì. Altrimenti la card sotto il mouse sparisce dentro il
   * giorno (o la lista), e quella vecchia esce dal suo posto come sempre, se ne esce.
   */
  function land(zone) {
    const { id, chip, shift, card } = drag;
    const node = current(drag);
    const keyed = node ? node.closest('[data-flip]') : null;
    const settle = Boolean(keyed) && ctx.compact(node, zone);
    const to = shift.getBoundingClientRect();
    if (settle) {
      const from = keyed.getBoundingClientRect();
      keyed.style.transform = 'translate(' + (to.left - from.left) + 'px, ' + (to.top - from.top) + 'px)';
    }
    if (node) node.classList.remove('is-drag-source');
    // Prima del ridisegno: refresh() non deve spegnere la card nel posto nuovo
    clearLit();
    drag = null;
    document.documentElement.classList.remove('is-dragging', 'is-refused');
    if (settle || !M.canAnimate()) chip.remove();
    else fade(chip, card);
    const moved = ctx.drop(id, zone);
    if (!moved && keyed) keyed.style.transform = ''; // non salvata: la card resta dov'era
  }

  /** La card sotto il mouse rimpicciolisce e sfuma, lì dove è stata lasciata. */
  function fade(chip, card) {
    const animation = card.animate([{ transform: 'rotate(2deg) scale(1.03)', opacity: 1 }, { transform: 'scale(.8)', opacity: 0 }],
      { duration: M.ms('exit'), easing: M.ease('out'), fill: 'forwards' });
    const gone = () => chip.remove();
    animation.finished.then(gone, gone);
    setTimeout(gone, M.ms('exit') + 100); // se i fotogrammi si fermano
  }

  /** Non lasciata (fuori da un posto, su un posto che dice di no, Esc): la card torna al suo posto. */
  function goBack() {
    const { chip, shift, card, aside } = drag;
    const node = current(drag) || drag.node;
    clearLit();
    document.documentElement.classList.remove('is-dragging', 'is-refused');
    drag = null;
    const home = node && node.isConnected ? node.getBoundingClientRect() : null;
    const done = () => {
      chip.remove();
      if (node) node.classList.remove('is-drag-source');
    };
    if (!home || !M.canAnimate()) {
      done();
      return;
    }
    const duration = M.ms('move');
    chip.animate([{ transform: chip.style.transform }, { transform: 'translate(' + home.left + 'px, ' + home.top + 'px)' }],
      { duration, easing: M.ease('out'), fill: 'forwards' });
    if (aside) slide(shift, 'none', duration);
    const animation = card.animate([{ transform: 'rotate(2deg) scale(1.03)' }, { transform: 'none' }],
      { duration, easing: M.ease('out'), fill: 'forwards' });
    animation.finished.then(done, done);
    setTimeout(done, duration + 100);
  }

  function clearLit() {
    if (drag && drag.lit) drag.lit.classList.remove('is-drop');
    if (drag) drag.lit = null;
  }

  /** Fine del gesto: niente più ascoltatori, la pagina come prima (la card che torna finisce da sola). */
  function stop() {
    listen(false);
    if (drag) {
      clearLit();
      drag.chip.remove();
      if (drag.node) drag.node.classList.remove('is-drag-source');
    }
    document.documentElement.classList.remove('is-dragging', 'is-refused');
    press = null;
    drag = null;
  }

  /* ---------- Per js/ui-agenda.js ---------- */

  /**
   * Dopo un ridisegno durante un trascinamento (un minuto che passa, la sincronizzazione): la card da cui si è partiti è
   * nuova, e si riconosce di nuovo; il posto acceso si ritrova al prossimo movimento del mouse.
   */
  function refresh() {
    if (!drag) return;
    const node = current(drag);
    if (node) {
      node.classList.add('is-drag-source');
      drag.node = node;
    }
    if (drag.lit && !drag.lit.isConnected) drag.lit = null;
  }

  /** true durante un trascinamento. */
  function active() {
    return Boolean(drag);
  }

  /**
   * `context`: { root (dove partono i trascinamenti), enabled() (la disposizione larga), source(el) → { id, node, home } o
   * null (`home`: la parte della pagina che contiene la card, e non si ridisegna), zone(el) → { el, … } o null (che posto è
   * lo sa chi lo dà), check(id, zone) → il motivo per cui non ci resta, o null ('same': è già lì), drop(id, zone) → true se
   * spostata, refuse(id, zone, motivo), chip(id) → la card che segue il mouse, find(id, home) → la card nella pagina,
   * compact(node, zone) → true se nel posto nuovo la card è grande come lei }.
   */
  function init(context) {
    ctx = context;
    ctx.root.addEventListener('pointerdown', onDown);
    window.addEventListener('click', onClick, true);
    return { refresh, active };
  }

  Aura.dragUI = { init };
})(window.Aura = window.Aura || {});
