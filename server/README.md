# Server di Aura

Un piccolo server su **Cloudflare Workers**, piano gratuito, per sei funzioni dell'app. Tutte sono facoltative:

- **Promemoria**: una notifica push prima delle attività con giorno e ora, anche ad app chiusa. Il Cron controlla ogni minuto.
- **Casella del Comando Rapido di Siri**: il comando scrive la frase dettata; quando apri Aura, l'app la ritira e mostra il foglio "Nuova attività" già compilato.
- **Assistente** (vedi `app-attivita/docs/assistente.md`): risponde ai messaggi e trascrive la voce con **Workers AI**. Le risposte le usa l'app quando l'utente accende l'assistente; la trascrizione, il microfono del foglio «Aura» (dall'app v33).
- **Connettore per Claude** (vedi `app-attivita/docs/connettore-claude.md`): nelle chat con Claude si dice «mettilo su Aura» e le attività arrivano nella casella di Siri, «Da Claude». Claude può solo aggiungere. Ci si collega una volta con un codice che l'app mostra per 10 minuti.
- **Accesso con Google** (vedi `app-attivita/docs/accesso-google.md`): un account di Aura legato a Google, senza email né nome, che serve alla sincronizzazione.
- **Sincronizzazione** (vedi `app-attivita/docs/sincronizzazione.md`): con l'accesso fatto, i dati di Aura restano uguali su tutti i dispositivi dello stesso account. Il server li conserva e dà le versioni; l'unione la fa l'app (`js/sync.js`, dall'app v37).

Ogni dispositivo ha un **codice segreto casuale**, generato dall'app. Senza un codice valido il server rifiuta.

