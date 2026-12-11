# Accesso con Google

Passo 5a di P-002 (`docs/proposte/P-002.md`), livello A. L'accesso è **facoltativo**: senza account Aura funziona come sempre.
Con l'accesso fatto, attività, premi e punti restano uguali su tutti i dispositivi dello stesso account: è la sincronizzazione del passo 5b, con la sua specifica, [sincronizzazione.md](sincronizzazione.md). Qui c'è come si entra e si esce; che cosa va al server e come si unisce è là. Fino al passo 5b l'accesso era una prova tecnica, e al server non andava nessuna attività.

Codice: `server/src/account.js` (server), `js/account.js` (logica dell'app), `js/ui-account.js` (foglio «Account»). Guida per pubblicarlo: `server/README.md`, «L'accesso con Google».

## Che cosa vede l'utente
- In **Impostazioni**, gruppo dei dati, la riga **«Account»**: «Facoltativo · i dati su tutti i tuoi dispositivi», oppure «Accesso fatto con Google» (verde). Aprendo il file dal computer la riga dice «Solo nell'app pubblicata» e non si apre.
- Il foglio **«Account»**:
  - una frase: l'accesso è facoltativo; con l'accesso attività, premi e punti restano uguali su tutti i tuoi dispositivi, senza Aura funziona come sempre, su questo dispositivo;
  - la riga di stato;
  - senza accesso, il riquadro **«Accedi»** con **«Accedi con Google»**. Se il server non ha Google attivo, il pulsante è spento e la riga lo dice;
  - con l'accesso, il riquadro **«Il tuo account»**: la data in cui l'account è stato creato, la sincronizzazione (la sua riga di stato e «Sincronizza adesso», vedi [sincronizzazione.md](sincronizzazione.md)), **«Esci»** (solo da questo dispositivo, con la sua nota) ed **«Elimina l'account e i dati dal server»**, con la conferma nel foglio;
  - in fondo i tre testi sulla privacy (`data-privacy="account"`: che cosa dice Google, la copia dei dati sul server, come si cancella), copiati anche nel foglio «Privacy», sezione «Account con Google».
- Al ritorno da Google il foglio si apre da solo, con l'esito: «Accesso fatto: Google ti ha riportato in Aura.» oppure il motivo.
- Con l'accesso fatto, la frase sulla privacy (in fondo a Motivazione, in cima al foglio «Privacy» e, in breve, nella riga «Privacy») dice la copia dei dati e non è più verde: «I dati restano su questo dispositivo e, con l'accesso, una copia sta sul server di Aura per tenerli uguali sui tuoi dispositivi.», con «; al server arrivano anche …» se al server arriva già altro. Uscendo o eliminando l'account torna quella di prima (dettagli in [sincronizzazione.md](sincronizzazione.md), «Privacy», e in [impostazioni.md](impostazioni.md), nella parte sul foglio «Privacy»).

## Il giro, passo per passo
1. **L'app** genera un verificatore PKCE (32 byte casuali) e lo salva in `aura-tasks:accesso` con l'ora. Poi chiede al server se Google è attivo (`GET /api/account/config`) e porta il telefono a `GET /auth/google?challenge=<S256 del verificatore>`, navigando, non con `fetch`.
2. **Il server** crea `state` (monouso, 10 minuti), `nonce` e un suo verificatore PKCE verso Google; lega l'accesso al browser con il cookie `__Host-aura-accesso` (`Secure`, `HttpOnly`, `SameSite=Lax`, 10 minuti). Nel database tiene l'impronta di `state`, quella del cookie, il nonce, il suo verificatore e la challenge dell'app. Risponde 303 verso Google con `scope=openid` (né email né nome) e `prompt=select_account`.
3. **Google** fa scegliere l'account e torna a `GET /auth/google/callback`, l'unico indirizzo di ritorno scritto nel client Google.
4. **Il server** consuma `state` (una volta sola, entro 10 minuti, solo con lo stesso cookie), scambia il codice di Google con il segreto del client e il verificatore PKCE, e verifica l'ID token:
   - firma RS256 con le chiavi pubbliche di Google (JWKS, tenute in memoria finché dice `Cache-Control`, al massimo 6 ore, e riscaricate se arriva una chiave sconosciuta);
   - `iss` di Google, `aud` il nostro client, `azp` quando c'è (obbligatorio con più destinatari), `exp` e `iat` con 2 minuti di tolleranza, `sub`, `nonce` uguale a quello dell'accesso.
   Poi crea o ritrova l'account e torna all'app (`APP_URL`, fisso) con un **codice di passaggio** dopo il «#»: `#accesso=<codice>`, monouso, valido 2 minuti.
5. **L'app**, all'avvio, toglie subito il codice dall'indirizzo (`history.replaceState`), prende il verificatore salvato (che vale 10 minuti e si usa una volta sola) e lo manda con il codice: `POST /api/account/session { code, verifier }`. Il server accetta solo se la S256 del verificatore è la challenge del punto 1; un verificatore sbagliato consuma il codice. In cambio dà la **sessione di Aura**, una volta sola.

Se qualcosa va storto, il server torna all'app con `#accesso-errore=<motivo>`:

| Motivo | Che cosa dice l'app |
|---|---|
| `config` | L'accesso con Google non è ancora attivo sul server di Aura. |
| `scaduto` | L'accesso è scaduto o non è partito da qui: riprova. (anche quando nell'app manca il verificatore) |
| `annullato` | Accesso annullato: non è cambiato niente. |
| `google` | Google non ha completato l'accesso: riprova tra poco. (anche per ogni motivo sconosciuto) |
| `pieno` | Per ora il server di Aura non accetta account nuovi: riprova domani. |
| `troppi` | Troppi tentativi: riprova tra qualche minuto. |

