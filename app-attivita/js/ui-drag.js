/*
 * Aura Tasks — trascinare una card, con il mouse (P-007, passo 7.2, docs/computer.md) e con il dito (P-020, passo
 * 20.3, docs/ordine.md). La si porta tra le altre senza ora, nell'ordine che si vuole; su un giorno (una colonna della settimana,
 * un giorno del calendario, «Da pianificare»); sul computer anche su una lista della barra laterale (P-013, passo 13.2).
 * - Con il mouse o il trackpad (Aura.agenda.dragAccepts) parte dopo 6 px: prima è un clic, e la card si apre come sempre.
 * - Con il dito o la penna parte tenendo premuto (HOLD): prima la pagina e la card scorrono come sempre (js/ui-swipe.js). Lasciata
 *   senza spostarla, vale come un tocco.
 * Qui solo il gesto: la card che segue il mouse o il dito, il posto che si accende dove si può lasciare, la pagina che scorre vicino
 * ai bordi, Esc, il ritorno al suo posto e il clic da non contare. Il posto che si apre tra le altre è di js/ui-order.js. Che cosa si
 * trascina, dove si può lasciare e che cosa succede lo dice js/ui-agenda.js, che lo avvia con init(). Movimenti solo con transform e
 * opacity (Aura.motion); niente con «Riduci movimento».
 */
