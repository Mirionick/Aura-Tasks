/*
 * Test della sincronizzazione sul server (P-002, passo 5b; app-attivita/docs/sincronizzazione.md, «Il server»):
 * solo con la sessione dell'account; nuovo, cambio, cancellazione e conflitti; lo stesso invio due volte; due invii
 * insieme; pagine; tutto da capo dopo la pulizia; limiti; account eliminato o dimenticato; schema; log.
 * SQL vero (SQLite in memoria), orologio fermo, nessuna chiamata esterna. Le sessioni si scrivono direttamente nel
 * database: il giro con Google è provato in account.test.mjs.
 */
import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { handle, runCron } from '../src/index.js';
import { SYNC_LIMITS } from '../src/sync.js';
import { ACCOUNT_TEXTS, SYNC_TEXTS } from '../src/text.js';
import { createD1 } from './helpers/d1.mjs';

const SCHEMA = fileURLToPath(new URL('../schema.sql', import.meta.url));
const MINUTE = 60 * 1000;
const DAY = 24 * 60 * MINUTE;
const NOW = Date.UTC(2026, 11, 11, 9, 30);
const BASE = 'https://aura.test';
const APP = 'https://mirionick.github.io';
const DEVICE_CODE = 'codiceDiProvaA_0123456789abcdefXYZ';

const sha256 = text => createHash('sha256').update(text).digest('hex');

let opCount = 0;
/** Una modifica: `body` null = cancellazione. Ogni modifica ha il suo op. */
function change(kind, id, baseRev, body, extra = {}) {
  opCount += 1;
  return { op: 'op-' + String(opCount).padStart(8, '0'), kind, id, baseRev, ...(body === null ? { deleted: true } : { body }), ...extra };
}

function setup({ env: extra = {} } = {}) {
  const env = { DB: createD1(SCHEMA), ALLOWED_ORIGINS: APP, ...extra };
  const deps = { now: NOW, fetch: async () => { throw new Error('nessuna chiamata esterna nei test'); } };

  async function call(method, path, { bearer, body, origin = APP, db } = {}) {
    const headers = new Headers();
    if (bearer) headers.set('Authorization', 'Bearer ' + bearer);
    if (origin) headers.set('Origin', origin);
    let payload;
    if (body !== undefined) {
      payload = typeof body === 'string' ? body : JSON.stringify(body);
      headers.set('Content-Type', 'application/json');
    }
    const response = await handle(new Request(BASE + path, { method, headers, body: payload }), db ? { ...env, DB: db } : env, deps);
    const text = await response.text();
    let data = null;
    try { data = JSON.parse(text); } catch (err) { data = null; }
    return { status: response.status, text, data };
  }

  /** Un account con una sessione valida (scritti nel database), e le due chiamate della sincronizzazione. */
  function account(name = 'uno') {
    const id = sha256('account:' + name);
    const session = 'aura.' + randomBytes(32).toString('base64url');
    env.DB.prepare("INSERT OR IGNORE INTO accounts (id, provider, created_at, seen_at) VALUES (?, 'google', ?, ?)").bind(id, NOW, NOW).runNow();
    env.DB.prepare('INSERT INTO account_sessions (hash, account_id, created_at, expires_at, used_at) VALUES (?, ?, ?, ?, ?)')
      .bind(sha256('session:' + session), id, NOW, NOW + 400 * DAY, NOW).runNow();
    return {
      id,
      session,
      get: (since, options = {}) => call('GET', '/api/sync?since=' + since, { bearer: session, ...options }),
      post: (changes, options = {}) => call('POST', '/api/sync', { bearer: session, body: { changes }, ...options })
    };
  }

  const rows = (sql, ...params) => env.DB.query(sql, ...params);
  const counters = id => rows('SELECT seq, pruned_seq AS prunedSeq, records, writes_day AS writesDay, writes FROM sync_accounts WHERE account_id = ?', id)[0];
  return { env, deps, call, account, rows, counters };
}

/**
 * Un database che, prima della scrittura di una richiesta (il suo secondo batch), lascia passare `meanwhile`: così
 * un'altra richiesta arriva tra la lettura e la scrittura, come due invii insieme. `times` = quante volte.
 */
function interleaved(db, meanwhile, times = 1) {
  let calls = 0;
  let left = times;
  return {
    prepare: sql => db.prepare(sql),
    async batch(statements) {
      calls += 1;
      if (calls % 2 === 0 && left > 0) {
        left -= 1;
        await meanwhile();
      }
      return db.batch(statements);
    }
  };
}

/** console.warn e console.error durante `fn`. */
async function captureLogs(fn) {
  const lines = [];
  const saved = { warn: console.warn, error: console.error, log: console.log };
  console.warn = (...args) => lines.push(args.join(' '));
  console.error = (...args) => lines.push(args.join(' '));
  console.log = (...args) => lines.push(args.join(' '));
  try {
    await fn();
  } finally {
    Object.assign(console, saved);
  }
  return lines.join('\n');
}

/* ---------- Chi può sincronizzare ---------- */

