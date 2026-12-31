# Più attività insieme (passo 14.4 realizzato, gratuito; da provare sull'iPhone)

Passo 14.4 di [P-014](../../docs/proposte/P-014.md). Cinque cose da segnare erano cinque volte il foglio, da aprire, scrivere e chiudere. Adesso **si scrivono una sotto l'altra**, o si incolla un elenco già pronto: Aura capisce ogni riga come una frase e le aggiunge tutte insieme.

Regole pure in `js/many.js` (`Aura.many`), con i test in `tests/many.test.js`; il foglio in `js/ui-many.js` (`Aura.manyUI`), con i test in `tests/ui-many.test.js`.

## Dove
- In «Nuova attività», accanto a «Scrivi in una frase», c'è **«Più di una»**: apre «Più attività» sopra quel foglio. Modificando un'attività, e con «Fai di nuovo», non c'è.
- **Incollando un elenco** nella frase o nel titolo il foglio si apre da solo, già scritto. Una frase si incolla come sempre, e così due righe che sono un'attività sola: «Dentista» con sotto «martedì alle 15», o un titolo con sotto il suo link.
- **Parte da quello che c'è già**: la frase, o il titolo, diventa la prima riga; il giorno dell'Agenda, la lista che si sta guardando e quello che si è scelto a mano valgono per le righe che non dicono altro.
- Un elenco condiviso da un'altra app apre «Nuova attività» come prima ([condividi.md](condividi.md)); da lì «Più di una» ne fa tante attività.

## Una per riga
- **Ogni riga si scrive come la si direbbe**: giorno, ora, scadenza, durata, energia, ripetizione, avviso, lista, link, con le stesse regole della frase ([linguaggio-naturale.md](linguaggio-naturale.md)).
- **Sotto il campo** si legge che cosa ha capito della riga in cui si scrive («Capito: mar 22 dic · alle 15:00»); se è vuota, quante sono («Fin qui 3 attività.»).
- **«Le ho capite così»**, sotto o, sul computer, accanto: ogni attività con il suo giorno o la sua scadenza («Entro venerdì»), l'ora, la durata e la lista. Un tocco porta il cursore alla sua riga nel testo, per correggerla; la × la toglie, e «Annulla» la rimette dov'era.
- **Il pulsante dice quante sono**: «Aggiungi 5 attività». Al massimo 100 righe alla volta: oltre, Aura dice quante toglierne e non ne aggiunge nessuna.

