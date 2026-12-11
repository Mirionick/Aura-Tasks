# Aura sul computer (passo 7.1 realizzato, gratuito; da provare sul computer)

Passo 7.1 di [P-007](../../docs/proposte/P-007.md): sul computer, con la finestra larga **almeno 1200 px**, Aura si dispone per lo schermo grande. È la stessa app, allo stesso indirizzo, con gli stessi dati: cambia solo la disposizione. Sotto i 1200 px (telefono, iPad in verticale, finestre strette) resta identica, pixel per pixel.

La disposizione è un foglio di stile a parte, `css/pc.css`. Gli elementi nuovi sono tre, tutti nascosti sotto i 1200 px: «La tua giornata» in Focus, il fondo della barra laterale e la riga «Aura sul computer» delle Impostazioni, con il suo foglio. La logica pura sta in `js/computer.js` (`Aura.computer`), la pagina in `js/ui-computer.js` (`Aura.computerUI`) e, per «La tua giornata», in `js/ui-agenda.js`.

## Quando vale
- **Da 1200 px di larghezza** della finestra, in px CSS: un portatile o un monitor, e l'iPad da 12,9 pollici in orizzontale (1366 px). L'iPad da 11 pollici in orizzontale (1194 px) resta con la disposizione del telefono: a 1024 px due colonne erano troppo strette (il giorno largo 250 px).
- **Lo stesso numero in due posti**: il `<link>` di `css/pc.css` in `index.html` ha `media="(min-width: 1200px)"`, e `Aura.computer.WIDE` dice lo stesso a `matchMedia`, per gli script. La CI controlla che siano uguali (`check_wide_layout()` di `.github/scripts/run-frontend-tests.py`).
- **Lo zoom del browser** cambia la larghezza in px CSS: al 200% una finestra di 1440 px diventa larga 720 e Aura torna alla colonna del telefono. È voluto: ingrandendo niente si perde (WCAG 1.4.10). Allargando o stringendo la finestra la disposizione cambia subito, senza ricaricare (`change` di `matchMedia`).

## La barra laterale
- **La barra delle schede** (`#tabbar`, la stessa del telefono) diventa una barra a sinistra, larga 236 px e alta quanto la finestra: Focus, Agenda e Motivazione uno sotto l'altro, con la stessa pillola che scivola, in verticale (`translateY`).
- **«Nuova attività»** (`#add-button`, lo stesso pulsante) sta in cima alla barra, sopra le schede. Apre lo stesso foglio di oggi; in Agenda propone il giorno scelto, come sul telefono.
- **In fondo, l'account** (`#side-foot`): un pallino colorato, «Account» e lo stato della sincronizzazione in breve, su una riga. Apre il foglio «Account». Che cosa dice:
  - senza l'accesso: «Accedi per sincronizzare» (pallino grigio);
  - con l'accesso, la sincronizzazione in breve (`brief()` di `js/ui-sync.js`): «Sincronizzato alle 18:58» (verde), «Sincronizzo…» (viola), «Non ancora sincronizzato» (grigio), «Senza internet: riprovo da solo», «Server occupato: riprovo da solo», «Non ancora attiva sul server», «Ferma: troppi dati sul server», «Ferma fino a domani», «Risposta strana: riprovo più tardi», «Memoria del browser piena», «Accedi di nuovo con Google», «C'è una domanda per te» (ambra). Ogni frase sta in una riga (al massimo 34 caratteri, lo controlla un test). Le parole dicono lo stato a tutti; il pallino è solo per gli occhi (`aria-hidden`);
  - senza il server (da `file://` o senza indirizzo del server), come la riga «Account» delle Impostazioni, per esempio «Solo nell'app pubblicata», e non si apre.
  - Si aggiorna a ogni cambio della sincronizzazione (`onChange` di `js/ui-sync.js`), all'accesso e all'uscita, e ogni minuto («alle 18:58» diventa «ieri alle 18:58» dopo mezzanotte).
- **Campanella e rotella** restano in alto a destra, nell'intestazione.
- Il passo 7.3 aggiungerà in fondo «Scorciatoie da tastiera».

## Intestazione e contenuto
Fino a 1160 px di larghezza, al centro dello spazio a destra della barra. In basso non c'è più niente di fisso: il contenuto finisce con 64 px di margine, e con la tastiera il browser porta in vista l'elemento con il fuoco senza il margine per la barra del telefono.

