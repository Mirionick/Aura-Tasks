/*
 * Test dell'API e del Cron, con l'SQL vero (SQLite in memoria) e un servizio push finto.
 * Adesso fisso: giovedì 29/10/2026 alle 9:00 in Italia.
 */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { LIMITS, clientKey, handle, runCron } from '../src/index.js';
import { reminderBody } from '../src/text.js';
import { createD1 } from './helpers/d1.mjs';
import { createSubscription, createVapidKeys, decryptPayload } from './helpers/push.mjs';

const SCHEMA = fileURLToPath(new URL('../schema.sql', import.meta.url));
const MINUTE = 60 * 1000;
const DAY = 24 * 60 * MINUTE;
const NOW = Date.UTC(2026, 9, 29, 8, 0);
const APP = 'https://mirionick.github.io';
const CODE_A = 'codiceDiProvaA_0123456789abcdefXYZ';
const CODE_B = 'codiceDiProvaB_0123456789abcdefXYZ';
const APPLE = 'https://web.push.apple.com/QGuQyavXutnMHp-prova';
const GOOGLE = 'https://fcm.googleapis.com/fcm/send/prova';

const vapidKeys = await createVapidKeys();

/** Server nuovo, con database vuoto, orologio fermo e servizio push finto che registra gli invii. */
function setup() {
  const pushes = [];
  let answer = () => 201;
  const env = {
    DB: createD1(SCHEMA),
    ALLOWED_ORIGINS: APP,
    VAPID_SUBJECT: 'https://example.test/app/',
    VAPID_PUBLIC_KEY: vapidKeys.publicKey,
    VAPID_PRIVATE_KEY: vapidKeys.privateKey
  };
  const deps = {
    now: NOW,
    fetch: async (url, init) => {
      pushes.push({ url, init });
      const status = answer(url);
      if (status === 'rete') throw new TypeError('fetch failed');
      return new Response(status === 201 ? '' : '{"reason":"Prova"}', { status });
    }
  };
  async function call(method, path, { code, body, type, origin, headers } = {}) {
    const h = new Headers(headers);
    if (code) h.set('Authorization', 'Bearer ' + code);
    if (origin) h.set('Origin', origin);
    let payload = body;
    if (body !== undefined && typeof body === 'object' && !(body instanceof FormData) && !(body instanceof URLSearchParams)) {
      payload = JSON.stringify(body);
      h.set('Content-Type', 'application/json');
    }
    if (type) h.set('Content-Type', type);
    const response = await handle(new Request('https://aura.test' + path, { method, headers: h, body: payload }), env, deps);
    const text = await response.text();
    let data = null;
    try { data = JSON.parse(text); } catch (err) { data = null; }
    return { status: response.status, headers: response.headers, text, data };
  }
  return {
    env, deps, pushes, call,
    answer: fn => { answer = fn; },
    tick: () => runCron(env, deps),
    rows: (sql, ...params) => env.DB.query(sql, ...params)
  };
}

/** Dispositivo registrato, con sottoscrizione e (facoltativi) promemoria. */
async function device(s, code, { endpoint = APPLE, reminders } = {}) {
  assert.equal((await s.call('POST', '/api/devices', { code })).status, 201);
  const subscription = await createSubscription(endpoint);
  assert.equal((await s.call('PUT', '/api/push/subscription', { code, body: { endpoint, keys: subscription.keys } })).status, 200);
  if (reminders) assert.equal((await s.call('PUT', '/api/reminders', { code, body: { reminders } })).status, 200);
  return subscription;
}

/** Promemoria per un'attività tra `minutesFromNow` minuti (da `base`); l'ora è quella italiana (UTC+1 dopo il cambio dell'ora). */
function reminder(id, minutesFromNow, { lead = 10, title = 'Dentista', base = NOW } = {}) {
  const at = base + minutesFromNow * MINUTE;
  const local = new Date(at + 60 * MINUTE); // ora italiana (UTC+1) letta in UTC
  const time = String(local.getUTCHours()).padStart(2, '0') + ':' + String(local.getUTCMinutes()).padStart(2, '0');
  return { id, at, fireAt: at - lead * MINUTE, title, time };
}

/* ---------- Base, CORS, indirizzi ---------- */

test('salute e chiave pubblica; senza chiavi nei secrets: 503', async () => {
  const s = setup();
  assert.deepEqual((await s.call('GET', '/api/health')).data, { ok: true });
  assert.deepEqual((await s.call('GET', '/api/push/key')).data, { publicKey: vapidKeys.publicKey });
  delete s.env.VAPID_PRIVATE_KEY;
  const missing = await s.call('GET', '/api/push/key');
  assert.equal(missing.status, 503);
  assert.match(missing.data.error, /chiavi/);
});

test('CORS: l\'app è ammessa, gli altri siti no, Siri e curl (senza Origin) sì', async () => {
  const s = setup();
  const preflight = await s.call('OPTIONS', '/api/inbox', { origin: APP });
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get('Access-Control-Allow-Origin'), APP);
  assert.match(preflight.headers.get('Access-Control-Allow-Headers'), /Authorization/);
  const fromApp = await s.call('GET', '/api/health', { origin: APP });
  assert.equal(fromApp.headers.get('Access-Control-Allow-Origin'), APP);
  assert.match(fromApp.headers.get('Vary'), /Origin/);
  assert.equal((await s.call('GET', '/api/health', { origin: 'https://sito-qualsiasi.example' })).status, 403);
  assert.equal((await s.call('GET', '/api/health', { origin: 'null' })).status, 403);
  const noOrigin = await s.call('GET', '/api/health');
  assert.equal(noOrigin.status, 200);
  assert.equal(noOrigin.headers.get('Access-Control-Allow-Origin'), null);
});

test('indirizzo sconosciuto 404, metodo sbagliato 405, risposte mai in cache', async () => {
  const s = setup();
  assert.equal((await s.call('GET', '/api/niente')).status, 404);
  assert.equal((await s.call('DELETE', '/api/health')).status, 405);
  assert.equal((await s.call('GET', '/api/health')).headers.get('Cache-Control'), 'no-store');
});

/* ---------- Dispositivi e codice ---------- */

test('senza codice, con un codice malformato o sconosciuto: 401', async () => {
  const s = setup();
  assert.equal((await s.call('POST', '/api/devices')).status, 401);
  assert.equal((await s.call('POST', '/api/devices', { code: 'corto' })).status, 401);
  assert.equal((await s.call('GET', '/api/inbox', { code: CODE_A })).status, 401, 'codice mai registrato');
  assert.equal((await s.call('PUT', '/api/reminders', { code: CODE_A, body: { reminders: [] } })).status, 401);
  assert.equal((await s.call('GET', '/api/inbox', { headers: { Authorization: 'Basic ' + CODE_A } })).status, 401);
});

