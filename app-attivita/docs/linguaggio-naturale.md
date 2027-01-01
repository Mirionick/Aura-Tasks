# Linguaggio naturale con orario e link ?add= (realizzata, gratuita)

È il punto 1 della visione: catturare un impegno con una frase.

**Interfaccia**
- In cima al foglio "Nuova attività" c'è il campo **"Scrivi in una frase"**. Mentre scrivi, i campi sotto si compilano e restano modificabili. Una riga dice cosa è stato capito: "Capito: Domani · alle 10:00 · 30 min".
  - **«È una vacanza? La serie può aspettarti.»** (P-018, passo 18.4): sotto una frase come «ferie dal 10 al 24 agosto» compare anche «Segna la vacanza», che porta nel foglio [«In vacanza»](vacanza.md) con quei giorni. Chi non lo tocca aggiunge un'attività, come sempre.
- Nel campo vuoto c'è un esempio, un altro a ogni apertura del foglio e ogni giorno («Es. tra un'ora lavatrice», «Es. venerdì sera cinema»): fa vedere che cosa si può dire (`Aura.phrase.example()`; P-011, passo 11.1). Chi ha una delle liste pronte ne trova anche uno con la sua: «latte nella lista Spesa» (P-013, passo 13.3), o «latte e pane nella spesa» se la sua «Spesa» è da spuntare.
- La frase sovrascrive solo i campi di cui parla. Se modifichi un campo a mano, quella diventa la nuova base.
- **Il giorno già scelto resta**, se la frase non ne dice un altro (P-011, passo 11.2): in Agenda, sul 24, «Nuova attività» propone il 24, e «cena alle 20» è il 24 alle 20:00. Così «ogni due settimane», «ogni mese» e «ogni anno» partono da quel giorno. Vale per un giorno dopo oggi; con oggi, o senza un giorno, un'ora già passata è di domani.
- **La lista detta** («nella lista Casa»; P-013, passo 13.3) si sceglie da sola nella riga «Lista», anche se in Focus ne è scelta un'altra; togliendo le parole torna quella di prima, e una scelta a mano dopo la frase resta. La riga lo dice: "Capito: Domani · lista «Casa»". Con una lista da spuntare si dice anche più in breve, «latte e pane nella spesa», «comprare il latte», e la riga dice i nomi: "Capito: 2 cose nella lista «Spesa»: Latte e Pane" (P-016, passo 16.3; [a-parole.md](a-parole.md)).
- **I link e le frasi lunghe vanno nella nota** (P-010, passo 10.4; vedi [condividi.md](condividi.md)): un indirizzo web esce dal titolo, e un titolo oltre i 120 caratteri si accorcia mentre la frase intera va nella nota. La riga lo dice: "Capito: Domani · link nella nota".
- **Più frasi insieme** (P-014, passo 14.4): «Più di una», accanto al campo, apre un foglio con un'attività per riga; incollando qui un elenco si apre da solo ([piu-attivita.md](piu-attivita.md)).
- **Campo "Ora"**: selettore nativo, più il chip "Nessuna". È spento finché non c'è un giorno, e togliere il giorno svuota l'ora.
- L'orario compare sulla card con l'icona della sveglia.

**Link `?add=`**: `https://mirionick.github.io/Aura-Tasks/app-attivita/?add=domani%20alle%2010%20dentista`
- Apre il foglio **già compilato**: si controlla e si tocca "Aggiungi". Un errore di dettatura non finisce in lista da solo.
- Il parametro viene tolto dall'indirizzo con `history.replaceState`, così ricaricando la pagina il foglio non si riapre.
- Un testo di più righe (`%0A`) si legge come un messaggio condiviso: la prima riga fa da titolo, le altre vanno nella nota ([condividi.md](condividi.md)).
- Funziona anche offline: il service worker chiede la pagina senza i parametri, così la frase non arriva al sito e la copia in cache è una sola (dal passo 10.4 di P-010).
- È il punto d'aggancio per il Comando Rapido di Siri (punto 2).

