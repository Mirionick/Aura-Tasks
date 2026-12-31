# Organizza la giornata (passi 8.1 e 8.2 realizzati, gratuito; da provare sull'iPhone)

Passo 8.1 di [P-008](../../docs/proposte/P-008.md), la prima metà del passo 3 dell'assistente ([assistente.md](assistente.md)): con un tocco su **«Organizza»** Aura mette in fila le attività del giorno senza ora negli spazi liberi tra gli impegni, con le pause. Prima mostra il piano, con le spunte; dopo il tocco su «Organizza (N)» l'avviso ha «Annulla». Sono regole dell'app: funziona senza internet e senza l'assistente, e al server non va niente. Dal passo 8.2 lo stesso foglio si apre anche dicendolo ad Aura, nel foglio «Aura» (vedi «Dirlo ad Aura»).

Regole pure in `js/organize.js` (`Aura.organize`), con i test in `tests/organize.test.js`; il pulsante, il foglio e i gesti in `js/ui-organize.js` (`Aura.organizeUI`), con i test in `tests/ui-organize.test.js`; il foglio `#organize-sheet` e il modello di riga `#organize-row-template` in `index.html`.

## Dove si tocca «Organizza»
Un pulsante piccolo, con la stellina e la scritta «Organizza», che c'è solo quando nel giorno c'è qualcosa da mettere in fila (`button()` restituisce `null` altrimenti):
- nell'Agenda, accanto a «In giornata», nel giorno scelto, se è oggi o un giorno che viene; mai in un giorno passato. Oggi, quando da mettere in fila ci sono solo attività in ritardo (nessuna attività di oggi senza ora), accanto a «Con orario» o, nel giorno libero, sopra la sua frase, con il titolo «In giornata»;
- in Focus, nell'intestazione di «Oggi», o di «In ritardo» quando «Oggi» non c'è (`addOrganizeButton()` in `app.js`; accanto a «Sistemale» è solo la stellina, vedi [in-pari.md](in-pari.md)). Si apre anche da «Sei in pari», alla fine di «Rimettiamoci in pari»;
- sul computer, nella riga in cima a «La tua giornata» («5 attività senza ora · 3 h 40 min · qui accanto»; vedi [computer.md](computer.md)), subito sopra le ore dove le attività andranno. Lì basta quello: con la finestra larga il pulsante nell'intestazione della lista è nascosto, e torna sotto i 1200 px (P-012, passo 12.4).

Con una lista scelta ([liste.md](liste.md), «Una lista alla volta») mette in fila lo stesso tutta la giornata, perché una giornata è una sola. Nell'Agenda non c'è nei giorni in cui quella lista non ha niente.

Il lettore di schermo sente anche il giorno: «Organizza la giornata di oggi», «… di domani», «… di lunedì 21 dicembre». Un solo ascoltatore sul documento apre il foglio da tutti e tre i punti (`data-organize-day`).

Il pulsante non allunga la riga del titolo. (Quello di «La tua giornata» sta in una riga sua, che va a capo da sola: `button(giorno, adesso, { inHeader: false })`, senza `fit()`.) `fit()` sceglie con le larghezze naturali delle parti, le stesse in ogni modo, e con quelle del pulsante, intero e stellina, che misura ogni volta (il testo può cambiare misura con la pagina aperta, con «Dimensione testo» o con la spaziatura del testo):
- la pillola intera, se ci sta nell'ultima riga accanto al titolo e ai numeri;
- altrimenti la sola stellina (`.organize-btn--compact`, 30 px), con il nome che resta per il lettore di schermo;
- altrimenti, solo con il testo grande e i numeri lunghi, l'intestazione va su due righe come quelle che col testo grande ci vanno da sole: sopra il titolo e il pulsante, sotto i numeri, a sinistra (`.is-organize-stacked` sulla riga; la pillola intera se ci sta accanto al titolo). Qui il pulsante conta tutta la sua altezza, così non sporge sui numeri. A 360 px con il testo al massimo l'intestazione di «Oggi» cresce di 33 px.

