/*
 * Sincronizzazione con più dispositivi (P-002, passo 5b; app-attivita/docs/sincronizzazione.md, «Prove»): i moduli
 * dell'app che servono (js/sync.js e quelli dei dati) caricati in Node, e il server vero (handle(), con SQLite in memoria
 * al posto di D1). Ogni dispositivo ha i suoi dati e il suo stato della sincronizzazione, e può restare senza internet o
 * perdere una risposta. Prima i casi della specifica, poi tre dispositivi con 500 operazioni a caso e 20 semi fissi:
 * alla fine, dopo una sincronizzazione di tutti, i dati sono identici, coerenti e uguali a quelli del server.
 * Le sessioni si scrivono direttamente nel database, come in sync.test.mjs.
 */
import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { handle, runCron } from '../src/index.js';
import { createD1 } from './helpers/d1.mjs';

const SCHEMA = fileURLToPath(new URL('../schema.sql', import.meta.url));
const APP_JS = fileURLToPath(new URL('../../app-attivita/js/', import.meta.url));
const MODULES = ['utils.js', 'repeat.js', 'steps.js', 'note.js', 'lists.js', 'tasks.js', 'points.js', 'focus.js', 'challenges.js', 'rewards.js', 'shop.js', 'storage.js', 'sync.js'];
globalThis.window = globalThis; // i moduli dell'app si appendono a window.Aura
MODULES.forEach(file => vm.runInThisContext(readFileSync(APP_JS + file, 'utf8'), { filename: 'app-attivita/js/' + file }));
const { sync: S, storage, points: P, tasks: T, focus: F, rewards: RW, shop: SH, challenges: C, steps: ST, note: NT, lists: LS, utils } = globalThis.Aura;

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const NOW = Date.UTC(2026, 11, 11, 9, 30);
const BASE = 'https://aura.test';
const APP = 'https://mirionick.github.io';
const sha256 = text => createHash('sha256').update(text).digest('hex');
const own = (map, key) => (Object.prototype.hasOwnProperty.call(map, key) ? map[key] : undefined);

/** Il server vero con un database nuovo. `account(nome)` dà una sessione nuova di quell'account e le due chiamate. */
function server(extra = {}) {
  // Senza i limiti di modifiche al giorno: le prove ne fanno molte più di una persona, tutte nello stesso giorno.
  const env = { DB: createD1(SCHEMA), ALLOWED_ORIGINS: APP, SYNC_MAX_WRITES_PER_ACCOUNT: '10000000', SYNC_MAX_WRITES_TOTAL: '10000000', ...extra };
  const deps = { now: NOW, fetch: async () => { throw new Error('nessuna chiamata esterna nei test'); } };
  async function call(method, path, session, body) {
    const headers = new Headers({ Authorization: 'Bearer ' + session, Origin: APP });
    if (body !== undefined) headers.set('Content-Type', 'application/json');
    const response = await handle(new Request(BASE + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }), env, deps);
    const text = await response.text();
    let data = null;
    try { data = JSON.parse(text); } catch (err) { data = null; }
    return { ok: response.ok, status: response.status, data };
  }
  function account(name) {
    const id = sha256('account:' + name);
    const session = 'aura.' + randomBytes(32).toString('base64url');
    env.DB.prepare("INSERT OR IGNORE INTO accounts (id, provider, created_at, seen_at) VALUES (?, 'google', ?, ?)").bind(id, NOW, NOW).runNow();
    env.DB.prepare('INSERT INTO account_sessions (hash, account_id, created_at, expires_at, used_at) VALUES (?, ?, ?, ?, ?)')
      .bind(sha256('session:' + session), id, NOW, NOW + 400 * DAY, NOW).runNow();
    return { id, get: since => call('GET', '/api/sync?since=' + since, session), post: changes => call('POST', '/api/sync', session, { changes }) };
  }
  const rows = (sql, ...params) => env.DB.query(sql, ...params);
  return { env, deps, account, rows };
}

/** Le sfide al passo, come fa app.js dopo ogni modifica e dopo ogni sincronizzazione (withChallenges). */
function withChallenges(state, now) {
  const result = C.refresh(state.stats, state.tasks, now);
  return result.stats === state.stats ? state : { ...state, stats: result.stats };
}

/** Quante volte sono successe le cose difficili, per controllare che la prova a caso le faccia davvero. */
const counts = { conflicts: 0, lost: 0, dropped: 0, races: 0 };

/**
 * Un dispositivo: i suoi dati, il suo localStorage (finto), la sua rete, il suo account (null = senza accesso).
 * `lose`: il prossimo invio arriva al server, che scrive, ma la risposta si perde. `drop`: il prossimo invio non arriva
 * al server. `before`: una funzione che parte una volta, subito prima del prossimo invio (un altro dispositivo che scrive
 * proprio in quel momento, tra la lettura e l'invio di questo).
 */
