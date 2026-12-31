# «Il tuo anno» (passo 18.1 realizzato, gratuito; da provare sull'iPhone)

Passo 18.1 di [P-018](../../docs/proposte/P-018.md). Aura sapeva com'è andata una settimana ([settimane.md](settimane.md)), non un anno. Adesso c'è una pagina sola con tutto quello che si è completato: in cima il cielo dell'anno, sotto i numeri e i momenti da ricordare.

Regole pure in `js/year.js` (`Aura.year`), con i test in `tests/year.test.js`; il foglio in `js/ui-year.js` (`Aura.yearUI`), con i test in `tests/ui-year.test.js`. In `index.html` il foglio `#year-sheet`.

## Dove si apre
- **In Motivazione**, dalla riga in fondo a «I tuoi numeri»: «Il tuo 2026 1205 attività · 129 h 30 min di focus». C'è tutto l'anno, da dieci attività completate in su: prima non avrebbe niente da raccontare.
- **Dalla striscia di Focus**, quando Aura lo propone (qui sotto).

A gennaio la riga resta sull'anno appena finito; da febbraio passa a quello nuovo, appena ha dieci attività. Con più di un anno da raccontare, nella testata ci sono due frecce, e vanno bene anche ← e → della tastiera; un anno con meno di dieci attività si salta.

