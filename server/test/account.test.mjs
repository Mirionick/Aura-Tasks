/*
 * Test dell'accesso con Google, prova tecnica (P-002, passo 5a): il giro completo con un Google finto (chiavi RSA
 * generate qui), ogni controllo dell'ID token, state e cookie, codice di passaggio, sessioni, limiti e pulizie.
 * SQL vero (SQLite in memoria), orologio fermo, nessuna chiamata esterna.
 */
import assert from 'node:assert/strict';
import { createHash, createHmac, randomBytes, webcrypto } from 'node:crypto';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { ACCOUNT_LIMITS, GOOGLE, forgetGoogleKeys, verifyIdToken } from '../src/account.js';
import { handle, runCron } from '../src/index.js';
import { ACCOUNT_TEXTS } from '../src/text.js';
import { createD1 } from './helpers/d1.mjs';

const SCHEMA = fileURLToPath(new URL('../schema.sql', import.meta.url));
const MINUTE = 60 * 1000;
const DAY = 24 * 60 * MINUTE;
const NOW = Date.UTC(2026, 11, 10, 14, 0);
const BASE = 'https://aura.test';
const APP = 'https://mirionick.github.io';
const APP_URL = 'https://mirionick.github.io/Aura-Tasks/app-attivita/';
const CLIENT_ID = '1234567890-prova.apps.googleusercontent.com';
const CLIENT_KEY = randomBytes(18).toString('base64url'); // il segreto del client, finto e diverso a ogni giro
const ACCOUNT_KEY = randomBytes(32).toString('base64url');
const SUB = '109876543210987654321';
const GOOGLE_CODE = '4/0Acodice-di-google-finto';
const DEVICE_CODE = 'codiceDiProvaA_0123456789abcdefXYZ';

const b64url = buffer => Buffer.from(buffer).toString('base64url');
const sha256 = text => createHash('sha256').update(text).digest('hex');

function pkce() {
  const verifier = b64url(randomBytes(48));
  return { verifier, challenge: b64url(createHash('sha256').update(verifier).digest()) };
}

/* ---------- Google finto ---------- */

const { subtle } = webcrypto;
const rsa = { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' };
const KEYS = { main: await subtle.generateKey(rsa, true, ['sign', 'verify']), other: await subtle.generateKey(rsa, true, ['sign', 'verify']) };
const PUBLIC = await subtle.exportKey('jwk', KEYS.main.publicKey);

async function signJwt(claims, { kid = 'chiave-1', key = KEYS.main.privateKey, header } = {}) {
  const head = b64url(JSON.stringify(header || { alg: 'RS256', kid, typ: 'JWT' }));
  const body = b64url(JSON.stringify(claims));
  const signature = await subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(head + '.' + body));
  return head + '.' + body + '.' + b64url(signature);
}

function claimsFor(nonce, extra = {}, at = NOW) {
  return {
    iss: 'https://accounts.google.com',
    azp: CLIENT_ID,
    aud: CLIENT_ID,
    sub: SUB,
    iat: Math.floor(at / 1000) - 5,
    exp: Math.floor(at / 1000) + 3600,
    nonce,
    ...extra
  };
}

/** Google finto: token (con l'ID token firmato per il nonce dell'accesso in corso, all'ora del server) e chiavi pubbliche. */
function fakeGoogle(clock) {
  const google = {
    nonce: null,
    claims: {},          // campi in più o al posto di quelli normali
    sign: {},            // opzioni della firma (kid, chiave, intestazione)
    idToken: undefined,  // un ID token già pronto, al posto di quello firmato qui
    tokenStatus: 200,
    tokenThrows: false,
    keysMaxAge: 3600,
    hang: null,          // una funzione: Google non risponde finché il server non interrompe la richiesta
    requests: [],
    async fetch(url, init = {}) {
      const target = String(url);
      google.requests.push({ url: target, init });
      if (google.hang) {
        google.hang();
        return new Promise((resolve, reject) => {
          init.signal.addEventListener('abort', () => reject(new DOMException('interrotta', 'AbortError')));
        });
      }
      if (target === GOOGLE.keys) {
        return new Response(JSON.stringify({ keys: [{ ...PUBLIC, kid: 'chiave-1', alg: 'RS256', use: 'sig' }] }), {
          status: 200, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=' + google.keysMaxAge }
        });
      }
      if (target === GOOGLE.token) {
        if (google.tokenThrows) throw new TypeError('rete');
        if (google.tokenStatus !== 200) return new Response(JSON.stringify({ error: 'invalid_grant' }), { status: google.tokenStatus });
        const form = new URLSearchParams(init.body);
        if (form.get('code') !== GOOGLE_CODE) return new Response(JSON.stringify({ error: 'invalid_grant' }), { status: 400 });
        const idToken = google.idToken !== undefined ? google.idToken : await signJwt(claimsFor(google.nonce, google.claims, clock()), google.sign);
        return new Response(JSON.stringify({ access_token: 'ya29.finto', expires_in: 3599, id_token: idToken, token_type: 'Bearer' }), { status: 200 });
      }
      throw new Error('indirizzo inatteso: ' + target);
    },
    count: url => google.requests.filter(request => request.url === url).length
  };
  return google;
}

