/*
 * «Accendi»: pubblica il server di Aura con un comando solo, un passo alla volta, e dice in parole semplici che cosa si accende
 * (P-019; guida nel README, «Aggiornare il server»). Su Windows basta un doppio clic su «Accendi Aura.cmd», nella cartella del
 * progetto.
 *
 *   npm run accendi               controlla, chiede, pubblica e riprova gli indirizzi
 *   npm run accendi -- --prova    controlla soltanto: online non cambia niente
 *   npm run accendi -- --si       senza la domanda prima di pubblicare, per chi ha già detto di sì
 *
 * Fa quello che si farebbe a mano, nell'ordine giusto: la cartella aggiornata, l'accesso a Cloudflare, i test, le tabelle
 * (schema.sql aggiunge e non cancella), la chiave degli account (scripts/accesso.mjs), la pubblicazione. Fino alla domanda non
 * cambia niente online. Se dopo il server non risponde, propone di tornare alla versione di prima.
 * Non legge e non mostra nessun segreto: i due codici di Google si incollano direttamente a Wrangler, che non li fa vedere.
 */
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';

const SCRIPT = fileURLToPath(import.meta.url);
const ROOT = join(dirname(SCRIPT), '..');
const NODE_MIN = [22, 13];

/** Risponde, anche se vuole un codice (401): l'indirizzo c'è. Un server più vecchio direbbe 404. */
const exists = ({ status }) => status >= 200 && status < 500 && status !== 404 && status !== 405;

/** Le funzioni che hanno bisogno del server, e l'indirizzo che dice se sono accese. `todo`: che cosa fare per provarla. */
export const FEATURES = [
  { id: 'push', name: 'i promemoria', ask: ['GET', '/api/push/key'], is: exists },
  { id: 'siri', name: 'le frasi dette a Siri', ask: ['GET', '/api/inbox'], is: exists },
  { id: 'aura', name: 'Aura che risponde', ask: ['POST', '/api/assistant/chat'], is: exists },
  {
    id: 'voice', name: 'la voce, dal microfono di Aura', ask: ['POST', '/api/assistant/transcribe'], is: exists,
    todo: 'La voce: tocca il volto di Aura e poi il microfono.'
  },
  {
    // Non ha un indirizzo suo: è arrivata nella chat dell'assistente poco dopo quello dell'account
    id: 'steps', name: '«Dividi in passi», quando scrivi un\'attività', ask: ['GET', '/api/account/config'], is: exists,
    todo: 'I passi: in «Nuova attività» scrivi un titolo, apri «Passi» e tocca «Dividi in passi».'
  },
  {
    id: 'claude', name: 'le attività dette a Claude', ask: ['GET', '/.well-known/oauth-protected-resource'], is: exists,
    todo: 'Claude: Impostazioni, riga «Claude», «Come collegarlo».'
  },
  {
    id: 'google', name: 'l\'account, con gli stessi dati su tutti i dispositivi', ask: ['GET', '/api/account/config'],
    is: ({ status, data }) => status === 200 && Boolean(data && data.google), todo: 'L\'account: Impostazioni, riga «Account», «Accedi con Google».'
  }
];

/** Che cosa c'è online: { up, on }, con `on` gli id delle funzioni accese. `get(metodo, indirizzo)` dà { status, data }. */
export async function online(get) {
  const health = await get('GET', '/api/health');
  if (!health.data || health.data.ok !== true) return { up: false, on: [] };
  const answers = await Promise.all(FEATURES.map(({ ask }) => get(...ask)));
  return { up: true, on: FEATURES.filter(({ is }, i) => is(answers[i])).map(({ id }) => id) };
}

/** Uno sbaglio che si spiega a parole: si ferma tutto, e chi legge sa che cosa fare. */
class Stop extends Error {
  constructor(message, result) {
    super(message);
    this.details = result ? (result.stderr || result.stdout || '').trim().split('\n').filter(line => line.trim()).slice(-12) : [];
  }
}

const STOPPED = 'Mi fermo: online non è cambiato niente.';
const isYes = text => /^\s*(?:s|si|sì|ok|y|yes)\s*$/i.test(text || '');
const names = ids => FEATURES.filter(({ id }) => ids.includes(id)).map(({ name }) => '    - ' + name);
const ok = ({ status }) => status === 0;
const textOf = result => (result.stdout || '').trim();

