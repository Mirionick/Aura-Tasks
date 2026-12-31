# Aura sul computer (passi 7.1, 7.2 e 7.3 realizzati, gratuiti; da provare sul computer)

Passo 7.1 di [P-007](../../docs/proposte/P-007.md): sul computer, con la finestra larga **almeno 1200 px**, Aura si dispone per lo schermo grande. È la stessa app, allo stesso indirizzo, con gli stessi dati: cambia solo la disposizione. Sotto i 1200 px (telefono, iPad in verticale, finestre strette) resta identica, pixel per pixel.

La disposizione è un foglio di stile a parte, `css/pc.css`. Gli elementi nuovi sono tre, tutti nascosti sotto i 1200 px: «La tua giornata» in Focus, il fondo della barra laterale e la riga «Aura sul computer» delle Impostazioni, con il suo foglio. La logica pura sta in `js/computer.js` (`Aura.computer`), la pagina in `js/ui-computer.js` (`Aura.computerUI`) e, per «La tua giornata», in `js/ui-agenda.js`.

Il passo 7.2 aggiunge all'Agenda «Mese | Settimana», la settimana su sette colonne e il trascinamento con il mouse: la logica in `js/agenda.js`, la pagina in `js/ui-agenda.js`, il gesto in `js/ui-drag.js` (`Aura.dragUI`).

Il passo 7.3 aggiunge le scorciatoie da tastiera, con l'interruttore per spegnerle: quale tasto fa che cosa, e quando, lo decide `js/computer.js` (`shortcut()`); il tasto premuto, il foglio con l'elenco e gli interruttori li gestisce `js/ui-computer.js`; ogni scorciatoia la fa `js/app.js` (`runShortcut()`), con i pulsanti che ci sono già.

## Quando vale
- **Da 1200 px di larghezza** della finestra, in px CSS: un portatile o un monitor, e l'iPad da 12,9 pollici in orizzontale (1366 px). L'iPad da 11 pollici in orizzontale (1194 px) resta con la disposizione del telefono: a 1024 px due colonne erano troppo strette (il giorno largo 250 px).
- **Lo stesso numero in due posti**: il `<link>` di `css/pc.css` in `index.html` ha `media="(min-width: 1200px)"`, e `Aura.computer.WIDE` dice lo stesso a `matchMedia`, per gli script. La CI controlla che siano uguali (`check_wide_layout()` di `.github/scripts/run-frontend-tests.py`).
- **Lo zoom del browser** cambia la larghezza in px CSS: al 200% una finestra di 1440 px diventa larga 720 e Aura torna alla colonna del telefono. È voluto: ingrandendo niente si perde (WCAG 1.4.10). Allargando o stringendo la finestra la disposizione cambia subito, senza ricaricare (`change` di `matchMedia`).

## La barra laterale
- **La barra delle schede** (`#tabbar`, la stessa del telefono) diventa una barra a sinistra, larga 236 px e alta quanto la finestra: Focus, Agenda e Motivazione uno sotto l'altro, con la stessa pillola che scivola, in verticale (`translateY`).
- **«Nuova attività»** (`#add-button`, lo stesso pulsante) sta in cima alla barra, sopra le schede. Apre lo stesso foglio di oggi; in Agenda propone il giorno scelto, come sul telefono. La barra è larga 236 px: la scritta cresce con il testo del browser solo fino a 21 px (`--px-ui`), così resta su una riga dentro il pulsante anche con il testo «molto grande».
- **Sotto le schede, le liste** (`#side-lists`; P-013, passo 13.2), se ce ne sono: «Tutte» e ogni lista, con quante attività ha da fare o quante cose da spuntare, poi «Nuova lista»; «Modifica» apre «Le tue liste». Un clic mostra solo quella in Focus e nell'Agenda, e con il mouse ci si porta un'attività. Se sono tante scorrono, sfumando in basso, e il fondo della barra resta fermo. Le regole in [liste.md](liste.md), «Una lista alla volta».
- **In fondo, l'account** (`#side-foot`): un pallino colorato, «Account» e lo stato della sincronizzazione in breve, su una riga. Apre il foglio «Account». Che cosa dice:
  - senza l'accesso: «Accedi per sincronizzare» (pallino grigio);
  - con l'accesso, la sincronizzazione in breve (`brief()` di `js/ui-sync.js`): «Sincronizzato alle 18:58» (verde), «Sincronizzo…» (viola), «Non ancora sincronizzato» (grigio), «Senza internet: riprovo da solo», «Server occupato: riprovo da solo», «Non ancora attiva sul server», «Ferma: troppi dati sul server», «Ferma fino a domani», «Risposta strana: riprovo più tardi», «Memoria del browser piena», «Accedi di nuovo con Google», «C'è una domanda per te» (ambra). Ogni frase sta in una riga (al massimo 34 caratteri, lo controlla un test). Le parole dicono lo stato a tutti; il pallino è solo per gli occhi (`aria-hidden`);
  - senza il server (da `file://` o senza indirizzo del server), come la riga «Account» delle Impostazioni, per esempio «Solo nell'app pubblicata», e non si apre.
  - Si aggiorna a ogni cambio della sincronizzazione (`onChange` di `js/ui-sync.js`), all'accesso e all'uscita, e ogni minuto («alle 18:58» diventa «ieri alle 18:58» dopo mezzanotte).
- **Lente, campanella e rotella** restano in alto a destra, nell'intestazione.
- **«Scorciatoie»** (passo 7.3), sotto l'account e più discreta: l'icona della tastiera, «Scorciatoie» e a destra il tasto «?», che è anche la scorciatoia per aprirla; con le scorciatoie spente, «Spente» al posto del «?». Apre il foglio «Scorciatoie da tastiera», anche con le scorciatoie spente: lì si riaccendono. La proposta diceva «Scorciatoie da tastiera», ma nella barra, larga 236 px, andava a capo su due righe; l'icona dice già il resto, e il nome intero è nel titolo del foglio e nelle Impostazioni. Il testo parte allo stesso punto di «Account» (36 px dal bordo della barra). Con il testo molto grande il «?» (o «Spente») va sotto, a destra, invece di schiacciare la parola.

## Intestazione e contenuto
Fino a 1160 px di larghezza, al centro dello spazio a destra della barra. In basso non c'è più niente di fisso: il contenuto finisce con 64 px di margine, e con la tastiera il browser porta in vista l'elemento con il fuoco senza il margine per la barra del telefono.

