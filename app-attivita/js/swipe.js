/*
 * Aura Tasks — scorrimento sulle card (P-005, passo 5.2; P-014, passo 14.1).
 * Solo funzioni pure: chi può far scorrere una card (il dito o la penna, non dai bordi dello schermo), il blocco della
 * direzione, dove sta la card, le soglie, il colpo veloce e la decisione al rilascio. Verso destra «Fatto»; verso sinistra
 * prima «Domani» e, fino in fondo, «Elimina». Gli eventi della pagina stanno in js/ui-swipe.js. Misure in px CSS, tempi
 * in millisecondi (come event.timeStamp). Niente DOM.
 */
(function (Aura) {
  'use strict';

  const LIMITS = Object.freeze({
    lock: 10,        // px: prima di questa distanza dal punto di partenza non si decide niente
    ratio: 1.5,      // la card si muove solo se il dito va di lato almeno 1,5 volte più che in verticale
    edge: 24,        // px dal bordo dello schermo: lì Safari torna indietro o avanti, la card resta ferma
    done: 0.4,       // frazione della larghezza della card, verso destra: da qui, lasciando, «Fatto»
    later: 0.3,      // verso sinistra, il primo tratto: da qui «Domani»…
    laterMax: 0.5,   // …o da dove la scritta si legge intera (testo grande, «Mer 10 feb»), al massimo a metà card
    remove: 0.6,     // verso sinistra, fino in fondo: da qui «Elimina»
    brim: 56,        // px dal bordo sinistro dello schermo: un dito arrivato fin qui è in fondo anche lui…
    brimMin: 0.4,    // …se la card si è spostata almeno di questa frazione: chi parte da metà card non può andare oltre
    flickSpeed: 0.5, // px/ms: un colpo veloce
    flickMin: 48,    // px: quanto deve essersi spostata la card per un colpo veloce
    window: 100      // ms: gli ultimi movimenti che contano per la velocità
  });

  /** Solo il dito e la penna: con il mouse trascinare serve a selezionare il testo. */
  function accepts(pointerType) {
    return pointerType === 'touch' || pointerType === 'pen';
  }

  /** Un dito che parte a meno di 24 px da un bordo dello schermo largo `viewportWidth` non sposta la card. */
  function atEdge(x, viewportWidth, limits = LIMITS) {
    return x < limits.edge || x > viewportWidth - limits.edge;
  }

  /**
   * Direzione di un gesto spostato di (dx, dy) dal punto di partenza: null finché non si è mosso di 10 px; poi 'x' (la
   * card scorre di lato) se va di lato almeno 1,5 volte più che in verticale, altrimenti 'y' (scorre la pagina).
   */
  function lock(dx, dy, limits = LIMITS) {
    const ax = Math.abs(dx);
    const ay = Math.abs(dy);
    if (Math.hypot(ax, ay) < limits.lock) return null;
    return ax >= limits.ratio * ay ? 'x' : 'y';
  }

  /** Dove sta la card spostata di `dx`: segue il dito, al massimo di una sua larghezza da una parte o dall'altra. */
  function offset(dx, width) {
    const max = Math.max(0, width || 0);
    return Math.min(max, Math.max(-max, dx));
  }

  /** Che cosa si scopre dietro la card spostata di `x`: 'done' (verso destra), 'later' (verso sinistra), null al suo posto. */
  function side(x) {
    if (x > 0) return 'done';
    if (x < 0) return 'later';
    return null;
  }

  /**
   * La card è in fondo a sinistra, dove c'è «Elimina»: spostata del 60% della sua larghezza, oppure del 40% con il dito
   * (`finger`, la sua x nello schermo) ormai al bordo sinistro.
   */
  function atEnd(x, width, finger, limits = LIMITS) {
    if (!(width > 0) || x >= 0) return false;
    return -x >= limits.remove * width || (finger <= limits.brim && -x >= limits.brimMin * width);
  }

  /**
   * Da quanti px verso sinistra vale «Domani»: il 30% della card, o `label`, i px che servono a leggere la scritta intera, se
   * sono di più; mai oltre metà card, perché dopo viene «Elimina».
   */
  function laterFrom(width, label = 0, limits = LIMITS) {
    return Math.max(limits.later * width, Math.min(label || 0, limits.laterMax * width));
  }

  /**
   * Che cosa succede lasciando la card dov'è: 'done' oltre il 40% verso destra, 'later' oltre laterFrom() verso sinistra,
   * 'delete' se il gesto è arrivato in fondo e ci si è fermato (`removing`, vedi track), null prima delle soglie.
   */
  function stage(x, width, { removing = false, label = 0 } = {}, limits = LIMITS) {
    if (!(width > 0)) return null;
    if (x > 0) return x >= limits.done * width ? 'done' : null;
    if (removing) return 'delete';
    return x < 0 && -x >= laterFrom(width, label, limits) ? 'later' : null;
  }

  /**
   * Velocità del dito in px/ms negli ultimi 100 ms. `samples`: [{ x, t }] in ordine di tempo. Con meno di due punti in
   * quella finestra (per esempio il dito fermo prima di lasciare) è 0.
   */
  function velocity(samples, limits = LIMITS) {
    if (!Array.isArray(samples) || samples.length < 2) return 0;
    const last = samples[samples.length - 1];
    let first = last;
    for (let i = samples.length - 2; i >= 0 && last.t - samples[i].t <= limits.window; i--) first = samples[i];
    const dt = last.t - first.t;
    return dt > 0 ? (last.x - first.x) / dt : 0;
  }

  /**
   * Al rilascio della card spostata di `x` (larga `width`), con il dito a `speed` px/ms: 'done', 'later', 'delete' oppure
   * null (torna al suo posto). Succede quello che dice stage(); prima delle soglie basta un colpo veloce (almeno 0,5 px/ms
   * e 48 px) nella stessa direzione, per 'done' o 'later': da solo rimanda, non elimina. Nella direzione opposta annulla,
   * anche oltre una soglia: è un ripensamento. `now` è { removing, label }, come in stage().
   */
  function decide(x, width, speed, now = {}, limits = LIMITS) {
    const where = side(x);
    if (!where) return null;
    const fast = Math.abs(speed) >= limits.flickSpeed;
    if (fast && Math.sign(speed) !== Math.sign(x)) return null;
    return stage(x, width, now, limits) || (fast && Math.abs(x) >= limits.flickMin ? where : null);
  }

  const MAX_SAMPLES = 12;

  /**
   * Un gesto intero, dal dito appoggiato in (x, y) al tempo t su una card larga `width`. Stati: 'wait' (non ancora
   * deciso), 'swipe' (la card scorre), 'scroll' (scorre la pagina: la card non si muove più fino alla fine del gesto),
   * 'end'. move() restituisce lo stato; `x` è dove sta la card. La card parte da dove si decide la direzione, senza
   * saltare dei 10 px già fatti.
   * «Elimina» arriva in fondo, ma non di corsa: finché il dito va veloce resta «Domani» (`rushing`), e così lasciando
   * succede sempre quello che si legge. rest(ms) dice che il dito è fermo da tanto: senza movimenti la velocità scende, e
   * «Elimina» può comparire. Una volta comparso resta, finché la card non torna indietro. reveal(px) dice quanto spazio
   * prende la scritta di «Domani» (vedi laterFrom).
   * release(x, t), con il punto e il tempo in cui il dito si alza, dà la decisione (vedi decide); cancel() chiude senza.
   */
  function track(x0, y0, t0, width, limits = LIMITS) {
    let state = 'wait';
    let origin = 0;
    let x = 0;
    let removing = false;
    let label = 0;
    const samples = [{ x: x0, t: t0 }];
    const last = () => samples[samples.length - 1];
    const speed = () => velocity(samples, limits);
    const inEnd = () => atEnd(x, width, last().x, limits);

    function place(px, pt) {
      x = offset(px - origin, width);
      samples.push({ x: px, t: pt });
      if (samples.length > MAX_SAMPLES) samples.shift();
      if (!inEnd()) removing = false;
    }

    function move(px, py, pt) {
      if (state === 'scroll' || state === 'end') return state;
      if (state === 'wait') {
        const dir = lock(px - x0, py - y0, limits);
        if (!dir) return state;
        if (dir === 'y') {
          state = 'scroll';
          return state;
        }
        state = 'swipe';
        origin = px;
      }
      place(px, pt);
      if (inEnd() && Math.abs(speed()) < limits.flickSpeed) removing = true;
      return state;
    }

    function rest(ms) {
      return state === 'swipe' ? move(last().x, y0, last().t + ms) : state;
    }

    function release(px, pt) {
      const was = state;
      state = 'end';
      if (was !== 'swipe') return null;
      if (pt !== undefined) place(px, pt); // conta per la velocità; quello che non si è ancora letto non succede
      return decide(x, width, speed(), { removing, label }, limits);
    }

    function cancel() {
      state = 'end';
    }

    return {
      move,
      rest,
      release,
      cancel,
      reveal(px) { label = px; },
      get state() { return state; },
      get x() { return x; },
      get width() { return width; },
      get stage() { return stage(x, width, { removing, label }, limits); },
      get rushing() { return state === 'swipe' && inEnd() && !removing; }
    };
  }

  Aura.swipe = { LIMITS, accepts, atEdge, lock, offset, side, atEnd, laterFrom, stage, velocity, decide, track };
})(window.Aura = window.Aura || {});
