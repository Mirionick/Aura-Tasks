/*
 * Aura — sincronizzazione tra dispositivi (P-002, passo 5b; specifica in app-attivita/docs/sincronizzazione.md).
 * Con la sessione dell'account (account.js), mai con il codice del dispositivo:
 * - GET /api/sync?since=N: i record cambiati dopo la versione N, cancellazioni comprese, in ordine di versione, a pagine;
 * - POST /api/sync: fino a 200 modifiche. Ognuna entra solo se parte dalla versione di adesso (baseRev); se no è un
 *   conflitto, che il dispositivo unisce e rimanda. Lo stesso invio due volte (stesso op) non cambia niente.
 * Le versioni (rev) le dà il server con il contatore dell'account (seq): crescono sempre, nell'ordine in cui i record si
 * scrivono, e non si ripetono. Il server non legge i corpi: controlla tipo, id, JSON e grandezza, li conserva così come
 * li ha scritti e li rimanda senza rileggerli. Nei log non finiscono mai corpi, id o account.
 */
import { requireSession } from './account.js';
import { HttpError, jsonText, randomToken, readJsonBytes } from './http.js';
import { ACCOUNT_TEXTS, SYNC_TEXTS } from './text.js';

const DAY = 24 * 60 * 60 * 1000;

/** Limiti: tengono la sincronizzazione nel piano gratuito di D1 (100.000 righe scritte al giorno per tutto il server). */
export const SYNC_LIMITS = {
  page: 500,              // record per pagina del GET
  changes: 200,           // modifiche per invio
  request: 256 * 1024,    // byte (UTF-8) di un invio, contati anche senza Content-Length
  body: 4 * 1024,         // byte (UTF-8) del corpo di un record
  ops: 8,                 // op accettati che ogni record ricorda, per riconoscere un invio ripetuto
  records: 20000,         // record per account, cancellazioni comprese (variabile SYNC_MAX_RECORDS)
  writesPerAccount: 2000, // modifiche accettate per account nel giorno UTC (variabile SYNC_MAX_WRITES_PER_ACCOUNT)
  writesTotal: 20000,     // modifiche accettate in tutto il server nel giorno UTC (variabile SYNC_MAX_WRITES_TOTAL)
  attempts: 3,            // letture e scritture rifatte se un altro invio dello stesso account passa prima; poi 503
  tombstoneDays: 180      // dopo, la pulizia oraria toglie le cancellazioni
};

/** I tipi di record (specifica, «Che cosa si sincronizza»). */
export const SYNC_KINDS = ['task', 'list', 'item', 'reward', 'done', 'focus', 'spent', 'shop', 'vacation', 'challenge', 'milestone', 'look', 'legacy'];

const RECORD_ID = /^[A-Za-z0-9_.:-]{1,100}$/;
const OP = /^[A-Za-z0-9_-]{8,64}$/;
const SINCE = /^\d{1,15}$/;
const TOTAL = '*'; // in sync_accounts, la riga del conto di tutto il server
const encoder = new TextEncoder();

/* ---------- GET /api/sync?since=N ---------- */

/**
 * I record con rev > N, in ordine di rev, al massimo `page`: { tag, seq, full, more, changes: [{ kind, id, rev,
 * deleted, body }] }. La pagina dopo si chiede con N uguale all'ultima rev ricevuta. `full` vale true se N è sotto
 * pruned_seq: al dispositivo può mancare una cancellazione già tolta dalla pulizia, e ricomincia da 0. Account e record
 * si leggono nello stesso batch, cioè nello stesso momento.
 */
