# Le cose da spuntare dette a parole (passo 16.3 realizzato, gratuita; da provare sull'iPhone)

Passo 16.3 di [P-016](../../docs/proposte/P-016.md). La spesa ([da-spuntare.md](da-spuntare.md)) si scriveva solo nel suo campo, con le virgole. Adesso **si dice, come viene**: «latte pane e uova nella spesa», «comprare il latte», «è finito il caffè», «ho preso il pane», «che cosa manca?». Vale nel campo della lista, in «Nuova attività», nella chat con Aura e con Siri, e dettando non servono le virgole.

Lo capiscono delle regole dentro l'app: niente internet, niente intelligenza artificiale, niente da pagare, anche con l'assistente spento.

Le regole stanno in `js/spoken.js` (`Aura.spoken`, senza DOM), con i test in `tests/spoken.test.js`. Le parole della spesa sono quelle dei reparti ([reparti.md](reparti.md)).

## Che cosa si può dire
| Per | Si dice |
|---|---|
| Aggiungere | «latte, pane e uova nella spesa», «metti il burro nella lista della spesa», «calzini in valigia», «comprare il latte», «mi serve il sale», «è finito il caffè», «siamo senza pane», «latte pane uova»; dal passo 16.4 anche «aggiungi le solite cose», «la solita spesa» ([le-solite.md](le-solite.md)) |
| Spuntare | «ho preso il latte», «spunta le uova», «il pane ce l'ho», «ho messo i calzini», «ho fatto la spesa», «ho preso tutto nella spesa tranne il latte» |
| Togliere | «togli il pane dalla spesa», «non serve più il latte», «togli le spuntate dalla spesa», «svuota la spesa» |
| Spostare | «sposta il latte nella lista Casa» |
| Chiedere | «che cosa manca nella spesa?», «cosa devo comprare?», «cosa devo mettere in valigia?», «c'è il latte?», «ho preso le uova?» |
| Continuare | «e anche il burro», «e le uova», «e il pane?», entro dieci minuti dalla frase di prima |

- **La lista si può dire** con «nella lista Spesa», «alla spesa», «in valigia», «dallo zaino». Una parola che lo cambia ne fa un altro posto: «nella valigia di Luca».
- **Anche non dirla**: quello che si compra va nella lista della spesa, e dopo una frase sulla valigia, o con la valigia aperta in Focus, «aggiungi il costume» va lì. «Che cosa manca?» parla della lista appena nominata, o di quella in Focus.
- **Un nome trova la sua cosa anche se non è uguale**: «il pane» è «Pane integrale», se ce n'è uno solo. Se sono di più Aura chiede: «Quale «Yogurt»?»

## Come divide i nomi
- **Le virgole dividono sempre.** Nella spesa e nella valigia anche la «e», gli articoli, le quantità e le parole che Aura conosce: «il latte le uova», «due litri di acqua sei uova», «sale grosso farina 00».
- **Una cosa di più parole resta intera**: «carta da forno», «prosciutto cotto», «yogurt alla fragola», «mele rosse e verdi», «ravioli ricotta e spinaci», «tonno sott'olio».
- **Le quantità restano nel nome**, gli articoli no: «il latte» è Latte, «un chilo e mezzo di pane» resta com'è detto.
- **Nelle altre liste da spuntare** dividono solo le virgole, come prima: «Guerra e pace» è un libro solo.

## Quando è la spesa e quando no
Nel dubbio resta un'attività: la si sposta in un attimo, mentre una faccenda finita tra le cose da comprare non avviserebbe più.
- **Con un giorno, un'ora, una scadenza, una ripetizione o un avviso** è sempre un'attività: «comprare il latte domani», «latte entro venerdì», «latte nella spesa di domani alle 18». Senza dire la lista lo è anche con una durata: «pane 45 minuti».
- **Senza dire la lista** valgono solo i nomi che Aura conosce, da soli o con una parola che dice come sono: «birra artigianale», «detersivo per la lana». «Pizza con gli amici», «latte alla nonna», «pasta per 4», «crocchette al gatto», «mele da raccogliere» e «carta di credito» restano attività.
- **Quello che si prende anche fuori** («un caffè», «gelato», «pizza e birra») e le medicine («prendere le vitamine») vogliono «comprare», «serve» o la lista.
- **Una parola sola** come «latte» vale con Siri e nella chat, dove la frase è finita; in «Nuova attività» resta un titolo.
- **Un'attività con quel nome viene prima**: con «Comprare il latte» tra le attività, «ho preso il latte» parla di quella.
- **Con la lista detta** va bene tutto: «lampadina nella spesa».