test('registrazione: 201 la prima volta, 200 dopo; il server salva solo l\'impronta del codice', async () => {
  const s = setup();
  assert.deepEqual((await s.call('POST', '/api/devices', { code: CODE_A })).data, { ok: true, created: true });
  const again = await s.call('POST', '/api/devices', { code: CODE_A });
  assert.equal(again.status, 200);
  assert.equal(again.data.created, false);
  const ids = s.rows('SELECT id FROM devices').map(row => row.id);
  assert.deepEqual(ids, [createHash('sha256').update(CODE_A).digest('hex')]);
  assert.ok(!JSON.stringify(s.rows('SELECT * FROM devices')).includes(CODE_A), 'il codice non è nel database');
});

test('numero massimo di dispositivi: 503', async () => {
  const s = setup();
  s.env.MAX_DEVICES = '1';
  assert.equal((await s.call('POST', '/api/devices', { code: CODE_A })).status, 201);
  assert.equal((await s.call('POST', '/api/devices', { code: CODE_B })).status, 503);
  assert.equal((await s.call('POST', '/api/devices', { code: CODE_A })).status, 200, 'chi c\'è già resta');
});

test('"Scollega": il dispositivo sparisce con casella, sottoscrizione e promemoria', async () => {
  const s = setup();
  await device(s, CODE_A, { reminders: [reminder('t1', 60)] });
  await device(s, CODE_B, { reminders: [reminder('t2', 60)] });
  await s.call('POST', '/api/inbox', { code: CODE_A, body: 'dentista domani', type: 'text/plain' });
  assert.equal((await s.call('DELETE', '/api/devices', { code: CODE_A })).status, 200);
  assert.equal((await s.call('POST', '/api/inbox', { code: CODE_A, body: 'ancora', type: 'text/plain' })).status, 401);
  assert.equal(s.rows("SELECT * FROM devices WHERE id NOT LIKE 'segno:%'").length, 1, 'resta solo B');
  assert.equal(s.rows("SELECT * FROM devices WHERE id LIKE 'segno:%'").length, 1, 'più un segno anonimo per 24 ore');
  assert.equal(s.rows('SELECT * FROM inbox').length, 0);
  assert.deepEqual(s.rows('SELECT task_id FROM reminders').map(row => row.task_id), ['t2'], 'l\'altro dispositivo non è toccato');
  assert.equal(s.rows('SELECT * FROM subscriptions').length, 1);
});

/* ---------- Casella del Comando Rapido ---------- */

test('Siri scrive una frase come JSON, modulo o testo: risposta in testo semplice', async () => {
  const s = setup();
  await s.call('POST', '/api/devices', { code: CODE_A });
  const asJson = await s.call('POST', '/api/inbox', { code: CODE_A, body: { text: 'domani alle 10 dentista' } });
  assert.equal(asJson.status, 201);
  assert.equal(asJson.text, 'Aggiunto ad Aura: domani alle 10 dentista');
  assert.match(asJson.headers.get('Content-Type'), /^text\/plain/);
  const asForm = await s.call('POST', '/api/inbox', { code: CODE_A, body: new URLSearchParams({ text: 'chiamare Marco' }) });
  assert.equal(asForm.status, 201);
  const form = new FormData();
  form.append('text', 'pagare la bolletta');
  assert.equal((await s.call('POST', '/api/inbox', { code: CODE_A, body: form })).status, 201);
  assert.equal((await s.call('POST', '/api/inbox', { code: CODE_A, body: 'comprare il pane', type: 'text/plain' })).status, 201);
  assert.equal((await s.call('POST', '/api/inbox', { code: CODE_A, body: { testo: 'campo con un altro nome' } })).status, 201);
  const items = (await s.call('GET', '/api/inbox', { code: CODE_A })).data.items;
  assert.deepEqual(items.map(item => item.text), ['domani alle 10 dentista', 'chiamare Marco', 'pagare la bolletta', 'comprare il pane', 'campo con un altro nome']);
  assert.ok(items.every(item => /^[\w-]{16}$/.test(item.id) && item.createdAt === NOW));
});

test('Siri: senza codice valido, frase vuota, troppo lunga o JSON rotto → errore leggibile', async () => {
  const s = setup();
  const noCode = await s.call('POST', '/api/inbox', { body: { text: 'ciao' } });
  assert.equal(noCode.status, 401);
  assert.match(noCode.text, /^Codice mancante o non valido/);
  assert.equal((await s.call('POST', '/api/inbox', { code: CODE_A, body: { text: 'ciao' } })).status, 401, 'codice non registrato');
  await s.call('POST', '/api/devices', { code: CODE_A });
  assert.equal((await s.call('POST', '/api/inbox', { code: CODE_A, body: { text: '   ' } })).text, 'Non ho ricevuto nessuna frase.');
  assert.equal((await s.call('POST', '/api/inbox', { code: CODE_A, body: { text: 'x'.repeat(501) } })).status, 400);
  assert.equal((await s.call('POST', '/api/inbox', { code: CODE_A, body: { text: 'x'.repeat(500) } })).status, 201);
  assert.equal((await s.call('POST', '/api/inbox', { code: CODE_A, body: '{rotto', type: 'application/json' })).status, 400);
  assert.equal((await s.call('POST', '/api/inbox', { code: CODE_A, body: 'y'.repeat(LIMITS.smallBody + 1), type: 'text/plain' })).status, 413);
});

test('Siri: spazi e a capo compressi, caratteri di controllo tolti, accenti conservati', async () => {
  const s = setup();
  await s.call('POST', '/api/devices', { code: CODE_A });
  await s.call('POST', '/api/inbox', { code: CODE_A, body: { text: '  venerdì\n alle 3\t\u0007 parrucchiere  ' } });
  assert.equal((await s.call('GET', '/api/inbox', { code: CODE_A })).data.items[0].text, 'venerdì alle 3 parrucchiere');
});

test('casella piena dopo 30 frasi: 429', async () => {
  const s = setup();
  await s.call('POST', '/api/devices', { code: CODE_A });
  for (let i = 0; i < LIMITS.inboxItems; i++) {
    assert.equal((await s.call('POST', '/api/inbox', { code: CODE_A, body: { text: 'frase ' + i } })).status, 201);
  }
  const full = await s.call('POST', '/api/inbox', { code: CODE_A, body: { text: 'una di troppo' } });
  assert.equal(full.status, 429);
  assert.match(full.text, /piena/);
});