test('sincronizzazione: solo con la sessione dell\'account, mai con il codice del dispositivo, e solo dall\'app', async () => {
  const s = setup();
  const a = account(s);
  assert.equal((await s.call('POST', '/api/devices', { bearer: DEVICE_CODE })).status, 201);
  assert.equal((await s.call('GET', '/api/sync?since=0', { bearer: DEVICE_CODE })).status, 401, 'il codice del dispositivo non apre i dati');
  assert.equal((await s.call('POST', '/api/sync', { bearer: DEVICE_CODE, body: { changes: [change('task', 'x', 0, {})] } })).status, 401);
  assert.equal((await s.call('GET', '/api/sync?since=0')).status, 401);
  assert.equal((await s.call('GET', '/api/sync?since=0', { bearer: 'aura.' + randomBytes(32).toString('base64url') })).status, 401);
  assert.equal((await s.call('GET', '/api/inbox', { bearer: a.session })).status, 401, 'la sessione non apre la casella del dispositivo');
  assert.equal((await a.get(0, { origin: 'https://evil.example' })).status, 403, 'le pagine di altri siti no');
  assert.equal(s.rows('SELECT COUNT(*) AS n FROM sync_records')[0].n, 0);

  const first = await a.get(0);
  assert.equal(first.status, 200);
  assert.deepEqual({ ...first.data, tag: undefined }, { tag: undefined, seq: 0, full: false, more: false, changes: [] });
  assert.match(first.data.tag, /^[A-Za-z0-9_-]{22}$/, 'un segno casuale, che non dice niente dell\'account');
  assert.equal((await a.get(0)).data.tag, first.data.tag, 'sempre lo stesso');
  assert.notEqual((await account(s, 'due').get(0)).data.tag, first.data.tag, 'ogni account il suo');
  assert.equal((await s.call('PUT', '/api/sync', { bearer: a.session })).status, 405);
});

function account(s, name) {
  return s.account(name);
}

/* ---------- Versioni e conflitti ---------- */

test('sincronizzazione: nuovo, cambio e cancellazione con le rev del server; conflitto senza scrivere niente', async () => {
  const s = setup();
  const a = account(s);
  const tricky = { title: 'Caffè «forte»   "virgolette" </script> \\ ☕', n: 1.5, list: [1, { a: null }, 'x'], empty: {}, yes: true };

  let res = await a.post([change('task', 't1', 0, tricky)]);
  assert.equal(res.status, 200);
  assert.deepEqual(res.data, { seq: 1, results: [{ kind: 'task', id: 't1', status: 'ok', rev: 1 }] });
  res = await a.post([change('task', 't1', 1, { ...tricky, title: 'Uno' })]);
  assert.deepEqual(res.data.results, [{ kind: 'task', id: 't1', status: 'ok', rev: 2 }]);

  res = await a.post([change('task', 't1', 1, { title: 'da una base vecchia' })]);
  assert.deepEqual(res.data, {
    seq: 2,
    results: [{ kind: 'task', id: 't1', status: 'conflict', rev: 2, current: { rev: 2, deleted: false, body: { ...tricky, title: 'Uno' } } }]
  }, 'il record di adesso, da unire');
  assert.equal(s.rows('SELECT body FROM sync_records')[0].body, JSON.stringify({ ...tricky, title: 'Uno' }), 'niente scritto');

  res = await a.post([change('task', 't1', 2, null)]);
  assert.deepEqual(res.data.results, [{ kind: 'task', id: 't1', status: 'ok', rev: 3 }]);
  res = await a.post([change('task', 't1', 0, { title: 'nuovo con lo stesso id' })]);
  assert.deepEqual(res.data.results[0], { kind: 'task', id: 't1', status: 'conflict', rev: 3, current: { rev: 3, deleted: true, body: null } }, 'la cancellazione non si perde');

  // Un completamento cancellato («Annulla») e rifatto: lo stesso id, un cambio del record cancellato.
  res = await a.post([change('done', 't1', 0, { day: '2026-12-11', points: 24, at: 5 })]);
  assert.equal(res.data.results[0].rev, 4, 'tipi diversi, record diversi');
  res = await a.post([change('done', 't1', 4, null)]);
  res = await a.post([change('done', 't1', 5, { day: '2026-12-11', points: 24, at: 9 })]);
  assert.deepEqual(res.data.results[0], { kind: 'done', id: 't1', status: 'ok', rev: 6 });

  res = await a.post([change('reward', 'mai-visto', 7, { text: 'x' })]);
  assert.deepEqual(res.data.results[0], { kind: 'reward', id: 'mai-visto', status: 'conflict', rev: 0, current: null }, 'il server non ce l\'ha');

  // Nello stesso invio: ognuna per conto suo, nell'ordine scritto.
  res = await a.post([
    change('look', 'look', 0, { hair: 2 }),
    change('task', 't1', 1, { title: 'vecchia' }),
    change('focus', 'f1', 0, { day: '2026-12-11', minutes: 25 })
  ]);
  assert.deepEqual(res.data.results.map(r => [r.kind, r.status, r.rev]), [['look', 'ok', 7], ['task', 'conflict', 3], ['focus', 'ok', 8]]);
  assert.equal(res.data.seq, 8);

  const all = (await a.get(0)).data;
  assert.deepEqual(all.changes, [
    { kind: 'task', id: 't1', rev: 3, deleted: true, body: null },
    { kind: 'done', id: 't1', rev: 6, deleted: false, body: { day: '2026-12-11', points: 24, at: 9 } },
    { kind: 'look', id: 'look', rev: 7, deleted: false, body: { hair: 2 } },
    { kind: 'focus', id: 'f1', rev: 8, deleted: false, body: { day: '2026-12-11', minutes: 25 } }
  ], 'in ordine di rev, ognuno nella versione di adesso, con il corpo identico');
  assert.deepEqual((await a.get(6)).data.changes.map(c => c.rev), [7, 8]);
  assert.deepEqual(s.counters(a.id), { seq: 8, prunedSeq: 0, records: 4, writesDay: '2026-12-11', writes: 8 });
});

