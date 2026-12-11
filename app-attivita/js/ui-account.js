/*
 * Aura Tasks — accesso con Google (P-002, passo 5a; specifica in docs/accesso-google.md): la parte che tocca la pagina.
 * Il foglio «Account», aperto dalla riga delle Impostazioni: «Accedi con Google», e con l'accesso fatto la data
 * dell'account, la sincronizzazione (js/ui-sync.js, passo 5b), «Esci» ed «Elimina l'account e i dati dal server» con la
 * conferma nel foglio.
 * «Accedi con Google» porta il telefono al server di Aura, che prosegue verso Google; Google riporta al server, che
 * riporta all'app con un codice di passaggio dopo il «#». All'avvio (resume) il codice sparisce dall'indirizzo e, con il
 * verificatore salvato prima di partire, diventa la sessione di Aura.
 * La sessione si rilegge quando cambia in un'altra finestra (storage) e quando si torna su Aura (visibilitychange,
 * focus): sull'iPhone Google può riportare in una finestra sopra l'app, e chiusa quella l'app deve saperlo.
 * Ciò che chiede al server con la sessione e poi la salva o la cancella (stato e rinnovo, «Esci», «Elimina», il ritorno
 * da Google, la sincronizzazione) passa una finestra alla volta, con un lucchetto del browser (exclusive).
 * La logica sta in js/account.js; app.js passa ciò che serve con Aura.accountUI.init().
 */