## Che cosa conserva
Il server conserva solo:
- l'**impronta SHA-256** del codice di ogni dispositivo, mai il codice;
- la **sottoscrizione push** del dispositivo;
- per ogni promemoria: **titolo, ora e momento dell'avviso**, cancellati quando l'attività è passata. Durante un focus l'app manda anche la sua fine, come un promemoria in più (id `focus-<id dell'attività>`, titolo «Tempo finito: …»), o la fine della pausa che si è scelta («Pausa finita: …»);
- le **frasi di Siri**, cancellate quando l'app le ritira (al massimo dopo 30 giorni);
- per l'assistente: **solo conteggi** per dispositivo e per giorno (messaggi, proposte all'apertura, millisecondi di voce, neuroni), cancellati dopo due giorni;
- per il connettore di Claude: le **impronte SHA-256** dei token e dei codici, mai i valori; le date del collegamento e dell'ultimo uso; le registrazioni automatiche di Claude (id, indirizzo di ritorno, nome, date); **solo conteggi** delle frasi per dispositivo e per giorno, cancellati dopo due giorni. Le frasi di Claude stanno nella casella di Siri e se ne vanno come quelle;
- per l'accesso con Google: l'id dell'account, un **HMAC** dell'identificativo Google fatto con `ACCOUNT_KEY`, da cui non si risale a Google, con le date di creazione e dell'ultimo uso; le **impronte SHA-256** delle sessioni, con le loro date; per 10 minuti al massimo, gli accessi in corso. Niente email, niente nome;
- per la sincronizzazione, solo con l'accesso fatto: i **dati dell'app** dell'account (attività, premi, completamenti, minuti di focus, riscatti, acquisti, sfide, traguardi, aspetto e dati di prima), in record JSON di al massimo 4 KB, ognuno con la sua versione, l'ora dell'ultimo cambio e gli identificativi degli ultimi 8 invii; le **cancellazioni**, senza contenuto, per 180 giorni; per l'account, un segno casuale e i contatori. Il server non legge i record e non li scrive nel registro, ma **non sono cifrati**: chi gestisce il server potrebbe leggerli. Se ne vanno con «Elimina l'account e i dati dal server», o da soli dopo un anno senza usare l'account. Tema, preferenze e dati dell'assistente non arrivano.

Tutto il resto resta sul telefono.

**L'assistente non conserva nessun contenuto**: messaggi, registrazioni, trascrizioni, attività e risposte passano dal server a Workers AI e tornano al telefono, senza essere salvati né scritti nel registro. Il codice del dispositivo serve solo a contare le richieste e non arriva mai al modello.

**Che cosa riceve con l'assistente acceso** (solo dopo il consenso dell'utente, mai prima):
- ciò che l'utente scrive ad Aura e, con il passo 2, la registrazione della sua voce;
- le frasi dettate a «Ehi Siri, Aura», quando l'utente apre Aura;
- giorno e ora locali del telefono;
- le attività **da fare** (in ritardo, di oggi, senza data e dei prossimi 7 giorni, al massimo 40): titolo, durata, energia, giorno e ora, con una sigla al posto dell'id;
- gli ultimi scambi con l'assistente (anche i passi che ha proposto), fino a 3 e solo degli ultimi 10 minuti;
- all'apertura di Aura, una richiesta senza messaggio per la proposta «da cui cominciare» (al massimo 8 al giorno);
- con «Dividi in passi» (P-009, nell'app dal passo 9.4), solo titolo, durata ed energia di quell'attività, senza ora, messaggio né scambi: conta come un messaggio.

Non riceve mai le note e i passi delle attività (dei passi solo quelli appena proposti, negli scambi), le attività completate, punti e serie, né i backup. L'assistente si spegne dal suo interruttore nell'app; «Scollega questo dispositivo» cancella anche i conteggi. Cloudflare dichiara di non usare i contenuti per addestrare modelli e di trattarli solo per il tempo della risposta ([Data usage](https://developers.cloudflare.com/workers-ai/platform/data-usage/)).

**Il repository è pubblico.** Le chiavi VAPID stanno solo nei *secrets* di Cloudflare e non vanno mai scritte nei file. Git ignora `.dev.vars` (chiavi delle prove in locale), `.wrangler/` e `node_modules/`.

## Prima installazione (una volta sola)

1. **Node.js**: installa la versione LTS da https://nodejs.org. Serve per Wrangler, lo strumento di Cloudflare.
2. **Account Cloudflare** gratuito:
   - registrati su https://dash.cloudflare.com/sign-up e conferma l'email;
   - in **Workers & Pages** scegli il sottodominio `workers.dev`.
3. Da questa cartella (`server/`), nel terminale:
   ```
   npm install                 # installa Wrangler (solo in questa cartella)
   npx wrangler login          # si apre il browser: accedi e premi "Allow"
   npx wrangler d1 create aura # crea il database: copia il "database_id" in wrangler.toml
   npm run db:init             # crea le tabelle
   npm run deploy              # pubblica il server: https://aura.<sottodominio>.workers.dev
   npm run vapid               # crea le chiavi VAPID e le salva nei secrets (non le mostra)
   ```
4. **Prova**: apri `https://aura.<sottodominio>.workers.dev/api/health`. Deve rispondere `{"ok":true}`.
5. Metti l'indirizzo del server in `app-attivita/js/remote.js` (`SERVER_URL`) e pubblica l'app.

## Aggiornare il server
**Il push su GitHub aggiorna solo l'app, non il server.** Il server si pubblica con un comando solo (P-019, passo 19.1):
- su Windows, un **doppio clic su `Accendi Aura.cmd`**, nella cartella del progetto;
- dal terminale, da questa cartella, `npm run accendi`.

