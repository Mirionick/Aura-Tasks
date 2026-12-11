/*
 * Aura — accesso con Google, prova tecnica (P-002, passo 5a; specifica in app-attivita/docs/accesso-google.md).
 * Un account di Aura legato a Google, con la sua sessione: serve a provare che Google riporta dentro l'app installata.
 * Con la sessione l'app sincronizza i dati tra i dispositivi (passo 5b, in sync.js): eliminare o dimenticare l'account
 * toglie anche quelli.
 * - Verso Google, OAuth con redirect gestito qui: PKCE S256, `state` monouso legato al browser da un cookie, `nonce`.
 *   L'ID token si verifica con le chiavi pubbliche di Google (JWKS), con iss, aud, exp, iat, sub e azp.
 * - Verso l'app: un codice di passaggio monouso di 2 minuti, dopo il «#» dell'indirizzo, che vale solo con il
 *   verificatore generato dall'app (challenge S256). In cambio, una sessione di Aura: un token opaco, dato una volta sola.
 * - Il server conserva solo impronte: l'account è un HMAC dell'identificativo Google (`sub`) con ACCOUNT_KEY; codici
 *   e sessioni sono impronte SHA-256. Niente email né nome. Nei log solo i motivi, mai valori.
 * La sessione dell'account e il codice del dispositivo (promemoria, Siri, assistente, Claude) restano credenziali
 * diverse, su indirizzi diversi: il formato del token di sessione («aura.» e 43 segni) non può essere un codice.
 */
import { HttpError, json, readJson, randomToken, sha256Hex } from './http.js';
import { ACCOUNT_TEXTS } from './text.js';
import { base64urlDecode, base64urlEncode } from './webpush.js';

const MINUTE = 60 * 1000;
const DAY = 24 * 60 * MINUTE;

/** Indirizzi di Google (OpenID Connect) e chi può firmare l'ID token. */
export const GOOGLE = {
  authorize: 'https://accounts.google.com/o/oauth2/v2/auth',
  token: 'https://oauth2.googleapis.com/token',
  keys: 'https://www.googleapis.com/oauth2/v3/certs',
  issuers: ['https://accounts.google.com', 'accounts.google.com']
};

export const ACCOUNT_LIMITS = {
  pendingTtl: 10 * MINUTE,   // dall'avvio dell'accesso al ritorno da Google
  pendingMax: 200,           // accessi in corso in tutto, perché nessuno riempia il database
  handoffTtl: 2 * MINUTE,    // il codice di passaggio all'app
  sessionTtl: 90 * DAY,
  refreshAfter: 7 * DAY,     // passato questo tempo, l'app chiede un token nuovo e quello vecchio smette di valere
  sessionsPerAccount: 10,    // telefoni e computer con l'accesso fatto; oltre, si chiude il più vecchio
  accounts: 1000,            // in tutto (variabile MAX_ACCOUNTS)
  newAccountsPerDay: 20,     // in 24 ore, in tutto (variabile MAX_NEW_ACCOUNTS_PER_DAY)
  accountDays: 365,          // un account senza sessioni e senza accessi da un anno si dimentica
  clockSkew: 2 * MINUTE,     // tolleranza sugli orari dell'ID token
  googleTimeout: 8000,
  keysMaxAge: 6 * 60 * MINUTE,
  keyMinLength: 32,          // ACCOUNT_KEY: almeno 32 caratteri casuali
  body: 2 * 1024
};

const COOKIE = '__Host-aura-accesso';
const TOKEN = /^[A-Za-z0-9_-]{43}$/;                 // 32 byte in base64url: state, cookie, codice di passaggio
const CHALLENGE = /^[A-Za-z0-9_-]{43}$/;             // S256: SHA-256 del verificatore, in base64url
const VERIFIER = /^[A-Za-z0-9._~-]{43,128}$/;        // RFC 7636
const SESSION = /^aura\.[A-Za-z0-9_-]{43}$/;         // il punto non c'è nei codici dei dispositivi
const GOOGLE_ERROR = /^[a-z_]{1,40}$/;

