# Aura si apre subito, e si aggiorna da sola (passo 19.2 realizzato, gratuito; da provare sull'iPhone)

Passo 19.2 di [P-019](../../docs/proposte/P-019.md). Prima, a ogni apertura Aura chiedeva al sito tutti i suoi file, uno per uno, e usava la copia sul dispositivo solo se il sito non rispondeva in tre secondi: con poca rete si guardava uno schermo vuoto, con tutto già lì. Adesso si apre dalla copia, e la versione nuova arriva mentre la si guarda.

Il lavoro lo fa il service worker (`sw.js`); quando passare alla versione nuova lo dicono le regole pure di `js/update.js` (`Aura.update`).

## Come si apre
- La pagina, il codice, gli stili, le immagini e le icone di Aura (`APP_FILES` in `sw.js`) arrivano sempre **dalla copia completa di una versione sola**. Con la rete buona, lenta, ferma o assente il tempo è lo stesso.
- **Mai file di due versioni insieme**: ogni versione ha la sua copia, che si riempie tutta prima di essere usata. Se manca anche un file solo la versione nuova non prende il posto di quella di prima, e al controllo dopo si riparte dai file già presi.
- **Nemmeno mentre si cambia versione.** Una pagina che si sta aprendo proprio quando la nuova prende il posto della vecchia riceverebbe da lei i pezzi che mancano. La pagina sa di che versione è (`data-version` in `index.html`, il suo primo pezzo): se quando ha finito di caricarsi è già vecchia, si riapre subito, con quello che chiedeva il suo indirizzo.
- La prima volta i file si chiedono al sito. Lo stesso se il browser ha svuotato la copia, e intanto la si rifà.
- Una frase nell'indirizzo (`?add=`, un testo condiviso) non passa dal sito: la pagina arriva dalla copia.

## Come si aggiorna
- All'apertura, tornando nell'app (al massimo una volta al minuto) e ogni ora se resta aperta, il browser guarda se `sw.js` è cambiato: è una richiesta sola. Se è cambiato scarica la versione nuova, **solo i file diversi**; gli altri li prende dalla copia di prima.
- Quando la versione nuova è pronta:
  - **Nessuno la sta usando**: è aperta da meno di 10 secondi e non si è toccato niente, oppure nessuno la tocca da mezz'ora, anche se ci si è appena tornati. Allora si ricarica da sola, sulla stessa scheda. Non con un foglio aperto, un avviso, un focus in corso o qualcosa di scritto nel campo di una lista da spuntare; non se si è aperta Aura da una notifica o da un link, che mostrano quello che si è chiesto.
  - **Altrimenti** compare «C'è una versione nuova di Aura» con «Aggiorna», come prima di questo passo: mai sopra un foglio aperto né sopra un altro avviso, e se passa torna dopo 15 minuti.
- **Mai due volte nello stesso minuto** da sola, qualunque sia il motivo: se qualcosa non torna, resta l'avviso.
- Se si chiude Aura prima, la versione nuova c'è già all'apertura dopo.
- La versione nuova prende il posto della vecchia appena ha tutti i file. Ogni tanto Chromium la lascia in attesa, quando la rete è molto lenta: allora glielo ricorda la pagina.
- Quello che la versione nuova ha portato lo racconta un avviso, una volta ([guida.md](guida.md), «Le novità»).

## Le impronte
- In `APP_FILES` ogni file ha la sua impronta (lo SHA-256 del contenuto). Il browser rifiuta un file che non corrisponde: subito dopo una pubblicazione un nodo della rete può avere ancora quello di prima, e con la copia sul dispositivo resterebbe lì fino alla versione dopo.
- Un file rifiutato si richiede a un indirizzo mai usato. Se non torna neanche così, ma sul sito c'è ancora questa versione, si prende com'è: una rete che ritocca le pagine non deve fermare gli aggiornamenti per sempre.
- **Le scrive un comando**, insieme alla versione, dalla cartella del repository: `node .github/scripts/versione.mjs 90`. La versione va in tre posti, uguale: `sw.js`, `js/update.js` e `index.html`. Senza numero riscrive solo le impronte, dopo un'altra modifica nella stessa Pull Request. La CI rifà il conto (`check_prints()`), e se non torna dice quel comando.
- Un file nuovo si aggiunge ad `APP_FILES` con l'impronta vuota (`''`): la mette il comando.