test('ritiro e conferma: ogni dispositivo vede e cancella solo le sue frasi', async () => {
  const s = setup();
  await s.call('POST', '/api/devices', { code: CODE_A });
  await s.call('POST', '/api/devices', { code: CODE_B });
  await s.call('POST', '/api/inbox', { code: CODE_A, body: { text: 'di A' } });
  s.deps.now = NOW + 1000;
  await s.call('POST', '/api/inbox', { code: CODE_A, body: { text: 'ancora di A' } });
  await s.call('POST', '/api/inbox', { code: CODE_B, body: { text: 'di B' } });
  const itemsA = (await s.call('GET', '/api/inbox', { code: CODE_A })).data.items;
  const itemsB = (await s.call('GET', '/api/inbox', { code: CODE_B })).data.items;
  assert.deepEqual(itemsA.map(item => item.text), ['di A', 'ancora di A']);
  assert.deepEqual(itemsB.map(item => item.text), ['di B']);
  // B prova a cancellare le frasi di A: non succede nulla.
  assert.equal((await s.call('POST', '/api/inbox/ack', { code: CODE_B, body: { ids: itemsA.map(item => item.id) } })).data.deleted, 0);
  const ack = await s.call('POST', '/api/inbox/ack', { code: CODE_A, body: { ids: [itemsA[0].id, 'id-inesistente'] } });
  assert.deepEqual(ack.data, { ok: true, deleted: 1 });
  assert.deepEqual((await s.call('GET', '/api/inbox', { code: CODE_A })).data.items.map(item => item.text), ['ancora di A']);
  assert.equal((await s.call('POST', '/api/inbox/ack', { code: CODE_A, body: { ids: 'no' } })).status, 400);
});

/* ---------- Sottoscrizione e promemoria ---------- */

test('sottoscrizione: solo https verso servizi push noti, con chiavi valide', async () => {
  const s = setup();
  await s.call('POST', '/api/devices', { code: CODE_A });
  const { keys } = await createSubscription(APPLE);
  const put = endpoint => s.call('PUT', '/api/push/subscription', { code: CODE_A, body: { endpoint, keys } });
  assert.equal((await put('http://web.push.apple.com/abc')).status, 400, 'http');
  assert.equal((await put('https://sito-qualsiasi.example/push')).status, 400, 'host sconosciuto');
  assert.equal((await put('https://push.apple.com.example/push')).status, 400, 'finto sottodominio');
  assert.equal((await put('http://localhost:9999/push')).status, 400, 'localhost solo nelle prove');
  assert.equal((await put(GOOGLE)).status, 200);
  assert.equal((await put('https://updates.push.services.mozilla.com/wpush/v2/abc')).status, 200);
  assert.equal((await put('https://wns2-db5p.notify.windows.com/w/?token=abc')).status, 200);
  assert.equal((await put(APPLE)).status, 200);
  assert.deepEqual(s.rows('SELECT endpoint FROM subscriptions').map(row => row.endpoint), [APPLE], 'una sola, l\'ultima');
  const badKeys = await s.call('PUT', '/api/push/subscription', { code: CODE_A, body: { endpoint: APPLE, keys: { p256dh: keys.p256dh.slice(0, 40), auth: keys.auth } } });
  assert.equal(badKeys.status, 400);
  assert.equal((await s.call('PUT', '/api/push/subscription', { code: CODE_A, body: { endpoint: APPLE, keys: { p256dh: keys.p256dh, auth: 'AAAA' } } })).status, 400);
  s.env.PUSH_TEST_ORIGIN = 'http://localhost:9999';
  assert.equal((await put('http://localhost:9999/push')).status, 200, 'con la variabile di prova');
});

test('promemoria: l\'elenco sostituisce il precedente, con controlli sui dati', async () => {
  const s = setup();
  await s.call('POST', '/api/devices', { code: CODE_A });
  const put = reminders => s.call('PUT', '/api/reminders', { code: CODE_A, body: { reminders } });
  assert.deepEqual((await put([reminder('t1', 60), reminder('t2', 120), reminder('t1', 90)])).data, { ok: true, count: 2 });
  assert.deepEqual((await put([reminder('t3', 30)])).data.count, 1);
  assert.deepEqual(s.rows('SELECT task_id, title, time, attempts FROM reminders'), [{ task_id: 't3', title: 'Dentista', time: '09:30', attempts: 0 }]);
  const valid = reminder('t4', 60);
  assert.equal((await put([{ ...valid, time: '25:00' }])).status, 400);
  assert.equal((await put([{ ...valid, fireAt: valid.at + 1 }])).status, 400, 'avviso dopo l\'attività');
  assert.equal((await put([{ ...valid, id: 'con spazi' }])).status, 400);
  assert.equal((await put([{ ...valid, title: '  ' }])).status, 400);
  assert.equal((await put([{ ...valid, at: String(valid.at) }])).status, 400);
  assert.equal((await put(Array.from({ length: LIMITS.reminders + 1 }, (_, i) => reminder('t' + i, 60)))).status, 400);
  assert.equal((await put([{ ...valid, title: 'x'.repeat(300) }])).status, 200);
  assert.equal(s.rows('SELECT title FROM reminders')[0].title.length, LIMITS.titleLength, 'titolo accorciato');
  assert.deepEqual((await put([])).data.count, 0);
  assert.equal(s.rows('SELECT * FROM reminders').length, 0);
});

test('promemoria spenti: via la sottoscrizione e i promemoria', async () => {
  const s = setup();
  await device(s, CODE_A, { reminders: [reminder('t1', 60)] });
  assert.equal((await s.call('DELETE', '/api/push/subscription', { code: CODE_A })).status, 200);
  assert.equal(s.rows('SELECT * FROM subscriptions').length, 0);
  assert.equal(s.rows('SELECT * FROM reminders').length, 0);
});

/* ---------- Cron ---------- */

const unsent = s => s.rows('SELECT task_id FROM reminders WHERE sent_at IS NULL ORDER BY task_id').map(row => row.task_id);

test('Cron: invia solo i promemoria arrivati all\'ora, cifrati, e li segna come inviati', async () => {
  const s = setup();
  const subscription = await device(s, CODE_A, { reminders: [reminder('t1', 10), reminder('t2', 11), reminder('t3', 60)] });
  await s.tick();
  assert.equal(s.pushes.length, 1, 'solo t1 (avviso alle 9:00)');
  const { url, init } = s.pushes[0];
  assert.equal(url, APPLE);
  assert.equal(init.method, 'POST');
  assert.equal(init.headers['Content-Encoding'], 'aes128gcm');
  assert.equal(init.headers.Urgency, 'high');
  assert.ok(Number(init.headers.TTL) >= 60 && Number(init.headers.TTL) <= 3600);
  assert.match(init.headers.Authorization, /^vapid t=[\w-]+\.[\w-]+\.[\w-]+, k=[\w-]+$/);
  assert.ok(init.headers.Authorization.endsWith('k=' + vapidKeys.publicKey));
  const message = JSON.parse(await decryptPayload(init.body, subscription));
  assert.deepEqual(message, { title: 'Dentista', body: 'Tra 10 minuti, alle 09:10', tag: 'aura-t1', url: './?task=t1' });
  assert.deepEqual(unsent(s), ['t2', 't3']);
  assert.deepEqual(s.rows("SELECT sent_at FROM reminders WHERE task_id = 't1'"), [{ sent_at: NOW }]);

  s.deps.now = NOW + MINUTE;
  await s.tick();
  assert.equal(s.pushes.length, 2);
  assert.equal(JSON.parse(await decryptPayload(s.pushes[1].init.body, subscription)).body, 'Tra 10 minuti, alle 09:11');
});

