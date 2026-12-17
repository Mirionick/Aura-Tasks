# I passi di un'attività (passo 9.1 realizzato, gratuito; da provare sull'iPhone)

Passo 9.1 di [P-009](../../docs/proposte/P-009.md): ogni attività può avere dei **passi**, una lista breve da spuntare. «Preparare la presentazione» diventa «Scrivere la scaletta», «Fare le slide», «Provarla a voce», e la card dice a che punto sei («2/5»). Sono regole dell'app: funzionano senza internet, senza l'assistente e senza il server. Vengono dopo: il foglio «Passi» con «Completa» dopo l'ultimo passo e il passo nel focus (9.2), «Dividi in passi» con l'assistente (9.3 sul server, 9.4 nell'app).

Regole pure in `js/steps.js` (`Aura.steps`), con i test in `tests/steps.test.js`; il gruppo «Passi» del foglio e il numero sulla card in `js/ui-steps.js` (`Aura.stepsUI`), con i test in `tests/ui-steps.test.js`; in `index.html` il gruppo `#steps-field`, il modello di riga `#step-row-template`, `.meta--steps` nel modello della card e l'icona `i-steps`.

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
- Nella riga sotto il titolo, dopo durata ed energia, un'icona a lista e «2/5», solo per le attività con dei passi. Per il lettore dello schermo: «Passi: 2 fatti su 5» («1 fatto su 5»).
- Con tutti i passi fatti il numero prende il colore della spunta (`.meta--steps-done`). L'attività non si completa da sola: «Completa» dopo l'ultimo passo arriva con il passo 9.2.
- È la stessa card in Focus, nell'Agenda e sul computer.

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
- I passi non danno punti e non cambiano quelli dell'attività; non contano per stelle, serie e sfide.
- Promemoria, Siri, Claude, il link `?add=`, la frase di «Nuova attività», «Cosa faccio adesso?», «Organizza» e l'assistente non li vedono e non li cambiano.

## Accessibilità e movimento
- Le righe stanno in un `<fieldset>` con la sua `<legend>`, in un elenco ordinato. Campi, spunte e «Togli» hanno i nomi detti sopra; «Togli» e le spunte hanno l'area di tocco di 44 × 44 px, come «Aggiungi un passo» (alto 44 px).
- «Aggiungi un passo» spento resta nell'ordine del Tab, con `aria-disabled` e la nota letta dal lettore dello schermo (`aria-live="polite"`).
- Il fuoco non si perde mai: dopo «Togli» e Backspace va su un passo vicino o su «Aggiungi un passo».
- Nessuna animazione nuova.

## Codice
- `js/steps.js`: `LIMITS` (`titleMax` 80, `sheetMax` 10, `dataMax` 20), `cleanTitle`, `newId`, `sanitize`, `fromSheet` (le righe del foglio), `of`, `hasField`, `withSteps` (con `null` il campo sparisce, per «Annulla»), `same`, `progress`, `reset`, `merge`, `adopt`, `recover`. Niente DOM, niente localStorage.
- `js/ui-steps.js`: `fillChip(el, progress)` riempie `.meta--steps` della card; `createEditor({ list, add, note, template })` restituisce `{ load(steps, { checks }), read(), count() }`, con Invio, Backspace, «Togli» e il limite di 10.
- `js/tasks.js`: `validateInput()` prende `steps` solo se il foglio li manda (`fromSheet`); `createTask()` li salva; `updateTask()` li cambia solo con `value.steps` (un elenco, o `null` per togliere il campo), e cambiare solo i passi è una modifica; `nextOccurrence()` e `skipOccurrence()` li fanno ripartire da fare.
- `js/storage.js`: `sanitizeTask()` li ripulisce; `fromData()` chiama `recover()`.
- `js/sync.js`: `mergeTask()` li unisce passo per passo quando sono cambiati da tutte e due le parti; `adopt()` tiene le spunte di qui e, se l'account non ha il campo, i passi di qui.
- `js/app.js`: il gruppo nel foglio (nascosto per un'attività completata), il numero sulla card, gli «Annulla» di «Modifiche salvate» e di «Salta questa volta».
- `css/style.css`: `.step-rows`, `.step-row` (`__check`, `__input`, `__remove`), `.steps-add`, `.meta--steps-done`.

## Test
- `tests/steps.test.js`: il titolo ripulito e tagliato (anche un'emoji a cavallo dell'ottantesimo carattere); la pulizia (campi in più, titoli vuoti, più di 20, id doppi o non validi con lo stesso id a ogni lettura); le righe del foglio, e gli id nuovi con dei byte finti (quelli da 248 in su scartati); `withSteps`, `same`, `progress`, `reset`; l'unione in ogni caso della regola, anche con dieci passi nuovi per parte e il limite di 20, e 400 casi a caso con il seme fisso, anche dentro l'unione di un'attività; l'unione senza base; il recupero (da una volta, risalendo la serie, fermato dal campo vuoto, i casi in cui non succede, nessun giro infinito); `fromData()`; il backup, anche uno fatto da una versione di prima; il foglio, la modifica (le altre modifiche lasciano i passi come sono), la volta dopo e «Salta questa volta»; `sync.merge()` e `sync.adopt()`; il peso sotto i 4 KB; con il server finto di `tests/sync.test.js`, la volta dopo mandata da una versione di prima che riprende i passi e li rimanda, e la stessa volta completata qui e su una versione di prima senza internet che tiene i passi.
- `tests/ui-steps.test.js`: il numero sulla card e il lettore dello schermo; righe e nomi; `read()`; «Aggiungi un passo»; Invio (anche mentre la tastiera compone); Backspace; «Togli»; il limite di 10 (anche con 14 passi arrivati dai dati).
- `server/test/sync-devices.test.mjs` carica anche `steps.js` (lo usano `tasks.js`, `storage.js` e `sync.js`), e nella prova della convergenza le modifiche a caso cambiano anche i passi.

## Da verificare sull'iPhone
- Il gruppo «Passi» in «Nuova attività»: «Aggiungi un passo», il tasto «Avanti» che aggiunge il passo dopo senza chiudere la tastiera, Backspace su un passo vuoto.
- La card con «2/5» in Focus e in Agenda; con tutti i passi spuntati in «Modifica attività», il numero colorato.
- Un'attività che si ripete, con dei passi: completata, la volta dopo ha gli stessi passi, da fare.
- Con l'account: i passi aggiunti sull'iPhone arrivano sul computer, e il contrario.