**Parser**: `Aura.nlp.parseTaskText(testo, adesso)` in `js/nlp.js`. È a regole, offline e senza API.
- Il foglio la usa attraverso `Aura.phrase.parse()`, che prima toglie i link e poi, se serve, accorcia il titolo: `Aura.nlp` di link e di note non sa niente.
- `parseTaskText(testo, adesso, { chosen, lists })`: `chosen` è il giorno già scelto nel foglio, `lists` le liste che ci sono, le sole che una frase può dire.
- Restituisce `{ title, duration, energy, date, time, repeat, deadline, alert, list }`. Un campo non riconosciuto vale `null`, e il titolo vale `''`. `repeat` è la regola delle attività che si ripetono (P-005, passo 5.1; vedi [ripetizioni.md](ripetizioni.md)); `deadline` è la scadenza, l'ultimo giorno utile (P-021, passo 21.1; vedi [scadenze.md](scadenze.md)); `alert` è l'avviso chiesto, `{ lead, alerts }`: quanti minuti prima e quante volte, `null` per quello che la frase non dice; `list` è l'id della lista.
- `adesso` è **sempre un parametro**: serve per "oggi o domani?". Nei test si usa un adesso fisso: **giovedì 29/10/2026 alle 9:00**. Per una frase di Siri o di Claude è **quando è stata detta** (`Aura.remote.saidAt()`): «domani», detto ieri sera e aperto stamattina, è oggi. Una ripetizione comincia comunque da oggi.
- Le parole si riconoscono su una copia minuscola e senza accenti, lunga quanto il testo, così il titolo conserva gli accenti originali.
- Ordine di lettura: lista, avviso, ripetizione, «dalle… alle…», quello che resta nel titolo, più giorni, «tra un'ora», ora, durata, scadenza e giorno, energia, parte del giorno da sola. Ogni regola cancella dalla copia il suo pezzo, così quelle dopo non lo leggono più: il «lunedì» di «ogni lunedì» non diventa una data, «alle 10» non diventa una durata, e nemmeno l'ora di «avvisami un'ora prima». La lista viene per prima: «Weekend» o «Lunedì» possono essere i nomi di una lista.
- Gli schemi sono tabelle (`DAY_RULES`, `REPEAT_RULES`, `ALERTS`, `HELD`, `OPENERS`), con un esempio accanto a ogni riga: per una frase nuova si aggiunge una riga lì e una in `tests/nlp-frasi.test.js` (in `tests/nlp-scadenze.test.js` se dice entro quando).
- Gli schemi degli avvisi sono i più lunghi, e si provano solo se la frase ha una delle parole di `ALERT_WORDS` («avvis…», «promemoria», «ricord…»): un modo nuovo di chiedere un avviso, con una parola nuova, la aggiunge anche lì ([velocita.md](velocita.md)).
- `Aura.nlp.parseDetails()` dà anche `dateSaid` e `timeSaid`: falsi quando il giorno o l'ora non li ha detti la frase ma li hanno scelti le regole («domani mattina» → 9:00). Servono all'assistente ([assistente.md](assistente.md)), come `alertIntent()` («avvisami un'ora prima del dentista»: di quale attività si parla) e `alertFor()` (l'avviso, contato dal giorno e dall'ora di quell'attività). Per le liste ci sono `takeList(testo, liste)`, la frase senza le parole che dicono la lista, e `listIntent(testo, adesso, liste)`, che riconosce una domanda su una lista e «sposta il dentista nella lista Casa».
- Nelle regex niente lookbehind né gruppi con nome: Safari meno recente non li supporta.

## Che cosa riconosce
Le frasi come si dicono sono dei passi 11.1, 11.2 e 11.3 di [P-011](../../docs/proposte/P-011.md) (25 dicembre 2026). Tre regole valgono dappertutto:
- **Quello che Aura non sa tenere resta scritto nel titolo, intero.** Niente sparisce.
- **Nel dubbio non si tocca.** Se la frase non dice niente di riconoscibile, il titolo è quello che la persona ha scritto, con l'iniziale maiuscola.
- **La riga «Capito: …» dice tutto prima di salvare**, anche l'ora o il giorno che ha scelto Aura.

