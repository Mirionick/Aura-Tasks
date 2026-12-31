# Aura con un volto (realizzata, gratuita; da provare sull'iPhone)

Passo 2 di [P-002](../../docs/proposte/P-002.md): Aura ha un volto accanto alla striscia di Focus, si presenta alla prima apertura con un tour breve e il consenso, e la sera chiede com'è andata. A inizio settimana propone di rivedere quella passata (P-013, passo 13.5), a fine anno di rivedere l'anno (P-018, passo 18.1), e quando le attività in ritardo sono tante di sistemarle insieme (P-014, passo 14.2). La logica sta in `js/avatar.js`, la parte che tocca la pagina in `js/ui-avatar.js`; la striscia e il foglio «Aura» restano di `js/ui-assistant.js` ([assistente.md](assistente.md)).

## Dove
- In cima a Focus c'è una riga alta quanto la striscia (48 px, di più con il testo grande): a sinistra **il volto di Aura**, un pulsante rotondo da 56 px che prende il posto della bussola; a destra **la striscia**, che resta di 48 px e perde solo la bussola. Il volto sporge di 4 px sopra e sotto la riga, che non cresce: l'intestazione e le card non si spostano.
- **Due tocchi diversi** (decisione 3 di P-002), con 8 px tra le due aree, che non si sovrappongono:
  - **il volto** apre il foglio «Aura» con la frase «Cosa devo ricordarti?» e il campo pronto. Se l'assistente non è acceso, al posto della tastiera compare il consenso, come al primo tocco sul campo. Senza il server (file aperto dal computer, server non configurato) il volto apre «Nuova attività»;
  - **tenendo premuto il volto** per circa mezzo secondo (dal passo 3 di P-002) si apre lo stesso foglio e Aura ascolta subito, senza tastiera: al rilascio manda quello che hai detto (vedi [assistente.md](assistente.md), «Scrivere o parlare»). Se il dito si alza appena Aura comincia ad ascoltare, Aura continua ad ascoltare e si invia con un tocco. Solo con l'assistente acceso, il server, internet e un browser che sa registrare; altrimenti tenerlo premuto vale come un tocco. Se il dito si sposta prima del mezzo secondo (si sta scorrendo la pagina), Aura non ascolta. Il volto non apre il menu di iOS (`-webkit-touch-callout: none`) e il clic che segue il rilascio non lo riapre;
  - **il testo** fa ciò che dice: la proposta, come oggi; il tour, mentre Aura si presenta; la domanda della sera, la sera; l'anno che finisce, la settimana scorsa e le attività in ritardo, quando le propone.
