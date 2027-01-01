# Attività che si ripetono (passi 5.1, 5.3, 11.2 e 21.2 realizzati, gratuiti; da provare sull'iPhone)

Un'attività può ripetersi ogni giorno, dal lunedì al venerdì, ogni settimana nei giorni scelti, ogni mese oppure ogni anno (passo 5.1 di [P-005](../../docs/proposte/P-005.md)), anche ogni 2, ogni 3 e così via: ogni due settimane, ogni sei mesi (passo 11.2 di [P-011](../../docs/proposte/P-011.md)). Può anche finire, un giorno o dopo un certo numero di volte, o contare da quando la si fa (passo 21.2 di [P-021](../../docs/proposte/P-021.md)). Ce n'è sempre **una sola da fare per volta**: quando la completi, Aura prepara la prossima. Tutto resta sul telefono, dentro Aura, senza calendari esterni.

Logica pura in `js/repeat.js` (`Aura.repeat`): le regole, il giorno della prossima volta, i testi e la pulizia dei dati letti. Le attività in `js/tasks.js` (`toggleDone()`, `skipOccurrence()`, `openInSeries()`); i punti in `js/points.js` (`setDone()` restituisce anche `next`, la prossima); il foglio, la card e gli avvisi in `js/app.js`. Test in `tests/repeat.test.js`.

