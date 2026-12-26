/*
 * Test delle liste da spuntare (P-016, passo 16.1; specifica in docs/da-spuntare.md): js/checklist.js (i nomi scritti
 * insieme, i doppioni, spuntare e rimettere, le attività che diventano cose e viceversa) e quello che cambia in
 * js/lists.js, js/storage.js e js/sync.js.
 * "Adesso" è fisso: giovedì 17/12/2026 alle 9:40 (ora locale).
 */
(function () {
  'use strict';

  const { test, assert, assertEqual } = window.AuraTest;
  const {
    checklist: CK, lists: LS, tasks: T, note: NT, storage, sync: S, points: P, challenges: CH, suggest: SG, organize: OR, planner: PL, catchUp: CU,
    reminders: RM, morning: MO, habits: HB, search: SR, send: SD, many: MN
  } = window.Aura;

  const NOW = new Date(2026, 11, 17, 9, 40).getTime();
  const DAY = 24 * 60 * 60 * 1000;
  const TODAY = '2026-12-17';

  const SPESA = { id: 'spesa', name: 'Spesa', color: 'green', createdAt: NOW - DAY, tick: true };
  const CASA = { id: 'casa', name: 'Casa', color: 'orange', createdAt: NOW - DAY + 1 };

  const item = (id, title, extra) => ({ id, list: 'spesa', title, got: null, createdAt: NOW - DAY, ...extra });
  function task(id, title, extra) {
    return {
      id, title, duration: 30, energy: 'medium', date: null, time: null, done: false, createdAt: NOW - 3 * DAY,
      completedAt: null, pointsAwarded: null, repeat: null, seriesId: null, ...extra
    };
  }
  const state = (tasks, items = [], lists = [SPESA, CASA]) => ({ ...storage.emptyState(), lists, tasks, items });
  const titles = list => list.map(entry => entry.title);
  const open = (items, id = 'spesa') => titles(CK.ofList(items, id).open);
  const got = (items, id = 'spesa') => titles(CK.ofList(items, id).got);
  const addTo = (items, text, now = NOW, tasks = []) => CK.add(state(tasks, items), 'spesa', CK.split(text), now);

  /* ---------- I nomi ---------- */

  test('da spuntare: più nomi su una riga, divisi dalle virgole', () => {
    assertEqual(CK.split('latte, pane, uova'), ['Latte', 'Pane', 'Uova']);
    assertEqual(CK.split('latte, pane e uova'), ['Latte', 'Pane', 'Uova'], 'la «e» divide solo dopo una virgola');
    assertEqual(CK.split('pane e uova'), ['Pane e uova'], 'da sola no: «sale e pepe», «pasta e fagioli»');
    assertEqual(CK.split('latte; pane ;uova;'), ['Latte', 'Pane', 'Uova']);
    assertEqual(CK.split('latte,pane,2 kg di mele'), ['Latte', 'Pane', '2 kg di mele'], 'anche senza spazi');
    assertEqual(CK.split('  latte  intero ,, , pane. '), ['Latte intero', 'Pane']);
    assertEqual(CK.split(''), []);
    assertEqual(CK.split(' , ; '), []);
    assertEqual(CK.split(null), []);
  });

  test('da spuntare: le quantità restano con il loro nome', () => {
    assertEqual(CK.split('1,5 l di latte'), ['1,5 l di latte'], 'la virgola di un numero non divide');
    assertEqual(CK.split('latte 1,5 l, pane'), ['Latte 1,5 l', 'Pane']);
    assertEqual(CK.split('mele, 1 kg, pane'), ['Mele, 1 kg', 'Pane'], 'una quantità da sola è del nome prima');
    assertEqual(CK.split('mele, 1 kg e pane'), ['Mele, 1 kg', 'Pane']);
    assertEqual(CK.split('acqua, latte 1 litro e mezzo'), ['Acqua', 'Latte 1 litro e mezzo']);
    assertEqual(CK.split('uova, x6, burro'), ['Uova, x6', 'Burro']);
    assertEqual(CK.split('6 uova'), ['6 uova'], 'niente ore né durate: il testo resta com\'è scritto');
    assertEqual(CK.split('pile alle 9, torta per domani'), ['Pile alle 9', 'Torta per domani']);
  });

  test('da spuntare: un elenco incollato, una cosa per riga', () => {
    assertEqual(CK.split('- latte\n- pane\n\n- uova'), ['Latte', 'Pane', 'Uova']);
    assertEqual(CK.split('1. Spazzolino\r\n2) Dentifricio\r\n• Pigiama\r\n☐ Carica batterie\r\n[ ] Ciabatte\r\n-Costume'),
      ['Spazzolino', 'Dentifricio', 'Pigiama', 'Carica batterie', 'Ciabatte', 'Costume']);
    assertEqual(CK.split('Pomodori, quelli piccoli\nPane'), ['Pomodori, quelli piccoli', 'Pane'], 'con una virgola sola la riga è una cosa');
    assertEqual(CK.split('latte, pane, uova\nburro, farina, zucchero'), ['Latte', 'Pane', 'Uova', 'Burro', 'Farina', 'Zucchero']);
    assertEqual(CK.split('Spesa:\n- Latte\n- 6 uova\n\nGià fatte:\n- Pane'), ['Latte', '6 uova'], 'un testo di «Invia»: il titolo no, e nemmeno quelle già fatte');
    assertEqual(CK.split('Già spuntate:\n- Pane\nPer la torta:\n- Uova'), ['Uova'], 'un altro titolo ricomincia');
    assertEqual(CK.split('Spesa:'), ['Spesa'], 'una riga sola non è un titolo');
  });

  test('da spuntare: il nome si scrive con la maiuscola, e non si taglia a metà', () => {
    assertEqual(CK.split('iPhone, latte, UHT, èclair'), ['iPhone', 'Latte', 'UHT', 'Èclair']);
    const long = 'a'.repeat(119) + '😀' + 'b';
    assertEqual(CK.cleanTitle(long), 'a'.repeat(119), 'mai mezza emoji');
    assertEqual(CK.cleanTitle('  due   spazi\n '), 'due spazi');
    assertEqual(CK.cleanTitle(undefined), '');
  });

  test('da spuntare: la stessa cosa, con altre maiuscole, accenti, articoli e quantità', () => {
    ['uova', 'Uova', '6 uova', 'sei uova', 'UOVA (6)', 'uova x6', 'uova 6x', '1 confezione di uova', 'le uova', 'delle uova', 'uova, 2 confezioni', 'una dozzina di uova']
      .forEach(text => assertEqual(CK.keyOf(text), 'uova', text));
    ['pane', 'mezzo chilo di pane', '500g pane', 'pane 1,5 kg', '1 kg e mezzo di pane', 'un po\' di pane']
      .forEach(text => assertEqual(CK.keyOf(text), 'pane', text));
    assertEqual(CK.keyOf('un\'insalata'), 'insalata');
    assertEqual(CK.keyOf('un’insalata'), 'insalata', 'anche con l\'apostrofo tipografico');
    assertEqual(CK.keyOf('caffè'), CK.keyOf('CAFFE'));
    assert(CK.keyOf('latte') !== CK.keyOf('latte di mandorla'));
    assert(CK.keyOf('Toy Story 2') !== CK.keyOf('Toy Story 3'), 'un numero da solo in fondo non è una quantità');
    assertEqual(CK.keyOf('7up'), '7up');
    assertEqual(CK.keyOf('2 kg'), '2 kg', 'un nome che è solo una quantità resta tutto');
    assertEqual(CK.keyOf('due'), 'due');
    assert(CK.keyOf('🥛') !== '' && CK.keyOf('🥛') !== CK.keyOf('🍞'), 'e anche uno di sole emoji');
  });

  test('da spuntare: i nomi delle liste che di solito si spuntano', () => {
    ['Spesa', 'spesa', 'La spesa', 'Lista della spesa', 'Valigia', 'Valigia mare', 'Bagaglio', 'Da comprare', 'Supermercato', 'Zaino']
      .forEach(name => assert(CK.looksTick(name), name));
    ['Casa', 'Lavoro', 'Spese', 'Studio', 'Sospesa', ''].forEach(name => assert(!CK.looksTick(name), name));
  });

  /* ---------- Aggiungere, spuntare, rimettere ---------- */

  test('da spuntare: l\'ultima cosa scritta sta in cima, quelle scritte insieme restano in ordine', () => {
    const first = addTo([], 'latte, pane, uova');
    assertEqual(open(first.items), ['Latte', 'Pane', 'Uova']);
    assertEqual([first.added.length, first.back, first.same, first.left], [3, [], [], 0]);
    const second = addTo(first.items, 'burro, sale', NOW); // nello stesso millisecondo
    assertEqual(open(second.items), ['Burro', 'Sale', 'Latte', 'Pane', 'Uova']);
    first.items.forEach(entry => assertEqual([entry.list, entry.got, Object.keys(entry).sort()], ['spesa', null, ['createdAt', 'got', 'id', 'list', 'title']]));
  });

  test('da spuntare: una cosa che c\'è già non raddoppia', () => {
    const { items } = addTo([], 'latte, uova');
    const again = addTo(items, 'Latte');
    assert(again.items.length === 2 && again.same.length === 1 && !again.added.length);
    assertEqual(open(again.items), ['Latte', 'Uova'], 'e resta al suo posto');
    const amount = addTo(items, '6 uova');
    assertEqual([open(amount.items), amount.same.length], [['Latte', '6 uova'], 1], 'con una quantità prende il nome nuovo');
    assertEqual(open(addTo(amount.items, 'uova').items), ['Latte', '6 uova'], 'senza, la quantità di prima resta');
    assertEqual(open(addTo([], 'latte, Latte, 2 latte').items), ['Latte'], 'scritta tre volte insieme');
    const elsewhere = CK.add(state([], items), 'valigia', ['Latte'], NOW);
    assertEqual([elsewhere.added.length, open(elsewhere.items, 'valigia')], [1, ['Latte']], 'in un\'altra lista è un\'altra cosa');
  });

  test('da spuntare: riscritta quando quella di prima è diventata un\'attività in un\'altra lista, è una cosa nuova', () => {
    const { items } = addTo([], 'latte');
    const moved = CK.settle(state([], CK.update(items, items[0].id, { title: 'Latte', list: 'casa' })));
    assertEqual([moved.tasks.map(entry => entry.id), moved.items], [[items[0].id], []], 'in «Casa» è un\'attività, con lo stesso id');
    const again = CK.settle({ ...moved, items: CK.add(moved, 'spesa', ['Latte'], NOW + 1).items });
    assertEqual([open(again.items), titles(again.tasks)], [['Latte'], ['Latte']], 'e in «Spesa» si riscrive');
    // Completata ed eliminata: resta il suo completamento, che è la storia dei punti
    const done = { ...moved, tasks: [], stats: { ...moved.stats, done: { [items[0].id]: { day: '2026-12-16', points: 24, at: NOW - DAY } } } };
    const fresh = CK.add(done, 'spesa', ['Latte'], NOW + 1).items;
    assert(fresh.length === 1 && fresh[0].id !== items[0].id, 'non ne prende l\'id');
    assertEqual(addTo([], 'latte').items[0].id, items[0].id, 'di solito l\'id è quello del nome, uguale su ogni dispositivo');
  });

  test('da spuntare: spuntare, rimettere, e riscrivere una cosa spuntata', () => {
    const { items } = addTo([], 'latte, pane, uova');
    const pane = items.find(entry => entry.title === 'Pane').id;
    const latte = items.find(entry => entry.title === 'Latte').id;
    let next = CK.setGot(items, pane, true, NOW + 1000);
    next = CK.setGot(next, latte, true, NOW + 2000);
    assertEqual([open(next), got(next)], [['Uova'], ['Latte', 'Pane']], 'l\'ultima spuntata sta in cima');
    assertEqual(CK.setGot(next, pane, true, NOW + 3000), next, 'già spuntata: niente');
    assert(CK.setGot(next, 'nessuna', true, NOW) === next);
    assertEqual(open(CK.setGot(next, pane, false, NOW)), ['Pane', 'Uova'], 'rimessa, torna al suo posto');
    const again = addTo(next, '2 pane', NOW + 5000);
    assertEqual([open(again.items), again.back, again.added], [['2 pane', 'Uova'], [pane], []], 'riscritta torna in cima, con il nome di adesso');
    assertEqual(again.items.length, 3);
  });

  test('da spuntare: «Rimettile tutte» e «Togli le spuntate», con «Annulla»', () => {
    let { items } = addTo([], 'latte, pane, uova');
    items = items.map((entry, i) => (i < 2 ? { ...entry, got: NOW + i } : entry)).concat(item('altra', 'Spazzolino', { list: 'valigia', got: NOW }));
    const reset = CK.reset(items, 'spesa');
    assertEqual([open(reset), got(reset, 'valigia')], [['Latte', 'Pane', 'Uova'], ['Spazzolino']]);
    assertEqual(CK.undo(reset, items, reset), items, '«Annulla» le rispunta quando erano state spuntate');
    const cleared = CK.remove(items, CK.ofList(items, 'spesa').got.map(entry => entry.id));
    assertEqual(titles(CK.visible(cleared)), ['Uova', 'Spazzolino']);
    assertEqual(got(CK.undo(cleared, items, cleared)), ['Pane', 'Latte']);
    assert(CK.reset(cleared, 'spesa') === cleared, 'niente da rimettere: lo stesso elenco');
    assert(CK.remove(cleared, ['nessuna']) === cleared);
  });

  test('da spuntare: «Annulla» tocca solo quello che la modifica ha cambiato', () => {
    const before = addTo([], 'latte, pane').items.map((entry, i) => (i ? { ...entry, got: NOW } : entry));
    const { items: after } = addTo(before, '6 uova, pane, 2 latte', NOW + 1000);
    assertEqual(open(after), ['6 uova', 'Pane', '2 latte']);
    const uova = after.find(entry => entry.title === '6 uova');
    const meanwhile = addTo(CK.setGot(after, uova.id, true, NOW + 2000), 'burro', NOW + 3000).items; // intanto si è andati avanti
    const undone = CK.undo(meanwhile, before, after);
    assertEqual([open(undone), got(undone)], [['Burro', 'Latte'], ['Pane']], 'il burro, aggiunto dopo, resta');
    assert(CK.undo(meanwhile, before, before) === meanwhile, 'non era cambiato niente');
  });

  test('da spuntare: cambiare nome, nota e lista', () => {
    const items = [item('a', 'Latte'), item('b', 'Pane', { note: 'integrale' })];
    const renamed = CK.update(items, 'a', { title: ' Latte  intero ', note: 'quello blu' });
    assertEqual([renamed[0].title, renamed[0].note, renamed[1] === items[1]], ['Latte intero', 'quello blu', true]);
    assert(!('note' in CK.update(items, 'b', { title: 'Pane', note: '  ' })[1]), 'la nota vuota sparisce');
    assertEqual(CK.update(items, 'a', { title: 'Latte', list: 'casa' })[0].list, 'casa');
    assert(CK.update(items, 'b', { title: 'Pane', note: 'integrale' }) === items, 'uguale: lo stesso elenco');
    assert(CK.update(items, 'a', { title: '   ' }) === items, 'senza nome resta quello di prima');
    assert(CK.update(items, 'nessuna', { title: 'X' }) === items);
  });

  test('da spuntare: le attività nuove di liste da spuntare diventano cose, senza doppioni', () => {
    const items = [item('a', 'Latte'), item('b', 'Pane', { got: NOW - DAY })];
    const tasks = [
      task('t1', 'Latte', { list: 'spesa', note: 'intero' }), task('t2', 'Pane', { list: 'spesa' }),
      task('t3', 'Vino', { list: 'spesa', note: 'rosso', duration: 10 }), task('t4', 'Pigiama', { list: 'valigia' })
    ];
    const result = CK.addTasks(state([], items), tasks, NOW);
    assertEqual([open(result.items), got(result.items), open(result.items, 'valigia')], [['Pane', 'Vino', 'Latte'], [], ['Pigiama']]);
    assertEqual([result.added.length, result.back, result.same, result.left], [2, ['b'], ['a'], 0]);
    assertEqual(CK.find(result.items, 'a').note, 'intero', 'la nota, se non ne aveva una');
    const vino = result.items.find(entry => entry.title === 'Vino');
    assertEqual([vino.note, vino.was], ['rosso', { duration: 10 }]);
    assertEqual(CK.addTasks(state([], [item('a', 'Latte', { note: 'mia' })]), tasks.slice(0, 1), NOW).items[0].note, 'mia', 'se ne aveva una resta la sua');
    assert(CK.addTasks(state([], items), [], NOW).items === items);
  });

  test('da spuntare: con la lista piena le spuntate più vecchie lasciano il posto, quelle da prendere no', () => {
    const full = Array.from({ length: CK.LIMITS.perList }, (_, i) => item('i' + i, 'Cosa ' + i + ' z', { got: i < 2 ? NOW - DAY + i : null }));
    const one = addTo(full, 'latte');
    assertEqual([one.items.length, one.added.length, one.left, CK.find(one.items, 'i0'), CK.find(one.items, 'i1') !== null], [CK.LIMITS.perList, 1, 0, null, true]);
    const more = addTo(full, 'latte, pane, uova');
    assertEqual([more.added.length, more.left, more.items.length], [2, 1, CK.LIMITS.perList]);
    assertEqual(CK.addedText(more.items, more), 'Una cosa non ci sta: in una lista ce ne sono al massimo 300.');
  });

  test('da spuntare: aggiungere cento cose a una lista di trecento è un attimo', () => {
    const full = Array.from({ length: 300 }, (_, i) => item('i' + i, 'Cosa numero ' + i + ' z', { got: NOW - i }));
    const start = performance.now();
    const result = CK.add(state([], full), 'spesa', Array.from({ length: 100 }, (_, i) => 'Nuova ' + i + ' z'), NOW);
    assertEqual([result.added.length, result.items.length], [100, 300]);
    assert(performance.now() - start < 1000);
  });

  /* ---------- Attività e cose ---------- */

  test('da spuntare: in una lista da spuntare un\'attività senza giorno diventa una cosa, le altre restano', () => {
    const before = state([
      task('a', 'Latte', { list: 'spesa' }),
      task('b', 'Fare la spesa', { list: 'spesa', date: TODAY, time: '18:00' }),
      task('c', 'Ordinare la torta', { list: 'spesa', date: TODAY, repeat: { every: 'week', on: [4] }, seriesId: 'c' }),
      task('d', 'Festa', { list: 'spesa', steps: [{ id: 's1', title: 'Candeline', done: false }] }),
      task('e', 'Pane', { list: 'spesa', done: true, completedAt: NOW - DAY, pointsAwarded: 24 }),
      task('f', 'Bucato', { list: 'casa' }),
      task('g', 'Senza lista')
    ]);
    const after = CK.settle(before);
    assertEqual(after.tasks.map(entry => entry.id), ['b', 'c', 'd', 'e', 'f', 'g']);
    assertEqual(after.items, [{ id: 'a', list: 'spesa', title: 'Latte', got: null, createdAt: NOW - 3 * DAY }]);
    assert(CK.settle(after) === after, 'poi non c\'è più niente da mettere d\'accordo');
    assert(CK.settle(state([task('f', 'Bucato', { list: 'casa' })])).items.length === 0);
  });

  test('da spuntare: accendere e spegnere l\'interruttore non perde niente', () => {
    const rich = task('a', 'Vino rosso', { list: 'spesa', duration: 45, energy: 'high', note: 'quello della festa', steps: [], altro: { x: 1 } });
    const plain = task('b', 'Latte', { list: 'spesa' });
    const on = CK.settle(state([rich, plain]));
    assertEqual([on.tasks, on.items.map(entry => entry.was)], [[], [{ duration: 45, energy: 'high', altro: { x: 1 } }, undefined]]);
    const off = CK.settle({ ...on, lists: [{ ...SPESA, tick: false }, CASA] });
    assertEqual(off.items, []);
    const back = off.tasks.find(entry => entry.id === 'a');
    assertEqual([back.duration, back.energy, back.note, back.altro, back.list, back.createdAt], [45, 'high', 'quello della festa', { x: 1 }, 'spesa', rich.createdAt]);
    assertEqual(storage.sanitizeTask(back), back, 'è un\'attività valida');
    assertEqual(S.canonical(off.tasks.find(entry => entry.id === 'b')), S.canonical(plain));
  });

  test('da spuntare: spegnendo l\'interruttore le spuntate se ne vanno, e la frase lo dice prima', () => {
    const items = [item('a', 'Latte'), item('b', 'Pane', { got: NOW }), item('c', 'Uova', { got: NOW })];
    const on = state([task('d', 'Bucato', { list: 'casa' })], items);
    assertEqual(CK.switchEffect(on, 'spesa', false), { move: 1, lose: 2 });
    assertEqual(CK.effectText({ move: 1, lose: 2 }, false), 'La cosa da prendere torna un\'attività. Le 2 già spuntate se ne vanno.');
    assertEqual(CK.effectText({ move: 3, lose: 1 }, false), 'Le 3 cose da prendere tornano attività. Quella già spuntata se ne va.');
    assertEqual(CK.effectText({ move: 0, lose: 0 }, false), '');
    const off = CK.settle({ ...on, lists: [{ ...SPESA, tick: false }, CASA] });
    assertEqual([titles(off.tasks), off.items], [['Bucato', 'Latte'], []]);
    assertEqual(CK.switchEffect(on, 'casa', true), { move: 1, lose: 0 });
    assertEqual(CK.effectText({ move: 1, lose: 0 }, true), 'La sua attività senza un giorno diventa una cosa da spuntare.');
    assertEqual(CK.effectText({ move: 5, lose: 0 }, true), 'Le sue 5 attività senza un giorno diventano cose da spuntare.');
    assertEqual(CK.effectText({ move: 0, lose: 0 }, true), '');
  });

  test('da spuntare: una lista eliminata tiene da parte le sue cose, e «Annulla» le ritrova', () => {
    const items = [item('a', 'Latte'), item('b', 'Pane', { got: NOW })];
    const gone = CK.settle(state([], items, [CASA]));
    assertEqual(gone.items, items, 'la lista può ancora arrivare da un altro dispositivo');
    assertEqual(gone.tasks, []);
  });

  test('da spuntare: «Annulla» di una modifica ritrova l\'attività diventata una cosa', () => {
    const dated = task('a', 'Torta', { list: 'spesa', date: TODAY, time: '10:00', duration: 45 });
    const { tasks, previous } = T.updateTask([dated], 'a', { title: 'Torta', duration: 45, energy: 'medium', date: null, time: null, repeat: null }, NOW);
    const moved = CK.settle(state(tasks));
    assertEqual([moved.tasks, titles(moved.items)], [[], ['Torta']]);
    const from = CK.asTasks(moved, ['a', 'nessuna']);
    assertEqual([titles(from.tasks), from.items], [['Torta'], []]);
    const undone = T.updateTask(from.tasks, 'a', previous, NOW);
    const back = CK.settle({ ...moved, items: from.items, tasks: undone.tasks });
    assertEqual([back.tasks.map(entry => [entry.id, entry.date, entry.time, entry.duration]), back.items], [[['a', TODAY, '10:00', 45]], []]);
    assert(CK.asTasks(back, ['a']).tasks === back.tasks, 'se è già tra le attività, le attività come sono');
    assertEqual(CK.settle({ ...moved, ...from }).items, moved.items, 'senza un giorno torna subito la cosa di prima');
    const taken = { ...moved, items: CK.setGot(moved.items, 'a', true, NOW) };
    assertEqual(CK.asTasks(taken, ['a']), { tasks: taken.tasks, items: taken.items }, 'una già spuntata resta dov\'è');
  });

  test('da spuntare: le cose non entrano nei numeri, nelle proposte, nelle sfide, negli avvisi e nei giorni da scegliere', () => {
    const other = task('bucato', 'Bucato', { list: 'casa', createdAt: NOW - DAY });
    const names = ['Latte', 'Pane', 'Uova'].map((title, i) => task('t' + i, title, { list: 'spesa', duration: 5, energy: 'low', createdAt: NOW - 9 * DAY }));
    // Tutto quello che in Aura conta, propone, avvisa o premia
    const everything = ({ tasks, stats }) => ({
      totals: T.summarize(tasks, TODAY), sections: T.groupTasks(tasks, TODAY).sections, badge: RM.badgeDays(tasks, TODAY),
      suggested: SG.suggest(tasks, { minutes: null, energy: 'high', today: TODAY, now: NOW, random: () => 0.5 }),
      organize: OR.candidates(tasks, TODAY, TODAY), late: CU.overdue(tasks, TODAY), waiting: PL.waiting(tasks, TODAY),
      alerts: RM.buildReminders(tasks, { lead: 10, now: NOW }), morning: MO.plan(tasks, { now: NOW }), habits: HB.list(tasks, stats, TODAY),
      points: P.settle(stats, tasks), challenges: CH.refresh(stats, tasks, NOW).stats.challenges
    });
    const groceries = CK.settle(state(names.concat(other)));
    assertEqual([titles(groceries.tasks), groceries.items.length], [['Bucato'], 3]);
    const without = everything(state([other]));
    assertEqual(everything(groceries), without, 'da prendere');
    const got = { ...groceries, items: groceries.items.map(entry => CK.setGot([entry], entry.id, true, NOW)[0]) };
    assertEqual(everything(CK.settle(got)), without, 'e nemmeno spuntate: niente punti, serie o completamenti');
    assert(JSON.stringify(everything(state(names.concat(other), [], [CASA, { ...SPESA, tick: false }]))) !== JSON.stringify(without), 'da attività, invece, sì');
  });

  test('da spuntare: che cosa è solo una cosa, e in quale lista', () => {
    const lists = [SPESA, CASA];
    const cases = [
      [{ list: 'spesa' }, true], [{ list: 'spesa', note: 'intero', duration: 90 }, true], [{ list: 'casa' }, false], [{}, false], [{ list: 'sparita' }, false],
      [{ list: 'spesa', date: TODAY }, false], [{ list: 'spesa', done: true }, false], [{ list: 'spesa', repeat: { every: 'day' } }, false],
      [{ list: 'spesa', steps: [{ id: 's', title: 'Uno', done: false }] }, false], [{ list: 'spesa', steps: [] }, true]
    ];
    cases.forEach(([extra, expected]) => {
      const one = task('a', 'Latte', extra);
      assertEqual(CK.willTick(one, lists), expected, JSON.stringify(extra));
      assertEqual(CK.settle(state([one], [], lists)).tasks.length, expected ? 0 : 1, 'come settle(): ' + JSON.stringify(extra));
    });
  });

  /* ---------- Le liste ---------- */

  test('da spuntare: il campo della lista, la «Spesa» pronta e «Annulla»', () => {
    assertEqual(LS.LISTS.ready.filter(entry => entry.tick).map(entry => entry.name), ['Spesa']);
    const { lists, list } = LS.addList([], LS.LISTS.ready.find(entry => entry.name === 'Spesa'), NOW);
    assert(LS.isTick(list) && !LS.isTick(CASA) && !LS.isTick(null));
    assert(!('tick' in LS.addList(lists, { name: 'Casa', color: 'red' }, NOW).list), 'le altre non hanno il campo');
    const off = LS.updateList(lists, list.id, { name: 'Spesa', color: 'green', tick: false });
    assertEqual([off.changed, off.lists[0].tick], [true, false]);
    assert(!LS.updateList(off.lists, list.id, { name: 'Spesa', color: 'green' }).changed, 'chi non lo dice non lo cambia');
    const never = LS.updateList(off.lists, list.id, { name: 'Spesa', color: 'green', tick: undefined });
    assert(never.changed && !('tick' in never.lists[0]), '«Annulla» di una lista che non l\'aveva');
    assertEqual(LS.sanitizeList({ ...SPESA, tick: 'sì' }).tick, undefined);
    assertEqual([LS.sanitizeList(SPESA).tick, LS.sanitizeList({ ...SPESA, tick: false }).tick], [true, false]);
    assertEqual(LS.validateInput({ name: 'Spesa', color: 'green', tick: true }, []).value, { name: 'Spesa', color: 'green', tick: true });
    assertEqual(LS.validateInput({ name: 'Spesa', color: 'green' }, []).value, { name: 'Spesa', color: 'green' });
  });

  test('da spuntare: tra le liste si vede sempre, con quante cose mancano', () => {
    const items = [item('a', 'Latte'), item('b', 'Pane'), item('c', 'Uova', { got: NOW })];
    const tasks = [task('t', 'Fare la spesa', { list: 'spesa', date: TODAY })];
    assertEqual(Array.from(LS.openCounts([SPESA, CASA], tasks, items)), [['spesa', 3], ['casa', 0]]);
    const shown = LS.choices([CASA, SPESA], [], null, { items: [] });
    assertEqual(shown.map(choice => choice.name), ['Tutte', 'Spesa'], 'anche vuota: lì si scrive');
    assertEqual(shown.map(LS.choiceLabel), ['Tutte le attività', 'Spesa, niente da spuntare']);
    const full = LS.choices([CASA, SPESA], tasks, null, { items });
    assertEqual([LS.choiceLabel(full[1]), full[1].count, full[1].tick], ['Spesa, 3 da spuntare', 3, true]);
    assertEqual(LS.countText(4), '4 da fare');
  });

  /* ---------- Cercare e inviare ---------- */

  test('da spuntare: «Cerca» trova anche le cose, prima quelle da prendere', () => {
    const items = [
      item('a', 'Pane', { got: NOW }), item('b', 'Farina', { note: 'per il pane' }), item('c', 'Pane integrale', { createdAt: NOW }), item('d', 'Pancetta'),
      item('e', 'Pane', { list: 'sparita' }), item('f', 'Uova')
    ];
    const find = query => SR.find([task('t', 'Fare il pane')], query, [SPESA, CASA], items);
    const result = find('pane');
    assertEqual([titles(result.open), titles(result.things)], [['Fare il pane'], ['Pane integrale', 'Farina', 'Pane']], 'nel nome, poi nella nota, poi le spuntate');
    assertEqual(titles(find('spesa').things).length, 5, 'anche con il nome della lista, e mai quelle di una lista che non c\'è');
    assertEqual([find('').things, find('caffè').things], [[], []]);
    const [whole, flour, got] = result.things.map(entry => SR.describeThing(entry, result.words, SPESA));
    assertEqual([whole.title, whole.when, whole.done, whole.pieces, whole.label], [[{ text: 'Pane', hit: true }, { text: ' integrale', hit: false }], 'In «Spesa»', false, [], 'Pane integrale, in Spesa']);
    assertEqual([flour.pieces.map(piece => piece.kind), flour.label], [['note'], 'Farina, in Spesa. Nella nota: per il pane']);
    assertEqual([got.when, got.done, got.label], ['In «Spesa» · già spuntata', true, 'Pane, in Spesa, già spuntata']);
    assertEqual([SR.countText(1, 0, 3), SR.countText(0, 2, 1), SR.countText(0, 0, 0), SR.countText(2, 1)],
      ['1 da fare, 3 da spuntare', '1 da spuntare, 2 completate', 'Nessun risultato', '2 da fare, 1 completata']);
  });

  test('da spuntare: «Invia la lista», e il messaggio incollato torna nella lista', () => {
    const items = [item('a', '6 uova', { createdAt: NOW + 2 }), item('b', 'Latte', { createdAt: NOW + 1, note: 'intero' }), item('c', 'Pane', { got: NOW }), item('d', 'Sale', { got: NOW - 9 * DAY })];
    const tasks = [task('t', 'Fare la spesa', { list: 'spesa', date: TODAY, time: '18:00' })];
    const plain = SD.ofList(SPESA, [], TODAY, { items });
    assertEqual(plain, { text: 'Spesa:\n- 6 uova\n- Latte', open: 2, notes: 1, done: 2, tick: true }, 'nell\'ordine in cui si vedono');
    assertEqual([SD.countText(plain), SD.doneText(plain.done, plain.tick), SD.doneText(1, true)], ['2 cose', 'Con quelle già spuntate\u00a0(2)', 'Con quella già spuntata']);
    const full = SD.ofList(SPESA, tasks, TODAY, { items, notes: true, done: true }).text;
    assertEqual(full, 'Spesa:\n- Fare la spesa, giovedì 17 dicembre alle 18:00\n- 6 uova\n- Latte\n  Nota: intero\n\nGià spuntate:\n- Sale\n- Pane');
    const finished = SD.ofList(SPESA, [], TODAY, { items: items.slice(2) });
    assertEqual([finished.text, SD.countText(finished), SD.countText({ open: 0, done: 1, tick: true })], ['Spesa, già spuntate:\n- Sale\n- Pane', '2 già spuntate', '1 già spuntata']);
    assertEqual(CK.split(SD.ofList(SPESA, [], TODAY, { items, done: true }).text), ['6 uova', 'Latte'], 'nel campo di una lista');
    const read = MN.read(full, { now: new Date(NOW), lists: [SPESA] });
    assertEqual([read.rows.filter(row => row.kind === 'task').map(row => [row.value.title, row.value.list, row.value.note]), read.ticked],
      [[['Fare la spesa', 'spesa', undefined], ['6 uova', 'spesa', undefined], ['Latte', 'spesa', 'intero']], 2], 'in «Più attività»');
  });

  /* ---------- I dati letti ---------- */

  test('da spuntare: i dati letti, ripuliti', () => {
    const saved = storage.fromData({
      version: 9, tasks: [], rewards: [], lists: [SPESA],
      items: [
        item('a', '  Latte ', { nuovo: 'resta', note: 7, was: 'no' }), item('a', 'Doppione'), item('', 'Senza id'), item('b', ''),
        { id: 'c', title: 'Senza lista' }, item('d', 'Pane', { got: 'ieri', createdAt: 'boh' }), null, 'testo', item('e', 'Altrove', { list: 'mai-vista', note: ' uno\r\ndue ' })
      ]
    });
    assertEqual(saved.items, [
      { id: 'a', list: 'spesa', title: 'Latte', got: null, createdAt: NOW - DAY, nuovo: 'resta' },
      { id: 'd', list: 'spesa', title: 'Pane', got: null, createdAt: 0 },
      { id: 'e', list: 'mai-vista', title: 'Altrove', got: null, createdAt: NOW - DAY, note: NT.clean(' uno\r\ndue ') }
    ]);
    assertEqual(storage.fromData({ version: 9, tasks: [] }).items, [], 'dati di prima');
    assertEqual(storage.fromData({ version: 9, tasks: [], items: { a: 1 } }).items, []);
    assertEqual(storage.emptyState().items, []);
    const mixed = storage.fromData({ version: 9, lists: [SPESA], tasks: [task('t', 'Burro', { list: 'spesa' })], items: [] });
    assertEqual([mixed.tasks, titles(mixed.items)], [[], ['Burro']], 'un\'attività arrivata da una versione di prima diventa una cosa');
  });

  test('da spuntare: le cose entrano nel backup e ne tornano uguali', () => {
    const items = [item('a', 'Latte', { note: 'intero' }), item('b', 'Pane', { got: NOW, was: { duration: 10 } })];
    const { state: back, error } = storage.readBackup(storage.backupFile(state([], items), NOW).text);
    assertEqual([error, back.items], [null, items]);
  });

  /* ---------- Sincronizzazione ---------- */

  test('da spuntare: un record per cosa, e ritorno', () => {
    const items = [item('a', 'Latte'), item('b', 'Pane', { got: NOW })];
    const data = state([], items);
    const records = S.toRecords(data);
    assertEqual(Array.from(records.values()).filter(record => record.kind === 'item').map(record => record.id), ['a', 'b']);
    assertEqual(S.fromRecords(data, records).items, items);
  });

  test('da spuntare: tolta da una parte e cambiata dall\'altra, resta se è da prendere', () => {
    const base = item('a', 'Latte', { got: NOW });
    const back = { ...base, got: null };
    const renamed = { ...base, title: 'Latte intero' };
    assertEqual(S.merge('item', 'a', base, null, back), back, 'tolta qui, rimessa là');
    assertEqual(S.merge('item', 'a', base, back, null), back, 'rimessa qui, tolta là');
    assertEqual(S.merge('item', 'a', base, null, renamed), null, 'spuntata: vince la cancellazione');
    assertEqual(S.merge('item', 'a', base, renamed, null), null);
    assertEqual(S.merge('item', 'a', base, base, null), null, 'qui non è cambiata: vale la cancellazione');
    assertEqual(S.merge('item', 'a', base, renamed, back), { ...renamed, got: null }, 'nome e spunta si uniscono');
  });

  test('da spuntare: «Latte» scritto su due dispositivi è la stessa cosa', () => {
    const phone = addTo([], 'latte').items[0];
    const computer = addTo([], '2 latte', NOW + 5).items[0];
    assertEqual(phone.id, computer.id);
    assert(/^i-[0-9a-f]{16}$/.test(phone.id));
    const renamed = CK.update([phone], phone.id, { title: 'Burro' });
    const again = addTo(renamed, 'latte');
    assert(again.items.length === 2 && again.added[0] !== phone.id, 'quell\'id adesso è del burro');
  });

  /* ---------- Le frasi ---------- */

  test('da spuntare: le frasi', () => {
    assertEqual([CK.countText(1), CK.countText(12)], ['1 cosa', '12 cose']);
    const items = [item('a', 'Latte'), item('b', 'Uova'), item('c', 'Pane'), item('d', 'Sale')];
    assertEqual(CK.preview(items.slice(0, 2)), 'Latte, Uova');
    assertEqual(CK.addedText(items, { same: [], left: 0 }), '');
    assertEqual(CK.addedText(items, { same: ['a', 'b'], left: 0 }), 'Già in lista: Latte, Uova.');
    assertEqual(CK.addedText(items, { same: ['a', 'b', 'c', 'd'], left: 2 }), 'Già in lista: 4 cose. 2 cose non ci stanno: in una lista ce ne sono al massimo 300.');
    assertEqual(CK.addedSpoken(items, { added: ['a'], back: [] }), 'Aggiunto: Latte');
    assertEqual(CK.addedSpoken(items, { added: ['a'], back: ['b'] }), '2 cose aggiunte');
    assertEqual(CK.addedSpoken(items, { added: [], back: [] }), '');
    assertEqual([CK.resetText(1), CK.resetText(3), CK.clearedText(1), CK.clearedText(3)],
      ['1 cosa rimessa in lista', '3 cose rimesse in lista', 'Tolta 1 cosa spuntata', 'Tolte 3 cose spuntate']);
  });

  test('da spuntare: gli esempi seguono il nome della lista', () => {
    assertEqual(['Spesa', 'Valigia', 'Libri'].map(CK.placeholder), ['Aggiungi: latte, pane, uova', 'Aggiungi: calzini, caricatore', 'Aggiungi: una cosa, un\'altra']);
    assertEqual(CK.emptyText('Spesa', 0), { title: 'Niente da spuntare', text: 'Scrivi qui sopra quello che serve, anche più cose insieme: «latte, pane, uova».' });
    assertEqual(CK.emptyText('Libri', 0).text, 'Scrivi qui sopra quello che serve, anche più cose insieme, divise da una virgola.');
    assertEqual(CK.emptyText('Spesa', 2).title, 'Hai spuntato tutto 🎉');
  });

  test('da spuntare: la domanda di Aura, il foglio della lista e gli avvisi di «Nuova attività»', () => {
    const items = [item('a', 'Latte'), item('b', 'Uova')];
    assertEqual(CK.offerText('Spesa', { move: 10, lose: 0 }), {
      title: 'Una lista da spuntare?',
      text: 'Di «Spesa» basta scrivere i nomi, anche più insieme, e con un tocco li spunti. Aura li mette in ordine di reparto. Le sue 10 attività senza un giorno diventano cose da spuntare.'
    });
    assertEqual(CK.offerText('Valigia', { move: 0, lose: 0 }).text, 'Di «Valigia» basta scrivere i nomi, anche più insieme, e con un tocco li spunti.', 'i reparti sono della spesa');
    const kept = (tasks, things) => CK.keptText(state(tasks, things), SPESA);
    assertEqual(kept([], []), 'Se la elimini, le sue attività restano, senza lista.', 'come prima, per le liste di attività');
    assertEqual(kept([], items.slice(0, 1)), 'Se la elimini, se ne va anche la sua cosa.');
    assertEqual(kept([task('t', 'Torta', { list: 'spesa', date: TODAY })], items), 'Se la elimini, se ne vanno anche le sue 2 cose; le sue attività restano, senza lista.');
    const placed = change => CK.placedText(items, { added: [], back: [], same: [], left: 0, ...change }, 'Spesa');
    assertEqual([placed({ added: ['a'] }), placed({ added: ['a'], back: ['b'] }), placed({ same: ['b'] }), placed({ same: ['a', 'b'] }), placed({ left: 1 })], [
      'Aggiunto a «Spesa»: Latte', '2 cose aggiunte a «Spesa»', 'Già in «Spesa»: Uova', 'Già in «Spesa»: 2 cose', '«Spesa» è piena: ci stanno al massimo 300 cose'
    ]);
  });

  test('da spuntare: riscrivere quello che c\'è già non cambia niente, e non c\'è niente da salvare', () => {
    const items = [item('a', 'Latte'), item('b', 'Uova', { note: 'Bio' }), item('c', 'Pane', { got: NOW })];
    assert(CK.add(state([], items), 'spesa', ['latte', 'Uova'], NOW).items === items);
    assert(CK.add(state([], items), 'spesa', ['6 uova'], NOW).items !== items, 'con la quantità prende il nome nuovo');
    assert(CK.add(state([], items), 'spesa', ['pane'], NOW).items !== items, 'torna da prendere');
    assertEqual([CK.fullText(1), CK.fullText(3)], ['Una cosa non ci sta: in una lista ce ne sono al massimo 300', '3 cose non ci stanno: in una lista ce ne sono al massimo 300']);
  });
})();
