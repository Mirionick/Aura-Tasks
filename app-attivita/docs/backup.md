# Backup dei dati (realizzata, gratuita)

**Foglio "Backup dei dati"**: si apre dal link in fondo alla scheda Motivazione, oppure dalla riga «Backup dei dati» delle Impostazioni, che dice quante attività e quanti punti ci sono, e quante liste, cose da spuntare, premi e acquisti del negozio se ce ne sono (vedi [impostazioni.md](impostazioni.md)). Riparte sempre dallo stato normale, che ha tre riquadri.
- **Esporta**: "Esporta il backup", con due note.
  - Il file contiene le attività, con le note e le liste, e le cose da spuntare, con le ultime volte in cui sono state spuntate, **in chiaro**: chi lo apre può leggerle, quindi va tenuto in un posto proprio.
  - Nel file non ci sono il codice segreto di Siri né le impostazioni dei promemoria.
- **Importa**: "Scegli un file di backup". Solo su iPhone compare una nota con «Scegli file» e gli archivi separati di Safari e dell'app installata: il backup serve anche a spostare i dati tra i due.
- **Ripristina**: visibile **finché esiste** `aura-tasks:before-import`, con "Copia salvata: Oggi alle 10:30".
- Esiti ed errori vanno nella riga di stato del foglio.

**Esportare**: file `aura-tasks-backup-AAAA-MM-GG.json` (vedi "Modello dati" in `CLAUDE-GUIDE.md`), con tutti i dati: attività, liste (P-013, passo 13.1), cose da spuntare (P-016, passo 16.1; vedi [da-spuntare.md](da-spuntare.md)), punti e serie, minuti di focus, premi e riscatti (dalla v5, P-003 passo 3.4), acquisti del negozio e colori e coriandoli in uso (dalla v6, P-004 passo 4.1), sfide di oggi e dei giorni prima (dalla v8, P-003 passo 3.5; dalla v9 tutti i giorni), completamenti, focus finiti e numeri di prima della v9 (dalla v9, P-002 passo 5b: vedi [sincronizzazione.md](sincronizzazione.md), «Statistiche»). Importando un backup senza le sfide di oggi, nascono subito. Con le attività viaggiano anche i passi (`steps`, P-009), la nota (`note`, P-010), quante volte avvisare (`alerts`, P-002 passo 4) e quanto prima (`lead`, P-011 passo 11.3); l'anticipo di tutte le attività, l'avviso alla fine e il buongiorno, invece, sono impostazioni dei promemoria e restano fuori.
- Su iPhone e iPad si condivide (`navigator.share`), prima come `application/json`, poi come `text/plain` se iOS rifiuta il tipo. Altrove si scarica (vedi "Convenzioni" in `CLAUDE-GUIDE.md`).
- Chiudere la condivisione senza scegliere non è un errore.

**Importare**
1. Scelta del file: oltre 5 MB è un errore. Poi `readBackup()`: file illeggibile, non di Aura o senza attività danno un messaggio, e i dati non cambiano.
2. **Riepilogo** al posto dei riquadri, con il focus sul titolo:
   - "Importare questo backup?";
   - **Nel file**: attività, punti, liste, cose da spuntare, premi e acquisti del negozio (se ce ne sono) e "Esportato: Ieri alle 10:30";
   - **Adesso**: attività, punti, liste, cose da spuntare, premi e acquisti (se ce ne sono);
   - "Attività, liste, cose da spuntare, punti, serie, premi e acquisti del negozio di adesso verranno sostituiti. Prima ne salvo una copia su questo dispositivo.";
   - «Sostituisci» e «Annulla».
3. «Sostituisci» chiama `storage.replaceData(state, nuovo, adesso)`:
   - prima salva la copia dei dati di adesso in `aura-tasks:before-import`. **Se non c'è spazio per la copia, non importa nulla** (`'no-copy'`);
   - poi salva i dati nuovi. Se non ci stanno, rimette la copia precedente e i dati restano quelli di prima (`'no-space'`);
   - se va tutto bene, `applyState()` ridisegna, la riga di stato dice "Backup importato: 3 attività e 340 punti." e compare il riquadro di ripristino.
- **Sostituisce, non unisce**: unendo due archivi con la stessa storia, punti e giorni del registro si raddoppierebbero.
- I backup di tutte le versioni si importano: quelli fatti prima delle liste arrivano senza liste, e così per le cose da spuntare; quelli di prima della v5 senza premi né riscatti. Premi e riscatti passano dagli stessi controlli dei dati salvati (nomi e prezzi riportati nei limiti, riscatti illeggibili scartati). Dalla v9 i premi oltre 30 restano tutti: il limite di 30 vale solo per aggiungerne.
- **Le vacanze** (P-018, passo 18.3; vedi [vacanza.md](vacanza.md)) stanno nel file con i punti e le serie, e importandolo tornano com'erano: con una vacanza in corso le attività ferme restano ferme.
- Un backup della v8 o di prima arriva alla v9 con gli stessi numeri: i completamenti delle attività del file diventano eventi, e quello che nessun evento spiega va nei numeri di prima (vedi «Dalla v8 alla v9» in `CLAUDE-GUIDE.md`).
- Quelli di prima della v6 arrivano senza acquisti del negozio, con «Aurora» e «Classici» in uso. Gli acquisti passano dagli stessi controlli (oggetto scritto bene, prezzo da 1 a 100.000, istante valido; un colore comprato due volte conta una volta), e un colore o una forma in uso che non risulta comprato torna quello di partenza.
- Non tocca mai `aura-tasks:remote`: codice, promemoria e casella restano. Con i promemoria attivi, l'elenco nuovo va al server.

**Ripristinare**: «Ripristina i dati di prima dell'importazione» apre lo stesso riepilogo ("Nella copia" / "Adesso", «Ripristina» / «Annulla»).
- `restoreBeforeImport()` rimette i dati e cancella la copia, quindi il riquadro sparisce.
- Se il salvataggio non riesce, la copia resta.

**Test**: `tests/backup.test.js`, con un archivio finto che può rifiutare la scrittura di una chiave (memoria piena).