**Orario**
- In cifre: "alle 10", "alle 10:30", "alle 10.30", "alle 1030", "ore 15", "h 10", "domani 14:30 call". Con il punto e senza "alle" solo dopo un giorno o all'inizio ("domani 14.30 call"), perché altrove può essere un prezzo.
- In lettere: "alle diciotto", "alle otto e venti", "alle 8 e mezza", "alle 5 e un quarto", "alle sei meno dieci", "all'una e tre quarti", "a mezzogiorno e mezzo".
- Vicino a un'ora: "verso le 9", "entro le 18", "al massimo alle 18", "non più tardi delle 18", "dopo le 18", "alle 9 circa", "alle 9 in punto".
- **Contato da adesso**: "tra un'ora", "fra mezz'ora", "tra 20 minuti", "tra un'ora e mezza", "entro un'ora". Fino a 10 giorni.
- **Da quando a quando**: "dalle 15 alle 16:30", "dalle 9 alle 11 di sera", "ore 15-17", "tra le 3 e le 4", "da mezzogiorno alle 2". Dà l'ora e la durata; oltre le 10 ore, il massimo di un'attività, l'intervallo resta nel titolo e vale solo l'inizio.
- Le ore **dalle 1 alle 7** senza altro si intendono del pomeriggio: "alle 3" → 15:00. Dalle 8 in su restano come sono. Con lo zero davanti ("alle 07:30") sono di mattina.
- "Di mattina", "del pomeriggio", "di sera", "di notte" le precisano, e così "stasera", "venerdì sera", "ogni mattina": "venerdì sera alle 9" → 21:00.
- Certe attività dicono da sole a che ora si fanno: "cena", "pizza", "aperitivo", "cinema", "teatro" e "concerto" all'inizio del titolo, e "a cena", "al cinema"… dove capitano, vogliono la sera ("cena alle 8" → 20:00); "sveglia", "svegliare" e "colazione" la mattina ("sveglia alle 7" → 7:00).
- Con un orario ma senza giorno: oggi, oppure domani se a quell'ora siamo già passati (l'ora esatta di adesso conta come passata). "Oggi alle 9", detto alle 15, sono le 21:00.
- **La mezzanotte** chiude il giorno di cui si parla: "sabato a mezzanotte" è la notte tra sabato e domenica, quindi domenica alle 0:00. "Sabato notte alle 2" è domenica alle 2:00, "sabato alle 2 di notte" è sabato alle 2:00. Solo quella di Capodanno apre il giorno: "a Capodanno a mezzanotte brindisi" è il 1° gennaio alle 0:00.
- Un orario impossibile, come "alle 25", resta nel titolo.

**Le parti del giorno, senza un'ora**: danno un orario, perché senza ora non arriva nessun avviso (P-011, decisione 1).

| | presto, prima | di solito | tarda, tardi |
|---|---|---|---|
| mattina | 7:00 | 9:00 | 11:00 |
| pomeriggio | 14:00 | 15:00 | 18:00 |
| sera | 19:00 | 20:00 | 22:00 |
| notte | 23:00 | 23:00 | 23:00 |

- "Domani mattina", "domattina", "sabato sera", "nel primo pomeriggio", "in tarda serata", "la mattina del 23", "il 23 sera", "leggere di sera", "la mattina presto".
- Se quell'ora di oggi è già passata resta solo il giorno; se la parte del giorno è finita, è quella di domani.
- "Corso di sera", "crema per la notte", "serata di gala" non sono un orario.

**Durata**: "30 min", "30m", "45'", "dieci minuti", "1h", "un'ora", "un'oretta", "1h30", "1,5 ore", "un'ora e mezza", "due ore e un quarto", "mezz'ora", "tre quarti d'ora", "un paio d'ore". Da 1 a 600 minuti. Le preposizioni se ne vanno con lei: "corsa per 30 minuti al parco" → "Corsa al parco"; e anche "al massimo": "studiare un'ora al massimo" → "Studiare".

