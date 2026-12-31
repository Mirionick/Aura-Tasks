# Le liste da spuntare: la spesa, la valigia (passo 16.1 realizzato, gratuite; da provare sull'iPhone)

Passo 16.1 di [P-016](../../docs/proposte/P-016.md). Dieci cose da comprare, nella lista «Spesa», prima erano dieci attività da 30 minuti: cinque per schermata, cinque ore in più in cima a Focus, «Latte» tra le proposte di «Cosa faccio adesso?». Adesso **una lista può essere «Da spuntare»**: si scrivono i nomi, anche tutti insieme, e al supermercato un tocco li spunta.

La spesa si divide anche per reparto, da sola ([reparti.md](reparti.md), passo 16.2), si dice a parole, anche a Siri ([a-parole.md](a-parole.md), passo 16.3), e le cose che tornano sempre si rimettono con un tocco ([le-solite.md](le-solite.md), passo 16.4).

Per chi non ne ha Aura è quella di prima, con un interruttore in più nel foglio della lista ([liste.md](liste.md)).

Le regole stanno in `js/checklist.js` (`Aura.checklist`, senza DOM), con i test in `tests/checklist.test.js`; la pagina in `js/ui-checklist.js` (`Aura.checklistUI`), con i test in `tests/ui-checklist.test.js`.

## Quali liste
- **Quella che si vuole**: nel foglio della lista, «Da spuntare».
- **La «Spesa» già pronta**, di chi non ha ancora liste, nasce così.
- **Una «Spesa» che c'era già resta com'è**, e Aura lo chiede una volta, in cima alla lista: «Una lista da spuntare?», con quello che cambierebbe. «Sì, da spuntare» si può annullare; «No, grazie» non lo chiede più. Lo chiede anche per gli altri nomi che di solito si spuntano: «Da comprare», «Supermercato», «Valigia», «Zaino».

## Scrivere
Scelta la lista in Focus, in cima c'è un campo: «Aggiungi: latte, pane, uova».
- **Invio aggiunge, e il campo resta pronto** per la cosa dopo. Su una riga le virgole dividono, e con loro l'ultima «e»: «Dune, Cuore e Momo» sono tre libri, «Guerra e pace» è uno. **Nella spesa e in una valigia** le virgole si possono anche non scrivere: «latte pane e uova» sono tre cose ([a-parole.md](a-parole.md)). «1,5 l di latte» resta intero, e in «mele, 1 kg» la quantità è delle mele.
- **Il testo resta com'è scritto**: «6 uova» non è un'ora, e «domenica» non è un giorno. Cambia solo la prima lettera, che diventa maiuscola; nella spesa e in una valigia se ne va anche l'articolo, «il latte» è Latte.
- **Un elenco incollato**, una cosa per riga, entra subito, con «Annulla». I segni davanti alle righe spariscono, una riga come «Spesa:» è un titolo, e quelle sotto «Già spuntate:» restano fuori.
- **Una cosa che c'è già non raddoppia**: «latte» e «2 l di latte» sono la stessa, e vale la quantità scritta per ultima. Se è spuntata torna da prendere; se c'è già lo dice la riga sotto il campo: «Già in lista: Latte.» I numeri che fanno parte del nome contano: «Toy Story 2» e «Toy Story 3» sono due film.
- **L'ultima scritta è la prima**, sotto il campo; quelle scritte insieme restano nel loro ordine. In ordine di reparto vale dentro ogni reparto, e la riga sotto il campo dice dov'è finita.
- Un nome arriva a 120 caratteri, una lista a 300 cose, contando le spuntate: oltre, le spuntate da più tempo lasciano il posto.

