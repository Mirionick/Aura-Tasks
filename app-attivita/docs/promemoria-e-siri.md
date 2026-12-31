# Server di Aura: promemoria push e casella di Siri (realizzata, gratuita)

Tutto è **facoltativo**. Finché l'utente non tocca "Attiva i promemoria" o "Crea il codice per Siri" (campanella → foglio "Promemoria e Siri"; oppure le righe «Promemoria» e «Comando Rapido di Siri» delle Impostazioni, vedi [impostazioni.md](impostazioni.md)), l'app non fa nessuna richiesta di rete.

**Dove e come**
- Codice in `server/`:
  - Cloudflare Worker `aura`;
  - database **D1** `aura`, scelto al posto di KV perché KV gratuito ha 1.000 scritture e 1.000 elenchi al giorno e non è subito coerente;
  - **Cron** ogni minuto.
- Guida, comandi e API in `server/README.md`.
- Indirizzo del server: costante `SERVER_URL` in `js/remote.js`.
- Pubblicazione: `npm run accendi` in `server/`, o un doppio clic su `Accendi Aura.cmd`. Il push su GitHub aggiorna solo l'app.
- **Nessuna dipendenza**: cifratura Web Push (RFC 8291, aes128gcm) e firma VAPID (RFC 8292, ES256) sono scritte con WebCrypto in `server/src/webpush.js`.
- **Segreti**:
  - `VAPID_PUBLIC_KEY` e `VAPID_PRIVATE_KEY` stanno solo nei secrets di Cloudflare. `npm run vapid` li crea e li passa a Wrangler da stdin, senza mostrarli né scriverli su disco;
  - nel repository pubblico ci sono solo impostazioni pubbliche (`wrangler.toml`: origini ammesse, `VAPID_SUBJECT`, id del database);
  - le prove locali usano `.dev.vars`, che Git ignora.

**Codice del dispositivo**
- 24 byte casuali (`crypto.getRandomValues`), cioè 32 caratteri base64url, generati dall'app e salvati in `aura-tasks:remote`.
- Viaggia in `Authorization: Bearer <codice>`; il server ne conserva solo l'impronta SHA-256. Senza un codice registrato risponde 401.
- "Scollega questo dispositivo" cancella sul server casella, sottoscrizione e promemoria. Il dispositivo diventa un **segno anonimo** (vedi "Tetto di nuove registrazioni") e il codice smette subito di valere. L'avviso offre "Annulla", che registra di nuovo lo stesso codice. Si trova nel foglio "Promemoria e Siri", nel foglio «Assistente» e in fondo alle Impostazioni: da tutti e tre, se riesce, si chiudono tutti i fogli aperti, perché l'avviso sta sotto i fogli.
- Se il server non conosce più il codice (401), l'app lo registra di nuovo da sola. Così il Comando Rapido continua a funzionare.

