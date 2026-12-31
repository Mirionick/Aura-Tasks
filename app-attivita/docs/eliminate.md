# «Eliminate di recente» (passo 19.3 realizzato, gratuito; da provare sull'iPhone)

Passo 19.3 di [P-019](../../docs/proposte/P-019.md). Un'attività eliminata si poteva riprendere solo con «Annulla», nei pochi secondi in cui si vede l'avviso; dopo era persa, con la sua nota e i suoi passi. Adesso resta trenta giorni in un elenco a parte, e da lì torna com'era.

Le regole pure sono in `js/bin.js` (`Aura.bin`), il foglio in `js/ui-bin.js` (`Aura.binUI`).

## Che cosa ci va
- Un'attività eliminata con «Elimina» dal suo foglio, scorrendo la card o chiedendolo ad Aura, con «Elimina» in «Rimettiamoci in pari» ([in-pari.md](in-pari.md)), e tutte quelle scelte insieme con «Elimina» di «Scegli più attività» ([scegliere.md](scegliere.md)).
- Le completate tolte con «Svuota», in fondo a Motivazione ([completate.md](completate.md)): stanno in una riga sola, «24 attività completate».
- **Non** ci vanno le attività appena aggiunte e tolte con «Annulla», le cose delle liste da spuntare (tornano da sole tra «Le solite»), e quelle eliminate da un altro dispositivo: quelle le ha lui.
- Se un'attività c'è di nuovo, perché si è toccato «Annulla» o perché arriva da un altro dispositivo, da qui se ne va.

## Quanto restano
- **Trenta giorni**, poi se ne vanno da sole. Negli ultimi sette la riga dice quanto manca: «ancora 3 giorni», «ultimo giorno».
- Al massimo 200 righe e 1.000 attività: oltre, se ne vanno le più vecchie. L'ultima riga resta sempre intera, anche se è uno «Svuota» dopo un anno di abitudini.
- Se nella memoria del browser non c'è più posto per salvare, prima di dirlo Aura svuota questo elenco e ci riprova: le attività da fare vengono prima.

## Dove
- **Nelle Impostazioni**, nel gruppo «Attività», sotto «In vacanza»: «Eliminate di recente», con quante sono. La riga c'è solo se ce n'è almeno una.
- **In «Cerca»** ([cerca.md](cerca.md)): chi scrive il nome di un'attività che non trova più vede il gruppo «Eliminate di recente». Un tocco apre il foglio su quella riga, con un contorno; se è una di uno «Svuota», l'elenco si apre da sé lì.
- **Nella guida**, «Riprendere un'attività eliminata», che risponde anche a «ho eliminato un'attività per sbaglio» e a «c'è un cestino?» ([guida.md](guida.md)).

## Il foglio
- Una riga per ogni volta che si è eliminato qualcosa, dalla più recente: il titolo e, sotto, quando è stata eliminata e che attività era («Eliminata ieri · era per mar 12 gen, 15:00», «Eliminata oggi · completata ieri»; una senza giorno ma con una scadenza «da fare entro ven 15 gen»).
- **«Ripristina»** la rimette al suo posto con tutto quello che aveva: giorno, ora, scadenza, nota, passi, lista, ripetizione, avviso, vacanza. In cima una frase dice che è tornata, e «Mostrala» porta alla sua card.
- La riga di uno «Svuota» le riprende tutte insieme; **«Vedi quali»** le elenca, cinquanta alla volta, ognuna con il suo «Ripristina».
- Se intanto è cambiato qualcosa: un'attività che si ripeteva torna senza la regola se la sua serie è ripartita, perché da fare ce n'è una sola per volta ([ripetizioni.md](ripetizioni.md)); una di una lista che adesso è da spuntare torna lì, come cosa da spuntare, e «Mostrala» non c'è; una di una vacanza finita riparte dal giorno giusto ([vacanza.md](vacanza.md)).
- **«Svuota»**, in fondo, chiede conferma («Eliminarle per sempre?»): dopo non si torna indietro.
- Vuoto, il foglio dice a che cosa serve: si apre anche così, da «Mostrami» nella guida.

## Che cosa non cambia
- **Punti e serie**: eliminare un'attività completata non li ha mai tolti, e ripristinarla non li ridà. Quello che c'è qui non conta in nessun numero.
- **«Annulla»** nell'avviso resta com'era.
- **Promemoria**: un'attività eliminata non avvisa più; ripristinata, avvisa di nuovo se l'ora deve ancora venire.
- **Sincronizzazione**: per l'account un'attività eliminata è eliminata, e una ripristinata è di nuovo un'attività, su tutti i dispositivi.

## I dati
- Nella memoria del browser, `aura-tasks:bin`: `[{ id, at, tasks: [{ task, index }] }]`, dalla più recente. `at` è quando, `index` il posto che aveva nell'elenco. Vuoto, la voce non c'è.
- **Solo su questo dispositivo**: non va nel backup, né nell'account, né al server. La versione dei dati salvati non cambia.
- Le attività si rileggono con le stesse regole di tutte le altre (`storage.sanitizeTask`): una scritta male si ignora.
- Un'altra scheda aperta con Aura vede subito quello che cambia.

## Tastiera e lettore dello schermo
- Ogni «Ripristina» dice anche quale («Ripristina Dentista»). Dopo, il fuoco va alla riga che segue; finite le righe, sul titolo del foglio.
- La frase in cima si sente da sola. «Vedi quali» dice se è aperto o chiuso.
- Dopo «Svuota» il fuoco va alla domanda; con «Annulla» torna sul pulsante.
- Chiudendo il foglio dopo aver ripreso tutto, la riga da cui si era partiti non c'è più: il fuoco va sul titolo del foglio che sta sotto.

## Codice
- `js/bin.js`: `LIMITS` (`days` 30, `entries` 200, `tasks` 1000), `add`, `settle` (via quelle che ci sono di nuovo), `restore`, `trim`, `sanitize`, `open` (la memoria del browser: `read` e `write`), le parole delle righe (`titleOf`, `detailOf`, `wasText`, `dayText`, `restoredText`, `countText`) e `find`, per «Cerca».
- `js/ui-bin.js`: `init(ctx)` restituisce `{ add, sync, open, clear, count, find }`.
- `js/app.js`: `binCtl`; `onDelete`, `onClearCompleted` e «Rimettiamoci in pari» chiamano `add()`; `commitState()` chiama `sync()` e, se non riesce a salvare, `clear()`.

## Test
- `tests/bin.test.js`: le regole, la memoria del browser (anche scritta male, piena o assente) e le parole.
- `tests/ui-bin.test.js`: il foglio, con «Ripristina», «Vedi quali», «Svuota» e il fuoco. In `tests/ui-search.test.js` il gruppo in «Cerca», in `tests/ui-catchup.test.js` «Elimina» da «Rimettiamoci in pari», in `tests/settings.test.js` la riga nelle Impostazioni.

## Da verificare sull'iPhone
- Eliminare un'attività con la nota e i passi, aspettare che l'avviso se ne vada, e riprenderla dalle Impostazioni.
- Cercarla in «Cerca» con la tastiera aperta, e ripristinarla da lì.