Una riga che non va a capo (`.day__head`, «In giornata») ha solo i primi due modi. `fit()` gira da un `ResizeObserver` sul titolo e sui numeri, che `fit()` non cambia di misura: arriva dopo il layout e prima che la pagina si disegni, senza letture forzate mentre l'app disegna e senza la segnalazione «ResizeObserver loop» (che arriverebbe guardando il pulsante o la riga, che cambiano misura proprio per `fit()`). Le parti si guardano appena il pulsante è nella riga, in un microtask alla fine del disegno; la larghezza della riga la segue l'evento `resize` della finestra (il telefono girato).

## Che cosa mette in fila
`candidates(tasks, day, today, focusId)`:
- le attività da fare del giorno senza ora: prima quelle al loro ultimo giorno ([scadenze.md](scadenze.md)), poi le altre, nell'ordine di «In giornata» ([ordine.md](ordine.md));
- se il giorno è oggi, prima ancora quelle in ritardo senza ora, dalla più vecchia: il piano le porta a oggi, e la loro riga lo dice («Era per ieri», «Era per lun 14»; «Scadeva ieri», se quel giorno era la scadenza).

Restano come sono, e fuori dal piano:
- le attività che si ripetono: l'ora data a una volta passerebbe a tutte quelle dopo, perché la volta nuova copia quella completata ([ripetizioni.md](ripetizioni.md)). Se nel giorno ce ne sono senza ora, il foglio lo dice: «Meditare» si ripete: resta senza ora;
- le completate, quelle che hanno già un'ora (anche se in ritardo), quella del focus in corso e quelle senza giorno.

Un giorno passato non ha niente da mettere in fila.

