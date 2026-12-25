/*
 * Aura — server su Cloudflare Workers (piano gratuito).
 * - Casella del Comando Rapido di Siri: il comando scrive una frase, l'app la ritira quando si apre.
 * - Promemoria Web Push: l'app manda l'elenco dei promemoria, il Cron (ogni minuto) invia quelli arrivati all'ora.
 * - Assistente con l'IA (Workers AI): trascrizione della voce e risposte, in assistant.js.
 * - Connettore per Claude (P-006): accesso OAuth con il codice dell'app in oauth.js, strumento MCP in mcp.js.
 *   Le sue frasi entrano nella stessa casella di Siri, con id «claude:…».
 * - Accesso con Google, prova tecnica (P-002, passo 5a): account e sessioni di Aura in account.js.
 * - Sincronizzazione tra dispositivi (P-002, passo 5b): i dati dell'account, con la sua sessione, in sync.js.
 * Ogni dispositivo si presenta con un codice segreto casuale generato dall'app ("Authorization: Bearer <codice>"):
 * il server ne conserva solo l'impronta SHA-256. Le chiavi VAPID arrivano dai secrets di Cloudflare.
 */
import {
  accountCleanupStatements, accountConfig, accountStatus, backToAppAfterTrouble, createSession, deleteAccount, endSession,
  googleCallback, refreshSession, startGoogle
} from './account.js';
import { ASSISTANT_LIMITS, chat, forgetUsage, pruneUsage, transcribe } from './assistant.js';
import { HttpError, checkLength, cleanText, json, plain, readBody, readJson } from './http.js';
import { forgetClaudeUsage, handleMcp, pruneClaudeUsage } from './mcp.js';
import {
  CLAUDE, authorizationServerMetadata, authorizePage, authorizeSubmit, authorizeTooMany, claudeStatus, createPairCode,
  forgetClaudeStatements, oauthCleanupStatements, protectedResourceMetadata, register, token, unlinkClaude
} from './oauth.js';
import { getChanges, postChanges, syncCleanupStatements } from './sync.js';
import { base64urlDecode, base64urlEncode, createSigner, importVapidKeys, isUncompressedKey, sendPush } from './webpush.js';
import { INBOX_TEXTS, LIMIT_TEXTS, TEST_MESSAGE, reminderBody } from './text.js';

const MINUTE = 60 * 1000;
const DAY = 24 * 60 * MINUTE;

/** Limiti: tengono il server dentro il piano gratuito e lo proteggono dagli abusi. */
export const LIMITS = {
  textLength: 500,      // caratteri di una frase di Siri
  inboxItems: 30,       // frasi in attesa per dispositivo
  reminders: 200,       // promemoria per dispositivo
  titleLength: 120,
  devices: 1000,        // dispositivi in tutto (si può cambiare con la variabile MAX_DEVICES)
  newDevicesPerDay: 20, // nuove registrazioni in 24 ore, in tutto (variabile MAX_NEW_DEVICES_PER_DAY)
  smallBody: 16 * 1024, // caratteri
  largeBody: 64 * 1024,
  cronBatch: 10,        // invii per giro: CPU (10 ms) e sottorichieste (50) del piano gratuito
  maxAttempts: 5,
  late: 15 * MINUTE,    // passato questo tempo dall'ora dell'attività, il promemoria non si manda più
  inboxDays: 30,
  deviceDays: 180,
  assistant: ASSISTANT_LIMITS // messaggi, voce e neuroni dell'assistente: vedi assistant.js
};

/** Servizi push ammessi (dominio dell'endpoint): così il server non manda richieste a indirizzi qualsiasi. */
const PUSH_HOSTS = ['push.apple.com', 'fcm.googleapis.com', 'push.services.mozilla.com', 'notify.windows.com'];
const CODE = /^[A-Za-z0-9_-]{32,64}$/;
const ITEM_ID = /^[A-Za-z0-9_-]{1,64}$/;
const INBOX_ID = /^(?:claude:)?[A-Za-z0-9_-]{1,64}$/; // le frasi di Claude hanno id «claude:…»
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

export default {
  fetch(request, env) {
    return handle(request, env, { now: Date.now(), fetch: (url, init) => fetch(url, init) });
  },
  scheduled(controller, env, ctx) {
    ctx.waitUntil(runCron(env, { now: Date.now(), fetch: (url, init) => fetch(url, init) }));
  }
};

/* ---------- Richieste ---------- */