## Che cosa c'è
Solo quello che c'è stato: una parte senza niente da dire non si vede. **Niente confronti con altri anni, niente traguardi mancati.**
- **Il numero** delle attività completate, e in quanti giorni diversi. Finché l'anno corre, «Finora in 187 giorni diversi.» Chi ha cominciato dopo gennaio legge anche da quando: «In 48 giorni diversi, da lunedì 9 novembre.»
- **Il cielo**: una stella per ogni attività completata, nella colonna del suo mese, e una stella più grande per ogni mese, più in alto quante più attività ha; una linea le unisce, e il mese più pieno ha le quattro punte. Lo stesso anno ha sempre lo stesso cielo: il posto di una stella dipende dal giorno, come in «La tua settimana». Al massimo trenta stelle per giorno; con poche attività sono più grandi, con più di 1500 si fanno più piccole, così quelle dei mesi si vedono sempre. Con un mese solo la stella grande non c'è: non avrebbe con che cosa confrontarsi.
- **I riquadri**: il tempo di focus, con quanti film ci starebbero («Il tempo di 65 film», due ore l'uno); la serie più lunga dentro l'anno, da tre giorni in su, con le date e contando i giorni riparati; i punti guadagnati, con il livello di adesso.
- **«I momenti più pieni»**: il giorno, la settimana e il mese con più attività. A parità vince il primo; uno solo non è «il più pieno», e non si dice.
- **«Quando completi di più»**, da venti attività in su: una colonna per giorno della settimana, e una frase con il giorno, se uno batte tutti, e la parte del giorno. Mattina dalle 5, pomeriggio dalle 12, sera dalle 18, notte dalle 23; se nessuna arriva a due attività su cinque, «Hai completato un po' a tutte le ore.»
- **«Le abitudini più tenute»**: le cinque [abitudini](abitudini.md) fatte più volte, da tre in su.
- **«Per lista»**, come nelle settimane; senza [liste](liste.md) la parte non c'è.
- **Il saluto**, dal 27 dicembre: «Buon 2027! Grazie di aver passato il 2026 con me.» A gennaio, sull'anno appena finito, «Il 2026 resta qui, quando vuoi riguardarlo.» Negli altri mesi non c'è.

## Quando Aura lo propone
**Una volta sola, dal 27 dicembre al 15 gennaio**, alla prima apertura buona: la striscia di Focus dice «Il tuo 2026» e «Rivediamolo», e il volto saluta. Un tocco apre il foglio.
- Solo a chi ha abbastanza da rivedere: almeno 30 attività completate, in almeno 14 giorni diversi.
- Viene prima della settimana scorsa e di quelle in ritardo, che possono aspettare un'altra apertura; dopo la presentazione e la domanda della sera ([aura-volto.md](aura-volto.md)).
- Come le altre proposte, dopo 10 minuti se ne va da sola e lascia subito il posto a un'attività al suo momento.
- C'è anche senza l'assistente. Non passa dal server e non manda notifiche.

La guida ha la sua voce, «Riguardare il tuo anno», quindi rispondono anche Aura, Siri e «Cerca»: «come rivedo il mio 2026?», «posso vedere l'anno scorso?» ([guida.md](guida.md)).

## Da dove vengono i numeri
Dal registro e dalle abitudini, ogni volta che il foglio si apre: niente si tiene a parte. Quindi gli anni di prima ci sono già, «Svuota» non toglie niente, e la somma dei mesi è il totale. Con il foglio aperto, un completamento fatto altrove si vede subito. Guardarlo non cambia nessun dato, e niente parte verso internet.

**`yearOn`** in `aura-tasks:prefs`, campo `avatar`: il giorno in cui Aura ha proposto un anno l'ultima volta. Come tutte le preferenze, resta sul dispositivo: è fuori dal backup e dalla sincronizzazione. La versione dei dati resta la 9.

## Accessibilità
- La riga è un pulsante che apre un foglio. Aprendolo il fuoco va sul titolo; dopo «Chiudi» si arriva alla pagina, che scorre con le frecce ↑ e ↓, «Fine» e gli altri tasti. Le frecce si chiamano «Anno prima» e «Anno dopo», e ai due capi restano raggiungibili (`aria-disabled`).
- Il cielo è una frase: «Il cielo del tuo 2026: 1205 attività. Gennaio 51, febbraio 90…». Cambiando anno il lettore dello schermo dice quale e i suoi numeri. Quello che il cielo mostra si legge anche nelle parole sotto.
- Le scritte sul cielo hanno almeno 4,5:1 anche nel punto più chiaro. Con «Aumenta contrasto» almeno 7:1, e le stelle più tenui e la linea dei mesi si vedono bene ([accessibilita.md](accessibilita.md)). Con i temi a contrasto elevato di Windows il cielo resta com'è, come quello della settimana; la riga ha un bordo.
- Il cielo si accende con la sola trasparenza. Con «Riduci movimento» è già acceso, e un altro anno compare senza scivolare.

## Tanti dati
A processore rallentato quattro volte il foglio si apre in circa 120 ms con 1.200 attività, e in circa 200 con 9.000. Le stelle non sono un elemento l'una: stanno in tre tracciati, uno per luminosità.

## Codice
- `js/year.js`: `yearsOf`, `startYear`, `move` (quali anni), `entry` (la riga in Motivazione), `isDue` e `stripText` (se e come proporlo), `gather`, `monthsOf`, `longestRun` (che cosa c'è stato), `sky`, `pathOf` (il cielo), `tiles`, `moments`, `partsOf`, `partText`, `whenChart`, `habitRows`, `closing`, e `describe()`, l'anno pronto da disegnare. Le scelte sono in `YEAR`. Niente DOM, niente localStorage.
- `js/ui-year.js`: `init({ getState, openSheet, closeSheet, setupSheet, setAutofocus })` restituisce `{ open(now), render(now) }`.
- `js/motivation.js`: `scatter(day, order)`, il posto di una stella, uno solo per la settimana e per l'anno. `js/weeks.js`: `listRows()` vale per un periodo qualsiasi. `js/ui-weeks.js`: `chartOf()` e `listOf()`, che disegnano anche qui.
- `js/avatar.js` e `js/ui-avatar.js`: il momento «year» della striscia.
- `css/style.css`: `.year-open`, `.year-sheet`, `.year-hero`, `.year-stars`, `.year-tiles`, `.year-rows`, `.year-end`; i colori sono quelli del cielo della settimana (`--sky-…`).

## Test
- `tests/year.test.js`: quali anni, anche con giorni nel futuro e anni vuoti in mezzo; la riga; quando proporlo, e una volta sola; i mesi, anche in un anno bisestile; il cielo, con una stella per attività nella colonna del suo mese, sempre lo stesso, e più piccole quando sono tantissime; la serie, con i giorni riparati e a cavallo dell'anno; i momenti, a parità e da soli; la parte del giorno; le abitudini; il saluto; registri a caso, in cui l'anno è la somma dei suoi giorni e il cielo ha tante stelle quante attività.
- `tests/ui-year.test.js`, con un foglio finto: che cosa mostra, le parti vuote, le frecce e i tasti, i due capi, quando si ridisegna, quando si chiude da solo.
- `tests/avatar.test.js`: la proposta nella striscia, l'ordine e quando se ne va. `tests/ask.test.js`: le domande.

## Da verificare sull'iPhone
1. In Motivazione, in fondo a «I tuoi numeri», tocca «Il tuo 2026»: il cielo si accende, e i numeri dicono il vero.
2. Scorri fino in fondo: è fluido, e il cielo non ha strisce chiare sopra tirando giù la pagina.
3. Dal 27 dicembre al 15 gennaio, aprendo Aura: in Focus «Il tuo 2026 · Rivediamolo», una volta sola.
