# Rimettersi in pari (passo 14.2 realizzato, gratuito; da provare sull'iPhone)

Passo 14.2 di [P-014](../../docs/proposte/P-014.md). Chi torna dopo qualche giorno trova «In ritardo» piena, e sistemarla chiedeva tre tocchi per ogni attività: aprire il foglio, scegliere un giorno, salvare. Adesso le attività arrivano **una alla volta, e a ognuna basta un tocco**.

Regole pure in `js/catchup.js` (`Aura.catchUp`), con i test in `tests/catchup.test.js`; il foglio in `js/ui-catchup.js` (`Aura.catchUpUI`), con i test in `tests/ui-catchup.test.js`; la proposta nella striscia in `js/avatar.js` e `js/ui-avatar.js` ([aura-volto.md](aura-volto.md)). Dal passo 15.2 di P-015 lo stesso foglio dà un giorno anche alle attività senza data: «Pianificale» ([pianificale.md](pianificale.md)).

## Da dove si apre
- **«Sistemale»**, accanto a «In ritardo» in Focus, quando lì le attività sono almeno due. Per una sola basta il gesto sulla card ([rimandare.md](rimandare.md)). Con una lista scelta ([liste.md](liste.md)) conta e apre solo le sue.
- **Dalla striscia di Focus**: «8 attività aspettano» e «Le sistemiamo?». Aura lo propone da tre attività in ritardo in su, al massimo una volta al giorno, mai dalle 18 in poi: la sera Aura chiede com'è andata, e non parla di quello che è rimasto. Quando compare e quando se ne va è in [aura-volto.md](aura-volto.md). Da qui si vedono tutte, anche con una lista scelta.

## Un'attività alla volta
In alto «2 di 8» con la barra, e una riga che all'inizio dice «Puoi fermarti quando vuoi.» e poi che cosa è successo a quella di prima («Per domani · Chiamare l'idraulico»). Nella card il titolo, la prima riga della nota, per quando era («Era per dom 13 alle 09:30 · 4 giorni fa») e, se ne ha una, la scadenza («… · entro venerdì»; «Scadeva ieri», se era quel giorno), quanto dura, se si ripete e la sua lista. Dice da quando aspetta, mai che si doveva fare prima. Le più vecchie vengono per prime, come in «In ritardo».

| Risposta | Che cosa fa |
|---|---|
| «Oggi», «Domani» e i due giorni più utili | l'attività va in quel giorno; sotto c'è quanto è già pieno («3 attività», «libero»), o «scaduta» se viene dopo la sua scadenza ([scadenze.md](scadenze.md)) |
| «Altro giorno» | al posto delle risposte compare il calendario dell'Agenda, da oggi in poi |
| «Senza data» | resta da fare, senza un giorno (in una lista da spuntare diventa una cosa: [da-spuntare.md](da-spuntare.md)); per una che si ripete c'è invece **«Salta questa volta»**, con il giorno in cui torna, o «è l'ultima volta» se finisce lì ([ripetizioni.md](ripetizioni.md)): allora esce, e resta in «Eliminate di recente» |
| «Già fatta» | si completa come con la spunta: stessi punti, stessa festa |
| «Elimina» | si elimina, e resta trenta giorni in «Eliminate di recente» ([eliminate.md](eliminate.md)) |

- **I due giorni più utili** sono i primi due, da dopodomani, tra lunedì, mercoledì e sabato: l'inizio della settimana, la sua metà e il giorno in cui di solito c'è più tempo. Di giovedì sono «Sab 19» e «Lun 21». Di venerdì, quando il sabato è già «Domani», la domenica e il lunedì.
- **Cambia solo il giorno**, come rimandando: durata, energia, lista, passi e nota restano, e di una ripetizione si sposta solo quella volta. C'è un'eccezione: mettendo a oggi un'attività con un'ora già passata, l'ora se ne va («Per oggi, senza ora»). Era l'ora di un altro giorno, e l'attività sembrerebbe di nuovo in ritardo. A una che si ripete l'ora resta, perché vale anche per le prossime volte.
- **«Indietro»** torna a quella di prima e la rimette com'era, in ogni campo, anche se era stata completata (con i suoi punti) o eliminata. Se intanto è cambiata altrove, resta com'è, e la riga lo dice.
- **«Tutte a oggi (6)»** mette a oggi quelle che restano, in un colpo solo. Anche questa si annulla con «Indietro».
- **Ogni risposta si salva subito.** Si può chiudere quando si vuole: quelle sistemate restano sistemate, e un avviso le conta («Sistemate 3 attività · ne restano 5»), con «Annulla» che le rimette tutte com'erano.
- **Un doppio tocco risponde una volta sola**: per 350 ms dopo una risposta il foglio non ne prende un'altra. Lo stesso vale per Invio tenuto premuto.

