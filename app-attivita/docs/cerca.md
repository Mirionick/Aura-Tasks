# «Cerca» (passo 10.2 realizzato, gratuito; da provare sull'iPhone)

Passo 10.2 di [P-010](../../docs/proposte/P-010.md): una **lente** in cima all'app trova un'attività per una parola del titolo, della nota o di un passo, o per il nome della sua lista (P-013, passo 13.2), anche tra quelle completate. Trova anche le cose delle liste da spuntare (P-016, passo 16.1; [da-spuntare.md](da-spuntare.md)), non quelle tolte di cui Aura ricorda il reparto, e le voci della guida (P-017, passo 17.2; [guida.md](guida.md)). «Quando sono andato dal dentista?», «dov'era il codice del cancello?»: basta un pezzo di parola. Sono regole dell'app: funzionano senza internet, senza l'assistente e senza il server.

Regole pure in `js/search.js` (`Aura.search`), con i test in `tests/search.test.js`; la lente e il foglio in `js/ui-search.js` (`Aura.searchUI`), con i test in `tests/ui-search.test.js`. In `index.html` il pulsante `#search-button`, il foglio `#search-sheet` e l'icona `i-search`.

## Dove
- **La lente** sta nell'intestazione, in tutte e tre le schede, a sinistra della campanella: 44 × 44 px, «Cerca». Accanto al nome dell'app ci sta da 320 px in su. Sotto i 345 px il nome resta di 17 px anche con il testo grande, per non andare a capo.
- **Sul computer** c'è anche la scorciatoia `C`, nell'elenco delle scorciatoie ([computer.md](computer.md)).
- **Dall'icona di Aura installata**, su Android e sul computer: «Cerca», tra le scorciatoie dell'icona, apre l'app con il foglio pronto (passo 10.4; [condividi.md](condividi.md)).

