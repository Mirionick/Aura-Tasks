-- Database D1 "aura". Si applica (anche più volte, non cancella nulla) con:
--   npm run db:init          sul server pubblicato
--   npm run db:init:local    per le prove con `wrangler dev`

-- Dispositivi: solo l'impronta SHA-256 del codice segreto, mai il codice.
-- Le righe con id "segno:…" sono segni anonimi (dispositivi scollegati o tentativi a server pieno):
-- contano nel tetto di nuove registrazioni al giorno e la pulizia le toglie dopo 24 ore.
CREATE TABLE IF NOT EXISTS devices (
  id TEXT PRIMARY KEY,
  created_at INTEGER NOT NULL,
  seen_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS devices_seen ON devices (seen_at);
CREATE INDEX IF NOT EXISTS devices_created ON devices (created_at);

-- Casella del Comando Rapido: frasi in attesa che l'app le ritiri.
CREATE TABLE IF NOT EXISTS inbox (
  id TEXT PRIMARY KEY,
  device_id TEXT NOT NULL,
  text TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS inbox_device ON inbox (device_id, created_at);
CREATE INDEX IF NOT EXISTS inbox_age ON inbox (created_at);

-- Una sottoscrizione push per dispositivo (formato di PushSubscription.toJSON()).
CREATE TABLE IF NOT EXISTS subscriptions (
  device_id TEXT PRIMARY KEY,
  endpoint TEXT NOT NULL,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

-- Promemoria: at = ora dell'attività, fire_at = quando avvisare, sent_at = quando è partito (millisecondi).
-- Un promemoria inviato resta, segnato, finché l'ora dell'attività non è passata: così, se l'app rimanda
-- l'elenco, non riparte una seconda volta.
CREATE TABLE IF NOT EXISTS reminders (
  device_id TEXT NOT NULL,
  task_id TEXT NOT NULL,
  at INTEGER NOT NULL,
  fire_at INTEGER NOT NULL,
  title TEXT NOT NULL,
  time TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  sent_at INTEGER,
  PRIMARY KEY (device_id, task_id)
);
CREATE INDEX IF NOT EXISTS reminders_due ON reminders (fire_at);
CREATE INDEX IF NOT EXISTS reminders_at ON reminders (at);

-- Conteggi dell'assistente, per i limiti: solo numeri, mai contenuti (né messaggi, né audio, né attività).
-- Una riga per dispositivo e giorno, più la riga del totale di tutti (device_id = '*').
-- day è il giorno UTC ('AAAA-MM-GG'), come la quota di Workers AI, che riparte alle 00:00 UTC.
-- neurons_milli = millesimi di neurone. La pulizia oraria toglie le righe più vecchie di due giorni.
CREATE TABLE IF NOT EXISTS assistant_usage (
  device_id TEXT NOT NULL,
  day TEXT NOT NULL,
  messages INTEGER NOT NULL DEFAULT 0,
  opens INTEGER NOT NULL DEFAULT 0,
  audio_ms INTEGER NOT NULL DEFAULT 0,
  neurons_milli INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (device_id, day)
);
CREATE INDEX IF NOT EXISTS assistant_usage_day ON assistant_usage (day);

-- Connettore per Claude (P-006, app-attivita/docs/connettore-claude.md). Solo impronte SHA-256: mai codici né token.
-- Un collegamento per ogni accesso fatto da Claude con il codice di Aura (al massimo 3 per dispositivo).
CREATE TABLE IF NOT EXISTS claude_links (
  id TEXT PRIMARY KEY,
  device_id TEXT NOT NULL,
  client_id TEXT NOT NULL,
  resource TEXT NOT NULL,
  access_hash TEXT NOT NULL,
  access_expires INTEGER NOT NULL,
  refresh_hash TEXT NOT NULL,
  refresh_expires INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  used_at INTEGER
);
CREATE UNIQUE INDEX IF NOT EXISTS claude_links_access ON claude_links (access_hash);
CREATE UNIQUE INDEX IF NOT EXISTS claude_links_refresh ON claude_links (refresh_hash);
CREATE INDEX IF NOT EXISTS claude_links_device ON claude_links (device_id);
CREATE INDEX IF NOT EXISTS claude_links_expires ON claude_links (refresh_expires);

-- Codici di breve durata: kind 'pair' = il codice che l'app mostra (10 minuti); kind 'auth' = il codice
-- d'autorizzazione OAuth (60 secondi), con in data client, indirizzo di ritorno, code_challenge e resource.
CREATE TABLE IF NOT EXISTS claude_codes (
  hash TEXT PRIMARY KEY,
  kind TEXT NOT NULL,
  device_id TEXT NOT NULL,
  data TEXT,
  expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS claude_codes_device ON claude_codes (device_id, kind);
CREATE INDEX IF NOT EXISTS claude_codes_expires ON claude_codes (expires_at);

-- Registrazioni automatiche di Claude (DCR), solo con il suo indirizzo di ritorno. Al massimo 50; la pulizia
-- toglie quelle non usate da 30 giorni.
CREATE TABLE IF NOT EXISTS oauth_clients (
  id TEXT PRIMARY KEY,
  redirect_uris TEXT NOT NULL,
  name TEXT,
  created_at INTEGER NOT NULL,
  used_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS oauth_clients_used ON oauth_clients (used_at);

-- Frasi di Claude per dispositivo e per giorno UTC, per il limite di 50 al giorno, più la riga del totale di
-- tutti (device_id = '*') per il tetto di 1.000: solo numeri, come assistant_usage. «Scollega Claude» non le
-- tocca, così ricollegarsi non azzera il conto; la pulizia oraria toglie le righe più vecchie di due giorni.
CREATE TABLE IF NOT EXISTS claude_usage (
  device_id TEXT NOT NULL,
  day TEXT NOT NULL,
  added INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (device_id, day)
);
CREATE INDEX IF NOT EXISTS claude_usage_day ON claude_usage (day);

-- Accesso con Google, prova tecnica (P-002, passo 5a; app-attivita/docs/accesso-google.md). Niente email né nome.
-- Account: id = HMAC-SHA256 di «google:» e dell'identificativo Google (sub) con la chiave ACCOUNT_KEY, in esadecimale.
-- Un account eliminato diventa un segno anonimo (id "segno:…", provider 'segno') che conserva solo created_at, per il
-- limite di nuovi account al giorno; la pulizia lo toglie dopo 24 ore.
CREATE TABLE IF NOT EXISTS accounts (
  id TEXT PRIMARY KEY,
  provider TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  seen_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS accounts_created ON accounts (created_at);
CREATE INDEX IF NOT EXISTS accounts_seen ON accounts (seen_at);

-- Sessioni di Aura (90 giorni, rinnovate dall'app ogni 7): solo l'impronta SHA-256 del token, mai il token.
CREATE TABLE IF NOT EXISTS account_sessions (
  hash TEXT PRIMARY KEY,
  account_id TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  used_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS account_sessions_account ON account_sessions (account_id, created_at);
CREATE INDEX IF NOT EXISTS account_sessions_expires ON account_sessions (expires_at);

-- Monouso e di breve durata, con l'impronta SHA-256 come chiave: kind 'state' = un accesso in corso verso Google
-- (10 minuti; in data l'impronta del cookie del browser, nonce, verificatore PKCE e challenge dell'app); kind
-- 'handoff' = il codice di passaggio all'app (2 minuti; in data l'account e la challenge dell'app).
CREATE TABLE IF NOT EXISTS auth_pending (
  hash TEXT PRIMARY KEY,
  kind TEXT NOT NULL,
  data TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS auth_pending_expires ON auth_pending (kind, expires_at);

-- Sincronizzazione tra dispositivi (P-002, passo 5b; app-attivita/docs/sincronizzazione.md). Il server non legge i
-- corpi dei record: controlla tipo, id, JSON e grandezza, li conserva e li rimanda; non li scrive mai nei log.
-- Un account: un segno casuale (tag) che non dice niente dell'account; seq = l'ultima versione data, che cresce a ogni
-- modifica accettata; pruned_seq = la versione più alta tra le cancellazioni tolte dalla pulizia; records = i record
-- conservati, cancellazioni comprese; writes = le modifiche accettate nel giorno UTC writes_day.
-- La riga con account_id '*' tiene solo il conto delle modifiche del giorno di tutto il server.
CREATE TABLE IF NOT EXISTS sync_accounts (
  account_id TEXT PRIMARY KEY,
  tag TEXT NOT NULL,
  seq INTEGER NOT NULL DEFAULT 0,
  pruned_seq INTEGER NOT NULL DEFAULT 0,
  records INTEGER NOT NULL DEFAULT 0,
  writes_day TEXT NOT NULL DEFAULT '',
  writes INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);

-- Un record per tipo e id: rev = la versione data dal server (unica nell'account); deleted = 1 per una cancellazione,
-- che non ha corpo; body = il JSON del record; ops = gli ultimi 8 op accettati con la loro rev ([[op, rev], …]), per
-- riconoscere un invio ripetuto; updated_at = quando è cambiato (millisecondi).
CREATE TABLE IF NOT EXISTS sync_records (
  account_id TEXT NOT NULL,
  kind TEXT NOT NULL,
  id TEXT NOT NULL,
  rev INTEGER NOT NULL,
  deleted INTEGER NOT NULL DEFAULT 0,
  body TEXT,
  ops TEXT NOT NULL DEFAULT '[]',
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (account_id, kind, id),
  CHECK ((deleted = 1 AND body IS NULL) OR (deleted = 0 AND body IS NOT NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS sync_records_rev ON sync_records (account_id, rev);
-- Solo le cancellazioni, per la pulizia oraria (quelle di oltre 180 giorni) senza leggere tutti i record.
CREATE INDEX IF NOT EXISTS sync_records_deleted ON sync_records (account_id, updated_at) WHERE deleted = 1;
