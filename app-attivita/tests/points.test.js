/*
 * Test della logica pura di js/points.js: punti, registro dei giorni, serie e traguardi; dalla versione 9 dei dati
 * (passo 5b di P-002) gli eventi, i dati di prima, i numeri ricavati e la migrazione dalla versione 8.
 */
(function () {
  'use strict';

  const { test, assert, assertEqual } = window.AuraTest;
  const { utils, tasks: T, points: P, focus: F, challenges: C, storage } = window.Aura;

  // Istante in ora locale, nell'ottobre 2026 (giovedì 29 = "oggi" negli esempi di docs/linguaggio-naturale.md).
  const at = (day, hour, minute = 0) => new Date(2026, 9, day, hour, minute).getTime();

  function task(overrides) {
    return {
      id: 't', title: 'Prova', duration: 30, energy: 'medium', date: null,
      done: false, createdAt: 1, completedAt: null, pointsAwarded: null,
      ...overrides
    };
  }

  // Lo stato come lo dà parse(): un registro scritto come prima della v9 (giorni e totale) riceve gli eventi da P.settle.
  function state(tasks, stats) {
    return { tasks, stats: P.settle({ ...P.emptyStats(), ...stats }, tasks) };
  }

  // Registro con un completamento in ciascuno dei giorni indicati.
  function daysOf(list) {
    const days = {};
    list.forEach(day => { days[day] = { done: 1, points: 10 }; });
    return days;
  }

  /* ---------- Formula ---------- */

  test('pointsFor: gli esempi di docs/punti-e-serie.md', () => {
    assertEqual(P.pointsFor(task({ duration: 15, energy: 'low' })), 13);
    assertEqual(P.pointsFor(task({ duration: 30, energy: 'medium' })), 24);
    assertEqual(P.pointsFor(task({ duration: 60, energy: 'high' })), 44);
    assertEqual(P.pointsFor(task({ duration: 120, energy: 'high' })), 68);
  });

  test('pointsFor: oltre 2 ore non conta di più, e il risultato è arrotondato', () => {
    assertEqual(P.pointsFor(task({ duration: 600, energy: 'high' })), 68);
    assertEqual(P.pointsFor(task({ duration: 5, energy: 'medium' })), 17, '16,5 → 17');
    assertEqual(P.pointsFor(task({ duration: 1, energy: 'low' })), 10, '10,2 → 10');
  });

  /* ---------- Completare e annullare ---------- */

  test('setDone: completare dà i punti e li registra nel giorno', () => {
    const r = P.setDone(state([task()]), 't', true, at(29, 10));
    assertEqual([r.tasks[0].done, r.tasks[0].completedAt, r.tasks[0].pointsAwarded], [true, at(29, 10), 24]);
    assertEqual(r.stats.days, { '2026-10-29': { done: 1, points: 24 } });
    assertEqual([r.stats.totalPoints, r.points, r.streak, r.reached], [24, 24, 1, []]);
  });

  test('setDone: annullare toglie i punti dati allora, non quelli ricalcolati', () => {
    const before = state(
      [task({ done: true, completedAt: at(29, 9), pointsAwarded: 99 })],
      { totalPoints: 99, days: { '2026-10-29': { done: 1, points: 99 } } }
    );
    const r = P.setDone(before, 't', false, at(29, 10));
    assertEqual([r.tasks[0].done, r.tasks[0].completedAt, r.tasks[0].pointsAwarded], [false, null, null]);
    assertEqual([r.stats.totalPoints, r.points], [0, 99]);
    assertEqual(r.stats.days, {}, 'il giorno rimasto senza completamenti sparisce');
  });

  test('setDone: annullare un completamento di ieri toglie da ieri', () => {
    const before = state(
      [task({ done: true, completedAt: at(28, 22), pointsAwarded: 24 })],
      { totalPoints: 61, days: { '2026-10-28': { done: 2, points: 48 }, '2026-10-29': { done: 1, points: 13 } } }
    );
    const r = P.setDone(before, 't', false, at(29, 10));
    assertEqual(r.stats.days, { '2026-10-28': { done: 1, points: 24 }, '2026-10-29': { done: 1, points: 13 } });
    assertEqual(r.stats.totalPoints, 37);
  });

  test('setDone: a cavallo della mezzanotte conta il giorno locale del completamento', () => {
    const list = [task({ id: 'a' }), task({ id: 'b' })];
    const first = P.setDone(state(list), 'a', true, at(28, 23, 59));
    const second = P.setDone({ tasks: first.tasks, stats: first.stats }, 'b', true, at(29, 0, 1));
    assertEqual(Object.keys(second.stats.days).sort(), ['2026-10-28', '2026-10-29']);
    assertEqual(second.streak, 2);
  });

  test('setDone: se non c\'è niente da cambiare restituisce gli stessi oggetti', () => {
    const before = state([task({ done: true, completedAt: at(29, 9), pointsAwarded: 24 })]);
    const again = P.setDone(before, 't', true, at(29, 10));
    assert(again.tasks === before.tasks && again.stats === before.stats, 'già completata');
    const missing = P.setDone(before, 'inesistente', true, at(29, 10));
    assert(missing.tasks === before.tasks && missing.points === 0, 'id inesistente');
  });

  test('Eliminare un\'attività completata non toglie punti', () => {
    const r = P.setDone(state([task()]), 't', true, at(29, 10));
    const { tasks } = T.removeTask(r.tasks, 't');
    const after = { tasks, stats: r.stats };
    assertEqual(after.tasks.length, 0);
    assertEqual([after.stats.totalPoints, P.dayTotals(after.stats, '2026-10-29').done], [24, 1]);
  });

  test('Modificare un\'attività completata non cambia i punti già assegnati', () => {
    const r = P.setDone(state([task()]), 't', true, at(29, 10)); // 30 min, energia media: 24 punti
    const edited = T.updateTask(r.tasks, 't', { title: 'Altro', duration: 120, energy: 'high', date: null, time: null });
    assertEqual([edited.tasks[0].pointsAwarded, edited.tasks[0].done, edited.tasks[0].completedAt], [24, true, at(29, 10)]);
    // Il registro non passa da updateTask: commit() lo lascia com'è. Togliendo la spunta si tolgono i 24 punti di allora.
    const undone = P.setDone({ tasks: edited.tasks, stats: r.stats }, 't', false, at(29, 11));
    assertEqual([undone.points, undone.stats.totalPoints, undone.stats.days], [24, 0, {}]);
  });

  test('Un\'attività da fare modificata prende i punti nuovi quando si completa', () => {
    const edited = T.updateTask([task()], 't', { title: 'Palestra', duration: 60, energy: 'high', date: null, time: null });
    const r = P.setDone(state(edited.tasks), 't', true, at(29, 10));
    assertEqual([r.points, r.tasks[0].pointsAwarded], [44, 44]);
  });

  test('dayTotals: zero per un giorno senza completamenti', () => {
    const stats = { ...P.emptyStats(), days: { '2026-10-29': { done: 2, points: 37 } } };
    assertEqual(P.dayTotals(stats, '2026-10-29'), { done: 2, points: 37 });
    assertEqual(P.dayTotals(stats, '2026-10-28'), { done: 0, points: 0 });
  });

  /* ---------- Serie ---------- */

  test('currentStreak: giorni consecutivi fino a oggi', () => {
    assertEqual(P.currentStreak(daysOf(['2026-10-27', '2026-10-28', '2026-10-29']), '2026-10-29'), 3);
  });

  test('currentStreak: con oggi vuoto parte da ieri (la serie è viva fino a mezzanotte)', () => {
    assertEqual(P.currentStreak(daysOf(['2026-10-27', '2026-10-28']), '2026-10-29'), 2);
    assertEqual(P.currentStreak(daysOf(['2026-10-27']), '2026-10-29'), 0, 'anche ieri vuoto: serie finita');
    assertEqual(P.currentStreak({}, '2026-10-29'), 0);
  });

  test('currentStreak: un giorno saltato interrompe la serie', () => {
    assertEqual(P.currentStreak(daysOf(['2026-10-25', '2026-10-26', '2026-10-28', '2026-10-29']), '2026-10-29'), 2);
  });

  test('Serie attraverso i cambi dell\'ora e il capodanno', () => {
    // In Italia nel 2026 l'ora legale inizia il 29 marzo e finisce il 25 ottobre.
    const spring = daysOf(['2026-03-28', '2026-03-29', '2026-03-30']);
    const autumn = daysOf(['2026-10-24', '2026-10-25', '2026-10-26']);
    const newYear = daysOf(['2026-12-30', '2026-12-31', '2027-01-01']);
    assertEqual(P.currentStreak(spring, '2026-03-30'), 3);
    assertEqual(P.currentStreak(autumn, '2026-10-26'), 3);
    assertEqual(P.currentStreak(newYear, '2027-01-01'), 3);
    assertEqual([P.longestStreak(spring), P.longestStreak(autumn), P.longestStreak(newYear)], [3, 3, 3]);
  });

  test('longestStreak: la serie più lunga di tutto il registro', () => {
    const days = daysOf(['2026-10-01', '2026-10-02', '2026-10-03', '2026-10-04', '2026-10-10', '2026-10-11']);
    days['2026-10-12'] = { done: 0, points: 0 }; // giorno vuoto: non conta
    assertEqual(P.longestStreak(days), 4);
    assertEqual(P.longestStreak({}), 0);
  });

  test('bestStreak segue il registro, anche dopo "Annulla"', () => {
    const before = state([task()], { days: daysOf(['2026-10-27', '2026-10-28']), bestStreak: 2 });
    const done = P.setDone(before, 't', true, at(29, 10));
    assertEqual(done.stats.bestStreak, 3);
    const undone = P.setDone({ tasks: done.tasks, stats: done.stats }, 't', false, at(29, 11));
    assertEqual(undone.stats.bestStreak, 2);
  });

  /* ---------- Traguardi ---------- */

  test('Traguardi: si festeggiano una volta sola e restano dopo "Annulla"', () => {
    const before = state([task()], { days: daysOf(['2026-10-27', '2026-10-28']) });
    const first = P.setDone(before, 't', true, at(29, 10));
    assertEqual([first.streak, first.reached, first.stats.milestones], [3, [3], [3]]);
    const undone = P.setDone({ tasks: first.tasks, stats: first.stats }, 't', false, at(29, 11));
    assertEqual(undone.stats.milestones, [3], 'resta registrato');
    const again = P.setDone({ tasks: undone.tasks, stats: undone.stats }, 't', true, at(29, 12));
    assertEqual(again.reached, [], 'niente seconda festa');
  });

  test('Traguardi: più traguardi in una volta, e il prossimo traguardo', () => {
    const days = daysOf(['2026-10-23', '2026-10-24', '2026-10-25', '2026-10-26', '2026-10-27', '2026-10-28']);
    const r = P.setDone(state([task()], { days }), 't', true, at(29, 10));
    assertEqual([r.streak, r.reached], [7, [3, 7]]);
    assertEqual(P.POINTS.milestones, [3, 7, 14, 30, 100]);
    assertEqual([P.nextMilestone(0), P.nextMilestone(3), P.nextMilestone(7), P.nextMilestone(99), P.nextMilestone(100)], [3, 7, 14, 100, null]);
  });

  /* ---------- Migrazione ---------- */

  test('rebuildStats ricostruisce il registro dalle attività completate', () => {
    const stats = P.rebuildStats([
      task({ id: 'a', done: true, completedAt: at(27, 9), pointsAwarded: 30 }),
      task({ id: 'b', done: true, completedAt: at(28, 9), duration: 15, energy: 'low' }), // senza punti: 13
      task({ id: 'c', done: true, completedAt: at(28, 20), pointsAwarded: 24 }),
      task({ id: 'd' })
    ]);
    assertEqual(stats.days, { '2026-10-27': { done: 1, points: 30 }, '2026-10-28': { done: 2, points: 37 } });
    assertEqual([stats.totalPoints, stats.bestStreak, stats.milestones], [67, 2, []]);
  });
  /* ---------- Dati della versione 9: eventi, dati di prima, numeri ricavati (passo 5b di P-002) ---------- */

  /** Numeri casuali ripetibili (mulberry32): lo stesso seme dà sempre la stessa storia. */
  function random(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /** JSON con le chiavi in ordine: per confrontare due registri senza badare all'ordine in cui i giorni sono nati. */
  function canonical(value) {
    if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']';
    if (value && typeof value === 'object') return '{' + Object.keys(value).sort().map(key => JSON.stringify(key) + ':' + canonical(value[key])).join(',') + '}';
    return JSON.stringify(value);
  }
  const numbers = stats => canonical({ days: stats.days, focus: stats.focus, totalPoints: stats.totalPoints, bestStreak: stats.bestStreak, milestones: stats.milestones });

  /** Il registro ha i numeri che si ricavano dai suoi eventi (P.derive). */
  function assertDerived(stats, message) {
    assertEqual(numbers(stats), numbers(P.derive(stats)), message || 'numeri ricavati');
  }

  const challengeEntry = (day, done) => {
    const at = utils.parseISODate(day).getTime() + 8 * 3600e3;
    const item = (kind, target, i) => (done[i] ? { kind, target, done: at + 3600e3 } : { kind, target });
    return { at, items: [item('count', 2, 0), item('focus', 25, 1), item('any', 1, 2)] };
  };

  /**
   * Dati della versione 8 fatti a caso (seme `seed`) con le regole della v8: ogni completamento somma un completamento e i
   * suoi punti al giorno locale e al totale, togliere la spunta li toglie dal giorno del completamento, eliminare non tocca
   * il registro, i minuti di focus si sommano al giorno (al massimo 1440), le sfide fatte danno i loro punti al totale e i
   * giorni più vecchi dei 30 più recenti escono lasciandoli lì; il record è la serie più lunga con i giorni riparati.
   * Restituisce i dati come li avrebbe salvati la v8.
   */
  function v8Data(seed) {
    const rnd = random(seed);
    const pick = n => Math.floor(rnd() * n);
    const days = {};
    const focus = {};
    const challenges = {};
    const shop = [];
    let tasks = [];
    let total = 0;
    let count = 0;
    const change = (day, done, points) => {
      const entry = days[day] || { done: 0, points: 0 };
      const next = entry.done + done;
      if (next > 0) days[day] = { done: next, points: Math.max(0, entry.points + points) };
      else delete days[day];
      total = Math.max(0, total + points);
    };
    const complete = (task, at) => {
      const points = P.pointsFor(task);
      change(utils.todayISO(at), 1, points);
      return { ...task, done: true, completedAt: at, pointsAwarded: points };
    };
    const reopen = task => {
      change(utils.todayISO(task.completedAt), -1, -task.pointsAwarded);
      return { ...task, done: false, completedAt: null, pointsAwarded: null };
    };
    const start = 1 + pick(5);
    for (let i = 0; i < 70; i++) {
      const moment = (hour, minute) => new Date(2026, 7, start + i, hour, minute).getTime();
      const day = utils.todayISO(moment(12, 0));
      for (let k = pick(4); k > 0; k--) {
        tasks.push({ id: 't' + count++, title: 'Prova', duration: 5 + pick(150), energy: T.ENERGY_KEYS[pick(3)], date: null, time: null, done: false, createdAt: moment(7, 0), completedAt: null, pointsAwarded: null, repeat: null, seriesId: null });
      }
      // Completamenti, anche a un minuto dalla mezzanotte
      tasks = tasks.map(task => (!task.done && rnd() < 0.35 ? complete(task, rnd() < 0.1 ? moment(23, 59) : moment(8 + pick(15), pick(60))) : task));
      // Spunte tolte, anche di giorni passati, e a volte rimesse oggi
      tasks = tasks.map(task => (task.done && rnd() < 0.05 ? reopen(task) : task));
      tasks = tasks.map(task => (!task.done && task.createdAt < moment(0, 0) && rnd() < 0.05 ? complete(task, moment(0, 1)) : task));
      // Eliminate o tolte con «Svuota»: il registro resta
      tasks = tasks.filter(task => !(task.done && rnd() < 0.08) && !(rnd() < 0.01));
      for (let k = pick(3); k > 0; k--) focus[day] = Math.min(1440, (focus[day] || 0) + 5 + pick(60));
      if (rnd() < 0.02) focus[day] = 1440;
      const entry = challengeEntry(day, [rnd() < 0.5, rnd() < 0.4, rnd() < 0.6]);
      challenges[day] = entry;
      total += P.challengePoints(entry);
      if (!days[day] && rnd() < 0.3) shop.push({ id: 'r' + i, item: 'repair', cost: 150, at: moment(9, 0), day });
    }
    // Le sfide più vecchie dei 30 giorni più recenti escono; i loro punti restano nel totale.
    Object.keys(challenges).sort().reverse().slice(30).forEach(day => { delete challenges[day]; });
    const bestStreak = P.longestStreak(days, P.repairedDays({ shop }));
    const stats = {
      totalPoints: total, bestStreak, milestones: P.POINTS.milestones.filter(m => m <= bestStreak), days, focus,
      spent: [{ id: 's', rewardId: null, title: 'Premio', cost: 100, at: 1 }], shop, challenges
    };
    return { version: 8, tasks, rewards: [], stats, look: { aurora: 'aurora', confetti: 'classic', sound: 'none', at: 0 } };
  }

  test('emptyStats e derive (v9): giorni, minuti, totale e record dagli eventi e dai dati di prima', () => {
    assertEqual(P.emptyStats(), { totalPoints: 0, bestStreak: 0, milestones: [], days: {}, focus: {}, spent: [], shop: [], challenges: {}, done: {}, focusLog: [], legacy: { days: {}, focus: {}, points: 0 } });
    const stats = {
      ...P.emptyStats(),
      days: { '2026-10-28': { done: 9, points: 9, nota: 'resta' } },
      shop: [{ id: 'r', item: 'repair', cost: 150, at: 1, day: '2026-10-26' }],
      challenges: { '2026-10-29': challengeEntry('2026-10-29', [true, false, true]) },
      done: { a: { day: '2026-10-29', points: 24, at: at(29, 9) }, b: { day: '2026-10-28', points: 13, at: at(28, 9) }, c: { day: '2026-10-29', points: 44, at: at(29, 10) } },
      focusLog: [{ id: 'f1', day: '2026-10-29', minutes: 25 }, { id: 'f2', day: '2026-10-29', minutes: 1430 }, { id: 'f3', day: '2026-10-27', minutes: 5 }],
      legacy: { days: { '2026-10-27': { done: 2, points: 30 }, '2026-10-20': { done: 0, points: 7 } }, focus: { '2026-10-27': 10 }, points: 100 }
    };
    const derived = P.derive(stats);
    assertEqual(derived.days, {
      '2026-10-27': { done: 2, points: 30 },
      '2026-10-28': { done: 1, points: 13, nota: 'resta' },
      '2026-10-29': { done: 2, points: 68 }
    }, 'completamenti e punti: eventi più dati di prima; un giorno senza completamenti non c\'è; i campi sconosciuti restano');
    assertEqual(derived.focus, { '2026-10-27': 15, '2026-10-29': 1440 }, 'minuti: eventi più dati di prima, al massimo un giorno intero');
    assertEqual(derived.totalPoints, 24 + 13 + 44 + 30 + 7 + 100 + 20, 'completamenti, giorni e punti di prima, due sfide fatte su tre (2 × 10)');
    assertEqual(derived.bestStreak, 4, 'dal 26 (riparato) al 29');
    assertEqual([derived.milestones, derived.challenges, derived.done], [stats.milestones, stats.challenges, stats.done], 'il resto non cambia');
    assertEqual(P.deriveTotal(derived), derived.totalPoints);
  });

  test('setDone (v9): completare crea l\'evento con giorno, punti e istante; annullare lo toglie; i numeri si ricavano', () => {
    const before = state([task({ id: 'a' }), task({ id: 'b', duration: 15, energy: 'low' })]);
    const one = P.setDone(before, 'a', true, at(29, 10));
    assertEqual(one.stats.done, { a: { day: '2026-10-29', points: 24, at: at(29, 10) } });
    const two = P.setDone({ tasks: one.tasks, stats: one.stats }, 'b', true, at(30, 0, 5));
    assertEqual(Object.keys(two.stats.done), ['a', 'b']);
    assertEqual(two.stats.days, { '2026-10-29': { done: 1, points: 24 }, '2026-10-30': { done: 1, points: 13 } });
    assertDerived(two.stats);
    const undone = P.setDone({ tasks: two.tasks, stats: two.stats }, 'a', false, at(30, 9));
    assertEqual([Object.keys(undone.stats.done), undone.stats.totalPoints, undone.points], [['b'], 13, 24]);
    const removed = T.removeTask(undone.tasks, 'b').tasks;
    assertEqual(P.settle(undone.stats, removed), undone.stats, 'eliminata: il suo completamento resta nella storia');
  });

  test('setDone: la lista dell\'attività resta nel suo completamento, e chi non ha liste non ha un campo in più', () => {
    const before = state([task({ id: 'a', list: 'casa' }), task({ id: 'b', list: null }), task({ id: 'c' })]);
    const done = ['a', 'b', 'c'].reduce((now, id) => {
      const next = P.setDone(now, id, true, at(29, 10));
      return { tasks: next.tasks, stats: next.stats };
    }, before);
    assertEqual(done.stats.done, {
      a: { day: '2026-10-29', points: 24, at: at(29, 10), list: 'casa' },
      b: { day: '2026-10-29', points: 24, at: at(29, 10) },
      c: { day: '2026-10-29', points: 24, at: at(29, 10) }
    });
    const again = storage.parse(storage.serialize({ version: 9, ...done }));
    assertEqual(again.stats, done.stats, 'rileggendo, lo stesso registro');
    assertEqual(P.rebuildStats(done.tasks).done.a.list, 'casa', 'e anche ricostruendolo dalle attività');
    const undone = P.setDone(done, 'a', false, at(29, 11));
    assertEqual(Object.keys(undone.stats.done), ['b', 'c']);
  });

  test('keepLists: la lista cambiata dopo, tolta o eliminata; con dati già d\'accordo è lo stesso registro', () => {
    const open = state([task({ id: 'a', list: 'casa' }), task({ id: 'b' })]);
    const one = P.setDone(open, 'a', true, at(29, 10));
    const { tasks, stats } = P.setDone({ tasks: one.tasks, stats: one.stats }, 'b', true, at(29, 11));
    assert(P.keepLists(stats, tasks) === stats, 'già d\'accordo');
    const moved = tasks.map(t => ({ ...t, list: t.id === 'a' ? 'lavoro' : 'casa' }));
    const next = P.keepLists(stats, moved);
    assertEqual([next.done.a.list, next.done.b.list, stats.done.a.list], ['lavoro', 'casa', 'casa'], 'il registro di prima non cambia');
    assertEqual([next.days, next.totalPoints], [stats.days, stats.totalPoints], 'e nemmeno i numeri');
    assertEqual(P.keepLists(next, tasks), stats, '«Annulla»: tutto come prima');
    assertEqual(P.keepLists(stats, tasks.map(t => ({ ...t, list: null }))).done.a, { day: '2026-10-29', points: 24, at: at(29, 10) }, '«Nessuna»');
    assert(P.keepLists(next, []) === next, 'dopo «Svuota» la lista resta quella di allora');
    // Scritto da una versione di prima dell'app, che non mette la lista: rientra d'accordo alla prima lettura
    const old = { ...stats, done: { ...stats.done, a: { day: '2026-10-29', points: 24, at: at(29, 10) } } };
    assertEqual(P.settle(old, tasks), stats);
  });

  test('settle: dalla v8 giorni, minuti, totale, record e traguardi restano identici (20 storie a caso)', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const v8 = v8Data(seed);
      const state = storage.parse(JSON.stringify(v8));
      assertEqual(state.version, 9, 'seme ' + seed);
      assertEqual(numbers(state.stats), numbers(v8.stats), 'seme ' + seed + ': numeri identici');
      // Ogni completata dell'elenco ha il suo evento; le altre no.
      state.tasks.forEach(item => {
        const event = state.stats.done[item.id];
        if (item.done) assertEqual([event.at, event.points, event.day], [item.completedAt, item.pointsAwarded, utils.todayISO(item.completedAt)], 'seme ' + seed + ', ' + item.id);
        else assert(!event, 'seme ' + seed + ': ' + item.id + ' è da fare, niente evento');
      });
      assertEqual(state.stats.focusLog, [], 'nessun focus prima della v9');
      // Un'altra lettura non cambia niente
      assertEqual(storage.parse(storage.serialize(state)), state, 'seme ' + seed + ': lettura di nuovo');
    }
  });

  test('settle: dopo la migrazione i numeri ricavati restano quelli contati passo per passo (20 storie a caso)', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const rnd = random(1000 + seed);
      const pick = n => Math.floor(rnd() * n);
      let state = storage.parse(JSON.stringify(v8Data(seed)));
      // I conti di sempre, a mano: giorni e totale (con le sfide), minuti per giorno.
      const days = JSON.parse(JSON.stringify(state.stats.days));
      const focus = { ...state.stats.focus };
      let total = state.stats.totalPoints;
      const change = (day, done, points) => {
        const entry = days[day] || { done: 0, points: 0 };
        if (entry.done + done > 0) days[day] = { done: entry.done + done, points: entry.points + points };
        else delete days[day];
        total += points;
      };
      const focusEntries = [];
      for (let step = 0; step < 120; step++) {
        const now = new Date(2026, 10, 1 + Math.floor(step / 10), 8 + (step % 10), pick(60)).getTime();
        const list = state.tasks;
        const roll = rnd();
        let stats = state.stats;
        let tasks = list;
        if (roll < 0.35 && list.some(item => !item.done)) {
          const open = list.filter(item => !item.done);
          const chosen = open[pick(open.length)];
          const result = P.setDone(state, chosen.id, true, now);
          change(utils.todayISO(now), 1, result.points);
          ({ tasks, stats } = result);
        } else if (roll < 0.5 && list.some(item => item.done)) {
          const done = list.filter(item => item.done);
          const chosen = done[pick(done.length)];
          change(state.stats.done[chosen.id].day, -1, -chosen.pointsAwarded);
          ({ tasks, stats } = P.setDone(state, chosen.id, false, now));
        } else if (roll < 0.6 && list.length) {
          tasks = T.removeTask(list, list[pick(list.length)].id).tasks;
        } else if (roll < 0.75) {
          const day = utils.todayISO(now);
          const added = F.addMinutes(stats, day, 5 + pick(50));
          if (added.entry) {
            focus[day] = (focus[day] || 0) + added.entry.minutes;
            focusEntries.push(added.entry);
          }
          stats = added.stats;
        } else if (roll < 0.8 && focusEntries.length) {
          const entry = focusEntries.splice(pick(focusEntries.length), 1)[0];
          focus[entry.day] -= entry.minutes;
          if (!focus[entry.day]) delete focus[entry.day];
          stats = F.removeMinutes(stats, entry.id);
        } else {
          tasks = list.concat(task({ id: 'n' + seed + '-' + step, duration: 5 + pick(100), createdAt: now }));
        }
        const refreshed = C.refresh(stats, tasks, now);
        total += refreshed.points;
        state = { ...state, tasks, stats: refreshed.stats };
        assertDerived(state.stats, 'seme ' + seed + ', passo ' + step);
        assertEqual(canonical([state.stats.days, state.stats.focus, state.stats.totalPoints]), canonical([days, focus, total]), 'seme ' + seed + ', passo ' + step + ': come contati a mano');
      }
      assertEqual(storage.parse(storage.serialize(state)).stats, state.stats, 'seme ' + seed + ': rileggendo, lo stesso registro');
    }
  });

  test('settle: un completamento contato in un altro fuso orario va nel giorno dove è contato', () => {
    // Completata alle 23:30 del 28 qui, ma contata il 29 (dove era già il 29); e una alle 00:30 del 30, contata il 29.
    const east = task({ id: 'est', done: true, completedAt: at(28, 23, 30), pointsAwarded: 24 });
    const west = task({ id: 'ovest', done: true, completedAt: at(30, 0, 30), pointsAwarded: 13 });
    const same = task({ id: 'qui', done: true, completedAt: at(29, 12), pointsAwarded: 44 });
    const saved = { ...P.emptyStats(), totalPoints: 81, bestStreak: 1, days: { '2026-10-29': { done: 3, points: 81 } } };
    const settledStats = P.settle(saved, [east, west, same]);
    assertEqual([settledStats.done.est.day, settledStats.done.ovest.day, settledStats.done.qui.day], ['2026-10-29', '2026-10-29', '2026-10-29']);
    assertEqual([settledStats.days, settledStats.totalPoints, settledStats.legacy], [saved.days, 81, P.emptyLegacy()], 'niente contato due volte');
    // Senza un completamento da spiegare nei giorni vicini, l'evento nasce nel giorno locale (e niente si perde).
    const alone = P.settle({ ...P.emptyStats(), totalPoints: 0, days: {} }, [east]);
    assertEqual([alone.done.est.day, alone.days, alone.totalPoints], ['2026-10-28', { '2026-10-28': { done: 1, points: 24 } }, 24]);
  });

  test('settle: dopo un viaggio, prima le completate lontano dalla mezzanotte; ogni completamento da spiegare vale una volta', () => {
    // Il 29 qui: una alle 00:30, contata il 28 (dove era ancora sera), e una a mezzogiorno, contata il 29.
    const night = task({ id: 'notte', done: true, completedAt: at(29, 0, 30), pointsAwarded: 24 });
    const noon = task({ id: 'giorno', done: true, completedAt: at(29, 12), pointsAwarded: 44 });
    const west = { ...P.emptyStats(), totalPoints: 68, bestStreak: 2, days: { '2026-10-28': { done: 1, points: 24 }, '2026-10-29': { done: 1, points: 44 } } };
    const back = P.settle(west, [night, noon]);
    assertEqual([back.done.notte.day, back.done.giorno.day], ['2026-10-28', '2026-10-29'], 'ognuna nel giorno dove è contata, senza scambi');
    assertEqual([back.days, back.totalPoints, back.legacy], [west.days, 68, P.emptyLegacy()], 'numeri identici, niente nei dati di prima');
    assertEqual(Object.keys(back.done), ['notte', 'giorno'], 'gli eventi nuovi in ordine di giorno e d\'ora');
    // Il 29 qui: una alle 23:30, contata il 30 (dove era già il 30), e una alle 9, contata il 29.
    const late = task({ id: 'sera', done: true, completedAt: at(29, 23, 30), pointsAwarded: 13 });
    const morning = task({ id: 'mattina', done: true, completedAt: at(29, 9), pointsAwarded: 44 });
    const east = { ...P.emptyStats(), totalPoints: 57, bestStreak: 2, days: { '2026-10-29': { done: 1, points: 44 }, '2026-10-30': { done: 1, points: 13 } } };
    const there = P.settle(east, [late, morning]);
    assertEqual([there.done.sera.day, there.done.mattina.day, there.days, there.totalPoints], ['2026-10-30', '2026-10-29', east.days, 57]);
    // Con un completamento da spiegare sia il giorno prima sia quello dopo: alle 00:30 vale quello prima, alle 23:30 quello dopo.
    const sides = { ...P.emptyStats(), totalPoints: 37, bestStreak: 1, days: { '2026-10-28': { done: 1, points: 24 }, '2026-10-30': { done: 1, points: 13 } } };
    assertEqual([P.settle(sides, [night]).done.notte.day, P.settle(sides, [late]).done.sera.day], ['2026-10-28', '2026-10-30']);
    // Due completate dopo la mezzanotte e un solo completamento da spiegare il 28: una va lì (la più lontana dalla
    // mezzanotte, alle 00:40), l'altra nel suo giorno.
    const twin = task({ id: 'gemella', done: true, completedAt: at(29, 0, 40), pointsAwarded: 24 });
    const one = { ...P.emptyStats(), totalPoints: 24, bestStreak: 1, days: { '2026-10-28': { done: 1, points: 24 } } };
    const both = P.settle(one, [night, twin]);
    assertEqual([both.done.gemella.day, both.done.notte.day], ['2026-10-28', '2026-10-29'], 'il completamento del 28 spiega una sola attività');
    assertEqual([both.days, both.totalPoints], [{ '2026-10-28': { done: 1, points: 24 }, '2026-10-29': { done: 1, points: 24 } }, 48]);
  });

  test('settle: un completamento con l\'istante giusto e punti diversi prende i punti dell\'attività e tiene il suo giorno', () => {
    const done = task({ id: 'a', done: true, completedAt: at(29, 10), pointsAwarded: 24 });
    const stats = P.derive({ ...P.emptyStats(), done: { a: { day: '2026-10-28', points: 13, at: at(29, 10) } } });
    const fixed = P.settle(stats, [done]);
    assertEqual(fixed.done.a, { day: '2026-10-28', points: 24, at: at(29, 10) });
    assertEqual([fixed.days, fixed.totalPoints, fixed.legacy], [{ '2026-10-28': { done: 1, points: 24 } }, 24, P.emptyLegacy()]);
  });

  test('settle: dati scritti da una versione di prima dell\'app (completata, rimessa da fare, ricompletata, focus, sfide) non si perdono', () => {
    const a = task({ id: 'a' });
    const b = task({ id: 'b', duration: 60, energy: 'high' });
    let v9 = state([a, b]);
    v9 = { ...v9, ...P.setDone(v9, 'a', true, at(28, 10)) };
    v9 = { tasks: v9.tasks, stats: v9.stats };
    // La versione 8 dell'app scrive sugli stessi dati: non conosce gli eventi e li lascia come sono.
    const old = JSON.parse(JSON.stringify(v9));
    const oldA = old.tasks.find(item => item.id === 'a');
    old.stats.days['2026-10-28'].done -= 1; old.stats.days['2026-10-28'].points -= 24; old.stats.totalPoints -= 24; // «a» rimessa da fare
    delete old.stats.days['2026-10-28'];
    Object.assign(oldA, { done: true, completedAt: at(29, 9), pointsAwarded: 24 });                                // e ricompletata il 29
    old.stats.days['2026-10-29'] = { done: 1, points: 24 }; old.stats.totalPoints += 24;
    const oldB = old.tasks.find(item => item.id === 'b');
    Object.assign(oldB, { done: true, completedAt: at(29, 11), pointsAwarded: 44 });                               // «b» completata
    old.stats.days['2026-10-29'] = { done: 2, points: 68 }; old.stats.totalPoints += 44;
    old.stats.focus = { '2026-10-29': 25 };                                                                       // 25 minuti di focus
    old.stats.totalPoints += 30;                                                                                   // sfide di un giorno già uscito
    const read = P.settle(storage.sanitizeStats(old.stats), old.tasks);
    assertEqual(read.done, { a: { day: '2026-10-29', points: 24, at: at(29, 9) }, b: { day: '2026-10-29', points: 44, at: at(29, 11) } }, 'gli eventi seguono le attività');
    assertEqual([read.days, read.focus, read.totalPoints], [{ '2026-10-29': { done: 2, points: 68 } }, { '2026-10-29': 25 }, 68 + 30], 'i numeri della versione di prima');
    assertEqual(read.legacy, { days: {}, focus: { '2026-10-29': 25 }, points: 30 }, 'quello che non viene da un evento sta nei dati di prima');
    assertEqual(P.settle(read, old.tasks), read, 'una seconda volta non cambia niente');
    // Rimessa da fare nella versione di prima: il suo evento esce.
    const reopened = { ...old, tasks: old.tasks.map(item => (item.id === 'b' ? { ...item, done: false, completedAt: null, pointsAwarded: null } : item)) };
    reopened.stats = { ...read, days: { '2026-10-29': { done: 1, points: 24 } }, totalPoints: 24 + 30 };
    const again = P.settle(reopened.stats, reopened.tasks);
    assertEqual([Object.keys(again.done), again.days, again.totalPoints], [['a'], { '2026-10-29': { done: 1, points: 24 } }, 24 + 30]);
  });

  test('settle: con dati che non tornano, i numeri salvati non scendono mai (niente si perde)', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const rnd = random(5000 + seed);
      const pick = n => Math.floor(rnd() * n);
      const tasks = [];
      for (let i = 0; i < 15; i++) {
        const done = rnd() < 0.6;
        tasks.push(task({ id: 'x' + i, done, completedAt: done ? at(1 + pick(28), pick(24), pick(60)) : null, pointsAwarded: done ? pick(70) : null }));
      }
      const days = {};
      const focus = {};
      for (let i = 0; i < 10; i++) {
        days['2026-10-' + String(1 + pick(28)).padStart(2, '0')] = { done: 1 + pick(4), points: pick(200) };
        focus['2026-10-' + String(1 + pick(28)).padStart(2, '0')] = 1 + pick(1440);
      }
      // Anche con dei dati di prima che i numeri salvati non spiegano più: i dati di prima non scendono mai.
      const legacy = { days: {}, focus: {}, points: pick(500) };
      for (let i = 0; i < 6; i++) {
        legacy.days['2026-10-' + String(1 + pick(28)).padStart(2, '0')] = { done: 1 + pick(5), points: pick(150) };
        legacy.focus['2026-10-' + String(1 + pick(28)).padStart(2, '0')] = 1 + pick(600);
      }
      const saved = storage.sanitizeStats({ totalPoints: pick(3000), bestStreak: 0, milestones: [], days, focus, legacy });
      const read = P.settle(saved, tasks);
      Object.keys(saved.legacy.days).forEach(day => {
        const kept = read.legacy.days[day];
        assert(kept && kept.done >= saved.legacy.days[day].done && kept.points >= saved.legacy.days[day].points, 'seme ' + seed + ': dati di prima del ' + day);
      });
      Object.keys(saved.legacy.focus).forEach(day => assert(read.legacy.focus[day] >= saved.legacy.focus[day], 'seme ' + seed + ': minuti di prima del ' + day));
      assert(read.legacy.points >= saved.legacy.points, 'seme ' + seed + ': punti di prima');
      Object.keys(saved.days).forEach(day => {
        assert(read.days[day].done >= saved.days[day].done && read.days[day].points >= saved.days[day].points, 'seme ' + seed + ', ' + day);
      });
      Object.keys(saved.focus).forEach(day => assert(read.focus[day] >= saved.focus[day], 'seme ' + seed + ', minuti del ' + day));
      assert(read.totalPoints >= saved.totalPoints, 'seme ' + seed + ': totale');
      assertDerived(read, 'seme ' + seed);
      assertEqual(P.settle(read, tasks), read, 'seme ' + seed + ': una seconda volta non cambia niente');
    }
  });

  test('completamenti: anche un\'attività con id «__proto__» (da un backup scritto a mano) ha il suo, come le altre', () => {
    const odd = task({ id: '__proto__' });
    const own = stats => Object.prototype.hasOwnProperty.call(stats.done, '__proto__');
    const one = P.setDone(state([odd]), '__proto__', true, at(29, 10));
    assert(own(one.stats) && Object.getPrototypeOf(one.stats.done) === Object.prototype, 'un completamento come gli altri, e il registro resta un oggetto normale');
    assertEqual([Object.keys(one.stats.done), one.stats.days, one.stats.totalPoints], [['__proto__'], { '2026-10-29': { done: 1, points: 24 } }, 24]);
    const read = storage.parse(storage.serialize({ version: storage.SCHEMA_VERSION, tasks: one.tasks, rewards: [], stats: one.stats }));
    assert(own(read.stats), 'salvato e riletto');
    assertEqual([read.stats.done.__proto__, read.stats.totalPoints], [one.stats.done.__proto__, 24]);
    const undone = P.setDone({ tasks: one.tasks, stats: one.stats }, '__proto__', false, at(29, 11));
    assertEqual([Object.keys(undone.stats.done), undone.stats.days, undone.stats.totalPoints], [[], {}, 0], '«Annulla» lo toglie');
    // Dalla versione 8: il suo completamento nasce come quello delle altre, con i numeri identici.
    const v8 = { version: 8, tasks: one.tasks, stats: { totalPoints: 24, bestStreak: 1, milestones: [], days: { '2026-10-29': { done: 1, points: 24 } } } };
    const migrated = storage.parse(JSON.stringify(v8));
    assert(own(migrated.stats), 'dalla v8');
    assertEqual([migrated.stats.days, migrated.stats.totalPoints, migrated.stats.legacy], [v8.stats.days, 24, P.emptyLegacy()]);
    assertEqual(P.rebuildStats(one.tasks).done, one.stats.done, 'e ricostruendo il registro');
    // Il completamento di un'attività «__proto__» già eliminata (lì nessuna attività lo rifà): la pulizia lo tiene.
    const clean = P.sanitizeDone(JSON.parse('{"__proto__":{"day":"2026-10-29","points":24,"at":5}}'));
    assert(Object.prototype.hasOwnProperty.call(clean, '__proto__') && Object.getPrototypeOf(clean) === Object.prototype, 'pulito, resta');
    const kept = storage.parse(storage.serialize({ version: storage.SCHEMA_VERSION, tasks: [], rewards: [], stats: one.stats }));
    assertEqual([Object.keys(kept.stats.done), kept.stats.days, kept.stats.legacy], [['__proto__'], one.stats.days, P.emptyLegacy()], 'attività eliminata: resta nella storia');
  });

  test('sanitizeDone e sanitizeLegacy: solo eventi e dati di prima validi; i campi sconosciuti restano', () => {
    assertEqual(P.sanitizeDone({
      a: { day: '2026-10-29', points: 24, at: 5, extra: 1 },
      b: { day: '2026-10-29', points: 24 },
      c: { day: '2026-02-30', points: 24, at: 5 },
      d: { day: '2026-10-29', points: -1, at: 5 },
      e: { day: '2026-10-29', points: 2.5, at: 5 },
      f: 'rotto', g: null, h: [1]
    }), { a: { day: '2026-10-29', points: 24, at: 5, extra: 1 }, b: { day: '2026-10-29', points: 24, at: null } });
    [undefined, null, [], 'testo', 5].forEach(raw => assertEqual(P.sanitizeDone(raw), {}, String(raw)));
    assertEqual(P.sanitizeLegacy({
      days: { '2026-10-29': { done: 2, points: 30, nota: 1 }, '2026-10-28': { done: 0, points: 0 }, '2026-10-27': { done: -1, points: 5 }, ieri: { done: 1, points: 1 }, '2026-10-26': 'rotto' },
      focus: { '2026-10-29': 25, '2026-10-28': 0, '2026-10-27': 1441, '2026-10-26': 2.5, ieri: 5 },
      points: 40,
      futuro: true
    }), { days: { '2026-10-29': { done: 2, points: 30, nota: 1 }, '2026-10-27': { done: 0, points: 5 } }, focus: { '2026-10-29': 25 }, points: 40, futuro: true });
    [undefined, null, [], 'testo'].forEach(raw => assertEqual(P.sanitizeLegacy(raw), P.emptyLegacy(), String(raw)));
    assertEqual(P.sanitizeLegacy({ days: [], focus: 'x', points: -3 }), P.emptyLegacy());
  });

  test('rebuildStats (v9): un evento per ogni completata, e i numeri ricavati', () => {
    const stats = P.rebuildStats([
      task({ id: 'a', done: true, completedAt: at(27, 9), pointsAwarded: 30 }),
      task({ id: 'b', done: true, completedAt: at(28, 9), duration: 15, energy: 'low' })
    ]);
    assertEqual(stats.done, { a: { day: '2026-10-27', points: 30, at: at(27, 9) }, b: { day: '2026-10-28', points: 13, at: at(28, 9) } });
    assertEqual([stats.focusLog, stats.legacy], [[], P.emptyLegacy()]);
    assertDerived(stats);
  });
})();