## Le regole
| Scelta | Regola salvata | Testo |
|---|---|---|
| Mai | `null` | — |
| Ogni giorno | `{ every: 'day' }` | «Ogni giorno» |
| Lun–ven | `{ every: 'week', days: [1, 2, 3, 4, 5] }` | «Dal lunedì al venerdì» |
| Ogni settimana | `{ every: 'week', days: [1, 4] }` (1 = lunedì … 7 = domenica, in ordine e senza doppi) | «Ogni lunedì e giovedì»; con tutti e sette i giorni, «Ogni giorno» |
| Ogni mese | `{ every: 'month', day: 15 }` (da 1 a 31) | «Ogni mese, il giorno 15»; dal 29 al 30 «… (a febbraio l'ultimo)»; il 31 «Ogni mese, l'ultimo giorno» |
| Ogni anno | `{ every: 'month', day: 12, step: 12, month: 3 }` | «Ogni anno, il 12 marzo»; il 29 febbraio «… (o il 28)» |

**Ogni quanti** (passo 11.2) è un campo in più della regola, `step`; una regola senza vale come prima.

| Testo | Regola salvata |
|---|---|
| «Ogni 3 giorni» | `{ every: 'day', step: 3 }` |
| «Ogni 2 settimane, il lunedì e il giovedì» | `{ every: 'week', days: [1, 4], step: 2 }` |
| «Ogni 3 mesi, il giorno 15» | `{ every: 'month', day: 15, step: 3 }` |
| «Ogni 2 anni, il 1° maggio» | `{ every: 'month', day: 1, step: 24, month: 5 }` |

- **I giri si contano dalla volta da fare**: «ogni 3 giorni» dal 1° è il 4, il 7, il 10. Le settimane vanno da lunedì a domenica: «ogni 2 settimane, il lunedì e il giovedì» è una settimana con tutti e due i giorni, e una senza.
- Si arriva a 99 giorni, settimane o mesi, e a 10 anni (`COUNT_MAX`).

- Nei mesi più corti vale l'ultimo giorno: «ogni mese il 31» è il 30 aprile e il 28 febbraio (29 negli anni bisestili), poi torna al 31.
- Le regole lavorano sui giorni (`AAAA-MM-GG`), non sulle ore: il cambio dell'ora legale non sposta niente.
- Si ripete solo un'attività **con un giorno**. Toccando una scelta senza giorno, il giorno diventa il primo giusto da oggi in poi, oggi compreso. Togliendo il giorno, «Si ripete» torna «Mai».

## Una ripetizione che finisce, o che si conta da quando la si fa (passo 21.2)
Un antibiotico si prende per sette giorni, la fisioterapia è di dieci sedute, il corso finisce a giugno: prima la ripetizione andava avanti, e bisognava ricordarsi di fermarla. E le lenzuola cambiate con quattro giorni di ritardo non vanno ricambiate dopo tre.

| Testo | Regola salvata |
|---|---|
| «Ogni giorno, fino al 17 gennaio» | `{ every: 'day', until: '2027-01-17' }` |
| «Ogni lunedì, per 8 volte» | `{ every: 'week', days: [1], times: 8 }`, e dalla seconda anche `nth: 2` |
| «Ogni 10 giorni da quando la fai» | `{ every: 'day', step: 10, from: 'done' }` |

- **O un giorno, o quante volte**, mai tutti e due. Il giorno scelto è compreso; le volte sono da 1 a 365 (`TIMES_MAX`), e contano anche quella da fare.
- **«Dopo 10 volte» conta quelle fatte.** Una saltata non conta: la cura è di dieci pastiglie, e ne resta una in più da fare dopo. Nemmeno una vacanza ne toglie.
- **Completata l'ultima, non ne nasce un'altra**, e l'avviso lo dice: «Completata · +20 punti · fatte tutte e 10!», «… · era l'ultima volta». Resta in vista qualche secondo in più. «Annulla» la rimette da fare con il suo numero.
- **Saltata l'ultima**, quando la regola finisce un giorno, l'attività esce: «Saltata: era l'ultima volta», con «Annulla». Sta anche in «Eliminate di recente» ([eliminate.md](eliminate.md)). Prima di toccare, la riga dice «è l'ultima volta» al posto di «torna …».
- **Una in ritardo non si perde**: la regola finita ieri tiene la sua volta da fare finché non la si completa, si salta o si elimina. E se finisce durante una vacanza, quella passa al giorno del ritorno.
- **«Da quando la fai»**: la prossima è un giro dopo il giorno in cui la si completa, qualunque fosse il suo. «Ogni 10 giorni», era per lunedì e la si fa giovedì: torna dopo dieci giorni da giovedì. Saltandola aspetta un altro giro. Con «ogni settimana», «ogni mese» e «ogni anno» il giorno diventa quello in cui la si è fatta. Non c'è con «Ogni giorno», dove sarebbe lo stesso, e con più giorni della settimana scelti, che dicono già quando.
- **Con due dispositivi**: se nella stessa serie sono nate due volte da fare, completandone una con «Dopo 10 volte» l'altra sale di uno, perché il suo numero non la contava; se era già l'ultima, esce. Dieci restano dieci.
- **Una versione di prima dell'app** tiene questi campi e non li conosce: lì la ripetizione va avanti come se non finisse. La versione nuova la riprende dal punto in cui è.

## Nel foglio «Nuova attività» e «Modifica attività»
- Sotto «Quando», la riga **«Si ripete»** dice la regola di adesso («Mai», «Ogni 2 settimane, il lunedì»); un tocco la apre (P-012, passo 12.3; [foglio-attivita.md](foglio-attivita.md)). Dentro, sei chip in colonne uguali, alte 44 px come le altre: due per riga, tre quando la finestra è larga almeno 480 px.
- **Niente scadenza** ([scadenze.md](scadenze.md)): un'attività che si ripete ha già i suoi giorni, e la riga «Scadenza» non c'è.
- **Ogni quanti**: sotto le chip, quando l'attività si ripete, la riga − «Ogni 2 settimane» +. Comincia da uno, e da uno riparte cambiando scelta. Tenendo premuto − o + il numero corre (`js/hold.js`), così a «Ogni 45 giorni» si arriva in pochi secondi; scorrendo il foglio con il dito sul pulsante resta fermo. Il lettore di schermo legge «Aggiungi una settimana» e «Togli una settimana»; al limite il pulsante è spento ma si raggiunge ancora (`aria-disabled`), così il focus non si perde.
- **«Lun–ven»** mostra le stesse righe di «Ogni settimana»: togliendo un giorno si accende «Ogni settimana», rimettendolo torna «Lun–ven», e niente si sposta sotto il dito. Con un sabato o una domenica il giorno diventa il lunedì dopo.
- **Ogni settimana** mostra sotto i sette giorni, L M M G V S D, cerchi da 44 px allineati ai bordi del campo (sotto i 375 px di larghezza si stringono: 37 px a 320). Il lettore di schermo legge il nome intero («Lunedì»). All'inizio è acceso il giorno della data; almeno uno resta acceso.
- **«Conta da quando la fai»** (passo 21.2) è un interruttore sotto i giorni, con la sua spiegazione: «Se la fai tardi, slitta la prossima». Acceso, i sette giorni se ne vanno, perché il giorno lo dà quando la si fa. C'è solo dove cambia qualcosa.
- **«Finisce»** (passo 21.2): «Mai», «Un giorno», «Dopo 10 volte». «Un giorno» apre il calendario, e comincia da quello in cui cadrebbe l'ultima di quelle volte; «Dopo 10 volte» ha − e +, che tenendoli premuti corrono, da 2 (o dalla volta a cui si è) a 365. Chi passa da una all'altra ritrova quello che aveva scelto, e cambiando «Ogni giorno» in «Ogni settimana» la fine resta.
- **Con «antibiotico per 7 giorni» detto nella frase**, spostando il primo giorno si sposta anche l'ultimo: restano sette. Vale finché la fine non la si sceglie a mano.
- **I giorni seguono la data** finché ce n'è uno solo acceso: cambiando la data da mercoledì a giovedì, il giorno acceso diventa giovedì. Con due o più giorni scelti a mano, cambiare la data non li cambia. «Ogni mese» segue il giorno del mese della data e «Ogni anno» quello dell'anno, allo stesso modo. Il numero di «ogni quanti» resta.
- Sotto, una riga dice la regola e il giorno dopo questa: «Ogni lunedì e giovedì · dopo questa, giovedì 26 novembre». Se finisce dice anche a che punto è e quando sarà l'ultima: «Ogni venerdì, per 10 volte · questa è la 3ª, poi venerdì 15 gennaio · l'ultima, venerdì 26 febbraio», «… · questa è l'ultima volta». Se si conta da quando la si fa: «Ogni 3 giorni da quando la fai · facendola oggi, torna lunedì 11 gennaio». È una regione «live» (`aria-live="polite"`), sempre nella pagina e vuota con «Mai», così il lettore di schermo la annuncia quando cambia; si riscrive solo se il testo cambia.
- **«Salta questa volta»** c'è solo nel foglio di modifica di una ripetizione da fare: una riga sotto «Si ripete», sempre in vista, che dice quando torna («torna lun 21 dic»).
- Per un'attività completata il campo non si vede: salvandola, anche con un altro giorno, la sua regola resta quella di prima (le serve se torna da fare). Senza giorno, invece, non si ripete più, perché una regola vuole un giorno.

## Completare
- Punti, serie, festa e «Annulla» sono quelli di sempre: ogni volta completata è un'attività completata e resta in «Completate» con i suoi punti.
- La prossima arriva da sola: stesso titolo, durata, energia, ora e avvisi (quante volte e quanto prima), la stessa serie (`seriesId`), nel **primo giorno della regola dopo il più tardi tra il suo giorno e oggi**. Completata in anticipo (quella di lunedì, il sabato prima) non cade lo stesso lunedì; completata in ritardo, la prossima non va nel passato.
- **Con «ogni 2», «ogni 3»…** si va avanti di quanti giri servono, sempre dello stesso passo: «ogni 3 giorni» dal 4, completata il 5, torna il 7; completata l'8, torna il 10.
- **Una volta rimandata o anticipata a mano resta quella del suo giorno** (`ownDay()`): «ogni 2 settimane, il lunedì», anticipata alla domenica prima, torna il lunedì di due settimane dopo il suo; un compleanno festeggiato una settimana prima torna l'anno dopo, non dopo sette giorni. Conta il giorno della regola più vicino; uno che deve venire conta il doppio, perché si rimanda più spesso di quanto si anticipi. Con «ogni 3 giorni», dove ogni giorno va bene, si riparte dal giorno scelto.
- L'avviso dice quando torna: «Completata · +24 punti · torna domani», «… · torna giovedì» (entro una settimana), «… · torna lunedì 7 dicembre» (più in là; con l'anno, se è un altro).
- **Una sola da fare per serie**: un doppio tocco, o un'altra volta della stessa serie già da fare, non crea una seconda prossima.
- **L'id della prossima si ricava** (dalla versione 9 dei dati, P-002 passo 5b; vedi [sincronizzazione.md](sincronizzazione.md), «Ripetizioni»): la serie, «_» e il giorno senza trattini (`3f2c…_20261211`; `Aura.tasks.nextId()`). Così due dispositivi che completano la stessa volta senza internet creano la stessa prossima, e la sincronizzazione la unisce invece di farne due. Se così non è un id che il server dei promemoria accetta (lettere e cifre, «_» e «-», al massimo 64 caratteri), è «r-» e l'impronta di quel testo (`Aura.utils.fingerprint()`, 16 cifre esadecimali). Se l'id c'è già nell'elenco (per esempio un'attività spostata a mano su quel giorno con quell'id), è «r-» e l'impronta del testo con l'id della volta completata (`secondId()`); se c'è anche questo, un id nuovo. Dal passo 11.5 di P-011 vale come preso anche l'id di un completamento la cui attività non c'è più (dopo «Svuota»): prima il nuovo completamento copriva l'altro, con i suoi punti.
- **«Annulla»** toglie la prossima (se è ancora da fare e non è cambiata) e poi la spunta: tutto torna com'era, punti compresi. Se nel frattempo la prossima è stata modificata (può succedere solo da un'altra scheda di Aura: nella stessa, salvare una modifica mette il suo avviso al posto di questo), resta con le modifiche, e questa torna da fare senza ripetersi: la serie ha sempre una sola volta da fare.
- **Togliere la spunta** più tardi, da «Completate»: se la serie ha già la sua prossima da fare, quella completata torna da fare come attività normale, senza regola; se non ce l'ha più (per esempio è stata eliminata), torna da fare con la sua regola.