/** Gestisce una richiesta. `deps` = { now, fetch }: nei test sono finti. */
export async function handle(request, env, deps) {
  const origin = request.headers.get('Origin');
  const { pathname } = new URL(request.url);
  if (!pathname.startsWith('/api/')) return handleOpen(request, env, deps, pathname, origin);
  const allowed = allowedOrigin(origin, env);
  // Le pagine di altri siti non possono usare il server. Siri e curl non mandano Origin: per loro decide il codice.
  if (origin && !allowed) return json({ error: 'Origine non ammessa' }, 403);

  let response;
  if (request.method === 'OPTIONS') {
    response = new Response(null, {
      status: 204,
      headers: {
        'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
        'Access-Control-Allow-Headers': 'Authorization, Content-Type, X-Audio-Type', // X-Audio-Type: formato della registrazione
        'Access-Control-Max-Age': '86400'
      }
    });
  } else {
    const rule = rateLimitFor(request.method, new URL(request.url).pathname);
    if (!await withinLimit(request, env, rule)) {
      response = tooManyRequests(rule);
    } else {
      try {
        response = await route(request, env, deps);
      } catch (err) {
        if (err instanceof HttpError) {
          response = json({ error: err.message }, err.status);
        } else {
          console.error('Errore interno:', err && err.name); // mai dati: né codici, né testi, né endpoint
          response = json({ error: 'Errore interno del server' }, 500);
        }
      }
    }
  }
  if (allowed) {
    response.headers.set('Access-Control-Allow-Origin', allowed);
    response.headers.append('Vary', 'Origin');
  }
  return response;
}

const ROUTES = {
  'GET /api/health': () => json({ ok: true }),
  'GET /api/push/key': getPushKey,
  'POST /api/devices': registerDevice,
  'DELETE /api/devices': deleteDevice,
  'POST /api/inbox': addToInbox,
  'GET /api/inbox': listInbox,
  'POST /api/inbox/ack': ackInbox,
  'PUT /api/push/subscription': putSubscription,
  'DELETE /api/push/subscription': deleteSubscription,
  'PUT /api/reminders': putReminders,
  'POST /api/push/test': sendTestPush,
  // Connettore per Claude: l'app chiede il codice da mostrare, legge lo stato, scollega.
  'POST /api/claude/code': async (request, env, deps) => createPairCode(env, deps, await requireDevice(request, env, deps)),
  'GET /api/claude': async (request, env, deps) => claudeStatus(env, deps, await requireDevice(request, env, deps)),
  'DELETE /api/claude': async (request, env, deps) => unlinkClaude(env, deps, await requireDevice(request, env, deps)),
  // Assistente: prima il codice del dispositivo, che serve solo a contare e non arriva mai al modello.
  'POST /api/assistant/transcribe': async (request, env, deps) => transcribe(request, env, deps, await requireDevice(request, env, deps)),
  'POST /api/assistant/chat': async (request, env, deps) => chat(request, env, deps, await requireDevice(request, env, deps)),
  // Accesso con Google (prova tecnica, account.js): con la sessione dell'account, mai con il codice del dispositivo.
  'GET /api/account/config': accountConfig,
  'POST /api/account/session': createSession,
  'GET /api/account': accountStatus,
  'POST /api/account/refresh': refreshSession,
  'DELETE /api/account/session': endSession,
  'DELETE /api/account': deleteAccount,
  // Sincronizzazione (sync.js): anche questa con la sessione dell'account.
  'GET /api/sync': getChanges,
  'POST /api/sync': postChanges
};

function route(request, env, deps) {
  const { pathname } = new URL(request.url);
  const handler = ROUTES[request.method + ' ' + pathname];
  if (handler) return handler(request, env, deps);
  const known = Object.keys(ROUTES).some(key => key.endsWith(' ' + pathname));
  throw new HttpError(known ? 405 : 404, known ? 'Metodo non ammesso' : 'Indirizzo sconosciuto');
}

/* ---------- Connettore per Claude: indirizzi fuori da /api/ ---------- */

/**
 * Li chiama Claude dai server di Anthropic (connettore, token, registrazione) oppure il browser di chi
 * collega Claude (la pagina con il codice). Niente CORS: le pagine di altri siti non li possono leggere.
 * Origin ammessa: per i metadati e la pagina in GET qualsiasi; per il modulo della pagina la sua stessa origine;
 * per il resto nessuna oppure quella di Claude.
 */
const OPEN_ROUTES = {
  'GET /.well-known/oauth-protected-resource': { handler: protectedResourceMetadata, origin: 'any' },
  'GET /.well-known/oauth-protected-resource/mcp': { handler: protectedResourceMetadata, origin: 'any' },
  'GET /.well-known/oauth-authorization-server': { handler: authorizationServerMetadata, origin: 'any' },
  'GET /oauth/authorize': { handler: authorizePage, origin: 'any' },
  'POST /oauth/authorize': { handler: authorizeSubmit, origin: 'self', page: true },
  'POST /oauth/token': { handler: token, origin: 'claude' },
  'POST /oauth/register': { handler: register, origin: 'claude' },
  'POST /mcp': { handler: mcp, origin: 'claude' },
  'GET /mcp': { handler: mcp, origin: 'claude' },
  'DELETE /mcp': { handler: mcp, origin: 'claude' },
  // Accesso con Google: l'app ci arriva navigando, Google torna al secondo. Se qualcosa va storto si torna all'app.
  'GET /auth/google': { handler: startGoogle, origin: 'any', back: true },
  'GET /auth/google/callback': { handler: googleCallback, origin: 'any', back: true }
};

