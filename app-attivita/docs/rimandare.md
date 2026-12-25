# Rimandare a domani (passo 14.1 realizzato, gratuito; da provare sull'iPhone)

Passo 14.1 di [P-014](../../docs/proposte/P-014.md). Rimandare è la cosa che si fa più spesso con un'attività, dopo completarla, e chiedeva tre tocchi: aprire il foglio, «Domani», «Salva modifiche». Adesso basta **un gesto corto verso sinistra**, o un clic, e c'è sempre «Annulla».

Regole pure in `js/later.js` (`Aura.later`), con i test in `tests/later.test.js`; il gesto, con le sue misure, è in [scorrimento.md](scorrimento.md); il pulsante, l'avviso e la card che vola sono in `js/app.js`.

## In che giorno va
| L'attività è | Va a | La scritta |
|---|---|---|
| di oggi, in ritardo o senza giorno | domani | «Domani» |
| di un giorno che deve ancora venire | il giorno dopo il suo | «Sab 19», «Ven 1 gen» |

- **Cambia solo il giorno**: ora, durata, energia, avviso, ripetizione, lista, passi e nota restano.
- **Di un'attività che si ripete si sposta solo quella volta**: la regola resta, e l'avviso lo dice («Spostata a domani, solo questa volta»). Una che si ripete ogni giorno, rimandata a domani, per oggi salta: completandola domani, la prossima è dopodomani, come sempre ([ripetizioni.md](ripetizioni.md)).
- Una completata, o una che sta finendo di completarsi, non si rimanda.

## Con il dito
Uno scorrimento corto verso sinistra scopre «Domani»: lasciando lì, l'attività passa a domani. **Un colpo veloce fa lo stesso**, e non elimina più: il gesto più facile è quello che non fa perdere niente. Per eliminare si va fino in fondo e ci si ferma, finché compare «Elimina».

## Con il mouse e con la tastiera
- Passando su una card compare **«Domani» accanto al cestino**, con il giorno scritto. Non occupa posto: sta sopra la fine di un titolo lungo, che gli sfuma sotto, e a riposo la card è quella di prima. Il clic lo prende solo la pillola; sul resto della card si apre l'attività, come sempre.
- **Dove le card sono strette** resta l'icona, un calendario con una freccia: in «La tua giornata», nel giorno dell'Agenda con la finestra sotto i 1360 px, e con la finestra sotto i 560 px.
- **Con la tastiera** ci si arriva con Tab, subito prima del cestino. Fatto, il fuoco passa allo stesso pulsante della card accanto: tre attività si rimandano con tre volte Invio. Lo stesso vale adesso per il cestino.
- Non c'è in «Da pianificare», dove c'è già «Metti a…», che sceglie il giorno, né nelle card piccole della settimana, che si trascinano ([computer.md](computer.md)).

## Che cosa si vede
- **L'avviso** dice dov'è andata: «Spostata a domani · ora in Agenda», «Spostata a sab 19», con «Annulla».
- **Da Focus la card vola verso «Agenda»**, dove adesso si trova: nella barra in basso, o in quella laterale sul computer, e l'icona della scheda fa un piccolo salto. Nell'Agenda la card scivola al suo giorno nuovo e si illumina, se da lì si vede; altrimenti continua il gesto e sfuma.
- **«Annulla»** rimette l'attività nel giorno di prima, anche in nessuno, e lascia il resto com'è. Se intanto è stata completata, eliminata o messa in un altro giorno, non tocca niente.

## Accessibilità
- Il gesto non è l'unica strada: con VoiceOver il giorno si cambia dal foglio dell'attività, con «Domani» tra i giorni.
- Il pulsante si chiama «Rimanda a domani: Rispondere a Rossi» (o «Metti a domani: …» senza un giorno): dentro c'è la scritta che si vede, così lo trova anche chi comanda il computer con la voce. È alto 44 px.
- L'avviso è una regione «live»: chi non vede la card che vola sente dov'è andata.
- Con «Riduci movimento» la card non vola: l'attività cambia posto, e l'avviso c'è lo stesso.

## Dati
Niente di nuovo: cambia `date` dell'attività, come salvando dal foglio. I promemoria si rifanno da soli per il giorno nuovo, e con la sincronizzazione arriva agli altri dispositivi.

## Codice
- `js/later.js`: `nextDay` (il giorno), `dayLabel` (la scritta), `actionLabel` (il nome del pulsante), `postpone` (con `Aura.agenda.moveTask`, la stessa regola del trascinamento) e `undo`. Niente DOM.
- `js/swipe.js` e `js/ui-swipe.js`: i due momenti verso sinistra ([scorrimento.md](scorrimento.md), «Codice»).
- `js/app.js`: `onLater(id, slideX)`, il pulsante in `buildTask()`, `fromCard()` per il fuoco che passa alla card accanto, `tabIcon()`.
- `js/motion.js`: `fly` in `play()`, il fantasma della card che va verso un punto dello schermo rimpicciolendo. Una card che vola, o che scivola via, adesso ha la sua uscita anche quando con lei se ne va tutta la sezione.
- `js/agenda.js`: `moveText` dice «solo questa volta» anche trascinando una ripetizione.

## Risultati
Prove del 26 dicembre 2026 in Chromium 158 con Playwright 1.63, con l'orologio finto (giovedì 17 dicembre 2026) e il dito simulato dal protocollo di Chrome. WebKit qui non c'è: Safari va provato sull'iPhone.
- **Il gesto, il pulsante e «Annulla»**: 66 controlli al telefono e 31 al computer, nei due temi, con il testo a 17, 23 e 28 px. Scorrimenti lenti, fino in fondo, veloci, cominciati a metà card, ripensati, in verticale; di oggi, in ritardo, di un altro giorno, senza giorno, ripetute; in Focus e nell'Agenda; l'ultima card di una sezione; con una lista scelta; con «Riduci movimento»; il mouse, e la tastiera per tre attività di fila.
- **Le misure**: 198 per ogni grandezza del testo (17, 23 e 28 px), da 320 a 1920 px. Quando «Domani» comincia a valere la sua scritta è già intera (o la card è a metà); i contrasti sono almeno 4,5 a 1; con il mouse resta libero almeno il 60% del titolo, e a metà card si apre l'attività.
- **Accessibilità**: 19 controlli al telefono e 10 al computer, nei due temi, anche con il testo grande. axe-core 4.10.2 con il dito fermo in ogni momento del gesto e con i pulsanti in vista: nessuna violazione. Chi ascolta non sente lo sfondo; il testo spaziato di WCAG 1.4.12 resta intero; con i colori forzati di Windows le scritte si leggono.
- **A riposo** 96 schermate su 96, nei due temi e da 320 a 1280 px, sono identiche alla versione 69.
- **Fluidità**: con il processore rallentato di 6 volte, 85 spostamenti di una card chiedono da 75 a 87 ms di lavoro agli script (prima da 73 a 82), e lo stesso tempo al resto della pagina.

## Da provare
Sull'iPhone:
1. Una card con un gesto corto verso sinistra: «Domani», la card che vola verso «Agenda», «Annulla».
2. Un colpo veloce verso sinistra: rimanda, non elimina.
3. Fino in fondo, fermandosi: «Elimina».
4. Un'attività dell'Agenda di un giorno che deve ancora venire: la scritta dice il giorno dopo il suo.

Sul computer:
5. Passare su una card e cliccare «Domani»; con la tastiera Tab, poi Invio più volte.
