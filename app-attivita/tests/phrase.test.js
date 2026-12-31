/*
 * Test di js/phrase.js (P-010, passo 10.4; specifica in docs/condividi.md): i link e i testi lunghi di una frase vanno nella
 * nota, e quello che arriva da «Condividi» di un'altra app o da un link «?add=» riempie il foglio. "Adesso" è fisso: giovedì
 * 17/12/2026 alle 9:40 (ora locale).
 */
(function () {
  'use strict';

  const { test, assert, assertEqual } = window.AuraTest;
  const { phrase: PH, note: NT, nlp, tasks: T } = window.Aura;

  const NOW = new Date(2026, 11, 17, 9, 40);
  const LINK = 'https://www.ilpost.it/2026/12/24/presepe/';
  const parse = (text, note) => PH.parse(text, NOW, note === undefined ? undefined : { note });
  const share = given => PH.share(given, NOW);
  const LONG = 'ricordati di chiamare l\'idraulico per la perdita del rubinetto in cucina e chiedere anche se può passare a ' +
    'vedere la caldaia, che da ieri fa rumore domani alle 10';

  /** [titolo, nota] di una frase, o di quello che si condivide. */
  const both = ({ title, note }) => [title, note];

  /* ---------- Una frase con un link ---------- */

  test('Frase: un link va nella nota, il resto si capisce come sempre', () => {
    const said = parse('domani alle 10 leggere ' + LINK + ' 30 min');
    assertEqual(both(said), ['Leggere', LINK]);
    assertEqual([said.date, said.time, said.duration, said.links, said.left, said.whole], ['2026-12-18', '10:00', 30, 1, '', false]);
    assertEqual(both(parse('ogni lunedì newsletter www.ilpost.it')), ['Newsletter', 'www.ilpost.it']);
    assertEqual(parse('ogni lunedì newsletter www.ilpost.it').repeat, { every: 'week', days: [1] });
  });

  test('Frase: senza link e di lunghezza normale è quella di Aura.nlp, e la nota non cambia', () => {
    ['', '   ', 'domani', 'Chiamare Sara domani alle 10', 'spesa 30 min energia bassa', 'ogni giorno alle 8 acqua', 'x', 'a@b, c/d (e) «f»',
      'http non è un indirizzo', 'vai su www', 'javascript:alert(1)', 'x'.repeat(120)].forEach(text => {
      const plain = nlp.parseTaskText(text.replace(/\s+/g, ' ').trim(), NOW);
      const said = parse(text);
      Object.keys(plain).forEach(key => assertEqual(said[key], plain[key], JSON.stringify(text) + ' ' + key));
      assertEqual([said.note, said.added, said.links, said.left, said.whole], ['', '', 0, '', false], text);
      assertEqual(parse(text, 'Citofono 12').note, 'Citofono 12', text);
    });
  });

  test('Frase: se resta solo il link, il titolo dice di che sito è', () => {
    assertEqual(both(parse(LINK)), ['Link di ilpost.it', LINK]);
    const later = parse('domani alle 10 ' + LINK);
    assertEqual([later.title, later.date, later.time], ['Link di ilpost.it', '2026-12-18', '10:00']);
    assertEqual(parse('- ' + LINK + ' …').title, 'Link di ilpost.it', 'dei segni da soli non sono un titolo');
    assertEqual(parse('👩‍🍳 ' + LINK).title, '👩‍🍳', 'un\'emoji sì');
    assertEqual(parse(LINK + ' https://www.trenitalia.com/orari').title, 'Link di ilpost.it', 'il primo');
  });

  test('Frase: via i segni che legavano il link al resto', () => {
    const titles = {
      ['leggi questo articolo: ' + LINK]: 'Leggi questo articolo',
      ['Presepe vivente - ' + LINK]: 'Presepe vivente',
      ['Presepe vivente | ' + LINK]: 'Presepe vivente',
      [LINK + ' - Presepe vivente']: 'Presepe vivente',
      ['guarda (' + LINK + ') e rispondi a Sara']: 'Guarda e rispondi a Sara',
      ['guarda «' + LINK + '» con Sara']: 'Guarda con Sara',
      ['leggi ' + LINK + ', poi scrivi a Marco']: 'Leggi, poi scrivi a Marco',
      ['Guarda il video su ' + LINK]: 'Guarda il video',
      ['Rispondere su ' + LINK + ' a Marco']: 'Rispondere su a Marco', // in mezzo «su» resta: non si sa di chi è
      ['Riunione (sala 3) ' + LINK]: 'Riunione (sala 3)',
      ['prima https://a.it/1 e dopo https://b.it/2']: 'Prima e dopo'
    };
    Object.keys(titles).forEach(text => assertEqual(parse(text).title, titles[text], text));
  });

  test('Frase: più link vanno nella nota uno per riga, e lo stesso una volta sola', () => {
    const said = parse('confrontare https://a.it/1 e https://b.it/2 con https://a.it/1');
    assertEqual([said.note, said.links], ['https://a.it/1\nhttps://b.it/2', 2]);
  });

  test('Frase: un indirizzo che non è un link da aprire resta nel titolo', () => {
    assertEqual(both(parse('javascript:alert(1) da provare')), ['Javascript:alert(1) da provare', '']);
    const tricky = 'https://banca.it' + '@truffa.example/entra';
    assertEqual(both(parse('vedere ' + tricky)), ['Vedere ' + tricky, ''], 'con un nome prima del sito non dice dove porta davvero');
  });

  /* ---------- Una frase detta prima ---------- */

  test('Frase: una detta ieri si conta da ieri, ma una ripetizione comincia da oggi', () => {
    const yesterday = new Date(NOW.getTime() - 24 * 60 * 60 * 1000);
    const heard = text => { const r = PH.parse(text, yesterday, { today: '2026-12-17' }); return [r.title, r.date, r.time, r.repeat]; };
    assertEqual(heard('domani alle 10 dentista'), ['Dentista', '2026-12-17', '10:00', null], '«domani», detto ieri, è oggi');
    assertEqual(heard('stasera cinema'), ['Cinema', '2026-12-16', '20:00', null], 'una sera già passata resta quella: si vede e si cambia');
    assertEqual(heard('ogni giorno alle 21 leggere'), ['Leggere', '2026-12-17', '21:00', { every: 'day' }]);
    assertEqual(heard('ogni mercoledì calcetto'), ['Calcetto', '2026-12-23', null, { every: 'week', days: [3] }], 'ieri era mercoledì: il prossimo');
    assertEqual(heard('ogni venerdì calcetto'), ['Calcetto', '2026-12-18', null, { every: 'week', days: [5] }]);
  });

  test('Frase: il giorno già scelto nel foglio resta, se la frase non ne dice un altro', () => {
    const on = text => { const r = PH.parse(text, NOW, { today: '2026-12-17', chosen: '2026-12-24' }); return [r.title, r.date, r.time, r.note]; };
    assertEqual(on('cena alle 20'), ['Cena', '2026-12-24', '20:00', '']);
    assertEqual(on('domani alle 20 cena'), ['Cena', '2026-12-18', '20:00', '']);
    assertEqual(on('cena'), ['Cena', null, null, ''], 'niente da scrivere: il foglio tiene il suo giorno');
    assertEqual(on('prenotare alle 11 https://ilpost.it/a'), ['Prenotare', '2026-12-24', '11:00', 'https://ilpost.it/a']);
  });

  test('Frase: gli esempi nel campo vuoto sono tutti diversi e si capiscono tutti', () => {
    const seen = Array.from({ length: 14 }, (_, n) => PH.example(n));
    assertEqual([seen[0], new Set(seen).size, seen.slice(7)], ['domani alle 10 dentista', 7, seen.slice(0, 7)], 'finiti, ricominciano');
    seen.forEach(text => {
      const said = parse(text);
      assert(said.title && (said.date ? said.time || said.repeat : said.deadline) && said.title.length < text.length, text);
    });
  });

  /* ---------- Le liste (P-013, passo 13.3) ---------- */

  const LISTS = ['Casa', 'Lavoro', 'Spesa'].map(name => ({ id: name, name }));

  test('Frase: una lista che c\'è si capisce anche con un link o una frase lunga; una che non c\'è resta scritta', () => {
    const on = text => { const said = PH.parse(text, NOW, { lists: LISTS }); return [said.title, said.list, said.date, said.note]; };
    assertEqual(on('leggere ' + LINK + ' nella lista lavoro domani'), ['Leggere', 'Lavoro', '2026-12-18', LINK]);
    assertEqual(on('#spesa ' + LINK), ['Link di ilpost.it', 'Spesa', null, LINK]);
    assertEqual(on('leggere https://example.org/guida#lavoro'), ['Leggere', null, null, 'https://example.org/guida#lavoro'], 'il # di un indirizzo non è una lista');
    assertEqual(on('latte nella lista viaggio'), ['Latte nella lista viaggio', null, null, '']);
    const long = PH.parse(LONG + ' nella lista casa', NOW, { lists: LISTS });
    assertEqual([long.whole, long.list, long.note], [true, 'Casa', LONG + ' nella lista casa'], 'la nota ha tutta la frase, com\'è stata detta');
    assertEqual(parse('latte nella lista spesa').list, null, 'senza liste non si capisce niente di nuovo');
  });

  test('Condividi: una lista si dice nella frase o in una riga tutta sua, non nel titolo di una pagina', () => {
    const on = given => { const said = PH.share(given, NOW, { lists: LISTS }); return said.phrase || [said.title, said.list, said.date, said.note]; };
    assertEqual(on({ text: 'latte nella lista spesa' }), 'latte nella lista spesa', 'una riga è una frase: la legge il foglio');
    assertEqual(on({ text: 'Riunione con Sara\nlista lavoro\nvenerdì\nPortare i disegni' }), ['Riunione con Sara', 'Lavoro', '2026-12-18', 'Portare i disegni']);
    assertEqual(on({ text: 'nella lista spesa\nlatte\nuova' }), ['Latte', 'Spesa', null, 'uova'], 'la prima riga dice solo la lista');
    assertEqual(on({ text: 'Lista della spesa\nlatte\nuova' }), ['Lista della spesa', 'Spesa', null, 'latte\nuova']);
    assertEqual(on({ title: 'Dieci idee per la lista casa', url: LINK }), ['Dieci idee per la lista casa', null, null, LINK]);
  });

  test('Frase: per chi ha una lista pronta un esempio è con la sua', () => {
    const round = lists => Array.from({ length: 8 }, (_, n) => PH.example(n, lists));
    assertEqual(round([]), round(undefined));
    assertEqual(round(LISTS).filter(text => /lista/.test(text)), ['latte nella lista Spesa'], 'uno solo, in un giro di otto');
    ['Casa', 'Lavoro', 'Studio', 'Spesa'].forEach(name => {
      const lists = [{ id: 'x', name }];
      const said = PH.parse(PH.example(7, lists), NOW, { lists });
      assert(said.list === 'x' && said.title && !/lista/i.test(said.title), name);
    });
    assertEqual(round([{ id: 'x', name: 'constructor' }, { id: 'y', name: 'Viaggi' }]), round([]), 'per le altre nessun esempio');
  });

  /* ---------- Una frase lunga ---------- */

  test('Frase: un titolo oltre i 120 caratteri si accorcia all\'ultima parola intera, e tutta la frase va nella nota', () => {
    const said = parse(LONG);
    assertEqual(said.title, 'Chiamare l\'idraulico per la perdita del rubinetto in cucina e chiedere anche se può passare a vedere la caldaia, che da…', 'senza «ricordati di»');
    assert(said.title.length <= T.LIMITS.titleMax, 'entro il limite');
    assertEqual([said.note, said.whole, said.date, said.time, said.left], [LONG, true, '2026-12-18', '10:00', '']);
    const linked = parse(LONG + ' ' + LINK);
    assertEqual([linked.note, linked.links], [LONG + ' ' + LINK, 1], 'con il suo link, al suo posto');
  });

  test('Frase: il titolo accorciato non lascia mezze emoji, spazi o virgole, nemmeno senza spazi', () => {
    assertEqual(parse('x'.repeat(120)).title.length, 120, 'proprio 120: resta com\'è');
    assertEqual(parse('x'.repeat(121)).title, 'X' + 'x'.repeat(118) + '…');
    assertEqual(parse('x'.repeat(118) + '😀😀').title, 'X' + 'x'.repeat(117) + '…', 'niente mezza emoji');
    assertEqual(parse('parola '.repeat(16) + 'pane, latte e uova da comprare').title, 'Parola ' + 'parola '.repeat(15) + 'pane…');
  });

  test('Frase: un testo più lungo di una nota ne lascia l\'inizio, con i link interi, e lo dice', () => {
    const said = parse('parola '.repeat(300) + LINK + ' fine');
    assert(said.note.length <= NT.LIMITS.max, 'sta in una nota');
    assertEqual(said.note.slice(-(LINK.length + 8)), 'parola…\n' + LINK);
    assertEqual([said.links, said.left], [1, PH.TEXTS.cut]);
    const plain = parse('parola '.repeat(300));
    assertEqual([plain.note.slice(-7), plain.left, plain.note.length > 990], ['parola…', PH.TEXTS.cut, true]);
    assertEqual(parse('y'.repeat(1500)).note, 'y'.repeat(999) + '…', 'anche senza spazi');
  });

  test('Frase: un link che non ci sta resta fuori intero, e il foglio lo dice', () => {
    const huge = 'https://a.it/' + 'q'.repeat(1200);
    assertEqual([both(parse(huge)), parse(huge).links, parse(huge).left], [['Link di a.it', ''], 0, PH.TEXTS.link]);
    const four = [1, 2, 3, 4].map(n => 'https://a.it/' + 'z'.repeat(300) + n);
    const said = parse(four.join(' '));
    assertEqual([said.note, said.links, said.left], [four.slice(0, 3).join('\n'), 3, PH.TEXTS.links], 'i primi che ci stanno');
    const one = parse(huge + ' ' + LINK + ' leggere');
    assertEqual([one.title, one.note, one.left], ['Leggere', LINK, PH.TEXTS.links]);
  });

  /* ---------- Con una nota già scritta ---------- */

  test('Frase: la nota che c\'è già resta com\'è, e il link va sotto, se non c\'è già', () => {
    const said = parse('leggere ' + LINK, 'Citofono 12\n  secondo piano');
    assertEqual([said.note, said.added], ['Citofono 12\n  secondo piano\n' + LINK, LINK]);
    const twice = parse('leggere ' + LINK, 'Qui: ' + LINK + ' ecco');
    assertEqual([twice.note, twice.added, twice.links, twice.left], ['Qui: ' + LINK + ' ecco', '', 1, '']);
    const full = parse('leggere ' + LINK, 'n'.repeat(1000));
    assertEqual([full.note, full.added, full.links, full.left], ['n'.repeat(1000), '', 0, PH.TEXTS.link]);
    const long = parse('parola '.repeat(40), 'n'.repeat(900));
    assertEqual([long.note.startsWith('n'.repeat(900) + '\nparola '), long.note.endsWith('parola…'), long.left], [true, true, PH.TEXTS.cut]);
  });

  /* ---------- «Condividi» ---------- */

  test('Condividi: titolo, testo e indirizzo, in ogni combinazione', () => {
    const title = 'Il presepe';
    const text = 'Da leggere domani';
    const url = LINK;
    assertEqual(share({}), { phrase: '' });
    assertEqual(share(undefined), { phrase: '' });
    assertEqual(both(share({ title })), [title, '']);
    assertEqual(share({ text }), { phrase: text });
    assertEqual(share({ url }), { phrase: LINK });
    assertEqual(both(share({ title, text })), [title, text]);
    assertEqual(both(share({ title, url })), [title, LINK]);
    assertEqual(share({ text, url }), { phrase: text + ' ' + LINK });
    assertEqual(both(share({ title, text, url })), [title, text + '\n' + LINK]);
  });

  test('Condividi: il titolo di una pagina non si legge come una frase', () => {
    const said = share({ title: '10 cose da fare domani alle 10', text: LINK });
    assertEqual([said.title, said.date, said.time, said.duration, said.energy, said.repeat], ['10 cose da fare domani alle 10', null, null, null, null, null]);
    assertEqual([said.phrase, said.note, said.links, said.left], ['', LINK, 1, '']);
    assertEqual(share({ title: 'iPhone 17: la prova' }).title, 'iPhone 17: la prova', 'com\'è scritto, senza maiuscola nuova');
  });

  test('Condividi: il titolo ripetuto nel testo, e il link ripetuto a parte, contano una volta', () => {
    const title = 'Il presepe';
    assertEqual(share({ title, text: 'Il presepe ' + LINK }).note, LINK);
    assertEqual(share({ title, text: '«Il presepe»: ' + LINK, url: LINK }).note, LINK);
    assertEqual(share({ title, text: 'IL PRESEPE' }).note, '');
    assertEqual(share({ title, text: 'Il presepe di casa ' + LINK, url: LINK }).note, 'Il presepe di casa ' + LINK);
    assertEqual(share({ title: LINK, text: LINK }), { phrase: LINK }, 'un indirizzo al posto del titolo non è un titolo');
    assertEqual(both(share({ title: 'Il presepe ' + LINK })), [title, LINK]);
  });

  test('Condividi: accenti, segni ed emoji restano come sono', () => {
    const title = 'Perché A & B + C = 100% «così»?';
    const text = 'È già lì, caffè & tè: 1+1 #uno 👩‍🍳 <b>no</b>';
    assertEqual(both(share({ title, text })), [title, text]);
    assertEqual(share({ text }), { phrase: text });
  });

  test('Condividi: un titolo lungo si accorcia, e intero va nella nota sopra il link', () => {
    const title = 'Tutto quello che c\'è da sapere' + ' sul presepe'.repeat(10);
    const said = share({ title, text: LINK });
    assert(said.title.length <= T.LIMITS.titleMax && title.startsWith(said.title.replace('…', ' ')), said.title);
    assertEqual([said.note, said.links], [title + '\n' + LINK, 1]);
  });

  test('Condividi: un testo di più righe tiene i suoi a capo nella nota', () => {
    assertEqual(both(share({ text: 'Lista della spesa:\n- latte\n- uova' })), ['Lista della spesa', '- latte\n- uova']);
    assertEqual(both(share({ title: 'Ricetta', text: 'farina\nuova\n\nforno a 180' })), ['Ricetta', 'farina\nuova\n\nforno a 180']);
    assertEqual(share({ text: 'Presepe vivente\n' + LINK }), { phrase: 'Presepe vivente ' + LINK }, 'sotto c\'è solo il link: è una frase');
    assertEqual(both(share({ text: LINK + '\nPresepe vivente\naltro' })), ['Presepe vivente', 'altro\n' + LINK]);
    assertEqual(both(share({ text: 'Presepe vivente\naltro', url: LINK })), ['Presepe vivente', 'altro\n' + LINK]);
    assertEqual(share({ text: '\n \n' }), { phrase: '' });
  });

  test('Condividi: le righe che dicono solo quando riempiono giorno e ora', () => {
    const when = text => {
      const said = share({ text });
      return [said.title, said.date, said.time, said.note];
    };
    assertEqual(when('Cena di classe\nvenerdì alle 20:30\nPizzeria Da Mario'), ['Cena di classe', '2026-12-18', '20:30', 'Pizzeria Da Mario']);
    assertEqual(when('Dentista\n\ndomani\nalle 15\nportare la lastra'), ['Dentista', '2026-12-18', '15:00', 'portare la lastra']);
    assertEqual(when('domani alle 10\nportare i documenti\nchiamare Sara'), ['Portare i documenti', '2026-12-18', '10:00', 'chiamare Sara']);
    assertEqual(when('Cena sabato alle 20\ndomenica alle 10\ncolazione'), ['Cena', '2026-12-19', '20:00', 'domenica alle 10\ncolazione'], 'il giorno c\'è già: resta nella nota');
    assertEqual(when('Riunione\ndomani alle 10 in ufficio\nportare i dati'), ['Riunione', null, null, 'domani alle 10 in ufficio\nportare i dati'], 'dice anche altro: resta nella nota');
    assertEqual(share({ text: 'Cena di classe\nvenerdì alle 20:30' }), { phrase: 'Cena di classe venerdì alle 20:30' });
  });

  test('Condividi: un testo lunghissimo si ferma all\'inizio di una nota, con il link, e lo dice', () => {
    const said = share({ title: 'Articolo', text: 'riga uno\nriga due\n\n' + 'testo '.repeat(400), url: LINK });
    assert(said.note.length <= NT.LIMITS.max && said.note.startsWith('riga uno\nriga due\n\ntesto '), 'l\'inizio, con i suoi a capo');
    assertEqual([said.note.endsWith('testo…\n' + LINK), said.links, said.left], [true, 1, PH.TEXTS.cut]);
    const rows = share({ text: LONG + '\nseconda riga\n' + 'terza '.repeat(300), url: LINK });
    assertEqual([rows.title.endsWith('caldaia, che da…'), rows.date, rows.whole, rows.left], [true, '2026-12-18', true, PH.TEXTS.cut]);
    assert(rows.note.startsWith(LONG + '\nseconda riga\nterza ') && rows.note.endsWith('terza…\n' + LINK), 'tutto il testo, dall\'inizio');
  });

  test('Condividi: quello che non è un testo non conta', () => {
    [null, 42, {}, ['x'], true].forEach(value => {
      assertEqual(share({ title: value, text: value, url: value }), { phrase: '' }, String(value));
      assertEqual([parse(value).title, parse(value).note, PH.hasLink(value)], ['', '', false], String(value));
    });
    assertEqual(share({ text: 'a\u0000b\u0001c' }), { phrase: 'abc' }, 'i caratteri di controllo spariscono');
  });

  test('Frase: hasLink dice quali frasi di Siri e di Claude si aprono nel foglio', () => {
    ['leggere ' + LINK, 'www.ilpost.it', 'HTTPS://ILPOST.IT'].forEach(text => assertEqual(PH.hasLink(text), true, text));
    ['chiamare Sara', 'ilpost.it', 'scrivi a sara', 'www', 'http://', ''].forEach(text => assertEqual(PH.hasLink(text), false, text));
  });

  /* ---------- Un titolo già usato (P-014, passo 14.3) ---------- */

  test('Frase: complete mette il titolo già usato al posto di quello che si sta scrivendo', () => {
    const complete = (text, title) => PH.complete(text, title, NOW, { today: '2026-12-17' });
    [
      ['spes', 'Spesa al mercato', 'Spesa al mercato'],
      ['spes domani alle 18', 'Spesa al mercato', 'Spesa al mercato domani alle 18'],
      ['domani alle 18 SPES', 'Spesa al mercato', 'domani alle 18 Spesa al mercato'],
      ['pal 45 min energia alta', 'Palestra', 'Palestra 45 min energia alta'],
      ['domani: spes', 'Spesa al mercato', 'domani: Spesa al mercato']
    ].forEach(([text, title, expected]) => assertEqual(complete(text, title), expected, text));
  });

  test('Frase: complete non tocca una frase in cui quel titolo cambierebbe', () => {
    const complete = (text, title) => PH.complete(text, title, NOW, { today: '2026-12-17' });
    assertEqual(complete('riun', 'Riunione del lunedì'), null, 'metterebbe un giorno');
    assertEqual(complete('corsa', 'Corsa di 30 minuti'), null, 'metterebbe una durata');
    assertEqual(complete('iph', 'iPhone di Marta'), null, 'diventerebbe «IPhone»');
    assertEqual(complete('domani alle 18', 'Spesa'), null, 'nessun titolo scritto');
    assertEqual(complete('', 'Spesa'), null);
  });

  /* ---------- Quello che ha capito, nel foglio e a parole (P-014, passo 14.4) ---------- */

  test('Frase: over mette nei campi solo quello che la frase dice', () => {
    const fields = { title: 'Prima', duration: '45', energy: 'low', date: '2026-12-20', time: '08:00', repeat: null, alerts: 2, lead: 60 };
    assertEqual(PH.over(fields, parse('')), fields, 'una frase vuota non dice niente');
    assertEqual(PH.over(fields, parse('cinema domani')), { ...fields, title: 'Cinema', date: '2026-12-18' });
    assertEqual(PH.over(fields, parse('1 ora, energia alta')), { ...fields, duration: '60', energy: 'high' });
    assertEqual(PH.over(fields, parse('corso ogni lunedì alle 21, avvisami un giorno prima')), {
      ...fields, title: 'Corso', date: '2026-12-21', time: '21:00', repeat: { every: 'week', days: [1] }, lead: 1440
    });
    assertEqual(fields.title, 'Prima', 'i campi di partenza non cambiano');
  });

  test('Frase: summary dice che cosa ha capito, e «Lo uso come titolo.» se non c\'è altro', () => {
    const lists = [{ id: 'l-casa', name: 'Casa', color: 'blue', createdAt: 1 }];
    const says = (text, untimed) => PH.summary(PH.parse(text, NOW, { lists }), { today: '2026-12-17', lists, untimed });
    const words = {
      'chiamare Sara': 'Lo uso come titolo.',
      'chiamare Sara domani alle 10': 'Capito: Domani · alle 10:00',
      'palestra ogni lunedì alle 18 1 ora energia alta': 'Capito: lun 21 dic · ogni lunedì · alle 18:00 · 1 h · energia alta',
      'bucato #casa': 'Capito: lista «Casa»',
      'treno domani alle 9 avvisami un\'ora prima': 'Capito: Domani · alle 09:00 · avviso un\'ora prima'
    };
    words['leggere ' + LINK] = 'Capito: link nella nota';
    words['leggere ' + LINK + ' e www.trenitalia.com'] = 'Capito: 2 link nella nota';
    words[LONG] = 'Capito: Domani · alle 10:00 · tutta la frase nella nota';
    Object.keys(words).forEach(text => assertEqual(says(text), words[text], text));
    assertEqual(says('treno domani avvisami un\'ora prima', 'per l\'avviso scegli l\'ora'), 'Capito: Domani · per l\'avviso scegli l\'ora');
    assertEqual(says('treno domani senza avviso', 'per l\'avviso scegli l\'ora'), 'Capito: Domani · senza avviso', 'per non avvisare l\'ora non serve');
    assertEqual(says('treno domani', 'per l\'avviso scegli l\'ora'), 'Capito: Domani', 'solo se parla dell\'avviso');
  });

  /* ---------- Sempre ---------- */

  test('Frase e Condividi: con testi a caso la nota ci sta sempre, è già pulita e ha solo link interi', () => {
    let seed = 20261224;
    const random = n => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n; };
    const PIECES = ['casa', 'pane e latte', '😀', '👩‍🍳', ',', ' - ', '(', ')', '\n', '\n\n', '«', '»', 'domani', 'alle 10', 'su', ':', '30 min', LINK,
      'https://a.it/' + 'k'.repeat(180), 'www.trenitalia.com', 'https://b.it/x?y=1&z=2#q', 'parola '.repeat(30), 'x'.repeat(260), '\t', '…'];
    const make = max => Array.from({ length: random(max) }, () => PIECES[random(PIECES.length)] + (random(3) ? ' ' : '')).join('');
    const whole = text => new Set(NT.addresses(text).map(link => link.href));
    const lone = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?:^|[^\uD800-\uDBFF])[\uDC00-\uDFFF]/;
    for (let round = 0; round < 600; round++) {
      const given = { title: random(2) ? make(6) : undefined, text: make(40), url: random(3) ? undefined : 'https://c.it/' + random(9) };
      const base = random(2) ? NT.clean(make(12)) : '';
      const label = 'giro ' + round;
      const source = [given.title, given.text, given.url, base].filter(Boolean).join('\n');
      const said = share(given);
      const results = said.title === undefined ? [parse(said.phrase, base)] : [said, parse(given.text, base)];
      const known = whole(NT.tidy(source).replace(/\s+/g, ' '));
      results.forEach(result => {
        assert(result.title.length <= T.LIMITS.titleMax, label + ': titolo di ' + result.title.length);
        assertEqual(NT.clean(result.note), result.note, label + ': la nota salvata è quella che si vede');
        assert(!lone.test(result.title) && !lone.test(result.note), label + ': mezza emoji');
        whole(result.note).forEach(href => assert(known.has(href), label + ': ' + href.slice(0, 40)));
      });
      const last = results[results.length - 1];
      assert(last.note.startsWith(base), label + ': la nota di prima resta');
      assertEqual(last.note, [base, last.added].filter(Boolean).join('\n'), label + ': `added` è quello che c\'è in fondo');
    }
  });

  test('Frase e Condividi: un testo enorme non fa aspettare', () => {
    const started = performance.now();
    parse('parola '.repeat(3000) + LINK);
    share({ text: Array.from({ length: 900 }, (_, i) => 'https://a.it/' + i).join('\n') });
    share({ text: '-\n'.repeat(12000) });
    parse('su '.repeat(6000) + '( '.repeat(2000));
    parse(('https://a.it/' + '('.repeat(400) + ' ').repeat(40));
    share({ title: 'x '.repeat(200000), text: '\n'.repeat(200000) });
    const took = performance.now() - started;
    assert(took < 1500, 'in tutto ' + Math.round(took) + ' ms');
  });

  /* ---------- Le cose da spuntare (P-016, passo 16.3; js/spoken.js) ---------- */

  test('Frase: con una «Spesa» da spuntare la lista si capisce da sola, e «Capito» dice le cose', () => {
    const spesa = { id: 'spesa', name: 'Spesa', color: 'green', createdAt: 1, tick: true };
    const casa = { id: 'casa', name: 'Casa', color: 'orange', createdAt: 2 };
    const said = (text, lists = [spesa, casa]) => {
      const parsed = PH.parse(text, NOW, { lists });
      return [parsed.title, parsed.list, PH.summary(parsed, { today: '2026-12-17', lists })];
    };
    assertEqual(said('latte pane e uova nella spesa'), ['Latte pane e uova', 'spesa', 'Capito: 3 cose nella lista «Spesa»: Latte, Pane e Uova']);
    assertEqual(said('comprare il latte'), ['Comprare il latte', 'spesa', 'Capito: lista «Spesa»']);
    assertEqual(said('latte nella spesa di domani alle 18').slice(0, 2), ['Latte', 'spesa']);
    assertEqual(said('comprare il latte domani')[1], null, 'con un giorno è un\'attività, e la lista la sceglie chi scrive');
    assertEqual([said('latte')[1], said('dentista')[1]], [null, null], 'mentre si scrive, una parola sola resta un titolo');
    assertEqual(said('latte e pane nella spesa', [{ ...spesa, tick: false }, casa]).slice(0, 2), ['Latte e pane nella spesa', null], 'come prima, se non è da spuntare');
    // L'esempio nel campo vuoto è una frase che funziona
    const example = PH.example(7, [spesa]);
    assertEqual([example, said(example)[1]], ['latte e pane nella spesa', 'spesa']);
    assertEqual(PH.example(7, [{ ...spesa, tick: false }]), 'latte nella lista Spesa');
  });
})();