function device(account, state = storage.emptyState()) {
  const store = new Map();
  const area = { getItem: key => (store.has(key) ? store.get(key) : null), setItem: (key, value) => { store.set(key, String(value)); }, removeItem: key => { store.delete(key); } };
  const offline = { ok: false, status: 0, data: null };
  const dev = { account, area, state, online: true, lose: false, drop: false, before: null, now: NOW };
  dev.ctx = {
    get: async since => (dev.online && dev.account ? dev.account.get(since) : offline),
    post: async changes => {
      if (!dev.online || !dev.account) return offline;
      if (dev.before) {
        const before = dev.before;
        dev.before = null;
        await before();
      }
      if (dev.drop) {
        dev.drop = false;
        counts.dropped++;
        return offline;
      }
      const response = await dev.account.post(changes);
      if (response.ok) counts.conflicts += response.data.results.filter(item => item.status === 'conflict').length;
      if (!dev.lose) return response;
      dev.lose = false;
      counts.lost++;
      return offline;
    },
    getState: () => dev.state,
    setState: next => {
      dev.state = withChallenges(next, dev.now);
      return true;
    },
    loadSync: () => S.load(area),
    saveSync: sync => S.save(sync, area),
    now: () => dev.now
  };
  dev.sync = options => S.run(dev.ctx, options);
  dev.apply = change => { dev.state = withChallenges({ ...dev.state, ...change }, dev.now); };
  return dev;
}

/* ---------- Le azioni, come le fa l'app ---------- */

function add(dev, title, extra = {}) {
  const task = T.createTask({ title, duration: 30, energy: 'medium', date: null, time: null, repeat: null, ...extra }, dev.now);
  dev.apply({ tasks: dev.state.tasks.concat(task) });
  return task.id;
}
const find = (dev, id) => dev.state.tasks.find(task => task.id === id);
function edit(dev, id, change) {
  dev.apply({ tasks: T.updateTask(dev.state.tasks, id, { ...T.editableFields(find(dev, id)), ...change }).tasks });
}
function toggle(dev, id, done) {
  const known = new Set(dev.state.tasks.map(task => task.id));
  const result = P.setDone(dev.state, id, done, dev.now);
  dev.apply({ tasks: dev.old ? result.tasks.map(task => (known.has(task.id) ? task : bornBefore(task))) : result.tasks, stats: result.stats });
}
/**
 * La volta dopo come la crea una versione dell'app di prima, che non conosce i passi (P-009), la nota (P-010) né la lista
 * (P-013): senza i tre campi. `dev.old`: il dispositivo completa così. Il resto resta quello di oggi, recupero compreso:
 * alla prima sincronizzazione, qui o altrove, la volta dopo riprende i campi da quella da cui è nata.
 */
function bornBefore(task) {
  const { steps, note, list, ...rest } = task;
  return rest;
}
const remove = (dev, id) => dev.apply({ tasks: T.removeTask(dev.state.tasks, id).tasks });

/** I dati in una forma da confrontare: elenchi per id, chiavi in ordine. */
function content(state) {
  const byId = list => list.slice().sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const stats = { ...state.stats, focusLog: byId(state.stats.focusLog), spent: byId(state.stats.spent), shop: byId(state.stats.shop) };
  return S.canonical({ tasks: byId(state.tasks), lists: byId(state.lists), rewards: byId(state.rewards), stats, look: state.look });
}
const titles = dev => dev.state.tasks.map(task => task.title).sort();

/** Tutti con la rete, poi tre giri di sincronizzazione: ognuno deve finire bene. */
async function settleAll(devices) {
  devices.forEach(dev => { dev.online = true; dev.lose = false; });
  for (let round = 0; round < 3; round++) {
    for (const dev of devices) assert.equal((await dev.sync()).status, 'ok');
  }
}

/* ---------- Casi della specifica ---------- */

test('modifiche senza internet: campi diversi restano tutti, sullo stesso campo vince chi arriva dopo', async () => {
  const srv = server();
  const acc = srv.account('uno');
  const one = device(acc);
  const two = device(acc);
  const a = add(one, 'Spesa');
  const b = add(one, 'Posta');
  await one.sync();
  await two.sync();
  one.online = false;
  two.online = false;
  edit(one, a, { title: 'Spesa grande' });
  edit(one, b, { title: 'Posta dal primo' });
  edit(two, a, { duration: 90 });
  edit(two, b, { title: 'Posta dal secondo' });
  one.online = true;
  await one.sync();
  two.online = true;
  await two.sync();
  await one.sync();
  for (const dev of [one, two]) {
    assert.deepEqual([find(dev, a).title, find(dev, a).duration, find(dev, b).title], ['Spesa grande', 90, 'Posta dal secondo']);
  }
  assert.equal(content(one.state), content(two.state));
});

test('cancellazione contro modifica: vince la cancellazione, in tutti e due gli ordini', async () => {
  for (const deleteFirst of [true, false]) {
    const srv = server();
    const acc = srv.account('uno');
    const one = device(acc);
    const two = device(acc);
    const a = add(one, 'Da cancellare');
    add(one, 'Resta');
    await one.sync();
    await two.sync();
    remove(one, a);
    edit(two, a, { title: 'Cambiata intanto' });
    const order = deleteFirst ? [one, two, one] : [two, one, two];
    for (const dev of order) await dev.sync();
    assert.deepEqual([titles(one), titles(two)], [['Resta'], ['Resta']], 'cancellazione per prima: ' + deleteFirst);
  }
});