## Focus: la lista e «La tua giornata»
- **A sinistra la lista**, come sul telefono e nello stesso ordine: il volto e la striscia di Aura, la musica, In ritardo, Oggi, Senza data, «Completate oggi».
- **A destra «La tua giornata»** (`#day-side`, larga da 320 a 380 px: 320 con la finestra di 1200 px, perché le card della musica nella lista restino intere, e 380 da 1424 px): il giorno di oggi disegnato come il giorno dell'Agenda, con gli stessi blocchi (`dayBlocks()` di `js/ui-agenda.js`): «In giornata», «Con orario» con la linea dell'ora, gli spazi liberi con il «+» e le sovrapposizioni, oppure «Giornata libera…». Sopra, i numeri del giorno («4 attività · 3 h»). Le righe «Torna: …» del passo 5.3 non ci sono mai: oggi c'è già l'attività vera.
- **Resta in vista** mentre la lista scorre (`position: sticky`). Se è più alta della finestra, scorre da sola.
- **Sempre oggi**, qualunque giorno sia scelto nel calendario dell'Agenda. Il «+» di uno spazio libero apre «Nuova attività» per oggi, a quell'ora. Spunta, modifica, cestino e scorrimento delle card funzionano come nella lista (li gestiscono `app.js` e `js/ui-swipe.js` su tutto `#main`): una spunta qui aggiorna anche la lista, e viceversa.
- **Ogni minuto** la linea dell'ora avanza; le righe si rifanno solo quando cambiano (la linea passa un'attività, uno spazio libero si accorcia), come nell'Agenda. A mezzanotte il giorno nuovo.
- **Movimenti**: le chiavi `data-flip` di «La tua giornata» cominciano con `side:`. La stessa attività sta anche nella lista, e due chiavi uguali farebbero scivolare la card sbagliata (`js/motion.js` le cerca per chiave).
- **Sotto i 1200 px** resta nascosta e vuota: non si disegna, quindi sul telefono non costa niente. Allargando la finestra si disegna (`ctx.onWide` di `js/ui-computer.js`, che chiama `refreshSide()` di `js/ui-agenda.js`), stringendola si svuota.
- **All'apertura** si disegna subito dopo la lista, al fotogramma che segue il primo disegno della pagina (due `requestAnimationFrame` in `app.js`, poi `refreshSide()`): la lista, che si guarda per prima, arriva sullo schermo senza aspettare «La tua giornata». Da lì in poi si disegna insieme al resto, a ogni cambiamento.
- **Nella colonna stretta** la frase di uno spazio libero («Libero dalle 12:40 alle 18:00 · 5 h 20 min») va a capo in due righe pari (`text-wrap: balance`), senza «h» da sola.
- **La musica**: le cinque card dei generi, nella colonna della lista, un po' più vicine (6 px invece di 8) e con meno margine dentro (8 px per lato invece di 10): così a 1200 px il nome «Ambient» resta intero anche con la spaziatura del testo di WCAG 1.4.12.
- **La griglia**: due colonne, e le righe della lista al massimo sei, più l'ultima flessibile (`grid-template-rows: repeat(6, auto) 1fr`), che prende l'altezza in più di «La tua giornata» (su tutte le righe, `grid-row: 1 / -1`): così tra i blocchi della lista non si aprono spazi.

## Agenda
Il calendario a sinistra, largo 420 px, fermo mentre si scorre (`sticky`); a destra il giorno scelto, «Prossimi giorni» e «Da pianificare». L'ordine degli elementi non cambia: con la tastiera e con il lettore di schermo prima il calendario, poi il giorno.

## Motivazione
Le card su due colonne (`columns: 2`), nello stesso ordine di lettura del telefono: prima tutta la colonna di sinistra, poi quella di destra. Una card non si spezza tra due colonne. Da «I tuoi numeri» in giù (i numeri, le completate e la nota del backup) tutta la larghezza, con lo stesso spazio di 24 px sopra «I tuoi numeri» che c'è tra le card.

## Fogli e avvisi
- I fogli sono come oggi: una finestra al centro.
- Gli avvisi con «Annulla» stanno in basso, al centro dello spazio del contenuto (a destra della barra laterale); dentro un foglio, al centro della finestra come il foglio.

## «Aura sul computer» nelle Impostazioni
- **La riga**, nel gruppo «Aiuto» dopo «Rivedi il tour», c'è solo con la finestra larga. Dice com'è l'installazione (`Aura.computer.install()`):