test('Cron: dentro l\'anticipo (avviso già passato) si avvisa subito; troppo tardi si scarta', async () => {
  const s = setup();
  // Attività alle 9:05 con 10 minuti di anticipo, sincronizzata alle 9:00: avviso subito.
  // Attività alle 8:40: passati più di 15 minuti dall'ora, non si avvisa più.
  const subscription = await device(s, CODE_A, { reminders: [reminder('subito', 5), reminder('tardi', -20)] });
  await s.tick();
  assert.equal(s.pushes.length, 1);
  assert.equal(JSON.parse(await decryptPayload(s.pushes[0].init.body, subscription)).body, 'Tra 5 minuti, alle 09:05');
  assert.deepEqual(s.rows('SELECT task_id, sent_at FROM reminders'), [{ task_id: 'subito', sent_at: NOW }], '"tardi" cancellato');
});

test('Cron: con il telefono spento un avviso di più di un\'ora prima aspetta fino all\'attività, gli altri al massimo un\'ora', async () => {
  // Minuti che mancano all'attività quando il messaggio parte → secondi che il servizio push lo conserva
  const cases = [[1440, (1440 + 15) * 60], [780, (780 + 15) * 60], [61, 76 * 60], [60, 3600], [50, 3600], [45, 3600], [30, 45 * 60], [10, 25 * 60], [0, 15 * 60]];
  for (const [minutes, seconds] of cases) {
    const s = setup();
    const subscription = await device(s, CODE_A, { reminders: [reminder('volo--g20261030', minutes, { lead: minutes })] });
    await s.tick();
    assert.equal(s.pushes[0].init.headers.TTL, String(seconds), minutes + ' minuti prima');
    // Quelli che aspettano di più non dicono quanto manca: la riga resta giusta quando il telefono si riaccende
    const { body } = JSON.parse(await decryptPayload(s.pushes[0].init.body, subscription));
    assert.equal(/^Alle [0-9]{2}:[0-9]{2}$/.test(body), seconds > 3600, body);
  }
});

test('elenco rimandato: un promemoria già inviato non riparte; con un altro anticipo sì; tolto dall\'elenco sparisce', async () => {
  const s = setup();
  await device(s, CODE_A, { reminders: [reminder('t1', 5), reminder('t2', 60)] });
  await s.tick();
  assert.equal(s.pushes.length, 1);
  const put = reminders => s.call('PUT', '/api/reminders', { code: CODE_A, body: { reminders } });
  // L'app rimanda lo stesso elenco (per esempio dopo aver aggiunto un'altra attività): t1 non riparte.
  assert.equal((await put([reminder('t1', 5), reminder('t2', 60), reminder('t3', 120)])).status, 200);
  s.deps.now = NOW + MINUTE;
  await s.tick();
  assert.equal(s.pushes.length, 1, 'nessun doppione');
  // Anticipo cambiato (5 minuti): è un promemoria nuovo, e parte di nuovo.
  await put([reminder('t1', 5, { lead: 5 }), reminder('t2', 60), reminder('t3', 120)]);
  await s.tick();
  assert.equal(s.pushes.length, 2);
  // Attività completata: non è più nell'elenco e il server la dimentica.
  await put([reminder('t3', 120)]);
  assert.deepEqual(s.rows('SELECT task_id FROM reminders').map(row => row.task_id), ['t3']);
});

test('fine del focus (tre modalità, fase 2b): l\'elemento «focus-<id>» passa senza cambi, parte alla fine e segue pausa e «+5 min»', async () => {
  const s = setup();
  const put = reminders => s.call('PUT', '/api/reminders', { code: CODE_A, body: { reminders } });
  // Come lo scrive l'app (Aura.reminders.focusReminder): avviso all'ora di fine, con l'id di un'attività vero
  const id = 'focus-0f8fad5b-d9cb-469f-a165-70867728950e';
  const end = minutes => reminder(id, minutes, { lead: 0, title: 'Tempo finito: Relazione' });
  const subscription = await device(s, CODE_A, { reminders: [reminder('t1', 60), end(25)] });
  assert.deepEqual(s.rows('SELECT task_id, at, fire_at, title, time FROM reminders WHERE task_id = ?', id),
    [{ task_id: id, at: NOW + 25 * MINUTE, fire_at: NOW + 25 * MINUTE, title: 'Tempo finito: Relazione', time: '09:25' }]);
  await s.tick();
  assert.equal(s.pushes.length, 0, 'prima della fine niente');

  // Pausa alle 9:10: l'app lo toglie dall'elenco, e il server lo dimentica
  s.deps.now = NOW + 10 * MINUTE;
  assert.equal((await put([reminder('t1', 60)])).status, 200);
  assert.deepEqual(s.rows('SELECT task_id FROM reminders').map(row => row.task_id), ['t1']);
  // «Riprendi» dopo 3 minuti e poi «+5 min»: la fine nuova è alle 9:33
  s.deps.now = NOW + 13 * MINUTE;
  await put([reminder('t1', 60), end(28)]);
  await put([reminder('t1', 60), end(33)]);
  s.deps.now = NOW + 28 * MINUTE;
  await s.tick();
  assert.equal(s.pushes.length, 0, 'alla fine di prima niente');

  // Il Cron gira ogni minuto: alle 9:33:40 la manda, una volta sola
  s.deps.now = NOW + 33 * MINUTE + 40 * 1000;
  await s.tick();
  assert.equal(s.pushes.length, 1);
  assert.deepEqual(JSON.parse(await decryptPayload(s.pushes[0].init.body, subscription)),
    { title: 'Tempo finito: Relazione', body: 'Adesso, alle 09:33', tag: 'aura-' + id, url: './?task=' + id });
  s.deps.now += MINUTE;
  await s.tick();
  assert.equal(s.pushes.length, 1, 'nessun doppione');

  // «Completata»: l'app rimanda l'elenco senza, e il server lo dimentica
  await put([reminder('t1', 60)]);
  assert.deepEqual(s.rows('SELECT task_id FROM reminders').map(row => row.task_id), ['t1']);
});

