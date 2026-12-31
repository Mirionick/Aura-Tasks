# «Completate» (passo 12.1 realizzato, gratuito; da provare sull'iPhone)

Passo 12.1 di [P-012](../../docs/proposte/P-012.md): in fondo a Motivazione, tutte le attività completate, divise per giorno. Prima erano un elenco solo, senza giorni, e anche da chiusa la sezione si ridisegnava tutta a ogni tocco: dopo un anno Aura diventava lenta.

Regole pure in `js/history.js` (`Aura.history`), con i test in `tests/history.test.js`; la sezione in `js/ui-history.js` (`Aura.historyUI`), con i test in `tests/ui-history.test.js`. In `index.html` la sezione `#history`. In Focus resta «Completate oggi», che ha solo quelle di oggi.

## Com'è
- **Chiusa**, con il numero. Un tocco la apre; senza attività completate non c'è.
- **Un giorno alla volta**: «Oggi», «Ieri», «Martedì 15 dicembre», con l'anno se non è questo; accanto, quante attività e quanto tempo. Il giorno è quello in cui sono state completate, non quello per cui erano previste.
- **Trenta per volta**, a giorni interi: poi «Mostra altre», che aggiunge i giorni prima. La pagina resta dov'è, e il fuoco va al titolo del primo giorno nuovo.
- Le card sono quelle di sempre: si toglie la spunta, si modifica, si elimina. Nel foglio, «Fai di nuovo» ne prepara una uguale, da fare ([si-ricorda.md](si-ricorda.md)). Sul computer stanno su due colonne.
- Chiudendola si ricomincia dai giorni più recenti.

## Da «Cerca»
Un risultato completato ([cerca.md](cerca.md)) apre la sezione dove sta la sua card. Se è lontana, l'elenco **comincia dal suo giorno**, e in cima c'è «Mostra le più recenti»: arrivare a un'attività di un anno fa non costa più che a una di ieri. Un'attività completata, eliminata o arrivata da un altro dispositivo nel frattempo non sposta il giorno da cui si guarda.

## «Svuota»
Chiede prima, nella pagina: «Eliminare 151 attività completate? Spariscono da qui e dall'Agenda. Per trenta giorni le riprendi da «Eliminate di recente», nelle Impostazioni. Punti, serie e abitudini restano.» (P-019, passo 19.3; [eliminate.md](eliminate.md)). Con l'accesso fatto dice «anche sugli altri dispositivi». Il numero è quello di tutte, non solo di quelle mostrate. Dopo «Elimina» c'è ancora «Annulla» nell'avviso, come per ogni eliminazione. Fino alla versione 59 bastava un tocco per eliminare la storia di un anno, con pochi secondi per ripensarci.

## Perché è veloce
- `render()` di `app.js` passa da qui a ogni tocco. A sezione chiusa scrive solo il numero; aperta, legge e costruisce solo il pezzo che si vede. Un test conta quante attività legge.
- Le card si costruiscono nell'istante in cui la sezione si apre, prima dell'animazione, e se ne vanno quando si chiude.

Quanto costa una spunta in Focus, in millisecondi (codice e disegno insieme; Chromium 158 con il processore rallentato di quattro volte, 390 × 844):

| Attività completate | Versione 59 | Adesso |
|---|---|---|
| nessuna | 107 | 121 |
| 500 | 394 | 127 |
| 2.000 (circa un anno) | 1.256 | 206 |
| 5.000 | 3.164 | 243 |

Il poco che cresce ancora è il salvataggio, che riscrive tutti i dati.

## Test
- `tests/history.test.js`: i giorni, con la mezzanotte e il cambio dell'ora; i pezzi a giorni interi; da un giorno in poi, anche se quel giorno non ha più niente; quante attività si leggono; i titoli; la conferma di «Svuota».
- `tests/ui-history.test.js`: chiusa non costruisce card; «Mostra altre» e il fuoco; che cosa resta dopo una modifica e dopo la chiusura; l'arrivo da «Cerca»; «Svuota» con la domanda, «Annulla» e un salvataggio non riuscito.