## Saltare, mancare, modificare, eliminare
- **«Salta questa volta»**: questa volta non si fa e non dà punti. Va al primo giorno della regola dopo il suo, ma **non prima di oggi** (oggi compreso, perché quella di oggi è ancora da fare). Prima salva le modifiche del foglio, se ce ne sono. Avviso «Spostata a giovedì 26 novembre» o «Spostata a oggi», con «· ora in Agenda» se finisce in un'altra scheda, e «Annulla», che la rimette nel suo giorno se è ancora lì. Se la card esce dalla scheda, il focus resta nella pagina (`#main`).
- **Una volta mancata** resta «In ritardo», come ogni attività di un giorno passato, finché non la completi o la salti. Non se ne accumulano altre.
- **In vacanza** (P-018, passo 18.3; vedi [vacanza.md](vacanza.md)) quelle scelte si fermano: passano alla prima volta della loro regola dopo il ritorno, senza essere in ritardo, e in Agenda i «Torna: …» saltano quei giorni. «Salta questa volta» e l'avviso del completamento dicono il giorno del ritorno: «torna giovedì 7 gennaio, dopo la vacanza».
- **Modificare** la ripetizione da fare cambia lei e le prossime: la regola vive in quella da fare. Le volte completate non cambiano.
- **Eliminare** la ripetizione da fare ferma la serie, e l'avviso lo dice: «Eliminata: non si ripete più», con «Annulla». Per fermarla senza eliminarla: «Si ripete: Mai».

