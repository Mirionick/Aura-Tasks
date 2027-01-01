# La guida «Che cosa sa fare Aura» (passi 17.1, 17.2 e 17.3 realizzati, gratuita; da provare sull'iPhone)

Passi 17.1, 17.2 e 17.3 di [P-017](../../docs/proposte/P-017.md). Il tour ([aura-volto.md](aura-volto.md)) racconta le tre schede in quattro schermate; tutto il resto si scopriva per caso. Adesso **ogni cosa che Aura sa fare sta in un foglio solo**, divisa per quello che si vuole ottenere, con un esempio da provare o un pulsante che ci porta.

Si apre dalle Impostazioni: **«Che cosa sa fare Aura»** è la prima riga di «Aiuto», sopra «Rivedi il tour». Oppure **si chiede**, ad Aura, a Siri o in «Cerca» (più sotto, «Chiederlo»). E quando una versione nuova porta qualcosa, un avviso la apre lì («Le novità»). Funziona anche senza rete.

I testi e la ricerca stanno in `js/guide.js` (`Aura.guide`, senza DOM), con i test in `tests/guide.test.js`; le domande in `js/ask.js` (`Aura.ask`, senza DOM), con i test in `tests/ask.test.js`; le novità in `js/news.js` (`Aura.news`, senza DOM), con i test in `tests/news.test.js`; il foglio in `js/ui-guide.js`, con i test in `tests/ui-guide.test.js`.

## Gli argomenti
Otto, chiusi: un tocco ne apre uno, e se ne possono tenere aperti più di uno. Sotto il nome c'è scritto che cosa contengono.

| Argomento | Le voci, in breve |
|---|---|
| Scrivere le attività | le frasi, entro quando, le ripetizioni e quelle che finiscono, l'avviso, «Più di una», la nota, i passi, riscriverne una già fatta |
| Fare e rimandare | «Cosa faccio adesso?», completare, rimandare, modificare, più attività insieme, l'ordine che si vuole, «Sistemale», il focus, la musica |
| Pianificare | il calendario, «Organizza», «Pianificale», gli avvisi, il buongiorno, «Invia» |
| Liste e spesa | le liste, la spesa, «Le solite», «Rimettile tutte» |
| Parlare con Aura | la chat, chiedere come si fa una cosa, la voce, i permessi, «Dividi in passi», Siri, i link condivisi, Claude |
| Restare in moto | punti e serie, la vacanza, le sfide, l'obiettivo, le abitudini, le settimane, l'anno e la sua immagine, il negozio, i premi |
| Trovare e non perdere niente | «Cerca», la cronologia, «Annulla», le bozze, il backup, la privacy |
| Telefono e computer | installarla, il computer, l'account, l'ultima versione, il tema, trascinare con il mouse, le scorciatoie |

## Una voce
- **Parte da un bisogno** («Rimettersi in pari», «Mandarla a qualcuno») e dice in una o due frasi come si fa.
- **La frase d'esempio con «Prova»** è un pulsante solo: apre «Nuova attività» già scritta, con quello che Aura ha capito. Una riga dice da dove viene: «Un esempio della guida: cambialo, aggiungilo o chiudi». Da sola non salva niente, e chiusa com'era non resta neanche tra quelle da riprendere ([bozze.md](bozze.md)). Se si aggiunge, si chiude anche la guida, e si vede l'attività nuova con il suo «Annulla».
- **«Mostrami»** porta dove sta la cosa:
  - **un foglio** si apre sopra la guida, e chiudendolo si torna lì. Se la cosa sta dentro il foglio, per esempio «Più di una», la segna;
  - **un punto di una scheda o delle Impostazioni**: la guida si chiude, ci si arriva e un bordo lo segna per un paio di secondi. Un avviso dice che cosa guardare e ha **«Torna alla guida»**, che la riapre com'era, allo stesso punto.
- **Completare e rimandare si vedono fare**: la prima card di Focus scorre un po' da sola, scopre «Fatto» o «Domani», aspetta un momento e torna al suo posto. Non succede niente all'attività ([scorrimento.md](scorrimento.md)).
- **Quando adesso non c'è niente da mostrare**, al posto del pulsante la voce dice quando compare: «Compare con almeno due attività in ritardo.»
- **Se si sta guardando una lista sola** e lì la cosa non c'è, «Mostrami» passa a «Tutte».