## Il foglio
- In alto **il campo** («Titolo, nota o passo»; per chi ha delle liste «Titolo, nota, passo o lista»), con il fuoco e la tastiera pronta, fino a 100 caratteri; sotto i risultati, che cambiano a ogni lettera. Prima di scrivere una riga dice dove cerca, e una che si può anche chiedere come si fa una cosa. La × piena in fondo al campo lo svuota.
- Sul telefono il foglio è alto quanto lo schermo e resta alto uguale: il campo sta fermo in alto, dove la tastiera non arriva, e l'ultimo risultato si scorre fin sopra di lei. Compare sfumando e non dal basso: su iPhone un campo che sta salendo, con la tastiera che si apre, farebbe spostare la pagina. Sul computer è una finestra al centro, alta al massimo 640 px.
- **Chiuso e riaperto**, finché Aura resta aperta, ha ancora la ricerca di prima, selezionata: la si rilegge, o ci si scrive sopra.
- **Se le attività cambiano** a foglio aperto (un'altra finestra, un altro dispositivo) i risultati si rifanno da soli, e il fuoco segue la sua riga.

## Come cerca
- Maiuscole, accenti e tipo di apostrofo non contano: «perche» trova «Perché», «l'aia» trova «L’Aia».
- Anche a metà di una parola: «den» trova «Dentista» e «studente».
- Con più parole le vuole **tutte**, in qualunque ordine, ognuna nel titolo, nella nota, in un passo o nel nome della sua lista: «preventivo riunione» trova «Riunione con Luca» con la nota «Portare il preventivo», «luca lavoro» la trova se è nella lista «Lavoro».

## I risultati
- **Quattro gruppi**, quando hanno qualcosa, ognuno con il suo numero:
  - **«Da fare»**: prima quelle con tutte le parole nel titolo, poi le altre; in ognuna delle due parti in ordine di giorno e ora, poi quelle con una scadenza, e in fondo le altre senza giorno;
  - **«Da spuntare»**: le cose delle liste da spuntare, con il nome della lista («In «Spesa»», «In «Spesa» · già spuntata»); prima quelle da prendere, e prima ancora quelle con le parole nel nome;
  - **«Completate»**: dalla più recente;
  - **«Eliminate di recente»** (P-019, passo 19.3; [eliminate.md](eliminate.md)): quelle degli ultimi trenta giorni, con quando sono state eliminate. Un tocco apre il loro foglio sulla riga giusta, da cui si ripristinano.
- 20 per gruppo, poi «Mostra altre», altre 20 alla volta.
- **Una completata, una riga sola** (passo 12.2 di [P-012](../../docs/proposte/P-012.md)): «Pastiglia», fatta ogni giorno per un anno, occupava trecento righe e nascondeva tutto il resto. Adesso la riga dice l'ultima volta e accanto ha «12 volte», che apre lì sotto le altre, dalla più recente, 20 alla volta con «Mostra altre volte»; un altro tocco le chiude. Un tocco sulla riga o su una delle altre volte va a quella card.
  - È la stessa attività se il titolo è lo stesso, senza guardare maiuscole e accenti: vale per una ripetizione e per chi riscrive «Spesa» ogni settimana. Se una parola cercata non è nel titolo ma nella nota o in un passo, devono essere uguali anche quelli, perché la riga ne mostra il pezzo: «Riunione» con due note diverse resta su due righe.
  - Il numero del gruppo conta le righe, non le volte. Le altre volte si richiudono quando si cambia la ricerca.
- **Ogni riga**: il titolo, con le parti trovate in evidenza, e quando è («Oggi · 10:00», «lun 21 dic», «Entro venerdì», «Senza data», «Completata ieri»; in rosso se il giorno o l'ora sono passati). Se una parola non è nel titolo, sotto c'è dove sta: il pezzo della nota intorno alla parola o il passo, con la sua icona, o la lista, con il suo puntino, al massimo tre. Della nota si vedono circa 30 caratteri prima e 60 dopo, tagliati tra due parole.
- **Senza risultati**: «Nessuna attività con «…»» e un consiglio (meno lettere; con più parole, una sola).
- **«Nella guida»** (P-017, passo 17.2), sempre in fondo: fino a tre voci di «Che cosa sa fare Aura», quando rispondono di sicuro a quello che si è scritto. Il titolo e la risposta si leggono già qui; un tocco apre la guida su quella voce, sopra «Cerca», e chiudendola si torna ai risultati.
  - Basta il nome di una funzione, «tema» o «backup»: se nessuna attività ha quella parola lo si legge ancora, ma al posto del consiglio c'è la guida.
  - A una domanda, «come rimando un'attività?», risponde solo la guida, senza dire che non ci sono attività. A «che cosa sai fare?» una riga sola la apre dall'inizio.
  - Con le parole di tutti i giorni, «dentista» o «lavoro», non compare. Come si decide è scritto in [guida.md](guida.md), «Chiederlo».

## Un tocco su un risultato
Chiude il foglio e porta alla card nella sua scheda, illuminata, con la stessa strada di «Mostra» e della notifica di un promemoria (`showTask()` in `js/app.js`): lì si completa, si modifica, si elimina o si comincia il focus come sempre. In ritardo, oggi e senza giorno stanno in Focus, da domani in poi in Agenda, le completate in Motivazione, dove «Completate» si apre da sé, sul giorno della card ([completate.md](completate.md)). Se l'attività si vede già nella scheda aperta, resta lì. Una cosa da spuntare si trova in Focus, con la sua lista scelta: se è già spuntata, «Spuntate» si apre da sé.

**Sul computer, con «Settimana»**, l'Agenda va alla settimana del giorno dell'attività (`aimAt()` di `js/ui-agenda.js`). Prima di questo passo «Mostra» e la notifica restavano sulla settimana che si guardava, e la card non si vedeva: vale anche per loro.

## Tastiera e lettore dello schermo
- **Freccia giù** dal campo va al primo risultato; le frecce passano da uno all'altro, anche da un gruppo all'altro e sui «Mostra altre»; a «12 volte» si arriva con Tab, dalla sua riga; dal primo Freccia su torna nel campo. **Invio** su un risultato ci va; nel campo porta al primo risultato, e sul telefono chiude la tastiera anche se non ce ne sono. **Esc** chiude il foglio, e la ricerca resta scritta.
- Dopo «Mostra altre» il fuoco va sul primo dei risultati nuovi, e così dopo «Mostra altre volte»; dopo «12 volte» resta lì. A foglio chiuso va sulla card scelta, oppure sulla lente se non si è scelto niente.
- Il lettore dello schermo sente quanti risultati ci sono («2 da fare, 3 da spuntare, 1 completata, 2 nella guida») quando si smette di scrivere da 700 ms, non a ogni lettera. Di un risultato sente titolo, giorno e pezzo: «Riunione con Luca, oggi alle 11:00. Nella nota: Portare il preventivo»; di uno completato più volte, «Pastiglia, completata 12 volte, l'ultima ieri», e del pulsante «12 volte, mostra le altre 11 di «Pastiglia»», con aperto o chiuso.
- Il campo è di tipo testo con il ruolo di una ricerca (`role="searchbox"`): con `type="search"` Esc lo svuoterebbe invece di chiudere il foglio.
- Le righe sono alte almeno 60 px, e tutti i pulsanti almeno 44. I risultati non si muovono: cambiano e basta.

## Privacy
**Tutto sul dispositivo**: cerca nelle attività che Aura ha già in memoria. Al server non va niente, e la ricerca non si salva: chiudendo l'app si perde.

## Tante attività
Con 5.000 attività, una su cinque con la nota, una lettera costa meno di 15 ms, disegno compreso; la prima, che prepara i testi, circa 25. Con il processore rallentato quattro volte si arriva a 73, di cui meno di 30 di calcolo (misure in [decisioni.md](../../docs/decisioni.md), sezione 4). I testi pronti per il confronto si tengono in memoria per attività (`WeakMap`): quelli di un'attività modificata, che è un oggetto nuovo, si rifanno.

## Codice
- `js/search.js`: `LIMITS` (`query` 100, `page` 20, `pieces` 3, `before` 30, `after` 60), `fold` (il testo per il confronto), `wordsOf`, `find(tasks, query, lists, items)` (`{ words, open, things, done }`), `grouped(done, words)` (le completate, una riga per attività: `{ key, task, others }`), `ranges` e `parts` (che cosa mettere in evidenza: emoji e lettere accentate restano intere), `pieces(task, words, list)` (il pezzo di nota, il passo o la lista), `when`, `describe` (un risultato pronto da disegnare, con la frase per il lettore dello schermo) e `describeThing` (una cosa da spuntare), `timesText` (il pulsante «12 volte»), `countText`, `noneText`. Niente DOM, niente localStorage.
- `js/ui-search.js`: `init(ctx)` restituisce `{ open, sync }`. Da un disegno all'altro le righe restano le stesse, una per attività e, aperte, una per ognuna delle altre volte, così il fuoco non si perde; `opened` ricorda quali sono aperte e quante se ne vedono. `--covered` è quanto la tastiera del telefono copre il foglio (`visualViewport`): su Android la pagina si accorcia da sola, quindi lì è 0. La misura è `followKeyboard(foglio)`, che dal passo 17.1 di P-017 serve anche al campo della guida. `drawGuide()` disegna le voci che dà `ctx.guide().sure(testo)`: hanno `data-entry` al posto di `data-hit`, e per il resto sono righe come le altre, frecce comprese.
- `js/app.js`: `searchCtl`; `focusFound(id)`, il fuoco sulla card a foglio chiuso; `shownCard(id)`, la card della scheda aperta o quella piccola della settimana; `runShortcut('search')`; `render()` chiama `sync()`.
- `js/ui-agenda.js`: `aimAt(task)` e `weekCardOf(id)`, per la settimana sul computer.
- `js/computer.js`: `C` tra le scorciatoie e nel loro elenco.
- `css/style.css`: `.search-sheet`, `.search`, `.hit`, `.hit-times` («12 volte»), `.hit--again` e `.hit-more` (le altre volte), il colore `--mark` dietro le parti trovate.

## Test
- `tests/search.test.js`: maiuscole, accenti e apostrofi; metà parola, più parole, in posti diversi; l'ordine dei gruppi; un'attività modificata; 5.000 attività, con i testi preparati una volta sola; l'evidenza sui caratteri giusti, con accenti, emoji di più segni e altri alfabeti, e la strada breve per le lettere latine uguale a quella lunga; il pezzo di nota, corto, lungo, in un indirizzo senza spazi; quale posto si mostra; quando è, e se è passata; la frase per il lettore dello schermo; le completate dello stesso titolo in una riga, quelle con note diverse in due, un anno di una ripetizione.
- `tests/ui-search.test.js`, con un foglio finto: il fuoco, i risultati a ogni lettera, i testi che restano testo, «Cancella», «Mostra altre», le frecce e Invio, il tocco che chiude e porta alla card, la ricerca di prima, «12 volte» che apre e chiude le altre, venti alla volta, senza perdere il fuoco, i dati che cambiano a foglio aperto, quello che sente il lettore dello schermo, la tastiera che copre il foglio, le voci della guida.
- `tests/ui-agenda.test.js`: la settimana del giorno dell'attività, la card illuminata una volta sola, «Torna: …» che non è lei, le attività senza giorno, «Mese». `tests/computer.test.js` e `tests/ui-computer.test.js`: la scorciatoia `C`.
- L'app vera, con Playwright (fuori dal repository, risultati nel riassunto della PR).

## Da verificare sull'iPhone
- Un tocco sulla lente apre il foglio con la tastiera pronta, e la pagina non si sposta.
- Con la tastiera aperta l'ultimo risultato si scorre fin sopra di lei; «cerca» sulla tastiera la chiude.
- Un tocco su un risultato porta alla card giusta, illuminata: una di oggi, una di un altro giorno, una completata.
- Con il testo grande i tre pulsanti in cima e il nome dell'app stanno su una riga.
- Un'attività completata tante volte ha una riga sola con «12 volte»: un tocco apre le altre, e ognuna porta alla sua card in Motivazione.
