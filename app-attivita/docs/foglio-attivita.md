# Il foglio dell'attività, corto e completo (passo 12.3 realizzato, gratuito; da provare sull'iPhone)

Passo 12.3 di [P-012](../../docs/proposte/P-012.md): il foglio «Nuova attività», che fa anche da «Modifica attività», è più corto, dice i suoi valori senza aprire niente e ha «Elimina». Prima il giorno, l'ora, gli avvisi, la ripetizione e i passi erano sempre aperti, uno sotto l'altro: per modificare una ripetizione con l'ora si scorrevano più di due schermate.

Le righe che si aprono sono in `js/ui-folds.js` (`Aura.foldsUI`), con i test in `tests/ui-folds.test.js`; il resto è in `js/app.js`. Che cosa succede salvando è in [modifica.md](modifica.md).

## «Quando»
Il giorno e l'ora stanno insieme, al posto di «Data» e «Ora»: «Senza data», «Oggi», «Domani»; sotto, affiancati, «Altro giorno» e «Ora». Con il testo grande, quando uno dei due non ci starebbe intero, vanno uno sotto l'altro.

- **Un'ora senza un giorno è per oggi**, o per domani se oggi è già passata. Prima l'ora era spenta finché non si sceglieva un giorno. Quando è per domani lo dice una riga: «Oggi quest'ora è già passata: l'attività è per domani.»
- **Il giorno messo dall'ora la segue** finché non lo si sceglie, a mano, con la frase o con una ripetizione: girando la rotella dalle 8:00 alle 18:30, da domani torna oggi. Togliendo l'ora se ne va anche lui.
- **La ×** accanto all'ora toglie solo l'ora. «Senza data» toglie il giorno e l'ora.

## Le righe
«Scadenza» ([scadenze.md](scadenze.md), P-021), «Lista» ([liste.md](liste.md), P-013), «Avviso», «Si ripete» e «Passi» sono una riga l'una, con il **valore di adesso**: «10 minuti prima», «Ogni lunedì e giovedì», «2 fatti su 5». Un tocco apre le scelte lì sotto, un altro le richiude; nessuna si apre o si chiude da sola. Il valore scelto per questa attività ha il colore dell'accento.

- **Quello che la frase ha capito si legge senza aprire niente**: con «ogni lunedì alle 21 calcetto, avvisami un'ora prima» le righe dicono «Un'ora prima» e «Ogni lunedì».
- **«Avviso»** c'è solo con l'ora, e dice gli avvisi che arriveranno davvero: «Un'ora prima e all'ora», «Subito e un'ora prima», «Già passato» ([promemoria-e-siri.md](promemoria-e-siri.md)); se per lei non se ne vogliono, «Nessuno» (P-015, passo 15.4). Con i promemoria spenti dice «Promemoria spenti», preceduto da quello che si è scelto per lei, se c'è.
- **«Salta questa volta»** è in vista, sotto «Si ripete», quando si modifica una ripetizione da fare: è una riga che fa qualcosa invece di aprirsi, e dice quando torna («torna lun 21 dic»). Chi vuole saltare un giorno la trova prima di «Elimina», che invece ferma la serie.
- **Un'attività completata** ha solo «Avviso», se ha l'ora.
- **«Scadenza»** è la prima, appena sotto «Quando»: «Nessuna», «Domani», «Ven 15 gen». Non c'è in un'attività che si ripete, che ha già i suoi giorni: scegliendo una ripetizione se ne va, e con «Mai» torna com'era.
- **Dentro «Si ripete»**, dal passo 21.2 di P-021, ci sono anche «Conta da quando la fai» e «Finisce» ([ripetizioni.md](ripetizioni.md)). Chiusa, la riga dice tutto: «Ogni lunedì, per 8 volte».
- **«Lista»** viene subito dopo, e il suo valore ha anche il puntino del suo colore. In un'attività nuova è già quella scelta in Focus o nell'Agenda, se ce n'è una, o quella dell'ultima volta con lo stesso titolo ([si-ricorda.md](si-ricorda.md)). Se è da spuntare e l'attività non ha un giorno, sotto le righe si legge «Senza un giorno va tra le cose da spuntare di «Spesa».» (P-016, passo 16.1; [da-spuntare.md](da-spuntare.md)).
- Un errore nella ripetizione apre la sua riga.

## In fondo al foglio
- **«Duplica»** è l'ultima cosa del foglio, sotto «Passi», in un'attività da fare: ne prepara un'altra uguale ([si-ricorda.md](si-ricorda.md)). È una scritta con il suo disegno e non un pulsante pieno, perché serve ogni tanto, e si trova scorrendo fino in fondo.
- **«Elimina»** e «Inizia focus» stanno in una riga, sopra «Salva modifiche»; in un'attività completata, al posto di «Inizia focus», c'è «Fai di nuovo» ([si-ricorda.md](si-ricorda.md)). «Elimina» fa quello che fa lo scorrimento verso sinistra fino in fondo: il foglio si chiude, poi la card se ne va, e l'avviso ha «Annulla». Per una ripetizione dice «Eliminata: non si ripete più». Quello che si era scritto nel foglio e non salvato non resta da nessuna parte.
- In un'attività completata «Elimina» è da solo.
- Il fuoco passa alla card dopo, o a quella prima se era l'ultima.