## Cercare
Il campo in cima cerca tra tutte le voci mentre si scrive, senza badare ad accenti e maiuscole:
- **Anche con altre parole**: «posticipare» trova «Rimandarla a domani», «supermercato» trova «Fare la spesa».
- **Anche con una domanda intera**: di «come faccio a rimandare un'attività?» conta solo «rimandare», e i verbi valgono in tutte le forme («rimandarla», «rimandata»).
- **Al massimo dodici voci**, dalla più vicina, ognuna con il nome del suo argomento. Se non trova niente lo dice, e sotto restano gli argomenti.
- Quello che si cerca non si salva e non va da nessuna parte.

## Chiederlo (passo 17.2)
Chi non sa come si fa una cosa la chiede, e risponde la guida:

| Dove | Che cosa succede |
|---|---|
| **Ad Aura**, scrivendo o a voce | Aura dice la risposta. Sotto ci sono «Mostrami» o «Prova», «Nella guida», che la apre con la stessa domanda, e «Non è questo» |
| **A Siri** | aprendo Aura si apre la guida, con la domanda nel campo e le sue risposte. Una riga dice «Da Siri», e «Aggiungila alle attività» la mette tra le cose da fare |
| **In «Cerca»** | sotto i risultati, fino a tre voci «Nella guida»: si leggono lì, e un tocco apre la guida su quella ([cerca.md](cerca.md)) |