**Casella di Siri**
- Il Comando Rapido manda `POST /api/inbox` con la frase. Il server risponde in testo semplice ("Aggiunto ad Aura: …" oppure l'errore), che il comando mostra in una notifica.
- Nella stessa casella scrive anche il **connettore per Claude** ([connettore-claude.md](connettore-claude.md)), con id `claude:…`. `GET /api/inbox` dice da dove viene ogni frase (`source`: `"siri"` o `"claude"`); il tetto di 30 frasi in attesa le conta insieme, e ogni scrittura lo ricontrolla nella stessa istruzione che scrive. L'app tiene l'origine nella coda locale (`source`, anche dall'id `claude:` se il server non la manda) e la mostra: «Da Claude» invece di «Da Siri».
- L'app controlla la casella all'avvio, al ritorno nell'app (al massimo ogni 15 secondi) e quando torna internet:
  - le frasi vanno prima nella coda locale (`inbox`);
  - poi l'app le conferma al server, che le cancella;
  - così nessuna frase si perde.
- **Quelle sulle cose da spuntare si fanno subito** (P-016, passo 16.3; [a-parole.md](a-parole.md)): «latte, pane e uova nella spesa», «ho preso il latte». Tutte insieme, anche senza internet e con l'assistente spento, e lo dice un avviso con «Annulla»: «Da Siri: in «Spesa» ho messo Latte, Pane e Uova». Nel foglio "Promemoria e Siri" una riga lo spiega, a chi ha una spesa o una valigia da spuntare.
- **Le domande sull'app** (P-017, passo 17.2; [guida.md](guida.md), «Chiederlo»): «come faccio a rimandare un'attività?», «che cosa sai fare?». Risponde la guida, anche senza internet e con l'assistente spento. Vengono dopo tutte le altre, una alla volta: la guida si apre con la domanda nel campo, «Da Siri» e «Aggiungila alle attività», per chi non stava chiedendo niente. La frase esce dalla coda quando la guida si chiude. Una frase di Claude, o con un link, non è mai una domanda sull'app. Nel foglio "Promemoria e Siri" una riga lo spiega.
- **Quelle della vacanza** (P-018, passo 18.4; [vacanza.md](vacanza.md), «Dirlo a parole»): «sono in vacanza fino al 6 gennaio», «sono tornato». Anche senza internet e con l'assistente spento, e al server non torna niente. Si apre il foglio «In vacanza» con i giorni già scelti, contati da quando la frase è stata detta, «Da Siri» e «Aggiungila alle attività», per chi voleva un'attività; «sono tornato» finisce la vacanza, e lo dice l'avviso con «Annulla». Come le altre, una alla volta e prima delle domande sull'app. Una frase di Claude, o con un link, resta un'attività: sotto la frase c'è «Segna la vacanza».
- Le altre si aprono una alla volta in "Nuova attività" con `openAddSheet(frase, "Da Siri · 1 di 2")`, oppure "Da Claude · 1 di 2" (`inboxLabel()` di `js/remote.js`).
  - **Una frase si conta da quando è stata detta** (P-011, passo 11.1): «domani», detto ieri sera e aperto stamattina, è oggi, e «tra un'ora» parte da allora (`saidAt()` di `js/remote.js`, dalla data che dà il server). Se la frase è di un altro giorno, l'intestazione lo dice: «Da Siri, ieri alle 22:15 · 1 di 2». Una ripetizione comincia comunque da oggi. Con l'assistente acceso era già così.
  - "Aggiungi" o "Annulla" la segnano come vista (`done`) e passano alla successiva. L'aggancio è `onSheetClosed()`, chiamato da `closeSheet()` e dall'evento `close`.
  - Se un foglio è già aperto, si aspetta che si chiuda.
  - Le frasi in coda si mostrano anche all'avvio offline.
- **Con l'assistente acceso** (passo 1 di [assistente.md](assistente.md)) le frasi passano prima da lui, con i suoi permessi: `showNextInboxItem()` le dà a `handleSiri()` di `js/ui-assistant.js`, anche quelle di Claude, con la loro origine. Quelle che lui non gestisce (IA che non risponde, frase non capita, aggiunta che aspetta un tocco) si aprono in "Nuova attività" come qui sopra, e non si riprovano con l'IA.
- **Una frase con un link** (P-010, passo 10.4) si apre sempre in "Nuova attività", anche con l'assistente acceso, come quelle con «ogni …»: il link va nella nota, e l'indirizzo non va all'IA (`Aura.phrase.hasLink()`; vedi [condividi.md](condividi.md)).
- **Una frase con un avviso** (P-011, passo 11.3): «dentista domani alle 15, avvisami un'ora prima» si apre in "Nuova attività", con l'avviso già scelto; «avvisami un'ora prima del dentista», se l'attività c'è già e l'assistente è acceso, cambia il suo avviso con i permessi di sempre, senza passare dall'IA ([assistente.md](assistente.md), «Avvisi»).
- **Una frase con una lista** (P-013, passo 13.3): «chiamare Rossi domani nella lista lavoro» si apre in "Nuova attività" con la lista già scelta; con l'assistente acceso l'attività ci va da sola, e «che cosa ho nella lista lavoro?» ha la sua risposta, senza passare dall'IA ([assistente.md](assistente.md), «Liste»). Dalla casella la frase passa com'è stata detta, con il nome della lista.
- "Scollega questo dispositivo" spegne anche l'assistente e ne cancella la memoria breve; "Annulla" lo riaccende com'era.
- Le guide ai Comandi Rapidi stanno nel foglio, con i pulsanti "Copia", e in `server/README.md`: la prima fa quello di «Ehi Siri, Aura»; la seconda, dal passo 10.4 di P-010, una sua copia che compare in «Condividi» delle altre app e manda alla stessa casella un link o un testo ([condividi.md](condividi.md)). Il link `?add=` resta valido come alternativa senza server.
- Il testo sulla privacy accanto alle guide (`data-privacy="siri"`) dice dove passa quello che si detta e quello che si condivide: la CI controlla che continui a farlo (`check_privacy_shared()`). Dal passo 20.1 di P-020 sta sotto una riga che si apre, come quello dei promemoria, e quello che si può dire a Siri è un elenco sotto «Che cosa ci puoi fare» ([impostazioni.md](impostazioni.md)).

**Promemoria**
- `Aura.reminders.planReminders(tasks, { lead, now, focus, end })` produce l'elenco per il server (`list`) e il numero degli avvisi rimasti fuori per i limiti (`cut`); `buildReminders()` dà solo l'elenco:
  - include le attività non completate, con giorno e ora, che hanno ancora un avviso da mandare; non quelle senza avviso («Nessuno», qui sotto);
  - `at` = ora dell'attività in ora locale (giusta anche nei giorni del cambio d'ora);
  - `fireAt = at − anticipo`;
  - al massimo 100 attività, le più vicine; gli avvisi in più e quello alla fine sono sotto;
  - `id` = `reminderId(id dell'attività)`: di solito l'id dell'attività. Diventa `x-` e 16 cifre esadecimali (due FNV-1a a 32 bit dell'id, sempre le stesse) quando il server non lo accetterebbe (`ITEM_ID`: con un id sbagliato rifiuta tutto l'elenco), quando comincia con `focus-` (della fine del focus), con `giorno-` (del buongiorno) o con `x-` (delle impronte), o quando contiene `--` (degli avvisi in più). Succede solo con un backup scritto a mano: gli id fatti da Aura non sono mai così.
- **Fine del focus** (fase 2b di [tre-modalita.md](tre-modalita.md)): con un focus in corso, `buildReminders(tasks, { lead, now, focus })` aggiunge un elemento per la fine (`focusReminder`): id `focus-<id dell'attività>`, `at` e `fireAt` uguali all'ora in cui finisce il tempo, titolo «Tempo finito: …». In una pausa di cui si è scelta la durata (P-013, passo 13.4; [pausa.md](pausa.md)) lo stesso elemento dice la sua fine, con il titolo «Pausa finita: …». Niente in una pausa senza durata, a tempo finito, per un'attività completata o con un id che il server non accetterebbe. Sta oltre i 199 avvisi delle attività: il server ne accetta 200. Il server non lo distingue dagli altri.
- **Anticipo**: uno per tutte le attività, nel foglio «Promemoria e Siri» (`LEADS`: 0, 5, 10, 15, 30, 60; predefinito 10); ogni attività può averne uno suo.
- **La riga «Avviso»** (P-012, passo 12.3; [foglio-attivita.md](foglio-attivita.md)): nel foglio dell'attività, solo con l'ora, dice gli avvisi che arriveranno («10 minuti prima e all'ora», «Subito e un'ora prima», «Già passato»), «Nessuno» o «Promemoria spenti». Un tocco la apre: dentro ci sono le due scelte qui sotto.
- **Quanto prima, attività per attività** (P-011, passo 11.3): nella riga «Avviso», «Quanto prima avvisarti»: «Come sempre» (l'anticipo di tutte), «Nessuno», all'ora, 10 e 30 minuti, 1 e 2 ore, 1 giorno prima. Se una frase dice un altro anticipo («la sera prima»), c'è una chip in più con quello: «13 ore prima».
  - La scelta sta nel campo `lead` dell'attività, in minuti, da 0 a 1440 (`Aura.tasks.leadOf()`): più di un giorno il server non lo accetta. Senza il campo, o vuoto, è «Come sempre». Come `alerts` passa alle volte successive e viaggia nei backup e nella sincronizzazione.
  - **Più avvisi, oltre un'ora prima**: a distanze uguali quello in mezzo cadrebbe di notte. Il secondo è un'ora prima, il terzo all'ora.
  - **La riga sotto dice anche il momento**: «Ti avviso un giorno prima (domani alle 10:00).» (`alertsHint()`).
  - **Se quel momento è già passato quando l'attività nasce** («domani alle 9», aggiunta alle 15 con «1 giorno»), valgono gli avvisi ancora possibili: «Un giorno prima è già passato: ti avviso un'ora prima.» Lo decide `createdAt`. Se invece si sposta l'attività, o si cambia l'anticipo, a ridosso dell'ora, l'avviso arriva subito, come sempre.
  - **Un giorno prima è alla stessa ora** del giorno prima, anche quando in mezzo cambia l'ora legale; mai però più di 24 ore prima, quindi la notte in cui l'orologio torna indietro l'avviso arriva un'ora più tardi (`noticeMoment()`).
- **Senza avviso** (P-015, passo 15.4): con «Nessuno» quell'attività non avvisa, né prima né all'ora né alla fine, e le altre sì. Resta nell'Agenda alla sua ora, conta nel numero sull'icona e nel buongiorno; un focus su di lei avvisa alla fine del tempo, come sempre.
  - **Si dice anche**, scrivendo o a Siri: «palestra ogni giovedì alle 18 senza avviso», «… non avvisarmi». E per una che c'è già, nella chat o a Siri: «togli l'avviso al dentista» ([linguaggio-naturale.md](linguaggio-naturale.md), «Avviso»).
  - **Vale per le volte dopo** di una che si ripete, e per «Fai di nuovo».
  - **«Quante volte avvisarti» resta al suo posto**, senza una scelta: niente si sposta sotto il dito. Toccando «2 volte» un avviso lo si vuole, e torna «Come sempre»; tornando a un anticipo, le volte sono quelle di prima.
  - **Con i promemoria spenti** la riga dice «Nessuno» lo stesso, e dopo averla aggiunta Aura non chiede «Vuoi un avviso?».
  - Nei dati è `lead: -1` (`Aura.tasks.NO_ALERT`), senza `alerts`; `alertPlan()` allora è vuoto. Una versione dell'app di prima non lo conosce: lo legge come «Come sempre», e avvisa.
- **Quante volte avvisare** (P-002, passo 4): nella riga «Avviso», «Quante volte avvisarti»: 1, 2 o 3 volte. La riga sotto dice quando, con l'anticipo di adesso: «Ti avviso 10 minuti prima, 5 minuti prima e all'ora.» (`planLabel(alertPlan(…))`); a promemoria spenti dice come accenderli.
  - La scelta sta nel campo `alerts` dell'attività, 2 o 3, solo con l'ora; senza il campo vale 1 (vedi la guida tecnica, «Modello dei dati»). Passa alle volte successive di un'attività che si ripete e viaggia nei backup.
  - Gli avvisi vanno dall'anticipo all'inizio, a distanze uguali arrotondate al minuto, l'ultimo all'inizio (`alertPlan()`): con 10 minuti e 3 volte a 10, 5 e 0 minuti; con 5 minuti a 5, 3 e 0; con 15 a 15, 8 e 0; con un'ora a 60, 30 e 0. Con 2 volte, all'anticipo e all'inizio.
  - Con «All'ora» (anticipo 0) il primo è all'inizio e gli altri 5 e 10 minuti dopo, solo se cadono prima della fine del tempo previsto, o proprio alla fine se l'avviso alla fine è spento. Il service worker cambia la loro riga in «In programma dalle 18:00».
- **Avviso alla fine** (P-002, passo 4): l'interruttore «Avvisami anche alla fine» nel foglio «Promemoria e Siri», spento all'inizio, aggiunge per ogni attività con promemoria un avviso quando finisce il tempo previsto (ora + durata). In `aura-tasks:remote` è `reminders.end: true`, presente solo se acceso.
  - `at` e `fireAt` sono l'istante di fine, così il server lo manda fino a 15 minuti dopo la fine e non dopo l'inizio. `time` è l'ora di fine, calcolata dall'istante in ora locale e non sommando minuti alla stringa: il server scrive «Adesso, alle 10:30». Il titolo è «Tempo finito: …», al massimo 120 caratteri.
  - Non c'è per l'attività in focus, che ha già la fine del focus.
- **Id degli avvisi** (`noticeId()`): il primo avviso ha l'id di sempre (`reminderId()`), così il server continua la voce che ha già. Gli altri hanno lo stesso id, `--` e il nome: `--2` e `--3` (prima o all'inizio), `--dopo5` e `--dopo10` (dopo l'inizio), `--fine`. Un avviso di più di un'ora prima porta nel nome il giorno dell'attività, `--g20261230` (o `--2g20261230`): serve al service worker per scrivere «Domani alle 10:00», e se l'attività cambia giorno è un avviso nuovo. Se così passerebbe i 64 caratteri, al posto dell'id c'è la sua impronta `x-…`. Ogni id resta in `[A-Za-z0-9_-]{1,64}`, è diverso da quelli delle altre attività e non comincia mai con `focus-`. Due avvisi della stessa attività non cadono mai nello stesso minuto: lo prova un test su tutte le combinazioni di anticipo, volte, durata e avviso alla fine.
- **Avvisi già passati**: nell'elenco restano solo gli avvisi con `at` ancora da venire. Se più avvisi di un'attività hanno già passato il loro `fireAt` (un'attività aggiunta o spostata a ridosso dell'ora), resta solo il più recente, che il server manda al primo giro: niente raffica, e niente doppioni, perché quelli già mandati restano segnati.
- **Limiti** (condizione 4 della revisione di ChatGPT): il server tiene al massimo 200 voci per dispositivo e corpi fino a 64 KB, e con una voce in più rifiuta tutto l'elenco. L'app manda al massimo 199 avvisi, i più vicini (`MAX_NOTICES`), più la fine del focus; con il buongiorno acceso, fino a 15 di quei posti sono suoi, e li lasciano gli avvisi più lontani; se l'elenco passa comunque i 64 KB (titoli lunghi con caratteri di più byte), toglie i più lontani (`MAX_BODY`). Non manda un avviso a più di 395 giorni da adesso (`MAX_AHEAD`), perché il server ne accetta 400 e per uno più lontano rifiuterebbe tutto l'elenco, né un'attività con un titolo che per il server sarebbe vuoto. Che l'elenco dell'app passi sempre lo prova `server/test/reminders-app.test.mjs`, con il server vero. Nessun avviso si perde in silenzio: il foglio «Promemoria e Siri» dice «Per ora il server tiene solo gli avvisi più vicini: altri N li riceve quando riapri Aura.», e a ogni invio l'elenco si rifà con gli avvisi più vicini di quel momento.
- **«Vuoi un avviso?»** (P-002, passo 4): dopo aver aggiunto dal foglio un'attività con giorno e ora ancora da venire, se i promemoria sono spenti e si possono accendere qui (server raggiungibile, notifiche supportate e non bloccate), l'avviso in basso diventa «Attività aggiunta. Vuoi un avviso 10 minuti prima?», con l'anticipo scelto, e «Attiva», per 7 secondi (`Aura.reminders.shouldOffer()` e `offerQuestion()`).
  - Al massimo una volta al giorno (`reminders.asked`, il giorno dell'ultima domanda) e mai dopo un «Disattiva» (`reminders.stopped`). Se però l'attività ha un anticipo suo, scelto o detto nella frase, l'avviso è stato appena chiesto: la domanda arriva sempre, con quell'anticipo («Vuoi un avviso un'ora prima?»), altrimenti non suonerebbe niente senza dirlo. Vale come «Disattiva» anche «Scollega questo dispositivo» con i promemoria accesi; il suo «Annulla» rimette tutto com'era.
  - Non dopo la prima attività in assoluto, che ha il suo suggerimento («toccala per modificarla»), né dopo una modifica, che ha «Annulla». Se l'attività finisce dove non si vede, la domanda prende il posto di «Mostra»: «Attività aggiunta in Agenda · Domani. Vuoi un avviso 10 minuti prima?».
  - «Attiva» apre il foglio «Promemoria e Siri» e accende i promemoria come «Attiva i promemoria»: il permesso delle notifiche si chiede subito, dentro il tocco, e l'esito si legge nel foglio.
- **Numero sull'icona** (P-002, passo 4, decisione 5): con i promemoria attivi, sull'icona di Aura c'è il numero delle attività di oggi ancora da fare, anche con l'ora già passata; non quelle in ritardo né quelle senza giorno (`Aura.reminders.badgeDays()`). Con i promemoria spenti sparisce.
  - L'app lo rifà a ogni disegno, quando cambiano i promemoria e uscendo dall'app (`syncBadge()` in `app.js`), solo se cambia.
  - Per il service worker salva in Cache Storage (cache `aura-badge`, voce `badge-days.json`) i numeri di oggi e di ogni giorno dopo con delle attività, senza un limite: un avviso può arrivare fra mesi, con Aura chiusa fino ad allora. Quando arriva un avviso, il service worker rimette il numero del giorno di adesso (`refreshBadge()`): dopo mezzanotte, ad app chiusa, il numero di ieri resta fino al primo avviso o alla prima apertura. La cache non comincia con `aura-tasks-`, quindi un aggiornamento dell'app non la cancella.
  - Dove il numero sull'icona non c'è (`navigator.setAppBadge`) non succede niente, e il foglio «Promemoria e Siri» non ne parla. Su iPhone serve il permesso delle notifiche, che i promemoria hanno già.
- **Il buongiorno di Aura** (P-011, passo 11.4): l'interruttore «Buongiorno di Aura» nel foglio «Promemoria e Siri», spento all'inizio. Al mattino, all'ora scelta (all'inizio le 8:00), una notifica con le cose di oggi: anche quelle senza un'ora, che non hanno nessun altro avviso. La logica è in `js/morning.js`; l'ora sta in `reminders.morning` di `aura-tasks:remote`, presente solo se è acceso.
  - **In quali giorni** (`plan()`): solo in quelli con qualcosa da fare, da oggi a 14 giorni dopo. L'elenco si rifà ogni volta che si usa Aura: chi smette di aprirla riceve il buongiorno per altre due settimane al massimo.
  - **Che cosa conta**: le attività di quel giorno e quelle che si ripetono e tornano quel giorno, come in Agenda. Una volta rimasta indietro di un'attività che torna oggi è quella di oggi, non una in ritardo. Le altre in ritardo ci sono solo fino al primo buongiorno che deve ancora arrivare: per i giorni dopo non si sa che cosa sarà stato fatto, e chi non apre Aura non si sente ripetere la stessa cosa ogni mattina.
  - **In vacanza** (P-018, passo 18.3; [vacanza.md](vacanza.md)) quelle che si fermano non ci sono, e non si parla di quelle in ritardo: il buongiorno arriva solo nei giorni con qualcosa di loro, come un volo.
  - **Il testo**: «Oggi hai 2 cose: Riunione alle 15:00 e Spesa.» Fino a tre per nome, prima quelle con l'ora; da quattro «Oggi hai 4 cose: Dentista alle 10:00, Riunione alle 15:00 e altre 2.» Poi «In ritardo: Bolletta.» oppure «Altre 2 sono in ritardo.» Se ci sono solo quelle, «Oggi niente in programma. In ritardo: Bolletta e Revisione auto.» Un titolo oltre 40 caratteri si accorcia tra due parole, con «…».
  - **I titoli non vanno al server.** L'elenco ha una voce per mattina, con id `giorno-20261226`, titolo «Buongiorno» e l'ora (`notices()`): nient'altro. I testi, uno per giorno, l'app li lascia in Cache Storage (cache `aura-badge`, voce `morning.json`; `syncMorning()` in `app.js`, negli stessi momenti del numero sull'icona) e il service worker mette sotto il titolo quello del giorno scritto nel tag (`morningBody()`). Con il buongiorno o i promemoria spenti la voce si cancella.
  - **Una notifica si mostra sempre**, come vuole iOS: se quel giorno non ha un testo (la cosa è stata tolta o completata senza internet, e il server non lo sa) dice «Oggi niente in programma.»; se i testi non ci sono, o la cache non risponde in 2 secondi, «Apri Aura per vedere la tua giornata.»
  - **Con il telefono spento** aspetta fino a quattro ore, mai il giorno dopo; vale dalla prossima pubblicazione del server (`ttlFor()`, qui sotto), prima un'ora. Un buongiorno nuovo toglie quelli dei giorni prima rimasti tra le notifiche.
  - **Il tocco** apre Aura su Focus, dall'inizio (`?open=today`, o il messaggio `open-day` se è già aperta).
  - **La riga sotto l'ora** fa vedere il prossimo: «Arriva nei giorni con qualcosa da fare. Domani ti scriverà: «Oggi hai una cosa: Dentista alle 10:00.»» (`hint()`). Le cose di oggi ancora da fare non ci sono come «in ritardo», perché oggi si possono ancora fare; se domani ci sarebbero solo quelle, «Domani ti ricorderà quello che oggi resta da fare.» Con i promemoria spenti dice che serve accenderli.
  - **La domanda**: con i promemoria attivi, dopo aver aggiunto un'attività e con qualcosa da fare domani, «Vuoi un buongiorno alle 8, con le cose del giorno?», con «Attiva» (`shouldAsk()`). Una volta sola (`reminders.morningAsked`), e mai se l'interruttore è già stato toccato. Dopo «Attiva», «Cambia» apre il foglio su quella riga, per l'ora.
  - «Scollega» toglie i promemoria e lascia la scelta, come per l'anticipo: riaccendendoli il buongiorno c'è ancora.
- **Le scadenze** (P-021, passo 21.1; [scadenze.md](scadenze.md)): l'interruttore «Avvisami delle scadenze» nel foglio «Promemoria e Siri», acceso all'inizio perché riguarda solo le attività che ne hanno una. La logica è in `js/due-notice.js`; `reminders.due` di `aura-tasks:remote` c'è solo da cambiato: un'altra ora, o `false` da spento.
  - **Quando**: il giorno prima all'ora scelta (all'inizio le 18:00), «Scade domani»; l'ultimo giorno alle 9:00, se non è ancora fatta, «Scade oggi». Il secondo non c'è se l'attività ha un'ora quel giorno, perché ha già i suoi avvisi, né se quella mattina arriva il buongiorno, che lo dice lui: «Oggi hai 2 cose: Bolletta (scade oggi) e Spesa.»
  - **Con un'ora sua** («entro venerdì alle 12») il primo avviso la dice: «Scade domani alle 12:00».
  - **Non arriva** a un'attività completata, a una con «Nessuno» tra gli avvisi, né a una aggiunta dopo l'ora dell'avviso.
  - **Le parole le scrive il service worker**, dal giorno nel nome dell'avviso: `--scade20270115` il primo, `--2scade20270115` il secondo, `--scade202701151200` con un'ora. Così restano giuste anche se il telefono era spento e la notifica arriva la mattina dopo. Al server vanno il titolo e l'ora dell'avviso, come per gli altri: non cambia e non va ripubblicato.
  - **La riga sotto l'interruttore** dice il prossimo («Il prossimo arriva domani alle 18:00: «Bolletta».»), e nel foglio dell'attività, sotto la «Scadenza», «Ti avviso giovedì alle 18:00 e il giorno dopo alle 09:00.»
  - **La domanda**: con i promemoria spenti, dopo aver aggiunto un'attività con una scadenza, «Vuoi un avviso il giorno prima che scada?», con le stesse regole di «Vuoi un avviso?».
- **Invio dell'elenco**:
  - l'elenco completo va in `PUT /api/reminders` 2 secondi dopo ogni `commit()`, subito a ogni cambio del focus (inizio, pausa e quanto dura, Riprendi, +5 min, chiusura, tempo o pausa finiti con Aura davanti), all'avvio, al ritorno nell'app e quando torna internet;
  - parte solo se l'impronta (`listKey`) è cambiata, e un invio alla volta;
  - la sottoscrizione si ricontrolla e si rimanda almeno una volta al giorno, e subito se cambia endpoint o chiave del server.
- **Server**:
  - il Cron manda i promemoria con `fire_at ≤ adesso`, al massimo 10 per giro e in parallelo, ciascuno con un timeout;
  - se siamo già dentro l'anticipo, l'avviso parte al primo giro;
  - un promemoria inviato resta **segnato** (`sent_at`) fino all'ora dell'attività, così rimandare l'elenco non lo fa ripartire. Riparte solo se cambia `fire_at`;
  - 404/410 cancellano la sottoscrizione; gli altri errori si ritentano fino a 5 volte;
  - passati 15 minuti dall'ora dell'attività (dal suo `at`), il promemoria si scarta;
  - gli avvisi in più e quello alla fine sono voci come le altre, ognuna con il suo `sent_at`: il server non è cambiato e non va ripubblicato, il database neppure;
  - **con il telefono spento** il servizio push conserva un avviso fino a 15 minuti dopo l'ora dell'attività, ma non oltre un'ora, perché la riga dice quanto manca. Un avviso di più di un'ora prima aspetta invece fino all'attività (`ttlFor()`; P-011, passo 11.3): la sua riga la scrive il telefono quando arriva. Vale dalla prossima pubblicazione del server;
  - **coda del Cron** (condizione 5): 10 avvisi al minuto per tutto il server, in ordine di `fire_at`. I test del server provano 200 avvisi di 5 dispositivi, tutti mandati con al massimo 4 minuti di ritardo, e 160 avvisi alla fine nello stesso minuto, tutti mandati entro i 15 minuti. Oltre 160 avvisi con lo stesso `at`, sommando tutti i dispositivi, gli ultimi si scarterebbero: con gli utenti di oggi non succede.
- **Notifica**:
  - titolo = titolo dell'attività; testo "Tra 10 minuti, alle 10:00";
  - più di un'ora prima il server scrive solo «Alle 10:00», e il service worker, dal giorno nel nome dell'avviso, ne fa «Domani alle 10:00», «Oggi alle 10:00» oppure, da 2 a 6 ore prima in punto, «Tra 2 ore, alle 10:00» (`farBody()` in `sw.js`);
  - toccandola si apre o torna in primo piano Aura con `?task=` e l'id del promemoria, e la card si evidenzia (`showReminder` in `app.js`). L'attività la ritrova `Aura.reminders.taskOfReminder()`: prima quella il cui promemoria ha quell'id; poi, per un avviso in più (`--` e un nome di Aura), quella del suo primo avviso, dall'id del promemoria o dall'impronta; poi, solo se non c'è, quella che ha quell'id, come nelle notifiche di prima della fase 2b. In quest'ordine anche quando un'attività di un backup ha per id l'impronta di un'altra (nota di Codex);
  - avvisi in più: quando ne arriva uno, il service worker toglie le notifiche già arrivate della stessa attività (tag con lo stesso id, o con lo stesso id, `--` e un nome), così resta solo l'ultima. La fine del focus e la notifica di prova non tolgono niente. Dove `getNotifications()` non c'è, restano tutte;
  - buongiorno: il service worker lo riconosce dal tag `aura-giorno-` e la riga la prende dal dispositivo («Il buongiorno di Aura», qui sopra);
  - fine del focus: il service worker la riconosce dal tag `aura-focus-` e cambia la riga in «Tocca per completarla o per aggiungere 5 minuti.»; toccandola Aura si apre senza `?task=`, con il focus. A ogni cambio del focus l'app toglie le notifiche della fine già arrivate.
- **iPhone**:
  - le notifiche funzionano solo con Aura installata sulla schermata Home e aperta dall'icona, con iOS 16.4 o successivo;
  - `Notification.requestPermission()` va chiamata subito al tocco, senza attese di rete prima: chiave VAPID e service worker si preparano all'apertura del foglio;
  - ogni push deve mostrare una notifica, altrimenti iOS toglie la sottoscrizione.
- "Prova una notifica" (`POST /api/push/test`) mostra l'esito del servizio push, con il codice d'errore di Apple o Google se rifiuta.

**Limiti noti**
- L'elenco arriva al server solo quando l'app ha internet: un'attività aggiunta offline non avvisa finché l'app non si riapre online.
- Allo stesso modo, un'attività completata, spostata o cancellata offline può ancora mandare un avviso già programmato, anche uno in più o quello alla fine: la garanzia «non avvisa più» vale da quando il server riceve il nuovo elenco (condizione 6 del passo 4).
- Il codice va copiato dall'app installata, che su iPhone ha un archivio separato da Safari.
- Finché il server non è ripubblicato con il passo 11.3 di P-011, un avviso «un giorno prima» si perde se in quel momento il telefono resta spento, o senza rete, per più di un'ora. Così il buongiorno.
- Il buongiorno dice le cose che Aura conosceva l'ultima volta che è stata aperta su quel dispositivo: una cosa aggiunta o completata su un altro (con l'account) c'è quando Aura si riapre qui.

**Limiti del piano gratuito**: 100.000 richieste al giorno, 10 ms di CPU per richiesta, 50 sottorichieste, D1 con 100.000 scritture al giorno. Il server ha i suoi limiti:
- frase ≤ 500 caratteri;
- ≤ 30 frasi in attesa;
- ≤ 200 promemoria per dispositivo;
- ≤ 1000 dispositivi;
- pulizia oraria di frasi vecchie, segni anonimi di oltre un giorno e dispositivi non visti da 180 giorni.

**Limiti di richieste per indirizzo IP**
Su `workers.dev` le regole WAF non valgono, quindi si usa il binding Rate Limiting dei Workers, che non ha costi aggiuntivi. È configurato in `wrangler.toml`; `period` vale solo 10 o 60 secondi.

| Binding | Limite per IP | Richieste |
|---|---|---|
| `RATE_LIMIT_STRICT` | 10 al minuto | `POST /api/devices`; `POST /api/push/test` con un contatore suo; per il connettore di Claude `POST /api/claude/code`, `POST /oauth/authorize`, `POST /oauth/token` e `POST /oauth/register`, ognuno con il suo |
| `RATE_LIMIT_INBOX` | 20 al minuto | `POST /api/inbox` |
| `RATE_LIMIT_API` | 120 al minuto | tutte le altre `/api/…`; non contano `OPTIONS` e `GET /api/health`. Con un contatore suo, il connettore di Claude (`/mcp`, metadati, pagina in `GET`) |

- **Chiave**: `clientKey()`, cioè `CF-Connecting-IP`, che il client non può falsificare. Per IPv6 vale la rete /64, e `::ffff:a.b.c.d` vale come IPv4.
- **Oltre il limite**: 429 con `Retry-After: 60` e le intestazioni CORS. La casella risponde in testo semplice ("Troppe richieste: riprova tra un minuto."); le altre richieste in JSON ("Troppe richieste da questa rete…").
- **Se manca il binding** (test, prove) **o il servizio non risponde, la richiesta passa**: meglio un limite in meno che un'app bloccata.
- ⚠️ **I conteggi sono approssimati** e separati per ogni sede di Cloudflare: su raffiche brevi passano più richieste del limite. Il binding frena gli abusi prolungati; il freno esatto è il tetto qui sotto.

**Tetto di nuove registrazioni: 20 in 24 ore, in tutto**
Variabile facoltativa: `MAX_NEW_DEVICES_PER_DAY`. `registerDevice` controlla in quest'ordine:
1. **Dispositivo già registrato**: 200, sempre, senza controlli.
2. **Tetto giornaliero**: una query sull'indice `devices_created` (`COUNT` e `MIN(created_at)` delle righe delle ultime 24 ore) legge poche righe. A tetto raggiunto risponde 503 con `Retry-After`: i secondi finché la registrazione più vecchia della finestra compie 24 ore.
3. **Conteggio completo** per il tetto dei 1000 dispositivi: legge tutta la tabella.

Ogni volta che il conteggio completo gira resta una riga con `created_at`, quindi gira **al massimo 20 volte al giorno**:
- in caso di registrazione, è il dispositivo stesso;
- se il server è pieno, è un **segno anonimo**, con id `segno:…` che non può mai coincidere con un'impronta;
- anche "Scollega" trasforma il dispositivo in un segno anonimo: così registrarsi e scollegarsi di continuo non aggira il tetto.

La pulizia oraria toglie i segni più vecchi di 24 ore. Nell'app, `Aura.remote.troubleMessage()` mostra la spiegazione del server: limite per IP, tetto giornaliero, server pieno.

## Prova completa in locale

**Prova completa in locale** (app + server vero), da rifare quando cambiano server, `remote.js`, la casella o la CSP:
1. In `server/`, una volta: `npm run vapid -- --local`.
2. Prima di ogni prova: cancella `server/.wrangler/state` e poi `npm run db:init:local`. Senza un database vuoto, le prove ripetute riempirebbero il tetto di 20 registrazioni al giorno.
3. Avvia `npm run dev` (127.0.0.1:8787, con i limiti per IP simulati da Miniflare) e un finto servizio push su `localhost:9999`.
4. **Server di prova** su `http://localhost:8765`, l'origine ammessa in `.dev.vars`: serve l'app e **inoltra `/api/` e `/__scheduled` a wrangler dev**. Con la CSP l'app parla solo con la sua origine, quindi `aura-tasks:server` = `http://localhost:8765`.
5. Guida Edge headless via DevTools, in tempo reale:
   - `Browser.grantPermissions` per le notifiche;
   - `Page.addScriptToEvaluateOnNewDocument` per un `PushManager` simulato, perché in headless non c'è un servizio push, e per registrare gli eventi `securitypolicyviolation`, che devono essere zero;
   - `ServiceWorker.deliverPushMessage` per provare l'evento `push`, poi `getNotifications()`.
6. Il Cron si fa partire con `GET /__scheduled`.
