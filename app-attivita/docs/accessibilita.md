# Leggere e usare Aura con le impostazioni di accessibilità (dalla versione 85; da provare sull'iPhone e sul computer)

Aura segue da sola quello che si è scelto nel telefono e nel computer: nell'app non c'è niente da accendere. Questa pagina dice che cosa cambia con ogni impostazione, e perché. Due stanno già in [tre-modalita.md](tre-modalita.md): «Dimensione testo» («Passi a parte, dopo la fase 2a») e «Riduci movimento», che spegne le animazioni.

| Impostazione | Dove si accende | Che cosa sente l'app |
|---|---|---|
| «Aumenta contrasto» | iPhone e iPad: Impostazioni › Accessibilità › Schermo e dimensioni testo. Mac: Impostazioni di Sistema › Accessibilità › Schermo | `prefers-contrast: more` |
| Temi a contrasto elevato | Windows: Impostazioni › Accessibilità › Temi a contrasto, o Alt sinistro + Maiusc sinistro + Stamp | `forced-colors: active` |
| Lettore dello schermo | VoiceOver su iPhone e Mac, TalkBack su Android, Assistente vocale su Windows | niente: legge la pagina |

## «Aumenta contrasto»
Chi lo accende vuole leggere tutto e vedere dove finiscono le cose. Cambiano solo i colori, mai le misure né i posti:
- **Le scritte** arrivano almeno a 7:1 sul loro fondo (4,5:1 quelle grandi), anche quelle che di solito sono più tenui: durate, date, aiuti sotto i campi, esempi. Senza l'impostazione restano almeno a 4,5:1.
- **I bordi** di card, campi, pulsanti e fogli arrivano almeno a 3:1. Di solito sono un filo leggero, perché le card si riconoscono dall'ombra e dal fondo.
- **L'intestazione** perde i bagliori colorati e resta viola; la pillola della serie ha il suo bordo. Nel focus a tutto schermo l'aurora si vede meno, e il vetro dentro l'anello è più scuro.
- **Nel tema scuro l'accento diventa chiaro**, con la scritta scura sopra: «Nuova attività», le spunte, il giorno scelto, gli interruttori accesi. Un viola abbastanza scuro da reggere il testo bianco a 7:1 si perderebbe sullo sfondo.

**Com'è fatto**: un blocco `@media (prefers-contrast: more)` in `css/style.css`, dopo il tema scuro, che cambia solo variabili (e tre regole in fondo). Dove non basta una variabile la regola sta accanto agli stili della sua cosa, come per le stelle più tenui di «Il tuo anno». Un colore nuovo per una scritta o per un bordo va aggiunto anche lì, **nei due temi**: la CI si ferma se una variabile c'è in un tema solo o ha un nome che non esiste (`check_more_contrast()`). `--hero-top` non cambia, perché la barra di stato del telefono ha lo stesso colore (`BAR_COLORS` di `js/theme.js`).

## I temi a contrasto elevato di Windows
Con questi temi i colori li sceglie chi usa il computer: il browser mette i suoi al posto di quelli dell'app, e toglie sfumature e ombre. In Aura uno sfondo dice che cosa è scelto, dove finisce un pulsante, a che punto è una barra: prima, con un tema così, non si capiva più quale scheda fosse aperta, se un interruttore fosse acceso, quale giorno fosse scelto, e dietro il focus a tutto schermo si vedeva l'app. Adesso:
- **Che cosa è scelto** ha il colore della selezione del sistema: la scheda aperta, il giorno, i chip, le liste, le spunte, gli interruttori accesi, il tema.
- **Dove finiscono le cose**: pulsanti, fogli e avvisi hanno un bordo, doppio per quelli principali; i pulsanti di solo testo sono sottolineati. «Nuova attività» e il focus a tutto schermo hanno un fondo pieno.
- **Quanto manca**: barre e anelli hanno il giro intero come un filo e la parte che conta spessa.
- **I giorni di vacanza** nel calendario ([vacanza.md](vacanza.md)) hanno la striscia con il bordo, e così la riga «In vacanza» in cima a Focus.
- **Il fuoco della tastiera** ha sempre un contorno, anche dove di solito è un'ombra.
- **Restano com'erano** le figure (i temi, i premi del negozio, il cielo della settimana e quello dell'anno, il volto di Aura) e i colori delle liste, con un filo intorno.

**Com'è fatto**: un foglio a parte, `css/contrast.css`, che `index.html` carica con `media="(forced-colors: active)"`: senza un tema a contrasto elevato non vale niente. Usa solo i colori di sistema (`CanvasText`, `ButtonText`, `Highlight`…); la CI controlla l'una e l'altra cosa (`check_contrast()`). Tre cose da sapere: in Chrome `Highlight` lascia vedere un po' quello che c'è sotto; agli SVG il browser lascia il colore dell'app, quindi le icone prendono quello del testo intorno; il verde degli esempi nei campi e il giallo delle righe che si aprono li decide il tema.

## Il lettore dello schermo
- **Il fuoco non si perde** passando da un foglio a un altro, per esempio dalla chat di Aura a «In vacanza» o a «Organizza la giornata»: chiuso il secondo si torna nella pagina, dov'era prima del primo (`shut()` di `js/app.js`).
- **Gli elenchi**: Safari non annuncia come elenco un `<ul>` senza pallini, e quelli di Aura non li hanno. Ogni elenco ha quindi `role="list"`: VoiceOver dice quante voci ci sono e quando si entra e si esce. Vale anche per quelli creati da JavaScript, con `setAttribute('role', 'list')`. La CI si ferma su un elenco senza ruolo (`check_lists()`).
- **I nomi**: «120+» si legge «120+ minuti», come gli altri tempi; nelle righe di «Oppure», in «Cosa faccio adesso?», il titolo e la durata sono due parole separate.

## Il testo molto grande e spaziato
- **I tre numeri in alto** («Per oggi», «Tempo», «Fatte oggi») vanno su due righe quando non ci stanno (`.is-stacked`, `fitStats()` di `js/app.js`). Se non basta, su uno schermo di 320 o 360 px con il testo grande e la spaziatura di WCAG 1.4.12, un riquadro va a capo (`.is-wrapped`): prima la pagina si allargava fino a 387 px.
- **«Torna: Palestra · 18:00»** non comincia mai una riga con il puntino. Dal passo 21.3 di P-021 nemmeno la riga «Capito: …» sotto una frase, il valore di «Avviso», la nota in «Cerca» e le righe di Aura in chat.
- **In Motivazione**, sotto i 390 px, il saldo dei premi e del negozio e la riga «Apri il negozio» vanno a capo quando non ci stanno; in «I tuoi numeri» un valore lungo, come «248 giorni», va a capo invece di finire con i puntini. In Focus i due chip di serie e punti si mettono uno sotto l'altro.

## Come si prova
In Chrome e in Edge: strumenti per sviluppatori › Rendering › «Emulate CSS media feature prefers-contrast» e «forced-colors». Sull'iPhone basta accendere «Aumenta contrasto»: Aura cambia subito, anche aperta.

## Da verificare sull'iPhone e sul computer
- iPhone, «Aumenta contrasto» acceso, nei due temi: le scritte più scure (o più chiare, nel tema scuro), un bordo intorno a card e campi, l'intestazione senza bagliori. Spegnendolo torna tutto come prima.
- iPhone, VoiceOver: entrando in un elenco dice quante voci ha.
- Windows, un tema a contrasto elevato: si vede quale scheda è aperta, quale giorno è scelto e quali interruttori sono accesi; il focus a tutto schermo ha un fondo pieno.