## Sulla card
- Dopo l'ora, una piccola icona ↻ del colore dell'accento (`.meta--repeat`). Il lettore di schermo legge la regola: «Si ripete ogni lunedì e giovedì».
- **A che punto è** (passo 21.2), accanto all'icona: «3ª di 10»; quando la regola finisce un giorno, all'ultima, «ultima volta». Chi non ha una fine vede solo l'icona, com'era. Il lettore di schermo dice «Si ripete ogni lunedì, per 10 volte: questa è la 3ª».
- Solo sulle attività da fare: in «Completate» non c'è.

## In Agenda (passo 5.3)
- Nel calendario, dopo i puntini, un **cerchietto vuoto** nei giorni in cui tornerà un'attività che si ripete: uno solo per giorno, anche se ne tornano di più. È diverso dai puntini pieni delle attività vere e non entra nei numeri del giorno. Il lettore di schermo lo dice: «Sabato 12 dicembre, libero, torna un'attività che si ripete» («tornano 2 attività che si ripetono»).
- Nel giorno scelto, sotto le attività, una riga per ogni serie che torna: **«Torna: Palestra · 18:00»** (senza ora, «Torna: Palestra»), con la regola sotto («Ogni lunedì e giovedì»). Ha il bordo tratteggiato degli spazi liberi perché è un'anteprima, non un'attività: non si completa e non manda promemoria. Un tocco apre la modifica di quella da fare; il lettore di schermo dice «Torna: Palestra alle 18:00, ogni lunedì e giovedì. Apri quella da fare».
- **Quali giorni**: quelli della regola dopo la volta da fare, come se la si completasse adesso. Il primo è quello che direbbe l'avviso del completamento (il primo giorno della regola dopo il più tardi tra il suo giorno e oggi), poi uno dopo l'altro, **fino a 8 settimane** da oggi (`AGENDA.returnWeeks`; «Organizza» di P-008 le calcola fino al giorno del suo piano, anche più avanti: vedi [organizza-giornata.md](organizza-giornata.md)). Mai oggi né un giorno passato: una volta in ritardo torna dal primo giorno della regola dopo oggi. Completandola, la prossima diventa vera e le anteprime ripartono da lì. «Ogni 2 settimane» ha un cerchietto una settimana sì e una no; «ogni anno» ne ha uno solo quando manca poco. Una che finisce (passo 21.2) si ferma alla sua ultima volta, e una che si conta da quando la si fa mostra i giorni come se la si facesse oggi.
- Con due volte da fare nella stessa serie (può succedere dopo una sincronizzazione) si parte dalla più avanti, e nessuna anteprima cade nel giorno di un'attività da fare della stessa serie.
- Niente dati nuovi: tutto si calcola dalla regola della volta da fare (`Aura.agenda.returnsByDay()`, in `js/agenda.js`; la pagina in `js/ui-agenda.js`).

