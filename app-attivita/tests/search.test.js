/*
 * Test di «Cerca» (js/search.js, P-010 passo 10.2; specifica in docs/cerca.md): che cosa si trova, in che ordine, le parti
 * in evidenza, il pezzo di nota o il passo, le parole della pagina e 5.000 attività. "Adesso" è fisso: giovedì 24/12/2026
 * alle 15:00 (ora locale).
 */
(function () {
  'use strict';

  const { test, assert, assertEqual } = window.AuraTest;
  const { search: S } = window.Aura;

  const NOW = new Date(2026, 11, 24, 15, 0);
  const at = (day, hour) => new Date(2026, 11, day, hour).getTime();

  let created = 0;
  function task(id, fields) {
    return { id, title: id, duration: 30, energy: 'medium', date: null, time: null, done: false, createdAt: ++created, completedAt: null, ...fields };
  }

  const steps = (...titles) => titles.map((title, index) => ({ id: 'aaaaaaa' + index, title, done: false }));

  /** Gli id trovati: «da fare | completate». */
  function found(tasks, query) {
    const { open, done } = S.find(tasks, query);
    return [open, done].map(list => list.map(item => item.id).join(' ')).join(' | ');
  }

  /** I pezzi di un testo, con le parti in evidenza tra parentesi quadre e gli spazi che non vanno a capo come gli altri. */
  const show = parts => parts.map(part => (part.hit ? '[' + part.text + ']' : part.text)).join('').replace(/\u00a0/g, ' ');
  const marked = (text, query) => show(S.parts(text, S.wordsOf(query)));
  const pieces = (item, query) => S.pieces(item, S.wordsOf(query)).map(piece => piece.kind + ': ' + show(piece.parts));

  /* ---------- Che cosa si trova ---------- */

  test('Cerca: maiuscole, accenti e tipo di apostrofo non contano', () => {
    assertEqual(S.fold('Perché l’Aia, CITTÀ'), 'perche l\'aia, citta');
    assertEqual(S.fold('perche\u0301'), 'perche', 'anche con l\'accento staccato dalla lettera');
    const tasks = [task('uno', { title: 'Caffè all’università' }), task('due', { title: 'CAFFE al bar' })];
    ['caffe', 'CAFFÈ', 'caffe\u0300'].forEach(query => assertEqual(found(tasks, query), 'uno due | ', query));
    ['all\'univ', 'all’univ', 'all‘univ', 'all`univ'].forEach(query => assertEqual(found(tasks, query), 'uno | ', query));
    assertEqual(found([task('tre', { title: 'Rivedere l\'accordo' })], 'l’accordo'), 'tre | ', 'e al contrario');
  });

  test('Cerca: anche a metà di una parola, e tutte le parole in qualunque ordine', () => {
    const tasks = [task('uno', { title: 'Telefonare al dentista' }), task('due', { title: 'Dentifricio' }), task('tre', { title: 'Studente' })];
    assertEqual(found(tasks, 'den'), 'uno due tre | ');
    assertEqual(found(tasks, 'dent tel'), 'uno | ');
    assertEqual(found(tasks, '  dentista   telefonare '), 'uno | ', 'gli spazi in più non contano');
    assertEqual(found(tasks, 'dentista bar'), ' | ', 'una parola che non c\'è: niente');
    assertEqual(S.wordsOf('Casa casa CASÀ mare'), ['casa', 'mare'], 'ogni parola una volta');
  });

  test('Cerca: ogni parola nel titolo, nella nota o in un passo, anche in posti diversi', () => {
    const tasks = [task('visita', { title: 'Visita', note: 'Portare gli esami\nPiazza Verdi', steps: steps('Prenotare', 'Parcheggio') }), task('museo', { title: 'Museo' })];
    ['esami', 'parcheggio', 'visita verdi prenotare', 'PIAZZA esàmi'].forEach(query => assertEqual(found(tasks, query), 'visita | ', query));
    ['esamipiazza', 'visitaportare', 'prenotareparcheggio'].forEach(query => assertEqual(found(tasks, query), ' | ', query + ': un testo e il successivo non si uniscono'));
  });

  test('Cerca: senza parole non trova niente, e oltre 100 caratteri non legge', () => {
    const tasks = [task('uno')];
    ['', '   ', '\u0301'].forEach(query => assertEqual(S.find(tasks, query), { words: [], open: [], things: [], done: [] }, JSON.stringify(query)));
    assertEqual(S.wordsOf('a'.repeat(98) + ' bcd'), ['a'.repeat(98), 'b']);
  });

  /* ---------- L'ordine ---------- */

  test('Cerca: da fare, prima quelle con tutte le parole nel titolo; poi per giorno e ora, senza giorno in fondo', () => {
    const tasks = [
      task('nota-ieri', { note: 'casa', date: '2026-12-23' }),
      task('titolo-senza', { title: 'casa' }),
      task('titolo-domani', { title: 'casa', date: '2026-12-25' }),
      task('titolo-oggi', { title: 'casa', date: '2026-12-24' }),
      task('titolo-oggi-alle-9', { title: 'casa', date: '2026-12-24', time: '09:00' }),
      task('titolo-ieri', { title: 'casa', date: '2026-12-23' }),
      task('titolo-senza-dopo', { title: 'casa' }),
      task('passo-oggi', { steps: steps('casa'), date: '2026-12-24' }),
      task('nota-senza', { note: 'casa' })
    ];
    assertEqual(found(tasks, 'casa'), 'titolo-ieri titolo-oggi-alle-9 titolo-oggi titolo-domani titolo-senza titolo-senza-dopo nota-ieri passo-oggi nota-senza | ');
    const halves = [task('meta', { title: 'casa', note: 'mare', date: '2026-12-01' }), task('tutte', { title: 'mare casa', date: '2026-12-30' })];
    assertEqual(found(halves, 'casa mare'), 'tutte meta | ', 'una parola sola nel titolo non basta per stare davanti');
  });

  test('Cerca: completate dalla più recente, anche se la parola è nella nota', () => {
    const tasks = [
      task('vecchia', { title: 'casa', done: true, completedAt: at(1, 10) }),
      task('nota-ieri', { note: 'casa', done: true, completedAt: at(23, 10) }),
      task('oggi', { title: 'casa', done: true, completedAt: at(24, 10) }),
      task('senza-istante', { title: 'casa', done: true, completedAt: null }),
      task('da-fare', { title: 'casa' })
    ];
    assertEqual(found(tasks, 'casa'), 'da-fare | oggi nota-ieri vecchia senza-istante');
  });

  test('Cerca: le completate con lo stesso titolo stanno in una riga, con l\'ultima davanti', () => {
    const done = (id, title, at, fields) => task(id, { title, done: true, completedAt: at, ...fields });
    const rows = (tasks, query) => {
      const { words, done: found } = S.find(tasks, query);
      return S.grouped(found, words).map(row => [row.task.id].concat(row.others.map(other => other.id)).join(' '));
    };
    const gym = [done('a', 'Palestra', 10), done('b', 'Palestra', 30), done('c', 'PALÈSTRA', 20), done('d', 'Palestra nuova', 25)];
    assertEqual(rows(gym, 'palestra'), ['b c a', 'd'], 'maiuscole e accenti non contano; un titolo diverso ha la sua riga');
    // La parola è nella nota: si vede il pezzo della nota, quindi stanno insieme solo quelle con la stessa
    const luca = [done('a', 'Riunione', 10, { note: 'Con Luca: ferie' }), done('b', 'Riunione', 30, { note: 'Con Luca: budget' }), done('c', 'Riunione', 20, { note: 'Con Luca: ferie' })];
    assertEqual(rows(luca, 'luca'), ['b', 'c a']);
    assertEqual(rows(luca, 'riunione'), ['b c a'], 'nel titolo c\'è tutto: una riga');
    assertEqual(rows(gym, ''), []);
  });

  test('Cerca: un\'attività modificata si trova con i testi nuovi', () => {
    const before = task('uno', { title: 'Dentista', note: 'via Roma' });
    assertEqual(found([before], 'roma'), 'uno | ');
    const after = { ...before, title: 'Oculista', note: 'via Milano' };
    assertEqual(found([after], 'roma'), ' | ');
    assertEqual(found([after], 'oculista milano'), 'uno | ');
  });

  test('Cerca: con 5.000 attività i testi si preparano una volta sola, non a ogni lettera', () => {
    let reads = 0;
    const tasks = Array.from({ length: 5000 }, (_, index) => {
      const item = task('t' + index, { done: index % 2 === 1, completedAt: index % 2 === 1 ? at(1, 10) + index : null });
      const note = 'nota ' + index;
      Object.defineProperty(item, 'note', { enumerable: true, get: () => { reads++; return note; } });
      return item;
    });
    const first = S.find(tasks, 'n');
    assertEqual([first.open.length, first.done.length], [2500, 2500]);
    const once = reads;
    assert(once >= 5000, 'alla prima lettera legge tutte le note');
    assertEqual(found(tasks, 'nota 4998'), 't4998 | ');
    assertEqual(found(tasks, 'nota 4999'), ' | t4999');
    assertEqual(reads, once, 'poi non le rilegge');
  });

  /* ---------- L'evidenza ---------- */

  test('Cerca: in evidenza i caratteri giusti, con accenti e apostrofi', () => {
    assertEqual(marked('Perché no? PERCHÉ sì', 'perche'), '[Perché] no? [PERCHÉ] sì');
    assertEqual(marked('perche\u0301 no', 'che'), 'per[che\u0301] no', 'l\'accento staccato resta con la sua lettera');
    assertEqual(marked('Dell’auto', 'l\'a'), 'Del[l’a]uto');
    assertEqual(marked('İstanbul e Roma', 'roma'), 'İstanbul e [Roma]', 'una maiuscola che in minuscolo è più lunga non sposta il resto');
    assertEqual(marked('Dentista', 'zzz'), 'Dentista');
  });

  test('Cerca: in evidenza ogni volta che c\'è, e le parole che si toccano o si sovrappongono sono una parte sola', () => {
    assertEqual(marked('Pane e pan di Spagna', 'pan'), '[Pan]e e [pan] di Spagna');
    assertEqual(marked('Telefonare', 'tele fon'), '[Telefon]are');
    assertEqual(marked('Dentista', 'denti tista'), '[Dentista]');
    assertEqual(marked('Dentista', 'dentista den'), '[Dentista]');
  });

  test('Cerca: un\'emoji fatta di più segni non si divide', () => {
    assertEqual(marked('Festa 👩‍💻 e 👨‍👩‍👧', '👩'), 'Festa [👩‍💻] e [👨‍👩‍👧]');
    assertEqual(marked('Ciao 👋🏽 bella', '👋'), 'Ciao [👋🏽] bella');
    assertEqual(marked('Italia 🇮🇹 e Francia 🇫🇷', '🇮🇹'), 'Italia [🇮🇹] e Francia 🇫🇷');
    assertEqual(marked('Amo ❤️ tutto', '❤'), 'Amo [❤️] tutto');
  });

  test('Cerca: i pezzi in evidenza, messi insieme, sono sempre il testo di partenza', () => {
    const texts = ['Perché l’Aia? 👩‍💻', 'e\u0301e\u0301e\u0301', 'İİ ı ß Ω', '\u0301 inizia con un accento', '한글 텍스트', 'a\ud83d b', ''];
    texts.forEach(text => ['e', 'a', '👩', 'ss', '글', 'i'].forEach(query => {
      const parts = S.parts(text, S.wordsOf(query));
      assertEqual(parts.map(part => part.text).join(''), text, text + ' con ' + query);
      assert(parts.every(part => part.text), 'nessun pezzo vuoto');
    }));
  });

  test('Cerca: con le sole lettere latine l\'evidenza si trova in fretta, e nello stesso posto', () => {
    // La strada breve vale perché nel confronto ognuno di questi caratteri resta uno (PLAIN in search.js)
    const codes = Array.from({ length: 0x250 }, (_, code) => code).concat(Array.from({ length: 0x18 }, (_, code) => 0x2010 + code), 0x20ac);
    assertEqual(codes.filter(code => S.fold(String.fromCharCode(code)).length !== 1), []);
    // Con un'emoji in fondo il testo passa dalla strada lunga: i posti devono essere gli stessi
    ['Perché l’Aia? È già così…', 'İstanbul, Åre e Łódź', 'aaaa', 'Latte · Uova – «pane»', ''].forEach(text => ['e', 'a', 'l\'a', 'i', 'cosi', 'uova pane', '«'].forEach(query => {
      const words = S.wordsOf(query);
      assertEqual(S.ranges(text, words), S.ranges(text + ' 🎉', words), text + ' con ' + query);
    }));
  });

  /* ---------- Il pezzo di nota, o il passo ---------- */

  test('Cerca: una nota corta si vede intera, su una riga', () => {
    const item = task('Spesa', { note: 'Latte\nUova\n\nPane integrale' });
    assertEqual(pieces(item, 'uova'), ['note: Latte · [Uova] · Pane integrale']);
    assertEqual(S.pieces(item, ['uova'])[0].parts[0].text, 'Latte\u00a0· ', 'su due righe nessuna comincia con il puntino');
    assertEqual(pieces(task('Visita', { note: 'Portare gli esami.\nChiedere del parcheggio' }), 'esami'),
      ['note: Portare gli [esami]. Chiedere del parcheggio'], 'dopo un punto, uno spazio');
  });

  test('Cerca: di una nota lunga il pezzo intorno alla parola, tagliato tra due parole', () => {
    const note = 'Portare gli esami del sangue e la tessera sanitaria. Chiedere della pillola nuova al dottor Rossi, che riceve solo il lunedì mattina dalle nove alle undici. Il parcheggio è in via Verdi';
    const item = task('Visita', { note });
    assertEqual(pieces(item, 'esami'), ['note: Portare gli [esami] del sangue e la tessera sanitaria. Chiedere della pillola …']);
    assertEqual(pieces(item, 'pillola'), ['note: … sanitaria. Chiedere della [pillola] nuova al dottor Rossi, che riceve solo il lunedì mattina …']);
    assertEqual(pieces(item, 'verdi'), ['note: … Il parcheggio è in via [Verdi]']);
    assertEqual(pieces(item, 'verdi esami'), ['note: Portare gli [esami] del sangue e la tessera sanitaria. Chiedere della pillola … Il parcheggio è in via [Verdi]'],
      'due parole lontane: due pezzi, nell\'ordine della nota');
    assertEqual(pieces(item, 'esami sangue'), ['note: Portare gli [esami] del [sangue] e la tessera sanitaria. Chiedere della pillola …'],
      'due parole vicine: un pezzo solo');
  });

  test('Cerca: in un indirizzo lungo il pezzo si taglia dove capita, mai a metà di un\'emoji', () => {
    const [piece] = S.pieces(task('Link', { note: 'x'.repeat(80) + 'ricetta' + 'y'.repeat(200) }), ['ricetta']);
    assertEqual(show(piece.parts), '… ' + 'x'.repeat(30) + '[ricetta]' + 'y'.repeat(60) + ' …');
    const [faces] = S.pieces(task('Facce', { note: '👩‍💻'.repeat(40) + 'ricetta' + '👩‍💻'.repeat(40) }), ['ricetta']);
    const [before, after] = show(faces.parts).split('[ricetta]');
    assert(/^… (👩‍💻)+$/u.test(before) && /^(👩‍💻)+ …$/u.test(after), 'emoji intere: ' + show(faces.parts));
  });

  test('Cerca: il pezzo c\'è solo per le parole che non sono nel titolo, dal posto che ne ha di più', () => {
    const item = task('Visita dentista', { note: 'Il dentista riceve in via Roma', steps: steps('Prenotare', 'Portare gli esami in via Roma') });
    assertEqual(pieces(item, 'dentista'), [], 'nel titolo: niente sotto, anche se è pure nella nota');
    assertEqual(pieces(item, 'prenotare'), ['step: [Prenotare]']);
    assertEqual(pieces(item, 'roma'), ['note: Il dentista riceve in via [Roma]'], 'a pari parole, la nota');
    assertEqual(pieces(item, 'roma esami'), ['step: Portare gli [esami] in via [Roma]'], 'tutte e due nello stesso passo');
    assertEqual(pieces(item, 'dentista roma'), ['note: Il [dentista] riceve in via [Roma]'], 'nel pezzo sono in evidenza tutte');
    assertEqual(pieces(item, 'riceve prenotare'), ['note: Il dentista [riceve] in via Roma', 'step: [Prenotare]'], 'in due posti: due pezzi');
    const many = task('Tante', { steps: steps('uno', 'due', 'tre', 'quattro') });
    assertEqual(pieces(many, 'uno due tre quattro'), ['step: [uno]', 'step: [due]', 'step: [tre]'], 'al massimo tre');
  });

  /* ---------- Le parole della pagina ---------- */

  test('Cerca: quando è un\'attività, e se è già passata', () => {
    const when = fields => {
      const { text, late } = S.when(task('x', fields), NOW);
      return text + (late ? ' (in ritardo)' : '');
    };
    assertEqual(when({ date: '2026-12-24', time: '18:00' }), 'Oggi · 18:00');
    assertEqual(when({ date: '2026-12-24', time: '10:00' }), 'Oggi · 10:00 (in ritardo)');
    assertEqual(when({ date: '2026-12-24' }), 'Oggi');
    assertEqual(when({ date: '2026-12-25' }), 'Domani');
    assertEqual(when({ date: '2026-12-23', time: '10:00' }), 'Ieri · 10:00 (in ritardo)');
    assertEqual(when({}), 'Senza data');
    assertEqual(when({ done: true, completedAt: at(24, 9), date: '2026-12-20' }), 'Completata oggi', 'conta quando è stata fatta');
    assertEqual(when({ done: true, completedAt: at(23, 23) }), 'Completata ieri');
    assertEqual(when({ done: true, completedAt: null }), 'Completata');
    assert(/^Completata \S+ 3 nov/.test(when({ done: true, completedAt: new Date(2026, 10, 3, 12).getTime() })), 'più indietro, il giorno');
  });

  test('Cerca: un risultato pronto da disegnare, con quello che dice il lettore dello schermo', () => {
    const item = task('visita', { title: 'Visita', date: '2026-12-23', time: '10:00', note: 'Portare gli esami.\nVia Roma,', steps: steps('Prenotare') });
    const hit = S.describe(item, S.wordsOf('vis esami preno'), NOW);
    assertEqual([hit.id, hit.done, show(hit.title), hit.when, hit.late], ['visita', false, '[Vis]ita', 'Ieri · 10:00', true]);
    assertEqual(hit.pieces.map(piece => piece.kind), ['note', 'step']);
    assertEqual(hit.label, 'Visita, in ritardo, ieri alle 10:00. Nella nota: Portare gli esami. Via Roma. Nel passo: Prenotare');
    const gym = S.describe(task('palestra', { title: 'Palestra', done: true, completedAt: at(23, 19) }), ['pal'], NOW, 12);
    assertEqual([gym.when, gym.label], ['Completata ieri', 'Palestra, completata 12 volte, l\'ultima ieri'], 'una riga per 12 volte');
    assertEqual(S.describe(task('x', { title: 'Palestra', done: true, completedAt: at(23, 19) }), ['pal'], NOW).label, 'Palestra, completata ieri');
    const long = S.describe(task('Lunga', { note: 'uno '.repeat(30) + 'ricetta ' + 'due '.repeat(30) }), ['ricetta'], NOW);
    assert(!long.label.includes('…') && long.label.includes('uno ricetta due'), 'senza i puntini: ' + long.label);
  });

  test('Cerca: quanti risultati, e che cosa dire quando non ce ne sono', () => {
    assertEqual(S.countText(3, 1), '3 da fare, 1 completata');
    assertEqual(S.countText(0, 2), '2 completate');
    assertEqual(S.countText(1, 0), '1 da fare');
    assertEqual(S.countText(0, 0), 'Nessun risultato');
    assertEqual([S.countText(1, 0, 0, 2), S.countText(0, 0, 0, 1)], ['1 da fare, 2 nella guida', '1 nella guida'], 'con le voci della guida (P-017)');
    assertEqual([S.countText(0, 2, 0, 1, 1), S.countText(0, 0, 0, 0, 3)], ['2 completate, 1 eliminata di recente, 1 nella guida', '3 eliminate di recente'], 'con quelle eliminate (P-019)');
    assertEqual(S.timesText(12, 'Palestra'), { text: '12 volte', label: '12 volte, mostra le altre 11 di «Palestra»' });
    assertEqual(S.timesText(2, 'Palestra').label, '2 volte, mostra l\'altra di «Palestra»');
    assertEqual(S.noneText('  denx ', ['denx']), { title: 'Nessuna attività con «denx»', hint: 'Prova con meno lettere, o con un\'altra parola.' });
    assertEqual(S.noneText('a  b', ['a', 'b']).hint, 'Cerco le attività che hanno tutte le parole: prova con una sola.');
  });

  /* ---------- Il nome di una lista (P-013, passo 13.2) ---------- */

  const LISTS = [{ id: 'lavoro', name: 'Lavoro', color: 'blue', createdAt: 1 }, { id: 'casa', name: 'Casa mia', color: 'boh', createdAt: 2 }];

  test('Cerca: il nome di una lista trova le sue attività, dopo quelle con la parola nel titolo', () => {
    const tasks = [
      task('preventivo', { list: 'lavoro', date: '2026-12-24' }), task('Lavoro a maglia', {}), task('email', { list: 'lavoro', done: true, completedAt: at(23, 9) }),
      task('latte', { list: 'casa' }), task('orfana', { list: 'eliminata' })
    ];
    const seen = (query, lists = LISTS) => {
      const { open, done } = S.find(tasks, query, lists);
      return [open, done].map(list => list.map(item => item.id).join(', ')).join(' | ');
    };
    assertEqual(seen('LAVORÒ'), 'Lavoro a maglia, preventivo | email');
    assertEqual(seen('lav prev'), 'preventivo | ', 'una parola nella lista e una nel titolo');
    assertEqual(seen('casa mia'), 'latte | ');
    assertEqual(seen('mia lavoro'), ' | ', 'due liste insieme non trovano niente');
    assertEqual(seen('eliminata'), ' | ');
    assertEqual(seen('lavoro', []), 'Lavoro a maglia | ', 'senza liste, come sempre');
    assertEqual(seen('ufficio', [{ ...LISTS[0], name: 'Ufficio' }]), 'preventivo | email', 'una lista che ha cambiato nome');
  });

  test('Cerca: il risultato dice la lista solo se la parola sta lì', () => {
    const item = task('Preventivo', { list: 'lavoro', note: 'Da mandare al capo del lavoro' });
    const seen = (query, list = LISTS[0]) => S.pieces(item, S.wordsOf(query), list).map(piece => piece.kind + (piece.color ? ' ' + piece.color : '') + ': ' + show(piece.parts));
    assertEqual(seen('preventivo'), []);
    assertEqual(seen('lavoro'), ['note: Da mandare al capo del [lavoro]'], 'a pari parole viene prima la nota');
    assertEqual(S.pieces({ ...item, note: undefined }, ['lav'], LISTS[0]), [{ kind: 'list', parts: [{ text: 'Lav', hit: true }, { text: 'oro', hit: false }], color: 'blue' }]);
    assertEqual(S.pieces(task('Latte', { list: 'casa' }), ['casa'], LISTS[1])[0].color, 'blue', 'un colore di una versione più nuova');
    const hit = S.describe({ ...item, note: undefined }, ['lavoro'], NOW, 1, LISTS[0]);
    assertEqual(hit.label, 'Preventivo, senza data. Nella lista: Lavoro');
  });
})();