Fa tutto nell'ordine giusto e lo dice a parole: scarica l'ultima versione di `main`, controlla l'accesso a Cloudflare (se manca apre il browser), esegue i test, mostra che cosa è acceso e che cosa si accende, e **chiede prima di cambiare qualcosa online**. Con un sì aggiunge le tabelle nuove, crea la chiave degli account se manca, pubblica e riprova gli indirizzi per un minuto. Se dopo il server non risponde, propone di tornare alla versione di prima. Per ultimo, se è ancora spento, propone l'accesso con Google.
- `npm run accendi -- --prova` controlla soltanto: online non cambia niente.
- `npm run accendi -- --si` pubblica senza la domanda, per chi ha già detto di sì.
- È `scripts/accendi.mjs`, con i test in `test/accendi.test.mjs`. Non legge e non mostra nessun segreto.

**A mano**, un passo alla volta:
- `npm test`, poi `npm run deploy`.
- Se cambia `schema.sql`, esegui `npm run db:init` **prima** di `npm run deploy`. Usa solo `CREATE … IF NOT EXISTS`, quindi non cancella nulla. Per modificare una tabella che esiste già serve un `ALTER TABLE`.
- **Workers AI** non ha chiavi né passi d'installazione: è il binding `[ai]` di `wrangler.toml`, legato all'account. Prima di pubblicare l'assistente, controlla nella dashboard di Cloudflare che l'account sia sul **piano gratuito**: lì, finiti i 10.000 neuroni del giorno, le richieste falliscono e non si paga; sul piano a pagamento l'eccedenza si paga.
- Le chiavi VAPID non si cambiano: con chiavi nuove le notifiche si fermano finché ogni telefono non rifà la sottoscrizione. L'app se ne accorge entro un giorno. Se serve davvero: `npm run vapid -- --force`.

## Prove
- **`npm test`**: test con Node, senza installare altro. Coprono:
  - la cifratura, confrontata byte per byte con l'esempio della RFC 8291;
  - la firma VAPID;
  - tutte le API su un vero SQLite in memoria;
  - il Cron, con un servizio push finto;
  - l'assistente, con un'IA finta al posto di Workers AI;
  - l'accesso con Google, con un Google finto che firma con chiavi generate nella prova;
  - i promemoria che scrive `js/reminders.js` dell'app, che il server deve accettare sempre (`test/reminders-app.test.mjs`);
  - la sincronizzazione (`test/sync.test.mjs`), e due e tre dispositivi con `js/sync.js` dell'app e il server vero (`test/sync-devices.test.mjs`);
  - il comando che pubblica (`test/accendi.test.mjs`), con Git e Wrangler finti: in che ordine lavora, che senza un sì non cambia niente, che cosa dice quando qualcosa non va.
- **In locale, col runtime vero di Cloudflare**:
  ```
  npm run vapid -- --local    # chiavi usa e getta in .dev.vars (Git lo ignora)
  npm run db:init:local
  npm run dev                 # http://localhost:8787
  ```
  Per far partire il Cron a mano: apri `http://localhost:8787/__scheduled?cron=*+*+*+*+*`.
  In `.dev.vars`:
  - `ALLOWED_ORIGINS` indica da quale indirizzo locale arriva l'app;
  - `PUSH_TEST_ORIGIN` ammette un finto servizio push locale (solo nelle prove).
- ⚠️ **Anche in locale l'assistente chiama Workers AI davvero**, e consuma la quota gratuita dell'account. `npm test` invece usa un'IA finta e non consuma niente.
- **Prova del connettore con i client MCP ufficiali** (`scripts/prova-connettore.mjs`): accesso completo con il codice e strumento, con `@modelcontextprotocol/client` 2.x (protocollo 2026-07-28 e 2025-11-25) e `@modelcontextprotocol/sdk` 1.x. Il server gira in memoria, senza rete e senza Cloudflare. I due pacchetti servono solo qui e non si salvano in `package.json`:
  ```
  npm install --no-save @modelcontextprotocol/client@2.4.0 @modelcontextprotocol/sdk@1.32.2
  node scripts/prova-connettore.mjs
  ```
