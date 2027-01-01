# Aura si ricorda (passo 14.3 realizzato, gratuito; da provare sull'iPhone)

Passo 14.3 di [P-014](../../docs/proposte/P-014.md). Molte attività tornano: la spesa, la palestra, la telefonata del lunedì. Ogni volta il foglio ripartiva da 30 minuti, energia media e nessuna lista. Adesso **basta il titolo**: il resto viene dall'ultima volta.

Regole pure in `js/recall.js` (`Aura.recall`), con i test in `tests/recall.test.js`; nel foglio in `js/ui-recall.js` (`Aura.recallUI`), con i test in `tests/ui-recall.test.js`; in chat in `js/assistant.js` ([assistente.md](assistente.md)).

## Lo stesso titolo, gli stessi dettagli
Scrivendo in «Nuova attività» un titolo già usato, la durata, l'energia e la lista diventano quelle dell'ultima volta. Una riga sotto il titolo lo dice: «Come l'ultima volta: 45 min · energia bassa · lista «Spesa»».
- **Quando due titoli sono lo stesso**: maiuscole, accenti, segni e spazi non contano («caffe con anna» è «Caffè con Anna!»); le parole sì.
- **L'ultima volta** è l'ultima completata con quel titolo. Se non è mai stata completata vale quella ancora da fare, e la riga cambia: «Come quella per domani: …», o «Come quella che hai già: …» se non ha un giorno. Così si vede anche che ce n'è già una.
- **Vale di più quello che si sceglie**: un valore toccato a mano, prima o dopo il titolo, o detto nella frase («spesa al mercato, 20 minuti»), resta quello, e la riga non lo nomina. Vale di più anche la lista che si sta guardando ([liste.md](liste.md)), già scelta all'apertura del foglio.
- **Cambiando il titolo** tornano i valori di prima. Aura guarda quando le dita si fermano (200 ms), così scrivendo «spesa domani» la riga non si accende e si spegne a ogni lettera; con «Aggiungi», o con Invio, guarda comunque prima di salvare.
- **Se non cambierebbe niente** la riga non c'è. Se la lista di allora è stata eliminata, restano la durata e l'energia.
- Vale per ogni strada che porta al foglio: il titolo, la frase, il microfono, un link, «Condividi» da un'altra app. Modificando un'attività che c'è già non succede niente.

## I titoli già usati
Da due lettere in su, sotto il titolo compaiono fino a tre attività già fatte: un tocco e il foglio è compilato.
- **Quali**: prima quelle che cominciano così, poi quelle fatte più di una volta, poi le più recenti. Da tre lettere in su anche quelle in cui una parola comincia così («val» trova «Preparare la valigia»). Solo attività completate; con il titolo già scritto intero non propone niente.
- **Nella frase** il titolo si completa al suo posto: «spes domani alle 18» diventa «Spesa al mercato domani alle 18». Un titolo che in una frase verrebbe letto in un altro modo («Riunione del lunedì») va nel suo campo, e il giorno e l'ora già detti restano.
- **La tastiera del telefono si chiude**, così si vede il foglio compilato; sul computer si può continuare a scrivere.

## La nota e i passi di allora
Se l'ultima volta c'erano una nota o dei passi, un pulsante li offre: «Aggiungi anche la nota e i 6 passi». Non arrivano da soli: spesso valgono solo per quella volta. I passi tornano tutti da fare. Dove nel foglio c'è già una nota, o dei passi, non propone di aggiungerli.

## «Fai di nuovo»
Nel foglio di un'attività completata, accanto a «Elimina», c'è «Fai di nuovo»: lo stesso foglio diventa «Nuova attività», già scritto, e in cima dice «Di nuovo · fatta ieri».
- **Che cosa porta**: il titolo, la durata e l'energia come sono scritti in quel momento nel foglio; la lista, la nota, i passi, tutti da fare, e gli avvisi scelti, che contano se si sceglie un'ora.
- **Che cosa no**: il giorno, l'ora, la scadenza e la ripetizione. «Quando» è lì sotto, da toccare.
- **Quella completata resta nella storia** com'era, con i suoi punti. Finché non si tocca «Aggiungi attività» non cambia niente.

