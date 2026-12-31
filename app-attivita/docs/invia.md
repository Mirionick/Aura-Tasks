# «Invia»: un'attività, una lista o un giorno come un messaggio (passo 15.3 realizzato, gratuito; da provare sull'iPhone)

Passo 15.3 di [P-015](../../docs/proposte/P-015.md). La lista della spesa per chi passa al supermercato, la giornata di domani per chi viene, un'attività per chi la farà: prima si riscrivevano a mano. Adesso **Aura le scrive come un messaggio**, che si vede prima, si corregge e si manda con l'app che si vuole. Chi lo riceve lo legge e basta; se usa Aura lo incolla in «Nuova attività», e diventano le sue attività.

**Aura non manda niente da sola e a nessuno**: apre la condivisione del telefono, o copia il testo. Il resto lo fa la persona.

Il testo lo scrive `js/send.js` (`Aura.send`, regole pure), con i test in `tests/send.test.js`; il foglio è in `js/ui-send.js` (`Aura.sendUI`), con i test in `tests/ui-send.test.js`. Lo rilegge `js/many.js` ([piu-attivita.md](piu-attivita.md)).

## Da dove
| Dove | Che cosa manda |
|---|---|
| **«Invia la lista»**, in fondo a Focus, quando si guarda una lista ([liste.md](liste.md)) con qualcosa da fare | tutta la lista: anche quello che in Focus non si vede perché è più avanti; di una da spuntare ([da-spuntare.md](da-spuntare.md)) anche le sue cose |
| **«Invia la giornata»**, in fondo al giorno scelto nell'Agenda, se lì c'è qualcosa | quel giorno, comprese le attività che si ripetono e tornano lì; con una lista scelta, solo le sue |
| **La freccia che esce dal riquadro**, accanto alla × di «Modifica attività» | quell'attività, com'è scritta in quel momento nel foglio, anche se non è ancora salvata |

Una nuova attività e una già completata non hanno la freccia. Al computer, con la settimana su sette colonne, «Invia la giornata» non c'è: c'è con il mese.

## Il messaggio
```
Spesa:
- Torta di Marta, sabato 19 dicembre alle 16:00
- Latte
- Detersivo per i piatti
  Nota: quello blu, da 2 litri

Già fatte:
- Uova
```
- **Una riga per attività**, con il giorno, l'ora e la scadenza, se li ha: «Bolletta della luce, entro lunedì 11 gennaio» ([scadenze.md](scadenze.md)). In un giorno basta l'ora: «Dentista alle 15:00», sotto «Venerdì 18 dicembre:». Una che si ripete dice ogni quanto: «Pastiglia, ogni giorno alle 08:00».
- **Mai «oggi» né «domani»**: chi riceve può leggerlo dopo. L'anno c'è solo se non è quello di adesso.
- **Un giorno già passato non si scrive**, e nemmeno una scadenza già passata: a chi riceve interessa che è da fare. La durata, l'energia e gli avvisi restano fuori, perché riguardano chi li ha scelti.
- **I passi** ([passi.md](passi.md)) stanno sotto, con una casella: «☐ Spazzolino». Di una lista o di un giorno solo quelli da fare; di un'attività sola tutti, anche quelli già fatti («☑ Documenti»).
- **In una lista** prima quelle con un giorno, in ordine, poi quelle con una scadenza, dalla più vicina, e le altre come sono state aggiunte. **In un giorno** prima quelle senza ora, come nell'Agenda, e in fondo quelle che scadono quel giorno.
- **Una lista da spuntare** (P-016, passo 16.1) ha sotto le attività le sue cose, nell'ordine in cui si vedono: anche per reparto ([reparti.md](reparti.md)), senza i nomi dei reparti. Si contano così («5 cose»), e quelle già spuntate, tutte e non solo degli ultimi sette giorni, si aggiungono con «Con quelle già spuntate (2)», sotto «Già spuntate:».

## Il foglio
- **Il messaggio sta in un campo**: si legge tutto, e si cambia come si vuole. Le attività restano come sono. Cresce con il testo fino a dodici righe, poi scorre.
- **Due pulsanti dicono che cosa aggiungere**, solo se c'è: «Con la nota» (o «Con le note (3)») e «Con quelle già fatte (5)». In una lista e in un giorno partono spenti, perché le note possono essere cose solo per sé; un'attività sola ha già la sua. Di una lista quelle già fatte sono degli ultimi sette giorni, ognuna una volta sola. Dove non c'è più niente da fare ci sono comunque, e lo dice il titolo: «Venerdì 11 dicembre, già fatte:».
- **Toccarne uno riscrive il messaggio.** Se era stato corretto a mano, sotto il campo si legge «Riscritto senza le tue correzioni.», con «Annulla».
- **Un messaggio corretto si ritrova** riaprendo la stessa lista, lo stesso giorno o la stessa attività, sia chiudendo senza mandarlo sia dopo averlo mandato, per mandarlo a qualcun altro. «Ricomincia» ridà quello di Aura. Se intanto le attività sono cambiate si riparte da quelle nuove. Resta finché Aura è aperta: non si salva.
- **«Invia»** apre la condivisione del telefono: Messaggi, WhatsApp, Mail, Note. Chiudendola senza scegliere si torna al foglio com'era. **«Copia»** copia il testo e lo dice.
- **Il pulsante principale** è «Invia» sul telefono e «Copia» con il mouse. Dove il browser non ha la condivisione c'è solo «Copia».
- **Quello che non riesce si legge sotto il campo**, e non in un avviso, che coprirebbe i pulsanti: «Qui non riesco ad aprire la condivisione: tocca «Copia» e incollalo dove vuoi.». Se non riesce la copia, il testo è già selezionato.

