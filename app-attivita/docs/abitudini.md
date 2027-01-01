# «Le tue abitudini» (passo 11.5 realizzato, gratuito; da provare sull'iPhone)

Passo 11.5 di [P-011](../../docs/proposte/P-011.md): in Motivazione, per ogni attività che si ripete, come sta andando. «Camminata · 5 di fila», e sotto le ultime volte, un pallino l'una: pieno se fatta, vuoto se mancata, tratteggiato se è da fare. Fino a qui di una ripetizione si vedeva solo la volta da fare.

Regole pure in `js/habits.js` (`Aura.habits`), con i test in `tests/habits.test.js`; la card in `js/ui-habits.js` (`Aura.habitsUI`), con i test in `tests/ui-habits.test.js`. In `index.html` la sezione `#habits`.

## Dove
- In **Motivazione**, tra «Sfide di oggi» e «I tuoi premi», anche sul computer. Senza abitudini la card non c'è.
- Una riga per abitudine: il titolo, «N di fila» (da 2 in su), ogni quanto e a che ora, le ultime 14 volte. **Un tocco apre la volta da fare**, nel foglio di sempre; chiudendolo il fuoco torna sulla riga.
- Dalla più frequente; a pari ritmo per ora e per titolo. Così completarne una non sposta le righe.
- Fino a cinque si vedono tutte; da sei in poi le prime quattro e «Mostra tutte (N)», che poi diventa «Mostra meno».
- Un'abitudine appena creata non ha ancora pallini: dice «Si comincia domani.», o quando.
- Settimana per settimana, con i pallini sotto i loro giorni, sono in [«Le tue settimane»](settimane.md) (P-013, passo 13.5).

## Che cosa è un'abitudine
Un'attività che si ripete **almeno una volta al mese** e ha la sua volta da fare: ogni giorno, dal lunedì al venerdì, ogni settimana, ogni due settimane, ogni mese. «Ogni tre mesi» e «Ogni anno» sono scadenze: restano in Agenda, perché quattordici pallini racconterebbero anni.

Una ripetizione eliminata, o a cui si toglie la regola, esce dall'elenco. I suoi completamenti restano nella storia, come tutti. Lo stesso una che finisce ([ripetizioni.md](ripetizioni.md), passo 21.2), dopo l'ultima volta; finché dura, la riga dice a che punto è: «Ogni lunedì · 18:00 · 3ª di 10».

## Quando una volta è fatta, mancata o da fare
- **Fatta in ritardo**: vale, finché non arriva quella dopo. La palestra del lunedì fatta di mercoledì è un pallino pieno; fatta il lunedì dopo, il primo lunedì è mancato e il secondo è fatto. È la stessa regola con cui nasce la volta dopo ([ripetizioni.md](ripetizioni.md)).
- **Fatta in anticipo**: vale per il suo giorno.
- **Da fare**: quella di oggi, o una rimasta indietro finché non arriva la prossima. È al più una, sempre l'ultima, e non interrompe niente.
- **Saltata** («Salta questa volta») o **spostata a mano**: il giorno da cui se ne va non ha nessun pallino, né pieno né vuoto. L'ha deciso chi la usa. Conta il giorno nuovo.
- **Di una che si conta da quando la si fa** ([ripetizioni.md](ripetizioni.md), passo 21.2) nessuna volta è mancata: finché non è fatta, quella dopo non comincia.
- **In vacanza** ([vacanza.md](vacanza.md)): i giorni in cui la serie si è fermata non hanno nessun pallino, come una volta saltata.
- **Mancata**: tutte le altre. Le volte prima della prima non ci sono.
- **Cambiando ogni quanto**, i pallini fatti restano. I mancati si ricavano dalla regola di adesso, e solo se torna con il giorno in cui è nata la volta dopo: se non torna, la regola di allora era un'altra, e Aura non inventa mancanze. Nel dubbio una volta non è mancata.

**«N di fila»** conta all'indietro dall'ultima fatta fino alla prima mancata, anche oltre i 14 pallini. Non dà punti e non è la serie dell'intestazione, che conta i giorni con almeno un'attività ([punti-e-serie.md](punti-e-serie.md)).

## Da dove viene la storia
Dai completamenti che Aura ha già (`stats.done`), che restano anche dopo «Svuota» e vanno sugli altri dispositivi con l'account. Per ogni volta servono due cose:

- **Di che serie è.** Lo dice l'id: la serie e il giorno (`3f2c…_20261211`; `Aura.tasks.partsOfId()`). La prima volta ha l'id della serie. Gli id «r-…», di quando quel giorno era già preso, si ritrovano rifacendo il conto con cui sono nati (`Aura.tasks.secondId()`), partendo da ogni volta conosciuta.
- **Per quale giorno era.** Nell'ordine: il campo `due` del completamento; il giorno dell'attività, se è ancora tra le completate; quello scritto nell'id; il giorno in cui è stata fatta.