export async function getChanges(request, env, deps) {
  const session = await requireSession(request, env, deps);
  const raw = new URL(request.url).searchParams.get('since');
  if (raw === null || !SINCE.test(raw)) throw new HttpError(400, SYNC_TEXTS.invalid);
  const since = Number(raw);
  const read = await env.DB.batch([
    ensureAccount(env, deps, session.accountId),
    env.DB.prepare('SELECT tag, seq, pruned_seq AS prunedSeq FROM sync_accounts WHERE account_id = ?').bind(session.accountId),
    env.DB.prepare('SELECT kind, id, rev, deleted, body FROM sync_records WHERE account_id = ? AND rev > ? ORDER BY rev LIMIT ?')
      .bind(session.accountId, since, SYNC_LIMITS.page + 1)
  ]);
  const account = read[1].results[0];
  if (!account) throw new HttpError(401, ACCOUNT_TEXTS.signedOut); // l'account è stato eliminato un attimo fa
  const rows = read[2].results;
  const changes = rows.slice(0, SYNC_LIMITS.page).map(row => '{' + identity(row) + ',' + state(row) + '}');
  return jsonText(
    '{"tag":' + JSON.stringify(account.tag) + ',"seq":' + account.seq + ',"full":' + (since < account.prunedSeq) +
    ',"more":' + (rows.length > SYNC_LIMITS.page) + ',"changes":[' + changes.join(',') + ']}'
  );
}

/* ---------- POST /api/sync ---------- */

/**
 * { changes: [{ op, kind, id, baseRev, deleted?, body? }] }: al massimo `changes`, ogni record al massimo una volta.
 * Risponde { seq, results: [{ kind, id, status, rev, current? }] }, nello stesso ordine:
 * - 'ok': accettata (rev = la versione nuova), oppure già accettata prima con lo stesso op (rev = quella di allora: la
 *   risposta di prima si era persa per strada, e non si scrive niente);
 * - 'conflict': baseRev non è la versione di adesso. rev e current ({ rev, deleted, body }) sono il record di adesso;
 *   current è null se il server non ce l'ha (mai avuto, o cancellazione già tolta dalla pulizia). Non si scrive niente.
 * Se un altro invio dello stesso account scrive tra la lettura e la scrittura, il batch non scrive niente (ogni
 * istruzione vale solo con il seq letto) e si rifà tutto, al massimo `attempts` volte; poi 503.
 */
export async function postChanges(request, env, deps) {
  const session = await requireSession(request, env, deps);
  const changes = readChanges(await readJsonBytes(request, SYNC_LIMITS.request));
  for (let attempt = 0; attempt < SYNC_LIMITS.attempts; attempt++) {
    const response = await applyChanges(env, deps, session.accountId, changes);
    if (response) return response;
  }
  console.warn('Sincronizzazione: troppi invii insieme dallo stesso account');
  throw new HttpError(503, SYNC_TEXTS.busy);
}

/** Le modifiche dell'invio, controllate: op, tipo, id, baseRev e corpo (un oggetto JSON di al massimo 4 KB). */
function readChanges(payload) {
  const list = isObject(payload) && Array.isArray(payload.changes) ? payload.changes : null;
  if (!list || !list.length || list.length > SYNC_LIMITS.changes) throw new HttpError(400, SYNC_TEXTS.invalid);
  const seen = new Set();
  return list.map(item => {
    if (!isObject(item)) throw new HttpError(400, SYNC_TEXTS.invalid);
    const { op, kind, id, baseRev, deleted = false } = item;
    const valid = typeof op === 'string' && OP.test(op) && SYNC_KINDS.includes(kind) && typeof id === 'string' &&
      RECORD_ID.test(id) && Number.isSafeInteger(baseRev) && baseRev >= 0 && typeof deleted === 'boolean' &&
      (deleted ? item.body === undefined || item.body === null : isObject(item.body));
    const key = valid ? kind + ':' + id : '';
    if (!valid || seen.has(key)) throw new HttpError(400, SYNC_TEXTS.invalid);
    seen.add(key);
    const body = deleted ? null : JSON.stringify(item.body);
    if (body !== null && encoder.encode(body).length > SYNC_LIMITS.body) throw new HttpError(413, SYNC_TEXTS.tooBig);
    return { op, kind, id, baseRev, deleted, body, key };
  });
}