## Dove
- **Nel campo della lista**: si scrive, o si detta con il microfono della tastiera, e la riga sotto dice dove sono finite. Qui si aggiunge e basta.
- **In «Nuova attività»**, scrivendo nella frase, sotto si legge subito che cosa diventa: «Capito: 3 cose nella lista «Spesa»: Latte, Pane e Uova». In fondo al foglio ci sono gli stessi nomi, finché non si sceglie un giorno. Con una nota è una cosa sola, perché la nota è di quella.
- **Nella chat con Aura** risponde l'app, senza il server: «In «Spesa» ho messo Latte e Pane», con «Annulla» sulla riga. Se «Aggiungere attività da solo» è spento, prima chiede.
- **Con Siri** la frase si fa appena si apre l'app, anche con l'assistente spento, e lo dice un avviso solo per tutte: «Da Siri: in «Spesa» ho messo Farina, Sale e Burro. Ho spuntato Latte», con «Annulla». Se «Aggiungere attività da solo» è spento, un'aggiunta si apre nel foglio. «Che cosa manca nella spesa?» apre la lista in Focus, o la risposta di Aura se l'assistente è acceso. Vale lo stesso per le frasi che arrivano da Claude.
- **Svuotare una lista** chiede sempre prima: «Svuoto «Spesa»? Ci sono 6 cose.»
- **Se la «Spesa» non c'è ancora**, «latte nella spesa» detto ad Aura o a Siri la crea, da spuntare. Una «Spesa» che c'è già e non è da spuntare riceve un'attività, come prima.

Spuntare, togliere e spostare si fanno subito perché si torna indietro con un tocco. «Completare ed eliminare: sempre con il tuo tocco», nel foglio dell'assistente, adesso dice «attività»: per quelle non cambia niente.

## Dati e privacy
- **Nessun dato nuovo**: sono le stesse cose da spuntare, con lo stesso backup e la stessa sincronizzazione. Sul server non cambia niente.
- **Una frase scritta sulle cose da spuntare non lascia l'app.** Una registrazione fatta con il microfono della chat va al server per diventare testo, come tutte ([assistente.md](assistente.md)); una frase detta a Siri passa dalla sua casella ([promemoria-e-siri.md](promemoria-e-siri.md)).
- **Nella memoria breve dell'assistente** resta quante cose sono cambiate, mai i nomi: quella va al server con la frase dopo.
- In «Cosa ha fatto l'assistente» non compaiono: lì ci sono le attività.

## Accessibilità
- L'avviso per Siri e le righe della chat si leggono da soli. Dopo un pulsante il fuoco passa ad «Annulla», o alla frase dell'esito.
- In «Nuova attività» si sente quante cose diventano; i nomi, che cambiano a ogni lettera, si leggono andandoci sopra.
- **Un avviso lungo con il testo molto grande** resta sullo schermo: il pulsante va sotto, e il testo prende tutta la riga. Vale per ogni avviso dell'app.

## Codice
- `js/spoken.js`: `names(testo, lista)` divide in nomi; `explicit(testo, liste, adesso)` dice per intero la lista sottintesa («comprare il latte» → «… nella lista «Spesa»»), per le regole che conoscono le liste; `read(testo, …)` capisce che cosa si chiede (`ask`, `add`, `got`, `drop`, `move`, `has`); `apply(stato, ordine)` lo fa; `follow(frasi, stato)` ne fa più di una di seguito; `takeBack()` è «Annulla». Il resto sono le frasi di Aura.
- `js/ui-checklist.js` (`obey`, `follow`) salva e tiene pronto «Annulla»; `js/ui-assistant.js` è la chat; `js/app.js` (`takeThings`, `tellThings`) è la casella di Siri; `js/phrase.js` è la frase di «Nuova attività».
- `js/nlp.js`: `isVerb()` distingue «comprare» da «birre», «solare» e «mare»; «sale fino» e «zucchero fino» non dicono fino a quando.
- **Per far capire una parola in più** basta la voce del suo reparto in `js/aisles.js`; un modo di dire nuovo sta negli schemi all'inizio di `js/spoken.js`. Per tutti e due, un esempio in `tests/spoken.test.js`.