(function (Aura) {
  'use strict';

  const { account: A, remote: R } = Aura;

  const LOCK = 'aura-tasks:account'; // il nome del lucchetto (Web Locks), uguale in tutte le finestre di Aura

  const TEXTS = {
    out: 'Non hai fatto l\'accesso: Aura funziona come sempre, senza account.',
    in: 'Hai fatto l\'accesso con Google.',
    checking: 'Controllo l\'accesso…',
    starting: 'Ti porto da Google…',
    finishing: 'Completo l\'accesso…',
    done: 'Accesso fatto: Google ti ha riportato in Aura.',
    signingOut: 'Esco…',
    signedOut: 'Sei uscito: su questo dispositivo non c\'è più l\'accesso.',
    signedOutOffline: 'Sei uscito da questo dispositivo. Il server di Aura non ha risposto: lì l\'accesso scade da solo.',
    deleting: 'Elimino l\'account…',
    deleted: 'Account eliminato: sul server di Aura non resta niente di tuo. I dati su questo dispositivo restano.',
    expired: 'L\'accesso non vale più: accedi di nuovo con Google.',
    deleteExpired: 'L\'accesso non vale più, quindi l\'account non si può eliminare da qui: accedi di nuovo con Google e poi tocca «Elimina l\'account e i dati dal server».',
    deleteRenewed: 'L\'accesso è appena cambiato in un\'altra finestra: tocca di nuovo «Elimina l\'account e i dati dal server».',
    noStorage: 'Questo browser non lascia salvare l\'accesso: prova da Aura installata, fuori dalla navigazione privata.',
    notReady: 'Il server di Aura non è ancora pronto per l\'accesso: va aggiornato.',
    odd: 'Il server di Aura ha risposto in modo strano: riprova tra poco.'
  };

  const byId = id => document.getElementById(id);
  const els = {};
  let ctx = null;

  let account = null;    // la sessione salvata (js/account.js), o null
  let config = null;     // il server ha l'accesso con Google attivo? null finché non si sa
  let trouble = null;    // perché lo stato non si sa (internet, server)
  let checking = false;  // domanda al server in corso, all'apertura del foglio
  let busy = false;      // 'start', 'finish', 'out' o 'delete': un'azione in corso
  let asking = false;    // la conferma di «Elimina l'account e i dati dal server» è aperta
  let message = null;    // { text, tone }: l'esito dell'ultima azione, al posto della riga di stato normale
  let listening = false; // gli ascoltatori della finestra si aggiungono una volta sola

  /* ---------- Stato ---------- */

  /** Per la riga delle Impostazioni (js/settings.js). */
  function state() {
    return { signedIn: Boolean(account) };
  }

  /** Dopo ogni cambio: il foglio e, in app.js, le righe delle Impostazioni. */
  function changed() {
    render();
    ctx.onChange();
  }

  /** La sessione salvata è cambiata da un'altra parte (un'altra finestra, il ritorno da Google sopra l'app)? */
  function reload() {
    const next = A.loadSession();
    if ((next && next.session) === (account && account.session)) return;
    account = next;
    asking = false;
    if (!busy) message = null;
    changed();
  }

  /** Senza accesso su questo dispositivo, con il motivo nella riga di stato. */
  function signedOutHere(text) {
    A.clearSession();
    account = null;
    asking = false;
    message = { text, tone: 'warn' };
    changed();
    tell('onSignedOut');
  }

  /** Avvisa chi lo ha chiesto in init() (js/ui-sync.js, attraverso app.js): accesso fatto, uscita, account eliminato. */
  function tell(name) {
    if (typeof ctx[name] === 'function') ctx[name]();
  }

  /**
   * `work` con il lucchetto dell'account: un'altra finestra che sta rinnovando il token, uscendo o eliminando l'account
   * finisce prima, risposta e salvataggio compresi, e `work` parte dalla sessione salvata dopo. Così due finestre non
   * mandano lo stesso token di più di 7 giorni e un 401 non arriva mentre il token nuovo è ancora in viaggio. Il
   * lucchetto non si prende due volte: `work` non chiama un'altra funzione che lo usa. È navigator.locks, che arriva da
   * app.js (ctx.locks; i test ne danno uno finto). Senza Web Locks (browser di prima del 2022) `work` parte subito, e
   * restano i controlli di stillCurrent().
   */
  async function exclusive(work) {
    const locks = ctx.locks;
    if (!locks || typeof locks.request !== 'function') return work();
    let started = false;
    try {
      return await locks.request(LOCK, () => {
        started = true;
        return work();
      });
    } catch (err) {
      if (started) throw err;
      return work(); // il browser non dà il lucchetto (per esempio in una pagina senza origine): si va avanti senza
    }
  }

  /**
   * La sessione salvata è ancora `current`? Senza il lucchetto (un browser senza Web Locks) un'altra finestra può
   * cambiarla mentre questa aspetta il server (il rinnovo dopo 7 giorni, che toglie quella di prima; «Esci»; un altro
   * accesso), e l'evento `storage` può arrivare dopo la risposta. Se è cambiata si passa a quella salvata e si
   * restituisce false: chi chiama non salva né cancella niente.
   */
  function stillCurrent(current) {
    const stored = A.loadSession();
    if ((stored && stored.session) === current.session) return true;
    reload();
    return false;
  }

  /**
   * Per la sincronizzazione (js/ui-sync.js): `work(session)` con il lucchetto, dalla sessione salvata adesso (null senza
   * accesso). Restituisce ciò che restituisce `work`. `work` non chiama altre funzioni che usano il lucchetto.
   */
  function withSession(work) {
    return exclusive(() => {
      reload();
      return work(account ? account.session : null);
    });
  }

  /** Un 401 della sincronizzazione, dentro withSession(): se la sessione salvata è ancora quella, non vale più. */
  function expired(session) {
    const stored = A.loadSession();
    if (!stored || stored.session !== session) return;
    signedOutHere(TEXTS.expired);
  }

  /** 404 vuol dire che il server è di prima del passo 5a e non conosce ancora questi indirizzi. */
  function troubleText(result) {
    return result && result.status === 404 ? TEXTS.notReady : R.troubleMessage(result, navigator.onLine);
  }

  /** GET /api/account/config: `config` true o false, oppure null con il motivo in `trouble`. */
  async function askConfig() {
    const result = await R.api.accountConfig();
    if (result.ok && result.data && typeof result.data.google === 'boolean') {
      config = result.data.google;
      trouble = null;
    } else {
      config = null;
      trouble = result.ok ? TEXTS.odd : troubleText(result);
    }
    return config;
  }

  /**
   * Un token nuovo al posto di quello di più di 7 giorni, dentro checkNow() e quindi con il lucchetto. Se il server non
   * risponde, si riprova la prossima volta.
   */
  async function rotate(current) {
    const result = await R.api.accountRefresh(current.session);
    if (account !== current || !stillCurrent(current)) return;
    if (result.status === 401) {
      signedOutHere(TEXTS.expired);
      return;
    }
    const next = result.ok ? A.sessionFromServer(result.data, Date.now()) : null;
    if (!next) return;
    account = next;
    A.saveSession(next);
  }

  /**
   * All'apertura del foglio: senza accesso, il server ha Google attivo? Con l'accesso, la sessione vale ancora? Ed è
   * ora di cambiarla con una nuova?
   */
  async function check() {
    if (R.availability() !== 'ok' || busy || checking) return;
    checking = true;
    render();
    await exclusive(checkNow);
  }

  /** Il controllo di check(), con il lucchetto: dalla sessione salvata, che un'altra finestra può aver appena cambiato. */
  async function checkNow() {
    reload();
    const current = account;
    if (!current) {
      await askConfig();
      checking = false;
      changed();
      return;
    }
    const result = await R.api.accountStatus(current.session);
    if (account !== current || !stillCurrent(current)) { // cambiata nel frattempo («Esci», un'altra finestra)
      checking = false;
      render();
      return;
    }
    if (result.status === 401) {
      checking = false;
      signedOutHere(TEXTS.expired);
      return;
    }
    const status = result.ok ? A.readStatus(result.data) : null;
    if (!status) {
      checking = false;
      trouble = result.ok ? TEXTS.odd : troubleText(result);
      render();
      return;
    }
    trouble = null;
    account = { ...current, since: status.since || current.since, expiresAt: status.expiresAt };
    A.saveSession(account);
    if (A.needsRefresh(account, Date.now())) await rotate(account);
    checking = false;
    changed();
  }

  /* ---------- Azioni ---------- */

  /**
   * «Accedi con Google»: verificatore nuovo, salvato qui; la sua challenge va al server con l'indirizzo. Il telefono
   * lascia Aura e ci torna dopo Google (resume). Prima si chiede al server se l'accesso è attivo.
   */
  async function onSignIn() {
    if (busy || account || R.availability() !== 'ok') return;
    busy = 'start';
    message = { text: TEXTS.starting, tone: 'busy' };
    render();
    if (config !== true) await askConfig();
    if (config !== true) {
      busy = false;
      message = { text: config === false ? A.errorText('config') : trouble, tone: 'warn' };
      render();
      els.signIn.focus();
      return;
    }
    const verifier = A.newVerifier();
    let challenge = null;
    try {
      challenge = await A.challengeFor(verifier);
    } catch (err) {
      challenge = null;
    }
    if (!challenge || !A.savePending({ verifier, startedAt: Date.now() })) {
      busy = false;
      message = { text: TEXTS.noStorage, tone: 'warn' };
      render();
      els.signIn.focus();
      return;
    }
    ctx.navigate(A.startUrl(R.serverUrl(), challenge));
  }

  /**
   * Il ritorno da Google (all'avvio): il codice o il motivo dopo il «#». L'indirizzo si ripulisce subito; il
   * verificatore salvato si usa una volta sola, e senza (scaduto, o partito da un altro browser) non si fa niente.
   */
  async function resume() {
    const back = A.readReturn(location.hash);
    if (!back) return;
    try {
      history.replaceState(history.state, '', location.pathname + location.search + A.cleanHash(location.hash));
    } catch (err) {
      // Senza replaceState il codice resta nell'indirizzo, ma vale una volta sola e per 2 minuti.
    }
    const pending = A.loadPending(Date.now());
    A.clearPending();
    if (back.error || !pending) {
      message = { text: A.errorText(back.error || 'scaduto'), tone: 'warn' };
      open({ keepMessage: true });
      return;
    }
    busy = 'finish';
    message = { text: TEXTS.finishing, tone: 'busy' };
    open({ keepMessage: true });
    await exclusive(() => finish(back.code, pending.verifier));
  }

  /** Con il lucchetto (exclusive): il codice di passaggio diventa la sessione di Aura e si salva. */
  async function finish(code, verifier) {
    const result = await R.api.accountSession(code, verifier);
    busy = false;
    const next = result.ok ? A.sessionFromServer(result.data, Date.now()) : null;
    if (!next) {
      message = { text: result.ok ? TEXTS.odd : troubleText(result), tone: 'warn' };
      changed();
      return;
    }
    A.saveSession(next);
    account = next;
    trouble = null;
    message = { text: TEXTS.done, tone: 'on' };
    changed();
    tell('onSignedIn');
  }

  /** «Esci»: via la sessione da questo dispositivo, sempre; il server la cancella se risponde, altrimenti scade da sola. */
  async function onSignOut() {
    if (busy || !account) return;
    busy = 'out';
    message = { text: TEXTS.signingOut, tone: 'busy' };
    render();
    await exclusive(signOutNow);
  }

  /**
   * «Esci» con il lucchetto: al server va la sessione salvata adesso, che un rinnovo appena fatto in un'altra finestra
   * può aver cambiato. Se un'altra finestra è già uscita, non c'è niente da chiedere.
   */
  async function signOutNow() {
    const current = A.loadSession();
    const result = current ? await R.api.accountSignOut(current.session) : null;
    busy = false;
    A.clearSession();
    account = null;
    asking = false;
    const ok = !result || result.ok || result.status === 401;
    message = { text: ok ? TEXTS.signedOut : TEXTS.signedOutOffline, tone: 'off' };
    changed();
    tell('onSignedOut');
    els.outTitle.focus(); // il riquadro dell'account è sparito
  }

  function onAskDelete() {
    if (busy) return;
    asking = true;
    message = null;
    render();
    els.confirmText.focus();
  }

  function onCancelDelete() {
    asking = false;
    render();
    els.del.focus();
  }

  /** «Elimina»: il server cancella l'account e tutte le sue sessioni. Serve il server: senza risposta non cambia niente. */
  async function onConfirmDelete() {
    if (busy || !account) return;
    const current = account;
    busy = 'delete';
    message = { text: TEXTS.deleting, tone: 'busy' };
    render();
    await exclusive(() => deleteNow(current));
  }

  /**
   * La sessione è cambiata in un'altra finestra prima della risposta: la conferma era per l'accesso che il foglio
   * mostrava, quindi con un accesso ancora qui si chiede di toccare di nuovo; senza, il foglio mostra l'uscita.
   */
  function deleteAgain() {
    if (account) {
      message = { text: TEXTS.deleteRenewed, tone: 'warn' };
      render();
      els.del.focus();
      return;
    }
    message = null;
    render();
    els.outTitle.focus();
  }

  /** «Elimina» con il lucchetto: parte solo se la sessione salvata è ancora quella che il foglio mostrava alla conferma. */
  async function deleteNow(current) {
    const stored = A.loadSession();
    if ((stored && stored.session) !== current.session) { // cambiata mentre si aspettava il lucchetto
      busy = false;
      asking = false;
      reload();
      deleteAgain();
      return;
    }
    const result = await R.api.accountDelete(current.session);
    busy = false;
    asking = false;
    if (result.status === 401) {
      if (!stillCurrent(current)) { // cambiata in un'altra finestra senza lucchetto (browser senza Web Locks)
        deleteAgain();
        return;
      }
      signedOutHere(TEXTS.deleteExpired);
      els.outTitle.focus();
      return;
    }
    if (!result.ok) {
      message = { text: troubleText(result), tone: 'warn' };
      render();
      els.del.focus();
      return;
    }
    A.clearSession();
    account = null;
    message = { text: TEXTS.deleted, tone: 'off' };
    changed();
    tell('onDeleted');
    els.outTitle.focus();
  }

  /* ---------- Foglio ---------- */

  function statusLine() {
    if (message) return message;
    if (account) return trouble ? { text: trouble, tone: 'warn' } : { text: TEXTS.in, tone: 'on' };
    if (checking && config === null) return { text: TEXTS.checking, tone: 'busy' };
    if (trouble) return { text: trouble, tone: 'warn' };
    if (config === false) return { text: A.errorText('config'), tone: 'warn' };
    return { text: TEXTS.out, tone: 'off' };
  }

  function render() {
    if (!els.sheet) return;
    const status = statusLine();
    els.status.textContent = status.text;
    els.status.dataset.tone = status.tone;
    const signedIn = Boolean(account);
    els.out.hidden = signedIn;
    els.in.hidden = !signedIn;
    els.signIn.disabled = Boolean(busy) || config === false;
    els.since.textContent = A.sinceLine(account);
    els.signOut.disabled = Boolean(busy);
    els.del.hidden = asking;
    els.del.disabled = Boolean(busy);
    els.confirm.hidden = !asking;
    els.confirmOk.disabled = Boolean(busy);
    els.confirmCancel.disabled = Boolean(busy);
    els.sheet.setAttribute('aria-busy', String(Boolean(busy)));
  }

  /**
   * Apre il foglio dall'inizio e chiede lo stato al server. `keepMessage`: l'esito appena scritto resta; `ask`: false
   * quando l'accesso parte subito (signIn), che lo chiede da sé.
   */
  function open({ keepMessage = false, ask = true } = {}) {
    if (!keepMessage) message = null;
    asking = false;
    account = A.loadSession();
    render();
    ctx.setAutofocus(els.sheet, els.heading);
    ctx.openSheet(els.sheet);
    ctx.showPart(els.sheet, null);
    if (ask) check();
  }

  /** «Accedi con Google» dal tour (js/ui-avatar.js): il foglio si apre e l'accesso parte subito; con l'accesso, solo il foglio. */
  function signIn() {
    if (A.loadSession()) {
      open();
      return;
    }
    open({ ask: false });
    onSignIn();
  }

  /* ---------- Avvio ---------- */

  function init(context) {
    ctx = context;
    [
      'sheet:account-sheet', 'heading:account-sheet-title', 'status:account-status',
      'out:account-out', 'outTitle:account-out-title', 'signIn:account-sign-in',
      'in:account-in', 'since:account-since', 'signOut:account-sign-out', 'del:account-delete',
      'confirm:account-confirm', 'confirmText:account-confirm-text', 'confirmOk:account-confirm-ok',
      'confirmCancel:account-confirm-cancel'
    ].forEach(pair => {
      const [key, id] = pair.split(':');
      els[key] = byId(id);
    });

    ctx.setupSheet(els.sheet);
    els.signIn.addEventListener('click', onSignIn);
    els.signOut.addEventListener('click', onSignOut);
    els.del.addEventListener('click', onAskDelete);
    els.confirmCancel.addEventListener('click', onCancelDelete);
    els.confirmOk.addEventListener('click', onConfirmDelete);
    if (!listening) {
      listening = true;
      window.addEventListener('storage', event => {
        if (event.key === null || event.key === A.KEY) reload();
      });
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') reload();
      });
      window.addEventListener('focus', reload);
      // Tornando indietro da Google con «Indietro», la pagina può riapparire com'era: «Accedi con Google» torna usabile.
      window.addEventListener('pageshow', event => {
        if (event.persisted && busy === 'start') {
          busy = false;
          message = null;
          render();
        }
      });
    }
    account = A.loadSession();
    config = null;
    trouble = null;
    checking = false;
    busy = false;
    asking = false;
    message = null;
    render();
    return {
      open,
      resume,
      state,
      signIn,
      signedIn: () => Boolean(account),
      signOut: onSignOut,
      withSession,
      expired
    };
  }

  Aura.accountUI = { init };
})(window.Aura = window.Aura || {});