/* ---------- Server con il database vero ---------- */

function setup({ env: extra = {}, now = NOW } = {}) {
  forgetGoogleKeys();
  const google = fakeGoogle(() => deps.now);
  const env = {
    DB: createD1(SCHEMA),
    ALLOWED_ORIGINS: APP,
    APP_URL,
    GOOGLE_CLIENT_ID: CLIENT_ID,
    GOOGLE_CLIENT_SECRET: CLIENT_KEY,
    ACCOUNT_KEY,
    ...extra
  };
  const deps = { now, fetch: (url, init) => google.fetch(url, init) };
  async function call(method, path, { bearer, body, origin = APP, cookie, headers } = {}) {
    const h = new Headers(headers);
    if (bearer) h.set('Authorization', 'Bearer ' + bearer);
    if (origin && path.startsWith('/api/')) h.set('Origin', origin);
    if (cookie) h.set('Cookie', '__Host-aura-accesso=' + cookie);
    let payload;
    if (body !== undefined) {
      payload = typeof body === 'string' ? body : JSON.stringify(body);
      h.set('Content-Type', 'application/json');
    }
    const response = await handle(new Request(BASE + path, { method, headers: h, body: payload }), env, deps);
    const text = await response.text();
    let data = null;
    try { data = JSON.parse(text); } catch (err) { data = null; }
    return { status: response.status, headers: response.headers, text, data };
  }
  const s = { env, deps, google, call, rows: (sql, ...params) => env.DB.query(sql, ...params) };

  /** L'app comincia: 303 verso Google, con il cookie del browser. */
  s.start = async (challenge = s.app.challenge) => {
    const res = await call('GET', '/auth/google?challenge=' + challenge);
    const location = new URL(res.headers.get('Location'));
    const cookieMatch = /^__Host-aura-accesso=([^;]*)/.exec(res.headers.get('Set-Cookie') || '');
    return { res, location, state: location.searchParams.get('state'), nonce: location.searchParams.get('nonce'), cookie: cookieMatch && cookieMatch[1] };
  };
  /** Google torna al server con il codice (o con `extra`, per esempio un errore). */
  s.back = async (started, { cookie = started.cookie, code = GOOGLE_CODE, extra = {}, state = started.state } = {}) => {
    google.nonce = started.nonce;
    const query = new URLSearchParams({ state, ...(code ? { code } : {}), ...extra });
    const res = await call('GET', '/auth/google/callback?' + query, { cookie });
    const location = new URL(res.headers.get('Location'));
    const hash = new URLSearchParams(location.hash.slice(1));
    return { res, location, code: hash.get('accesso'), error: hash.get('accesso-errore') };
  };
  /** Il giro completo, fino alla sessione. */
  s.login = async () => {
    s.app = pkce();
    const back = await s.back(await s.start());
    assert.ok(back.code, 'codice di passaggio: ' + back.error);
    const res = await call('POST', '/api/account/session', { body: { code: back.code, verifier: s.app.verifier } });
    assert.equal(res.status, 201, res.text);
    return res.data.session;
  };
  s.app = pkce();
  return s;
}

/** console.warn e console.error durante `fn`, per controllare che nei log non finisca nessun valore. */
async function captureLogs(fn) {
  const lines = [];
  const saved = { warn: console.warn, error: console.error };
  console.warn = (...args) => lines.push(args.join(' '));
  console.error = (...args) => lines.push(args.join(' '));
  try {
    await fn();
  } finally {
    Object.assign(console, saved);
  }
  return lines.join('\n');
}

/* ---------- Il giro completo ---------- */

