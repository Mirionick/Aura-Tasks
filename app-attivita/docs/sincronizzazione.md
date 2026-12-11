# Sincronizzazione tra dispositivi (specifica del passo 5b)

Passo 5b di [P-002](../../docs/proposte/P-002.md). **Specifica v1, approvata con il merge della PR 34 (11 dicembre 2026)**: P-002 chiede che, prima del codice, una specifica testabile definisca versioni, cancellazioni, statistiche, primo accesso, idempotenza e migrazioni. Questa è quella specifica. Il codice è arrivato in tre PR (vedi «Piano»); i dettagli decisi scrivendolo sono qui, nelle sezioni a cui appartengono.

Con l'accesso con Google del passo 5a ([accesso-google.md](accesso-google.md)) le attività, i premi, i punti e il resto dei dati di Aura diventano gli stessi su tutti i dispositivi dello stesso account. Senza accesso Aura funziona come oggi.

## Le regole, in breve
1. **Il telefono resta la casa dei dati.** Ogni modifica si salva subito sul dispositivo, anche senza internet; la sincronizzazione la manda dopo. Nessuna schermata aspetta il server.
2. **Le versioni le dà il server, non gli orologi dei telefoni.** Ogni modifica accettata riceve dal server un numero che cresce sempre (`rev`). Due modifiche alla stessa cosa si ordinano per arrivo al server.
3. **Si unisce campo per campo.** Due dispositivi che cambiano campi diversi della stessa attività tengono tutte e due le modifiche. Sullo stesso campo vince quella arrivata dopo al server.
4. **Una cancellazione non si perde.** Un'attività cancellata non ricompare per una modifica fatta prima di sapere della cancellazione.
5. **Punti e serie si ricavano, non si copiano.** Il server tiene gli eventi (completamenti, minuti di focus, sfide…), ognuno con un id stabile; totali, serie e record si contano da lì su ogni dispositivo. Niente conta due volte.
6. **Il primo accesso unisce, non sostituisce.**
7. **Lo stesso invio due volte non cambia niente.**
8. **Tutto resta nel piano gratuito di Cloudflare**, con limiti scritti qui sotto.

