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
          words: 'aggiungere creare inserire nuova frase voce parole impegno appuntamento evento'
        },
        {
          id: 'ripete', title: 'Farla tornare da sola',
          text: 'Ogni giorno, ogni due settimane, ogni anno. Quando la completi, Aura prepara la prossima.',
          say: 'ogni lunedì e giovedì alle 19 palestra',
          words: 'ripetere ripetizione ricorrente periodica settimana settimanale mese mensile annuale compleanno'
        },
        {
          id: 'avviso', title: 'Scegliere quando avvisarti',
          text: 'Dall\'ora esatta a un giorno prima, anche più volte. Oppure mai, con «Nessuno».',
          say: 'volo sabato alle 9, ricordamelo la sera prima',
          words: 'avviso promemoria anticipo ora prima ricordare silenziare senza'
        },
        {
          id: 'piu', title: 'Scriverne tante insieme',
          text: 'Con «Più di una» ne scrivi una per riga, o incolli un elenco già pronto.',
          go: 'many', words: 'aggiungere attività copiare importare lista molte diverse'
        },
        {
          id: 'nota', title: 'Tenerci accanto una nota',
          text: 'Il numero da chiamare, l\'indirizzo, che cosa portare. I link si aprono da lì.',
          go: 'note', words: 'aggiungere testo dettagli descrizione telefono sito pagina commento allegare'
        },
        {
          id: 'passi', title: 'Dividerla in passi',
          text: 'Una lista breve da spuntare dentro l\'attività. Nel focus vedi il passo da fare adesso.',
          go: 'steps', words: 'sottoattività parti pezzi progetto grande lunga'
        },
        {
          id: 'ricorda', title: 'Riscriverne una già fatta',
          text: 'Basta il titolo: durata, energia e lista tornano quelle dell\'ultima volta. Se ne apri una completata, «Fai di nuovo» ne prepara una uguale.',
          words: 'ricordare duplicare copiare rifare ripetere'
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
          words: 'proposta consiglio suggerimento scegliere decidere cominciare indeciso libero poco energia stanchezza'
        },
        {
          id: 'completare', title: 'Completarla',
          text: 'Scorri la card verso destra, oppure tocca il cerchio. Se ti sbagli, c\'è «Annulla».',
          mouse: { text: 'Un clic sul cerchio. Se ti sbagli, c\'è «Annulla».', at: 'È questo cerchio' },
          go: 'done', at: 'Così, verso destra', when: 'Serve almeno un\'attività in Focus.',
          words: 'spuntare finire fatta fatto terminare gesto swipe'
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
          words: 'modificare correggere ora giorno durata titolo cancellare togliere saltare sbagliata'
        },
        {
          id: 'pari', title: 'Rimettersi in pari',
          text: '«Sistemale», accanto a «In ritardo», te le mostra una alla volta: per ognuna basta un tocco.',
          mouse: { text: '«Sistemale», accanto a «In ritardo», te le mostra una alla volta: per ognuna basta un clic.' },
          go: 'catchup', when: 'Compare con almeno due attività in ritardo.',
          words: 'scadute vecchie arretrate indietro sistemare recuperare'
        },
        {
          id: 'focus', title: 'Concentrarti su una sola',
          text: 'Aprila e scegli «Inizia focus»: il tempo scorre a tutto schermo, e anche la pausa finisce da sola.',
          go: 'card', at: 'Aprila: è in fondo', when: 'Serve almeno un\'attività in Focus.',
          words: 'focus timer pomodoro concentrazione cronometro contare minuti'
        },
        {
          id: 'suoni', title: 'Musica e suoni mentre lavori',
          text: 'Le playlist si aprono nel servizio che scegli. Nel focus c\'è anche il rumore marrone; pioggia e onde sono nel negozio.',
          go: 'music', words: 'spotify apple amazon canzoni sottofondo bianco concentrazione'
        }
      ]
    },
    {
      id: 'pianificare', title: 'Pianificare', hint: 'Agenda, orari, avvisi', icon: 'calendar',
      entries: [
        {
          id: 'calendario', title: 'Vedere i giorni che vengono',
          text: 'Nell\'Agenda scegli un giorno, e uno spazio libero per riempirlo.',
          go: 'calendar', words: 'calendario mese settimana futuro domani prossimi'
        },
        {
          id: 'organizza', title: 'Mettere in ordine la giornata',
          text: '«Organizza» dà un\'ora alle attività che non ce l\'hanno, con le pause. Prima vedi il piano, poi decidi.',
          go: 'organize', when: 'Compare quando oggi c\'è un\'attività senza ora.',
          words: 'organizzare orari spazi liberi programma sistemare incastrare oggi'
        },
        {
          id: 'senza-data', title: 'Dare un giorno a quelle che non ce l\'hanno',
          text: '«Pianificale» le mostra una alla volta, con quanto è già pieno ogni giorno.',
          go: 'plan', when: 'Compare nell\'Agenda con almeno due attività senza data.',
          words: 'pianificare senza data distribuire settimana'
        },
        {
          id: 'avvisi', title: 'Ricevere gli avvisi',
          text: 'Una notifica prima delle attività con un\'ora, anche ad app chiusa. Si accende dalla campanella.',
          go: 'reminders', needs: 'server', words: 'notifiche promemoria attivare disattivare suono arrivare ricordare'
        },
        {
          id: 'buongiorno', title: 'Sapere al mattino che cosa ti aspetta',
          text: 'Il buongiorno di Aura: una notifica, all\'ora che vuoi, con le cose della giornata.',
          go: 'morning', needs: 'server', words: 'mattina riassunto sveglia oggi riepilogo'
        },
        {
          id: 'inviare', title: 'Mandarla a qualcuno',
          text: '«Invia» scrive un\'attività, una lista o una giornata come un messaggio. Lo correggi, e lo mandi con l\'app che vuoi.',
          go: 'day', when: 'È in fondo al giorno che scegli nell\'Agenda, se c\'è qualcosa.',
          words: 'inviare condividere whatsapp mail copiare spedire spesa stampare'
        }
      ]
    },
    {
      id: 'liste', title: 'Liste e spesa', hint: 'Colori, reparti, le solite cose', icon: 'tag',
      entries: [
        {
          id: 'dividere', title: 'Dividere casa, lavoro e il resto',
          text: 'Ogni lista ha il suo colore. In Focus e nell\'Agenda ne guardi una alla volta, o tutte.',
          go: 'lists', words: 'liste categorie colori progetti etichette cartelle filtrare creare nuova separare'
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
          go: 'usual', when: 'Compare dalla seconda volta che prendi la stessa cosa.', words: 'spesso frequenti abituali spesa ricordare'
        },
        {
          id: 'riusare', title: 'Riusare la stessa lista',
          text: 'Per la valigia o la palestra: «Rimettile tutte» toglie le spunte, e la lista è di nuovo pronta.',
          words: 'ricominciare viaggio vacanza daccapo'
        }
      ]
    },
    {
      id: 'aura', title: 'Parlare con Aura', hint: 'Assistente, Siri, Claude', icon: 'aura',
      entries: [
        {
          id: 'chiedere', title: 'Chiederle una mano',
          text: 'Tocca il suo volto, in Focus, e scrivi: «sposta la riunione a domani», «ho venti minuti».',
          mouse: { text: 'Un clic sul suo volto, in Focus, e scrivi: «sposta la riunione a domani», «ho venti minuti».' },
          go: 'chat', when: 'È in Focus, quando c\'è qualcosa da fare.', at: 'Sono qui', needs: 'server',
          words: 'assistente intelligenza artificiale ia ai chat parlare aiuto messaggio domanda'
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
          go: 'assistant', needs: 'server', words: 'assistente accendere spegnere attivare disattivare consenso'
        },
        {
          id: 'proporre', title: 'Farle scrivere i passi',
          text: 'Con l\'assistente acceso, tra i passi trovi «Dividi in passi». Quelli che propone li cambi come vuoi.',
          go: 'steps', needs: 'server', words: 'sottoattività dividere progetto grande automatico ia ai'
        },
        {
          id: 'siri', title: 'Dirlo a Siri',
          text: 'Con un Comando Rapido, da preparare una volta sola. Va bene anche per la spesa.',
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
          go: 'claude', needs: 'server', words: 'aggiungere connettore collegare ia ai'
        }
      ]
    },
    {
      id: 'moto', title: 'Restare in moto', hint: 'Serie, sfide, negozio, premi', icon: 'tab-motivation',
      entries: [
        {
          id: 'serie', title: 'Punti e serie',
          text: 'Ogni attività completata vale punti. La serie cresce ogni giorno in cui ne completi almeno una.',
          go: 'stats', words: 'fiamma fila record livello motivazione consecutivi'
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
          go: 'weeks', when: 'Compare dalla seconda settimana.', words: 'riassunto statistiche passato andamento scorsa grafico'
        },
        {
          id: 'negozio', title: 'Spendere i punti',
          text: 'Nel negozio ci sono colori, coriandoli e suoni, e «Ripara la serie» per quando salta un giorno.',
          go: 'shop', words: 'negozio comprare temi sfondi aspetto riparare saltato giorno cambiare'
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
          text: 'La lente in alto cerca nel titolo, nella nota, nei passi e nel nome della lista, anche tra le completate.',
          go: 'search', words: 'trovare parola ricerca'
        },
        {
          id: 'completate', title: 'Ritrovare quello che hai fatto',
          text: '«Completate», in fondo a Motivazione, le tiene tutte, giorno per giorno.',
          go: 'history', when: 'Compare dopo la prima completata.', words: 'completate storico cronologia passato archivio fatte ieri'
        },
        {
          id: 'annulla', title: 'Tornare indietro',
          text: 'Completare, rimandare, eliminare, cambiare: l\'avviso in basso ha sempre «Annulla».',
          words: 'annullare errore sbaglio ripristinare recuperare eliminata cancellata'
        },
        {
          id: 'riprendere', title: 'Riprendere quello che scrivevi',
          text: 'Se il foglio si chiude prima di salvare, «Riprendi» lo riapre com\'era. Per un giorno intero.',
          words: 'bozza perso chiuso sbaglio recuperare scritto'
        },
        {
          id: 'backup', title: 'Tenere una copia di tutto',
          text: 'Un file con attività, liste e punti, da salvare dove vuoi e da riaprire quando serve.',
          go: 'backup', words: 'backup esportare importare ripristinare dati telefono nuovo cambio'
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
          needs: 'browser', words: 'installare scaricare icona telefono schermo'
        },
        {
          id: 'computer', title: 'Usarla dal computer',
          text: 'È la stessa app, allo stesso indirizzo. Dal browser si installa come un programma.',
          go: 'computer', words: 'installare pc windows mac finestra desktop portatile'
        },
        {
          id: 'account', title: 'Le stesse attività su più dispositivi',
          text: 'Con un account Google, solo se vuoi. Senza, Aura funziona lo stesso.',
          go: 'account', needs: 'server', words: 'sincronizzare accedere accesso login entrare tablet computer telefono nuovo'
        },
        {
          id: 'tema', title: 'Chiaro o scuro',
          text: 'Aura segue il dispositivo, oppure scegli tu.',
          go: 'theme', words: 'tema notte colori aspetto cambiare dark light luminoso'
        },
        {
          id: 'trascinare', title: 'Spostare con il mouse',
          text: 'Nell\'Agenda trascini un\'attività sul giorno che vuoi. In «Settimana» scegli anche l\'ora.',
          go: 'week', needs: 'wide', words: 'drag calendario'
        },
        {
          id: 'tasti', title: 'Fare tutto dalla tastiera',
          text: 'N scrive un\'attività, C cerca, ? mostra tutte le scorciatoie.',
          go: 'keys', needs: 'wide', words: 'tasti veloce shortcut'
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
  const SMALL = new Set(('a ad al allo alla ai agli alle all in nel nello nella nei negli nelle nell di del dello della dei degli delle dell d ' +
    'da dal dallo dalla dai dagli dalle dall su sul sullo sulla sui sulle con per tra fra e ed o oppure se ma che chi cui il lo la i gli le l ' +
    'un uno una mi ti si ci vi ne io tu noi mio mia miei mie tuo tua questo questa quello quella quelle quelli non piu gia anche come cosa ' +
    'cose quando dove quale quali quanto perche c cos com dov e\' sono sia ho hai ha abbiamo faccio fai fa fare farlo farla fatto posso puoi ' +
    'puo possono potrei devo voglio vorrei vuole riesco serve servono funziona funzionano uso usa usare trovo vedo metto modo possibile ' +
    'qualcosa attivita aura app').split(' '));

  // Quello che cambia in fondo a un verbo: «rimandare», «rimandarla», «rimandando», «rimandata» e «rimandami» sono lo stesso
  const VERB = new RegExp('(?:' + [
    '[aei]r(?:e|lo|ne|gli|[ltcmv][aei]|[mtcsv]el[aeio])',
    '[ai]ndo|endo',
    '[aiu]t[aeio]',
    '[ai](?:mi|ti|ci|l[aeio]|[mt]?el[aeio])'
  ].join('|') + ')$');

  /**
   * La radice di una parola già senza accenti e minuscola; quelle corte restano intere. «Notifiche» ha quella di «notifica».
   * Senza la fine di un verbo devono restare almeno quattro lettere: «solite» non è «solo».
   */
  function stem(word) {
    if (word.length < 4) return word;
    const verb = word.replace(VERB, '');
    const root = (verb.length < 4 ? word : verb).replace(/[aeiou]+$/, '').replace(/([cg])h$/, '$1');
    return root.length < 3 ? word : root;
  }

  const wordsIn = text => S.fold(text).split(/[^\p{L}\p{N}]+/u).filter(Boolean);

  // Le parole di ogni voce, preparate una volta, con quanto valgono: di più quelle del titolo, poi quelle con cui la si cerca
  const prepared = new Map();

  function vocabulary(entry) {
    if (!prepared.has(entry.text)) {
      const parts = [[4, entry.title], [3, entry.words], [1, entry.text + ' ' + (entry.say || '')]];
      prepared.set(entry.text, parts.flatMap(([worth, text]) => wordsIn(text).map(word => ({ worth, word, root: stem(word) }))));
    }
    return prepared.get(entry.text);
  }

  /** Quanto vale una parola per una voce, 0 se non c'è: di più se è proprio lei, di meno se ne è solo l'inizio (si sta scrivendo). */
  function worthOf(word, entry) {
    const root = stem(word);
    const share = known => {
      if (known.word === word) return 1.5;
      if (known.root === root) return 1;
      return word.length > 2 && known.word.startsWith(word) ? 0.5 : 0;
    };
    return Math.max(0, ...vocabulary(entry).map(known => known.worth * share(known)));
  }

  /**
   * Le voci di `topics` che rispondono a `query`, dalla più vicina: [{ topic, entry }]. Quelle con tutte le parole; se non ce
   * ne sono, quelle che ne hanno di più, nel titolo o tra quelle con cui si cercano. Senza parole non trova niente.
   */
  function find(query, topics) {
    const all = wordsIn(query);
    const said = all.filter(word => !SMALL.has(word));
    const words = said.length ? said : all;
    if (!words.length) return [];
    const found = topics.flatMap(topic => topic.entries.map(entry => {
      const worths = words.map(word => worthOf(word, entry));
      return { topic, entry, hits: worths.filter(Boolean).length, worth: worths.reduce((sum, worth) => sum + worth, 0), best: Math.max(...worths) };
    })).filter(({ hits }) => hits > 0);
    const full = found.filter(({ hits }) => hits === words.length);
    return (full.length ? full : found.filter(({ best }) => best >= 3))
      .sort((a, b) => b.hits - a.hits || b.worth - a.worth)
      .map(({ topic, entry }) => ({ topic, entry }));
  }

  /** Quante voci si sono trovate, detto dal lettore dello schermo. */
  function countText(count) {
    if (!count) return 'Nessuna voce';
    return count === 1 ? '1 voce' : count + ' voci';
  }

  Aura.guide = { TOPICS, topicsFor, find, countText };
})(window.Aura = window.Aura || {});
