/*
 * I promemoria dell'app e il server insieme: i moduli dell'app (js/reminders.js e quelli che gli servono) caricati in Node,
 * e il server vero (handle(), con SQLite in memoria al posto di D1). Il server rifiuta tutto l'elenco se una voce sola non
 * va bene (PUT /api/reminders), quindi quello che l'app scrive deve passare sempre: con una voce sbagliata non arriverebbe
 * più nessun promemoria, neppure quelli giusti.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { handle } from '../src/index.js';
import { createD1 } from './helpers/d1.mjs';

const SCHEMA = fileURLToPath(new URL('../schema.sql', import.meta.url));
const APP_JS = fileURLToPath(new URL('../../app-attivita/js/', import.meta.url));
const MODULES = ['utils.js', 'repeat.js', 'steps.js', 'note.js', 'tasks.js', 'points.js', 'focus.js', 'reminders.js'];
globalThis.window = globalThis; // i moduli dell'app si appendono a window.Aura
MODULES.forEach(file => vm.runInThisContext(readFileSync(APP_JS + file, 'utf8'), { filename: 'app-attivita/js/' + file }));
const { reminders: RM, focus: F, utils } = globalThis.Aura;

const MINUTE = 60 * 1000;
const DAY = 24 * 60 * MINUTE;
const NOW = Date.UTC(2026, 9, 29, 8, 0); // giovedì 29/10/2026, le 9:00 in Italia
const CODE = 'codiceDiProvaA_0123456789abcdefXYZ';

/** Un server nuovo con un dispositivo registrato; `put` manda l'elenco, `ids` dice le voci che il server tiene. */
async function server() {
  const env = { DB: createD1(SCHEMA), ALLOWED_ORIGINS: 'https://mirionick.github.io' };
  const deps = { now: NOW, fetch: async () => { throw new Error('nessuna chiamata esterna nei test'); } };
  const call = (method, path, body) => handle(new Request('https://aura.test' + path, {
    method, headers: { Authorization: 'Bearer ' + CODE, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined
  }), env, deps);
  assert.equal((await call('POST', '/api/devices')).status, 201);
  return {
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
  let far = 0;
  for (let round = 0; round < 60; round++) {
    const s = await server();
    const tasks = Array.from({ length: 1 + int(260) }, (_, n) => task(pick(IDS)(n), random() < .02 ? '9999-12-31' : utils.addDays(today, int(900) - 5),
      pad(int(24)) + ':' + pad(int(60)), { title: pick(TITLES), duration: 1 + int(600), alerts: 1 + int(3), done: random() < .1 }));
    const focus = random() < .5 ? F.start(pick(tasks), NOW - MINUTE) : null;
    const { list, cut } = RM.planReminders(tasks, { lead: pick(RM.LEADS), now: NOW, end: random() < .5, focus });
    assert.equal(await s.put(list), 200, 'elenco ' + round);
    assert.equal(s.ids().length, list.length, 'tutte le voci, una volta sola');
    far += cut;
  }
  assert.ok(far > 0, 'nelle prove ci sono anche attività troppo lontane');
});
