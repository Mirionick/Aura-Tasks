# Modificare un'attività (realizzata, gratuita)

**Interfaccia**
- Un tocco sulla card (titolo, ma anche la riga di ora, durata ed energia) apre il foglio "Nuova attività" in modalità modifica:
  - titolo "Modifica attività", pulsante "Salva modifiche" con la spunta;
  - campi già compilati, e le righe «Avviso», «Si ripete» e «Passi» che dicono il loro valore senza aprirle ([foglio-attivita.md](foglio-attivita.md)); niente "Scrivi in una frase", che con le parole avanzate riscriverebbe il titolo, e niente riga di Siri;
  - la nota sotto il titolo, se c'è, altrimenti il pulsante «Nota» ([note.md](note.md)), e il gruppo «Passi» ([passi.md](passi.md)); in un'attività completata la nota si legge e non si cambia, e i passi non ci sono;
  - per un'attività completata, la riga "Completata · i suoi 24 punti non cambiano";
  - per un'attività da fare, il pulsante **"Inizia focus"** sopra "Salva modifiche": salva le modifiche fatte, se sono valide, e apre il focus a tutto schermo con la durata appena scritta (vedi [tre-modalita.md](tre-modalita.md));
  - **"Elimina"**, accanto a "Inizia focus" (da solo in un'attività completata): il foglio si chiude, la card se ne va e l'avviso ha "Annulla" (P-012, passo 12.3). Resta trenta giorni in «Eliminate di recente» ([eliminate.md](eliminate.md)).
- La spunta funziona come prima. Si modificano anche le attività completate.
- Dopo il salvataggio:
  - la card si aggiorna, cambia sezione se è cambiato il giorno, si illumina (`.task--edited`: solo il bagliore) e torna in vista;
  - avviso "Modifiche salvate" con "Annulla". Se con la modifica l'attività è finita in un'altra scheda, l'avviso lo dice: "Modifiche salvate · ora in Agenda". Una rimasta nella sua scheda, modificata da un'altra parte («Le tue abitudini», «Torna: …» in Agenda), non è finita da nessuna parte: "Modifiche salvate" e basta;
  - il focus torna sulla card, in `onSheetClosed()`, perché il pulsante che aveva aperto il foglio è stato ridisegnato;
  - senza modifiche il foglio si chiude e basta.
- La prima attività aggiunta mostra "Attività aggiunta: toccala per modificarla".

**Card**: il titolo sta dentro `<button class="task__edit" data-action="edit">`, il cui `::after` (`position: absolute; inset: 0` dentro `.task__body`) copre tutto il corpo della card. Per il lettore di schermo è "Modifica: Dentista".

**Logica** (`js/tasks.js`):
- `editableFields(task)`: titolo, durata, energia, giorno, ora, ripetizione (`repeat`, P-005), quante volte avvisare (`alerts`, P-002 passo 4: c'è solo se è più di 1, con l'ora) e quanto prima (`lead`, P-011 passo 11.3: c'è solo se l'attività ne ha avuto uno);
- `updateTask(tasks, id, value)` → `{ tasks, previous, changed }`. Cambia **solo** quei campi, e toglie `alerts` se torna a 1 o se l'ora sparisce; `lead` allora resta vuoto (`null`), il segno che non va rimesso, e un'attività che non l'ha mai avuto resta senza. I passi e la nota cambiano solo quando il foglio li manda (`value.steps`, `value.note`): così le altre modifiche (assistente, «Organizza», Agenda) li lasciano come sono. `id`, `createdAt`, completamento, **`pointsAwarded`** e campi sconosciuti restano.

**Punti**: modificare un'attività **non cambia i punti già assegnati**.
- `commit()` lascia il registro com'è, e `pointsAwarded` resta quello del completamento: togliendo la spunta si tolgono esattamente quei punti.
- Un'attività ancora da fare prende i punti quando viene completata, con durata ed energia aggiornate.

**`app.js`**
- `openEditSheet(id)` imposta `editingId` a ogni apertura; `openAddSheet()` torna alla modalità "nuova", quindi Siri, `?add=` e "+" non cambiano.
- Il minimo del calendario comprende il giorno di un'attività in ritardo.
- "Annulla" rimette quei campi con `updateTask`, quindi resta coerente anche se nel frattempo l'attività è stata completata. I passi e la nota di prima tornano solo se nel frattempo non sono cambiati, per esempio da un altro dispositivo.
- Una card in animazione (`busy`) non si apre.
- Con i promemoria attivi, `commit()` rimanda già l'elenco al server con il titolo o l'ora nuovi.
