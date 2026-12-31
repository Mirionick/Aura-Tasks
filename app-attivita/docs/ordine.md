# L'ordine che vuoi (passo 20.3 realizzato, gratuito; da provare sull'iPhone)

Passo 20.3 di [P-020](../../docs/proposte/P-020.md). Le attività senza un'ora stavano nell'ordine in cui erano state scritte. Adesso si mettono nell'ordine che si vuole: si tiene premuta una card e la si porta dove serve, anche in un altro giorno.

Le regole pure sono in `js/order.js` (`Aura.order`), il posto che si apre e la tastiera in `js/ui-order.js` (`Aura.orderUI`). Il gesto è quello del computer (`js/ui-drag.js`, [computer.md](computer.md)), che adesso vale anche con il dito.

## Dove
- **In Focus** in «Oggi» e in «Senza data»; **in Agenda** in «In giornata», in «Prossimi giorni» e in «Da pianificare».
- **Quelle con un'ora** restano in ordine d'ora, prima delle altre: l'ora conta di più. Una lasciata altrove nel suo giorno torna al suo posto, e l'avviso dice perché: «Ha un'ora: resta alle 15:00».
- **«In ritardo» e la settimana sul computer** vanno per giorno: da lì un'attività si porta altrove, ma l'ordine non si sceglie.
- **«In scadenza»**, in Focus, va dalla più vicina ([scadenze.md](scadenze.md)). Lasciata tra quelle senza data, una di quelle torna dov'era, e l'avviso dice perché: «Scade lunedì: resta sotto «In scadenza»». In Agenda, in «Da pianificare», segue l'ordine a mano come le altre.
- **L'ordine è uno solo**: lo seguono anche «Organizza la giornata», «Cerca», la settimana, quello che si invia e quello che legge Aura; e a parità di tutto il resto anche «Cosa faccio adesso?».
- **Una nuova va in fondo**, come sempre. Chi non sposta niente vede le cose come prima.

## Con il dito
- **Si tiene premuta** (0,4 secondi): la card si solleva e segue il dito, su e giù. Le altre scivolano per farle posto, e un riquadro tratteggiato dice dove starebbe.
- **Vicino ai bordi** la pagina scorre da sola.
- **In Agenda anche su un giorno del calendario**: la card si fa piccola sotto il dito, il giorno si accende, e il suo nome compare più in alto, perché il dito lo copre.
- **Prima di quei 0,4 secondi** è tutto come sempre: la pagina scorre, la card si apre con un tocco e si completa o si rimanda scorrendola ([scorrimento.md](scorrimento.md)). Tenuta premuta e lasciata lì vale come un tocco. Un link tenuto premuto resta del telefono.

## Con il mouse
Si trascina come prima, senza aspettare: anche tra le altre, e dalla colonna di «Da pianificare» al giorno scelto. Sul computer una card piccola segue il mouse; in una finestra stretta è quella intera, che va su e giù. Le liste della barra laterale e le colonne della settimana funzionano come prima.

## In un altro giorno
- **Da un elenco all'altro cambia anche il giorno**, proprio nel posto scelto: da «In ritardo» a «Oggi», da «Oggi» a «Senza data». L'avviso lo dice, con «Annulla».
- **A oggi, con un'ora già passata**, l'ora se ne va: «Spostata a oggi, senza ora».
- **Una che si ripete** ha sempre un giorno: tra quelle senza data non resta, e l'avviso spiega perché. Di giorno cambia solo quella volta.
- **Nello stesso giorno nessun avviso**: per tornare indietro basta rispostarla.

## Senza trascinare
- **Con la tastiera**: sull'attività che ha il fuoco, Alt (⌥ sul Mac) e ↑ o ↓ la spostano di un posto. Il fuoco resta su di lei, la pagina la segue, e il lettore dello schermo dice «2ª di 5»; se non si può dice perché: «È già la prima», «Sopra ci sono quelle con un'ora», «Qui l'ordine lo dà il giorno». È tra le scorciatoie, e vale anche se quelle a un tasto solo sono spente.
- **«In cima»**, nel foglio «Sposta» delle attività scelte ([scegliere.md](scegliere.md)): vanno prima delle altre del loro giorno, nell'ordine in cui si sono toccate. Si fa con un tocco alla volta, come chiede WCAG 2.5.7.

## Se si interrompe
Con Esc, una telefonata, un'altra app davanti, il telefono girato o un'altra scheda la card torna al suo posto e non cambia niente. Un ridisegno a metà (un minuto che passa, la sincronizzazione) non la fa cadere. Se intanto l'attività è stata completata o eliminata altrove, il gesto finisce lì, e alzando il dito non si apre un'altra card.

## I dati
- **`order`**, facoltativo, nell'attività: un numero della stessa specie di `createdAt` (ms). Chi non ce l'ha sta dov'è nata (`Aura.tasks.placeOf()`). Letto dalla memoria, un valore che non è un numero sparisce. La versione dei dati non cambia.
- **Di solito cambia solo quella spostata**: prende la metà tra i posti delle due vicine. Se in mezzo non c'è più niente, i numeri del suo giorno si danno da capo, nello stesso ordine. Con una lista sola si sposta tra quelle che si vedono, e le nascoste restano dove sono.
- **La volta dopo** di una che si ripete tiene il posto.
- **Nel backup e nella sincronizzazione** c'è senza niente di nuovo, nemmeno sul server. Se due dispositivi ne spostano due diverse restano tutte e due dove si sono messe; la stessa va dove dice chi arriva dopo.
- **La versione di prima dell'app** apre gli stessi dati, tiene il numero e mostra l'ordine di una volta.

## Codice
- `js/order.js`: `put`, `drop`, `top`, `revert` (che posto prende, e «Annulla»); `landing`, `slots`, `neighbours` (dove può stare); `zones`, `shifts`, `nearest`, `pull` (il posto che si apre, di quanto si spostano le altre, la pagina che scorre); `placeText`, `movedText`, `timedText`, `topNote`, `topText`, `TEXTS` (le parole).
- `js/ui-order.js`: `open()` prende le misure della scheda e fa posto alla card; `init()` la tastiera; `show()` il gesto fatto vedere da «Mostrami» nella guida. Gli elenchi dove l'ordine si sceglie hanno `data-order`, con il loro giorno (vuoto: senza data).
- `js/ui-drag.js`: il gesto, con il mouse e con il dito. `js/ui-agenda.js` dice che cosa si trascina e che cosa succede dove si lascia (`placeTask()`, `explainStay()`).
- `js/tasks.js`: `placeOf()`, `hasOrder()`, `compareByPlace()`. Le card si spostano solo con `transform`; con «Riduci movimento» cambiano posto e basta.

## Test
- `tests/order.test.js`: i posti, i giorni, «In cima», «Annulla», le misure e le parole.
- `tests/ui-order.test.js`: la tastiera e il posto che si apre. In `tests/ui-agenda.test.js` il gesto, con il mouse e con il dito.
- `server/test/sync-devices.test.mjs`: l'ordine con due dispositivi, e tra le azioni a caso della convergenza.

## Da verificare sull'iPhone
- In Focus tenere premuta un'attività senza un'ora, portarla tra altre due e lasciarla. Poi una di «Senza data» in «Oggi», e «Annulla».
- In Agenda portarne una su un giorno del calendario: il nome del giorno si legge sopra il dito.
- Scorrere la pagina e le card con il pollice, in fretta: niente si solleva da solo.
