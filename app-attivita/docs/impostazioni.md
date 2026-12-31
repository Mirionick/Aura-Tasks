# Impostazioni (realizzata, gratuita; da provare sull'iPhone)

Passo 1 di [P-002](../../docs/proposte/P-002.md): una rotella nell'intestazione apre «Impostazioni», un indice di tutte le funzioni che si regolano. Il foglio non sostituisce i fogli che ci sono già: dice lo stato di ognuno e lo apre.

## Rotella
- Sta nell'intestazione, in tutte e tre le schede, accanto alla campanella, e prende il posto del pulsante del tema. È un pulsante da 44 × 44 px con l'etichetta «Impostazioni».
- **L'intestazione non cresce**: in Focus, a 390 × 664, è di 188 px prima e dopo (187,8 px misurati), con 4 card intere visibili sopra la barra.
- Restano la campanella (foglio «Promemoria e Siri»), l'ingranaggio nel foglio «Aura» (foglio «Assistente») e «Backup dei dati» in fondo a Motivazione.

## Foglio «Impostazioni»
Un indice a gruppi. Ogni riga ha icona, nome, **stato di adesso** e freccia, e apre il suo foglio **sopra** a questo. Chiudendo quel foglio si torna all'indice, già aggiornato, con il fuoco sulla riga toccata.

| Riga | Che cosa dice | Che cosa apre |
|---|---|---|
| Le tue liste (P-013, passo 13.1), nel primo gruppo | quali ci sono: «Casa e Lavoro», «Casa, Lavoro e altre 2»; senza liste «Per dividere casa, lavoro, studio» | foglio «Le tue liste» ([liste.md](liste.md)) |
| In vacanza (P-018, passo 18.3), sotto «Le tue liste» | «La serie ti aspetta e le ripetizioni si fermano»; con una vacanza segnata i suoi giorni, «Da lun 4 gen a dom 10 gen» o «Fino a mer 6 gen» (verde) | foglio «In vacanza» ([vacanza.md](vacanza.md)) |
| Eliminate di recente (P-019, passo 19.3), sotto «In vacanza»; c'è solo se ce n'è almeno una | quante sono, «3 attività» | foglio «Eliminate di recente» ([eliminate.md](eliminate.md)) |
| Assistente e permessi | «Spento», oppure «Acceso · chiede sempre», «Acceso · aggiunge da solo», «Acceso · cambia da solo», «Acceso · aggiunge e cambia da solo» | foglio «Assistente», dall'inizio; lì c'è anche l'interruttore «La sera, chiedimi com'è andata» (P-002, passo 2; [aura-volto.md](aura-volto.md), «La sera») |
| Cosa ha fatto l'assistente | «Ancora niente», «1 azione negli ultimi 30 giorni», «7 azioni negli ultimi 30 giorni» | foglio «Assistente», dall'elenco |
| Promemoria | «Attivi · 10 minuti prima» (l'anticipo scelto; «Attivi · 10 minuti prima e alla fine» con l'avviso alla fine, P-002 passo 4; «Attivi · 10 minuti prima · buongiorno alle 08:00» con il buongiorno, P-011 passo 11.4), «Spenti», oppure perché non si possono attivare: «Spenti · serve Aura sulla schermata Home», «Non supportati da questo browser», «Spenti · notifiche bloccate» | foglio «Promemoria e Siri», dall'inizio |
| Comando Rapido di Siri | «Codice creato» oppure «Da configurare» | foglio «Promemoria e Siri», dal riquadro del Comando Rapido |
| Claude (P-006, passo 6.2) | «Collegato» oppure «Da collegare»; «Controllo…» mentre chiede lo stato al server, «Stato non disponibile» se non riesce a saperlo | foglio «Claude» ([connettore-claude.md](connettore-claude.md)) |
| Tema | il tema scelto e che cosa fa: «Automatico: segue le impostazioni del telefono», «Chiaro: luminoso, ideale di giorno», «Scuro: riposante per gli occhi, perfetto la sera» | nessun foglio: le tre scelte sono nella riga |
| Musica (P-004, passo 4.2) | il servizio scelto e dove si aprono le playlist: «Spotify: le playlist si aprono nell'app Spotify», «Nessuno: niente musica in Focus», all'inizio «Da scegliere: le playlist si aprono nell'app del servizio» | nessun foglio: le quattro scelte (Spotify, Apple Music, Amazon Music, Nessuno) sono nella riga |
| Account (P-002, passi 5a e 5b), primo del gruppo dei dati | «Facoltativo · i dati su tutti i tuoi dispositivi», oppure «Accesso fatto con Google» (verde) | foglio «Account» ([accesso-google.md](accesso-google.md), [sincronizzazione.md](sincronizzazione.md)) |
| Backup dei dati | quante attività e quanti punti ci sono, e quante liste, cose da spuntare, premi e acquisti del negozio se ce ne sono: «12 attività · 340 punti · 2 liste · 14 cose da spuntare · 3 premi · 2 acquisti» | foglio «Backup dei dati» |
| Privacy | in breve, che cosa va al server: «I dati restano solo su questo dispositivo», «Al server: solo promemoria e frasi di Siri», «Al server: promemoria, Siri e messaggi all'assistente»; con Claude collegato «Al server: solo promemoria e frasi di Siri e di Claude» e «Al server: promemoria, Siri, Claude e messaggi all'assistente»; finché non si sa se Claude è collegato (la domanda al server non è finita o non è andata) «Al server: solo promemoria e frasi di Siri e di Claude (se collegato)» e «Al server: promemoria, Siri, Claude (se collegato) e messaggi all'assistente», con «(se collegato)» che non si spezza a fine riga. Con l'accesso con Google fatto il server tiene l'account, e la riga lo aggiunge: «Al server: solo l'account, senza email né nome», oppure la frase di prima seguita da «, e l'account» (per esempio «Al server: solo promemoria e frasi di Siri, e l'account») | foglio «Privacy» |
| Che cosa sa fare Aura (P-017, passo 17.1), prima del gruppo «Aiuto» | «Tutte le funzioni, con esempi da provare»; con delle novità ancora da vedere «Novità: 4 da vedere» (viola; passo 17.3) | la guida, con i suoi argomenti chiusi ([guida.md](guida.md)) |
| Rivedi il tour (P-002, passo 2), nel gruppo «Aiuto» | sempre «Come funziona Aura, in 4 schermate» | il tour «Ti mostro Aura», dalla prima schermata, con il consenso alla fine se c'è il server e l'assistente è spento ([aura-volto.md](aura-volto.md), «Tour») |
| Aura sul computer (P-007, passo 7.1), nel gruppo «Aiuto», solo con la finestra larga almeno 1200 px | «Installata: la stai usando» o «Installata su questo computer» (verde), «Si installa con un clic» (il browser lo offre), «Si installa dal browser» | foglio «Aura sul computer»: come installarla da Edge, Chrome e Safari sul Mac, con «Installa Aura» dove il browser lo offre, e «Account» ([computer.md](computer.md)) |
| Scorciatoie da tastiera (P-007, passo 7.3), nel gruppo «Aiuto» dopo «Aura sul computer», solo con la finestra larga almeno 1200 px | «Accese · premi ? per l'elenco» (verde) oppure «Spente» | nessun foglio: l'interruttore è nella riga, e tutta la riga lo accende e lo spegne; è lo stesso del foglio «Scorciatoie da tastiera», che si apre con «?» o dal fondo della barra laterale ([computer.md](computer.md), «Scorciatoie da tastiera») |