## Nella frase e con Siri
- In «Scrivi in una frase» e nelle frasi di Siri: «ogni giorno» e «tutti i giorni», «ogni lunedì» (anche «ogni lunedì e giovedì», «ogni lun, mer e ven»), «ogni settimana» (nel giorno della data, o di oggi), «ogni mese» (nel giorno della data, o di oggi). Dal passo 11.1 di [P-011](../../docs/proposte/P-011.md) anche negli altri modi in cui si dicono: «ogni lunedì mercoledì e venerdì», «il martedì e il giovedì», «dal lunedì al venerdì», «nei giorni feriali», «tutti i giorni tranne la domenica», «ogni weekend», «ogni mattina», «il 15 di ogni mese», «ogni fine mese», «una volta alla settimana». Dal passo 11.2 anche «ogni due settimane», «ogni 3 giorni», «un giorno sì e uno no», «a settimane alterne», «un lunedì sì e uno no», «ogni sei mesi», «ogni anno il 12 marzo», «ogni Natale». Quelle che Aura non sa tenere («ogni primo lunedì del mese», «ogni 2 ore») restano nel titolo. Esempio: «palestra ogni lunedì e giovedì alle 18» compila il primo lunedì o giovedì da oggi in poi (oggi compreso, se non sono ancora le 18), le 18:00 e la regola. Vedi [linguaggio-naturale.md](linguaggio-naturale.md).
- **Che finisce, o da quando la si fa** (passo 21.2): «antibiotico per 7 giorni», «yoga ogni lunedì fino a giugno», «fisioterapia ogni lunedì per 8 volte», «annaffiare ogni 3 giorni da quando lo faccio». Vedi [linguaggio-naturale.md](linguaggio-naturale.md), «Una ripetizione che finisce».
- Il riepilogo della frase lo dice: «Capito: Domani · ogni lunedì e giovedì · alle 18:00».
- **L'assistente** non sa ancora creare ripetizioni: con l'assistente acceso, una frase di Siri con «ogni …» si apre in «Nuova attività», dove la frase si capisce, invece di passare da lui.