test('completare, annullare e ricompletare su dispositivi diversi: i punti tornano giusti', async () => {
  const srv = server();
  const acc = srv.account('uno');
  const one = device(acc);
  const two = device(acc);
  const a = add(one, 'Spesa');
  await one.sync();
  await two.sync();
  toggle(one, a, true);
  await one.sync();
  await two.sync();
  assert.ok(own(two.state.stats.done, a), 'il completamento arriva');
  assert.equal(two.state.stats.totalPoints, one.state.stats.totalPoints);
  two.now += 10 * MINUTE;
  toggle(two, a, false);
  await two.sync();
  await one.sync();
  assert.equal(find(one, a).done, false);
  assert.equal(own(one.state.stats.done, a), undefined, 'l\'annullamento arriva');
  one.now += 20 * MINUTE;
  toggle(one, a, true);
  await one.sync();
  await two.sync();
  for (const dev of [one, two]) {
    assert.equal(own(dev.state.stats.done, a).at, one.now);
    assert.deepEqual(dev.state.stats.legacy, P.emptyLegacy(), 'niente nei dati di prima: nessun punto contato due volte');
  }
  assert.equal(content(one.state), content(two.state));
});

test('la stessa ripetizione completata su due dispositivi senza internet: una sola volta dopo', async () => {
  const srv = server();
  const acc = srv.account('uno');
  const one = device(acc);
  const two = device(acc);
  const today = utils.todayISO(NOW);
  const run = add(one, 'Corsa', { date: today, repeat: { every: 'day' } });
  await one.sync();
  await two.sync();
  one.online = false;
  two.online = false;
  toggle(one, run, true);
  two.now += 5 * MINUTE;
  toggle(two, run, true);
  assert.equal(one.state.tasks.length, 2);
  assert.equal(one.state.tasks[1].id, two.state.tasks[1].id, 'la volta dopo ha lo stesso id sui due dispositivi');
  await settleAll([one, two]);
  for (const dev of [one, two]) {
    const series = dev.state.tasks.filter(task => task.seriesId === run);
    assert.deepEqual(series.map(task => [task.date, task.done]), [[today, true], [utils.addDays(today, 1), false]]);
    assert.equal(Object.keys(dev.state.stats.done).length, 1, 'un completamento solo');
  }
  assert.equal(content(one.state), content(two.state));
});

test('la volta dopo completata senza internet resta completata, anche se un altro dispositivo l\'aveva già creata', async () => {
  const srv = server();
  const acc = srv.account('uno');
  const phone = device(acc);
  const pc = device(acc);
  const run = add(phone, 'Corsa', { date: utils.todayISO(NOW), repeat: { every: 'day' } });
  await phone.sync();
  await pc.sync();
  phone.online = false;
  toggle(phone, run, true); // oggi, senza internet: nasce la volta di domani
  const tomorrow = phone.state.tasks.find(task => task.seriesId === run && !task.done).id;
  pc.now += 5 * MINUTE;
  toggle(pc, run, true); // anche il PC completa quella di oggi: nasce la stessa volta di domani, con lo stesso id
  assert.ok(find(pc, tomorrow), 'lo stesso id');
  await pc.sync();
  phone.now += DAY;
  toggle(phone, tomorrow, true); // domani, ancora senza internet, il telefono completa anche quella
  await settleAll([phone, pc]);
  for (const dev of [phone, pc]) {
    assert.deepEqual([find(dev, tomorrow).done, find(dev, tomorrow).completedAt], [true, phone.now], 'il completamento resta');
    assert.equal(own(dev.state.stats.done, tomorrow).at, phone.now, 'e i suoi punti');
    assert.equal(dev.state.tasks.filter(task => task.seriesId === run && !task.done).length, 1, 'una sola volta da fare');
  }
  assert.equal(content(phone.state), content(pc.state));
});

test('primo accesso con lo stesso backup su due telefoni, e con dati diversi', async () => {
  const backup = device(null);
  ['Uno', 'Due', 'Tre'].forEach(title => add(backup, title));
  toggle(backup, backup.state.tasks[0].id, true);
  backup.apply({ rewards: RW.addReward(backup.state.rewards, { title: 'Cinema', emoji: '🎬', cost: 10 }, NOW).rewards });
  backup.apply({ stats: F.addMinutes(backup.state.stats, utils.todayISO(NOW), 25).stats });
  backup.apply({ stats: RW.redeem(backup.state, backup.state.rewards[0].id, NOW).stats });
  const file = JSON.stringify(backup.state); // lo stesso backup importato su due telefoni
  const srv = server();
  const acc = srv.account('uno');
  const one = device(acc, storage.parse(file));
  const two = device(acc, storage.parse(file));
  add(two, 'Solo sul secondo');
  const first = await one.sync();
  assert.deepEqual([first.status, first.joined], ['ok', { here: 3, account: 0 }]);
  const second = await two.sync();
  assert.deepEqual([second.status, second.joined], ['ok', { here: 1, account: 3 }]);
  await settleAll([one, two]);
  assert.deepEqual(titles(one), ['Due', 'Solo sul secondo', 'Tre', 'Uno']);
  assert.equal(content(one.state), content(two.state));
  assert.equal(one.state.stats.totalPoints, backup.state.stats.totalPoints, 'niente punti contati due volte');
  assert.equal(one.state.stats.spent.length, 1);
  assert.equal(one.state.stats.focusLog.length, 1);
});

