# Un giorno per ognuna: «Pianificale» (passo 15.2 realizzato, gratuito; da provare sull'iPhone)

Passo 15.2 di [P-015](../../docs/proposte/P-015.md). Le attività senza data stanno in «Da pianificare», in fondo all'Agenda. Per dare a ognuna un giorno diverso si saliva al calendario, si sceglieva il giorno, si scendeva e si toccava «Metti a…», ogni volta da capo. Adesso arrivano **una alla volta, con davanti quanto è già pieno ogni giorno**, e a ognuna basta un tocco.

Regole pure in `js/planner.js` (`Aura.planner`), con i test in `tests/planner.test.js`. Il foglio è quello di «Rimettiamoci in pari» ([in-pari.md](in-pari.md)), che adesso fa due lavori: `js/ui-catchup.js` (`Aura.catchUpUI`), con i test in `tests/ui-catchup.test.js`.

## Da dove si apre
- **«Pianificale»**, accanto a «Da pianificare» nell'Agenda, quando lì le attività sono almeno due: al telefono e al computer, con il mese e con la settimana. Per una sola basta «Metti a…». Con una lista scelta ([liste.md](liste.md)) conta e chiede solo le sue.
- **Da «Le tue settimane»** ([settimane.md](settimane.md)): guardando la settimana scorsa o questa, con almeno due attività senza data, in fondo c'è «Pianifica 4 attività senza data». Si guarda com'è andata, poi si prepara quella che viene. Da qui si vedono tutte, anche con una lista scelta, perché quel foglio conta tutte le liste.

## Una alla volta
Come in «Rimettiamoci in pari»: in alto «2 di 7» con la barra, e una riga che dice che cosa è successo a quella di prima («Per sab 19 · Riordinare le foto»). Nella card il titolo, la prima riga della nota, da quanto è lì («Aggiunta 3 settimane fa») o, se ha una scadenza, quella («Scade venerdì»), quanto dura e la sua lista. Vengono prima quelle con una scadenza, dalla più vicina ([scadenze.md](scadenze.md)), poi le altre nell'ordine di «Da pianificare», dalla prima aggiunta.

| Risposta | Che cosa fa |
|---|---|
| I prossimi sette giorni, da «Oggi» | l'attività va in quel giorno; sotto c'è il tempo già preso («2 h 30 min», «libero») e una barra, piena a otto ore. I giorni dopo la sua scadenza dicono «scaduta»: si possono scegliere lo stesso |
| «Altro giorno» | al posto delle risposte compare il calendario dell'Agenda, da oggi in poi |
| «Senza data» | resta com'è, e in questo giro non si chiede più |
| «Già fatta» | si completa come con la spunta: stessi punti, stessa festa |
| «Elimina» | si elimina |

- **Quanto è pieno un giorno** è la somma delle durate di quello che c'è da fare, comprese le attività che si ripetono e tornano lì. Conta tutto, anche con una lista scelta: il tempo è uno solo. Mettendo un'attività in un giorno, la sua barra cresce subito.
- **«Scegli tu (5)»** le mette tutte, una dopo l'altra, ognuna nel più libero dei sette giorni, mai dopo la sua scadenza; a parità, nel primo. Di oggi conta come preso anche il tempo già passato, dalle 9; dalle 18 in poi oggi non si propone più.
- **Cambia solo il giorno.** Un'ora si mette dopo, dal foglio dell'attività o con «Organizza» ([organizza-giornata.md](organizza-giornata.md)).
- **«Indietro»** rimette com'era quella di prima, o tutte insieme dopo «Scegli tu». Dopo «Senza data» la richiede.
- **Ogni risposta si salva subito**, e si può chiudere quando si vuole. L'avviso conta quelle che hanno avuto un giorno, o sono fatte o eliminate («Sistemate 3 attività · ne restano 4 senza data»), con «Annulla» che le rimette com'erano. Lasciarle senza data non cambia niente, e non si conta.

## «Ecco i prossimi giorni»
Dopo l'ultima, Aura saluta e il foglio dice com'è andata: «6 per i prossimi giorni e 1 senza data.». Sotto ci sono i sette giorni, ognuno con la sua barra e le attività appena messe lì, poi i giorni più avanti scelti con «Altro giorno». Con una lista scelta dice anche quante senza data ne restano fuori. Sono i prossimi sette giorni, non la settimana del calendario: di venerdì quella è quasi finita.

## Nell'intestazione di «Da pianificare»
Il pulsante è fatto come «Sistemale»: il titolo sta sopra i numeri e «Pianificale» a destra; dove c'è posto tutto torna su una riga; con il testo molto grande su uno schermo stretto il pulsante va sotto. Al computer, con la settimana, su quella riga c'è anche il suggerimento sul mouse: con il testo grande va a capo solo lui. Con una sola attività senza data, o nessuna, l'intestazione è quella di prima.