function mcp(request, env, deps) {
  return handleMcp(request, env, deps, { inboxItems: LIMITS.inboxItems });
}

async function handleOpen(request, env, deps, pathname, origin) {
  const entry = OPEN_ROUTES[request.method + ' ' + pathname];
  if (!entry) {
    const known = Object.keys(OPEN_ROUTES).some(key => key.endsWith(' ' + pathname));
    return json({ error: known ? 'Metodo non ammesso' : 'Indirizzo sconosciuto' }, known ? 405 : 404);
  }
  if (!openOriginAllowed(entry.origin, origin, request)) return json({ error: 'Origine non ammessa' }, 403);
  const rule = rateLimitFor(request.method, pathname);
  if (!await withinLimit(request, env, rule)) {
    if (entry.back) return backToAppAfterTrouble(env, 'troppi');
    const response = entry.page ? await authorizeTooMany(request, env) : json({ error: LIMIT_TEXTS.tooMany }, 429);
    response.headers.set('Retry-After', '60');
    return response;
  }
  try {
    return await entry.handler(request, env, deps);
  } catch (err) {
    if (!(err instanceof HttpError)) console.error('Errore interno:', err && err.name); // mai dati: né codici, né token, né frasi
    if (entry.back) return backToAppAfterTrouble(env, 'google');
    if (err instanceof HttpError) return json({ error: err.message }, err.status);
    return json({ error: 'Errore interno del server' }, 500);
  }
}

function openOriginAllowed(rule, origin, request) {
  if (!origin || rule === 'any') return true;
  if (rule === 'self') return origin === new URL(request.url).origin;
  return CLAUDE.origins.includes(origin);
}

/* ---------- Limiti di richieste per indirizzo IP ---------- */

/** Quale limite vale per una richiesta: binding (vedi wrangler.toml) e prefisso del contatore; null se nessuno. */
function rateLimitFor(method, pathname) {
  if (method === 'OPTIONS' || pathname === '/api/health') return null;
  if (method === 'POST' && pathname === '/api/devices') return { binding: 'RATE_LIMIT_STRICT', prefix: 'devices' };
  if (method === 'POST' && pathname === '/api/push/test') return { binding: 'RATE_LIMIT_STRICT', prefix: 'push-test' };
  if (method === 'POST' && pathname === '/api/inbox') return { binding: 'RATE_LIMIT_INBOX', prefix: 'inbox' };
  if (method === 'POST' && pathname === '/api/claude/code') return { binding: 'RATE_LIMIT_STRICT', prefix: 'claude-code' };
  if (method === 'POST' && pathname === '/oauth/authorize') return { binding: 'RATE_LIMIT_STRICT', prefix: 'claude-pair' };
  if (method === 'POST' && pathname === '/oauth/register') return { binding: 'RATE_LIMIT_STRICT', prefix: 'oauth-register' };
  if (method === 'POST' && pathname === '/oauth/token') return { binding: 'RATE_LIMIT_STRICT', prefix: 'oauth-token' }; // ogni rinnovo è una scrittura
  if (pathname === '/auth/google' || pathname === '/auth/google/callback') return { binding: 'RATE_LIMIT_STRICT', prefix: 'account-google' };
  if (method === 'POST' && (pathname === '/api/account/session' || pathname === '/api/account/refresh')) {
    return { binding: 'RATE_LIMIT_STRICT', prefix: 'account-session' };
  }
  if (!pathname.startsWith('/api/')) return { binding: 'RATE_LIMIT_API', prefix: 'claude' }; // connettore, token, metadati
  if (pathname.startsWith('/api/assistant/')) return { binding: 'RATE_LIMIT_ASSISTANT', prefix: 'assistant' };
  return { binding: 'RATE_LIMIT_API', prefix: 'api' };
}

/**
 * true se la richiesta rientra nel limite. Senza binding (test, prove) o se il servizio non risponde
 * la richiesta passa: meglio un limite in meno che un'app bloccata.
 */
async function withinLimit(request, env, rule) {
  const limiter = rule && env[rule.binding];
  if (!limiter || typeof limiter.limit !== 'function') return true;
  try {
    const { success } = await limiter.limit({ key: rule.prefix + ':' + clientKey(request) });
    return success !== false;
  } catch (err) {
    console.error('Limite di richieste non disponibile:', err && err.name);
    return true;
  }
}