- **Che cosa è una domanda sull'app.** Deve cominciare come una domanda su come si fa una cosa: «come faccio a…», «dove trovo…», «a cosa serve…», «posso…», «non mi arrivano…», «spiegami…», anche con «ehi», «scusa» o «non so» davanti. E deve esserci una voce che risponde di sicuro: ha tutto quello che si è detto, tranne i verbi che vanno bene per tutto («aggiungere», «cambiare», «togliere»), e almeno una parola che la chiama per nome e che non si usa per altro.
- **Nel dubbio non lo è**, e va dove andava prima. «Come arrivo in stazione?», «dove compro il regalo?», «come cambio lavoro?», «che cosa manca nella spesa?», «posso rimandare la riunione?» restano dell'assistente, o delle attività. Di 442 domande sull'app scritte a mano ne riconosce 423, con la voce giusta; di 454 frasi di tutti i giorni ne lascia stare 446.
- **Quando sbaglia si dice**: «Non è questo» manda la frase all'assistente, com'era scritta. Se non è ancora acceso, prima chiede il consenso.
- **Chi chiede di tutto** («che cosa sai fare?», «aiuto», «come funziona l'app?») ha la guida intera.
- **Che si può chiedere** lo dicono una riga in «Cerca», prima di scrivere, e una nel foglio «Promemoria e Siri».
- **Se adesso non c'è niente da mostrare** la risposta dice quando compare, come fa la voce.
- **«Mostrami» dalla chat** chiude la chat e porta lì; l'avviso ha «Apri la guida», che la apre su quella voce. Se la cosa sta in un foglio, si apre al posto della chat.
- **Risponde anche con l'assistente spento, prima del consenso e senza rete.** Al telefono, però, con l'assistente spento un tocco sul campo della chat mostra il consenso e non la tastiera, com'era: lì si chiede in «Cerca», nella guida o a Siri. Con la tastiera del computer nel campo ci si arriva, e la risposta c'è.
- **Con altre frasi di Siri** le domande vengono per ultime: «Mostrami» porta a vedere una cosa, e nessun foglio la copre. Se sono due, la seconda aspetta che se ne vada l'avviso della prima. Se il telefono chiude Aura prima che si legga la risposta, riaprendola c'è ancora. Una frase di Claude, o con un link, non è mai una domanda sull'app.
- **Non segue il discorso**: «e per eliminarla?», detto dopo, va all'assistente. Una domanda in mezzo, però, non fa perdere il filo della spesa: «latte nella spesa», «come faccio la spesa?», «e anche le uova» funziona.

## Le novità (passo 17.3)
Una versione nuova dice che cosa ha portato, **una volta sola**:
- **Un avviso**, un secondo e mezzo dopo aver aperto Aura: «Ci sono 4 novità in Aura», oppure il nome, se è una sola. Resta dieci secondi. **«Guarda»** apre la guida su **«Novità»**.
- **Aspetta il suo momento**: non compare sopra un foglio o durante il focus, né sopra un altro avviso, né prima di una frase di Siri da leggere o di una versione ancora più nuova da prendere. Se un altro avviso lo copre, torna dopo. Se si chiude Aura mentre si vede, torna la volta dopo.
- **«Novità», in cima alla guida**: le voci arrivate da poco, ognuna con il suo argomento e il suo «Prova» o «Mostrami». Finché non si apre dice quante sono («4 da vedere»), e le voci nuove hanno scritto «Nuova». Poi resta lì, chiusa, con le ultime otto: chi ha lasciato passare l'avviso le ritrova.
- **Nelle Impostazioni** la riga della guida dice «Novità: 4 da vedere», finché non si guardano. In fondo al foglio c'è il numero della versione, «Aura, versione 84»: serve quando qualcosa non va, o per sapere se è l'ultima.
- **Chiedendolo**: a «che cosa c'è di nuovo?», «che versione ho?» o «l'app si aggiorna da sola?» risponde la voce «Avere l'ultima versione», e «Mostrami» porta a «Novità».
- **Chi comincia oggi non vede niente**: è già tutto nuovo. Chi usava già Aura parte dalla versione 77, l'ultima prima della lista della spesa: vede quello che è arrivato dopo.
- **Una versione che non porta niente da raccontare** (una correzione, una rifinitura) non dice niente.
- **Ogni dispositivo tiene il suo conto**: l'avviso arriva una volta sul telefono e una sul computer, con le novità che valgono lì.

## Dice solo il vero
- **Solo quello che c'è qui**: senza il server di Aura mancano le voci che ne hanno bisogno (Siri, gli avvisi, la chat, Claude, l'account); dove non si può parlare manca «Dirglielo a voce»; «Averla tra le app» c'è solo nel browser del telefono; trascinare con il mouse e le scorciatoie solo con la finestra larga almeno 1200 px. Un argomento rimasto vuoto non si vede.
- **Con il mouse** le frasi parlano di clic, e la spunta e «Domani» sono i pulsanti della card, non i gesti.
- **Gli esempi li controllano i test**, con le stesse regole che leggono le frasi: se un giorno Aura non capisse più «dentista domani alle 15, avvisami un'ora prima», il test lo direbbe.
- **I nomi dei pulsanti li controlla la CI** (`check_guide()` in `.github/scripts/run-frontend-tests.py`): ogni nome scritto «Così» in una voce deve esistere tale e quale nell'app, e ogni «Mostrami» deve avere un posto dove portare. Se un pulsante cambia nome, la voce va cambiata insieme.

## Il tour
Resta di quattro schermate. L'ultima adesso finisce così: «la rotella apre le Impostazioni: in fondo trovi questo tour e «Che cosa sa fare Aura», con tutto il resto.»

## Dati, privacy e server
La guida non salva quali argomenti si sono aperti o che cosa si è cercato, e non manda niente. Dal passo 17.3, nelle preferenze di questo dispositivo ci sono tre numeri di versione (`news`): da dove si è cominciato, l'ultima di cui l'avviso ha detto le novità e l'ultima di cui si sono viste. Non vanno nel backup, né sugli altri dispositivi, né al server. «Mostrami» può cambiare la scheda e la lista che si stanno guardando, come farebbe un tocco. Sul server non cambia niente.

Una domanda a cui risponde la guida resta sul dispositivo: non va al server e non entra nella memoria breve dell'assistente, che parte con il messaggio dopo. Fanno eccezione i due modi di chiedere che passano già dal server: la voce, che lì diventa testo, e Siri, che ci lascia la frase finché Aura non si apre.