test('sincronizzazione: le liste (P-013) sono un tipo come gli altri, e l\'attività ci arriva con la sua', async () => {
  const s = setup();
  const a = account(s);
  const casa = { name: 'Casa', color: 'orange', at: 5 };
  let res = await a.post([change('list', 'l-1a2b3c', 0, casa), change('task', 't1', 0, { title: 'Bucato', list: 'l-1a2b3c' })]);
  assert.deepEqual(res.data.results, [{ kind: 'list', id: 'l-1a2b3c', status: 'ok', rev: 1 }, { kind: 'task', id: 't1', status: 'ok', rev: 2 }]);
  res = await a.post([change('list', 'l-1a2b3c', 1, null)]);
  assert.equal(res.data.results[0].rev, 3);
  assert.deepEqual((await a.get(0)).data.changes, [
    { kind: 'task', id: 't1', rev: 2, deleted: false, body: { title: 'Bucato', list: 'l-1a2b3c' } },
    { kind: 'list', id: 'l-1a2b3c', rev: 3, deleted: true, body: null }
  ], 'eliminata la lista, l\'attività resta com\'era');
});

test('sincronizzazione: le cose da spuntare (P-016) sono un tipo come gli altri', async () => {
  const s = setup();
  const a = account(s);
  const latte = { list: 'l-1a2b3c', title: 'Latte', got: null, createdAt: 5 };
  let res = await a.post([change('item', 'i-1a2b3c', 0, latte)]);
  assert.deepEqual(res.data.results, [{ kind: 'item', id: 'i-1a2b3c', status: 'ok', rev: 1 }]);
  await a.post([change('item', 'i-1a2b3c', 1, { ...latte, got: 9 })]);
  assert.deepEqual((await a.get(0)).data.changes, [{ kind: 'item', id: 'i-1a2b3c', rev: 2, deleted: false, body: { ...latte, got: 9 } }]);
  res = await a.post([change('item', 'i-1a2b3c', 2, null)]);
  assert.deepEqual([res.data.results[0].status, (await a.get(2)).data.changes[0].deleted], ['ok', true]);
});

test('sincronizzazione: lo stesso op due volte non cambia niente, anche dopo altre modifiche al record', async () => {
  const s = setup();
  const a = account(s);
  const first = change('task', 'a', 0, { title: 'Uno' });
  assert.equal((await a.post([first])).data.results[0].rev, 1);
  let res = await a.post([first]);
  assert.deepEqual(res.data, { seq: 1, results: [{ kind: 'task', id: 'a', status: 'ok', rev: 1 }] }, 'la risposta di prima, persa per strada');
  assert.equal(s.counters(a.id).writes, 1, 'non conta una modifica nuova');

  const second = change('task', 'a', 1, { title: 'Due' });
  assert.equal((await a.post([second])).data.results[0].rev, 2);
  res = await a.post([first, change('task', 'b', 0, { title: 'B' })]);
  assert.deepEqual(res.data.results, [
    { kind: 'task', id: 'a', status: 'ok', rev: 1 },
    { kind: 'task', id: 'b', status: 'ok', rev: 3 }
  ], 'anche dopo un altro cambio dello stesso record: fatto, con la sua rev');
  assert.equal(JSON.parse(s.rows("SELECT body FROM sync_records WHERE id = 'a'")[0].body).title, 'Due', 'e il record resta quello nuovo');

  // Il record ricorda gli ultimi 8 op: dopo altre 7 modifiche il primo non c'è più, e torna un conflitto.
  let rev = 2;
  for (let i = 0; i < 7; i++) rev = (await a.post([change('task', 'a', rev, { title: 'Giro ' + i })])).data.results[0].rev;
  assert.equal(JSON.parse(s.rows("SELECT ops FROM sync_records WHERE id = 'a'")[0].ops).length, SYNC_LIMITS.ops);
  assert.equal((await a.post([second])).data.results[0].status, 'ok', 'il secondo c\'è ancora');
  res = await a.post([first]);
  assert.equal(res.data.results[0].status, 'conflict', 'il primo no: si unisce come le altre');
  assert.equal(res.data.results[0].rev, rev);
});