## Promemoria
Il promemoria push riguarda solo la volta da fare, come ogni attività con giorno e ora: ogni salvataggio manda al server l'elenco aggiornato, quindi la prossima ha il suo promemoria. Una volta in ritardo non manda un promemoria nuovo il giorno dopo.

## Dati
- **Schema v7**: nelle attività `repeat` (la regola, oppure `null`) e `seriesId` (lo stesso in tutte le volte di una serie: l'id della prima; `null` per un'attività che non si è mai ripetuta). `migrate()` cambia solo il numero di versione: le attività che c'erano non si ripetono.
- Le pulisce `Aura.repeat.sanitize()`, chiamata da `sanitizeTask()` in `js/storage.js`: una regola vale solo con un giorno; una regola non valida diventa `null`; un `seriesId` non valido (non una stringa, vuota o più lunga di 100 caratteri) diventa l'id dell'attività. I campi sconosciuti della regola restano.
- **`step` e `month`** (passo 11.2; la versione dei dati resta la 9): `step` è un numero intero da 2 a 120 (dieci anni, in mesi), e quello che non va si toglie, lasciando la regola di ogni volta. `month`, da 1 a 12, c'è solo con un numero intero di anni; il giorno al più è l'ultimo di quel mese. «Ogni anno» non è una regola `every: 'year'` perché una versione dell'app di prima, su un altro dispositivo, non la riconoscerebbe e la toglierebbe. Così invece la tiene, e al massimo prepara la volta dopo troppo presto: le regole le rimette in riga la versione nuova, alla prima volta completata lì.
- **`until`, `times`, `nth` e `from`** (passo 21.2; la versione dei dati resta la 9) sono campi facoltativi della regola. `until` è un giorno, `times` quante volte in tutto (da 1 a 365), `nth` che numero ha quella da fare (senza, è la prima), `from` può essere solo `'done'`. Con `until` gli altri due non ci sono. Quello che non va si toglie, e la regola vale come senza. La volta dopo nasce con `nth` cresciuto di uno (`turned()`); chi conta da quando la fa tiene in `days`, `day` e `month` il giorno in cui è (`anchored()`), così una versione di prima legge una regola buona.
- Il backup contiene `repeat` e `seriesId`; i backup di tutte le versioni di prima si importano ancora.
- Al server non va niente di nuovo.

## Movimento
La prossima entra come ogni card nuova, con la tecnica FLIP di `js/motion.js`. I giorni e le chip usano gli stessi passaggi di colore e di scala delle altre chip; con «Riduci movimento» non si muove niente.

## Test
Per il passo 21.2: `tests/repeat-fine.test.js` (la pulizia dei campi nuovi; dieci volte sono dieci completandole, saltandone, facendone due nello stesso giorno, con due dispositivi e dopo una vacanza; l'ultimo giorno; da quando la si fa; i testi), `tests/ui-repeat-end.test.js` (l'interruttore, le tre scelte, il calendario, − e +), `tests/nlp-fine.test.js` (le frasi) e una prova in `tests/ui-catchup.test.js`.

`tests/repeat.test.js`: le regole e la loro pulizia; il giorno dopo con i mesi corti, gli anni bisestili e il cambio dell'ora; completare e saltare con gli esempi di P-005 e, per tutte le 162 combinazioni di regola, giorno e oggi, mai nel passato; i testi; la validazione, la creazione e la modifica; una sola prossima per serie; togliere la spunta; punti e «Annulla»; la migrazione dalla v6; il backup. Per il passo 11.2: la pulizia di `step` e `month`; per 16 regole, da tre giorni diversi, la catena delle volte confrontata con i giorni contati uno per uno sul calendario, e così completando e saltando in 21 momenti, in anticipo e in ritardo (2016 controlli); le volte rimandate e anticipate; i testi; `tests/hold.test.js` per il pulsante tenuto premuto; in `tests/agenda.test.js` le anteprime di una regola ogni 2 settimane, ogni 10 giorni e ogni anno. Per il passo 5.3, `tests/agenda.test.js`: i giorni in cui torna una serie fino a 8 settimane (o fino al limite passato), una volta in ritardo e una futura, le completate e le serie ferme, due volte da fare nella stessa serie, le caselle del calendario e le frasi.

