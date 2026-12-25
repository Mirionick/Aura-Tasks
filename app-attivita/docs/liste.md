# Le liste (passo 13.1 realizzato, gratuito; da provare sull'iPhone)

Passo 13.1 di [P-013](../../docs/proposte/P-013.md): «Casa», «Lavoro», quelle che si vogliono, ognuna con il suo colore. Sono facoltative: per chi non le usa Aura è quella di prima, con una riga in più nel foglio dell'attività e una nelle Impostazioni.

Regole pure in `js/lists.js` (`Aura.lists`), con i test in `tests/lists.test.js`; la pagina in `js/ui-lists.js` (`Aura.listsUI`), con i test in `tests/ui-lists.test.js`. Una lista alla volta (passo 13.2) e le liste nelle frasi (13.3) arrivano con i passi dopo.

## Che cosa è una lista
- **Un nome**, fino a 24 caratteri, e **uno di otto colori**: rosso, arancio, oro, verde, acqua, blu, viola, rosa.
- **Fino a venti.** Con venti «Nuova lista» non c'è, e al suo posto si legge perché. Quelle che arrivano da un backup o da un altro dispositivo restano tutte.
- **Due liste non hanno lo stesso nome**: «Casa», «casa» e «CASÀ» sono la stessa, e il foglio lo dice («C'è già una lista «Casa».»).
- **Un'attività sta in una lista o in nessuna.**

## Nel foglio dell'attività
- La riga **«Lista»** è la prima delle righe che si aprono ([foglio-attivita.md](foglio-attivita.md)). Chiusa dice quella scelta, con il suo colore, o «Nessuna»; aperta le mostra tutte, con «Nessuna» e «Nuova lista».
- **Chi non ha liste** trova «Casa», «Lavoro», «Studio» e «Spesa» già pronte: un tocco ne sceglie una. **La lista nasce salvando l'attività**, non al tocco: chi le prova tutte non si ritrova quattro liste vuote.
- **«Nuova lista»** apre il suo foglio sopra a questo: creata, è già scelta.
- **«Annulla»** dopo una modifica rimette la lista di prima, e toglie quella nata con la modifica se nessun'altra attività la usa.
- Un'attività completata tiene la sua lista, che si legge sulla card, ma non ha la riga, come per «Si ripete» e «Passi».
- **Una ripetizione** resta nella sua lista a ogni volta, anche quando si salta.

## Sulla card
- **Il cerchio della spunta** ha il colore della lista, e in fondo ai dati ci sono il puntino e il nome. **Il colore da solo non dice mai niente**: il nome c'è sempre, e il lettore dello schermo legge «Lista: Casa».
- Con la settimana sul computer ([computer.md](computer.md)), le card piccole hanno il puntino e il nome sotto la durata.
- Quando i dati riempiono già la riga il nome va su quella sotto, e la card è un po' più alta. Un nome lungo va a capo, non si accorcia.

## «Le tue liste»
Dalle Impostazioni, la prima riga: dice quali ci sono («Casa, Lavoro e altre 2»), o a che cosa servono («Per dividere casa, lavoro, studio»).
- Ogni lista con quante attività ha da fare. Un tocco apre il suo foglio: nome, colore ed «Elimina lista».
- **Nuova lista**: il colore è già il meno usato dalle altre. Con un nome pronto («Lavoro») diventa il suo, finché non se ne sceglie uno a mano.
- **Eliminare una lista non elimina le sue attività**, e il foglio lo dice prima: restano, senza lista. «Annulla» la rimette al suo posto con tutte le sue attività dentro.
- Se intanto un'altra scheda l'ha eliminata, salvando si legge «Questa lista non c'è più».

## Dati
- **`lists`**, accanto a `rewards`: `{ id, name, color, createdAt }`. **`list`** nell'attività: l'id della sua lista. La versione resta la 9: chi non ha liste ha gli stessi dati di prima, e una versione di prima dell'app conserva tutte e due le cose senza capirle.
- **Eliminare una lista non tocca le attività**, che tengono il suo id: senza la lista non dice più niente. Così «Annulla» è una modifica sola, e un altro dispositivo ne riceve una sola.
- `list` c'è solo nelle attività che hanno avuto una lista. Tolta a mano resta vuoto (`null`), il segno per `Aura.lists.recover()` che non va rimessa quando la volta dopo di una ripetizione la crea una versione di prima, come per i passi e la nota.
- **La stessa lista creata su due dispositivi è una sola**: l'id si ricava dal nome («l-» e la sua impronta). Se quell'id lo tiene ancora un'attività di una lista eliminata, la lista nuova ne ha uno a caso, così non se la riprende.
- `Aura.lists.sanitizeList()` ripulisce quello che si legge: un nome vuoto non è una lista. Un colore che questa versione non conosce resta nei dati, e intanto si vede come blu.

## Backup, sincronizzazione e privacy
- Vanno nel backup ([backup.md](backup.md)), e il riepilogo dice quante sono: «12 attività · 340 punti · 3 liste».
- **Sincronizzazione** ([sincronizzazione.md](sincronizzazione.md)): un tipo di record in più, `list`, che si unisce campo per campo; tra una modifica e una cancellazione vince la cancellazione. Il server lo accetta dalla prossima pubblicazione, la stessa che la sincronizzazione aspetta già.
- **All'assistente non vanno mai**, e nemmeno alle notifiche. Il foglio «Privacy» lo dice.

## Accessibilità
- I colori hanno almeno 3:1 su ogni superficie dove stanno: da 3,09:1 nel tema chiaro e da 6,15:1 in quello scuro. Le scritte non prendono mai il colore della lista.
- Gli otto colori sono pulsanti di opzione con il loro nome: la tastiera li scorre con le frecce, e il lettore dello schermo legge «Arancio, 2 di 8».
- La lista scelta nel foglio e quella appena creata tengono il fuoco; dopo «Elimina lista» va a «Nuova lista».
- Aree di tocco di almeno 44 px, con ogni misura del testo.

## Test
- `tests/lists.test.js` (26): nomi e pulizia, limiti, aggiungere, cambiare, eliminare e «Annulla», il campo dell'attività con completamento e «Salta questa volta», il recupero, i conteggi, le frasi, l'unione della sincronizzazione, i backup.
- `tests/ui-lists.test.js` (11): la riga con e senza liste, la lista che nasce salvando, venti liste, i due fogli, il colore che segue il nome, «Annulla», una lista sparita intanto, la card.
- **Server** (`server/test/`): il tipo `list`; la stessa lista creata su due telefoni senza internet, nome e colore cambiati in due posti, la volta dopo nata da una versione di prima; e la prova di convergenza, con liste create, cambiate ed eliminate a caso su tre dispositivi.
- **Nel browser** (Chromium 158 con Playwright 1.63, orologio finto, giovedì 17 dicembre 2026): 94 controlli al telefono e 94 al computer su che cosa succede; 266 tra 320 e 1920 px, con il testo a 17, 23 e 28 px e i nomi di 24 lettere, su che cosa si vede; 41 con axe-core e la sola tastiera.
- **Per chi non ha liste** le schermate sono identiche a quelle della versione 64, pixel per pixel, tolte le due righe nuove: 96 su 96, a 320, 390, 768 e 1280 px nei due temi. In più il foglio «Backup dei dati» nomina le liste.

## Da provare sull'iPhone
1. «+ Nuova attività», «Lista», «Casa»: sulla card il cerchio arancio e il nome.
2. Impostazioni, «Le tue liste»: cambiare nome e colore, eliminarne una e «Annulla».
3. Una ripetizione in una lista: completandola, anche la prossima è lì.