test('«Esci» e rientro con lo stesso account: si riparte dalla base, le modifiche fatte intanto arrivano', async () => {
  const srv = server();
  const one = device(srv.account('uno'));
  const two = device(srv.account('uno'));
  const a = add(one, 'Spesa');
  await one.sync();
  await two.sync();
  one.account = null; // «Esci»: la base resta
  edit(one, a, { title: 'Cambiata senza accesso' });
  add(one, 'Nuova senza accesso');
  edit(two, a, { duration: 45 });
  await two.sync();
  one.account = srv.account('uno'); // rientro: sessione nuova, stesso account
  const result = await one.sync();
  assert.deepEqual([result.status, result.joined], ['ok', null], 'nessuna domanda, nessun primo accesso');
  await two.sync();
  for (const dev of [one, two]) {
    assert.deepEqual([find(dev, a).title, find(dev, a).duration], ['Cambiata senza accesso', 45]);
    assert.equal(dev.state.tasks.length, 2);
  }
});

test('un altro account: la sincronizzazione si ferma e chiede; con «Unisci» parte il primo accesso', async () => {
  const srv = server();
  const phone = device(srv.account('uno'));
  add(phone, 'Del primo account');
  await phone.sync();
  const pc = device(srv.account('due'));
  add(pc, 'Del secondo account');
  await pc.sync();
  const before = srv.rows('SELECT COUNT(*) AS n FROM sync_records')[0].n;
  phone.account = srv.account('due');
  const result = await phone.sync();
  assert.equal(result.status, 'otherAccount');
  assert.equal(srv.rows('SELECT COUNT(*) AS n FROM sync_records')[0].n, before, 'niente mandato al secondo account');
  assert.deepEqual(titles(phone), ['Del primo account'], 'niente unito');
  const joined = await phone.sync({ join: true });
  assert.deepEqual([joined.status, joined.joined], ['ok', { here: 1, account: 1 }]);
  await pc.sync();
  assert.deepEqual(titles(pc), ['Del primo account', 'Del secondo account']);
  assert.equal(content(phone.state), content(pc.state));
});

test('un dispositivo fermo oltre 180 giorni ricomincia da capo, e la cancellazione tolta dal server non si perde', async () => {
  const srv = server();
  const acc = srv.account('uno');
  const old = device(acc);
  const other = device(acc);
  const a = add(old, 'Cancellata dall\'altro');
  add(old, 'Resta');
  await old.sync();
  await other.sync();
  remove(other, a);
  await other.sync();
  await runCron(srv.env, { now: NOW + 181 * DAY + 30 * MINUTE, fetch: srv.deps.fetch }); // la pulizia delle 10:00
  assert.equal(srv.rows("SELECT COUNT(*) AS n FROM sync_records WHERE deleted = 1")[0].n, 0, 'cancellazione tolta');
  assert.ok(srv.rows('SELECT pruned_seq AS p FROM sync_accounts WHERE account_id = ?', acc.id)[0].p > 0);
  add(old, 'Nuova del fermo');
  const result = await old.sync();
  assert.equal(result.status, 'ok');
  assert.deepEqual(titles(old), ['Nuova del fermo', 'Resta']);
  await other.sync();
  assert.equal(content(old.state), content(other.state));
});

test('risposta persa e invio ripetuto, anche dopo una modifica di un altro dispositivo allo stesso campo', async () => {
  const srv = server();
  const acc = srv.account('uno');
  const one = device(acc);
  const two = device(acc);
  const a = add(one, 'Spesa');
  await one.sync();
  await two.sync();
  edit(one, a, { title: 'Dal primo' });
  one.lose = true;
  assert.equal((await one.sync()).status, 'offline');
  edit(two, a, { title: 'Dal secondo, dopo' });
  await two.sync();
  const seq = srv.rows('SELECT seq FROM sync_accounts WHERE account_id = ?', acc.id)[0].seq;
  await one.sync(); // rimanda la modifica uguale: il server la riconosce e non scrive niente
  assert.equal(srv.rows('SELECT seq FROM sync_accounts WHERE account_id = ?', acc.id)[0].seq, seq);
  assert.deepEqual([find(one, a).title, find(two, a).title], ['Dal secondo, dopo', 'Dal secondo, dopo']);
});

test('l\'ora cambiata su un dispositivo e gli avvisi sull\'altro restano tutti e due', async () => {
  const srv = server();
  const acc = srv.account('uno');
  const one = device(acc);
  const two = device(acc);
  const a = add(one, 'Medico', { date: utils.todayISO(NOW), time: '09:00' });
  await one.sync();
  await two.sync();
  one.online = false;
  two.online = false;
  edit(one, a, { time: '10:00' });
  edit(two, a, { alerts: 3 });
  await settleAll([one, two]);
  for (const dev of [one, two]) assert.deepEqual([find(dev, a).time, find(dev, a).alerts], ['10:00', 3]);
});