## Spuntare
- **Un tocco ovunque sulla riga** la spunta, tranne che sui tre puntini.
- **La riga resta al suo posto, barrata**, per 1,6 secondi dall'ultimo tocco: si va avanti a spuntare le altre e niente si sposta sotto il dito. Poi le spuntate scendono tutte insieme.
- **Un tocco sbagliato si rimedia con un altro tocco**, sia subito sia dopo, tra le «Spuntate»: la cosa torna dov'era.
- **Spuntate** sta in fondo alla lista, con quante sono, e si chiude con un tocco. Sotto ci sono **«Rimettile tutte»**, per la valigia della prossima volta, e **«Togli le spuntate»**, tutte e due con «Annulla».
- **Spuntate tutte**, la lista lo dice: «Hai spuntato tutto 🎉».
- **Intanto lo schermo resta acceso**, dove il telefono lo permette, fino a cinque minuti dopo l'ultima ([le-solite.md](le-solite.md)).

## Cambiarne una
I tre puntini aprono un foglio piccolo: il nome, il reparto se la lista è divisa così, una nota («quello senza lattosio», anche con un link) e la lista; se è una che torna, anche «Tra le solite cose» ([le-solite.md](le-solite.md)). «Elimina» la toglie, con «Annulla». Spostata in una lista che non si spunta, diventa un'attività senza un giorno, e il foglio lo dice prima.

## Una cosa o un'attività
**In una lista da spuntare è una cosa quello che non ha altro**: da fare, senza un giorno, una scadenza, una ripetizione né passi. «Fare la spesa, sabato alle 10» resta un'attività, con il suo avviso, sotto le cose della stessa lista, e la sua card dice quante ce ne sono da prendere: «Spesa · 12 cose», e un tocco lì la apre. Lo stesso succede dappertutto:
- **«Nuova attività»** con quella lista e senza un giorno aggiunge una cosa, e il foglio lo dice («Senza un giorno va tra le cose da spuntare di «Spesa».»). «latte, pane, uova» nel titolo sono tre cose, e il foglio ne dice i nomi.
- **Un'attività a cui si toglie il giorno**, dal foglio o da «Sistemale» ([in-pari.md](in-pari.md)), diventa una cosa. «Annulla» e «Indietro» la rimettono com'era.
- **Una card lasciata sulla lista**, al computer ([computer.md](computer.md)), diventa una cosa se non ha un giorno.
- **Detta ad Aura o a Siri, o arrivata da Claude** («latte e pane nella spesa», «comprare il sapone»), è una cosa, con le stesse regole del campo: non raddoppia, e se era spuntata torna da prendere ([a-parole.md](a-parole.md)).
- **Aggiunta dall'intelligenza artificiale di Aura**, per una frase che le regole non capiscono, in quella lista è una cosa anche lei. Solo da lì una che c'è già può raddoppiare.

**Accendendo l'interruttore** le attività senza un giorno di quella lista diventano cose; **spegnendolo** quelle da prendere tornano attività, con la durata, l'energia e la nota di prima, e quelle già spuntate se ne vanno. Il foglio dice prima quante sono, e «Annulla» rimette tutto.

## Nel resto di Aura
- **In «Tutte»** la lista è una riga sola: «Spesa · 10 cose», con i primi nomi. Un tocco la apre. Senza niente da prendere la riga non c'è, ma la lista resta tra i pulsanti in alto, per scriverci.
- **Le cose non sono attività**: non entrano nel totale e nelle ore della giornata, in «Cosa faccio adesso?», in «Organizza» e «Pianificale», nei punti, nella serie, nelle sfide, negli avvisi, nel numero sull'icona e in «Le tue settimane». Un test lo controlla.
- **«Cerca»** le trova, in un gruppo «Da spuntare», e porta sulla riga ([cerca.md](cerca.md)).
- **«Invia la lista»** le mette nel messaggio, e «Con quelle già spuntate» aggiunge le altre ([invia.md](invia.md)).
- **«Che cosa manca nella spesa?»**: Aura risponde con le prime dieci, senza server ([a-parole.md](a-parole.md)).
- **Le liste** contano le cose e le attività insieme: «Spesa, 12 da spuntare».
- **Eliminare la lista** toglie anche le sue cose, e il foglio lo dice prima; le attività restano, senza lista. «Annulla» rimette tutto.