## Sessione e account
- **Sessione**: `aura.` più 43 caratteri casuali (256 bit). Il punto non c'è mai nei codici dei dispositivi, quindi i due non si confondono. Sul server solo l'impronta SHA-256, con creazione, scadenza (90 giorni) e ultimo uso (segnato al massimo una volta al giorno). Al massimo 10 sessioni per account: oltre, si chiude la più vecchia.
- **Rinnovo**: aprendo il foglio, se il token ha più di 7 giorni (sull'orologio del telefono) l'app chiede `POST /api/account/refresh`; quello di prima smette subito di valere. Se il server non risponde, si tiene quello di prima e si riprova la volta dopo. Se la risposta si perde dopo che il server ha già cambiato il token, alla domanda dopo l'app riceve 401 ed esce: si rientra con Google.
- **Stato**: aprendo il foglio, con l'accesso, `GET /api/account`; un 401 toglie l'accesso dal telefono con «L'accesso non vale più: accedi di nuovo con Google.». Se il 401 arriva alla sincronizzazione con il foglio chiuso, lo dice un avviso con «Accedi».
- **Più finestre** (note di Codex sulle PR 33 e 35): le finestre di Aura sullo stesso browser hanno la stessa sessione salvata. Ciò che chiede al server con la sessione e poi la salva o la cancella (stato e rinnovo, «Esci», «Elimina», il ritorno da Google) passa una finestra alla volta, con un lucchetto del browser (Web Locks, nome `aura-tasks:account`), e parte dalla sessione salvata in quel momento. Così due finestre non mandano lo stesso token di più di 7 giorni: la seconda aspetta che la prima abbia salvato quello nuovo e usa quello, e un 401 non può arrivare mentre il token nuovo è ancora in viaggio. «Esci» manda al server la sessione salvata in quel momento. «Elimina» parte solo se la sessione salvata è ancora quella che il foglio mostrava alla conferma; altrimenti chiede di toccare di nuovo («L'accesso è appena cambiato in un'altra finestra: tocca di nuovo «Elimina l'account e i dati dal server».»). Nei browser senza Web Locks (di prima del 2022) le finestre non aspettano, ma dopo ogni risposta del server l'app rilegge la sessione salvata prima di salvarla o cancellarla: se un'altra finestra l'ha cambiata intanto (un rinnovo, «Esci», un altro accesso), usa quella e non tocca niente.
- **«Esci»**: `DELETE /api/account/session`. L'accesso sparisce dal telefono sempre; se il server non risponde, lo si dice («lì l'accesso scade da solo»).
- **«Elimina l'account e i dati dal server»**: `DELETE /api/account`, tutte le sessioni dell'account e, dal passo 5b, tutti i suoi dati sincronizzati (la riga in `sync_accounts` e i record). L'account diventa un segno anonimo (solo la data di creazione, che conta nel limite dei nuovi account del giorno) e sparisce dopo 24 ore. Serve il server: senza risposta non cambia niente, e con l'accesso scaduto lo si dice.
- **Account**: l'id è `HMAC-SHA256(ACCOUNT_KEY, "google:" + sub)` in esadecimale. Sul server niente email, niente nome, niente `sub`: solo l'id, la data di creazione e quella dell'ultimo uso. Un account senza sessioni e senza accessi da un anno si cancella.
- **Separazione**: la sessione vale solo su `/api/account…`; il codice del dispositivo (promemoria, Siri, assistente, Claude) solo sugli indirizzi di sempre, che non cambiano.

## Dove stanno i dati
- **Sul telefono**: la sessione in `aura-tasks:account` (`{ session, expiresAt, since, obtainedAt }`); l'accesso in corso in `aura-tasks:accesso` (`{ verifier, startedAt }`), tolto al ritorno. Non in `sessionStorage`: sull'iPhone Google può riportare in una finestra sopra l'app, e il `localStorage` è lo stesso per tutte e due. Per lo stesso motivo il foglio rilegge la sessione con gli eventi `storage`, `focus` e `visibilitychange`.
- **Il backup non contiene mai l'accesso**: si fa solo con lo stato delle attività.
- **Sul server** (tabelle in `schema.sql`): `accounts` (id, provider, created_at, seen_at), `account_sessions` (impronta, account, date), `auth_pending` (accessi in corso e codici di passaggio, per impronta, cancellati all'uso o dalla pulizia oraria). Dal passo 5b anche `sync_accounts` e `sync_records`, con la copia dei dati (vedi [sincronizzazione.md](sincronizzazione.md)).
- **Nei log** solo i motivi dei rifiuti, mai codici, token, `sub` o indirizzi.

## Limiti
- Per indirizzo IP: `/auth/google` e il ritorno da Google, insieme, 10 al minuto; `POST /api/account/session` e `POST /api/account/refresh`, insieme, 10 al minuto. Oltre, si torna all'app con `troppi` (o 429 sulle API).
- Accessi in corso: al massimo 200 in tutto.
- Account nuovi: 20 in 24 ore (`MAX_NEW_ACCOUNTS_PER_DAY`) e 1.000 in tutto (`MAX_ACCOUNTS`).
- Richieste a Google: 8 secondi al massimo, poi si torna all'app con `google`.

## Configurazione del server
- Variabile `APP_URL` in `wrangler.toml`: l'indirizzo dell'app, l'unico dove il server riporta.
- Secrets: `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` (dalla console di Google) e `ACCOUNT_KEY` (almeno 32 caratteri casuali, creata da `npm run accesso`, mai da cambiare).
- Senza uno di questi `GET /api/account/config` risponde `{ "google": false }` e l'avvio torna all'app con `config`. Un server di prima del passo 5a risponde 404, e l'app dice «Il server di Aura non è ancora pronto per l'accesso: va aggiornato.».

## Prove
- **Server** (`server/test/account.test.mjs`, 19 prove, con un Google finto che firma con chiavi RSA generate nella prova): il giro completo; ogni controllo dell'ID token; state, cookie e codice di passaggio monouso; sessioni, rinnovo, uscita, eliminazione; limiti; pulizia oraria; Google che non risponde; nessun valore nei log.
- **App**: `tests/account.test.js` (logica, con l'esempio della RFC 7636) e `tests/ui-account.test.js` (il foglio, con un foglio e un server finti, anche con le risposte che arrivano dopo un cambio fatto in un'altra finestra e con un'altra finestra che tiene il lucchetto), più la riga e le frasi della privacy in `tests/settings.test.js`.
- **Nel browser**, dall'inizio alla fine, con l'app vera, il server vero (in memoria) e una pagina di Google finta: accesso, indirizzo ripulito, sessione, riga delle Impostazioni, privacy (anche la frase che nomina l'account e torna com'era uscendo), backup senza l'accesso, rinnovo, «Esci», annullato su Google, «Elimina», accesso visto da un'altra finestra, due finestre che aprono insieme il foglio con un token di 8 giorni mentre la risposta del rinnovo è in ritardo (con il lucchetto vero: un solo rinnovo, nessun 401, tutte e due restano dentro); axe senza problemi, nei temi chiaro e scuro.

## Da provare sull'iPhone (lista finale)
Sull'iPhone, con Aura installata sulla schermata Home e il server pubblicato con i secrets:
1. Impostazioni › Account › «Accedi con Google»: si apre Google; scegli l'account.
2. Google deve riportare **dentro Aura**, con il foglio «Account» aperto e «Accesso fatto». Se invece si apre Safari, o Aura dentro una finestra sopra l'app: chiudila e guarda se Aura, sotto, dice «Accesso fatto con Google» nella riga delle Impostazioni. Annota che cosa succede.
3. Chiudi Aura del tutto e riaprila: l'accesso c'è ancora.
4. «Esci», poi di nuovo «Accedi con Google»: ritrova lo stesso account (stessa data).
5. «Elimina l'account e i dati dal server» › «Elimina»: «Account eliminato».

Le prove della sincronizzazione tra iPhone e PC sono in [sincronizzazione.md](sincronizzazione.md), «Prove».