## Accessibilità
- Gli argomenti sono titoli con dentro un pulsante, le voci un elenco con i loro titoli: con il lettore dello schermo si salta dall'uno all'altro. «Mostrami» dice anche di che cosa: «Mostrami: Rimandarla a domani».
- Cercando, si sente quante voci ci sono quando si smette di scrivere.
- L'avviso delle novità si sente come gli altri e non sposta il fuoco; «Guarda» lo porta su «Novità». Il pulsante di «Novità» dice anche quante sono da vedere.
- Nella chat la risposta si sente come le altre di Aura; a voce comincia dal titolo, che chi ascolta non vede. Aperta su una voce, la guida ci porta anche il fuoco.
- Con «Mostrami» **il fuoco va sulla cosa mostrata**, così ci arrivano anche la tastiera e il lettore dello schermo. «Torna alla guida» lo riporta sul pulsante da cui si era partiti.
- Il bordo ha un contrasto di almeno 3:1 con quello che ha intorno, anche sull'intestazione viola, dove è bianco. Con «Riduci movimento» il bordo compare e sparisce senza sfumare, la card non scorre e la pagina ci arriva di colpo.
- **Corretto intanto un difetto di prima**: con la tastiera, sui pulsanti dell'intestazione il fuoco era viola su viola e non si vedeva. Adesso è bianco.

## Codice
- `js/guide.js`: `TOPICS`, gli argomenti con le voci (il commento in cima ne spiega i campi); `topicsFor(here)`, quelle che valgono su questo dispositivo; `find(domanda, argomenti)`; `countText(n)`.
- `js/guide.js`, `match(domanda, argomenti)`: come `find()`, ma solo le voci che rispondono di sicuro. `GENERAL` sono i verbi che vanno bene per tutto, `EVERYDAY` e `TIME` le parole della guida che si usano tutti i giorni.
- `js/ask.js`: `read(testo, argomenti)`, per la chat e per Siri: null, `{ all: true }` o `{ hits }`; `sure()` per «Cerca», dove vale anche il nome di una funzione; `search()` per il campo della guida; `answer()`, come lo dice Aura. `OPENER`, `EVERYTHING`, `HOW` ed `EXPLAIN` sono i modi di cominciare.
- `js/news.js`: `NEWS`, che cosa ha portato ogni versione, `[versione, id della voce]`; `start()`, da dove si comincia; `list()`, le ultime, e quali sono ancora da vedere; `untold()`, quelle che l'avviso deve ancora dire; `notice()`, che cosa dice.
- `js/ui-guide.js`: `init(ctx)` con `open({ query, entry, asked, news })`, `news()`, `untold()`, `read()`, `sure()`, `canShow()`, `show()`, `host()` e `refresh()`; `mark(cosa, fuoco)`, che porta in vista e segna. Il bordo è `.is-shown` in `css/style.css`.
- `js/ui-assistant.js`: `guideFromText()` e `guideRow()`, la risposta nella chat. `js/ui-search.js`: `drawGuide()`.
- `js/app.js`: `guidePlaces`, un posto per ogni `go` delle voci; `openExample(frase)` per «Prova»; `isQuestion(frase)`, nella coda di Siri; `offerNews()`, quando dire le novità.
- `js/ui-swipe.js`: `show(card, lato)`, il gesto mostrato. `js/ui-search.js`: `followKeyboard(foglio)`, perché la tastiera del telefono non copra gli ultimi risultati; prima serviva solo a «Cerca».
- **Una funzione nuova** ha la sua voce nella guida e la sua riga in `NEWS`, con il numero della versione che la porta.
- **Per aggiungere una voce**: scriverla in `js/guide.js` e, se ha un `go` nuovo, dargli un posto in `guidePlaces`; poi le sue domande in `tests/ask.test.js`. I test e la CI dicono che cosa manca.
- **Se una frase è letta male** si aggiunge a `tests/ask.test.js`, tra le domande o tra le frasi di tutti i giorni, e si correggono le parole della voce (`words`) o i modi di cominciare.

## Che cosa non fa
- Non spiega come pubblicare il server o preparare il Comando Rapido: quei passaggi hanno già il loro foglio, e la guida ci porta.
- Non compare mai da sola: dopo un aggiornamento c'è un avviso, una volta, e la guida si apre solo toccando «Guarda».
- Non racconta tutto quello che è cambiato: le correzioni e le rifiniture stanno in `docs/decisioni.md`.

