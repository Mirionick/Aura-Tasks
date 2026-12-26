# Le solite cose (passo 16.4 realizzato, gratuita; da provare sull'iPhone)

Passo 16.4 di [P-016](../../docs/proposte/P-016.md). La spesa è quasi sempre la stessa: ogni settimana si riscrivono latte, pane e uova. Adesso, in una lista da spuntare ([da-spuntare.md](da-spuntare.md)), **sotto il campo c'è una riga con le cose che tornano sempre e adesso non sono in lista**: un tocco le rimette.

Aura le impara da sola, dalle volte in cui si spuntano. Niente internet, niente intelligenza artificiale, niente da pagare.

Le regole stanno in `js/usual.js` (`Aura.usual`, senza DOM), con i test in `tests/usual.test.js`; la riga in `js/ui-usual.js`.

## Quali sono
- **Quelle spuntate almeno due volte**, in giorni diversi, che adesso non sono da prendere. Vale per ogni lista da spuntare: anche la valigia si rifà così.
- **Prima quelle che di solito a quest'ora mancano**: il pane di ogni tre giorni dopo due, il latte di ogni settimana dopo cinque. Tra queste, le più spuntate davanti.
- **Poi quelle prese da poco**, e in fondo quelle che si è smesso di prendere: saltate tre volte, mentre il resto della lista andava avanti. Dopo quattro volte e mezzo anno spariscono.
- **Una vacanza non conta**: se per un mese non si spunta niente, al ritorno mancano ancora tutte.
- **Quella appena spuntata** non si propone per mezza giornata: è già nel carrello.
- **Dieci per volta.** Rimessa una, un'altra prende il suo posto.

## La riga
- **Un tocco** mette la cosa in lista, con il suo reparto e il nome dell'ultima volta: «6 uova» torna «6 uova». Il pulsante resta lì, con la spunta, e **un altro tocco la ritoglie**.
- **Le altre non si spostano** mentre si sceglie. Quelle messe in lista lasciano il posto tutte insieme, un momento dopo l'ultimo tocco, come le righe spuntate.
- **Sul telefono** scorre di lato, come quella delle liste; sul computer va a capo. Un nome lunghissimo si accorcia con i puntini.
- **Se non c'è niente di solito**, la riga non c'è: compare dalla seconda spesa.

## Per non vederla più
Una cosa che torna ha nel suo foglio, dai tre puntini, l'interruttore **«Tra le solite cose»**, con ogni quanto torna: «Di solito torna ogni settimana». Spento, Aura non la propone più; si riaccende dallo stesso posto.

## A parole
**«Aggiungi le solite cose»**, «la solita spesa», «metti le solite cose e il burro»: nella chat con Aura e a Siri, come le altre frasi sulla spesa ([a-parole.md](a-parole.md)).
- **Nella spesa entrano solo quelle che di solito a quest'ora mancano**: il latte preso ieri c'è ancora.
- **Nelle altre liste entrano tutte**: «metti le solite cose in valigia» la rifà intera, anche se si è partiti la settimana scorsa.
- «Annulla» le toglie. Se non ne manca nessuna, o se Aura non le conosce ancora, lo dice.

## Mentre si spunta
- **Lo schermo resta acceso**, come nel focus, fino a cinque minuti dopo l'ultima cosa spuntata: tra una corsia e l'altra non c'è da sbloccare il telefono. Dove il browser non lo permette, o con la batteria scarica, si spegne come sempre.
- **Un'attività con un giorno in quella lista**, come «Fare la spesa, sabato alle 10», dice quante cose ci sono da prendere: «Spesa · 12 cose». Un tocco lì apre la lista.

## Dati
- **`past`** nella cosa, facoltativo: quando è stata spuntata le altre volte, al massimo le ultime sei. Due spunte a meno di mezza giornata sono una sola.
- **Una volta conta** quando la cosa torna da prendere, o se ne va: riscritta, con «Rimettile tutte», con «Togli le spuntate», con «Elimina». Una spunta tolta con un tocco entro mezza giornata era uno sbaglio, e non conta.
- **`usual: false`**, facoltativo: non va proposta.
- **Di una cosa tolta resta un ricordo**, come già per il reparto scelto a mano ([reparti.md](reparti.md)): il nome, il reparto e quelle date, senza la nota. Si tiene solo se è stata spuntata almeno una volta. Non si vede e non si conta da nessuna parte, e in una lista piena è il primo a lasciare il posto.
- **Per dimenticare tutto** basta eliminare la lista, o spegnere «Da spuntare».
- La versione dei dati resta la 9.

## Backup, sincronizzazione e privacy
- Le volte vanno nel backup e, con l'accesso, nella sincronizzazione, con la loro cosa. Sul server non cambia niente. Se la stessa cosa è stata spuntata su due dispositivi prima di sincronizzarli, valgono le volte di tutti e due ([sincronizzazione.md](sincronizzazione.md)).
- **I testi sulla privacy lo dicono**: «Sul telefono» spiega che Aura ricorda le ultime volte anche di una cosa tolta, e quelli dell'account e del backup le nominano.
- All'assistente non va niente: le frasi sulle solite cose le capisce l'app.