/** 429 con Retry-After. Il Comando Rapido riceve testo semplice, che mostra così com'è. */
function tooManyRequests(rule) {
  const response = rule.prefix === 'inbox' ? plain(INBOX_TEXTS.tooMany, 429) : json({ error: LIMIT_TEXTS.tooMany }, 429);
  response.headers.set('Retry-After', '60');
  return response;
}

/**
 * Chiave del client per i limiti: l'indirizzo IP visto da Cloudflare (CF-Connecting-IP, che il client
 * non può falsificare). Per IPv6 vale la rete /64: dentro la propria /64 cambiare indirizzo è banale.
 */
export function clientKey(request) {
  const ip = (request.headers.get('CF-Connecting-IP') || '').trim().toLowerCase();
  if (!ip) return 'sconosciuto';
  const mapped = /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/.exec(ip);
  if (mapped) return mapped[1];
  if (!ip.includes(':')) return ip;
  // IPv6, anche in forma compressa ("2001:db8::1"): le prime 4 parti da 16 bit.
  const halves = ip.split('%')[0].split('::');
  const head = halves[0] ? halves[0].split(':') : [];
  const tail = halves.length > 1 && halves[1] ? halves[1].split(':') : [];
  const fill = halves.length > 1 ? Array(Math.max(0, 8 - head.length - tail.length)).fill('0') : [];
  return head.concat(fill, tail).slice(0, 4).map(part => part.replace(/^0+/, '') || '0').join(':') + '::/64';
}

/* ---------- Dispositivi ---------- */

/** Impronta SHA-256 (esadecimale) del codice in "Authorization: Bearer …"; null se manca o ha un formato sbagliato. */
async function deviceIdFrom(request) {
  const match = /^Bearer\s+(\S+)\s*$/i.exec(request.headers.get('Authorization') || '');
  if (!match || !CODE.test(match[1])) return null;
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(match[1]));
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
}

/** Id del dispositivo registrato, altrimenti errore 401. Segna "visto" al massimo una volta al giorno (meno scritture). */
async function requireDevice(request, env, deps) {
  const id = await deviceIdFrom(request);
  const device = id && await env.DB.prepare('SELECT seen_at FROM devices WHERE id = ?').bind(id).first();
  if (!device) throw new HttpError(401, 'Codice mancante o non valido');
  if (deps.now - device.seen_at > DAY) {
    await env.DB.prepare('UPDATE devices SET seen_at = ? WHERE id = ?').bind(deps.now, id).run();
  }
  return id;
}

/**
 * Registra un dispositivo. Un dispositivo già registrato passa sempre (200).
 * Per uno nuovo: prima il tetto giornaliero, con una query sull'indice devices_created che legge poche righe;
 * solo dopo il conteggio completo, che legge tutta la tabella. Ogni volta che il conteggio completo gira
 * resta una riga con created_at (il dispositivo, oppure un segno anonimo se il server è pieno): così
 * il conteggio completo gira al massimo `newDevicesPerDay` volte in 24 ore.
 */
async function registerDevice(request, env, deps) {
  const id = await deviceIdFrom(request);
  if (!id) throw new HttpError(401, 'Codice mancante o non valido');
  const existing = await env.DB.prepare('SELECT seen_at FROM devices WHERE id = ?').bind(id).first();
  if (existing) {
    await env.DB.prepare('UPDATE devices SET seen_at = ? WHERE id = ?').bind(deps.now, id).run();
    return json({ ok: true, created: false });
  }
  const today = await env.DB.prepare('SELECT COUNT(*) AS n, MIN(created_at) AS oldest FROM devices WHERE created_at > ?')
    .bind(deps.now - DAY).first();
  if (today.n >= newDevicesPerDay(env)) {
    // Finestra mobile di 24 ore: si libera un posto quando la registrazione più vecchia compie un giorno.
    const response = json({ error: LIMIT_TEXTS.dailyCap }, 503);
    response.headers.set('Retry-After', String(Math.max(60, Math.ceil((today.oldest + DAY - deps.now) / 1000))));
    return response;
  }
  const total = await env.DB.prepare("SELECT COUNT(*) AS n FROM devices WHERE id NOT LIKE 'segno:%'").first('n');
  if (total >= maxDevices(env)) {
    await env.DB.prepare('INSERT INTO devices (id, created_at, seen_at) VALUES (?, ?, ?)').bind(markerId(), deps.now, deps.now).run();
    throw new HttpError(503, 'Il server ha raggiunto il numero massimo di dispositivi');
  }
  await env.DB.prepare('INSERT OR IGNORE INTO devices (id, created_at, seen_at) VALUES (?, ?, ?)').bind(id, deps.now, deps.now).run();
  return json({ ok: true, created: true }, 201);
}