## Risultati
Prove del 26 dicembre 2026 in Chromium 158 con Playwright 1.63, con l'orologio finto (giovedì 17 dicembre 2026, ore 9:40) e con un server finto. WebKit qui non c'è: Safari va provato sull'iPhone.
### Il foglio (passo 17.1)
- **Usarla**: 250 controlli in ogni prova al telefono, con il dito, nei due temi e anche con il testo a 23 px; 261 al computer, con il mouse e la tastiera, nel tema chiaro (in quello scuro 56, senza il giro di tutte le voci). Aprirla e chiuderla, la ricerca, le frasi provate, la bozza se si cambia l'esempio, «Torna alla guida», una lista scelta, l'app vuota, il movimento ridotto; e **«Prova» e «Mostrami» di ogni voce**, uno per uno: ognuno arriva dove dice, e dopo il giro le attività sono quelle di prima.
- **La ricerca**: 168 domande scritte a mano, come le direbbe chi non conosce l'app; ognuna trova la sua voce.
- **Le misure**: 287 controlli con il testo a 17 px in ognuno dei due temi, 280 a 23 e 280 a 28 px, su dieci schermi da 320 × 568 a 1920 × 1080 px.
- **Accessibilità**: 34 controlli in ogni prova, al telefono e al computer, nei due temi, al telefono anche con il testo grande. axe-core 4.10.2: nessuna violazione. Trovato e corretto così il bordo intorno a «Cerca», che la pillola della serie copriva in basso.
- **I tempi**: su un processore quattro volte più lento la guida si apre in 60-90 ms, un argomento in 12-20, una lettera nel campo in 12-18. Avvio dell'app come nella versione 81. Funziona senza rete, non salva e non manda niente.
- **Il resto dell'app** è uguale alla versione 81: 96 schermate su 96, nei due temi e da 320 a 1440 px, e 416 controlli su 416 al telefono, senza contare la riga nuova nelle Impostazioni. Le prove dei passi di prima passano ancora tutte.
- **I test**: `tests/guide.test.js` (10) sui testi, sugli esempi e sulla ricerca; `tests/ui-guide.test.js` (17) sul foglio. In tutto 27 in più. Nella CI cinque in più, sul controllo dei nomi. Il server non cambia.

### Le domande (passo 17.2)
- **Riconoscerle**: 442 domande sull'app e 454 frasi di tutti i giorni, scritte a mano in quattro giri; ogni giro ne ha portate di nuove dopo aver corretto quelle di prima. Le domande riconosciute, con la voce giusta, sono 423; delle altre 19, 17 vanno dove andavano prima e due hanno una risposta vicina. Le frasi scambiate per domande sull'app sono 8, come «come mi concentro» o «come faccio a non rimandare sempre»: la risposta c'entra, e «Non è questo» le manda all'assistente.
- **Usarle**: 295 controlli al telefono, con il dito, nel tema chiaro (62 in quello scuro, dove cambiano solo i colori) e 283 con il testo a 23 px; 318 al computer, con il mouse e la tastiera (44 nel tema scuro); 14 a voce, in ognuno dei due temi, con un microfono finto. La chat, il consenso, «Non è questo», Siri con una o più frasi, «Aggiungila alle attività», «Cerca», le domande senza risposta, e **«Mostrami» di ogni voce chiesto a parole**: ognuno arriva dove dice.
- **Le misure**: 527 controlli con il testo a 17 px in ognuno dei due temi, 520 a 23 e 520 a 28 px, sugli stessi dieci schermi.
- **Accessibilità**: 38 controlli in ogni prova, al telefono e al computer, nei due temi, e con il testo a 23 e a 28 px. axe-core 4.10.2: nessuna violazione.
- **I tempi**: su un processore quattro volte più lento la risposta nella chat arriva in 10-40 ms, e una lettera in «Cerca» ne costa 19 (prima 13). Avvio dell'app come nella versione 82. Al server va solo quello che non è una domanda sull'app; non si salva niente. «Cerca» risponde anche senza rete.
- **Le prove del foglio** passano ancora tutte, con gli stessi numeri. **Il resto dell'app** è uguale alla versione 82: 96 schermate su 96 e 416 controlli su 416 al telefono, senza contare le due righe nuove che dicono che si può chiedere. Le prove dei passi di prima passano ancora tutte.
- **I test**: `tests/ask.test.js` (15) su che cosa è una domanda e che cosa risponde; gli altri 21 nei file della guida, della chat e di «Cerca». In tutto 36 in più. Il server non cambia.

