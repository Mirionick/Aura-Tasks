# «Le tue settimane» (passo 13.5 realizzato, gratuito; da provare sull'iPhone)

Passo 13.5 di [P-013](../../docs/proposte/P-013.md), l'ultimo. Prima la settimana passata era una riga sola in Motivazione. Adesso quella riga apre un foglio con com'è andata, giorno per giorno, e due frecce portano alle settimane di prima.

Regole pure in `js/weeks.js` (`Aura.weeks`), con i test in `tests/weeks.test.js`; il foglio in `js/ui-weeks.js` (`Aura.weeksUI`), con i test in `tests/ui-weeks.test.js`. In `index.html` il foglio `#weeks-sheet`.

## Dove si apre
- **In Motivazione**, dalla riga in fondo a «La tua settimana»: «Settimana scorsa 34 attività · 4 h 10 min di focus · il giorno migliore è stato giovedì». È la riga di prima, che adesso si tocca. Se la settimana scorsa è vuota ma ce ne sono altre, dice «Le tue settimane Riguarda quelle di prima». Finché prima di questa settimana non c'è niente, non c'è.
- **Dalla striscia di Focus**, quando Aura la propone (qui sotto).

Il foglio si apre sulla settimana scorsa o, se è vuota, sull'ultima di prima con qualcosa. Una settimana va da lunedì a domenica, come nell'Agenda.

## Che cosa c'è
Solo quello che c'è stato: una parte senza niente da dire non si vede.
- **I numeri**: le attività completate e il tempo di focus, con il confronto con la settimana prima. Se è di più, dice quanto («6 in più della settimana prima»); se è uguale, «Come la settimana prima»; se è di meno, soltanto quant'era («La settimana prima: 34»). Dopo una settimana vuota niente confronto.
- **«La tua settimana migliore»**, se nessun'altra ha avuto tante attività completate e ce ne sono almeno altre due.
- **Le frasi**: in quanti giorni hai completato qualcosa e qual è stato il giorno migliore. Per questa settimana, «Finora il giorno migliore è…».
- **Due grafici**, uno per le attività e uno per i minuti di focus: una colonna per giorno con il numero sopra, e una stella sul giorno migliore. Sono due perché le due misure non si leggono sulla stessa scala.
- **Le abitudini** fatte almeno una volta in quella settimana, con i pallini di [«Le tue abitudini»](abitudini.md) sotto il loro giorno e quante volte: «6 su 7».
- **Per lista**, quante attività di ogni lista, dalla più usata, e in fondo «Senza lista». Senza [liste](liste.md) la parte non c'è.
- **«Pianifica 4 attività senza data»**, in fondo al foglio, guardando la settimana scorsa o questa, quando sono almeno due: chiude questo foglio e apre quello che dà un giorno a ognuna (P-015, passo 15.2; [pianificale.md](pianificale.md)). Sulle settimane più indietro non c'è: lì si va solo a riguardare.

**Una settimana vuota non è un rimprovero**: «Una settimana di pausa. In questi giorni non c'è niente di segnato, e va bene così.» Quella appena cominciata: «Una settimana tutta da scrivere.»

## Da una settimana all'altra
Con le due frecce, scorrendo di lato con il dito, o con ← e → della tastiera. Si va dalla settimana della prima cosa nel registro a questa; ai due capi la freccia è spenta. Il foglio è sempre alto uguale, così le frecce restano sotto il dito.

## Quando Aura la propone
**Alla prima apertura della settimana**, di qualunque giorno: la striscia di Focus dice «La settimana scorsa» e «Vuoi rivederla?», e il volto saluta. Un tocco apre il foglio.
- Una volta sola per settimana, e solo se la settimana scorsa c'è qualcosa.
- Dopo 10 minuti se ne va da sola, e la striscia torna a dire che cosa fare adesso. Lascia subito il posto a un'attività al suo momento.
- Se in quell'apertura la striscia non si vede, o c'è un'attività al suo momento, aspetta l'apertura dopo. Vengono prima anche la presentazione e la domanda della sera ([aura-volto.md](aura-volto.md)).
- C'è anche senza l'assistente. Non passa dal server e non manda notifiche.

