/*
 * Test di «In vacanza» (js/vacation.js, P-018 passo 18.3; specifica in docs/vacanza.md): le vacanze lette e cambiate, la serie
 * che aspetta (js/points.js, js/shop.js, js/year.js), le attività che si ripetono e si fermano, quelle spostate a mano, il
 * ritorno prima del tempo, le anteprime dell'Agenda, il foglio. In fondo, tante storie a caso.
 */
(function () {
  'use strict';

  const { test, assert, assertEqual } = window.AuraTest;
  const { utils, repeat: RP, steps: ST, vacation: V, tasks: T, points: P, agenda: A, shop: SH, habits: H, year: Y, storage } = window.Aura;

  const DAILY = { every: 'day' };
  const MON_THU = { every: 'week', days: [1, 4] };
  const at = (day, hour = 9) => utils.parseISODate(day).getTime() + hour * 60 * 60 * 1000;

  // La vacanza degli esempi: da lunedì 28 dicembre 2026 a mercoledì 6 gennaio 2027. Si torna giovedì 7.
  const trip = (more = {}) => ({ id: 'v1', from: '2026-12-28', to: '2027-01-06', stop: ['gym'], createdAt: 1, ...more });
  const gym = (date, more = {}) => ({
    id: 'gym', title: 'Palestra', duration: 60, energy: 'high', date, time: null, done: false, createdAt: 1, completedAt: null,
    pointsAwarded: null, repeat: MON_THU, seriesId: 'gym', ...more
  });
  const place = (task, vacations, today, fresh) => V.settle([task], vacations, today, fresh)[0];

  /* ---------- Le vacanze ---------- */

  test('vacation.sanitize: in ordine, senza doppie; quelle che non vanno escono, i campi sconosciuti restano', () => {
    const later = trip({ id: 'v2', from: '2027-08-01', to: '2027-08-14', luogo: 'mare' });
    const read = V.sanitize([later, trip({ stop: ['a', 'a', '', 7, 'b'] }), trip({ to: '2027-01-02' }), null, 'x', trip({ id: '' }), trip({ id: 'v3', to: '2026-12-27' }),
      trip({ id: 'v4', from: '2026-02-30' }), trip({ id: 'v5', to: '2028-06-01' }), trip({ id: 'v6', from: '2027-02-01', to: '2027-02-01', stop: null, createdAt: 'ieri' })]);
    assertEqual(read, [
      trip({ stop: ['a', 'b'] }),
      { id: 'v6', from: '2027-02-01', to: '2027-02-01', stop: [], createdAt: 0 },
      later
    ]);
    assertEqual([V.sanitize(undefined), V.sanitize({}), V.listOf(null), V.listOf({})], [[], [], [], []]);
    assertEqual(V.sanitize([trip({ stop: Array.from({ length: 200 }, (_, i) => 's' + i) })])[0].stop.length, V.LIMITS.stop);
  });

  test('vacation: quella di adesso, la prossima, quanto dura e quando si torna', () => {
    const list = [trip(), trip({ id: 'v2', from: '2027-08-01', to: '2027-08-14' })];
    const ids = today => [V.current(list, today), V.openOne(list, today)].map(one => one && one.id);
    assertEqual(ids('2026-12-27'), [null, 'v1']);
    assertEqual(ids('2026-12-28'), ['v1', 'v1']);
    assertEqual(ids('2027-01-06'), ['v1', 'v1']);
    assertEqual(ids('2027-01-07'), [null, 'v2']);
    assertEqual(ids('2027-08-15'), [null, null]);
    assertEqual([V.lengthOf(trip()), V.returnDay(trip()), V.lengthOf(trip({ to: '2026-12-28' }))], [10, '2027-01-07', 1]);
  });

  test('vacation.errorsOf: può essere già cominciata, o già finita; non più lunga di un anno', () => {
    const today = '2026-12-31';
    const fields = (from, to) => Object.keys(V.errorsOf({ from, to }, today));
    assertEqual(fields('2026-12-31', '2027-01-06'), []);
    assertEqual(fields('2026-12-31', '2026-12-31'), [], 'un giorno solo');
    assertEqual(fields('2026-12-20', '2027-01-06'), [], 'cominciata la settimana scorsa');
    assertEqual(fields('2026-12-20', '2026-12-29'), [], 'già finita');
    assertEqual(fields('2026-11-30', '2026-12-29'), [], 'un mese fa');
    assertEqual(fields('2026-11-29', '2026-12-29'), ['from']);
    assertEqual(fields('2028-01-02', '2028-01-05'), ['from'], 'tra più di un anno');
    assertEqual(fields('2027-01-06', '2026-12-31'), ['to']);
    assertEqual(fields('2027-01-01', '2028-01-02'), ['to'], 'più di un anno');
    assertEqual(fields('2027-01-01', '2028-01-01'), []);
    assertEqual(fields('', ''), ['from', 'to']);
  });

  test('vacation.errorsOf: una cominciata da più di un mese si può ancora cambiare', () => {
    const long = trip({ from: '2026-10-01', to: '2027-01-10' });
    assertEqual([V.firstDay('2026-12-31'), V.firstDay('2026-12-31', trip()), V.firstDay('2026-12-31', long)], ['2026-11-30', '2026-11-30', '2026-10-01']);
    assertEqual(V.errorsOf({ from: '2026-10-01', to: '2027-02-01' }, '2026-12-31', long), {});
    assertEqual(Object.keys(V.errorsOf({ from: '2026-09-30', to: '2027-02-01' }, '2026-12-31', long)), ['from']);
  });

  test('vacation.errorsOf: due vacanze non finite non stanno negli stessi giorni', () => {
    const summer = trip({ id: 'v2', from: '2027-08-10', to: '2027-08-24' });
    const field = (from, to, old = null) => Object.keys(V.errorsOf({ from, to }, '2026-12-31', old, [summer])).join();
    assertEqual([field('2027-08-01', '2027-08-09'), field('2027-08-25', '2027-08-30')], ['', ''], 'prima e dopo');
    assertEqual([field('2027-08-01', '2027-08-10'), field('2027-08-24', '2027-08-30'), field('2027-08-15', '2027-08-16')], ['to', 'to', 'to']);
    const twin = trip({ id: 'v3', from: '2027-08-10', to: '2027-08-24' });
    assertEqual([field(twin.from, twin.to, twin), field(twin.from, '2027-08-20', twin)], ['', 'to'], 'segnata uguale su due dispositivi: non è un errore finché non si cambia');
  });

  test('vacation.save ed end: si segna, si cambia, si finisce prima', () => {
    const { vacations, vacation } = V.save([], { from: '2026-12-28', to: '2027-01-06', stop: ['gym'] }, at('2026-12-27'));
    assert(vacation.id && vacation.createdAt === at('2026-12-27'), 'id e istante');
    assertEqual(vacations, [vacation]);
    const longer = V.save(vacations, { ...vacation, to: '2027-01-08', stop: [] }, at('2026-12-30'));
    assertEqual(longer.vacations, [{ ...vacation, to: '2027-01-08', stop: [] }], 'la stessa, cambiata');
    assertEqual(V.save(vacations, { from: '2027-01-06', to: '2026-12-28', stop: [] }, 0), { vacations, vacation: null }, 'al contrario non si salva');
    assertEqual(V.end(vacations, vacation.id, '2027-01-03'), [{ ...vacation, to: '2027-01-02' }]);
    assertEqual(V.end(vacations, vacation.id, '2026-12-28'), [], 'cominciava oggi: non c\'è stata');
    assertEqual(V.end(vacations, vacation.id, '2026-12-20'), [], 'non ancora cominciata');
    assertEqual(V.end(vacations, vacation.id, '2027-02-01'), vacations, 'già finita: resta com\'era');
    assertEqual(V.end(vacations, 'altra', '2027-01-03'), vacations);
  });

  /* ---------- La serie ---------- */

  const daysOf = (...days) => Object.fromEntries(days.map(day => [day, { done: 1, points: 10 }]));
  const resting = (...pairs) => V.restDays(pairs.map(([from, to]) => ({ from, to })));

  test('serie: in vacanza aspetta. I giorni senza niente non la rompono e non la allungano, quelli con qualcosa contano', () => {
    const days = daysOf('2026-12-25', '2026-12-26', '2026-12-27');
    const rest = resting(['2026-12-28', '2027-01-06']);
    const streak = (today, more = {}) => P.currentStreak({ ...days, ...more }, today, undefined, rest);
    assertEqual(streak('2026-12-28'), 3);
    assertEqual(streak('2027-01-03'), 3);
    assertEqual(streak('2027-01-06'), 3, 'l\'ultimo giorno');
    assertEqual(streak('2027-01-07'), 3, 'il giorno del ritorno c\'è tempo fino a mezzanotte');
    assertEqual(streak('2027-01-08'), 0, 'il giorno dopo no');
    assertEqual(streak('2027-01-07', daysOf('2027-01-07')), 4, 'riparte da dov\'era');
    assertEqual(streak('2027-01-07', daysOf('2026-12-30', '2027-01-07')), 5, 'una cosa fatta in vacanza conta');
    assertEqual(P.currentStreak(days, '2027-01-03'), 0, 'senza vacanza la serie si era fermata');
  });

  test('serie: un giorno saltato prima o dopo la vacanza la ferma lo stesso', () => {
    const rest = resting(['2026-12-28', '2027-01-06']);
    assertEqual(P.currentStreak(daysOf('2026-12-26'), '2027-01-03', undefined, rest), 0, 'il 27 non c\'era niente');
    assertEqual(P.currentStreak(daysOf('2026-12-27', '2027-01-08'), '2027-01-08', undefined, rest), 1, 'il 7 niente');
  });

  test('longestStreak e recordOf: il record attraversa la vacanza', () => {
    const days = daysOf('2026-12-26', '2026-12-27', '2027-01-07', '2027-01-08', '2027-01-20');
    const rest = resting(['2026-12-28', '2027-01-06']);
    assertEqual([P.longestStreak(days), P.longestStreak(days, undefined, rest)], [2, 4]);
    assertEqual(P.longestStreak(days, undefined, resting(['2026-12-28', '2027-01-05'])), 2, 'il 6 non è vacanza');
    const stats = { ...P.emptyStats(), days, vacations: [trip()] };
    assertEqual([P.streakOf(stats, '2027-01-08'), P.recordOf(stats)], [4, 4]);
    assertEqual([P.streakOf({ ...stats, vacations: [] }, '2027-01-08'), P.recordOf({ ...stats, vacations: [] })], [2, 2]);
  });

  test('serie: completando dopo la vacanza il record e i traguardi la contano', () => {
    let state = { tasks: [], stats: { ...P.emptyStats(), vacations: [trip()] } };
    const doOne = day => {
      const task = gym(day, { id: day, seriesId: null, repeat: null });
      const result = P.setDone({ ...state, tasks: state.tasks.concat(task) }, day, true, at(day));
      state = { tasks: result.tasks, stats: result.stats };
      return result;
    };
    assertEqual([doOne('2026-12-26').streak, doOne('2026-12-27').streak], [1, 2]);
    const back = doOne('2027-01-07');
    assertEqual([back.streak, back.reached, state.stats.bestStreak], [3, [3], 3]);
    assertEqual(P.rebuildStats(state.tasks, state.stats).bestStreak, 3, 'il registro ricostruito tiene le vacanze');
  });

  test('«Ripara la serie»: un giorno di vacanza non è da riparare, e uno saltato appena tornati sì', () => {
    const offer = (days, today, vacations = [trip()]) => SH.repairOffer({ ...P.emptyStats(), days: daysOf(...days), vacations }, today);
    assertEqual(offer(['2026-12-26', '2026-12-27'], '2026-12-29'), null);
    assertEqual(offer(['2026-12-26', '2026-12-27'], '2026-12-29', []), { day: '2026-12-28', lost: 2, streak: 3 }, 'senza vacanza sì');
    assertEqual(offer(['2026-12-26', '2026-12-27'], '2027-01-08'), { day: '2027-01-07', lost: 2, streak: 3 });
    assertEqual(offer(['2026-12-27', '2027-01-08'], '2027-01-09'), { day: '2027-01-07', lost: 1, streak: 3 });
    assertEqual(offer(['2026-12-26'], '2027-01-08'), null, 'la serie si era già fermata prima di partire');
  });

  test('year.longestRun: attraversa la vacanza e conta solo i giorni con qualcosa', () => {
    const stats = { ...P.emptyStats(), days: daysOf('2026-08-01', '2026-08-02', '2026-08-10', '2026-09-01', '2026-09-02') };
    const run = vacations => Y.longestRun(Y.gather(stats, 2026, '2026-12-31'), new Set(), V.restDays(vacations));
    assertEqual(run([]), { length: 2, from: '2026-08-01', to: '2026-08-02' });
    assertEqual(run([{ from: '2026-08-03', to: '2026-08-09' }]), { length: 3, from: '2026-08-01', to: '2026-08-10' });
  });

  /* ---------- Le attività che si ripetono ---------- */

  test('settle: quella che cade in vacanza passa alla prima volta dopo il ritorno, e si ricorda da dove', () => {
    const task = gym('2026-12-28');
    const moved = place(task, [trip()], '2026-12-27');
    assertEqual(moved, { ...task, date: '2027-01-07', pause: { id: 'v1', from: '2026-12-28', to: '2027-01-06', now: '2027-01-07', was: '2026-12-28' } });
    const again = V.settle([moved], [trip()], '2027-01-03');
    assert(again[0] === moved, 'rifatto, non cambia più niente');
    const daily = place(gym('2026-12-30', { repeat: DAILY }), [trip()], '2026-12-30');
    assertEqual([daily.date, daily.pause.was], ['2027-01-07', '2026-12-30']);
  });

  test('settle: prima della partenza resta dov\'è; se è rimasta indietro, si ferma quando la vacanza comincia', () => {
    const waiting = place(gym('2026-12-24'), [trip()], '2026-12-24');
    assertEqual([waiting.date, waiting.pause], ['2026-12-24', { id: 'v1', from: '2026-12-28', to: '2027-01-06', now: '2026-12-24' }]);
    assertEqual(place(waiting, [trip()], '2026-12-27').date, '2026-12-24', 'il giorno prima è ancora in ritardo');
    const gone = place(waiting, [trip()], '2026-12-28');
    assertEqual([gone.date, gone.pause.was], ['2027-01-07', '2026-12-24']);
  });

  test('settle: si fermano solo le serie scelte, e mai le attività con un giorno e basta', () => {
    const flight = gym('2027-01-02', { id: 'volo', repeat: null, seriesId: null });
    const pill = gym('2027-01-02', { id: 'pill', repeat: DAILY, seriesId: 'pill' });
    const done = gym('2026-12-28', { done: true, completedAt: at('2026-12-28') });
    const loose = gym(null, { id: 'libera', repeat: null, seriesId: null });
    const list = [flight, pill, done, loose];
    assert(V.settle(list, [trip()], '2026-12-28') === list, 'lo stesso elenco');
    assert(V.settle(list, [], '2026-12-28') === list, 'senza vacanze');
  });

  test('settle: la vacanza più lunga o più corta sposta il ritorno; tolta, si torna al giorno di prima', () => {
    const moved = place(gym('2026-12-31'), [trip()], '2026-12-27');
    assertEqual(moved.date, '2027-01-07');
    assertEqual(place(moved, [trip({ to: '2027-01-08' })], '2026-12-27').date, '2027-01-11');
    assertEqual(place(moved, [trip({ to: '2027-01-01' })], '2026-12-27').date, '2027-01-04');
    assertEqual(place(moved, [trip({ to: '2026-12-30' })], '2026-12-27').date, '2026-12-31', 'il 31 non è più vacanza');
    assertEqual(place(moved, [], '2026-12-27'), gym('2026-12-31'), 'com\'era, senza il campo');
    assertEqual(place(moved, [trip({ stop: [] })], '2026-12-27'), gym('2026-12-31'), 'non si ferma più');
    assertEqual(place(moved, [], '2027-01-02').date, '2027-01-04', 'il 31 è passato: da oggi in poi, mai in ritardo');
  });

  test('settle: «Sono qui» fa ripartire da oggi, e il ritorno normale lascia tutto dov\'è', () => {
    const steps = [{ id: 'a', title: 'Borsa', done: true }, { id: 'b', title: 'Scarpe', done: false }];
    const moved = place(gym('2026-12-28', { repeat: DAILY, steps }), [trip()], '2026-12-28');
    assertEqual(ST.of(moved).map(step => step.done), [true, false], 'in vacanza i passi restano com\'erano');
    const early = place(moved, V.end([trip()], 'v1', '2027-01-03'), '2027-01-03');
    assertEqual([early.date, 'pause' in early], ['2027-01-03', false]);
    assertEqual(ST.of(early).map(step => step.done), [false, false], 'al ritorno i passi ripartono');
    const back = place(moved, [trip()], '2027-01-07');
    assertEqual([back.date, 'pause' in back], ['2027-01-07', false]);
    assertEqual(place(moved, [trip()], '2027-01-12').date, '2027-01-07', 'chi riapre Aura dopo qualche giorno la trova in ritardo dal ritorno');
  });

  test('settle: messa a mano in un giorno di vacanza resta lì, e quella dopo si ferma di nuovo', () => {
    const vacations = [trip()];
    const moved = place(gym('2026-12-28'), vacations, '2026-12-27');
    const chosen = T.updateTask([moved], 'gym', { ...T.editableFields(moved), date: '2027-01-02' }).tasks;
    const kept = V.settle(chosen, vacations, '2026-12-27');
    assertEqual([kept[0].date, kept[0].pause.free], ['2027-01-02', true]);
    assert(V.settle(kept, vacations, '2027-01-03') === kept, 'anche se resta indietro');
    const { tasks, next } = T.toggleDone(kept, 'gym', true, at('2027-01-02'));
    assertEqual(next.date, '2027-01-04');
    const after = V.settle(tasks, vacations, '2027-01-02').find(task => !task.done);
    assertEqual([after.date, after.pause.was], ['2027-01-07', '2027-01-04']);
    const early = V.end(vacations, 'v1', '2027-01-04');
    assertEqual(V.settle([after], early, '2027-01-04')[0].date, '2027-01-04', 'tornando prima, la volta dopo è quella giusta');
  });

  test('settle: rimandata a mano prima della partenza, o dopo il ritorno', () => {
    const vacations = [trip()];
    const waiting = place(gym('2026-12-24'), vacations, '2026-12-24');
    const move = (task, date) => V.settle(T.updateTask([task], 'gym', { ...T.editableFields(task), date }).tasks, vacations, '2026-12-24')[0];
    const inside = move(waiting, '2026-12-30');
    assertEqual([inside.date, inside.pause.free], ['2026-12-30', true], 'un giorno di vacanza scelto a mano');
    const undone = move(inside, '2026-12-24');
    assertEqual([undone.date, undone.pause.free], ['2026-12-24', undefined], 'e l\'annullamento lo dimentica');
    const later = move(place(gym('2026-12-28'), vacations, '2026-12-24'), '2027-01-12');
    assertEqual([later.date, later.pause.was], ['2027-01-12', undefined]);
    assertEqual(place(later, V.end(vacations, 'v1', '2027-01-02'), '2027-01-02').date, '2027-01-12', 'resta dove l\'ha messa chi usa Aura');
  });

  test('settle: «Salta questa volta» non è un giorno scelto a mano', () => {
    const vacations = [trip()];
    const waiting = place(gym('2026-12-24'), vacations, '2026-12-24');
    const skipped = T.skipOccurrence([waiting], 'gym', '2026-12-24');
    assertEqual([skipped.date, 'pause' in skipped.tasks[0]], ['2026-12-28', false]);
    assertEqual(V.settle(skipped.tasks, vacations, '2026-12-24')[0].date, '2027-01-07');
  });

  test('settle: una vacanza segnata al ritorno, già finita, vale subito; una vecchia non sposta niente', () => {
    const past = trip({ from: '2026-12-10', to: '2026-12-20' });
    const task = gym('2026-12-14');
    assertEqual(place(task, [past], '2026-12-23', 'v1'), gym('2026-12-21'));
    assert(place(task, [past], '2026-12-23') === task, 'una data nel passato può essere voluta');
    const done = place(task, [past], '2026-12-23', 'v1');
    assert(place(done, [past], '2026-12-23') === done, 'e poi non cambia più');
  });

  test('settle: due vacanze di fila, e una serie che non si ripete più', () => {
    const two = [trip(), trip({ id: 'v2', from: '2027-01-07', to: '2027-01-10' })];
    const moved = place(gym('2026-12-28'), two, '2026-12-27');
    assertEqual([moved.date, moved.pause.id, moved.pause.was], ['2027-01-11', 'v2', '2026-12-28']);
    assertEqual(place(moved, [two[0]], '2026-12-27').date, '2027-01-07', 'tolta la seconda resta la prima');
    assertEqual(place({ ...moved, repeat: null, seriesId: null }, two, '2026-12-27').pause, undefined, 'senza ripetizione il campo se ne va');
  });

  test('cleanPause: solo un campo fatto bene', () => {
    const good = { id: 'v1', from: '2026-12-28', to: '2027-01-06', now: '2027-01-07' };
    assertEqual(V.cleanPause({ ...good, was: '2026-12-28', free: 'sì', altro: 1 }), { ...good, was: '2026-12-28' });
    assertEqual(V.cleanPause({ ...good, was: 'ieri', free: true }), { ...good, free: true });
    [null, 'x', {}, { ...good, id: '' }, { ...good, now: undefined }, { ...good, to: '2027-13-01' }].forEach(raw => assertEqual(V.cleanPause(raw), undefined));
    const read = storage.sanitizeTask(gym('2027-01-07', { pause: { ...good, was: '2026-12-28' } }));
    assertEqual(read.pause, { ...good, was: '2026-12-28' });
    assertEqual('pause' in storage.sanitizeTask(gym('2027-01-07', { pause: 'rotto' })), false);
  });

  /* ---------- Agenda, abitudini, foglio ---------- */

  /* ---------- «Annulla» ---------- */

  test('put: rimette una vacanza sola com\'era, o la toglie; le altre restano', () => {
    const later = trip({ id: 'v2', from: '2027-08-01', to: '2027-08-14' });
    const longer = trip({ to: '2027-01-10' });
    assertEqual(V.put([longer, later], 'v1', trip()), [trip(), later]);
    assertEqual(V.put([longer, later], 'v1', null), [later], 'era nuova');
    assertEqual(V.put([later], 'v1', trip()), [trip(), later], 'era stata tolta');
  });

  test('revert: tornano le attività spostate dalla vacanza, non quelle toccate nel frattempo', () => {
    const before = [gym('2026-12-28'), gym('2026-12-29', { id: 'run', seriesId: 'run', repeat: DAILY }), gym('2026-12-30', { id: 'one', seriesId: undefined, repeat: null })];
    const after = V.settle(before, [trip({ stop: ['gym', 'run'] })], '2026-12-27');
    assertEqual(after.map(task => task.date), ['2027-01-07', '2027-01-07', '2026-12-30']);
    assertEqual(V.revert(after, before, after), before);
    const touched = after.map(task => (task.id === 'run' ? { ...task, title: 'Corsa' } : task));
    assertEqual(V.revert(touched, before, after).map(task => [task.date, task.title]), [['2026-12-28', 'Palestra'], ['2027-01-07', 'Corsa'], ['2026-12-30', 'Palestra']]);
    assertEqual(V.revert(after.concat(gym('2027-01-01', { id: 'new' })), before, after).length, 4, 'una nata dopo resta');
    assertEqual(V.revert(before, before, before), before);
  });

  test('withPauseOf: rimessa nel suo giorno, l\'attività si ricorda della vacanza; in un altro giorno no', () => {
    const held = place(gym('2026-12-28'), [trip()], '2026-12-28');
    const moved = { ...held, date: '2027-01-08' };
    const back = V.withPauseOf([{ ...moved, date: held.date }], held)[0];
    assertEqual(back.pause, held.pause);
    assertEqual(place(back, V.end([trip()], 'v1', '2026-12-30'), '2026-12-30').date, '2026-12-31', '«Sono qui» la riporta indietro');
    assertEqual(V.withPauseOf([moved], held), [moved]);
    const plain = gym('2026-12-24');
    assertEqual(V.withPauseOf([plain], plain), [plain]);
  });

  /* ---------- Una frase (passo 18.4) ---------- */

  test('vacation.follow: «sono in vacanza…» apre una vacanza nuova, o quella che c\'è già', () => {
    const today = '2026-12-31';
    const now = trip();
    const summer = trip({ id: 'v2', from: '2027-08-10', to: '2027-08-24' });
    const plan = (vacations, from, to) => {
      const found = V.follow(vacations, { kind: 'go', from, to }, today);
      return [found.old && found.old.id, found.from, found.to];
    };
    assertEqual(plan([], null, null), [null, '2026-12-31', '2027-01-06'], 'una settimana da oggi');
    assertEqual(plan([], null, '2027-01-10'), [null, '2026-12-31', '2027-01-10']);
    assertEqual(plan([], '2027-01-02', null), [null, '2027-01-02', '2027-01-08'], 'una settimana da quel giorno');
    assertEqual(plan([], '2027-01-02', '2027-01-03'), [null, '2027-01-02', '2027-01-03']);
    assertEqual(plan([now], null, null), ['v1', '2026-12-28', '2027-01-06'], 'quella di adesso, com\'è');
    assertEqual(plan([now], null, '2027-01-10'), ['v1', '2026-12-28', '2027-01-10'], 'più lunga');
    assertEqual(plan([now], null, '2027-01-02'), ['v1', '2026-12-28', '2027-01-02'], 'più corta');
    assertEqual(plan([now], '2027-01-02', '2027-01-09'), ['v1', '2026-12-28', '2027-01-09'], 'già cominciata resta cominciata');
    assertEqual(plan([now], '2026-12-26', null), ['v1', '2026-12-26', '2027-01-06'], 'cominciata prima');
    assertEqual(plan([now], '2027-01-20', '2027-01-25'), [null, '2027-01-20', '2027-01-25'], 'un\'altra, più avanti');
    assertEqual(plan([summer], '2027-08-12', '2027-08-26'), ['v2', '2027-08-12', '2027-08-26'], 'non ancora cominciata, si sposta');
    assertEqual(plan([summer], '2027-08-08', null), ['v2', '2027-08-08', '2027-08-24'], 'parte prima, torna quando doveva');
    assertEqual(plan([summer], null, '2027-01-03'), [null, '2026-12-31', '2027-01-03'], 'una in mezzo, prima di quella già segnata');
    assertEqual(plan([now, summer], '2027-08-12', null), ['v2', '2027-08-12', '2027-08-24']);
    assertEqual(plan([trip({ to: '2026-12-30' })], null, null), [null, '2026-12-31', '2027-01-06'], 'quella finita ieri non conta');
  });

  test('vacation.follow: «torno il…» cambia la fine, «sono tornato» e «non vado più» finiscono quella giusta', () => {
    const today = '2026-12-31';
    const now = trip();
    const summer = trip({ id: 'v2', from: '2027-08-10', to: '2027-08-24' });
    const plan = (vacations, kind, from = null, to = null, gap = null) => {
      const found = V.follow(vacations, { kind, from, to }, today, gap);
      return found && (found.end ? 'fine ' + found.end.id : [found.old && found.old.id, found.from, found.to]);
    };
    assertEqual([plan([now], 'until', null, '2027-01-09'), plan([now], 'until', null, '2026-12-30')], [['v1', '2026-12-28', '2027-01-09'], 'fine v1']);
    assertEqual([plan([summer], 'until', null, '2027-08-20'), plan([summer], 'until', null, '2027-01-03'), plan([], 'until', null, '2027-01-03')], [['v2', '2027-08-10', '2027-08-20'], null, null],
      '«torno lunedì» detto senza essere via è un\'attività');
    assertEqual([plan([now, summer], 'back'), plan([summer], 'back'), plan([], 'back')], ['fine v1', null, null]);
    assertEqual([plan([now, summer], 'off'), plan([summer], 'off'), plan([], 'off')], ['fine v1', 'fine v2', null]);
    assertEqual([plan([now, summer], 'off', '2027-08-01', '2027-08-31'), plan([now, summer], 'off', '2027-08-12'), plan([now], 'off', '2027-08-01', '2027-08-31')], ['fine v2', 'fine v2', null]);
  });

  test('vacation.follow: chi è già tornato trova i giorni vuoti, se non dice quali', () => {
    const today = '2026-12-31';
    const gap = { from: '2026-12-20', to: '2026-12-29', streak: 5 };
    const plan = (kind, from, to, empty = gap) => {
      const found = V.follow([], { kind, from, to }, today, empty);
      return found && [found.from, found.to];
    };
    assertEqual([plan('back'), plan('been', null, null)], [['2026-12-20', '2026-12-29'], ['2026-12-20', '2026-12-29']]);
    assertEqual(plan('been', '2026-12-18', '2026-12-30'), ['2026-12-18', '2026-12-30'], 'i giorni detti vincono');
    assertEqual(plan('been', null, '2026-12-28'), ['2026-12-20', '2026-12-28']);
    assertEqual(plan('been', null, '2026-12-15'), ['2026-12-09', '2026-12-15'], 'prima dei giorni vuoti: una settimana');
    assertEqual([plan('been', null, null, null), plan('back', null, null, null)], [['2026-12-24', '2026-12-30'], null], 'senza giorni vuoti');
  });

  test('points.gapOf: i giorni vuoti che hanno appena fermato la serie, da tre in su', () => {
    const before = daysOf('2026-12-18', '2026-12-19', '2026-12-20', '2026-12-21');
    const gap = (today, more = {}, stats = {}, least) => P.gapOf({ ...P.emptyStats(), days: { ...before, ...more }, ...stats }, today, least);
    assertEqual(gap('2026-12-25'), { from: '2026-12-22', to: '2026-12-24', streak: 4 }, 'oggi non è ancora un giorno vuoto');
    assertEqual(gap('2026-12-24'), null, 'per due giorni c\'è «Ripara la serie»');
    assertEqual(gap('2026-12-24', {}, {}, 1), { from: '2026-12-22', to: '2026-12-23', streak: 4 }, 'ma chi dice «sono tornato» lo sa');
    assertEqual(gap('2026-12-25', daysOf('2026-12-25')), { from: '2026-12-22', to: '2026-12-24', streak: 5 }, 'con qualcosa di già fatto oggi');
    assertEqual(gap('2026-12-27', daysOf('2026-12-25', '2026-12-26', '2026-12-27')), { from: '2026-12-22', to: '2026-12-24', streak: 7 }, 'tornati da tre giorni');
    assertEqual(gap('2026-12-28', daysOf('2026-12-25', '2026-12-26', '2026-12-27', '2026-12-28')), null, 'da quattro non è più adesso');
    assertEqual([gap('2027-01-22'), gap('2027-01-21')], [{ from: '2026-12-22', to: '2027-01-21', streak: 4 }, { from: '2026-12-22', to: '2027-01-20', streak: 4 }]);
    assertEqual(gap('2027-01-23'), null, 'di più di un mese fa una vacanza non si segna');
    assertEqual(P.gapOf({ ...P.emptyStats(), days: daysOf('2026-12-20', '2026-12-21') }, '2026-12-25'), null, 'prima c\'era una serie di due giorni soltanto');
    assertEqual([P.gapOf(P.emptyStats(), '2026-12-25'), P.gapOf(P.emptyStats(), '2026-12-25', 1)], [null, null], 'chi comincia adesso');
    const marked = { vacations: [trip({ from: '2026-12-22', to: '2026-12-24' })] };
    assertEqual([gap('2026-12-25', {}, marked), gap('2026-12-25', {}, marked, 1)], [null, null], 'già segnati');
    assertEqual(gap('2026-12-25', {}, { shop: [{ item: 'repair', day: '2026-12-24' }] }), null, 'riparato l\'ultimo, ne mancano due');
  });

  test('vacation.isDue: «Eri in vacanza?» una volta sola per gli stessi giorni, e mai in vacanza', () => {
    const gap = { from: '2026-12-22', to: '2026-12-24', streak: 4 };
    assertEqual([V.isDue([], gap, null, '2026-12-25'), V.isDue([], null, null, '2026-12-25')], [true, false]);
    assertEqual([V.isDue([], gap, '2026-12-25', '2026-12-26'), V.isDue([], gap, '2026-12-24', '2026-12-25'), V.isDue([], gap, '2026-10-02', '2026-12-25')], [false, true, true]);
    assertEqual([V.isDue([trip({ from: '2026-12-25' })], gap, null, '2026-12-25'), V.isDue([trip()], gap, null, '2026-12-25')], [false, true]);
  });

  test('a caso: i giorni di gapOf, segnati come vacanza, danno la serie che promette', () => {
    let seed = 18;
    const random = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
    let found = 0;
    for (let i = 0; i < 400; i += 1) {
      const days = {};
      for (let back = 0; back < 40; back += 1) if (random() < (back < 9 ? .3 : .85)) Object.assign(days, daysOf(utils.addDays('2026-12-31', -back)));
      const stats = { ...P.emptyStats(), days };
      const gap = P.gapOf(stats, '2026-12-31');
      if (!gap) continue;
      found += 1;
      const with_ = P.withVacations(stats, [trip({ from: gap.from, to: gap.to })]);
      assertEqual([P.streakOf(with_, '2026-12-31'), gap.streak > P.streakOf(stats, '2026-12-31'), P.gapOf(with_, '2026-12-31')], [gap.streak, true, null]);
      for (let day = gap.from; day <= gap.to; day = utils.addDays(day, 1)) assert(!days[day], day + ' non era vuoto');
    }
    assert(found > 40, 'capita abbastanza spesso: ' + found);
  });

  test('Agenda: le volte dopo non cadono in vacanza, e ripartono nel loro giro', () => {
    const vacations = [trip()];
    const days = task => Object.keys(A.returnsByDay([task], '2026-12-24')).slice(0, 4);
    assertEqual(days(gym('2026-12-24')), ['2026-12-28', '2026-12-31', '2027-01-04', '2027-01-07']);
    assertEqual(days(place(gym('2026-12-24'), vacations, '2026-12-24')), ['2027-01-07', '2027-01-11', '2027-01-14', '2027-01-18']);
    const third = { every: 'day', step: 3 };
    assertEqual(days(place(gym('2026-12-24', { repeat: third }), vacations, '2026-12-24')), ['2026-12-27', '2027-01-08', '2027-01-11', '2027-01-14']);
    const waiting = place(gym('2026-12-24'), vacations, '2026-12-24');
    assertEqual([V.rests(waiting, '2026-12-27'), V.rests(waiting, '2026-12-28'), V.rests(waiting, '2027-01-07')], [false, true, false]);
    assertEqual([V.afterRest(waiting, '2026-12-31'), V.afterRest(waiting, '2027-01-11'), V.afterRest(gym('2026-12-24'), '2026-12-31')],
      ['2027-01-07', '2027-01-11', '2026-12-31']);
  });

  test('Abitudini: la vacanza non lascia volte mancate', () => {
    let state = { tasks: [gym('2026-12-24', { repeat: DAILY })], stats: { ...P.emptyStats(), vacations: [trip()] } };
    const live = day => { state = { ...state, tasks: V.settle(state.tasks, state.stats.vacations, day) }; };
    const doIt = day => {
      live(day);
      const result = P.setDone(state, state.tasks.find(task => !task.done).id, true, at(day));
      state = { tasks: result.tasks, stats: result.stats };
      live(day);
    };
    ['2026-12-24', '2026-12-25', '2026-12-26', '2026-12-27', '2027-01-07', '2027-01-08'].forEach(doIt);
    const habit = H.list(state.tasks, state.stats, '2027-01-08')[0];
    assertEqual([habit.dots.map(dot => dot.state), habit.streak], [Array(6).fill('done'), 6]);
  });

  test('stopsByDefault: ogni giorno e ogni settimana sì; ogni mese e ogni anno no, e nemmeno le medicine', () => {
    const stops = (title, repeat = DAILY) => V.stopsByDefault(gym('2026-12-28', { title, repeat }));
    ['Palestra', 'Leggere 20 minuti', 'Buttare la spazzatura', 'Portare fuori il cane', 'Compiti di matematica', 'Bere acqua'].forEach(title => assert(stops(title), title));
    ['Pastiglia', 'Prendere la pastiglia per la pressione', 'Vitamina D', 'Antibiotico', 'gocce agli occhi', 'Misurare la pressione', 'Medicine del nonno', 'Pillola',
      'Insulina', 'sciroppo'].forEach(title => assert(!stops(title), title));
    assert(!stops('Affitto', { every: 'month', day: 5 }), 'ogni mese');
    assert(!stops('Bollo', { every: 'month', day: 5, step: 12, month: 1 }), 'ogni anno');
    assert(stops('Calcetto', { every: 'week', days: [1], step: 2 }), 'ogni due settimane');
  });

  test('rowsOf: solo quelle che cadono in quei giorni, dalla più frequente, con quello che si era scelto', () => {
    const tasks = [
      gym('2027-01-05', { id: 'rent', title: 'Affitto', repeat: { every: 'month', day: 5 }, seriesId: 'rent' }),
      gym('2026-12-28'),
      gym('2026-12-29', { id: 'pill', title: 'Pastiglia', time: '08:00', repeat: DAILY, seriesId: 'pill' }),
      gym('2026-12-29', { id: 'read', title: 'Leggere', time: '22:00', repeat: DAILY, seriesId: 'read' }),
      gym('2027-03-12', { id: 'tax', title: 'Bollo', repeat: { every: 'month', day: 12, step: 12, month: 3 }, seriesId: 'tax' }),
      gym('2026-12-30', { id: 'flight', title: 'Volo', repeat: null, seriesId: null }),
      gym('2026-12-28', { id: 'old', done: true, completedAt: 1 })
    ];
    const range = { from: '2026-12-28', to: '2027-01-06' };
    const rows = V.rowsOf(tasks, range);
    assertEqual(rows.map(row => [row.title, row.stops]), [['Pastiglia', false], ['Leggere', true], ['Palestra', true], ['Affitto', false]]);
    assertEqual(rows[0], { series: 'pill', title: 'Pastiglia', rule: 'Ogni giorno\u00a0· 08:00', stops: false });
    assertEqual(V.rowsOf(tasks, { from: '2026-12-29', to: '2026-12-30' }).map(row => row.series), ['pill', 'read'], 'lunedì e giovedì non ci cadono');
    // Cambiando una vacanza già segnata valgono le scelte di allora; per quelle che adesso ci cadono in più, il solito
    const saved = trip({ from: '2026-12-28', to: '2026-12-31', stop: ['pill'] });
    const settled = V.settle(tasks, [saved], '2026-12-27');
    assertEqual(V.rowsOf(settled, range, saved).map(row => [row.title, row.stops]), [['Pastiglia', true], ['Leggere', false], ['Palestra', false], ['Affitto', false]]);
    assertEqual(V.rowsOf([], range), []);
  });

  /* ---------- Storie a caso ---------- */

  test('fixedCount e isHeld: quelle con un giorno e basta restano; quelle portate a dopo la vacanza lo sanno', () => {
    const range = { from: '2026-12-28', to: '2027-01-06' };
    const tasks = [gym('2026-12-28'), gym('2026-12-30', { id: 'fly', repeat: null }), gym('2027-01-06', { id: 'b', repeat: null }), gym('2027-01-07', { id: 'c', repeat: null }),
      gym('2026-12-30', { id: 'd', repeat: null, done: true }), gym(null, { id: 'e', repeat: null })];
    assertEqual([V.fixedCount(tasks, range), V.fixedText(0), V.fixedText(1), V.fixedText(2)],
      [2, '', 'Un\'attività ha un giorno preciso: resta dov\'è.', '2 attività hanno un giorno preciso: restano dove sono.']);
    const held = place(gym('2026-12-28'), [trip()], '2026-12-27');
    assertEqual([held, { ...held, date: '2027-01-11' }, gym('2027-01-07'), place(gym('2026-12-24'), [trip()], '2026-12-23')].map(V.isHeld), [true, false, false, false]);
  });

  test('le frasi del foglio, della riga in cima a Focus, delle Impostazioni e degli avvisi', () => {
    const today = '2026-12-31';
    const now = trip();
    const next = trip({ from: '2027-08-01', to: '2027-08-14' });
    const past = trip({ from: '2026-12-20', to: '2026-12-29' });
    assertEqual([now, next, past, trip({ from: today, to: today })].map(range => V.rangeText(range, today)),
      ['10 giorni. Torni giovedì 7 gennaio.', '14 giorni. Torni domenica 15 agosto.', '10 giorni, già passati: la serie li salta.', '1 giorno. Torni domani.']);
    assertEqual([V.barText(now, today), V.barText(now, '2027-01-05'), V.barText(now, '2027-01-06')], ['Fino a mercoledì 6 gennaio', 'Fino a domani', 'Ultimo giorno: domani si riparte']);
    assertEqual([[now], [next], [trip({ from: '2027-01-01', to: '2027-01-01' })], [past], []].map(list => V.stateOf(list, today)), [
      { text: 'Fino a mer 6 gen', on: true },
      { text: 'Da dom 1 ago a sab 14 ago', on: true },
      { text: 'Domani', on: true },
      { text: 'La serie ti aspetta e le ripetizioni si fermano', on: false },
      { text: 'La serie ti aspetta e le ripetizioni si fermano', on: false }
    ]);
    const gap = { from: '2026-12-24', to: '2026-12-30', streak: 15 };
    assertEqual([[], [past], [now], [next]].map(list => V.stateOf(list, today, gap)), [
      { text: 'Eri via? Ritrovi la serie di 15 giorni', on: false },
      { text: 'Eri via? Ritrovi la serie di 15 giorni', on: false },
      { text: 'Fino a mer 6 gen', on: true },
      { text: 'Da dom 1 ago a sab 14 ago', on: true }
    ]);
    assertEqual([V.rangeText(past, today, 15), V.rangeText(now, today, 15)], ['10 giorni, già passati: ritrovi la serie di 15 giorni.', '10 giorni. Torni giovedì 7 gennaio.']);
    assertEqual([V.spanText(past, today), V.spanText(trip({ from: '2026-12-30', to: '2026-12-30' }), today), V.spanText(trip({ from: today, to: today }), today)],
      ['Da dom 20 dic a mar 29 dic', 'Ieri', 'Fino a oggi']);
    assertEqual(V.streakNote(now, today), 'In pausa fino a mer 6 gen');
    assertEqual([V.savedText(now, today, 5), V.savedText(next, today, 5), V.savedText(past, today, 5), V.savedText(past, today, 1), V.savedText(past, today)], [
      'Buona vacanza! Torni giovedì 7 gennaio', 'Segnata: in vacanza da domenica 1 agosto', 'Fatto: la tua serie è di 5 giorni', 'Fatto: la tua serie è di 1 giorno',
      'Fatto: in quei giorni la serie aspetta'
    ]);
  });

  test('withVacations: il record le attraversa, e senza vacanze il campo non c\'è', () => {
    const stats = P.emptyStats();
    ['2026-12-25', '2026-12-26', '2026-12-27', '2027-01-07', '2027-01-08'].forEach(day => { stats.days[day] = { done: 1, points: 10 }; });
    stats.bestStreak = 3;
    const away = P.withVacations(stats, [trip()]);
    assertEqual([away.vacations.length, away.bestStreak, P.streakOf(away, '2027-01-08')], [1, 5, 5]);
    const back = P.withVacations(away, []);
    assertEqual(['vacations' in back, back.bestStreak, P.streakOf(back, '2027-01-08')], [false, 3, 2]);
    assert(!('vacations' in stats), 'il registro di prima non cambia');
  });

  test('a caso: niente di quello che si ferma resta in vacanza, tutto torna in un giorno della sua regola, rifatto non cambia', () => {
    let seed = 20261231;
    const random = n => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor(seed / 2147483648 * n); };
    const RULES = [DAILY, MON_THU, { every: 'week', days: [7] }, { every: 'day', step: 3 }, { every: 'week', days: [2, 5], step: 2 }, { every: 'month', day: 31 }, { every: 'month', day: 4 }];
    for (let round = 0; round < 150; round++) {
      let today = utils.addDays('2026-06-01', random(500));
      const from = utils.addDays(today, random(20) - 5);
      let vacations = [trip({ from, to: utils.addDays(from, random(25)), stop: ['s0', 's1', 's2'] })];
      const before = [0, 1, 2, 3].map(i => {
        const repeat = RULES[random(RULES.length)];
        return gym(RP.onOrAfter(repeat, utils.addDays(today, random(20) - 8)), { id: 's' + i, seriesId: 's' + i, repeat });
      });
      let tasks = V.settle(before, vacations, today);
      for (let step = 0; step < 6; step++) {
        assert(V.settle(tasks, vacations, today) === tasks, 'rifatto non cambia: ' + round);
        assert(tasks[3] === before[3], 'quella che non si ferma resta com\'è');
        tasks.slice(0, 3).forEach((task, i) => {
          const [trip1] = vacations;
          if (trip1 && trip1.to >= today) assert(!(task.date >= trip1.from && task.date <= trip1.to), 'in vacanza niente: ' + round);
          assert(RP.onOrAfter({ ...task.repeat, step: undefined }, task.date) === task.date, 'un giorno della sua regola: ' + round);
          assert(task.date >= before[i].date, 'mai prima di dov\'era: ' + round);
        });
        today = utils.addDays(today, random(6));
        if (step === 3 && vacations.length && random(2)) vacations = V.end(vacations, 'v1', today);
        tasks = V.settle(tasks, vacations, today);
      }
      const free = V.settle(before, [], today);
      assert(free === before, 'senza vacanze non cambia niente');
    }
  });

  test('a caso: una vacanza non accorcia mai la serie, e senza vacanze i numeri sono quelli di sempre', () => {
    let seed = 7;
    const random = n => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor(seed / 2147483648 * n); };
    // La serie contata a parte, un giorno alla volta: quelli di vacanza senza niente non ci sono proprio
    const slow = (days, today, rest) => {
      const real = [];
      for (let day = '2026-01-01'; day <= today; day = utils.addDays(day, 1)) if (days[day] || !rest.has(day)) real.push(Boolean(days[day]));
      if (!days[today] && !rest.has(today)) real.pop(); // oggi c'è ancora tempo
      const missed = real.lastIndexOf(false);
      return real.length - 1 - missed;
    };
    for (let round = 0; round < 200; round++) {
      const days = {};
      for (let n = 0; n < 60; n++) if (random(5)) Object.assign(days, daysOf(utils.addDays('2026-01-01', n)));
      const today = utils.addDays('2026-01-01', 40 + random(20));
      const from = utils.addDays('2026-01-01', random(55));
      const rest = resting([from, utils.addDays(from, random(12))]);
      const past = Object.fromEntries(Object.entries(days).filter(([day]) => day <= today));
      const plain = P.currentStreak(past, today);
      const waited = P.currentStreak(past, today, undefined, rest);
      assertEqual(plain, slow(past, today, new Set()), 'senza vacanza, storia ' + round);
      assertEqual(waited, slow(past, today, rest), 'con la vacanza, storia ' + round);
      assert(waited >= plain && P.longestStreak(past, undefined, rest) >= P.longestStreak(past), 'mai di meno, storia ' + round);
    }
  });
})();