## Che cosa vede l'utente
- **Dopo il tour**, su ogni dispositivo nuovo: «Accedi con Google» e «Continua senza account», con lo stesso peso (P-002). È l'ultima schermata del tour, dopo quella del consenso se c'è, e compare solo con il server di Aura raggiungibile e senza l'accesso fatto. Le schermate con una scelta non hanno frecce né «Salta», e «Salta» porta alla prima di loro. «Accedi con Google» chiude il tour, apre il foglio «Account» e fa partire l'accesso. «Continua senza account» non torna più su quel dispositivo (`prefs.withoutAccount`, che non si sincronizza); l'accesso resta nelle Impostazioni.
- **Foglio «Account»**, con l'accesso: sotto la data dell'account, la riga della sincronizzazione: «Non ancora sincronizzato.», «Sincronizzo…», «Sincronizzato alle 18:04.» (un altro giorno: «Sincronizzato ieri alle 18:04.»), «Non sincronizzato: senza internet. Riprovo da solo.», «Non sincronizzato: il server di Aura è occupato. Riprovo da solo.», «Sincronizzazione ferma fino a domani: troppe modifiche oggi.», «Sincronizzazione ferma: troppi dati sul server.» (queste due con il testo del server), «La sincronizzazione non è ancora attiva sul server di Aura.», «Il server di Aura ha risposto in modo strano: riprovo più tardi.», «Non sincronizzato: la memoria del browser è piena o disattivata.». Un record oltre i 4 KB resta solo sul dispositivo, e la riga lo aggiunge: «Un dato è troppo grande per il server e resta solo qui.». Il pulsante **«Sincronizza adesso»** la fa partire a mano, anche durante l'attesa dopo un errore.
- **Sul computer** (P-007, passo 7.1; [computer.md](computer.md)), in fondo alla barra laterale, lo stesso stato in breve, in una riga e senza punto finale (`brief()` di `js/ui-sync.js`): «Sincronizzato alle 18:04», «Sincronizzo…», «Senza internet: riprovo da solo», «Ferma fino a domani» e così via; senza l'accesso «Accedi per sincronizzare». Apre il foglio «Account».
- **Primo accesso su un dispositivo che ha già dati**: nessuna domanda, si unisce (regola 6). Alla fine un avviso: «Dati uniti: 12 attività da questo dispositivo, 30 dall'account.». Con l'account vuoto (il primo dispositivo) l'avviso non parla di unire: «Le 12 attività di questo dispositivo ora sono anche nell'account.» («L'attività…» se è una sola). Senza attività qui, nessun avviso.
- **Accesso con un account diverso dall'ultimo usato qui**, con dati di quell'altro account sul dispositivo: il foglio chiede «Su questo dispositivo ci sono i dati di un altro account. Li unisco a questo?» con **«Unisci»** ed **«Esci»** (che toglie l'accesso e non unisce niente). Finché non si risponde non parte niente, e il foglio mostra solo questo «Esci»: quello solito e la sua nota tornano dopo la risposta.
- **L'accesso non vale più** (scaduto, o l'account eliminato da un altro dispositivo): la sincronizzazione si ferma e l'accesso si toglie da questo dispositivo, con la riga «L'accesso non vale più: accedi di nuovo con Google.». Se il foglio è chiuso, un avviso con lo stesso testo e **«Accedi»**, che fa partire l'accesso. La base resta: rientrando nello stesso account si riprende da lì; se l'account è stato eliminato, quello nuovo ha un altro segno e vale la domanda qui sopra.
- **«Esci»**: i dati restano sul dispositivo e l'account tiene la sua copia. Rientrando con lo stesso account si riprende da dove si era (vedi «Uscire e rientrare»).
- **«Elimina l'account e i dati dal server»** (il pulsante del passo 5a, con il nome nuovo): il server cancella l'account, le sessioni e tutti i dati sincronizzati; sul dispositivo i dati restano.
- **Privacy**: la frase dice che al server arrivano le attività e i punti, per tenerli uguali sui dispositivi; il foglio «Privacy», sezione «Account con Google», dice che cosa conserva il server, per quanto, e come si cancella (vedi «Privacy»).
- **Importare un backup con l'accesso fatto**: prima di importare il foglio dice «Con l'accesso fatto, l'importazione cambia i dati anche sugli altri dispositivi.». «Ripristina» vale allo stesso modo.
- Promemoria, Siri e Claude restano come oggi, con o senza account: ogni dispositivo ha il suo codice e i suoi promemoria. Un'attività arrivata da un altro dispositivo ha i promemoria anche qui, se qui sono accesi.

## Che cosa si sincronizza
Tutto quello che oggi va nel backup (`aura-tasks:data`), diviso in **record**. Un record ha un tipo (`kind`), un id, un corpo JSON e, sul server, `rev` e `deleted`. Ogni record resta sotto i 4 KB del server: un'attività ha il titolo al massimo di 120 caratteri, e i dati di prima si dividono per mese (un mese di giorni è circa 1,2 KB). Un record che li supera comunque (per esempio un campo sconosciuto molto lungo, arrivato con un backup) resta solo su questo dispositivo finché non torna sotto. **Un'attività e il suo completamento partono insieme** (`task` e `done` con lo stesso id): se uno dei due resta qui perché troppo grande, resta qui anche la modifica dell'altro, tranne la cancellazione dell'attività. Da solo il completamento, sui dispositivi dove l'attività è ancora da fare, sparirebbe (vedi «Statistiche») e la sua cancellazione tornerebbe qui; da sola l'attività completata riceverebbe lì un completamento nuovo, che poi prenderebbe il posto di quello di qui.

| `kind` | id | Corpo | Come si unisce |
|---|---|---|---|
| `task` | id dell'attività | l'attività com'è nei dati | campo per campo (vedi «Conflitti») |
| `reward` | id del premio | il premio | campo per campo |
| `done` | id dell'attività completata | `{ day, points, at }`: giorno locale del completamento, punti dati e istante (`completedAt`) | tutto insieme, vince l'ultimo arrivato; poi segue l'attività (vedi «Statistiche») |
| `focus` | id nuovo a ogni focus finito | `{ id, day, minutes }`, come in `stats.focusLog` | non cambia mai: solo nuovo |
| `spent` | id del riscatto (`stats.spent`) | il riscatto | non cambia mai: nuovo o cancellato («Annulla») |
| `shop` | id dell'acquisto (`stats.shop`) | l'acquisto | non cambia mai: nuovo o cancellato («Annulla») |
| `challenge` | il giorno, `AAAA-MM-GG` | `{ at, items }` delle sfide di quel giorno | il primo insieme di sfide del giorno vince; poi sfida per sfida |
| `milestone` | il traguardo, per esempio `30` | `{}` | solo nuovo, mai cancellato |
| `look` | `look` | `look` | campo per campo |
| `legacy` | `days:AAAA-MM` e `focus:AAAA-MM`, uno per mese, e `points` | i dati di prima della sincronizzazione di quel mese, o i punti (vedi «Statistiche») | per ogni giorno e numero, il più alto |

L'id del record è quello del dato, se il server lo accetta (`[A-Za-z0-9_.:-]`, al massimo 100 caratteri). Altrimenti (un backup scritto a mano: spazi, lettere accentate, un id troppo lungo) è «x.» e l'impronta dell'id, e l'id vero resta nel corpo; anche un id che comincia con «x.» diventa un'impronta, così le due specie non si confondono.

**Non si sincronizzano** e restano di ogni dispositivo: tema, preferenze (`aura-tasks:prefs`, compreso l'obiettivo della settimana), dati dell'assistente, focus in corso, codice del dispositivo con promemoria e caselle di Siri e Claude, numero sull'icona, sessione dell'account.

## Versioni
- Il server tiene per ogni account un contatore `seq`. Ogni modifica accettata (nuovo record, cambio, cancellazione) fa `seq + 1`, e quel numero diventa la `rev` del record. Anche la pulizia oraria fa `seq + 1`, senza un record con quella `rev` (vedi «Il server»): tra le `rev` può mancare un numero, e l'ultima pagina di un `GET` porta comunque il dispositivo al `seq` che dice.
- Il dispositivo ricorda, per ogni record, la `rev` e il corpo dell'ultima versione che ha avuto dal server o che il server gli ha accettato: è la **base**.
- Una modifica locale non tocca la base. Quando si sincronizza, il dispositivo manda i record diversi dalla loro base, ognuno con `baseRev` (la `rev` della base, 0 per un record nuovo).
- Il server accetta se `baseRev` è la `rev` di adesso. Altrimenti risponde **conflitto**, con il record di adesso, e non cambia niente.
- Nello stesso invio un record compare al massimo una volta, e le modifiche si guardano nell'ordine in cui sono scritte. Così il criterio non ha pareggi: conta solo l'ordine di arrivo al server.

## Conflitti
Il dispositivo che riceve un conflitto unisce la sua versione (**locale**) con quella del server (**remota**), usando la base, e rimanda il risultato con `baseRev` uguale alla `rev` remota. Se intanto la `rev` è cambiata ancora, ripete; al massimo 3 volte per sincronizzazione, poi riprova alla prossima.

- **`task`, `reward`, `look`: campo per campo.** Per ogni campo: se la versione locale è uguale alla base, vale la remota; altrimenti vale la locale (è arrivata dopo). Così due modifiche a campi diversi restano tutte e due.
  - **Campi che vanno insieme**: per un'attività `done`, `completedAt` e `pointsAwarded` sono un campo solo.
  - **L'orario** (`date`, `time`, `repeat`, `alerts` e `seriesId`) si unisce campo per campo come il resto, poi si controlla: se `sanitizeTask()` cambierebbe uno di questi campi (un'ora o una ripetizione senza giorno, 2 o 3 avvisi senza ora, una ripetizione senza serie), vale tutto l'orario della versione locale, che è sempre valido. Così l'ora cambiata su un dispositivo e gli avvisi cambiati sull'altro restano tutti e due, e un orario a metà non nasce mai.
  - Dopo l'unione l'attività passa da `sanitizeTask()`, come un dato letto dal salvataggio.
- **Cancellazione contro modifica** (`task` e `reward`). Se la remota è cancellata e la locale è una modifica fatta prima di saperlo (`baseRev` più vecchia della cancellazione), **vince la cancellazione**: il record sparisce anche qui. Un `done` del completamento resta (vedi «Statistiche»): i punti di un'attività completata davvero non si perdono.
- **Modifica contro cancellazione locale** (`task` e `reward`). Se qui il record è stato cancellato e l'altro dispositivo l'aveva modificato, vince la cancellazione: è arrivata dopo.
- **`done`**: vince l'ultimo arrivato, tutto insieme, anche contro una cancellazione. Completare di nuovo dopo un «Annulla» rimette lo stesso id: per il server è un cambio del record cancellato, con la sua `rev`. Dopo l'unione vale la regola che tiene insieme attività e completamenti (vedi «Statistiche»).
- **`focus`, `spent`, `shop`, `milestone`**: l'id è nuovo per ogni evento, quindi un conflitto vuol dire lo stesso invio ripetuto: vale la remota.
- **`challenge`**: un giorno ha un solo insieme di sfide, quello arrivato prima al server. Un dispositivo che riceve un conflitto per un giorno con un `at` diverso prende quello remoto e rifà il conto di oggi con `Aura.challenges.refresh()`. Con lo stesso `at` si unisce sfida per sfida, come i campi di un'attività (ogni elemento di `items` è un campo).
- **`legacy`**: per ogni giorno e per ogni numero vale il più alto tra locale e remoto.

## Cancellazioni
- Cancellare un record manda `deleted: true`. Il server tiene la **cancellazione** (senza corpo) con la sua `rev`, così un dispositivo rimasto senza internet la riceve alla prima sincronizzazione.
- Le cancellazioni si tengono **180 giorni**. La pulizia oraria toglie quelle più vecchie e ricorda in `pruned_seq` la `rev` più alta tolta.
- Un dispositivo che non si sincronizza da più di 180 giorni (il suo `since` è sotto `pruned_seq`) riceve `full: true` e ricomincia **da capo**, da `since` = 0: riceve, pagina per pagina, tutti i record che il server ha. Solo dopo l'ultima pagina (`more: false`):
  - un record che il dispositivo aveva già avuto dal server (ha una base) e che non è arrivato si cancella anche qui: la sua cancellazione c'era, ma la pulizia l'ha tolta;
  - un record che il dispositivo non ha mai mandato (nessuna base) parte come nuovo;
  - un record della base con una `rev` oltre il `seq` dell'ultima pagina non si cancella: l'ha appena scritto questo dispositivo, rimandando una modifica rimasta senza risposta, e le pagine non potevano averlo. Le stesse regole valgono per ogni lettura da `since` = 0, per esempio dopo un primo accesso il cui invio non è arrivato.
- **Tipi che non si cancellano mai**: `focus`, `milestone`, `challenge`, `look` e `legacy`. Un record di questi tipi che qui manca (dopo un backup importato, per esempio) torna dalla base, e la sua cancellazione non parte; `legacy` non scende mai sotto la base. `spent` e `shop` invece si cancellano («Annulla»).
- **Un record che qui non si legge** (scritto da una versione più nuova dell'app, o rovinato) sparisce dai dati di questo dispositivo, ma la sua cancellazione non parte: sugli altri resta.
- Le pagine vanno in ordine di `rev`, e ogni modifica dà al record una `rev` più alta di tutte quelle che ci sono: un record cambiato o cancellato mentre si scaricano le pagine arriva in una pagina dopo, con la versione nuova. Così niente si perde tra una pagina e l'altra.

## Statistiche
Oggi `stats.days` e `stats.focus` sono somme per giorno, e `totalPoints` cresce e cala a ogni passo: due dispositivi non si possono unire. Dalla versione 9 dei dati ogni cosa che dà punti o minuti è un **evento con un id stabile**, e i numeri si ricavano dagli eventi uniti.

- **Completamenti**, `stats.done`: `{ [id dell'attività]: { day, points, at } }`. Completare un'attività lo crea, «Annulla» lo toglie, completare di nuovo lo rimette. Eliminare l'attività o usare «Svuota» **non** lo toglie: la storia resta, come oggi. `at` è l'istante del completamento (`completedAt`). Il giorno si fissa quando il completamento nasce e non si ricalcola: due dispositivi in fusi orari diversi lo tengono uguale, invece di correggerselo a vicenda all'infinito.
- **Minuti di focus**, `stats.focusLog`: `[{ id, day, minutes }]`, uno per ogni focus finito.
- **Riscatti e acquisti**: `stats.spent` e `stats.shop` hanno già un id per ogni voce.
- **Sfide**: `stats.challenges`, un record per giorno. Dalla versione 9 i giorni **non si tolgono più** dopo 30 giorni (crescono di una voce al giorno, da 150 a 250 byte l'una: meno di 100 KB l'anno): i loro punti si ricavano da lì.
- **Traguardi**, `stats.milestones`: si uniscono, così una festa non si ripete su un altro dispositivo.
- **Attività e completamenti stanno insieme.** Dopo ogni unione, per ogni attività che c'è: il suo `done` esiste se e solo se è completata, con `at` uguale a `completedAt` e i punti uguali a `pointsAwarded`; se manca si crea (nel giorno locale di `completedAt`), se è di troppo si toglie, se `at` è diverso si rifà (l'attività è stata completata di nuovo), se sono diversi solo i punti si correggono tenendo il giorno; la correzione si manda come ogni altra modifica. Per un'attività eliminata il `done` resta com'è (la storia).
- **Dati di prima**, `stats.legacy`: `{ days: { giorno: { done, points } }, focus: { giorno: minuti }, points }`. Sono i numeri di prima della versione 9 che non si possono ricondurre a un evento (completamenti di attività già eliminate, minuti di focus, punti di sfide di giorni già tolti). Sul server stanno divisi per mese (`days:2026-11`, `focus:2026-11`) più `points`, così nessun record supera i 4 KB anche con anni di storia. Si uniscono con il **massimo**: se lo stesso backup è su due dispositivi niente conta due volte; se due dispositivi avevano storie diverse prima di accedere, per quei giorni vale la più grande. Resta un caso raro, che si accetta: lo stesso backup su due dispositivi che, prima dell'aggiornamento, eliminano attività completate diverse; lì un completamento può contare due volte.
- **Si ricavano**, sempre dalla stessa funzione e mai sincronizzati:
  - `days[giorno]` = completamenti e punti di `done` di quel giorno + `legacy.days[giorno]`;
  - `focus[giorno]` = minuti di `focusLog` di quel giorno + `legacy.focus[giorno]`;
  - `totalPoints` = punti di tutti i `done` + punti di `legacy.days` + `legacy.points` + punti delle sfide fatte (`Aura.points.challengeTotal()`);
  - `bestStreak` e la serie di oggi, da `days` e dai giorni riparati del negozio, come oggi.
- `days`, `focus`, `totalPoints`, `bestStreak` e `milestones` restano nei dati con lo stesso significato: le versioni di prima dell'app li leggono come sempre.

### Dalla versione 8 alla 9 (sul dispositivo)
1. `done` dalle attività completate: `pointsAwarded`, `at` = `completedAt` e il giorno locale di `completedAt` se lì `days` ha un completamento che nient'altro spiega; altrimenti il giorno prima o dopo che ce l'ha (completata in un altro fuso orario: la versione 8 l'aveva contata lì); se non c'è, comunque il giorno locale. Le attività si prendono in ordine di giorno e di `completedAt`.
2. `legacy.days[giorno]` = quello che in `days` non è coperto da `done` (mai sotto zero); `legacy.focus` = tutto `focus`; `legacy.points` = `totalPoints` − punti di `days` − punti delle sfide di adesso (mai sotto zero).
3. `focusLog: []`.
4. Prova: con dati coerenti, `days`, `focus`, `totalPoints`, `bestStreak` e `milestones` ricavati dopo la migrazione sono **identici** a quelli di prima. I backup dalla versione 1 alla 8 si importano ancora.
5. A ogni lettura dei dati (`parse()`, con `Aura.points.settle()`): prima attività e completamenti si mettono d'accordo (un'attività da fare perde il suo `done`; una completata senza `done`, o con `at` diverso da `completedAt`, ne riceve uno nuovo come al punto 1); poi quello che `days`, `focus` e `totalPoints` salvati hanno in più di quanto si ricava entra in `legacy`, con il massimo. Dalla versione 9 l'app salva sempre i numeri ricavati, quindi la differenza c'è solo se ha scritto una versione di prima dell'app (nei minuti prima dell'aggiornamento): così non si perde niente.
6. **I premi oltre 30.** Il limite di 30 vale solo per aggiungere un premio: con 30 premi o più «Aggiungi» resta spento, come oggi. I premi che arrivano dall'account (due dispositivi che ne aggiungono senza internet, il primo accesso) o da un backup non si tagliano più: `sanitizeRewards()` li tiene tutti, il foglio li mostra tutti, e «Annulla» dopo un'eliminazione rimette il premio anche oltre 30. Così un'unione non nasconde mai un premio che resta sul server. Un backup resta comunque sotto i 5 MB, e un account sotto i 20.000 record.