## Da dove vengono i numeri
Dal registro e dalle abitudini, ogni volta che il foglio si apre: niente si tiene a parte. Quindi le settimane di prima di questo passo ci sono già, e «Svuota» non toglie niente.
- Con il foglio aperto, un completamento fatto altrove si vede subito.
- **Le abitudini** contano nel giorno per cui erano, come nei pallini: la palestra del lunedì fatta di mercoledì è sul lunedì. Il numero di attività, invece, conta il giorno in cui sono state fatte.
- **`list` nel completamento**: un campo facoltativo in più, l'id della lista dell'attività, perché dopo «Svuota» l'attività non c'è più. Segue l'attività: cambiando la lista di una già completata cambia anche lì (`Aura.points.keepLists()`, a ogni modifica e a ogni lettura). La versione dei dati resta la 9: una versione di prima dell'app lo tiene com'è, e la sincronizzazione lo porta sugli altri dispositivi. Le attività di una lista eliminata sono senza lista, come ovunque. Per quelle tolte con «Svuota» prima di questo passo la lista non si sa: sono senza lista.
- **`weekOn`** in `aura-tasks:prefs`, campo `avatar`: il giorno in cui Aura ha proposto la settimana scorsa l'ultima volta. Come tutte le preferenze, resta sul dispositivo.

## Accessibilità
- La riga è un pulsante che apre un foglio. Le frecce si chiamano «Settimana prima» e «Settimana dopo», e ai due capi restano raggiungibili (`aria-disabled`), così il fuoco non si perde.
- Cambiando settimana il lettore dello schermo dice quale e i suoi numeri: «2 settimane fa, 30 novembre – 6 dicembre: 28 attività e 2 h 45 min di focus.» Un grafico è una frase con i sette giorni; un'abitudine dice «Fatta 6 volte su 7.».
- Il giorno migliore è detto anche a parole, non solo con la stella; fatta e mancata si distinguono dalla forma del pallino.
- Contrasto sul fondo del foglio, nei due temi: barre almeno 3,6:1, stella 3,6:1, scritte almeno 5,1:1. Con i colori forzati di Windows barre e puntini tengono il loro colore.
- Con «Riduci movimento» la settimana nuova compare senza scivolare.

## Tanti dati
Con tre anni di dati (6.000 completamenti) e il processore rallentato di quattro volte, aprire il foglio costa circa 80 ms e una freccia meno di 40.

## Codice
- `js/weeks.js`: `bounds`, `move`, `startWeek` (quali settimane), `entry` (la riga in Motivazione), `isDue` (se proporla), `tiles`, `charts`, `recordText`, `notes`, `emptyText`, `habitRows`, `listRows`, `planText` (il pulsante in fondo), e `describe()`, la settimana pronta da disegnare. Niente DOM, niente localStorage.
- `js/ui-weeks.js`: `init({ getState, openPlan, openSheet, closeSheet, setupSheet, setAutofocus })` restituisce `{ open(now), render(now) }`. Il foglio si guarda e basta: non cambia nessun dato.
- `js/motivation.js`: `weekFrom(stats, monday)`, una settimana qualsiasi. `js/habits.js`: `histories()`, le abitudini con tutta la loro storia. `js/points.js`: `list` in `eventOf()`, e `keepLists()`.
- `js/avatar.js` e `js/ui-avatar.js`: il momento «week» della striscia. `js/suggest.js`: `hasOnTime()`.
- `css/style.css`: `.sky__recap`, `.weeks-nav`, `.week-tile`, `.week-chart`, `.week-col`, `.week-habit`, `.week-list`; il colore dei minuti di focus è `--measure-focus`.

## Test
- `tests/weeks.test.js`: quali settimane, anche con il cambio d'ora; la riga; quando proporla; il confronto; i grafici; la settimana migliore; le abitudini, nel giorno per cui erano e anche di mesi fa; le liste, dopo «Svuota» e con una lista eliminata; la settimana vuota; il pulsante per pianificare; registri a caso, in cui le settimane insieme fanno il totale.
- `tests/ui-weeks.test.js`, con un foglio finto: che cosa mostra, frecce, tasti e scorrimento, i due capi, quando si ridisegna, il pulsante in fondo.
- `tests/points.test.js` e `tests/sync.test.js`: `list` nel completamento, quando la lista cambia, e su un altro dispositivo. `tests/avatar.test.js` e `tests/suggest.test.js`: la proposta nella striscia e quando se ne va.

## Da verificare sull'iPhone
1. In Motivazione tocca la riga «Settimana scorsa»: numeri, grafici e abitudini dicono il vero.
2. Passa da una settimana all'altra con le frecce e scorrendo di lato: è fluido, e in giù scorre normalmente.
3. Alla prima apertura della settimana, in Focus: «La settimana scorsa · Vuoi rivederla?». Toccala, poi chiudi: torna «Cosa faccio adesso?».