## Le righe che valgono per quelle sotto
- **Un giorno da solo** («Domani», «Lunedì», «Ogni giovedì») vale fino al prossimo.
- **Una lista che c'è già**, con i due punti («Casa:»), con la parola «lista» («Lista della spesa») o con il cancelletto («#casa»), mette lì quelle sotto. Senza niente accanto resta un'attività: «Spesa».
- **Si sommano**: «Domani» e poi «Casa:» sono cose di casa per domani. Dopo un'attività, uno nuovo prende il posto di quello dello stesso tipo: «Lavoro:» quello di «Casa:», sempre per domani.
- **Un altro titolo** («Regali:», «Da fare:», «# Viaggio») non diventa un'attività. Se viene dopo delle attività comincia un gruppo nuovo, e quelli di prima non valgono più.
- **Vale di più quello che dice la riga**: sotto «Domani», «dentista martedì alle 15» resta di martedì.

## Le righe che sono di un'altra
- **Solo l'ora, la durata, l'energia o l'avviso** («alle 15», «1 ora»): è dell'attività sopra o, se quella dice già altro, di quella sotto. Se non è di nessuna si vede con «Scrivi anche che cosa devi fare.», e non si aggiunge.
- **Solo un link**: va nella nota dell'attività sopra. Se sopra non ce n'è una, o se è un altro link, diventa un'attività: «Link di ilpost.it».
- **La nota e i passi** (P-015, passo 15.3): una riga che comincia con «Nota:», subito sotto, è la nota di quell'attività, con le righe rientrate che la continuano; le caselle più rientrate di lei («☐ Spazzolino», «- [ ] Spazzolino») sono i suoi passi, già fatti se hanno la spunta. Così li scrive «Invia» ([invia.md](invia.md)). Sotto il titolo dell'attività si legge «3 passi» e «con la nota».

## Un elenco copiato
- Trattini, pallini, numeri, caselle e spunte davanti a una riga se ne vanno. Così anche i `>` delle email, il nome e l'ora dei messaggi copiati da WhatsApp e gli asterischi del grassetto.
- Una riga già spuntata nel suo elenco («[x] latte») non si aggiunge, e così quelle sotto «Già fatte:» o «Già spuntate:», che scrive «Invia» ([invia.md](invia.md)). Aura lo dice: «2 righe sono già fatte: non le aggiungo.».

## Quello che una riga non dice
- **Il giorno e la lista** si scelgono sotto il campo, in «Giorno e lista, se non li scrivi». Di solito sono «Senza data» e «Nessuna lista».
- **La durata, l'energia e la lista** di un titolo già usato sono quelle dell'ultima volta ([si-ricorda.md](si-ricorda.md)), e il foglio dice per quanti. Per gli altri: 30 minuti ed energia media.
- **Un avviso chiesto senza l'ora** non potrebbe arrivare: sotto la riga si legge «Per l'avviso scrivi l'ora»; con «senza avviso» no. Con i promemoria spenti, il foglio dice come accenderli.

## Aggiungere e annullare
- Nascono insieme, nell'ordine in cui sono scritte; i due fogli si chiudono e le card nuove si illuminano. L'avviso dice quante sono e dove sono finite quelle che da lì non si vedono: «Aggiunte 5 attività · 3 in Agenda».
- **«Annulla» le toglie tutte**, e il testo non si perde: in «Nuova attività» il pulsante dice «Riprendi l'elenco». Se intanto una è stata completata, quella resta, con i suoi punti.
- **In una lista da spuntare** ([da-spuntare.md](da-spuntare.md)) le righe senza un giorno, una ripetizione o dei passi diventano cose, e una che c'è già non raddoppia: «3 cose aggiunte a «Spesa»». «Annulla» toglie anche loro.

## Chiudere a metà
- **Un elenco scritto a mano resta**, con il giorno e la lista scelti, anche chiudendo «Nuova attività»: «Riprendi l'elenco». Dal passo 15.1 di P-015 torna anche se il telefono ha chiuso Aura, per un giorno; chiudendo, un avviso lo riapre ([bozze.md](bozze.md)).
- **Un elenco incollato e non toccato** torna nel campo da cui veniva, su una riga, come lo avrebbe incollato il browser.
- **Il testo preso da «Nuova attività» e non toccato** se ne va da qui, e resta lì com'era.

## Telefono e computer
- **Sul telefono**, con la tastiera aperta, il pulsante le sale sopra; su uno schermo piccolo invece scorre tutto il foglio. Aprendo da «Più di una» si scrive subito; dopo aver incollato la tastiera si chiude, così si vede com'è stato capito.
- **Sul computer** il foglio ha due colonne: il testo a sinistra, com'è stato capito a destra. Invio va a capo, `Ctrl+Invio` (`⌘+Invio`) le aggiunge ([computer.md](computer.md)).

## Accessibilità
- Il campo ha il suo nome, «Una per riga», e quello che si legge sotto si sente da solo. L'errore è legato al campo.
- L'elenco capito è una regione con il suo titolo. Ogni riga si legge intera: «Correggi Bucato, Senza data, 30 min, Lista: Casa, Per l'avviso scrivi l'ora»; e la sua ×: «Togli «Bucato»».
- Per Tab l'elenco conta uno: dentro si va con le frecce, a destra c'è la ×, `Canc` toglie la riga e il fuoco passa a quella dopo. Chiudendo il foglio torna dov'era.
- I pulsanti sono alti almeno 44 px, contando la zona intorno. Con «Riduci movimento» le righe compaiono e basta.

## Dati
Niente di nuovo: sono attività come le altre, e si sincronizzano come le altre. Il testo dell'elenco lo legge l'app sul dispositivo: non va al server né all'IA. Lasciato a metà, resta nel browser per un giorno ([bozze.md](bozze.md), «Dati»).

## Codice
- `js/many.js`: le righe (`lines`), la nota e i passi sotto la loro (`blocks`), come si leggono (`read`, con una memoria delle frasi già lette, così scrivendo se ne rilegge una), le attività (`create`), se un testo incollato è un elenco (`isList`), una riga tolta e rimessa (`without`, `back`) e le frasi. Niente DOM.
- `js/ui-many.js`: `init(contesto)` → `open`, `reset` (a ogni apertura di «Nuova attività»), `keep` (dopo «Annulla»), `refresh`. Ridisegna solo le righe cambiate.
- `js/phrase.js`: `over()`, i campi con sopra quello che dice una frase, `summary()`, «Capito: …», e `wordsOf()`, le parole senza i link. Le usano sia la frase sia l'elenco.
- `js/app.js`: `openMany()`, `onPasteList()`, `addMany()`; `js/ui-recall.js`: `without()`, com'è un campo senza quello dell'ultima volta.

## Risultati
Prove del 26 dicembre 2026 in Chromium 158 con Playwright 1.63, con l'orologio finto (giovedì 17 dicembre 2026) e i dati di chi usa Aura da nove settimane. WebKit qui non c'è: Safari va provato sull'iPhone.
- **Gli elenchi**: 4.000 fatti a caso, con titoli, pallini, ore da sole e righe vuote: nessuna riga persa, nessuna attività con un valore non valido, e con la memoria delle frasi già lette il risultato è lo stesso.
- **Il foglio**: 102 controlli al telefono, con il dito, e 121 al computer, con il mouse e la tastiera, nei due temi, con il testo a 17 e a 23 px. Scrivere, correggere, togliere, il giorno e la lista, tutte le strade per arrivarci, gli appunti veri, una lista eliminata in un'altra scheda, aggiungere e annullare.
- **Le misure**: 473 con il testo a 17, a 23 e a 28 px, su undici schermi da 320 × 568 a 1920 × 1080 px, anche con un titolo di 87 caratteri e con uno senza spazi: nessuna scritta tagliata, e ogni pulsante risponde in 44 px. Con la tastiera del telefono, finta, su sei schermi: «Riga tolta» si vede sempre.
- **Accessibilità**: 25 controlli in ogni prova, al telefono e al computer, nei due temi, anche con il testo grande. axe-core 4.10.2 in sei momenti: nessuna violazione; i contrasti sono almeno 4,5 a 1.
- **Il peso**: con 100 righe, 3.000 attività completate e la CPU rallentata quattro volte, una lettera arriva sullo schermo in circa 30 ms; aggiungerne 98 ne costa 260.
- **Il resto dell'app**, «Più di una» a parte, è uguale alla versione 72: 94 schermate su 96 al primo giro, nei due temi e da 320 a 1440 px, le altre due al secondo, e 416 su 416 al telefono. Nel tema scuro il bordo dei campi a volte cambia di un soffio, anche tra due copie della versione 72.

## Da provare
Sull'iPhone:
1. «+ Nuova attività», «Più di una», poi tre righe: «dentista martedì alle 15», «comprare il latte», «chiamare Luca domani». Il pulsante sopra la tastiera, e l'elenco sotto.
2. «Domani» su una riga da sola, con due cose sotto; poi «Casa:», se c'è quella lista.
3. Un elenco copiato da un messaggio o dalle Note, incollato in «Scrivi in una frase».
4. Dopo averle aggiunte, «Annulla», e poi «Riprendi l'elenco».
5. La × di una riga con la tastiera aperta: «Riga tolta» si vede sopra la tastiera.

Sul computer:
6. Lo stesso con la tastiera: `Ctrl+Invio`, le frecce nell'elenco, `Canc`.
