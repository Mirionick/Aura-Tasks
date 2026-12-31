/*
 * Test del comando «Accendi» (scripts/accendi.mjs, P-019), senza Wrangler, senza Git e senza rete: i comandi sono finti e si
 * controlla in che ordine partono; le risposte del server sono quelle vere di src/index.js, in memoria. Un server «vecchio»
 * risponde 404 agli indirizzi delle funzioni che non ha ancora.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { FEATURES, accendi, online } from '../scripts/accendi.mjs';
import { handle } from '../src/index.js';
import { createD1 } from './helpers/d1.mjs';
import { createVapidKeys } from './helpers/push.mjs';

const SCHEMA = fileURLToPath(new URL('../schema.sql', import.meta.url));
const SERVER = 'https://aura.example.workers.dev';
const NEW = ['/.well-known/oauth-protected-resource', '/api/account/config', '/api/sync']; // il server dell'11 novembre 2026 non li ha
const vapid = await createVapidKeys();

/** Le impostazioni di un server appena pubblicato: senza i segreti dell'accesso con Google. */
const newEnv = () => ({
  DB: createD1(SCHEMA), APP_URL: 'https://example.test/app/', VAPID_SUBJECT: 'https://example.test/', VAPID_PUBLIC_KEY: vapid.publicKey,
  VAPID_PRIVATE_KEY: vapid.privateKey
});

const done = (stdout = '') => ({ status: 0, stdout, stderr: '' });
const failed = (stderr = '✘ [ERROR] non va') => ({ status: 1, stdout: '', stderr });

/** Quello che risponde ogni comando se va tutto bene; `answers` lo cambia: { 'wrangler deploy': failed() } o una funzione. */
const COMMANDS = {
  'git rev-parse': done('true'),
  'git branch': done('main\n'),
  'git fetch': done(),
  'git rev-list --count HEAD..origin/main': done('0\n'),
  'git rev-list --count origin/main..HEAD': done('0\n'),
  'git log': done('31/12/2026\n'),
  'git status': done(''),
  'npm test': done('ℹ tests 177\nℹ pass 177\nℹ fail 0\n'),
  'wrangler secret list': done('[{"name":"VAPID_PUBLIC_KEY"},{"name":"ACCOUNT_KEY"}]')
};

/** Il comando in un mondo finto. `old`: online c'è il server di prima; `says`: le risposte alle domande, in ordine. */
async function start({ args = [], answers = {}, says = [], old = true, down = false, ...rest } = {}) {
  const env = newEnv();
  const world = { ran: [], lines: [], asked: [], waited: 0, old, down };
  const reply = name => {
    const table = { ...COMMANDS, ...answers };
    const key = Object.keys(table).filter(start => name.startsWith(start)).sort((a, b) => b.length - a.length)[0];
    const found = key === undefined ? done() : table[key];
    return typeof found === 'function' ? found(world, env) : found;
  };
  world.status = await accendi({
    args, server: SERVER, node: '24.1.0', version: () => '4.156.1', say: line => world.lines.push(line),
    run(command, rest, { show = false } = {}) {
      const name = [command === 'npx' ? '' : command, ...rest].filter(Boolean).join(' ');
      world.ran.push((show ? '> ' : '') + name);
      if (name === 'wrangler deploy' && !answers['wrangler deploy']) world.old = false;
      return reply(name);
    },
    async ask(question) {
      world.asked.push(question.trim());
      return says.length ? says.shift() : '';
    },
    async wait(seconds) {
      world.waited += seconds;
      if (world.newAfter && world.waited >= world.newAfter) world.old = false;
    },
    async get(method, path) {
      if (world.down) return { status: 0, data: null };
      if (world.old && NEW.includes(path)) return { status: 404, data: { error: 'Indirizzo sconosciuto' } };
      const offline = () => { throw new Error('rete'); };
      const response = await handle(new Request(SERVER + path, { method }), env, { now: Date.UTC(2026, 11, 31, 10), fetch: offline });
      return { status: response.status, data: await response.json().catch(() => null) };
    },
    ...rest
  });
  world.text = world.lines.join('\n');
  world.changes = world.ran.filter(name => /d1 execute|wrangler deploy|accesso|secret put|rollback/.test(name));
  return world;
}

const PUBLISHED = ['wrangler d1 execute aura --remote --file=schema.sql --yes', 'wrangler deploy'];

test('dall\'inizio alla fine: controlla, chiede, pubblica e dice che cosa si è acceso', async () => {
  const world = await start({ says: ['sì', 'no'] });
  assert.equal(world.status, 0, world.text);
  assert.deepEqual(world.changes, PUBLISHED);
  assert.ok(world.ran.indexOf('npm test') < world.ran.indexOf(PUBLISHED[0]), 'prima i test');
  assert.match(world.text, /Accese adesso:\n {4}- i promemoria\n {4}- le frasi dette a Siri\n {4}- Aura che risponde\n {4}- la voce, dal microfono di Aura\n/);
  assert.match(world.text, /Si accendono:\n {4}- «Dividi in passi».*\n {4}- le attività dette a Claude\n/);
  assert.match(world.text, /177 test superati/);
  assert.match(world.text, /Fatto! Adesso, in Aura:\n {4}- I passi: .*\n {4}- Claude: /);
  assert.match(world.asked[1], /^Lo accendo adesso\?/, 'l\'account con Google si propone alla fine');
  assert.equal(world.waited, 0);
});