test('sincronizzazione: due invii insieme sullo stesso record: uno solo vince, l\'altro riceve il conflitto', async () => {
  const s = setup();
  const a = account(s);
  await a.post([change('task', 'x', 0, { title: 'Prima' })]);
  let other;
  const db = interleaved(s.env.DB, async () => { other = await a.post([change('task', 'x', 1, { title: 'Dal telefono' })]); });
  const late = await a.post([change('task', 'x', 1, { title: 'Dal PC' })], { db });
  assert.deepEqual(other.data.results[0], { kind: 'task', id: 'x', status: 'ok', rev: 2 });
  assert.deepEqual(late.data.results[0], {
    kind: 'task', id: 'x', status: 'conflict', rev: 2, current: { rev: 2, deleted: false, body: { title: 'Dal telefono' } }
  });
  assert.equal(JSON.parse(s.rows('SELECT body FROM sync_records')[0].body).title, 'Dal telefono');
  assert.deepEqual(s.counters(a.id), { seq: 2, prunedSeq: 0, records: 1, writesDay: '2026-12-11', writes: 2 });
});

test('sincronizzazione: due invii insieme su record diversi: entrano tutti e due, senza rev ripetute', async () => {
  const s = setup();
  const a = account(s);
  let other;
  const db = interleaved(s.env.DB, async () => {
    other = await a.post([change('task', 'p', 0, { title: 'P' }), change('task', 'q', 0, { title: 'Q' })]);
  });
  const late = await a.post([change('task', 'r', 0, { title: 'R' }), change('reward', 's', 0, { text: 'S' })], { db });
  assert.deepEqual(other.data.results.map(r => r.rev), [1, 2]);
  assert.deepEqual(late.data.results.map(r => [r.status, r.rev]), [['ok', 3], ['ok', 4]], 'rilette dopo l\'altro invio');
  assert.equal(late.data.seq, 4);
  assert.deepEqual(s.rows('SELECT id, rev FROM sync_records ORDER BY rev').map(row => row.id + row.rev), ['p1', 'q2', 'r3', 's4']);
  assert.deepEqual(s.counters(a.id), { seq: 4, prunedSeq: 0, records: 4, writesDay: '2026-12-11', writes: 4 }, 'il tentativo andato a vuoto non conta');
  assert.equal(s.rows("SELECT writes FROM sync_accounts WHERE account_id = '*'")[0].writes, 4);
});

test('sincronizzazione: se un altro invio passa sempre prima, dopo 3 tentativi 503 e niente scritto', async () => {
  const s = setup();
  const a = account(s);
  let n = 0;
  const db = interleaved(s.env.DB, async () => { await a.post([change('task', 'altro-' + (++n), 0, { title: 'altro' })]); }, SYNC_LIMITS.attempts);
  const res = await captureLogs(async () => {
    const answer = await a.post([change('task', 'mio', 0, { title: 'mio' })], { db });
    assert.equal(answer.status, 503);
    assert.equal(answer.data.error, SYNC_TEXTS.busy);
  });
  assert.match(res, /troppi invii insieme/);
  assert.equal(n, SYNC_LIMITS.attempts);
  assert.deepEqual(s.rows('SELECT id FROM sync_records ORDER BY rev').map(row => row.id), ['altro-1', 'altro-2', 'altro-3']);
});

/* ---------- Pagine e pulizia ---------- */

test('sincronizzazione: pagine in ordine di rev, con modifiche e cancellazioni tra una pagina e l\'altra', async () => {
  const s = setup();
  const a = account(s);
  for (let start = 0; start < 1100; start += 200) {
    const batch = [];
    for (let i = start; i < Math.min(start + 200, 1100); i++) batch.push(change('task', 'k' + i, 0, { title: 'Attività ' + i }));
    const res = await a.post(batch);
    assert.equal(res.status, 200, res.text);
  }
  const pages = [];
  let page = (await a.get(0)).data;
  pages.push(page);
  assert.equal(page.changes.length, SYNC_LIMITS.page);
  assert.equal(page.more, true);
  assert.equal(page.seq, 1100);

  // Tra la prima e la seconda pagina: due cambi e due cancellazioni, di record già ricevuti e non ancora.
  const revOf = id => s.rows('SELECT rev FROM sync_records WHERE id = ?', id)[0].rev;
  await a.post([
    change('task', 'k9', revOf('k9'), { title: 'cambiata, già ricevuta' }),
    change('task', 'k699', revOf('k699'), { title: 'cambiata, non ancora ricevuta' }),
    change('task', 'k19', revOf('k19'), null),
    change('task', 'k799', revOf('k799'), null)
  ]);

  while (page.more) {
    const since = page.changes[page.changes.length - 1].rev;
    page = (await a.get(since)).data;
    assert.ok(page.changes.every((item, i) => item.rev > since && (i === 0 || item.rev > page.changes[i - 1].rev)), 'in ordine, dopo since');
    assert.equal(page.full, false);
    pages.push(page);
  }
  assert.equal(pages.length, 3);
  const latest = new Map();
  pages.flatMap(p => p.changes).forEach(item => latest.set(item.kind + ':' + item.id, item));
  const stored = s.rows('SELECT kind, id, rev, deleted, body FROM sync_records');
  assert.equal(latest.size, 1100, 'nessun record perso tra una pagina e l\'altra');
  stored.forEach(row => {
    const got = latest.get(row.kind + ':' + row.id);
    assert.deepEqual(got, { kind: row.kind, id: row.id, rev: row.rev, deleted: Boolean(row.deleted), body: row.body === null ? null : JSON.parse(row.body) });
  });
  assert.deepEqual(latest.get('task:k799'), { kind: 'task', id: 'k799', rev: 1104, deleted: true, body: null });
  assert.equal(s.counters(a.id).records, s.rows('SELECT COUNT(*) AS n FROM sync_records')[0].n);
});