test('accesso: non configurato, l\'app lo sa e l\'avvio torna all\'app con il motivo', async () => {
  const s = setup({ env: { GOOGLE_CLIENT_ID: '', ACCOUNT_KEY: 'corta' } });
  assert.deepEqual((await s.call('GET', '/api/account/config')).data, { google: false });
  const started = await s.start();
  assert.equal(started.res.status, 303);
  assert.equal(started.location.href, APP_URL + '#accesso-errore=config');
  const res = await s.call('POST', '/api/account/session', { body: { code: 'x'.repeat(43), verifier: 'y'.repeat(43) } });
  assert.equal(res.status, 503);
  assert.equal(res.data.error, ACCOUNT_TEXTS.notConfigured);
  assert.deepEqual((await setup().call('GET', '/api/account/config')).data, { google: true });
  assert.deepEqual((await setup({ env: { ACCOUNT_KEY: 'x'.repeat(ACCOUNT_LIMITS.keyMinLength - 1) } }).call('GET', '/api/account/config')).data, { google: false },
    'una chiave degli account troppo corta vale come non configurato');
  assert.equal(s.google.requests.length, 0, 'nessuna richiesta a Google');
});

test('accesso: verso Google con PKCE S256, state, nonce e cookie del browser; niente cache né Referer', async () => {
  const s = setup();
  const started = await s.start();
  assert.equal(started.res.status, 303);
  assert.equal(started.location.origin + started.location.pathname, GOOGLE.authorize);
  const q = started.location.searchParams;
  assert.equal(q.get('client_id'), CLIENT_ID);
  assert.equal(q.get('redirect_uri'), BASE + '/auth/google/callback');
  assert.equal(q.get('response_type'), 'code');
  assert.equal(q.get('scope'), 'openid', 'solo openid: niente email né nome');
  assert.equal(q.get('code_challenge_method'), 'S256');
  assert.match(q.get('code_challenge'), /^[A-Za-z0-9_-]{43}$/);
  assert.notEqual(q.get('code_challenge'), s.app.challenge, 'la challenge verso Google è del server, non quella dell\'app');
  assert.match(started.state, /^[A-Za-z0-9_-]{43}$/);
  assert.match(started.nonce, /^[A-Za-z0-9_-]{43}$/);
  assert.notEqual(started.state, started.nonce);
  assert.equal(q.get('prompt'), 'select_account');
  const setCookie = started.res.headers.get('Set-Cookie');
  assert.match(setCookie, /^__Host-aura-accesso=[A-Za-z0-9_-]{43}; Path=\/; Secure; HttpOnly; SameSite=Lax; Max-Age=600$/);
  assert.equal(started.res.headers.get('Cache-Control'), 'no-store');
  assert.equal(started.res.headers.get('Referrer-Policy'), 'no-referrer');
  const again = await s.start();
  assert.notEqual(again.state, started.state, 'tutto nuovo a ogni tentativo');
  assert.notEqual(again.location.searchParams.get('code_challenge'), q.get('code_challenge'));
  assert.notEqual(again.cookie, started.cookie);
  const rows = s.rows('SELECT hash, kind, data FROM auth_pending');
  assert.equal(rows.length, 2);
  const text = JSON.stringify(rows);
  assert.ok(!text.includes(started.state) && !text.includes(started.cookie), 'sul server solo le impronte di state e cookie');
  assert.equal(rows[0].hash, sha256('state:' + started.state));
  for (const query of ['', '?challenge=', '?challenge=corta', '?challenge=' + s.app.challenge + 'x', '?challenge=' + 'a'.repeat(42) + '%3D']) {
    const res = await s.call('GET', '/auth/google' + query);
    assert.equal(res.status, 303);
    assert.equal(new URL(res.headers.get('Location')).hash, '#accesso-errore=scaduto', 'challenge dell\'app non valida: ' + query);
  }
  assert.equal(s.rows('SELECT COUNT(*) AS n FROM auth_pending')[0].n, 2, 'senza la challenge dell\'app non comincia nessun accesso');
});