- **Prova dei modelli** (`scripts/eval-assistant.mjs`): manda una sessantina di frasi italiane a ogni modello candidato e dice quante ne capisce, con neuroni e tempi. Le frasi da 41 a 62 sono quelle di «Dividi in passi» (P-009, passo 9.3).
  ```
  npm run db:init:local
  npx wrangler dev --var ASSISTANT_EVAL:1
  node scripts/eval-assistant.mjs --models gemma,mistral,llama33
  ```
  `ASSISTANT_EVAL` vale solo qui: permette alla richiesta di scegliere il modello e aggiunge alla risposta token, neuroni e testo grezzo. **Non va mai messa sul server pubblicato.**
  Una passata su questi tre modelli con le prime 40 frasi consuma circa 5.000 neuroni, cioè metà della quota del giorno; una sul solo modello in uso (`--models gemma`) circa 600. Le 22 frasi di «Dividi in passi» si possono provare da sole con `--only 41-62`; quando cambiano le istruzioni, però, si fa la passata intera sul modello in uso (`node scripts/eval-assistant.mjs --models gemma`, 62 frasi), prima o subito dopo la pubblicazione, perché ogni riga vale per tutti i messaggi. Se Aura capisce peggio di prima, `npx wrangler rollback` rimette la versione precedente. Per il passo 9.3 è ancora da fare. I risultati dell'11 novembre 2026 sono in `app-attivita/docs/assistente.md`.

## API
Il codice del dispositivo viaggia nell'intestazione `Authorization: Bearer <codice>`.

| Richiesta | A cosa serve |
|---|---|
| `GET /api/health` | Il server è vivo? |
| `GET /api/push/key` | Chiave pubblica VAPID, per la sottoscrizione |
| `POST /api/devices` · `DELETE /api/devices` | Registra il codice · "Scollega": cancella casella, sottoscrizione e promemoria; il codice smette di valere |
| `POST /api/inbox` | Il Comando Rapido scrive una frase (`text` come JSON, modulo o testo semplice). Risponde in testo semplice: "Aggiunto ad Aura: …" oppure l'errore |
| `GET /api/inbox` · `POST /api/inbox/ack` | L'app ritira le frasi, poi conferma quelle salvate |
| `PUT /api/push/subscription` · `DELETE` | Sottoscrizione push del dispositivo (solo servizi noti: Apple, Google, Mozilla, Microsoft) |
| `PUT /api/reminders` | Elenco completo dei promemoria del dispositivo (`id`, `at`, `fireAt`, `title`, `time`), con la fine del focus in corso, o della sua pausa |
| `POST /api/push/test` | "Prova una notifica" |
| `POST /api/assistant/transcribe` | Trascrive una registrazione. Il **corpo** è l'audio in testo base64 (`Content-Type: text/plain`), il formato sta in `X-Audio-Type`: solo `audio/mp4`, `audio/webm` o `audio/ogg` (anche con `;codecs=…`), gli stessi che l'app può mandare; gli altri ricevono 415. Il server controlla solo la lunghezza e passa il corpo a Whisper così com'è, con `language: "it"`, `vad_filter: true` e `condition_on_previous_text: false` (contro la frase che Whisper inventa quando la voce è tagliata a metà). Risponde `{ text, seconds }` |
| `POST /api/assistant/chat` | Risponde a un messaggio, o divide un'attività in passi (`kind: "steps"`): riceve `{ kind, message, now, context, tasks, recent }`, risponde `{ say, context, actions, dropped, left }`. Forma e regole in `app-attivita/docs/assistente.md` |
| `POST /api/claude/code` | Un codice nuovo per collegare Claude, valido 10 minuti: `{ code, expiresAt }` |
| `GET /api/claude` · `DELETE /api/claude` | Stato del collegamento (`{ links: [{ createdAt, usedAt }], code }`) · «Scollega Claude» |
| `GET /api/account/config` | L'accesso con Google è attivo su questo server? `{ google }` |
| `POST /api/account/session` | Il codice di passaggio e il verificatore dell'app (`{ code, verifier }`) diventano una sessione: `{ session, expiresAt, since }` |
| `GET /api/account` · `POST /api/account/refresh` | Con la **sessione** al posto del codice del dispositivo: stato (`{ since, expiresAt, refreshAt }`) · token nuovo al posto di quello presentato |
| `DELETE /api/account/session` · `DELETE /api/account` | «Esci» (solo questa sessione) · «Elimina l'account e i dati dal server» (tutte le sessioni e tutti i dati sincronizzati) |
| `GET /api/sync?since=N` | Con la **sessione**: i record cambiati dopo la versione `N`, cancellazioni comprese, in ordine di versione, 500 per pagina: `{ tag, seq, full, more, changes }` |
| `POST /api/sync` | Con la **sessione**: fino a 200 modifiche `{ op, kind, id, baseRev, deleted?, body? }`; per ognuna `ok` con la versione nuova, oppure `conflict` con il record di adesso: `{ seq, results }`. Forma e regole in `app-attivita/docs/sincronizzazione.md` |