## Dati
- **`items`**, accanto a `lists`: `{ id, list, title, got, createdAt }`, con `got` l'istante in cui è stata spuntata o `null`. Facoltativi: `note`, e `was`, quello che aveva l'attività da cui viene (durata ed energia, se non sono quelle di sempre, e i campi che questa versione non conosce), per tornare com'era.
- Per i reparti la cosa può avere anche `aisle` e `away`, e la lista `aisles`: [reparti.md](reparti.md). Per le solite cose `past`, le altre volte in cui è stata spuntata, e `usual`: [le-solite.md](le-solite.md).
- **Di una cosa tolta** che è stata spuntata almeno una volta, o che ha un reparto scelto a mano, resta un ricordo (`away`), senza la nota: non si vede e non si conta.
- **`tick`** nella lista: `true` se è da spuntare, `false` se non lo è più o se alla domanda si è risposto di no; manca finché nessuno ha scelto.
- La versione resta la 9. Una versione di prima dell'app conserva `items` e `tick` senza capirli, e fino all'aggiornamento le cose non le mostra.
- **Le cose stanno fuori da `tasks`** perché tutto quello che conta, propone o premia legge `tasks`: così non le vede, senza un'eccezione in ogni punto.
- **`Aura.checklist.settle()`** mette d'accordo attività e cose a ogni modifica (`commitState()` in `app.js`), quando si leggono i dati e dopo la sincronizzazione.
- **L'id di una cosa si ricava dalla lista e dal nome** senza maiuscole, accenti, articoli e quantità: «Latte» scritto sul telefono e sul computer è la stessa cosa.
- Le cose di una lista che non c'è restano da parte, senza vedersi: la lista può ancora arrivare da un altro dispositivo.

## Backup, sincronizzazione e privacy
- Vanno nel backup, e il riepilogo dice quante sono: «· 14 cose da spuntare» ([backup.md](backup.md)).
- **Sincronizzazione** ([sincronizzazione.md](sincronizzazione.md)): un tipo di record in più, `item`, che si unisce campo per campo. Tolta da una parte e cambiata dall'altra, **resta se è da prendere**: una riga in più si spunta, una che manca si dimentica. Il server lo accetta dalla prossima pubblicazione, la stessa che la sincronizzazione aspetta già.
- **All'assistente non vanno mai**: la risposta su una lista la dà il telefono, e la memoria breve ricorda solo quante sono. Nemmeno le notifiche le nominano. Lo dicono il foglio «Privacy», quello dell'account e quello del backup, e la CI controlla che continuino a farlo.

## Accessibilità
- Ogni riga è una casella con il suo nome, nota compresa, in un elenco che si chiama «Spesa, da spuntare»; i puntini si chiamano «Modifica Latte».
- **Con la tastiera** Tab passa dal campo alle righe nell'ordine in cui si vedono, e Spazio spunta. La riga con il fuoco non si sposta finché non si va avanti. Se il pulsante premuto sparisce («Togli le spuntate»), il fuoco resta nella pagina; dopo «Elimina» va sulla riga accanto.
- **Si sente** quello che è entrato («3 cose aggiunte. Già in lista: Riso.») e «Hai spuntato tutto».
- Righe, puntini e pulsanti si toccano in 44 px. Con «Riduci movimento» le righe cambiano posto senza scivolare.

