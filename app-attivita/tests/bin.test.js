/*
 * Test di «Eliminate di recente» (P-019, passo 19.3): le regole di js/bin.js. Quanto restano, quante se ne tengono, che cosa
 * torna e dove, che cosa se ne va se l'attività c'è di nuovo, quello che si salva e quello che dicono le righe.
 */
(function () {
  'use strict';

  const { test, assert, assertEqual } = window.AuraTest;
  const { bin: B, tasks: T, storage } = window.Aura;

  const DAY = 24 * 60 * 60 * 1000;
  const NOW = new Date(2027, 0, 8, 10, 20).getTime(); // venerdì 8 gennaio 2027
  const task = (id, title, more = {}) => storage.sanitizeTask({ id, title, createdAt: NOW - 90 * DAY, ...more });
  const tasks = [task('a', 'Dentista', { date: '2027-01-12', time: '15:00', note: 'Portare la tessera' }), task('b', 'Spesa'), task('c', 'Palestra')];
  const done = ['uno', 'due', 'tre', 'quattro', 'cinque'].map((title, i) => task('d' + i, title, { done: true, completedAt: NOW - i * DAY, pointsAwarded: 10 }));
  const titles = list => list.map(({ title }) => title);
  const inside = list => list.map(({ id }, index) => ({ task: list.find(one => one.id === id), index }));

  /** Elimina un'attività come fa l'app: { tasks, entries }. */
  function deleted(list, id, entries = [], now = NOW) {
    const { tasks: next, removed, index } = T.removeTask(list, id);
    return { tasks: next, entries: B.add(entries, [{ task: removed, index }], now) };
  }

  /** La memoria del browser, finta. */
  const memory = () => ({
    data: {},
    getItem(key) { return key in this.data ? this.data[key] : null; },
    setItem(key, value) { this.data[key] = value; },
    removeItem(key) { delete this.data[key]; }
  });

  test('bin: un\'attività eliminata resta com\'era, e «Ripristina» la rimette al suo posto', () => {
    const { tasks: left, entries } = deleted(tasks, 'b');
    assertEqual([titles(left), B.count(entries), B.titleOf(entries[0])], [['Dentista', 'Palestra'], 1, 'Spesa']);
    const back = B.restore(entries, entries[0].id, left);
    assertEqual([back.tasks, titles(back.restored)], [tasks, ['Spesa']]);
    assertEqual(B.settle(entries, back.tasks), [], 'e dall\'elenco se ne va');
    assertEqual(B.restoredText(back.restored), '«Spesa» è tornata al suo posto.');
    assertEqual(B.restore(entries, 'altra', left), null, 'una riga che non c\'è più');
    assertEqual(B.restore(entries, entries[0].id, tasks).tasks, tasks, 'se intanto c\'è di nuovo non si ripete');
  });

  test('bin: se la sua serie è ripartita, una ripetizione torna senza regola, perché da fare ce n\'è una sola per volta', () => {
    const gym = (id, more = {}) => task(id, 'Palestra', { date: '2027-01-08', repeat: { every: 'week', days: [1, 5] }, seriesId: 'gym', ...more });
    const { tasks: left, entries } = deleted([gym('gym_20270108'), task('b', 'Spesa')], 'gym_20270108');
    const back = more => B.restore(entries, entries[0].id, left.concat(more)).tasks.find(({ id }) => id === 'gym_20270108').repeat;
    assertEqual(back([]), { every: 'week', days: [1, 5] }, 'la serie è finita con lei: torna a ripetersi');
    assertEqual(back([gym('gym', { date: '2027-01-04', done: true, completedAt: NOW, pointsAwarded: 10 })]), { every: 'week', days: [1, 5] }, 'quelle già fatte non contano');
    assertEqual(back([gym('gym', { date: '2027-01-04' })]), null, 'ce n\'è già una da fare');
  });

  test('bin: le completate tolte con «Svuota» stanno in una riga: tornano tutte insieme, o una sola', () => {
    const mixed = [done[0], tasks[0], ...done.slice(1), tasks[1]];
    const { tasks: left, removed } = T.removeCompleted(mixed);
    const entries = B.add([], removed, NOW);
    assertEqual([entries.length, B.count(entries), B.titleOf(entries[0])], [1, 5, '5 attività completate']);
    const all = B.restore(entries, entries[0].id, left);
    assertEqual([all.tasks, B.restoredText(all.restored)], [mixed, '5 attività sono tornate al loro posto.']);
    const one = B.restore(entries, entries[0].id, left, 'd2');
    assertEqual([titles(one.restored), one.tasks.length], [['tre'], 3]);
    const rest = B.settle(entries, one.tasks);
    assertEqual([rest[0].id === entries[0].id, B.titleOf(rest[0])], [true, '4 attività completate']);
    assertEqual(B.restore(entries, entries[0].id, left, 'x'), null);
    assert(B.add(entries, [], NOW) === entries, 'niente da eliminare');
  });

  test('bin: dopo trenta giorni se ne vanno, e le più recenti stanno sopra', () => {
    const old = deleted(tasks, 'a', [], NOW - 29 * DAY);
    const { entries } = deleted(old.tasks, 'b', old.entries);
    assertEqual(entries.map(B.titleOf), ['Spesa', 'Dentista']);
    assert(B.trim(entries, NOW) === entries, 'lo stesso elenco, se non cambia niente');
    assertEqual(B.trim(entries, NOW + DAY - 1).map(B.titleOf), ['Spesa', 'Dentista']);
    assertEqual(B.trim(entries, NOW + DAY).map(B.titleOf), ['Spesa']);
    assertEqual([0, 1, 22.5, 23, 28.5, 29, 29.999].map(days => B.daysLeft({ at: NOW - days * DAY }, NOW)), [30, 29, 8, 7, 2, 1, 1]);
  });

  test('bin: se ne tengono al massimo duecento righe e mille attività, ma l\'ultima resta sempre intera', () => {
    let entries = [];
    for (let i = 0; i < 205; i++) entries = B.add(entries, [{ task: task('t' + i, 'Attività ' + i), index: 0 }], NOW + i);
    assertEqual([entries.length, B.titleOf(entries[0]), B.titleOf(entries[199])], [B.LIMITS.entries, 'Attività 204', 'Attività 5']);
    const many = (count, name) => Array.from({ length: count }, (_, i) => ({ task: { ...done[0], id: name + i }, index: i }));
    const two = B.add(B.add([], many(600, 'x'), NOW), many(600, 'y'), NOW + 1);
    assertEqual([two.length, two[0].at], [1, NOW + 1], 'per la seconda non c\'è posto');
    const year = B.add(two, many(3650, 'z'), NOW + 2);
    assertEqual([year.length, B.count(year), B.titleOf(year[0])], [1, 3650, '3650 attività completate']);
    assertEqual(B.count(B.add(year, many(1, 'w'), NOW + 3)), 1, 'e quando non è più l\'ultima lascia il posto');
  });

  test('bin: un\'attività che c\'è di nuovo non è più tra le eliminate', () => {
    const { entries } = deleted(tasks, 'a');
    assertEqual(B.settle(entries, tasks), [], '«Annulla»');
    assert(B.settle(entries, [tasks[1]]) === entries, 'lo stesso elenco se non cambia niente');
    const both = B.add([], inside(tasks.slice(0, 2)), NOW);
    assertEqual(B.settle(both, [tasks[0]])[0].tasks.map(({ task: one }) => one.id), ['b'], 'di una riga con due, ne resta una');
  });

  test('bin: nella memoria del browser si rilegge uguale, e vuoto non lascia niente', () => {
    const area = memory();
    const { tasks: left, entries } = deleted(tasks, 'a');
    const store = B.open(area, () => NOW);
    assertEqual([store.read(left), store.write(entries)], [[], true]);
    assert(store.read(left) === entries, 'non si interpreta di nuovo');
    const other = B.open(area, () => NOW);
    assertEqual(other.read(left), entries, 'da un\'altra scheda');
    other.write(deleted(left, 'b', entries).entries);
    assertEqual(store.read(left.slice(1)).map(B.titleOf), ['Spesa', 'Dentista'], 'e qui si vede quello che è cambiato di là');
    assertEqual([store.read(tasks), Object.keys(area.data)], [[], []]);
    store.write(entries);
    assertEqual([B.open(area, () => NOW + 30 * DAY).read(left), Object.keys(area.data)], [[], []], 'passati trenta giorni');
  });

  test('bin: una memoria scritta male, piena o assente non rompe niente', () => {
    const area = memory();
    ['{', 'null', '{"a":1}', '[1,null,{"at":"x"},{"at":1}]', JSON.stringify([{ at: NOW, tasks: [{ task: { title: '' } }, 3] }])].forEach(text => {
      area.setItem(B.KEY, text);
      assertEqual([B.open(area, () => NOW).read([]), Object.keys(area.data)], [[], []], text);
    });
    area.setItem(B.KEY, JSON.stringify([{ at: NOW + 90 * DAY, tasks: [{ task: { id: 'z', title: 'Dal futuro' }, index: -4 }] }]));
    const [future] = B.open(area, () => NOW).read([]);
    assertEqual([future.at, future.tasks[0].index, B.titleOf(future)], [NOW, 0, 'Dal futuro'], 'un orologio che era avanti');
    const { tasks: left, entries } = deleted(tasks, 'a');
    const refuse = () => { throw new Error('no'); };
    [{ ...memory(), setItem: refuse }, { getItem: refuse, setItem: refuse, removeItem: refuse }].forEach(broken => {
      const store = B.open(broken, () => NOW);
      assertEqual([store.read(left), store.write(entries), store.read(left)], [[], false, entries], 'resta fino a quando si chiude l\'app');
    });
  });

  test('bin: le righe dicono quando, che attività era e, negli ultimi giorni, quanto manca', () => {
    const at = (days, one = tasks[0]) => ({ at: NOW - days * DAY, tasks: [{ task: one, index: 0 }] });
    assertEqual([0, 1, 2, 11].map(days => B.dayText(NOW - days * DAY, NOW)), ['oggi', 'ieri', 'mer 6', 'lun 28 dic']);
    assertEqual(B.detailOf(at(0), NOW), ['Eliminata oggi', 'era per mar 12, 15:00']);
    assertEqual(B.detailOf(at(23, tasks[1]), NOW), ['Eliminata mer 16 dic', 'ancora 7 giorni']);
    assertEqual(['2027-01-15', '2027-02-10', '2027-01-07'].map(deadline => B.detailOf(at(0, { ...tasks[1], deadline }), NOW)[1]),
      ['da fare entro ven 15', 'da fare entro mer 10 feb', 'da fare entro ieri']);
    assertEqual(B.detailOf(at(0, { ...tasks[0], deadline: '2027-01-15' }), NOW)[1], 'era per mar 12, 15:00', 'il giorno viene prima');
    assertEqual(B.detailOf(at(29.5, done[1]), NOW), ['Eliminata mer 9 dic', 'completata ieri', 'ultimo giorno']);
    assertEqual(B.detailOf({ at: NOW - DAY, tasks: inside(done) }, NOW), ['Eliminate ieri']);
    assertEqual([B.countText(1), B.countText(12345)], ['1 attività', '12.345 attività']);
  });

  test('bin: si cercano come in «Cerca», nel titolo e nella nota', () => {
    const first = deleted(tasks, 'a');
    const { entries } = deleted(first.tasks, 'b', first.entries, NOW + 1);
    assertEqual(B.find(entries, 'dent').map(({ task: one }) => one.id), ['a']);
    assertEqual(B.find(entries, 'tessera').map(({ entry }) => entry.id), [entries[1].id]);
    assertEqual([B.find(entries, 'palestra').length, B.find(entries, '').length], [0, 0]);
    assertEqual(B.find(B.add(entries, inside([done[2]]), NOW + 2), 'e').map(({ task: one }) => one.title), ['tre', 'Spesa', 'Dentista'], 'prima l\'ultima eliminata');
  });
})();
