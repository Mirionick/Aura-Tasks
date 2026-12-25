/*
 * Test di «Le tue abitudini» (js/habits.js, P-011 passo 11.5; specifica in docs/abitudini.md): quali ripetizioni sono
 * abitudini, le volte fatte, mancate e da fare, quante di fila, anche dopo «Svuota» e con una regola cambiata, i testi e
 * l'ordine. In fondo, tante storie a caso confrontate con un conto fatto a parte, giorno per giorno.
 * Le storie si vivono con le funzioni dell'app: completamenti, «Salta questa volta», il giorno cambiato a mano, «Svuota».
 */
(function () {
  'use strict';

  const { test, assert, assertEqual } = window.AuraTest;
  const { utils, repeat: RP, tasks: T, points: P, habits: H } = window.Aura;

  const DAILY = { every: 'day' };
  const MONDAY = { every: 'week', days: [1] };
  const MON_THU = { every: 'week', days: [1, 4] };
  const at = (day, hour = 9) => utils.parseISODate(day).getTime() + hour * 60 * 60 * 1000;

  /**
   * Una serie che comincia il giorno `from`. Ogni passo cambia i dati come l'app: done(giorno), skip(giorno), move(nuovo
   * giorno), rule(regola), empty(). show(oggi) dà i pallini come testo: «16 x, 17 o, 18 ?» (x fatta, o mancata, ? da fare).
   */
  function life(repeat, from, id = 'serie') {
    const task = {
      id, title: 'Leggere', duration: 20, energy: 'low', date: from, time: null, done: false, createdAt: 1, completedAt: null,
      pointsAwarded: null, repeat, seriesId: id
    };
    const page = { tasks: [task], stats: P.emptyStats() };
    const open = () => page.tasks.find(item => !item.done && item.seriesId === id);
    const MARKS = { done: 'x', missed: 'o', open: '?' };
    Object.assign(page, {
      open,
      done(day, hour) {
        const result = P.setDone(page, open().id, true, at(day, hour));
        Object.assign(page, { tasks: result.tasks, stats: result.stats });
        return page;
      },
      skip(day) {
        page.tasks = T.skipOccurrence(page.tasks, open().id, day).tasks;
        return page;
      },
      move(to) {
        page.tasks = T.updateTask(page.tasks, open().id, { ...T.editableFields(open()), date: to }).tasks;
        return page;
      },
      rule(repeat, date = open().date) {
        page.tasks = T.updateTask(page.tasks, open().id, { ...T.editableFields(open()), repeat, date }).tasks;
        return page;
      },
      empty() {
        page.tasks = T.removeCompleted(page.tasks).tasks;
        return page;
      },
      habit: today => H.list(page.tasks, page.stats, today)[0],
      show: today => page.habit(today).dots.map(dot => Number(dot.day.slice(8)) + ' ' + MARKS[dot.state]).join(', '),
      streak: today => page.habit(today).streak
    });
    return page;
  }

  /** Lo stesso prima e dopo «Svuota»: i pallini e quante di fila. */
  function same(page, today, dots, streak, message) {
    assertEqual([page.show(today), page.streak(today)], [dots, streak], message);
    page.empty();
    assertEqual([page.show(today), page.streak(today)], [dots, streak], message + ', dopo «Svuota»');
  }

  /* ---------- Quali sono ---------- */

  test('habits.isHabit: le ripetizioni che tornano almeno una volta al mese', () => {
    const habit = (repeat, fields) => H.isHabit({ id: 'a', date: '2026-12-17', done: false, repeat, ...fields });
    const often = [DAILY, { every: 'day', step: 31 }, MONDAY, { every: 'week', days: [5], step: 4 }, { every: 'month', day: 31 }];
    assert(often.every(rule => habit(rule)), 'da ogni giorno a ogni mese');
    const rare = [{ every: 'day', step: 32 }, { every: 'week', days: [5], step: 5 }, { every: 'month', day: 5, step: 2 }, { every: 'month', day: 12, step: 12, month: 3 }];
    assert(rare.every(rule => !habit(rule)), 'ogni due mesi e ogni anno sono scadenze');
    assert(!habit(null) && !habit(DAILY, { done: true }) && !habit(DAILY, { date: null }) && !H.isHabit(undefined));
    assertEqual(H.list([], P.emptyStats(), '2026-12-17'), [], 'nessuna ripetizione, nessuna abitudine');
  });

  /* ---------- Fatte, mancate, da fare ---------- */

  test('habits: fatta ogni giorno, poi quella di oggi da fare non interrompe', () => {
    const page = life(DAILY, '2026-12-14').done('2026-12-14').done('2026-12-15').done('2026-12-16');
    same(page, '2026-12-17', '14 x, 15 x, 16 x, 17 ?', 3, 'oggi da fare');
    same(page.done('2026-12-17'), '2026-12-17', '14 x, 15 x, 16 x, 17 x', 4, 'fatta anche oggi: quella di domani non si vede');
  });

  test('habits: in ritardo ma prima di quella dopo vale; dopo, i giorni passati sono mancati', () => {
    const weekly = life(MONDAY, '2026-11-30').done('2026-11-30').done('2026-12-09');
    same(weekly, '2026-12-10', '30 x, 7 x', 2, 'quella di lunedì 7 fatta mercoledì 9');
    const late = life(MON_THU, '2026-12-03').done('2026-12-03').done('2026-12-14');
    same(late, '2026-12-14', '3 x, 7 o, 10 o, 14 x', 1, 'quella del 7 fatta il 14: vale per il 14, il 7 e il 10 no');
  });

  test('habits: in anticipo vale per il suo giorno', () => {
    const page = life(MONDAY, '2026-12-07').done('2026-12-07').done('2026-12-12');
    same(page, '2026-12-14', '7 x, 14 x', 2, 'quella del 14 fatta il sabato prima');
  });

  test('habits: la volta da fare rimasta indietro lascia i giorni passati, e quella di oggi è ancora da fare', () => {
    const page = life(DAILY, '2026-12-12').done('2026-12-12').done('2026-12-13');
    same(page, '2026-12-17', '12 x, 13 x, 14 o, 15 o, 16 o, 17 ?', 0, 'da giovedì 14 niente');
    same(page.done('2026-12-17'), '2026-12-18', '12 x, 13 x, 14 o, 15 o, 16 o, 17 x, 18 ?', 1, 'si riparte');
    same(life(MONDAY, '2026-12-14'), '2026-12-17', '14 ?', 0, 'quella di lunedì si può ancora fare');
  });

  test('habits: una volta saltata o spostata non lascia traccia e non interrompe', () => {
    const skipped = life(DAILY, '2026-12-14').done('2026-12-14').skip('2026-12-15').done('2026-12-16');
    same(skipped, '2026-12-17', '14 x, 16 x, 17 ?', 2, 'quella del 15 saltata');
    const moved = life(MONDAY, '2026-12-07').done('2026-12-07').move('2026-12-17').done('2026-12-17');
    same(moved, '2026-12-18', '7 x, 17 x', 2, 'quella del 14 spostata a giovedì');
    const waiting = life(DAILY, '2026-12-10').done('2026-12-10').move('2026-12-20');
    same(waiting, '2026-12-17', '10 x', 1, 'rimandata a domenica: intanto niente');
  });

  test('habits: anche la prima volta, fatta in ritardo o spostata', () => {
    same(life(DAILY, '2026-12-14').done('2026-12-16'), '2026-12-16', '14 o, 15 o, 16 x', 1, 'cominciata due giorni dopo');
    same(life(MONDAY, '2026-12-14').done('2026-12-16'), '2026-12-16', '14 x', 1, 'ogni lunedì, fatta mercoledì');
    same(life(MONDAY, '2026-12-14').done('2026-12-12'), '2026-12-12', '14 x', 1, 'fatta il sabato prima');
  });

  test('habits: anticipate a mano, le volte dopo hanno un altro id e si ritrovano lo stesso', () => {
    // Quella del 14 spostata al 12 e fatta: la dopo è di nuovo quella del 14, con un id ricavato dalla prima
    const page = life(MONDAY, '2026-12-07').done('2026-12-07').move('2026-12-12').done('2026-12-12');
    assert(page.open().id.startsWith('r-') && page.open().date === '2026-12-14', page.open().id);
    page.move('2026-12-13').done('2026-12-13').done('2026-12-14');
    same(page, '2026-12-15', '7 x, 12 x, 13 x, 14 x', 4, 'due volte anticipate');
  });

  test('habits: cambiata la regola, le volte fatte restano e non se ne inventano di mancate', () => {
    const slower = life(DAILY, '2026-12-10').done('2026-12-10').done('2026-12-13').rule(MONDAY, '2026-12-14');
    same(slower, '2026-12-14', '10 x, 11 x, 14 ?', 2, 'da ogni giorno a ogni lunedì: quella dell\'11, fatta il 13, resta una');
    const faster = life(MONDAY, '2026-12-07').done('2026-12-11').rule(DAILY);
    same(faster, '2026-12-14', '11 x, 14 ?', 1, 'da ogni lunedì a ogni giorno: quella del 7, fatta l\'11, non ne perde quattro');
    const page = life(DAILY, '2026-12-14').done('2026-12-14').done('2026-12-15').rule(null);
    assertEqual(H.list(page.tasks, page.stats, '2026-12-16'), [], 'senza regola non è più un\'abitudine');
  });

  test('habits.histories: tutta la storia anche oltre i pallini, nello stesso ordine della card', () => {
    const page = life(DAILY, '2026-10-01');
    for (let day = '2026-10-01'; day < '2026-12-17'; day = utils.addDays(day, 1)) {
      if (day !== '2026-10-20' && day !== '2026-12-01') page.done(day);
    }
    const [short] = H.histories(page.tasks, page.stats, '2026-12-17');
    const [whole] = H.histories(page.tasks, page.stats, '2026-12-17', true);
    assertEqual([whole.series, whole.habit.id], ['serie', page.open().id]);
    assertEqual([whole.history.length, whole.history[0]], [78, { day: '2026-10-01', state: 'done' }], 'dal primo giorno a oggi');
    assertEqual(whole.history.filter(turn => turn.state === 'missed').map(turn => turn.day), ['2026-10-20', '2026-12-01']);
    assert(short.history.length < whole.history.length, 'la card legge solo quello che le serve');
    assertEqual(whole.history.slice(-short.history.length), short.history, 'e dice le stesse cose');
    page.empty();
    assertEqual(H.histories(page.tasks, page.stats, '2026-12-17', true)[0].history, whole.history, 'anche dopo «Svuota»');
  });

  test('habits: ogni due settimane e ogni mese, con i giri contati dalla volta da fare', () => {
    const fortnight = life({ every: 'week', days: [1], step: 2 }, '2026-11-02').done('2026-11-02').done('2026-11-16').done('2026-12-15');
    same(fortnight, '2026-12-28', '2 x, 16 x, 30 o, 14 x, 28 ?', 1, 'ogni due lunedì');
    const monthly = life({ every: 'month', day: 31 }, '2026-08-31').done('2026-08-31').done('2026-10-05').done('2026-11-01');
    same(monthly, '2026-11-30', '31 x, 30 x, 31 x, 30 ?', 3, 'l\'ultimo del mese, in ritardo di qualche giorno');
  });

  test('habits: le ultime quattordici, e di fila anche oltre', () => {
    const page = life(DAILY, '2026-11-20');
    for (let day = '2026-11-20'; day < '2026-12-17'; day = utils.addDays(day, 1)) page.done(day);
    const habit = page.empty().habit('2026-12-17');
    assertEqual([habit.dots.length, habit.dots[0].day, habit.streak, habit.streakText], [14, '2026-12-04', 27, '27 di fila']);
    // Rimasta indietro da anni, o con una data scritta male: conta solo l'ultimo pezzo, e subito
    ['0001-01-01', '1999-12-31'].forEach(date => {
      const old = life(DAILY, date).habit('2026-12-17');
      assertEqual([old.dots.length, old.dots[0], old.dots[13]], [14, { day: '2026-12-04', state: 'missed' }, { day: '2026-12-17', state: 'open' }]);
    });
  });

  test('habits: ognuna conta le sue, e le attività normali nessuna', () => {
    const a = life(DAILY, '2026-12-15', 'a').done('2026-12-15').done('2026-12-16').empty();
    const b = life(MONDAY, '2026-12-14', 'a_20261215').done('2026-12-14').empty(); // un id che somiglia a una volta di «a»
    const stats = { ...P.emptyStats(), done: { ...a.stats.done, ...b.stats.done, sola: { day: '2026-12-16', points: 10, at: 1 } } };
    const list = H.list(a.tasks.concat(b.tasks), stats, '2026-12-16');
    assertEqual(list.map(habit => [habit.series, habit.dots.length, habit.streak]), [['a', 2, 2], ['a_20261215', 1, 1]]);
    // Un completamento di prima della versione 59, senza `due`, e un evento senza istante
    const old = { ...P.emptyStats(), done: { c: { day: '2026-12-14', points: 5, at: null }, c_20261215: { day: '2026-12-15', points: 5, at: null } } };
    const task = { ...life(DAILY, '2026-12-16', 'c').open(), id: 'c_20261216' };
    assertEqual(H.list([task], old, '2026-12-16')[0].dots.map(dot => dot.state), ['done', 'done', 'open']);
    const strange = { ...old, done: { ...old.done, c: { ...old.done.c, due: 'ieri' } } };
    assertEqual(H.list([task], strange, '2026-12-16')[0].streak, 2, 'un `due` che non è un giorno non conta');
  });

  /* ---------- Il giorno di una volta nel suo evento ---------- */

  test('points.setDone: `due` solo quando il giorno non si capisce dall\'id', () => {
    const due = page => Object.keys(page.stats.done).map(id => page.stats.done[id].due || null);
    assertEqual(due(life(DAILY, '2026-12-14').done('2026-12-14').done('2026-12-16').done('2026-12-17')), [null, null, null], 'in ritardo lo dice l\'id');
    assertEqual(due(life(DAILY, '2026-12-14').done('2026-12-15')), ['2026-12-14'], 'la prima, in ritardo');
    assertEqual(due(life(MONDAY, '2026-12-07').done('2026-12-07').move('2026-12-17').done('2026-12-18')), [null, '2026-12-17'], 'spostata');
    assertEqual(due(life(DAILY, '2026-12-14').done('2026-12-14').skip('2026-12-15').done('2026-12-16')), [null, '2026-12-16'], 'saltata');
    const plain = { ...life(DAILY, '2026-12-14').open(), repeat: null, seriesId: null };
    const result = P.setDone({ tasks: [plain], stats: P.emptyStats() }, 'serie', true, at('2026-12-16'));
    assertEqual(Object.keys(result.stats.done.serie), ['day', 'points', 'at'], 'un\'attività normale resta com\'era');
    const kept = P.sanitizeDone({ a: { day: '2026-12-16', points: 3, at: 5, due: '2026-12-14' } });
    assertEqual(kept, { a: { day: '2026-12-16', points: 3, at: 5, due: '2026-12-14' } }, 'riletto, resta');
  });

  test('tasks.nextId: dopo «Svuota» un completamento non perde il suo posto', () => {
    // Quella del 14 fatta il 12, «Svuota», la dopo (di nuovo il 14) fatta il 13: la terza non riprende l'id della prima
    const page = life(MONDAY, '2026-12-07').done('2026-12-07').move('2026-12-12').done('2026-12-12').empty();
    page.move('2026-12-13').done('2026-12-13').empty();
    const before = page.stats.totalPoints;
    page.done('2026-12-14');
    assertEqual([Object.keys(page.stats.done).length, page.stats.totalPoints - before], [4, P.pointsFor(page.open())], 'quattro volte, i punti di tutte');
    const parts = ['serie_20261214', 'a_b_20261214', 'serie', 'serie_20261340', 'serie_2026121', '_20261214', 'serie_20261214\n'].map(T.partsOfId);
    assertEqual(parts, [{ seriesId: 'serie', date: '2026-12-14' }, { seriesId: 'a_b', date: '2026-12-14' }, null, null, null, null, null]);
  });

  /* ---------- Testi e ordine ---------- */

  test('habits: testi', () => {
    assertEqual([0, 1, 2, 12, 1240].map(H.streakText), ['', '', '2 di fila', '12 di fila', '1240 di fila']);
    const dots = (states, day = '2026-12-17') => H.dotsText(states.split('').map(mark => ({ day, state: { x: 'done', o: 'missed', '?': 'open' }[mark] })), '2026-12-17');
    assertEqual(dots('xxo?'), 'Fatta 2 volte su 3. Da fare oggi.');
    assertEqual(dots('ox'), 'Fatta 1 volta su 2.');
    assertEqual(dots('?', '2026-12-14'), 'Ancora da fare.');
    const start = (date, today) => life(DAILY, date).habit(today).text;
    assertEqual([start('2026-12-18', '2026-12-17'), start('2026-12-21', '2026-12-17'), start('2027-01-07', '2026-12-17')],
      ['Si comincia domani.', 'Si comincia lunedì.', 'Si comincia giovedì 7 gennaio 2027.']);
    const page = life(MON_THU, '2026-12-14');
    page.tasks = page.tasks.map(task => ({ ...task, time: '18:30' }));
    const habit = page.habit('2026-12-17');
    assertEqual([habit.title, habit.rule, habit.text], ['Leggere', 'Ogni lunedì e giovedì\u00a0· 18:30', 'Fatta 0 volte su 1. Da fare oggi.']);
  });

  test('habits.list: prima le più frequenti, poi per ora e per titolo; completarne una non la sposta', () => {
    const make = (id, title, repeat, time = null) => ({ ...life(repeat, '2026-12-14', id).open(), title, time });
    const tasks = [
      make('mese', 'Affitto', { every: 'month', day: 14 }), make('zeta', 'Zenzero', DAILY), make('lun', 'Nonna', MONDAY), make('sera', 'Leggere', DAILY, '22:30'),
      make('alba', 'Correre', DAILY, '07:00'), make('due', 'Palestra', MON_THU), make('acqua', 'Acqua', DAILY), make('feriali', 'Autobus', { every: 'week', days: [1, 2, 3, 4, 5] })
    ];
    const order = state => H.list(state.tasks, state.stats, '2026-12-14').map(habit => habit.series);
    const expected = ['alba', 'sera', 'acqua', 'zeta', 'feriali', 'due', 'lun', 'mese'];
    const state = { tasks, stats: P.emptyStats() };
    assertEqual(order(state), expected);
    assertEqual(order(P.setDone(state, 'alba', true, at('2026-12-14'))), expected, 'fatta quella dell\'alba');
    assertEqual(tasks.map(task => task.id)[0], 'mese', 'l\'elenco di chi chiama non cambia ordine');
  });

  /* ---------- Storie a caso ---------- */

  test('habits: storie a caso, uguali al conto fatto giorno per giorno', () => {
    let seed = 20261225;
    const rnd = () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    const pick = list => list[Math.floor(rnd() * list.length)];
    const rules = [DAILY, { every: 'day', step: 3 }, MONDAY, MON_THU, { every: 'week', days: [1, 2, 3, 4, 5] }, { every: 'week', days: [2, 6], step: 2 }];
    const seen = { done: 0, missed: 0, open: 0 };
    for (let story = 0; story < 36; story++) {
      const rule = pick(rules);
      const chance = { done: pick([.3, .6, .9]), skip: pick([0, .06]), move: pick([0, .05]), empty: pick([0, .1]) };
      let day = utils.addDays('2026-09-01', Math.floor(rnd() * 90));
      const page = life(rule, RP.onOrAfter(rule, day));
      // Il conto a parte: il giorno per cui vale la volta da fare e quelli passati finora, un giorno di calendario alla volta
      const truth = [];
      let turn = page.open().date;
      let passed = [];
      const roll = () => {
        for (let next = RP.nextAfter(rule, turn); next <= day; next = RP.nextAfter(rule, turn)) {
          passed.push(turn);
          turn = next;
        }
      };
      const restart = () => {
        turn = page.open().date;
        passed = [];
        roll();
      };
      const missed = () => {
        const last = truth.length ? truth[truth.length - 1].day : '';
        return passed.filter(date => date > last).map(date => ({ day: date, state: 'missed' })); // un giorno già coperto non manca
      };
      for (let i = 0; i < 45; i++) {
        if (rnd() < chance.empty) page.empty();
        const task = page.open();
        const luck = rnd();
        if (task.date <= day && luck < chance.done) {
          truth.push(...missed(), { day: turn, state: 'done' });
          page.done(day);
          restart();
        } else if (luck > 1 - chance.skip) {
          page.skip(day);
          restart();
        } else if (luck > 1 - chance.skip - chance.move) {
          page.move(utils.addDays(day, pick([0, 1, 3])));
          restart();
        }
        const expected = page.open().date <= day ? truth.concat(missed(), { day: turn, state: 'open' }) : truth;
        const past = expected.filter(dot => dot.state !== 'open').reverse();
        const first = past.findIndex(dot => dot.state === 'missed');
        const habit = page.habit(day);
        assertEqual([habit.dots, habit.streak], [expected.slice(-14), first === -1 ? past.length : first], 'storia ' + story + ', ' + RP.label(rule) + ', ' + day);
        habit.dots.forEach(dot => { seen[dot.state]++; });
        day = utils.addDays(day, pick([1, 1, 1, 2]));
        roll();
      }
    }
    assert(seen.done > 2000 && seen.missed > 2000 && seen.open > 200, JSON.stringify(seen));
  });
})();