test('accesso: il ritorno da Google scambia il codice con PKCE, verifica l\'ID token e torna all\'app con il codice di passaggio', async () => {
  const s = setup();
  const started = await s.start();
  const back = await s.back(started);
  assert.equal(back.res.status, 303);
  assert.equal(back.location.origin + back.location.pathname, APP_URL.replace(/\/$/, '/'));
  assert.match(back.code, /^[A-Za-z0-9_-]{43}$/, 'il codice di passaggio, dopo il «#»');
  assert.equal(back.location.search, '', 'niente nella parte che va al sito');
  assert.match(back.res.headers.get('Set-Cookie'), /^__Host-aura-accesso=; Path=\/; Secure; HttpOnly; SameSite=Lax; Max-Age=0$/, 'il cookie si cancella');
  assert.equal(back.res.headers.get('Referrer-Policy'), 'no-referrer');
  assert.equal(back.res.headers.get('Cache-Control'), 'no-store');
  const tokenRequest = s.google.requests.find(request => request.url === GOOGLE.token);
  const form = new URLSearchParams(tokenRequest.init.body);
  assert.equal(tokenRequest.init.method, 'POST');
  assert.equal(form.get('grant_type'), 'authorization_code');
  assert.equal(form.get('code'), GOOGLE_CODE);
  assert.equal(form.get('client_id'), CLIENT_ID);
  assert.equal(form.get('client_secret'), CLIENT_KEY);
  assert.equal(form.get('redirect_uri'), BASE + '/auth/google/callback', 'lo stesso indirizzo dell\'avvio');
  assert.equal(b64url(createHash('sha256').update(form.get('code_verifier')).digest()), started.location.searchParams.get('code_challenge'),
    'il verificatore PKCE è quello della challenge mandata a Google');
  assert.equal(s.google.count(GOOGLE.keys), 1, 'chiavi pubbliche scaricate');
  const accounts = s.rows('SELECT id, provider, created_at AS createdAt FROM accounts');
  assert.deepEqual(accounts, [{ id: createHmac('sha256', ACCOUNT_KEY).update('google:' + SUB).digest('hex'), provider: 'google', createdAt: NOW }],
    'l\'account è l\'HMAC dell\'identificativo Google');
  const pending = s.rows('SELECT kind, data FROM auth_pending');
  assert.deepEqual(pending.map(row => row.kind), ['handoff'], 'lo state è stato usato; resta solo il codice di passaggio');
  assert.ok(!pending[0].data.includes(back.code));
  assert.deepEqual(JSON.parse(pending[0].data), { account: accounts[0].id, challenge: s.app.challenge });
});

test('accesso: il codice di passaggio diventa una sessione solo con il verificatore dell\'app, una volta sola', async () => {
  const s = setup();
  const back = await s.back(await s.start());
  const res = await s.call('POST', '/api/account/session', { body: { code: back.code, verifier: s.app.verifier } });
  assert.equal(res.status, 201);
  assert.match(res.data.session, /^aura\.[A-Za-z0-9_-]{43}$/);
  assert.equal(res.data.expiresAt, NOW + ACCOUNT_LIMITS.sessionTtl);
  assert.equal(res.data.since, NOW);
  assert.equal(res.headers.get('Access-Control-Allow-Origin'), APP);
  assert.equal(res.headers.get('Cache-Control'), 'no-store');
  const again = await s.call('POST', '/api/account/session', { body: { code: back.code, verifier: s.app.verifier } });
  assert.equal(again.status, 400, 'monouso');
  assert.equal(again.data.error, ACCOUNT_TEXTS.expired);
  const status = await s.call('GET', '/api/account', { bearer: res.data.session });
  assert.equal(status.status, 200);
  assert.deepEqual(status.data, { since: NOW, expiresAt: NOW + ACCOUNT_LIMITS.sessionTtl, refreshAt: NOW + ACCOUNT_LIMITS.refreshAfter });
  const sessions = s.rows('SELECT hash, account_id AS accountId FROM account_sessions');
  assert.equal(sessions.length, 1);
  assert.equal(sessions[0].hash, sha256('session:' + res.data.session), 'sul server solo l\'impronta della sessione');
  const everything = JSON.stringify([s.rows('SELECT * FROM accounts'), s.rows('SELECT * FROM account_sessions'), s.rows('SELECT * FROM auth_pending')]);
  for (const value of [res.data.session, back.code, SUB, GOOGLE_CODE, CLIENT_KEY]) assert.ok(!everything.includes(value), 'nessun valore in chiaro sul server');
});

test('accesso: un verificatore sbagliato consuma il codice; codici scaduti, malformati o inventati non valgono', async () => {
  const s = setup();
  let back = await s.back(await s.start());
  let res = await s.call('POST', '/api/account/session', { body: { code: back.code, verifier: pkce().verifier } });
  assert.equal(res.status, 400);
  res = await s.call('POST', '/api/account/session', { body: { code: back.code, verifier: s.app.verifier } });
  assert.equal(res.status, 400, 'dopo un tentativo sbagliato il codice non vale più');
  s.app = pkce();
  back = await s.back(await s.start());
  s.deps.now = NOW + ACCOUNT_LIMITS.handoffTtl + 1;
  res = await s.call('POST', '/api/account/session', { body: { code: back.code, verifier: s.app.verifier } });
  assert.equal(res.status, 400, 'il codice di passaggio vale 2 minuti');
  s.deps.now = NOW;
  for (const body of [{}, { code: 'corto', verifier: s.app.verifier }, { code: b64url(randomBytes(32)), verifier: s.app.verifier },
    { code: b64url(randomBytes(32)), verifier: 'corto' }, 'non è JSON']) {
    res = await s.call('POST', '/api/account/session', { body });
    assert.equal(res.status, 400, JSON.stringify(body));
  }
  assert.equal(s.rows('SELECT COUNT(*) AS n FROM account_sessions')[0].n, 0);
});