test('30 premi aggiunti senza internet su ognuno di due dispositivi: alla fine 60 su tutti e due', async () => {
  const srv = server();
  const acc = srv.account('uno');
  const one = device(acc);
  const two = device(acc);
  await one.sync();
  await two.sync();
  for (const dev of [one, two]) {
    dev.online = false;
    for (let i = 0; i < 30; i++) dev.apply({ rewards: RW.addReward(dev.state.rewards, { title: 'Premio ' + i, emoji: '🎁', cost: 10 + i }, NOW + i).rewards });
    assert.equal(RW.canAdd(dev.state.rewards), false);
  }
  await settleAll([one, two]);
  assert.deepEqual([one.state.rewards.length, two.state.rewards.length], [60, 60]);
  assert.equal(content(one.state), content(two.state));
});

test('la nota: va agli altri dispositivi, vince chi la cambia, e la volta dopo nata altrove senza il campo la riprende', async () => {
  const srv = server();
  const acc = srv.account('uno');
  const phone = device(acc);
  const pc = device(acc);
  const today = utils.todayISO(NOW);
  const run = add(phone, 'Corsa', { date: today, repeat: { every: 'day' }, note: 'Scarpe nuove\nhttps://example.com/percorso' });
  const call = add(phone, 'Telefonata', { note: 'Chiedere di Anna' });
  await phone.sync();
  await pc.sync();
  assert.deepEqual([find(pc, run).note, find(pc, call).note], ['Scarpe nuove\nhttps://example.com/percorso', 'Chiedere di Anna']);
  // Senza internet: la nota cambiata qui e il titolo cambiato là restano tutti e due; la nota tolta qui resta tolta
  phone.online = false;
  edit(phone, call, { note: 'Chiedere di Anna, interno 12' });
  edit(pc, call, { title: 'Telefonata al Comune' });
  edit(phone, run, { note: '' });
  await pc.sync();
  await settleAll([phone, pc]);
  for (const dev of [phone, pc]) {
    assert.deepEqual([find(dev, call).title, find(dev, call).note, find(dev, run).note], ['Telefonata al Comune', 'Chiedere di Anna, interno 12', '']);
  }
  // Una versione di prima completa la corsa: la volta dopo nasce senza il campo, ma la nota è vuota e non torna quella vecchia
  pc.old = true;
  toggle(pc, run, true);
  const second = pc.state.tasks.find(task => task.seriesId === run && !task.done);
  assert.equal('note' in second, false, 'la versione di prima non la conosce');
  await settleAll([pc, phone]);
  assert.equal(NT.of(find(phone, second.id)), '');
  // Con una nota scritta, invece, la volta ancora dopo la riprende, su tutti e due
  edit(phone, second.id, { note: 'Portare l\'acqua' });
  await settleAll([phone, pc]);
  toggle(pc, second.id, true);
  await settleAll([pc, phone]);
  for (const dev of [phone, pc]) {
    const third = dev.state.tasks.find(task => task.seriesId === run && !task.done);
    assert.equal(third.note, 'Portare l\'acqua');
  }
  assert.equal(content(phone.state), content(pc.state));
});

test('la nota che porta l\'attività oltre i 4 KB: resta intera qui, non parte, e torna a sincronizzarsi quando si accorcia', async () => {
  const srv = server();
  const acc = srv.account('uno');
  const phone = device(acc);
  const pc = device(acc);
  const steps = Array.from({ length: 20 }, (_, i) => ({ id: 's' + String(i).padStart(7, '0'), title: 'Passo ' + i + ' ' + 'x'.repeat(70), done: false }));
  const id = add(phone, 'Trasloco', { note: 'Corta', steps });
  await phone.sync();
  await pc.sync();
  const long = '私'.repeat(NT.LIMITS.max); // 1000 caratteri, 3000 byte
  edit(phone, id, { note: long });
  assert.equal(S.fits(find(phone, id)), false);
  const result = await phone.sync();
  assert.deepEqual([result.status, find(phone, id).note], ['ok', long], 'qui resta intera');
  await pc.sync();
  assert.equal(find(pc, id).note, 'Corta', 'di là resta quella di prima, non una nota tagliata');
  edit(phone, id, { note: long.slice(0, 200) });
  await settleAll([phone, pc]);
  assert.equal(find(pc, id).note, long.slice(0, 200));
  assert.equal(content(phone.state), content(pc.state));
});