test('fine del focus: i 15 minuti di LIMITS.late contano dalla fine, non dall\'inizio, con il confine esatto', async () => {
  // Focus iniziato alle 9:00, fine alle 9:25: per il server l'elemento ha solo `at`, cioè la fine
  const id = 'focus-t1';
  const end = reminder(id, 25, { lead: 0, title: 'Tempo finito: Relazione' });

  // Alle 9:40:00 in punto (15 minuti dopo la fine, 40 dopo l'inizio): parte ancora, con il TTL minimo
  const s = setup();
  const subscription = await device(s, CODE_A, { reminders: [end] });
  s.deps.now = NOW + 40 * MINUTE;
  await s.tick();
  assert.equal(s.pushes.length, 1);
  assert.equal(s.pushes[0].init.headers.TTL, '60');
  assert.deepEqual(JSON.parse(await decryptPayload(s.pushes[0].init.body, subscription)),
    { title: 'Tempo finito: Relazione', body: 'Adesso, alle 09:25', tag: 'aura-focus-t1', url: './?task=focus-t1' });

  // Un secondo dopo il confine: non parte più e il server lo cancella
  const late = setup();
  await device(late, CODE_A, { reminders: [end] });
  late.deps.now = NOW + 40 * MINUTE + 1000;
  await late.tick();
  assert.equal(late.pushes.length, 0);
  assert.deepEqual(late.rows('SELECT task_id FROM reminders'), []);
});

/* ---------- Promemoria completi (P-002, passo 4): più avvisi per attività e avviso alla fine ---------- */

/**
 * Gli avvisi di un'attività come li scrive l'app (Aura.reminders.planReminders): il primo con l'id dell'attività, gli
 * altri con «--» e il loro nome; prima dell'inizio `at` è l'inizio, all'inizio e dopo è l'avviso stesso; la fine ha
 * `at`, `fireAt` e `time` alla fine e «Tempo finito: » nel titolo.
 */
function notice(id, startMinutes, offset, { title = 'Riunione', end = false } = {}) {
  const start = reminder(id, startMinutes, { lead: 0, title });
  const moment = start.at + offset * MINUTE;
  if (end) return { ...reminder(id, startMinutes + offset, { lead: 0, title: 'Tempo finito: ' + title }), at: moment, fireAt: moment };
  return { ...start, at: Math.max(start.at, moment), fireAt: moment };
}

test('avvisi in più (passo 4): ognuno parte una volta alla sua ora, con il suo tag; rimandare l\'elenco non li rifà partire', async () => {
  const s = setup();
  // Attività alle 9:30, tre avvisi con 10 minuti di anticipo (9:20, 9:25, 9:30); un'altra alle 9:40 con «All'ora» e tre avvisi
  const list = [
    notice('t1', 30, -10), { ...notice('t1', 30, -5), id: 't1--2' }, { ...notice('t1', 30, 0), id: 't1--3' },
    notice('t2', 40, 0), { ...notice('t2', 40, 5), id: 't2--dopo5' }, { ...notice('t2', 40, 10), id: 't2--dopo10' }
  ];
  const subscription = await device(s, CODE_A, { reminders: list });
  assert.equal(s.rows('SELECT * FROM reminders').length, 6, 'tutti accettati');
  const sent = [];
  for (let minute = 0; minute <= 55; minute++) {
    s.deps.now = NOW + minute * MINUTE;
    await s.tick();
    while (sent.length < s.pushes.length) {
      const message = JSON.parse(await decryptPayload(s.pushes[sent.length].init.body, subscription));
      sent.push([minute, message.tag, message.body]);
    }
    if (minute === 26) {
      // L'app rimanda lo stesso elenco (per esempio dopo una modifica di un'altra attività): niente riparte
      assert.equal((await s.call('PUT', '/api/reminders', { code: CODE_A, body: { reminders: list } })).status, 200);
    }
  }
  assert.deepEqual(sent, [
    [20, 'aura-t1', 'Tra 10 minuti, alle 09:30'],
    [25, 'aura-t1--2', 'Tra 5 minuti, alle 09:30'],
    [30, 'aura-t1--3', 'Adesso, alle 09:30'],
    [40, 'aura-t2', 'Adesso, alle 09:40'],
    // Il server scrive «Adesso, alle 09:40»: la riga la cambia il service worker dell'app, dal nome «dopo»
    [45, 'aura-t2--dopo5', 'Adesso, alle 09:40'],
    [50, 'aura-t2--dopo10', 'Adesso, alle 09:40']
  ]);
  assert.deepEqual(JSON.parse(await decryptPayload(s.pushes[1].init.body, subscription)).url, './?task=t1--2');
});

test('avviso alla fine (condizione 2): attività alle 9:00 di 45 minuti, `at` alle 9:45; i 15 minuti contano dalla fine, con il confine esatto', async () => {
  const end = notice('t1', 0, 45, { end: true });
  assert.deepEqual(end, { id: 't1', at: NOW + 45 * MINUTE, fireAt: NOW + 45 * MINUTE, title: 'Tempo finito: Riunione', time: '09:45' });
  const fine = { ...end, id: 't1--fine' };

  // Elenco arrivato alle 8:45, con due avvisi all'inizio, e Cron fermo fino alle 9:16, oltre 15 minuti dall'inizio:
  // gli avvisi dell'inizio sono troppo vecchi e si scartano, la fine no
  const s = setup();
  const subscription = await device(s, CODE_A, { reminders: [notice('t1', 0, -10), { ...notice('t1', 0, 0), id: 't1--2' }, fine] });
  s.deps.now = NOW + 16 * MINUTE;
  await s.tick();
  assert.equal(s.pushes.length, 0);
  assert.deepEqual(s.rows('SELECT task_id, sent_at FROM reminders'), [{ task_id: 't1--fine', sent_at: null }], 'la fine resta, da mandare');
  s.deps.now = NOW + 45 * MINUTE;
  await s.tick();
  assert.equal(s.pushes.length, 1);
  assert.deepEqual(JSON.parse(await decryptPayload(s.pushes[0].init.body, subscription)),
    { title: 'Tempo finito: Riunione', body: 'Adesso, alle 09:45', tag: 'aura-t1--fine', url: './?task=t1--fine' });

  // Alle 10:00:00 in punto (15 minuti dopo la fine, un'ora dopo l'inizio): parte ancora, con il TTL minimo
  const edge = setup();
  await device(edge, CODE_A, { reminders: [fine] });
  edge.deps.now = NOW + 60 * MINUTE;
  await edge.tick();
  assert.equal(edge.pushes.length, 1);
  assert.equal(edge.pushes[0].init.headers.TTL, '60');

  // Un secondo dopo il confine: non parte più e il server lo cancella
  const late = setup();
  await device(late, CODE_A, { reminders: [fine] });
  late.deps.now = NOW + 60 * MINUTE + 1000;
  await late.tick();
  assert.equal(late.pushes.length, 0);
  assert.deepEqual(late.rows('SELECT task_id FROM reminders'), []);
});

