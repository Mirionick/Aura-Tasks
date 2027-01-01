/*
 * Aura Tasks — la guida «Che cosa sa fare Aura» (P-017, passo 17.1; specifica in docs/guida.md). Solo testi e funzioni pure,
 * niente DOM: gli argomenti con le loro voci, quali valgono su questo dispositivo e come si trovano con una parola.
 * Ogni voce dice una cosa che l'app fa davvero: gli esempi li controllano i test, con le stesse regole che leggono le frasi,
 * e i nomi dei pulsanti, scritti «Così», la CI. Il foglio è in js/ui-guide.js; dove porta «Mostrami» lo sa app.js.
 */
(function (Aura) {
  'use strict';

  const { search: S } = Aura;

  /**
   * Gli argomenti, nell'ordine in cui servono: { id, title, hint (che cosa c'è dentro), icon, entries }. Di ogni voce:
   * - id: il suo nome, che non cambia;
   * - title: quello che si vuole fare, con le parole di chi lo cerca;
   * - text: come si fa, in una o due frasi;
   * - say: una frase d'esempio. «Prova» la scrive in «Nuova attività», senza salvare niente;
   * - go: dove porta «Mostrami» (guidePlaces, in app.js);
   * - when: quando c'è, se adesso lì non c'è niente da mostrare;
   * - at: che cosa dice l'avviso quando ci si arriva, se non basta «È qui»;
   * - mouse: quello che cambia per chi usa il mouse;
   * - needs: la voce c'è solo con il server di Aura ('server'), dove si può parlare ad Aura ('voice'), con la finestra larga
   *   del computer ('wide') o in una scheda del browser, da cui si può ancora installare ('browser');
   * - words: altre parole con cui la si cerca, che nel testo non ci sono.
   */
  const TOPICS = [
    {
      id: 'scrivere', title: 'Scrivere le attività', hint: 'Frasi, ripetizioni, note, passi', icon: 'plus',
      entries: [
        {
          id: 'frase', title: 'Scriverla come la diresti',
          text: 'Giorno, ora, durata e avviso si compilano da soli. Con il microfono della tastiera puoi dettarla.',
          mouse: { text: 'Giorno, ora, durata e avviso si compilano da soli: controlli, e aggiungi.' },
          say: 'dentista domani alle 15, avvisami un\'ora prima',
          words: 'aggiungo aggiungere creare inserire nuova frase voce parole impegno appuntamento evento dettare mettere'
        },
        {
          id: 'ripete', title: 'Farla tornare da sola',
          text: 'Ogni giorno, ogni due settimane, ogni anno, anche contando da quando la fai. Completata una, Aura prepara la prossima.',
          say: 'ogni lunedì e giovedì alle 19 palestra',
          words: 'ripetere ripetizione ricorrente periodica settimana settimanale mese mensile annuale compleanno'
        },
        {
          id: 'finisce', title: 'Farla tornare solo per un po\'',
          text: 'Fino a giugno, per otto volte, per due settimane: poi smette da sola. Per fermarla prima, in «Si ripete» scegli «Mai».',
          say: 'antibiotico ogni giorno alle 8 per 7 giorni',
          words: 'ripetere ripetizione finire finisce fine smettere fermare interrompere cura contare'
        },
        {
          id: 'avviso', title: 'Scegliere quando avvisarti',
          text: 'Dall\'ora esatta a un giorno prima, anche più volte. Oppure mai, con «Nessuno».',
          say: 'volo sabato alle 9, ricordamelo la sera prima',
          words: 'avviso promemoria anticipo ora prima ricordare silenziare senza'
        },
        {
          id: 'scadenza', title: 'Dire entro quando farla',
          text: 'L\'ultimo giorno utile, anche se non sai ancora quando la farai. Aura te la mostra per tempo, e ti avvisa il giorno prima.',
          say: 'bolletta della luce entro venerdì',
          words: 'scadenza scadenze scade scadono scadere termine ultimo limite consegna consegnare'
        },
        {
          id: 'piu', title: 'Scriverne tante insieme',
          text: 'Con «Più di una» ne scrivi una per riga, o incolli un elenco già pronto.',
          go: 'many', words: 'aggiungere attività copiare importare elenco lista incollare molte diverse'
        },
        {
          id: 'nota', title: 'Tenerci accanto una nota',
          text: 'Il numero da chiamare, l\'indirizzo, che cosa portare. I link si aprono da lì.',
          go: 'note', words: 'aggiungere testo dettagli descrizione telefono sito pagina commento allegare indirizzo numero appunti link attaccare'
        },
        {
          id: 'passi', title: 'Dividerla in passi',
          text: 'Una lista breve da spuntare dentro l\'attività. Nel focus vedi il passo da fare adesso.',
          go: 'steps', words: 'sottoattività pezzi progetto grande lunga lavoro compito grosso complicata'
        },
        {
          id: 'ricorda', title: 'Riscriverne una già fatta',
          text: 'Basta il titolo: durata, energia e lista tornano quelle dell\'ultima volta. Se ne apri una completata, '
            + '«Fai di nuovo» ne prepara una uguale.',
          words: 'ricordare rifare ripetere'
        },
        {
          id: 'duplica', title: 'Farne una copia',
          text: 'Apri quella che c\'è già e scegli «Duplica», in fondo: cambi quello che serve, per esempio il giorno, e la aggiungi.',
          go: 'card', at: 'Aprila, poi in fondo', when: 'Serve almeno un\'attività in Focus.',
          words: 'duplicare duplico duplicarla copiare copio uguale doppia identica stessa altra'
        }
      ]
    },
    {
      id: 'fare', title: 'Fare e rimandare', hint: 'Cosa fare adesso, gesti, focus', icon: 'check',
      entries: [
        {
          id: 'adesso', title: 'Sapere che cosa fare adesso',
          text: 'Dici quanto tempo hai, e Aura propone l\'attività giusta.',
          go: 'suggest', when: 'Compare quando c\'è qualcosa da fare.',
          words: 'proposta proporre consiglio suggerimento scegliere decidere cominciare indeciso libero poco energia stanchezza'
        },
        {
          id: 'completare', title: 'Completarla',
          text: 'Scorri la card verso destra, oppure tocca il cerchio. Se ti sbagli, c\'è «Annulla».',
          mouse: { text: 'Un clic sul cerchio. Se ti sbagli, c\'è «Annulla».', at: 'È questo cerchio' },
          go: 'done', at: 'Così, verso destra', when: 'Serve almeno un\'attività in Focus.',
          words: 'spuntare finire fatta fatto terminare gesto swipe segnare'
        },
        {
          id: 'rimandare', title: 'Rimandarla a domani',
          text: 'Scorri un po\' la card verso sinistra. Fino in fondo, invece, la elimini.',
          mouse: { text: 'Passaci sopra con il mouse: «Domani» compare accanto al cestino.', at: 'È questo pulsante' },
          go: 'later', at: 'Un po\' verso sinistra', when: 'Serve almeno un\'attività in Focus.',
          words: 'posticipare spostare dopo giorno gesto swipe'
        },
        {
          id: 'modificare', title: 'Cambiarla, o eliminarla',
          text: 'Aprila, e cambi quello che vuoi. Se si ripete, «Salta questa volta» passa alla prossima.',
          go: 'card', at: 'Aprila: c\'è tutto lì', when: 'Serve almeno un\'attività in Focus.',
          words: 'modificare correggere ora giorno durata titolo cancellare eliminare togliere saltare sbagliata ripetizione orario'
        },
        {
          id: 'insieme', title: 'Scegliere più attività insieme',
          text: '«Scegli più attività», in fondo all\'elenco: ne prendi quante vuoi, e in una volta le completi, le sposti, le elimini o cambi lista.',
          go: 'pick', when: 'Compare con almeno due attività da fare.',
          words: 'selezionare scelgo gruppo multipla spostare completare eliminare cancellare mettere lista'
        },
        {
          id: 'ordine', title: 'Metterle nell\'ordine che vuoi',
          text: 'Tieni premuta un\'attività senza ora e portala dove vuoi, anche in un altro giorno. Quelle con un\'ora restano in ordine d\'ora.',
          mouse: {
            text: 'Trascina un\'attività senza ora dove vuoi, anche in un altro giorno. Quelle con un\'ora restano in ordine d\'ora.',
            at: 'Trascinala dove vuoi'
          },
          go: 'order', at: 'Tienila premuta', when: 'Serve almeno un\'attività senza ora.',
          words: 'ordinare riordinare spostare trascinare cima prima sopra sotto su giù alto basso priorità precedenza importante'
        },
        {
          id: 'pari', title: 'Rimettersi in pari',
          text: '«Sistemale», accanto a «In ritardo», te le mostra una alla volta: per ognuna basta un tocco.',
          mouse: { text: '«Sistemale», accanto a «In ritardo», te le mostra una alla volta: per ognuna basta un clic.' },
          go: 'catchup', when: 'Compare con almeno due attività in ritardo.',
          words: 'scadute vecchie arretrate indietro sistemare recuperare ritardo'
        },
        {
          id: 'focus', title: 'Concentrarti su una sola',
          text: 'Aprila e scegli «Inizia focus»: il tempo scorre a tutto schermo, e anche la pausa finisce da sola.',
          go: 'card', at: 'Aprila: è in fondo', when: 'Serve almeno un\'attività in Focus.',
          words: 'focus timer pomodoro concentrazione cronometro contare minuti mettere pausa fermare'
        },
        {
          id: 'suoni', title: 'Musica e suoni mentre lavori',
          text: 'Le playlist si aprono nel servizio che scegli. Nel focus c\'è anche il rumore marrone; pioggia e onde sono nel negozio.',
          go: 'music', words: 'spotify apple amazon canzoni sottofondo bianco concentrazione mare pioggia onde'
        }
      ]
    },
    {
      id: 'pianificare', title: 'Pianificare', hint: 'Agenda, orari, avvisi', icon: 'calendar',
      entries: [
        {
          id: 'calendario', title: 'Vedere i giorni che vengono',
          text: 'Nell\'Agenda scegli un giorno, e uno spazio libero per riempirlo.',
          go: 'calendar', words: 'calendario mese settimana futuro domani prossimi agenda impegni'
        },
        {
          id: 'organizza', title: 'Mettere in ordine la giornata',
          text: '«Organizza» dà un\'ora alle attività che non ce l\'hanno, con le pause. Prima vedi il piano, poi decidi.',
          go: 'organize', when: 'Compare quando oggi c\'è un\'attività senza ora.',
          words: 'organizzare orari spazi liberi programma sistemare incastrare oggi troppe tante ordinare'
        },
        {
          id: 'senza-data', title: 'Dare un giorno a quelle che non ce l\'hanno',
          text: '«Pianificale» le mostra una alla volta, con quanto è già pieno ogni giorno.',
          go: 'plan', when: 'Compare nell\'Agenda con almeno due attività senza data.',
          words: 'pianificare senza data distribuire settimana'
        },
        {
          id: 'avvisi', title: 'Ricevere gli avvisi',
          text: 'Una notifica prima delle attività con un\'ora e il giorno prima di una scadenza, anche ad app chiusa. Si accende dalla campanella.',
          go: 'reminders', needs: 'server', words: 'notifiche promemoria attivare disattivare accendere spegnere spengo suono arrivare ricordare'
        },
        {
          id: 'buongiorno', title: 'Sapere al mattino che cosa ti aspetta',
          text: 'Il buongiorno di Aura: una notifica, all\'ora che vuoi, con le cose della giornata.',
          go: 'morning', needs: 'server', words: 'mattina riassunto sveglia oggi riepilogo buongiorno'
        },
        {
          id: 'inviare', title: 'Mandarla a qualcuno',
          text: '«Invia» scrive un\'attività, una lista o una giornata come un messaggio. Lo correggi, e lo mandi con l\'app che vuoi.',
          go: 'day', when: 'È in fondo al giorno che scegli nell\'Agenda, se c\'è qualcosa.',
          words: 'inviare condividere whatsapp mail copiare spedire spesa lista stampare amico amica moglie marito famiglia elenco promemoria'
        }
      ]
    },
    {
      id: 'liste', title: 'Liste e spesa', hint: 'Colori, reparti, le solite cose', icon: 'tag',
      entries: [
        {
          id: 'dividere', title: 'Una lista per casa, una per il lavoro',
          text: 'Ogni lista ha il suo colore. In Focus e nell\'Agenda ne guardi una alla volta, o tutte.',
          go: 'lists', words: 'liste dividere aggiungo vedere creo creare nuova nome categorie colori progetti etichette cartelle filtrare separare '
            + 'rinominare eliminare cancellare spostare mettere sola'
        },
        {
          id: 'spesa', title: 'Fare la spesa',
          text: 'Una lista «Da spuntare» ha solo nomi: un tocco, e la cosa è presa. La spesa si mette da sola in ordine di reparto.',
          mouse: { text: 'Una lista «Da spuntare» ha solo nomi: un clic, e la cosa è presa. La spesa si mette da sola in ordine di reparto.' },
          go: 'shopping', at: 'Scrivi qui la spesa', words: 'supermercato comprare reparti lista cibo frigo'
        },
        {
          id: 'spesa-parole', title: 'Dire la spesa tutta insieme',
          text: 'Nel campo della lista, anche senza virgole: «latte pane e uova». Vale anche «è finito il caffè».',
          words: 'comprare voce dettare aggiungere'
        },
        {
          id: 'solite', title: 'Ricomprare le solite cose',
          text: 'Aura impara che cosa prendi e ogni quanto. Sotto il campo trovi «Le solite»: un tocco, e sono di nuovo in lista.',
          mouse: { text: 'Aura impara che cosa prendi e ogni quanto. Sotto il campo trovi «Le solite»: un clic, e sono di nuovo in lista.' },
          go: 'usual', when: 'Compare dalla seconda volta che prendi la stessa cosa.',
          words: 'spesso frequenti abituali spesa ricordare comprare stesse rimettere'
        },
        {
          id: 'riusare', title: 'Riusare la stessa lista',
          text: 'Per la valigia o la palestra: «Rimettile tutte» toglie le spunte, e la lista è di nuovo pronta.',
          words: 'ricominciare viaggio vacanza daccapo rimettere'
        }
      ]
    },
    {
      id: 'aura', title: 'Parlare con Aura', hint: 'Assistente, Siri, Claude', icon: 'aura',
      entries: [
        {
          id: 'chiedere', title: 'Chiederle una mano',
          text: 'Tocca il suo volto, in Focus, e scrivi: «sposta la riunione a domani», «ho venti minuti». O chiedile come si fa una cosa.',
          mouse: {
            text: 'Un clic sul suo volto, in Focus, e scrivi: «sposta la riunione a domani», «ho venti minuti». O chiedile come si fa una cosa.'
          },
          go: 'chat', when: 'È in Focus, quando c\'è qualcosa da fare.', at: 'Sono qui', needs: 'server',
          words: 'assistente intelligenza artificiale ia ai chat parlare aiuto messaggio domanda'
        },
        {
          id: 'domande', title: 'Chiedere come si fa una cosa',
          text: 'Ad Aura, a Siri o in «Cerca»: «come rimando un\'attività?». Risponde la guida, anche con l\'assistente spento.',
          go: 'search', at: 'Scrivi qui la domanda', needs: 'server', words: 'domanda domande chiedere spiegare spiegazione istruzioni'
        },
        {
          id: 'voce', title: 'Dirglielo a voce',
          text: 'Tieni premuto il suo volto e parla: quando lasci, Aura capisce e risponde.',
          go: 'chat', when: 'È in Focus, quando c\'è qualcosa da fare.', at: 'Tienimi premuta e parla', needs: 'voice',
          words: 'parlare vocale microfono dettare ascoltare'
        },
        {
          id: 'permessi', title: 'Decidere che cosa può fare da sola',
          text: 'Aggiungere e cambiare le attività: lo scegli tu. Completarle ed eliminarle resta sempre a te.',
          go: 'assistant', needs: 'server', words: 'assistente accendere spegnere spengo attivare disattivare consenso permesso'
        },
        {
          id: 'proporre', title: 'Farle scrivere i passi',
          text: 'Con l\'assistente acceso, tra i passi trovi «Dividi in passi». Quelli che propone li cambi come vuoi.',
          go: 'steps', needs: 'server', words: 'sottoattività dividere progetto grande automatico ia ai'
        },
        {
          id: 'siri', title: 'Dirlo a Siri',
          text: 'Con un Comando Rapido, da preparare una volta sola. Va bene anche per la spesa, o per chiedere come si fa una cosa.',
          go: 'siri', needs: 'server', words: 'comandi iphone voce vocale ehi'
        },
        {
          id: 'condividere', title: 'Tenere un link per dopo',
          text: 'Da un\'altra app, con «Condividi», arriva qui come attività con il link nella nota.',
          go: 'share', needs: 'server', words: 'condividere safari pagina articolo sito video leggere salvare'
        },
        {
          id: 'claude', title: 'Da una chat con Claude',
          text: 'Chiedi «mettilo su Aura», e l\'attività arriva qui. Claude può solo aggiungere.',
          go: 'claude', needs: 'server', words: 'aggiungere connettore collegare ia ai codice'
        }
      ]
    },
    {
      id: 'moto', title: 'Restare in moto', hint: 'Serie, sfide, negozio, premi', icon: 'tab-motivation',
      entries: [
        {
          id: 'serie', title: 'Punti e serie',
          text: 'Ogni attività completata vale punti. La serie cresce ogni giorno in cui ne completi almeno una.',
          go: 'stats', words: 'fiamma fila record livello motivazione consecutivi guadagnare progressi'
        },
        {
          id: 'vacanza', title: 'Andare in vacanza',
          text: 'La serie ti aspetta e le attività che si ripetono si fermano fino al ritorno. Basta dire «sono in vacanza fino a domenica».',
          go: 'vacation', words: 'ferie vacanze vado modalità attivare mettere segnare tolgo pausa sospendere fermare serie ripetizioni succede viaggio malattia'
        },
        {
          id: 'sfide', title: 'Le sfide del giorno',
          text: 'Tre al giorno, prese da quello che hai da fare. Ognuna vale punti in più, e tutte e tre ancora di più.',
          go: 'challenges', when: 'Compaiono quando apri Aura, ogni giorno.', words: 'gioco missioni'
        },
        {
          id: 'obiettivo', title: 'Un obiettivo per la settimana',
          text: 'Scegli quante attività completare: per ognuna si accende una stella.',
          go: 'goal', words: 'traguardo stelle costellazione settimanale'
        },
        {
          id: 'abitudini', title: 'Vedere come vanno le abitudini',
          text: 'Per ogni attività che si ripete, le ultime volte: un pallino pieno se l\'hai fatta.',
          go: 'habits', when: 'Compare quando qualcosa si ripete.', words: 'costanza ripetizioni pallini routine'
        },
        {
          id: 'settimane', title: 'Riguardare la settimana',
          text: '«Le tue settimane» racconta com\'è andata, giorno per giorno, e torna indietro quanto vuoi.',
          go: 'weeks', when: 'Compare dalla seconda settimana.', words: 'riassunto statistiche passato andamento andata scorsa grafico progressi'
        },
        {
          id: 'anno', title: 'Riguardare il tuo anno',
          text: 'Una stella per ogni attività completata, i momenti più pieni, la serie più lunga e quando completi di più.',
          go: 'year', when: 'Compare dopo le prime dieci completate dell\'anno.', words: 'riepilogo rivedere rivedo statistiche bilancio annuale andato scorso passato mesi 2026 2027'
        },
        {
          id: 'anno-immagine', title: 'Un\'immagine del tuo anno',
          text: 'Il cielo e i tuoi numeri in un\'immagine da tenere o da mandare. Dentro non c\'è mai quello che hai scritto tu.',
          go: 'picture', when: 'Compare dopo le prime dieci completate dell\'anno.', words: 'mandare condividere salvare amici cielo ricordo cartolina 2026 2027'
        },
        {
          id: 'negozio', title: 'Spendere i punti',
          text: 'Nel negozio ci sono colori, coriandoli e suoni, e «Ripara la serie» per quando salta un giorno.',
          go: 'shop', words: 'negozio comprare temi sfondi aspetto riparare saltato giorno colori coriandoli sbloccare stelline'
        },
        {
          id: 'premi', title: 'Premiarti come vuoi',
          text: 'Decidi tu il premio e quanti punti costa: una pizza, un film, un pomeriggio libero.',
          go: 'prizes', words: 'ricompensa regalo riscattare'
        }
      ]
    },
    {
      id: 'dati', title: 'Trovare e non perdere niente', hint: 'Cerca, annulla, backup', icon: 'search',
      entries: [
        {
          id: 'cercare', title: 'Cercare un\'attività',
          text: 'La lente in alto cerca nel titolo, nella nota, nei passi e nel nome della lista, anche tra le completate. E nella guida.',
          go: 'search', words: 'trovare parola ricerca vecchie'
        },
        {
          id: 'completate', title: 'Ritrovare quello che hai fatto',
          text: '«Completate», in fondo a Motivazione, le tiene tutte, giorno per giorno.',
          go: 'history', when: 'Compare dopo la prima completata.',
          words: 'completate storico cronologia passato archivio fatte ieri trovare completato riaprire'
        },
        {
          id: 'annulla', title: 'Tornare indietro',
          text: 'Completare, rimandare, eliminare, cambiare: l\'avviso in basso ha sempre «Annulla».',
          words: 'annullare annullo errore sbaglio'
        },
        {
          id: 'eliminate', title: 'Riprendere un\'attività eliminata',
          text: 'Resta trenta giorni in «Eliminate di recente», nelle Impostazioni: «Ripristina» la rimette com\'era. La trova anche «Cerca».',
          go: 'bin', words: 'ripristinare recuperare eliminata cancellata cancellato cestino sbaglio persa sparita ritrovare tornare svuotare'
        },
        {
          id: 'riprendere', title: 'Riprendere quello che scrivevi',
          text: 'Se il foglio si chiude prima di salvare, «Riprendi» lo riapre com\'era. Per un giorno intero.',
          words: 'bozza perso chiuso sbaglio recuperare scritto scrivere'
        },
        {
          id: 'backup', title: 'Tenere una copia di tutto',
          text: 'Un file con attività, liste e punti, da salvare dove vuoi e da riaprire quando serve.',
          go: 'backup', words: 'backup esportare importare ripristinare dati telefono nuovo cambio salvare spostare'
        },
        {
          id: 'privacy', title: 'Sapere dove sono i tuoi dati',
          text: 'Che cosa resta su questo dispositivo, che cosa passa dal server e quando.',
          go: 'privacy', words: 'privacy sicurezza informazioni personali'
        }
      ]
    },
    {
      id: 'dispositivi', title: 'Telefono e computer', hint: 'Schermata Home, account, tema', icon: 'computer',
      entries: [
        {
          id: 'home', title: 'Averla tra le app',
          text: 'Su iPhone, in Safari: «Condividi», poi «Aggiungi alla schermata Home». Su Android, dal menu di Chrome.',
          needs: 'browser', words: 'installare scaricare icona telefono schermo schermata home mettere'
        },
        {
          id: 'computer', title: 'Usarla dal computer',
          text: 'È la stessa app, allo stesso indirizzo. Dal browser si installa come un programma.',
          go: 'computer', words: 'installare pc windows mac finestra desktop portatile'
        },
        {
          id: 'account', title: 'Le stesse attività su più dispositivi',
          text: 'Con un account Google, solo se vuoi. Senza, Aura funziona lo stesso.',
          go: 'account', needs: 'server', words: 'sincronizzare accedere accesso login entrare tablet computer telefono nuovo account'
        },
        {
          id: 'versione', title: 'Avere l\'ultima versione',
          text: 'Aura si aggiorna da sola quando la apri. Le cose nuove te le dice una volta, poi stanno in «Novità», in cima alla guida.',
          go: 'news', when: '«Novità» compare quando una versione porta qualcosa di nuovo.',
          words: 'aggiornare aggiornamento aggiornamenti versione novita nuova cambiato numero'
        },
        {
          id: 'tema', title: 'Chiaro o scuro',
          text: 'Aura segue il dispositivo, oppure scegli tu.',
          go: 'theme', words: 'tema modalità notte sfondo colori aspetto cambiare dark light luminoso nero'
        },
        {
          id: 'trascinare', title: 'Trascinare con il mouse',
          text: 'Trascini un\'attività su un giorno del calendario o della settimana, oppure su una lista della barra laterale.',
          go: 'week', needs: 'wide', words: 'spostare drag'
        },
        {
          id: 'tasti', title: 'Fare tutto dalla tastiera',
          text: 'N scrive un\'attività, C cerca, ? mostra tutte le scorciatoie.',
          go: 'keys', needs: 'wide', words: 'tasti veloce shortcut scorciatoie'
        }
      ]
    }
  ];

  /* ---------- Quali valgono qui ---------- */

  /**
   * Gli argomenti con le voci che servono su questo dispositivo, senza quelli rimasti vuoti. `here` dice che cosa c'è: i nomi
   * di `needs` e, con `mouse`, che il gesto è un altro.
   */
  function topicsFor(here) {
    return TOPICS.map(({ entries, ...topic }) => ({
      ...topic,
      entries: entries.filter(({ needs }) => !needs || here[needs])
        .map(({ mouse, ...entry }) => (here.mouse ? { ...entry, ...mouse } : entry))
    })).filter(({ entries }) => entries.length > 0);
  }

  /* ---------- La ricerca ---------- */

  // Parole che non dicono che cosa si cerca: di «come faccio a rimandare un'attività?» resta «rimandare»
  const SMALL = new Set(('a ad al allo alla ai agli alle all in nel nello nella nei negli nelle nell di del dello della dei degli delle ' +
    'dell d da dal dallo dalla dai dagli dalle dall su sul sullo sulla sui sulle con per tra fra e ed o oppure se ma che chi cui il lo la ' +
    'i gli le l un uno una mi ti te si ci vi ne io tu noi mio mia miei mie tuo tua questo questa quello quella quelle quelli non piu gia ' +
    'anche come cosa cose quando dove quale quali quanto quanti quante perche c cos com dov sono sia ho hai ha abbiamo sta stanno faccio ' +
    'fai fa fare farlo farla farli farle farne posso puoi puo possono potrei devo voglio vorrei vuole riesco so sapere capire serve ' +
    'servono funziona funzionano modo possibile qualcosa niente tutto tutta tutti tutte mai sempre roba attivita aura app').split(' '));

  // Quello che cambia in fondo a un verbo, e quante lettere devono restare: «rimandare», «rimandarla», «rimandando», «rimandami»
  // e «rimandata» sono lo stesso, «solite» non è «solo»
  const VERB_ENDS = [
    [/[aei]r(?:e|lo|ne|gli|[ltcmsv][aei]|[mtcsv]el[aeio])$/, 2],
    [/(?:[ai]ndo|endo|[ao]no|[ai](?:mi|ti|ci|l[aeio]|[mt]?el[aeio]))$/, 3],
    [/[aiu]t[aeio]$/, 4]
  ];

  /** Senza le vocali in fondo, ma almeno tre lettere: «lista» e «liste», «notifica» e «notifiche». */
  const bare = word => word.replace(/^(.{3,}?)[aeiou]+$/, '$1').replace(/([cg])h$/, '$1');

  /**
   * Le radici di una parola già senza accenti e minuscola: la sua e, se può essere un verbo, quella del verbo. Due parole
   * dicono la stessa cosa se ne hanno una in comune.
   */
  function roots(word) {
    if (word.length < 4) return [word];
    const verbs = VERB_ENDS.map(([end, least]) => [word.replace(end, ''), least])
      .filter(([rest, least]) => rest !== word && rest.length >= least)
      .map(([rest]) => rest);
    return Array.from(new Set([word].concat(verbs).map(bare)));
  }

  const wordsIn = text => S.fold(text).split(/[^\p{L}\p{N}]+/u).filter(Boolean);

  /**
   * Quello che si è detto davvero, senza le parole piccole: { said, many }. `many`: «più attività», «tante attività» con
   * qualcosa da farci. Sono parole qualsiasi, ma in fila dicono che non è una sola, e qui diventano «insieme».
   */
  function told(all) {
    const said = all.filter(word => !SMALL.has(word));
    const isMany = (word, i) => ['piu', 'tante', 'molte', 'diverse'].includes(word) && all[i + 1] === 'attivita';
    const rest = all.filter((word, i) => !SMALL.has(word) && !isMany(word, i));
    const many = rest.some(word => !TIME.has(word)) && all.some(isMany); // «tante attività in un giorno» è un'altra cosa
    return { many, said: many ? rest.filter(word => word !== 'insieme').concat('insieme') : said };
  }

  const sum = numbers => numbers.reduce((total, number) => total + number, 0);
  const plain = found => found.map(({ topic, entry }) => ({ topic, entry }));

  /** Una parola pronta da confrontare. «Dividerla» e «dividere» sono proprio la stessa: `same`. */
  const prepare = word => ({ word, same: word.replace(/r(?:l[aeio]|ne)$/, 're'), roots: roots(word) });

  // Quanto vale una parola di una voce, secondo dove sta: nel titolo, tra quelle con cui la si cerca, nel testo, nell'esempio
  const WORTH = { title: 4, words: 3, text: 1, say: 0.5 };
  // Le parole della guida si preparano una volta sola: quelle di ogni voce, [{ known, worth }], e ognuna, che torna in tante voci
  const prepared = new Map();
  const ready = new Map();

  function knownWord(word) {
    if (!ready.has(word)) ready.set(word, prepare(word));
    return ready.get(word);
  }

  function vocabulary(entry) {
    if (!prepared.has(entry.text)) {
      prepared.set(entry.text, Object.keys(WORTH).flatMap(part =>
        Array.from(new Set(wordsIn(entry[part] || '')), word => ({ known: knownWord(word), worth: WORTH[part] }))));
    }
    return prepared.get(entry.text);
  }

  const sameRoot = (own, known) => known.roots.some(root => own.roots.includes(root));

  /**
   * Quanto vale per una voce una parola già pronta, 0 se non c'è: di più se è proprio lei, di meno se ne è solo l'inizio (si
   * sta scrivendo).
   */
  function worthOf(own, entry) {
    const share = known => {
      if (known.same === own.same) return 1.5;
      if (sameRoot(own, known)) return 1;
      return own.word.length > 2 && known.word.startsWith(own.word) ? 0.5 : 0;
    };
    return Math.max(0, ...vocabulary(entry).map(({ known, worth }) => worth * share(known)));
  }

  const inTitle = (own, entry) => vocabulary(entry).some(({ known, worth }) => worth === WORTH.title && sameRoot(own, known));

  /**
   * Le voci di `topics` che rispondono a `query`, dalla più vicina: [{ topic, entry }]. Quelle con tutte le parole; se non ce
   * ne sono, quelle che ne hanno di più, nel titolo o tra quelle con cui si cercano. Senza parole non trova niente.
   */
  function find(query, topics) {
    const all = wordsIn(query);
    const { said } = told(all);
    const words = (said.length ? said : all).map(prepare);
    if (!words.length) return [];
    const found = topics.flatMap(topic => topic.entries.map(entry => {
      const worths = words.map(word => worthOf(word, entry));
      return { topic, entry, hits: worths.filter(Boolean).length, worth: sum(worths), best: Math.max(...worths) };
    })).filter(({ hits }) => hits > 0);
    const full = found.filter(({ hits }) => hits === words.length);
    const near = full.length ? full : found.filter(({ best }) => best >= WORTH.words);
    return plain(near.sort((a, b) => b.hits - a.hits || b.worth - a.worth));
  }

  // Quello che si vuole fare, in generale: aiuta a scegliere la voce, ma una voce può anche non averlo
  const GENERAL = new Set(('aggiungere creare scegliere scelgo attivare disattivare accendere spegnere spengo avviare partire cominciare ' +
    'iniziare aprire chiudere togliere tolgo cambiare modificare eliminare cancellare rinominare spostare svuotare saltare salvare mandare ' +
    'ricevere collegare recuperare preparare guadagnare vincere ottenere aumentare salire salgo comprare perdere perso scrivere segnare ' +
    'avere dire dico dare finire finisco finito uscire esco venire vengo viene impostare configurare gestire prendere preso rifare ' +
    'rifaccio trovare vedere mettere usare leggere rendere diventare fermare arrivare tenere tengo fatto').split(' ').flatMap(roots)
    .concat(('usa uso do passo passare modalita nuovo nuova nuovi nuove stessa stesso altra altro far farmi stavo senza ' +
      'telefono iphone android').split(' ')));
  // «Come la ripeto per 10 giorni?»: quanti sono non dice di che cosa si parla
  const COUNT = /^(?:\d+|due|tre|quattro|cinque|sei|sette|otto|nove|dieci|quindici|venti|trenta)$/;
  // Queste stanno anche nella guida, ma da sole non dicono che si parla dell'app: «dove trovo lavoro?», «che faccio domani?»
  const TIME = new Set(('oggi stasera sera domani ieri prima dopo ora ore minuti mattina mattino pomeriggio notte giorno giorni giornata mese ' +
    'anno lunedi martedi mercoledi giovedi venerdi sabato domenica').split(' '));
  const EVERYDAY = new Set(('casa lavoro telefono computer schermo finestra icona poco libero grande lunga vecchia indietro spazi numero testo ' +
    'parola messaggio domanda aiuto sito pagina video articolo mail viaggio vacanza regalo gioco cibo frigo sveglia ascoltare leggere finire ' +
    'decidere cominciare comprare impegno evento progetto pezzi file vado').split(' ').flatMap(roots));
  const OF_APP = new Set('attivita aura app promemoria lista liste'.split(' '));
  /**
   * Come find(), ma solo le voci che rispondono di sicuro: per «Cerca» e per le domande (js/ask.js), dove quasi sempre si
   * parla d'altro. Una voce deve avere tutto quello che si è detto, tranne i verbi generali; e almeno una parola che la
   * chiama per nome, tra quelle che non si usano tutti i giorni. Se si parla dell'app («un'attività», «la lista») valgono
   * anche quelle, e il giorno detto può mancare.
   */
  function match(query, topics) {
    const all = wordsIn(query);
    const ofApp = all.some(word => OF_APP.has(word));
    const { many, said: words } = told(all);
    const said = words.map(word => {
      const own = prepare(word);
      const time = TIME.has(word);
      const general = COUNT.test(word) || GENERAL.has(word) || own.roots.some(root => GENERAL.has(root));
      const everyday = time || (!ofApp && own.roots.some(root => EVERYDAY.has(root)));
      // «Come finisco più attività?» non è «più attività insieme»: con tante serve anche il verbo
      return Object.assign(own, { time, general, everyday, optional: (general && !many) || (ofApp && time) });
    });
    if (!said.length) return [];
    const need = said.filter(own => !own.optional);
    const isSure = (entry, worth) => {
      const names = said.filter(own => worth(own) >= WORTH.words);
      const lasting = names.filter(own => !own.time).length;
      if (!need.length) return lasting > 1 || (ofApp && lasting > 0);
      return need.every(own => worth(own) >= WORTH.text) && (
        said.some(own => own.general && inTitle(own, entry)) // il verbo del titolo: «usarla dal computer»
        || need.some(own => names.includes(own) && !own.everyday)
        || (lasting > 0 && said.length > 1 && names.length === said.length));
    };
    const hits = topics.flatMap(topic => topic.entries.map(entry => {
      const worths = new Map(said.map(own => [own, worthOf(own, entry)]));
      const worth = own => worths.get(own);
      const total = sum(said.map(own => (own.optional ? worth(own) / 2 : worth(own))));
      return { topic, entry, sure: isSure(entry, worth), worth: total };
    })).filter(({ sure }) => sure).sort((a, b) => b.worth - a.worth);
    return plain(hits.filter(({ worth }) => worth > hits[0].worth / 2)); // chi vale la metà parla d'altro: «dati» non è «data»
  }

  /** Quante voci si sono trovate, detto dal lettore dello schermo. */
  function countText(count) {
    if (!count) return 'Nessuna voce';
    return count === 1 ? '1 voce' : count + ' voci';
  }

  Aura.guide = { TOPICS, topicsFor, find, match, countText };
})(window.Aura = window.Aura || {});