## «Sei in pari»
Dopo l'ultima, Aura saluta e il foglio dice com'è andata: «6 per oggi, 1 per i prossimi giorni e 1 già fatta.», poi quanto c'è da fare: «Oggi hai 10 attività, 8 h 20 min in tutto.». Se una «Già fatta» ha portato un traguardo, un livello o una sfida, resta scritto anche qui. Con una lista scelta dice quante ne restano fuori.
- **«Organizza la giornata»** c'è solo se oggi c'è qualcosa da mettere in fila ([organizza-giornata.md](organizza-giornata.md)).
- Anche da qui «Indietro» torna all'ultima.

## Nell'intestazione di «In ritardo»
Il titolo sta sopra i numeri e «Sistemale» a destra, a metà delle due righe; dove c'è posto (da 26 rem di larghezza) tutto torna su una riga; con il testo molto grande su uno schermo stretto il pulsante va sotto. Lo decide una query sul contenitore, senza misurare niente. Quando «Oggi» non c'è, accanto c'è anche «Organizza», come sola stellina. La pagina di chi non ha attività in ritardo, o ne ha una sola, è quella di prima.

## Con tante in ritardo, «Oggi» si vede subito
Dal passo 20.1 di [P-020](../../docs/proposte/P-020.md). Con otto attività in ritardo «Oggi» cominciava una schermata e mezza più giù. Adesso, da quattro in su, in Focus se ne vedono le **prime due** e sotto c'è «Mostra le altre 6»; un tocco le apre tutte, e «Mostra meno» le richiude.
- **Quante** lo decide `T.overduePeek(count, below)`: fino a tre si vedono tutte, perché un pulsante per una card sola non fa risparmiare niente; se sotto non c'è altro da vedere (niente «Oggi» né «Senza data») si vedono tutte.
- **I numeri non cambiano**: l'intestazione conta sempre tutte le attività in ritardo, e «Sistemale» le prende tutte.
- **Si apre da sé** se tra quelle nascoste ce n'è una da far vedere: appena aggiunta, cambiata, rimessa con «Annulla», o cercata da «Cerca», da «Mostra» o da una notifica. Aperto, resta aperto finché Aura non si chiude o non cambia giorno.
- **Il fuoco**: aprendo passa alla prima card comparsa, che sta al posto del pulsante; chiudendo la pagina scorre quanto serve, e il pulsante resta sotto il dito. Il pulsante si chiama «Mostra le altre 6 in ritardo» e dice se è aperto.
- Le card nascoste sono nella pagina con `hidden`: chi cerca una card (`cardOf()` in `js/app.js`) la trova, e `revealTask()` apre l'elenco prima di portarla in vista. L'Agenda, la colonna del giorno e «Cerca» non cambiano.

## Accessibilità
- Il pulsante si chiama «Sistemale: 8 attività in ritardo, una alla volta». È alto 30 px, con l'area di tocco di 44.
- Dopo ogni risposta il lettore di schermo sente che cosa è successo e l'attività nuova: «Chiamare l'idraulico: per domani. 2 di 8: Rispondere a Rossi. Era per domenica 13 dicembre, 4 giorni fa, 30 min, lista Lavoro.». Il fuoco resta sulla risposta toccata; alla fine passa a «Sei in pari».
- I giorni si leggono per intero, con quanto sono pieni: «Sabato 19 dicembre, libero». Nel calendario si va con le frecce, anche nel mese dopo, e quelli passati non si scelgono.
- «Indietro» resta raggiungibile anche quando non c'è ancora niente da annullare (`aria-disabled`), così il fuoco non si perde.
- Con «Riduci movimento» l'attività nuova compare e basta.
- Con i colori di contrasto di Windows ogni risposta ha il suo bordo.