/**
 * Tutto il percorso. Restituisce 0 se è andata bene (anche con una risposta «no»), 1 se si è fermato.
 * Le dipendenze sono finte nei test:
 * - run(comando, argomenti, { show }) → { status, stdout, stderr }; `show` lascia parlare il comando con il terminale;
 * - ask(domanda) → la risposta; get(metodo, indirizzo) → { status, data }; say(riga); wait(secondi);
 * - version(che) → la versione di Wrangler 'wanted' (in package-lock.json) o 'installed', '' se non c'è.
 */
export async function accendi({ run, ask, get, say, wait, version, node = process.versions.node, server, args = [] }) {
  const npx = (rest, options) => run('npx', ['wrangler', ...rest], options);
  const only = args.includes('--prova');
  let step = 0;
  const title = text => say('\n' + (step += 1) + ' di ' + (only ? 4 : 6) + '. ' + text);
  const good = text => say('   [ok] ' + text);

  /**
   * La cartella: l'ultima versione di «main», perché online va solo quella. Restituisce true se ha cambiato i file: allora si
   * ricomincia, con il codice nuovo di questo comando.
   */
  async function folder() {
    const [major, minor] = node.split('.').map(Number);
    if (major < NODE_MIN[0] || (major === NODE_MIN[0] && minor < NODE_MIN[1])) {
      throw new Stop('Serve Node.js ' + NODE_MIN.join('.') + ' o più nuovo, qui c\'è il ' + node +
        '. Scarica la versione LTS da https://nodejs.org, installala e riprova.');
    }
    if (!ok(run('git', ['rev-parse', '--is-inside-work-tree']))) {
      say('   Questa cartella non viene da Git: non so dire se è l\'ultima versione.');
      return false;
    }
    const branch = textOf(run('git', ['branch', '--show-current']));
    const elsewhere = branch !== 'main';
    if (elsewhere) {
      const yes = await ask('   La cartella è su un lavoro a parte (' + (branch || 'senza nome') + '), e online va solo «main».\n' +
        '   Passo a «main»? Quel lavoro resta dov\'è. Scrivi sì o no: ');
      if (!isYes(yes)) throw new Stop(STOPPED);
      const move = run('git', ['switch', '--quiet', 'main']);
      if (!ok(move)) {
        throw new Stop('Non riesco a passare a «main»: qui ci sono modifiche che andrebbero perse. Chiedi a Claude Code di sistemarle.', move);
      }
    }
    if (!ok(run('git', ['fetch', '--quiet', 'origin', 'main']))) {
      say('   GitHub non risponde: non so dire se è l\'ultima versione.');
    } else if (Number(textOf(run('git', ['rev-list', '--count', 'HEAD..origin/main']))) > 0) {
      // Solo in avanti: se qui c'è del lavoro diverso Git si ferma, e non si perde niente
      const update = run('git', ['merge', '--ff-only', '--quiet', 'origin/main']);
      if (!ok(update)) {
        throw new Stop('C\'è una versione più nuova, ma qui ci sono modifiche che non riesco a mettere insieme. ' +
          'Chiedi a Claude Code di sistemarle.', update);
      }
      good('Ho scaricato l\'ultima versione');
      return true;
    }
    if (elsewhere) return true;
    good('È l\'ultima versione, del ' + textOf(run('git', ['log', '-1', '--format=%cd', '--date=format:%d/%m/%Y'])));
    const mine = textOf(run('git', ['status', '--porcelain', '--untracked-files=no', '--', '.'])) ||
      Number(textOf(run('git', ['rev-list', '--count', 'origin/main..HEAD', '--', '.']))) > 0;
    if (mine) {
      const yes = await ask('   Qui però ci sono modifiche al server che su GitHub non ci sono, e andrebbero online anche quelle.\n' +
        '   Vado avanti lo stesso? Scrivi sì o no: ');
      if (!isYes(yes)) throw new Stop(STOPPED);
    }
    return false;
  }

  /** Cloudflare: Wrangler installato, e l'accesso fatto. Se manca si apre il browser. */
  function cloudflare() {
    if (version('installed') !== version('wanted')) {
      say('   Preparo gli strumenti di Cloudflare: ci vuole circa un minuto…');
      const install = run('npm', ['ci', '--no-audit', '--no-fund']);
      if (!ok(install)) throw new Stop('Non riesco a installare gli strumenti di Cloudflare. Controlla la connessione e riprova.', install);
    }
    if (!ok(npx(['whoami', '--json']))) {
      say('   Si apre il browser: accedi a Cloudflare e premi «Allow», poi torna qui.');
      npx(['login'], { show: true });
      if (!ok(npx(['whoami', '--json']))) {
        throw new Stop('L\'accesso a Cloudflare non è riuscito. Riprova quando vuoi: online non è cambiato niente.');
      }
    }
    // Con più account Wrangler chiede quale usare, una volta sola: allora la risposta va scritta nel terminale
    if (!ok(npx(['secret', 'list']))) npx(['secret', 'list'], { show: true });
    const list = npx(['secret', 'list']);
    if (!ok(list)) throw new Stop('Sei dentro, ma non trovo il server «aura» in questo account di Cloudflare.', list);
    good('Sei dentro');
    return list.stdout;
  }

  function tests() {
    const result = run('npm', ['test']);
    if (!ok(result)) throw new Stop('Un test non passa, quindi non pubblico. Chiedi a Claude Code: «i test del server falliscono».', result);
    const passed = /^\D*pass (\d+)/m.exec(result.stdout || '');
    good(passed ? passed[1] + ' test superati' : 'Superati');
  }

  function publish(secrets) {
    const tables = npx(['d1', 'execute', 'aura', '--remote', '--file=schema.sql', '--yes']);
    if (!ok(tables)) throw new Stop('Non riesco ad aggiungere le tabelle nuove. Online c\'è ancora la versione di prima.', tables);
    good('Le tabelle nuove ci sono');
    if (!/\bACCOUNT_KEY\b/.test(secrets)) {
      const key = run('node', ['scripts/accesso.mjs']);
      if (!ok(key)) throw new Stop('Non riesco a creare la chiave degli account. Online c\'è ancora la versione di prima.', key);
      good('Creata la chiave degli account, che nessuno vede');
    }
    const deploy = npx(['deploy']);
    if (!ok(deploy)) throw new Stop('Cloudflare non ha accettato la versione nuova. Online c\'è ancora quella di prima.', deploy);
    good('Pubblicato');
  }

  /** Dopo la pubblicazione ci vuole qualche secondo: si riprova finché ci sono tutte, o per un minuto. */
  async function settled(wanted) {
    let now = await online(get);
    for (let tries = 0; tries < 12 && !(now.up && wanted.every(id => now.on.includes(id))); tries += 1) {
      await wait(5);
      now = await online(get);
    }
    return now;
  }

  async function undo() {
    if (!isYes(await ask('   Il server non risponde. Torno alla versione di prima? Scrivi sì o no: '))) return;
    const back = npx(['rollback', '--yes', '--message', 'accendi']);
    say(ok(back) ? '   [ok] È tornata la versione di prima.' : '   Non ci riesco. Chiedi a Claude Code: «riporta il server alla versione di prima».');
  }

  /** L'accesso con Google: due codici che si prendono una volta sola. Li legge Wrangler, qui non passano. */
  async function google() {
    say('\nResta spento l\'account con Google: tiene gli stessi dati sul telefono e sul computer. È gratis, e serve una');
    say('decina di minuti una volta sola.');
    if (!isYes(await ask('Lo accendo adesso? Scrivi sì o no: '))) {
      say('Va bene. Quando vuoi, rifai questo comando.');
      return false;
    }
    [
      '', '   1. Apri https://console.cloud.google.com, accedi, e in alto: Seleziona un progetto, Nuovo progetto, nome Aura, Crea.',
      '   2. Dal menu apri «Google Auth Platform» e premi Inizia: nome Aura, la tua email, pubblico Esterno, Crea.',
      '   3. Pubblico, Utenti di prova, Aggiungi utenti: il tuo account Google.',
      '   4. Client, Crea client, Applicazione web, nome «Aura server». In «URI di reindirizzamento autorizzati» incolla:',
      '      ' + server + '/auth/google/callback',
      '   5. Crea: Google mostra l\'ID client e il Client secret. Lascia aperta quella finestra.', ''
    ].forEach(line => say(line));
    await ask('Quando li hai davanti premi Invio: ');
    for (const [secret, name] of [['GOOGLE_CLIENT_ID', 'l\'ID client'], ['GOOGLE_CLIENT_SECRET', 'il Client secret']]) {
      say('\n   Incolla ' + name + ' (non si vede mentre lo incolli) e premi Invio.');
      if (!ok(npx(['secret', 'put', secret], { show: true }))) throw new Stop('Non salvato. Il resto è acceso: per Google rifai questo comando.');
    }
    const on = (await settled(['google'])).on.includes('google');
    say(on ? '\n   [ok] Acceso' : '\n   Non lo vedo ancora acceso. Riprova tra qualche minuto con questo comando.');
    return on;
  }

  try {
    say('Accendo il server di Aura' + (only ? ' (solo prova: online non cambia niente)' : ''));
    title('La cartella');
    if (await folder()) return run('node', ['scripts/accendi.mjs', ...args], { show: true }).status;
    title('Cloudflare');
    const secrets = cloudflare();
    title('I test');
    tests();
    title('Che cosa cambia');
    const before = await online(get);
    if (!before.up) say('   Adesso il server non risponde.');
    else ['   Accese adesso:', ...names(before.on)].forEach(line => say(line));
    const coming = FEATURES.map(({ id }) => id).filter(id => id !== 'google' && !before.on.includes(id));
    if (coming.length) ['   Si accendono:', ...names(coming)].forEach(line => say(line));
    else say('   Sono già accese tutte: va online l\'ultima versione, con le correzioni.');
    say('   Resta gratis, con l\'account di Cloudflare sul piano gratuito com\'è adesso.');
    if (only) {
      say('\nProva finita: online non è cambiato niente.');
      return 0;
    }
    if (!args.includes('--si') && !isYes(await ask('\n   Pubblico? Scrivi sì o no: '))) {
      say('Va bene, mi fermo: online non è cambiato niente.');
      return 0;
    }
    title('Pubblico');
    publish(secrets);
    title('Controllo');
    const after = await settled([...before.on, ...coming]);
    if (!after.up) {
      await undo();
      return 1;
    }
    ['   Accese:', ...names(after.on)].forEach(line => say(line));
    const missing = coming.filter(id => !after.on.includes(id));
    if (missing.length) ['   Non le vedo ancora, riprova tra qualche minuto:', ...names(missing)].forEach(line => say(line));
    if (!after.on.includes('google') && !args.includes('--si') && await google()) after.on.push('google');
    const fresh = FEATURES.filter(({ id, todo }) => todo && after.on.includes(id) && !before.on.includes(id));
    say('\nFatto!' + (fresh.length ? ' Adesso, in Aura:' : ''));
    fresh.forEach(({ todo }) => say('    - ' + todo));
    return 0;
  } catch (err) {
    if (!(err instanceof Stop)) throw err;
    say('\n' + err.message);
    if (err.details.length) ['', 'Che cosa ha risposto il comando:', ...err.details.map(line => '    ' + line)].forEach(line => say(line));
    return 1;
  }
}

