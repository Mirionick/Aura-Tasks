/*
 * Prepara l'accesso con Google (prova tecnica, P-002 passo 5a) nei secrets di Cloudflare.
 *
 *   npm run accesso      crea ACCOUNT_KEY (32 byte casuali) se manca, e dice quali secrets mancano ancora
 *
 * ACCOUNT_KEY non si stampa e non si cambia mai: da lei dipende l'identità degli account, perché l'id di un account è
 * un HMAC dell'identificativo Google fatto con questa chiave. Con una chiave nuova, ogni account Google diventerebbe un
 * account di Aura nuovo. Arriva a Wrangler attraverso lo standard input, come le chiavi VAPID (scripts/vapid.mjs).
 * GOOGLE_CLIENT_ID e GOOGLE_CLIENT_SECRET li inserisce il Product Owner con `npx wrangler secret put`, che non li mostra.
 */
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const accountKey = randomBytes(32).toString('base64url');

/** Esegue Wrangler; l'eventuale `input` arriva dallo standard input, quindi non compare tra gli argomenti. */
function wrangler(commandArgs, input) {
  const options = { cwd: root, input, encoding: 'utf8', env: { ...process.env, WRANGLER_SEND_METRICS: 'false' } };
  // Su Windows npx è un file .cmd e passa dalla shell: il comando è composto solo da parole fisse, scritte in questo file.
  const result = process.platform === 'win32'
    ? spawnSync(['npx', 'wrangler', ...commandArgs].join(' '), { ...options, shell: true })
    : spawnSync('npx', ['wrangler', ...commandArgs], options);
  // Rete di sicurezza: la chiave non deve comparire in nessun messaggio.
  const hide = text => String(text || '').split(accountKey).join('[nascosta]');
  return { status: result.status, stdout: hide(result.stdout), stderr: hide(result.stderr) };
}

const list = wrangler(['secret', 'list']);
if (list.status !== 0) {
  console.error('Non riesco a leggere i secrets del Worker "aura". Hai fatto `npx wrangler login` e il primo `npx wrangler deploy`?');
  console.error(list.stderr);
  process.exit(1);
}
const has = name => new RegExp('\\b' + name + '\\b').test(list.stdout);

if (has('ACCOUNT_KEY')) {
  console.log('ACCOUNT_KEY c\'è già: la lascio com\'è (non va mai cambiata).');
} else {
  const saved = wrangler(['secret', 'bulk'], JSON.stringify({ ACCOUNT_KEY: accountKey }));
  if (saved.status !== 0) {
    console.error('Salvataggio di ACCOUNT_KEY non riuscito.');
    console.error(saved.stderr || saved.stdout);
    process.exit(1);
  }
  console.log('ACCOUNT_KEY creata e salvata nei secrets di Cloudflare. Non si mostra e non va mai cambiata.');
}

const missing = ['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET'].filter(name => !has(name));
if (missing.length) {
  console.log('Mancano ancora: ' + missing.join(' e ') + '. Per ognuno scrivi `npx wrangler secret put NOME`, incolla il valore');
  console.log('copiato dalla console di Google e premi Invio (il valore non si vede). Poi `npm run db:init` e `npm run deploy`.');
} else {
  console.log('Ci sono anche GOOGLE_CLIENT_ID e GOOGLE_CLIENT_SECRET. Adesso `npm run db:init`, poi `npm run deploy`;');
  console.log('alla fine l\'indirizzo /api/account/config del server deve rispondere {"google":true}.');
}
