/*
 * I promemoria dell'app e il server insieme: i moduli dell'app (js/reminders.js e quelli che gli servono) caricati in Node,
 * e il server vero (handle(), con SQLite in memoria al posto di D1). Il server rifiuta tutto l'elenco se una voce sola non
 * va bene (PUT /api/reminders), quindi quello che l'app scrive deve passare sempre: con una voce sbagliata non arriverebbe
 * più nessun promemoria, neppure quelli giusti.
 * Le ultime prove seguono un'attività e il buongiorno fino in fondo: l'elenco dell'app, il Cron del server, il messaggio
 * cifrato e la riga che il service worker (sw.js) scrive sotto il titolo.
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
const MODULES = ['utils.js', 'repeat.js', 'steps.js', 'note.js', 'lists.js', 'deadline.js', 'vacation.js', 'tasks.js', 'checklist.js', 'points.js', 'focus.js', 'agenda.js', 'reminders.js', 'morning.js', 'due-notice.js'];
globalThis.window = globalThis; // i moduli dell'app si appendono a window.Aura
MODULES.forEach(file => vm.runInThisContext(readFileSync(APP_JS + file, 'utf8'), { filename: 'app-attivita/js/' + file }));
const { reminders: RM, morning: MO, dueNotice: DN, focus: F, utils, tasks: T } = globalThis.Aura;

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
  const IDS = [n => 'id-' + n, n => 'à ' + n, n => 'focus-' + n, n => 'giorno-' + (20261029 + n), n => 'x-' + n, n => 'a--' + n, n => 'l'.repeat(70) + n, n => '3f2c8d1e-0b5a-4c77-9a41-5d6e7f80' + pad(n)];
  // L'anticipo scelto in un'attività (P-011, passo 11.3): fino a un giorno, o «Nessuno» (P-015, passo 15.4), e quando è nata
  // decide gli avvisi ancora possibili
  const own = () => ({
    ...(random() < .5 ? { lead: random() < .5 ? pick([T.NO_ALERT, 0, 10, 30, 60, 120, 1440]) : int(1441) } : {}),
    ...(random() < .5 ? { createdAt: NOW - int(3 * DAY) } : {})
  });
  let far = 0;
  let dayBefore = 0;
  let mornings = 0;
  let deadlines = 0;
  // Una scadenza (P-021, passo 21.1) può essere passata, vicina o lontanissima, con o senza un giorno in cui farla
  const due = () => (random() < .3 ? { deadline: random() < .02 ? '9999-12-31' : utils.addDays(today, int(500) - 5), ...(random() < .6 ? { date: null, time: null } : {}) } : {});
  for (let round = 0; round < 60; round++) {
    const s = await server();
    const tasks = Array.from({ length: 1 + int(260) }, (_, n) => task(pick(IDS)(n), random() < .02 ? '9999-12-31' : utils.addDays(today, int(900) - 5),
      pad(int(24)) + ':' + pad(int(60)), { title: pick(TITLES), duration: 1 + int(600), alerts: 1 + int(3), done: random() < .1, ...own(), ...due() }));
    let focus = random() < .5 ? F.start(pick(tasks), NOW - MINUTE) : null;
    if (focus && random() < .3) focus = F.startBreak(F.pause(focus, NOW), NOW, pick(F.BREAK.minutes));
    // Con un'attività di ogni giorno i buongiorno sono quindici, il massimo
    if (random() < .5) tasks.push(task('ogni-giorno', today, null, { repeat: { every: 'day' }, seriesId: 'ogni-giorno' }));
    const morning = random() < .5 ? pad(int(24)) + ':' + pad(int(60)) : null;
    const good = morning ? MO.notices(tasks, { now: NOW, time: morning }) : [];
    const dues = DN.notices(tasks, { time: pad(int(24)) + ':' + pad(int(60)), morning, now: NOW });
    const { list, cut } = RM.planReminders(tasks, { lead: pick(RM.LEADS), now: NOW, end: random() < .5, focus, mornings: good, dues });
    assert.equal(await s.put(list), 200, 'elenco ' + round);
    assert.equal(s.ids().length, list.length, 'tutte le voci, una volta sola');
    far += cut;
    dayBefore += list.filter(item => item.at - item.fireAt === DAY).length;
    mornings += list.filter(item => item.title === 'Buongiorno' && item.id.startsWith('giorno-')).length;
    deadlines += list.filter(item => /--2?scade\d{8}/.test(item.id)).length;
  }
  assert.ok(far > 0, 'nelle prove ci sono anche attività troppo lontane');
  assert.ok(dayBefore > 0, 'e avvisi di un giorno prima, il massimo che il server accetta');
  assert.ok(mornings > 100, 'e i buongiorno: ' + mornings);
  assert.ok(deadlines > 100, 'e gli avvisi delle scadenze: ' + deadlines);
});

/**
 * Il service worker dell'app con una registrazione finta: da un messaggio e dall'ora in cui arriva, la notifica che si vede.
 * `files` sono i file che l'app gli lascia sul dispositivo, per nome.
 */
