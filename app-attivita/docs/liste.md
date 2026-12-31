# Le liste (passi 13.1, 13.2 e 13.3 realizzati, gratuite; da provare sull'iPhone)

Passi 13.1, 13.2 e 13.3 di [P-013](../../docs/proposte/P-013.md): «Casa», «Lavoro», quelle che si vogliono, ognuna con il suo colore; con un tocco Focus e Agenda fanno vedere solo quella; e la lista si può dire nella frase, anche a Siri. Sono facoltative: per chi non le usa Aura è quella di prima, con una riga in più nel foglio dell'attività e una nelle Impostazioni.

Regole pure in `js/lists.js` (`Aura.lists`), con i test in `tests/lists.test.js`; la pagina in `js/ui-lists.js` (`Aura.listsUI`) e, per «Una lista alla volta», in `js/ui-list-filter.js` (`Aura.listFilterUI`), con i test in `tests/ui-lists.test.js` e `tests/ui-list-filter.test.js`. Le frasi le capiscono `js/nlp.js` e `js/assistant.js` («Le liste nelle frasi»).

Una lista può essere anche **da spuntare**, come la spesa o la valigia: solo nomi, che si spuntano con un tocco. È un'altra pagina: [da-spuntare.md](da-spuntare.md) (P-016, passo 16.1). La spesa si vede anche in ordine di reparto: [reparti.md](reparti.md) (passo 16.2). Quello che torna sempre si rimette con un tocco: [le-solite.md](le-solite.md) (passo 16.4).