## «Duplica»
Nel foglio di un'attività da fare, in fondo, c'è «Duplica» (passo 21.3 di [P-021](../../docs/proposte/P-021.md)): lo stesso foglio diventa «Nuova attività», già scritto, e in cima dice «Copia: l'originale resta com'è». Si cambia quello che serve, per esempio il giorno, e si aggiunge.
- **Che cosa porta**: tutto quello che c'è scritto in quel momento nel foglio, anche il giorno, l'ora, la scadenza, l'avviso e la ripetizione. I passi ci sono tutti, da fare, come con «Fai di nuovo».
- **Una copia non nasce in ritardo**: un giorno già passato diventa oggi o, se l'attività si ripete, il prossimo giorno della sua regola. Una scadenza già passata non c'è più, e nemmeno la fine già passata di una ripetizione.
- **Una ripetizione ricomincia**: la copia della terza di dieci ne ha dieci, e parte dalla prima. È un'altra serie: completare o eliminare una non tocca l'altra.
- **L'originale resta com'era salvata.** Quello che si era cambiato nel foglio senza salvare va nella copia, e non nell'originale. Finché non si tocca «Aggiungi attività» non cambia niente.
- **Chiusa com'era, non resta niente.** Se invece si è scritto qualcosa, prima o dopo «Duplica», si può riprendere ([bozze.md](bozze.md)).

## In chat con Aura
Quando Aura aggiunge un'attività con un titolo già usato, la mette nella lista dell'ultima volta se la frase non ne dice una, e lo dice: «Ho aggiunto «Latte» per domani, in «Spesa».».
- **La durata e l'energia** sono quelle dell'ultima volta se la frase dice solo che cosa fare e quando («segnami la palestra per stasera»). Se dice altro («palestra tutta la mattina», «una palestra leggera») vale quello che ha capito il modello.
- Lo fa l'app, dopo la risposta: al server non arriva niente di nuovo, e il nome della lista resta sul dispositivo come prima.

## Accessibilità
- La riga e i titoli proposti si sentono da soli, quando le dita si fermano: «Come l'ultima volta: 45 min, energia bassa, lista «Spesa»», «Già usate: Spesa al mercato, Spesa grande, Spesa online».
- I titoli sono un gruppo, «Attività già usate», e con Tab vengono dopo il campo del titolo. Con la freccia giù si va dal campo al primo, le frecce passano da uno all'altro, e su dal primo si torna a scrivere.
- Scelto un titolo il fuoco non si perde: va alla riga, o al titolo sul computer. Con «Fai di nuovo» e con «Duplica» va al titolo del foglio, che adesso dice «Nuova attività».
- I pulsanti sono alti almeno 44 px. Un titolo troppo lungo finisce con i puntini; la riga e il pulsante vanno a capo.
- Con «Riduci movimento» compaiono e basta; con i colori di contrasto di Windows hanno il loro bordo.

## Dati
Niente di nuovo: Aura legge le attività che ci sono già, sul dispositivo. Eliminando un'attività completata, o svuotando «Completate» ([completate.md](completate.md)), Aura dimentica anche quella volta.

