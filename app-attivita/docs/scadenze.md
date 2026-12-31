# Le scadenze: entro quando (passo 21.1 realizzato, gratuito; da provare sull'iPhone)

Passo 21.1 di [P-021](../../docs/proposte/P-021.md). «Pagare la bolletta entro venerdì» finiva tra quelle di venerdì, e fino a venerdì non si vedeva. Adesso un'attività può avere una **scadenza**, l'ultimo giorno utile, che non è il giorno in cui la si fa: quello può mancare. Aura la capisce dalle frasi, la mostra per tempo e avvisa il giorno prima.

Le regole pure sono in `js/deadline.js` (`Aura.deadline`), gli avvisi in `js/due-notice.js` (`Aura.dueNotice`), la bandierina e la riga del foglio in `js/ui-deadline.js` (`Aura.deadlineUI`).

## Nel foglio
- La riga **«Scadenza»**, sotto «Quando», dice «Nessuna» o il giorno; un tocco la apre: «Nessuna», «Domani», «Tra 7 giorni», «Fine gennaio» (il mese di adesso; negli ultimi due giorni il prossimo) e «Altro giorno», con il calendario.
- **«Quando» resta com'è**: è il giorno in cui la si fa, e può restare «Senza data». Se viene dopo la scadenza, sotto si legge «Viene dopo la scadenza, che è venerdì.»: si salva lo stesso.
- Con i promemoria attivi, sotto le scelte c'è scritto quando arriva l'avviso: «Ti avviso giovedì alle 18:00 e il giorno dopo alle 09:00.».
- **Non c'è in una che si ripete**, che ha già i suoi giorni, né in una completata, che la tiene com'è.

## Con le parole
«Bolletta entro venerdì», «consegna entro il 20 gennaio alle 12», «il bollo scade lunedì», «non oltre il 15», «al massimo venerdì», «non più tardi di marzo», «prima di Natale»: nel foglio, in «Più attività», con Aura e con Siri. Le parole che capisce, e quelle che lascia stare, sono in [linguaggio-naturale.md](linguaggio-naturale.md), parte «Scadenza». In breve:
- con un giorno solo, quello è la scadenza e «Quando» resta senza data; con due («domani finire la relazione entro venerdì») ognuno va al suo posto;
- «entro oggi» e «entro le 18» sono di oggi, come prima;
- con un'ora («entro venerdì alle 12») l'ora è della scadenza: l'attività non è un appuntamento, e la bandierina dice «Entro venerdì alle 12:00».

Ad Aura si dice anche «la bolletta scade venerdì», «sposta la scadenza a lunedì», «togli la scadenza»: cambia la scadenza, non il giorno. Il giorno lo leggono le regole dell'app: il modello non sa delle scadenze, e il server non cambia.

## Dove si vede
- **La bandierina** sulla card, in ogni scheda: «Entro venerdì», «Entro ven 15 gen». È ambra negli ultimi due giorni («Entro domani», «Scade oggi») e rossa quando è passata («Scaduta ieri») o quando il giorno scelto viene dopo («Scade prima, venerdì»). Le parole dicono sempre la stessa cosa del colore.
- **In Focus** quelle senza un giorno che scadono nei prossimi sette stanno sotto **«In scadenza»**, tra «Oggi» e «Senza data», dalla più vicina. Prima restano in «Senza data», con la bandierina.
- **In Agenda** il giorno in cui scade qualcosa ha un rombo nel calendario, accanto ai pallini, e in fondo al giorno una riga: «Scade: Bollo auto», con «In programma per lunedì» o «Ancora senza un giorno»; un tocco la apre. Nella settimana sul computer la riga sta nella sua colonna.
- **«Cerca»** e quello che si invia dicono «entro venerdì»; in «Eliminate di recente» una senza un giorno dice «da fare entro ven 15».

## L'ultimo giorno
Arrivato l'ultimo giorno, un'attività ancora senza data diventa **di oggi**: è in «Oggi», conta nel numero sull'icona, e il giorno dopo è in ritardo, come le altre. Succede da sola, all'apertura e a mezzanotte (`Aura.deadline.settle()`), e rifarlo non cambia altro.

## Spostarla
- **Oltre la scadenza** si può: l'avviso lo dice, «Spostata a sab 16 · scade venerdì», con «Annulla».
- **«Senza data»**: se la scadenza è di oggi o è passata se ne va anche lei, perché la rimetterebbe subito lì: «Senza data · senza più scadenza». Una futura resta, e se è vicina l'avviso la ricorda: «Ora è in «Da pianificare» · scade domani».
- **Dove si sceglie un giorno per un'attività sola** («Pianificale», «Sistemale») quelli dopo la scadenza dicono «scaduta» al posto di quanto c'è già da fare. Si possono scegliere lo stesso.
- **L'ordine a mano** ([ordine.md](ordine.md)) non vale sotto «In scadenza», dove conta il giorno: portata tra quelle senza data torna dov'era, e l'avviso spiega perché.
- **Cambiando la scadenza**, il giorno che aveva messo lei la segue; quello scelto a mano resta.