(function (Aura) {
  'use strict';

  const { agenda: A, motion: M, swipe: S, order: OR, orderUI: OrderUI } = Aura;

  // Una card larga (il giorno scelto nella vista del mese) segue il mouse in piccolo, come una card della settimana.
  const CHIP_MAX = 260;
  // Sopra un posto più piccolo della card (un giorno del calendario) la card si sposta sotto a destra del mouse, a questa
  // distanza: il giorno acceso resta visibile. Sul telefono, dove è larga come lo schermo, va sotto il dito e si fa più piccola, e il
  // nome del giorno, che il dito copre, sta sopra.
  const ASIDE = { x: 16, y: 20, narrow: 34, scale: .5 };
  // Con il dito: da quando la card si prende (ms), quanto si può muovere prima (px: da lì è uno scorrimento, S.LIMITS.lock) e da
  // quando la si sta spostando (px); per quanto il clic dopo non conta (ms).
  const HOLD = { ms: 400, slop: S.LIMITS.lock, moved: 4, guard: 400 };
  const TILT = { free: 'rotate(2deg) scale(1.03)', narrow: 'scale(1.02)' }; // la card si solleva

  let ctx = null;
  let press = null;  // il tasto, o il dito, premuto su una card: { id, node, home, root, x, y, pointerId, finger, timer, target, cancelled }
  let drag = null;   // il trascinamento in corso: vedi start()
  let room = null;   // il posto che si apre tra le altre card (js/ui-order.js), finché servono i suoi spostamenti
  let swallow = false; // il clic che il browser manda subito dopo aver lasciato il tasto di un trascinamento (o dopo Esc)
  let guardUntil = 0;  // e quello dopo il dito, che arriva un po' più tardi

  /* ---------- Il gesto ---------- */

  function onDown(event) {
    guardUntil = 0;
    if (event.isPrimary === false) return; // un altro dito
    if (press) onCancel();                 // il rilascio di prima non è mai arrivato
    const finger = S.accepts(event.pointerType);
    if (!(finger || A.dragAccepts(event)) || !ctx.enabled()) return;
    const found = ctx.source(event.target);
    if (!found || (finger && event.target.closest('a'))) return; // un link tenuto premuto è del telefono
    press = { ...found, x: event.clientX, y: event.clientY, pointerId: event.pointerId, finger, target: event.target, scroll: window.scrollY, timer: 0, cancelled: false };
    listen(true);
    if (finger) press.timer = setTimeout(lift, HOLD.ms);
  }

  function listen(on) {
    const method = on ? 'addEventListener' : 'removeEventListener';
    window[method]('pointermove', onMove, true);
    window[method]('pointerup', onUp, true);
    window[method]('pointercancel', onCancel, true);
    window[method]('keydown', onKey, true);
    window[method]('dragstart', onNative, true);
    window[method]('scroll', onScroll, true);
    window[method]('blur', onCancel);
    document[method]('visibilitychange', onCancel);
    if (!press.finger) return;
    // I tocchi arrivano sempre all'elemento da cui sono partiti, anche se intanto un ridisegno l'ha tolto dalla pagina
    window[method]('contextmenu', onNative, true);
    press.target[method]('touchmove', onTouchMove, { passive: false });
    press.target[method]('touchend', onTouchEnd);
    press.target[method]('touchcancel', onCancel);
  }

  /** Il dito è rimasto fermo: la card si solleva. */
  function lift() {
    if (!press || drag || !start()) {
      stop();
      return;
    }
    ctx.lifted();
    ctx.vibrate(12);
    follow(press.x, press.y);
  }

  function onMove(event) {
    if (!press || event.pointerId !== press.pointerId || press.cancelled) return;
    if (!drag) {
      const [dx, dy] = [event.clientX - press.x, event.clientY - press.y];
      if (press.finger) {
        if (Math.hypot(dx, dy) >= HOLD.slop) stop(); // scorre la pagina, o la card
        return;
      }
      if (!A.dragStarted(dx, dy)) return;
      if (!start()) {
        stop();
        return;
      }
    }
    event.preventDefault();
    follow(event.clientX, event.clientY);
  }

  /** Con una card sollevata il dito non scorre la pagina: la muove questo ascoltatore, che per iPhone deve esserci da prima (init). */
  function onTouchMove(event) {
    if (!drag || !press.finger || event.defaultPrevented) return;
    if (event.cancelable) event.preventDefault();
    const touch = event.targetTouches[0];
    if (touch && !press.cancelled) follow(touch.clientX, touch.clientY);
  }

  function onTouchEnd() {
    if (press) finish();
  }

  function onUp(event) {
    if (!press || event.pointerId !== press.pointerId) return;
    if (drag) {
      event.preventDefault();
      follow(event.clientX, event.clientY);
    }
    finish();
  }

  /** Il tasto o il dito si è alzato. */
  function finish() {
    if (press.cancelled) {
      swallowClick(); // dopo Esc: il clic di questo tasto non apre la card
      stop();
      return;
    }
    if (!drag) {
      stop(); // un clic: la card si apre come sempre
      return;
    }
    const { id, zone, refusal, spot, moved } = drag;
    if (moved) swallowClick();
    if (zone && !refusal) land(zone);
    else if (spot) settle(spot);
    else {
      const list = moved ? listUnder() : null;
      goBack();
      if (zone && refusal !== 'same') ctx.refuse(id, zone, refusal);
      else if (list) ctx.stays(id, list.date);
    }
    stop();
  }

  /** Finisce qui, con il tasto o il dito ancora giù: la card torna al suo posto, e il clic di quando si alza non conterà. */
  function giveUp() {
    goBack();
    press.cancelled = true;
  }

  /** Esc durante il trascinamento. */
  function onKey(event) {
    if (event.key !== 'Escape' || !drag) return;
    event.preventDefault();
    event.stopPropagation();
    giveUp();
  }

  /** Il tasto o il dito non arriva più (finestra lasciata, gesto interrotto dal sistema): la card torna al suo posto. */
  function onCancel() {
    if (drag) goBack();
    stop();
  }

  // Quello che il browser farebbe da sé (trascinare il testo o un'immagine, il menu di chi tiene premuto) non parte
  function onNative(event) {
    if (press) event.preventDefault();
  }

  /** La pagina scorre sotto la card, da sola o con la rotella: il posto sotto di lei cambia. Con il dito ancora in attesa è uno scorrimento. */
  function onScroll(event) {
    if (!drag) {
      if (press.finger && Math.abs(window.scrollY - press.scroll) > HOLD.slop) stop();
      return;
    }
    // Una colonna ferma mentre la pagina scorre, o un elenco che scorre per conto suo: le misure cambiano
    const again = drag.free || event.target !== document;
    if (again) room.again(drag.node, blockOf(drag.node));
    aim();
    if (again) room.ready();
  }

  /**
   * Il clic che chiude un trascinamento non apre la card. Con il mouse il browser lo manda subito dopo pointerup, nello stesso giro: un
   * clic che arriva dopo (anche solo un attimo dopo, per esempio su «Annulla» dell'avviso) vale come sempre. Con il dito arriva un po'
   * dopo.
   */
  function swallowClick() {
    if (press.finger) {
      guardUntil = performance.now() + HOLD.guard;
      return;
    }
    swallow = true;
    setTimeout(() => { swallow = false; }, 0);
  }

  function onClick(event) {
    const guarded = swallow || performance.now() < guardUntil;
    swallow = false;
    guardUntil = 0;
    if (!guarded) return;
    event.preventDefault();
    event.stopPropagation();
  }

  /* ---------- La card che segue il mouse o il dito ---------- */

  /** La card da cui si parte, com'è adesso: la stessa, o quella nuova se intanto la pagina è stata ridisegnata. */
  const current = from => (from.node && from.node.isConnected ? from.node : ctx.find(from.id, from.home));

  /** Quello che si toglie dall'elenco: la card, o la riga di «Con orario» che la contiene. */
  const blockOf = node => node.closest('[data-flip]') || node;

  /** Una copia della card com'è adesso, da portare con il dito: senza chiavi né id, che nella pagina sono unici. */
  function copyOf(node) {
    const copy = node.cloneNode(true);
    [copy].concat(Array.from(copy.querySelectorAll('[id], [data-id], [data-flip]'))).forEach(el => ['id', 'data-id', 'data-flip'].forEach(name => el.removeAttribute(name)));
    return copy;
  }

  function start() {
    // La card premuta può essere stata ridisegnata intanto (un minuto che passa): si cerca quella nuova
    press.node = current(press);
    // Dove lo schermo è largo si va in ogni direzione, con una card piccola; sul telefono si va su e giù, con una copia della card
    const free = ctx.wide();
    const card = press.node ? (free ? ctx.chip(press.id) : copyOf(press.node)) : null;
    if (!card) return false;
    closeRoom();
    M.arrive(press.root); // le misure si prendono con la pagina ferma
    const rect = press.node.getBoundingClientRect();
    // Tre strati: chip segue il mouse, shift la sposta di lato sopra un posto piccolo, card si solleva
    const chip = document.createElement('div');
    chip.className = 'drag-chip';
    chip.setAttribute('aria-hidden', 'true');
    chip.inert = true; // una copia: i suoi pulsanti non si raggiungono
    chip.style.width = (free ? Math.min(rect.width, CHIP_MAX) : rect.width) + 'px';
    const shift = document.createElement('div');
    shift.className = 'drag-chip__shift';
    card.classList.add('drag-chip__card');
    shift.appendChild(card);
    chip.appendChild(shift);
    const day = document.createElement('p'); // sopra il dito, che copre il giorno del calendario
    day.className = 'drag-chip__day';
    day.hidden = true;
    chip.appendChild(day);
    document.body.appendChild(chip);
    const size = shift.getBoundingClientRect();
    room = OrderUI.open({ root: press.root, node: press.node, block: blockOf(press.node), id: press.id, getTasks: ctx.getTasks });
    // Il punto della card sotto il mouse resta lo stesso; se la card è più piccola dell'originale, resta dentro di lei
    drag = {
      id: press.id,
      node: press.node,
      home: press.home,
      free,
      tilt: free ? TILT.free : TILT.narrow,
      chip,
      shift,
      card,
      day,
      left: rect.left,
      size: { width: size.width, height: size.height },
      offsetX: Math.max(8, Math.min(press.x - rect.left, size.width - 12)),
      offsetY: Math.max(8, Math.min(press.y - rect.top, size.height - 8)),
      x: press.x,       // il mouse o il dito, adesso
      y: press.y,
      moved: !press.finger,
      zone: null,       // un giorno o una lista sotto di lei
      refusal: null,    // e perché non ci resta
      spot: null,       // oppure un posto tra le altre
      lit: null,
      aside: false,
      frame: 0,         // la pagina che scorre vicino ai bordi
      time: 0,
      rest: 0
    };
    press.node.classList.add('is-drag-source');
    document.documentElement.classList.add('is-dragging');
    const selection = typeof window.getSelection === 'function' ? window.getSelection() : null;
    if (selection) selection.removeAllRanges(); // il testo che il mouse stava selezionando
    if (M.canAnimate()) {
      card.animate([{ transform: 'none' }, { transform: drag.tilt }], { duration: M.ms('quick'), easing: M.ease('out'), fill: 'forwards' });
    }
    return true;
  }

  /** La card va sotto il mouse o il dito, e il posto sotto di lei si apre o si accende. */
  function follow(x, y) {
    Object.assign(drag, { x, y, moved: drag.moved || Math.hypot(x - press.x, y - press.y) > HOLD.moved });
    const left = drag.free ? x - drag.offsetX : drag.left;
    drag.chip.style.transform = 'translate(' + left + 'px, ' + (y - drag.offsetY) + 'px)';
    aim();
    roll();
  }

  /** Il punto che conta: il mouse o, dove la card si vede intera, il suo centro. */
  function probe() {
    const { free, x, y, left, size, offsetY } = drag;
    return free ? { x, y } : { x: left + size.width / 2, y: y - offsetY + size.height / 2 };
  }

  /** L'elenco sotto quel punto (js/ui-order.js); sul telefono, dove stanno tutti in colonna, conta solo l'altezza. */
  function listUnder() {
    const { x, y } = probe();
    return room.dayAt(y + window.scrollY, drag.free ? x + window.scrollX : null);
  }

  const zoneAt = (x, y) => {
    const hit = document.elementFromPoint(x, y);
    return hit ? ctx.zone(hit) : null;
  };

  /**
   * Dove andrebbe, lasciandola adesso. Un giorno del calendario o una lista, se il mouse o il dito è lì; altrimenti il posto più vicino
   * tra le altre card. Una parte intera della pagina (`wide`: il giorno scelto, «Da pianificare») solo se lì un posto per lei non c'è.
   */
  function target() {
    const under = zoneAt(drag.x, drag.y);
    if (under && !under.wide) return { zone: under, spot: null };
    const point = probe();
    const part = drag.free ? under : zoneAt(point.x, point.y);
    if (part && part.wide && !room.has(part.el)) return { zone: part, spot: null };
    return { zone: null, spot: room.at(point.y + window.scrollY, drag.free ? point.x + window.scrollX : null) };
  }

  function aim() {
    const { zone, spot } = target();
    const refusal = zone ? ctx.check(drag.id, zone) : null;
    const lit = zone && !refusal ? zone.el : null;
    if (drag.lit !== lit) {
      if (drag.lit) drag.lit.classList.remove('is-drop');
      if (lit) lit.classList.add('is-drop');
      drag.lit = lit;
    }
    // Un posto che dice di no (un giorno passato, una ripetizione su «Da pianificare»): il puntatore lo dice subito
    document.documentElement.classList.toggle('is-refused', Boolean(zone && refusal && refusal !== 'same'));
    if (room.show(spot) && press.finger) ctx.vibrate(5);
    const aside = Boolean(zone) && !zone.wide && smallerThanCard(zone.el);
    if (aside !== drag.aside || (aside && !drag.free)) moveAside(aside);
    drag.day.hidden = !(aside && lit && !drag.free);
    if (!drag.day.hidden) {
      drag.day.textContent = ctx.dayName(zone);
      const width = drag.day.offsetWidth;
      const left = Math.max(8, Math.min(drag.x - width / 2, window.innerWidth - width - 8)); // sempre tutto nello schermo
      drag.day.style.transform = 'translate(' + (left - drag.left) + 'px, ' + drag.offsetY + 'px)';
    }
    Object.assign(drag, { zone, refusal, spot });
  }

  /** true se il posto è più stretto o più basso della card che segue il mouse: la card lo coprirebbe. */
  function smallerThanCard(el) {
    const rect = el.getBoundingClientRect();
    return rect.width < drag.size.width || rect.height < drag.size.height;
  }

  /** La card va sotto a destra del mouse (`on`), o torna sotto il mouse; sul telefono, sotto il dito e più piccola. */
  function moveAside(on) {
    const { free, shift, offsetX, offsetY, left, size, x } = drag;
    let to = 'none';
    if (on && free) to = 'translate(' + (offsetX + ASIDE.x) + 'px, ' + (offsetY + ASIDE.y) + 'px)';
    if (on && !free) {
      const half = size.width * ASIDE.scale / 2;
      const middle = Math.max(half + 8, Math.min(x, window.innerWidth - half - 8)); // sempre tutta nello schermo
      to = 'translate(' + (middle - half - left) + 'px, ' + (offsetY + ASIDE.narrow) + 'px) scale(' + ASIDE.scale + ')';
    }
    if (on === drag.aside) shift.style.transform = to; // il dito si sposta da un giorno all'altro
    else slide(shift, to);
    drag.aside = on;
  }

  /* ---------- La pagina che scorre, vicino ai bordi ---------- */

  function roll() {
    if (!drag.frame) drag.frame = requestAnimationFrame(rollOn);
  }

  function rollOn(time) {
    if (!drag) return;
    const { y, time: before } = drag;
    // Sopra un giorno del calendario solo proprio sul bordo: altrimenti scapperebbe da sotto il dito
    const speed = OR.pull(y, press.y, 0, ctx.bottom(), drag.zone && !drag.zone.wide ? 24 : undefined);
    drag.frame = speed ? requestAnimationFrame(rollOn) : 0;
    drag.time = speed ? time : 0;
    if (!speed || !before) return;
    drag.rest += speed * Math.min(50, time - before) / 1000;
    const step = Math.trunc(drag.rest);
    drag.rest -= step;
    if (step) window.scrollBy(0, step); // poi onScroll() guarda di nuovo che cosa c'è sotto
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
   * Lasciata su un giorno o su una lista. Se la card nel posto nuovo è grande come quella che segue il mouse (una card della
   * settimana) o il dito, parte da lì e scivola al suo posto; altrimenti quella sotto il mouse sparisce dentro il giorno (o la lista), e
   * quella vecchia esce dal suo posto come sempre, se ne esce.
   */
  function land(zone) {
    const { id, free, shift } = drag;
    const node = current(drag);
    const glides = Boolean(node) && (free ? ctx.compact(node, zone) : Boolean(zone.wide));
    room.show(null);
    leave(node, { from: glides ? shift.getBoundingClientRect() : null, fades: !glides }, () => ctx.drop(id, zone));
  }

  /** Lasciata tra le altre: sul telefono scivola nel posto aperto; con il mouse, che ne porta una piccola, compare lì. */
  function settle(spot) {
    const { id, free, shift } = drag;
    leave(current(drag), { from: free ? room.box(spot) : shift.getBoundingClientRect(), fades: free }, () => ctx.place(id, room.between(spot)));
  }

  /**
   * Finisce il gesto e fa il cambio (`change`, che restituisce true se è riuscito). `from`, se c'è, è da dove la card arriva al suo
   * posto: prima del ridisegno quella vecchia va lì, e il movimento delle card (Aura.motion, in commit()) la prende da lì. `fades`:
   * quella sotto il mouse sparisce, invece di diventare lei.
   */
  function leave(node, { from, fades }, change) {
    const { id, home, chip, card, tilt } = drag;
    const block = node ? blockOf(node) : null;
    if (block && from) {
      const at = block.getBoundingClientRect();
      block.style.transform = 'translate(' + (from.left - at.left) + 'px, ' + (from.top - at.top) + 'px)';
    }
    if (node) node.classList.remove('is-drag-source');
    // Prima del ridisegno: refresh() non deve spegnere la card nel posto nuovo
    clearLit();
    cancelAnimationFrame(drag.frame);
    drag = null;
    document.documentElement.classList.remove('is-dragging', 'is-refused');
    if (fades && M.canAnimate()) fade(chip, card, tilt);
    else chip.remove();
    if (!change() && block) block.style.transform = ''; // non salvata: la card resta dov'era
    closeRoom(); // se la pagina si è ridisegnata, l'ha già fatto refresh()
    const landed = from ? ctx.find(id, home) : null;
    if (!landed) return;
    landed.classList.add('is-landing'); // scivolando passa sopra le altre
    setTimeout(() => landed.classList.remove('is-landing'), M.ms('move'));
  }

  /** La card sotto il mouse rimpicciolisce e sfuma, lì dove è stata lasciata. */
  function fade(chip, card, tilt) {
    const animation = card.animate([{ transform: tilt, opacity: 1 }, { transform: 'scale(.8)', opacity: 0 }],
      { duration: M.ms('exit'), easing: M.ease('out'), fill: 'forwards' });
    const gone = () => chip.remove();
    animation.finished.then(gone, gone);
    setTimeout(gone, M.ms('exit') + 100); // se i fotogrammi si fermano
  }

  /** Non lasciata (fuori da un posto, su un posto che dice di no, Esc): la card torna al suo posto, e così le altre. */
  function goBack() {
    const { chip, shift, card, aside, tilt, day } = drag;
    const node = current(drag);
    clearLit();
    cancelAnimationFrame(drag.frame);
    document.documentElement.classList.remove('is-dragging', 'is-refused');
    drag = null;
    day.hidden = true;
    room.show(null);
    const home = node ? room.home() : null;
    const mine = room;
    const done = () => {
      chip.remove();
      if (node) node.classList.remove('is-drag-source');
      if (room === mine) closeRoom();
    };
    if (!home || !M.canAnimate()) {
      done();
      return;
    }
    const duration = M.ms('move');
    chip.animate([{ transform: chip.style.transform }, { transform: 'translate(' + home.left + 'px, ' + home.top + 'px)' }],
      { duration, easing: M.ease('out'), fill: 'forwards' });
    if (aside) slide(shift, 'none', duration);
    const animation = card.animate([{ transform: tilt }, { transform: 'none' }], { duration, easing: M.ease('out'), fill: 'forwards' });
    animation.finished.then(done, done);
    setTimeout(done, duration + 100);
  }

  function clearLit() {
    if (drag && drag.lit) drag.lit.classList.remove('is-drop');
    if (drag) drag.lit = null;
  }

  function closeRoom() {
    if (room) room.close();
    room = null;
  }

  /** Fine del gesto: niente più ascoltatori, la pagina come prima (la card che torna finisce da sola). */
  function stop() {
    if (!press) return;
    clearTimeout(press.timer);
    listen(false);
    press = null;
    drag = null;
  }

  /* ---------- Per js/ui-agenda.js ---------- */

  /**
   * Dopo un ridisegno. Durante un trascinamento (un minuto che passa, la sincronizzazione) la card da cui si è partiti è nuova, e si
   * riconosce di nuovo, e le altre tornano a farle posto; se non c'è più (completata altrove), il trascinamento finisce. Dopo averla
   * lasciata, le altre sono già dove devono stare.
   */
  function refresh() {
    if (!drag) {
      closeRoom();
      return;
    }
    const node = current(drag);
    if (!node) {
      giveUp();
      return;
    }
    node.classList.add('is-drag-source');
    drag.node = node;
    if (drag.lit && !drag.lit.isConnected) drag.lit = null;
    room.again(node, blockOf(node));
    aim();
    room.ready();
  }

  /** true durante un trascinamento. */
  function active() {
    return Boolean(drag);
  }

  /** Chi cambia scheda, anche con il dito che sta ancora aspettando. */
  function cancel() {
    if (drag) giveUp();
    else stop();
  }

  /**
   * `context`: { root (dove partono i trascinamenti), enabled(), wide() (la disposizione larga), getTasks(), source(el) → { id, node, home, root } o
   * null (`home`: la parte della pagina che contiene la card, e non si ridisegna; `root`: la sua scheda), zone(el) → { el, wide, … } o
   * null (che posto è lo sa chi lo dà; `wide`: una parte intera della pagina), check(id, zone) → il motivo per cui non ci resta, o null
   * ('same': è già lì), drop(id, zone) → true se spostata, place(id, { date, after, before }) → true se messa tra quelle due,
   * refuse(id, zone, motivo), stays(id, date) (lasciata nell'elenco di quel giorno, dove un posto per lei non c'è), chip(id) → la card
   * che segue il mouse, find(id, home) → la card nella pagina, compact(node, zone) → true se nel posto nuovo la card è grande come lei,
   * dayName(zone) → il giorno, in breve, bottom() → fin dove la pagina si vede, lifted() (il dito non è più dello scorrimento),
   * vibrate(ms) }.
   */
  function init(context) {
    ctx = context;
    ctx.root.addEventListener('pointerdown', onDown);
    // iPhone lascia fermare lo scorrimento solo a un ascoltatore che c'era prima del tocco
    ctx.root.addEventListener('touchmove', onTouchMove, { passive: false });
    window.addEventListener('click', onClick, true);
    return { refresh, active, cancel };
  }

  Aura.dragUI = { init };
})(window.Aura = window.Aura || {});