- Lo stato è verde quando la funzione è in uso (assistente acceso, promemoria attivi, codice di Siri creato, Claude collegato, accesso con Google fatto, Aura installata sul computer, scorciatoie accese). La riga «Privacy» è verde solo quando al server non arriva niente.
- **In fondo al foglio** c'è il numero della versione, «Aura, versione 84» (P-017, passo 17.3): è quello della pagina aperta, da `js/update.js`.
- I promemoria seguono il foglio «Promemoria e Siri»: se sono attivi la riga lo dice, anche se nel frattempo il browser li blocca.
- **Senza il server** (file aperto dal computer, o server non configurato):
  - in cima c'è l'avviso, come nel foglio «Promemoria e Siri»;
  - le righe di assistente, elenco, promemoria, Siri, Claude e Account dicono «Solo nell'app pubblicata» (oppure «Server non configurato»);
  - le due righe dell'assistente e quelle di Claude e dell'Account sono spente ma leggibili (allo stesso modo, nel foglio «Aura» l'ingranaggio non compare);
  - la sezione «Server di Aura» in fondo non c'è;
  - liste, vacanza, tema, backup e privacy funzionano come sempre, e così la guida, senza le voci che hanno bisogno del server, e «Rivedi il tour», senza il consenso alla fine.

## Tema
- Tre scelte affiancate, ognuna con la sua anteprima: Automatico, Chiaro, Scuro. Quella di adesso ha il bordo dell'accento e un bollino con la spunta.
- Toccandone una il tema cambia subito (`Aura.theme.setMode`) e il foglio resta aperto. La riga dice il nuovo tema, e la sua icona lo segue.
- Per la tastiera e i lettori di schermo è un gruppo di scelte (`role="radiogroup"`) che si chiama «Tema» e ha come descrizione lo stato della riga.
- Il foglio «Tema» e il suo pulsante non ci sono più: la scelta ha cambiato posto, non è sparita (regola 2 di [AGENTS.md](../../AGENTS.md)). Il tema resta in `aura-tasks:theme`, fuori dal backup.

## Musica
Passo 4.2 di [P-004](../../docs/proposte/P-004.md); la specifica intera è in [musica.md](musica.md).
- Dopo «Tema», quattro scelte in due colonne: Spotify, Apple Music, Amazon Music e Nessuno. Quella di adesso ha il bordo dell'accento e la spunta; toccandone una vale subito e il foglio resta aperto.
- Sotto, la nota: «Aura apre solo il link della playlist, nell'app del servizio: non collega il tuo account e non manda niente di tuo.»
- Per la tastiera e i lettori di schermo è un gruppo di scelte (`role="radiogroup"`) che si chiama «Musica» e ha come descrizione lo stato della riga.
- L'avviso della musica in Focus apre le Impostazioni proprio qui, con il focus sulla scelta di adesso (o sulla prima): `open({ part, focus })`, che `Aura.settingsUI.init()` restituisce insieme a `sync()`. La rotella lo chiama senza niente e il foglio parte dall'inizio, con il focus sul titolo.
- La scelta resta in `aura-tasks:prefs` (`music`), fuori dal backup.

## Foglio «Privacy»
In un posto solo, ciò che prima era scritto qua e là.
- In cima la frase di adesso, la stessa che sta in fondo a Motivazione (`privacyLine`): «I dati restano solo su questo dispositivo.» in verde, oppure che cosa arriva al server. Con l'accesso con Google fatto la frase dice la copia dei dati e non è più verde: «I dati restano su questo dispositivo e, con l'accesso, una copia sta sul server di Aura per tenerli uguali sui tuoi dispositivi.», con «; al server arrivano anche …» se al server arriva già altro; nella riga «Privacy», in breve, «Al server: una copia dei dati, per i tuoi dispositivi». Il server tiene l'impronta dell'account e la copia dei dati (vedi [sincronizzazione.md](sincronizzazione.md), «Privacy»).
- «Sul telefono»: attività, liste, cose da spuntare, punti, serie, premi, acquisti del negozio, minuti di focus e impostazioni restano nella memoria del browser; con l'accesso con Google una copia di tutto, tranne le impostazioni, sta anche sul server, per la sincronizzazione (vedi «Account con Google»); se i dati del browser vengono cancellati si perdono, e un backup ne tiene una copia; con l'accesso tornano quando si rientra. Le note delle attività sono testo semplice: meglio non scriverci password o codici segreti; promemoria e assistente non le mandano mai (P-010, vedi [note.md](note.md)). Delle cose da spuntare Aura ricorda le ultime volte in cui sono state spuntate, anche se si tolgono, finché non si elimina la lista (P-016, passo 16.4; [le-solite.md](le-solite.md)).
- Promemoria, Comando Rapido di Siri, Claude, assistente e accesso con Google sono facoltativi: finché non si attivano, al server non arriva niente.
- Poi un riquadro per «Promemoria», «Comando Rapido di Siri», «Claude», «Assistente: che cosa viene inviato», «Account con Google» e «Backup». Il testo di ognuno è una **copia** delle note scritte accanto alla funzione, segnate con `data-privacy="reminders"`, `"siri"`, `"claude"`, `"assistant"`, `"account"` e `"backup"`. `ui-settings.js` le copia all'avvio, con `textContent`.
  - Così una nota si cambia in un posto solo, e i due posti non possono dire cose diverse.
  - I testi dell'account, del backup e dell'assistente, e quello di «Sul telefono», nominano le note delle attività e, dal passo 16.1 di P-016, le cose da spuntare: la CI controlla che continuino a farlo (`check_privacy_words()` in `.github/scripts/run-frontend-tests.py`).
  - Quello di Siri dice anche che cosa succede al link o al testo che si condivide con il suo comando (P-010, passo 10.4; [condividi.md](condividi.md)): la CI controlla anche questo (`check_privacy_shared()`).
  - Per questo l'ultima nota del foglio «Assistente» dice «l'elenco «Cosa ha fatto l'assistente»» invece di «l'elenco qui sopra», che nel foglio «Privacy» non avrebbe senso.
- In fondo: per cancellare dal server ciò che riguarda il dispositivo, «Scollega questo dispositivo» nelle Impostazioni; per l'account, «Account» e poi «Elimina l'account e i dati dal server».

## Nei fogli lunghi, prima l'essenziale
Dal passo 20.1 di [P-020](../../docs/proposte/P-020.md). I fogli «Promemoria e Siri», «Assistente», «Account», «Claude» e «Backup dei dati» erano pagine da leggere, «Assistente» con quasi quattrocento parole. Aprendoli se ne legge la metà. Adesso ognuno mostra una frase e quello che si tocca; il resto sta in una riga che si apre (`<details class="steps">`), ed è scritto **parola per parola** come prima.
- **I testi sulla privacy** stanno accanto alla loro funzione, sotto una riga con il lucchetto che dice già l'essenziale: «Al server vanno solo il titolo e l'ora», «Le frasi restano sul server finché non apri Aura», «Ad Aura arrivano solo le frasi che Claude aggiunge», «Con l'accesso, una copia dei tuoi dati sta sul server di Aura, non cifrata», «Chi apre il file legge le tue attività: tienilo in un posto tuo». Nel foglio «Assistente» la frase resta fuori e la riga dice «Tutti i dettagli».
- **La riga dice la cosa che conta di più, anche se non è comoda**: che la copia non è cifrata, che il file si legge.
- **Quello che si accetta o si conferma non sta mai in una riga da aprire**: il consenso dell'assistente, le domande prima di cancellare. La CI lo controlla (`check_folds()` in `.github/scripts/run-frontend-tests.py`), insieme al fatto che ogni riga dica che cosa c'è dentro.
- **Il foglio «Privacy» resta tutto aperto**: è il posto di chi vuole leggere tutto, e copia i testi da qui (`data-privacy`).
- **«Che cosa ci puoi fare»**, per Siri: un elenco con un esempio per ogni cosa, al posto di quattro paragrafi. «Mostrami» della guida, per «Condividi ad Aura», apre la riga e segna quella voce.
- Una riga si apre con un tocco, con Invio e con Spazio; il lettore di schermo dice se è aperta o chiusa. Con «Riduci movimento» il testo compare e basta.

## «Scollega questo dispositivo»
- Sta in fondo al foglio, nella sezione «Server di Aura», solo dove il server c'è.
  - Dispositivo non collegato: una frase dice che si collega da solo quando si attivano i promemoria, si crea il codice per Siri, si collega Claude o si usa l'assistente.
  - Collegato: il pulsante, e sotto una riga che dice che cosa spegne: «Spegne i promemoria, il Comando Rapido di Siri e l'assistente, e cancella dal server la casella di Siri, i promemoria e i conteggi. Subito dopo puoi toccare «Annulla».»
  - Con Claude collegato, un'altra riga: «Scollega anche Claude, che con «Annulla» non torna: per ricollegarlo servirà un codice nuovo.» Il server toglie anche i collegamenti di Claude: prima di scollegare l'app gli chiede se Claude è collegato, e dopo «Annulla» l'avviso dice «Dispositivo ricollegato. Claude va ricollegato con un codice nuovo.» (oppure «Se avevi collegato Claude, va ricollegato con un codice nuovo.», se il server non ha risposto).
- È la stessa azione del foglio «Promemoria e Siri» e del foglio «Assistente» (`disconnectDevice()` in `app.js`).
- Se riesce, **si chiudono tutti i fogli**: l'avviso «Dispositivo scollegato» con «Annulla» sta sotto i fogli aperti, e così si vede e si tocca. «Annulla» registra di nuovo lo stesso codice e riaccende l'assistente com'era.
- Mentre lavora il pulsante è spento e il foglio dice «Scollego il dispositivo…». Se non riesce, il motivo resta nel foglio, nella riga di stato.

## Come è fatto
- **`js/settings.js`**, logica pura con i suoi test (`tests/settings.test.js`):
  - `describe(info)` riceve lo stato di adesso (`availability`, `theme`, `assistant`, `logCount`, `reminders`, `push`, `connected`, `claude`, `account`, `computer`, `dataLabel`) e dà, per ogni riga, il testo (`state`) e dove serve il colore (`tone`: `'on'` = in uso) e `disabled`;
  - `privacyLine()` e `privacyShort()`: dove stanno i dati, in una frase intera e in breve, con `account: true` quando l'accesso con Google è fatto. `app.js` usa la stessa `privacyLine()` per la frase in fondo a Motivazione, e la riscrive anche quando l'accesso cambia (`onChange` del foglio «Account»);
  - `claudeSends(info)`: per queste frasi, se le frasi di Claude possono arrivare al server: true, false, oppure null finché non si sa. «Non si sa» non vale come «non collegato»: le frasi nominano Claude con un «se». `describe()` e la frase in fondo a Motivazione lo usano tutte e due;
  - `THEMES`: nome e descrizione dei tre temi.
- **`js/ui-settings.js`** tocca la pagina. `app.js` lo avvia con `Aura.settingsUI.init()`, dopo `ui-assistant.js` e `ui-avatar.js`, e gli passa:
  - lo stato (`getInfo`);
  - i fogli (`openSheet`, `closeSheet`, `setupSheet`, `setAutofocus`, `showPart`, `closeAllSheets`);
  - le azioni (`openAssistant(parte)`, `openRemote(parte)`, `openClaude`, `refreshClaude`, `openBackup`, `disconnect`; dal passo 2 di P-002 `openTour`, che apre il tour di `ui-avatar.js`; dal passo 5a `openAccount`, che apre il foglio «Account» di `ui-account.js`; dal passo 7.1 di P-007 `openComputer`, che apre il foglio «Aura sul computer» di `ui-computer.js`; dal passo 17.1 di P-017 `openGuide`, che apre la guida di `ui-guide.js`, e `openPrivacy()` tra quello che restituisce, perché la guida ci porta). Aprendo le Impostazioni, `refreshClaude` chiede lo stato di Claude al server, al massimo ogni 30 secondi.
- Le righe si riscrivono (`sync()`) all'apertura, quando si chiude un foglio aperto sopra, quando cambia il tema (anche da un'altra scheda o con il telefono in automatico) e quando cambia lo stato del server (`syncRemoteBadges()` in `app.js`).
- Due funzioni nuove di `app.js`, che usano anche gli altri fogli:
  - `showPart(dialog, titolo)` fa partire un foglio appena aperto da un suo riquadro (Comando Rapido di Siri, elenco dell'assistente), con il fuoco sul titolo;
  - `closeAllSheets()` chiude tutti i fogli aperti, tranne il focus a tutto schermo. La usano «Scollega» (da tutti e tre i fogli) e «Mostra» nell'elenco dell'assistente.
- **File in più** rispetto a quelli nominati in P-002 (`js/ui-settings.js` e questa specifica): `js/settings.js` e `tests/settings.test.js`. La guida vuole la logica pura separata dalla pagina, e la pagina dei test carica solo logica pura.
- **Dati**: niente di nuovo. Il tema resta in `aura-tasks:theme`; tutto il resto si legge dagli stati che ci sono già. Schema invariato, CSP invariata, server invariato. Cache `aura-tasks-v14`, con i due file nuovi in `APP_FILES`.
- Stile: `.settings`, `.setting`, `.theme-option`, `.settings-device__on`, `.privacy-copy` in `css/style.css`, con i token dei due temi. Righe alte almeno 60 px, scelte del tema almeno 44 × 44 px, niente scorrimento orizzontale anche a 320 px.

## Prove
- **Automatiche**: `tests/settings.test.js`, 8 test su ogni riga, con e senza server, permessi, anticipi, motivi dei promemoria, temi e frasi della privacy.
- **Nel browser** (17 novembre 2026), Chromium con iPhone 13 simulato e a 320 × 568, nei due temi:
  - rotella da 44 px nelle tre schede; intestazione di 188 px con 4 card intere;
  - ogni riga apre il foglio giusto, dalla parte giusta; chiudendolo si torna all'indice aggiornato, con il fuoco sulla riga; Esc chiude un foglio alla volta;
  - tema cambiato dalla riga, con il foglio che resta aperto;
  - copie del foglio «Privacy» uguali ai testi di origine;
  - assistente acceso: righe e frase in fondo a Motivazione dicono lo stesso; un permesso cambiato si vede tornando all'indice;
  - «Scollega» con un server finto: fogli chiusi, avviso con «Annulla» toccabile, stesso codice dopo «Annulla»; se il server non risponde, il motivo resta nel foglio;
  - da `file://`: avviso in cima, righe dell'assistente spente, niente sezione «Server di Aura»;
  - nessun errore in console né di CSP.
  - WebKit: non eseguito.
- **Da verificare sull'iPhone**:
  1. la rotella sotto la barra di stato, nell'app installata;
  2. un foglio aperto sopra l'altro (Impostazioni, poi Promemoria e Siri), e la chiusura con la X o toccando lo sfondo;
  3. il cambio tema dalle Impostazioni;
  4. «Scollega» dalle Impostazioni: l'avviso con «Annulla» si vede e funziona;
  5. la riga «Musica» (passo 4.2 di P-004): le quattro scelte, e l'avviso di Focus che apre il foglio proprio lì.