## Focus: la lista e «La tua giornata»
- **A sinistra la lista**, come sul telefono e nello stesso ordine: il volto e la striscia di Aura, la musica, In ritardo, Oggi, Senza data, «Completate oggi».
- **A destra «La tua giornata»** (`#day-side`, larga da 320 a 380 px: 320 con la finestra di 1200 px, perché le card della musica nella lista restino intere, e 380 da 1424 px): le ore di oggi, con le stesse righe di «Con orario» dell'Agenda (`scheduleList()` di `js/ui-agenda.js`): la linea dell'ora, gli spazi liberi con il «+» e le sovrapposizioni. Accanto al titolo quante sono e quanto durano: «4 con l'ora · 2 h 35 min». Le righe «Torna: …» del passo 5.3 non ci sono mai: oggi c'è già l'attività vera.
- **Le attività di oggi senza ora stanno in una riga sola, in cima** (P-012, passo 12.4): «5 attività senza ora · 3 h 40 min · qui accanto», con «Organizza». Le loro card sono già nella lista a sinistra: prima qui c'erano di nuovo tutte, e le ore cominciavano a metà schermo (con nove attività a 1440 × 900, a 755 px dall'alto; ora a 325). Senza attività senza ora ma con qualcosa in ritardo che «Organizza» può mettere in fila, la riga dice «Qualcosa è in ritardo · Con «Organizza» trova posto oggi». Senza né l'una né l'altra, la riga non c'è. Con una lista scelta «La tua giornata» resta intera, ma la lista a sinistra ha solo le sue attività: «qui accanto» non si dice.
- **Se niente ha un'ora**, al posto delle ore c'è una frase: «Niente ha ancora un'ora. Con «Organizza» Aura mette le attività in fila negli orari liberi.»; se non c'è niente da mettere in fila «Oggi niente ha un'ora precisa: decidi tu quando.»; in un giorno senza niente «Giornata libera…», come in Agenda.
- **«Organizza» c'è una volta sola**: quello nell'intestazione della lista, che aprirebbe lo stesso foglio, con la finestra larga è nascosto.
- **Resta in vista** mentre la lista scorre (`position: sticky`). Se è più alta della finestra, scorre da sola.
- **Sempre oggi**, qualunque giorno sia scelto nel calendario dell'Agenda. Il «+» di uno spazio libero apre «Nuova attività» per oggi, a quell'ora. Spunta, modifica, cestino e «Domani» (che compaiono passando sulla card; «Domani» qui è solo l'icona, vedi [rimandare.md](rimandare.md)) e scorrimento delle card funzionano come nella lista (li gestiscono `app.js` e `js/ui-swipe.js` su tutto `#main`): una spunta qui aggiorna anche la lista, e viceversa. Dopo «Elimina» il fuoco va alla card vicina della lista, come al telefono, mai a una di queste copie.
- **Ogni minuto** la linea dell'ora avanza; le righe si rifanno solo quando cambiano (la linea passa un'attività, uno spazio libero si accorcia), come nell'Agenda. A mezzanotte il giorno nuovo.
- **Movimenti**: le chiavi `data-flip` di «La tua giornata» cominciano con `side:`. La stessa attività sta anche nella lista, e due chiavi uguali farebbero scivolare la card sbagliata (`js/motion.js` le cerca per chiave).
- **Sotto i 1200 px** resta nascosta e vuota: non si disegna, quindi sul telefono non costa niente. Allargando la finestra si disegna (`ctx.onWide` di `js/ui-computer.js`, che chiama `refreshSide()` di `js/ui-agenda.js`), stringendola si svuota.
- **All'apertura** si disegna subito dopo la lista, al fotogramma che segue il primo disegno della pagina (due `requestAnimationFrame` in `app.js`, poi `refreshSide()`): la lista, che si guarda per prima, arriva sullo schermo senza aspettare «La tua giornata». Da lì in poi si disegna insieme al resto, a ogni cambiamento.
- **Nella colonna stretta** uno spazio libero sta su una riga, «Libero 12:40–18:00» con la durata a destra; con il testo molto grande la durata va sotto, intera.
- **La musica**: le cinque card dei generi, nella colonna della lista, un po' più vicine (6 px invece di 8) e con meno margine dentro (8 px per lato invece di 10): così a 1200 px il nome «Ambient» resta intero anche con la spaziatura del testo di WCAG 1.4.12.
- **La griglia**: due colonne, e le righe della lista al massimo sei, più l'ultima flessibile (`grid-template-rows: repeat(6, auto) 1fr`), che prende l'altezza in più di «La tua giornata» (su tutte le righe, `grid-row: 1 / -1`): così tra i blocchi della lista non si aprono spazi.

## Agenda
In cima, a cavallo del bordo dell'intestazione come il calendario, una barra (`#agenda-bar`, solo sul computer) con **«Mese | Settimana»** a destra: due pulsanti con `aria-pressed`, nel gruppo «Vista dell'Agenda». La scelta resta su questo dispositivo (`prefs.agendaWideView`, `'month'` o `'week'`), fuori dal backup e dalla sincronizzazione, e a parte da «Solo la settimana» del telefono (`prefs.agendaView`): l'una non cambia l'altra.

- **Mese** (la disposizione del passo 7.1): il calendario a sinistra, largo 420 px, fermo mentre si scorre (`sticky`), e sotto «Da pianificare»; a destra il giorno scelto e «Prossimi giorni». Il calendario mostra sempre tutto il mese: la maniglia «Solo la settimana» del telefono qui non c'è, al suo posto c'è «Settimana». Nella barra, con il mouse, «Trascina un'attività su un giorno del calendario.» Con la tastiera e con il lettore di schermo prima il calendario, poi «Da pianificare», poi il giorno, come si vede.
- **«Da pianificare» sotto il calendario** (P-012, passo 12.4): prima era in fondo alla pagina, sotto tutti i prossimi giorni, e sotto il calendario c'era un vuoto. Ora sta a un passo dai giorni su cui portarla con il mouse. Si vede sempre, anche vuota («Nessuna attività senza giorno.» e, con il mouse, «Trascinane una qui per toglierle il giorno.»), come con la settimana. Quando l'elenco è lungo il calendario resta fermo e scorre solo l'elenco; con una finestra bassa (meno di 40 em) scorre la colonna intera. «Metti a…» arriva fino al bordo della card, anche se con il mouse la card tiene lì accanto il posto del cestino.
- **Settimana**: le sette colonne, qui sotto.