## Chi lavora all'app
- Su `localhost` e `127.0.0.1` resta «prima la rete», come prima di questo passo: si vedono sempre i file appena scritti.
- Le pagine di `tests/` e di `prove/` usano gli stessi file dell'app, ma anche sul sito li chiedono alla rete.
- Per vedere subito una versione appena pubblicata: si apre Aura, e dopo qualche secondo c'è.

## Misure
Dall'inizio alle attività sullo schermo, dalla seconda apertura in poi: mediana di cinque aperture (tre con la rete ferma), con Chromium e il processore rallentato quattro volte, come quello di un telefono. 31 dicembre 2026.

| Rete | Prima (versione 89) | Adesso (versione 90) |
|---|---|---|
| Senza attesa | 0,9 s | 0,8 s |
| Buona, 40 ms a richiesta | 1,2 s | 0,9 s |
| Lenta, 300 ms | 4,5 s | 0,8 s |
| Una tacca, 1 s | 5,8 s | 0,7 s |
| Ferma: collegata, ma non arriva niente | 9,6 s | 0,8 s |
| Assente | 1,0 s | 1,0 s |

Con una tacca la prima cosa sullo schermo compariva dopo 2,3 secondi, adesso dopo 0,2.

## Codice
- `sw.js`: `APP_FILES` (file e impronte), `fillCopy` (riempie la copia della versione), `download` (un file, con l'impronta), `appFile` (che cosa arriva dalla copia), `fromCopy`, `repair` (rifà la copia sparita); `respond` e `saveCopy` per tutto il resto. Il messaggio `take-over` le dice di prendere il posto della versione di prima.
- `js/update.js`: `VERSION`, `LIMITS` (`check` un minuto, `hourly` un'ora, `remind` 15 minuti, `fresh` 10 secondi, `idle` mezz'ora, `again` un minuto), `shouldCheck`, `isStale`, `canReload`, `canReopen`, `canOffer`.
- `js/app.js`: in cima, «Una versione sola», che deve funzionare anche se il resto della pagina non parte; poi `registerServiceWorker`, `checkAtStart`, `remindWaiting`, `checkForUpdate`, `checkStale`, `isOld`, `whenActivated`, `reopen`, `updateReady`, `updateAlone`, `offerUpdate`.
- `aura-tasks:reopened`, nel `sessionStorage`: quando si è ricaricata da sola l'ultima volta.
- `.github/scripts/versione.mjs`: la versione e le impronte.

## Test
- `tests/sw.test.js`: l'apertura dalla copia, quello che manca, le pagine di prova, l'aggiornamento con i soli file cambiati, un file che non arriva, un'impronta che non torna, le altre versioni tolte, il messaggio `take-over`; su `localhost` prima la rete.
- `tests/update.test.js`: quando la pagina è vecchia, anche a metà tra due versioni, quando ricaricarsi da sola, quando proporlo.
- `.github/scripts/test_ci_checks.py`: il comando, e i controlli della versione e delle impronte.
- L'app vera, con Playwright e un sito finto che cambia versione, rallenta, si ferma, sparisce o pubblica mentre la pagina è a metà (fuori dal repository; i risultati in `docs/decisioni.md`, sezione 4).

## Da verificare sull'iPhone
- Con la modalità aereo, e poi con una tacca sola, Aura si apre subito.
- Dopo una pubblicazione: si apre Aura, non si tocca niente, e dopo qualche secondo c'è la versione nuova (Impostazioni, in fondo).