test('coda del Cron (condizione 5): un picco realistico parte tutto, al massimo 4 minuti dopo, senza scarti', async () => {
  // Cinque dispositivi con dieci attività ciascuno alle 10:00, tre avvisi (9:50, 9:55, 10:00) e la fine alle 10:30:
  // 200 avvisi, 50 nello stesso minuto. Il Cron ne manda 10 per giro, uno al minuto.
  const s = setup();
  const codes = ['C', 'D', 'E', 'F', 'G'].map(letter => 'codiceDiProva' + letter + '_0123456789abcdefXYZ');
  for (const code of codes) {
    const list = [];
    for (let i = 0; i < 10; i++) {
      const id = 'a' + i;
      list.push(notice(id, 60, -10), { ...notice(id, 60, -5), id: id + '--2' }, { ...notice(id, 60, 0), id: id + '--3' },
        { ...notice(id, 60, 30, { end: true }), id: id + '--fine' });
    }
    await device(s, code, { reminders: list });
  }
  assert.equal(s.rows('SELECT * FROM reminders').length, 200);
  const lags = [];
  for (let minute = 50; minute <= 110; minute++) {
    s.deps.now = NOW + minute * MINUTE;
    await s.tick();
    s.rows('SELECT fire_at FROM reminders WHERE sent_at = ?', s.deps.now).forEach(row => lags.push(s.deps.now - row.fire_at));
  }
  assert.equal(s.pushes.length, 200, 'tutti mandati');
  assert.equal(lags.length, 200);
  assert.equal(Math.max(...lags), 4 * MINUTE, '50 avvisi nello stesso minuto: 5 giri');
  assert.ok(Math.max(...lags) < LIMITS.late);

  // Il limite: con `at` uguale all'avviso (all'inizio, dopo, alla fine) ne partono fino a 160 nello stesso minuto,
  // 10 a giro per i 16 giri dentro i 15 minuti
  const peak = setup();
  for (const code of codes.slice(0, 4)) {
    await device(peak, code, { reminders: Array.from({ length: 40 }, (_, i) => ({ ...notice('b' + i, 60, 30, { end: true }), id: 'b' + i + '--fine' })) });
  }
  for (let minute = 90; minute <= 106; minute++) {
    peak.deps.now = NOW + minute * MINUTE;
    await peak.tick();
  }
  assert.equal(peak.pushes.length, 160);
  assert.equal(peak.rows('SELECT * FROM reminders WHERE sent_at IS NULL').length, 0);
});

test('Cron: sottoscrizione scaduta (410) → via sottoscrizione e promemoria di quel dispositivo', async () => {
  const s = setup();
  await device(s, CODE_A, { reminders: [reminder('a1', 10), reminder('a2', 90)] });
  await device(s, CODE_B, { endpoint: GOOGLE, reminders: [reminder('b1', 10)] });
  s.answer(url => (url === APPLE ? 410 : 201));
  await s.tick();
  assert.equal(s.pushes.length, 2);
  assert.deepEqual(s.rows('SELECT endpoint FROM subscriptions').map(row => row.endpoint), [GOOGLE]);
  assert.deepEqual(s.rows('SELECT task_id, sent_at FROM reminders'), [{ task_id: 'b1', sent_at: NOW }], 'a1 e a2 dimenticati, b1 inviato');
});

test('Cron: errore del servizio o della rete → nuovo tentativo, al massimo 5', async () => {
  const s = setup();
  await device(s, CODE_A, { reminders: [reminder('t1', 10)] });
  s.answer(() => 500);
  for (let i = 1; i <= 4; i++) {
    await s.tick();
    assert.deepEqual(s.rows('SELECT attempts FROM reminders'), [{ attempts: i }]);
  }
  s.answer(() => 'rete');
  await s.tick();
  assert.equal(s.pushes.length, 5);
  assert.deepEqual(s.rows('SELECT attempts, sent_at FROM reminders'), [{ attempts: 4, sent_at: NOW }], 'dopo 5 tentativi si rinuncia');
  await s.tick();
  assert.equal(s.pushes.length, 5);
});

test('Cron: al massimo 10 invii per giro, una firma per servizio', async () => {
  const s = setup();
  const list = Array.from({ length: 12 }, (_, i) => reminder('t' + i, 5 + i % 3));
  await device(s, CODE_A, { reminders: list });
  await s.tick();
  assert.equal(s.pushes.length, LIMITS.cronBatch);
  assert.equal(unsent(s).length, 2);
  assert.equal(new Set(s.pushes.map(push => push.init.headers.Authorization)).size, 1);
  await s.tick();
  assert.equal(s.pushes.length, 12);
});

test('Cron: senza chiavi VAPID non invia nulla e non perde i promemoria', async () => {
  const s = setup();
  await device(s, CODE_A, { reminders: [reminder('t1', 5)] });
  delete s.env.VAPID_PUBLIC_KEY;
  await s.tick();
  assert.equal(s.pushes.length, 0);
  assert.equal(s.rows('SELECT * FROM reminders').length, 1);
});

test('Cron: pulizia oraria di frasi vecchie, promemoria passati e dispositivi spariti', async () => {
  const s = setup();
  s.deps.now = NOW - 200 * DAY;
  await device(s, CODE_B, { reminders: [reminder('di-B', 230 * 24 * 60, { base: NOW - 200 * DAY })] });
  await s.call('POST', '/api/inbox', { code: CODE_B, body: { text: 'vecchia' } });
  s.deps.now = NOW - 40 * DAY;
  await s.call('POST', '/api/devices', { code: CODE_A });
  await s.call('POST', '/api/inbox', { code: CODE_A, body: { text: 'di 40 giorni fa' } });
  s.deps.now = NOW - 2 * MINUTE;
  await s.call('POST', '/api/inbox', { code: CODE_A, body: { text: 'recente' } });
  await device(s, 'codiceDiProvaC_0123456789abcdefXYZ', { reminders: [reminder('passato', -20), reminder('futuro', 120)] });
  s.deps.now = NOW; // 8:00 UTC: minuto 0, c'è la pulizia
  await s.tick();
  assert.equal(s.rows('SELECT * FROM devices').length, 2, 'B non si vede da 200 giorni');
  assert.deepEqual(s.rows('SELECT text FROM inbox').map(row => row.text), ['recente']);
  assert.deepEqual(s.rows('SELECT task_id FROM reminders').map(row => row.task_id), ['futuro']);
});

test('"Prova una notifica": invio immediato; senza sottoscrizione 409; scaduta 410; rifiutata 502', async () => {
  const s = setup();
  await s.call('POST', '/api/devices', { code: CODE_A });
  assert.equal((await s.call('POST', '/api/push/test', { code: CODE_A })).status, 409);
  const subscription = await device(s, CODE_B);
  const ok = await s.call('POST', '/api/push/test', { code: CODE_B });
  assert.deepEqual(ok.data, { ok: true, status: 201 });
  assert.deepEqual(JSON.parse(await decryptPayload(s.pushes[0].init.body, subscription)), { title: 'Aura', body: 'Le notifiche funzionano ✓', tag: 'aura-test', url: './' });
  s.answer(() => 403);
  const refused = await s.call('POST', '/api/push/test', { code: CODE_B });
  assert.equal(refused.status, 502);
  assert.deepEqual([refused.data.status, refused.data.reason], [403, '{"reason":"Prova"}']);
  s.answer(() => 410);
  assert.equal((await s.call('POST', '/api/push/test', { code: CODE_B })).status, 410);
  assert.equal(s.rows('SELECT * FROM subscriptions').length, 0);
});

