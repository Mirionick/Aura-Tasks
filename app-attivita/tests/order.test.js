/*
 * Aura Tasks — test dell'ordine che si vuole (js/order.js, P-020, passo 20.3) e del posto di un'attività (js/tasks.js).
 */
(function () {
  'use strict';

  const { test, assert, assertEqual } = window.AuraTest;
  const { order: O, tasks: T, agenda: A, storage: ST, organize: OG, utils } = window.Aura;

  const NOW = new Date(2027, 0, 8, 10, 0).getTime(); // venerdì 8 gennaio 2027
  const TODAY = '2027-01-08';
  const TOMORROW = '2027-01-09';
  const plain = value => JSON.parse(JSON.stringify(value));
  const daily = { repeat: { every: 'day' }, seriesId: 'g' };

  const make = (id, more = {}) => ({
    id, title: 'Attività ' + id, duration: 30, energy: 'medium', date: TODAY, time: null, done: false,
    createdAt: 1000 * (id.charCodeAt(0) - 96), completedAt: null, pointsAwarded: null, repeat: null, seriesId: null, ...more
  });
  const day = (tasks, date = TODAY) => A.dayTasks(tasks, date, TODAY).untimed.map(task => task.id).join('');
  const loose = tasks => A.unplanned(tasks).map(task => task.id).join('');
  const orders = tasks => tasks.map(task => task.order);

  /** Come fa la pagina: `id` lasciata al posto `at` tra le altre card del giorno `date`. */
  function drag(tasks, id, date, at, now = NOW) {
    const there = O.landing(tasks, id, date, now);
    const group = (date === null ? A.unplanned(tasks) : T.groupTasks(tasks.filter(task => task.date === date), TODAY).sections[0].tasks).filter(task => task.id !== id);
    return O.drop(tasks, id, { date, ...O.neighbours(there, group, at) }, now);
  }

  test('ordine: senza `order` è quello di sempre; con, vale il numero, anche accanto a chi non ce l\'ha', () => {
    const tasks = [make('a'), make('b'), make('c', { order: 1500 }), make('d', { order: 0 })];
    assertEqual([day(tasks), day([make('b'), make('a')]), T.placeOf(make('b')), T.placeOf(make('b', { order: 7 }))], ['dacb', 'ab', 2000, 7]);
    assertEqual(T.groupTasks(tasks.concat(make('e', { time: '15:00' }), make('f', { time: '09:00', order: 9e9 })), TODAY).sections[0].tasks.map(task => task.id).join(''), 'fedacb',
      'quelle con un\'ora prima, in ordine d\'ora');
    assertEqual(OG.candidates(tasks, TODAY, TODAY).map(task => task.id).join(''), 'dacb', '«Organizza» segue lo stesso ordine');
  });

  test('ordine.drop: tra due vicine prende la metà dei loro posti, e cambia solo lei', () => {
    const tasks = [make('a'), make('b'), make('c'), make('d')];
    const result = drag(tasks, 'd', TODAY, 1);
    assertEqual([day(result.tasks), orders(result.tasks)], ['adbc', [undefined, undefined, undefined, 1500]]);
    assertEqual([result.step.kind, result.step.moved, result.step.changes.length, day(tasks)], ['order', false, 1, 'abcd'], 'l\'elenco di prima non si tocca');
    assertEqual([day(drag(tasks, 'c', TODAY, 0).tasks), day(drag(tasks, 'a', TODAY, 3).tasks)], ['cabd', 'bcda'], 'in cima e in fondo');
  });

  test('ordine.drop: lasciata dov\'era non cambia niente', () => {
    const tasks = [make('a'), make('b'), make('c')];
    [['a', 0], ['b', 1], ['c', 2]].forEach(([id, at]) => {
      const result = drag(tasks, id, TODAY, at);
      assert(result.tasks === tasks && result.step === null, id);
    });
    const only = [make('a')];
    assert(drag(only, 'a', TODAY, 0).step === null, 'da sola');
    assert(O.drop(tasks, 'via', { date: TODAY }, NOW).step === null, 'non c\'è più');
    assert(O.drop([make('a', { done: true }), make('b')], 'a', { date: TODAY, before: 'b' }, NOW).step === null, 'completata intanto');
  });

  test('ordine.drop: una nuova va in fondo, anche dopo aver messo in fila le altre', () => {
    let tasks = [make('a', { createdAt: NOW - 3 }), make('b', { createdAt: NOW - 2 }), make('c', { createdAt: NOW - 1 })];
    tasks = drag(tasks, 'a', TODAY, 2).tasks;
    tasks = tasks.concat(make('n', { createdAt: NOW + 5000 }));
    assertEqual(day(tasks), 'bcan');
  });

  test('ordine.drop: quando tra due non c\'è più posto, i numeri si danno da capo e l\'ordine è lo stesso', () => {
    const same = ['a', 'b', 'c', 'd'].map(id => make(id, { createdAt: NOW })); // nate insieme, con «Più attività»
    const result = drag(same, 'd', TODAY, 1);
    assertEqual([day(result.tasks), result.step.changes.length], ['adbc', 4]);
    assert(orders(result.tasks).every(place => place < NOW), 'tutti nel passato: una nuova va in fondo');
    // Cento volte in mezzo alle stesse due: l'ordine resta quello chiesto, anche finita la precisione dei numeri
    let tasks = ['a', 'b', 'c'].map(id => make(id, { createdAt: NOW - 100 + id.charCodeAt(0) }));
    for (let i = 0; i < 100; i += 1) {
      const id = i % 2 ? 'b' : 'c';
      tasks = drag(tasks, id, TODAY, 1).tasks;
      assertEqual(day(tasks), i % 2 ? 'abc' : 'acb', 'volta ' + i);
    }
  });

  test('ordine.drop: le vicine che una lista nasconde restano al loro posto', () => {
    const tasks = [make('a'), make('x'), make('b', { createdAt: 30000 }), make('y', { createdAt: 40000 }), make('c', { createdAt: 50000 })];
    // Si vedono a, b e c; x e y, nascoste, restano dove sono
    const next = O.drop(tasks, 'c', { date: TODAY, after: 'a', before: 'b' }, NOW).tasks;
    assertEqual(day(next), 'acxby', 'subito dopo la vicina di sopra');
    assertEqual(day(O.drop(tasks, 'c', { date: TODAY, before: 'a' }, NOW).tasks), 'caxby');
    assertEqual(day(O.drop(tasks, 'a', { date: TODAY, after: 'b', before: 'c' }, NOW).tasks), 'xbayc');
    // Senza più posto in mezzo si rinumerano anche le nascoste, nello stesso ordine
    const tight = ['a', 'x', 'b', 'c'].map(id => make(id, { createdAt: 5 }));
    assertEqual(day(O.drop(tight, 'c', { date: TODAY, after: 'a', before: 'b' }, NOW).tasks), 'acxb');
    assertEqual(day(O.drop(tight, 'c', { date: TODAY, before: 'b' }, NOW).tasks), 'axcb', 'in cima a quelle che si vedono: subito prima della vicina');
  });

  test('ordine.drop: in un altro gruppo cambia anche il giorno, al posto scelto', () => {
    const tasks = [make('a'), make('b'), make('c'), make('u', { date: null }), make('l', { date: '2027-01-05' })];
    const plan = drag(tasks, 'u', TODAY, 1);
    assertEqual([day(plan.tasks), loose(plan.tasks), plan.step.moved], ['aubc', '', true]);
    const late = drag(tasks, 'l', TODAY, 0);
    assertEqual([day(late.tasks), late.tasks[4].date], ['labc', TODAY]);
    const out = drag(tasks, 'b', null, 0);
    assertEqual([loose(out.tasks), out.tasks[1].date], ['bu', null]);
    assertEqual(plain(O.drop([make('b')], 'b', { date: TOMORROW }, NOW).step.changes[0].after), plain(make('b', { date: TOMORROW })), 'in un giorno vuoto: solo il giorno');
  });

  test('ordine.drop: chi si ripete non resta senza data, e nel passato non ci va nessuna', () => {
    const tasks = [make('g', daily), make('u', { date: null }), make('l', { date: '2027-01-05' })];
    assertEqual([O.landing(tasks, 'g', null, NOW), O.landing(tasks, 'u', '2027-01-05', NOW), O.landing(tasks, 'via', TODAY, NOW)], [null, null, null]);
    assert(O.drop(tasks, 'g', { date: null, before: 'u' }, NOW).tasks === tasks, 'non cambia niente');
    assert(O.landing(tasks, 'l', '2027-01-05', NOW) === tasks[2], 'dov\'è già sì');
    assertEqual(O.landing(tasks, 'g', TOMORROW, NOW).date, TOMORROW);
  });

  test('ordine.slots: una senza ora sta dopo quelle con un\'ora; una con un\'ora ha solo il suo posto', () => {
    const rest = [make('e', { time: '09:00' }), make('f', { time: '15:00' }), make('a'), make('b')];
    assertEqual([O.slots(make('c'), rest), O.slots(make('c', { time: '12:00' }), rest), O.slots(make('c', { time: '20:00' }), rest)],
      [{ from: 2, to: 4 }, { from: 1, to: 1 }, { from: 2, to: 2 }]);
    assertEqual([O.slots(make('c'), []), O.slots(make('c', { date: null }), [make('a', { date: null }), make('b', { date: null })])], [{ from: 0, to: 0 }, { from: 0, to: 2 }]);
    // «In ritardo» va per giorno: dentro si sposta solo tra quelle dello stesso giorno
    const late = [make('a', { date: '2027-01-04' }), make('b', { date: '2027-01-05', time: '10:00' }), make('c', { date: '2027-01-05' }), make('d', { date: '2027-01-06' })];
    assertEqual([O.slots(make('z', { date: '2027-01-05' }), late), O.slots(make('z', { date: '2027-01-06' }), late), O.slots(make('z', { date: '2027-01-02' }), late)],
      [{ from: 2, to: 3 }, { from: 3, to: 4 }, { from: 0, to: 0 }]);
  });

  test('ordine.neighbours: contano solo quelle senza ora dello stesso giorno', () => {
    const rest = [make('e', { time: '09:00' }), make('a'), make('b')];
    assertEqual([0, 1, 2, 3].map(at => O.neighbours(make('c'), rest, at)),
      [{ after: null, before: null }, { after: null, before: 'a' }, { after: 'a', before: 'b' }, { after: 'b', before: null }]);
    assertEqual(O.neighbours(make('c'), [make('a', { date: TOMORROW }), make('b')], 1), { after: null, before: 'b' });
  });

  test('ordine: «Annulla» rimette posto e giorno; se intanto è cambiata, solo quello che è ancora com\'era', () => {
    const tasks = [make('a'), make('b'), make('c'), make('u', { date: null })];
    const back = (result, now = result.tasks) => plain(O.revert(now, result.step));
    assertEqual(back(drag(tasks, 'c', TODAY, 0)), plain(tasks), 'il posto');
    assertEqual(back(drag(tasks, 'u', TODAY, 1)), plain(tasks), 'il giorno e il posto');
    const again = drag(drag(tasks, 'c', TODAY, 0).tasks, 'c', TODAY, 1);
    assertEqual(day(back(again)), 'cab', 'torna al posto di prima, non a quello di nascita');
    const moved = drag(tasks, 'u', TODAY, 1);
    const renamed = moved.tasks.map(task => (task.id === 'u' ? { ...task, title: 'Nuovo nome' } : task));
    const undone = O.revert(renamed, moved.step).find(task => task.id === 'u');
    assertEqual([undone.title, undone.date, 'order' in undone], ['Nuovo nome', null, false], 'il nome nuovo resta');
    const elsewhere = moved.tasks.map(task => (task.id === 'u' ? { ...task, order: 99 } : task));
    assertEqual(O.revert(elsewhere, moved.step).find(task => task.id === 'u').order, 99, 'messa altrove intanto: resta lì');
    const same = ['a', 'b', 'c'].map(id => make(id, { createdAt: NOW }));
    assertEqual(back(drag(same, 'c', TODAY, 1)), plain(same), 'anche dopo aver dato i numeri da capo');
  });

  test('ordine.top: «In cima», nell\'ordine in cui sono state scelte, ognuna nel suo giorno', () => {
    const tasks = [make('a'), make('b'), make('c'), make('d'), make('u', { date: null }), make('v', { date: null }), make('t', { time: '12:00' })];
    const result = O.top(tasks, ['d', 'v', 'b', 't'], NOW);
    assertEqual([day(result.tasks), loose(result.tasks), result.step.total, result.step.left, result.step.changes.length], ['dbac', 'vu', 3, 1, 3]);
    assertEqual(plain(O.revert(result.tasks, result.step)), plain(tasks));
    assertEqual(day(O.top(tasks, ['c', 'a', 'd', 'b'], NOW).tasks), 'cadb', 'tutte: un ordine nuovo in un colpo solo');
    assert(O.top(tasks, ['a', 'b'], NOW).step === null && O.top(tasks, ['a', 'b'], NOW).tasks === tasks, 'già in cima, in quest\'ordine');
    assertEqual(day(O.top(tasks, ['b', 'a'], NOW).tasks), 'bacd', 'già in cima, ma al contrario');
    assert(O.top(tasks, ['t', 'via'], NOW).step === null, 'solo con un\'ora: niente');
  });

  test('ordine: chi si ripete tiene il suo posto alla volta dopo', () => {
    const task = make('g', { ...daily, order: 500 });
    const next = T.toggleDone([task, make('a')], 'g', true, NOW).next;
    assertEqual([next.date, next.order, 'order' in T.toggleDone([make('g', daily)], 'g', true, NOW).next], [TOMORROW, 500, false]);
    assertEqual(T.updateTask([task], 'g', { ...T.editableFields(task), title: 'Altro' }).tasks[0].order, 500, 'e modificandola');
  });

  test('ordine: letto dalla memoria resta un numero, e un valore che non va sparisce', () => {
    const read = order => { const task = ST.sanitizeTask({ ...make('a'), order }); return 'order' in task ? task.order : 'niente'; };
    assertEqual([read(12.5), read(-3), read(0), read('4'), read(null), read(NaN), read(Infinity)], [12.5, -3, 0, 'niente', 'niente', 'niente', 'niente']);
  });

  test('ordine: le frasi', () => {
    assertEqual([O.placeText(2, 5), O.timedText(make('t', { time: '15:00' }))], ['2ª di 5', 'Ha un\'ora: resta alle 15:00']);
    const top = (total, left, timed) => O.topText({ total, left, timed }).replace(/\u00a0/g, ' ');
    assertEqual([top(1, 0), top(3, 0), top(2, 1, true), top(1, 3, true)],
      ['In cima', '3 attività in cima', '2 attività in cima · 1 resta alla sua ora', 'In cima · 3 restano alla loro ora']);
    assertEqual([top(2, 1, false), top(1, 3, false)], ['2 attività in cima · 1 resta dov\'è', 'In cima · 3 restano dove sono'], 'anche una che scade presto');
  });

  test('ordine.movedText: portata in un altro giorno; a oggi con un\'ora già passata, resta senza', () => {
    const tasks = [make('a'), make('l', { date: '2027-01-07', time: '09:00' }), make('m', { date: '2027-01-07', time: '18:00' }), make('g', { ...daily, date: '2027-01-07', time: '09:00' }),
      make('t', { date: TOMORROW })];
    const said = (id, date) => { const { tasks: next, step } = drag(tasks, id, date, 0); return [O.movedText(step, tasks.find(task => task.id === id), TODAY), next.find(task => task.id === id).time]; };
    assertEqual([said('l', TODAY), said('m', TODAY), said('g', TODAY)],
      [['Spostata a oggi, senza ora', null], ['Spostata a oggi', '18:00'], ['Spostata a oggi, solo questa volta', '09:00']]);
    assertEqual([said('a', TOMORROW)[0], said('a', null)[0]], ['Spostata a domani', 'Ora è in «Da pianificare»']);
  });

  test('ordine.topNote: sotto «In cima», prima di quali andrebbero', () => {
    const note = (...tasks) => O.topNote(tasks, TODAY).replace(/\u00a0/g, ' ');
    const loose = make('u', { date: null });
    const late = make('l', { date: '2027-01-05' });
    const timed = make('t', { time: '12:00' });
    assertEqual([note(make('a'), make('b')), note(loose), note(late), note(make('a'), loose), note(make('a'), late)],
      ['prima delle altre di oggi', 'prima delle altre senza data', 'prima delle altre del suo giorno', 'prima delle altre del loro giorno', 'prima delle altre del loro giorno']);
    assertEqual([note(make('a'), timed), note(loose, timed, { ...timed, id: 'z' }), note(timed), note()],
      ['prima delle altre di oggi · 1 ha un\'ora e resta', 'prima delle altre senza data · 2 hanno un\'ora e restano', '', '']);
  });

  /* ---------- Il posto che si apre, mentre la si trascina ---------- */

  // Una colonna, dall'alto: un titolo, l'elenco A con tre card, un titolo, l'elenco B con due. Card alte 100 px, a 10 px l'una dall'altra
  const box = (top, height, parent = -1, left = 0, width = 300) => ({ top, left, width, height, parent });
  const COLUMN = [box(0, 40), box(40, 320), box(40, 100, 1), box(150, 100, 1), box(260, 100, 1), box(380, 40), box(420, 210), box(420, 100, 6), box(530, 100, 6)];
  const LAST = { index: 4, height: 100, gap: 10 }; // la terza di A
  const listA = { name: 'A', list: 1, cards: [2, 3], from: 0, to: 2 };
  const listB = { name: 'B', list: 6, cards: [7, 8], from: 0, to: 2 };
  /** Dove va con il centro a `y`: "B1" (il posto 1 di B), o null se resta dov'è. */
  const where = (zones, y, more = {}) => {
    const spot = O.nearest(zones, { height: 100, y, ...more });
    return spot && spot.group.name + spot.at;
  };

  test('ordine.zones: i posti di ogni elenco, come sono senza la card in mano; il suo non c\'è', () => {
    const zones = O.zones(COLUMN, LAST, [listA, listB]);
    assertEqual(zones.map(zone => [zone.group.name, zone.top, zone.bottom, zone.home]), [['A', 40, 260, 260], ['B', 310, 530, null]]);
    assertEqual(zones.map(zone => zone.spots.map(spot => [spot.at, spot.top, spot.index])), [[[0, 40, 2], [1, 150, 3]], [[0, 310, 7], [1, 420, 8], [2, 530, 9]]],
      'gli elenchi sotto sono saliti nel suo vuoto');
    assertEqual(O.zones(COLUMN, { index: -1, height: 80, gap: 10 }, [listB]).map(zone => zone.spots.map(spot => spot.top)), [[420, 530, 640]], 'da un\'altra scheda niente sale');
  });

  test('ordine.nearest: prima l\'elenco, poi il posto più vicino in quell\'elenco', () => {
    const zones = O.zones(COLUMN, LAST, [listA, listB]);
    assertEqual([310, 260, 250, 90, -200].map(y => where(zones, y)), [null, null, 'A1', 'A0', 'A0'], 'dov\'era, poi un posto alla volta, e oltre il primo resta il primo');
    assertEqual([330, 340, 400, 470, 2000].map(y => where(zones, y)), [null, 'B0', 'B0', 'B1', 'B2'], 'a metà strada tra i due elenchi passa a quello sotto');
    // Una con un'ora ha un posto solo: vale da tutto l'elenco, anche se un altro è più vicino
    const timed = O.zones(COLUMN, LAST, [{ ...listA, from: 2, to: 2 }, { ...listB, from: 0, to: 0 }]);
    assertEqual([90, 200, 400, 580].map(y => where(timed, y)), [null, null, 'B0', 'B0']);
  });

  test('ordine.nearest: su un elenco dove non può stare resta dov\'è, e non va in quello accanto', () => {
    const zones = O.zones(COLUMN, LAST, [listA, { ...listB, ...O.NOWHERE }]);
    assertEqual([200, 340, 580].map(y => where(zones, y)), ['A1', null, null]);
    // Chi viene da un elenco senza ordine («In ritardo») resta lì finché non ne esce
    const late = O.zones(COLUMN, { index: 2, height: 100, gap: 10 }, [listB]);
    assertEqual(late.map(zone => [zone.group.name, zone.top, zone.bottom, zone.home, zone.spots.length]), [['B', 310, 530, null, 3], [undefined, 40, 260, 40, 0]]);
    assertEqual([90, 200, 310, 345].map(y => where(late, y)), [null, null, null, 'B0']);
  });

  test('ordine.nearest: con il mouse conta la colonna, e solo se l\'elenco è lì vicino', () => {
    const zones = O.zones(COLUMN, LAST, [listA, listB]);
    assertEqual([where(zones, 250, { x: 150, reach: 100 }), where(zones, 250, { x: 301, reach: 100 }), where(zones, 250, { x: -1, reach: 100 })], ['A1', null, null]);
    assertEqual([where(zones, 680, { x: 150, reach: 100 }), where(zones, 681, { x: 150, reach: 100 })], ['B2', null], 'fino a 100 px sotto l\'ultimo posto');
  });

  test('ordine.zones: un elenco vuoto non ha posti, e da sola nel suo resta dov\'è', () => {
    const alone = [box(0, 40), box(40, 100), box(40, 100, 1), box(160, 0)];
    const zones = O.zones(alone, { index: 2, height: 100, gap: 10 }, [{ list: 1, cards: [], from: 0, to: 0 }, { list: 3, cards: [], from: 0, to: 0 }]);
    assertEqual(zones.map(zone => [zone.group.list, zone.top, zone.bottom, zone.home, zone.spots.length]), [[1, 40, 40, 40, 0]]);
  });

  test('ordine.shifts: le card dopo le fanno posto, e quello che c\'è sotto non balla', () => {
    const [inA, inB] = O.zones(COLUMN, LAST, [listA, listB]);
    assertEqual(O.shifts(COLUMN, LAST, inA.spots[0]), [0, 0, 110, 110, 110, 0, 0, 0, 0], 'nel suo elenco si muovono solo le due sopra (lei, che non si vede, non conta)');
    assertEqual(O.shifts(COLUMN, LAST, inB.spots[1]), [0, 0, 0, 0, 0, -110, -110, 0, 110], 'in quello sotto: il titolo e l\'elenco salgono, e la sua ultima resta a quell\'altezza');
    // Due colonne: quella accanto non si muove
    const columns = [box(0, 500, -1, 0, 200), box(0, 100, 0, 0, 200), box(110, 100, 0, 0, 200), box(0, 500, -1, 220, 200), box(0, 100, 3, 220, 200), box(600, 50, -1, 0, 420)];
    const [, right] = O.zones(columns, { index: 1, height: 100, gap: 10 }, [{ list: 0, cards: [2], from: 0, to: 1 }, { list: 3, cards: [4], from: 0, to: 1 }]);
    assertEqual(O.shifts(columns, { index: 1, height: 100, gap: 10 }, right.spots[0]), [0, 0, -110, 0, 110, 0]);
  });

  test('ordine.pull: vicino ai bordi la pagina scorre, e chi parte già lì non la vede scappare', () => {
    assertEqual([400, 72, 728].map(y => O.pull(y, 400, 0, 800)), [0, 0, 0]);
    assertEqual([36, 0, -50, 764, 800, 900].map(y => Math.round(O.pull(y, 400, 0, 800))), [-450, -900, -900, 450, 900, 900], 'sempre più in fretta, fino a un massimo');
    assertEqual([760, 783].map(y => O.pull(y, 760, 0, 800)), [0, 0], 'presa vicino al bordo');
    assert(O.pull(800, 760, 0, 800) > 0 && O.pull(700, 760, 0, 800) === 0, 'finché non la si porta più in là');
    assertEqual(O.pull(60, 400, 0, 800, 24), 0, 'sopra il calendario il bordo è più stretto');
  });
})();