test('pulizia oraria: le cancellazioni di oltre 180 giorni se ne vanno; chi è fermo da prima ricomincia da capo', async () => {
  const s = setup();
  const a = account(s);
  await a.post(['a', 'b', 'c', 'd'].map(id => change('task', id, 0, { title: id })));
  await a.post([change('task', 'a', 1, null), change('task', 'b', 2, null)]); // rev 5 e 6, adesso
  s.deps.now = NOW + 10 * DAY;
  await a.post([change('task', 'c', 3, null)]); // rev 7, dieci giorni dopo

  await runCron(s.env, { now: Date.UTC(2027, 5, 8, 9, 0), fetch: s.deps.fetch }); // 179 giorni dopo: ancora niente
  assert.equal(s.rows('SELECT COUNT(*) AS n FROM sync_records')[0].n, 4);

  const at = Date.UTC(2027, 5, 11, 9, 0); // 182 giorni dopo, a un'ora piena
  await runCron(s.env, { now: at, fetch: s.deps.fetch });
  assert.deepEqual(s.rows('SELECT id, rev, deleted FROM sync_records ORDER BY rev'), [{ id: 'd', rev: 4, deleted: 0 }, { id: 'c', rev: 7, deleted: 1 }]);
  assert.deepEqual(s.counters(a.id), { seq: 8, prunedSeq: 6, records: 2, writesDay: '2026-12-21', writes: 1 }, 'la pulizia porta avanti anche il seq');

  s.deps.now = at;
  const stopped = (await a.get(4)).data;
  assert.equal(stopped.full, true, 'fermo prima della rev 6: gli manca una cancellazione tolta');
  assert.equal((await a.get(5)).data.full, true);
  assert.equal((await a.get(6)).data.full, false, 'le cancellazioni tolte le aveva già');
  assert.equal((await a.get(7)).data.full, false);
  const fresh = (await a.get(0)).data;
  assert.equal(fresh.full, true);
  assert.deepEqual(fresh.changes.map(c => [c.id, c.rev, c.deleted]), [['d', 4, false], ['c', 7, true]], 'da capo: tutto quello che il server ha');

  // Un record la cui cancellazione è stata tolta: per il server non c'è più, e rinasce come nuovo.
  let res = await a.post([change('task', 'a', 5, { title: 'di nuovo' })]);
  assert.deepEqual(res.data.results[0], { kind: 'task', id: 'a', status: 'conflict', rev: 0, current: null });
  res = await a.post([change('task', 'a', 0, { title: 'di nuovo' })]);
  assert.deepEqual(res.data.results[0], { kind: 'task', id: 'a', status: 'ok', rev: 9 });
  assert.equal(s.counters(a.id).records, 3);
  assert.equal(s.counters(a.id).prunedSeq, 6);
});

test('pulizia oraria tra la lettura e la scrittura di un invio: l\'invio si rifà e non ricrea la cancellazione tolta', async () => {
  const s = setup();
  const a = account(s);
  await a.post([change('task', 'a', 0, { title: 'a' })]);
  await a.post([change('task', 'a', 1, null)]); // rev 2: una cancellazione, che conta tra i record
  const at = Date.UTC(2027, 5, 11, 9, 0); // 182 giorni dopo, a un'ora piena
  s.deps.now = at;
  await a.get(2); // la sessione segna l'uso di oggi: nell'invio qui sotto il primo batch è la lettura, il secondo la scrittura
  // Lo stesso id rinasce (per esempio la volta dopo di una ripetizione, con l'id ricavato) proprio mentre parte la pulizia
  const db = interleaved(s.env.DB, () => runCron(s.env, { now: at, fetch: s.deps.fetch }));
  let res = await a.post([change('task', 'a', 2, { title: 'di nuovo' })], { db });
  assert.deepEqual(res.data.results[0], { kind: 'task', id: 'a', status: 'conflict', rev: 0, current: null },
    'riletto dopo la pulizia: per il server il record non c\'è più');
  assert.equal(s.rows('SELECT COUNT(*) AS n FROM sync_records')[0].n, 0, 'la cancellazione tolta non torna');
  assert.deepEqual(s.counters(a.id), { seq: 3, prunedSeq: 2, records: 0, writesDay: '2026-12-11', writes: 2 },
    'la pulizia porta avanti il seq: l\'invio letto prima non passa la guardia');
  res = await a.post([change('task', 'a', 0, { title: 'di nuovo' })]);
  assert.deepEqual(res.data.results[0], { kind: 'task', id: 'a', status: 'ok', rev: 4 });
  assert.equal(s.counters(a.id).records, s.rows('SELECT COUNT(*) AS n FROM sync_records')[0].n, 'il conto dei record torna');
});