test('il dispositivo risulta "visto" al massimo una volta al giorno', async () => {
  const s = setup();
  await s.call('POST', '/api/devices', { code: CODE_A });
  s.deps.now = NOW + 60 * MINUTE;
  await s.call('GET', '/api/inbox', { code: CODE_A });
  assert.equal(s.rows('SELECT seen_at FROM devices')[0].seen_at, NOW);
  s.deps.now = NOW + 25 * 60 * MINUTE;
  await s.call('GET', '/api/inbox', { code: CODE_A });
  assert.equal(s.rows('SELECT seen_at FROM devices')[0].seen_at, NOW + 25 * 60 * MINUTE);
});

test('testi delle notifiche in italiano', () => {
  const at = NOW + 30 * MINUTE;
  assert.equal(reminderBody('10:00', at, at - 10 * MINUTE), 'Tra 10 minuti, alle 10:00');
  assert.equal(reminderBody('10:00', at, at - 60 * 1000), 'Tra un minuto, alle 10:00');
  assert.equal(reminderBody('10:00', at, at - 60 * MINUTE), "Tra un'ora, alle 10:00");
  assert.equal(reminderBody('10:00', at, at), 'Adesso, alle 10:00');
  assert.equal(reminderBody('10:00', at, at + 5 * MINUTE), 'Adesso, alle 10:00');
  assert.equal(reminderBody('10:00', at, at - 90 * MINUTE), 'Alle 10:00');
});

/* ---------- Limiti di richieste per indirizzo IP ---------- */

/** Limitatore finto: conta per chiave, come il binding Rate Limiting dei Workers ma in modo esatto. */
function fakeLimiter(limit) {
  const counts = new Map();
  return {
    counts,
    async limit({ key }) {
      const n = (counts.get(key) || 0) + 1;
      counts.set(key, n);
      return { success: n <= limit };
    }
  };
}

function withLimiters(s) {
  s.env.RATE_LIMIT_STRICT = fakeLimiter(10);
  s.env.RATE_LIMIT_INBOX = fakeLimiter(20);
  s.env.RATE_LIMIT_API = fakeLimiter(120);
  return s;
}

const fromIp = ip => ({ 'CF-Connecting-IP': ip });

test('limite per IP su POST /api/devices: l\'11ª richiesta riceve 429 (JSON, Retry-After, CORS); un altro IP passa', async () => {
  const s = withLimiters(setup());
  for (let i = 0; i < 10; i++) {
    assert.equal((await s.call('POST', '/api/devices', { code: 'corto', headers: fromIp('203.0.113.7') })).status, 401);
  }
  const limited = await s.call('POST', '/api/devices', { code: CODE_A, origin: APP, headers: fromIp('203.0.113.7') });
  assert.equal(limited.status, 429);
  assert.equal(limited.headers.get('Retry-After'), '60');
  assert.deepEqual(limited.data, { error: 'Troppe richieste da questa rete: riprova tra un minuto' });
  assert.equal(limited.headers.get('Access-Control-Allow-Origin'), APP, 'l\'app può leggere la risposta');
  assert.equal(s.rows('SELECT * FROM devices').length, 0, 'fermata prima del database');
  assert.equal((await s.call('POST', '/api/devices', { code: CODE_A, headers: fromIp('198.51.100.4') })).status, 201, 'un altro IP');
});

test('limite per IP sulla casella: 429 in testo semplice, che il Comando Rapido mostra', async () => {
  const s = withLimiters(setup());
  for (let i = 0; i < 20; i++) {
    assert.equal((await s.call('POST', '/api/inbox', { body: { text: 'frase' }, headers: fromIp('203.0.113.7') })).status, 401);
  }
  const limited = await s.call('POST', '/api/inbox', { body: { text: 'frase' }, headers: fromIp('203.0.113.7') });
  assert.equal(limited.status, 429);
  assert.match(limited.headers.get('Content-Type'), /^text\/plain/);
  assert.equal(limited.text, 'Troppe richieste: riprova tra un minuto.');
  assert.equal(limited.headers.get('Retry-After'), '60');
});

test('OPTIONS e /api/health non contano; le altre API hanno un limite largo, 120 al minuto', async () => {
  const s = withLimiters(setup());
  const ip = fromIp('203.0.113.7');
  for (let i = 0; i < 150; i++) {
    await s.call('OPTIONS', '/api/inbox', { origin: APP, headers: ip });
    assert.equal((await s.call('GET', '/api/health', { headers: ip })).status, 200);
  }
  assert.equal(s.env.RATE_LIMIT_API.counts.size, 0, 'nessun contatore toccato');
  const statuses = [];
  for (let i = 0; i < 121; i++) statuses.push((await s.call('GET', '/api/inbox', { headers: ip })).status);
  assert.ok(statuses.slice(0, 120).every(status => status === 401), 'le prime 120 arrivano al server');
  assert.equal(statuses[120], 429);
  assert.equal((await s.call('GET', '/api/niente', { headers: ip })).status, 429, 'anche gli indirizzi sconosciuti contano');
});

test('"Prova una notifica" ha un contatore suo: non toglie posti alle registrazioni', async () => {
  const s = withLimiters(setup());
  await device(s, CODE_A);
  const ip = fromIp('203.0.113.7');
  for (let i = 0; i < 10; i++) assert.equal((await s.call('POST', '/api/push/test', { code: CODE_A, headers: ip })).status, 200);
  assert.equal((await s.call('POST', '/api/push/test', { code: CODE_A, headers: ip })).status, 429);
  assert.equal((await s.call('POST', '/api/devices', { code: CODE_B, headers: ip })).status, 201, 'registrazione dallo stesso IP');
  assert.deepEqual([...s.env.RATE_LIMIT_STRICT.counts.keys()].sort(), ['devices:203.0.113.7', 'devices:sconosciuto', 'push-test:203.0.113.7']);
});