/** Pronto per l'accesso: client di Google, segreto, chiave degli account e indirizzo dell'app. */
export function googleConfigured(env) {
  return Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET && env.APP_URL &&
    typeof env.ACCOUNT_KEY === 'string' && env.ACCOUNT_KEY.length >= ACCOUNT_LIMITS.keyMinLength);
}

/** L'indirizzo a cui Google torna: sempre lo stesso, ed è quello scritto nel client di Google. */
export function callbackUrl(request) {
  return new URL(request.url).origin + '/auth/google/callback';
}

/* ---------- Verso Google ---------- */

/**
 * GET /auth/google?challenge=…: l'app comincia l'accesso (navigando qui, non con fetch). Si va da Google con state,
 * nonce e PKCE; il cookie lega l'accesso a questo browser. `challenge` è quella dell'app, per il codice di passaggio.
 */
export async function startGoogle(request, env, deps) {
  if (!googleConfigured(env)) return backToApp(env, { error: 'config' }, 'accesso non configurato');
  const challenge = new URL(request.url).searchParams.get('challenge');
  if (!challenge || !CHALLENGE.test(challenge)) return backToApp(env, { error: 'scaduto' }, 'challenge dell\'app non valida');
  const pending = await env.DB.prepare("SELECT COUNT(*) AS n FROM auth_pending WHERE kind = 'state' AND expires_at > ?")
    .bind(deps.now).first('n');
  if (pending >= ACCOUNT_LIMITS.pendingMax) return backToApp(env, { error: 'troppi' }, 'troppi accessi in corso');
  const state = randomToken();
  const browser = randomToken();
  const nonce = randomToken();
  const verifier = randomToken(48);
  const data = { browser: await sha256Hex('browser:' + browser), nonce, verifier, challenge };
  await env.DB.batch([
    env.DB.prepare('DELETE FROM auth_pending WHERE expires_at < ?').bind(deps.now),
    env.DB.prepare("INSERT INTO auth_pending (hash, kind, data, expires_at) VALUES (?, 'state', ?, ?)")
      .bind(await sha256Hex('state:' + state), JSON.stringify(data), deps.now + ACCOUNT_LIMITS.pendingTtl)
  ]);
  const url = new URL(GOOGLE.authorize);
  url.search = new URLSearchParams({
    client_id: env.GOOGLE_CLIENT_ID,
    redirect_uri: callbackUrl(request),
    response_type: 'code',
    scope: 'openid',
    state,
    nonce,
    code_challenge: await s256(verifier),
    code_challenge_method: 'S256',
    prompt: 'select_account'
  }).toString();
  return redirect(url.toString(), cookie(browser, ACCOUNT_LIMITS.pendingTtl));
}

/**
 * GET /auth/google/callback: Google torna qui. Lo state si usa una volta sola e deve venire dallo stesso browser; poi lo
 * scambio del codice con PKCE, l'ID token verificato, l'account e il codice di passaggio per l'app.
 */