`GET /api/inbox` dice da dove viene ogni frase: `source` è `"siri"` oppure `"claude"`. Gli indirizzi per Claude stanno fuori da `/api/` e non hanno CORS: `POST /mcp` (il connettore), i metadati in `/.well-known/…`, la pagina `/oauth/authorize`, `POST /oauth/token` e `POST /oauth/register`. Forma e regole in `app-attivita/docs/connettore-claude.md`.
Anche quelli dell'accesso con Google stanno fuori da `/api/`, perché ci si arriva navigando: `GET /auth/google` (l'app comincia) e `GET /auth/google/callback` (Google torna). Rispondono sempre con un 303, verso Google o di nuovo verso l'app. Forma e regole in `app-attivita/docs/accesso-google.md`.

## Il connettore per Claude
**Pubblicarlo** (una volta, con il via del Product Owner): `npm run accendi`, vedi «Aggiornare il server»; a mano, `npm run db:init`, che aggiunge le tabelle nuove, **poi** `npm run deploy`. Non servono chiavi né variabili; `MAX_CLAUDE_PER_DAY` è facoltativa (frasi di Claude al giorno per tutto il server, 1.000 se manca).

**Collegarlo**, dal sito di Claude o dalla sua app per il computer:
1. **Personalizza › Connettori › «+» › «Aggiungi connettore personalizzato»** (Customize › Connectors › Add custom connector).
2. Nome `Aura`, indirizzo `https://aura.<sottodominio>.workers.dev/mcp`, scritto esattamente così, senza la barra finale.
3. **«Connetti»**: si apre la pagina di Aura. Il codice si legge in Aura, Impostazioni › Claude › «Mostra il codice».
4. Scrivi il codice e tocca **«Collega»**: si torna su Claude.

Dopo, il connettore si usa anche dall'app di Claude sul telefono. **«Scollega Claude»** nell'app toglie subito tutti i collegamenti.

**Se non si collega**: `npx wrangler tail aura` mostra il motivo di ogni rifiuto (per esempio «indirizzo di ritorno non ammesso»), mai token, codici né frasi.

## La sincronizzazione
**Pubblicarla** (con il via del Product Owner): `npm run accendi`, vedi «Aggiornare il server»; a mano, `npm run db:init`, che aggiunge le tabelle `sync_accounts` e `sync_records`, **poi** `npm run deploy`. Non servono chiavi né variabili: quelle dei limiti (in «Limiti contro gli abusi») sono facoltative. Funziona solo con l'accesso con Google già attivo (sotto).

**Se non va**: `npx wrangler tail aura` mostra solo i motivi (per esempio «troppi invii insieme dallo stesso account»), mai record, id o account.

## L'accesso con Google
Serve un **client OAuth di Google**, gratuito, che crea il Product Owner. Il segreto non va mai scritto nei file né nelle chat: si incolla solo nel terminale, quando Wrangler lo chiede.