/**
 * "Scollega": via casella, sottoscrizione, promemoria, conteggi dell'assistente e collegamenti di Claude; il dispositivo diventa un segno
 * anonimo che conserva created_at. Il codice smette subito di valere, e registrarsi e scollegarsi di continuo non aggira il tetto.
 */
async function deleteDevice(request, env, deps) {
  const id = await requireDevice(request, env, deps);
  await env.DB.batch([
    env.DB.prepare('DELETE FROM reminders WHERE device_id = ?').bind(id),
    env.DB.prepare('DELETE FROM subscriptions WHERE device_id = ?').bind(id),
    env.DB.prepare('DELETE FROM inbox WHERE device_id = ?').bind(id),
    forgetUsage(env, id),
    ...forgetClaudeStatements(env, [id]),
    forgetClaudeUsage(env, id),
    env.DB.prepare('UPDATE devices SET id = ? WHERE id = ?').bind(markerId(), id)
  ]);
  return json({ ok: true });
}

/** Id di un segno anonimo: contiene ":", quindi non può mai coincidere con un'impronta (64 caratteri esadecimali). */
function markerId() {
  return 'segno:' + randomId();
}

function maxDevices(env) {
  const value = Number(env.MAX_DEVICES);
  return value > 0 ? value : LIMITS.devices;
}

function newDevicesPerDay(env) {
  const value = Number(env.MAX_NEW_DEVICES_PER_DAY);
  return value > 0 ? value : LIMITS.newDevicesPerDay;
}

/* ---------- Casella del Comando Rapido ---------- */

/** Il Comando Rapido scrive una frase. Risponde in testo semplice, che il comando mostra in una notifica. */
async function addToInbox(request, env, deps) {
  let id;
  try {
    id = await requireDevice(request, env, deps);
  } catch (err) {
    if (err instanceof HttpError) return plain(INBOX_TEXTS.badCode, 401);
    throw err;
  }
  let text;
  try {
    text = cleanText(await readPhrase(request));
  } catch (err) {
    if (err instanceof HttpError) return plain(err.message, err.status);
    throw err;
  }
  if (!text) return plain(INBOX_TEXTS.empty, 400);
  if (text.length > LIMITS.textLength) return plain(INBOX_TEXTS.tooLong, 400);
  // I posti si contano nella stessa istruzione che scrive: una frase di Claude arrivata nel frattempo non fa superare il tetto.
  const added = await env.DB.prepare(
    'INSERT INTO inbox (id, device_id, text, created_at) SELECT ?, ?, ?, ? WHERE (SELECT COUNT(*) FROM inbox WHERE device_id = ?) < ?'
  ).bind(randomId(), id, text, deps.now, id, LIMITS.inboxItems).run();
  if (!added.meta.changes) return plain(INBOX_TEXTS.full, 429);
  return plain(INBOX_TEXTS.added + text, 201);
}

/** Testo della frase: JSON {"text": …}, modulo (text=…) oppure testo semplice, a seconda di come è fatto il comando. */
async function readPhrase(request) {
  const type = (request.headers.get('Content-Type') || '').toLowerCase();
  if (type.startsWith('multipart/form-data')) {
    checkLength(request, LIMITS.smallBody, INBOX_TEXTS.tooLarge);
    const value = (await request.formData()).get('text');
    return value && typeof value.text === 'function' ? value.text() : value;
  }
  const raw = await readBody(request, LIMITS.smallBody, INBOX_TEXTS.tooLarge);
  if (type.startsWith('application/json')) {
    let data;
    try {
      data = JSON.parse(raw);
    } catch (err) {
      throw new HttpError(400, INBOX_TEXTS.badJson);
    }
    if (typeof data === 'string') return data;
    if (!data || typeof data !== 'object') return '';
    // Il campo si chiama "text"; se nel comando ha un altro nome, vale il primo testo che si trova.
    return typeof data.text === 'string' ? data.text : Object.values(data).find(value => typeof value === 'string');
  }
  if (type.startsWith('application/x-www-form-urlencoded')) return new URLSearchParams(raw).get('text');
  return raw;
}

/** Le frasi in attesa, dalla più vecchia, con da dove vengono (`source`: "siri" o "claude"). */
async function listInbox(request, env, deps) {
  const id = await requireDevice(request, env, deps);
  const { results } = await env.DB.prepare(
    "SELECT id, text, created_at AS createdAt, CASE WHEN id LIKE 'claude:%' THEN 'claude' ELSE 'siri' END AS source " +
    'FROM inbox WHERE device_id = ? ORDER BY created_at, rowid LIMIT ?'
  ).bind(id, LIMITS.inboxItems).all();
  return json({ items: results });
}

