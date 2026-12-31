/*
 * Aura Tasks — scorrimento sulle card (P-005, passo 5.2; P-014, passo 14.1; specifiche in docs/scorrimento.md e
 * docs/rimandare.md): la parte che tocca la pagina. Sulle card da fare di Focus e Agenda, con il dito: verso destra si
 * completa (come la spunta), verso sinistra si rimanda a domani e, andando fino in fondo, si elimina (come «Elimina» nel
 * foglio dell'attività); sempre con «Annulla». Lo scorrimento è un modo in più: chi non lo usa ha la spunta sulla card, e
 * nel foglio il giorno ed «Elimina» (P-012, passo 12.3; con il mouse ci sono anche due pulsanti sulla card).
 * Le liste si ridisegnano a ogni cambio, quindi gli ascoltatori stanno su #main, uno per tipo di evento per tutte le liste.
 * La card si muove solo con transform, con una scrittura per fotogramma; dietro, lo sfondo («Fatto», «Domani» o
 * «Elimina») viene dal <template id="swipe-template">. Le regole (direzione, soglie, colpo veloce, bordi) stanno in
 * js/swipe.js. app.js passa ciò che serve con Aura.swipeUI.init().
 */
(function (Aura) {
  'use strict';

  const { swipe: S, motion: M } = Aura;

  const SHOW = { ms: 1900, done: 0.45 }; // il gesto mostrato dalla guida: quanto dura, e verso destra quanta card si sposta
  const CLICK_GUARD = 400; // ms: il clic che arriva subito dopo uno scorrimento non apre niente e non cambia la spunta

  let ctx = null;
  let root = null;
  let template = null;
  let gesture = null;   // il gesto in corso (un dito alla volta)
  let guardUntil = 0;
  let stopShowing = null; // il gesto mostrato dalla guida, finché dura: lo interrompe

  /** La card si può far scorrere: da fare, non in «Completate» né nella cronologia, nessun foglio aperto. */
  function swipeable(card) {
    if (!card || !card.dataset.id || card.classList.contains('is-done')) return false;
    if (card.classList.contains('task--pending') || card.classList.contains('task--completing')) return false;
    if (card.closest('#completed-list, #history-list, .motion-ghosts')) return false;
    if (document.querySelector('dialog[open]')) return false;
    return ctx.canSwipe(card.dataset.id);
  }

  function onDown(event) {
    guardUntil = 0;
    if (stopShowing) stopShowing(); // il dito vero vale più di quello mostrato
    if (gesture || !event.isPrimary || !S.accepts(event.pointerType)) return;
    const card = event.target.closest('.task');
    if (!swipeable(card) || S.atEdge(event.clientX, window.innerWidth)) return;
    gesture = {
      pointerId: event.pointerId,
      card,
      list: card.parentElement,
      track: S.track(event.clientX, event.clientY, event.timeStamp, card.offsetWidth),
      bg: null,
      side: null,
      stage: null,
      frame: 0,
      still: 0
    };
  }

  function onMove(event) {
    const g = gesture;
    if (!g || event.pointerId !== g.pointerId) return;
    if (!g.card.isConnected) { // la lista si è ridisegnata sotto il dito (un minuto nuovo, un'altra scheda del browser)
      abort(g);
      return;
    }
    const was = g.track.state;
    const state = g.track.move(event.clientX, event.clientY, event.timeStamp);
    if (state === 'scroll') { // scorre la pagina: la card resta dov'è fino alla fine del gesto
      gesture = null;
      return;
    }
    if (state !== 'swipe') return;
    if (was !== 'swipe') begin(g);
    if (!g.frame) g.frame = requestAnimationFrame(() => paint(g));
    waitForRest(g);
  }

  /**
   * In fondo, ma ancora di corsa: «Elimina» compare solo quando il dito si ferma. Un dito fermo non manda altri movimenti,
   * quindi lo dice questo timer, che ogni movimento fa ripartire.
   */
  function waitForRest(g) {
    clearTimeout(g.still);
    if (!g.track.rushing) return;
    g.still = setTimeout(() => {
      if (gesture !== g || !g.bg || !g.card.isConnected) return;
      g.track.rest(S.LIMITS.window);
      write(g);
    }, S.LIMITS.window);
  }

  /** La card comincia a scorrere: lo sfondo dietro, al suo posto. Prima tutte le letture, poi solo scritture. */
  function begin(g) {
    const { card, list } = g;
    card.getAnimations().forEach(animation => animation.cancel()); // uno spostamento FLIP ancora in corso
    const cardRect = card.getBoundingClientRect();
    const listRect = list.getBoundingClientRect();
    const top = cardRect.top - listRect.top - list.clientTop;
    const left = cardRect.left - listRect.left - list.clientLeft;
    const bg = template.content.firstElementChild.cloneNode(true);
    const day = ctx.laterLabel(card.dataset.id); // «Domani», o il giorno dopo il suo
    bg.querySelectorAll('.swipe__day').forEach(label => { label.textContent = day; });
    bg.dataset.flip = 'swipe:' + card.dataset.id; // se la card se ne va, lo sfondo sfuma con lei (Aura.motion)
    bg.style.top = top + 'px';
    bg.style.left = left + 'px';
    bg.style.width = cardRect.width + 'px';
    bg.style.height = cardRect.height + 'px';
    list.classList.add('is-swiping');
    root.classList.add('is-swiping');
    card.classList.add('task--swiping');
    list.insertBefore(bg, card);
    g.bg = bg;
  }

  /** Al fotogramma: una scrittura sola per tutti i movimenti arrivati intanto. */
  function paint(g) {
    g.frame = 0;
    if (gesture === g && g.bg) write(g);
  }

  /** Quanto si deve scoprire dal bordo destro per leggere tutta la scritta («Domani», «Mer 10 feb»): cresce con il testo. */
  function labelSpace(bg) {
    return bg.getBoundingClientRect().right - bg.querySelector('.swipe__action--later').getBoundingClientRect().left;
  }

  /**
   * Dove sta la card; lo sfondo cambia solo quando cambia quello che succederebbe lasciandola. `data-side` è il lato
   * scoperto ('done' o 'later'), `data-stage` che cosa succede: niente prima della soglia, poi 'done', 'later' o 'delete'.
   */
  function write(g) {
    const x = g.track.x;
    g.card.style.transform = x ? 'translateX(' + x + 'px)' : '';
    const side = S.side(x) || g.side; // al suo posto resta lo sfondo di prima: niente cambia per un attimo
    if (side !== g.side) {
      g.side = side;
      g.bg.dataset.side = side;
      if (side === 'later') g.track.reveal(labelSpace(g.bg)); // l'unica lettura del gesto, quando la scritta compare
    }
    const stage = g.track.stage;
    if (stage !== g.stage) {
      const back = g.stage === 'delete'; // tornando da «Elimina» a «Domani» niente vibrazione: è già successo prima
      g.stage = stage;
      if (stage) g.bg.dataset.stage = stage;
      else delete g.bg.dataset.stage;
      if (stage && !back) ctx.vibrate(stage === 'delete' ? 16 : 8);
    }
  }

  function onUp(event) {
    const g = gesture;
    if (!g || event.pointerId !== g.pointerId) return;
    gesture = null;
    if (g.track.state !== 'swipe') return; // un tocco: la spunta o la modifica, come sempre
    guardUntil = performance.now() + CLICK_GUARD;
    stopFrame(g);
    if (!g.card.isConnected) {
      abort(g);
      return;
    }
    const decision = g.track.release(event.clientX, event.timeStamp); // anche il punto in cui si lascia conta per la velocità
    const id = g.card.dataset.id;
    if (decision === 'later' || decision === 'delete') {
      // La card continua verso sinistra (eliminata), o va dov'è finita (rimandata), mentre le altre salgono; poi l'avviso
      // con «Annulla». `rest` sono i px che mancano per uscire.
      write(g); // l'ultima posizione: da lì parte il fantasma della card
      const rest = -Math.round(Math.max(48, g.track.width - Math.abs(g.track.x)));
      const gone = decision === 'later' ? ctx.onLater(id, rest) : ctx.onDelete(id, rest);
      cleanup(g);
      if (!gone && g.card.isConnected) settle(g);
      return;
    }
    // Verso destra come la spunta (punti, festa, «Annulla»; per una ripetizione arriva la prossima), dopo che la card è
    // tornata al suo posto. Sotto la soglia torna al suo posto e basta.
    settle(g, decision === 'done' ? () => ctx.onDone(id, g.card) : null);
  }

  function onCancel(event) {
    const g = gesture;
    if (!g || event.pointerId !== g.pointerId) return;
    gesture = null;
    g.track.cancel();
    stopFrame(g);
    if (!g.bg) return;
    guardUntil = performance.now() + CLICK_GUARD;
    if (g.card.isConnected) settle(g);
    else abort(g);
  }

  /** Niente più scritture in attesa: né il fotogramma né il timer del dito fermo. */
  function stopFrame(g) {
    if (g.frame) cancelAnimationFrame(g.frame);
    g.frame = 0;
    clearTimeout(g.still);
  }

  /**
   * La card torna al suo posto, poi `then`. Con «Riduci movimento» subito, senza rimbalzi; altrimenti scivola, senza
   * superare il posto (niente sfondo dell'altro lato per un attimo).
   */
  function settle(g, then) {
    const x = g.track.x;
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      cleanup(g);
      if (then) then();
    };
    g.card.style.transform = '';
    if (!x || !M.canAnimate()) {
      finish();
      return;
    }
    const duration = M.ms(then ? 'quick' : 'move');
    const animation = g.card.animate([{ transform: 'translateX(' + x + 'px)' }, { transform: 'none' }], { duration, easing: M.ease('out') });
    animation.finished.then(finish, finish);
    setTimeout(finish, duration + 100); // rete di sicurezza: fotogrammi fermi (pagina nascosta)
  }

  /** Via lo sfondo e le classi del gesto. Lo sfondo che sta già uscendo come fantasma (Aura.motion) resta. */
  function cleanup(g) {
    if (g.bg && g.bg.parentNode === g.list) g.bg.remove();
    g.list.classList.remove('is-swiping');
    root.classList.remove('is-swiping');
    g.card.classList.remove('task--swiping');
    if (g.card.parentNode === g.list) g.card.style.transform = '';
  }

  /** Il gesto finisce senza fare niente (la card non c'è più). */
  function abort(g) {
    if (gesture === g) gesture = null;
    g.track.cancel();
    stopFrame(g);
    cleanup(g);
  }

  /** In cattura, prima della spunta e della modifica: il clic subito dopo uno scorrimento non fa niente. */
  function onClick(event) {
    if (!guardUntil) return;
    const guarded = performance.now() <= guardUntil;
    guardUntil = 0;
    if (!guarded) return;
    event.preventDefault();
    event.stopPropagation();
  }

  /** Il dito, rimasto fermo, ha sollevato la card (js/ui-drag.js): questo gesto non è più uno scorrimento. */
  function release() {
    if (gesture) abort(gesture);
  }

  /**
   * Fa vedere il gesto su una card, senza fare niente («Mostrami» nella guida, P-017): la card scopre «Fatto» (`side` 'done') o
   * il giorno in cui andrebbe ('later'), aspetta un momento e torna al suo posto. Con «Riduci movimento» resta ferma.
   */
  function show(card, side) {
    if (gesture || stopShowing || !swipeable(card) || !M.canAnimate()) return;
    const shown = { card, list: card.parentElement, bg: null };
    begin(shown);
    shown.bg.dataset.side = side;
    shown.bg.dataset.stage = side;
    const x = side === 'later' ? -Math.ceil(labelSpace(shown.bg)) : Math.round(card.offsetWidth * SHOW.done);
    const there = { transform: 'translateX(' + x + 'px)' };
    const animation = card.animate(
      [{ transform: 'none', easing: M.ease('out') }, { ...there, offset: 0.3 }, { ...there, offset: 0.7, easing: M.ease('out') }, { transform: 'none' }],
      { duration: SHOW.ms }
    );
    const stop = () => {
      if (stopShowing !== stop) return;
      stopShowing = null;
      animation.cancel();
      cleanup(shown);
    };
    stopShowing = stop;
    animation.finished.then(stop, stop);
  }

  /**
   * `options`: root (#main), canSwipe(id), onDone(id, card) (come la spunta), laterLabel(id) (il giorno in cui va
   * rimandandola: «Domani»), onLater(id, slideX) (la rimanda) e onDelete(id, slideX) (come «Elimina» nel foglio): il
   * fantasma della card, se esce, continua di slideX px, e restituiscono true se l'hanno fatto; vibrate(ms).
   */
  function init(options) {
    ctx = options;
    root = options.root;
    template = document.getElementById('swipe-template');
    if (!root || !template) return { active: () => false, show: () => {}, release: () => {} };
    root.addEventListener('pointerdown', onDown, { passive: true });
    root.addEventListener('pointermove', onMove, { passive: true });
    root.addEventListener('pointerup', onUp, { passive: true });
    root.addEventListener('pointercancel', onCancel, { passive: true });
    root.addEventListener('click', onClick, true);
    return { active: () => Boolean(gesture && gesture.bg), show, release };
  }

  Aura.swipeUI = { init };
})(window.Aura = window.Aura || {});