function worker(files = {}) {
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
  const match = async address => {
    const saved = files[address.split('/').pop()];
    return saved && { json: async () => JSON.parse(JSON.stringify(saved)) };
  };
  const caches = { open: async () => ({ match }) };
  vm.runInNewContext(readFileSync(APP_WORKER, 'utf8'), { self, URL, Date: Clock, caches, setTimeout, clearTimeout }, { filename: 'app-attivita/sw.js' });
  return async (message, now) => {
    clock = now;
    const waits = [];
    handlers.push({ data: { json: () => message }, waitUntil: promise => waits.push(promise) });
    await Promise.all(waits);
    return shown;
  };
}

const at = (day, hour, minute = 0) => new Date(2026, 9, day, hour, minute).getTime();

/**
 * Un server con un telefono che riceve le notifiche. `arrived(now)` fa il giro del Cron di quell'ora e dà i messaggi arrivati
 * al telefono, decifrati.
 */
async function phone(now) {
  const keys = await createVapidKeys();
  const subscription = await createSubscription('https://web.push.apple.com/QGuQyavXutnMHp-prova');
  const sent = [];
  const s = await server({
    now,
    secrets: { VAPID_SUBJECT: 'https://example.test/app/', VAPID_PUBLIC_KEY: keys.publicKey, VAPID_PRIVATE_KEY: keys.privateKey },
    fetch: async (url, init) => { sent.push(init); return new Response('', { status: 201 }); }
  });
  assert.equal((await s.call('PUT', '/api/push/subscription', { endpoint: subscription.endpoint, keys: subscription.keys })).status, 200);
  const arrived = async now => {
    await s.tick(now);
    return Promise.all(sent.splice(0).map(async init => JSON.parse(await decryptPayload(init.body, subscription))));
  };
  return { ...s, arrived };
}

/** Il giorno, l'ora, il titolo e il testo di una notifica: «29 10:00 Volo: Domani alle 10:00». */
const seenAt = (now, notice) => [utils.toISODate(new Date(now)).slice(8), utils.formatTime(new Date(now)), notice.title + ': ' + notice.body].join(' ');

