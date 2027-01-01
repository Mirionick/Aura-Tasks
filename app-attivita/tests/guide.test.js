/*
 * Test della guida «Che cosa sa fare Aura» (P-017, passo 17.1; specifica in docs/guida.md): js/guide.js. Le voci sono
 * complete, gli esempi si capiscono davvero, su ogni dispositivo ci sono solo quelle che servono, e le domande trovano la
 * loro. I nomi dei pulsanti e i posti di «Mostrami» li controlla la CI (.github/scripts/run-frontend-tests.py).
 * "Adesso" è fisso: giovedì 17/12/2026 alle 9:40 (ora locale).
 */
(function () {
  'use strict';

  const { test, assert, assertEqual } = window.AuraTest;
  const { guide: G, phrase: PH } = window.Aura;

  const NOW = new Date(2026, 11, 17, 9, 40);
  const EVERYTHING = { server: true, voice: true, wide: true, browser: true };
  const entriesOf = topics => topics.flatMap(topic => topic.entries);
  const ids = topics => entriesOf(topics).map(entry => entry.id);
  const all = () => G.topicsFor(EVERYTHING);
  const entry = (id, here = EVERYTHING) => entriesOf(G.topicsFor(here)).find(each => each.id === id);

  /* ---------- Le voci ---------- */

  test('Guida: otto argomenti, e ogni voce ha un nome suo, un titolo e una o due frasi che si leggono in un attimo', () => {
    assertEqual(G.TOPICS.length, 8);
    const topics = G.TOPICS.map(topic => topic.id);
    assertEqual(new Set(topics).size, topics.length, 'argomenti con nomi diversi');
    const list = entriesOf(G.TOPICS);
    assertEqual(new Set(list.map(each => each.id)).size, list.length, 'voci con nomi diversi');
    assertEqual(new Set(list.map(each => each.title)).size, list.length, 'e con titoli diversi');
    G.TOPICS.forEach(({ title, hint, icon, entries }) => {
      assert(title && hint && icon && entries.length >= 4, title);
      assert(title.length <= 30 && hint.length <= 34, title + ': due righe corte');
    });
    list.forEach(({ id, title, text, when, at, mouse }) => {
      assert(title.length <= 42 && !/[.:;]$/.test(title), id + ': titolo');
      [text, mouse && mouse.text].filter(Boolean).forEach(each => {
        assert(/[.?»]$/.test(each) && each.length <= 140, id + ': ' + each.length + ' caratteri');
      });
      if (when) assert(/\.$/.test(when) && when.length <= 70, id + ': quando');
      [at, mouse && mouse.at].filter(Boolean).forEach(each => {
        assert(each.length <= 24 && !/\.$/.test(each), id + ': l\'avviso sta su una riga del telefono');
      });
    });
  });

  test('Guida: una voce che dice quando compare la cosa ha anche dove mostrarla', () => {
    entriesOf(G.TOPICS).forEach(({ id, go, when, at }) => assert(go || !(when || at), id));
  });

  test('Guida: gli esempi si capiscono, e mostrano quello che la voce promette', () => {
    const said = id => PH.parse(entry(id).say, NOW);
    const plain = said('frase');
    assertEqual([plain.title, plain.date, plain.time, plain.alert.lead, plain.left], ['Dentista', '2026-12-18', '15:00', 60, '']);
    const often = said('ripete');
    assertEqual([often.title, often.time, often.repeat], ['Palestra', '19:00', { every: 'week', days: [1, 4] }]);
    const awhile = said('finisce');
    assertEqual([awhile.title, awhile.time, awhile.repeat, awhile.left], ['Antibiotico', '08:00', { every: 'day', until: '2026-12-24' }, '']);
    const before = said('avviso');
    assertEqual([before.title, before.date, before.time], ['Volo', '2026-12-19', '09:00']);
    assert(before.alert.lead > 600 && before.alert.lead < 1000, 'la sera prima, minuti: ' + before.alert.lead);
    const limit = said('scadenza');
    assertEqual([limit.title, limit.date, limit.deadline, limit.left], ['Bolletta della luce', null, '2026-12-18', '']);
    const examples = entriesOf(G.TOPICS).filter(each => each.say).map(each => each.id);
    assertEqual(examples, ['frase', 'ripete', 'finisce', 'avviso', 'scadenza'], 'un esempio nuovo va provato qui');
  });

  /* ---------- Quello che serve su questo dispositivo ---------- */

  test('Guida: ci sono solo le voci che qui servono, e un argomento rimasto vuoto non c\'è', () => {
    assertEqual(ids(all()), ids(G.TOPICS), 'con tutto, tutte e nello stesso ordine');
    const alone = G.topicsFor({});
    assert(!alone.some(topic => topic.id === 'aura'), 'senza server non si parla con Aura');
    const missing = ids(G.TOPICS).filter(id => !ids(alone).includes(id));
    assertEqual(missing, entriesOf(G.TOPICS).filter(each => each.needs).map(each => each.id));
    ['avvisi', 'siri', 'account', 'voce', 'tasti', 'home'].forEach(id => assert(missing.includes(id), id));
    ['frase', 'rimandare', 'spesa', 'backup', 'privacy', 'tema'].forEach(id => assert(ids(alone).includes(id), id));
    const phone = ids(G.topicsFor({ server: true, browser: true }));
    assert(phone.includes('siri') && phone.includes('home') && !phone.includes('voce') && !phone.includes('trascinare'));
  });

  test('Guida: con il mouse il gesto è un altro, e cambia solo quello', () => {
    const finger = entry('rimandare');
    const mouse = entry('rimandare', { ...EVERYTHING, mouse: true });
    assert(/Scorri/.test(finger.text) && /mouse/.test(mouse.text));
    assertEqual([mouse.title, mouse.go, mouse.when], [finger.title, finger.go, finger.when]);
    assert(finger.at !== mouse.at, 'anche l\'avviso');
    const words = entriesOf(G.topicsFor({ ...EVERYTHING, mouse: true })).map(each => each.text + ' ' + (each.at || '')).join(' ');
    assert(!/scorri|tocca|tocco|dito/i.test(words.replace(/un po' la card/g, '')), 'niente dita: ' + (words.match(/.{20}(?:scorri|tocca|tocco|dito).{20}/i) || ''));
  });

  /* ---------- La ricerca ---------- */

  const answers = (question, here = EVERYTHING) => G.find(question, G.topicsFor(here)).map(hit => hit.entry.id);

  test('Guida: una domanda trova la sua voce per prima, comunque la si faccia', () => {
    const questions = {
      'come faccio a rimandare un\'attività?': 'rimandare',
      'spostare a domani': 'rimandare',
      'COME LA POSTICIPO': 'rimandare',
      'non mi arrivano le notifiche': 'avvisi',
      'attivare i promemoria': 'avvisi',
      'lista della spesa': 'spesa',
      'sincronizzare con il computer': 'account',
      'computer': 'computer',
      'tema scuro': 'tema',
      'cancellare un\'attività': 'modificare',
      'ho sbagliato, torna indietro': 'annulla',
      'ripetere ogni settimana': 'ripete',
      'aggiungere una nota': 'nota',
      'pomodoro': 'focus',
      'siri': 'siri',
      'backup': 'backup',
      'dove finiscono i miei dati': 'privacy',
      'installare sul telefono': 'home',
      'scorciatoie da tastiera': 'tasti',
      'che cosa faccio adesso': 'adesso',
      'attività in ritardo': 'pari',
      'attività senza data': 'senza-data',
      'attivita\' completate': 'completate',
      'ho saltato un giorno, la serie?': 'negozio',
      'mandare la lista a qualcuno': 'inviare'
    };
    const wrong = Object.keys(questions).filter(question => answers(question)[0] !== questions[question])
      .map(question => question + ' → ' + answers(question)[0]);
    assertEqual(wrong, []);
  });

  test('Guida: «più attività» dice che non è una sola, e serve anche che cosa farci', () => {
    const sure = query => G.match(query, all()).map(hit => hit.entry.id)[0] || null;
    const phrases = {
      'spostare un\'attività a domani': 'rimandare',
      'spostare più attività a domani': 'insieme',
      'eliminare tante attività': 'insieme',
      'completare diverse attività': 'insieme',
      'aggiungere più attività': 'piu',
      'mettere più attività in una lista': 'insieme',
      'tante attività in un giorno': 'organizza',
      'finire più attività': null,
      'più attività': null,
      'più attività fisica': null
    };
    const wrong = Object.keys(phrases).filter(query => sure(query) !== phrases[query]).map(query => query + ' → ' + sure(query));
    assertEqual(wrong, []);
    assertEqual(answers('selezionare più attività')[0], 'insieme');
  });

  test('Guida: mentre si scrive bastano le prime lettere, e gli accenti non contano', () => {
    ['rim', 'riman', 'rimand'].forEach(start => assertEqual(answers(start)[0], 'rimandare', start));
    assert(answers('mus').includes('suoni') && answers('spo').includes('suoni'));
    assertEqual(answers('attivitá da rimandàre')[0], 'rimandare');
    assertEqual(answers('notifica')[0], answers('notifiche')[0], 'al singolare e al plurale');
    assertEqual(answers('solite')[0], 'solite');
  });

  test('Guida: senza parole, o con parole che non conosce, non trova niente', () => {
    ['', '   ', '?!', 'xyzzy', 'fotosintesi clorofilliana'].forEach(text => assertEqual(answers(text), [], JSON.stringify(text)));
    assertEqual(answers('siri', {}), [], 'e nemmeno quello che qui non c\'è');
  });

  test('Guida: con tutte le parole prima che con una sola, e di ogni voce si sa l\'argomento', () => {
    const hits = G.find('colori della lista', all());
    assertEqual([hits[0].entry.id, hits[0].topic.title], ['dividere', 'Liste e spesa']);
    assert(answers('come si fa la spesa con lo zenzero').includes('spesa'), 'una parola che non conosce non nasconde le altre');
  });

  test('Guida: quante voci ha trovato, per il lettore dello schermo', () => {
    assertEqual([0, 1, 2].map(count => G.countText(count)), ['Nessuna voce', '1 voce', '2 voci']);
  });
})();