## Dove trova il posto
| Che cosa | Regola |
|---|---|
| La giornata | dalle 09:00 alle 20:00 all'inizio; si cambia in cima al foglio e resta sul dispositivo (`prefs.organize`); almeno 30 minuti |
| Oggi | si comincia dopo adesso, alla prima ora tonda ai 5 minuti: alle 9:40 come alle 9:42 si parte dalle 9:45, alle 9:45 dalle 9:50 |
| Il focus in corso | si comincia dopo la sua fine, allo stesso modo, contando anche la pausa scelta ([pausa.md](pausa.md)); un focus che finisce dopo mezzanotte chiude la giornata di oggi |
| Gli impegni | le attività da fare del giorno con l'ora e le volte che tornano quel giorno con l'ora (le righe «Torna: …», `A.returnsByDay()`, calcolate fino al giorno del piano: anche oltre le 8 settimane che mostra l'Agenda); le completate non occupano tempo |
| Le pause | 10 minuti prima e dopo ogni impegno, e 10 minuti dopo ogni attività del piano |
| Un'attività | non si spezza: va dove ci sta intera, e comincia a un'ora tonda ai 5 minuti |

I numeri stanno in `ORGANIZE` (`day`, `minDay`, `pause`, `step`, `tries`). Le ore sono quelle dell'orologio, in minuti dalla mezzanotte, come nell'Agenda: il cambio dell'ora non sposta niente.

## In che ordine
Con le stesse attività, lo stesso piano (`arrange()`):
1. **Chi entra.** Si prendono una alla volta nell'ordine dell'urgenza, quello di `candidates()`. Ognuna entra se c'è un modo di mettere in fila lei e quelle già entrate, anche spostandole da uno spazio libero all'altro (`pack()`). Se non c'è posto per tutte, restano fuori le meno urgenti, e solo se non c'è modo.
2. **Dove va.** Quelle che entrano si mettono in fila dalla prima ora libera: prima quelle in ritardo, poi le altre, dalle più impegnative (energia Alta, Media, Bassa; un'energia sconosciuta vale Media); a pari merito nell'ordine dell'urgenza; ognuna nel primo spazio dove ci sta. Se in quest'ordine una non trovasse più posto, vale il modo trovato da `pack()`, e in ogni spazio lo stesso ordine; se così non ci stanno, per ultima va quella che arrotondando ai 5 minuti perde di più.
3. **Così in «Non ci stanno» resta solo chi non entra in nessun modo**, se non togliendo una più urgente, entro il tetto di passi della ricerca (qui sotto). L'esempio della revisione di Codex: spazi da 100 e 90 minuti, attività da 85, 65 e 20; la fila dell'energia lascerebbe fuori quella da 20, invece entrano tutte (65 e 20 nel primo spazio, 85 nel secondo).

**Come `pack()` decide se ci stanno.** In uno spazio ognuna occupa la sua durata tonda ai 5 minuti più la pausa, tranne l'ultima, che occupa solo la sua durata: per ultima conviene quella che arrotondando perde più minuti. Dato che ogni spazio comincia a un'ora tonda e la pausa è tonda, quanto serve non dipende dall'ordine delle altre. Prima due prove veloci, dalle più lunghe: ognuna nel primo spazio dove ci sta, poi in quello dove avanza meno posto. Se non bastano, la ricerca tra tutti i modi, che salta quelli uguali (due spazi con lo stesso posto, due attività uguali scambiate, un modo già provato) e quelli dove il posto rimasto non basta più. In più `arrange()` salta la ricerca per un'attività lunga almeno quanto una già rimasta fuori di sicuro: quelle entrate possono solo aumentare. Ogni passo della ricerca consuma uno di `ORGANIZE.tries` (20000), condiviso da tutto il piano: finiti i passi, la ricerca dice di no. Le attività non ancora provate fanno comunque le due prove veloci, che non consumano passi, e solo se non trovano posto vanno in «Non ci stanno», anche se spostando le altre forse ci starebbero: la promessa del punto 3 vale entro il tetto (P-008 v4). Misure in Node, su 3000 giornate a caso fino a 30 attività e 5 impegni: al più 4440 passi; `plan()` sta sotto il millisecondo di solito, al più 10-20 ms con 30-40 attività in una giornata strapiena.

## Il foglio «Organizza la giornata»
- In cima il giorno («Oggi · giovedì 17 dicembre») e la giornata, con i due orari («Dalle 09:00», «Alle 20:00»): sono campi `type="time"` come quelli del foglio dell'attività. Stanno affiancati e larghi uguali; con il testo grande, quando uno dei due non ci starebbe intero, vanno uno sotto l'altro. Un orario valido si salva e il piano si rifà; una giornata più corta di 30 minuti mostra «La giornata finisce almeno 30 minuti dopo l'inizio.», con `aria-invalid`, e non si salva. Mentre si scrive, il campo con il fuoco non viene riscritto. L'errore segue gli orari nei campi: riaprendo il foglio tornano quelli salvati, e l'errore di prima sparisce.
- Il piano, in ordine d'ora: ogni attività che prende un'ora ha la sua spunta, quadrata per non sembrare il «Fatto» delle card, con titolo, durata ed energia; tra loro gli impegni, tratteggiati e senza spunta («1 h · impegno», oppure «· torna, si ripete»).
- Togliendo una spunta l'attività scende in «Tolte dal piano», resta senza ora e il piano si rifà senza di lei; rimettendola, torna. Il fuoco resta sulla sua spunta, anche quando la riga cambia posto. Riaperto, il foglio riparte con tutte le spunte.
- «Non ci stanno», se ce ne sono: «Spesa · 45 min · resta senza ora».
- Sotto il piano, poche righe: il perché («Prima quelle in ritardo, poi le più impegnative appena c'è posto, con 10 minuti di pausa tra una cosa e l'altra.»; senza ritardi «Le più impegnative…»), con i promemoria accesi «Ti avviso prima di ognuna, come per ogni attività con l'ora.», e le attività che si ripetono.
- Quando non c'è niente da applicare, una frase al posto del piano: «Oggi la tua giornata è finita: andava fino alle 20:00.», «Oggi non c'è più posto nella tua giornata.», «Non c'è posto nella tua giornata.», «Hai tolto tutto dal piano: rimetti una spunta per organizzare.», «Non c'è niente da mettere in fila.».
- In fondo «Organizza (4)», con il numero delle attività che prendono un'ora; spento se non ce n'è nessuna. Oggi, senza più posto, al suo posto c'è «Organizza domani», che porta il foglio a domani.
- Il piano si rifà a ogni disegno dell'app (`refresh()`), per esempio dopo una sincronizzazione o a mezzanotte (il giorno passato diventa oggi), e ogni minuto (`tick()`, dall'orologio di `app.js`) se oggi la giornata comincia più tardi perché l'ora è andata avanti. Si applica sempre quello che si vede: se al tocco su «Organizza (N)» il piano di adesso non è più quello mostrato (lo stesso minuto in cui cambia), il foglio mostra quello nuovo con «Il piano è cambiato: ecco quello di adesso.», e si applica con un altro tocco.

## Dopo il tocco
- `apply()` dà a ogni attività del piano la sua ora, e a quelle in ritardo anche il giorno. Nient'altro cambia: titolo, durata, energia, quante volte e quanto prima avvisare. Un'attività che nel frattempo è sparita, è stata completata, si ripete o ha già un'ora non si tocca.
- Il foglio si chiude e l'avviso dice «Giornata organizzata: 4 attività», con «Annulla» (sul computer anche `Ctrl+Z`).
- `undo()` rimette giorno e ora di prima alle attività ancora come le ha lasciate il piano: da fare, senza ripetizione, con il giorno e l'ora del piano. Una che nel frattempo è stata completata o ha cambiato giorno o ora, qui o su un altro dispositivo, resta com'è: vince la modifica più recente, come per l'«Annulla» dell'assistente (revisione di Codex sulla PR 45).
- Promemoria e sincronizzazione seguono come per ogni modifica.

## Dirlo ad Aura (passo 8.2)
- Con l'assistente acceso, nel foglio «Aura», scritte nel campo o dette con il microfono, frasi come **«organizza la giornata»**, **«organizzami domani»** o **«metti in fila le cose di oggi»** chiudono il foglio «Aura» e aprono «Organizza la giornata» per quel giorno, come il tocco su «Organizza».
- Le riconosce `Aura.nlp.organizeIntent()` in `js/nlp.js`, prima del modello: **nessuna richiesta al server**, niente quota; scritte, funzionano anche senza internet (a voce serve internet per capire la registrazione, come sempre). Le regole e gli esempi sono in [linguaggio-naturale.md](linguaggio-naturale.md).
- Il giorno si dice come per le attività («oggi», «domani», «dopodomani», «sabato», «il 15/11»), prima o dopo il comando; senza giorno vale oggi. Un giorno passato non si organizza: Aura risponde «Posso organizzare oggi o i giorni che vengono.» e il foglio «Aura» resta aperto.
- Con altro nella frase («organizza la festa di Marco», «organizza oggi alle 10 la riunione») non è il comando: la frase va all'assistente, come prima.
- **Il piano non si applica mai da solo**, con nessun permesso dell'assistente: serve sempre il tocco su «Organizza (N)».
- Con l'assistente spento il foglio «Aura» chiede prima il consenso, come per ogni frase; dopo «Attiva» la frase apre il foglio.
- Le frasi di Siri e di Claude non cambiano: arrivano mentre Aura è chiusa, e un piano si guarda a foglio aperto.

## Dati
Nessun campo nuovo nelle attività, nessuna versione nuova dei dati. «La tua giornata» è `prefs.organize = { from: 'HH:MM', to: 'HH:MM' }`, ripulita da `storage.sanitizePrefs` con `organize.cleanDay()`: sul dispositivo, fuori dal backup e dalla sincronizzazione, come le altre preferenze.

## Accessibilità e movimento
- Il foglio si apre come gli altri (`openSheet`), con il fuoco sul titolo; «Organizza domani», che sparisce, lo riporta sul titolo.
- Ogni spunta dice titolo, ora («, alle 09:45»), durata, energia ed «Era per ieri»; ogni impegno «Impegno alle 11:00: Riunione». Il numero delle attività nel piano arriva al lettore di schermo con una regione `role="status"` («Nel piano: 4 attività.»), e così la frase del foglio.
- Il pulsante «Organizza» è alto 30 px, con l'area di tocco allargata a 44 × 44 px (`::after`), anche per la sola stellina: più verso l'alto che verso il basso, perché sotto c'è subito la prima card, che le sta sopra.
- Con la spaziatura del testo (WCAG 1.4.12) l'ora delle righe del piano allarga la sua colonna invece di uscirne.
- Nessuna animazione nuova: il foglio usa quelle degli altri fogli, e «Riduci movimento» vale come per loro.

## Codice
- `js/organize.js`: `cleanDay`, `candidates`, `repeating`, `commitments`, `freeSpans`, `pack`, `arrange`, `plan`, `apply`, `undo` e le frasi (`rangeText`, `lateText`, `repeatsText`, `applyLabel`, `doneText`). Niente DOM, niente localStorage; `now` è un parametro.
- `js/ui-organize.js`: `init(ctx)` restituisce `{ button, open, refresh, tick, isOpen, fit }`. `ctx.now()`, se c'è, è l'orologio (i test); `ctx.focusSession()` la sessione del focus; `ctx.remindersOn()` dice se i promemoria sono accesi.
- `js/ui-agenda.js`: `group()` mette l'azione accanto al titolo di «In giornata», in `.day__head`, con `ctx.organizeButton(day, now)`.
- Passo 8.2: `js/nlp.js` con `organizeIntent(testo, adesso)`, che restituisce `{ date }` oppure `null`; `js/ui-assistant.js` con `organizeFromText()`, la prima cosa che fa `sendMessage()` (scritto, a voce e dopo il consenso), che apre il foglio con `ctx.openOrganize(giorno)` di `app.js`.
- `css/style.css`: `.organize-btn` con `.organize-btn--compact`, `.section__header.is-organize-stacked`, `.day__head` e il foglio (`.organize-*`).

## Test
- `tests/organize.test.js`: chi entra e chi no, gli impegni con le volte che tornano (anche in un giorno oltre le 8 settimane dell'Agenda), gli spazi con le pause, il piano di esempio della proposta con le ore esatte, l'inizio di oggi dopo adesso e dopo il focus (anche in pausa e oltre mezzanotte), la giornata finita, le spunte tolte, l'ordine dell'urgenza e dell'energia, il modo trovato spostandole quando la fila dell'energia non ci sta (con l'esempio della revisione di Codex), l'ultima di uno spazio stretto, il tetto dei passi, 400 giornate a caso (mai sopra un impegno o nella sua pausa, ore tonde, dentro la giornata, oggi dopo adesso, ogni attività in un gruppo solo, chi resta fuori non ci sta davvero), il confronto con la prova di tutti i modi (la regola dell'ultima contro tutti gli ordini; `pack()` contro tutti i modi di dividerle tra gli spazi; `arrange()` contro chi entrerebbe provando ogni modo, nell'ordine dell'urgenza), `apply()` e `undo()` con le modifiche venute dopo, le frasi.
- `tests/ui-organize.test.js`: il pulsante e quando non c'è, i tre modi nella riga del titolo (al pixel, con le regole del CSS copiate nel test, e una riga che non va a capo), il pulsante che si rifà quando la finestra cambia larghezza e si rimisura quando il testo cambia misura, la prima scelta fatta dal `ResizeObserver` senza la segnalazione «ResizeObserver loop», il fuoco dopo la chiusura del foglio, l'apertura da un tocco qualunque, le righe del foglio e le note, le spunte con il fuoco, «la tua giornata» con l'errore (che sparisce riaprendo il foglio), la giornata finita e «Organizza domani», il posto che manca, «Organizza (N)» con «Annulla» (anche dopo una modifica arrivata intanto), il piano che si rifà ogni minuto solo quando comincia più tardi e «Organizza (N)» che applica solo il piano mostrato (anche se intanto l'ora va avanti o un'attività prende un'ora altrove), il salvataggio che non riesce, il piano che segue l'app e il focus, la mezzanotte.
- `tests/ui-agenda.test.js`: «Organizza» accanto a «In giornata» oggi e domani, mai in un giorno passato; oggi con solo attività in ritardo, accanto a «Con orario» o sopra la frase del giorno libero; in «La tua giornata» nella riga delle attività senza ora, o in quella che dice «Qualcosa è in ritardo».
- Passo 8.2, `tests/nlp.test.js`: le frasi riconosciute, con il loro giorno, e quelle che restano all'assistente (con altro nella frase, troppo lunghe, vuote). `tests/ui-assistant.test.js`, sul foglio «Aura» finto: la frase scritta apre il foglio del giorno giusto senza nessuna richiesta al server e svuota il campo; un'altra frase va all'assistente come prima; un giorno passato ha la risposta di Aura; la frase detta a voce.

## Da verificare sull'iPhone
- «Organizza» in Focus e in Agenda: si vede accanto al titolo senza mandarlo a capo; con il testo grande, sugli schermi stretti, la sola stellina, o il titolo con «Organizza» sopra e i numeri sotto.
- Il foglio: i due orari con la rotella di iOS, le spunte, «Organizza (N)», l'avviso con «Annulla».
- Con i promemoria accesi, l'avviso di un'attività organizzata arriva alla sua ora.
- Nel foglio «Aura», scritto e a voce: «organizzami domani» apre subito «Organizza la giornata» di domani; «organizza la festa di Marco» resta all'assistente.
