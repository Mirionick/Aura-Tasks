/*
 * Test delle domande sull'app (P-017, passo 17.2; specifica in docs/guida.md): js/ask.js e Aura.guide.match(). Una domanda su
 * come si fa una cosa trova la sua voce della guida; una frase di tutti i giorni, anche se comincia uguale, resta com'è e va
 * dove andava prima. Quando se ne trova una letta male, si aggiunge qui.
 */
(function () {
  'use strict';

  const { test, assert, assertEqual } = window.AuraTest;
  const { ask: K, guide: G } = window.Aura;

  const EVERYTHING = { server: true, voice: true, wide: true, browser: true };
  const topics = G.topicsFor(EVERYTHING);

  /** Che cosa ha capito: 'tutto', l'id della voce che risponde per prima, oppure null. */
  function answer(text, here = topics) {
    const asked = K.read(text, here);
    if (!asked) return null;
    return asked.all ? 'tutto' : asked.hits[0].entry.id;
  }

  /** Quelle capite male, con che cosa ha capito. */
  const wrong = (phrases, expected) => phrases.filter(text => answer(text) !== expected).map(text => text + ' → ' + answer(text));

  /* ---------- Le domande ---------- */

  const QUESTIONS = {
    frase: ['come aggiungo un\'attività?', 'come si aggiunge un\'attività?', 'posso dettare le attività?'],
    ripete: ['come creo un\'attività che si ripete?', 'come faccio a ripetere un\'attività ogni settimana?', 'come metto un compleanno?',
      'c\'è un modo per ripetere un\'attività?', 'come faccio a far ripetere una cosa tutti i giorni'],
    avviso: ['come scelgo quando avvisarmi?', 'come faccio ad avere un avviso il giorno prima?', 'come tolgo l\'avviso da un\'attività?',
      'come faccio a farmi avvisare un\'ora prima', 'come silenzio un\'attività?'],
    finisce: ['come faccio a far finire una ripetizione?', 'come ripeto un\'attività solo per dieci volte?', 'come la ripeto fino a giugno?', 'come metto la fine a una ripetizione?',
      'posso far finire una ripetizione?', 'come dico quante volte ripetere una cosa?', 'come conto le volte di una cura?',
      'come smetto di ripetere un\'attività?', 'come fermo un\'attività che si ripete?', 'come interrompo una ripetizione?'],
    scadenza: ['come metto una scadenza?', 'come aggiungo una scadenza a un\'attività?', 'cos\'è la scadenza?', 'dove vedo le attività che scadono?',
      'come dico entro quando fare una cosa?', 'come cambio la scadenza?', 'come scrivo l\'ultimo giorno utile?', 'come tolgo la scadenza?', 'posso mettere un termine?'],
    piu: ['come scrivo tante attività insieme?', 'posso incollare un elenco?', 'si possono aggiungere più attività insieme?'],
    nota: ['come aggiungo una nota?', 'dove scrivo una nota?', 'dove metto l\'indirizzo', 'come scrivo un appunto?'],
    passi: ['come divido un\'attività in passi?', 'come aggiungo i passi?', 'in che modo posso dividere un\'attività?',
      'come divido un lavoro lungo'],
    ricorda: ['come rifaccio un\'attività già fatta?', 'come riscrivo una cosa già fatta?'],
    duplica: ['come copio un\'attività?', 'come duplico un\'attività?', 'come ne faccio un\'altra uguale?', 'posso fare una copia di un\'attività?'],
    adesso: ['come scelgo cosa fare adesso?', 'come ricevo un consiglio?', 'a cosa serve l\'energia?'],
    completare: ['come completo un\'attività?', 'come segno un\'attività come fatta?', 'mi fai vedere come si completa un\'attività?'],
    domande: ['posso chiedere a Siri come si fa una cosa?', 'dove trovo la spiegazione?'],
    versione: ['come aggiorno l\'app?', 'che cosa c\'è di nuovo?', 'cosa c\'è di nuovo in Aura?', 'quali sono le novità?', 'dove trovo le novità?', 'novità',
      'cos\'è cambiato nell\'app?', 'che versione ho?', 'come faccio ad avere l\'ultima versione?', 'l\'app si aggiorna da sola?'],
    rimandare: ['come faccio a rimandare un\'attività?', 'come sposto un\'attività a domani?', 'come posso posticipare un\'attività?',
      'mi spieghi come rimandare le cose?', 'come si fa a spostare roba a domani'],
    modificare: ['come faccio a cancellare un\'attività?', 'come elimino un\'attività?', 'come cambio l\'ora di un\'attività?',
      'come faccio a cambiare il giorno?', 'come metto una durata?', 'come salto una ripetizione?'],
    insieme: ['come seleziono più attività?', 'come scelgo tante attività?', 'come si fa la selezione multipla?', 'come sposto più attività a domani?',
      'posso eliminare più attività insieme?', 'come completo tutte le attività in una volta?', 'come metto più attività in una lista?'],
    ordine: ['come cambio l\'ordine delle attività?', 'come riordino le attività?', 'come metto un\'attività in cima?', 'posso ordinare le attività come voglio?',
      'come metto le attività in ordine', 'come metto un\'attività prima di un\'altra?'],
    pari: ['come recupero le attività in ritardo?', 'come sistemo gli arretrati?', 'come mi rimetto in pari?'],
    focus: ['come faccio partire il focus?', 'come avvio un timer?', 'a cosa serve il focus?', 'come metto in pausa?', 'come si usa il pomodoro'],
    suoni: ['come metto la musica?', 'come tolgo i suoni?', 'si può usare spotify?', 'come metto le onde del mare'],
    calendario: ['dove trovo il calendario?', 'come vedo il mese?', 'che cos\'è l\'agenda?', 'come vedo le attività di domani?'],
    organizza: ['come organizzo la giornata?', 'come metto in ordine la giornata?', 'come faccio un programma per oggi'],
    'senza-data': ['come pianifico le attività senza data?', 'come faccio a dare un giorno a tutte?'],
    avvisi: ['come attivo le notifiche?', 'perché non mi arrivano le notifiche?', 'non ricevo i promemoria', 'come spengo i promemoria?'],
    buongiorno: ['come ricevo il buongiorno?', 'come cambio l\'ora del buongiorno?', 'come ricevo un riassunto al mattino?'],
    inviare: ['come mando la giornata a qualcuno?', 'come mando la lista?', 'come condivido una lista?', 'come mando la spesa su whatsapp?',
      'come stampo la lista?'],
    dividere: ['come creo una lista?', 'a cosa servono le liste?', 'come cambio il colore di una lista?', 'come si cancella una lista?'],
    spesa: ['come faccio la spesa?', 'come funziona la lista della spesa?', 'come funzionano i reparti?', 'come tolgo una cosa dalla spesa?'],
    solite: ['cosa sono le solite cose?', 'a cosa serve «le solite»?', 'come faccio a comprare sempre le stesse cose'],
    riusare: ['come riuso una lista?', 'come rimetto tutta la lista?', 'come faccio la lista della valigia'],
    chiedere: ['come chiedo ad aura', 'come faccio a parlarti?', 'come si attiva l\'intelligenza artificiale'],
    voce: ['posso parlarti a voce?', 'dove trovo il microfono?', 'come uso la voce?'],
    permessi: ['come spengo l\'assistente?', 'come do il permesso all\'assistente?', 'come tolgo i permessi'],
    siri: ['come uso siri?', 'come preparo il comando rapido?', 'vorrei sapere come si usa siri'],
    condividere: ['come condivido un articolo?', 'come condivido un link con aura?', 'come salvo un articolo da leggere'],
    claude: ['come collego claude?', 'dove trovo il codice per claude'],
    serie: ['cos\'è la serie?', 'come guadagno punti?', 'a cosa serve motivazione?', 'cosa vuol dire la fiamma?', 'spiegami i punti'],
    sfide: ['che cosa sono le sfide?', 'dove trovo le sfide?', 'spiegami le sfide'],
    obiettivo: ['come scelgo l\'obiettivo della settimana?', 'a che cosa servono le stelle?'],
    abitudini: ['dove vedo le abitudini?', 'come funzionano le abitudini?'],
    settimane: ['dove vedo com\'è andata la settimana?', 'dove trovo le statistiche?', 'dove vedo il grafico'],
    anno: ['dove vedo il riepilogo dell\'anno?', 'come rivedo il mio 2026?', 'come vedo com\'è andato l\'anno?', 'posso vedere l\'anno scorso?'],
    vacanza: ['come vado in vacanza?', 'come vado in ferie senza perdere la serie?', 'come faccio se vado in vacanza?',
      'come metto una vacanza?', 'come segno le ferie?', 'cosa succede alla serie se vado in vacanza?', 'se vado in vacanza perdo la serie?',
      'perdo la serie se vado in ferie?', 'c\'è una modalità vacanza?', 'posso sospendere le ripetizioni?', 'come metto in pausa le ripetizioni?'],
    'anno-immagine': ['come faccio un\'immagine del mio anno?', 'come mando il mio anno a un amico?', 'come condivido il mio 2026?', 'dove trovo l\'immagine da mandare?'],
    negozio: ['dove trovo il negozio?', 'come spendo i punti?', 'come riparo la serie?', 'come compro un tema?'],
    premi: ['cosa sono i premi?', 'come aggiungo un premio?', 'come riscatto un premio?'],
    cercare: ['come cerco un\'attività?', 'si può cercare?', 'come cerco nelle note'],
    completate: ['dove trovo le attività completate?', 'dove sono finite le attività completate?', 'non trovo le completate',
      'dove trovo la cronologia?'],
    annulla: ['come annullo?', 'come torno indietro?', 'come annullo una cosa fatta per sbaglio?'],
    eliminate: ['ho eliminato un\'attività per sbaglio', 'come recupero un\'attività eliminata?', 'dove trovo le attività eliminate?', 'c\'è un cestino?',
      'come ripristino un\'attività cancellata?', 'posso recuperare quello che ho cancellato?'],
    riprendere: ['come recupero la bozza?', 'come riprendo quello che stavo scrivendo?'],
    backup: ['come faccio il backup?', 'come esporto i dati?', 'come faccio a non perdere i dati se cambio telefono?'],
    privacy: ['dove sono i miei dati?', 'dove finiscono i miei dati?', 'che fine fanno i miei dati'],
    home: ['come metto l\'app sulla schermata home?', 'come installo aura sul telefono?', 'come la metto sul telefono'],
    computer: ['come uso aura sul computer?', 'come installo aura sul pc?', 'si può usare dal computer?'],
    account: ['come accedo con google?', 'come faccio il login?', 'come sincronizzo due dispositivi?', 'posso avere le stesse attività sul tablet?'],
    tema: ['come metto il tema scuro?', 'come attivo la modalità scura?', 'scusa, come si cambia il tema?'],
    trascinare: ['come sposto un\'attività con il mouse?', 'si può trascinare un\'attività?'],
    tasti: ['come vedo le scorciatoie?', 'come uso la tastiera?']
  };

  test('Domande: ognuna trova la voce che risponde, comunque la si faccia', () => {
    const misses = [].concat(...Object.keys(QUESTIONS).map(id => wrong(QUESTIONS[id], id)));
    assertEqual(misses, []);
    const known = [].concat(...topics.map(topic => topic.entries)).map(entry => entry.id);
    const never = known.filter(id => !QUESTIONS[id]);
    assertEqual(never, ['spesa-parole', 'proporre'], 'una voce nuova ha qui le sue domande');
  });

  test('Domande: con un saluto, un «non so» o senza punto interrogativo sono le stesse', () => {
    const same = ['ehi Aura, come faccio a rimandare un\'attività?', 'non so come rimandare un\'attività', 'COME RIMANDO UN\'ATTIVITA\'',
      'mi sai dire come si rimanda un\'attività', 'scusa ma come la rimando a domani?', 'ehi siri aura mi spieghi come rimandare un\'attività'];
    assertEqual(wrong(same, 'rimandare'), []);
  });

  test('Domande: chi chiede di tutto ha la guida intera', () => {
    const everything = ['che cosa sai fare?', 'cosa puoi fare per me?', 'che cosa sa fare Aura?', 'cosa posso chiederti?', 'come funzioni?',
      'come funziona l\'app?', 'come si usa questa app?', 'quali comandi capisci?', 'quali funzioni ci sono', 'aiuto', 'guida', 'apri la guida',
      'dov\'è la guida?', 'istruzioni', 'fammi vedere cosa sai fare', 'non capisco come funziona'];
    assertEqual(wrong(everything, 'tutto'), []);
  });

  test('Domande: su questo dispositivo rispondono solo le voci che ci sono', () => {
    const alone = G.topicsFor({});
    assertEqual(answer('come uso siri?', alone), null, 'senza il server Siri non c\'è: nel dubbio si tace');
    assertEqual(answer('come vedo le scorciatoie?', alone), null);
    assertEqual(answer('come faccio il backup?', alone), 'backup');
  });

  /* ---------- Le frasi di tutti i giorni ---------- */

  test('Domande: quelle sulla giornata e sulle proprie cose non sono sull\'app', () => {
    const mine = ['cosa faccio adesso?', 'cosa devo fare oggi?', 'cosa posso fare in venti minuti?', 'che cosa manca nella spesa?',
      'cosa devo comprare?', 'quando ho il dentista?', 'dov\'è la riunione di domani?', 'come va?', 'come sto andando?', 'come è andata oggi?',
      'come mai la lista è vuota?', 'come siamo messi con la spesa?', 'come vanno le abitudini?', 'come ti chiami?', 'che ore sono?',
      'quante attività ho?', 'quanti punti ho?', 'che livello sono?', 'cosa è in ritardo?', 'hai aggiunto il dentista?',
      'perché hai spostato la riunione?', 'perché non hai aggiunto il pane?', 'e il pane?', 'mostrami le attività di oggi',
      'fammi vedere le cose di domani', 'spiegami cosa devo fare domani', 'posso saltare la palestra?', 'posso spostare il dentista a giovedì?',
      'posso fare una pausa?', 'posso rimandare la riunione?', 'si può spostare la riunione?', 'dove sono le attività di domani?'];
    assertEqual(wrong(mine, null), []);
  });

  test('Domande: gli ordini e le cose da ricordare vanno dove andavano', () => {
    const orders = ['rimanda il dentista', 'sposta la riunione a domani', 'aggiungi una nota', 'ricordami di chiamare Luca',
      'ricordami come si fa la torta', 'ricordami di fare la spesa', 'latte, pane e uova nella spesa', 'ho preso il pane',
      'organizza la giornata', 'puoi aggiungere il pane?', 'puoi spostare la riunione a domani?', 'avvisami un\'ora prima del dentista',
      'cercare come si fa la pizza', 'imparare come si suona la chitarra', 'domani devo capire come funziona la caldaia',
      'leggere le istruzioni della lavatrice', 'chiedere a Marta dove trova i libri', 'comprare la guida di Roma', 'scuola guida alle 18',
      'studiare la guida turistica', 'aiutare Marco', 'aiuto Marta con i compiti', 'spiegare a Luca il progetto', 'buongiorno', 'grazie', 'sì'];
    assertEqual(wrong(orders, null), []);
  });

  test('Domande: quelle sul resto del mondo cominciano uguale, ma la guida non c\'entra', () => {
    const world = ['come faccio a dimagrire?', 'come faccio ad arrivare in stazione?', 'come faccio a studiare tutto per l\'esame?',
      'come posso aiutare Marta?', 'come posso risparmiare?', 'come si paga il bollo?', 'come prenoto un tavolo?', 'come torno in forma?',
      'come cucino il pollo?', 'come si scrive una lettera di dimissioni?', 'come tolgo una macchia di vino?', 'come cambio la ruota?',
      'come cambio lavoro?', 'come scelgo il regalo per Anna?', 'come attivo la carta?', 'come annullo la prenotazione?',
      'come cancello la prenotazione?', 'come mando un pacco a Roma?', 'come collego la stampante?', 'come collego il telefono alla macchina?',
      'come installo il condizionatore?', 'come trovo parcheggio?', 'come organizzo le vacanze?', 'come divido le spese con Luca?',
      'come finisce il film?', 'come leggo di più?', 'come uso i prossimi venti minuti?', 'dove compro il regalo?', 'dove trovo il tempo?',
      'dove trovo un idraulico?', 'dove sono le chiavi di casa?', 'dov\'è la mia agenda?', 'dov\'è Luca?', 'a cosa serve la riunione di domani?',
      'cos\'è un mutuo?', 'che cosa sono le tasse?', 'cosa significa il messaggio di Paolo?', 'che cosa regalo a mamma?',
      'non riesco a trovare le chiavi', 'non riesco a finire la relazione', 'non trovo il telefono', 'non trovo lavoro', 'non funziona il wifi',
      'non mi arriva il pacco', 'non sento Marta da mesi', 'perché non funziona la stampante?', 'perché non trovo le chiavi?',
      'c\'è un modo per dimagrire?', 'in che modo posso aiutarti?', 'spiegami la relatività', 'mi spieghi questo problema?'];
    assertEqual(wrong(world, null), []);
  });

  test('Domande: un testo vuoto, un segno o una riga lunghissima non danno fastidio', () => {
    ['', '   ', '?', '…', 'come', 'come?', 'dove', 'a cosa serve', 'come ' + 'a'.repeat(500), 'non '.repeat(120)].forEach(text => {
      assertEqual(K.read(text, topics), null, JSON.stringify(text.slice(0, 20)));
    });
    assertEqual(K.read('come rimando un\'attività?', []), null, 'senza voci');
  });

  /* ---------- Una parola sola, in «Cerca» ---------- */

  const match = text => G.match(text, topics).map(({ entry }) => entry.id);

  test('Guida in «Cerca»: il nome di una funzione trova la sua voce, le parole di tutti i giorni niente', () => {
    const names = { tema: 'tema', focus: 'focus', siri: 'siri', backup: 'backup', notifiche: 'avvisi', abitudini: 'abitudini', premi: 'premi',
      rimandare: 'rimandare', serie: 'serie', musica: 'suoni', nota: 'nota', liste: 'dividere', spesa: 'spesa', account: 'account' };
    assertEqual(Object.keys(names).filter(word => match(word)[0] !== names[word]), []);
    const everyday = ['dentista', 'palestra', 'luca', 'mamma', 'lavoro', 'casa', 'latte', 'riunione', 'bolletta', 'regalo', 'libro', 'leggere',
      'chiamare', 'studiare', 'cena', 'macchina', 'telefono', 'computer', 'viaggio', 'treno', 'oggi', 'domani', 'mattina'];
    assertEqual(everyday.filter(word => match(word).length).map(word => word + ' → ' + match(word)), []);
  });

  test('Guida in «Cerca»: ci vuole tutto quello che si è scritto, e una parola non basta a metà', () => {
    assert(match('chiamare Luca per il tema').length === 0, '«Luca» nella guida non c\'è');
    assertEqual(match('tema scuro')[0], 'tema');
    ['', 'r', 'ri', 'xyzzy'].forEach(text => assertEqual(match(text), [], text));
  });

  test('Guida in «Cerca»: si distingue una domanda dal nome di una funzione', () => {
    const sure = text => {
      const asked = K.sure(text, topics);
      return asked && [Boolean(asked.question), Boolean(asked.all), asked.hits ? asked.hits[0].entry.id : null];
    };
    assertEqual(sure('come cambio il tema?'), [true, false, 'tema']);
    assertEqual(sure('tema'), [false, false, 'tema']);
    assertEqual(sure('che cosa sai fare?'), [true, true, null]);
    assertEqual([sure('dentista'), sure('come arrivo in stazione?'), sure('')], [null, null, null]);
  });

  /* ---------- Il campo della guida ---------- */

  const search = text => {
    const { all, hits } = K.search(text, topics);
    return { all, ids: hits.map(({ entry }) => entry.id) };
  };

  test('Campo della guida: prima quelle che rispondono di sicuro, poi quelle che somigliano, ognuna una volta', () => {
    const { all, ids } = search('come faccio a mandare la lista a qualcuno?');
    assertEqual([all, ids[0]], [false, 'inviare']);
    assertEqual(new Set(ids).size, ids.length, 'nessuna due volte: ' + ids);
    assert(G.find('come faccio a mandare la lista a qualcuno?', topics).every(({ entry }) => ids.includes(entry.id)), 'non se ne perde nessuna');
    assertEqual(search('spo').ids.includes('suoni'), true, 'mentre si scrive bastano le prime lettere');
    assertEqual(search('casa').ids.includes('dividere'), true, 'qui si cerca sempre la guida: valgono anche le parole di tutti i giorni');
    assertEqual([search('xyzzy'), search('')], [{ all: false, ids: [] }, { all: false, ids: [] }]);
  });

  test('Campo della guida: a chi chiede di tutto restano tutti gli argomenti', () => {
    assertEqual([search('che cosa sai fare?'), search('aiuto')], [{ all: true, ids: [] }, { all: true, ids: [] }]);
  });

  /* ---------- Come lo dice Aura ---------- */

  test('Risposta di Aura: il testo della voce, l\'esempio e, se la cosa adesso non c\'è, quando compare', () => {
    const say = (text, there) => K.answer(K.read(text, topics), there);
    const entry = id => [].concat(...topics.map(topic => topic.entries)).find(each => each.id === id);
    const later = say('come faccio a rimandare un\'attività?', true);
    assertEqual(later.say, entry('rimandare').text);
    assertEqual(later.spoken, 'Rimandarla a domani. ' + entry('rimandare').text, 'a voce il titolo non si vede: lo dice');
    assertEqual(say('come faccio a rimandare un\'attività?', false).say, entry('rimandare').text + ' ' + entry('rimandare').when);
    assertEqual(say('come aggiungo un\'attività?', false).say,
      entry('frase').text + ' Per esempio: «dentista domani alle 15, avvisami un\'ora prima».');
    const everything = say('che cosa sai fare?', false);
    assert(everything.say === everything.spoken && /guida\.$/.test(everything.say));
    const long = topics.flatMap(topic => topic.entries).map(each => K.answer({ hits: [{ entry: each }] }, false).say).filter(text => text.length > 240);
    assertEqual(long, [], 'si leggono in un attimo');
  });

  test('Risposta di Aura a «che cosa sai fare?»: gli esempi che dà li capisce davvero', () => {
    const { say } = K.answer({ all: true }, false);
    const [task, things, day] = say.match(/«[^»]+»/g).map(text => text.slice(1, -1));
    const now = new Date(2026, 11, 17, 9, 40);
    const phrase = window.Aura.phrase.parse(task, now);
    assertEqual([phrase.title, phrase.date, phrase.time], ['Dentista', '2026-12-18', '15:00']);
    const lists = [{ id: 'spesa', name: 'Spesa', color: 'green', createdAt: 1, tick: true }];
    const order = window.Aura.spoken.read(things, { lists, items: [], tasks: [], now });
    assert(order && order.kind === 'add', JSON.stringify(order));
    assertEqual(day, 'organizza la giornata', 'quella che apre il foglio (ui-assistant.test.js)');
  });
})();
