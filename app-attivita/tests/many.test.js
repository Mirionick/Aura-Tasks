/*
 * Test di «Più attività insieme» (js/many.js, P-014 passo 14.4; specifica in docs/piu-attivita.md): come si legge un elenco
 * scritto o incollato, le righe che valgono per quelle sotto, quelle che dicono solo l'ora, che cosa viene dall'ultima volta e
 * le frasi del foglio.
 */
(function () {
  'use strict';

  const { test, assert, assertEqual } = window.AuraTest;
  const { utils, repeat: RP, steps: ST, tasks: T, lists: LS, note: NT, many: M } = window.Aura;

  const TODAY = '2026-12-17'; // giovedì, alle 9:40
  const NOW = new Date(2026, 11, 17, 9, 40);
  const DAY = 86400000;
  const MONDAY = '2026-12-21';
  const TUESDAY = '2026-12-22';
  const TOMORROW = '2026-12-18';
  const CASA = { id: 'l-casa', name: 'Casa', color: 'orange', createdAt: 1 };
  const LAVORO = { id: 'l-lavoro', name: 'Lavoro', color: 'blue', createdAt: 2 };
  const SPESA = { id: 'l-spesa', name: 'Spesa', color: 'green', createdAt: 3 };
  const LISTS = [CASA, LAVORO, SPESA];
  const WORDS = { today: TODAY, lists: LISTS };

  const read = (rows, options = {}) => M.read([].concat(rows).join('\n'), { now: NOW, lists: LISTS, tasks: [], ...options });
  const tasksOf = result => result.rows.filter(row => row.kind === 'task');
  /** «Titolo | giorno | ora | lista», una stringa per attività; le parti che mancano non ci sono. */
  const brief = result => tasksOf(result).map(({ value }) => [value.title, value.date, value.time, value.list].filter(Boolean).join(' | '));
  const kinds = result => result.rows.map(row => row.kind).join(' ');

  let made = 0;
  function done(title, daysAgo, { list, ...fields } = {}) {
    const { value } = T.validateInput({ title, duration: 30, energy: 'medium', date: null, time: null, ...fields });
    return { ...LS.withList(T.createTask(value, NOW.getTime() - 100 * DAY + made++), list), done: true, completedAt: NOW.getTime() - daysAgo * DAY, pointsAwarded: 10 };
  }

  /* ---------- Le righe ---------- */

  test('many.lines: una per riga, senza quelle vuote e senza i segni di un elenco', () => {
    const texts = rows => M.lines(rows.join('\n')).map(row => row.text);
    assertEqual(texts(['- latte', '* latte', '• latte', '– latte', '·latte', '→ latte', '✓ latte', '✔️ latte', '✅ latte', '☐ latte', '[ ] latte', '- [ ] latte', '  latte  ']), Array(13).fill('latte'));
    assertEqual(texts(['1. latte', '2) latte', '(3) latte', '12. latte', '4- latte', '5 - latte', 'a) latte']), Array(7).fill('latte'));
    assertEqual(texts(['> - latte', '> > latte', '[10:15, 20/12/2026] Luca: latte', '[20/12/26, 10:15:33] Luca Bianchi: latte']), Array(4).fill('latte'), 'email e messaggi copiati');
    assertEqual(texts(['*Lunedì*', '**Lunedì**', '_Lunedì_']), Array(3).fill('Lunedì'), 'il grassetto di un messaggio');
    assertEqual(texts(['', '   ', '-----', '***', '• ', '!!!', '1.']), ['1.'], 'righe vuote e separatori');
  });

  test('many.lines: quello che sembra un segno, e non lo è, resta', () => {
    ['10.30 riunione', '9 - 10 riunione', '2 litri di latte', '-5 °C in garage', 'Rossi (A.) da chiamare', 'x) no', 'Es. 5 pag. 120', '#casa bucato', '3 volte', 'snake_case_nome']
      .forEach(row => assertEqual(M.lines(row)[0].text, row === 'x) no' ? 'no' : row, row));
  });

  test('many.lines: il numero della riga nel testo, i due punti in fondo, i titoli in Markdown, le spunte', () => {
    const rows = text => M.lines(text).map(({ at, text: words, headed, ticked }) => ({ at, text: words, headed, ticked }));
    assertEqual(rows('Casa:\n\n- latte\r\n# Lavoro\n[x] pane\n- [X] uova'), [
      { at: 0, text: 'Casa', headed: true, ticked: false }, { at: 2, text: 'latte', headed: false, ticked: false },
      { at: 3, text: 'Lavoro', headed: true, ticked: false }, { at: 4, text: 'pane', headed: false, ticked: true },
      { at: 5, text: 'uova', headed: false, ticked: true }
    ]);
    [null, undefined, '', '\n\n'].forEach(text => assertEqual(M.lines(text), [], String(text)));
  });

  test('many.isList: un testo incollato è un elenco se le sue righe non sono un\'attività sola', () => {
    const isList = text => M.isList(text, { now: NOW, lists: LISTS, tasks: [] });
    ['latte\npane', 'latte\r\n\r\npane', 'latte\u2028pane', 'Casa:\nbucato', '[x] latte\npane', '[x] latte\n[x] pane', 'dentista alle 15\nalle 16'].forEach(text => assert(isList(text), JSON.stringify(text)));
    ['latte', 'latte\n', '\nlatte\n\n', '- latte\n---', 'Dentista\nmartedì alle 15', 'Dentista\nmartedì alle 15\n1 ora', 'Ricetta\nhttps://example.com/a', '', null].forEach(text => assert(!isList(text), JSON.stringify(text)));
  });

  /* ---------- Ogni riga è una frase ---------- */

  test('many.read: ogni riga si capisce come una frase', () => {
    const result = read(['Dentista martedì alle 15', 'comprare il latte', '- palestra domani alle 18, 1 ora, energia alta', 'bucato #casa']);
    assertEqual(brief(result), ['Dentista | ' + TUESDAY + ' | 15:00', 'Comprare il latte', 'Palestra | ' + TOMORROW + ' | 18:00', 'Bucato | l-casa']);
    assertEqual([result.count, result.last, result.ticked, result.over], [4, 0, 0, 0]);
    const [, milk, gym] = tasksOf(result).map(row => row.value);
    assertEqual([milk.duration, milk.energy], [30, 'medium'], 'come in «Nuova attività»');
    assertEqual([gym.duration, gym.energy], [60, 'high']);
    assertEqual(result.rows.map(row => row.lines), [[0], [1], [2], [3]]);
  });

  test('many.read: i link vanno nella nota, una riga troppo lunga anche', () => {
    const long = 'Preparare ' + 'la cena per tutti '.repeat(9).trim();
    const [link, whole] = tasksOf(read(['Leggere https://example.com/articolo domani', long])).map(row => row.value);
    assertEqual([link.title, link.date, link.note], ['Leggere', TOMORROW, 'https://example.com/articolo']);
    assert(whole.title.length <= T.LIMITS.titleMax && whole.title.endsWith('…'));
    assertEqual(whole.note, long);
    assert(!('note' in tasksOf(read('latte'))[0].value), 'senza un link non c\'è una nota');
  });

  test('many.read: il giorno e la lista scelti nel foglio valgono per chi non li dice', () => {
    const result = read(['latte', 'dentista martedì', 'cena alle 20', 'report #lavoro'], { day: MONDAY, list: 'l-casa' });
    assertEqual(brief(result), ['Latte | ' + MONDAY + ' | l-casa', 'Dentista | ' + TUESDAY + ' | l-casa', 'Cena | ' + MONDAY + ' | 20:00 | l-casa', 'Report | ' + MONDAY + ' | l-lavoro']);
  });

  /* ---------- Una riga che vale per quelle sotto ---------- */

  test('many.read: una riga con solo il giorno vale per quelle sotto, fino al prossimo giorno', () => {
    const result = read(['latte', 'Lunedì', 'spesa', 'palestra alle 18', 'dentista mercoledì', 'Martedì:', '- piscina']);
    assertEqual(kinds(result), 'task title task task task title task');
    assertEqual(brief(result), ['Latte', 'Spesa | ' + MONDAY, 'Palestra | ' + MONDAY + ' | 18:00', 'Dentista | 2026-12-23', 'Piscina | ' + TUESDAY]);
    assertEqual(result.count, 5, 'i titoli non si contano');
  });

  test('many.read: «Stasera» dà il giorno, non la stessa ora a tutte; «Ore 15:» dà anche l\'ora', () => {
    assertEqual(brief(read(['Stasera', 'lavatrice', 'chiamare Anna alle 21'])), ['Lavatrice | ' + TODAY, 'Chiamare Anna | ' + TODAY + ' | 21:00']);
    assertEqual(brief(read(['Domani alle 15:', 'riunione', 'cena alle 20'])), ['Riunione | ' + TOMORROW + ' | 15:00', 'Cena | ' + TOMORROW + ' | 20:00']);
  });

  test('many.read: una lista che c\'è, con i due punti o con «lista», vale per quelle sotto', () => {
    ['Casa:', 'casa :', '🏠 Casa:', '*Casa:*', '## Casa', 'Lista Casa', 'lista: casa', '#casa', 'nella lista casa'].forEach(row => {
      const result = read([row, 'bucato', 'stirare']);
      assertEqual(kinds(result), 'title task task', row);
      assertEqual(brief(result), ['Bucato | l-casa', 'Stirare | l-casa'], row);
    });
    assertEqual(brief(read(['Lista della spesa', 'latte'])), ['Latte | l-spesa']);
    assertEqual(brief(read(['Casa', 'bucato'])), ['Casa', 'Bucato'], 'senza i due punti è una cosa da fare');
    assertEqual(brief(read(['bucato', 'Lista della spesa'])), ['Bucato', 'Lista della spesa | l-spesa'], 'in fondo, senza niente sotto, è lei la cosa da fare');
  });

  test('many.read: un titolo che non dice niente per Aura non diventa un\'attività', () => {
    const result = read(['Giardino:', '- potare la siepe', 'Da comprare:', '- viti']);
    assertEqual(kinds(result), 'title task title task');
    assertEqual(brief(result), ['Potare la siepe', 'Viti']);
    assertEqual(result.rows[0].text, 'Giardino');
    ['Cose da fare', 'Da fare', 'TO DO', 'to-do', 'Lista delle cose da fare'].forEach(row => assertEqual(kinds(read([row, 'latte'])), 'title task', row));
    assertEqual(brief(read(['Da fare domani', 'latte'])), ['Latte | ' + TOMORROW]);
  });

  test('many.read: i due punti in fondo all\'ultima riga non la fanno sparire', () => {
    assertEqual(brief(read(['latte', 'Chiamare Luca domani:'])), ['Latte', 'Chiamare Luca | ' + TOMORROW]);
    assertEqual(kinds(read(['latte', 'Casa:'])), 'task title', 'una lista che c\'è resta un titolo');
    assertEqual(kinds(read(['latte', 'Domani:'])), 'task title', 'e così un giorno');
  });

  test('many.read: titoli uno dopo l\'altro si sommano; dopo un\'attività ognuno prende il posto del suo', () => {
    assertEqual(brief(read(['Domani', 'Casa:', 'bucato', 'Lavoro:', 'report', 'Lunedì', 'Mattina:', 'piscina', 'Pomeriggio:', 'dentista'])), [
      'Bucato | ' + TOMORROW + ' | l-casa', 'Report | ' + TOMORROW + ' | l-lavoro', 'Piscina | ' + MONDAY, 'Dentista | ' + MONDAY
    ]);
    assertEqual(brief(read(['Casa:', 'Domani', 'bucato', 'Lunedì', 'stirare', 'Lavoro:', 'report'])), [
      'Bucato | ' + TOMORROW + ' | l-casa', 'Stirare | ' + MONDAY + ' | l-casa', 'Report | l-lavoro'
    ]);
    assertEqual(brief(read(['Domani:', 'dentista', 'Casa:', 'bucato'])), ['Dentista | ' + TOMORROW, 'Bucato | l-casa'], 'un titolo di un altro tipo ricomincia da capo');
  });

  test('many.read: «Ogni lunedì» vale per quelle sotto, anche se dicono la loro ora', () => {
    const rows = tasksOf(read(['Ogni lunedì', 'pulizie', 'palestra alle 18', 'spesa domani'])).map(row => row.value);
    assertEqual(rows.map(value => [value.date, value.time, value.repeat && RP.label(value.repeat)]), [
      [MONDAY, null, 'Ogni lunedì'], [MONDAY, '18:00', 'Ogni lunedì'], [TOMORROW, null, null]
    ]);
    const [football] = tasksOf(read(['Ogni giovedì', 'calcetto alle 8'])).map(row => row.value);
    assertEqual([football.date, football.time], ['2026-12-24', '08:00'], 'oggi è giovedì e le 8 sono passate: la prima è tra una settimana');
  });

  /* ---------- Una riga che dice solo l'ora ---------- */

  test('many.read: una riga che dice solo l\'ora o la durata è dell\'attività sopra', () => {
    const result = read(['Dentista', 'martedì alle 15', 'Parrucchiere', 'giovedì alle 10', '1 ora', 'latte']);
    assertEqual(brief(result), ['Dentista | ' + TUESDAY + ' | 15:00', 'Parrucchiere | 2026-12-24 | 10:00', 'Latte']);
    assertEqual(tasksOf(result)[1].value.duration, 60);
    assertEqual(result.rows.map(row => row.lines), [[0, 1], [2, 3, 4], [5]]);
    assertEqual(brief(read(['Lunedì', 'dentista', 'alle 15'])), ['Dentista | ' + MONDAY + ' | 15:00'], 'con il giorno del titolo');
    const [flight] = tasksOf(read(['Volo sabato', 'alle 9', 'avvisami un\'ora prima'])).map(row => row.value);
    assertEqual([flight.date, flight.time, flight.lead], ['2026-12-19', '09:00', 60]);
  });

  test('many.read: se sopra non può stare, è di quella sotto', () => {
    assertEqual(brief(read(['Martedì alle 15', 'Dentista', 'Giovedì alle 10', 'Parrucchiere'])), ['Dentista | ' + TUESDAY + ' | 15:00', 'Parrucchiere | 2026-12-24 | 10:00']);
    assertEqual(read(['Martedì alle 15', 'Dentista']).rows.map(row => row.lines), [[0, 1]]);
  });

  test('many.read: una riga con solo un link è dell\'attività sopra', () => {
    const LINK = 'https://example.com/ricette/carbonara';
    const notes = result => tasksOf(result).map(({ value, lines }) => [value.title, value.note || '', lines.length]);
    assertEqual(notes(read(['Ricetta della carbonara', LINK, 'latte'])), [['Ricetta della carbonara', LINK, 2], ['Latte', '', 1]]);
    assertEqual(notes(read(['Regalo per Marta', 'https://example.com/a', 'www.example.org/b'])), [['Regalo per Marta', 'https://example.com/a\nwww.example.org/b', 3]], 'anche due');
    const invite = read(['Riunione di progetto', 'lunedì alle 15', 'https://example.com/stanza']);
    assertEqual([brief(invite), tasksOf(invite)[0].value.note], [['Riunione di progetto | ' + MONDAY + ' | 15:00'], 'https://example.com/stanza'], 'un invito copiato');
    assertEqual(brief(read(['Riunione', 'https://example.com/stanza', 'alle 15'])), ['Riunione | ' + TODAY + ' | 15:00'], 'e l\'ora può venire dopo');
    // Senza un'attività sopra ognuno è la sua
    assertEqual(brief(read(['Ricette:', LINK, 'https://example.org/b'])), ['Link di example.com', 'Link di example.org']);
    assertEqual(brief(read(['alle 15', 'https://example.com/stanza'])), ['Link di example.com | ' + TODAY + ' | 15:00']);
  });

  test('many.read: le date dentro un indirizzo non sono giorni', () => {
    const news = 'https://example.com/2026/12/20/alle-15/notizia';
    assertEqual(brief(read(['Domani', 'Leggere ' + news, 'Spedire', news])), ['Leggere | ' + TOMORROW, 'Spedire | ' + TOMORROW]);
    assertEqual(brief(read(['Domani', news])), ['Link di example.com | ' + TOMORROW]);
  });

  test('many.read: se non è di nessuna si vede, e non si aggiunge', () => {
    const result = read(['Dentista alle 15', 'alle 16', 'alle 17']);
    assertEqual(kinds(result), 'task lost lost');
    assertEqual([result.count, result.rows[1].text, result.rows[2].lines], [1, 'alle 16', [2]]);
    assertEqual(read('alle 15').count, 0);
    assertEqual(kinds(read(['alle 15', 'Domani', 'latte'])), 'lost title task');
  });

  /* ---------- L'ultima volta, le spunte, il massimo ---------- */

  test('many.read: un titolo già usato riporta durata, energia e lista, se nessuno li dice', () => {
    const tasks = [done('Spesa al mercato', 3, { duration: 45, energy: 'low', list: 'l-spesa' })];
    const last = (rows, options) => {
      const result = read(rows, { tasks, ...options });
      const { duration, energy, list } = tasksOf(result)[0].value;
      return [duration, energy, list, result.last];
    };
    assertEqual(last('spesa al mercato domani'), [45, 'low', 'l-spesa', 1]);
    assertEqual(last('spesa al mercato 1 ora #casa'), [60, 'low', 'l-casa', 1], 'quello che dice la riga vale di più');
    assertEqual(last(['Casa:', 'spesa al mercato']), [45, 'low', 'l-casa', 1], 'e così un titolo');
    assertEqual(last('spesa al mercato', { list: 'l-lavoro' }), [45, 'low', 'l-lavoro', 1], 'e la lista scelta nel foglio');
    assertEqual(last('spesa'), [30, 'medium', undefined, 0]);
    assertEqual(last('spesa al mercato', { lists: [] }), [45, 'low', undefined, 1], 'la lista non c\'è più');
  });

  test('many.read: le righe già spuntate nel loro elenco non si aggiungono', () => {
    const result = read(['- [x] latte', '- [ ] pane', '[X] uova', '✅ burro']);
    assertEqual([brief(result), result.ticked], [['Pane', 'Burro'], 2]);
    assertEqual(kinds(read(['Chiamare Luca:', '[x] latte'])), 'task', 'sotto non c\'è più niente: non è un titolo');
  });

  test('many.read: al massimo 100 righe; oltre dice quante sono in più', () => {
    const rows = count => Array.from({ length: count }, (x, i) => 'cosa ' + (i + 1));
    assertEqual([read(rows(100)).count, read(rows(100)).over], [100, 0]);
    assertEqual([read(rows(137)).count, read(rows(137)).over], [100, 37]);
    assertEqual(read(rows(110).concat(Array(50).fill('[x] fatta'))).over, 10, 'quelle spuntate non contano');
  });

  test('many.read: con la stessa memoria il risultato è lo stesso, e cambia con il giorno scelto', () => {
    const memory = new Map();
    const text = 'latte\ndentista alle 15\nLunedì\npalestra alle 18\nalle 7';
    const options = { now: NOW, lists: LISTS, tasks: [] };
    const first = M.read(text, options, memory);
    assert(memory.size > 0);
    const size = memory.size;
    assertEqual(M.read(text, options, memory), first);
    assertEqual(memory.size, size, 'la seconda volta non si rilegge niente');
    assertEqual(M.read(text, { ...options, day: '2026-12-30' }, memory), M.read(text, { ...options, day: '2026-12-30' }));
  });

  /* ---------- Le attività ---------- */

  test('many.create: attività intere, nell\'ordine dell\'elenco', () => {
    const result = read(['Casa:', 'https://example.com/a', 'latte', 'dentista martedì alle 15 1 ora', 'pane']);
    const tasks = M.create(result, NOW.getTime());
    assertEqual(tasks.map(task => task.title), ['Link di example.com', 'Latte', 'Dentista', 'Pane']);
    assertEqual(tasks.map(task => task.createdAt - NOW.getTime()), [0, 1, 2, 3]);
    assertEqual(new Set(tasks.map(task => task.id)).size, 4);
    assert(tasks.every(task => !task.done && LS.idOf(task) === 'l-casa'));
    assertEqual([tasks[2].date, tasks[2].time, tasks[2].duration], [TUESDAY, '15:00', 60]);
    assertEqual(NT.of(tasks[0]), 'https://example.com/a');
    assertEqual(T.groupTasks(tasks.slice().reverse(), TODAY).sections.find(section => section.key === 'someday').tasks.map(task => task.title), ['Link di example.com', 'Latte', 'Pane'], 'e così restano nella loro sezione, comunque arrivino');
  });

  test('many.without e many.back: una riga si toglie dal testo, e «Annulla» la rimette al suo posto', () => {
    const text = 'latte\n\nDentista\nmartedì alle 15\nuova';
    const one = M.without(text, [0]);
    assertEqual(one.text, '\nDentista\nmartedì alle 15\nuova');
    assertEqual(M.back(one.text, one.gone), text);
    const two = M.without(text, [2, 3]);
    assertEqual(two.text, 'latte\n\nuova');
    assertEqual(M.back(two.text, two.gone), text);
    assertEqual(M.back('latte\n\nuova\npane', two.gone), 'latte\n\nDentista\nmartedì alle 15\nuova\npane', 'intanto si è scritto altro');
    assertEqual(M.back('latte', two.gone), 'latte\nDentista\nmartedì alle 15', 'intanto si è tolto altro');
    const all = M.without('latte', [0]);
    assertEqual([all.text, M.back(all.text, all.gone)], ['', 'latte']);
  });

  test('many.lineAt e many.bounds: in che riga è il cursore, e dove comincia e finisce una riga', () => {
    const text = 'latte\n\npane e uova';
    assertEqual([0, 5, 6, 7, 18].map(position => M.lineAt(text, position)), [0, 0, 1, 2, 2]);
    assertEqual([0, 1, 2].map(line => M.bounds(text, line)), [{ start: 0, end: 5 }, { start: 6, end: 6 }, { start: 7, end: 18 }]);
    assertEqual(text.slice(7, 18), 'pane e uova');
    assertEqual(M.lineAt('', 0), 0);
  });

  test('many.inline: lo stesso testo in una riga sola', () => {
    assertEqual(M.inline('Cena da Marta\r\n\r\n  via Roma 3 \n'), 'Cena da Marta via Roma 3');
    assertEqual([M.inline('latte'), M.inline('')], ['latte', '']);
  });

  /* ---------- Le parole ---------- */

  test('many.details: che cosa si legge sotto un titolo', () => {
    const [medical, milk, call] = tasksOf(read(['visita domani alle 15 1 ora energia alta avvisami un\'ora prima #casa', 'latte', 'telefonata ogni lunedì https://example.com/x']))
      .map(row => M.details(row, WORDS));
    assertEqual([medical.when, medical.more, medical.list], ['Domani alle 15:00', ['1 h', 'energia alta', 'avviso un\'ora prima'], CASA]);
    assertEqual([milk.when, milk.more, milk.list], ['Senza data', ['30 min'], null]);
    assertEqual([call.when, call.more], [utils.formatDateLabel(MONDAY, TODAY), ['ogni lunedì', '30 min', 'con la nota']]);
    assertEqual([medical, milk, call].map(row => row.missing), ['', '', '']);
    const [late] = tasksOf(read('bucato, avvisami un\'ora prima')).map(row => M.details(row, WORDS));
    assertEqual([late.when, late.more, late.missing], ['Senza data', ['30 min'], 'Per l\'avviso scrivi l\'ora'], 'l\'avviso senza un\'ora non si perde in silenzio');
    const none = tasksOf(read('bucato senza avviso\nyoga domani alle 18 senza avviso')).map(row => M.details(row, WORDS));
    assertEqual(none.map(row => [row.when, row.more, row.missing]), [['Senza data', ['30 min'], ''], ['Domani alle 18:00', ['30 min', 'senza avviso'], '']]);
  });

  /* ---------- La nota, i passi e le già fatte, come le scrive «Invia» (P-015, passo 15.3) ---------- */

  /** Titolo, nota e passi di ogni attività capita. */
  const whole = result => tasksOf(result).map(({ value }) => (
    [value.title, value.note || '', (value.steps || []).map(step => (step.done ? '☑' : '☐') + step.title).join(' ')]
  ));

  test('many.read: la nota e i passi stanno con la loro attività', () => {
    const rows = ['- Detersivo', '  Nota: quello blu', '    da 2 litri', '- Valigia domani', '  ☐ Spazzolino', '  ☑ Documenti', '  [ ] Maglione', '- Pane'];
    const result = read(rows);
    assertEqual(whole(result), [['Detersivo', 'quello blu\nda 2 litri', ''], ['Valigia', '', '☐Spazzolino ☑Documenti ☐Maglione'], ['Pane', '', '']]);
    assertEqual(result.rows.map(row => row.lines), [[0, 1, 2], [3, 4, 5, 6], [7]]);
    assertEqual([result.count, result.ticked, tasksOf(result)[1].value.date], [3, 0, TOMORROW], 'un passo già fatto resta un passo');
    assertEqual(whole(read(['Dentista', 'Venerdì 18 dicembre alle 15:00', 'Nota: via Roma 3', 'Pane'])), [['Dentista', 'via Roma 3', ''], ['Pane', '', '']], 'la nota si riconosce anche non rientrata, con il quando in mezzo');
    assertEqual(whole(read(['bucato', '- note: a 40 gradi'])), [['Bucato', '', ''], ['Note: a 40 gradi', '', '']], 'ma non se è una riga dell\'elenco');
    assertEqual(whole(read(['Dentista https://example.com/a', '  Nota: portare gli esami'])), [['Dentista', 'https://example.com/a\nportare gli esami', '']]);
    assertEqual(M.without(rows.join('\n'), result.rows[1].lines).text.split('\n').length, 4, 'togliendo l\'attività se ne va anche quello che ha sotto');
  });

  test('many.read: quando una casella è un\'attività', () => {
    assertEqual(whole(read(['- [ ] latte', '- [ ] pane'])).map(row => row[0]), ['Latte', 'Pane'], 'allo stesso livello');
    const day = read(['Domani', '  ☐ latte', '  [x] pane', '  ☐ uova']);
    assertEqual([brief(day), day.ticked], [['Latte | ' + TOMORROW, 'Uova | ' + TOMORROW], 1], 'sotto un titolo');
    assertEqual(whole(read(['Casa:', '☐ bucato', '  ☐ bianchi', '  ☐ colorati'])), [['Bucato', '', '☐bianchi ☐colorati']]);
    assertEqual(whole(read(['- latte', '  - intero'])).map(row => row[0]), ['Latte', 'Intero'], 'senza la casella resta un\'attività');
    assertEqual(whole(read(['Nota: comprare il latte'])).map(row => row[0]), ['Nota: comprare il latte'], 'una nota di niente');
  });

  test('many.read: «Già fatte:» non si aggiunge', () => {
    const result = read(['Spesa:', '- Latte', '', 'Già fatte:', '- Pane', '- Uova', '', 'chiamare Anna']);
    assertEqual([brief(result), result.ticked], [['Latte | l-spesa', 'Chiamare Anna'], 2]);
    const only = read(['Spesa, già fatte:', '- Pane']);
    assertEqual([brief(only), only.ticked, kinds(only)], [[], 1, 'title']);
    assertEqual(brief(read(['cose già fatte', 'pane'])), ['Cose già fatte', 'Pane'], 'senza i due punti è un\'attività');
  });

  test('many.read: troppi passi, o uno troppo lungo, vanno nella nota', () => {
    const { dataMax, titleMax } = ST.LIMITS;
    const [task] = tasksOf(read(['valigia'].concat(Array.from({ length: dataMax + 2 }, (_, i) => '  ☐ cosa ' + (i + 1)))));
    assertEqual([task.value.steps.length, task.value.note], [dataMax, 'cosa ' + (dataMax + 1) + '\ncosa ' + (dataMax + 2)]);
    const long = 'preparare ' + 'la cena per tutti '.repeat(6).trim();
    const [other] = tasksOf(read(['festa', '  ☐ ' + long])).map(row => row.value);
    assert(other.steps[0].title.length <= titleMax);
    assertEqual(other.note, long, 'intero nella nota');
  });

  test('many: un\'attività sola con la nota o i passi è un elenco, e il foglio li dice', () => {
    const isList = text => M.isList(text, { now: NOW, lists: LISTS, tasks: [] });
    assertEqual([isList('Dentista\nNota: via Roma 3'), isList('Valigia\n  ☐ spazzolino'), isList('Dentista\nVenerdì 18 dicembre alle 15:00')], [true, true, false]);
    const more = rows => M.details(tasksOf(read(rows))[0], WORDS).more;
    assertEqual([more(['valigia', '  ☐ spazzolino']), more(['valigia', '  ☐ spazzolino', '  ☐ maglione', '  Nota: treno alle 20'])], [['30 min', 'un passo'], ['30 min', '2 passi', 'con la nota']]);
    const [task] = M.create(read(['valigia', '  ☐ spazzolino', '  ☑ documenti']), NOW.getTime());
    assertEqual(ST.of(task).map(step => [step.title, step.done]), [['spazzolino', false], ['documenti', true]]);
  });

  test('many.hint: che cosa ha capito della riga che si sta scrivendo', () => {
    const result = read(['Domani', 'Casa:', 'bucato alle 18', '', 'latte', 'Garage:', 'viti, avvisami un\'ora prima', '1 ora', 'uova alle 9', 'alle 10']);
    const hint = at => M.hint(result, at, WORDS);
    assertEqual([0, 1, 2, 3, 4, 5].map(hint), ['Per le righe sotto: Domani', 'Per le righe sotto: lista «Casa»', 'Capito: Domani · alle 18:00', '', 'Lo uso come titolo.', 'È un titolo: non la aggiungo.']);
    assertEqual([hint(6), hint(7)], ['Capito: 1 h · per l\'avviso scrivi l\'ora', 'Capito: 1 h · per l\'avviso scrivi l\'ora'], 'due righe, un\'attività');
    assertEqual(hint(9), 'Scrivi anche che cosa devi fare.');
    assertEqual(hint(99), '');
  });

  test('many: le frasi del foglio, al singolare e al plurale', () => {
    assertEqual([0, 1, 2, 12].map(M.submitText), ['Aggiungi attività', 'Aggiungi attività', 'Aggiungi 2 attività', 'Aggiungi 12 attività']);
    assertEqual([0, 1, 3].map(M.countText), ['', 'Fin qui un\'attività.', 'Fin qui 3 attività.']);
    assertEqual([1, 37].map(M.overText), ['Al massimo 100 righe alla volta: togline una.', 'Al massimo 100 righe alla volta: togline 37.']);
    assertEqual([0, 1, 3].map(M.tickedText), ['', 'Una riga è già fatta: non la aggiungo.', '3 righe sono già fatte: non le aggiungo.']);
    assertEqual([0, 1, 2].map(M.lastText), ['', 'Durata, energia e lista dell\'ultima volta, per un titolo già usato.', 'Durata, energia e lista dell\'ultima volta, per 2 titoli già usati.']);
  });

  test('many.addedText: quante sono, e dove sono finite quelle che non si vedono', () => {
    assertEqual(M.addedText(5, []), 'Aggiunte 5 attività');
    assertEqual(M.addedText(1, []), 'Attività aggiunta');
    assertEqual(M.addedText(1, ['in Agenda']), 'Attività aggiunta in Agenda');
    assertEqual(M.addedText(3, Array(3).fill('in Agenda')), 'Aggiunte 3 attività in Agenda');
    assertEqual(M.addedText(5, Array(3).fill('in Agenda')), 'Aggiunte 5 attività · 3 in Agenda');
    assertEqual(M.addedText(5, ['in Focus', 'in Agenda', 'in Agenda']), 'Aggiunte 5 attività · 1 in Focus, 2 in Agenda');
    assertEqual(M.addedText(6, ['in «Casa»', 'in «Lavoro»', 'senza lista', 'in Agenda']), 'Aggiunte 6 attività · 4 in altre schede o liste');
  });
})();
