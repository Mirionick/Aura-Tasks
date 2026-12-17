# I passi di un'attività (passi 9.1 e 9.2 realizzati, gratuiti; da provare sull'iPhone)

Passi 9.1 e 9.2 di [P-009](../../docs/proposte/P-009.md): ogni attività può avere dei **passi**, una lista breve da spuntare. «Preparare la presentazione» diventa «Scrivere la scaletta», «Fare le slide», «Provarla a voce», e la card dice a che punto sei («2/5»). Un tocco su «2/5» apre il foglio «Passi», dove si spuntano; nel focus a tutto schermo c'è il passo da fare, con il suo cerchio; dopo l'ultimo, l'avviso offre «Completa» (9.2). Sono regole dell'app: funzionano senza internet, senza l'assistente e senza il server. Dopo viene «Dividi in passi» con l'assistente: il server è pronto (9.3, da pubblicare: vedi [assistente.md](assistente.md), «Server»), l'app arriva con il 9.4.

Regole pure in `js/steps.js` (`Aura.steps`), con i test in `tests/steps.test.js`; il gruppo «Passi» del foglio, il numero sulla card e il foglio «Passi» in `js/ui-steps.js` (`Aura.stepsUI`), con i test in `tests/ui-steps.test.js`; il passo nel focus in `js/ui-focus.js`. In `index.html` il gruppo `#steps-field`, il modello di riga `#step-row-template`, `.meta--steps` nel modello della card, l'icona `i-steps`, il foglio `#steps-sheet` con il modello di riga `#steps-check-template` e, nel focus, la riga `#focus-step`.

## Nel foglio «Nuova attività» e «Modifica attività»
- In fondo ai campi, dopo «Si ripete», il gruppo **«Passi · facoltativi»**. Senza passi è una riga sola: «Aggiungi un passo».
- Ogni passo è una riga con il suo campo di testo (fino a 80 caratteri; «Es. Scrivere la scaletta») e «Togli» (×, 44 × 44 px). In «Modifica attività» la riga ha anche la sua spunta, a sinistra.
- Per il lettore dello schermo ogni campo ha il suo nome («Passo 2»), «Togli» dice quale passo toglie («Togli il passo 2») e così la spunta («Passo 2 fatto»). I nomi seguono la posizione: togliendo un passo, quelli dopo cambiano numero.
- **«Aggiungi un passo»** aggiunge una riga vuota in fondo e ci porta il fuoco.
- **Invio** in un passo scritto aggiunge una riga subito dopo e ci porta il fuoco, senza salvare il foglio; in un passo vuoto non fa niente. Sulla tastiera del telefono il tasto dice «Avanti» (`enterkeyhint="next"`).
- **Backspace** in un passo vuoto lo toglie e porta il fuoco alla fine del passo prima (se non c'è, al passo dopo o ad «Aggiungi un passo»). «Togli» porta il fuoco al passo dopo, o a quello prima, o ad «Aggiungi un passo». Mentre la tastiera compone una parola (accenti, giapponese, cinese) Invio e Backspace sono suoi.
- **Al decimo passo** «Aggiungi un passo» si spegne (`aria-disabled`: resta raggiungibile con il Tab, ma non aggiunge) e compare la nota «Al massimo 10 passi.», letta dal lettore dello schermo. Anche Invio non aggiunge più righe. Un'attività arrivata con più di 10 passi (l'unione di due dispositivi ne tiene fino a 20, vedi «Sincronizzazione») li mostra tutti; per aggiungerne bisogna toglierne.
- Si salva con il resto («Aggiungi attività» o «Salva modifiche»). I passi vuoti non si salvano; un passo nuovo prende il suo id.
- L'avviso «Modifiche salvate» ha «Annulla», come prima, che rimette anche i passi di prima, se intanto non sono cambiati (per esempio da un altro dispositivo): una spunta data dopo resta.
- **Un'attività completata** non ha il gruppo, come non ha «Si ripete»: tiene i passi che ha, e la card li mostra. I passi si scrivono e si spuntano nelle attività da fare. Così una volta completata di una ripetizione non riceve passi nuovi che poi passerebbero alla volta da fare con il recupero (vedi «Ripetizioni»; P-009 v3).
- **Solo il foglio cambia i passi.** Le modifiche dell'assistente, di «Organizza», dell'Agenda (anche trascinando la card sul computer) e i loro «Annulla» li lasciano come sono: i passi non sono tra i campi modificabili di tutti (`EDITABLE_FIELDS`), e `updateTask()` li cambia solo quando riceve `steps`.