## La settimana
- **Sette colonne**, da lunedì a domenica, su tutta la larghezza (`#wk`), al posto di calendario, giorno e «Prossimi giorni», che restano nascosti (`hidden`) e non si disegnano. Nella barra il titolo («7 – 13 dicembre»; «28 dicembre 2026 – 3 gennaio 2027» a cavallo di due anni; l'anno solo se non è quello di oggi), le frecce «Settimana prima» e «Settimana dopo», e «Oggi», solo fuori dalla settimana di oggi. Il titolo è una regione `aria-live`: con le frecce si sente la settimana nuova.
- **Ogni colonna** (`weekColumns()` di `js/agenda.js`, con `dayTasks()` come il giorno dell'Agenda): in cima «Gio 10» (oggi con il numero in una pillola viola; per il lettore di schermo «Giovedì 10 dicembre, oggi»); poi i numeri del giorno («4 attività · 3 h 25 min», e «1 completata» nei giorni passati; altrimenti «Libero», o «Nessuna attività» in un giorno passato; in un giorno di vacanza cominciano da «In vacanza», vedi [vacanza.md](vacanza.md)); poi le card, prima quelle senza ora e poi quelle con l'ora, in ordine; poi le righe «Scade: …» delle attività che scadono quel giorno e si fanno in un altro (P-021, passo 21.1; [scadenze.md](scadenze.md)) e le righe «Torna: …» del passo 5.3 di P-005, tratteggiate, che aprono la volta da fare. In fondo, da oggi in poi, «Aggiungi» («Aggiungi un'attività per domani» per il lettore di schermo), che apre «Nuova attività» con quel giorno.
- **La card** (`weekCard()`): l'ora (rossa se è passata), il titolo, la durata e l'energia («1 h · Alta») con ↻ se si ripete; in un giorno passato «in ritardo» e il bordo rosso; le completate barrate, con solo la durata; sotto, se è in una lista, il suo puntino e il suo nome ([liste.md](liste.md)), e la scadenza se ne ha una («entro venerdì»). È un pulsante che apre la modifica e dice tutto in una frase («Modifica: Palestra, alle 18:00, 1 h, energia alta, si ripete ogni lunedì e giovedì»). Le righe vanno a capo solo dopo «·» (dentro «3 h 25 min» gli spazi non si spezzano), e i titoli lunghi con il trattino solo nelle parole da 8 lettere in su, con almeno 4 lettere per parte.
- **Le completate di oggi** non ci sono, come nel giorno dell'Agenda: stanno in Focus, in «Completate oggi».
- **«Da pianificare»** sotto le colonne, sempre visibile anche vuota («Nessuna attività senza giorno.»), con le card piccole in righe; con il mouse c'è «Trascina un'attività su un giorno: c'è sempre «Annulla».» e, da due attività in su, in fondo alla riga c'è «Pianificale» ([pianificale.md](pianificale.md)), come con il mese.
- **Arrivare a un'attività** da «Mostra», dalla notifica di un promemoria o da «Cerca»: la settimana diventa quella del suo giorno, e la card si illumina (`aimAt()`, dal passo 10.2 di P-010; prima si restava sulla settimana che si guardava, e la card non si vedeva). Una senza giorno sta in «Da pianificare», in ogni settimana, quindi la settimana resta quella; una in ritardo che non è nella settimana aperta si vede in Focus.
- **«Nuova attività»** propone oggi, se la settimana mostrata è quella di oggi; il lunedì di una settimana che deve venire; nessun giorno in una settimana passata (`weekPreset()`).
- **I movimenti**: cambiando settimana le colonne scivolano di lato, come il calendario; le chiavi `data-flip` della settimana cominciano con `wk:`. Quando passa l'ora di un'attività di oggi, `app.js` ridisegna tutto e la sua ora diventa rossa; negli altri minuti la settimana resta com'è (`tick()` non la tocca).
- **A 1200 px** una colonna è larga 119 px: dentro c'è poco margine (6 px per lato), e il posto va alle card.
- **Con il dito** (l'iPad da 12,9 pollici in orizzontale ha questa disposizione) «Mese», «Settimana» e «Aggiungi» sono alti 44 px; con il mouse 34 e 36.
- **Sotto i 1200 px** la settimana non si disegna e la barra non si vede: il telefono resta com'è, con la sua scelta. Allargando la finestra la settimana si disegna subito (`ctx.onWide` ridisegna tutta l'Agenda).

## Trascinare con il mouse
Il passo 7.2 portava una card su un altro giorno. Dal passo 20.3 di [P-020](../../docs/proposte/P-020.md) la si mette anche tra le altre, nell'ordine che si vuole, e il gesto vale anche con il dito: è scritto in [ordine.md](ordine.md). Qui c'è quello che riguarda il computer.

- **Il gesto** (`js/ui-drag.js`): si preme su una card da fare, nella settimana, in «Da pianificare», in Focus o, con il mese, nel giorno scelto e in «Prossimi giorni», e dopo 6 px parte il trascinamento (`dragStarted()`); prima è un clic, e la card si apre come sempre. Una copia della card segue il mouse (larga al massimo 260 px); quella vera resta al suo posto, sbiadita; quando le altre le fanno posto, lì c'è un riquadro tratteggiato. Il posto dove si può lasciare si accende: la colonna, il giorno del calendario, il giorno scelto se è libero, «Da pianificare». Sopra un giorno del calendario, più piccolo della card, la copia va sotto a destra del mouse, così il giorno acceso si vede.
- **Subito, con il mouse o il trackpad** (`dragAccepts()`: `pointerType` `'mouse'`, tasto sinistro). Con il dito e con la penna si tiene premuto; prima si scorre la pagina e si scorrono le card come sempre (passo 5.2 di P-005).
- **Lasciata su un giorno** cambia solo il giorno (`moveTask()`): ora, durata, energia e promemoria restano, come con «Metti a…». L'avviso dice «Spostata a domani» («Pianificata per mar 24» se era senza giorno), con «Annulla», che riporta tutto com'era. Su «Da pianificare» toglie giorno, ora e promemoria, come togliere il giorno nel foglio di modifica: «Ora è in «Da pianificare»», con «Annulla».
- **Dove non resta** (`dropRefusal()`): un giorno passato (le attività in ritardo si portano a oggi o dopo) e lo stesso giorno; le completate non si trascinano proprio. Un'attività che si ripete non si lascia su «Da pianificare»: la zona non si accende, il puntatore dice di no, la card torna al suo posto e l'avviso spiega «Si ripete, quindi ha sempre un giorno. Per smettere, aprila e in «Si ripete» scegli «Mai».» Di un'attività che si ripete si sposta solo quella volta: la serie resta la stessa (`seriesId`).
- **Su una lista della barra laterale** (P-013, passo 13.2): cambia solo la lista, con «Messa in «Casa»» e «Annulla». Si parte anche da Focus e da «La tua giornata», dove i giorni non ci sono. Sulla lista in cui è già non succede niente: la card torna al suo posto. Su una lista da spuntare ([da-spuntare.md](da-spuntare.md)) un'attività senza un giorno diventa una cosa. Senza liste, da Focus si sceglie solo l'ordine.
- **Esc** durante il trascinamento, la finestra che perde il fuoco, o la card lasciata fuori da ogni posto: torna al suo posto. Lo stesso cambiando scheda.
- **Il clic** che il browser manda subito dopo il tasto lasciato non apre la card. Il browser lo manda nello stesso giro di `pointerup`, quindi lo si ignora solo fino al giro dopo: un clic che arriva poi, anche subito, per esempio su «Annulla», vale come sempre.
- **Il movimento**: la copia si solleva un poco (2 gradi, 103%). Lasciata su una colonna, la card scivola al suo posto da dove è stata lasciata; sul calendario la copia rimpicciolisce e sfuma nel giorno; tornando, scivola al suo posto. Con «Riduci movimento» niente di tutto questo: la card cambia posto e basta.
- **Senza il mouse** si cambia il giorno come prima: con il foglio di modifica (il campo del giorno) e, con il mese, «Metti a…» in «Da pianificare». L'ordine si sceglie con Alt e ↑ o ↓, sull'attività che ha il fuoco. Ogni spostamento si fa anche con un clic, come chiede WCAG 2.5.7. Le frecce del passo 7.3 cambiano il giorno che si guarda, non spostano l'attività.
- **Un ridisegno a metà** (un minuto che passa, la sincronizzazione) non ferma il trascinamento: la card da cui si è partiti si ritrova (`refresh()`). Se non c'è più, perché è stata completata altrove, il gesto finisce lì.

## Motivazione
Le card su due colonne (`columns: 2`), nello stesso ordine di lettura del telefono: prima tutta la colonna di sinistra, poi quella di destra. Con le abitudini, a sinistra «La tua settimana» e «Sfide di oggi», a destra «Le tue abitudini», «I tuoi premi» e «Negozio». Una card non si spezza tra due colonne. Da «I tuoi numeri» in giù (i numeri, le completate e la nota del backup) tutta la larghezza, con lo stesso spazio di 24 px sopra «I tuoi numeri» che c'è tra le card.

## Fogli e avvisi
- I fogli sono come oggi: una finestra al centro.
- Gli avvisi con «Annulla» stanno in basso, al centro dello spazio del contenuto (a destra della barra laterale), e mai più larghi di quello; dentro un foglio, al centro della finestra come il foglio.

## «Aura sul computer» nelle Impostazioni
- **La riga**, nel gruppo «Aiuto» dopo «Rivedi il tour», c'è solo con la finestra larga. Dice com'è l'installazione (`Aura.computer.install()`):

| Caso | Riga | Riga di stato del foglio |
|---|---|---|
| Aperta come app installata (`display-mode: standalone`) | «Installata: la stai usando» | «Stai usando Aura installata: si apre dalla sua icona, come un programma.» |
| Il browser l'ha appena installata (`appinstalled`), ma questa è ancora la sua scheda | «Installata su questo computer» | «Aura è installata: la trovi tra le app del computer, con la sua icona.» |
| Il browser offre di installarla con un clic (`beforeinstallprompt`: Edge e Chrome) | «Si installa con un clic» | «Questo browser installa Aura con un clic.» |
| Altrimenti (Firefox, Safari, o il browser non l'ha ancora offerta) | «Si installa dal browser» | «Si installa dal menu del browser: i passi sono qui sotto.» |

- **Il foglio** (`#computer-sheet`): che cos'è («È la stessa Aura del telefono»: installata dal browser diventa un'app, gratis e senza niente da scaricare), la riga di stato, poi «Installala»: il pulsante **«Installa Aura»** solo quando il browser lo offre, e i passi per Edge (menu ⋯, «App», «Installa questo sito come app»), Chrome (l'icona nella barra dell'indirizzo) e Safari sul Mac (menu Archivio, «Aggiungi al Dock»). Installata, pulsante e passi spariscono. Una riga dice che cosa c'è in più con l'app installata (P-010, passo 10.4; [condividi.md](condividi.md)): con Edge o Chrome, il tasto destro sulla sua icona apre «Nuova attività», «Cerca» e «Agenda»; con Edge su Windows, Aura compare anche in «Condividi» delle altre app. Sotto, «Le stesse attività del telefono» con il pulsante «Account».
- **«Installa Aura»** apre la finestra del browser. L'offerta si usa una volta sola: se si rifiuta, o il browser non la apre, restano i passi dal menu. Il fuoco va alla riga di stato, che dice com'è finita.
- **L'offerta del browser** si ascolta da quando si carica la pagina, anche prima dell'avvio, e senza `preventDefault()`: dove il browser mostra da sé il suo invito (Chrome sui telefoni Android) continua a farlo.

## Scorciatoie da tastiera
Passo 7.3. Valgono solo con la disposizione del computer (da 1200 px), quando il fuoco non è in un campo dove si scrive e non c'è un foglio aperto. Lo stesso tasto premuto con Maiuscolo vale uguale (`n` e `N`; `?` e `/` si scrivono con Maiuscolo sulla tastiera italiana).

| Tasto | Che cosa fa |
|---|---|
| `N` | «Nuova attività», come il pulsante in cima alla barra (in Agenda propone il giorno scelto) |
| `C` | «Cerca», come la lente in cima (dal passo 10.2 di P-010; vedi [cerca.md](cerca.md)) |
| `1`, `2`, `3` | Focus, Agenda, Motivazione |
| `/` | Scrivi ad Aura: come un tocco sul volto, il foglio «Aura»; senza il server, «Nuova attività» |
| `?` | Il foglio «Scorciatoie da tastiera» |
| `←`, `→`, in Agenda | Con «Mese» il giorno prima e quello dopo, anche nel mese prima o dopo (il calendario scivola); con «Settimana» la settimana prima e quella dopo, come le frecce della barra. Tenute premute continuano |
| `T`, in Agenda | Oggi, come il pulsante «Oggi» |
| `Ctrl+Z` (`⌘Z` sul Mac) | «Annulla» dell'avviso, finché si vede |
| `Ctrl+Invio` (`⌘+Invio`) | Dentro «Più attività», aggiunge l'elenco ([piu-attivita.md](piu-attivita.md)); nel messaggio di «Invia» fa quello che fa il pulsante principale, con il mouse «Copia» ([invia.md](invia.md)). La sentono quei fogli, anche con le scorciatoie spente |
| `Alt+↑`, `Alt+↓` (`⌥` sul Mac) | Con il fuoco su un'attività senza ora: un posto più su o più giù (dal passo 20.3 di P-020; vedi [ordine.md](ordine.md)). Vale con ogni larghezza, e anche con le scorciatoie spente |
| `Ctrl` (`⌘`) e un clic su una card | Comincia a scegliere, con quella già scelta; poi basta un clic sulle altre (dal passo 20.2 di P-020; vedi [scegliere.md](scegliere.md)) |
| `Maiuscole` e un clic, scegliendo | Prende anche tutte quelle in mezzo |
| `Ctrl+A` (`⌘A`), scegliendo | Tutte quelle che si vedono |
| `Esc` | Chiude il foglio aperto, come sempre; mentre si scelgono più attività, smette |

- **Quando non valgono** (`shortcut()` restituisce `null` e il tasto fa quello che fa sempre): con l'interruttore spento, anche `Ctrl+Z`; con la finestra stretta; con il fuoco in un campo di testo, una data, un'ora, una scelta a tendina o un testo modificabile (lì `Ctrl+Z` annulla quello che si è scritto); con un foglio aperto (`dialog[open]`), compreso quello delle scorciatoie; durante un trascinamento; mentre si compone un carattere (`isComposing`, per esempio con le tastiere del cinese o del giapponese); quando un altro ha già usato il tasto (`defaultPrevented`); con Alt (Alt con ↑ o ↓ è di `js/ui-order.js`), e con Ctrl o ⌘ tranne `Ctrl+Z` (o `⌘Z`) da solo: con Maiuscolo è «Ripeti», con AltGr un'altra cosa.
- **Le frecce** non valgono con Maiuscolo (che nel testo seleziona) né sugli elementi che le usano già: i pulsanti di opzione, i cursori, e gli elementi con un ruolo ARIA che le usa (`ARROW_ROLES` di `js/ui-computer.js`). Sui giorni del calendario le frecce spostano solo il fuoco, come prima. Tenuto premuto, ogni altro tasto vale una volta sola.
- **Al posto di quello che farebbe**: una scorciatoia ferma il tasto (`preventDefault`), così `/` non apre la ricerca veloce di Firefox. Gli altri tasti restano come sono.
- **Il fuoco**: le scorciatoie premono i pulsanti che ci sono già, quindi i fogli si aprono con il fuoco al loro posto e chiudendoli torna dov'era. Se il fuoco era nel contenuto e il suo elemento sparisce o non si vede più (la scheda cambiata, il giorno ridisegnato, «Oggi» nascosto), passa al contenuto (`#main`) invece di perdersi; premuto `T` con il fuoco su «Oggi», passa alla freccia accanto, come con il clic.
- **Sul Mac** (e sull'iPad con la tastiera) l'elenco dice `⌘Z` e vale `⌘Z`; altrove `Ctrl+Z`. Lo dice `navigator.userAgentData.platform`, o `navigator.platform` dove manca.
- **L'interruttore** «Scorciatoie da tastiera» c'è in due posti, sempre uguali: nelle Impostazioni, nel gruppo «Aiuto» dopo «Aura sul computer», con lo stato sotto il nome («Accese · premi ? per l'elenco» in verde, oppure «Spente») e tutta la riga che lo accende e lo spegne; e in cima al foglio, con «Spegnile se ti disturbano, per esempio con la dettatura o un lettore dello schermo». Lo chiede WCAG 2.1.4 per le scorciatoie di un tasto solo. La scelta resta su questo dispositivo (`prefs.shortcuts`, acceso salvo `false`), fuori dal backup e dalla sincronizzazione: su un altro computer si sceglie di nuovo.
- **Il foglio** (`#keys-sheet`, piccolo): il titolo, «Valgono quando non stai scrivendo in un campo e non c'è un foglio aperto.», l'interruttore, poi l'elenco a cinque gruppi, «Ovunque», «In Agenda», «Con il fuoco su un'attività», «Scegliere più attività» e «Avvisi e fogli», scritto da `Aura.computer.SHORTCUTS` (un test controlla che ogni riga dell'elenco faccia davvero quello che dice). Ogni tasto è disegnato come un tasto vero (`<kbd>`, con il bordo più spesso sotto). A 1280 × 800 sta tutto senza scorrere.
- **Per il lettore dello schermo**: ogni gruppo è un titolo e un elenco che porta il suo nome; i tasti che sono un segno si leggono a parole («freccia sinistra», «barra», «punto interrogativo», «Comando»), mentre il segno si vede soltanto.

## Accessibilità e movimento
- Gli elementi sono gli stessi del telefono, nello stesso ordine: con la tastiera prima l'intestazione, poi il contenuto, poi le schede, «Nuova attività», l'account e «Scorciatoie». «La tua giornata» viene dopo la lista di Focus. L'unico che cambia posto è «Da pianificare», con il mese: `js/ui-agenda.js` lo sposta davvero sotto il calendario (`placeUnplanned()`), così Tab segue quello che si vede; con la settimana e sotto i 1200 px torna in fondo.
- Nella settimana, con la tastiera: «Mese», «Settimana», «Oggi» (fuori dalla settimana di oggi) e le frecce, poi le card giorno per giorno, ciascuna colonna con il suo «Aggiungi» in fondo, poi «Da pianificare». Invio apre la modifica, ed Esc riporta il fuoco sulla card. Premuto «Oggi», il pulsante sparisce e il fuoco passa alla freccia accanto, anche con il mese.
- Le misure del testo passano da `var(--px)`, come in `style.css`: crescono con «Dimensione testo» e con lo zoom. La CI lo controlla in tutti i fogli di stile (`check_font_sizes()`).
- Nelle animazioni solo `transform` e `opacity`: la pillola scivola in verticale con `translateY`.

## Codice
- `css/pc.css`: la disposizione, con `media="(min-width: 1200px)"`. In `css/style.css` solo `.side-rest` (le liste e il fondo della barra laterale), `.settings__pc`, `.lists-drag`, `.agenda-bar` e `.wk` nascosti (li mostra `pc.css`).
- `js/computer.js` (logica pura, testata): `WIDE`, `TEXTS`, `footer({ account, signedIn, sync })`, `install({ standalone, installed, canPrompt })`.
- `js/ui-computer.js`: gli ascoltatori di `beforeinstallprompt` e `appinstalled`, il fondo della barra laterale, il foglio, `isWide()` e il cambio di larghezza. Avviato da `app.js` con `Aura.computerUI.init()`, dopo `ui-sync.js`; restituisce `isWide`, `installInfo`, `open`, `render`, `renderFooter`.
- `js/ui-agenda.js`: `renderSide()` con `sideBlocks()` (la riga delle attività senza ora, le ore o la frase al loro posto, con le chiavi `side:`); `tick()` muove la linea dell'ora in tutti e due; `refreshSide()` disegna solo «La tua giornata», per l'apertura e per il cambio di larghezza.
- `js/app.js`: avvia `Aura.computerUI` e passa a `js/ui-agenda.js` un `isWide()` che diventa vero solo dopo il primo disegno della pagina.
- `js/ui-sync.js`: `brief()` e `TEXTS.brief`, e `ctx.onChange` a ogni cambio dello stato.
- `js/settings.js` e `js/ui-settings.js`: la riga `computer`.
- `index.html`: «La tua giornata» in fondo a `#tab-focus`, il fondo della barra dopo «Nuova attività», la riga nel gruppo «Aiuto», il foglio, l'icona `i-computer`.
- `sw.js`: `css/pc.css`, `js/computer.js` e `js/ui-computer.js` tra i file offline.
- Niente dati nuovi: schema, backup, server e CSP non cambiano.
- Passo 12.4 di P-012: `js/agenda.js` con `timedInfo()`, `looseText()` e `noHoursText()` (le frasi di «La tua giornata») e `freeParts()`; `js/ui-agenda.js` con `looseRow()`, `placeUnplanned()` e `renderUnplanned()`; in `index.html` il contenitore `#agenda-left` intorno al calendario, che sotto i 1200 px non conta (`display: contents`).

Passo 7.2:
- `js/agenda.js` (logica pura, testata): `weekColumns()`, `weekPreset()`, `isInWeek()` (che cosa si vede con la settimana), `dragAccepts()`, `dragStarted()` (`AGENDA.dragStart`, 6 px), `dropRefusal()`, `moveTask()`, e i testi: `weekTitle()`, `weekdayName()`, `columnLabel()`, `columnInfo()`, `addLabel()`, `weekCard()`, `moveText()`, `REPEAT_NEEDS_DAY`.
- `js/ui-drag.js` (`Aura.dragUI.init(context)`, che restituisce `refresh`, `active` e, dal passo 20.3 di P-020, `cancel`): solo il gesto. Che cosa si trascina, dove si lascia e che cosa succede glielo dice `js/ui-agenda.js` (`source`, `zone`, `check`, `drop`, `refuse`, `chip`, `find`, `compact`; per l'ordine e per il dito anche `place`, `stays`, `dayName`, `bottom` e gli altri scritti sopra `init()`). Ascolta `pointerdown` su Focus e sull'Agenda (dal passo 13.2 di P-013, per le liste) e, durante il gesto, i movimenti su tutta la finestra, senza catturare il puntatore.
- `js/ui-agenda.js`: la scelta (`view.wide`), `weekOn()` e `calMode()` (sul computer il calendario è sempre il mese), `renderBar()`, `renderWeek()`, `renderWeekUnplanned()`, `setWide()`, `dropTask()` e `refuseDrop()`; `init()` restituisce anche `isDragging`.
- `js/storage.js`: `agendaWideView` in `sanitizePrefs()`.
- `js/app.js`: passa a `js/ui-agenda.js` anche `wideLayout()`, vero da subito con la finestra larga, perché la settimana si disegna con il primo disegno della pagina (`isWide()` resta per «La tua giornata»); con il cambio di larghezza si ridisegna tutta l'Agenda.
- `js/ui-computer.js`: con i Safari meno recenti il cambio di larghezza si ascolta con `addListener`, come in `js/theme.js`.
- `index.html`: la barra `#agenda-bar`, `#wk`, `data-drop-unplanned` e il suggerimento in «Da pianificare», lo script `js/ui-drag.js`.
- `sw.js`: `js/ui-drag.js` tra i file offline.
- Niente dati nuovi oltre la preferenza del dispositivo: schema, backup, sincronizzazione, server e CSP non cambiano.

Passo 7.3:
- `js/computer.js` (logica pura, testata): `SHORTCUTS` (l'elenco del foglio, a gruppi), `shortcut(press, state)` (quale scorciatoia è il tasto premuto, adesso, oppure `null`), `keyLabel()` (come si vede un tasto e, se è un segno, come si legge) e `TEXTS.keys`.
- `js/ui-computer.js`: il tasto premuto (`keydown` sulla finestra, ascoltato una volta sola), che cosa sa la pagina per `shortcut()` (`typing()`, `ownArrows()`, il foglio aperto, il trascinamento, il Mac), il fuoco dopo una scorciatoia (`keepFocus()`), il foglio con l'elenco (`buildKeys()`, `openKeys()`) e i due interruttori, con «Scorciatoie» in fondo alla barra (`renderKeys()`). `init()` restituisce anche `openKeys`; da `app.js` riceve `getPrefs`, `setPrefs`, `activeTab`, `canUndo`, `isDragging` e `runShortcut`.
- `js/app.js`: `runShortcut(action)`, che fa ogni scorciatoia con i pulsanti che ci sono già («Nuova attività», le schede, «Annulla» dell'avviso) o con le funzioni dell'Agenda e del volto; `canUndo()`, vero mentre si vede un avviso con «Annulla».
- `js/ui-agenda.js`: `step(delta)` (il giorno prima o dopo; con «Settimana», la settimana) e `goToday()`, che non riceve più l'evento: se il fuoco era su «Oggi», che sparisce, passa alla freccia accanto.
- `js/ui-avatar.js`: `write`, lo stesso del tocco sul volto.
- `js/storage.js`: `shortcuts` in `sanitizePrefs()`.
- `index.html`: l'icona `i-keyboard`, «Scorciatoie» in fondo alla barra laterale, la riga delle Impostazioni con l'interruttore, il foglio `#keys-sheet`.
- `css/style.css`: l'elenco (`.keys`, `.key`) e la riga delle Impostazioni con l'interruttore (`.setting--switch`); `css/pc.css`: `.side-keys`.
- Niente dati nuovi oltre la preferenza del dispositivo: schema, backup, sincronizzazione, server e CSP non cambiano.

## Test
- `tests/computer.test.js`: la misura, il fondo della barra (senza accesso, con accesso, senza server), l'installazione nei quattro casi e chi vince.
- `tests/ui-computer.test.js`: il fondo nella pagina, il foglio senza offerta, l'offerta rifiutata o non aperta, l'installazione riuscita.
- `tests/ui-agenda.test.js`: «La tua giornata» nascosta e vuota sotto i 1200 px; le ore uguali a quelle dell'Agenda (stesse righe, card e testi, con le chiavi `side:`); le attività senza ora in una riga sola, con «Organizza», quella che dice «Qualcosa è in ritardo» e le frasi al posto delle ore; resta su oggi quando si sceglie un altro giorno; il «+»; la linea dell'ora ogni minuto; compare e sparisce con la finestra, anche con `refreshSide()`, che non tocca il giorno dell'Agenda; la giornata libera.
- Passo 12.4 di P-012, `tests/ui-agenda.test.js`: «Da pianificare» sotto il calendario con il mese, anche vuota, e di nuovo in fondo con la settimana e con la finestra stretta; `tests/agenda.test.js`: le frasi di «La tua giornata».
- `tests/settings.test.js` (la riga) e `tests/ui-sync.test.js` (lo stato in breve, con `onChange`).
- `.github/scripts/test_ci_checks.py`: `check_wide_layout()` (la stessa misura in `index.html` e in `js/computer.js`) e `check_font_sizes()` in ogni foglio di stile.
- Passo 7.2, `tests/agenda.test.js`: le colonne della settimana, il giorno di «Nuova attività» e che cosa si vede; quando parte il trascinamento e con che cosa; i rifiuti; lo spostamento (solo il giorno; «Da pianificare» toglie anche ora e promemoria; «Annulla»; una ripetizione resta nella sua serie); le frasi; la preferenza `agendaWideView`.
- Passo 7.2, `tests/ui-agenda.test.js`, con eventi del puntatore finti su una pagina visibile: le sette colonne e sotto i 1200 px niente; «Mese | Settimana» ricordato, a parte dal telefono, con il mese tutto il calendario; frecce, «Oggi» e il giorno proposto; «Aggiungi», la modifica e «Torna: …»; il trascinamento su un altro giorno con «Annulla» e il clic finale ignorato; da e verso «Da pianificare»; i rifiuti (ripetizione, dito, giorno passato, completata); Esc, lo stesso giorno, un clic semplice; il giorno del calendario del mese, con la copia della card di lato.
- Passo 7.3, `tests/computer.test.js`: i tasti di ogni scheda, con le lettere maiuscole o minuscole; in Agenda anche le frecce e `T`, nelle altre schede no; `Ctrl+Z` e `⌘Z` solo da soli e solo con l'avviso; mai mentre si scrive, con un foglio aperto, trascinando, spente o con la finestra stretta; l'elenco del foglio ha ogni scorciatoia, e ogni riga fa quello che dice; come si vedono e come si leggono i tasti.
- Passo 7.3, `tests/ui-computer.test.js`, con tasti finti sulla pagina: ogni tasto fa la sua cosa al posto di quello che farebbe, e gli altri restano come sono; «?» e il fondo della barra aprono l'elenco a gruppi; i due interruttori insieme, con «Spente» in fondo alla barra; niente mentre si scrive, con un foglio aperto o trascinando; niente con la finestra stretta; `Ctrl+Z` o `⌘Z` secondo il computer; il fuoco che passa al contenuto invece di perdersi.
- Passo 7.3, `tests/ui-agenda.test.js`: `step()` e `goToday()` con il mese (anche nel mese prima) e con la settimana, e il fuoco da «Oggi» alla freccia. Qui, e nei test del passo 7.2, il fuoco si confronta con `===`: `assertEqual` confronta `JSON.stringify`, che per due elementi dà sempre `{}`.
- `tests/core.test.js`: la preferenza `shortcuts`.

## Risultati del passo 7.1
Prove dell'11 dicembre 2026 in Chromium 158 con Playwright 1.63, con l'orologio finto (giovedì 10 dicembre 2026, ore 9) e nove attività di esempio, nei due temi. La base è il passo 5.3 (versione 38).

- **Il telefono non cambia, 208 controlli superati su 208**: a 320, 360, 390, 430, 768, 1024, 1180 e 1199 px Focus, Agenda, Motivazione e il foglio delle Impostazioni (inizio e fine) sono identici pixel per pixel alla base, nei due temi; la barra delle schede e «Nuova attività» hanno la stessa posizione e gli stessi stili; `css/pc.css` non vale, «La tua giornata» e il fondo della barra non si vedono, le righe delle Impostazioni sono le stesse.
- **Il computer, 224 controlli superati su 224**, a 1200, 1280, 1440 e 1920 px nei due temi: la barra laterale alta quanto la finestra, con il fondo su una riga; il contenuto al massimo 1160 px; «La tua giornata» a destra, sotto l'aurora; tra i blocchi della lista nessuno spazio oltre i 40 px; niente scorrimento di lato, niente fuori dalla pagina o sotto la barra, nessun testo tagliato; in Agenda il calendario fermo a sinistra e il giorno sotto l'aurora; Motivazione su due colonne, con i numeri su tutta la larghezza; l'avviso al centro del contenuto.
- **Comportamento, 51 controlli superati su 51** (skill browser-qa e accessibility): la finestra che passa da 1440 px a 1100, 1199, 1200 e 720 (lo zoom al 200%); una spunta in «La tua giornata» e una nella lista, con «Annulla», aggiornano tutti e due i posti, e così la modifica di un titolo; il «+» di uno spazio libero propone oggi e l'ora, anche con un altro giorno scelto in Agenda; il fondo apre «Account» ed Esc riporta il fuoco sul fondo; la riga e il foglio «Aura sul computer», con il fuoco sul titolo ed Esc che torna alla riga; con un'offerta del browser finta, «Si installa con un clic», «Installa Aura» e «Installata su questo computer», con il fuoco sulla riga di stato; con Tab tutto in ordine, con il contorno visibile e coperto al massimo dalle parti fisse; senza «Riduci movimento» le animazioni muovono solo `transform` e `opacity`, e i colori cambiano in 180 ms; con la spaziatura del testo di WCAG 1.4.12 a 1200 px niente tagliato.
- **axe-core 4.10.2** (WCAG 2.0, 2.1 e 2.2, livelli A e AA) su Focus, Agenda, Motivazione, Impostazioni, «Aura sul computer» e «Account», a 1200 e 1440 px nei due temi: nessuna violazione, 52 controlli su 52. L'aurora dell'intestazione resta fuori, come nelle prove di prima: axe misura il suo testo contro lo sfondo della pagina e non contro l'aurora, e lo segnala anche nella base.
- **Skill make-interfaces-feel-better**, prima e dopo:

| Che cosa | Prima | Dopo |
|---|---|---|
| Il nome «Ambient» nella card della musica, a 1200 px | tagliato («Ambi…») | intero, anche con il testo spaziato |
| Uno spazio libero in «La tua giornata» | «h» da sola sulla seconda riga | due righe pari |
| Sopra «I tuoi numeri» | nessuno spazio (il margine si perde dove finiscono le colonne) | 24 px, come tra le card |
| Le completate e la nota del backup | divise tra le due colonne | su tutta la larghezza |

- **Velocità** a 1440 × 900 contro la base, che lì mostra la colonna del telefono; mediana di 9 prove alternate, senza orologio finto. Con la CPU normale: LCP 208 contro 188 ms, la spunta nella lista (INP) 40 contro 40 ms. Con la CPU 4 volte più lenta: LCP 664 contro 624 ms, la spunta 160 contro 136 ms (in un'altra serie, con l'orologio finto, 152 contro 168: nel rumore della misura). Il di più dell'apertura viene dal disegno di «La tua giornata» (senza disegnarla, 600 contro 600 ms): per questo si disegna subito dopo la lista. Disegnata insieme alla lista erano 720 contro 616 ms.
- **Test**: 614 test dell'app superati su 614 (19 nuovi) con il fuso di Roma, Los Angeles, Kiritimati, Calcutta e UTC, e nel controllo della CI; 53 test dei controlli della CI su 53 (6 nuovi).
- **Non provato**: Edge e Chrome veri su Windows, l'installazione vera, Safari sul Mac e la sincronizzazione con il server pubblicato. Vedi qui sotto.

## Risultati del passo 7.2
Prove dell'11 dicembre 2026 in Chromium 158 con Playwright 1.63, con l'orologio finto (giovedì 10 dicembre 2026, ore 9) e nove attività di esempio, nei due temi, con il mouse vero di Playwright (non eventi finti). La base è il passo 7.1 (versione 39).

- **Il telefono non cambia**: 208 controlli superati su 208 con «Mese» scelto per il computer, e 208 su 208 con «Settimana». Da 320 a 1199 px le schede e le Impostazioni sono identiche alla base, pixel per pixel, nei due temi.
- **Il computer, 120 controlli superati su 120**, a 1200, 1280, 1440 e 1920 px nei due temi, con il mese e con la settimana, anche con un giorno di sette attività e titoli lunghissimi («Precipitevolissimevolmente», una frase di 90 caratteri): nessuno scorrimento di lato, niente fuori dal contenuto né tagliato, sette colonne larghe uguali e allineate, la barra e «Da pianificare» larghe come le colonne, i pulsanti alti almeno 24 px.
- **Comportamento, 105 controlli superati su 105** (skill browser-qa e accessibility), con e senza «Riduci movimento»: da oggi a domani, con la copia che segue il mouse, la colonna accesa, la card nel posto nuovo, l'avviso e «Annulla» cliccato subito; il clic del rilascio che non apre la modifica e un clic semplice subito dopo che la apre; la ripetizione su «Da pianificare» (zona spenta, puntatore che dice di no, l'avviso, la card che torna); un giorno passato rifiutato e l'attività in ritardo portata a oggi; da «Da pianificare» a sabato; un'attività con l'ora su «Da pianificare» e «Annulla» che riporta giorno e ora; Esc, lo stesso giorno, fuori da ogni posto, la finestra che perde il fuoco; il mese, con un giorno del calendario acceso e uno passato spento; il dito, che non trascina; «Mese | Settimana» ricordato a parte dal telefono, frecce, «Oggi», il giorno proposto da «Nuova attività» e da «Aggiungi»; l'ordine del tasto Tab, il contorno del fuoco, Invio ed Esc che riporta il fuoco; la finestra che passa da 1280 a 1100, 1200 e 720 px.
- **Le liste delle tre skill, 15 controlli superati su 15**: nessuna violazione della CSP vera (senza scorciatoie di prova) cambiando vista e trascinando; con la spaziatura del testo di WCAG 1.4.12 a 1200 e 1440 px niente tagliato né sovrapposto; i bersagli (sotto); il fuoco in «Da pianificare» non coperto.
- **axe-core 4.10.2** (WCAG 2.0, 2.1 e 2.2, livelli A e AA) sull'Agenda con il mese (contro la base), con la settimana di oggi e con quella dopo, a 1200 e 1440 px nei due temi: nessuna violazione, 20 controlli su 20.
- **Skill make-interfaces-feel-better**, prima e dopo:

| Che cosa | Prima | Dopo |
|---|---|---|
| La copia trascinata sopra un giorno del calendario | copriva il giorno acceso | va sotto a destra del mouse: il giorno acceso si vede |
| «Attività numero 1» in una colonna di 1200 px | «Attività nu-mero 1» | «Attività» e «numero 1» su due righe: il trattino solo nelle parole da 8 lettere, 4 per parte |
| I numeri della colonna e la riga della card | a capo anche dentro «3 h 25 min» | a capo solo dopo «·» |
| «Mese», «Settimana» e «Aggiungi» con il dito | alti 34 e 36 px | 44 px |

  I raggi sono concentrici: la card (10 px) sta nella colonna (16 px) con 1 px di bordo e 6 di margine, 1 px dal calcolo esatto. Le ore e i numeri dei giorni hanno le cifre della stessa larghezza (`tabular-nums`); niente `transition: all`.
- **Velocità** a 1440 × 900 con 240 attività in più, contro la base; mediana di 5 prove, senza orologio finto. Il clic sulla scheda Agenda (Event Timing): con la CPU normale 64 ms la base, 56 il ramo con il mese, 32 con la settimana; con la CPU 4 volte più lenta 272, 264 e 104. Durante il trascinamento nessun movimento oltre i 16 ms; il rilascio, che salva e ridisegna, 40 ms (136 con la CPU 4 volte più lenta).
- **Test**: 632 test dell'app superati su 632 (18 nuovi) con il fuso di Roma, New York, Auckland, San Paolo e UTC, e nel controllo della CI.
- **Non provato**: Edge e Chrome veri su Windows con un mouse e un trackpad veri, Safari sul Mac, l'iPad da 12,9 pollici con il dito. Vedi qui sotto.

## Risultati del passo 7.3
Prove del 17 dicembre 2026 in Chromium 158 con Playwright 1.63, con l'orologio finto (giovedì 10 dicembre 2026, ore 9) e nove attività di esempio, nei due temi, con la tastiera vera di Playwright (non eventi finti) e la CSP vera. La base è il passo 7.2 (versione 40).

- **Il telefono non cambia**: 208 controlli superati su 208 con «Mese» scelto per il computer, e 208 su 208 con «Settimana». Da 320 a 1199 px le schede e le Impostazioni sono identiche alla base, pixel per pixel, nei due temi: «Scorciatoie», la riga delle Impostazioni e il foglio non si vedono.
- **La tastiera vera, 92 controlli superati su 92** (skill browser-qa e accessibility), a 1280 × 800 nei due temi: «Scorciatoie» in fondo alla barra, su una riga e allineata ad «Account»; `N` apre «Nuova attività» con il fuoco nel foglio; `1`, `2` e `3` le schede; `/` il foglio del volto; `?` l'elenco, con il fuoco sul titolo, tre gruppi e otto righe; con il foglio aperto `2` non cambia scheda; l'interruttore del foglio raggiunto con Tab e spento, salvato, con «Spente» in fondo alla barra e `2` che non fa più niente; la riga delle Impostazioni, nel gruppo «Aiuto», che le riaccende con un clic; in Agenda `→` il giorno dopo, `←` tenuta premuta fino a novembre, `T` di nuovo oggi, e sui giorni del calendario le frecce che spostano solo il fuoco; con «Settimana» `→` la settimana dopo e `T` questa; la scheda cambiata con il fuoco al contenuto; una spunta, `Ctrl+Z` che la rimette da fare e un secondo `Ctrl+Z` che non fa niente; a 1100 px niente; in un campo i tasti scrivono; nessun errore e nessuna violazione della CSP.
- **Le liste delle tre skill, 36 controlli superati su 36**: con la spaziatura del testo di WCAG 1.4.12, con il testo grande del browser e con tutti e due, a 1200 e 1440 px, niente tagliato né sovrapposto nella barra, nel foglio e nelle Impostazioni; i bersagli, con il mouse e con il dito: «Scorciatoie» 208 × 40 px, la riga delle Impostazioni 474 × 64, la riga dell'interruttore nel foglio 442 × 61; nel foglio l'ordine con Tab (Chiudi, l'interruttore, poi il browser e di nuovo Chiudi) e il fuoco mai coperto.
- **axe-core 4.10.2** (WCAG 2.0, 2.1 e 2.2, livelli A e AA) sulla pagina con il fondo della barra, sul foglio con le scorciatoie accese e spente e sulle Impostazioni, a 1200 e 1440 px nei due temi: nessuna violazione, 32 controlli su 32, con il nome, il ruolo (`switch`) e lo stato giusti per i due interruttori.
- **Mutazioni**: 28 piccoli errori messi apposta nel codice nuovo (una condizione tolta, un controllo saltato, il fuoco non spostato); i test li trovano tutti e 28. All'inizio tre passavano, perché i controlli del fuoco usavano `assertEqual`, che con due elementi passa sempre: ora si confrontano con `===`, anche quelli del passo 7.2.
- **Skill make-interfaces-feel-better**, prima e dopo:

| Che cosa | Prima | Dopo |
|---|---|---|
| La riga in fondo alla barra laterale | «Scorciatoie da tastiera» su due righe, 3 px più a destra di «Account» | «Scorciatoie» su una riga, con il «?» a destra, allineata ad «Account» |
| Il foglio «Scorciatoie da tastiera» a 1280 × 800 | 28 px da scorrere | tutto in vista: righe di 44 px e titoli dei gruppi più vicini |
| La riga in fondo alla barra con il testo grande e spaziato | «Scorciatoie» schiacciata contro il «?» | il «?» va sotto, a destra |

- **Test**: 646 test dell'app superati su 646 (14 nuovi) con il fuso di Roma, New York, Auckland, San Paolo e UTC, nella finestra della CI (780 × 380 px) e nel controllo della CI; 53 test dei controlli della CI su 53.
- **Non provato**: Edge e Chrome veri su Windows con una tastiera vera, Safari sul Mac con `⌘Z`, l'iPad da 12,9 pollici con la tastiera, un lettore dello schermo vero e la dettatura. Vedi qui sotto.

## Da verificare sul computer
Con Edge e Chrome su Windows, dall'indirizzo dell'app pubblicata:
1. La finestra a tutto schermo: barra laterale a sinistra, «La tua giornata» accanto alla lista, che comincia dalle ore, con le attività senza ora in una riga sola in cima; l'Agenda con il calendario e «Da pianificare» a sinistra, Motivazione su due colonne. Stringendo la finestra sotto i 1200 px torna la colonna del telefono, e allargandola di nuovo la disposizione del computer.
2. Una spunta in «La tua giornata»: la stessa attività si aggiorna nella lista, e viceversa; «Annulla».
3. Impostazioni › «Aura sul computer»: in Edge e in Chrome il pulsante «Installa Aura» (o i passi dal menu); installata, Aura si apre nella sua finestra con l'icona nella barra delle applicazioni, e la riga dice «Installata: la stai usando».
4. Con l'accesso con Google: le stesse attività dell'iPhone; in fondo alla barra «Sincronizzato alle …».
5. Promemoria sul computer, se li attivi: arrivano come notifiche di Windows.
6. Agenda › «Settimana»: i sette giorni uno accanto all'altro. Con il mouse porta un'attività da oggi a domani: si sposta, e «Annulla» la riporta. Porta su «Da pianificare» un'attività che si ripete: torna al suo posto e l'avviso spiega perché. Lo stesso con il trackpad.
7. Agenda › «Mese»: porta un'attività del giorno su un altro giorno del calendario; il giorno si accende mentre ci passi sopra. Poi una da «Da pianificare», sotto il calendario, su un giorno, e una del giorno su «Da pianificare».
8. Ricaricando la pagina, l'Agenda è ancora su «Settimana» (o «Mese»), e sull'iPhone resta com'era.
9. Fuori da un campo: `N` apre «Nuova attività», `C` apre «Cerca», `1`, `2` e `3` cambiano scheda, `?` apre l'elenco delle scorciatoie. In Agenda `←` e `→` cambiano giorno (con «Settimana», settimana) e `T` torna a oggi.
10. Spunta un'attività e, mentre si vede l'avviso, premi `Ctrl+Z` (`⌘Z` sul Mac): torna da fare. Scrivendo il titolo di un'attività le lettere si scrivono, e `Ctrl+Z` annulla solo il testo.
11. Impostazioni › «Scorciatoie da tastiera»: spente, i tasti non fanno più niente e in fondo alla barra c'è «Spente»; riaccese, funzionano di nuovo. Ricaricando la pagina la scelta resta.