test('accesso: lo state vale una volta sola, entro 10 minuti e solo nel browser che ha cominciato', async () => {
  let s = setup();
  let started = await s.start();
  assert.ok((await s.back(started)).code);
  const tokenCalls = s.google.count(GOOGLE.token);
  assert.equal((await s.back(started)).error, 'scaduto', 'lo stesso ritorno una seconda volta');
  assert.equal(s.google.count(GOOGLE.token), tokenCalls, 'e senza chiedere niente a Google');

  s = setup();
  started = await s.start();
  assert.equal((await s.back(started, { cookie: null })).error, 'scaduto', 'senza il cookie del browser');
  assert.equal((await s.back(started)).error, 'scaduto', 'lo state usato male non vale più');

  s = setup();
  started = await s.start();
  assert.equal((await s.back(started, { cookie: b64url(randomBytes(32)) })).error, 'scaduto', 'con il cookie di un altro browser');

  s = setup();
  started = await s.start();
  s.deps.now = NOW + ACCOUNT_LIMITS.pendingTtl + 1;
  assert.equal((await s.back(started)).error, 'scaduto', 'dopo 10 minuti');

  s = setup();
  started = await s.start();
  assert.equal((await s.back(started, { state: b64url(randomBytes(32)) })).error, 'scaduto', 'uno state inventato');
  assert.equal((await s.back(started, { state: 'corto' })).error, 'scaduto');
  assert.equal(s.google.count(GOOGLE.token), 0, 'Google non è mai stato chiamato');
  assert.equal(s.rows('SELECT COUNT(*) AS n FROM accounts')[0].n, 0);
});

test('accesso: annullato da Google, errori di Google e la sua rete: si torna all\'app con il motivo, nessun account', async () => {
  let s = setup();
  assert.equal((await s.back(await s.start(), { code: null, extra: { error: 'access_denied' } })).error, 'annullato');
  assert.equal((await s.back(await s.start(), { code: null, extra: { error: 'server_error' } })).error, 'google');
  assert.equal((await s.back(await s.start(), { code: null })).error, 'google', 'senza codice');
  s.google.tokenStatus = 400;
  assert.equal((await s.back(await s.start())).error, 'google', 'Google rifiuta lo scambio');
  s.google.tokenStatus = 200;
  s.google.tokenThrows = true;
  assert.equal((await s.back(await s.start())).error, 'google', 'Google non risponde');
  s.google.tokenThrows = false;
  s.google.idToken = null;
  assert.equal((await s.back(await s.start())).error, 'google', 'risposta senza ID token');
  assert.equal(s.rows('SELECT COUNT(*) AS n FROM accounts')[0].n, 0);
  s = setup();
  const logs = await captureLogs(async () => {
    await s.back(await s.start(), { code: null, extra: { error: '<script>' + SUB } });
  });
  assert.match(logs, /Google: altro/, 'un errore strano di Google si registra senza il suo testo');
  assert.ok(!logs.includes(SUB));
});

/* ---------- L'ID token ---------- */

test('Google che non risponde: dopo 8 secondi il server smette di aspettare e torna all\'app con il motivo', async t => {
  const s = setup();
  const started = await s.start();
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const asked = new Promise(resolve => { s.google.hang = resolve; });
  let done = false;
  const back = s.back(started).then(result => { done = true; return result; });
  await asked;
  t.mock.timers.tick(ACCOUNT_LIMITS.googleTimeout - 1);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(done, false, 'prima degli 8 secondi si aspetta');
  t.mock.timers.tick(1);
  assert.equal((await back).error, 'google');
  assert.equal(s.rows('SELECT COUNT(*) AS n FROM accounts')[0].n, 0);
});

test('ID token: firma, chiave, algoritmo e formato', async () => {
  const s = setup();
  const env = s.env;
  const ok = await signJwt(claimsFor('n'));
  assert.deepEqual(await verifyIdToken(ok, env, s.deps, 'n'), { sub: SUB });
  const bad = [
    ['firma di un\'altra chiave', await signJwt(claimsFor('n'), { key: KEYS.other.privateKey }), /firma/],
    ['firma rovinata', ok.slice(0, -4) + (ok.endsWith('AAAA') ? 'BBBB' : 'AAAA'), /firma|formato/],
    ['kid sconosciuto', await signJwt(claimsFor('n'), { kid: 'altra' }), /chiave sconosciuta/],
    ['alg none', b64url(JSON.stringify({ alg: 'none', kid: 'chiave-1' })) + '.' + b64url(JSON.stringify(claimsFor('n'))) + '.', /algoritmo/],
    ['alg HS256', await signJwt(claimsFor('n'), { header: { alg: 'HS256', kid: 'chiave-1' } }), /algoritmo/],
    ['senza kid', await signJwt(claimsFor('n'), { header: { alg: 'RS256' } }), /algoritmo/],
    ['due parti', ok.split('.').slice(0, 2).join('.'), /formato/],
    ['non JSON', 'abc.def.ghi', /formato/]
  ];
  for (const [what, token, reason] of bad) {
    await assert.rejects(() => verifyIdToken(token, env, s.deps, 'n'), err => reason.test(err.reason), what);
  }
});

