# Scegliere più attività insieme (passo 20.2 realizzato, gratuito; da provare sull'iPhone)

Passo 20.2 di [P-020](../../docs/proposte/P-020.md). Per spostare cinque attività bisognava aprirle una per una. Adesso si scelgono, e in un tocco si completano, si spostano, si mettono in una lista o si eliminano tutte insieme.

Le regole pure sono in `js/pick.js` (`Aura.pick`), la parte che tocca la pagina in `js/ui-pick.js` (`Aura.pickUI`), i giorni e il calendario del foglio in `js/ui-days.js` (`Aura.daysUI`).

## Da dove si comincia
- **«Scegli più attività»**, in fondo a Focus e, in Agenda, in fondo al giorno. Con la settimana, sul computer, è nella riga in alto. Compare con almeno due attività da fare.
- **Sul computer** basta Ctrl (⌘ sul Mac) e un clic su una card: si comincia con quella già scelta.
- **«In ritardo»** fa vedere tutte le sue, anche quelle dietro «Mostra le altre»; smettendo torna com'era.

## Mentre si sceglie
- **Un tocco su una card la sceglie**, o la toglie: dovunque si tocchi, anche sul cerchio. Intanto non si apre, non si completa, non si scorre e non si trascina.
- **«Tutte»**, accanto al titolo di ogni sezione con almeno due attività, le prende in una volta; quando ci sono già tutte diventa «Nessuna».
- **In basso una barra** dice quante sono e quanto durano insieme («3 scelte · 1 h 20 min»). Sul telefono sta al posto delle schede e di «Nuova attività».
- **Non si scelgono** le completate, le cose delle liste da spuntare e quelle di «La tua giornata»: intanto non rispondono.
- **Se intanto un'attività cambia**, perché è stata completata o eliminata altrove, dalle scelte se ne va da sola.
- **Si smette** con la ×, con Esc o cambiando scheda. Non cambia niente, e niente si salva: riaprendo Aura non si sta scegliendo.

## Che cosa se ne può fare
- **«Fatte»**: come toccare il cerchio di ognuna. Gli stessi punti, la volta dopo di quelle che si ripetono, una festa sola.
- **«Sposta»**: gli stessi sette giorni di «Rimettiamoci in pari» ([in-pari.md](in-pari.md)), ognuno con quanto è già pieno, poi «Senza data» e «Altro giorno», con il calendario.
  - Quelle che si ripetono hanno sempre un giorno: con «Senza data» restano dove sono, e il pulsante lo dice prima.
  - Spostando a oggi un'attività con un'ora già passata, l'ora se ne va, e l'avviso lo dice.
  - Lo dice anche di quelle con una scadenza ([scadenze.md](scadenze.md)): «3 attività a mer 13 · 2 scadono prima», «2 attività senza data · 1 senza più scadenza».
  - **«In cima»** (passo 20.3) le mette prima delle altre del loro giorno, nell'ordine in cui si sono toccate ([ordine.md](ordine.md)). Quelle con un'ora e quelle sotto «In scadenza» non si muovono, e il pulsante lo dice; se sono tutte così non c'è.
- **«Lista»**: una riga per ogni lista, con quello che ha da fare, e «Nessuna lista». Dove sono già tutte c'è una spunta. Senza liste il pulsante non c'è.
- **«Elimina»**: restano trenta giorni in «Eliminate di recente» ([eliminate.md](eliminate.md)). Se tra loro ce n'è una che si ripete, l'avviso dice che non si ripete più.
- **Dopo**, si smette di scegliere, le card vanno al loro posto e si illuminano, e un avviso dice che cosa è cambiato: «3 attività a domani», «Eliminate 4 attività». Conta solo quelle cambiate davvero; se erano già tutte lì lo dice, e si continua a scegliere.

## «Annulla»
Rimette ogni attività com'era, i punti e le ripetizioni compresi. Se intanto una è cambiata, riprende solo quello che l'azione aveva cambiato; se è stata completata, eliminata o spostata ancora, resta com'è.

## Tastiera e lettore dello schermo
- **Esc** smette, **Ctrl+A** (⌘A) le prende tutte, **Maiuscole e un clic** prendono anche quelle in mezzo. Sono tra le scorciatoie ([computer.md](computer.md)).
- Ogni card diventa una casella, con il suo titolo e l'ora: si sente se è scelta. Il numero nella barra si sente quando cambia.
- La barra è una zona a parte, «Con le attività scelte»: ci si arriva con Tab dopo le card.
- Cominciando, il fuoco va sulla prima card che si vede; smettendo resta sulla card, o torna al pulsante da cui si era cominciato.

## I dati
Nessun dato nuovo: quali sono scelte non si salva. Le azioni scrivono quello che scriverebbero una per volta, e così arrivano agli altri dispositivi.

## Codice
- `js/pick.js`: `toggle`, `toggleAll`, `range`, `keep` (che cosa è scelto); `complete`, `move`, `setList`, `remove`, `revert` (le azioni e il ritorno, sopra `Aura.points` e `Aura.catchUp`); `barText`, `cardLabel`, `weekLabel`, `allText`, `sheetTitle`, `noDay`, `doneText` (le parole).
- `js/ui-pick.js`: `init(ctx)` restituisce `{ active, render, leave }`. Le card sono quelle di sempre: `render()`, dopo ogni disegno, dà loro l'aspetto e il ruolo di una casella; i clic si prendono in fase di cattura, prima della card.
- `js/ui-days.js`: le caselle dei giorni e il calendario, usati anche da «Rimettiamoci in pari» (`js/ui-catchup.js`).
- `js/app.js`: `pickCtl`, `canPick()`, `completeMany()`; `js/ui-agenda.js` chiama `drawn()` dopo ogni disegno, e non fa trascinare mentre si sceglie.

## Test
- `tests/pick.test.js`: le scelte, le azioni, «Annulla» e le parole.
- `tests/ui-pick.test.js`: cominciare, scegliere con il tocco, il mouse e i tasti, la barra, il foglio, il fuoco. In `tests/ui-agenda.test.js` quello che serve dall'Agenda, in `tests/computer.test.js` e `tests/ui-computer.test.js` le scorciatoie.

## Da verificare sull'iPhone
- In fondo a Focus, «Scegli più attività»: sceglierne tre, «Sposta», «Domani», poi «Annulla».
- «Tutte» accanto a «In ritardo», e «Fatte»: una festa sola, con i punti di tutte.