## Sulla card
- Nella riga sotto il titolo, dopo durata ed energia, un'icona a lista e «2/5», solo per le attività con dei passi. Con tutti i passi fatti il numero prende il colore della spunta (`.meta--steps-done`), e il bordo anche.
- **Un'attività da fare**: «2/5» è un pulsante (passo 9.2) dal bordo sottile e tondo, con l'area di tocco di 44 × 44 px. Un tocco apre il foglio «Passi», non «Modifica attività»: il pulsante sta sopra il tocco della card, come «Metti a…» nell'Agenda. Uno scorrimento della card (scorrere per completare o eliminare) o, sul computer, un trascinamento la muovono come prima. Per il lettore dello schermo: «Passi, 2 fatti su 5: Preparare la presentazione», e apre un foglio (`aria-haspopup="dialog"`).
- **Un'attività completata**: «2/5» dice solo come sono finiti i passi, senza pulsante. Per il lettore dello schermo: «Passi: 2 fatti su 5» («1 fatto su 5»).
- È la stessa card in Focus, nell'Agenda e sul computer.

## Il foglio «Passi» (passo 9.2)
- Un foglio piccolo, con il titolo dell'attività, «2 fatti su 5» e i passi in ordine, ognuno con la sua spunta. Sul computer è una finestra al centro, come gli altri fogli piccoli.
- **Un tocco spunta o toglie la spunta, e si salva subito**, senza avviso: tutta la riga è la spunta, alta almeno 44 px. Una spunta data per sbaglio si toglie con un altro tocco (decisione 5 di P-009: nessun «Annulla»). I passi fatti sono barrati.
- **Con l'ultimo passo fatto** compare l'avviso «Tutti i passi fatti» con **«Completa»**, dentro il foglio (fuori non si vedrebbe). «Completa» chiude il foglio e completa l'attività come la sua spunta: punti, festa, «Annulla». Niente si completa da solo; togliendo una spunta l'avviso sparisce, anche se la si toglie in un'altra scheda o su un altro dispositivo, e così se l'attività viene completata o eliminata altrove. Se la spunta non si salva (memoria del browser piena o disattivata), nel foglio resta l'avviso dell'errore, senza «Completa». Con il focus di quell'attività in corso, «Completa» completa come il «Completa» del focus: l'avviso dice anche i minuti di focus, e «Annulla» li toglie insieme al completamento (P-009 v4).
- **«Modifica passi»**, in fondo, apre «Modifica attività» sul gruppo «Passi», con il fuoco sul suo nome.
- Il foglio segue i dati: un passo spuntato su un altro dispositivo, o in un'altra scheda del browser, si vede subito. Se l'attività viene completata o eliminata, o resta senza passi, il foglio si chiude. Le righe restano le stesse da un disegno all'altro, così il fuoco della tastiera non si perde.
- Si apre solo per un'attività da fare con dei passi.
- **Sul computer**: Tab va da «Chiudi» alle spunte e a «Modifica passi»; Spazio spunta il passo che ha il fuoco, e il fuoco resta lì. Esc chiude. Chiudendo, il fuoco torna sul «2/5» della card.

