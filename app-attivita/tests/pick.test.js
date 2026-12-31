/*
 * Aura Tasks — test di più attività insieme (js/pick.js, P-020, passo 20.2) e dei completamenti in gruppo (js/points.js).
 */
(function () {
  'use strict';

  const { test, assert, assertEqual } = window.AuraTest;
  const { pick: PK, tasks: T, points: P, lists: LS, utils } = window.Aura;

  const NOW = new Date(2027, 0, 8, 10, 0).getTime(); // venerdì 8 gennaio 2027
  const TODAY = '2027-01-08';
  const plain = value => JSON.parse(JSON.stringify(value));

  const make = (id, more = {}) => ({
    id, title: 'Attività ' + id, duration: 30, energy: 'medium', date: null, time: null, done: false,
    createdAt: 1, completedAt: null, pointsAwarded: null, repeat: null, seriesId: null, ...more
  });
  const stateOf = (tasks, done = {}) => ({ tasks, stats: P.derive({ ...P.emptyStats(), done }) });
  const openIds = tasks => tasks.filter(task => !task.done).map(task => task.id);
  const daily = { repeat: { every: 'day' }, seriesId: 'b' };

  test('pick: si tocca per scegliere e per togliere; «Tutte» aggiunge quelle che mancano, o le toglie', () => {
    assertEqual([PK.toggle([], 'a'), PK.toggle(['a', 'b'], 'a'), PK.toggle(['a'], 'b')], [['a'], ['b'], ['a', 'b']]);
    assertEqual([PK.toggleAll(['x', 'b'], ['a', 'b', 'c']), PK.toggleAll(['x', 'c', 'a', 'b'], ['a', 'b', 'c'])], [['x', 'b', 'a', 'c'], ['x']]);
  });

  test('pick.range: da quella toccata prima fino a questa, nell\'ordine in cui si vedono', () => {
    const order = ['a', 'b', 'c', 'd', 'e'];
    assertEqual([PK.range(['b'], order, 'b', 'd'), PK.range(['d'], order, 'd', 'b')], [['b', 'c', 'd'], ['d', 'b', 'c']]);
    assertEqual([PK.range([], order, null, 'c'), PK.range(['z'], order, 'z', 'c')], [['c'], ['z', 'c']], 'senza una prima, solo questa');
    assertEqual(PK.range(['a'], order, 'a', 'x'), ['a'], 'non si vede: non cambia niente');
  });

  test('pick.keep: restano scelte solo quelle da fare che si vedono', () => {
    const tasks = [make('a'), make('b', { done: true }), make('c')];
    assertEqual(PK.keep(['a', 'b', 'c', 'via'], tasks, ['a', 'b', 'via']), ['a']);
    const ids = ['a', 'c'];
    assert(PK.keep(ids, tasks, ['c', 'a']) === ids, 'se non cambia niente è lo stesso elenco');
  });

  test('pick.complete: gli stessi punti, le stesse ripetizioni e la stessa serie che una alla volta', () => {
    const yesterday = { y1: { day: '2027-01-07', points: 10, at: NOW - 86400000 }, y2: { day: '2027-01-06', points: 10, at: NOW - 2 * 86400000 } };
    const state = stateOf([make('a', { date: TODAY }), make('b', { date: '2027-01-07', time: '09:00', ...daily }), make('c', { energy: 'high', duration: 90 }), make('d')], yesterday);
    const all = PK.complete(state, ['c', 'a', 'b'], NOW);
    const one = ['c', 'a', 'b'].reduce((from, id) => {
      const result = P.setDone(from, id, true, NOW);
      return { tasks: result.tasks, stats: result.stats, points: from.points + result.points, reached: from.reached.concat(result.reached), streak: result.streak };
    }, { ...state, points: 0, reached: [] });
    assertEqual([plain(all.tasks), plain(all.stats)], [plain(one.tasks), plain(one.stats)]);
    assertEqual([all.points, all.reached, all.streak], [one.points, one.reached, one.streak]);
    assertEqual([all.streak, all.reached, openIds(all.tasks)], [3, [3], ['d', 'b_20270109']], 'la serie tocca tre giorni, e la ripetizione torna domani');
    assertEqual(all.step.done.map(({ id, next }) => [id, next && next.date]), [['c', null], ['a', null], ['b', '2027-01-09']]);
  });

  test('pick.complete: quelle già fatte o sparite si saltano, e senza niente da fare non cambia niente', () => {
    const state = stateOf([make('a'), make('b', { done: true, completedAt: NOW - 1000, pointsAwarded: 10 })], { b: { day: TODAY, points: 10, at: NOW - 1000 } });
    assertEqual(PK.complete(state, ['via', 'b', 'a'], NOW).step.done.map(({ id }) => id), ['a']);
    const none = PK.complete(state, ['via', 'b'], NOW);
    assert(none.step === null && none.tasks === state.tasks && none.stats === state.stats, 'gli stessi oggetti di prima');
  });

  test('pick.revert dopo «Fatte»: tutto com\'era, anche due volte della stessa serie; una prossima volta cambiata resta', () => {
    const state = stateOf([make('a', { date: TODAY }), make('b', { date: TODAY, ...daily }), make('c')]);
    const { tasks, stats, step } = PK.complete(state, ['a', 'b', 'c'], NOW);
    const back = PK.revert({ tasks, stats }, step, NOW + 5000);
    assertEqual([plain(back.tasks), plain(back.stats.done), back.stats.totalPoints], [plain(state.tasks), {}, 0]);
    // La volta di domani intanto ha un altro titolo: resta, e quella di oggi torna da fare senza ripetersi
    const changed = tasks.map(task => (task.id === 'b_20270109' ? { ...task, title: 'Cambiata' } : task));
    const kept = PK.revert({ tasks: changed, stats }, step, NOW + 5000);
    assertEqual(kept.tasks.filter(task => !task.done).map(task => [task.id, Boolean(task.repeat)]), [['a', false], ['b', false], ['c', false], ['b_20270109', true]]);
  });

  test('P.uncomplete: di una sola è l\'«Annulla» di sempre', () => {
    const state = stateOf([make('a', { date: TODAY }), make('b', { date: TODAY, ...daily })], { x: { day: '2027-01-07', points: 10, at: 1 } });
    const result = P.setDone(state, 'b', true, NOW);
    const back = P.uncomplete(result, [{ id: 'b', next: result.next }], NOW);
    assertEqual([plain(back.tasks), plain(back.stats.done)], [plain(state.tasks), plain(state.stats.done)]);
    assert(P.uncomplete(state, [{ id: 'a', next: null }], NOW).stats === state.stats, 'non era completata: non cambia niente');
  });

  test('pick.move: ognuna nel suo giorno nuovo; senza data, quelle che si ripetono restano; «Annulla» le rimette', () => {
    const tasks = [make('a', { date: '2027-01-05', time: '08:00' }), make('b', { date: TODAY, ...daily }), make('c'), make('d', { date: '2027-01-09' })];
    const saturday = PK.move(tasks, ['a', 'b', 'c', 'd'], '2027-01-09', NOW);
    assertEqual(saturday.tasks.map(task => [task.id, task.date, task.time]), [['a', '2027-01-09', '08:00'], ['b', '2027-01-09', null], ['c', '2027-01-09', null], ['d', '2027-01-09', null]]);
    assertEqual([saturday.step.changes.length, saturday.step.left], [3, 1], 'una c\'era già');
    assertEqual(plain(PK.revert({ tasks: saturday.tasks, stats: 1 }, saturday.step, NOW).tasks), plain(tasks));
    assertEqual(PK.move(tasks, ['a', 'c'], TODAY, NOW).tasks.slice(0, 3).map(task => [task.date, task.time]), [[TODAY, null], [TODAY, null], [TODAY, null]], 'a oggi, un\'ora già passata se ne va');
    const someday = PK.move(tasks, ['a', 'b'], null, NOW);
    assertEqual([someday.tasks.map(task => task.date), someday.step.left], [[null, TODAY, null, '2027-01-09'], 1]);
    assert(PK.move(tasks, ['b'], null, NOW).step === null, 'niente da spostare: nessun passo');
    assert(PK.move(tasks, ['a'], '2027-01-01', NOW).step === null, 'mai in un giorno passato');
  });

  test('pick.setList: cambia solo la lista; «Annulla» rimette quella di prima, e lascia le modifiche fatte intanto', () => {
    const tasks = [make('a', { note: 'Con la tessera' }), make('b', { list: 'casa' }), make('c', { list: 'lavoro', date: TODAY }), make('d', { list: null })];
    const { tasks: next, step } = PK.setList(tasks, ['a', 'b', 'c', 'd'], 'casa');
    assertEqual([next.map(LS.idOf), step.changes.map(({ id }) => id)], [['casa', 'casa', 'casa', 'casa'], ['a', 'c', 'd']]);
    assertEqual([next[0].note, next[2].date], ['Con la tessera', TODAY]);
    const back = PK.revert({ tasks: next.map(task => (task.id === 'a' ? { ...task, title: 'Cambiata' } : task.id === 'c' ? { ...task, list: 'altra' } : task)), stats: 1 }, step, NOW);
    assertEqual(back.tasks.map(task => [task.title, 'list' in task, LS.idOf(task)]), [['Cambiata', false, null], ['Attività b', true, 'casa'], ['Attività c', true, 'altra'], ['Attività d', true, null]]);
    assertEqual(PK.setList(tasks, ['b', 'c', 'a'], null).tasks.map(LS.idOf), [null, null, null, null], 'nessuna lista');
    assert(PK.setList(tasks, ['b'], 'casa').step === null, 'era già lì');
  });

  test('pick.remove: via tutte insieme, e «Annulla» le rimette al loro posto', () => {
    const tasks = ['a', 'b', 'c', 'd', 'e'].map(id => make(id));
    const { tasks: next, step } = PK.remove(tasks, ['d', 'a', 'b', 'via']);
    assertEqual([next.map(task => task.id), step.changes.map(({ id }) => id)], [['c', 'e'], ['d', 'a', 'b']]);
    assertEqual(PK.revert({ tasks: next, stats: 1 }, step, NOW).tasks.map(task => task.id), ['a', 'b', 'c', 'd', 'e']);
  });

  test('pick: le frasi della barra e dell\'avviso', () => {
    const text = (step, more) => PK.doneText(step, { today: TODAY, ...more }).join(' · ');
    const step = (kind, n, more = {}) => ({ kind, changes: Array.from({ length: n }, (_, i) => ({ id: 'x' + i, before: make('x' + i), after: make('x' + i) })), ...more });
    assertEqual([PK.barText([]), PK.barText([make('a')]), PK.barText([make('a'), make('b', { duration: 50 }), make('c')])].map(value => value.replace(/\u00a0/g, ' ')),
      ['Tocca quelle che vuoi', '1 scelta · 30 min', '3 scelte · 1 h 50 min']);
    assertEqual([text({ kind: 'done', done: [1, 2, 3] }, { praise: '🔥 3 giorni di fila · +45 punti' }), text({ kind: 'done', done: [1] }, { praise: '+10 punti' }), text({ kind: 'done', done: [1, 2] })],
      ['Completate 3 attività · 🔥 3 giorni di fila · +45 punti', 'Completata 1 attività · +10 punti', 'Completate 2 attività']);
    assertEqual([text(step('move', 3, { date: '2027-01-09' })), text(step('move', 1, { date: '2027-01-14' })), text(step('move', 2, { date: null }))], ['3 attività a domani', '1 attività a gio 14', '2 attività senza data']);
    const lists = [{ id: 'casa', name: 'Casa', color: 'orange', createdAt: 1 }];
    assertEqual([text(step('list', 5, { list: 'casa' }), { lists }), text(step('list', 2, { list: null }), { lists }), text(step('remove', 4)), text(step('remove', 1))],
      ['5 attività in «Casa»', '2 attività senza lista', 'Eliminate 4 attività', 'Eliminata 1 attività']);
  });

  test('pick: l\'avviso dice anche quello che non ci si aspetta: l\'ora passata che non c\'è più, la ripetizione che finisce', () => {
    const tasks = [make('a', { date: '2027-01-05', time: '08:00' }), make('b', { date: '2027-01-06', time: '09:00' }), make('c'), make('d', { date: '2027-01-07', time: '18:00' }), make('e', { date: TODAY, ...daily })];
    const say = ({ step }) => PK.doneText(step, { today: TODAY });
    assertEqual(say(PK.move(tasks, ['a', 'c', 'd'], TODAY, NOW)), ['3 attività a oggi', '1 senza l\'ora, già passata'], 'le 18 devono ancora venire');
    assertEqual(say(PK.move(tasks, ['a', 'b'], TODAY, NOW)), ['2 attività a oggi', '2 senza l\'ora, già passata']);
    assertEqual(say(PK.move(tasks, ['a', 'b'], null, NOW)), ['2 attività senza data'], 'senza data l\'ora non c\'è mai: non serve dirlo');
    assertEqual([say(PK.remove(tasks, ['a', 'e'])), say(PK.remove(tasks.concat(make('f', { date: TODAY, ...daily, seriesId: 'f' })), ['e', 'f']))],
      [['Eliminate 2 attività', '1 non si ripete più'], ['Eliminate 2 attività', '2 non si ripetono più']]);
  });

  test('pick: i nomi delle caselle, «Tutte» o «Nessuna», il titolo del foglio, e «Senza data» con quelle che si ripetono', () => {
    assertEqual([PK.cardLabel(make('a')), PK.cardLabel(make('b', { title: 'Dentista', time: '15:00' }))], ['Attività a', 'Dentista, alle 15:00']);
    assertEqual([PK.weekLabel('Modifica: Modifica: il CV, alle 9, 30 min'), PK.weekLabel('Dentista')], ['Modifica: il CV, alle 9, 30 min', 'Dentista'], 'solo l\'inizio, una volta');
    assertEqual([PK.allText([], ['a', 'b']), PK.allText(['a'], ['a', 'b']), PK.allText(['b', 'x', 'a'], ['a', 'b'])], ['Tutte', 'Tutte', 'Nessuna']);
    assertEqual([PK.sheetTitle('days', 1), PK.sheetTitle('days', 3), PK.sheetTitle('lists', 2)], ['Sposta 1 attività', 'Sposta 3 attività', 'Metti 2 attività in…']);
    const again = make('r', { date: TODAY, ...daily });
    assertEqual([PK.noDay([make('a')]), PK.noDay([make('a'), again]), PK.noDay([make('a'), again, again]), PK.noDay([again])],
      [{ text: 'Senza data', note: '' }, { text: 'Senza data', note: '1 si ripete e resta' }, { text: 'Senza data', note: '2 si ripetono e restano' }, { text: '', note: '' }]);
  });

  test('pick.complete con duecento attività su tremila: i numeri si ricavano una volta sola', () => {
    const done = {};
    const old = Array.from({ length: 2800 }, (_, i) => { done['v' + i] = { day: utils.addDays(TODAY, -(i % 300) - 1), points: 10, at: 1 }; return make('v' + i, { done: true, completedAt: 1, pointsAwarded: 10 }); });
    const state = stateOf(old.concat(Array.from({ length: 200 }, (_, i) => make('n' + i))), done);
    const started = performance.now();
    const result = PK.complete(state, openIds(state.tasks), NOW);
    const took = performance.now() - started;
    assertEqual([result.step.done.length, result.points], [200, 200 * P.pointsFor(make('x'))]);
    assert(took < 1500, 'troppo lento: ' + Math.round(took) + ' ms');
  });
})();