/* ---------- Le dipendenze vere ---------- */

/** Esegue un comando nella cartella del server. Gli argomenti sono parole fisse, scritte in questo file. */
function run(command, args, { show = false } = {}) {
  const options = {
    cwd: ROOT, encoding: 'utf8', stdio: show ? 'inherit' : 'pipe', maxBuffer: 32 * 1024 * 1024,
    env: { ...process.env, WRANGLER_SEND_METRICS: 'false', ...(show ? {} : { NO_COLOR: '1' }) }
  };
  if (command === 'node') return spawnSync(process.execPath, args, options);
  // Su Windows npm e npx sono file .cmd e passano dalla shell
  const windows = process.platform === 'win32' && command !== 'git';
  const result = windows ? spawnSync([command, ...args].join(' '), { ...options, shell: true }) : spawnSync(command, args, options);
  return { ...result, status: result.status === null ? 1 : result.status };
}

/** L'indirizzo del server è quello che usa l'app. */
const serverUrl = () => /const SERVER_URL = '([^']+)'/.exec(readFileSync(join(ROOT, '../app-attivita/js/remote.js'), 'utf8'))[1];

async function get(method, path) {
  try {
    const response = await fetch(serverUrl() + path, { method, signal: AbortSignal.timeout(15000) });
    return { status: response.status, data: await response.json().catch(() => null) };
  } catch (err) {
    return { status: 0, data: null }; // senza rete, o senza risposta
  }
}

/** Una domanda nel terminale. Senza un terminale (lo esegue un altro programma) la risposta è vuota: vale «no». */
async function ask(question) {
  if (!process.stdin.isTTY) return '';
  const terminal = createInterface({ input: process.stdin, output: process.stdout });
  try {
    return await terminal.question(question);
  } finally {
    terminal.close();
  }
}

function version(which) {
  try {
    if (which === 'installed') return JSON.parse(readFileSync(join(ROOT, 'node_modules/wrangler/package.json'), 'utf8')).version;
    return JSON.parse(readFileSync(join(ROOT, 'package-lock.json'), 'utf8')).packages['node_modules/wrangler'].version;
  } catch (err) {
    return '';
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = await accendi({
    run, ask, get, version, server: serverUrl(), args: process.argv.slice(2),
    say: line => console.log(line), wait: seconds => new Promise(resolve => setTimeout(resolve, seconds * 1000))
  });
}