export async function googleCallback(request, env, deps) {
  if (!googleConfigured(env)) return backToApp(env, { error: 'config' }, 'accesso non configurato');
  const params = new URL(request.url).searchParams;
  const state = params.get('state');
  const pending = state && TOKEN.test(state) ? await env.DB.prepare(
    "DELETE FROM auth_pending WHERE hash = ? AND kind = 'state' RETURNING data, expires_at AS expiresAt"
  ).bind(await sha256Hex('state:' + state)).first() : null;
  if (!pending || pending.expiresAt <= deps.now) return backToApp(env, { error: 'scaduto' }, 'state sconosciuto, già usato o scaduto');
  const data = JSON.parse(pending.data);
  const browser = readCookie(request);
  if (!browser || !TOKEN.test(browser) || await sha256Hex('browser:' + browser) !== data.browser) {
    return backToApp(env, { error: 'scaduto' }, 'cookie del browser mancante o diverso');
  }
  const googleError = params.get('error');
  if (googleError) {
    const reason = GOOGLE_ERROR.test(googleError) ? googleError : 'altro';
    return backToApp(env, { error: googleError === 'access_denied' ? 'annullato' : 'google' }, 'Google: ' + reason);
  }
  const code = params.get('code');
  if (!code || code.length > 2048) return backToApp(env, { error: 'google' }, 'codice di Google mancante');
  let claims;
  try {
    const idToken = await exchangeCode(env, deps, code, data.verifier, callbackUrl(request));
    claims = await verifyIdToken(idToken, env, deps, data.nonce);
  } catch (err) {
    return backToApp(env, { error: 'google' }, err && err.reason ? err.reason : 'Google non risponde');
  }
  const accountId = await accountIdFor(env, claims.sub);
  if (!await ensureAccount(env, deps, accountId)) return backToApp(env, { error: 'pieno' }, 'troppi account');
  const handoff = randomToken();
  await env.DB.prepare("INSERT INTO auth_pending (hash, kind, data, expires_at) VALUES (?, 'handoff', ?, ?)")
    .bind(await sha256Hex('handoff:' + handoff), JSON.stringify({ account: accountId, challenge: data.challenge }),
      deps.now + ACCOUNT_LIMITS.handoffTtl).run();
  return backToApp(env, { code: handoff });
}

/** Scambio del codice di Google (con il segreto del client e il verificatore PKCE): ne serve solo l'ID token. */
async function exchangeCode(env, deps, code, verifier, redirectUri) {
  const response = await call(deps, GOOGLE.token, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
    body: new URLSearchParams({
      code,
      client_id: env.GOOGLE_CLIENT_ID,
      client_secret: env.GOOGLE_CLIENT_SECRET,
      redirect_uri: redirectUri,
      grant_type: 'authorization_code',
      code_verifier: verifier
    }).toString()
  }, 'scambio del codice');
  const data = await response.json().catch(() => null);
  if (!data || typeof data.id_token !== 'string' || data.id_token.length > 8192) throw failure('scambio del codice: manca l\'ID token');
  return data.id_token;
}

/**
 * ID token di Google → { sub }, oppure un errore con il motivo. Firma RS256 con una chiave del JWKS di Google; iss di
 * Google; aud il nostro client (e azp, quando c'è, anche); exp e iat con due minuti di tolleranza; sub; nonce uguale.
 */
export async function verifyIdToken(idToken, env, deps, nonce) {
  const parts = String(idToken).split('.');
  if (parts.length !== 3) throw failure('ID token: formato');
  let header;
  let claims;
  try {
    header = JSON.parse(new TextDecoder().decode(base64urlDecode(parts[0])));
    claims = JSON.parse(new TextDecoder().decode(base64urlDecode(parts[1])));
  } catch (err) {
    throw failure('ID token: formato');
  }
  if (!header || header.alg !== 'RS256' || typeof header.kid !== 'string') throw failure('ID token: algoritmo o chiave');
  const key = await googleKey(header.kid, deps);
  if (!key) throw failure('ID token: chiave sconosciuta');
  let signature;
  try {
    signature = base64urlDecode(parts[2]);
  } catch (err) {
    throw failure('ID token: formato');
  }
  const signed = new TextEncoder().encode(parts[0] + '.' + parts[1]);
  if (!await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, signature, signed)) throw failure('ID token: firma');
  if (!claims || typeof claims !== 'object') throw failure('ID token: formato');
  const skew = ACCOUNT_LIMITS.clockSkew;
  if (!GOOGLE.issuers.includes(claims.iss)) throw failure('ID token: iss');
  const audience = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
  if (!audience.includes(env.GOOGLE_CLIENT_ID)) throw failure('ID token: aud');
  if ((audience.length > 1 || claims.azp !== undefined) && claims.azp !== env.GOOGLE_CLIENT_ID) throw failure('ID token: azp');
  if (typeof claims.exp !== 'number' || claims.exp * 1000 <= deps.now - skew) throw failure('ID token: scaduto');
  if (typeof claims.iat !== 'number' || claims.iat * 1000 > deps.now + skew || claims.exp <= claims.iat) throw failure('ID token: iat');
  if (typeof claims.sub !== 'string' || !claims.sub || claims.sub.length > 255) throw failure('ID token: sub');
  if (typeof claims.nonce !== 'string' || claims.nonce !== nonce) throw failure('ID token: nonce');
  return { sub: claims.sub };
}

