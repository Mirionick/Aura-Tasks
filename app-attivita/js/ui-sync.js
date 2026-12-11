/*
 * Aura Tasks — sincronizzazione tra dispositivi (P-002, passo 5b; specifica in docs/sincronizzazione.md): quando parte
 * e che cosa si vede. Nel foglio «Account», con l'accesso fatto: la riga della sincronizzazione, «Sincronizza adesso» e
 * la domanda per i dati di un altro account. La logica sta in js/sync.js, le richieste in js/remote.js.
 * Parte all'apertura di Aura, tornando su Aura, 3 secondi dopo l'ultima modifica, quando torna internet e con
 * «Sincronizza adesso»: mai di continuo e mai con un timer in sottofondo. Una alla volta e con il lucchetto dell'account
 * (js/ui-account.js), così non si incrocia con il rinnovo della sessione né con un'altra finestra di Aura.
 * app.js passa ciò che serve con Aura.syncUI.init().
 */
(function (Aura) {
  'use strict';

  const { sync: S, remote: R, utils } = Aura;

  const SYNC_UI = {
    delay: 3000,           // dopo l'ultima modifica
    retry: 60 * 1000,      // dopo un errore (internet, server occupato): non prima di un minuto, alla prossima occasione
    pause: 15 * 60 * 1000  // quando il server non accetta (troppi dati, troppe modifiche oggi, non ancora pronto)
  };
  // Gli stop dopo i quali si aspetta di più: riprovare subito darebbe la stessa risposta.
  const PAUSED = ['full', 'limited', 'notReady'];

  const TEXTS = {
    never: 'Non ancora sincronizzato.',
    running: 'Sincronizzo…',
    done: moment => 'Sincronizzato ' + moment + '.',
    offline: 'Non sincronizzato: senza internet. Riprovo da solo.',
    busy: 'Non sincronizzato: il server di Aura è occupato. Riprovo da solo.',
    notReady: 'La sincronizzazione non è ancora attiva sul server di Aura.',
    full: 'Sincronizzazione ferma: troppi dati sul server.',
    limited: 'Sincronizzazione ferma fino a domani: troppe modifiche oggi.',
    odd: 'Il server di Aura ha risposto in modo strano: riprovo più tardi.',
    storage: 'Non sincronizzato: la memoria del browser è piena o disattivata.',
    signedOut: 'L\'accesso non vale più: accedi di nuovo con Google.',
    skipped: count => (count === 1
      ? 'Un dato è troppo grande per il server e resta solo qui.'
      : count + ' dati sono troppo grandi per il server e restano solo qui.'),
    // Al primo accesso: con l'account vuoto (il primo dispositivo) non si parla di unire
    joined: (here, account) => {
      if (account) return 'Dati uniti: ' + here + ' attività da questo dispositivo, ' + account + ' dall\'account.';
      return here === 1
        ? 'L\'attività di questo dispositivo ora è anche nell\'account.'
        : 'Le ' + here + ' attività di questo dispositivo ora sono anche nell\'account.';
    },
    signIn: 'Accedi',
    // In breve, per il fondo della barra laterale sul computer (P-007, passo 7.1; js/ui-computer.js): sotto «Account»
    brief: {
      never: 'Non ancora sincronizzato',
      running: 'Sincronizzo…',
      done: moment => 'Sincronizzato ' + moment,
      asking: 'C\'è una domanda per te',
      offline: 'Senza internet: riprovo da solo',
      busy: 'Server occupato: riprovo da solo',
      notReady: 'Non ancora attiva sul server',
      full: 'Ferma: troppi dati sul server',
      limited: 'Ferma fino a domani',
      odd: 'Risposta strana: riprovo più tardi',
      storage: 'Memoria del browser piena',
      signedOut: 'Accedi di nuovo con Google'
    }
  };

  const byId = id => document.getElementById(id);
  const els = {};
  let ctx = null;

  let running = false;  // una sincronizzazione in corso
  let again = null;     // richieste arrivate intanto: { manual } per quella che parte subito dopo
  let timer = null;     // 3 secondi dopo l'ultima modifica
  let waitUntil = 0;    // dopo un errore, prima di allora non si riprova da soli (sì con «Sincronizza adesso»)
  let last = null;      // l'esito dell'ultima: { status, text, at, skipped }
  let lastAt = 0;       // l'ultima finita bene, anche prima di riaprire Aura
  let asking = false;   // la domanda «Li unisco a questo?» è aperta: niente parte da solo finché non si risponde
  let listening = false;

  /** Con l'accesso fatto e il server raggiungibile (non dal file aperto dal computer). */
  function possible() {
    return ctx.account.signedIn() && R.availability() === 'ok';
  }

  /** Ciò che serve a js/sync.js per un giro, con la sessione dell'account. */
  function context(session) {
    return {
      get: since => R.api.syncGet(session, since),
      post: changes => R.api.syncPost(session, changes),
      getState: ctx.getState,
      setState: ctx.setState,
      loadSync: () => S.load(),
      saveSync: sync => S.save(sync),
      now: () => Date.now()
    };
  }

  /**
   * Una sincronizzazione. `manual`: «Sincronizza adesso», che parte anche durante l'attesa dopo un errore; `join`:
   * «Unisci», per i dati di un altro account. Se ce n'è già una in corso, la prossima parte appena finisce.
   */
  async function run({ manual = false, join = false } = {}) {
    clearTimeout(timer);
    timer = null;
    if (!possible() || (asking && !join) || (!manual && Date.now() < waitUntil)) return;
    if (running) {
      again = { manual: manual || Boolean(again && again.manual) };
      return;
    }
    running = true;
    render();
    let outcome = null;
    try {
      outcome = await ctx.account.withSession(async session => {
        if (!session) return null;
        const result = await S.run(context(session), { join });
        if (result.status === 'signedOut') ctx.account.expired(session); // con il lucchetto, come lo stato dell'account
        return result;
      });
    } catch (err) {
      outcome = { status: 'odd', text: '', joined: null, skipped: 0, at: 0 }; // un errore inatteso non ferma l'app
    }
    running = false;
    finish(outcome);
    if (again) {
      const next = again;
      again = null;
      run(next);
    }
  }

  /** L'esito: la riga di stato, l'avviso dei dati uniti, la domanda, l'attesa prima di riprovare. */
  function finish(outcome) {
    if (outcome) {
      last = outcome;
      if (outcome.status === 'ok') {
        waitUntil = 0;
        asking = false;
        lastAt = outcome.at;
        if (outcome.joined) ctx.showToast(TEXTS.joined(outcome.joined.here, outcome.joined.account), { duration: 6000 });
      } else if (outcome.status === 'otherAccount') {
        asking = true;
      } else if (outcome.status === 'signedOut') {
        // Con il foglio aperto lo dice già la riga dell'account; altrimenti un avviso, perché la sincronizzazione si è fermata
        if (!(els.sheet && els.sheet.open)) {
          ctx.showToast(TEXTS.signedOut, { action: TEXTS.signIn, onAction: () => ctx.account.signIn(), duration: 8000 });
        }
      } else {
        waitUntil = Date.now() + (PAUSED.includes(outcome.status) ? SYNC_UI.pause : SYNC_UI.retry);
      }
    }
    render();
    if (asking && els.questionText && els.sheet && els.sheet.open) els.questionText.focus({ preventScroll: true });
  }

  /* ---------- Quando parte ---------- */

  /** Dopo ogni modifica dei dati (app.js): parte 3 secondi dopo l'ultima. */
  function changed() {
    if (!possible()) return;
    clearTimeout(timer);
    timer = setTimeout(() => run(), SYNC_UI.delay);
  }

  /** Accesso appena fatto (js/ui-account.js): il primo giro parte subito, anche durante un'attesa. */
  function signedIn() {
    asking = false;
    last = null;
    waitUntil = 0;
    run({ manual: true });
  }

  /** Uscita, o accesso scaduto: la domanda si chiude, la base resta (rientrando si riparte da lì). */
  function signedOut() {
    clearTimeout(timer);
    timer = null;
    asking = false;
    last = null;
    waitUntil = 0;
    render();
  }

  /** Account eliminato: la base e il segno dell'account si tolgono da questo dispositivo, i dati restano. */
  function forget() {
    signedOut();
    S.clear();
    lastAt = 0;
    render();
  }

  /* ---------- Foglio «Account» ---------- */

  const sentence = text => (/[.!?…]$/.test(text) ? text : text + '.');

  /** Quando è finita l'ultima sincronizzazione: «alle 8:58» oggi, altrimenti «ieri alle 22:10», «lunedì alle 9:00»… */
  function momentOf(at) {
    const today = utils.todayISO();
    return utils.toISODate(new Date(at)) === today
      ? 'alle ' + utils.formatTime(new Date(at))
      : utils.formatMoment(at, today).replace(/^./, first => first.toLowerCase());
  }

  function statusLine() {
    if (running) return { text: TEXTS.running, tone: 'busy' };
    if (last && last.status !== 'ok' && last.status !== 'otherAccount') {
      // Troppi dati o troppe modifiche: il server dice quale limite (anche quello delle richieste al minuto).
      const server = (last.status === 'full' || last.status === 'limited') && last.text ? sentence(last.text) : '';
      return { text: server || TEXTS[last.status] || TEXTS.odd, tone: 'warn' };
    }
    if (!lastAt) return { text: TEXTS.never, tone: 'off' };
    const skipped = last && last.status === 'ok' && last.skipped ? ' ' + TEXTS.skipped(last.skipped) : '';
    return { text: TEXTS.done(momentOf(lastAt)) + skipped, tone: skipped ? 'warn' : 'on' };
  }

  /**
   * La stessa riga in breve, per il fondo della barra laterale sul computer: { text, tone }. Con la domanda per i dati
   * di un altro account aperta, dice che c'è una domanda; i dati troppo grandi lasciano solo il colore dell'avviso.
   */
  function brief() {
    if (running) return { text: TEXTS.brief.running, tone: 'busy' };
    if (asking) return { text: TEXTS.brief.asking, tone: 'warn' };
    if (last && last.status !== 'ok' && last.status !== 'otherAccount') {
      return { text: TEXTS.brief[last.status] || TEXTS.brief.odd, tone: 'warn' };
    }
    if (!lastAt) return { text: TEXTS.brief.never, tone: 'off' };
    return { text: TEXTS.brief.done(momentOf(lastAt)), tone: last && last.status === 'ok' && last.skipped ? 'warn' : 'on' };
  }

  function render() {
    if (ctx && ctx.onChange) ctx.onChange(); // il fondo della barra laterale sul computer (js/ui-computer.js)
    if (!els.box) return;
    const status = statusLine();
    els.status.textContent = status.text;
    els.status.dataset.tone = status.tone;
    els.status.hidden = asking;
    els.now.hidden = asking;
    els.now.disabled = running || R.availability() !== 'ok';
    els.question.hidden = !asking;
    els.join.disabled = running;
    els.leave.disabled = running;
    // Durante la domanda un «Esci» solo, il suo: quello del foglio (js/ui-account.js) e la sua nota si nascondono
    [els.signOut, els.signOutNote].forEach(el => { if (el) el.hidden = asking; });
  }

  /** «Unisci»: i dati di qui vanno nell'account di adesso, con il primo accesso. */
  function onJoin() {
    if (running) return;
    asking = false;
    render();
    els.status.focus({ preventScroll: true });
    run({ manual: true, join: true });
  }

  /** «Esci»: come «Esci» del foglio; niente si unisce. */
  function onLeave() {
    if (running) return;
    ctx.account.signOut();
  }

  /* ---------- Avvio ---------- */

  function init(context) {
    ctx = context;
    [
      'box:sync-box', 'status:sync-status', 'now:sync-now', 'question:sync-question',
      'questionText:sync-question-text', 'join:sync-join', 'leave:sync-leave', 'sheet:account-sheet',
      'signOut:account-sign-out', 'signOutNote:account-sign-out-note'
    ].forEach(pair => {
      const [key, id] = pair.split(':');
      els[key] = byId(id);
    });
    els.now.addEventListener('click', () => run({ manual: true }));
    els.join.addEventListener('click', onJoin);
    els.leave.addEventListener('click', onLeave);
    if (!listening) {
      listening = true;
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') run();
      });
      window.addEventListener('online', () => {
        waitUntil = 0; // internet è tornato: non si aspetta il minuto
        run();
      });
    }
    running = false;
    again = null;
    clearTimeout(timer);
    timer = null;
    waitUntil = 0;
    last = null;
    asking = false;
    lastAt = S.load().lastAt;
    render();
    return { run, changed, signedIn, signedOut, forget, render, brief, busy: () => running };
  }

  Aura.syncUI = { init, SYNC_UI, TEXTS };
})(window.Aura = window.Aura || {});