| Caso | Riga | Riga di stato del foglio |
|---|---|---|
| Aperta come app installata (`display-mode: standalone`) | «Installata: la stai usando» | «Stai usando Aura installata: si apre dalla sua icona, come un programma.» |
| Il browser l'ha appena installata (`appinstalled`), ma questa è ancora la sua scheda | «Installata su questo computer» | «Aura è installata: la trovi tra le app del computer, con la sua icona.» |
| Il browser offre di installarla con un clic (`beforeinstallprompt`: Edge e Chrome) | «Si installa con un clic» | «Questo browser installa Aura con un clic.» |
| Altrimenti (Firefox, Safari, o il browser non l'ha ancora offerta) | «Si installa dal browser» | «Si installa dal menu del browser: i passi sono qui sotto.» |

- **Il foglio** (`#computer-sheet`): che cos'è («la stessa Aura del telefono, allo stesso indirizzo… niente da scaricare, niente store, gratis»), la riga di stato, poi «Installala»: il pulsante **«Installa Aura»** solo quando il browser lo offre, e i passi per Edge (menu ⋯, «App», «Installa questo sito come app»), Chrome (l'icona nella barra dell'indirizzo) e Safari sul Mac (menu Archivio, «Aggiungi al Dock»). Installata, pulsante e passi spariscono. Sotto, «Le stesse attività del telefono» con il pulsante «Account».
- **«Installa Aura»** apre la finestra del browser. L'offerta si usa una volta sola: se si rifiuta, o il browser non la apre, restano i passi dal menu. Il fuoco va alla riga di stato, che dice com'è finita.
- **L'offerta del browser** si ascolta da quando si carica la pagina, anche prima dell'avvio, e senza `preventDefault()`: dove il browser mostra da sé il suo invito (Chrome sui telefoni Android) continua a farlo.

## Accessibilità e movimento
- Gli elementi sono gli stessi del telefono, nello stesso ordine: con la tastiera prima l'intestazione, poi il contenuto, poi le schede, «Nuova attività» e l'account. «La tua giornata» viene dopo la lista di Focus.
- Le misure del testo passano da `var(--px)`, come in `style.css`: crescono con «Dimensione testo» e con lo zoom. La CI lo controlla in tutti i fogli di stile (`check_font_sizes()`).
- Nelle animazioni solo `transform` e `opacity`: la pillola scivola in verticale con `translateY`.

## Codice
- `css/pc.css`: la disposizione, con `media="(min-width: 1200px)"`. In `css/style.css` solo `.side-foot` e `.settings__pc` nascosti (li mostra `pc.css`).
- `js/computer.js` (logica pura, testata): `WIDE`, `TEXTS`, `footer({ account, signedIn, sync })`, `install({ standalone, installed, canPrompt })`.
- `js/ui-computer.js`: gli ascoltatori di `beforeinstallprompt` e `appinstalled`, il fondo della barra laterale, il foglio, `isWide()` e il cambio di larghezza. Avviato da `app.js` con `Aura.computerUI.init()`, dopo `ui-sync.js`; restituisce `isWide`, `installInfo`, `open`, `render`, `renderFooter`.
- `js/ui-agenda.js`: `dayBlocks()` (i blocchi di un giorno, con il prefisso delle chiavi), usata dal giorno scelto e da `renderSide()`; `tick()` muove la linea dell'ora in tutti e due; `refreshSide()` disegna solo «La tua giornata», per l'apertura e per il cambio di larghezza.
- `js/app.js`: avvia `Aura.computerUI` e passa a `js/ui-agenda.js` un `isWide()` che diventa vero solo dopo il primo disegno della pagina.
- `js/ui-sync.js`: `brief()` e `TEXTS.brief`, e `ctx.onChange` a ogni cambio dello stato.
- `js/settings.js` e `js/ui-settings.js`: la riga `computer`.
- `index.html`: «La tua giornata» in fondo a `#tab-focus`, il fondo della barra dopo «Nuova attività», la riga nel gruppo «Aiuto», il foglio, l'icona `i-computer`.
- `sw.js`: `css/pc.css`, `js/computer.js` e `js/ui-computer.js` tra i file offline.
- Niente dati nuovi: schema, backup, server e CSP non cambiano.

## Test
- `tests/computer.test.js`: la misura, il fondo della barra (senza accesso, con accesso, senza server), l'installazione nei quattro casi e chi vince.
- `tests/ui-computer.test.js`: il fondo nella pagina, il foglio senza offerta, l'offerta rifiutata o non aperta, l'installazione riuscita.
- `tests/ui-agenda.test.js`: «La tua giornata» nascosta e vuota sotto i 1200 px; uguale al giorno dell'Agenda (stessi blocchi, righe, card e testi, con le chiavi `side:`); resta su oggi quando si sceglie un altro giorno; il «+»; la linea dell'ora ogni minuto; compare e sparisce con la finestra, anche con `refreshSide()`, che non tocca il giorno dell'Agenda; la giornata libera.
- `tests/settings.test.js` (la riga) e `tests/ui-sync.test.js` (lo stato in breve, con `onChange`).
- `.github/scripts/test_ci_checks.py`: `check_wide_layout()` (la stessa misura in `index.html` e in `js/computer.js`) e `check_font_sizes()` in ogni foglio di stile.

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

## Da verificare sul computer
Con Edge e Chrome su Windows, dall'indirizzo dell'app pubblicata:
1. La finestra a tutto schermo: barra laterale a sinistra, «La tua giornata» accanto alla lista, l'Agenda con il calendario a sinistra, Motivazione su due colonne. Stringendo la finestra sotto i 1200 px torna la colonna del telefono, e allargandola di nuovo la disposizione del computer.
2. Una spunta in «La tua giornata»: la stessa attività si aggiorna nella lista, e viceversa; «Annulla».
3. Impostazioni › «Aura sul computer»: in Edge e in Chrome il pulsante «Installa Aura» (o i passi dal menu); installata, Aura si apre nella sua finestra con l'icona nella barra delle applicazioni, e la riga dice «Installata: la stai usando».
4. Con l'accesso con Google: le stesse attività dell'iPhone; in fondo alla barra «Sincronizzato alle …».
5. Promemoria sul computer, se li attivi: arrivano come notifiche di Windows.