## Ripetizioni
Completando una ripetizione nasce la volta dopo. Se due dispositivi completano la stessa volta senza internet, oggi nascerebbero due «volte dopo» con id diversi. Dalla 5b l'id della volta dopo **si ricava**: `seriesId` + «_» + giorno senza trattini (per esempio `3f2c…_20261211`), oppure, se non è un id valido per i promemoria (`[A-Za-z0-9_-]`, al massimo 64 caratteri), «r-» e l'impronta di quel testo (le due FNV-1a di `reminders.js`). Così i due dispositivi creano lo stesso record, e la sincronizzazione lo unisce. Se l'id c'è già sul dispositivo (un'attività spostata a mano su quel giorno con quell'id), «r-» e l'impronta del testo con l'id della volta completata; se c'è anche questo, un id nuovo (`Aura.tasks.nextId()`). «Salta questa volta» cambia il giorno della stessa attività: è un cambio normale.
- Caso raro che si accetta: completata e poi annullata su un dispositivo (la volta dopo si cancella), e completata senza internet sull'altro (la volta dopo nasce con lo stesso id, senza sapere della cancellazione). Vince la cancellazione (regola 4): la serie resta senza la sua prossima finché non si toglie e si rimette la spunta, che la fa rinascere.

## Primo accesso, uscire e rientrare
- Il server dà a ogni account un **segno** casuale (`tag`), che non dice niente dell'account. Il dispositivo tiene la base insieme al segno.
- **Primo accesso su questo dispositivo** (nessuna base): prima si scarica tutto l'account. Poi:
  - un record che c'è solo qui parte come nuovo, anche un premio oltre il trentesimo (vedi «Dalla versione 8 alla 9»);
  - un record che c'è anche nell'account: vale **quello dell'account** (non c'è una base per sapere chi l'ha cambiato), tranne `legacy`, che prende il massimo. Per `focus`, `spent`, `shop` e `milestone` lo stesso id vuol dire lo stesso evento (per esempio dallo stesso backup): non cambia niente.
  - Un'attività **completata qui e da fare nell'account** resta completata, con completamento, istante e punti di qui. Succede con la volta dopo di una ripetizione nata su due dispositivi (stesso id, vedi «Ripetizioni») e completata senza internet su uno: è nata da fare da tutte e due le parti, quindi il completamento è una modifica di qui, e un completamento non si perde. Vale anche per un record nuovo che arriva durante una sincronizzazione normale e che qui c'è già senza base.
  - Esempio: lo stesso backup su due telefoni, tutti e due con l'accesso: niente doppioni, niente punti contati due volte.