test('senza un sì non cambia niente: «no», invio, nessun terminale, «--prova»', async () => {
  for (const says of [['no'], [''], ['forse']]) {
    const world = await start({ says });
    assert.equal(world.status, 0);
    assert.deepEqual(world.changes, []);
    assert.match(world.text, /mi fermo: online non è cambiato niente/);
  }
  const trial = await start({ args: ['--prova'] });
  assert.deepEqual([trial.status, trial.changes, trial.asked], [0, [], []]);
  assert.match(trial.text, /solo prova[\s\S]*1 di 4[\s\S]*Prova finita: online non è cambiato niente\.$/);
});

test('«--si» pubblica senza domande, e non chiede di Google', async () => {
  const world = await start({ args: ['--si'] });
  assert.deepEqual([world.status, world.changes, world.asked], [0, PUBLISHED, []]);
});

test('i test che non passano fermano tutto, con quello che hanno detto', async () => {
  const world = await start({ says: ['sì'], answers: { 'npm test': failed('not ok 12 - la firma VAPID') } });
  assert.deepEqual([world.status, world.changes, world.asked], [1, [], []]);
  assert.match(world.text, /Un test non passa, quindi non pubblico[\s\S]*la firma VAPID/);
});

test('Cloudflare: senza accesso si apre il browser; se non si entra ci si ferma', async () => {
  let inside = false;
  const login = {
    'wrangler whoami': () => (inside ? done('{"loggedIn":true}') : failed('{"loggedIn":false}')),
    'wrangler login': () => { inside = true; return done(); }
  };
  const world = await start({ says: ['sì', 'no'], answers: login });
  assert.equal(world.status, 0, world.text);
  assert.ok(world.ran.includes('> wrangler login'), 'Wrangler parla con il terminale');
  const outside = await start({ says: ['sì'], answers: { 'wrangler whoami': failed() } });
  assert.deepEqual([outside.status, outside.changes], [1, []]);
  assert.match(outside.text, /L'accesso a Cloudflare non è riuscito/);
});

test('gli strumenti di Cloudflare si installano se mancano o sono di un\'altra versione', async () => {
  const world = await start({ says: ['no'], version: which => (which === 'wanted' ? '4.156.1' : '') });
  assert.ok(world.ran.includes('npm ci --no-audit --no-fund'));
  assert.ok(!(await start({ says: ['no'] })).ran.some(name => name.startsWith('npm ci')));
});

test('la cartella: si aggiorna solo in avanti e ricomincia; da un altro ramo si chiede; le modifiche si chiedono', async () => {
  const behind = { 'git rev-list --count HEAD..origin/main': done('3\n') };
  const world = await start({ args: ['--prova'], answers: behind });
  assert.deepEqual(world.ran.slice(-2), ['git merge --ff-only --quiet origin/main', '> node scripts/accendi.mjs --prova']);
  const stuck = await start({ answers: { ...behind, 'git merge': failed('fatal: Not possible to fast-forward') } });
  assert.equal(stuck.status, 1);
  assert.match(stuck.text, /Chiedi a Claude Code di sistemarle\.[\s\S]*Not possible to fast-forward/);
  const other = { 'git branch': done('feat/prova\n') };
  const branch = await start({ says: ['no'], answers: other });
  assert.deepEqual([branch.status, branch.ran.filter(name => /switch|merge|wrangler/.test(name))], [1, []]);
  assert.match(branch.asked[0], /un lavoro a parte \(feat\/prova\), e online va solo «main»/);
  const moved = await start({ says: ['sì'], answers: other });
  assert.ok(moved.ran.includes('git switch --quiet main'));
  assert.deepEqual([moved.ran.at(-1), moved.changes], ['> node scripts/accendi.mjs', []], 'ricomincia, con i file di «main»');
  const lost = await start({ says: ['sì'], answers: { ...other, 'git switch': failed('error: Your local changes would be overwritten') } });
  assert.deepEqual([lost.status, lost.changes], [1, []]);
  assert.match(lost.text, /modifiche che andrebbero perse[\s\S]*would be overwritten/);
  const mine = { 'git status': done(' M server/src/index.js\n') };
  assert.equal((await start({ says: ['no'], answers: mine })).status, 1);
  assert.deepEqual((await start({ says: ['sì', 'sì', 'no'], answers: mine })).changes, PUBLISHED);
  const zip = await start({ says: ['sì', 'no'], answers: { 'git rev-parse': failed('fatal: not a git repository') } });
  assert.deepEqual(zip.changes, PUBLISHED, 'una cartella scaricata senza Git va bene lo stesso');
});

test('Node vecchio: lo dice e non parte niente', async () => {
  for (const node of ['20.11.1', '22.12.0']) {
    const world = await start({ node });
    assert.deepEqual([world.status, world.ran], [1, []]);
    assert.match(world.text, /Serve Node\.js 22\.13 o più nuovo/);
  }
  assert.equal((await start({ node: '22.13.0', says: ['no'] })).status, 0);
});

test('se le tabelle non si aggiungono non si pubblica; se la pubblicazione non riesce resta quella di prima', async () => {
  const tables = await start({ says: ['sì'], answers: { 'wrangler d1 execute': failed('D1_ERROR') } });
  assert.deepEqual([tables.status, tables.changes], [1, [PUBLISHED[0]]]);
  const deploy = await start({ says: ['sì'], answers: { 'wrangler deploy': failed('10021') } });
  assert.deepEqual([deploy.status, deploy.changes], [1, PUBLISHED]);
  assert.match(deploy.text, /Online c'è ancora quella di prima\.[\s\S]*10021/);
});

test('la chiave degli account si crea solo se manca', async () => {
  const world = await start({ says: ['sì', 'no'], answers: { 'wrangler secret list': done('[{"name":"VAPID_PUBLIC_KEY"}]') } });
  assert.deepEqual(world.changes, [PUBLISHED[0], 'node scripts/accesso.mjs', PUBLISHED[1]]);
});

test('dopo la pubblicazione aspetta che ci siano tutte; se il server non risponde propone di tornare indietro', async () => {
  const slow = await start({ says: ['sì', 'no'], answers: { 'wrangler deploy': world => { world.newAfter = 15; return done(); } } });
  assert.deepEqual([slow.status, slow.waited], [0, 15]);
  assert.match(slow.text, /Fatto! Adesso, in Aura:/);
  const stuck = await start({ says: ['sì', 'no'], answers: { 'wrangler deploy': () => done() } });
  assert.deepEqual([stuck.status, stuck.waited], [0, 60]);
  assert.match(stuck.text, /Non le vedo ancora, riprova tra qualche minuto:\n {4}- «Dividi in passi»/);
  const dead = await start({ says: ['sì', 'sì'], answers: { 'wrangler deploy': world => { world.down = true; return done(); } } });
  assert.deepEqual([dead.status, dead.changes.at(-1), dead.waited], [1, 'wrangler rollback --yes --message accendi', 60]);
  assert.match(dead.text, /È tornata la versione di prima/);
  const keep = await start({ says: ['sì', 'no'], answers: { 'wrangler deploy': world => { world.down = true; return done(); } } });
  assert.deepEqual([keep.status, keep.changes], [1, PUBLISHED]);
});

test('Google: i due codici li chiede Wrangler nel terminale, e l\'indirizzo da incollare è quello del server', async () => {
  const answers = { 'wrangler deploy': (world, env) => { world.old = false; env.ACCOUNT_KEY = 'k'.repeat(43); return done(); } };
  const names = ['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET'];
  names.forEach(name => { answers['wrangler secret put ' + name] = (world, env) => { env[name] = 'valore-di-prova'; return done(); }; });
  const world = await start({ says: ['sì', 'sì', ''], answers });
  assert.equal(world.status, 0, world.text);
  assert.deepEqual(world.changes.slice(2), names.map(name => '> wrangler secret put ' + name));
  assert.ok(world.text.includes(SERVER + '/auth/google/callback'));
  assert.match(world.text, /\[ok\] Acceso[\s\S]*- L'account: Impostazioni/);
  assert.ok(!world.text.includes('valore-di-prova'), 'i codici non si vedono');
});

test('che cosa è acceso si capisce dalle risposte vere del server', async () => {
  const env = newEnv();
  const get = async (method, path) => {
    const response = await handle(new Request(SERVER + path, { method }), env, { now: 0, fetch: null });
    return { status: response.status, data: await response.json().catch(() => null) };
  };
  assert.deepEqual(await online(get), { up: true, on: FEATURES.map(({ id }) => id).filter(id => id !== 'google') });
  assert.deepEqual(await online(async () => ({ status: 0, data: null })), { up: false, on: [] });
  const broken = async (method, path) => (path === '/api/health' ? { status: 200, data: { ok: true } } : { status: 500, data: null });
  assert.deepEqual((await online(broken)).on, [], 'un errore del server non vuol dire accesa');
});

test('il doppio clic su Windows: solo caratteri semplici, e fa partire questo comando', () => {
  const file = readFileSync(new URL('../../Accendi Aura.cmd', import.meta.url), 'latin1');
  assert.match(file, /^[\x20-\x7e\r\n]+$/, 'il terminale di Windows sbaglia le lettere accentate');
  assert.match(file, /npm run --silent accendi/);
});