/** L'app conferma di aver salvato le frasi: si cancellano (solo quelle di questo dispositivo). */
async function ackInbox(request, env, deps) {
  const id = await requireDevice(request, env, deps);
  const body = await readJson(request, LIMITS.smallBody);
  if (!body || !Array.isArray(body.ids)) throw new HttpError(400, 'Dati non validi');
  const ids = body.ids.filter(value => typeof value === 'string' && INBOX_ID.test(value)).slice(0, 100);
  const result = await env.DB.prepare('DELETE FROM inbox WHERE device_id = ? AND id IN (SELECT value FROM json_each(?))')
    .bind(id, JSON.stringify(ids)).run();
  return json({ ok: true, deleted: result.meta.changes });
}

/* ---------- Notifiche push ---------- */

async function getPushKey(request, env) {
  const vapid = await vapidKeys(env);
  if (!vapid) throw new HttpError(503, 'Le chiavi delle notifiche non sono configurate sul server');
  return json({ publicKey: vapid.publicKey });
}

/** Salva (o sostituisce) la sottoscrizione push del dispositivo: è il formato di PushSubscription.toJSON(). */
async function putSubscription(request, env, deps) {
  const id = await requireDevice(request, env, deps);
  const body = await readJson(request, LIMITS.smallBody);
  const endpoint = body && typeof body.endpoint === 'string' ? body.endpoint : '';
  const keys = (body && body.keys) || {};
  if (!isPushEndpoint(endpoint, env)) throw new HttpError(400, 'Servizio di notifiche non riconosciuto');
  if (!isKey(keys.p256dh, 65) || !isKey(keys.auth, 16)) throw new HttpError(400, 'Chiavi della sottoscrizione non valide');
  await env.DB.prepare(
    'INSERT INTO subscriptions (device_id, endpoint, p256dh, auth, created_at) VALUES (?, ?, ?, ?, ?) ' +
    'ON CONFLICT (device_id) DO UPDATE SET endpoint = excluded.endpoint, p256dh = excluded.p256dh, auth = excluded.auth, created_at = excluded.created_at'
  ).bind(id, endpoint, keys.p256dh, keys.auth, deps.now).run();
  return json({ ok: true });
}

/** Promemoria spenti: niente più sottoscrizione né promemoria. */
async function deleteSubscription(request, env, deps) {
  const id = await requireDevice(request, env, deps);
  await env.DB.batch(forgetStatements(env, [id]));
  return json({ ok: true });
}

/**
 * Sostituisce l'elenco dei promemoria del dispositivo (due query, grazie a json_each).
 * Un promemoria che c'era già, con lo stesso momento d'avviso, conserva il suo stato: se era già partito
 * non riparte. Se il momento cambia (orario o anticipo diversi) è un promemoria nuovo.
 */
async function putReminders(request, env, deps) {
  const id = await requireDevice(request, env, deps);
  const body = await readJson(request, LIMITS.largeBody);
  const list = body && Array.isArray(body.reminders) ? body.reminders : null;
  if (!list || list.length > LIMITS.reminders) throw new HttpError(400, 'Elenco dei promemoria non valido');
  const seen = new Set();
  const clean = [];
  for (const item of list) {
    const reminder = cleanReminder(item, deps.now);
    if (!reminder) throw new HttpError(400, 'Promemoria non valido');
    if (seen.has(reminder.id)) continue;
    seen.add(reminder.id);
    clean.push(reminder);
  }
  const payload = JSON.stringify(clean);
  await env.DB.batch([
    env.DB.prepare(
      "DELETE FROM reminders WHERE device_id = ? AND task_id NOT IN (SELECT json_extract(value, '$.id') FROM json_each(?))"
    ).bind(id, payload),
    env.DB.prepare(
      'INSERT INTO reminders (device_id, task_id, at, fire_at, title, time) ' +
      "SELECT ?, json_extract(value, '$.id'), json_extract(value, '$.at'), json_extract(value, '$.fireAt'), " +
      "json_extract(value, '$.title'), json_extract(value, '$.time') FROM json_each(?) WHERE 1 " +
      'ON CONFLICT (device_id, task_id) DO UPDATE SET at = excluded.at, title = excluded.title, time = excluded.time, ' +
      'attempts = CASE WHEN reminders.fire_at = excluded.fire_at THEN reminders.attempts ELSE 0 END, ' +
      'sent_at = CASE WHEN reminders.fire_at = excluded.fire_at THEN reminders.sent_at ELSE NULL END, ' +
      'fire_at = excluded.fire_at'
    ).bind(id, payload)
  ]);
  return json({ ok: true, count: clean.length });
}

