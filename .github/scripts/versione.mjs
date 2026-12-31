/*
 * La versione dell'app e le impronte dei suoi file, in app-attivita/sw.js (P-019, passo 19.2; app-attivita/docs/apertura.md).
 *
 *   node .github/scripts/versione.mjs 90   scrive la versione 90 in sw.js, in js/update.js e in index.html, e le impronte
 *   node .github/scripts/versione.mjs      riscrive solo le impronte, dopo un'altra modifica nella stessa Pull Request
 *
 * L'impronta è lo SHA-256 del file com'è nel repository, come la vuole il browser («sha256-…»). Su Windows Git può dare ai testi
 * gli a capo di Windows, che sul sito non ci sono: qui non contano. La CI rifà il conto (check_prints in run-frontend-tests.py).
 */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const APP = process.env.AURA_APP || join(dirname(fileURLToPath(import.meta.url)), '../../app-attivita'); // AURA_APP: nei test
const VERSIONS = {
  'sw.js': /^(const CACHE_VERSION = 'aura-tasks-v)\d+(';)$/m,
  'js/update.js': /^(\s*const VERSION = 'aura-tasks-v)\d+(';)$/m,
  'index.html': /^(<html [^>]*data-version="aura-tasks-v)\d+(")/m
};
const BLOCK = /^(const APP_FILES = \{\n)([\s\S]*?)(\n\};)$/m;
const ROW = /^  '(\.\/[^']+)': '([^']*)',?$/;

const isText = name => !/\.(?:png|webp)$/.test(name);

function read(name) {
  if (!existsSync(join(APP, name))) fail('Non esiste ' + name + ' in app-attivita');
  return readFileSync(join(APP, name), 'utf8').replace(/\r\n/g, '\n');
}

/** Riscrive un file con gli a capo che aveva. */
function write(name, text) {
  const windows = readFileSync(join(APP, name), 'utf8').includes('\r\n');
  writeFileSync(join(APP, name), windows ? text.replace(/\n/g, '\r\n') : text);
}

function printOf(name) {
  const bytes = readFileSync(join(APP, name));
  const content = isText(name) ? Buffer.from(bytes.toString('latin1').replace(/\r\n/g, '\n'), 'latin1') : bytes;
  return 'sha256-' + createHash('sha256').update(content).digest('base64');
}

function fail(message) {
  console.error(message);
  process.exit(1);
}

const [number] = process.argv.slice(2);
if (number !== undefined && !/^\d+$/.test(number)) fail('La versione è un numero, per esempio: node .github/scripts/versione.mjs 90');
Object.entries(VERSIONS).forEach(([name, pattern]) => {
  const text = read(name);
  if (!pattern.test(text)) fail('Non trovo la versione in ' + name);
  if (number !== undefined) write(name, text.replace(pattern, '$1' + number + '$2'));
});

const worker = read('sw.js');
const block = BLOCK.exec(worker);
if (!block) fail('Non trovo APP_FILES in sw.js');
let changed = 0;
const rows = block[2].split('\n').map(line => {
  const row = ROW.exec(line);
  if (!row) fail('Una riga di APP_FILES non va: ' + line.trim());
  if (!existsSync(join(APP, row[1]))) fail('Non esiste ' + row[1] + ', che è in APP_FILES di sw.js');
  const print = printOf(row[1]);
  if (print !== row[2]) changed += 1;
  return "  '" + row[1] + "': '" + print + "'";
});
write('sw.js', worker.replace(BLOCK, () => block[1] + rows.join(',\n') + block[3]));
console.log('Versione ' + /'aura-tasks-v(\d+)'/.exec(read('sw.js'))[1] + ', ' + rows.length + ' file, ' + changed + ' impronte cambiate');
