# La nota di un'attività (passi 10.1 e 10.3 realizzati, gratuiti; da provare sull'iPhone)

Passi 10.1 e 10.3 di [P-010](../../docs/proposte/P-010.md): ogni attività può avere una **nota**, qualche riga di testo sotto il titolo. Il numero da chiamare, l'indirizzo, il codice della pratica, che cosa portare, un link: quello che non sta nei 120 caratteri del titolo. I link della nota si aprono con un tocco, e la prima riga si legge già sulla card. Sono regole dell'app: funzionano senza internet, senza l'assistente e senza il server.

Con il passo 10.2 «Cerca» trova anche le parole delle note ([cerca.md](cerca.md)); con il 10.3 la nota è davanti mentre si lavora, nel focus a tutto schermo e nel foglio «Passi» («Mentre lavori», più sotto). Con il 10.4 i link e le frasi lunghe ci finiscono da soli, e un'altra app può mandarci un link o un testo ([condividi.md](condividi.md)).

Regole pure in `js/note.js` (`Aura.note`), con i test in `tests/note.test.js`; il campo del foglio, i link e la riga sulla card in `js/ui-note.js` (`Aura.noteUI`), con i test in `tests/ui-note.test.js`. La riga nel focus la decide `Aura.focus.headRow()` e la disegna `js/ui-focus.js`; la nota nel foglio «Passi» è in `js/ui-steps.js` (`createSheet()`). In `index.html` il pulsante `#note-open` e il campo `#note-field` nel foglio dell'attività, `.task__memo` nel modello della card, l'icona `i-note`, `#focus-step-note` nella riga del focus e `#steps-sheet-note` nel foglio «Passi».

## Nel foglio «Nuova attività» e «Modifica attività»
- A destra di «Cosa devi fare?», il pulsante **«Nota»**. Un tocco apre il campo sotto il titolo, «Nota · facoltativa», e ci porta il fuoco; il pulsante, che ha finito, non si vede più. Finché non lo si tocca il foglio è quello di prima, alto uguale.
- Con una nota già scritta il campo è aperto, con la nota dentro. Cancellando tutto il testo il campo resta aperto finché il foglio non si chiude.
- **Il campo** cresce con il testo, da 2 a 8 righe, poi scorre. Invio va a capo e non salva il foglio.
- **Fino a 1000 caratteri.** Dagli ultimi 100 una riga dice quanti ne restano («Ti restano 100 caratteri.»); a 1000 «La nota è piena: al massimo 1000 caratteri.», e quello che si scrive o si incolla in più non entra. Il lettore dello schermo lo sente in tre momenti soli: a 100, a 20 e a nota piena.
- **I link**: sotto il campo un pulsante per ogni indirizzo web della nota, fino a 3, con il nome del sito e una freccia («ilpost.it ↗»). Compaiono mentre si scrive. Le regole sono in «I link».
- **Quello che arriva da solo** (passo 10.4): il link di una frase, una frase troppo lunga per il titolo, un testo condiviso da un'altra app. Il campo si apre con il testo già dentro, sotto quello che c'era; se non ci sta tutto, al posto dei caratteri che restano una riga lo dice finché la nota non si cambia a mano. Le regole sono in [condividi.md](condividi.md).
- Si salva con il resto («Aggiungi attività» o «Salva modifiche»). L'avviso «Modifiche salvate» ha «Annulla», che rimette anche la nota di prima, se intanto non è cambiata (per esempio da un altro dispositivo).
- **Il foglio manda la nota solo se è cambiata.** Se è ancora quella dell'apertura, l'attività tiene la sua: una nota arrivata intanto da un altro dispositivo non viene coperta salvando, per esempio, solo il titolo.
- **Un'attività completata**: la nota si legge e i suoi link si aprono, ma non si cambia (il campo è in sola lettura, senza «facoltativa»); senza nota non c'è nemmeno il pulsante. È la regola dei passi: una nota aggiunta a una volta completata di una ripetizione passerebbe alla volta da fare con il recupero (vedi «Ripetizioni»).
- **Solo il foglio cambia la nota.** Le modifiche dell'assistente, di «Organizza», dell'Agenda e i loro «Annulla» la lasciano com'è: la nota non è tra i campi modificabili di tutti (`EDITABLE_FIELDS`), e `updateTask()` la cambia solo quando riceve `note`.
- **Troppo grande per l'account.** Con l'accesso fatto, se la nota porta l'attività oltre i 4 KB di un record del server, sotto il campo compare: «Così questa attività è troppo grande per l'account: resta solo su questo dispositivo finché non accorci la nota.» Segue anche gli altri campi del foglio: sparisce da sola accorciando la nota o il titolo, o togliendo un passo. Senza accesso non c'è niente da dire. Vedi «Dati», «Peso».