test('chiave del client: IPv4, IPv6 per rete /64, IPv4 dentro IPv6, nessun indirizzo', () => {
  const key = ip => clientKey(new Request('https://aura.test/', { headers: ip === null ? {} : { 'CF-Connecting-IP': ip } }));
  assert.equal(key('203.0.113.7'), '203.0.113.7');
  assert.equal(key('2001:db8:abcd:12::1'), '2001:db8:abcd:12::/64');
  assert.equal(key('2001:0DB8:abcd:0012:ffff:0:0:9'), '2001:db8:abcd:12::/64', 'stessa rete, scritta per intero');
  assert.equal(key('2001:db8:abcd:13::1'), '2001:db8:abcd:13::/64', 'rete diversa');
  assert.equal(key('2001:db8::1'), '2001:db8:0:0::/64');
  assert.equal(key('fe80::1%eth0'), 'fe80:0:0:0::/64');
  assert.equal(key('::ffff:198.51.100.4'), '198.51.100.4');
  assert.equal(key(null), 'sconosciuto');
});

test('IPv6: gli indirizzi della stessa rete /64 condividono il limite', async () => {
  const s = withLimiters(setup());
  for (let i = 1; i <= 10; i++) await s.call('POST', '/api/devices', { code: 'corto', headers: fromIp('2001:db8:abcd:12::' + i.toString(16)) });
  assert.equal((await s.call('POST', '/api/devices', { code: 'corto', headers: fromIp('2001:db8:abcd:12:ffff::9') })).status, 429);
  assert.equal((await s.call('POST', '/api/devices', { code: 'corto', headers: fromIp('2001:db8:abcd:13::1') })).status, 401, 'un\'altra rete passa');
});

test('senza binding, o con un binding che non risponde, le richieste passano', async () => {
  const s = setup();
  for (let i = 0; i < 30; i++) assert.equal((await s.call('POST', '/api/devices', { code: 'corto', headers: fromIp('203.0.113.7') })).status, 401);
  s.env.RATE_LIMIT_STRICT = { limit: async () => { throw new Error('servizio non disponibile'); } };
  assert.equal((await s.call('POST', '/api/devices', { code: CODE_A, headers: fromIp('203.0.113.7') })).status, 201);
});

/* ---------- Tetto di nuove registrazioni al giorno ---------- */

const codeN = i => 'codiceGiornaliero_' + String(i).padStart(3, '0') + '_abcdefXYZ0123';
const isFullCount = sql => sql.includes('FROM devices WHERE id NOT LIKE');

test('al massimo 20 nuove registrazioni in 24 ore; i dispositivi già registrati passano', async () => {
  const s = setup();
  for (let i = 0; i < 20; i++) {
    s.deps.now = NOW + i * MINUTE;
    assert.equal((await s.call('POST', '/api/devices', { code: codeN(i) })).status, 201);
  }
  s.deps.now = NOW + 30 * MINUTE;
  const refused = await s.call('POST', '/api/devices', { code: codeN(20) });
  assert.equal(refused.status, 503);
  assert.deepEqual(refused.data, { error: 'Oggi il server di Aura ha già accolto il massimo di nuovi dispositivi: riprova domani' });
  assert.equal(refused.headers.get('Retry-After'), String((DAY - 30 * MINUTE) / 1000), 'finché la prima compie 24 ore');
  assert.equal((await s.call('POST', '/api/devices', { code: codeN(0) })).status, 200, 'già registrato');
  assert.equal((await s.call('GET', '/api/inbox', { code: codeN(5) })).status, 200, 'le altre API non c\'entrano');
  // Passate 24 ore dalla prima registrazione si libera un posto (finestra mobile).
  s.deps.now = NOW + DAY + 1;
  assert.equal((await s.call('POST', '/api/devices', { code: codeN(20) })).status, 201);
  assert.equal((await s.call('POST', '/api/devices', { code: codeN(21) })).status, 503, 'un posto solo');
});

test('il conteggio completo gira una volta per ogni registrazione nuova, mai per quelle respinte dal tetto', async () => {
  const s = setup();
  for (let i = 0; i < 20; i++) await s.call('POST', '/api/devices', { code: codeN(i) });
  for (let i = 0; i < 20; i++) await s.call('POST', '/api/devices', { code: codeN(i) }); // già registrati
  for (let i = 20; i < 30; i++) assert.equal((await s.call('POST', '/api/devices', { code: codeN(i) })).status, 503);
  assert.equal(s.env.DB.executed.filter(isFullCount).length, 20);
});

test('"Scollega" lascia un segno anonimo: il codice non vale più, il segno conta nel tetto e sparisce dopo 24 ore', async () => {
  const s = setup();
  s.env.MAX_NEW_DEVICES_PER_DAY = '2';
  assert.equal((await s.call('POST', '/api/devices', { code: CODE_A })).status, 201);
  assert.equal((await s.call('DELETE', '/api/devices', { code: CODE_A })).status, 200);
  assert.equal((await s.call('GET', '/api/inbox', { code: CODE_A })).status, 401, 'il codice non vale più');
  const markers = s.rows('SELECT id, created_at FROM devices');
  assert.equal(markers.length, 1);
  assert.match(markers[0].id, /^segno:[\w-]+$/);
  assert.equal(markers[0].created_at, NOW);
  assert.equal((await s.call('POST', '/api/devices', { code: CODE_A })).status, 201, '"Annulla": una registrazione nuova');
  assert.equal((await s.call('POST', '/api/devices', { code: CODE_B })).status, 503, 'il segno conta: tetto di 2 raggiunto');
  s.deps.now = NOW + DAY + 60 * MINUTE; // minuto 0 di un'ora, oltre 24 ore dopo: c'è la pulizia
  await s.tick();
  assert.equal(s.rows("SELECT * FROM devices WHERE id LIKE 'segno:%'").length, 0, 'segno tolto');
  assert.equal(s.rows('SELECT * FROM devices').length, 1, 'il dispositivo vero resta');
});

test('server pieno: ogni tentativo lascia un segno, e dopo 20 in un giorno il conteggio completo non gira più', async () => {
  const s = setup();
  s.env.MAX_DEVICES = '1';
  assert.equal((await s.call('POST', '/api/devices', { code: CODE_A })).status, 201);
  const errors = [];
  for (let i = 0; i < 25; i++) {
    const response = await s.call('POST', '/api/devices', { code: codeN(i) });
    assert.equal(response.status, 503);
    errors.push(response.data.error);
  }
  assert.equal(s.env.DB.executed.filter(isFullCount).length, 20, 'una per A e 19 per i tentativi; poi decide il tetto');
  assert.equal(errors[0], 'Il server ha raggiunto il numero massimo di dispositivi');
  assert.equal(errors[24], 'Oggi il server di Aura ha già accolto il massimo di nuovi dispositivi: riprova domani');
  assert.equal((await s.call('POST', '/api/devices', { code: CODE_A })).status, 200, 'chi è registrato passa sempre');
});

test('la query del tetto giornaliero usa l\'indice devices_created', () => {
  const s = setup();
  const plan = s.rows('EXPLAIN QUERY PLAN SELECT COUNT(*) AS n, MIN(created_at) AS oldest FROM devices WHERE created_at > ?', NOW);
  assert.ok(plan.some(row => /devices_created/.test(row.detail)), JSON.stringify(plan));
});