## Incollato in un'altra Aura
Si copia il messaggio e si incolla in «Scrivi in una frase»: si apre «Più attività», già scritto ([piu-attivita.md](piu-attivita.md)).
- **Tornano** il titolo, il giorno, l'ora, la ripetizione, la nota e i passi, anche quelli già fatti. Se chi riceve ha una lista con lo stesso nome, vanno lì.
- **Le righe sotto «Già fatte:»**, o «Già spuntate:», non si aggiungono, e il foglio lo dice.
- **In una lista da spuntare** il messaggio si incolla anche nel suo campo: entrano solo le cose da prendere.
- **Quello che il messaggio non dice** è come per ogni attività nuova: la durata, l'energia e la lista dell'ultima volta, se quel titolo c'era già.
- Un'attività che si ripete riparte dalla prossima volta che cade: il messaggio non dice da quando. Un giorno passato, incollato, può diventare quello dell'anno prossimo.

## Accessibilità
- Il campo si chiama «Messaggio · 5 attività»; i due pulsanti dicono se sono premuti, nel gruppo «Che cosa aggiungere».
- Aprendo, il fuoco va sul titolo; con il mouse su «Copia», così basta Invio. Tab segue l'ordine in cui si vede. `Ctrl+Invio` (`⌘+Invio`) nel campo fa quello che fa il pulsante principale.
- «Riscritto senza le tue correzioni.» e gli errori si sentono anche se il fuoco resta dov'è. Dopo «Annulla» il fuoco passa ai due pulsanti, senza aprire la tastiera del telefono. Esc chiude, e il fuoco torna da dove si era partiti.
- Tutto si tocca in 44 px. Con «Riduci movimento» il foglio compare e basta.

## Dati e privacy
Niente di nuovo: non si salva niente, e le attività non cambiano. Il messaggio non passa dal server di Aura né dall'IA: lo prende l'app scelta nella condivisione, o gli appunti. Lo dice anche il foglio «Privacy».

## Codice
- `js/send.js`: il quando (`whenText`), un'attività (`ofTask`), una lista (`ofList`) e un giorno (`ofDay`), che restituiscono `{ text, open, notes, done }`: il testo e quante ce ne sono da fare, con una nota e già fatte; `tick` se la lista è da spuntare. Poi le parole dei pulsanti. Niente DOM.
- `js/ui-send.js`: `init(contesto)` → `open({ key, heading, make, single })` e `sheetClosed(foglio)`. La condivisione parte dentro il tocco, senza attese prima, perché Safari la apre solo così.
- `js/app.js`: `onSendFromEdit()`, `sendList()` e `sendDay(giorno)`; `js/ui-agenda.js`: il pulsante in fondo al giorno, che chiama `ctx.send`.
- `js/many.js`: `blocks()`, la nota e i passi sotto la loro riga, e le righe di «Già fatte:».

## Risultati
Prove del 26 dicembre 2026 in Chromium 158 con Playwright 1.63, con l'orologio finto (giovedì 17 dicembre 2026), i dati di chi usa Aura da nove settimane, gli appunti veri e una condivisione finta, che registra quello che riceve. WebKit qui non c'è: Safari, e la sua condivisione, vanno provati sull'iPhone.
- **Mandare**: 62 controlli al telefono, con il dito, e 66 al computer, con il mouse e la tastiera, nei due temi, anche con il testo a 23 px. Una lista, un giorno, un'attività con modifiche non salvate; il messaggio corretto, riscritto con «Annulla» e ripreso, vuoto, copiato; la condivisione riuscita, chiusa, non riuscita e assente; un doppio tocco; il messaggio incollato in un'altra Aura.
- **Le misure**: 543 con il testo a 17 px e 535 con quello a 23 e a 28 px, su dieci schermi da 320 × 568 a 1920 × 1080 px, anche con un messaggio di 60 righe e dove il campo non cresce da solo.
- **Accessibilità**: 37 controlli in ogni prova, al telefono e al computer, nei due temi, anche con il testo grande e con i colori forzati di Windows. axe-core 4.10.2: nessuna violazione; i contrasti sono almeno 4,5 a 1.
- **Rileggerlo**: di 6.000 elenchi a caso «Più attività» ne legge 5.983 come prima, e gli altri 17 sono cambiati come voluto: una nota, dei passi o «Già fatte:».
- **Il resto dell'app** è uguale alla versione 75: 96 schermate su 96, nei due temi e da 320 a 1440 px, e 208 controlli su 208 al telefono, senza contare i tre pulsanti nuovi.

## Da provare
Sull'iPhone:
1. Focus, una lista con qualche attività, in fondo «Invia la lista», poi «Invia»: la condivisione dell'iPhone, e il messaggio in WhatsApp o in Messaggi.
2. Lo stesso con «Con la nota» e «Con quelle già fatte»; poi cambiare una parola del messaggio e mandarlo.
3. La condivisione chiusa senza scegliere: il foglio è ancora lì.
4. Agenda, un giorno pieno: «Invia la giornata».
5. Un'attività con la nota e i passi, la freccia accanto alla ×, «Copia»; poi incollarla in «Scrivi in una frase»: torna uguale.

Sul computer:
6. «Invia la lista», Invio: il testo è copiato, e si incolla in un messaggio o in un documento.