## Che cosa è una lista
- **Un nome**, fino a 24 caratteri, e **uno di otto colori**: rosso, arancio, oro, verde, acqua, blu, viola, rosa.
- **Fino a venti.** Con venti «Nuova lista» non c'è, e al suo posto si legge perché. Quelle che arrivano da un backup o da un altro dispositivo restano tutte.
- **Due liste non hanno lo stesso nome**: «Casa», «casa» e «CASÀ» sono la stessa, e il foglio lo dice («C'è già una lista «Casa».»).
- **Un'attività sta in una lista o in nessuna.**
- **Può essere «Da spuntare»**: un interruttore nel suo foglio, e sotto quello per vederla «In ordine di reparto». Si può cambiare idea, e «Annulla» rimette tutto.

## Nel foglio dell'attività
- La riga **«Lista»** è la prima delle righe che si aprono ([foglio-attivita.md](foglio-attivita.md)). Chiusa dice quella scelta, con il suo colore, o «Nessuna»; aperta le mostra tutte, con «Nessuna» e «Nuova lista».
- **Chi non ha liste** trova «Casa», «Lavoro», «Studio» e «Spesa» già pronte: un tocco ne sceglie una. **La lista nasce salvando l'attività**, non al tocco: chi le prova tutte non si ritrova quattro liste vuote. «Spesa» nasce da spuntare.
- **«Nuova lista»** apre il suo foglio sopra a questo: creata, è già scelta.
- **«Annulla»** dopo una modifica rimette la lista di prima, e toglie quella nata con la modifica se nessun'altra attività la usa.
- **Più attività in una volta**: «Scegli più attività», in fondo a Focus e al giorno dell'Agenda, e poi «Lista» (dal passo 20.2 di P-020; [scegliere.md](scegliere.md)).
- Un'attività completata tiene la sua lista, che si legge sulla card, ma non ha la riga, come per «Si ripete» e «Passi».
- **Una ripetizione** resta nella sua lista a ogni volta, anche quando si salta.

## Sulla card
- **Il cerchio della spunta** ha il colore della lista, e in fondo ai dati ci sono il puntino e il nome. **Il colore da solo non dice mai niente**: il nome c'è sempre, e il lettore dello schermo legge «Lista: Casa».
- Con la settimana sul computer ([computer.md](computer.md)), le card piccole hanno il puntino e il nome sotto la durata.
- Quando i dati riempiono già la riga il nome va su quella sotto, e la card è un po' più alta. Un nome lungo va a capo, non si accorcia.

## «Le tue liste»
Dalle Impostazioni, la prima riga: dice quali ci sono («Casa, Lavoro e altre 2»), o a che cosa servono («Per dividere casa, lavoro, studio»).
- Ogni lista con quante attività ha da fare, o quante cose da spuntare. Un tocco apre il suo foglio: nome, colore, «Da spuntare» ed «Elimina lista».
- **Nuova lista**: il colore è già il meno usato dalle altre. Con un nome pronto («Lavoro») diventa il suo, finché non se ne sceglie uno a mano.
- **Eliminare una lista non elimina le sue attività**, e il foglio lo dice prima: restano, senza lista. Le cose da spuntare invece se ne vanno con lei. «Annulla» la rimette al suo posto con tutto quello che aveva dentro.
- Se intanto un'altra scheda l'ha eliminata, salvando si legge «Questa lista non c'è più».

## Una lista alla volta
Passo 13.2. La scelta vale per Focus e per l'Agenda insieme. È di questo dispositivo, come la vista del calendario, e resta finché non si cambia.

### Dove si sceglie
- **Sul telefono** una riga di pulsanti da scorrere di lato, in Focus sotto «Cosa faccio adesso?» e nell'Agenda sotto il calendario: «Tutte», poi le liste con qualcosa da fare, con quante, e quelle da spuntare, anche vuote, per scriverci. Se non ce n'è nessuna la riga non c'è; quella scelta resta anche quando ha finito.
- **Sul computer** «Liste» nella barra laterale, sotto le schede: «Tutte» e tutte le liste, anche quelle vuote, poi «Nuova lista». «Modifica» apre «Le tue liste». Se sono tante scorrono, e l'account resta fermo in fondo.
- **Un altro tocco sulla lista scelta** torna a «Tutte».
- **Da Motivazione**, che conta sempre tutto, nella barra laterale nessuna lista è accesa, e un clic apre Focus con quella.

### Che cosa mostra solo lei
- **Le sezioni di Focus e «Completate oggi»; il calendario, con i suoi puntini, il giorno scelto, la settimana, «Prossimi giorni» e «Da pianificare».** Il nome della lista, uguale per tutte, sulle card non si ripete: il cerchio resta del suo colore.
- **«Cosa faccio adesso?» e la striscia** propongono le sue attività, tranne quando è il momento di un impegno (da 15 minuti prima): allora è quello, di qualunque lista sia, con il suo nome. Il tempo che manca al prossimo impegno si conta su tutte. Nel foglio il pulsante «Solo «Lavoro»», spento con un tocco, fa guardare in tutte finché il foglio è aperto. Se la lista non ha niente per adesso e le altre sì, lo dicono sia la striscia sia il foglio, che ha «Guarda in tutte le liste». Con una lista da spuntare, che non ha niente da cominciare, propongono da tutte.
- **«Nuova attività»** la propone già scelta, e si può cambiare. Una frase di Siri o una cosa condivisa da un'altra app no: non arrivano da quella lista.

### Che cosa resta intero
Una lista scelta non deve far perdere un impegno di un'altra.
- **I numeri in cima, «La tua giornata» sul computer, «Organizza», gli avvisi, il buongiorno, il numero sull'icona, Motivazione e «Cerca»** sono sempre di tutte le liste. «Organizza» mette in fila tutta la giornata; nell'Agenda non c'è nei giorni in cui la lista scelta non ha niente.
- **Gli spazi liberi dell'Agenda non si mostrano**: un'ora occupata da un'altra lista non è libera. Per lo stesso motivo di un giorno senza le sue attività non si dice «libero», ma «Niente in «Lavoro» per domani.»
- **Una sovrapposizione** con un'attività che non si vede si dice lo stesso: «Si sovrappone a «Dentista»».

### Niente sparisce
- **In fondo a Focus e al giorno dell'Agenda** si legge quante restano fuori: «Altre 6 attività per oggi non sono in «Lavoro»», con «Mostra tutte». In Focus, appena sopra, «Invia la lista» la scrive come un messaggio (P-015, passo 15.3; [invia.md](invia.md)).
- **Un'attività aggiunta o cambiata che lì non si vede**: l'avviso dice dov'è («Attività aggiunta in «Casa»», «· ora senza lista»), e «Mostra» torna a «Tutte». Se l'ha aggiunta Aura, anche da Siri, la sua riga finisce con «fuori da «Lavoro»».
- **Da «Cerca» o da una notifica** si arriva sempre all'attività: se non è nella lista scelta, si torna a «Tutte». Un'abitudine in Motivazione apre il foglio della sua attività, di qualunque lista sia. La notifica del buongiorno apre la giornata con tutte, perché le conta tutte.
- **Eliminata la lista scelta**, qui o su un altro dispositivo, si torna a «Tutte».

### Portare un'attività su una lista
Sul computer, con il mouse, una card dell'Agenda, di Focus o di «La tua giornata» si lascia su una lista della barra laterale ([computer.md](computer.md), «Trascinare con il mouse»). Cambia solo la lista, e «Annulla» rimette quella di prima. Su una da spuntare, un'attività senza un giorno diventa una cosa. «Le tue liste» lo ricorda con una riga.

### «Cerca»
Trova anche il nome di una lista, e nel risultato si legge quale ([cerca.md](cerca.md)).

## Le liste nelle frasi
Passo 13.3. «Comprare il latte nella lista Spesa», «aggiungi alla lista della spesa il latte», «lista lavoro chiamare Rossi», «chiamare Rossi #lavoro»: si dice la lista, e l'attività ci va da sola. Vale in «Scrivi in una frase», con Siri, per quello che arriva da Claude o da un'altra app, e per quello che si scrive o si dice ad Aura. Tutte le forme sono in [linguaggio-naturale.md](linguaggio-naturale.md), «Lista».

- **Solo le liste che ci sono.** Maiuscole, accenti e segni non contano, e un'emoji in fondo al nome si può lasciare fuori. Se la lista non c'è, le parole restano nel titolo, intere.
- **Nel foglio** la riga «Capito: …» la dice («Capito: Domani · lista «Casa»»), e «Lista» la mostra già scelta. La lista detta vale più di quella scelta in Focus; tolte le parole torna quella di prima; una scelta a mano dopo la frase resta.
- **Quando la lista è la cosa da fare** le parole restano: «fare la lista della spesa», «stampa lista lavoro». «Lista della spesa», e basta, è un'attività di «Spesa».
- **Come si scopre**: l'esempio nel campo vuoto a volte è «latte nella lista Spesa», solo per chi ha una delle liste pronte; e in «Le tue liste» una riga lo ricorda, con il nome della prima: «In una frase, anche con Siri, basta dire «nella lista Casa».» Con una spesa o una valigia da spuntare aggiunge due esempi: «latte e pane nella spesa» e «ho preso il latte» ([a-parole.md](a-parole.md)).

### Dette ad Aura
Scritte nel foglio «Aura», a voce o con «Ehi Siri, Aura» quando l'assistente è acceso. **Le capisce l'app**, e il nome della lista non va al server ([assistente.md](assistente.md), «Liste»).
- **«Che cosa ho nella lista Lavoro?»**, «mostrami la lista della spesa», «e nella lista casa?»: Aura risponde subito, senza server e senza quota. «In «Lavoro» hai 7 attività da fare:», le prime cinque nell'ordine di Focus, «e altre 2», e «Mostra in Focus», che sceglie quella lista. Con un giorno («che cosa devo fare oggi nella lista casa?») solo quelle di quel giorno; con «oggi» anche quelle in ritardo. Di una da spuntare dice anche le cose, le prime dieci.
- **«Sposta il dentista nella lista Casa»**, «spostalo nella lista casa», «no, nella lista casa»: cambia solo la lista, con i permessi di sempre («Cambiare da solo») e «Annulla». Se le attività possono essere più di una, Aura chiede quale, al massimo con tre domande: «Sposto «Riunione con Luca» (oggi alle 11:00) in «Casa»?».
- **«Metti il latte nella lista Spesa»** sposta «Comprare il latte» se c'è già; altrimenti è un'attività nuova.
- **Un'attività nuova o cambiata** («chiamare Rossi domani alle 10 nella lista lavoro», «sposta il dentista a venerdì nella lista casa»): giorno e ora come sempre, la lista la mette l'app.
- **Da Siri** una risposta apre il foglio «Aura». Se Aura non trova l'attività di cui si parla, si apre «Nuova attività», e niente si perde.

## Dati
- **`lists`**, accanto a `rewards`: `{ id, name, color, createdAt }`, con `tick` se si è scelto se è da spuntare e `aisles` se si è scelto l'ordine per reparto (P-016). **`list`** nell'attività: l'id della sua lista. La versione resta la 9: chi non ha liste ha gli stessi dati di prima, e una versione di prima dell'app conserva tutte e due le cose senza capirle.
- **Eliminare una lista non tocca le attività**, che tengono il suo id: senza la lista non dice più niente. Così «Annulla» è una modifica sola, e un altro dispositivo ne riceve una sola.
- **`list` anche nel completamento** (P-013, passo 13.5): lo stesso id, scritto nel registro quando l'attività si completa e tenuto uguale se la lista cambia dopo. Serve a «Per lista» di [«Le tue settimane»](settimane.md), perché dopo «Svuota» l'attività non c'è più.
- `list` c'è solo nelle attività che hanno avuto una lista. Tolta a mano resta vuoto (`null`), il segno per `Aura.lists.recover()` che non va rimessa quando la volta dopo di una ripetizione la crea una versione di prima, come per i passi e la nota.
- **La stessa lista creata su due dispositivi è una sola**: l'id si ricava dal nome («l-» e la sua impronta). Se quell'id lo tiene ancora un'attività di una lista eliminata, la lista nuova ne ha uno a caso, così non se la riprende.
- **La lista scelta** (`onlyList`: il suo id, o `null` per «Tutte») sta nelle preferenze del dispositivo, fuori dal backup e dalla sincronizzazione.
- `Aura.lists.sanitizeList()` ripulisce quello che si legge: un nome vuoto non è una lista. Un colore che questa versione non conosce resta nei dati, e intanto si vede come blu.

## Backup, sincronizzazione e privacy
- Vanno nel backup ([backup.md](backup.md)), e il riepilogo dice quante sono: «12 attività · 340 punti · 3 liste».
- **Sincronizzazione** ([sincronizzazione.md](sincronizzazione.md)): un tipo di record in più, `list`, che si unisce campo per campo; tra una modifica e una cancellazione vince la cancellazione. Il server lo accetta dalla prossima pubblicazione, la stessa che la sincronizzazione aspetta già.
- **All'assistente non vanno mai**, e nemmeno alle notifiche. Il foglio «Privacy» lo dice. Con una lista scelta la proposta dell'assistente all'apertura riceve solo le attività di quella, e quella al suo momento: meno di prima, e sempre senza il nome della lista.
- **Da una frase il nome si toglie prima di mandarla**: di «comprare il latte nella lista Spesa» al server dell'assistente arriva «comprare il latte», e nella memoria breve pure. Resta solo quando la lista è la cosa da fare («fare la lista della spesa»). L'elenco «Cosa ha fatto l'assistente», che sta sul telefono, tiene la frase com'è stata detta. Come per tutte le frasi, la registrazione di quello che si dice a voce va al server per essere trascritta, e una frase detta a Siri passa dalla casella ([promemoria-e-siri.md](promemoria-e-siri.md)).

## Accessibilità
- I colori hanno almeno 3:1 su ogni superficie dove stanno: da 3,09:1 nel tema chiaro e da 6,15:1 in quello scuro. Le scritte non prendono mai il colore della lista.
- Gli otto colori sono pulsanti di opzione con il loro nome: la tastiera li scorre con le frecce, e il lettore dello schermo legge «Arancio, 2 di 8».
- La lista scelta nel foglio e quella appena creata tengono il fuoco; dopo «Elimina lista» va a «Nuova lista».
- **I pulsanti di «Una lista alla volta»** dicono quante attività hanno e se sono scelti: «Lavoro, 4 da fare», premuto. Con la tastiera si scorrono con Tab, Spazio sceglie e il fuoco resta lì; dopo «Mostra tutte», che sparisce, va su «Tutte». Nella barra laterale il numero e il bordo dicono quello che dice il colore.
- **Le risposte di Aura su una lista** sono un elenco vero, che il lettore dello schermo legge quando arriva. Dopo «Sposta», «Aggiungi» o «No» il fuoco della tastiera resta sulla riga: su «Annulla», o su quello che è successo.
- Aree di tocco di almeno 44 px, con ogni misura del testo; nella barra laterale, con il solo mouse, 38.

## Test
- `tests/lists.test.js` (31): nomi e pulizia, limiti, aggiungere, cambiare, eliminare e «Annulla», il campo dell'attività con completamento e «Salta questa volta», il recupero, i conteggi, le frasi, l'unione della sincronizzazione, i backup; con una lista scelta che cosa si vede, i pulsanti, le frasi, un'attività portata su una lista.
- `tests/ui-lists.test.js` (22): la riga con e senza liste, la lista che nasce salvando, venti liste, i due fogli, il colore che segue il nome, «Annulla», una lista sparita intanto, la card, la lista scelta già proposta in un'attività nuova; l'interruttore «Da spuntare», con quello che cambia, quello dei reparti, e la lista eliminata con le sue cose.
- `tests/ui-list-filter.test.js` (8): la riga del telefono e la barra laterale, il passaggio da una all'altra, il fuoco che resta sulla sua lista, la riga che parte dalla lista scelta, quante restano fuori, le liste da spuntare anche vuote.
- **Le frasi**: `tests/nlp-frasi.test.js` e `nlp.test.js` (ogni modo di dire una lista, quello che resta nel titolo, le domande e gli spostamenti), `phrase.test.js` (frasi, testi condivisi, esempio), `assistant.test.js` (che cosa parte, le risposte, quale attività si sposta, i permessi, le frasi di Aura) e `ui-assistant.test.js` (il foglio «Aura», Siri, «Annulla», il fuoco, il nome della lista che non va al server).
- **Con una lista scelta** anche `tests/agenda.test.js`, `suggest.test.js`, `search.test.js` e `core.test.js` (le regole), `tests/ui-agenda.test.js` (mese, settimana, «La tua giornata» intera, le card trascinate su una lista), `ui-assistant.test.js` (i nomi delle liste non vanno al server) e `ui-search.test.js`.
- **Server** (`server/test/`): il tipo `list`; la stessa lista creata su due telefoni senza internet, nome e colore cambiati in due posti, la volta dopo nata da una versione di prima; e la prova di convergenza, con liste create, cambiate ed eliminate a caso su tre dispositivi.
- **Nel browser** (Chromium 158 con Playwright 1.63, orologio finto, giovedì 17 dicembre 2026). Passo 13.1: 94 controlli al telefono e 94 al computer su che cosa succede; 266 tra 320 e 1920 px, con il testo a 17, 23 e 28 px e i nomi di 24 lettere, su che cosa si vede; 41 con axe-core e la sola tastiera. Passo 13.2: 81 al telefono e 119 al computer; 320 tra 320 e 1440 px con il testo a 17, 21, 23 e 28 px, anche con venti liste; 31 con axe-core e la sola tastiera. Passo 13.3: 61 sulle frasi nel foglio e 47 su quelle dette ad Aura e a Siri, al telefono e al computer; 320 tra 320 e 1440 px con il testo a 17, 23 e 28 px; 13 con axe-core e la sola tastiera.
- **Per chi non ha liste** le schermate sono identiche a quelle della versione 64, pixel per pixel, tolte le due righe nuove: 96 su 96, a 320, 390, 768 e 1280 px nei due temi. In più il foglio «Backup dei dati» nomina le liste. Con il passo 13.2 non cambia niente: 96 su 96 uguali alla versione 65; e così con il 13.3 rispetto alla 66.

## Da provare sull'iPhone
1. «+ Nuova attività», «Lista», «Casa»: sulla card il cerchio arancio e il nome.
2. Impostazioni, «Le tue liste»: cambiare nome e colore, eliminarne una e «Annulla».
3. Una ripetizione in una lista: completandola, anche la prossima è lì.
4. In Focus, un tocco su «Casa» nella riga dei pulsanti: restano solo le sue attività, e in fondo quante restano fuori. Nell'Agenda «Casa» è già scelta.
5. Con «Casa» scelta, «+ Nuova attività»: la lista è già «Casa». Mettendola in «Lavoro», l'avviso dice dov'è e «Mostra» la trova.
6. In «Scrivi in una frase», «comprare il latte nella lista casa»: la riga dice «Capito: lista «Casa»», e nel titolo resta «Comprare il latte».
7. «Ehi Siri, Aura», «chiamare il medico domani nella lista casa»: aprendo Aura l'attività è in «Casa».
8. Con l'assistente acceso, nel foglio «Aura»: «che cosa ho nella lista casa?» e «Mostra in Focus»; poi «sposta il medico nella lista lavoro».
9. Sul computer: una card trascinata su una lista della barra laterale, e «Annulla».