- La riga si vede quando oggi si vedeva la striscia (assistente acceso, oppure qualcosa in Focus), e in più mentre Aura si presenta o fa una delle sue proposte. I nomi per i lettori di schermo: «Aura: dimmi cosa devo ricordarti» (senza il server «Aura: aggiungi un'attività»); la striscia tiene il suo testo.

## Il volto
- **Segnaposto**: finché non arrivano le immagini, un cerchio con il gradiente dell'accento (la stessa cornice della bussola) e un viso disegnato in SVG: occhi, guance, sorriso. Gli stati cambiano occhi e bocca: occhi felici mentre saluta, sguardo in alto mentre pensa, bocca che si apre e si chiude mentre parla.
- **Immagini**: i sei render di Blender del Product Owner (riposo, saluto, ascolta, pensa, parla a bocca aperta e chiusa), PNG 1024 con lo sfondo trasparente, convertiti in WebP piccoli (il volto più grande è di 88 px: bastano 176 px, per gli schermi a densità 2). Prenderanno il posto del disegno dentro la stessa cornice, uno per stato; gli originali restano fuori dal repository.
- Il volto c'è in quattro posti, sempre uguale: nella riga di Focus (56 px), nel tour (88 px), nel foglio «Aura», accanto alla frase di Aura (36 px), dove Aura ascolta, pensa e parla davvero, e alla fine di «Rimettiamoci in pari» ([in-pari.md](in-pari.md)) e di «Un giorno per ognuna» ([pianificale.md](pianificale.md)), dove saluta (88 px). Il volto nel foglio «Aura» è un'aggiunta rispetto alla lettera di P-002, che indica solo la riga di Focus.

## Stati e movimento
Aura è **un livello CSS dietro il volto** (un alone ciano e rosa) che si muove solo con `transform` e `opacity`, e solo in quattro momenti. È la **seconda eccezione, a tempo,** al divieto di animazioni infinite (guida tecnica, «Telefono» e «Movimento»): ogni stato ha un numero di ripetizioni finito nel CSS e un timer che lo spegne; poi il volto torna fermo.

| Stato | Quando | Che cosa si muove | Al massimo |
|---|---|---|---|
| saluta | alla prima apertura del giorno, quando si presenta, con la domanda della sera, quando propone l'anno che finisce, la settimana scorsa o le attività in ritardo, all'apertura del tour, su «Sei in pari» | la testa oscilla, occhi felici, l'alone pulsa | 2 gesti (2,4 s) |
| pensa | mentre aspetta il server: la proposta all'apertura (nella riga), una risposta (nel foglio) | l'alone respira, sguardo in alto | 12 s |
| ascolta | nel foglio «Aura», quando cominci a scrivere nel campo o mentre Aura ti ascolta al microfono | l'alone respira piano | 24 s, poi si ferma anche se scrivi ancora; riparte dopo un invio o tornando nel campo |
| parla | quando Aura dice qualcosa: una frase nuova nella striscia o nel foglio, una schermata del tour | la bocca si apre e si chiude, l'alone pulsa | da 4 a 10 sillabe (da 1,2 a 3 s), secondo la frase |

- I tempi vengono dai token `--dur-aura` (un gesto o un respiro, 1200 ms) e `--dur-mouth` (una sillaba, 300 ms); il JavaScript li legge con `Aura.motion.ms()` e i multipli stanno in `AVATAR.beats` (`js/avatar.js`), uguali alle ripetizioni del CSS.
- Precedenze: il saluto non si interrompe; parlare prende il posto di pensare e ascoltare; pensare e ascoltare non interrompono il saluto né il parlare. Finita l'attesa del server, «pensa» si spegne subito.
- **Mai con «Riduci movimento»**: nessuno stato parte, e il volto resta com'è a riposo.
- **Mai dove non si vede**: il volto della riga si muove solo con la scheda Focus aperta, la riga visibile e nessun foglio sopra; quelli dei fogli solo con il loro foglio aperto. Con la pagina nascosta tutto si ferma.

## Prima apertura
La prima volta Aura si presenta e basta (P-012, passo 12.5): l'invito a scegliere la musica arriva dopo il primo focus o la prima attività completata (vedi [musica.md](musica.md)), e la lista vuota dice da dove si comincia, «Apri «Nuova attività» e scrivi come parli: «dentista domani alle 15».».

In quest'ordine, e **niente si apre da solo**:
1. **Aura si presenta** nella riga: il volto saluta e parla, la striscia dice «Ciao, sono Aura!» e «Ti mostro come funziono?». È una frase, non una finestra: chi non la tocca continua a usare l'app.
2. **Il tour**, toccando la striscia: al massimo 4 schermate, solo su ciò che esiste.
3. **Il consenso**, dopo il tour (o dopo «Salta»): solo se c'è il server e l'assistente è spento.

Chi vede la presentazione: tutti, una volta, anche chi ha già dei dati. Conta la prima apertura in cui la riga si vede davvero (scheda Focus, pagina visibile): da lì la presentazione resta finché non la tocchi o fino alla prossima apertura (un nuovo avvio, o un ritorno in Aura dopo 30 minuti). Il tour si rivede quando vuoi da «Impostazioni», riga «Rivedi il tour».

### Tour
Foglio «Ti mostro Aura», con il volto grande in alto. «Salta» sta sempre in alto a destra, «Indietro» e «Avanti» in basso, e «1 di 4» sotto il testo.

| Schermata | Titolo | Testo |
|---|---|---|
| 1 | Focus: quello che c'è da fare oggi | Qui trovi le attività di oggi, in ritardo e senza data. Scorri una card a destra per completarla, a sinistra per rimandarla a domani, fino in fondo per eliminarla: c'è sempre «Annulla». |
| 2 | Agenda: i prossimi giorni | Il calendario della settimana o del mese, il giorno scelto con le attività a orario e gli spazi liberi, e le attività ancora da pianificare. |
| 3 | Motivazione: punti e serie | Ogni attività completata vale punti, e la serie cresce ogni giorno in cui ne completi almeno una. Qui trovi anche le sfide di oggi, i premi e il negozio. |
| 4 | Io, Aura | Toccami e dimmi cosa devo ricordarti: ci penso io. Puoi anche parlarmi: se mi tieni premuta, ti ascolto subito. Tocca la striscia accanto a me per sapere cosa fare adesso. La campanella in alto attiva i promemoria, la rotella apre le Impostazioni: in fondo trovi questo tour e «Che cosa sa fare Aura», con tutto il resto. |

- Senza il server la schermata 4 dice «Toccami per aggiungere un'attività.» al posto della prima frase, e non cita la campanella. «Che cosa sa fare Aura» è la guida alle funzioni (dal passo 17.1 di P-017, [guida.md](guida.md)). La frase «Puoi anche parlarmi…» (dal passo 3 di P-002) c'è solo con il server e dove il browser sa registrare.
- Sull'ultima schermata «Avanti» diventa «Fine» quando non segue il consenso. A ogni schermata il volto parla un attimo e il testo entra di lato (24 px, con `Aura.motion.slideIn`); il fuoco va al titolo della schermata.
- **Consenso** (schermata a parte, senza «1 di 4» e senza «Salta»): «Vuoi che ti aiuti io?», poi la frase del consenso, la stessa del foglio «Aura» e del foglio «Assistente», e i due permessi, con gli stessi valori di partenza (aggiungere da solo acceso, cambiare da solo spento). «Attiva» accende l'assistente come il consenso del foglio «Aura», chiude il tour, mostra «Assistente acceso» e chiede la proposta all'apertura; «Non ora» chiude il tour e non cambia niente.
- Esc, «indietro» e il tocco sullo sfondo chiudono il tour, come per gli altri fogli.

## La sera
- **Quando**: dalle 18 alla mezzanotte, una volta al giorno, solo con l'assistente acceso e con l'interruttore della sera acceso. Mai insieme alla presentazione, che ha la precedenza.
- **Nella riga**: il volto saluta, la striscia dice «Buonasera!» e «Com'è andata oggi?». Il giorno conta come fatto appena la domanda si vede; resta nella striscia finché non la tocchi o fino alla prossima apertura. La domanda compare a una nuova apertura, la prima volta che la riga si ridisegna dopo le 18 o, con Focus aperta e la pagina ferma, entro un minuto dalle 18. Dopo mezzanotte, con l'app rimasta aperta, la domanda di ieri sparisce e torna la proposta.
- **Toccando la striscia** si apre il foglio «Aura» con «Com'è andata oggi?» e tre risposte: «Bene», «Così così», «Faticosa». Sotto, il foglio resta quello di sempre, con la proposta.
- **La risposta di Aura** è fissa, scritta dall'app e mai dal modello, gentile e senza accenni a ciò che non è stato fatto; ce ne sono tre per ogni risposta e il giorno sceglie quale (`eveningReply`). Poi: «Se vuoi, dimmi cosa fare domani.», con il campo pronto. Ciò che scrivi passa dall'assistente come ogni messaggio, con i permessi e «Annulla».
- La risposta non va al server e non si salva: resta solo il giorno della domanda.
- **Si spegne** dalle Impostazioni: «Assistente e permessi» apre il foglio «Assistente», con l'interruttore «La sera, chiedimi com'è andata» (acceso all'inizio).

## «Eri in vacanza?»
Dal passo 18.4 di [P-018](../../docs/proposte/P-018.md). A chi torna dopo almeno tre giorni vuoti, che hanno fermato una serie di almeno tre, la striscia dice «Bello rivederti!» e «Eri in vacanza?»; un tocco apre il foglio [«In vacanza»](vacanza.md) con quei giorni già scelti, e la serie si ritrova.
- **Una volta sola per gli stessi giorni**, e solo nei primi tre giorni dopo il ritorno. Per uno o due giorni vuoti c'è «Ripara la serie» ([punti-e-serie.md](punti-e-serie.md)). Vale anche senza l'assistente.
- **Vengono prima** la presentazione, la domanda della sera e un'attività al suo momento. Se ne va da sola come la settimana scorsa, qui sotto, e appena quei giorni sono segnati.

## L'anno che finisce
Dal passo 18.1 di [P-018](../../docs/proposte/P-018.md). Dal 27 dicembre al 15 gennaio la striscia dice «Il tuo 2026» e «Rivediamolo»; un tocco apre [«Il tuo anno»](anno.md).
- **Una volta sola**, e solo a chi ha abbastanza da rivedere: almeno 30 attività completate in 14 giorni diversi. Vale anche senza l'assistente.
- **Vengono prima** la presentazione, la domanda della sera, «Eri in vacanza?» e un'attività al suo momento. Se ne va da sola come la settimana scorsa, qui sotto.

## La settimana scorsa
Dal passo 13.5 di [P-013](../../docs/proposte/P-013.md). Alla prima apertura della settimana la striscia dice «La settimana scorsa» e «Vuoi rivederla?»; un tocco apre [«Le tue settimane»](settimane.md).
- **Una volta sola per settimana**, di qualunque giorno sia la prima apertura, e solo se nella settimana scorsa c'è qualcosa. Vale anche senza l'assistente.
- **Vengono prima** la presentazione, la domanda della sera, «Eri in vacanza?», l'anno che finisce e un'attività al suo momento: allora la proposta aspetta l'apertura dopo. Se l'attività arriva dopo, la striscia passa a lei.
- **Se ne va da sola** dopo 10 minuti (`AVATAR.offerMinutes`), a mezzanotte, o toccandola. Conta come vista appena si vede: se la riga non si vede mai, torna all'apertura dopo.

## Le attività in ritardo
Dal passo 14.2 di [P-014](../../docs/proposte/P-014.md). Quando in ritardo ci sono almeno tre attività, la striscia dice «8 attività aspettano» e «Le sistemiamo?»; un tocco apre [«Rimettiamoci in pari»](in-pari.md).
- **Al massimo una volta al giorno**, e mai dalle 18 in poi: la sera Aura non parla di quello che è rimasto. Vale anche senza l'assistente.
- **In vacanza mai** (P-018, passo 18.3; [vacanza.md](vacanza.md)): di quelle in ritardo si riparla al ritorno.
- **Vengono prima** la presentazione, un'attività al suo momento, «Eri in vacanza?», l'anno che finisce e la settimana scorsa: allora la proposta aspetta l'apertura dopo.
- **Se ne va da sola** dopo 10 minuti, come la settimana scorsa, a mezzanotte, toccandola, o quando in ritardo ne restano meno di tre. «Sistemale», accanto a «In ritardo», resta.

## Dati
- In `aura-tasks:prefs`, campo `avatar` (`Aura.avatar.sanitize`, nessuna migrazione: un valore che manca vale quello di partenza):
  - `introAt`: quando Aura si è presentata (ms, oppure `null`);
  - `greetOn`: il giorno dell'ultimo saluto (`AAAA-MM-GG`);
  - `eveningOn`: il giorno dell'ultima domanda della sera;
  - `awayOn`: il giorno in cui ha chiesto «Eri in vacanza?» l'ultima volta;
  - `yearOn`: il giorno in cui ha proposto un anno l'ultima volta;
  - `weekOn`: il giorno in cui ha proposto la settimana scorsa l'ultima volta;
  - `lateOn`: il giorno in cui ha proposto le attività in ritardo l'ultima volta;
  - `evening`: l'interruttore della sera (`true` all'inizio).
- Come tutte le preferenze, non vanno nel backup. Al server non va niente di nuovo.

## Accessibilità
- Volto e striscia sono due pulsanti con il loro nome; il disegno del volto è nascosto ai lettori di schermo (`aria-hidden`).
- Il tour è un foglio con il titolo, ogni schermata ha il suo; cambiando schermata il fuoco va al titolo nuovo. «Salta», «Indietro» e «Avanti» si usano anche con la tastiera.
- Il saluto e il parlare non hanno suono: la frase è scritta, e nel foglio «Aura» la legge il lettore di schermo (`role="status"`).

## Prove
- Test della logica e delle preferenze in `tests/avatar.test.js` (quando si presenta, il saluto del giorno, la sera e la sua scadenza a mezzanotte, l'anno che finisce, la settimana scorsa, le attività in ritardo e quando lasciano il posto, il tour, le risposte della sera, le sillabe, le durate e le precedenze degli stati, il campo `avatar` di `aura-tasks:prefs`); i valori di partenza di tutte le preferenze in `tests/core.test.js`.
- Nel browser, come su un iPhone 13 (390×664 e 320 px, temi chiaro e scuro, testo a 28 px): l'intestazione di Focus resta sotto i 220 px con 4 card visibili; le due aree di tocco non si sovrappongono; ogni animazione finisce da sola; con «Riduci movimento» niente si muove; da `file://` nessun messaggio della CSP; i fotogrammi persi prima e dopo.
- Gli esiti delle prove del 7 dicembre 2026 sono in [decisioni.md](../../docs/decisioni.md), sezione 4.
- **Da verificare sull'iPhone**: il volto e il saluto alla prima apertura; il tour fino al consenso; la domanda della sera dopo le 18; che le animazioni si fermino da sole; «Riduci movimento».