/**
 * Una lettura (contatori e record toccati) e, se qualcosa entra, una scrittura in un solo batch, che è una
 * transazione. Restituisce la risposta, oppure null se un altro invio dello stesso account è passato in mezzo.
 */
async function applyChanges(env, deps, accountId, changes) {
  const today = new Date(deps.now).toISOString().slice(0, 10);
  const read = await env.DB.batch([
    ensureAccount(env, deps, accountId),
    env.DB.prepare('SELECT seq, records, writes_day AS writesDay, writes FROM sync_accounts WHERE account_id = ?').bind(accountId),
    env.DB.prepare('SELECT writes_day AS writesDay, writes FROM sync_accounts WHERE account_id = ?').bind(TOTAL),
    env.DB.prepare(
      'SELECT r.kind, r.id, r.rev, r.deleted, r.body, r.ops FROM json_each(?) AS j JOIN sync_records AS r ' +
      "ON r.account_id = ? AND r.kind = json_extract(j.value, '$[0]') AND r.id = json_extract(j.value, '$[1]')"
    ).bind(JSON.stringify(changes.map(change => [change.kind, change.id])), accountId)
  ]);
  const account = read[1].results[0];
  if (!account) throw new HttpError(401, ACCOUNT_TEXTS.signedOut);
  const stored = new Map(read[3].results.map(row => [row.kind + ':' + row.id, row]));

  let seq = account.seq;
  let added = 0;
  const writes = [];
  const results = changes.map(change => {
    const row = stored.get(change.key) || null;
    const ops = row ? JSON.parse(row.ops) : [];
    const before = ops.find(entry => entry[0] === change.op);
    if (before) return { change, status: 'ok', rev: before[1] };
    if (change.baseRev !== (row ? row.rev : 0)) return { change, status: 'conflict', rev: row ? row.rev : 0, row };
    seq += 1;
    if (!row) added += 1;
    writes.push({ change, rev: seq, ops: JSON.stringify([...ops, [change.op, seq]].slice(-SYNC_LIMITS.ops)) });
    return { change, status: 'ok', rev: seq };
  });

  if (writes.length) {
    if (added && account.records + added > positive(env.SYNC_MAX_RECORDS, SYNC_LIMITS.records)) {
      throw new HttpError(413, SYNC_TEXTS.full);
    }
    const total = read[2].results[0];
    const accountWrites = account.writesDay === today ? account.writes : 0;
    const totalWrites = total && total.writesDay === today ? total.writes : 0;
    if (accountWrites + writes.length > positive(env.SYNC_MAX_WRITES_PER_ACCOUNT, SYNC_LIMITS.writesPerAccount) ||
      totalWrites + writes.length > positive(env.SYNC_MAX_WRITES_TOTAL, SYNC_LIMITS.writesTotal)) {
      throw new HttpError(429, SYNC_TEXTS.tooManyToday);
    }
    // Ogni istruzione vale solo se il seq dell'account è ancora quello letto; l'ultima lo porta avanti. Se intanto è
    // passato un altro invio, nessuna scrive niente.
    const guard = ' WHERE (SELECT seq FROM sync_accounts WHERE account_id = ?) = ?';
    const statements = writes.map(({ change, rev, ops }) => env.DB.prepare(
      'INSERT INTO sync_records (account_id, kind, id, rev, deleted, body, ops, updated_at) SELECT ?, ?, ?, ?, ?, ?, ?, ?' + guard +
      ' ON CONFLICT (account_id, kind, id) DO UPDATE SET rev = excluded.rev, deleted = excluded.deleted, body = excluded.body,' +
      ' ops = excluded.ops, updated_at = excluded.updated_at'
    ).bind(accountId, change.kind, change.id, rev, change.deleted ? 1 : 0, change.body, ops, deps.now, accountId, account.seq));
    statements.push(
      env.DB.prepare(
        "INSERT INTO sync_accounts (account_id, tag, writes_day, writes, created_at) SELECT ?, '', ?, ?, ?" + guard +
        ' ON CONFLICT (account_id) DO UPDATE SET writes = CASE WHEN writes_day = excluded.writes_day' +
        ' THEN writes + excluded.writes ELSE excluded.writes END, writes_day = excluded.writes_day'
      ).bind(TOTAL, today, writes.length, deps.now, accountId, account.seq),
      env.DB.prepare(
        'UPDATE sync_accounts SET seq = ?, records = records + ?, writes = CASE WHEN writes_day = ? THEN writes + ? ELSE ? END,' +
        ' writes_day = ? WHERE account_id = ? AND seq = ?'
      ).bind(seq, added, today, writes.length, writes.length, today, accountId, account.seq)
    );
    const outcome = await env.DB.batch(statements);
    if (outcome[outcome.length - 1].meta.changes !== 1) return null;
  }

  const parts = results.map(({ change, status, rev, row }) =>
    '{' + identity(change) + ',"status":"' + status + '","rev":' + rev +
    (status === 'conflict' ? ',"current":' + (row ? '{' + state(row) + '}' : 'null') : '') + '}'
  );
  return jsonText('{"seq":' + seq + ',"results":[' + parts.join(',') + ']}');
}