test('dall\'attività alla notifica: un giorno prima, la sera prima, due ore prima, mai, e il tocco ritrova l\'attività', async () => {
  const s = await phone(at(29, 9));
  const born = { createdAt: at(29, 9) };
  const tasks = [
    task('spesa', '2026-10-29', '18:00', { title: 'Spesa' }),
    task('cena', '2026-10-29', '21:00', { title: 'Cena', lead: 120, ...born }),
    task('volo', '2026-10-30', '10:00', { title: 'Volo', lead: 1440, alerts: 3, ...born }),
    task('medico', '2026-10-30', '12:30', { title: 'Medico', lead: 90, ...born }),
    task('treno', '2026-10-30', '15:00', { title: 'Treno', lead: 1140, ...born }),
    // Nata quando mancavano sei ore: il giorno prima è già passato, e il primo avviso è un'ora prima
    task('cassa', '2026-10-29', '15:00', { title: 'Cassa', lead: 1440, alerts: 2, ...born }),
    // «Nessuno» (P-015, passo 15.4): non arriva niente
    task('yoga', '2026-10-29', '19:00', { title: 'Yoga', lead: T.NO_ALERT, ...born })
  ];
  assert.equal(await s.put(RM.planReminders(tasks, { lead: 10, now: at(29, 9) }).list), 200);

  const show = worker();
  const seen = [];
  for (let now = at(29, 9); now <= at(30, 16); now += MINUTE) {
    for (const message of await s.arrived(now)) {
      const notice = await show(message, now);
      const target = new URL(notice.data.url, 'https://aura.test/').searchParams.get('task');
      const owner = RM.taskOfReminder(tasks, target);
      assert.equal(owner && owner.title, notice.title, 'il tocco apre la sua attività: ' + target);
      seen.push(seenAt(now, notice));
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

test('dalla scadenza alla notifica: il giorno prima, l\'ultimo giorno alle 9, e con il buongiorno lo dice lui', async () => {
  const born = { createdAt: at(27, 9) };
  const tasks = [
    task('bollo', null, null, { title: 'Bollo auto', deadline: '2026-10-30', ...born }),
    task('relazione', '2026-10-30', '12:00', { title: 'Relazione', deadline: '2026-10-30', ...born }),
    // Da fare un altro giorno, e rimasta indietro
    task('moduli', '2026-10-28', null, { title: 'Moduli', deadline: '2026-10-30', ...born }),
    // «Entro domani», scritta la sera prima, quando l'ora dell'avviso è già passata
    task('pacco', null, null, { title: 'Pacco', deadline: '2026-10-30', createdAt: at(29, 18, 20) }),
    task('fatta', null, null, { title: 'Fatta', deadline: '2026-10-30', done: true, completedAt: at(28, 9), ...born }),
    task('lontana', null, null, { title: 'Lontana', deadline: '2026-12-31', ...born })
  ];
  /** Tutte le notifiche dal 29 mattina al 30 sera, con l'elenco che l'app rifà a queste ore; `morning` è l'ora del buongiorno. */
  const follow = async (openAt, morning) => {
    const s = await phone(at(29, 9));
    const texts = morning ? MO.texts(tasks, { now: openAt[openAt.length - 1], time: morning }) : {};
    const show = worker({ 'morning.json': { texts } });
    const seen = [];
    for (let now = at(29, 9); now <= at(30, 20); now += MINUTE) {
      if (openAt.includes(now)) {
        const here = tasks.filter(item => item.createdAt <= now);
        const mornings = morning ? MO.notices(here, { now, time: morning }) : [];
        assert.equal(await s.put(RM.planReminders(here, { lead: 10, now, mornings, dues: DN.notices(here, { time: '18:00', morning, now }) }).list), 200);
      }
      const messages = (await s.arrived(now)).sort((a, b) => (a.title < b.title ? -1 : 1)); // quelli dello stesso minuto, per nome
      for (const message of messages) {
        const notice = await show(message, now);
        const owner = RM.taskOfReminder(tasks, new URL(notice.data.url, 'https://aura.test/').searchParams.get('task'));
        assert.equal(owner ? owner.title : 'Buongiorno', notice.title, 'il tocco apre la sua attività');
        seen.push(seenAt(now, notice));
      }
    }
    return seen;
  };
  const eve = ['29 18:00 Bollo auto: Scade domani', '29 18:00 Moduli: Scade domani', '29 18:00 Relazione: Scade domani alle 12:00'];
  // Aura si apre alle 9, proprio alle 18 (l'avviso sta partendo) e la sera: nessuna notifica si perde o arriva due volte
  assert.deepEqual(await follow([at(29, 9), at(29, 18), at(29, 18, 1), at(29, 18, 20)], null), [
    ...eve, '30 09:00 Bollo auto: Scade oggi', '30 09:00 Moduli: Scade oggi', '30 09:00 Pacco: Scade oggi', '30 11:50 Relazione: Tra 10 minuti, alle 12:00'
  ]);
  assert.deepEqual(await follow([at(29, 9), at(29, 18, 20)], '07:30'), [
    ...eve,
    '30 07:30 Buongiorno: Oggi hai 3 cose: Relazione alle 12:00 (scade oggi), Bollo auto (scade oggi) e Pacco (scade oggi). In ritardo: Moduli (scade oggi).',
    '30 11:50 Relazione: Tra 10 minuti, alle 12:00'
  ]);
});

test('la pausa del focus: finita la pausa e finito il tempo arrivano due avvisi, uno per volta, ognuno con la sua riga', async () => {
  const s = await phone(at(29, 9));
  const tasks = [task('relazione', '2026-10-29', null, { title: 'Relazione', duration: 25 })];
  const show = worker();
  const seen = [];
  /** L'app manda l'elenco con questo focus, poi il telefono resta bloccato: il Cron gira ogni minuto fino a `until`. */
  const locked = async (focus, from, until) => {
    assert.equal(await s.put(RM.planReminders(tasks, { lead: 10, now: from, focus }).list), 200);
    for (let now = from; now <= until; now += MINUTE) {
      for (const message of await s.arrived(now)) {
        const notice = await show(message, now);
        assert.equal(notice.data.url, './', 'il tocco apre Aura, dove il focus si vede già');
        seen.push(seenAt(now, notice));
      }
    }
  };
  let focus = F.pause(F.start(tasks[0], at(29, 9)), at(29, 9, 10));
  await locked(focus, at(29, 9, 10), at(29, 9, 12)); // in pausa, senza una durata: niente
  focus = F.startBreak(focus, at(29, 9, 12), 5);
  await locked(focus, at(29, 9, 12), at(29, 9, 30));
  focus = F.extendBreak(focus, at(29, 9, 30)); // «+5 min» a pausa finita: lo stesso avviso, a un'altra ora
  await locked(focus, at(29, 9, 30), at(29, 9, 40));
  focus = F.resume(focus, at(29, 9, 40)); // restano 15 minuti
  await locked(focus, at(29, 9, 40), at(29, 10, 10));
  assert.deepEqual(seen, [
    '29 09:17 Pausa finita: Relazione: Tocca per riprendere.',
    '29 09:35 Pausa finita: Relazione: Tocca per riprendere.',
    '29 09:55 Tempo finito: Relazione: Tocca per completarla o per aggiungere 5 minuti.'
  ]);
});

test('il buongiorno: al server va solo l\'ora, sul telefono arriva la giornata, e dopo 14 giorni senza Aura smette', async () => {
  const evening = at(29, 21); // giovedì sera; poi Aura non si apre più
  const s = await phone(evening);
  const tasks = [
    task('bolletta', '2026-10-27', null, { title: 'Bolletta' }),
    task('medico', '2026-10-30', '12:30', { title: 'Medico' }),
    task('spesa', '2026-10-30', null, { title: 'Spesa' }),
    task('palestra', '2026-11-02', '18:00', { title: 'Palestra', repeat: { every: 'week', days: [1] }, seriesId: 'palestra' }),
    task('cena', '2026-11-20', '20:00', { title: 'Cena lontana' })
  ];
  const mornings = MO.notices(tasks, { now: evening, time: '07:30' });
  const { list } = RM.planReminders(tasks, { lead: 10, now: evening, mornings });
  assert.equal(await s.put(list), 200);
  const show = worker({ 'morning.json': { texts: MO.texts(tasks, { now: evening, time: '07:30' }) } });
  const seen = [];
  const messages = [];
  // I giri del Cron all'ora di ogni avviso, e quello dopo: nessuno arriva due volte
  const moments = [...new Set(list.map(item => item.fireAt))].filter(moment => moment <= at(29 + 16, 0)).flatMap(moment => [moment, moment + MINUTE]);
  for (const now of moments) {
    for (const message of await s.arrived(now)) {
      if (message.title !== 'Buongiorno') continue;
      messages.push(message);
      const notice = await show(message, now + 3 * 60 * MINUTE); // il telefono si accende tre ore dopo
      assert.equal(notice.data.url, './?open=today');
      seen.push(seenAt(now, notice));
    }
  }
  assert.deepEqual(seen, [
    '30 07:30 Buongiorno: Oggi hai 2 cose: Medico alle 12:30 e Spesa. In ritardo: Bolletta.',
    '02 07:30 Buongiorno: Oggi hai una cosa: Palestra alle 18:00.',
    '09 07:30 Buongiorno: Oggi hai una cosa: Palestra alle 18:00.'
  ]);
  tasks.forEach(({ title }) => assert.ok(!JSON.stringify(mornings).includes(title) && !JSON.stringify(messages).includes(title), title + ' non esce dal telefono'));
  assert.deepEqual(messages[0], { title: 'Buongiorno', body: 'Alle 07:30', tag: 'aura-giorno-20261030', url: './?task=giorno-20261030' });
});