- **«Esci»**: la base resta, con il suo segno. **Rientrando con lo stesso account** (stesso segno) l'unione usa la base, come se non si fosse mai usciti: le modifiche fatte intanto qui non si perdono. Con un altro account vale la domanda «Li unisco a questo?» (sopra); «Unisci» dimentica la base dell'altro account e fa il primo accesso. Il segno si guarda sulla prima pagina del `GET`, prima di mandare qualsiasi cosa.
- **«Elimina l'account e i dati dal server»**: base e segno si tolgono dal dispositivo; i dati restano. Un nuovo accesso, poi, è un primo accesso, senza domanda.
- **L'accesso che non vale più** (`401`) toglie la sessione ma non la base (vedi «Che cosa vede l'utente»).

## Idempotenza
- Ogni modifica mandata ha un `op`: l'impronta di `kind`, `id`, `baseRev` e corpo (JSON con le chiavi in ordine). La stessa modifica ha sempre lo stesso `op`.
- Il server ricorda, per ogni record, gli ultimi 8 `op` accettati, ognuno con la sua `rev` (colonna `ops`). Se un `op` arriva di nuovo (la risposta di prima si è persa per strada), risponde «fatto» con quella `rev`, non scrive niente e non conta una modifica nuova.
- Il dispositivo salva le modifiche prima di mandarle (`pending`) e le toglie quando arriva la risposta. Alla sincronizzazione dopo le **rimanda uguali, prima di scaricare**: così sa che cosa il server ha già, e l'unione parte dalla base giusta anche se intanto un altro dispositivo ha cambiato lo stesso record.
- Un record che arriva con una `rev` non più nuova della base c'è già (il dispositivo ha quella versione o una dopo) e non si unisce di nuovo. Serve con la prima pagina, chiesta prima di rimandare le modifiche: la sua versione vecchia annullerebbe una modifica di qui appena entrata.
- Se lo stesso record ha avuto più di 8 modifiche nel frattempo, la modifica rimandata è un conflitto e si unisce come le altre: nel caso peggiore, su un campo cambiato da tutti e due, vale la modifica rimandata.