**1. Il client, su Google** (una volta, dal browser):
1. Apri https://console.cloud.google.com e accedi con il tuo account Google. In alto, **Seleziona un progetto › Nuovo progetto**: nome `Aura`, **Crea**.
2. Nel menu, **Google Auth Platform** (o «API e servizi › Schermata consenso OAuth»), poi **Inizia**:
   - nome dell'app `Aura` ed email di assistenza (un indirizzo tuo: Google lo mostra a chi accede);
   - pubblico **Esterno**; email di contatto; accetta le norme e **Crea**.
3. **Pubblico › Utenti di prova › Aggiungi utenti**: il tuo account Google. Finché l'app è «in fase di test» possono accedere solo gli utenti di prova: per usare Aura sui tuoi dispositivi basta così. Con il solo `openid` Google non chiede verifiche.
4. **Client › Crea client**: tipo **Applicazione web**, nome `Aura server`. In **URI di reindirizzamento autorizzati** aggiungi, scritto esattamente così:
   `https://aura.<sottodominio>.workers.dev/auth/google/callback`
   Le «Origini JavaScript» non servono. **Crea**.
5. Google mostra **ID client** e **Client secret**: tienili aperti per il passo 2 (il segreto, nella console nuova, si vede per intero solo adesso).

**2. I secrets, sul PC**: `npm run accendi` li propone per ultimi, con gli stessi passi e l'indirizzo già pronto da incollare. A mano, nel terminale, dalla cartella `server/`:
```
npx wrangler secret put GOOGLE_CLIENT_ID       # incolla l'ID client e premi Invio
npx wrangler secret put GOOGLE_CLIENT_SECRET   # incolla il Client secret e premi Invio
npm run accesso                                # crea ACCOUNT_KEY, senza mostrarla, e controlla che ci sia tutto
npm run db:init                                # aggiunge le tabelle nuove (non cancella niente)
npm run deploy
```
- `ACCOUNT_KEY` **non si cambia mai**: l'id di ogni account dipende da lei. `npm run accesso` la crea solo se manca.
- `APP_URL`, l'indirizzo dell'app dove il server riporta, sta in `wrangler.toml` e non è segreta.
- **Prova**: `https://aura.<sottodominio>.workers.dev/api/account/config` deve rispondere `{"google":true}`. Poi, sull'iPhone, Impostazioni › Account › «Accedi con Google».
- **Se non va**: `npx wrangler tail aura` mostra il motivo di ogni rifiuto (per esempio «ID token: aud» o «cookie del browser mancante o diverso»), mai codici o token. «redirect_uri_mismatch» sulla pagina di Google vuol dire che l'indirizzo del punto 4 non è scritto uguale.

## Il Comando Rapido di Siri (sull'iPhone)
L'indirizzo e il codice da copiare sono in Aura: campanella → "Comando Rapido di Siri" → "Crea il codice per Siri".
1. Apri l'app **Comandi**, tocca **+** e aggiungi l'azione **Detta testo**.
2. Aggiungi **Ottieni contenuti dell'URL** e incolla l'indirizzo. Apri le opzioni:
   - metodo **POST**;
   - in **Intestazioni** aggiungi **Authorization** con il valore copiato;
   - in **Corpo richiesta** scegli **JSON** e aggiungi il campo di testo **text** con la variabile **Testo dettato**.
3. Aggiungi **Mostra notifica** con la variabile **Contenuti dell'URL**.
4. Chiama il comando **Aura**.

Di' "Ehi Siri, Aura", poi detta per esempio "domani alle 10 dentista". Quando apri Aura, il foglio è già compilato.

