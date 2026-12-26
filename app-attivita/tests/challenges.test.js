/*
 * Test di «Sfide di oggi» (js/challenges.js; P-003, passo 3.5): scelta delle tre sfide, quando sono fatte e quando non
 * lo sono più («Annulla», spunta tolta, eliminazioni, giorni passati), punti in totalPoints, giorni conservati (tutti,
 * dalla versione 9 dei dati), testi della card e dell'avviso, pulizia dei dati letti, migrazione alla v8, backup e
 * rebuildStats(). Specifica in docs/punti-e-serie.md, «Sfide di oggi».
 */
(function () {
  'use strict';

  const { test, assert, assertEqual } = window.AuraTest;
  const { utils, points: P, focus: F, challenges: C, rewards: R, storage } = window.Aura;

  const TODAY = '2026-11-27'; // venerdì
  const day = offset => utils.addDays(TODAY, offset); // day(-1) = ieri
  /** Istante locale di oggi (o del giorno `offset`) alle `hour`:`minute`. */
  const at = (hour, minute = 0, offset = 0) => {
    const date = utils.parseISODate(day(offset));
    date.setHours(hour, minute, 0, 0);
    return date.getTime();
  };
  const NOW = at(9, 30);

  function task(overrides) {
    return {
      id: 't', title: 'Prova', duration: 30, energy: 'medium', date: null, time: null,
      done: false, createdAt: at(8, 0), completedAt: null, pointsAwarded: null, repeat: null, seriesId: null,
      ...overrides
    };
  }

  /**
   * Registro con `done` completamenti (da 10 punti l'uno) in ciascuno dei giorni dati come { offset: completamenti }, come
   * lo dà parse(): quei completamenti, che non vengono da un'attività dell'elenco, stanno nei dati di prima (v9). `tasks`
   * sono le attività con cui il registro si mette d'accordo (P.settle): le loro completate hanno il proprio evento.
   */
  function statsWith(doneByOffset = {}, extra = {}, tasks = []) {
    const days = {};
    Object.keys(doneByOffset).forEach(offset => { days[day(Number(offset))] = { done: doneByOffset[offset], points: 10 * doneByOffset[offset] }; });
    const totalPoints = Object.keys(days).reduce((sum, d) => sum + days[d].points, 0);
    return P.settle({ ...P.emptyStats(), totalPoints, days, ...extra }, tasks);
  }

  /** Un registro scritto come prima della v9 (giorni, totale, sfide), con gli eventi delle completate di `tasks` (P.settle). */
  const settled = (stats, tasks) => P.settle({ ...P.emptyStats(), ...stats }, tasks);

  /** Completa (o rimette da fare) come fa l'app: P.setDone e poi la rivalutazione delle sfide. */
  function setDone(state, id, done, now) {
    const result = P.setDone(state, id, done, now);
    const challenges = C.refresh(result.stats, result.tasks, now);
    return { tasks: result.tasks, stats: challenges.stats, result, challenges };
  }

  const kinds = entry => entry.items.map(item => item.kind + ':' + item.target);

  /* ---------- Regole ---------- */

  test('CHALLENGES e POINTS: le regole di P-003 in un posto solo', () => {
    assertEqual([P.POINTS.challenge, P.POINTS.allChallenges], [10, 20]);
    const { CHALLENGES } = C;
    assertEqual([CHALLENGES.count.min, CHALLENGES.count.max, CHALLENGES.count.fallback], [2, 6, 2]);
    assert(!('keepDays' in CHALLENGES), 'dalla versione 9 dei dati i giorni restano tutti');
    assertEqual([CHALLENGES.focus.first, CHALLENGES.focus.regular, CHALLENGES.oldest.minDays], [10, 25, 3]);
    assertEqual(CHALLENGES.before.hours, [12, 18, 22]);
  });

  test('challengePoints: 10 per sfida fatta e 20 in più con tutte e tre, al massimo 50', () => {
    const entry = done => ({ at: NOW, items: [0, 1, 2].map(i => (i < done ? { kind: 'x', target: 1, done: NOW } : { kind: 'x', target: 1 })) });
    assertEqual([0, 1, 2, 3].map(n => P.challengePoints(entry(n))), [0, 10, 20, 50]);
    assertEqual([P.challengePoints(undefined), P.challengePoints({ at: NOW, items: [] })], [0, 0]);
    assertEqual(P.challengeTotal({ [day(0)]: entry(3), [day(-1)]: entry(1) }), 60);
    const stats = { ...statsWith({ 0: 2 }), challenges: { [day(0)]: entry(2) } };
    assertEqual([P.pointsOn(stats, day(0)), P.pointsOn(stats, day(-1))], [40, 0], '+N oggi: completamenti e sfide');
  });

  /* ---------- Come nascono ---------- */

  test('countTarget: la media dei giorni attivi dei 7 giorni prima, arrotondata e tra 2 e 6', () => {
    assertEqual(C.countTarget(statsWith({ '-1': 2, '-3': 3 }), TODAY), 3, '2,5 diventa 3');
    assertEqual(C.countTarget(statsWith({ '-1': 2, '-2': 2, '-4': 3 }), TODAY), 2, '2,33 diventa 2');
    assertEqual(C.countTarget(statsWith({ '-2': 11, '-5': 9 }), TODAY), 6, 'al massimo 6');
    assertEqual(C.countTarget(statsWith({ '-1': 1 }), TODAY), 2, 'almeno 2');
    assertEqual(C.countTarget(statsWith({}), TODAY), 2, 'senza giorni attivi');
    assertEqual(C.countTarget(statsWith({ 0: 5, '-8': 5 }), TODAY), 2, 'oggi e 8 giorni fa non contano');
    const repaired = statsWith({ '-1': 4 }, { shop: [{ id: 'r', item: 'repair', cost: 150, at: NOW, day: day(-2) }] });
    assertEqual(C.countTarget(repaired, TODAY), 4, 'un giorno riparato non ha completamenti: non abbassa la media');
  });

  test('focusTarget: 10 finché il registro non ha minuti di focus, poi 25', () => {
    assertEqual(C.focusTarget(statsWith({})), 10);
    assertEqual(C.focusTarget(statsWith({}, { focus: { [day(-40)]: 5 } })), 25, 'anche minuti vecchi');
    assertEqual(C.focusTarget({ totalPoints: 0, days: {} }), 10, 'registro senza focus');
  });

  test('oldestTask: quella che aspetta da più giorni, almeno 3: senza giorno da quando è nata, in ritardo dal suo giorno', () => {
    const tasks = [
      task({ id: 'b', createdAt: at(10, 0, -5) }),
      task({ id: 'a', createdAt: at(9, 0, -30), date: day(3) }),                  // per fra 3 giorni: non aspetta
      task({ id: 'c', createdAt: at(7, 0, -9), done: true, completedAt: NOW - 1 }), // già fatta
      task({ id: 'd', createdAt: at(7, 0, -40), date: day(-4) }),                 // in ritardo da 4 giorni
      task({ id: 'e', createdAt: at(7, 0, -40), date: day(-1) }),                 // in ritardo solo da ieri
      task({ id: 'f', createdAt: at(23, 0, -2) })                                 // 2 giorni: troppo giovane
    ];
    assertEqual(C.oldestTask(tasks, TODAY).id, 'b', '5 giorni senza un giorno sono più di 4 di ritardo');
    assertEqual(C.oldestTask(tasks.slice(1), TODAY).id, 'd');
    assertEqual(C.oldestTask(tasks.slice(4), TODAY), null);
    assertEqual(C.oldestTask([task({ id: 'x', createdAt: at(23, 59, -3) })], TODAY).id, 'x', '3 giorni di calendario bastano');
    assertEqual(C.oldestTask([task({ id: 'x', createdAt: at(0, 0, -2) })], TODAY), null);
    assertEqual(C.oldestTask([task({ id: 'x', createdAt: at(8, 0, -2), date: day(-3) })], TODAY).id, 'x', 'conta il ritardo, non la creazione');
    // «Palestra» di oggi nasce quando si completa quella di giorni fa: è da fare oggi, non una cosa lasciata indietro
    const gym = task({ id: 'x', createdAt: at(8, 0, -4), date: TODAY, repeat: { every: 'week', days: [2], step: 1 } });
    assertEqual([C.oldestTask([gym], TODAY), C.oldestTask([{ ...gym, repeat: null }], TODAY)], [null, null], 'quella di oggi non aspetta');
    const same = at(8, 0, -4);
    assertEqual(C.oldestTask([task({ id: 'z', createdAt: same }), task({ id: 'y', createdAt: same })], TODAY).id, 'y', 'a pari età, l\'id che viene prima');
    assertEqual(C.oldestTask([task({ id: 'y', createdAt: at(9, 0, -4) }), task({ id: 'z', createdAt: same })], TODAY).id, 'z', 'a pari giorni, la più vecchia');
  });

  test('beforeHour: la prima tra le 12, le 18 e le 22 che arriva almeno 2 ore dopo', () => {
    const hour = (h, m) => C.beforeHour(at(h, m));
    assertEqual([hour(6, 0), hour(10, 0), hour(10, 1), hour(16, 0), hour(16, 30), hour(20, 0), hour(20, 1), hour(23, 30)],
      [12, 12, 18, 18, 22, 22, null, null]);
  });

  test('create: le tre sfide in ordine, con l\'attività più vecchia o una sfida di tempo', () => {
    const stats = statsWith({ '-1': 3, '-2': 4 }, { focus: { [day(-1)]: 30 } });
    const old = task({ id: 'vecchia', createdAt: at(8, 0, -6) });
    const withOld = C.create(stats, [old], NOW);
    assertEqual([withOld.at, kinds(withOld), withOld.items[2].taskId], [NOW, ['count:4', 'focus:25', 'oldest:1'], 'vecchia']);
    assertEqual(kinds(C.create(stats, [], at(11, 0))), ['count:4', 'focus:25', 'before:18']);
    assertEqual(kinds(C.create(statsWith({}), [], at(21, 15))), ['count:2', 'focus:10', 'any:1'], 'dopo le 20');
  });

  /* ---------- refresh: nascita, giorni conservati, punti ---------- */

  test('refresh: le sfide di oggi nascono una volta sola; poi, senza cambiamenti, niente cambia', () => {
    const stats = statsWith({ '-1': 2 });
    const first = C.refresh(stats, [], NOW);
    assertEqual([kinds(first.stats.challenges[TODAY]), first.stats.challenges[TODAY].at, first.points], [['count:2', 'focus:10', 'before:12'], NOW, 0]);
    assertEqual(stats.challenges, {}, 'il registro di prima non cambia');
    const again = C.refresh(first.stats, [], NOW + 3600e3);
    assert(again.stats === first.stats, 'stesso oggetto: niente da salvare');
    assertEqual([again.gained, again.all, again.points], [[], false, 0]);
  });

  test('refresh: a un giorno nuovo i giorni di prima restano tutti (dati v9), con i loro punti', () => {
    const challenges = {};
    const days = {};
    for (let i = 1; i <= 30; i++) {
      challenges[day(-i)] = { at: at(8, 0, -i), items: [{ kind: 'count', target: 2, done: at(9, 0, -i) }, { kind: 'focus', target: 10 }, { kind: 'any', target: 1 }] };
      days[day(-i)] = { done: 2, points: 0 };
    }
    const stats = settled({ totalPoints: 300, days, challenges }, []);
    const next = C.refresh(stats, [], NOW).stats;
    const kept = Object.keys(next.challenges);
    assertEqual([kept.length, kept[0], kept[30]], [31, TODAY, day(-30)], 'oggi e i 30 giorni prima, dal più recente');
    assertEqual(next.totalPoints, 300, 'i punti delle sfide di tutti i giorni restano nel totale');
    assertEqual(next.totalPoints, P.deriveTotal(next), 'come li ricava il registro');
  });

  test('refresh: un giorno di 40 giorni fa resta e si può ancora disfare; con le attività eliminate resta fatto', () => {
    const old = day(-40);
    const challenges = { [old]: { at: at(8, 0, -40), items: [{ kind: 'count', target: 2, done: at(19, 0, -40) }, { kind: 'focus', target: 10 }, { kind: 'any', target: 1, done: at(18, 0, -40) }] } };
    const tasks = [
      task({ id: 'a', done: true, createdAt: at(8, 0, -41), completedAt: at(18, 0, -40), pointsAwarded: 24 }),
      task({ id: 'b', done: true, createdAt: at(8, 0, -41), completedAt: at(19, 0, -40), pointsAwarded: 24 })
    ];
    const stats = settled({ totalPoints: 48 + 20, days: { [old]: { done: 2, points: 48 } }, challenges }, tasks);
    const born = C.refresh(stats, tasks, NOW).stats;
    assert(Boolean(born.challenges[old]), 'resta');
    const reopened = setDone({ tasks, stats: born }, 'b', false, NOW);
    assertEqual(reopened.stats.challenges[old].items.map(item => Boolean(item.done)), [false, false, true], '1 su 2: quante torna da fare');
    assertEqual(reopened.stats.totalPoints, 24 + 10, '−24 di «b» e −10 della sfida, anche dopo 40 giorni');
    const withoutA = reopened.tasks.filter(item => item.id !== 'a'); // «a» eliminata: il suo completamento resta nella storia
    const tomorrow = C.refresh(reopened.stats, withoutA, NOW + utils.DAY_MS).stats;
    assertEqual(tomorrow.challenges[old], reopened.stats.challenges[old], 'resta, com\'era');
    assertEqual(tomorrow.totalPoints, 24 + 10, 'e i punti non cambiano');
  });

  test('refresh: i giorni restano tutti, anche oltre un anno, e si possono ancora disfare', () => {
    const challenges = {};
    const days = {};
    const tasks = [];
    for (let i = 1; i <= 430; i++) {
      challenges[day(-i)] = { at: at(8, 0, -i), items: [{ kind: 'count', target: 2, done: at(19, 0, -i) }, { kind: 'focus', target: 10 }, { kind: 'any', target: 1, done: at(18, 0, -i) }] };
      days[day(-i)] = { done: 2, points: 48 };
      tasks.push(task({ id: 'a' + i, done: true, createdAt: at(8, 0, -i), completedAt: at(18, 0, -i), pointsAwarded: 24 }));
      tasks.push(task({ id: 'b' + i, done: true, createdAt: at(8, 0, -i), completedAt: at(19, 0, -i), pointsAwarded: 24 }));
    }
    const stats = settled({ totalPoints: 430 * (48 + 20), days, challenges }, tasks);
    const born = C.refresh(stats, tasks, NOW).stats;
    assertEqual(Object.keys(born.challenges).length, 431, 'oggi e i 430 giorni prima');
    const reopened = setDone({ tasks, stats: born }, 'b430', false, NOW);
    assertEqual(reopened.stats.challenges[day(-430)].items.map(item => Boolean(item.done)), [false, false, true], 'la sfida di 430 giorni fa torna da fare');
    assertEqual(reopened.stats.totalPoints, born.totalPoints - 24 - 10, '−24 dell\'attività e −10 della sfida');
  });

  test('refresh: un giorno di 40 giorni fa con fatto solo il focus resta fatto: i minuti di un giorno passato non si tolgono più', () => {
    const old = day(-40);
    const challenges = { [old]: { at: at(8, 0, -40), items: [{ kind: 'count', target: 5 }, { kind: 'focus', target: 10, done: at(10, 0, -40) }, { kind: 'before', target: 12 }] } };
    const tasks = [task({ id: 'a', done: true, createdAt: at(8, 0, -41), completedAt: at(18, 0, -40), pointsAwarded: 24 })];
    const stats = settled({ totalPoints: 24 + 10, days: { [old]: { done: 1, points: 24 } }, focus: { [old]: 30 }, challenges }, tasks);
    const next = C.refresh(stats, tasks, NOW).stats;
    assertEqual(next.challenges[old], challenges[old], 'resta com\'era');
    assertEqual(next.totalPoints, 24 + 10, 'i 10 punti del focus restano');
  });

  test('refresh: con gli stessi dati, lo stesso giorno, il conto non si rifà', () => {
    const tasks = [task({ id: 'a', done: true, completedAt: at(9, 0), pointsAwarded: 24 })];
    const first = C.refresh(statsWith({ 0: 1 }), tasks, NOW);
    assert(first.stats.challenges[TODAY].items[2].done === NOW, '«entro le 12» fatta da «a»');
    const again = C.refresh(first.stats, tasks, NOW + 60e3);
    assert(again.stats === first.stats, 'stesso oggetto, niente di nuovo');
    assertEqual([again.gained, again.points], [[], 0]);
    const reopened = setDone({ tasks, stats: first.stats }, 'a', false, NOW + 120e3);
    assertEqual([reopened.challenges.points, reopened.stats.challenges[TODAY].items[2].done], [-10, undefined], 'con attività nuove si rifà');
  });

  test('refresh: un giorno passato non guadagna sfide, anche con minuti di focus arrivati dopo', () => {
    const yesterday = { at: at(8, 0, -1), items: [{ kind: 'count', target: 2 }, { kind: 'focus', target: 25 }, { kind: 'any', target: 1 }] };
    const stats = statsWith({ '-1': 3 }, { focus: { [day(-1)]: 40 }, challenges: { [day(-1)]: yesterday } });
    const next = C.refresh(stats, [], NOW).stats;
    assertEqual(next.challenges[day(-1)], yesterday, 'ieri resta com\'era');
    assertEqual(next.totalPoints, stats.totalPoints);
  });

  /* ---------- Quante attività ---------- */

  test('count: completando si arriva a N, la sfida è fatta (+10); «Annulla» la toglie con i suoi punti', () => {
    const tasks = [task({ id: 'a' }), task({ id: 'b', duration: 15, energy: 'low' })];
    const start = C.refresh(statsWith({ '-1': 2 }), tasks, NOW).stats;
    assertEqual(kinds(start.challenges[TODAY]), ['count:2', 'focus:10', 'before:12'], 'attività nuove: la terza è «entro le 12»');
    const one = setDone({ tasks, stats: start }, 'a', true, at(9, 40));
    assertEqual([one.challenges.gained.map(item => item.kind), one.stats.totalPoints - start.totalPoints], [['before'], 24 + 10], 'una su due: solo «entro le 12»');
    const two = setDone(one, 'b', true, at(10, 40));
    assertEqual([two.challenges.gained.map(item => item.kind), two.challenges.points, two.stats.totalPoints - one.stats.totalPoints], [['count'], 10, 13 + 10]);
    assertEqual(two.stats.challenges[TODAY].items[0].done, at(10, 40), 'segna quando');
    assertEqual(C.gainedText(two.challenges), '🎯 Sfida fatta');
    const undo = setDone(two, 'b', false, at(10, 41));
    assertEqual([undo.challenges.points, undo.stats.challenges[TODAY].items[0].done, undo.stats.totalPoints], [-10, undefined, one.stats.totalPoints],
      'la sfida di quante torna da fare; «entro le 12» resta, grazie ad «a»');
  });

  test('count: togliere la spunta a un completamento di ieri disfa anche la sfida di ieri', () => {
    const tasks = [task({ id: 'a', done: true, completedAt: at(18, 0, -1), pointsAwarded: 24 }), task({ id: 'b', done: true, completedAt: at(19, 0, -1), pointsAwarded: 24 })];
    const yesterday = { at: at(8, 0, -1), items: [{ kind: 'count', target: 2, done: at(19, 0, -1) }, { kind: 'focus', target: 10 }, { kind: 'any', target: 1, done: at(18, 0, -1) }] };
    const stats = settled({ totalPoints: 48 + 20, days: { [day(-1)]: { done: 2, points: 48 } }, challenges: { [day(-1)]: yesterday } }, tasks);
    const next = setDone({ tasks, stats }, 'b', false, NOW);
    assertEqual(next.stats.challenges[day(-1)].items.map(item => Boolean(item.done)), [false, false, true]);
    assertEqual(next.stats.totalPoints, 24 + 10, '−24 del completamento e −10 della sfida');
    const again = setDone(next, 'b', true, at(9, 45));
    assertEqual(again.stats.challenges[day(-1)].items[0].done, undefined, 'rifatta oggi: ieri non torna');
  });

  /* ---------- Tutte e tre ---------- */

  test('tutte e tre: +50 punti al giorno e il testo dell\'avviso; disfarne una toglie anche i 20 in più', () => {
    const old = task({ id: 'vecchia', createdAt: at(8, 0, -6) });
    const tasks = [old, task({ id: 'b' })];
    const start = C.refresh(statsWith({}, { focus: { [day(-2)]: 30 } }), tasks, NOW).stats;
    assertEqual(kinds(start.challenges[TODAY]), ['count:2', 'focus:25', 'oldest:1']);
    const withFocus = C.refresh(F.addMinutes(start, TODAY, 25).stats, tasks, at(9, 55));
    assertEqual([withFocus.gained.map(item => item.kind), C.gainedText(withFocus), withFocus.points], [['focus'], '🎯 Sfida fatta', 10]);
    const one = setDone({ tasks, stats: withFocus.stats }, 'b', true, at(10, 0));
    const all = setDone(one, 'vecchia', true, at(10, 5));
    assertEqual([all.challenges.gained.map(item => item.kind), all.challenges.all, C.gainedText(all.challenges), all.challenges.points], [['count', 'oldest'], true, '🏆 Tutte e tre le sfide!', 40]);
    assertEqual(P.challengePoints(all.stats.challenges[TODAY]), 50);
    assertEqual(all.stats.totalPoints, 24 + 24 + 50);
    const undo = setDone(all, 'vecchia', false, at(10, 6));
    assertEqual([undo.challenges.points, undo.stats.totalPoints], [-40, 24 + 10], 'via la più vecchia, quante (1 su 2) e i 20 in più');
  });

  /* ---------- La più vecchia ---------- */

  test('oldest: eliminare dopo averla chiusa non la disfa; eliminata prima, non si può più fare', () => {
    const tasks = [task({ id: 'vecchia', createdAt: at(8, 0, -6) })];
    const start = C.refresh(statsWith({}), tasks, NOW).stats;
    const closed = setDone({ tasks, stats: start }, 'vecchia', true, at(10, 0));
    assertEqual(closed.stats.challenges[TODAY].items[2].done, at(10, 0));
    const deleted = C.refresh(closed.stats, [], at(10, 30));
    assert(deleted.stats === closed.stats, 'eliminata dopo: resta fatta, punti compresi');
    const gone = C.refresh(start, [], at(10, 30));
    assert(gone.stats === start, 'eliminata prima: resta da fare');
    const view = C.forToday(start, [], at(10, 30));
    assertEqual([view.rows[2].title, view.rows[2].note, view.rows[2].done], ["Chiudi l'attività più vecchia", "Non c'è più", false]);
  });

  /* ---------- Entro le H ---------- */

  test('before: vale un completamento prima delle H:00; ricorda quale, e un altro prende il suo posto', () => {
    const tasks = [task({ id: 'a' }), task({ id: 'b' }), task({ id: 'c' })];
    const start = C.refresh(statsWith({}), tasks, at(11, 0)).stats;
    assertEqual(kinds(start.challenges[TODAY])[2], 'before:18');
    let s = setDone({ tasks, stats: start }, 'a', true, at(14, 0));
    s = setDone(s, 'b', true, at(15, 0));
    const item = () => s.stats.challenges[TODAY].items[2];
    assertEqual([item().done, item().by], [at(14, 0), 'a']);
    s = setDone(s, 'a', false, at(15, 30));
    assertEqual([item().done, item().by], [at(14, 0), 'b'], '«b» la tiene fatta, con l\'istante di prima');
    s = setDone(s, 'b', false, at(15, 31));
    assertEqual(item().done, undefined, 'nessuna prima delle 18: torna da fare');
    s = setDone(s, 'c', true, at(18, 0));
    assertEqual(item().done, undefined, 'alle 18:00 è tardi');
  });

  test('before: eliminare l\'attività che l\'ha fatta non la disfa', () => {
    const tasks = [task({ id: 'a' })];
    const start = C.refresh(statsWith({}), tasks, at(11, 0)).stats;
    const done = setDone({ tasks, stats: start }, 'a', true, at(12, 0));
    const deleted = C.refresh(done.stats, [], at(12, 5));
    assert(deleted.stats === done.stats);
  });

  /* ---------- Focus ---------- */

  test('focus: fatta quando i minuti arrivano all\'obiettivo; «Annulla» sui minuti la disfa', () => {
    const start = C.refresh(statsWith({}), [], NOW).stats;
    const added = F.addMinutes(start, TODAY, 10);
    const ten = C.refresh(added.stats, [], at(9, 50));
    assertEqual([ten.gained.map(item => item.kind), ten.stats.challenges[TODAY].items[1].done], [['focus'], at(9, 50)]);
    const undo = C.refresh(F.removeMinutes(ten.stats, added.entry.id), [], at(9, 51));
    assertEqual([undo.points, undo.stats.challenges[TODAY].items[1].done, undo.stats.totalPoints], [-10, undefined, start.totalPoints]);
  });

  /* ---------- Card e avvisi ---------- */

  test('forToday: i testi della card, con l\'anello e lo stato', () => {
    const old = task({ id: 'v', title: 'Leggere 20 pagine', createdAt: at(8, 0, -6) });
    const stats = statsWith({ 0: 2, '-1': 3 }, { focus: { [TODAY]: 10, [day(-1)]: 5 } });
    const entry = { at: NOW, items: [{ kind: 'count', target: 3 }, { kind: 'focus', target: 25, done: at(10, 40) }, { kind: 'oldest', target: 1, taskId: 'v' }] };
    const view = C.forToday({ ...stats, challenges: { [TODAY]: entry } }, [old], at(11, 0));
    assertEqual(view.rows.map(row => [row.title, row.note, Math.round(row.progress * 100), row.done]), [
      ['Completa 3 attività', '2 su 3', 67, false],
      ['Fai 25 minuti di focus', 'Fatto alle 10:40', 100, true],
      ['Chiudi «Leggere 20 pagine»', 'Aspetta da 6 giorni', 0, false]
    ]);
    assertEqual([view.done, view.total, view.points, view.all], [1, 3, 10, false]);
    const noteOf = fields => C.forToday({ ...stats, challenges: { [TODAY]: entry } }, [{ ...old, ...fields }], at(11, 0)).rows[2].note;
    assertEqual([noteOf({ date: day(-4) }), noteOf({ date: day(-1) }), noteOf({ date: TODAY }), noteOf({ date: day(1) })],
      ['In ritardo da 4 giorni', 'In ritardo da ieri', 'È per oggi', 'È per domani'], 'dal suo giorno; spostata, il giorno nuovo');
    const focusView = C.forToday({ ...stats, challenges: { [TODAY]: { ...entry, items: [entry.items[0], { kind: 'focus', target: 25 }, entry.items[2]] } } }, [old], at(11, 0));
    assertEqual(focusView.rows[1].note, '10 su 25 min');
    assertEqual(C.forToday(stats, [], NOW), null, 'oggi non ci sono ancora');
  });

  test('forToday: entro le H e una qualsiasi, prima e dopo l\'ora, senza rimproveri', () => {
    const entry = { at: NOW, items: [{ kind: 'count', target: 2 }, { kind: 'focus', target: 10 }, { kind: 'before', target: 18 }] };
    const stats = { ...statsWith({}), challenges: { [TODAY]: entry } };
    assertEqual([C.forToday(stats, [], at(17, 59)).rows[2].title, C.forToday(stats, [], at(17, 59)).rows[2].note], ["Completa un'attività entro le 18", 'Hai tempo fino alle 18']);
    assertEqual(C.forToday(stats, [], at(18, 0)).rows[2].note, 'Entro le 18');
    const any = { ...stats, challenges: { [TODAY]: { ...entry, items: [entry.items[0], entry.items[1], { kind: 'any', target: 1 }] } } };
    assertEqual([C.forToday(any, [], NOW).rows[2].title, C.forToday(any, [], NOW).rows[2].note], ["Completa un'attività", 'Una qualsiasi, entro stasera']);
  });

  test('gainedText: niente da dire senza sfide nuove', () => {
    assertEqual([C.gainedText(null), C.gainedText({ gained: [], all: false })], ['', '']);
  });

  /* ---------- Dati letti ---------- */

  test('sanitize: tiene solo giorni e sfide valide, nell\'ordine giusto; toglie done e by non validi', () => {
    const good = { at: NOW, items: [{ kind: 'count', target: 3, done: NOW }, { kind: 'focus', target: 25 }, { kind: 'before', target: 18, done: NOW, by: 'a' }], nota: 'ok' };
    const raw = {
      [TODAY]: good,
      [day(-1)]: { ...good, items: [good.items[1], good.items[0], good.items[2]] },                 // ordine sbagliato
      [day(-2)]: { ...good, items: [{ kind: 'count', target: 7 }, good.items[1], good.items[2]] },   // N oltre 6
      [day(-3)]: { ...good, items: [good.items[0], { kind: 'focus', target: 15 }, good.items[2]] },  // minuti non previsti
      [day(-4)]: { ...good, items: [good.items[0], good.items[1], { kind: 'before', target: 13 }] }, // ora non prevista
      [day(-5)]: { ...good, items: [good.items[0], good.items[1], { kind: 'oldest', target: 1 }] },  // senza attività
      [day(-6)]: { ...good, items: good.items.slice(0, 2) },                                       // due sfide
      [day(-7)]: { ...good, at: 'ieri' },
      '2026-02-30': good,
      [day(-8)]: { at: NOW, items: [{ kind: 'count', target: 2, done: -5, taskId: 'x' }, { kind: 'focus', target: 10, by: 'a' }, { kind: 'oldest', target: 1, taskId: 'v', done: NOW }] }
    };
    const clean = C.sanitize(raw);
    assertEqual(Object.keys(clean).sort(), [day(-8), TODAY]);
    assertEqual(clean[TODAY], good, 'una sfida valida resta com\'è, campi sconosciuti compresi');
    assertEqual(clean[day(-8)].items, [{ kind: 'count', target: 2 }, { kind: 'focus', target: 10 }, { kind: 'oldest', target: 1, taskId: 'v', done: NOW }]);
    assertEqual([C.sanitize(null), C.sanitize([]), C.sanitize('rotto')], [{}, {}, {}]);
    const many = {};
    for (let i = 0; i < 405; i++) many[day(-i)] = good;
    const kept = Object.keys(C.sanitize(many)).sort();
    assertEqual([kept.length, kept[0]], [405, day(-404)], 'tutti i giorni validi restano (dati v9)');
  });

  test('sanitize: un istante che Date non sa rappresentare non vale, e i suoi punti escono dal totale', () => {
    const item = (kind, target, done) => (done === undefined ? { kind, target } : { kind, target, done });
    const entry = { at: NOW, items: [item('count', 2, 1e100), item('focus', 10, 8.64e15), item('any', 1)] };
    const clean = C.sanitize({ [TODAY]: entry, [day(-2)]: { ...entry, at: 1e100 } });
    assertEqual(Object.keys(clean), [TODAY], 'un giorno con `at` fuori misura si scarta');
    assertEqual(clean[TODAY].items, [item('count', 2), item('focus', 10, 8.64e15), item('any', 1)], 'il limite di Date vale ancora');
    const stats = storage.sanitizeStats({ ...statsWith({ 0: 2 }), totalPoints: 20 + 20, challenges: { [TODAY]: entry } });
    assertEqual(stats.totalPoints, 20 + 10, 'la sfida tolta lascia anche il totale');
    assertEqual(C.describe(stats.challenges[TODAY].items[1], TODAY, stats, [], NOW).note.includes('NaN'), false);
  });

  test('sanitizeStats: le sfide passano dalla pulizia, e il totale mancante conta anche i loro punti', () => {
    const entry = { at: NOW, items: [{ kind: 'count', target: 2, done: NOW }, { kind: 'focus', target: 10, done: NOW }, { kind: 'any', target: 1, done: NOW }] };
    const stats = storage.sanitizeStats({ ...statsWith({ 0: 2 }), totalPoints: 'rotto', challenges: { [TODAY]: entry, rotto: 1 } });
    assertEqual([stats.challenges, stats.totalPoints], [{ [TODAY]: entry }, 20 + 50]);
  });

  test('sanitizeStats: i punti di una sfida tolta dalla pulizia escono anche dal totale, così non si contano due volte', () => {
    // Oggi tutte e tre fatte, ma una con un `done` rovinato: 50 punti scritti dall'app, 20 dopo la pulizia.
    const today = { at: NOW, items: [{ kind: 'count', target: 2, done: NOW }, { kind: 'focus', target: 10, done: NOW }, { kind: 'any', target: 1, done: 'rotto' }] };
    // Un giorno passato con una sfida fatta, ma con `at` rovinato: si scarta, e i suoi 10 punti con lui.
    const past = { at: 'ieri', items: [{ kind: 'count', target: 2, done: NOW }, { kind: 'focus', target: 10 }, { kind: 'any', target: 1 }] };
    const raw = { ...statsWith({ 0: 2 }), challenges: { [TODAY]: today, [day(-3)]: past } };
    raw.totalPoints = 20 + 50 + 10;
    const stats = storage.sanitizeStats(raw);
    assertEqual(stats.totalPoints, 20 + P.challengeTotal(stats.challenges), 'il totale torna con i giorni e le sfide rimaste');
    assertEqual(stats.totalPoints, 40);
    // Poi Aura rivaluta le sfide di oggi: quella tolta torna fatta se è ancora vera, con i suoi punti una volta sola.
    const after = C.refresh(stats, [], NOW).stats;
    assertEqual(after.totalPoints, 20 + P.challengeTotal(after.challenges), 'dopo refresh() il totale torna ancora');
    // Un totale già più basso dei punti tolti non va sotto zero; un registro senza sfide rovinate non cambia.
    assertEqual(storage.sanitizeStats({ ...raw, totalPoints: 5 }).totalPoints, 0);
    const clean = { ...statsWith({ 0: 2 }), challenges: { [TODAY]: { ...today, items: today.items.slice(0, 2).concat({ kind: 'any', target: 1 }) } } };
    clean.totalPoints = 40;
    assertEqual(storage.sanitizeStats(clean).totalPoints, 40);
  });

  test('migrazione: i dati della v7 arrivano all\'ultima versione con le sfide vuote; il resto è intatto', () => {
    const stats = { totalPoints: 24, bestStreak: 1, milestones: [], days: { [day(-1)]: { done: 1, points: 24 } }, focus: {}, spent: [], shop: [] };
    const state = storage.parse(JSON.stringify({ version: 7, tasks: [], rewards: [], stats, look: { aurora: 'aurora', confetti: 'classic', sound: 'none', at: 0 } }));
    assertEqual([state.version, storage.SCHEMA_VERSION], [9, 9]);
    assertEqual(state.stats, {
      ...stats, challenges: {},
      done: {}, focusLog: [], legacy: { days: { [day(-1)]: { done: 1, points: 24 } }, focus: {}, points: 0 }
    }, 'più gli eventi (v9): il completamento di un\'attività che non c\'è più sta nei dati di prima');
    const born = C.refresh(state.stats, state.tasks, NOW).stats;
    assertEqual(Object.keys(born.challenges), [TODAY], 'quelle di oggi nascono alla prima apertura');
  });

  test('backup: esporta e importa le sfide, pulite come il resto', () => {
    const entry = { at: NOW, items: [{ kind: 'count', target: 2, done: NOW }, { kind: 'focus', target: 10 }, { kind: 'oldest', target: 1, taskId: 'v' }] };
    const state = {
      version: storage.SCHEMA_VERSION,
      tasks: [],
      lists: [],
      items: [],
      rewards: [],
      stats: { ...statsWith({ 0: 2 }), totalPoints: 30, challenges: { [TODAY]: entry } },
      look: { aurora: 'aurora', confetti: 'classic', sound: 'none', at: 0 }
    };
    const file = storage.backupFile(state, NOW);
    assertEqual(JSON.parse(file.text).data.stats.challenges, { [TODAY]: entry });
    const back = storage.readBackup(file.text);
    assertEqual([back.error, back.state], [null, state], 'andata e ritorno identici');
    const dirty = { ...state, stats: { ...state.stats, challenges: { [TODAY]: entry, [day(-1)]: { at: NOW, items: [] } } } };
    const cleaned = storage.readBackup(JSON.stringify({ format: storage.BACKUP_FORMAT, exportedAt: NOW, data: dirty })).state;
    assertEqual(cleaned.stats.challenges, { [TODAY]: entry });
    assertEqual(R.balance(cleaned.stats), 30, 'i punti delle sfide sono nel saldo da spendere');
  });

  test('rebuildStats: conserva le sfide e conta i loro punti nel totale', () => {
    const entry = { at: NOW, items: [{ kind: 'count', target: 2, done: NOW }, { kind: 'focus', target: 10 }, { kind: 'any', target: 1, done: NOW }] };
    const tasks = [task({ id: 'a', done: true, completedAt: at(9, 0), pointsAwarded: 24 })];
    const rebuilt = P.rebuildStats(tasks, { challenges: { [TODAY]: entry } });
    assertEqual([rebuilt.challenges, rebuilt.totalPoints], [{ [TODAY]: entry }, 24 + 20]);
    assertEqual(P.rebuildStats(tasks).challenges, {}, 'senza registro di prima, nessuna sfida');
  });

  test('priceHint: i punti degli ultimi 7 giorni contano anche le sfide', () => {
    const entry = { at: NOW, items: [{ kind: 'count', target: 2, done: NOW }, { kind: 'focus', target: 10 }, { kind: 'any', target: 1 }] };
    assertEqual(R.priceHint({ ...statsWith({ '-1': 2 }), challenges: { [TODAY]: entry } }, TODAY), 'Negli ultimi 7 giorni hai guadagnato 30 punti.');
  });
})();
