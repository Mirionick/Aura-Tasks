# La guida «Che cosa sa fare Aura» (passo 17.1 realizzato, gratuita; da provare sull'iPhone)

Passo 17.1 di [P-017](../../docs/proposte/P-017.md). Il tour ([aura-volto.md](aura-volto.md)) racconta le tre schede in quattro schermate; tutto il resto si scopriva per caso. Adesso **ogni cosa che Aura sa fare sta in un foglio solo**, divisa per quello che si vuole ottenere, con un esempio da provare o un pulsante che ci porta.

Si apre dalle Impostazioni: **«Che cosa sa fare Aura»** è la prima riga di «Aiuto», sopra «Rivedi il tour». Funziona anche senza rete.

I testi e la ricerca stanno in `js/guide.js` (`Aura.guide`, senza DOM), con i test in `tests/guide.test.js`; il foglio in `js/ui-guide.js`, con i test in `tests/ui-guide.test.js`.

## Gli argomenti
Otto, chiusi: un tocco ne apre uno, e se ne possono tenere aperti più di uno. Sotto il nome c'è scritto che cosa contengono.

| Argomento | Le voci, in breve |
|---|---|
| Scrivere le attività | le frasi, le ripetizioni, l'avviso, «Più di una», la nota, i passi, riscriverne una già fatta |
| Fare e rimandare | «Cosa faccio adesso?», completare, rimandare, modificare, «Sistemale», il focus, la musica |
| Pianificare | il calendario, «Organizza», «Pianificale», gli avvisi, il buongiorno, «Invia» |
| Liste e spesa | le liste, la spesa, «Le solite», «Rimettile tutte» |
| Parlare con Aura | la chat, la voce, i permessi, «Dividi in passi», Siri, i link condivisi, Claude |
| Restare in moto | punti e serie, le sfide, l'obiettivo, le abitudini, le settimane, il negozio, i premi |
| Trovare e non perdere niente | «Cerca», la cronologia, «Annulla», le bozze, il backup, la privacy |
| Telefono e computer | installarla, il computer, l'account, il tema, trascinare, le scorciatoie |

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

## Dice solo il vero
- **Solo quello che c'è qui**: senza il server di Aura mancano le voci che ne hanno bisogno (Siri, gli avvisi, la chat, Claude, l'account); dove non si può parlare manca «Dirglielo a voce»; «Averla tra le app» c'è solo nel browser del telefono; trascinare e le scorciatoie solo con la finestra larga almeno 1200 px. Un argomento rimasto vuoto non si vede.
- **Con il mouse** le frasi parlano di clic, e la spunta e «Domani» sono i pulsanti della card, non i gesti.
- **Gli esempi li controllano i test**, con le stesse regole che leggono le frasi: se un giorno Aura non capisse più «dentista domani alle 15, avvisami un'ora prima», il test lo direbbe.
- **I nomi dei pulsanti li controlla la CI** (`check_guide()` in `.github/scripts/run-frontend-tests.py`): ogni nome scritto «Così» in una voce deve esistere tale e quale nell'app, e ogni «Mostrami» deve avere un posto dove portare. Se un pulsante cambia nome, la voce va cambiata insieme.

## Il tour
Resta di quattro schermate. L'ultima adesso finisce così: «la rotella apre le Impostazioni: in fondo trovi questo tour e «Che cosa sa fare Aura», con tutto il resto.»

## Dati, privacy e server
Niente di nuovo: la guida non salva niente, nemmeno quali argomenti si sono aperti o che cosa si è cercato, e non manda niente. «Mostrami» può cambiare la scheda e la lista che si stanno guardando, come farebbe un tocco. Sul server non cambia niente.

## Accessibilità
- Gli argomenti sono titoli con dentro un pulsante, le voci un elenco con i loro titoli: con il lettore dello schermo si salta dall'uno all'altro. «Mostrami» dice anche di che cosa: «Mostrami: Rimandarla a domani».
- Cercando, si sente quante voci ci sono quando si smette di scrivere.
- Con «Mostrami» **il fuoco va sulla cosa mostrata**, così ci arrivano anche la tastiera e il lettore dello schermo. «Torna alla guida» lo riporta sul pulsante da cui si era partiti.
- Il bordo ha un contrasto di almeno 3:1 con quello che ha intorno, anche sull'intestazione viola, dove è bianco. Con «Riduci movimento» il bordo compare e sparisce senza sfumare, la card non scorre e la pagina ci arriva di colpo.
- **Corretto intanto un difetto di prima**: con la tastiera, sui pulsanti dell'intestazione il fuoco era viola su viola e non si vedeva. Adesso è bianco.