## Nel focus a tutto schermo (passo 9.2)
- Solo per un'attività con dei passi: sotto il titolo e la durata, in una riga di vetro, il primo passo da fare, «Passo 2 di 5 · Fare le slide», con un cerchio da spuntare (44 × 44 px; per il lettore dello schermo «Segna fatto: Fare le slide»).
- **Il cerchio** segna fatto il passo, e compare quello dopo, con una breve dissolvenza. Dopo l'ultimo la riga dice «Tutti i passi fatti», senza cerchio, e l'avviso con «Completa» compare dentro il focus: completa come il «Completa» del focus. Il fuoco della tastiera, se era sul cerchio, passa al testo.
- **Il testo** apre il foglio «Passi», senza «Modifica passi»: lì si vedono tutti i passi e si toglie una spunta data per sbaglio (P-009 v4). Chiudendolo si torna al focus, che intanto continua a contare.
- **La schermata resta ferma** come prima (passo 0b di P-002), da 320 × 568 a 1366 × 768 px, anche con il testo grande dove lo era già: la riga ha un'altezza sola, perché sugli schermi alti fino a 760 px il passo sta su una riga, con i puntini, e altrimenti su due al massimo. Sugli schermi alti fino a 700 px, solo con la riga del passo (`.has-step`), l'anello è un po' più piccolo (30vh invece di 34vh) e il tempo con lui, sempre un quarto del suo lato: «1:30:00» non esce dal cerchio. In orizzontale si scorre, come prima.
- Senza passi il focus è quello di prima, identico pixel per pixel.