**`due`** è un campo facoltativo in più nel completamento, nato con questo passo: c'è solo per una volta di una ripetizione quando il giorno non si capirebbe dal resto (la prima fatta in ritardo o in anticipo, una saltata o spostata). La versione dei dati resta la 9: una versione di prima dell'app lo tiene com'è, e la sincronizzazione lo porta sugli altri dispositivi. I completamenti di prima non ce l'hanno: per loro vale il resto dell'elenco, e la storia si vede dal primo giorno.

Nessun numero si tiene a mano: si ricava tutto ogni volta, quando la scheda si apre o quando attività, completamenti o giorno cambiano a scheda aperta. Con un'altra scheda aperta non si calcola niente.

## Due difetti trovati e corretti
- **Punti persi dopo «Svuota».** Completando in anticipo una volta spostata a mano, il suo giorno può toccare di nuovo a quella dopo. Se nel frattempo le completate erano state svuotate, la nuova prendeva lo stesso id, e completandola il suo evento copriva il primo: un completamento e i suoi punti in meno. Adesso un id vale come preso anche se ce l'ha solo un completamento (`nextId`).
- **«ora in Focus» senza motivo.** L'avviso «Modifiche salvate · ora in Focus» guardava solo la scheda aperta: modificando da «Torna: …» in Agenda un'attività di Focus, diceva che era finita lì anche se c'era sempre stata. Adesso lo dice solo se ha cambiato scheda davvero (`nowIn()` in `js/app.js`).

## Tastiera e lettore dello schermo
- Ogni riga è un pulsante: Tab ci passa, Invio apre il foglio. Il lettore dello schermo sente «Camminata 5 di fila Ogni giorno · 07:30 Fatta 12 volte su 13. Da fare oggi.»; i pallini, che dicono la stessa cosa, sono nascosti per lui.
- Fatta, mancata e da fare si distinguono dalla forma (pieno, vuoto, tratteggiato), non solo dal colore. Contrasto sul fondo della riga: almeno 3,39:1 (ne servono 3).
- Le righe sono alte almeno 64 px, «Mostra tutte» 44. Con il testo grande «N di fila» va sotto il titolo, se accanto non ci sta, e i pallini crescono finché c'è posto; a 320 px si stringono appena.
- Niente si muove: le righe restano le stesse da un disegno all'altro, così il fuoco non si perde.

## Tanti completamenti
Il calcolo costa 2,5 ms con 950 completamenti, 16 con 10.300 (quasi cinque anni a sei al giorno), 201 con 93.000. Le volte mancate si contano fino a 480 giorni indietro (`REACH`).

## Codice
- `js/habits.js`: `HABITS` (`dots` 14, `shown` 4, `streak` 2), `paceOf` e `isHabit` (quali), `timesOf` (le volte completate di ogni serie), `historyOf` (fatte, mancate e da fare), `streakOf`, `streakText`, `dotsText`, `histories(tasks, stats, today, whole)` (le abitudini con la loro storia; con `whole` tutta, per «Le tue settimane»), `list(tasks, stats, today)` (le righe pronte da disegnare). Niente DOM, niente localStorage.
- `js/ui-habits.js`: `init({ getState, isActive, openEdit })` restituisce `{ render(now), rowOf(id) }`. I pallini sono un SVG largo sempre quanto 14, così pochi e tanti hanno la stessa misura.
- `js/tasks.js`: `plainId`, `secondId`, `partsOfId`; `nextId`, `nextOccurrence` e `toggleDone` guardano anche i completamenti.
- `js/points.js`: `eventOf()`, il completamento con `due` quando serve, per `setDone`, `settle` e `rebuildStats`.
- `js/app.js`: `habitsCtl`, disegnato da `render()` e da `showTab()`; `nowIn()`; il fuoco che torna sulla riga in `onSheetClosed()`.
- `css/style.css`: `.habits__list`, `.habit`, `.habit__dot`, `.habits__more`.

## Test
- `tests/habits.test.js`: quali attività sono abitudini; in ritardo, in anticipo, saltate, spostate, mancate, da fare da giorni; la prima volta fatta in ritardo; gli id «r-…» delle volte anticipate a mano; la regola cambiata; ogni due settimane e ogni mese; di fila oltre i 14 pallini; ognuna con le sue, anche dopo «Svuota» e con i completamenti di prima, senza `due`; quando `due` si scrive; l'id che non si ripete dopo «Svuota»; testi e ordine; 36 storie a caso, uguali al conto fatto giorno per giorno.
- `tests/ui-habits.test.js`, con una pagina finta: la card nascosta, le righe e i pallini, il tocco, «Mostra tutte», le righe che restano le stesse, niente calcoli a scheda chiusa.
- `tests/sync.test.js`: `due` arriva sull'altro dispositivo, e le abitudini sono uguali anche dopo «Svuota».

## Da verificare sull'iPhone
1. In Motivazione, «Le tue abitudini» dice il vero per un'attività che si ripete da un po': fatte, mancate, di fila.
2. Completala da Focus e torna in Motivazione: il pallino tratteggiato è diventato pieno.
3. Tocca una riga: si apre quella da fare. Chiudi: sei ancora in Motivazione, nello stesso punto.