## Codice
- `js/guide.js`: `TOPICS`, gli argomenti con le voci (il commento in cima ne spiega i campi); `topicsFor(here)`, quelle che valgono su questo dispositivo; `find(domanda, argomenti)`; `countText(n)`.
- `js/ui-guide.js`: `init(ctx)` con `open()`, `host()` e `refresh()`; `mark(cosa, fuoco)`, che porta in vista e segna. Il bordo è `.is-shown` in `css/style.css`.
- `js/app.js`: `guidePlaces`, un posto per ogni `go` delle voci; `openExample(frase)` per «Prova».
- `js/ui-swipe.js`: `show(card, lato)`, il gesto mostrato. `js/ui-search.js`: `followKeyboard(foglio)`, perché la tastiera del telefono non copra gli ultimi risultati; prima serviva solo a «Cerca».
- **Per aggiungere una voce**: scriverla in `js/guide.js` e, se ha un `go` nuovo, dargli un posto in `guidePlaces`. I test e la CI dicono che cosa manca.

## Che cosa non fa
- Non spiega come pubblicare il server o preparare il Comando Rapido: quei passaggi hanno già il loro foglio, e la guida ci porta.
- Non compare mai da sola. Dirglielo a voce o chiederlo ad Aura è il passo 17.2, le novità dopo un aggiornamento il 17.3.

## Risultati
Prove del 26 dicembre 2026 in Chromium 158 con Playwright 1.63, con l'orologio finto (giovedì 17 dicembre 2026, ore 9:40) e con un server finto. WebKit qui non c'è: Safari va provato sull'iPhone.
- **Usarla**: 250 controlli in ogni prova al telefono, con il dito, nei due temi e anche con il testo a 23 px; 261 al computer, con il mouse e la tastiera, nel tema chiaro (in quello scuro 56, senza il giro di tutte le voci). Aprirla e chiuderla, la ricerca, le frasi provate, la bozza se si cambia l'esempio, «Torna alla guida», una lista scelta, l'app vuota, il movimento ridotto; e **«Prova» e «Mostrami» di ogni voce**, uno per uno: ognuno arriva dove dice, e dopo il giro le attività sono quelle di prima.
- **La ricerca**: 168 domande scritte a mano, come le direbbe chi non conosce l'app; ognuna trova la sua voce.
- **Le misure**: 287 controlli con il testo a 17 px in ognuno dei due temi, 280 a 23 e 280 a 28 px, su dieci schermi da 320 × 568 a 1920 × 1080 px.
- **Accessibilità**: 34 controlli in ogni prova, al telefono e al computer, nei due temi, al telefono anche con il testo grande. axe-core 4.10.2: nessuna violazione. Trovato e corretto così il bordo intorno a «Cerca», che la pillola della serie copriva in basso.
- **I tempi**: su un processore quattro volte più lento la guida si apre in 60-90 ms, un argomento in 12-20, una lettera nel campo in 12-18. Avvio dell'app come nella versione 81. Funziona senza rete, non salva e non manda niente.
- **Il resto dell'app** è uguale alla versione 81: 96 schermate su 96, nei due temi e da 320 a 1440 px, e 416 controlli su 416 al telefono, senza contare la riga nuova nelle Impostazioni. Le prove dei passi di prima passano ancora tutte.
- **I test**: `tests/guide.test.js` (10) sui testi, sugli esempi e sulla ricerca; `tests/ui-guide.test.js` (17) sul foglio. In tutto 27 in più. Nella CI cinque in più, sul controllo dei nomi. Il server non cambia.

## Da provare
Sull'iPhone:
1. La rotella, poi «Che cosa sa fare Aura»: aprire due o tre argomenti e scorrere.
2. «Scriverla come la diresti»: toccare la frase. Si apre «Nuova attività» già compilata; chiuderla, e si torna alla guida.
3. «Rimandarla a domani», poi «Mostrami»: la prima card di Focus fa vedere il gesto. Poi «Torna alla guida».
4. Nel campo in cima: «spesa», «posticipare», «come faccio a cambiare tema?». Con la tastiera aperta, gli ultimi risultati si raggiungono scorrendo.
5. Una cosa che cercavi e che la guida non trova: dimmi con che parole.

Sul computer:
6. «Mostrami» di «Completarla» segna il cerchio, e quello di «Rimandarla a domani» il pulsante «Domani».
7. Con Tab sui tre pulsanti in alto a destra: adesso si vede dove sei.
