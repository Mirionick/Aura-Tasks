/*
 * I promemoria dell'app e il server insieme: i moduli dell'app (js/reminders.js e quelli che gli servono) caricati in Node,
 * e il server vero (handle(), con SQLite in memoria al posto di D1). Il server rifiuta tutto l'elenco se una voce sola non
 * va bene (PUT /api/reminders), quindi quello che l'app scrive deve passare sempre: con una voce sbagliata non arriverebbe
 * più nessun promemoria, neppure quelli giusti.
 * L'ultima prova segue un'attività fino in fondo: l'elenco dell'app, il Cron del server, il messaggio cifrato e la riga che
 * il service worker (sw.js) scrive sotto il titolo.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { handle, runCron } from '../src/index.js';
import { createD1 } from './helpers/d1.mjs';
import { createSubscription, createVapidKeys, decryptPayload } from './helpers/push.mjs';

const SCHEMA = fileURLToPath(new URL('../schema.sql', import.meta.url));
const APP_JS = fileURLToPath(new URL('../../app-attivita/js/', import.meta.url));
const APP_WORKER = fileURLToPath(new URL('../../app-attivita/sw.js', import.meta.url));
const MODULES = ['utils.js', 'repeat.js', 'steps.js', 'note.js', 'tasks.js', 'points.js', 'focus.js', 'reminders.js'];
globalThis.window = globalThis; // i moduli dell'app si appendono a window.Aura
MODULES.forEach(file => vm.runInThisContext(readFileSync(APP_JS + file, 'utf8'), { filename: 'app-attivita/js/' + file }));
const { reminders: RM, focus: F, utils } = globalThis.Aura;

const MINUTE = 60 * 1000;
const DAY = 24 * 60 * MINUTE;
const NOW = Date.UTC(2026, 9, 29, 8, 0); // giovedì 29/10/2026, le 9:00 in Italia
const CODE = 'codiceDiProvaA_0123456789abcdefXYZ';

/**
 * Un server nuovo con un dispositivo registrato; `put` manda l'elenco, `ids` dice le voci che il server tiene. `now` è il suo
 * orologio e `fetch` il servizio push: senza, il server non può chiamare niente.
 */