/* ---------- Limiti ---------- */

test('limiti: tipo, id, op, baseRev, corpo, invio e since; niente scritto', async () => {
  const s = setup();
  const a = account(s);
  const ok = () => change('task', 'buona', 0, { title: 'x' });
  const notJson = await s.call('POST', '/api/sync', { bearer: a.session, body: 'non è JSON' });
  assert.equal(notJson.status, 400);
  const bad = [
    [],
    {},
    { changes: [] },
    { changes: 'no' },
    { changes: Array.from({ length: SYNC_LIMITS.changes + 1 }, (_, i) => change('task', 'n' + i, 0, {})) },
    { changes: [ok(), 'stringa'] },
    { changes: [ok(), change('altro', 'x', 0, {})] },
    { changes: [ok(), change('task', 'con spazi', 0, {})] },
    { changes: [ok(), change('task', 'à', 0, {})] },
    { changes: [ok(), change('task', 'x'.repeat(101), 0, {})] },
    { changes: [ok(), change('task', '', 0, {})] },
    { changes: [ok(), change('task', 'x', 0, {}, { op: 'corto' })] },
    { changes: [ok(), change('task', 'x', 0, {}, { op: 'op con spazi' })] },
    { changes: [ok(), change('task', 'x', 0, {}, { op: 12345678 })] },
    { changes: [ok(), change('task', 'x', -1, {})] },
    { changes: [ok(), change('task', 'x', 1.5, {})] },
    { changes: [ok(), change('task', 'x', '1', {})] },
    { changes: [ok(), change('task', 'x', 0, {}, { deleted: 'sì' })] },
    { changes: [ok(), { op: 'op-senza-corpo', kind: 'task', id: 'x', baseRev: 0 }] },
    { changes: [ok(), change('task', 'x', 0, [1, 2])] },
    { changes: [ok(), change('task', 'x', 0, 'testo')] },
    { changes: [ok(), change('task', 'x', 0, null, { body: { title: 'e anche un corpo' } })] },
    { changes: [ok(), change('task', 'buona', 0, { title: 'due volte' })] }
  ];
  for (const body of bad) {
    const res = await s.call('POST', '/api/sync', { bearer: a.session, body });
    assert.equal(res.status, 400, JSON.stringify(body).slice(0, 80));
    assert.equal(res.data.error, SYNC_TEXTS.invalid);
  }
  assert.equal(s.rows('SELECT COUNT(*) AS n FROM sync_records')[0].n, 0, 'niente scritto');

  // Gli id ammessi, fino a 100 caratteri; il corpo fino a 4 KB in byte (UTF-8), non in caratteri.
  const longId = 'Az09_.:-'.repeat(12) + 'abcd';
  const exact = { t: 'x'.repeat(SYNC_LIMITS.body - 8) }; // {"t":"…"} = 8 caratteri in più
  assert.equal(JSON.stringify(exact).length, SYNC_LIMITS.body);
  let res = await a.post([change('task', longId, 0, exact)]);
  assert.equal(res.status, 200, res.text);
  res = await a.post([change('task', 'grande', 0, { t: 'x'.repeat(SYNC_LIMITS.body - 7) })]);
  assert.equal(res.status, 413);
  assert.equal(res.data.error, SYNC_TEXTS.tooBig);
  res = await a.post([change('task', 'accenti', 0, { t: 'è'.repeat(SYNC_LIMITS.body / 2) })]);
  assert.equal(res.status, 413, '2.048 «è» sono 4.096 byte, più le virgolette');
  res = await s.call('POST', '/api/sync', { bearer: a.session, body: JSON.stringify({ changes: [ok()], pad: 'x'.repeat(SYNC_LIMITS.request) }) });
  assert.equal(res.status, 413, 'un invio oltre 256 KB');
  // In byte, anche senza Content-Length (nota di Codex sulla PR 37): 90.000 «€» sono 270.000 byte, ma meno di 256.000 caratteri.
  res = await s.call('POST', '/api/sync', { bearer: a.session, body: JSON.stringify({ changes: [ok()], pad: '€'.repeat(90000) }) });
  assert.equal(res.status, 413, 'i byte, non i caratteri');
  const streamed = async (text, pieces) => {
    const bytes = new TextEncoder().encode(text);
    const size = Math.ceil(bytes.length / pieces);
    const body = new ReadableStream({
      start(controller) {
        for (let at = 0; at < bytes.length; at += size) controller.enqueue(bytes.slice(at, at + size));
        controller.close();
      }
    });
    const headers = { Authorization: 'Bearer ' + a.session, Origin: APP, 'Content-Type': 'application/json' };
    const response = await handle(new Request(BASE + '/api/sync', { method: 'POST', headers, body, duplex: 'half' }), s.env, s.deps);
    return { status: response.status, data: await response.json() };
  };
  res = await streamed(JSON.stringify({ changes: [ok()], pad: '€'.repeat(90000) }), 50);
  assert.equal(res.status, 413, 'a pezzi, senza Content-Length: si ferma al limite');
  res = await streamed(JSON.stringify({ changes: [change('task', 'a-pezzi', 0, { title: 'Caffè ☕ €€€' })] }), 7);
  assert.deepEqual([res.status, res.data.results[0].status], [200, 'ok'], 'un invio buono a pezzi, anche tagliato a metà di un carattere');
  assert.deepEqual((await a.get(0)).data.changes.find(c => c.id === 'a-pezzi').body, { title: 'Caffè ☕ €€€' });
  assert.equal(s.rows('SELECT COUNT(*) AS n FROM sync_records')[0].n, 2);

  for (const since of ['', 'abc', '-1', '1.5', '1e3', '1'.repeat(16)]) {
    assert.equal((await a.get(since)).status, 400, 'since=' + since);
  }
  assert.equal((await s.call('GET', '/api/sync', { bearer: a.session })).status, 400, 'since manca');
});