/* ---------- Chiavi pubbliche di Google ---------- */

let keyCache = null; // { keys: Map(kid → CryptoKey), expiresAt }

/** Dimentica le chiavi scaricate (nei test, tra un caso e l'altro). */
export function forgetGoogleKeys() {
  keyCache = null;
}

/** La chiave con questo kid. Se non c'è, o l'elenco è vecchio, si scarica di nuovo: Google le cambia ogni tanto. */
async function googleKey(kid, deps) {
  if (keyCache && keyCache.expiresAt > deps.now && keyCache.keys.has(kid)) return keyCache.keys.get(kid);
  keyCache = await downloadKeys(deps);
  return keyCache.keys.get(kid) || null;
}

async function downloadKeys(deps) {
  const response = await call(deps, GOOGLE.keys, { headers: { Accept: 'application/json' } }, 'chiavi di Google');
  const data = await response.json().catch(() => null);
  const keys = new Map();
  for (const jwk of (data && Array.isArray(data.keys) ? data.keys : []).slice(0, 10)) {
    if (!jwk || jwk.kty !== 'RSA' || typeof jwk.kid !== 'string' || typeof jwk.n !== 'string' || typeof jwk.e !== 'string') continue;
    if ((jwk.alg && jwk.alg !== 'RS256') || (jwk.use && jwk.use !== 'sig')) continue;
    try {
      keys.set(jwk.kid, await crypto.subtle.importKey('jwk', { kty: 'RSA', n: jwk.n, e: jwk.e, alg: 'RS256', ext: true },
        { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']));
    } catch (err) {
      // Chiave non valida: si salta.
    }
  }
  const maxAge = /max-age=(\d+)/i.exec(response.headers.get('Cache-Control') || '');
  const ttl = Math.min(ACCOUNT_LIMITS.keysMaxAge, maxAge ? Number(maxAge[1]) * 1000 : 60 * MINUTE);
  return { keys, expiresAt: deps.now + ttl };
}

/* ---------- Account ---------- */

/** L'id dell'account: HMAC-SHA256 di «google:» e `sub` con ACCOUNT_KEY, in esadecimale. Da qui non si risale a Google. */
async function accountIdFor(env, sub) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(env.ACCOUNT_KEY), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const mac = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode('google:' + sub));
  return Array.from(new Uint8Array(mac), byte => byte.toString(16).padStart(2, '0')).join('');
}

/**
 * L'account c'è già (si segna l'accesso) oppure si crea, dentro i limiti: nuovi account al giorno e in tutto.
 * Gli account eliminati restano per un giorno come segni anonimi, che contano nel limite del giorno.
 */
async function ensureAccount(env, deps, id) {
  const existing = await env.DB.prepare("SELECT id FROM accounts WHERE id = ? AND provider = 'google'").bind(id).first();
  if (existing) {
    await env.DB.prepare('UPDATE accounts SET seen_at = ? WHERE id = ?').bind(deps.now, id).run();
    return true;
  }
  const today = await env.DB.prepare('SELECT COUNT(*) AS n FROM accounts WHERE created_at > ?').bind(deps.now - DAY).first('n');
  if (today >= positive(env.MAX_NEW_ACCOUNTS_PER_DAY, ACCOUNT_LIMITS.newAccountsPerDay)) return false;
  const total = await env.DB.prepare("SELECT COUNT(*) AS n FROM accounts WHERE provider != 'segno'").first('n');
  if (total >= positive(env.MAX_ACCOUNTS, ACCOUNT_LIMITS.accounts)) return false;
  await env.DB.prepare("INSERT OR IGNORE INTO accounts (id, provider, created_at, seen_at) VALUES (?, 'google', ?, ?)")
    .bind(id, deps.now, deps.now).run();
  return true;
}

/* ---------- Dall'app (con CORS, sotto /api/) ---------- */

/** GET /api/account/config: l'accesso con Google è attivo su questo server? */
export function accountConfig(request, env) {
  return json({ google: googleConfigured(env) });
}

/**
 * POST /api/account/session { code, verifier }: il codice di passaggio (monouso, 2 minuti) diventa una sessione, solo
 * se il verificatore è quello della challenge con cui l'app ha cominciato. Un tentativo sbagliato lo consuma.
 */
export async function createSession(request, env, deps) {
  if (!googleConfigured(env)) throw new HttpError(503, ACCOUNT_TEXTS.notConfigured);
  const body = await readJson(request, ACCOUNT_LIMITS.body);
  const code = body && body.code;
  const verifier = body && body.verifier;
  if (typeof code !== 'string' || !TOKEN.test(code) || typeof verifier !== 'string' || !VERIFIER.test(verifier)) {
    throw new HttpError(400, ACCOUNT_TEXTS.expired);
  }
  const handoff = await env.DB.prepare(
    "DELETE FROM auth_pending WHERE hash = ? AND kind = 'handoff' RETURNING data, expires_at AS expiresAt"
  ).bind(await sha256Hex('handoff:' + code)).first();
  if (!handoff || handoff.expiresAt <= deps.now) throw new HttpError(400, ACCOUNT_TEXTS.expired);
  const data = JSON.parse(handoff.data);
  if (await s256(verifier) !== data.challenge) {
    console.warn('Accesso con Google non riuscito: verificatore dell\'app diverso');
    throw new HttpError(400, ACCOUNT_TEXTS.expired);
  }
  const account = await env.DB.prepare("SELECT created_at AS since FROM accounts WHERE id = ? AND provider = 'google'").bind(data.account).first();
  if (!account) throw new HttpError(400, ACCOUNT_TEXTS.expired);
  const session = await newSession(env, deps, data.account);
  return json({ session: session.token, expiresAt: session.expiresAt, since: account.since }, 201);
}

/** GET /api/account: la sessione vale ancora? Date dell'account e della sessione, e quando chiedere un token nuovo. */
export async function accountStatus(request, env, deps) {
  const session = await requireSession(request, env, deps);
  return json({ since: session.since, expiresAt: session.expiresAt, refreshAt: session.createdAt + ACCOUNT_LIMITS.refreshAfter });
}

/** POST /api/account/refresh: un token nuovo al posto di quello presentato, che smette subito di valere. */
export async function refreshSession(request, env, deps) {
  const session = await requireSession(request, env, deps);
  const next = await newSession(env, deps, session.accountId, session.hash);
  return json({ session: next.token, expiresAt: next.expiresAt, since: session.since });
}

/** DELETE /api/account/session: «Esci». Solo questa sessione; l'account e le altre restano. */
export async function endSession(request, env, deps) {
  const session = await requireSession(request, env, deps);
  await env.DB.prepare('DELETE FROM account_sessions WHERE hash = ?').bind(session.hash).run();
  return json({ ok: true });
}

/**
 * DELETE /api/account: «Elimina l'account e i dati dal server». Via tutte le sessioni e tutti i dati sincronizzati
 * (sync.js); l'account diventa un segno anonimo, che conserva solo la data di creazione per il limite del giorno e
 * sparisce dopo 24 ore.
 */
export async function deleteAccount(request, env, deps) {
  const session = await requireSession(request, env, deps);
  await env.DB.batch([
    env.DB.prepare('DELETE FROM account_sessions WHERE account_id = ?').bind(session.accountId),
    env.DB.prepare('DELETE FROM sync_records WHERE account_id = ?').bind(session.accountId),
    env.DB.prepare('DELETE FROM sync_accounts WHERE account_id = ?').bind(session.accountId),
    env.DB.prepare("UPDATE accounts SET id = ?, provider = 'segno', seen_at = ? WHERE id = ?").bind('segno:' + randomToken(), deps.now, session.accountId)
  ]);
  return json({ ok: true });
}

/**
 * Pulizia oraria: accessi in corso e codici scaduti, sessioni scadute, segni di oltre un giorno, account abbandonati
 * con i loro dati sincronizzati (prima i dati, poi l'account: le istruzioni girano nello stesso batch, in ordine).
 */
export function accountCleanupStatements(env, now) {
  const idle = 'SELECT id FROM accounts WHERE seen_at < ? AND id NOT IN (SELECT account_id FROM account_sessions)';
  const idleSince = now - ACCOUNT_LIMITS.accountDays * DAY;
  return [
    env.DB.prepare('DELETE FROM auth_pending WHERE expires_at < ?').bind(now),
    env.DB.prepare('DELETE FROM account_sessions WHERE expires_at < ?').bind(now),
    env.DB.prepare("DELETE FROM accounts WHERE provider = 'segno' AND seen_at < ?").bind(now - DAY),
    env.DB.prepare('DELETE FROM sync_records WHERE account_id IN (' + idle + ')').bind(idleSince),
    env.DB.prepare('DELETE FROM sync_accounts WHERE account_id IN (' + idle + ')').bind(idleSince),
    env.DB.prepare('DELETE FROM accounts WHERE seen_at < ? AND id NOT IN (SELECT account_id FROM account_sessions)').bind(idleSince)
  ];
}

/* ---------- Sessioni ---------- */

/**
 * Una sessione nuova per l'account (oltre `sessionsPerAccount` si chiude la più vecchia). `replaces`: l'impronta di
 * quella che smette di valere nello stesso momento (rinnovo).
 */
async function newSession(env, deps, accountId, replaces = null) {
  const token = 'aura.' + randomToken();
  const expiresAt = deps.now + ACCOUNT_LIMITS.sessionTtl;
  const statements = [];
  if (replaces) statements.push(env.DB.prepare('DELETE FROM account_sessions WHERE hash = ?').bind(replaces));
  statements.push(
    env.DB.prepare('INSERT INTO account_sessions (hash, account_id, created_at, expires_at, used_at) VALUES (?, ?, ?, ?, ?)')
      .bind(await sha256Hex('session:' + token), accountId, deps.now, expiresAt, deps.now),
    env.DB.prepare(
      'DELETE FROM account_sessions WHERE account_id = ? AND rowid NOT IN ' +
      '(SELECT rowid FROM account_sessions WHERE account_id = ? ORDER BY created_at DESC, rowid DESC LIMIT ?)'
    ).bind(accountId, accountId, ACCOUNT_LIMITS.sessionsPerAccount),
    env.DB.prepare('UPDATE accounts SET seen_at = ? WHERE id = ?').bind(deps.now, accountId)
  );
  await env.DB.batch(statements);
  return { token, expiresAt };
}

/**
 * La sessione in "Authorization: Bearer aura.…", se vale ancora; altrimenti 401. Segna l'uso al massimo una volta al
 * giorno. La usa anche la sincronizzazione (sync.js).
 */
export async function requireSession(request, env, deps) {
  const match = /^Bearer\s+(\S+)\s*$/i.exec(request.headers.get('Authorization') || '');
  if (!match || !SESSION.test(match[1])) throw new HttpError(401, ACCOUNT_TEXTS.signedOut);
  const hash = await sha256Hex('session:' + match[1]);
  const row = await env.DB.prepare(
    'SELECT s.account_id AS accountId, s.created_at AS createdAt, s.expires_at AS expiresAt, s.used_at AS usedAt, a.created_at AS since ' +
    "FROM account_sessions s JOIN accounts a ON a.id = s.account_id WHERE s.hash = ? AND s.expires_at > ? AND a.provider = 'google'"
  ).bind(hash, deps.now).first();
  if (!row) throw new HttpError(401, ACCOUNT_TEXTS.signedOut);
  if (deps.now - row.usedAt > DAY) {
    await env.DB.batch([
      env.DB.prepare('UPDATE account_sessions SET used_at = ? WHERE hash = ?').bind(deps.now, hash),
      env.DB.prepare('UPDATE accounts SET seen_at = ? WHERE id = ?').bind(deps.now, row.accountId)
    ]);
  }
  return { hash, ...row };
}

/* ---------- Utilità ---------- */

/** Torna all'app (indirizzo fisso, APP_URL) con il codice di passaggio o il motivo, dopo il «#»; il cookie si cancella. */
function backToApp(env, { code, error }, reason) {
  if (reason) console.warn('Accesso con Google non riuscito:', reason); // solo il motivo, mai valori
  if (!env.APP_URL) {
    return new Response(ACCOUNT_TEXTS.notConfigured, {
      status: 503,
      headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' }
    });
  }
  const url = new URL(env.APP_URL);
  url.hash = code ? 'accesso=' + code : 'accesso-errore=' + error;
  return redirect(url.toString(), cookie('', 0));
}

/** Torna all'app con un motivo: troppe richieste ('troppi') o un errore inatteso ('google'). Per index.js. */
export function backToAppAfterTrouble(env, error) {
  return backToApp(env, { error }, error === 'troppi' ? 'troppe richieste' : 'errore interno');
}

/** 303 senza cache e senza Referer (nell'indirizzo di partenza ci sono codice e state). */
function redirect(location, setCookie) {
  const headers = new Headers({
    Location: location,
    'Cache-Control': 'no-store',
    'Referrer-Policy': 'no-referrer',
    'X-Content-Type-Options': 'nosniff'
  });
  if (setCookie) headers.append('Set-Cookie', setCookie);
  return new Response(null, { status: 303, headers });
}

/** Il cookie che lega l'accesso al browser: solo su questo server, solo in https, invisibile agli script. */
function cookie(value, ttlMs) {
  return COOKIE + '=' + value + '; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=' + Math.round(ttlMs / 1000);
}

function readCookie(request) {
  for (const part of (request.headers.get('Cookie') || '').split(';')) {
    const index = part.indexOf('=');
    if (index > 0 && part.slice(0, index).trim() === COOKIE) return part.slice(index + 1).trim();
  }
  return null;
}

/** Richiesta a Google con un tempo massimo; un errore porta il motivo, senza valori. */
async function call(deps, url, init, what) {
  const controller = typeof AbortController === 'function' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), ACCOUNT_LIMITS.googleTimeout) : null;
  let response;
  try {
    response = await deps.fetch(url, controller ? { ...init, signal: controller.signal } : init);
  } catch (err) {
    throw failure(what + ': Google non risponde');
  } finally {
    if (timer) clearTimeout(timer);
  }
  if (!response.ok) throw failure(what + ': stato ' + response.status);
  return response;
}

function failure(reason) {
  const err = new Error('Accesso con Google non riuscito');
  err.reason = reason;
  return err;
}

/** base64url(SHA-256(testo)): la challenge S256 di PKCE. */
async function s256(text) {
  return base64urlEncode(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))));
}

function positive(value, fallback) {
  const number = Number(value);
  return number > 0 ? number : fallback;
}