/** Un promemoria valido e ripulito, oppure null. `at` = ora dell'attività, `fireAt` = quando avvisare (ms). */
function cleanReminder(item, now) {
  if (!item || typeof item !== 'object') return null;
  const { id, at, fireAt, time } = item;
  const title = cleanText(item.title).slice(0, LIMITS.titleLength);
  if (typeof id !== 'string' || !ITEM_ID.test(id)) return null;
  if (!Number.isSafeInteger(at) || !Number.isSafeInteger(fireAt)) return null;
  if (fireAt > at || at - fireAt > DAY) return null;
  if (at < now - DAY || at > now + 400 * DAY) return null;
  if (typeof time !== 'string' || !TIME.test(time) || !title) return null;
  return { id, at, fireAt, title, time };
}

/** "Prova una notifica": invio immediato, con l'esito del servizio push. */
async function sendTestPush(request, env, deps) {
  const id = await requireDevice(request, env, deps);
  const vapid = await vapidKeys(env);
  if (!vapid) throw new HttpError(503, 'Le chiavi delle notifiche non sono configurate sul server');
  const subscription = await env.DB.prepare('SELECT endpoint, p256dh, auth FROM subscriptions WHERE device_id = ?').bind(id).first();
  if (!subscription) throw new HttpError(409, 'Prima attiva i promemoria su questo dispositivo');
  const result = await sendPush(subscription, TEST_MESSAGE, createSigner(vapid, deps.now), { fetch: deps.fetch, ttl: 300 });
  if (isGone(result.status)) {
    await env.DB.batch(forgetStatements(env, [id]));
    throw new HttpError(410, 'La sottoscrizione non è più valida: riattiva i promemoria');
  }
  if (!isSent(result.status)) {
    return json({ error: 'Il servizio di notifiche ha rifiutato l\'invio', status: result.status, reason: result.reason }, 502);
  }
  return json({ ok: true, status: result.status });
}

/* ---------- Cron (ogni minuto) ---------- */

/** Invia i promemoria arrivati all'ora; allo scoccare di ogni ora fa pulizia. */
export async function runCron(env, deps) {
  const vapid = await vapidKeys(env);
  if (vapid) await sendDueReminders(env, deps, vapid);
  if (new Date(deps.now).getUTCMinutes() === 0) await cleanup(env, deps.now);
}

async function sendDueReminders(env, deps, vapid) {
  const { results } = await env.DB.prepare(
    'SELECT r.rowid AS rowid, r.device_id AS deviceId, r.task_id AS taskId, r.at, r.fire_at AS fireAt, r.title, r.time, ' +
    'r.attempts, s.endpoint, s.p256dh, s.auth FROM reminders r JOIN subscriptions s ON s.device_id = r.device_id ' +
    'WHERE r.fire_at <= ? AND r.sent_at IS NULL ORDER BY r.fire_at LIMIT ?'
  ).bind(deps.now, LIMITS.cronBatch).all();
  if (!results.length) return;

  const sign = createSigner(vapid, deps.now);
  const late = results.filter(row => deps.now > row.at + LIMITS.late);
  const due = results.filter(row => deps.now <= row.at + LIMITS.late);
  // Invii in parallelo (ognuno con il suo timeout): il giro finisce ben prima del minuto successivo.
  const outcomes = await Promise.all(due.map(row => sendPush(row, {
    title: row.title,
    body: reminderBody(row.time, row.at, deps.now),
    tag: 'aura-' + row.taskId,
    url: './?task=' + encodeURIComponent(row.taskId)
  }, sign, { fetch: deps.fetch, ttl: ttlFor(row.at, deps.now) })));

  const finished = []; // inviati, oppure lasciati perdere dopo troppi tentativi: restano segnati fino all'ora dell'attività
  const retry = [];
  const gone = new Set();
  due.forEach((row, index) => {
    const { status } = outcomes[index];
    if (isSent(status)) finished.push(row.rowid);
    else if (isGone(status)) gone.add(row.deviceId);
    else if (row.attempts + 1 >= LIMITS.maxAttempts) finished.push(row.rowid);
    else retry.push(row.rowid);
  });

  const statements = [];
  if (late.length) {
    statements.push(env.DB.prepare('DELETE FROM reminders WHERE rowid IN (SELECT value FROM json_each(?))').bind(JSON.stringify(late.map(row => row.rowid))));
  }
  if (finished.length) {
    statements.push(env.DB.prepare('UPDATE reminders SET sent_at = ? WHERE rowid IN (SELECT value FROM json_each(?))').bind(deps.now, JSON.stringify(finished)));
  }
  if (retry.length) {
    statements.push(env.DB.prepare('UPDATE reminders SET attempts = attempts + 1 WHERE rowid IN (SELECT value FROM json_each(?))').bind(JSON.stringify(retry)));
  }
  if (gone.size) statements.push(...forgetStatements(env, [...gone]));
  if (statements.length) await env.DB.batch(statements);
}

