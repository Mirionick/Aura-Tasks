/*
 * Test di «Rimandare» (js/later.js, P-014 passo 14.1; specifica in docs/rimandare.md): in che giorno va un'attività, le parole
 * che lo dicono, che cosa cambia (solo il giorno) e «Annulla».
 */
(function () {
  'use strict';

  const { test, assert, assertEqual } = window.AuraTest;
  const { utils, steps: ST, note: NT, tasks: T, later: L } = window.Aura;

  const TODAY = '2026-12-17'; // giovedì
  const NOW = utils.parseISODate(TODAY).getTime() + 10 * 3600 * 1000;

  /** Un'attività intera, come la fa «Nuova attività», con i passi e la nota. */
  function make({ steps = null, note = null, ...fields } = {}) {
    const { value, errors } = T.validateInput({ title: 'Prova', duration: 30, energy: 'medium', date: null, time: null, ...fields });
    assertEqual(errors, {}, 'attività di prova valida');
    return NT.withNote(ST.withSteps(T.createTask(value, NOW), steps), note);
  }

  const on = date => ({ title: 'Prova', date });

  test('later.nextDay: domani; per un giorno che deve ancora venire, il giorno dopo il suo', () => {
    assertEqual(L.nextDay(on(TODAY), TODAY), '2026-12-18', 'di oggi');
    assertEqual(L.nextDay(on('2026-12-13'), TODAY), '2026-12-18', 'in ritardo');
    assertEqual(L.nextDay(on(null), TODAY), '2026-12-18', 'senza giorno');
    assertEqual(L.nextDay(on('2026-12-18'), TODAY), '2026-12-19', 'di domani');
    assertEqual(L.nextDay(on('2026-12-31'), TODAY), '2027-01-01', 'a cavallo dell\'anno');
    assertEqual(L.nextDay(on('2027-02-28'), TODAY), '2027-03-01');
  });

  test('later.nextDay: anche nelle notti del cambio dell\'ora', () => {
    assertEqual(L.nextDay(on('2026-10-24'), '2026-10-24'), '2026-10-25', 'la notte di 25 ore');
    assertEqual(L.nextDay(on('2026-10-25'), '2026-10-25'), '2026-10-26');
    assertEqual(L.nextDay(on('2027-03-28'), '2027-03-20'), '2027-03-29', 'la notte di 23 ore');
  });

  test('later.dayLabel: la scritta sotto la card dice sempre il giorno', () => {
    assertEqual([on(TODAY), on(null), on('2026-12-01')].map(task => L.dayLabel(task, TODAY)), ['Domani', 'Domani', 'Domani']);
    assertEqual(L.dayLabel(on('2026-12-18'), TODAY), 'Sab 19');
    assertEqual(L.dayLabel(on('2026-12-31'), TODAY), 'Ven 1 gen', 'in un altro mese, anche il mese');
  });

  test('later.actionLabel: il nome del pulsante contiene la scritta che si vede', () => {
    assertEqual(L.actionLabel(on(TODAY), TODAY), 'Rimanda a domani');
    assertEqual(L.actionLabel(on('2026-12-18'), TODAY), 'Rimanda a sab 19');
    assertEqual(L.actionLabel(on(null), TODAY), 'Metti a domani', 'senza un giorno non si rimanda');
    [on(TODAY), on('2026-12-18'), on('2026-12-31'), on(null)].forEach(task => {
      assert(L.actionLabel(task, TODAY).toLowerCase().includes(L.dayLabel(task, TODAY).toLowerCase()), task.date + '');
    });
  });

  test('later.postpone: cambia solo il giorno; il resto dell\'attività e le altre restano com\'erano', () => {
    const steps = [{ id: 'p1', title: 'Chiamare', done: true }, { id: 'p2', title: 'Scrivere', done: false }];
    const task = { ...make({ date: TODAY, time: '15:00', duration: 45, energy: 'high', alerts: 2, lead: 60, steps, note: 'Portare i documenti' }), list: 'l-casa' };
    const other = make({ title: 'Altra', date: TODAY });
    const { tasks, previous, changed, date } = L.postpone([other, task], task.id, TODAY);
    assertEqual([changed, date], [true, '2026-12-18']);
    assertEqual(tasks[1], { ...task, date: '2026-12-18' }, 'ora, durata, energia, avviso, lista, passi e nota restano');
    assert(tasks[0] === other, 'l\'altra è la stessa');
    assert(previous === task, 'com\'era prima');
  });

  test('later.postpone: in ritardo, senza giorno e già di un altro giorno', () => {
    const late = make({ date: TODAY, time: '09:00' });
    late.date = '2026-12-13';
    const free = make();
    const next = make({ date: '2026-12-21' });
    const dates = [late, free, next].map(task => L.postpone([task], task.id, TODAY).tasks[0].date);
    assertEqual(dates, ['2026-12-18', '2026-12-18', '2026-12-22']);
    assertEqual(L.postpone([late], late.id, TODAY).tasks[0].time, '09:00', 'l\'ora di prima, nel giorno nuovo');
  });

  test('later.postpone: di un\'attività che si ripete si sposta solo questa volta', () => {
    const gym = make({ title: 'Palestra', date: TODAY, time: '18:00', repeat: { every: 'week', days: [4] } });
    const { tasks, changed } = L.postpone([gym], gym.id, TODAY);
    assertEqual(changed, true);
    assertEqual(tasks[0], { ...gym, date: '2026-12-18' }, 'stessa regola, stessa serie');
    const friday = NOW + 24 * 3600 * 1000;
    const { next } = T.toggleDone(tasks, gym.id, true, friday);
    assertEqual([next.date, next.repeat], ['2026-12-24', gym.repeat], 'fatta venerdì, torna giovedì come sempre');
  });

  test('later.postpone: una completata, o che non c\'è più, resta com\'è', () => {
    const task = { ...make({ date: TODAY }), done: true, completedAt: NOW };
    const list = [task];
    const result = L.postpone(list, task.id, TODAY);
    assert(result.tasks === list && result.changed === false && result.date === null, 'completata');
    const missing = L.postpone(list, 'altra', TODAY);
    assert(missing.tasks === list && missing.changed === false && missing.previous === null, 'non c\'è più');
  });

  test('later.undo: tutto come prima, anche senza giorno o in ritardo', () => {
    const cases = [
      make({ date: TODAY, time: '15:00', lead: 60, alerts: 3, note: 'Nota', steps: [{ id: 'p1', title: 'Uno', done: false }, { id: 'p2', title: 'Due', done: true }] }),
      { ...make({ date: TODAY }), date: '2026-12-10' },
      make(),
      make({ date: TODAY, time: '18:00', repeat: { every: 'day' } })
    ];
    cases.forEach(task => {
      const moved = L.postpone([task], task.id, TODAY);
      const back = L.undo(moved.tasks, task.id, task.date, moved.date);
      assertEqual([back.changed, back.tasks[0]], [true, task], task.date + ' ' + task.time);
    });
  });

  test('later.undo: quello che è cambiato nel frattempo resta, e se il giorno è già un altro non fa niente', () => {
    const task = make({ date: TODAY });
    const moved = L.postpone([task], task.id, TODAY);
    const renamed = moved.tasks.map(item => ({ ...item, title: 'Un altro nome' }));
    const back = L.undo(renamed, task.id, TODAY, moved.date).tasks[0];
    assertEqual([back.title, back.date], ['Un altro nome', TODAY]);
    const elsewhere = moved.tasks.map(item => ({ ...item, date: '2026-12-25' }));
    assert(L.undo(elsewhere, task.id, TODAY, moved.date).tasks === elsewhere, 'spostata ancora: resta lì');
    const done = moved.tasks.map(item => ({ ...item, done: true }));
    assert(L.undo(done, task.id, TODAY, moved.date).tasks === done, 'già fatta');
    assert(L.undo([], task.id, TODAY, moved.date).changed === false, 'eliminata');
  });
})();