## Risultati del passo 5.1
- **Prove**: 324 test dell'app in Chromium headless con il fuso di Roma, New York, Auckland, San Paolo e UTC; 70 del server.
- **Nel browser** (Chromium 153 con Playwright 1.63, contesto «iPhone 13» e larghezze da 320 a 1440 px, orologio finto): 61 controlli del passo (foglio, giorni, frase, card, avvisi, «Annulla», «Salta questa volta», le completate che tengono la loro regola, due temi, axe-core 4.10.2 con WCAG 2.0, 2.1, 2.2 A e AA e best practice, «Riduci movimento», nessun errore e nessun messaggio della CSP).
- **Skill accessibility** (19 controlli): ordine con la tastiera (Mai, Ogni giorno, Ogni settimana, Ogni mese, poi i sette giorni, poi «Salta questa volta»), contorno visibile e non coperto, Spazio e Invio, Esc che riporta il focus su «+ Nuova attività», la riga della regola «live», spaziatura del testo WCAG 1.4.12 da 320 a 430 px senza niente di tagliato, aree di tocco di 44 px.
- **Skill browser-qa**: con attività che non si ripetono, Focus, Agenda, Motivazione e la parte alta del foglio sono identiche pixel per pixel alla base senza il passo, nei due temi. Velocità uguale alla base (mediana di 5 prove alternate): LCP 124 contro 124 ms e INP 32 contro 32 ms; con la CPU 4 volte più lenta LCP 412 contro 400 ms, INP 88 contro 104 ms; completare una ripetizione 32 ms e 3 fotogrammi persi contro 32 ms e 5 per un'attività normale nella base; CLS 0.
- **Skill make-interfaces-feel-better**, prima e dopo:

| Che cosa | Prima | Dopo |
|---|---|---|
| Fila dei giorni | 8 px più larga del campo per lato; cerchi ovali 49×44 a 390 px | allineata ai bordi del campo; cerchi 44×44 da 375 px in su |
| Chip di «Si ripete» | a 390 px tre in una riga e «Ogni mese» da sola sotto, a 320 px due e due: la forma cambiava con lo schermo | due per riga a ogni larghezza, in colonne uguali (quattro in una riga non ci stanno nel foglio del computer, largo 520 px) |
| Riga della regola | «novembre» da solo sull'ultima riga | a capo senza parole sole (`text-wrap: pretty`) |
| «Salta questa volta» | la stessa icona ↻ della card | un'icona sua: una freccia che salta |
| Focus con la tastiera nel foglio | il contorno di «Mai» e «Ogni giorno» tagliato dal bordo che scorre | 12 px di margine (`scroll-padding-block`): il contorno si vede intero |