test('le liste: la stessa creata su due dispositivi è una sola, nome e colore si uniscono, eliminata resta eliminata', async () => {
  const srv = server();
  const acc = srv.account('uno');
  const phone = device(acc);
  const pc = device(acc);
  const today = utils.todayISO(NOW);
  const make = (dev, name, color) => {
    const { lists, list } = LS.addList(dev.state.lists, { name, color }, dev.now, dev.state.tasks);
    dev.apply({ lists });
    return list.id;
  };
  const update = (dev, id, change) => {
    const { name, color } = LS.find(dev.state.lists, id);
    dev.apply({ lists: LS.updateList(dev.state.lists, id, { name, color, ...change }).lists });
  };
  const named = dev => dev.state.lists.map(list => list.name + ' ' + list.color).sort();
  // Senza internet, «Casa» su tutti e due: lo stesso id, quindi una lista sola con le attività dell'uno e dell'altro
  const casa = make(phone, 'Casa', 'orange');
  assert.equal(make(pc, 'casa', 'orange'), casa);
  const lavoro = make(phone, 'Lavoro', 'blue');
  const plants = add(phone, 'Annaffiare', { date: today, repeat: { every: 'day' }, list: casa });
  const laundry = add(pc, 'Bucato', { list: casa });
  await phone.sync();
  await pc.sync();
  await settleAll([phone, pc]);
  for (const dev of [phone, pc]) {
    assert.deepEqual([named(dev).length, LS.openCounts(dev.state.lists, dev.state.tasks).get(casa)], [2, 2]);
  }
  // Il nome cambiato qui e il colore cambiato là restano tutti e due; la lista di un'attività è un campo come gli altri
  update(phone, casa, { name: 'Famiglia' });
  update(pc, casa, { color: 'pink' });
  edit(phone, laundry, { list: lavoro });
  edit(pc, laundry, { title: 'Bucato bianco' });
  await settleAll([phone, pc]);
  for (const dev of [phone, pc]) {
    assert.deepEqual(named(dev), ['Famiglia pink', 'Lavoro blue']);
    assert.deepEqual([find(dev, laundry).title, find(dev, laundry).list], ['Bucato bianco', lavoro]);
  }
  // Una versione di prima completa la ripetizione: la volta dopo nasce senza la lista, e la riprende
  pc.old = true;
  toggle(pc, plants, true);
  const second = pc.state.tasks.find(task => task.seriesId === plants && !task.done);
  assert.equal('list' in second, false, 'la versione di prima non la conosce');
  await settleAll([pc, phone]);
  assert.equal(find(phone, second.id).list, casa);
  // Eliminata qui e cambiata là: vince la cancellazione. L'attività resta, e tiene l'id di una lista che non c'è più
  dropList(phone, casa);
  update(pc, casa, { name: 'Casa mia' });
  await settleAll([phone, pc]);
  for (const dev of [phone, pc]) {
    assert.deepEqual(named(dev), ['Lavoro blue']);
    assert.deepEqual([find(dev, second.id).list, LS.ofTask(dev.state.lists, find(dev, second.id))], [casa, null]);
  }
  assert.equal(content(phone.state), content(pc.state));
});
const dropList = (dev, id) => dev.apply({ lists: LS.removeList(dev.state.lists, id).lists });

/* ---------- Convergenza ---------- */

