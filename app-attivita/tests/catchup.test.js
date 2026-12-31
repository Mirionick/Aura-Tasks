/*
 * Test di «Rimettiamoci in pari» (js/catchup.js, P-014 passo 14.2; specifica in docs/in-pari.md): quali attività e in che
 * ordine, i giorni da proporre, che cosa cambia ogni risposta, «Indietro», quando lo propone Aura e le frasi.
 */
(function () {
  'use strict';

  const { test, assert, assertEqual } = window.AuraTest;
  const { utils, lists: LS, steps: ST, note: NT, tasks: T, catchUp: C } = window.Aura;

  const TODAY = '2026-12-17'; // giovedì
  const at = (day, hour, minute = 0) => {
    const date = utils.parseISODate(day);
    date.setHours(hour, minute, 0, 0);
    return date.getTime();
  };
  const NOW = at(TODAY, 10);
  const DAILY = { every: 'day' };
  const MONDAYS = { every: 'week', days: [1] };
  const LAVORO = { id: 'l-lavoro', name: 'Lavoro', color: 'blue', createdAt: 1 };

  let made = 0;
  /** Un'attività intera, come la fa «Nuova attività», con i passi, la nota e la lista. */
  function make(title, { steps = null, note = null, list = null, ...fields } = {}) {
    const { value, errors } = T.validateInput({ title, duration: 30, energy: 'medium', date: null, time: null, ...fields });
    assertEqual(errors, {}, 'attività di prova valida: ' + title);
    const task = T.createTask(value, NOW - 10 * 86400000 + made++);
    return LS.withList(NT.withNote(ST.withSteps(task, steps), note), list || undefined);
  }

  const titles = list => list.map(task => task.title);
  const get = (tasks, id) => tasks.find(task => task.id === id);
  const inOrder = task => Object.keys(task).sort().map(key => [key, task[key]]); // l'ordine dei campi non conta

  /* ---------- Quali attività, e quando ---------- */

  test('catchUp.overdue: quelle in ritardo ancora da fare, dalla più vecchia come in Focus', () => {
    const done = { ...make('Fatta', { date: '2026-12-10' }), done: true, completedAt: NOW };
    const tasks = [
      make('Ieri', { date: '2026-12-16' }), make('Oggi', { date: TODAY }), make('Lunedì alle 9', { date: '2026-12-14', time: '09:00' }),
      make('Senza data'), make('Lunedì', { date: '2026-12-14' }), done, make('Domani', { date: '2026-12-18' })
    ];
    assertEqual(titles(C.overdue(tasks, TODAY)), ['Lunedì alle 9', 'Lunedì', 'Ieri']);
    assertEqual(titles(C.overdue(tasks, TODAY)), titles(T.groupTasks(tasks, TODAY).sections[0].tasks), 'lo stesso ordine di «In ritardo»');
    assertEqual(C.overdue([], TODAY), []);
  });

  test('catchUp.overdue: con una lista scelta solo le sue', () => {
    const tasks = [make('Report', { date: '2026-12-15', list: LAVORO.id }), make('Latte', { date: '2026-12-14' })];
    assertEqual(titles(C.overdue(tasks, TODAY, LAVORO)), ['Report']);
    assertEqual(titles(C.overdue(tasks, TODAY, null)), ['Latte', 'Report']);
  });

  test('catchUp.isDue: da tre in ritardo, una volta al giorno, mai la sera', () => {
    const late = ['Uno', 'Due', 'Tre'].map(title => make(title, { date: '2026-12-15' }));
    assert(C.isDue(late, null, NOW), 'mai proposta');
    assert(C.isDue(late, '2026-12-16', NOW), 'proposta ieri');
    assert(!C.isDue(late, TODAY, NOW), 'già proposta oggi');
    assert(!C.isDue(late.slice(1), null, NOW), 'due sono poche');
    assert(C.isDue(late, null, at(TODAY, 17, 59)), 'nel pomeriggio');
    assert(!C.isDue(late, null, at(TODAY, 18)), 'dalle 18 Aura chiede com\'è andata');
    assert(!C.isDue(late.map(task => ({ ...task, date: TODAY })), null, NOW), 'quelle di oggi non sono in ritardo');
  });

  /* ---------- I giorni ---------- */

  test('catchUp.usefulDays: due giorni vicini per ogni giorno della settimana', () => {
    const days = {
      '2026-12-14': ['2026-12-16', '2026-12-19'], // lunedì: mercoledì e sabato
      '2026-12-15': ['2026-12-19', '2026-12-21'], // martedì: sabato e lunedì
      '2026-12-16': ['2026-12-19', '2026-12-21'], // mercoledì
      '2026-12-17': ['2026-12-19', '2026-12-21'], // giovedì
      '2026-12-18': ['2026-12-20', '2026-12-21'], // venerdì, sabato è domani: domenica e lunedì
      '2026-12-19': ['2026-12-21', '2026-12-23'], // sabato: lunedì e mercoledì
      '2026-12-20': ['2026-12-23', '2026-12-26']  // domenica: mercoledì e sabato
    };
    Object.keys(days).forEach(today => assertEqual(C.usefulDays(today), days[today], today));
    assertEqual(C.usefulDays('2026-12-30'), ['2027-01-02', '2027-01-04'], 'a cavallo dell\'anno');
    assertEqual(C.usefulDays('2026-10-23'), ['2026-10-25', '2026-10-26'], 'la notte del cambio dell\'ora');
  });

  test('catchUp.dayChoices: ogni giorno dice quante attività ha già', () => {
    const tasks = [
      make('A', { date: TODAY }), make('B', { date: TODAY }), make('C', { date: '2026-12-19' }), make('In ritardo', { date: '2026-12-15' }),
      { ...make('Fatta', { date: '2026-12-18' }), done: true, completedAt: NOW }
    ];
    assertEqual(C.dayChoices(tasks, TODAY), [
      { date: TODAY, label: 'Oggi', text: '2 attività' },
      { date: '2026-12-18', label: 'Domani', text: 'libero' },
      { date: '2026-12-19', label: 'Sab 19', text: '1 attività' },
      { date: '2026-12-21', label: 'Lun 21', text: 'libero' }
    ]);
    assertEqual(C.dayChoices([], '2026-12-30').map(day => day.label), ['Oggi', 'Domani', 'Sab 2 gen', 'Lun 4 gen'], 'in un altro mese, anche il mese');
  });

  /* ---------- Le risposte ---------- */

  /** Un'attività con tutto quello che può avere. */
  const rich = fields => make('Dentista', {
    date: '2026-12-14', time: '15:00', duration: 45, energy: 'high', alerts: 2, lead: 60, note: 'Portare i documenti', list: LAVORO.id,
    steps: [{ id: 'p1', title: 'Chiamare', done: true }, { id: 'p2', title: 'Scrivere', done: false }], ...fields
  });

  test('catchUp.move: cambia solo il giorno', () => {
    const task = rich();
    const other = make('Altra', { date: '2026-12-15' });
    const { tasks, step } = C.move([other, task], task.id, '2026-12-18', NOW);
    assertEqual(get(tasks, task.id), { ...task, date: '2026-12-18' }, 'ora, avvisi, lista, passi e nota restano');
    assert(get(tasks, other.id) === other, 'l\'altra è la stessa');
    assertEqual([step.kind, step.date, step.timeless], ['move', '2026-12-18', false]);
  });

  test('catchUp.move: per oggi un\'ora già passata se ne va, una che deve ancora venire resta', () => {
    const morning = rich({ time: '09:30' });
    const moved = C.move([morning], morning.id, TODAY, NOW);
    assertEqual([moved.tasks[0].date, moved.tasks[0].time, moved.step.timeless], [TODAY, null, true]);
    assert(!T.isTimePassed(moved.tasks[0], NOW), 'non sembra ancora in ritardo');
    const evening = rich({ time: '18:00' });
    const kept = C.move([evening], evening.id, TODAY, NOW);
    assertEqual(kept.tasks[0], { ...evening, date: TODAY });
    assertEqual(kept.step.timeless, false);
    assertEqual(C.move([morning], morning.id, '2026-12-19', NOW).tasks[0].time, '09:30', 'per un altro giorno resta');
  });

  test('catchUp.move: l\'ora di un\'attività che si ripete resta, perché vale anche per le prossime volte', () => {
    const pill = make('Pastiglia', { date: '2026-12-15', time: '08:00', repeat: DAILY });
    const { tasks, step } = C.move([pill], pill.id, TODAY, NOW);
    assertEqual([tasks[0].date, tasks[0].time, tasks[0].repeat, step.timeless], [TODAY, '08:00', DAILY, false]);
  });

  test('catchUp.move: senza data se ne va anche l\'ora; una che si ripete ha sempre un giorno', () => {
    const task = rich();
    const { tasks, step } = C.move([task], task.id, null, NOW);
    assertEqual([tasks[0].date, tasks[0].time, step.date], [null, null, null]);
    const gym = make('Palestra', { date: '2026-12-14', repeat: MONDAYS });
    assertEqual(C.move([gym], gym.id, null, NOW), { tasks: [gym], step: null });
    assertEqual(C.move([task], task.id, '2026-12-16', NOW).step, null, 'un giorno passato non vale');
    assertEqual(C.move([task], 'non-esiste', TODAY, NOW).step, null);
  });

  test('catchUp.skip: solo una che si ripete, al suo prossimo giorno e con i passi da rifare', () => {
    const gym = make('Palestra', { date: '2026-12-14', repeat: MONDAYS, steps: [{ id: 'p1', title: 'Borsa', done: true }] });
    const { tasks, step } = C.skip([gym], gym.id, NOW);
    assertEqual([tasks[0].date, ST.of(tasks[0]).map(item => item.done), step.kind, step.date], ['2026-12-21', [false], 'skip', '2026-12-21']);
    const milk = make('Latte', { date: '2026-12-14' });
    assertEqual(C.skip([milk], milk.id, NOW), { tasks: [milk], step: null });
  });

  test('catchUp.moveAll: tutte quelle ancora in ritardo vanno a oggi, ognuna come con «Oggi»', () => {
    const tasks = [
      make('A', { date: '2026-12-14', time: '09:00' }), make('B', { date: '2026-12-15', time: '18:00' }), make('C', { date: '2026-12-16' }),
      make('Già di domani', { date: '2026-12-18' }), make('Fuori', { date: '2026-12-15' })
    ];
    const { tasks: next, step } = C.moveAll(tasks, tasks.slice(0, 4).map(task => task.id).concat('sparita'), NOW);
    assertEqual(next.map(task => [task.title, task.date, task.time]), [
      ['A', TODAY, null], ['B', TODAY, '18:00'], ['C', TODAY, null], ['Già di domani', '2026-12-18', null], ['Fuori', '2026-12-15', null]
    ]);
    assertEqual([step.kind, step.changes.length], ['all', 3]);
    assertEqual(C.moveAll(next, [tasks[0].id], NOW).step, null, 'niente da spostare');
  });

  /* ---------- Indietro ---------- */

  test('catchUp.revert: ogni risposta torna com\'era, in ogni campo e allo stesso posto', () => {
    const task = rich({ time: '09:30' });
    const gym = make('Palestra', { date: '2026-12-14', time: '19:00', repeat: MONDAYS, steps: [{ id: 'p1', title: 'Borsa', done: true }] });
    const tasks = [make('Prima', { date: '2026-12-16' }), task, gym, make('Dopo', { date: '2026-12-13', time: '08:00' })];
    const answers = {
      oggi: C.move(tasks, task.id, TODAY, NOW),
      domani: C.move(tasks, task.id, '2026-12-18', NOW),
      'senza data': C.move(tasks, task.id, null, NOW),
      salta: C.skip(tasks, gym.id, NOW),
      elimina: C.remove(tasks, task.id),
      'tutte a oggi': C.moveAll(tasks, tasks.map(item => item.id), NOW)
    };
    Object.keys(answers).forEach(name => {
      const { tasks: next, step } = answers[name];
      assert(step && JSON.stringify(next) !== JSON.stringify(tasks), name + ' cambia qualcosa');
      const back = C.revert(next, step);
      assertEqual(back.tasks, tasks, name);
      assertEqual(back.count, step.changes.length, name + ': quante');
    });
  });

  test('catchUp.revert: quello che è cambiato nel frattempo resta', () => {
    const task = rich({ time: '09:30' });
    const { tasks, step } = C.move([task], task.id, TODAY, NOW);
    const renamed = tasks.map(item => ({ ...item, title: 'Dentista di Luca', note: 'Piano 2' }));
    const back = C.revert(renamed, step).tasks[0];
    assertEqual(inOrder(back), inOrder({ ...task, title: 'Dentista di Luca', note: 'Piano 2' }), 'giorno, ora e avvisi di prima, con il titolo e la nota nuovi');
    const moved = tasks.map(item => ({ ...item, date: '2026-12-20' }));
    assertEqual(C.revert(moved, step), { tasks: moved, count: 0 }, 'spostata ancora');
    const done = tasks.map(item => ({ ...item, done: true, completedAt: NOW }));
    assertEqual(C.revert(done, step), { tasks: done, count: 0 }, 'completata');
    assertEqual(C.revert([], step), { tasks: [], count: 0 }, 'eliminata');
  });

  test('catchUp.revert: senza l\'avviso scelto, il campo non compare', () => {
    const task = make('Latte', { date: '2026-12-15', time: '09:00' });
    const { tasks, step } = C.move([task], task.id, null, NOW);
    const renamed = tasks.map(item => ({ ...item, title: 'Pane' }));
    assertEqual(inOrder(C.revert(renamed, step).tasks[0]), inOrder({ ...task, title: 'Pane' }));
  });

  /* ---------- Le frasi ---------- */

  test('catchUp.agoText: da quanto aspetta, senza contare i giorni di mesi', () => {
    assertEqual([0, 1, 2, 13, 14, 20, 21, 59, 60, 89, 364, 365, 900].map(C.agoText),
      ['', '', '2\u00a0giorni fa', '13\u00a0giorni fa', '2\u00a0settimane fa', '2\u00a0settimane fa', '3\u00a0settimane fa', '8\u00a0settimane fa', '2\u00a0mesi fa', '2\u00a0mesi fa',
        '12\u00a0mesi fa', 'più di un anno fa', 'più di un anno fa']);
  });

  test('catchUp.whenText e sayText: di quando era, sul foglio e per il lettore di schermo', () => {
    const task = make('Dentista', { date: '2026-12-14', time: '15:00', duration: 45 });
    const yesterday = make('Latte', { date: '2026-12-16', repeat: DAILY });
    assertEqual(C.whenText(task, TODAY), 'Era per lun 14 alle 15:00 · 3\u00a0giorni fa');
    assertEqual(C.whenText(yesterday, TODAY), 'Era per ieri');
    assertEqual(C.sayText(task, { position: 2, total: 7, today: TODAY, list: LAVORO }),
      '2 di 7: Dentista. Era per lunedì 14 dicembre alle 15:00, 3\u00a0giorni fa, 45 min, lista Lavoro.');
    assertEqual(C.sayText(yesterday, { position: 1, total: 2, today: TODAY }), '1 di 2: Latte. Era per ieri, 30 min, si ripete.');
  });

  test('catchUp.answerText e skipText: che cosa è successo a quella di prima', () => {
    const task = make('Latte', { date: '2026-12-14', time: '09:00' });
    const gym = make('Palestra', { date: '2026-12-14', repeat: MONDAYS });
    const pill = make('Pastiglia', { date: '2026-12-14', repeat: DAILY });
    const say = ({ step }) => C.answerText(step, TODAY);
    assertEqual([TODAY, '2026-12-18', '2026-12-19', '2027-01-04', null].map(date => say(C.move([task], task.id, date, NOW))),
      ['per oggi, senza ora', 'per domani', 'per sab 19', 'per lun 4 gen', 'senza data']);
    assertEqual([C.skipText(gym, TODAY), say(C.skip([gym], gym.id, NOW))], ['torna lunedì', 'saltata, torna lunedì']);
    assertEqual([C.skipText(pill, TODAY), say(C.skip([pill], pill.id, NOW))], ['torna oggi', 'saltata, torna oggi']);
    // Una serie che si ferma per una vacanza che comincia domani: saltandola, torna dopo il ritorno
    const away = { ...gym, pause: { id: 'v1', from: '2026-12-18', to: '2027-01-06', now: gym.date } };
    assertEqual(C.skipText(away, TODAY), 'torna lunedì 11 gennaio 2027');
    assertEqual(say(C.remove([task], task.id)), 'eliminata');
    assertEqual(say(C.moveAll([task, gym], [task.id, gym.id], NOW)), '2 per oggi');
    assertEqual(C.answerText({ kind: 'done', points: 20, changes: [] }, TODAY), 'già fatta, +20 punti');
  });

  test('catchUp.summaryText: alla fine, quante e per quando', () => {
    const spaced = text => text.replace(/([0-9]) /g, '$1\u00a0'); // il numero resta con la sua parola
    const step = (kind, date, n = 1) => ({ kind, date, changes: Array(n).fill({}) });
    const done = { kind: 'done', points: 20, changes: [] };
    assertEqual(C.summaryText([step('move', TODAY), step('move', '2026-12-18'), step('skip', '2026-12-21'), step('move', null), done], TODAY),
      spaced('1 per oggi, 2 per i prossimi giorni, 1 senza data e 1 già fatta.'));
    assertEqual(C.summaryText([step('move', TODAY), step('all', TODAY, 4)], TODAY), spaced('5 per oggi.'));
    assertEqual(C.summaryText([done, done, step('remove'), step('remove')], TODAY), spaced('2 già fatte e 2 eliminate.'));
    assertEqual(C.summaryText([], TODAY), '');
    assertEqual(C.answered([done, step('all', TODAY, 4), step('remove')]), 6);
  });

  test('catchUp: le altre frasi del foglio, con il singolare', () => {
    const tasks = [make('A', { date: TODAY, duration: 45 }), make('B', { date: TODAY, duration: 45 }), make('C', { date: '2026-12-18' })];
    assertEqual(C.todayText(tasks, TODAY), 'Oggi hai 2 attività, 1 h 30 min in tutto.');
    assertEqual(C.todayText(tasks.slice(2), TODAY), '');
    assertEqual([0, 1, 2].map(count => C.elsewhereText(count, LAVORO)),
      ['', 'Fuori da «Lavoro» ne resta 1 in ritardo.', 'Fuori da «Lavoro» ne restano 2 in ritardo.']);
    const one = { kind: 'done', points: 20, changes: [] };
    assertEqual([C.closedText([one], 1), C.closedText([one, one, one], 4), C.closedText([one, one], 0)],
      ['Sistemata 1 attività · ne resta 1', 'Sistemate 3 attività · ne restano 4', 'Sistemate 2 attività']);
    assertEqual(C.stripText(7), { kicker: '7 attività aspettano', title: 'Le sistemiamo?' });
  });
})();