## Che cosa non fa
- «Annulla» e «rimetti tutto» non si dicono: ci sono i pulsanti.
- Capisce l'italiano. Un nome che non conosce vale solo con la lista detta, e senza una virgola resta attaccato a quello vicino.
- Quello che aggiunge l'intelligenza artificiale, per una frase che queste regole non capiscono, segue la strada di prima ([da-spuntare.md](da-spuntare.md)).

## Risultati
Prove del 26 dicembre 2026 in Chromium 158 con Playwright 1.63, con l'orologio finto (giovedì 17 dicembre 2026) e un server finto per la chat e per Siri. WebKit qui non c'è: Safari, la tastiera e la dettatura vanno provate sull'iPhone.
- **Le frasi**: 938 cose vere, ognuna detta in 18 modi. Su 16.692 frasi Aura ne capisce 16.625; le altre 67 sono quasi tutte quelle che da sole restano attività apposta, come un gelato o le medicine. Altre 139 stanno sul confine e sono state lette una per una.
- **Dividere senza virgole**: 3.000 frasi con da tre a sei cose prese a caso, una dopo l'altra. Ne divide bene il 98,3%.
- **Usarla**: 84 controlli in ogni prova, al telefono con il dito e al computer con il mouse e la tastiera, nei due temi; al telefono anche con il testo a 23 px. Il campo, «Nuova attività», la chat, Siri con l'assistente acceso e spento, una lista che nasce, una piena, senza rete; ogni «Annulla».
- **Le misure**: 350 controlli con il testo a 17 px nei due temi, e a 23 e 28 px, su dieci schermi da 320 × 568 a 1920 × 1080 px. Trovati e corretti così un avviso lungo che con il testo a 28 px usciva da uno schermo piccolo, e due pulsanti del foglio «Promemoria e Siri» alti 40 px, adesso 44.
- **Accessibilità**: 33 controlli in ogni prova, al telefono e al computer, nei due temi, anche con il testo grande. axe-core 4.10.2: nessuna violazione.
- **I tempi**: con 150 attività e 300 cose, su un processore quattro volte più lento, una lettera scritta in «Nuova attività» costa 14 ms se la frase è della spesa e 4 se no (3 nella versione 79), e una risposta della chat 76. Una frase sulle cose da spuntare non manda niente al server.
- **Il resto dell'app** è uguale alla versione 79: 96 schermate su 96, nei due temi e da 320 a 1440 px, e 416 controlli su 416 al telefono. La lista da spuntare e i reparti superano ancora tutte le loro prove. Cambiano, apposta, i testi di «Le tue liste» e del foglio dell'assistente, il foglio «Promemoria e Siri» e quello che «Nuova attività» dice quando nel titolo ci sono più cose.
- **I test**: `tests/spoken.test.js` (26) sulle regole; `tests/nlp-frasi.test.js`, `tests/phrase.test.js`, `tests/checklist.test.js` e `tests/aisles.test.js` per quello che usano; `tests/ui-checklist.test.js`, `tests/ui-assistant.test.js` e `tests/ui-lists.test.js` sulla pagina. In tutto 42 in più.

## Da provare
Sull'iPhone:
1. Focus, «Spesa»: il campo, il microfono della tastiera e «latte pane uova e detersivo per i piatti», senza dire le virgole. Sono quattro cose.
2. «Ehi Siri, Aura», «latte e pane nella spesa»; poi aprire Aura. Le cose ci sono già, e l'avviso lo dice con «Annulla».
3. Ancora Siri, al supermercato: «ho preso il latte», e «che cosa manca nella spesa?».
4. La chat con Aura: «è finito il caffè», poi «e anche lo zucchero», poi «togli il caffè».
5. «Nuova attività», nella frase: «comprare il latte» dice «Capito», «comprare il latte domani» resta un'attività.
6. La prossima spesa vera, detta come viene: quali nomi divide male, e quali frasi prende per un'attività o viceversa.

Sul computer:
7. Il campo della lista e «Nuova attività» con la tastiera, e la chat.