## Dati
Niente di nuovo nelle attività. In `aura-tasks:prefs`, campo `avatar`, c'è `lateOn`: l'ultimo giorno in cui Aura l'ha proposto. Resta su questo dispositivo e non entra nel backup. Le modifiche arrivano agli altri dispositivi come quelle fatte dal foglio di un'attività.

## Codice
- `js/catchup.js`: quali attività (`overdue`), se proporlo (`isDue`), i giorni (`usefulDays`, `dayChoices`), le risposte (`move`, `skip`, `remove`, `moveAll`), che restituiscono `{ tasks, step }`, e `revert`, che da uno `step` rimette tutto com'era. Poi le frasi. Niente DOM.
- `js/ui-catchup.js`: `button(count)` per «Sistemale», `open(lista)`, `plan(lista)` per l'altro lavoro ([pianificale.md](pianificale.md)) e `refresh()`, che `app.js` chiama a ogni disegno: se l'attività che si vede è cambiata altrove (un altro dispositivo, un'altra scheda, la mezzanotte), si va avanti da soli.
- `js/ui-days.js` (dal passo 20.2 di P-020): le caselle dei giorni e il calendario di «Altro giorno», usciti da qui perché servono anche a «Sposta» di «Scegli più attività» ([scegliere.md](scegliere.md)). Prende da `js/ui-agenda.js` i giorni del calendario (`Aura.agendaUI.dayButton` e `blankCell`).
- `js/app.js`: `addCatchUpButton()`; `completeLate()` per «Già fatta»; `uncomplete()` e `praise()`, usciti da `celebrate()` perché servono anche qui; `commitUnder()`, che ripete nel foglio l'avviso di un salvataggio non riuscito.

## Risultati
Prove del 26 dicembre 2026 in Chromium 158 con Playwright 1.63, con l'orologio finto (giovedì 17 dicembre 2026) e i dati di chi torna dopo quattro giorni, con otto attività in ritardo. WebKit qui non c'è: Safari va provato sull'iPhone.
- **Il foglio, il pulsante e la proposta**: 88 controlli al telefono, con il dito, e 95 al computer, con il mouse e la tastiera, nei due temi e con il testo a 17, 23 e 28 px. Ogni risposta, «Indietro» dopo ognuna (l'attività torna uguale in ogni campo, e i punti com'erano), il calendario, «Tutte a oggi», chiudere a metà e «Annulla», una lista scelta, un'attività completata da un'altra scheda mentre si guarda, un doppio tocco, Invio tenuto premuto.
- **Le misure**: 377 con il testo normale e 371 con quello a 23 e a 28 px, su nove schermi da 320 × 568 a 1440 × 900 px: nessuna scritta tagliata, niente fuori dal foglio, ogni pulsante di almeno 44 px. Con il testo normale, da 360 × 780 px in su, il foglio sta tutto sullo schermo senza scorrere.
- **Accessibilità**: 31 controlli in ogni prova, al telefono e al computer, nei due temi, anche con il testo grande. axe-core 4.10.2 in cinque momenti del foglio: nessuna violazione; i contrasti sono almeno 4,5 a 1; Tab arriva a ogni risposta, con il segno del fuoco.
- **A riposo**, intestazione di «In ritardo» a parte, 96 schermate su 96, nei due temi e da 320 a 1440 px, sono uguali alla versione 70, e così le 416 del telefono.

## Da provare
Sull'iPhone, con almeno tre attività in ritardo:
1. La mattina, aprendo Aura: la striscia dice quante aspettano; un tocco apre il foglio.
2. «Sistemale» accanto a «In ritardo»: qualche risposta di fila, «Altro giorno», «Indietro».
3. «Già fatta»: i punti che salgono, e «Indietro» che li toglie.
4. «Tutte a oggi», poi «Organizza la giornata».
5. Chiudere a metà: l'avviso, e «Annulla».

Sul computer:
6. Lo stesso con la tastiera: Tab, Invio, le frecce nel calendario, Esc.