## Risultati del passo 5.3
- **Prove**: 595 test dell'app (5 nuovi in `tests/agenda.test.js`) in Chromium headless con il fuso di Roma, New York, Auckland, San Paolo e UTC, e con lo script della CI. 14 versioni di `js/agenda.js` rotte apposta, una alla volta, fanno fallire tutte almeno un test.
- **Nel browser** (Chromium 158 con Playwright 1.63, contesto «iPhone 13», orologio finto, giovedì 10 dicembre 2026): 25 controlli in ognuno dei due temi. I cerchietti di dicembre (Palestra il lunedì e il giovedì da lunedì 14, un Bucato in ritardo i sabati da domani), mai oggi né nel passato, fino a giovedì 4 febbraio; la riga sotto le attività del giorno, alta 59 px; il tocco che apre la modifica della volta di oggi; completare quella di oggi (lunedì diventa vero, i cerchietti ripartono da giovedì 17); la vista settimana; senza ripetizioni nessun cerchietto e nessuna riga; axe-core senza problemi; nessun errore nella console.
- **Skill browser-qa**: senza attività che si ripetono l'Agenda è identica pixel per pixel alla base, nei due temi, a 390 e 1440 px (la barra delle schede, che il passo non tocca, fuori dal confronto: tra due aperture uguali a volte cambia di qualche pixel sul bordo della pillola). Il tocco su un giorno, con 60 attività e 8 serie, dura come nella base (mediana di 5: 79 contro 78 ms; con la CPU 4 volte più lenta 174 contro 171 ms).
- **Skill accessibility**: con Tab le righe arrivano dopo le card del giorno, in ordine d'ora; contorno visibile e non coperto da «Nuova attività»; Invio e Spazio aprono la modifica, Esc riporta il focus sulla riga; con la spaziatura del testo di WCAG 1.4.12 e un titolo lungo, a 320, 375, 768 e 1440 px niente tagliato e niente fuori dalla pagina.
- **Skill make-interfaces-feel-better**, prima e dopo:

| Che cosa | Prima | Dopo |
|---|---|---|
| La riga sotto «Giornata libera» | attaccata alla frase: i due bordi tratteggiati si toccavano | 12 px tra i due |
| Un titolo lungo | a capo dove capita, con l'ora in cifre proporzionali | a capo senza parole sole (`text-wrap: pretty`), ora in cifre tabellari |

## Risultati del passo 11.2
- **Le regole di prima danno gli stessi giorni di prima**: 199.680 confronti con la versione 54, nei fusi di Roma, Kiritimati e New York, tutti uguali.
- **Nel browser** (Chromium 158 con Playwright 1.63, orologio finto, giovedì 17 dicembre 2026): 77 controlli al telefono e al computer (le sei scelte, − e +, i limiti, i giorni, la data che la regola segue, la frase, il salvataggio, la riapertura, «Salta questa volta», il completamento, l'Agenda) e 8 con il dito vero del browser (un tocco, tre tocchi veloci, il tocco lungo, lo scorrimento del foglio, il foglio che si chiude con il dito giù).
- **Le forme**: 30, cioè dieci larghezze da 320 a 1920 px con il testo a 17, 23 e 28 px, metà nel tema chiaro e metà nello scuro, con ognuna delle sei scelte: niente tagliato né fuori posto, pulsanti e chip di 44 px, axe-core con WCAG 2.2 A e AA senza problemi (1140 controlli).
- **Fuori dal campo «Si ripete»** l'app è identica alla versione 54, pixel per pixel: 64 schermate su 64, a 320, 390, 768 e 1280 px nei due temi.

## Da verificare sull'iPhone
- «Antibiotico ogni giorno alle 8 per 7 giorni» dettata nella frase: il riepilogo, la riga «Si ripete», e «Finisce» con il giorno giusto; il calendario di «Un giorno» che si apre con un tocco.
- «Fisioterapia ogni lunedì per 3 volte»: sulla card «1ª di 3»; completandole tutte, «fatte tutte e 3!».
- «Ogni settimana», poi + fino a «Ogni 2 settimane», e + tenuto premuto: il numero corre e si ferma alzando il dito, senza selezionare testo.
- «Ogni due settimane il lunedì alle 21 calcetto» scritta nella frase e detta a Siri; completandola, «torna lunedì …» dopo due settimane.
- «palestra ogni lunedì e giovedì alle 18» scritta nella frase e detta a Siri: i campi compilati e il riepilogo.
- Completare una ripetizione: l'avviso «torna …», la prossima nel giorno giusto (in Agenda, se è un altro giorno), «Annulla»; con i promemoria attivi, il promemoria della prossima.
- «Salta questa volta» nel foglio di modifica, e «Annulla».
- In Agenda (passo 5.3): i cerchietti nei giorni in cui torna una ripetizione e, toccando quel giorno, la riga «Torna: …», che apre quella da fare; nei due temi.
- I giorni della settimana con il pollice, nei due temi, con «Riduci movimento» e con «Dimensione testo» più grande.