## Codice
- `js/recall.js`: quando due titoli sono lo stesso (`key`), da dove riprendere (`find`), che cosa (`details`), i titoli già usati (`suggest`), «Fai di nuovo» (`again`), «Duplica» (`copy`, dai campi del foglio) e le frasi (`line`, `spoken`, `extraText`, `againText`, `COPY`). L'elenco dei titoli si prepara una volta per ogni salvataggio. Niente DOM.
- `js/ui-recall.js`: `create(elementi, contesto)` → `reset`, `own` (un valore scelto a mano), `typed`, `look`, `settle` (prima di salvare), `lift` e `back` (prima e dopo che la frase riscriva i campi).
- `js/phrase.js`: `complete()`, il titolo già usato al posto di quello che si sta scrivendo.
- `js/app.js`: `useTitle()`, `onAgainFromEdit()`, `onCopyFromEdit()`, `startNew()` (il foglio di un'attività diventa «Nuova attività»: la usano tutti e due), `saidBy()`; `js/assistant.js`: `rememberedFor()` e `saysOnly()`.

## Risultati
Prove del 26 dicembre 2026 in Chromium 158 con Playwright 1.63, con l'orologio finto (giovedì 17 dicembre 2026) e i dati di chi usa Aura da nove settimane. WebKit qui non c'è: Safari va provato sull'iPhone.
- **Il foglio**: 64 controlli al telefono, con il dito, con il testo a 17, 23 e 28 px, e 73 al computer, con il mouse e la tastiera, a 17 e 23 px, nei due temi. I titoli già usati, la frase che si completa, quello che si sceglie a mano prima e dopo, quello che dice la frase, la nota e i passi, Invio subito dopo il titolo, un link, una lista già scelta, «Fai di nuovo» salvato e lasciato perdere, un'attività eliminata in un'altra scheda.
- **Le misure**: 527 con il testo normale e 526 con quello a 23 e a 28 px, su nove schermi da 320 × 568 a 1440 × 900 px, anche con un titolo di 87 caratteri e con uno senza spazi: nessuna scritta tagliata, ogni pulsante di almeno 44 px.
- **Accessibilità**: 20 controlli in ogni prova, al telefono e al computer, nei due temi, anche con il testo grande. axe-core 4.10.2 in cinque momenti del foglio: nessuna violazione; i contrasti sono almeno 4,5 a 1.
- **Il peso**: con 5.000 attività completate e la CPU rallentata quattro volte, il primo titolo costa 27 ms, poi ogni lettera al massimo 5.
- **Il resto dell'app**, «Fai di nuovo» a parte, è uguale alla versione 71: 96 schermate su 96, nei due temi e da 320 a 1440 px, e 416 su 416 al telefono.

**«Duplica»**, prove del 1° gennaio 2027 in Chromium 158, con l'orologio finto (venerdì 8 gennaio 2027):
- **Il foglio**: 48 controlli al telefono, con il dito, e 47 al computer, con il mouse, nei due temi, anche con il testo grande; la tastiera da sola in tutti. Una con dentro di tutto, l'originale uguale lettera per lettera, le bozze, quelle rimaste indietro, le ripetizioni, «Fai di nuovo» com'era.
- **Le misure**: 130 controlli per ogni grandezza del testo (17, 23 e 28 px), su dieci schermi da 320 × 568 a 1920 × 1080 px, anche con il testo spaziato.
- **Accessibilità**: 29 controlli in ogni prova, al telefono e al computer, nei due temi, anche con «Aumenta contrasto» e con i colori di contrasto di Windows. axe-core 4.10.2: nessuna violazione.

## Da provare
Sull'iPhone:
1. «+ Nuova attività», poi due o tre lettere di qualcosa di già fatto: i titoli sotto il campo, e un tocco.
2. Un titolo già usato con un giorno e un'ora, nella frase o al microfono: la riga «Come l'ultima volta».
3. Lo stesso, scegliendo a mano la durata o la lista: resta la scelta.
4. In Motivazione, «Completate»: aprirne una e «Fai di nuovo».
5. Con Aura, quando la chat è accesa: «segnami la spesa per domani».
6. Aprire un'attività da fare, «Duplica» in fondo, un altro giorno e «Aggiungi attività»: ci sono tutte e due.

Sul computer:
7. Lo stesso con la tastiera: freccia giù, Invio, Tab.