**Giorno**
- "Oggi", "domani", "dopodomani"; "tra 3 giorni", "tra una settimana", "tra due mesi", "tra un anno".
- I giorni della settimana ("venerdì", "venerdi", "ven"): sempre il prossimo, escluso oggi. **"Venerdì prossimo" e "venerdì della settimana prossima" sono quelli della settimana prossima**, da lunedì a domenica; "il prossimo venerdì" è il primo che arriva, ma non domani.
- "Sabato 14", "sabato 14 novembre", "il 15", "l'8 dicembre", "il primo gennaio", "il ventitré dicembre", "15/11", "15-11-2026", "15.11.2026", "2026-11-15". Senza anno vale la prossima data esistente: il 29/02 è il prossimo anno bisestile.
- **Detti larghi**: "nel weekend" → sabato; "la settimana prossima" → lunedì; "il mese prossimo" → il primo; "a fine mese", "a metà novembre", "a inizio dicembre", "a gennaio", "nel mese di aprile". "Dopo il weekend" è il lunedì. **Un mese detto per nome è anche quello in corso**, da oggi in poi: "dentista a gennaio" detto l'8 gennaio è di oggi, e solo negli ultimi sette giorni è quello dell'anno dopo.
- **Feste**: Capodanno, Epifania, Pasqua, Pasquetta, Ferragosto, Ognissanti, Immacolata, vigilia di Natale, Natale, Santo Stefano, San Silvestro. Solo quando sono un giorno: "a Natale pranzo dai miei" sì, "i regali di Natale" no.
- Un giorno abbreviato con la maiuscola a metà frase è una persona: "cena con Gio".

**Scadenza** (P-021, passo 21.1; vedi [scadenze.md](scadenze.md)): l'ultimo giorno utile, che non è il giorno in cui la si fa
- "Entro venerdì", "entro il 20", "entro 5 giorni", "entro due settimane", "entro marzo", "scade lunedì", "scade tra 3 giorni", "scadenza 15 gennaio", "non oltre il 15", "al massimo venerdì", "al più tardi venerdì", "non più tardi di marzo". Vale ogni modo di dire un giorno che c'è qui sopra, anche davanti: "entro la fine del mese cambiare le gomme".
- **Di un giorno detto largo vale l'ultimo**: "entro il weekend" e "entro fine settimana" → domenica, "entro marzo" → il 31, "entro l'anno" → il 31 dicembre. **"Prima di" un giorno è quello precedente**: "prima di lunedì" → domenica, "prima di Natale" → il 24. Con "scade" vale il primo, per non arrivare tardi ("scade a marzo" → il primo marzo), o l'ultimo se il periodo è già cominciato ("scade a gennaio", detto a gennaio → il 31).
- **Con un giorno solo quello è la scadenza**, e «Quando» resta senza data. Con due ognuno va al suo posto: "domani finire la relazione entro venerdì" è di domani e scade venerdì.
- **Se l'ultimo giorno è oggi, è un'attività di oggi**, senza una scadenza: "entro oggi", "entro stasera" (alle 20), "entro le 18", "prima di venerdì" detto di giovedì.
- **Con un'ora** l'attività ha quel giorno e quell'ora, e la scadenza è lo stesso giorno: "relazione entro lunedì alle 12".
- **In una che si ripete** "entro" dice solo l'ora o il giorno: "ogni lunedì palestra entro le 20", "il mutuo entro il 5 di ogni mese". Ogni volta ha già il suo giorno.