test('ID token: iss, aud, azp, exp, iat, sub e nonce', async () => {
  const s = setup();
  const now = Math.floor(NOW / 1000);
  const skew = ACCOUNT_LIMITS.clockSkew / 1000;
  const check = async (extra, nonce = 'n') => verifyIdToken(await signJwt(claimsFor('n', extra)), s.env, s.deps, nonce);
  assert.deepEqual(await check({ iss: 'accounts.google.com' }), { sub: SUB }, 'iss anche senza https://');
  assert.deepEqual(await check({ aud: ['altro-client', CLIENT_ID] }), { sub: SUB }, 'più destinatari, con azp il nostro');
  assert.deepEqual(await check({ azp: undefined }), { sub: SUB }, 'azp facoltativo con un solo destinatario');
  assert.deepEqual(await check({ iat: now - 3600, exp: now - skew + 5 }), { sub: SUB }, 'scaduto da poco: dentro la tolleranza');
  const bad = [
    [{ iss: 'https://evil.example' }, /iss/],
    [{ iss: undefined }, /iss/],
    [{ aud: 'altro-client' }, /aud/],
    [{ aud: ['altro-client', CLIENT_ID], azp: undefined }, /azp/],
    [{ azp: 'altro-client' }, /azp/],
    [{ exp: now - skew - 5 }, /scaduto/],
    [{ exp: String(now + 3600) }, /scaduto/],
    [{ iat: now + skew + 5 }, /iat/],
    [{ iat: now + 3600, exp: now + 3600 }, /iat/],
    [{ sub: '' }, /sub/],
    [{ sub: 42 }, /sub/],
    [{ sub: 'x'.repeat(256) }, /sub/],
    [{ nonce: undefined }, /nonce/],
    [{ nonce: 'altro' }, /nonce/]
  ];
  for (const [extra, reason] of bad) {
    await assert.rejects(() => check(extra), err => reason.test(err.reason), JSON.stringify(extra));
  }
});

test('ID token: dal giro completo, un token non valido non crea niente; le chiavi di Google si tengono e si riscaricano', async () => {
  const s = setup();
  s.google.claims = { aud: 'altro-client' };
  assert.equal((await s.back(await s.start())).error, 'google');
  s.google.claims = { nonce: 'di un altro accesso' };
  assert.equal((await s.back(await s.start())).error, 'google', 'il nonce dell\'ID token deve essere quello di questo accesso');
  s.google.claims = {};
  s.google.sign = { key: KEYS.other.privateKey };
  assert.equal((await s.back(await s.start())).error, 'google');
  assert.equal(s.rows('SELECT COUNT(*) AS n FROM accounts')[0].n, 0);
  s.google.sign = {};
  const before = s.google.count(GOOGLE.keys);
  assert.ok((await s.back(await s.start())).code);
  assert.ok((await s.back(await s.start())).code);
  assert.equal(s.google.count(GOOGLE.keys), before, 'chiavi tenute finché valgono (Cache-Control)');
  s.deps.now = NOW + 3600 * 1000 + 1;
  assert.ok((await s.back(await s.start())).code);
  assert.equal(s.google.count(GOOGLE.keys), before + 1, 'elenco scaduto: si riscarica');
  s.google.sign = { kid: 'nuova' };
  assert.equal((await s.back(await s.start())).error, 'google');
  assert.equal(s.google.count(GOOGLE.keys), before + 2, 'una chiave sconosciuta fa riscaricare l\'elenco, una volta');
});

/* ---------- Sessioni e account ---------- */

test('sessioni: lo stesso account Google ritrova lo stesso account di Aura; un altro no', async () => {
  const s = setup();
  const first = await s.login();
  const second = await s.login();
  assert.notEqual(first, second);
  assert.equal(s.rows('SELECT COUNT(*) AS n FROM accounts')[0].n, 1);
  assert.equal(s.rows('SELECT COUNT(*) AS n FROM account_sessions')[0].n, 2);
  s.google.claims = { sub: '200000000000000000001' };
  await s.login();
  assert.equal(s.rows('SELECT COUNT(*) AS n FROM accounts')[0].n, 2);
});