/** Numeri a caso ripetibili (mulberry32). */
function randomFrom(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const isOccurrenceId = id => /_\d{8}$/.test(id) || id.startsWith('r-');
const byId = (a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

/**
 * I passi di un'attività cambiati come nel foglio (P-009): qualcuno tolto, spunte e titoli cambiati, uno nuovo in un punto
 * a caso (Invio a metà elenco), al massimo 10. Gli id nuovi vengono dal seme, così la prova resta ripetibile.
 */
function randomSteps(task, random) {
  const list = ST.of(task).filter(() => random() >= 0.15).map(item => ({ ...item }));
  list.forEach(item => {
    if (random() < 0.3) item.done = !item.done;
    if (random() < 0.2) item.title = 'Passo ' + Math.floor(random() * 1000);
  });
  if (list.length < 10 && random() < 0.7) {
    let id;
    do {
      id = 's' + String(Math.floor(random() * 1e7)).padStart(7, '0');
    } while (list.some(item => item.id === id));
    list.splice(Math.floor(random() * (list.length + 1)), 0, { id, title: 'Passo ' + Math.floor(random() * 1000), done: false });
  }
  return list;
}

/** Una nota a caso (P-010), già ripulita come fa il foglio: a volte vuota (tolta a mano), a volte con un link e un a capo. */
function randomNote(random) {
  const roll = random();
  if (roll < 0.2) return '';
  const text = 'Nota ' + Math.floor(random() * 1000);
  return NT.clean(roll < 0.5 ? text : text + '\nhttps://example.com/' + Math.floor(random() * 100));
}

/**
 * Le liste (P-013) cambiate a caso da «Le tue liste»: una nuova con uno di sei nomi (così due dispositivi creano spesso la
 * stessa), un nome o un colore cambiato, una eliminata.
 */
function randomLists(dev, random) {
  const { lists, tasks } = dev.state;
  const names = ['Casa', 'Lavoro', 'Studio', 'Spesa', 'Palestra', 'Viaggi'];
  const pick = list => list[Math.floor(random() * list.length)];
  const color = () => pick(LS.LISTS.colors).key;
  const roll = random();
  if (roll < 0.45 || !lists.length) {
    dev.apply({ lists: LS.addList(lists, { name: pick(names), color: color() }, dev.now, tasks).lists });
    return;
  }
  const list = pick(lists.slice().sort(byId).slice(0, 3));
  if (roll < 0.8) {
    dev.apply({ lists: LS.updateList(lists, list.id, random() < 0.5 ? { name: list.name, color: color() } : { name: pick(names) + ' ' + Math.floor(random() * 9), color: list.color }).lists });
  } else {
    dropList(dev, list.id);
  }
}

/**
 * Un'azione a caso su `dev`, come la farebbe una persona. Metà delle volte tocca una delle quattro attività con l'id più
 * basso, le stesse su tutti i dispositivi: così due dispositivi cambiano spesso le stesse cose. `deleted` raccoglie gli
 * id delle attività tolte. `extra.steps`, `extra.note` ed `extra.list` danno i numeri dei passi (P-009), delle note (P-010) e
 * delle liste (P-013) cambiati, a parte: le altre azioni restano quelle di prima, con gli stessi numeri.
 */
function randomAction(dev, random, deleted, extra) {
  if (extra.list() < 0.12) randomLists(dev, extra.list);
  const { lists } = dev.state;
  const someList = () => (lists.length && extra.list() < 0.85 ? lists[Math.floor(extra.list() * lists.length)].id : null);
  const pick = list => list[Math.floor(random() * list.length)];
  const tasks = dev.state.tasks;
  const pickTask = () => (random() < 0.5 ? pick(tasks.slice().sort(byId).slice(0, 4)) : pick(tasks));
  const today = utils.todayISO(dev.now);
  const roll = random();
  if (roll < 0.2 || !tasks.length) {
    const kind = random();
    const when = kind < 0.3 ? { date: today, time: random() < 0.5 ? '09:00' : null, repeat: { every: 'day' } }
      : kind < 0.5 ? { date: today, time: '18:00' } : {};
    if (extra.note() < 0.3) when.note = randomNote(extra.note);
    if (extra.list() < 0.5) when.list = someList();
    add(dev, 'Attività ' + Math.floor(random() * 1000), when);
  } else if (roll < 0.38) {
    const task = pickTask();
    const choices = [{ title: 'Cambiata ' + Math.floor(random() * 1000) }, { duration: 15 * (1 + Math.floor(random() * 8)) }, { energy: pick(['low', 'medium', 'high']) }];
    if (task.date && task.time) choices.push({ time: pick(['08:00', '12:30', '20:15']) }, { alerts: pick([1, 2, 3]) }, { lead: pick([null, 60, T.NO_ALERT]) });
    if (!task.seriesId) choices.push({ date: pick([null, today, utils.addDays(today, 1)]) });
    if (!task.done) choices.push(null); // i passi, solo nel foglio di un'attività da fare, con i loro numeri a caso
    const change = pick(choices) || { steps: randomSteps(task, extra.steps) };
    if (!task.done && extra.note() < 0.35) change.note = randomNote(extra.note); // anche la nota, nello stesso foglio
    if (!task.done && extra.list() < 0.35) change.list = someList(); // e la lista
    edit(dev, task.id, change);
  } else if (roll < 0.6) {
    const task = pickTask();
    toggle(dev, task.id, !task.done);
  } else if (roll < 0.68) {
    const task = pickTask();
    deleted.add(task.id);
    remove(dev, task.id);
  } else if (roll < 0.76) {
    dev.apply({ stats: F.addMinutes(dev.state.stats, today, 5 + Math.floor(random() * 50)).stats });
  } else if (roll < 0.82) {
    if (RW.canAdd(dev.state.rewards)) {
      dev.apply({ rewards: RW.addReward(dev.state.rewards, { title: 'Premio ' + Math.floor(random() * 100), emoji: '🎁', cost: 10 + Math.floor(random() * 40) }, dev.now).rewards });
    }
  } else if (roll < 0.86) {
    const reward = dev.state.rewards.length ? pick(dev.state.rewards.slice().sort(byId).slice(0, 3)) : null;
    if (reward && random() < 0.2) dev.apply({ rewards: RW.removeReward(dev.state.rewards, reward.id).rewards });
    else if (reward) dev.apply({ rewards: RW.updateReward(dev.state.rewards, reward.id, random() < 0.5 ? { ...reward, title: 'Premio ' + Math.floor(random() * 100) } : { ...reward, cost: 10 + Math.floor(random() * 40) }).rewards });
  } else if (roll < 0.92) {
    const result = dev.state.rewards.length ? RW.redeem(dev.state, pick(dev.state.rewards).id, dev.now) : null;
    if (result) dev.apply({ stats: result.stats });
  } else if (roll < 0.95) {
    if (dev.state.stats.spent.length) dev.apply({ stats: RW.undoRedeem(dev.state.stats, pick(dev.state.stats.spent).id) });
  } else {
    const result = SH.buy(dev.state.stats, pick(['aurora:sunset', 'aurora:forest', 'aurora:ocean']), dev.now);
    if (result) dev.apply({ stats: result.stats });
  }
}

test('convergenza: 3 dispositivi, 500 azioni a caso con sincronizzazioni a caso e invii che si incrociano, 20 semi', async () => {
  const uid = utils.uid;
  const before = { ...counts };
  let withSteps = 0; // attività con dei passi alla fine, in tutti i semi
  let withNote = 0; // e con una nota
  let withList = 0; // e in una lista che c'è
  try {
    for (let seed = 1; seed <= 20; seed++) {
      const random = randomFrom(seed);
      // a parte: le altre azioni restano quelle di prima
      const extra = { steps: randomFrom(1000 + seed), note: randomFrom(2000 + seed), list: randomFrom(3000 + seed) };
      let next = 0;
      utils.uid = () => 'id-' + seed + '-' + String(++next).padStart(5, '0'); // id ripetibili: lo stesso seme, la stessa prova
      const srv = server();
      const acc = srv.account('uno');
      const devices = [device(acc), device(acc), device(acc)];
      devices[2].old = seed % 2 === 0; // metà delle prove con un dispositivo che completa come una versione di prima
      const deleted = new Set();
      const label = 'seme ' + seed;
      let clock = NOW;
      for (let step = 0; step < 500; step++) {
        clock += (1 + Math.floor(random() * 20)) * MINUTE;
        devices.forEach(dev => { dev.now = clock; });
        const index = Math.floor(random() * devices.length);
        const dev = devices[index];
        const roll = random();
        if (roll < 0.15) {
          dev.lose = random() < 0.1;
          dev.drop = random() < 0.1;
          if (random() < 0.4) {
            // Un altro dispositivo fa qualcosa e sincronizza tra la lettura e l'invio di questo.
            const other = devices[(index + 1 + Math.floor(random() * 2)) % devices.length];
            dev.before = async () => {
              counts.races++;
              const actions = 1 + Math.floor(random() * 3);
              for (let i = 0; i < actions; i++) randomAction(other, random, deleted, extra);
              const result = await other.sync();
              assert.ok(['ok', 'offline'].includes(result.status), label + ', passo ' + step + ' (in mezzo): ' + result.status);
            };
          }
          const result = await dev.sync();
          dev.lose = false;
          dev.drop = false;
          dev.before = null;
          assert.ok(['ok', 'offline'].includes(result.status), label + ', passo ' + step + ': ' + result.status);
        } else if (roll < 0.21) {
          dev.online = !dev.online;
        } else {
          randomAction(dev, random, deleted, extra);
        }
      }
      await settleAll(devices);

      const [first, ...others] = devices.map(dev => content(dev.state));
      others.forEach((other, i) => assert.equal(other, first, label + ': il dispositivo ' + (i + 2) + ' ha dati diversi'));
      const state = devices[0].state;
      state.tasks.forEach(task => {
        const event = own(state.stats.done, task.id);
        if (task.done) assert.ok(event && event.at === task.completedAt && event.points === task.pointsAwarded, label + ': completamento di ' + task.id);
        else assert.equal(event, undefined, label + ': completamento di troppo per ' + task.id);
        assert.ok(!deleted.has(task.id) || isOccurrenceId(task.id), label + ': attività cancellata ricomparsa');
      });
      // La stessa volta dopo, nata su due dispositivi, è una sola (stesso id). Due volte da fare della stessa serie in giorni
      // diversi possono restare (completata su due dispositivi in giorni diversi), e anche una volta tolta dalla serie
      // (annullata mentre ce n'era un'altra da fare) nello stesso giorno di una ripetizione: succede anche senza account.
      const occurrences = new Set();
      state.tasks.filter(task => task.seriesId && task.repeat && !task.done).forEach(task => {
        const key = task.seriesId + '|' + task.date;
        assert.ok(!occurrences.has(key), label + ': volta doppia ' + key);
        occurrences.add(key);
      });
      assert.deepEqual(state.stats.legacy, P.emptyLegacy(), label + ': niente nei dati di prima, nessun punto contato due volte');
      withSteps += state.tasks.filter(task => ST.of(task).length).length;
      withNote += state.tasks.filter(task => NT.of(task)).length;
      withList += state.tasks.filter(task => LS.ofTask(state.lists, task)).length;
      assert.equal(state.stats.totalPoints, P.deriveTotal(state.stats), label + ': totale');
      // Il server ha esattamente i record dei dati.
      const live = new Map();
      srv.rows('SELECT kind, id, body FROM sync_records WHERE account_id = ? AND deleted = 0', acc.id)
        .forEach(row => live.set(row.kind + ':' + row.id, S.canonical(JSON.parse(row.body))));
      const mine = new Map();
      S.toRecords(state).forEach((record, key) => mine.set(key, S.canonical(record.body)));
      assert.deepEqual([...live.entries()].sort(), [...mine.entries()].sort(), label + ': server e dispositivi');
    }
  } finally {
    utils.uid = uid;
  }
  // La prova fa davvero le cose difficili: conflitti sul server, risposte perse, invii mai arrivati, invii incrociati.
  const made = Object.fromEntries(Object.keys(counts).map(name => [name, counts[name] - before[name]]));
  console.log('convergenza: ' + JSON.stringify({ ...made, withSteps, withNote, withList }));
  assert.ok(made.conflicts >= 100 && made.lost >= 20 && made.dropped >= 20 && made.races >= 100, JSON.stringify(made));
  assert.ok(withSteps >= 20, 'attività con dei passi alla fine: ' + withSteps);
  assert.ok(withNote >= 100, 'attività con una nota alla fine: ' + withNote);
  assert.ok(withList >= 100, 'attività in una lista alla fine: ' + withList);
});