## Quello che Aura propone
- **«Cosa faccio adesso?»** la mette davanti man mano che si avvicina: una che scade domani passa davanti a una di oggi, una tra una settimana no. Il perché lo dice: «Scade domani».
- **«Pianificale»** comincia da quelle che scadono prima e dice «Scade venerdì» sotto il titolo; «Scegli tu» non mette mai un'attività dopo la sua scadenza.
- **«Organizza la giornata»** parte da quelle all'ultimo giorno.
- **«Sistemale»** dice la scadenza accanto a quando era: «Era per lun 14 · 3 giorni fa · entro venerdì», «Scadeva ieri».

## L'avviso
Il giorno prima, alle 18:00, «Scade domani»; l'ultimo giorno alle 9, se non è ancora fatta, «Scade oggi». È acceso finché non lo si spegne, dalla campanella, in «Avvisami delle scadenze», dove si sceglie anche l'ora. Quando non arriva, i nomi degli avvisi e quello che va al server sono in [promemoria-e-siri.md](promemoria-e-siri.md), voce «Le scadenze».

## I dati
- **`deadline`**, facoltativo, nell'attività: `AAAA-MM-GG`. Un valore che non è un giorno sparisce, come quello di una che si ripete. La versione dei dati non cambia.
- **Nel backup e nella sincronizzazione** c'è senza niente di nuovo, nemmeno sul server. Con due dispositivi, il giorno che la scadenza ha dato da sola non conta come una scelta: vale quello scelto sull'altro.
- **La versione di prima dell'app** apre gli stessi dati, tiene la scadenza e non la mostra.
- **In una lista da spuntare** ([a-parole.md](a-parole.md)) una cosa con una scadenza («latte entro venerdì») è un'attività, come quelle con un giorno.

## Codice
- `js/deadline.js`: `of`, `withDeadline`, `daysLeft`, `isTimed`, `isNear`, `isAfter`, `isLast`, `lastDay`, `byDeadline`, `byDay` (i conti); `settle`, `keptAt` (l'ultimo giorno e «Senza data»); `chip`, `dayText`, `aloneText`, `besideText`, `label`, `moveNote`, `manyNote`, `dayRow`, `cellText`, `lateHint`, `TEXTS` (le parole); `presets` (i giorni pronti). `DEADLINE`: `near`, 7 giorni sotto «In scadenza», e `soon`, 2 giorni con il colore.
- `js/due-notice.js`: `alertsOf`, `notices` (gli avvisi), `timeOf` (la scelta), `hint`, `taskHint` (le righe nei fogli), `shouldOffer`, `offerQuestion` (la domanda dopo aver aggiunto).
- `js/ui-deadline.js`: `fillCard()` la bandierina, `solid()` le sue parole, che non si spezzano dove non devono, `createField()` la riga del foglio. `js/ui-days.js`: `fillDay()` scrive «scaduta» sui giorni dopo.
- `js/nlp.js`: `findDeadline()` e `dayAndDeadline()`. `js/tasks.js`: la sezione `due`. `js/app.js`: `withDays()` mette in ordine i giorni a ogni salvataggio, prima le vacanze e poi le scadenze.

## Test
- `tests/deadline.test.js`: i conti, l'ultimo giorno e le parole. `tests/nlp-scadenze.test.js`: le frasi. `tests/deadline-parti.test.js`: Focus, Agenda, ordine, più attività, «Pianificale», «Organizza», «Sistemale», «Cerca», «Invia», Aura, memoria e sincronizzazione. `tests/due-notice.test.js`: gli avvisi. `tests/ui-deadline.test.js`: la bandierina e la riga. Le liste da spuntare sono in `tests/spoken.test.js`, i giorni di «Pianificale» in `tests/ui-catchup.test.js`, le eliminate in `tests/bin.test.js`.
- `server/test/sync-devices.test.mjs` e `server/test/reminders-app.test.mjs`: la scadenza con due dispositivi, e dalla scadenza alla notifica con il server vero.

## Da verificare sull'iPhone
- Con la dettatura scrivere «bolletta della luce entro venerdì»: in Focus è sotto «In scadenza», con la bandierina.
- In Agenda il rombo sul giorno, e toccandolo la riga «Scade: …».
- Con i promemoria attivi, un'attività «entro domani» aggiunta prima delle 18: alle 18 arriva «Scade domani».