/* ---------- Pulizia oraria ---------- */

/**
 * Le cancellazioni di oltre 180 giorni. Prima si ricorda in pruned_seq la loro rev più alta (un dispositivo fermo da
 * prima di quella ricomincia da capo: `full`) e si tolgono dal conto dei record dell'account, poi si cancellano.
 * La pulizia porta avanti anche il seq dell'account, senza un record con quella rev: un invio che ha letto prima della
 * pulizia non passa la guardia e rilegge, invece di ricreare una cancellazione appena tolta senza contarla tra i record.
 */
export function syncCleanupStatements(env, now) {
  const cutoff = now - SYNC_LIMITS.tombstoneDays * DAY;
  const old = 'FROM sync_records AS r WHERE r.account_id = sync_accounts.account_id AND r.deleted = 1 AND r.updated_at < ?';
  return [
    env.DB.prepare(
      'UPDATE sync_accounts SET seq = seq + 1, pruned_seq = MAX(pruned_seq, (SELECT MAX(r.rev) ' + old + ')), ' +
      'records = records - (SELECT COUNT(*) ' + old + ') ' +
      'WHERE account_id IN (SELECT account_id FROM sync_records WHERE deleted = 1 AND updated_at < ?)'
    ).bind(cutoff, cutoff, cutoff),
    env.DB.prepare('DELETE FROM sync_records WHERE deleted = 1 AND updated_at < ?').bind(cutoff)
  ];
}

/* ---------- Utilità ---------- */

/** La riga dell'account, con il suo segno casuale: nasce alla prima richiesta, solo se l'account c'è ancora. */
function ensureAccount(env, deps, accountId) {
  return env.DB.prepare(
    'INSERT OR IGNORE INTO sync_accounts (account_id, tag, created_at) ' +
    "SELECT ?, ?, ? WHERE EXISTS (SELECT 1 FROM accounts WHERE id = ? AND provider = 'google')"
  ).bind(accountId, randomToken(16), deps.now, accountId);
}

/** "kind" e "id" di un record, in JSON. */
function identity(record) {
  return '"kind":' + JSON.stringify(record.kind) + ',"id":' + JSON.stringify(record.id);
}

/**
 * "rev", "deleted" e "body" di un record conservato. Il corpo è il JSON scritto dal server: entra così com'è. Una
 * cancellazione non ha corpo (lo schema lo garantisce).
 */
function state(row) {
  return '"rev":' + row.rev + ',"deleted":' + Boolean(row.deleted) + ',"body":' + (row.body === null ? 'null' : row.body);
}

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function positive(value, fallback) {
  const number = Number(value);
  return Number.isInteger(number) && number > 0 ? number : fallback;
}