test('limiti: record per account (cancellazioni comprese), modifiche al giorno per account e in tutto', async () => {
  let s = setup({ env: { SYNC_MAX_RECORDS: '3' } });
  let a = account(s);
  await a.post([change('task', 'a', 0, {}), change('task', 'b', 0, {})]);
  await a.post([change('task', 'b', 2, null)]);
  assert.equal((await a.post([change('task', 'c', 0, {})])).status, 200, 'il terzo');
  let res = await a.post([change('task', 'a', 1, { title: 'cambio' }), change('task', 'd', 0, {})]);
  assert.equal(res.status, 413);
  assert.equal(res.data.error, SYNC_TEXTS.full);
  assert.equal(JSON.parse(s.rows("SELECT body FROM sync_records WHERE id = 'a'")[0].body).title, undefined, 'niente scritto, nemmeno il cambio');
  assert.equal((await a.post([change('task', 'a', 1, { title: 'cambio' })])).status, 200, 'cambiare quelli che ci sono sì');

  s = setup({ env: { SYNC_MAX_WRITES_PER_ACCOUNT: '5' } });
  a = account(s);
  const five = [1, 2, 3, 4, 5].map(i => change('focus', 'f' + i, 0, { minutes: i }));
  assert.equal((await a.post(five)).status, 200);
  res = await a.post([change('focus', 'f6', 0, { minutes: 6 })]);
  assert.equal(res.status, 429);
  assert.equal(res.data.error, SYNC_TEXTS.tooManyToday);
  res = await a.post([five[0], change('focus', 'f1', 0, { minutes: 9 })].slice(0, 1));
  assert.equal(res.status, 200, 'un invio ripetuto non scrive niente: risponde lo stesso');
  res = await a.post([change('focus', 'f2', 0, { minutes: 9 })]);
  assert.equal(res.data.results[0].status, 'conflict', 'neanche un conflitto');
  s.deps.now = Date.UTC(2026, 11, 12, 0, 1);
  assert.equal((await a.post([change('focus', 'f6', 0, { minutes: 6 })])).status, 200, 'il giorno dopo (UTC) sì');
  assert.deepEqual(s.counters(a.id).writes, 1);

  s = setup({ env: { SYNC_MAX_WRITES_TOTAL: '6' } });
  a = account(s);
  const b = account(s, 'due');
  assert.equal((await a.post([1, 2, 3, 4].map(i => change('task', 'a' + i, 0, {})))).status, 200);
  assert.equal((await b.post([change('task', 'b1', 0, {}), change('task', 'b2', 0, {})])).status, 200);
  res = await b.post([change('task', 'b3', 0, {})]);
  assert.equal(res.status, 429, 'tutto il server');
  assert.equal(s.rows("SELECT writes FROM sync_accounts WHERE account_id = '*'")[0].writes, 6);
  s.deps.now = NOW + DAY;
  assert.equal((await b.post([change('task', 'b3', 0, {})])).status, 200);
});

/* ---------- Account eliminato o dimenticato ---------- */

test('account: eliminarlo o dimenticarlo toglie i suoi dati sincronizzati; quelli degli altri restano', async () => {
  const s = setup();
  const a = account(s);
  const b = account(s, 'due');
  await a.post([change('task', 'a1', 0, { title: 'di A' }), change('task', 'a2', 1, {})].slice(0, 1));
  await b.post([change('task', 'b1', 0, { title: 'di B' })]);
  assert.deepEqual((await s.call('DELETE', '/api/account', { bearer: a.session })).data, { ok: true });
  assert.deepEqual(s.rows('SELECT account_id AS id FROM sync_records').map(row => row.id), [b.id]);
  assert.deepEqual(s.rows("SELECT account_id AS id FROM sync_accounts WHERE account_id != '*'").map(row => row.id), [b.id]);
  assert.equal((await a.get(0)).status, 401);
  assert.equal((await b.get(0)).data.changes.length, 1);

  // Dimenticato: nessuna sessione e nessun accesso da un anno.
  const c = account(s, 'tre');
  await c.post([change('task', 'c1', 0, { title: 'di C' })]);
  s.env.DB.prepare('DELETE FROM account_sessions WHERE account_id = ?').bind(c.id).runNow();
  s.env.DB.prepare('UPDATE accounts SET seen_at = ? WHERE id = ?').bind(NOW - 400 * DAY, c.id).runNow();
  await runCron(s.env, { now: Date.UTC(2026, 11, 11, 10, 0), fetch: s.deps.fetch });
  assert.deepEqual(s.rows('SELECT account_id AS id FROM sync_records').map(row => row.id), [b.id]);
  assert.equal(s.rows('SELECT COUNT(*) AS n FROM sync_accounts WHERE account_id = ?', c.id)[0].n, 0);
  assert.equal(s.rows('SELECT COUNT(*) AS n FROM accounts WHERE id = ?', c.id)[0].n, 0);
});