### Un secondo comando, che compare in «Condividi»
Manda ad Aura il link o il testo che stai guardando in un'altra app. È una copia del primo, quindi indirizzo e codice sono già a posto.
1. In **Comandi** tieni premuto **Aura** e tocca **Duplica**. Tocca i tre puntini della copia e chiamala **Aggiungi ad Aura**.
2. Apri i **Dettagli** (la «i» nel cerchio), accendi **Mostra in Condivisione** e tocca **Fine**. In cima compare un'azione nuova: tocca i tipi che riceve e lascia solo **URL** e **Testo**.
3. Togli l'azione **Detta testo**. In **Ottieni contenuti dell'URL**, nel campo **text**, metti la variabile **Input comando rapido**.

Prova da Safari: **Condividi**, poi **Aggiungi ad Aura**. Quando apri Aura il foglio è già compilato, con il link nella nota. Un testo oltre i 500 caratteri non entra, e la notifica lo dice.

## Problemi comuni
- **Su iPhone non si attivano i promemoria**: le notifiche push funzionano solo con Aura aggiunta alla schermata Home e aperta dall'icona, con iOS 16.4 o successivo.
- **"Il servizio di notifiche ha rifiutato l'invio (403 …)"**: se il motivo è `BadJwtToken`, prova a mettere un indirizzo `mailto:…` in `VAPID_SUBJECT` (in `wrangler.toml`), poi `npm run deploy`.
- **Limiti del piano gratuito**, ampi per un uso personale:
  - 100.000 richieste al giorno;
  - 10 ms di CPU per richiesta;
  - D1 permette 100.000 scritture al giorno. Le frasi di Claude sono al massimo 1.000 al giorno in tutto, cioè circa 10.000 scritture.
  - Il Cron invia al massimo 10 notifiche al minuto.

## Limiti contro gli abusi
- **Per indirizzo IP**, con il binding Rate Limiting dei Workers (in `wrangler.toml`). Le regole WAF non valgono su `workers.dev`.
  - `POST /api/devices`: 10 al minuto.
  - `POST /api/push/test`: 10 al minuto, con un contatore suo.
  - `POST /api/claude/code`, `POST /oauth/authorize` (il codice scritto nella pagina), `POST /oauth/token` e `POST /oauth/register`: 10 al minuto, ognuno con un contatore suo.
  - Accesso con Google: `GET /auth/google` e il ritorno da Google, insieme, 10 al minuto; `POST /api/account/session` e `POST /api/account/refresh`, insieme, 10 al minuto. Oltre il limite, chi arriva navigando torna all'app con il motivo.
  - Il connettore (`/mcp`), i metadati e la pagina in `GET`: 120 al minuto, con un contatore suo. Le richieste di Claude arrivano tutte dagli indirizzi di Anthropic e contano insieme.
  - `POST /api/inbox`: 20 al minuto.
  - Tutte le altre `/api/…`: 120 al minuto. `OPTIONS` e `/api/health` non contano.
  - Per IPv6 conta la rete /64.
  - Oltre il limite: **429** con `Retry-After: 60`. Il Comando Rapido riceve il messaggio in testo semplice.
  - ⚠️ Cloudflare conta in modo **approssimato** e separato per ogni sede: su raffiche brevi passano più richieste. Se il servizio non risponde, le richieste passano.
- **Al massimo 20 nuove registrazioni in 24 ore, in tutto**, con un indice su `devices.created_at` (variabile facoltativa `MAX_NEW_DEVICES_PER_DAY`).
  - È un limite esatto. I dispositivi già registrati passano sempre.
  - A tetto raggiunto: **503** con `Retry-After`.
  - Si controlla prima del conteggio completo dei dispositivi, che così gira al massimo 20 volte al giorno.
  - "Scollega" e i tentativi a server pieno lasciano un segno anonimo, che conta per 24 ore: così il limite non si aggira.