/**
 * Per quanti secondi il servizio push conserva il messaggio se il telefono è spento: fino a poco dopo l'ora dell'attività,
 * ma non oltre un'ora, perché la riga dice quanto manca («Tra 10 minuti»). Un avviso di più di un'ora prima invece aspetta
 * fino all'attività («un giorno prima», con il telefono spento di notte): la sua riga dice solo l'ora (reminderBody), e il
 * giorno lo aggiunge il telefono quando arriva (sw.js dell'app).
 */
function ttlFor(at, now) {
  const left = at + LIMITS.late - now;
  const far = Math.round((at - now) / MINUTE) > 60;
  return Math.max(60, Math.round((far ? left : Math.min(60 * MINUTE, left)) / 1000));
}

/**
 * Pulizia oraria: frasi dimenticate, promemoria passati, segni anonimi di oltre un giorno, dispositivi non più visti,
 * conteggi dell'assistente dei giorni passati, codici e collegamenti di Claude scaduti, cancellazioni sincronizzate di
 * oltre 180 giorni, accessi con Google scaduti o abbandonati.
 */
async function cleanup(env, now) {
  const oldDevices = 'SELECT id FROM devices WHERE seen_at < ?';
  const deviceLimit = now - LIMITS.deviceDays * DAY;
  await env.DB.batch([
    pruneUsage(env, now),
    pruneClaudeUsage(env, now),
    ...oauthCleanupStatements(env, now),
    ...syncCleanupStatements(env, now),
    ...accountCleanupStatements(env, now),
    env.DB.prepare('DELETE FROM claude_links WHERE device_id IN (' + oldDevices + ')').bind(deviceLimit),
    env.DB.prepare('DELETE FROM claude_codes WHERE device_id IN (' + oldDevices + ')').bind(deviceLimit),
    env.DB.prepare("DELETE FROM devices WHERE id LIKE 'segno:%' AND created_at < ?").bind(now - DAY),
    env.DB.prepare('DELETE FROM inbox WHERE created_at < ?').bind(now - LIMITS.inboxDays * DAY),
    env.DB.prepare('DELETE FROM reminders WHERE at < ?').bind(now - LIMITS.late),
    env.DB.prepare('DELETE FROM reminders WHERE device_id IN (' + oldDevices + ')').bind(deviceLimit),
    env.DB.prepare('DELETE FROM subscriptions WHERE device_id IN (' + oldDevices + ')').bind(deviceLimit),
    env.DB.prepare('DELETE FROM inbox WHERE device_id IN (' + oldDevices + ')').bind(deviceLimit),
    env.DB.prepare('DELETE FROM devices WHERE seen_at < ?').bind(deviceLimit)
  ]);
}

/** Sottoscrizione scaduta o spenta: si dimenticano sottoscrizione e promemoria dei dispositivi indicati. */
function forgetStatements(env, deviceIds) {
  const ids = JSON.stringify(deviceIds);
  return [
    env.DB.prepare('DELETE FROM reminders WHERE device_id IN (SELECT value FROM json_each(?))').bind(ids),
    env.DB.prepare('DELETE FROM subscriptions WHERE device_id IN (SELECT value FROM json_each(?))').bind(ids)
  ];
}

const isSent = status => status >= 200 && status < 300;
const isGone = status => status === 404 || status === 410;

/* ---------- Utilità ---------- */

function vapidKeys(env) {
  return importVapidKeys(env.VAPID_PUBLIC_KEY, env.VAPID_PRIVATE_KEY, env.VAPID_SUBJECT);
}

function allowedOrigin(origin, env) {
  if (!origin) return null;
  const list = String(env.ALLOWED_ORIGINS || '').split(',').map(item => item.trim()).filter(Boolean);
  return list.includes(origin) ? origin : null;
}

/** https verso un servizio push noto. Nelle prove in locale vale anche l'origine PUSH_TEST_ORIGIN (solo in .dev.vars). */
function isPushEndpoint(value, env) {
  if (!value || value.length > 1024) return false;
  let url;
  try {
    url = new URL(value);
  } catch (err) {
    return false;
  }
  if (env.PUSH_TEST_ORIGIN && url.origin === env.PUSH_TEST_ORIGIN) return true;
  if (url.protocol !== 'https:') return false;
  return PUSH_HOSTS.some(host => url.hostname === host || url.hostname.endsWith('.' + host));
}

function isKey(value, length) {
  if (typeof value !== 'string' || value.length > 200) return false;
  try {
    const bytes = base64urlDecode(value);
    return bytes.length === length && (length !== 65 || isUncompressedKey(bytes));
  } catch (err) {
    return false;
  }
}

function randomId() {
  return base64urlEncode(crypto.getRandomValues(new Uint8Array(12)));
}