## Il cestino sulle card
- **Con il dito non c'è più**: si elimina scorrendo la card ([scorrimento.md](scorrimento.md)) o dal foglio. Il titolo ha 40 px in più: a 390 px con il testo a 23 px l'elenco di una giornata piena passa da 1.335 a 1.117 px, e a 320 px con il testo normale da 1.181 a 1.085.
- **Con il mouse** compare passando sulla card, o arrivandoci con la tastiera. Il suo posto c'è sempre, così il titolo non si muove. Accanto, dal passo 14.1 di P-014, c'è «Domani» ([rimandare.md](rimandare.md)). Eliminata una card con la tastiera, il fuoco passa al cestino di quella accanto.

## Quanto è più corto
Altezza del contenuto a 390 × 844, con il testo normale; se ne vedono circa 690 px (630 in modifica):

| Foglio | Versione 61 | Adesso |
|---|---|---|
| «Nuova attività» | 1.123 | 831 |
| «Nuova attività» con una frase che dice tutto | 1.524 | 893 |
| Modificare un'attività semplice | 950 | 686 |
| Modificare una ripetizione con l'ora | 1.458 | 788 |
| Modificare un'attività con cinque passi | 1.212 | 686 |

**Un difetto corretto**: il foglio si riapriva dove lo si era lasciato, anche a metà, e «+ Nuova attività» poteva nascondere la frase da scrivere. Adesso comincia sempre dall'inizio, e con le righe chiuse.

## Accessibilità
- Le righe sono pulsanti con `aria-expanded` e `aria-controls`: il lettore dello schermo legge «Si ripete, Ogni lunedì, compresso». Dentro, i gruppi tengono i loro nomi.
- La riga sotto «Quando» è una regione «live»: quando l'attività va a oggi non si vede, ma si legge («L'attività è per oggi.»).
- Aree di tocco di almeno 44 px. I cerchi dei giorni della settimana, che nella riga sono un po' più stretti, prendono anche lo spazio tra l'uno e l'altro.
- Con il testo grande il valore va sotto il nome, e «Elimina» e «Inizia focus» restano in una riga da 360 px in su.
- VoiceOver e la tastiera eliminano dal foglio, o con il cestino sul computer.

## Logica
- `js/ui-folds.js`: `createFold(root)` → `open()`, `close()`, `isOpen()`, `show(testo, scelto)`.
- `js/reminders.js`: `alertsLabel()`, il valore di «Avviso», dagli stessi avvisi di `alertsHint()`; `hasOwnAlerts()`.
- `js/ui-steps.js`: `countText()`, il valore di «Passi». Il valore di «Si ripete» è `Aura.repeat.label()`.
- `js/utils.js`: `dayForTime()`, il giorno di un'ora senza un giorno, lo stesso dell'assistente; `formatShortDate()`.
- `js/app.js`: `onTimeInput()`, `syncFolds()`, `showErrors()`, `onDeleteFromEdit()`, `neighborOf()`. Aprire una riga non conta come una modifica a mano: la frase continua a riempire tutto.
- `js/motion.js`: una card che esce aspetta lo stesso `delay` delle altre, così se ne va quando il foglio si è chiuso.

## Test
- `tests/ui-folds.test.js`: aprire e chiudere, il valore con il colore dell'accento, le scelte che vengono in vista. In `core.test.js` il giorno di un'ora; in `lead.test.js` il valore di «Avviso», che in 360 combinazioni dice gli stessi avvisi della riga per esteso; in `ui-steps.test.js` il valore di «Passi»; in `motion.test.js` la card che aspetta.
- **Nel browser** (Chromium 158 con Playwright 1.63, orologio finto, giovedì 17 dicembre 2026): 67 controlli al telefono e 72 al computer, con il testo normale e chiaro e con il testo a 23 px e scuro. Ci sono l'ora con e senza giorno, la rotella, la tastiera, la frase, le righe, «Salta questa volta», «Elimina» con «Annulla» da una card, dall'ultima, da una ripetizione e da una completata, il cestino con il mouse, axe-core sul foglio nuovo, con tutte le righe aperte e in modifica, nessun errore e nessun messaggio della CSP. E 315 fogli e card tra 320 e 1920 px, con il testo a 17, 23 e 28 px: niente di tagliato, fuori posto o troppo piccolo da toccare.
- **Fuori dal foglio e dal cestino** l'app è identica alla versione 61, pixel per pixel: 40 schermate su 40, a 320, 390, 768 e 1280 px nei due temi.

## Da provare sull'iPhone
1. «+ Nuova attività», poi solo l'ora: l'attività va a oggi, o a domani se l'ora è passata.
2. Una frase con ora, ripetizione e avviso: le righe la dicono senza aprirle.
3. Modificare un'attività ed «Elimina», poi «Annulla».
4. Una ripetizione: «Salta questa volta».
5. Le card, senza cestino.