## I link
- Diventa un pulsante ogni indirizzo che comincia con `http://`, `https://` o `www.` (che si apre con `https://`), fino a 3 diversi. Tutto il resto è testo: altri tipi di indirizzo (`mailto:`, `tel:`, `javascript:`), un sito scritto senza `www.` («ilpost.it»), un nome senza punti (a meno che non sia scritto per intero, con la barra dopo: «http://intranet/»).
- **Dove finisce**: allo spazio, all'a capo o alle virgolette. La punteggiatura della frase resta fuori («…ricetta?id=7.» apre `…ricetta?id=7`), e così una parentesi chiusa che non è aperta nell'indirizzo; una virgola o un punto e virgola separano due indirizzi attaccati.
- **Il nome** è il sito senza `www.`; se due link sono dello stesso sito, anche il resto dell'indirizzo («ilpost.it/2026/12/24/presentazioni»). Un nome lungo finisce con i puntini.
- **Un indirizzo con un nome o una password prima del sito** resta testo: la parte che si legge per prima non dice dove porta davvero.
- Si apre in un'altra scheda, con `rel="noopener noreferrer"`: il sito non sa da dove si arriva e non può toccare la pagina di Aura. Aura non visita il link, non ne chiede il titolo né l'icona.

## Sulla card
- Tra il titolo e la riga dei dati, la prima riga della nota, in piccolo e con la sua icona, su una riga sola con i puntini. Per il lettore dello schermo: «Nota: …». Senza nota la riga non c'è, e la card è quella di prima.
- È la stessa in Focus, nell'Agenda, tra le completate e in «La tua giornata» sul computer. Nella settimana su sette colonne, dove una card è stretta e non mostra nemmeno i passi, non c'è.
- Un tocco apre «Modifica attività», come sul resto della card.

## Mentre lavori (passo 10.3)
- **Nel focus a tutto schermo**, nella riga di vetro sotto il titolo e la durata, quella dei passi ([passi.md](passi.md)):
  - un'attività con la sola nota: l'icona e «Nota · Portare il preventivo firmato», cioè la sua prima riga;
  - con dei passi e una nota: la riga del passo com'è, con l'icona della nota prima di «Passo 2 di 5» (e di «Tutti i passi fatti»). Per il lettore dello schermo la riga finisce con «con una nota»;
  - un tocco sul testo apre il foglio «Passi», che dal focus si apre anche per la sola nota.
- **Stessa altezza e stesso anello della riga del passo**: la schermata resta ferma dove lo resta con quella. Un indirizzo lungo all'inizio della nota si spezza al bordo: se ne legge l'inizio anche quando la riga è una sola.
- **In cima al foglio «Passi»**, anche aperto da «2/5» sulla card: sotto il titolo, in un riquadro, la nota da leggere con i pulsanti dei link, poi «2 fatti su 5» e i passi. Si cambia in «Modifica attività», che «Modifica passi», in fondo, apre; dal focus il foglio si legge e si spunta, e basta.
- **Una nota lunga** nel foglio: se con i passi non ci sta tutta, si ferma alla quinta riga, con «Mostra tutta la nota» («Mostra meno» la richiude), così i passi restano in vista. Se accorciandola si guadagnano meno dei 44 px del pulsante, resta intera. Riaprendo il foglio è di nuovo corta. Senza passi si vede sempre tutta, e se è più alta del foglio si scorre.
- **Segue i dati**: una nota cambiata in un'altra scheda del browser o su un altro dispositivo cambia subito, nel focus e nel foglio. Il foglio si chiude quando non resta niente da mostrare, né passi né nota, o se l'attività viene completata o eliminata.
- **Aprire un link non ferma il focus**: il tempo viene dall'orologio, come con la musica.

## Dati
- Un campo facoltativo, `note`: un testo fino a 1000 caratteri, con gli a capo. C'è solo nelle attività che hanno avuto una nota; le altre restano uguali e la versione dei dati resta la 9. Cancellando la nota il campo resta, vuoto (`""`): è il segno che è stata tolta a mano, e il recupero non la rimette.
- **La pulizia** (`Aura.note.clean()`, dal foglio e da `sanitizeTask()`): gli a capo diventano tutti uguali; un Tab diventa uno spazio e gli altri caratteri di controllo spariscono; via gli spazi in fondo alle righe e le righe vuote all'inizio e alla fine; due o più righe vuote di seguito diventano una; oltre i 1000 caratteri si taglia, senza lasciare un'emoji a metà. Un campo `note` che non è un testo sparisce.
- **Peso**: con 20 passi da 80 caratteri e una nota di 1000, un'attività scritta in italiano sta sotto i 4 KB di un record del server (prova in `tests/note.test.js`). Una nota in un alfabeto che pesa di più (tre byte a carattere, come il giapponese), insieme a tanti passi, può superarli. Vale la regola di sempre per i record troppo grandi: l'attività resta intera su questo dispositivo, non si taglia niente, e si sincronizza di nuovo quando torna sotto ([sincronizzazione.md](sincronizzazione.md)). `Aura.sync.fits(task)` dice se ci sta, lasciando 40 byte liberi (`LIMITS.spare`): completandola, o quando torna, un'attività cresce di qualche byte, e se no smetterebbe di sincronizzarsi proprio allora.
- Il backup la contiene già, perché è nell'attività; leggendo un backup vale la stessa pulizia, e il recupero qui sotto.
- Le versioni dell'app di prima tengono il campo com'è e lo rimandano uguale, ma non lo mostrano.

## Ripetizioni
- **La volta dopo** ha la stessa nota (`nextOccurrence()`); **«Salta questa volta»** la lascia com'è.
- **La volta dopo creata da una versione di prima**, che non conosce la nota, nasce senza il campo. Quando la versione nuova legge i dati (`storage.fromData()`, quindi anche dopo una sincronizzazione o un backup), `Aura.note.recover()` le ridà la nota della volta da cui è nata, con la stessa regola dei passi ([passi.md](passi.md), «Ripetizioni»), che ora sta in un posto solo, `Aura.repeat.inheritField()`. Una nota vuota ferma il recupero. Nota e passi si recuperano ognuno per conto suo.

## Sincronizzazione
Le regole sono in [sincronizzazione.md](sincronizzazione.md), sezione «Conflitti». In breve: la nota si unisce intera, come il titolo. Se l'ha cambiata un dispositivo solo vale la sua; se l'hanno cambiata tutti e due, vale quella di chi sincronizza per ultimo. Senza una base (il primo accesso, o la stessa volta dopo nata qui e altrove) vale quella dell'account, ma se l'attività dell'account non ha il campo `note` resta la nota di qui.

## Privacy
- Senza account la nota resta sul dispositivo. Con l'accesso fatto va al server con la sua attività, come il titolo e i passi, e lì non è cifrata.
- **Promemoria e assistente non la mandano mai**: al server dei promemoria vanno solo titolo e ora; all'IA titolo, giorno, ora, durata ed energia (`Aura.assistant`), e per «Dividi in passi» titolo, durata ed energia.
- **Quattro testi lo dicono**: «Sul telefono» nel foglio «Privacy» (è testo semplice: non scriverci password o codici segreti), la nota dell'account, quella del backup e quella dell'assistente (`data-privacy="account"`, `"backup"`, `"assistant"`, ripetute nel foglio «Privacy»). La CI controlla che continuino a nominare le note (`check_privacy_notes()` in `.github/scripts/run-frontend-tests.py`).

## Che cosa non cambia
- Le attività senza nota: stessi dati, stessa card, stesso focus, stesso foglio «Passi», identici pixel per pixel (salvo il titolo lungo di un passo, che sugli schermi bassi ora arriva fino al bordo: [passi.md](passi.md)). Il loro foglio di modifica ha in più il pulsante «Nota».
- La nota non dà punti e non conta per stelle, serie e sfide. Cambiarla non tocca il registro.
- «Cosa faccio adesso?», «Organizza» e l'assistente non la vedono e non la scrivono. Le frasi di Siri e di Claude, il link `?add=` e «Condividi» possono riempirla nel foglio di un'attività nuova (passo 10.4), ma non leggono né cambiano quelle che ci sono.

## Accessibilità e movimento
- Il pulsante si chiama «Aggiungi una Nota» per il lettore dello schermo. Con Tab viene dopo il titolo, prima del campo che apre, anche se si vede sopra, a destra; la sua area di tocco è di almeno 44 × 44 px.
- Il campo ha la sua etichetta e, come descrizione, i caratteri che restano e l'avviso «troppo grande» (`aria-describedby`); tutti e due sono anche letti quando compaiono (`aria-live="polite"`).
- I link stanno in un elenco che si chiama «Link della nota», alti 44 px, ognuno con il nome «Apri ilpost.it in un'altra scheda». Finché i link sono gli stessi restano gli stessi pulsanti: scrivendo intorno, il fuoco e il tocco non si perdono.
- Nel foglio «Passi» la nota è una regione che si chiama «Nota». «Mostra tutta la nota» dice se è aperta (`aria-expanded`) e tiene il fuoco; anche corta, il lettore dello schermo la legge tutta.
- Una nota senza passi più alta del foglio si scorre anche con la tastiera: il corpo del foglio si raggiunge con Tab (`role="region"`), come «Privacy». Se ci sta tutta, Tab non ci si ferma.
- Nessuna animazione nuova: nel focus la nota che cambia entra come il passo che cambia (`Aura.motion.slideIn`); l'icona che compare da sola non muove il testo.

## Codice
- `js/note.js`: `LIMITS` (`max` 1000, `near` 100, `links` 3, `preview` 160), `clean`, `of`, `hasField`, `withNote` (con `null` il campo sparisce, per «Annulla»), `firstLine` (la riga della card), `leftText` e `leftSpoken` (i caratteri che restano, a vista e per il lettore dello schermo), `links` (`[{ href, name }]`), `recover`; dal 10.4 anche `cut`, `tidy`, `addresses` e `distinct`, che usa `js/phrase.js`. Niente DOM, niente localStorage.
- `js/ui-note.js`: `fillLine(el, task)` riempie `.task__memo` della card o la toglie; `fillLinks(list, note)` i pulsanti dei link; `createField(els)` restituisce `{ load(note, { locked }), read(), write(text, left), text(), left(), fit(), check() }` (`write`, `text` e `left` sono del 10.4); `TOO_BIG` è il testo dell'avviso. L'altezza la segue il CSS (`field-sizing: content`: Safari e iOS dalla 26.2, Chrome ed Edge dalla 123, Firefox dalla 152); dove non c'è la calcola `fit()`.
- `js/focus.js`: `headRow(task)` dice che cosa c'è nella riga del focus, `{ kind, label, text, step, note }` con `kind` `'step'`, `'done'` o `'note'`, oppure `null`; `js/ui-focus.js` la disegna (`renderStep()`).
- `js/ui-steps.js`: `createSheet()` mostra la nota sopra i passi e apre il foglio anche per la sola nota; `fit()` misura se ci sta, all'apertura, a ogni modifica dei dati, dopo un ridimensionamento della finestra e quando cambia la grandezza del testo.
- `js/repeat.js`: `inheritField(tasks, field, give)`, il recupero di un campo che una versione di prima non conosce, usato dai passi e dalla nota.
- `js/tasks.js`: `validateInput()` prende `note` solo se il foglio la manda; `createTask()` la salva; `updateTask()` la cambia solo con `value.note` (un testo, o `null` per togliere il campo), e cambiare solo la nota è una modifica; `nextOccurrence()` la copia.
- `js/storage.js`: `sanitizeTask()` la ripulisce; `fromData()` chiama `recover()`.
- `js/sync.js`: `fits(task)`; `adopt()` tiene la nota di qui se l'account non ha il campo.
- `js/app.js`: il campo nel foglio (`noteField`), la riga sulla card, «Annulla» di «Modifiche salvate», `tooBigForAccount()`.
- `css/style.css`: `.task__memo`, `.field--title`, `.note-open`, `.note-input`, `.note-big`, `.note-links`, `.note-link`; per il 10.3 `.focus__step-note`, `.focus__step--note`, `.steps-note` (`__text`, con `.is-short`, e `__more`).

## Test
- `tests/note.test.js`: la pulizia (a capo, controlli, righe vuote, 1000 caratteri, un'emoji a cavallo del limite, un testo lunghissimo di spazi); il campo assente, vuoto e scritto; la prima riga; i caratteri che restano; i link (che cosa lo è e che cosa no, la punteggiatura, le parentesi, al massimo 3, due dello stesso sito); il foglio, la modifica (le altre modifiche la lasciano com'è), la volta dopo e «Salta questa volta»; il recupero, risalendo la serie, fermato dal campo vuoto, con e senza passi; `fromData()` e il backup, anche uno fatto da una versione di prima; l'assistente e i promemoria che non la mandano; `sync.merge()` (anche 300 casi a caso con il seme fisso) e `sync.adopt()`; il peso, in italiano, con le emoji e con gli ideogrammi, e quello di un'attività che ci sta per un pelo, quando si completa e quando torna; con il server finto di `tests/sync.test.js`, la volta dopo creata da una versione di prima che la riprende e la rimanda.
- `tests/ui-note.test.js`: la riga sulla card (sempre testo, mai HTML); i link (attributi, gli stessi pulsanti finché non cambiano); il pulsante che apre il campo e ci porta il fuoco; la nota mandata solo se è cambiata; un'attività completata; i caratteri che restano, a vista e in tre momenti; l'avviso «troppo grande»; l'altezza dove il CSS non basta.
- `tests/focus.test.js`: la riga del focus nei suoi casi (niente, nota, passo, passo con la nota, tutti i passi fatti), con il campo vuoto e con una nota di soli spazi.
- `tests/ui-steps.test.js`: la nota nel foglio «Passi», intera e sempre come testo, con i link; una spunta che non la riscrive; la nota cambiata, cancellata o rimasta sola mentre il foglio è aperto; il foglio della sola nota; quando si accorcia, «Mostra tutta la nota» e «Mostra meno»; la nota senza passi che si scorre con la tastiera.
- `server/test/sync-devices.test.mjs`, con il server vero: la nota tra due dispositivi, la volta dopo nata senza il campo, l'attività oltre i 4 KB che resta intera qui e torna a sincronizzarsi quando si accorcia; nella prova della convergenza le modifiche a caso cambiano anche le note, e in metà delle prove un dispositivo completa come una versione di prima.
- L'app vera, con Playwright (fuori dal repository, risultati nel riassunto della PR).

## Da verificare sull'iPhone
- In «Nuova attività», «Nota» apre il campo con la tastiera pronta; Invio va a capo; il campo cresce senza finire sotto la tastiera.
- Un link incollato nella nota diventa un pulsante, e si apre in Safari; tornando in Aura il foglio è ancora lì.
- La card con la prima riga della nota, in Focus e in Agenda.
- Una ripetizione con la nota: completata, la volta dopo ha la stessa nota; nella completata la nota si legge e non si cambia.
- Con l'account: una nota scritta sull'iPhone arriva sul computer, e il contrario.
- (10.3) Nel focus di un'attività con la sola nota, «Nota» con la prima riga: un tocco la apre intera, un suo link si apre in Safari, e tornando in Aura il tempo è andato avanti. In Safari, con le sue barre, la schermata resta ferma.
- (10.3) Un'attività con dei passi e una nota: nel focus l'icona della nota accanto a «Passo 2 di 5»; il foglio «Passi», da lì e da «2/5», con la nota in cima. Con una nota lunga, «Mostra tutta la nota».