test('sessioni: rinnovo, «Esci» e un massimo per account; sessione scaduta', async () => {
  const s = setup();
  const token = await s.login();
  s.deps.now = NOW + ACCOUNT_LIMITS.refreshAfter + 1;
  const refreshed = await s.call('POST', '/api/account/refresh', { bearer: token });
  assert.equal(refreshed.status, 200);
  assert.match(refreshed.data.session, /^aura\.[A-Za-z0-9_-]{43}$/);
  assert.equal(refreshed.data.expiresAt, s.deps.now + ACCOUNT_LIMITS.sessionTtl);
  assert.equal((await s.call('GET', '/api/account', { bearer: token })).status, 401, 'il token di prima non vale più');
  const fresh = refreshed.data.session;
  assert.equal((await s.call('GET', '/api/account', { bearer: fresh })).status, 200);
  const other = await s.login();
  const out = await s.call('DELETE', '/api/account/session', { bearer: fresh });
  assert.deepEqual(out.data, { ok: true });
  assert.equal((await s.call('GET', '/api/account', { bearer: fresh })).status, 401, '«Esci»: questa sessione non vale più');
  assert.equal((await s.call('GET', '/api/account', { bearer: other })).status, 200, 'le altre sì');
  for (let i = 0; i < ACCOUNT_LIMITS.sessionsPerAccount; i++) await s.login();
  assert.equal(s.rows('SELECT COUNT(*) AS n FROM account_sessions')[0].n, ACCOUNT_LIMITS.sessionsPerAccount);
  assert.equal((await s.call('GET', '/api/account', { bearer: other })).status, 401, 'oltre il massimo si chiude la più vecchia');
  const last = await s.login();
  s.deps.now += ACCOUNT_LIMITS.sessionTtl + 1;
  const expired = await s.call('GET', '/api/account', { bearer: last });
  assert.equal(expired.status, 401);
  assert.equal(expired.data.error, ACCOUNT_TEXTS.signedOut);
});

test('sessioni: la sessione dell\'account e il codice del dispositivo non si scambiano', async () => {
  const s = setup();
  const token = await s.login();
  assert.equal((await s.call('POST', '/api/devices', { bearer: DEVICE_CODE })).status, 201);
  assert.equal((await s.call('GET', '/api/account', { bearer: DEVICE_CODE })).status, 401, 'il codice del dispositivo non apre l\'account');
  assert.equal((await s.call('GET', '/api/inbox', { bearer: token })).status, 401, 'la sessione non apre la casella del dispositivo');
  assert.equal((await s.call('POST', '/api/devices', { bearer: token })).status, 401, 'né registra un dispositivo');
  assert.equal((await s.call('GET', '/api/account')).status, 401);
  assert.equal((await s.call('GET', '/api/account', { bearer: 'aura.' + b64url(randomBytes(32)) })).status, 401);
  assert.equal((await s.call('GET', '/api/account', { bearer: token, origin: 'https://evil.example' })).status, 403, 'solo dall\'app');
});

test('account: «Elimina l\'account dal server» toglie tutte le sessioni; resta un segno anonimo per un giorno', async () => {
  const s = setup();
  const one = await s.login();
  const two = await s.login();
  const res = await s.call('DELETE', '/api/account', { bearer: one });
  assert.deepEqual(res.data, { ok: true });
  assert.equal((await s.call('GET', '/api/account', { bearer: two })).status, 401);
  assert.equal(s.rows('SELECT COUNT(*) AS n FROM account_sessions')[0].n, 0);
  const rows = s.rows('SELECT id, provider, created_at AS createdAt FROM accounts');
  assert.equal(rows.length, 1);
  assert.match(rows[0].id, /^segno:/);
  assert.equal(rows[0].provider, 'segno');
  assert.equal(rows[0].createdAt, NOW, 'conserva solo la data, per il limite del giorno');
  await s.login();
  assert.equal(s.rows("SELECT COUNT(*) AS n FROM accounts WHERE provider = 'google'")[0].n, 1, 'accedendo di nuovo, un account nuovo');
});

/* ---------- Limiti e pulizie ---------- */