## Accessibilità
- La riga è un gruppo con il suo nome, «Le solite», e ogni pulsante dice se la cosa è già in lista. Un tocco si sente: «Aggiunto: Latte», «Tolto: Latte».
- **Con la tastiera** Tab passa da uno all'altro. Quelle messe in lista restano al loro posto finché il fuoco è nella riga: altrimenti si perderebbe.
- I pulsanti sono alti 44 px, con dentro la pillola di 36.
- Con «Riduci movimento» arrivano e se ne vanno senza scivolare.

## Codice
- `js/usual.js`: `LIMITS` (tutti i numeri qui sopra), `of(cose, id, adesso)`, le dieci della riga, `wanted(cose, lista, adesso)`, quelle da aggiungere dicendo «le solite cose», `isKnown(cosa)`, `rhythmText(volte)` («ogni settimana») e le frasi.
- `js/checklist.js`: `timesOf(cosa)`, `joinPast(…)`, `putBack(cose, id, adesso)`; chi rimette o toglie una cosa passa da `withTimes()`, che si ricorda di quella volta. `js/sync.js` unisce le volte di due dispositivi con `joinPast()`.
- `js/ui-usual.js`: la riga. `js/awake.js` (`Aura.awake`): lo schermo acceso, per chi ne ha bisogno: `keep(nome)` e `drop(nome)`.
- `js/spoken.js`: «le solite cose» in una frase, da sole o insieme ad altro.

## Che cosa non fa
- Non propone quante prenderne, né quando andare a fare la spesa.
- Non guarda le attività completate prima che la lista fosse da spuntare: impara da adesso.

## Risultati
Prove del 26 dicembre 2026 in Chromium 158 con Playwright 1.63, con l'orologio finto (giovedì 17 dicembre 2026), una spesa già fatta più volte e un server finto per la chat e per Siri. WebKit qui non c'è: Safari, e lo schermo che resta acceso, vanno provati sull'iPhone.
- **Usarla**: 65 controlli in ogni prova al telefono, con il dito, e 70 al computer, con il mouse e la tastiera, nei due temi; al telefono anche con il testo a 23 px. Mettere e ritogliere, l'ordine, quelle che arrivano dopo, spuntare e ritrovare la cosa tra le solite, l'interruttore nel foglio, la lista vuota, la chat, Siri, la card di «Fare la spesa», lo schermo acceso con la spesa e con il focus insieme, la lista eliminata; ogni «Annulla».
- **Le misure**: 340 controlli con il testo a 17 px nei due temi, e a 23 e 28 px, su dieci schermi da 320 × 568 a 1920 × 1080 px. Trovato e corretto così un nome lunghissimo, che usciva dalla sua colonna.
- **Accessibilità**: 36 controlli in ogni prova, al telefono e al computer, nei due temi, anche con il testo grande. axe-core 4.10.2: nessuna violazione.
- **I tempi**: con 150 attività e 300 cose, ognuna spuntata sei volte, su un processore quattro volte più lento, spuntarne una costa circa 40 ms (circa 30 nella versione 80), rimetterne una circa 35, decidere quali sono le solite meno di 6. Niente dei nomi o delle volte esce dall'app.
- **Il resto dell'app** è uguale alla versione 80: 96 schermate su 96, nei due temi e da 320 a 1440 px, e 416 controlli su 416 al telefono. La lista da spuntare, i reparti e le frasi superano ancora tutte le loro prove. Cambiano, apposta, i testi su «Sul telefono», sull'account e sul backup, e la card di un'attività in una lista da spuntare che ha qualcosa da prendere.
- **I test**: `tests/usual.test.js` (11) e `tests/awake.test.js` (4) sulle regole; `tests/spoken.test.js`, `tests/ui-checklist.test.js`, `tests/ui-lists.test.js` e `tests/ui-assistant.test.js` per le frasi e la pagina. In tutto 25 in più. Sul server uno in più: due dispositivi che spuntano la stessa cosa, e la prova di convergenza con le volte e con quelle tolte dalle solite.

## Da provare
Sull'iPhone:
1. Al supermercato, spuntando: tra una corsia e l'altra lo schermo resta acceso. Cinque minuti dopo l'ultima si spegne come sempre.
2. Dalla seconda spesa, in «Spesa»: la riga «Le solite», sotto il campo. Toccarne tre di fila, poi ritoglierne una.
3. I tre puntini di una cosa che torna: «Tra le solite cose», con ogni quanto torna.
4. «Ehi Siri, Aura», «aggiungi le solite cose», poi aprire Aura. E nella chat, «le solite cose e il burro».
5. «Fare la spesa» con un giorno, nella lista «Spesa»: la card dice quante cose ci sono, e un tocco lì apre la lista.
6. Dopo tre o quattro spese vere: quali proposte sono sbagliate, e quali mancano.

Sul computer:
7. La riga va a capo; con la tastiera, Tab e Spazio.