- **Accesso con Google**: al massimo 20 account nuovi in 24 ore (`MAX_NEW_ACCOUNTS_PER_DAY`) e 1.000 in tutto (`MAX_ACCOUNTS`); al massimo 200 accessi in corso; 10 sessioni per account (oltre, si chiude la più vecchia). Un account eliminato resta 24 ore come segno anonimo, che conta nel limite del giorno.
- **Sincronizzazione**: un record al massimo 4 KB, un invio al massimo 256 KB e 200 modifiche, 500 record per pagina. Al massimo 20.000 record per account, cancellazioni comprese (`SYNC_MAX_RECORDS`): oltre, **413** e l'invio con record nuovi non entra. Al massimo 2.000 modifiche accettate al giorno (UTC) per account (`SYNC_MAX_WRITES_PER_ACCOUNT`) e 20.000 per tutto il server (`SYNC_MAX_WRITES_TOTAL`): oltre, **429** fino a mezzanotte UTC. Un invio ripetuto e un conflitto non scrivono e non contano. Con l'uso di una persona, circa 10 record al giorno, i 20.000 bastano più di cinque anni; le scritture restano lontane dalle 100.000 righe al giorno del piano gratuito di D1. Due invii insieme dallo stesso account: quello che arriva dopo rilegge e decide di nuovo, al massimo 3 volte, poi **503**.
- Nelle prove in locale, riparti da un database vuoto (cancella `.wrangler/state`, poi `npm run db:init:local`), altrimenti le prove ripetute riempiono il tetto.

## Limiti dell'assistente
Tengono il server dentro la quota gratuita di Workers AI: **10.000 neuroni al giorno**, che ripartono alle 00:00 UTC. I numeri stanno in `ASSISTANT_LIMITS` (`src/assistant.js`).

| Limite | Valore |
|---|---|
| Per indirizzo IP | 12 richieste al minuto su `/api/assistant/…` (binding `RATE_LIMIT_ASSISTANT`) |
| Per dispositivo, al giorno | 60 messaggi (Siri compreso), 8 proposte all'apertura, 5 minuti di voce |
| In tutto, al giorno | 8.500 neuroni: il resto della quota è margine |
| Messaggio | 500 caratteri |
| Attività mandate al modello | 40, con titoli fino a 120 caratteri |
| Memoria breve | 3 scambi |
| Registrazione | corpo fino a 1,2 milioni di caratteri in base64, cioè circa 900 kB di audio |
| Risposta del modello | 350 token |

- **Oltre un limite del dispositivo**: 429 con `reason` (`device-messages`, `device-opens`, `device-audio`). **A tetto raggiunto**: 503 con `reason: "daily-cap"`. In entrambi i casi `Retry-After` dice quanti secondi mancano alle 00:00 UTC, e l'app passa alla proposta delle regole.
- **I neuroni** si leggono da `usage.neurons`, che Workers AI dichiara in ogni risposta; se manca si calcolano dai token e dai prezzi in `MODELS`. Per la voce: secondi di audio × 46,63 neuroni al minuto, contando tutti i secondi che dice Whisper (30, se non li dice).
- **Il modello** delle risposte è `ASSISTANT_MODEL` in `wrangler.toml`, e deve essere uno di quelli elencati in `MODELS`, dove ci sono i suoi prezzi.
- **Gemma 4 ragiona prima di rispondere**, se non glielo si vieta: i token del ragionamento si pagano e la risposta resta vuota. Per questo riceve `chat_template_kwargs: { enable_thinking: false }`.
- **Risposta non valida** (non è JSON, o non ha né frase né azioni): 502 con `reason: "bad-reply"`. Il costo si conta lo stesso, e non c'è un secondo tentativo.
- **Tempo di CPU**, misurato l'11 novembre 2026 con `npx wrangler tail aura --format json` (campo `cpuTime`). Il piano gratuito dà 10 ms a richiesta.
  - 30 secondi di voce in AAC (495.656 caratteri): 7 ms.
  - Il corpo più lungo ammesso (1.194.728 caratteri): 12 ms. Cloudflare ha risposto lo stesso, ma è oltre il limite: vedi `app-attivita/docs/assistente.md`.
  - Una risposta dell'assistente: 7 ms.