## Dati
- Un campo facoltativo, `steps`: un elenco di `{ id, title, done }`. C'è solo nelle attività che hanno avuto dei passi; le altre restano uguali e la versione dei dati resta la 9. Togliendo tutti i passi il campo resta, vuoto (`[]`): è il segno che i passi sono stati tolti a mano, e il recupero non li rimette.
- `title`: da 1 a 80 caratteri, con gli spazi ripuliti come nel titolo dell'attività; tagliando a 80 non resta a metà un'emoji, né uno spazio in fondo. `done`: vero o falso. `id`: 8 lettere o cifre, diverso dagli altri passi della stessa attività.
- **Quanti**: al massimo 10 nel foglio; i dati ne tengono 20.
- **La pulizia** (`Aura.steps.sanitize()`, da `sanitizeTask()`): un passo senza titolo sparisce, un titolo troppo lungo si accorcia, i campi in più spariscono, oltre il ventesimo i passi spariscono. Un id non valido o doppio se ne prende uno ricavato dal passo stesso (la sua posizione, l'id e il titolo, con `Aura.utils.fingerprint`): ogni lettura degli stessi dati dà lo stesso id, così la sincronizzazione non vede una modifica che non c'è. Un campo `steps` che non è un elenco sparisce.
- Una riga nuova del foglio prende un id a caso (`newId()`, da `crypto.getRandomValues`; i byte da 248 in su si scartano, così ogni lettera o cifra ha la stessa probabilità).
- **Peso**: con 20 passi da 80 caratteri un'attività scritta in italiano sta sotto i 4 KB di un record del server (prova in `tests/steps.test.js`). Oltre, vale la regola di sempre per i record troppo grandi: restano sul dispositivo finché non tornano sotto ([sincronizzazione.md](sincronizzazione.md)).
- Il backup li contiene già, perché sono nell'attività; leggendo un backup vale la stessa pulizia, e il recupero qui sotto.
- Le versioni dell'app di prima tengono il campo com'è (`sanitizeTask()` tiene i campi che non conosce) e lo rimandano uguale, ma non lo mostrano.

## Ripetizioni
- **La volta dopo** ha gli stessi passi, con gli stessi id, tutti da fare (`nextOccurrence()`): è il caso delle abitudini («Pulizie: cucina, bagno, camera»). Due dispositivi che completano la stessa volta senza internet creano così la stessa volta dopo, con gli stessi passi. Un campo vuoto resta vuoto; senza il campo, la volta dopo nasce senza.
- **«Salta questa volta»** fa ripartire i passi da capo, tutti da fare. Il suo «Annulla» rimette giorno e passi di prima, se i passi sono ancora quelli ripartiti.
- Completare l'attività non spunta i passi, e togliere la spunta non li tocca.
- **La volta dopo creata da una versione di prima.** Quella versione non conosce i passi: completando una volta con dei passi, la volta dopo nasce senza il campo `steps`. Quando la versione nuova legge i dati (`storage.fromData()`, quindi anche dopo una sincronizzazione o un backup), `Aura.steps.recover()` le ridà i passi della volta da cui è nata, tutti da fare, con gli stessi id. La riconosce così: è da fare, ha la serie e non ha il campo; la volta da cui è nata è completata, della stessa serie, con `completedAt` uguale al suo `createdAt` (`toggleDone()` usa lo stesso istante per tutte e due). Se anche quella è senza il campo, si risale la serie, finché se ne trova una che lo ha. Non succede quando:
  - la volta trovata ha il campo vuoto (i passi tolti a mano);
  - la volta completata non c'è più (per esempio dopo «Svuota» in «Completate»);
  - la volta dopo ha già il campo.
- Il recupero cambia l'attività qui, e con l'account la modifica parte come le altre: la volta dopo arriva con i passi anche sugli altri dispositivi.

## Sincronizzazione
Le regole sono in [sincronizzazione.md](sincronizzazione.md), sezione «Conflitti» e «Primo accesso, uscire e rientrare». In breve:
- Se solo un dispositivo ha cambiato i passi, valgono i suoi, come per ogni campo.
- Se li hanno cambiati tutti e due rispetto alla base, si uniscono **passo per passo** (`Aura.steps.merge()`): titolo e spunta di un passo che c'è dappertutto si uniscono ognuno come un campo; un passo nuovo, di qui o dell'altro, resta; un passo tolto da una parte sparisce, anche se l'altra l'aveva cambiato; l'ordine è quello della base, poi i nuovi di qui, poi i nuovi dell'altro; restano i primi 20.
- **Senza base** (la volta dopo di una ripetizione nata qui e altrove senza internet, o il primo accesso): valgono i passi dell'account, ma un passo spuntato qui e da fare lì resta spuntato (`Aura.steps.adopt()`). Se l'attività dell'account non ha il campo `steps`, restano i passi di qui: un campo che manca non dice niente, mentre i passi tolti a mano lasciano il campo vuoto (P-009 v3).

## Che cosa non cambia
- Le attività senza passi: stessi dati, stessa card, stesso focus. Il loro foglio ha in più, in fondo, la riga «Aggiungi un passo».
- Spuntare un passo non dà punti e non tocca il registro; con l'account la modifica va agli altri dispositivi come le altre.
- I passi non danno punti e non cambiano quelli dell'attività; non contano per stelle, serie e sfide.
- Promemoria, Siri, Claude, il link `?add=`, la frase di «Nuova attività», «Cosa faccio adesso?», «Organizza» e l'assistente non li vedono e non li cambiano.

## Accessibilità e movimento
- Le righe stanno in un `<fieldset>` con la sua `<legend>`, in un elenco ordinato. Campi, spunte e «Togli» hanno i nomi detti sopra; «Togli» e le spunte hanno l'area di tocco di 44 × 44 px, come «Aggiungi un passo» (alto 44 px).
- «Aggiungi un passo» spento resta nell'ordine del Tab, con `aria-disabled` e la nota letta dal lettore dello schermo (`aria-live="polite"`).
- Il fuoco non si perde mai: dopo «Togli» e Backspace va su un passo vicino o su «Aggiungi un passo».
- Il foglio «Passi» (passo 9.2) ha il titolo dell'attività come nome (`aria-labelledby`) e «2 fatti su 5» come descrizione (`aria-describedby`); si apre con il fuoco sul titolo. Ogni spunta è un `<input type="checkbox">` nella sua `<label>`, con il titolo del passo come nome.
- Nel focus il cerchio è un pulsante con il nome «Segna fatto: …»; il testo è un pulsante che apre un foglio (`aria-haspopup="dialog"`).
- Una sola animazione nuova: il passo dopo, nel focus, entra con una dissolvenza e uno spostamento di 8 px (`Aura.motion.slideIn`, solo `transform` e `opacity`); niente, con «Riduci movimento».

## Codice
- `js/steps.js`: `LIMITS` (`titleMax` 80, `sheetMax` 10, `dataMax` 20), `cleanTitle`, `newId`, `sanitize`, `fromSheet` (le righe del foglio), `of`, `hasField`, `withSteps` (con `null` il campo sparisce, per «Annulla»), `same`, `progress`, `reset`, `check` (una spunta: la stessa attività se è completata, se il passo non c'è o se è già così), `next` (il primo passo da fare, con posizione e totale), `merge`, `adopt`, `recover`. Niente DOM, niente localStorage.
- `js/ui-steps.js`: `progressText(progress)` («2 fatti su 5»); `fillChip(el, progress, title)` riempie `.meta--steps` della card e, con il titolo di un'attività da fare, la rende un pulsante (`data-action="steps"`; restituisce l'elemento sulla card); `createEditor({ list, add, note, template })` restituisce `{ load(steps, { checks }), read(), count() }`, con Invio, Backspace, «Togli» e il limite di 10; `createSheet(ctx)` restituisce `{ open(id, { from }), sync(), close() }` per il foglio «Passi» (`from`: `'card'` o `'focus'`).
- `js/ui-focus.js`: `renderStep()` disegna la riga del passo e mette `.has-step` sul focus; `checkCurrentStep()` è il cerchio. Da `app.js` riceve `ctx.checkStep` e `ctx.openSteps`; restituisce anche `complete()`, il suo «Completa».
- `js/tasks.js`: `validateInput()` prende `steps` solo se il foglio li manda (`fromSheet`); `createTask()` li salva; `updateTask()` li cambia solo con `value.steps` (un elenco, o `null` per togliere il campo), e cambiare solo i passi è una modifica; `nextOccurrence()` e `skipOccurrence()` li fanno ripartire da fare.
- `js/storage.js`: `sanitizeTask()` li ripulisce; `fromData()` chiama `recover()`.
- `js/sync.js`: `mergeTask()` li unisce passo per passo quando sono cambiati da tutte e due le parti; `adopt()` tiene le spunte di qui e, se l'account non ha il campo, i passi di qui.
- `js/app.js`: il gruppo nel foglio (nascosto per un'attività completata), il numero sulla card, gli «Annulla» di «Modifiche salvate» e di «Salta questa volta». Per il passo 9.2: `checkStep(id, stepId, done, host)` salva la spunta (non durante l'animazione della card) e mostra «Tutti i passi fatti»; `completeFromSteps(id)` è il suo «Completa»; `focusCard(id)` riporta il fuoco sul «2/5»; `openEditSheet(id, { part: 'steps' })` apre la modifica sul gruppo «Passi»; a ogni modifica dei dati, anche da un altro dispositivo o da un'altra scheda, `syncSteps()` aggiorna il foglio e toglie «Tutti i passi fatti» quando non è più vero.
- `css/style.css`: `.step-rows`, `.step-row` (`__check`, `__input`, `__remove`), `.steps-add`, `.meta--steps-done`; per il passo 9.2 `.steps-chip`, `.steps-sheet`, `.steps-check`, `.focus__step` e le regole di `.has-step` sugli schermi bassi.

## Test
- `tests/steps.test.js`: il titolo ripulito e tagliato (anche un'emoji a cavallo dell'ottantesimo carattere); la pulizia (campi in più, titoli vuoti, più di 20, id doppi o non validi con lo stesso id a ogni lettura); le righe del foglio, e gli id nuovi con dei byte finti (quelli da 248 in su scartati); `withSteps`, `same`, `progress`, `reset`; l'unione in ogni caso della regola, anche con dieci passi nuovi per parte e il limite di 20, e 400 casi a caso con il seme fisso, anche dentro l'unione di un'attività; l'unione senza base; il recupero (da una volta, risalendo la serie, fermato dal campo vuoto, i casi in cui non succede, nessun giro infinito); `fromData()`; il backup, anche uno fatto da una versione di prima; il foglio, la modifica (le altre modifiche lasciano i passi come sono), la volta dopo e «Salta questa volta»; `sync.merge()` e `sync.adopt()`; il peso sotto i 4 KB; con il server finto di `tests/sync.test.js`, la volta dopo mandata da una versione di prima che riprende i passi e li rimanda, e la stessa volta completata qui e su una versione di prima senza internet che tiene i passi.
- `tests/steps.test.js` (passo 9.2): `check` (spuntare, togliere, la stessa attività se è già così, se il passo non c'è, se è completata o senza passi) e `next` (il primo da fare, anche prima di uno fatto; nessuno con tutti fatti o senza passi).
- `tests/ui-steps.test.js`: il numero sulla card e il lettore dello schermo; righe e nomi; `read()`; «Aggiungi un passo»; Invio (anche mentre la tastiera compone); Backspace; «Togli»; il limite di 10 (anche con 14 passi arrivati dai dati). Per il passo 9.2: «2/5» pulsante solo da fare, con il suo nome; il foglio «Passi» (titolo, conto, righe, quando non si apre, «Modifica passi» solo dalla card); la spunta che si salva subito con il fuoco che resta, e quella rifiutata che torna com'era; il foglio che segue i dati e si chiude; «Modifica passi», il fuoco che torna sulla card, un foglio riaperto prima dell'evento della chiusura. L'evento `close` del foglio si manda a mano, perché con il tempo virtuale della CI non arriva.
- L'app vera, con Playwright (fuori dal repository, risultati nel riassunto della PR): la spunta dalla card e dal focus, «Completa» con i punti, l'avviso che sparisce quando un passo si toglie o l'attività si completa in un'altra scheda o su un altro dispositivo (due dispositivi e il server vero), il fuoco con la tastiera sul computer, il focus fermo su 24 schermi contro `main`, l'app senza passi identica a `main` pixel per pixel.
- `server/test/sync-devices.test.mjs` carica anche `steps.js` (lo usano `tasks.js`, `storage.js` e `sync.js`), e nella prova della convergenza le modifiche a caso cambiano anche i passi.

## Da verificare sull'iPhone
- Il gruppo «Passi» in «Nuova attività»: «Aggiungi un passo», il tasto «Avanti» che aggiunge il passo dopo senza chiudere la tastiera, Backspace su un passo vuoto.
- La card con «2/5» in Focus e in Agenda; con tutti i passi spuntati, il numero colorato.
- Un'attività che si ripete, con dei passi: completata, la volta dopo ha gli stessi passi, da fare.
- Con l'account: i passi aggiunti sull'iPhone arrivano sul computer, e il contrario.
- (9.2) Un tocco su «2/5» apre il foglio «Passi», mentre uno scorrimento della card la completa o la elimina come prima. Nel foglio le spunte si salvano subito; dopo l'ultimo passo «Completa» completa l'attività, con i punti e «Annulla».
- (9.2) Nel focus, il cerchio fa comparire il passo dopo; dopo l'ultimo, «Completa» nell'avviso. Il testo del passo apre il foglio per togliere una spunta. Su uno schermo basso (Safari con le sue barre) la schermata resta ferma.
- (9.2) Con l'account: un passo spuntato sull'iPhone si vede spuntato sul computer, anche con il foglio «Passi» aperto.