async function server({ now = NOW, fetch = async () => { throw new Error('nessuna chiamata esterna nei test'); }, secrets = {} } = {}) {
  const env = { DB: createD1(SCHEMA), ALLOWED_ORIGINS: 'https://mirionick.github.io', ...secrets };
  const deps = { now, fetch };
  const call = (method, path, body) => handle(new Request('https://aura.test' + path, {
    method, headers: { Authorization: 'Bearer ' + CODE, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined
  }), env, deps);
  assert.equal((await call('POST', '/api/devices')).status, 201);
  return {
    call,
    /** Il giro del Cron a quest'ora. */
    tick: now => { deps.now = now; return runCron(env, deps); },
    put: async reminders => (await call('PUT', '/api/reminders', { reminders })).status,
    ids: () => env.DB.query('SELECT task_id AS id FROM reminders ORDER BY fire_at, task_id').map(row => row.id)
  };
}

const task = (id, date, time, extra = {}) => ({ id, title: 'Attività ' + id, duration: 30, energy: 'medium', date, time, done: false, ...extra });
const today = utils.todayISO(NOW);

test('un\'attività fra anni non ferma gli altri promemoria: resta fuori finché non è abbastanza vicina', async () => {
  const s = await server();
  const tasks = [
    task('domani', utils.addDays(today, 1), '10:00'),
    task('fraUnAnno', utils.addDays(today, 365), '10:00'),
    task('revisione', utils.addDays(today, 730), '09:00'),
    task('lontana', '9999-12-31', '23:59')
  ];
  const { list, cut } = RM.planReminders(tasks, { lead: 10, now: NOW });
  assert.equal(await s.put(list), 200);
  assert.deepEqual(s.ids(), ['domani', 'fraUnAnno']);
  assert.equal(cut, 2, 'l\'app dice quanti ne restano fuori');
});

test('qualunque attività ci sia, il server accetta l\'elenco dell\'app: 60 elenchi a caso, con tutte le impostazioni', async () => {
  let state = 20261029; // mulberry32: sempre gli stessi elenchi
  const random = () => {
    state = (state + 0x6D2B79F5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const pick = list => list[Math.floor(random() * list.length)];
  const int = max => Math.floor(random() * max);
  const pad = n => String(n).padStart(2, '0');
  const TITLES = ['Dentista', '🧪'.repeat(60), 'x🧪'.repeat(40), '\u0001\u0002', '\u007f', 'Caffe\u0300 con «Gio» \\ "Bar"', '\ud83d', 'a'.repeat(120), '日本語'.repeat(40)];
  const IDS = [n => 'id-' + n, n => 'à ' + n, n => 'focus-' + n, n => 'x-' + n, n => 'a--' + n, n => 'l'.repeat(70) + n, n => '3f2c8d1e-0b5a-4c77-9a41-5d6e7f80' + pad(n)];
  // L'anticipo scelto in un'attività (P-011, passo 11.3): fino a un giorno, e quando è nata decide gli avvisi ancora possibili
  const own = () => ({
    ...(random() < .5 ? { lead: random() < .5 ? pick([0, 10, 30, 60, 120, 1440]) : int(1441) } : {}),
    ...(random() < .5 ? { createdAt: NOW - int(3 * DAY) } : {})
  });
  let far = 0;
  let dayBefore = 0;
  for (let round = 0; round < 60; round++) {
    const s = await server();
    const tasks = Array.from({ length: 1 + int(260) }, (_, n) => task(pick(IDS)(n), random() < .02 ? '9999-12-31' : utils.addDays(today, int(900) - 5),
      pad(int(24)) + ':' + pad(int(60)), { title: pick(TITLES), duration: 1 + int(600), alerts: 1 + int(3), done: random() < .1, ...own() }));
    const focus = random() < .5 ? F.start(pick(tasks), NOW - MINUTE) : null;
    const { list, cut } = RM.planReminders(tasks, { lead: pick(RM.LEADS), now: NOW, end: random() < .5, focus });
    assert.equal(await s.put(list), 200, 'elenco ' + round);
    assert.equal(s.ids().length, list.length, 'tutte le voci, una volta sola');
    far += cut;
    dayBefore += list.filter(item => item.at - item.fireAt === DAY).length;
  }
  assert.ok(far > 0, 'nelle prove ci sono anche attività troppo lontane');
  assert.ok(dayBefore > 0, 'e avvisi di un giorno prima, il massimo che il server accetta');
});

/** Il service worker dell'app con una registrazione finta: da un messaggio e dall'ora in cui arriva, la notifica che si vede. */
function worker() {
  const handlers = {};
  let clock = 0;
  let shown = null;
  class Clock extends Date {
    constructor(...args) { super(...(args.length ? args : [clock])); }
  }
  const self = {
    addEventListener: (type, handler) => { handlers[type] = handler; },
    registration: { scope: 'https://mirionick.github.io/Aura-Tasks/', showNotification: async (title, options) => { shown = { title, ...options }; } }
  };
  vm.runInNewContext(readFileSync(APP_WORKER, 'utf8'), { self, URL, Date: Clock }, { filename: 'app-attivita/sw.js' });
  return async (message, now) => {
    clock = now;
    const waits = [];
    handlers.push({ data: { json: () => message }, waitUntil: promise => waits.push(promise) });
    await Promise.all(waits);
    return shown;
  };
}

test('dall\'attività alla notifica: un giorno prima, la sera prima, due ore prima, e il tocco ritrova l\'attività', async () => {
  const at = (day, hour, minute = 0) => new Date(2026, 9, day, hour, minute).getTime();
  const keys = await createVapidKeys();
  const subscription = await createSubscription('https://web.push.apple.com/QGuQyavXutnMHp-prova');
  const sent = [];
  const s = await server({
    now: at(29, 9),
    secrets: { VAPID_SUBJECT: 'https://example.test/app/', VAPID_PUBLIC_KEY: keys.publicKey, VAPID_PRIVATE_KEY: keys.privateKey },
    fetch: async (url, init) => { sent.push(init); return new Response('', { status: 201 }); }
  });
  assert.equal((await s.call('PUT', '/api/push/subscription', { endpoint: subscription.endpoint, keys: subscription.keys })).status, 200);
  const born = { createdAt: at(29, 9) };
  const tasks = [
    task('spesa', '2026-10-29', '18:00', { title: 'Spesa' }),
    task('cena', '2026-10-29', '21:00', { title: 'Cena', lead: 120, ...born }),
    task('volo', '2026-10-30', '10:00', { title: 'Volo', lead: 1440, alerts: 3, ...born }),
    task('medico', '2026-10-30', '12:30', { title: 'Medico', lead: 90, ...born }),
    task('treno', '2026-10-30', '15:00', { title: 'Treno', lead: 1140, ...born }),
    // Nata quando mancavano sei ore: il giorno prima è già passato, e il primo avviso è un'ora prima
    task('cassa', '2026-10-29', '15:00', { title: 'Cassa', lead: 1440, alerts: 2, ...born })
  ];
  assert.equal(await s.put(RM.planReminders(tasks, { lead: 10, now: at(29, 9) }).list), 200);

  const show = worker();
  const seen = [];
  for (let now = at(29, 9); now <= at(30, 16); now += MINUTE) {
    await s.tick(now);
    for (const init of sent.splice(0)) {
      const message = JSON.parse(await decryptPayload(init.body, subscription));
      const notice = await show(message, now);
      const target = new URL(notice.data.url, 'https://aura.test/').searchParams.get('task');
      const owner = RM.taskOfReminder(tasks, target);
      assert.equal(owner && owner.title, notice.title, 'il tocco apre la sua attività: ' + target);
      seen.push([utils.toISODate(new Date(now)).slice(8), utils.formatTime(new Date(now)), notice.title + ': ' + notice.body].join(' '));
    }
  }
  assert.deepEqual(seen, [
    '29 10:00 Volo: Domani alle 10:00',
    '29 14:00 Cassa: Tra un\'ora, alle 15:00',
    '29 15:00 Cassa: Adesso, alle 15:00',
    '29 17:50 Spesa: Tra 10 minuti, alle 18:00',
    '29 19:00 Cena: Tra 2 ore, alle 21:00',
    '29 20:00 Treno: Domani alle 15:00',
    '30 09:00 Volo: Tra un\'ora, alle 10:00',
    '30 10:00 Volo: Adesso, alle 10:00',
    '30 11:00 Medico: Oggi alle 12:30'
  ]);
});