## Codice
- `js/checklist.js`: i nomi (`split`, `keyOf`, `cleanTitle`; nella spesa e in una valigia li divide `Aura.spoken.names()`), le liste che di solito si spuntano (`looksTick`), le cose di una lista (`ofList`, `add`, `setGot`, `update`, `remove`, `drop`, `reset`, `undo`), il passaggio da attività a cosa e viceversa (`isThing`, `fromTask`, `toTask`, `settle`, `asTasks`, `switchEffect`), la pulizia dei dati letti (`sanitizeItems`) e le frasi.
- `js/ui-checklist.js`: `init(contesto)` → `render`, `focusField`, `reveal(id)` e `focusItem(id)`. La stessa riga resta da un disegno all'altro, con il suo fuoco e il suo movimento.
- `js/app.js`: `stateWith(ids)` dà lo stato per un «Annulla», con le cose che erano attività di nuovo tra le attività; `addThing()` è «Nuova attività» quando è solo una cosa; `proposalList()` la lista di cui proporre le attività, che non è mai una da spuntare.

## Risultati
Prove del 26 dicembre 2026 in Chromium 158 con Playwright 1.63, con l'orologio finto (giovedì 17 dicembre 2026), una «Spesa» con dodici cose, una «Valigia» e le attività di altre liste. WebKit qui non c'è: Safari, e la sua tastiera, vanno provati sull'iPhone.
- **Usarla**: 91 controlli al telefono, con il dito, e 94 al computer, con il mouse e la tastiera, nei due temi; al telefono anche con il testo a 23 px. Scrivere, incollare, spuntare di fila, sbagliare e rimediare, «Rimettile tutte», «Togli le spuntate», il foglio di una cosa, le card di «Tutte», «Nuova attività» e «Più di una» con quella lista, togliere il giorno a un'attività, «Sistemale», la domanda, l'interruttore acceso e spento, «Cerca», «Invia», una card trascinata sulla lista, la prima volta che si apre Aura; ogni «Annulla».
- **Le misure**: 620 controlli con il testo a 17 px, nei due temi, e 610 con quello a 23 e a 28 px, su dieci schermi da 320 × 568 a 1920 × 1080 px, anche con nomi e note lunghi, la lista vuota e piena.
- **Accessibilità**: 52 controlli in ogni prova, al telefono e al computer, nei due temi, anche con il testo grande. axe-core 4.10.2: nessuna violazione.
- **Aura, Siri e i tempi**: 12 controlli con un server finto. Con 150 attività e 120 cose, su un processore quattro volte più lento, un tocco costa al massimo 30 ms e un'aggiunta 40.
- **Il resto dell'app** è uguale alla versione 77: 96 schermate su 96, nei due temi e da 320 a 1440 px, e 416 controlli su 416 al telefono. Cambiano solo il foglio della lista e i testi su privacy e backup.
- **I test**: `tests/checklist.test.js` (35) sulle regole, `tests/ui-checklist.test.js` (18) sulla pagina, e quelli delle altre parti che adesso conoscono le cose. Sul server (`server/test/`) il tipo `item`, la stessa cosa scritta su due dispositivi, e la prova di convergenza con cose e interruttori cambiati a caso.

## Da provare
Sull'iPhone:
1. Focus, «Spesa» tra i pulsanti in alto: «latte, pane, uova» e Invio, poi altre due cose una dopo l'altra. La tastiera resta aperta.
2. Dieci cose spuntate di fila con il pollice: le righe restano ferme, poi scendono insieme tra le «Spuntate».
3. Un tocco sbagliato: un altro tocco la rimette al suo posto.
4. Un elenco copiato dalle Note, incollato nel campo; poi «Annulla».
5. «Rimettile tutte» e «Togli le spuntate», con «Annulla».
6. Una «Spesa» che c'era già: la domanda «Una lista da spuntare?», «Sì, da spuntare» e «Annulla».
7. «Invia la lista», anche con «Con quelle già spuntate».

Sul computer:
8. Un clic su «Spesa» nella barra laterale: si scrive nel campo e Invio, e il campo resta pronto.
9. Una card senza un giorno trascinata su «Spesa»: diventa una cosa, e «Annulla» la rimette.