test('account eliminato mentre un invio è in corso: l\'invio non scrive niente e non lascia dati', async () => {
  const s = setup();
  const a = account(s);
  const other = a.session;
  const db = interleaved(s.env.DB, async () => {
    assert.equal((await s.call('DELETE', '/api/account', { bearer: other })).status, 200);
  });
  const res = await a.post([change('task', 'tardi', 0, { title: 'tardi' })], { db });
  assert.equal(res.status, 401);
  assert.equal(res.data.error, ACCOUNT_TEXTS.signedOut);
  assert.equal(s.rows('SELECT COUNT(*) AS n FROM sync_records')[0].n, 0);
  assert.equal(s.rows("SELECT COUNT(*) AS n FROM sync_accounts WHERE account_id != '*'")[0].n, 0);
});

/* ---------- Schema e log ---------- */

test('schema.sql: applicato due volte non cambia niente (solo aggiunte); una rev non si ripete nell\'account', () => {
  const sql = readFileSync(SCHEMA, 'utf8');
  const db = new DatabaseSync(':memory:');
  db.exec(sql);
  db.prepare("INSERT INTO sync_accounts (account_id, tag, seq, created_at) VALUES ('acc', 'segno', 2, 1)").run();
  db.prepare("INSERT INTO sync_records (account_id, kind, id, rev, body, updated_at) VALUES ('acc', 'task', 'x', 1, '{}', 1)").run();
  db.exec(sql);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM sync_records').get().n, 1);
  assert.equal(db.prepare('SELECT seq FROM sync_accounts').get().seq, 2);
  const indexes = db.prepare("SELECT name FROM sqlite_master WHERE type = 'index' AND tbl_name = 'sync_records' AND sql IS NOT NULL").all().map(row => row.name).sort();
  assert.deepEqual(indexes, ['sync_records_deleted', 'sync_records_rev']);
  assert.throws(() => db.prepare("INSERT INTO sync_records (account_id, kind, id, rev, body, updated_at) VALUES ('acc', 'task', 'y', 1, '{}', 1)").run(), /UNIQUE/);
  db.prepare("INSERT INTO sync_records (account_id, kind, id, rev, body, updated_at) VALUES ('altro', 'task', 'y', 1, '{}', 1)").run();
  assert.throws(() => db.prepare("INSERT INTO sync_records (account_id, kind, id, rev, deleted, body, updated_at) VALUES ('acc', 'task', 'z', 3, 1, '{}', 1)").run(), /CHECK/, 'una cancellazione non ha corpo');
  assert.throws(() => db.prepare("INSERT INTO sync_records (account_id, kind, id, rev, updated_at) VALUES ('acc', 'task', 'z', 3, 1)").run(), /CHECK/, 'un record sì');
  const plan = db.prepare('EXPLAIN QUERY PLAN SELECT account_id FROM sync_records WHERE deleted = 1 AND updated_at < ?').all(5).map(row => row.detail).join(' ');
  assert.match(plan, /sync_records_deleted/, 'la pulizia legge solo le cancellazioni');
});

test('log: nella sincronizzazione non finisce nessun corpo, id, account o sessione', async () => {
  const s = setup();
  const a = account(s);
  const secret = 'segreto-' + randomBytes(8).toString('hex');
  const logs = await captureLogs(async () => {
    await a.post([change('task', secret, 0, { title: secret })]);
    await a.post([change('task', secret, 0, { title: secret })]);
    await s.call('POST', '/api/sync', { bearer: a.session, body: { changes: [change('task', secret + ' x', 0, { title: secret })] } });
    await a.post([change('task', 'grande-' + secret, 0, { t: secret.repeat(400) })]);
    let n = 0;
    const db = interleaved(s.env.DB, async () => { await a.post([change('task', 'z' + (++n), 0, { title: secret })]); }, SYNC_LIMITS.attempts);
    await a.post([change('task', 'tardi-' + secret, 0, { title: secret })], { db });
    const broken = { prepare: sql => s.env.DB.prepare(sql), batch: async () => { throw new Error('database non disponibile: ' + secret); } };
    const res = await a.post([change('task', secret, 1, { title: secret })], { db: broken });
    assert.equal(res.status, 500);
    await a.get(0);
  });
  assert.match(logs, /troppi invii insieme/);
  assert.match(logs, /Errore interno: Error/);
  for (const value of [secret, a.id, a.session]) assert.ok(!logs.includes(value), 'nessun valore nei log');
});
