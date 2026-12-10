/*
 * Aura Tasks — accesso con Google, prova tecnica (P-002, passo 5a; specifica in docs/accesso-google.md): la logica.
 * Il verificatore PKCE dell'app e la sua challenge, l'indirizzo per cominciare, il ritorno da Google letto dopo il «#»,
 * la sessione di Aura e l'accesso in corso salvati su questo dispositivo, i testi degli errori.
 * Niente DOM e niente rete: la pagina la tocca js/ui-account.js, le richieste stanno in js/remote.js.
 * La sessione sta in `aura-tasks:account` e non va mai nel backup, che si fa solo con lo stato delle attività.
 * L'accesso in corso (il verificatore) sta in `aura-tasks:accesso`, non in sessionStorage: sull'iPhone Google può
 * riportare in una finestra diversa da quella da cui si è partiti, e il localStorage è lo stesso per tutte e due.
 */
(function (Aura) {
  'use strict';

  const { remote: R } = Aura;

  const MINUTE = 60 * 1000;
  const DAY = 24 * 60 * MINUTE;
  const KEY = 'aura-tasks:account';
  const PENDING_KEY = 'aura-tasks:accesso';
  const PENDING_TTL = 10 * MINUTE;  // come sul server: dall'avvio dell'accesso al ritorno da Google
  const REFRESH_AFTER = 7 * DAY;    // come sul server: dopo 7 giorni l'app chiede un token nuovo
  const VERIFIER_BYTES = 32;        // 256 bit casuali → 43 caratteri
  const SESSION = /^aura\.[A-Za-z0-9_-]{43}$/;
  const HANDOFF = /^[A-Za-z0-9_-]{43}$/;
  const VERIFIER = /^[A-Za-z0-9_-]{43}$/;

  /** Perché il server ha riportato all'app senza accesso (`#accesso-errore=…`), detto all'utente. */
  const ERRORS = {
    config: 'L\'accesso con Google non è ancora attivo sul server di Aura.',
    scaduto: 'L\'accesso è scaduto o non è partito da qui: riprova.',
    annullato: 'Accesso annullato: non è cambiato niente.',
    google: 'Google non ha completato l\'accesso: riprova tra poco.',
    pieno: 'Per ora il server di Aura non accetta account nuovi: riprova domani.',
    troppi: 'Troppi tentativi: riprova tra qualche minuto.'
  };

  const dayMonthYear = new Intl.DateTimeFormat('it-IT', { day: 'numeric', month: 'long', year: 'numeric' });

  /* ---------- Funzioni pure ---------- */

  /** Il verificatore PKCE dell'app (RFC 7636), dai byte casuali indicati: nei test sono fissi. */
  function makeVerifier(bytes) {
    return R.toBase64url(bytes);
  }

  /** La challenge S256: base64url(SHA-256(verificatore)). Va al server; il verificatore resta qui fino al ritorno. */
  async function challengeFor(verifier) {
    const digest = await window.crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
    return R.toBase64url(new Uint8Array(digest));
  }

  /** Dove l'app manda il telefono per cominciare: il server di Aura, che prosegue verso Google. */
  function startUrl(serverUrl, challenge) {
    return serverUrl + '/auth/google?challenge=' + encodeURIComponent(challenge);
  }

  /**
   * Il ritorno da Google, dopo il «#» dell'indirizzo: { code } con il codice di passaggio, { error } con il motivo,
   * oppure null se l'indirizzo non parla di accesso. Un codice malformato vale come «scaduto», un motivo sconosciuto
   * come «google».
   */
  function readReturn(hash) {
    let params;
    try {
      params = new URLSearchParams(String(hash || '').replace(/^#/, ''));
    } catch (err) {
      return null;
    }
    if (params.has('accesso')) {
      const code = params.get('accesso');
      return HANDOFF.test(code) ? { code } : { error: 'scaduto' };
    }
    if (params.has('accesso-errore')) {
      const reason = params.get('accesso-errore');
      return { error: Object.prototype.hasOwnProperty.call(ERRORS, reason) ? reason : 'google' };
    }
    return null;
  }

  /** L'indirizzo senza la parte dell'accesso dopo il «#»: il codice sparisce subito, anche dalla cronologia. */
  function cleanHash(hash) {
    const params = new URLSearchParams(String(hash || '').replace(/^#/, ''));
    params.delete('accesso');
    params.delete('accesso-errore');
    const rest = params.toString();
    return rest ? '#' + rest : '';
  }

  function errorText(reason) {
    return Object.prototype.hasOwnProperty.call(ERRORS, reason) ? ERRORS[reason] : ERRORS.google;
  }

  /**
   * La sessione salvata, ripulita: { session, expiresAt, since, obtainedAt }, oppure null se manca o non è valida.
   * `expiresAt` e `since` vengono dal server; `obtainedAt` è quando questo telefono l'ha ricevuta, sul suo orologio.
   */
  function normalizeSession(raw) {
    if (!raw || typeof raw !== 'object' || typeof raw.session !== 'string' || !SESSION.test(raw.session)) return null;
    if (!Number.isFinite(raw.expiresAt)) return null;
    return {
      session: raw.session,
      expiresAt: raw.expiresAt,
      since: Number.isFinite(raw.since) && raw.since > 0 ? raw.since : 0,
      obtainedAt: Number.isFinite(raw.obtainedAt) && raw.obtainedAt > 0 ? raw.obtainedAt : 0
    };
  }

  /** La risposta del server con una sessione nuova (accesso o rinnovo) → la sessione da salvare, o null. */
  function sessionFromServer(data, now) {
    if (!data || typeof data !== 'object') return null;
    return normalizeSession({ session: data.session, expiresAt: data.expiresAt, since: data.since, obtainedAt: now });
  }

  /** Il token ha più di 7 giorni (sull'orologio del telefono): è ora di chiederne uno nuovo. */
  function needsRefresh(account, now) {
    return Boolean(account) && (!account.obtainedAt || now - account.obtainedAt >= REFRESH_AFTER || now < account.obtainedAt);
  }

  /** L'accesso in corso, ripulito: { verifier, startedAt } se è valido e di meno di 10 minuti fa, altrimenti null. */
  function normalizePending(raw, now) {
    if (!raw || typeof raw !== 'object' || typeof raw.verifier !== 'string' || !VERIFIER.test(raw.verifier)) return null;
    if (!Number.isFinite(raw.startedAt) || now - raw.startedAt > PENDING_TTL || raw.startedAt - now > MINUTE) return null;
    return { verifier: raw.verifier, startedAt: raw.startedAt };
  }

  /** «Account creato il 10 dicembre 2026.» (senza data, se il server non l'ha detta). */
  function sinceLine(account) {
    if (!account || !account.since) return 'Account di Aura collegato al tuo account Google.';
    return 'Account creato il ' + dayMonthYear.format(new Date(account.since)) + '.';
  }

  /** La risposta di GET /api/account: { since, expiresAt }, oppure null se è strana. */
  function readStatus(data) {
    if (!data || typeof data !== 'object' || !Number.isFinite(data.expiresAt)) return null;
    return { since: Number.isFinite(data.since) && data.since > 0 ? data.since : 0, expiresAt: data.expiresAt };
  }

  /* ---------- Su questo dispositivo ---------- */

  function read(key) {
    try {
      return JSON.parse(localStorage.getItem(key));
    } catch (err) {
      return null;
    }
  }

  function write(key, value) {
    try {
      if (value === null) localStorage.removeItem(key);
      else localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (err) {
      return false;
    }
  }

  const loadSession = () => normalizeSession(read(KEY));
  const saveSession = account => write(KEY, account);
  const clearSession = () => write(KEY, null);
  const loadPending = now => normalizePending(read(PENDING_KEY), now);
  const savePending = pending => write(PENDING_KEY, pending);
  const clearPending = () => write(PENDING_KEY, null);

  /** Un verificatore nuovo, dal generatore crittografico del browser. */
  function newVerifier() {
    return makeVerifier(window.crypto.getRandomValues(new Uint8Array(VERIFIER_BYTES)));
  }

  Aura.account = {
    KEY,
    PENDING_KEY,
    PENDING_TTL,
    REFRESH_AFTER,
    ERRORS,
    // pure
    makeVerifier,
    challengeFor,
    startUrl,
    readReturn,
    cleanHash,
    errorText,
    normalizeSession,
    sessionFromServer,
    needsRefresh,
    normalizePending,
    sinceLine,
    readStatus,
    // su questo dispositivo
    loadSession,
    saveSession,
    clearSession,
    loadPending,
    savePending,
    clearPending,
    newVerifier
  };
})(window.Aura = window.Aura || {});