## Quando parte
- All'apertura di Aura, tornando su Aura (`visibilitychange`), 3 secondi dopo l'ultima modifica, quando torna internet (`online`), appena fatto l'accesso e con «Sincronizza adesso». **Mai di continuo** e mai con un timer in sottofondo.
- Una sincronizzazione alla volta, con il lucchetto dell'account (`withSession` di `js/ui-account.js`): non si incrocia con il rinnovo della sessione né con un'altra finestra di Aura. Una richiesta che arriva durante una sincronizzazione parte subito dopo.
- Ordine: la prima pagina del `GET` (con il segno dell'account), poi le modifiche rimaste senza risposta, uguali (vedi «Idempotenza»), poi le altre pagine; si unisce e si manda (`POST`), e con i conflitti si unisce e si rimanda, al massimo 3 volte. Se intanto un altro dispositivo ha scritto, si ripete tutto, al massimo 3 giri.
- `since` è l'ultima `rev` ricevuta (o il `seq` dell'ultima pagina); salta anche le `rev` date alle modifiche di questo dispositivo, una dopo l'altra, che non serve scaricare.
- Dopo un errore (senza internet, server occupato, risposta strana, memoria piena) non riparte da solo prima di un minuto; quando torna internet sì. Dopo «troppi dati», «troppe modifiche oggi» o «non ancora attiva», 15 minuti. «Sincronizza adesso» parte sempre.
- I dati si salvano prima della base e di `since`: se l'app si chiude in mezzo, la volta dopo si rimanda quello che è diverso dalla base vecchia, e l'unione lo rimette a posto. I dati si salvano (e si ridisegna, con promemoria, focus e numero sull'icona) solo se sono cambiati davvero.

## Il server
Nuove API (sessione dell'account come `Bearer`; il codice del dispositivo non vale, e la sessione non vale per le API dei dispositivi):

| Metodo e percorso | Che cosa fa |
|---|---|
| `GET /api/sync?since=N` | I record con `rev` > N, cancellazioni comprese, in ordine di `rev`, al massimo 500: `{ tag, seq, full, more, changes: [{ kind, id, rev, deleted, body }] }`. La pagina dopo si chiede con N uguale all'ultima `rev` ricevuta. `full` è vero se N è sotto `pruned_seq`: un dispositivo con N > 0 ricomincia da 0 (vedi «Cancellazioni»). `since` è obbligatorio (0 la prima volta). |
| `POST /api/sync` | `{ changes: [...] }`, al massimo 200 modifiche `{ op, kind, id, baseRev, deleted?, body? }`. Risponde `{ seq, results }`: per ognuna, nello stesso ordine, `{ kind, id, status: 'ok' \| 'conflict', rev, current? }`, e il `seq` di adesso. |

- Il `GET` legge i record e i contatori dell'account nello stesso `batch` di D1: `full` e le pagine vengono dallo stesso momento. Durante un «da capo» anche le pagine dopo possono dire `full` (il loro N è ancora sotto `pruned_seq`): è lo stesso «da capo», che finisce con `more: false`, e non si ricomincia.
- **Le risposte del `POST`**: `ok` con la `rev` nuova, oppure con la `rev` di allora se lo stesso `op` era già entrato (vedi «Idempotenza»); `conflict` con `rev` e `current`, il record di adesso (`{ rev, deleted, body }`), oppure `current: null` e `rev: 0` se il server non ce l'ha (mai avuto, o la sua cancellazione è già stata tolta dalla pulizia: per il dispositivo vale come un record che non c'è, e la modifica si rimanda con `baseRev` 0). Un conflitto e un `op` ripetuto non scrivono niente.
- Il server **non legge i corpi**: controlla solo tipo, id (`[A-Za-z0-9_.:-]`, al massimo 100 caratteri), `op` (`[A-Za-z0-9_-]`, da 8 a 64 caratteri), `baseRev` (un intero da 0 in su), che il corpo sia un oggetto JSON (una cancellazione non ne ha) e la sua grandezza. Li conserva così come li ha scritti e li rimanda senza rileggerli; non li scrive mai nei log. Un invio con una modifica non valida, o con lo stesso record due volte, non entra per niente (`400`).
- Un id dell'app che il server non accetta (in un backup scritto a mano: spazi, lettere accentate, oltre 100 caratteri) non può fare da id del record: la PR 3 gliene dà uno ricavato (per esempio «x.» e l'impronta dell'id), con l'id vero nel corpo.
- **Limiti** (tutto gratis: il piano gratuito di D1 ha 100.000 righe scritte al giorno per tutto il server, e una modifica ne costa da due a tre, con gli indici):
  - un corpo al massimo 4 KB (in byte, UTF-8), un invio al massimo 256 KB (anche questo in byte, contati mentre arriva, anche senza `Content-Length`): oltre, `413` e l'invio non entra;
  - al massimo 20.000 record per account, cancellazioni comprese: oltre, i record nuovi non entrano (`413`, per tutto l'invio che ne porta, anche per i cambi che ha dentro) e la riga dice «Sincronizzazione ferma: troppi dati sul server.». Con l'uso di una persona, circa 10 record al giorno, servono più di cinque anni: prima si rivede il limite;
  - al massimo 2.000 modifiche accettate al giorno (UTC) per account, e 20.000 per tutto il server: oltre, `429` per tutto l'invio e «Sincronizzazione ferma fino a domani»; i dati restano sul dispositivo. Conflitti e `op` ripetuti non contano, e anche a limite raggiunto ricevono la loro risposta. Il conto di tutto il server è approssimato (due account insieme possono passarlo di poco); quello dell'account è esatto;
  - limiti di frequenza come le altre API (`RATE_LIMIT_API`);
  - variabili facoltative per cambiarli: `SYNC_MAX_RECORDS`, `SYNC_MAX_WRITES_PER_ACCOUNT`, `SYNC_MAX_WRITES_TOTAL`.
- **Tabelle nuove**, solo aggiunte (`CREATE TABLE IF NOT EXISTS` in `schema.sql`, poi `npm run db:init`, senza migrazione):
  - `sync_accounts (account_id PRIMARY KEY, tag, seq, pruned_seq, records, writes_day, writes, created_at)`. La riga di un account nasce alla sua prima richiesta, solo se l'account c'è ancora: un account eliminato mentre una richiesta è in corso non lascia dati. La riga `*` tiene solo il conto delle modifiche del giorno di tutto il server;
  - `sync_records (account_id, kind, id, rev, deleted, body, ops, updated_at, PRIMARY KEY (account_id, kind, id))`, con un indice **unico** su `(account_id, rev)` (una `rev` non si ripete mai, nemmeno per errore) e uno sulle sole cancellazioni, per la pulizia; `ops` sono gli ultimi 8 `op` con la loro `rev`. Lo schema garantisce che una cancellazione non abbia corpo e che un record ce l'abbia.
- **Pulizia oraria**: cancellazioni di oltre 180 giorni; prima si porta `pruned_seq` alla loro `rev` più alta, si tolgono dal conto dei record e il `seq` dell'account va avanti di uno. Eliminando l'account (5a) e dimenticando un account non usato da un anno (5a) si cancellano anche i suoi record e la sua riga in `sync_accounts`, nello stesso batch.
- **Due invii insieme dallo stesso account.** Il server legge il `seq` dell'account e i record toccati, decide per ogni modifica (fatto, accettata o conflitto) e dà alle accettate le `rev` dopo quel `seq`. Poi scrive tutto in un solo `batch` di D1, che è una transazione: ogni scrittura vale solo se il `seq` dell'account è ancora quello letto, e l'ultima istruzione lo porta avanti. Se intanto è passato un altro invio, il batch non scrive niente e il server rifà la lettura, al massimo 3 volte (poi `503`, e il dispositivo riprova più tardi). Così le `rev` non si ripetono mai e crescono nell'ordine in cui i record si scrivono, e due invii insieme non si sovrascrivono: quello che arriva dopo vede il conflitto. I contatori di record e modifiche si portano avanti per differenza (`records + n`), così la pulizia oraria che scala `records` nello stesso momento non si perde. E la pulizia porta avanti il `seq`: un invio che ha letto una cancellazione prima che la pulizia la togliesse non passa la guardia e rilegge, invece di ricrearla senza contarla tra i record (nota di Codex).

## Sul dispositivo
- `aura-tasks:sync`, **fuori dal backup**: `{ tag, since, base: { "kind:id": { rev, body } }, pending, lastAt }`; `pending` sono le modifiche mandate senza risposta, con il loro `op`; `lastAt` l'ultima sincronizzazione finita. La base occupa all'incirca quanto i dati: con 1.000 attività meno di 1 MB. Senza segno non c'è base né `pending`, e uno stato rovinato si ripulisce alla lettura.
- Schema dei dati alla versione 9 (sopra). Il backup resta com'è, con i campi nuovi dentro `data`, e non contiene mai `aura-tasks:sync` né la sessione.
- Moduli nuovi: `js/sync.js` (logica pura: record dai dati e dati dai record, differenze dalla base, unione per tipo, statistiche ricavate, `op`, il giro intero con le richieste date da chi chiama) e `js/ui-sync.js` (quando parte, riga di stato, domanda, avvisi); in `index.html`, in `APP_FILES` di `sw.js` e in `tests/index.html`. Le richieste sono `syncGet` e `syncPost` di `js/remote.js`, con 30 secondi di attesa; `js/ui-account.js` avvisa dell'accesso fatto, dell'uscita e dell'account eliminato, e dà la sessione con il suo lucchetto.

## Privacy
- Con l'accesso, la frase della privacy diventa: «I dati restano su questo dispositivo e, con l'accesso, una copia sta sul server di Aura per tenerli uguali sui tuoi dispositivi.» (più promemoria, Siri, Claude e assistente come oggi). La riga «Privacy» delle Impostazioni: «Al server: una copia dei dati, per i tuoi dispositivi».
- Foglio «Privacy», sezione «Account con Google»: il server conserva attività, premi, eventi dei punti, acquisti, sfide e aspetto, legati all'account (senza email né nome); non conserva tema, preferenze e dati dell'assistente. Si cancellano con «Elimina l'account e i dati dal server», oppure da soli dopo un anno senza usare l'account.
- Le attività sul server **non sono cifrate** dal dispositivo: chi gestisce il server potrebbe leggerle. Va detto chiaramente prima di dare l'app ad altri (rischio già scritto in P-002).

## Prove
- **Server** (`server/test/sync.test.mjs`): solo con la sessione dell'account (non con il codice del dispositivo, e la sessione non vale per le API dei dispositivi); nuovo, cambio, cancellazione e conflitto con `baseRev`; lo stesso `op` due volte, anche dopo altre modifiche al record; due invii insieme sullo stesso record (uno solo vince, l'altro riceve il conflitto) e su record diversi (nessuna `rev` ripetuta); pagine e `more`, con modifiche e cancellazioni tra una pagina e l'altra; tutto da capo sotto `pruned_seq`; `schema.sql` applicato due volte (solo aggiunte); ogni limite (tipi, id, grandezze, record per account, modifiche al giorno per account e in tutto); pulizia delle cancellazioni, anche tra la lettura e la scrittura di un invio; eliminazione e account dimenticato che tolgono i record; nessun corpo nei log.
- **App** (`tests/sync.test.js`; migrazione, dati scritti da una versione di prima, statistiche ricavate e id della volta dopo sono già, con la PR dei dati, in `points.test.js`, `backup.test.js` e `repeat.test.js`):
  - migrazione dalla 8 alla 9 con i numeri identici, e i backup vecchi;
  - dati → record → dati uguali a prima;
  - unione campo per campo, campi che vanno insieme, cancellazione contro modifica, completare di nuovo dopo «Annulla»;
  - l'orario: l'ora cambiata qui e gli avvisi cambiati altrove restano tutti e due; il giorno tolto qui e l'ora cambiata altrove danno tutto l'orario di qui;
  - premi oltre 30 dopo un'unione: tenuti e mostrati tutti, «Aggiungi» spento, «Annulla» che rimette il premio;
  - attività e completamenti insieme dopo ogni unione;
  - dati scritti da una versione di prima dell'app (un completamento senza `done`, minuti e punti in più) che non si perdono;
  - statistiche ricavate uguali a quelle contate passo per passo;
  - id della volta dopo di una ripetizione;
  - `legacy` con il massimo, diviso per mese: con tre anni di storia ogni record resta sotto i 4 KB; sfide con il primo insieme del giorno;
  - il giro intero con un server finto: primo accesso, risposte perse e invii che non arrivano (anche al primo accesso e dopo un conflitto), tre conflitti di fila, un altro dispositivo che scrive durante l'invio, risposte strane, i limiti di un invio (200 modifiche, 256 KB, 4 KB per corpo), un'attività completata troppo grande che resta qui con il suo completamento finché non partono insieme (e il contrario), `since` e i dati salvati solo se cambiati.
- **Due e tre dispositivi simulati** (`server/test/sync-devices.test.mjs`): i moduli dell'app caricati in Node, il server vero con SQLite in memoria.
  - Casi: modifiche senza internet su campi diversi e sullo stesso campo; cancellazione contro modifica; completare, annullare e ricompletare su dispositivi diversi; la stessa ripetizione completata su due dispositivi; primo accesso con lo stesso backup e con dati diversi; «Esci» e rientro; account diverso; un dispositivo fermo oltre 180 giorni; risposta persa e invio ripetuto, anche dopo una modifica di un altro dispositivo allo stesso campo; l'ora cambiata su uno e gli avvisi sull'altro; 30 premi aggiunti senza internet su ognuno di due dispositivi (alla fine 60 su tutti e due).
  - **Convergenza**: 3 dispositivi, 500 operazioni a caso (aggiungere, cambiare, completare, annullare, eliminare, ripetere, focus, riscatti, acquisti, sfide, premi) con sincronizzazioni a caso, 20 semi fissi. Metà delle operazioni tocca le stesse quattro attività, e le sincronizzazioni si incrociano: un altro dispositivo scrive tra il `GET` e il `POST`, una risposta si perde, un invio non arriva. La prova controlla anche di averli visti davvero (almeno 100 conflitti, 100 incroci, 20 risposte perse e 20 invii persi). Alla fine, dopo una sincronizzazione di tutti: dati identici, gli stessi `totalPoints`, `days` e `bestStreak`, nessuna attività cancellata ricomparsa, nessuna ripetizione con due volte da fare nello stesso giorno, nessun punto contato due volte rispetto a un dispositivo solo che avesse fatto le stesse cose. (Una volta completata e una da fare nello stesso giorno della stessa serie possono esserci anche senza sincronizzazione: «Annulla» toglie dalla serie l'attività completata quando ce n'è già una da fare.)
- **App, la pagina** (`tests/ui-sync.test.js`): righe di stato, 3 secondi dopo l'ultima modifica, attese dopo gli errori, domanda dell'account diverso, avvisi, un `401` con il foglio aperto e chiuso; e in `tests/avatar.test.js`, `tests/ui-account.test.js` l'invito del tour e gli avvisi di `ui-account.js`.
- **Nel browser**: due contesti di Chromium come due dispositivi (un telefono e un computer), l'app vera, il server vero in locale e Google finto (come nel passo 5a): l'invito del tour con le due scelte, aggiunta su uno e arrivo sull'altro tornando su Aura, modifiche senza rete e poi con la rete (titolo da una parte, durata dall'altra, restano tutte e due), completamento con gli stessi punti, «Sincronizza adesso», righe di stato, troppe modifiche oggi, avviso dell'importazione, account eliminato da un altro dispositivo, domanda dell'account diverso con «Unisci» ed «Esci», privacy; axe, nei due temi.
- **Sull'iPhone** (alla fine, con l'elenco unico): accesso nell'app installata e sul PC, un'attività aggiunta sull'iPhone che compare sul PC e viceversa, una modifica senza rete.