### Le novità (passo 17.3)
- **L'aggiornamento vero**, dalla versione 83 alla 84 con il Service Worker: chi aveva già dei dati vede l'avviso una volta, chi comincia oggi non vede niente, e riaprendo Aura non torna. Provati anche due finestre aperte, una versione ancora più nuova da prendere e l'app senza rete: 22 controlli.
- **Usarle**: 57 controlli al telefono, con il dito, anche con il testo a 23 px (22 nel tema scuro, dove cambiano solo i colori), e 61 al computer, con il mouse e la tastiera (22 nel tema scuro): l'avviso che aspetta la fine di un foglio, del focus, di un altro avviso e di una frase di Siri, «Guarda», le voci segnate finché non si vedono, la riga delle Impostazioni, le domande su che cosa c'è di nuovo.
- **Le misure**: 280 controlli con il testo a 17 px in ognuno dei due temi, 280 a 23 e 280 a 28 px, su schermi da 320 × 568 a 1920 × 1080. Hanno trovato due difetti di prima, corretti qui: con il testo spaziato «Automatico», nel tema, finiva con i puntini, e con quello molto grande il titolo «Impostazioni» spingeva fuori la «×».
- **Accessibilità**: 25 controlli in ogni prova, al telefono e al computer, nei due temi, e con il testo a 23 e a 28 px. axe-core 4.10.2: nessuna violazione.
- **I tempi**: su un processore quattro volte più lento «Guarda» apre «Novità» in circa 120 ms. L'avvio dell'app è come nella versione 83.
- **Il resto dell'app** è uguale alla versione 83: 96 schermate su 96 e 416 controlli su 416 al telefono, senza contare la riga con il numero della versione. Le prove della guida, delle domande e dei passi di prima passano ancora tutte.
- **I test**: `tests/news.test.js` (8) su che cosa è nuovo e per chi; gli altri 7 nei file della guida e delle Impostazioni. In tutto 15 in più, e uno in più per la CI. Il server non cambia.

## Da provare
Sull'iPhone:
1. La rotella, poi «Che cosa sa fare Aura»: aprire due o tre argomenti e scorrere.
2. «Scriverla come la diresti»: toccare la frase. Si apre «Nuova attività» già compilata; chiuderla, e si torna alla guida.
3. «Rimandarla a domani», poi «Mostrami»: la prima card di Focus fa vedere il gesto. Poi «Torna alla guida».
4. Nel campo in cima: «spesa», «posticipare», «come faccio a cambiare tema?». Con la tastiera aperta, gli ultimi risultati si raggiungono scorrendo.
5. Una cosa che cercavi e che la guida non trova: dimmi con che parole.
6. Ad Aura, scrivendo o a voce: «come metto il tema scuro?». Poi «Mostrami», e «Apri la guida» nell'avviso.
7. A Siri: «come faccio a rimandare un'attività?», poi aprire Aura.
8. In «Cerca»: «come faccio la spesa?», e solo «calendario».
9. Una frase tua che Aura scambia per una domanda sull'app, o una domanda che non riconosce: dimmi quale.
10. La prima volta che apri Aura dopo l'aggiornamento: un avviso solo, «Ci sono 4 novità in Aura». «Guarda» apre «Novità», in cima alla guida. Richiudi e riapri Aura: l'avviso non torna.
11. Le Impostazioni, in fondo: «Aura, versione 84», o una più nuova.

Sul computer:
12. «Mostrami» di «Completarla» segna il cerchio, e quello di «Rimandarla a domani» il pulsante «Domani».
13. Con Tab sui tre pulsanti in alto a destra: adesso si vede dove sei.