**Ripetizione** (P-005, passo 5.1; vedi [ripetizioni.md](ripetizioni.md))
- "Ogni giorno", "tutti i giorni", "ogni mattina", "tutte le sere", "tutti i giorni tranne la domenica".
- "Ogni lunedì", "ogni lunedì mercoledì e venerdì", "ogni lun/mer/ven", "il martedì e il giovedì", "il lunedì alle 18", "dal lunedì al venerdì", "nei giorni feriali", "ogni weekend", "tutte le domeniche".
- "Ogni settimana", "una volta alla settimana", "ogni mese": nel giorno della data della frase, o di oggi.
- "Il 15 di ogni mese", "ogni 15 del mese", "ogni fine mese", "l'ultimo giorno di ogni mese".
- "Leggere mezz'ora al giorno", "yoga un'ora alla settimana": la durata e la ripetizione insieme.
- **Ogni quanti** (passo 11.2): "ogni due settimane", "ogni 3 giorni", "ogni sei mesi", "una volta ogni 10 giorni", "ogni trimestre", "ogni semestre", fino a 99 giorni, settimane o mesi e a 10 anni. "Ogni 15 giorni" è ogni due settimane, com'è nell'uso, e "ogni 12 mesi" è ogni anno.
- **Uno sì e uno no**: "un giorno sì e uno no", "una settimana sì e l'altra no", "un lunedì sì e uno no", "a settimane alterne", "a giorni alterni", "ogni altra settimana".
- **Con i giorni**, detti prima o dopo: "ogni due lunedì", "ogni due settimane il lunedì e il giovedì", "riunione il lunedì ogni due settimane", "ogni due weekend"; e con il giorno del mese: "ogni tre mesi il 15", "ogni due mesi a fine mese".
- **Ogni anno**: "ogni anno il 12 marzo", "ogni 12 marzo", "il 12 marzo di ogni anno", "una volta all'anno", "ogni due anni", "ogni Natale". Pasqua cambia giorno ogni anno, e "ogni Pasqua" resta nel titolo.
- Il giorno diventa il primo della regola da quello della frase in poi (oggi, o domani se l'orario è già passato), compreso.

**Una ripetizione che finisce** (P-021, passo 21.2; vedi [ripetizioni.md](ripetizioni.md))
- **Quanto dura**: "ogni giorno per 10 giorni", "ogni sera per una settimana", "ogni lunedì per due mesi", "per le prossime due settimane". Si conta dalla prima volta, compresa: dieci giorni dal 30 ottobre finiscono l'8 novembre.
- **Fino a quando**: "fino al 30 giugno", "fino a venerdì", "fino a Natale", "fino a fine mese", "dal 3 al 10 febbraio", "da ottobre a maggio", "ogni lunedì di gennaio", "per tutto gennaio". L'ultimo giorno è compreso, a meno di dire "escluso", e di un giorno detto largo vale l'ultimo: "fino a giugno" → il 30 giugno.
- **Quante volte**: "per 8 volte", "per 10 sedute", "per 24 rate", "30 rate in tutto"; accanto alla ripetizione anche "per 12 lezioni", "per i prossimi tre sabati", "palestra per 4 lunedì". "Flessioni ogni giorno per 3 volte" può voler dire tre volte al giorno, e resta nel titolo.
- **Le medicine si prendono ogni giorno**, anche se non lo si dice: "antibiotico per 7 giorni", "sciroppo fino a venerdì", "gocce per 10 giorni prima di dormire". Per il resto serve dirlo: "crema per 10 giorni" resta com'è.
- **Da quando la si fa**: "ogni 3 giorni da quando lo faccio", "ogni due mesi dall'ultima volta", "ogni mese dopo averla lavata". Non con "ogni giorno", né con un giorno scelto ("ogni lunedì da quando lo faccio").
- **Quello che Aura non sa datare resta nel titolo**: "ogni giorno fino all'esame", "ogni lunedì fino alle 18", e una fine già passata.

**Avviso** (P-011, passo 11.3; vedi [promemoria-e-siri.md](promemoria-e-siri.md), «Quanto prima, attività per attività»)
- **Quanto prima**: "avvisami un'ora prima", "ricordamelo mezz'ora prima", "avvisami il giorno prima", "con 10 minuti di anticipo", "quando mancano 20 minuti", "un promemoria all'ora esatta". Da qualche minuto a un giorno.
- **La sera prima** è alle 20:00; "il giorno prima alle 18", "la sera prima alle 9" all'ora detta.
- **Quante volte**: "avvisami due volte", "due avvisi", "tre promemoria"; insieme, "avvisami un giorno prima e un'ora prima".
- **A un'ora o in un giorno**: "riunione domani alle 15, avvisami alle 14", "… ricordamelo stasera". Se prima non c'è un'ora, il momento è quello dell'attività: "chiamare Luca, ricordamelo domani alle 9".
- **Da sola alla fine** la richiesta se ne va e basta: "dentista domani alle 15, ricordamelo" avvisa come sempre.
- **Nessun avviso** (P-015, passo 15.4): "palestra ogni giovedì alle 18 senza avviso", "… niente promemoria", "… non avvisarmi", "… non serve ricordarmelo", in qualunque punto della frase. Vale anche senza un'ora, che si può scegliere dopo.
- **Togliere l'avviso a un'attività che c'è già**, nella chat o a Siri: "togli l'avviso al dentista", "non avvisarmi per la palestra", "smetti di avvisarmi per il corso" (`alertIntent()`).
- **Serve un'ora**: se la frase dice solo il giorno, "il giorno prima" e "la sera prima" mettono l'attività alle 9:00; con "un'ora prima" la riga dice «per l'avviso scegli l'ora».
- **"La riunione delle 15"** dà l'ora solo se la frase chiede un avviso.

**Lista** (P-013, passo 13.3; vedi [liste.md](liste.md), «Le liste nelle frasi»)
- "Comprare il latte nella lista Spesa", "… alla lista della spesa", "… sulla lista casa", "… in lista lavoro", in qualunque punto della frase; "lista lavoro chiamare Rossi"; "#lavoro", "# lavoro" e "hashtag lavoro", com'è scritto da una dettatura.
- **Solo i nomi delle liste che ci sono**, senza badare a maiuscole, accenti e segni; un'emoji in fondo al nome si può lasciare fuori. Se vanno bene due nomi vale il più lungo: "nella lista casa al mare" è «Casa al mare», non «Casa».
- **Se ne dice due**, vale la prima e l'altra resta nel titolo.
- Con una lista se ne va anche l'inizio che si dice a un assistente: "aggiungi il latte alla lista della spesa" → "Latte". "Metti in ordine il garage nella lista casa" resta «Metti in ordine il garage».
- **Quando la lista è la cosa da fare** le parole restano: "fare la lista della spesa", "stampa lista lavoro". Un infinito davanti a «lista» lo dice; una parola che gli somiglia no: "birre lista spesa", "crema solare lista spesa" (`isVerb()`). "Lista della spesa", e basta, è un'attività con quel titolo, nella lista «Spesa».

**Energia**: "energia bassa/media/alta"; "facile", "leggera" e "veloce" → bassa; "impegnativa", "difficile", "pesante" e "concentrazione" → alta.

**Titolo**: quello che resta.
- Se ne va l'inizio che si dice a un assistente: "ricordami di", "ricordati di", "non dimenticare di", "devo comprare…", "crea un promemoria per", "aggiungi un'attività:", "per favore", "Aura,"; con un giorno o un'ora anche "ho il…", "c'è l'…" ("domani ho il dentista" → "Dentista"). "Ricorda a Marco il libro" e "devo un caffè a Luca" restano com'è.
- Se ne vanno le preposizioni, le virgole e le parentesi rimaste sole.

**Resta nel titolo, intero**
- Una lista che non c'è: "comprare il pane nella lista vacanze".
- Quello che Aura non sa ancora tenere: "ogni 2 ore", "ogni primo lunedì del mese", "ogni 2 giorni e mezzo", "due volte a settimana", "in trasferta per due settimane", "fino alle 18", "mezz'ora prima di cena".
- Un avviso che Aura non sa dare: "avvisami due giorni prima", "ricordamelo una settimana prima", "avvisami 5 minuti dopo". E quando l'avviso è la cosa da fare: "mandare un avviso ai condomini", "dire a Marco di avvisarmi", "avvisare la scuola il giorno prima".
- Quando manca un altro avviso, non quello di Aura: "raccomandata senza avviso di ricevimento", "telefonare se non arriva nessun avviso". E "studiare senza notifiche", che può voler dire quelle del telefono: un avviso di troppo dà meno fastidio di uno che non arriva.
- Quello che tiene solo in parte, e allora il titolo dice tutto: "ferie da lunedì a venerdì" e "dal 15 al 20 gennaio" (il primo giorno), "tutto il weekend al mare" (sabato), "pastiglia alle 8 e alle 20" (le 8), "dalle 8 alle 20 mercatino" (le 8).
- Un'ora che fa parte del nome: "prendere il treno delle 8:30", "chiamare Anna prima delle 10".
- Una scadenza di cui si parla soltanto: "controllare quando scade la tessera", "la bolletta scaduta", "cambiare la data di scadenza".
- I numeri che non sono un'ora né un giorno: "le 10 regole", "comprare 1/2 chilo di pane", "torta per 10-12 persone", "leggere 2 capitoli".

## Esempi
Sono anche test, con adesso = giovedì 29/10/2026 alle 9:00. Tutte le frasi provate, più di 600, sono in `tests/nlp-frasi.test.js`.

| Testo | Titolo | Durata | Energia | Giorno | Ora |
|---|---|---|---|---|---|
| "domani chiamare il dentista 10 min" | Chiamare il dentista | 10 | — | 30/10 | — |
| "palestra 1h energia alta venerdì" | Palestra | 60 | alta | 30/10 | — |
| "rispondere alle email mezz'ora facile" | Rispondere alle email | 30 | bassa | — | — |
| "domani alle 10 dentista" | Dentista | — | — | 30/10 | 10:00 |
| "alle 3 dentista" | Dentista | — | — | 29/10 | 15:00 |
| "colazione alle 8:30" | Colazione | — | — | 30/10 (oggi è già passata) | 08:30 |
| "dopodomani alle 8 e mezza treno" | Treno | — | — | 31/10 | 08:30 |
| "tra un'ora chiamare Luca" | Chiamare Luca | — | — | 29/10 | 10:00 |
| "riunione dalle 15 alle 16:30" | Riunione | 90 | — | 29/10 | 15:00 |
| "domani mattina chiamare il medico" | Chiamare il medico | — | — | 30/10 | 09:00 |
| "venerdì sera alle 9 pizza" | Pizza | — | — | 30/10 | 21:00 |
| "ricordami di pagare l'affitto a fine mese" | Pagare l'affitto | — | — | 31/10 | — |
| "palestra ogni lunedì e giovedì alle 18" | Palestra | — | — | 29/10 (giovedì; si ripete il lunedì e il giovedì) | 18:00 |
| "ogni mattina alle 7 meditare" | Meditare | — | — | 30/10 (le 7 sono passate; ogni giorno) | 07:00 |
| "il 15 di ogni mese affitto" | Affitto | — | — | 15/11 (ogni mese il 15) | — |
| "ogni due settimane il lunedì alle 21 calcetto" | Calcetto | — | — | 02/11 (ogni 2 settimane, il lunedì) | 21:00 |
| "ogni anno il 12 marzo compleanno di Luca" | Compleanno di Luca | — | — | 12/03/2027 (ogni anno) | — |
| "dentista domani alle 15, avvisami un'ora prima" | Dentista | — | — | 30/10 | 15:00 (avviso un'ora prima) |
| "volo sabato alle 9, ricordamelo la sera prima" | Volo | — | — | 31/10 | 09:00 (avviso 13 ore prima, alle 20:00) |
| "yoga domani alle 18 senza avviso" | Yoga | — | — | 30/10 | 18:00 (nessun avviso) |
| "bolletta entro venerdì" | Bolletta | — | — | — (scade il 30/10) | — |
| "domani finire la relazione entro lunedì" | Finire la relazione | — | — | 30/10 (scade il 02/11) | — |
| "relazione entro lunedì alle 12" | Relazione | — | — | 02/11 (scade quel giorno) | 12:00 |
| "bollo scade il 30 settembre" | Bollo | — | — | — (scade il 30/09/2027) | — |
| "entro le 18 spedire il pacco" | Spedire il pacco | — | — | 29/10 | 18:00 |
| "comprare il pane" | Comprare il pane | — | — | — | — |

Con le liste «Casa», «Lavoro», «Studio» e «Spesa»:

| Testo | Titolo | Lista | Giorno | Ora |
|---|---|---|---|---|
| "comprare il latte nella lista spesa" | Comprare il latte | Spesa | — | — |
| "aggiungi alla lista della spesa il latte" | Latte | Spesa | — | — |
| "lista lavoro chiamare Rossi" | Chiamare Rossi | Lavoro | — | — |
| "chiamare Rossi #lavoro domani alle 10" | Chiamare Rossi | Lavoro | 30/10 | 10:00 |
| "fare la lista della spesa" | Fare la lista della spesa | — | — | — |
| "comprare il pane nella lista vacanze" | Comprare il pane nella lista vacanze | — | — | — |

**Test**
- `tests/nlp-frasi.test.js`: una tabella per argomento, con una riga per frase; le frasi che non devono cambiare; ogni minuto del giorno in cifre e in lettere; ogni giorno dei dodici mesi dopo, in dieci forme; giorno, ora e titolo in ogni ordine; maiuscole, apostrofi tipografici, spazi e punto finale; le frasi dette di notte, di sabato, a fine anno e al cambio dell'ora; le liste, dette in ogni modo e in ogni punto, con nomi di ogni tipo, le domande su una lista e gli spostamenti.
- `tests/nlp-scadenze.test.js`: le frasi che dicono entro quando, quelle con due giorni o con un'ora, e quelle che parlano di una scadenza senza darla.
- `tests/nlp.test.js`: i casi di prima, le date impossibili come il 31/02, il testo vuoto, gli accenti nel titolo.

**Limiti noti**
- "Pastiglia un'ora dopo i pasti" legge una durata di un'ora; "via Roma 15/3" il 15 marzo; "Gio compleanno", con «Gio» come prima parola, giovedì.
- "Domani il treno delle 8", senza i minuti, tiene le 8 solo nel titolo.
- "Andare a dormire alle 11" sono le 11 di mattina: la sera bisogna dirla.
- "Relazione entro venerdì, la comincio lunedì" prende la scadenza e lascia il resto nel titolo; "l'offerta scade alle 18", senza un giorno, è di oggi alle 18, e "scade" resta nel titolo.
- "Il venerdì santo" e i giorni di Carnevale non sono tra le feste.
- "Avvisami un'ora prima del dentista", scritto nel foglio «Nuova attività», resta nel titolo: lì si aggiunge un'attività. Detto ad Aura cambia quella che c'è già ([assistente.md](assistente.md), «Avvisi»).
- Una lista non si crea con la voce, e nel foglio una lista pronta che non è ancora nata non si può dire: prima va scelta o creata a mano.

**«Organizza la giornata» detto ad Aura** (P-008, passo 8.2; vedi [organizza-giornata.md](organizza-giornata.md)): `Aura.nlp.organizeIntent(testo, adesso)` restituisce `{ date }` oppure `null`.
- Il comando all'inizio della frase, al più dopo «Aura», «per favore», «puoi», «potresti», «riesci a», «vuoi» e «mi»: «organizza», «organizzami», «organizzare», «riorganizza», «pianifica», «sistema», «metti in fila», «metti in ordine», nelle forme che si dicono a qualcuno («organizzi», «organizziamo»…).
- Il giorno come per le attività, prima o dopo il comando; senza giorno, oggi.
- Oltre al comando e al giorno possono restare solo parole come «la mia giornata», «le cose da fare», «i miei impegni», «il resto», «per favore», «grazie». Con altro («organizza la festa di Marco», «organizza oggi alle 10 la riunione», «organizza oggi e domani») è `null`: è un'attività, o una domanda per l'assistente.
- Maiuscole, accenti, punteggiatura e spazi in più non contano. Una frase più lunga di 120 caratteri è `null`.

| Testo | Giorno |
|---|---|
| "organizza la giornata" | 2026-10-29 (oggi) |
| "organizzami domani" | 2026-10-30 |
| "Aura, puoi organizzare la giornata di domani per favore?" | 2026-10-30 |
| "metti in ordine le attività di lunedì" | 2026-11-02 |
| "organizza giovedì" | 2026-11-05 (oggi è giovedì: il prossimo) |
| "organizza la festa di Marco" | `null` |

**Idea per dopo**: dettatura dentro l'app con la Web Speech API (`webkitSpeechRecognition`, `lang = 'it-IT'`), dove disponibile. Su iPhone è più affidabile la dettatura del Comando Rapido (vedi [promemoria-e-siri.md](promemoria-e-siri.md)).