## Piano
Tre PR, nell'ordine, ognuna con le sue prove:
1. **Dati alla versione 9** (solo app): `done`, `focusLog`, `legacy`, statistiche ricavate, sfide che restano, id della volta dopo. Nessuna sincronizzazione ancora; per chi usa l'app non cambia niente. Fatta (dicembre 2026): vedi `docs/stato.md`.
2. **Server**: tabelle, API, limiti, pulizia, prove del server. Fatta (dicembre 2026), in `server/src/sync.js` con le prove in `server/test/sync.test.mjs`; si pubblica con `npm run db:init` e `npm run deploy` (vedi `server/README.md`).
3. **Sincronizzazione nell'app**: `sync.js`, `ui-sync.js`, foglio «Account», domande, privacy, prove con più dispositivi e nel browser. Fatta (dicembre 2026): vedi `docs/stato.md`.

## Che cosa resta fuori
- Cifratura dal dispositivo (le attività sul server leggibili solo da te): si può aggiungere dopo, con una chiave che non lascia i dispositivi.
- Un account di Aura senza Google (richiesta del 20 novembre 2026): la colonna `provider` degli account lascia lo spazio; serve una proposta a parte.
- Condividere attività tra account diversi.
- Una sincronizzazione a parte per il computer: Aura sul computer è la stessa app, con le stesse API (P-007, [computer.md](computer.md)).
- Se la prova del passo 5a sull'iPhone mostra che Google non riporta dentro l'app installata, cambia il modo di avere la sessione (5a), non la sincronizzazione.
