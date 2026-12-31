/*
 * Aura Tasks — collegamento al server di Aura (Cloudflare Workers, cartella server/ del repository):
 * casella del Comando Rapido di Siri (dove arrivano anche le frasi di Claude), promemoria push, assistente
 * (trascrizione della voce e risposte), collegamento di Claude (docs/connettore-claude.md), accesso con Google
 * (docs/accesso-google.md) e sincronizzazione tra dispositivi (docs/sincronizzazione.md).
 * Niente DOM: richieste al server, sottoscrizione push del browser, impostazioni in `aura-tasks:remote`.
 * Le funzioni pure (codice del dispositivo, coda della casella, impostazioni) hanno i loro test in tests/.
 * Tutto è facoltativo: finché l'utente non attiva promemoria, Siri, Claude, l'assistente o l'accesso, l'app non fa nessuna richiesta.
 */
(function (Aura) {
  'use strict';

  const { utils, reminders: RM } = Aura;

  /** Indirizzo del server pubblicato (vedi server/README.md). Vuoto = server non ancora configurato. */
  const SERVER_URL = 'https://aura.auramirionick.workers.dev';
  const KEY = 'aura-tasks:remote';
  const SERVER_OVERRIDE_KEY = 'aura-tasks:server'; // solo per le prove, su localhost o da file://
  const TIMEOUT_MS = 12000;
  const ASSISTANT_TIMEOUT_MS = 25000; // trascrizione e risposta dell'IA possono metterci qualche secondo
  const SYNC_TIMEOUT_MS = 30000; // una pagina di 500 record o un invio di 200 modifiche, anche con una rete lenta
  const CODE_BYTES = 24; // 192 bit casuali → 32 caratteri
  const CODE_PATTERN = /^[A-Za-z0-9_-]{32,64}$/;
  const INBOX_MAX = 30;
  const DONE_MAX = 100;
  const TEXT_MAX = 500;

  /* ---------- Funzioni pure ---------- */

  /** Byte → base64url senza "=". */
  function toBase64url(bytes) {
    let binary = '';
    for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
    return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  /** base64url → byte (serve per la chiave del server in pushManager.subscribe). */
  function fromBase64url(text) {
    const base64 = String(text).replace(/-/g, '+').replace(/_/g, '/');
    const binary = atob(base64 + '='.repeat((4 - base64.length % 4) % 4));
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes;
  }

  function isDeviceCode(value) {
    return typeof value === 'string' && CODE_PATTERN.test(value);
  }

  /** Codice segreto del dispositivo, dai byte casuali indicati (nei test sono fissi). */
  function makeDeviceCode(bytes) {
    return toBase64url(bytes);
  }

  function emptySent() {
    // Ultimo stato confermato dal server: sottoscrizione (endpoint, quando) ed elenco dei promemoria (impronta).
    return { endpoint: null, at: 0, key: null };
  }

  function defaults() {
    return {
      code: null,                                           // codice segreto del dispositivo
      reminders: { enabled: false, lead: RM.DEFAULT_LEAD }, // promemoria push; gli altri campi solo se servono (normalizeSettings)
      vapidKey: null,                                       // chiave del server usata per la sottoscrizione
      sent: emptySent(),
      inbox: [],                                            // frasi di Siri e di Claude ritirate dal server, da mostrare
      done: []                                              // id delle frasi già mostrate (per non rivederle)
    };
  }

  /**
   * Da dove viene una frase della casella: 'claude' oppure 'siri'. Lo dice il server (`source`); per le frasi salvate
   * senza, lo dice l'id: quelli di Claude cominciano con «claude:», e i due punti non ci sono mai negli id di Siri.
   */
  function inboxSource(item) {
    return item.source === 'claude' || item.id.startsWith('claude:') ? 'claude' : 'siri';
  }

  /** Aggiunge alla coda le frasi nuove (non già in coda né già mostrate), dalla più vecchia; al massimo INBOX_MAX. */
  function mergeInbox(queue, items, done) {
    const known = new Set(queue.map(item => item.id).concat(done || []));
    const fresh = [];
    (Array.isArray(items) ? items : []).forEach(item => {
      if (!item || typeof item.id !== 'string' || !item.id || known.has(item.id)) return;
      const text = typeof item.text === 'string' ? item.text.replace(/\s+/g, ' ').trim().slice(0, TEXT_MAX) : '';
      if (!text) return;
      known.add(item.id);
      fresh.push({ id: item.id, text, createdAt: Number.isFinite(item.createdAt) ? item.createdAt : 0, source: inboxSource(item) });
    });
    fresh.sort((a, b) => a.createdAt - b.createdAt);
    return queue.concat(fresh).slice(0, INBOX_MAX);
  }

  /** Quando è stata detta una frase della casella (ms). Se non si sa, o l'orologio del telefono è indietro, vale adesso. */
  function saidAt(item, now) {
    return item && item.createdAt > 0 && item.createdAt <= now ? item.createdAt : now;
  }

  /**
   * L'intestazione del foglio «Nuova attività» per una frase della casella: «Da Siri», «Da Claude · 2 di 3». Se è di un altro
   * giorno dice quando («Da Siri, ieri alle 22:15»): il suo «domani» si conta da lì (P-011, passo 11.1).
   */
  function inboxLabel(item, position, total, now) {
    const at = saidAt(item, now);
    const today = now ? utils.todayISO(now) : '';
    const when = now && utils.todayISO(at) !== today ? ', ' + utils.formatMoment(at, today).replace(/^I/, 'i') : '';
    const from = (item && item.source === 'claude' ? 'Da Claude' : 'Da Siri') + when;
    return total > 1 ? from + '\u00a0· ' + position + '\u00a0di\u00a0' + total : from; // «1 di 4» non si divide a fine riga
  }

  /**
   * Messaggio per una richiesta al server andata male. Se il server ha spiegato il motivo (limite di richieste,
   * tetto di nuovi dispositivi, server pieno…) vale la sua spiegazione; altrimenti un messaggio generico.
   */
  function troubleMessage(result, online) {
    const status = result ? result.status : 0;
    const error = result && result.data && typeof result.data.error === 'string' ? result.data.error.trim() : '';
    if (status && error) return /[.!?]$/.test(error) ? error : error + '.';
    if (status === 429) return 'Troppe richieste: riprova tra un minuto.';
    if (online === false) return 'Serve internet: riprova quando sei online.';
    return 'Il server di Aura non risponde: riprova tra poco.';
  }

  /** Impostazioni lette dal localStorage, ripulite: valori mancanti o sbagliati tornano ai predefiniti. */
  function normalizeSettings(raw) {
    const result = defaults();
    if (!raw || typeof raw !== 'object') return result;
    const code = isDeviceCode(raw.code) ? raw.code : null;
    const reminders = raw.reminders && typeof raw.reminders === 'object' ? raw.reminders : {};
    const sent = raw.sent && typeof raw.sent === 'object' ? raw.sent : {};
    result.code = code;
    result.reminders = {
      enabled: Boolean(code) && reminders.enabled === true,
      lead: RM.LEADS.includes(reminders.lead) ? reminders.lead : RM.DEFAULT_LEAD
    };
    // L'avviso alla fine del tempo previsto (passo 4 di P-002), spento all'inizio: `end` c'è solo quando è acceso, così le
    // impostazioni salvate prima restano uguali.
    if (reminders.end === true) result.reminders.end = true;
    // «Vuoi un avviso?» (passo 4 di P-002, seconda parte): `asked` è il giorno dell'ultima domanda, `stopped` dice che
    // l'utente ha spento i promemoria con «Disattiva» (o scollegando il dispositivo), e allora la domanda non torna più.
    // Anche loro ci sono solo quando servono.
    if (utils.isISODate(reminders.asked)) result.reminders.asked = reminders.asked;
    if (reminders.stopped === true) result.reminders.stopped = true;
    // Il buongiorno (P-011, passo 11.4), spento all'inizio: `morning` è la sua ora e c'è solo da acceso; `morningAsked` dice
    // che la domanda è già stata fatta, o che l'interruttore è già stato toccato.
    if (utils.isTime(reminders.morning)) result.reminders.morning = reminders.morning;
    if (reminders.morningAsked === true) result.reminders.morningAsked = true;
    // L'avviso delle scadenze (P-021, passo 21.1), acceso all'inizio alle 18:00: `due` c'è solo da cambiato, ed è l'altra ora
    // scelta, o `false` se lo si è spento.
    if (reminders.due === false || utils.isTime(reminders.due)) result.reminders.due = reminders.due;
    result.vapidKey = typeof raw.vapidKey === 'string' && raw.vapidKey.length <= 200 ? raw.vapidKey : null;
    result.sent = {
      endpoint: typeof sent.endpoint === 'string' ? sent.endpoint : null,
      at: Number.isFinite(sent.at) ? sent.at : 0,
      key: typeof sent.key === 'string' ? sent.key : null
    };
    result.inbox = mergeInbox([], raw.inbox, []);
    result.done = Array.isArray(raw.done) ? raw.done.filter(id => typeof id === 'string').slice(0, DONE_MAX) : [];
    return result;
  }

  /* ---------- Impostazioni salvate ---------- */

  function load() {
    try {
      return normalizeSettings(JSON.parse(localStorage.getItem(KEY)));
    } catch (err) {
      return defaults();
    }
  }

  function save(settings) {
    try {
      localStorage.setItem(KEY, JSON.stringify(settings));
      return true;
    } catch (err) {
      return false;
    }
  }

  /** Codice nuovo, da 24 byte casuali del generatore crittografico del browser. */
  function newDeviceCode() {
    return makeDeviceCode(window.crypto.getRandomValues(new Uint8Array(CODE_BYTES)));
  }

  /* ---------- Server ---------- */

  function isLocal() {
    return location.protocol === 'file:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1';
  }

  /** Indirizzo del server. Nelle prove (localhost o file://) si può puntare a un server locale. */
  function serverUrl() {
    if (isLocal()) {
      try {
        const override = localStorage.getItem(SERVER_OVERRIDE_KEY);
        if (override) return override.replace(/\/+$/, '');
      } catch (err) {
        // localStorage non disponibile: si usa l'indirizzo normale.
      }
    }
    return SERVER_URL;
  }

  /** 'ok', 'file' (pagina aperta dal computer: niente https) oppure 'unconfigured' (manca l'indirizzo del server). */
  function availability() {
    const secure = location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1';
    if (!secure) return 'file';
    if (!serverUrl()) return 'unconfigured';
    return 'ok';
  }

  /**
   * Richiesta al server. Non lancia mai: { ok, status, data }, con status 0 se la rete non risponde.
   * `body` parte come JSON; `text` parte così com'è, come testo semplice (la registrazione della voce, in base64).
   */
  async function request(method, path, { code, body, text, headers: extra, timeout = TIMEOUT_MS } = {}) {
    const base = serverUrl();
    if (!base) return { ok: false, status: 0, data: null };
    const headers = { ...(extra || {}) };
    if (code) headers.Authorization = 'Bearer ' + code;
    if (text !== undefined) headers['Content-Type'] = 'text/plain';
    else if (body !== undefined) headers['Content-Type'] = 'application/json';
    const controller = typeof AbortController === 'function' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), timeout) : null;
    try {
      const response = await fetch(base + path, {
        method,
        headers,
        body: text !== undefined ? text : body === undefined ? undefined : JSON.stringify(body),
        cache: 'no-store',
        signal: controller ? controller.signal : undefined
      });
      let data = null;
      try {
        data = await response.json();
      } catch (err) {
        data = null;
      }
      return { ok: response.ok, status: response.status, data };
    } catch (err) {
      return { ok: false, status: 0, data: null };
    } finally {
      clearTimeout(timer);
    }
  }

  const api = {
    pushKey: () => request('GET', '/api/push/key'),
    register: code => request('POST', '/api/devices', { code }),
    unregister: code => request('DELETE', '/api/devices', { code }),
    inbox: code => request('GET', '/api/inbox', { code }),
    ackInbox: (code, ids) => request('POST', '/api/inbox/ack', { code, body: { ids } }),
    putSubscription: (code, subscription) => request('PUT', '/api/push/subscription', { code, body: subscription }),
    deleteSubscription: code => request('DELETE', '/api/push/subscription', { code }),
    putReminders: (code, list) => request('PUT', '/api/reminders', { code, body: { reminders: list } }),
    testPush: code => request('POST', '/api/push/test', { code }),
    // Assistente (vedi docs/assistente.md). `audio` è la registrazione in base64, `type` il suo formato ("audio/mp4").
    transcribe: (code, audio, type) => request('POST', '/api/assistant/transcribe', {
      code, text: audio, headers: { 'X-Audio-Type': type }, timeout: ASSISTANT_TIMEOUT_MS
    }),
    chat: (code, payload) => request('POST', '/api/assistant/chat', { code, body: payload, timeout: ASSISTANT_TIMEOUT_MS }),
    // Claude (vedi docs/connettore-claude.md): il codice per collegarlo, lo stato dei collegamenti, «Scollega Claude».
    claudeCode: code => request('POST', '/api/claude/code', { code }),
    claudeStatus: code => request('GET', '/api/claude', { code }),
    claudeUnlink: code => request('DELETE', '/api/claude', { code }),
    // Accesso con Google (vedi docs/accesso-google.md). Qui `session` è la sessione dell'account («aura.…»), non il
    // codice del dispositivo: sono credenziali diverse, su indirizzi diversi.
    accountConfig: () => request('GET', '/api/account/config'),
    accountSession: (code, verifier) => request('POST', '/api/account/session', { body: { code, verifier } }),
    accountStatus: session => request('GET', '/api/account', { code: session }),
    accountRefresh: session => request('POST', '/api/account/refresh', { code: session }),
    accountSignOut: session => request('DELETE', '/api/account/session', { code: session }),
    accountDelete: session => request('DELETE', '/api/account', { code: session }),
    // Sincronizzazione tra dispositivi (vedi docs/sincronizzazione.md), con la sessione dell'account: una pagina dei
    // record cambiati dopo `since`, e un invio di modifiche.
    syncGet: (session, since) => request('GET', '/api/sync?since=' + encodeURIComponent(String(since)), { code: session, timeout: SYNC_TIMEOUT_MS }),
    syncPost: (session, changes) => request('POST', '/api/sync', { code: session, body: { changes }, timeout: SYNC_TIMEOUT_MS })
  };

  /* ---------- Notifiche push del browser ---------- */

  function isIOS() {
    return /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  }

  function isStandalone() {
    return navigator.standalone === true || window.matchMedia('(display-mode: standalone)').matches;
  }

  /**
   * Si possono usare le notifiche push qui? { ok: true }, oppure { ok: false, reason }:
   * 'ios-install' (iPhone, Aura non installata sulla schermata Home), 'unsupported', 'denied' (permesso negato).
   */
  function pushSupport() {
    const supported = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
    if (!supported) return { ok: false, reason: isIOS() && !isStandalone() ? 'ios-install' : 'unsupported' };
    if (Notification.permission === 'denied') return { ok: false, reason: 'denied' };
    return { ok: true };
  }

  /** Registrazione del service worker quando è pronta, oppure null (per esempio da file://) dopo qualche secondo. */
  function registration() {
    if (!('serviceWorker' in navigator)) return Promise.resolve(null);
    return Promise.race([
      navigator.serviceWorker.ready,
      new Promise(resolve => setTimeout(() => resolve(null), 5000))
    ]).catch(() => null);
  }

  async function currentSubscription(reg) {
    try {
      return reg ? await reg.pushManager.getSubscription() : null;
    } catch (err) {
      return null;
    }
  }

  /** Sottoscrizione con la chiave del server. Se ce n'è una fatta con un'altra chiave, la toglie e la rifà. */
  async function subscribe(reg, vapidKey) {
    const options = { userVisibleOnly: true, applicationServerKey: fromBase64url(vapidKey) };
    try {
      return await reg.pushManager.subscribe(options);
    } catch (err) {
      const old = await currentSubscription(reg);
      if (!old) throw err;
      await old.unsubscribe();
      return reg.pushManager.subscribe(options);
    }
  }

  Aura.remote = {
    // pure
    toBase64url,
    fromBase64url,
    isDeviceCode,
    makeDeviceCode,
    defaults,
    emptySent,
    mergeInbox,
    saidAt,
    inboxLabel,
    normalizeSettings,
    troubleMessage,
    // impostazioni e codice
    KEY,
    load,
    save,
    newDeviceCode,
    // server
    serverUrl,
    availability,
    api,
    // dispositivo (serve anche al backup: su iPhone si condivide il file invece di scaricarlo)
    isIOS,
    // notifiche push
    pushSupport,
    registration,
    currentSubscription,
    subscribe
  };
})(window.Aura = window.Aura || {});