test('limiti: nuovi account al giorno e in tutto; accessi in corso; troppe richieste', async () => {
  let s = setup({ env: { MAX_NEW_ACCOUNTS_PER_DAY: '1' } });
  await s.login();
  s.google.claims = { sub: '200000000000000000002' };
  s.app = pkce();
  assert.equal((await s.back(await s.start())).error, 'pieno', 'il secondo account nuovo del giorno');
  s.google.claims = {};
  await s.login();
  assert.ok(true, 'chi ha già l\'account entra lo stesso');
  s.deps.now = NOW + DAY + 1;
  s.google.claims = { sub: '200000000000000000002', iat: Math.floor(s.deps.now / 1000), exp: Math.floor(s.deps.now / 1000) + 3600 };
  await s.login();
  assert.equal(s.rows('SELECT COUNT(*) AS n FROM accounts')[0].n, 2, 'il giorno dopo sì');

  s = setup({ env: { MAX_ACCOUNTS: '1' } });
  await s.login();
  s.google.claims = { sub: '200000000000000000003' };
  assert.equal((await s.back(await s.start())).error, 'pieno', 'in tutto');

  s = setup();
  for (let i = 0; i < ACCOUNT_LIMITS.pendingMax; i++) {
    s.env.DB.prepare("INSERT INTO auth_pending (hash, kind, data, expires_at) VALUES (?, 'state', '{}', ?)").bind('h' + i, NOW + MINUTE).runNow();
  }
  assert.equal((await s.start()).location.hash, '#accesso-errore=troppi');

  const denied = { limit: async () => ({ success: false }) };
  s = setup({ env: { RATE_LIMIT_STRICT: denied } });
  const started = await s.start();
  assert.equal(started.res.status, 303);
  assert.equal(started.location.href, APP_URL + '#accesso-errore=troppi', 'una navigazione torna all\'app, non resta su un JSON');
  const res = await s.call('POST', '/api/account/session', { body: { code: b64url(randomBytes(32)), verifier: s.app.verifier } });
  assert.equal(res.status, 429);
});

test('pulizia oraria: accessi e codici scaduti, sessioni scadute, segni vecchi e account abbandonati', async () => {
  const s = setup();
  const keep = await s.login();
  await s.start(); // un accesso lasciato a metà
  s.google.claims = { sub: '300000000000000000001' };
  const gone = await s.login();
  await s.call('DELETE', '/api/account', { bearer: gone });
  s.env.DB.prepare("INSERT INTO accounts (id, provider, created_at, seen_at) VALUES ('vecchio', 'google', ?, ?)").bind(NOW - 400 * DAY, NOW - 400 * DAY).runNow();
  s.env.DB.prepare('INSERT INTO account_sessions (hash, account_id, created_at, expires_at, used_at) VALUES (?, ?, ?, ?, ?)')
    .bind('scaduta', 'vecchio', NOW - 100 * DAY, NOW - 10 * DAY, NOW - 100 * DAY).runNow();
  const at = Date.UTC(2026, 11, 11, 15, 0); // un'ora piena, più di un giorno dopo
  await runCron(s.env, { now: at, fetch: s.deps.fetch });
  assert.equal(s.rows('SELECT COUNT(*) AS n FROM auth_pending')[0].n, 0);
  assert.deepEqual(s.rows('SELECT id FROM accounts').map(row => row.id).sort(), [createHmac('sha256', ACCOUNT_KEY).update('google:' + SUB).digest('hex')]);
  assert.equal(s.rows("SELECT COUNT(*) AS n FROM account_sessions WHERE hash = 'scaduta'")[0].n, 0);
  s.deps.now = at;
  assert.equal((await s.call('GET', '/api/account', { bearer: keep })).status, 200, 'la sessione buona resta');
});

test('log: nei motivi dei rifiuti non finisce nessun valore', async () => {
  const s = setup();
  const values = [];
  const logs = await captureLogs(async () => {
    const started = await s.start();
    values.push(started.state, started.cookie, started.nonce);
    await s.back(started, { cookie: b64url(randomBytes(32)) });
    s.google.claims = { aud: 'altro-client' };
    const second = await s.start();
    values.push(second.state, second.cookie);
    await s.back(second);
    s.google.claims = {};
    const back = await s.back(await s.start());
    values.push(back.code);
    await s.call('POST', '/api/account/session', { body: { code: back.code, verifier: pkce().verifier } });
  });
  assert.match(logs, /cookie del browser/);
  assert.match(logs, /ID token: aud/);
  assert.match(logs, /verificatore/);
  for (const value of [...values, SUB, GOOGLE_CODE, CLIENT_KEY, CLIENT_ID, ACCOUNT_KEY]) assert.ok(!logs.includes(value), 'nessun valore nei log');
});

test('errore inatteso durante il ritorno da Google: si torna all\'app, non si resta su un errore del server', async () => {
  const s = setup();
  const started = await s.start();
  const prepare = s.env.DB.prepare;
  s.env.DB.prepare = sql => {
    if (sql.startsWith('DELETE FROM auth_pending WHERE hash')) throw new Error('database non disponibile');
    return prepare(sql);
  };
  const logs = await captureLogs(async () => {
    const back = await s.back(started);
    assert.equal(back.error, 'google');
  });
  assert.match(logs, /Errore interno/);
});