## Accessibilità
- Il pulsante si chiama «Pianificale: 7 attività senza data, una alla volta». È alto 30 px, con l'area di tocco di 44.
- I giorni si leggono per intero, con quanto sono pieni: «Sabato 19 dicembre, già 3 h 30 min». La barra è un disegno in più, e il lettore di schermo non la vede. «Scegli tu» dice anche che cosa fa: «Scegli tu (7): ognuna nel giorno più libero».
- Dopo ogni risposta si sente che cosa è successo e l'attività nuova: «Riordinare le foto: per sab 19. 2 di 7: Cambiare le gomme. Aggiunta 4 settimane fa, 30 min.».
- Alla fine ogni giorno è una frase: «Sabato 19 dicembre, già 4 h. Qui adesso: Riordinare le foto.». Lì non c'è niente da toccare, quindi il riquadro si raggiunge con Tab e si scorre con le frecce.
- Fuoco, frecce nel calendario, doppio tocco, «Riduci movimento» e colori di contrasto di Windows sono quelli di [in-pari.md](in-pari.md); le barre tengono il loro colore.

## Dati
Niente di nuovo: cambia il giorno, come dal foglio di un'attività. Le attività lasciate senza data non si toccano, e non si ricorda da nessuna parte che sono state chieste.

## Codice
- `js/planner.js`: quali attività (`waiting`), i sette giorni e quanto sono pieni (`nextDays`, `loads`, `dayChoices`), «Senza data» e «Scegli tu» (`keep`, `spread`), com'è venuta la settimana (`week`), e le frasi. Spostare, eliminare e tornare indietro sono quelli di `js/catchup.js`. Niente DOM.
- `js/ui-catchup.js`: i due lavori stanno in `JOBS`, che dice di ognuno quali attività, le risposte e le frasi; il resto del foglio è uno solo. `open(lista)` è «Rimettiamoci in pari», `plan(lista)` questo. In pagina `data-job` sul foglio dice quale dei due.
- `js/ui-agenda.js`: `drawPlan(quante)`, il pulsante. `js/weeks.js` e `js/ui-weeks.js`: `planText()` e il pulsante in fondo.
- `css/style.css`: `.day-load`, la barra; `.plan-week`, i giorni alla fine; `[data-job="plan"]`, le risposte su tre colonne, due con il testo molto grande. `css/pc.css`: l'intestazione con la settimana.

## Risultati
Prove del 26 dicembre 2026 in Chromium 158 con Playwright 1.63, con l'orologio finto (giovedì 17 dicembre 2026) e i dati di chi usa Aura da nove settimane, con sette attività senza data. WebKit qui non c'è: Safari va provato sull'iPhone.
- **Dare i giorni**: 54 controlli al telefono, con il dito, anche con il testo a 23 e a 28 px, e 60 al computer, con il mouse e la tastiera, nei due temi. Ogni risposta e «Indietro», «Scegli tu», chiudere a metà e «Annulla», il calendario, una lista scelta, «Le tue settimane», la sera, un doppio tocco.
- **Le misure**: 442 con il testo a 17 px e 432 con quello a 23 e a 28 px, su dieci schermi da 320 × 568 a 1920 × 1080 px: nessuna scritta tagliata, e ogni pulsante risponde in 44 px.
- **Accessibilità**: 29 controlli in ogni prova, al telefono e al computer, nei due temi, anche con il testo grande e con i colori forzati di Windows. axe-core 4.10.2: nessuna violazione; i contrasti sono almeno 4,5 a 1.
- **«Rimettiamoci in pari»**, l'Agenda con una sola attività senza data e «Le tue settimane» sono uguali alla versione 74: 74 schermate su 74.
- **Il resto dell'app** è uguale alla versione 74: 96 schermate su 96, nei due temi e da 320 a 1440 px, e 416 su 416 al telefono.

## Da provare
Sull'iPhone, con almeno tre attività senza data:
1. Agenda, in fondo: «Pianificale». Qualche giorno di fila, «Altro giorno», «Senza data», «Indietro».
2. «Scegli tu», poi «Indietro»: tornano tutte senza data.
3. La fine: i prossimi giorni con le loro barre.
4. Motivazione, «Settimana scorsa»: il pulsante in fondo al foglio.
5. Chiudere a metà: l'avviso, e «Annulla».

Sul computer:
6. Agenda, «Settimana»: «Pianificale» in fondo alla riga di «Da pianificare»; poi lo stesso con la tastiera: Tab, Invio, Esc.
