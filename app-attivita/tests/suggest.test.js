/* Test di «Cosa faccio adesso?» (js/suggest.js). Il caso è spento (random: () => 0.5) tranne dove serve. */
(function () {
  'use strict';

  const { test, assert, assertEqual } = window.AuraTest;
  const { suggest: S } = window.Aura;

  const TODAY = '2026-11-10';
  const day = (d, h) => new Date(2026, 10, d, h || 9).getTime();
  const calm = () => 0.5;

  function make(overrides) {
    return {
      id: 'id-' + Math.random().toString(36).slice(2, 8), title: 'Prova', duration: 30, energy: 'medium', date: null, time: null,
      done: false, createdAt: day(10), completedAt: null, pointsAwarded: null,
      ...overrides
    };
  }
  const at = (h, m) => new Date(2026, 10, 10, h, m || 0).getTime(); // un istante di TODAY
  const MORNING = at(9);
  const run = (tasks, options) => S.suggest(tasks, { today: TODAY, now: MORNING, random: calm, ...options });
  const ids = result => (result.best ? [result.best.task.id] : []).concat(result.alternatives.map(item => item.task.id));

  test('suggest: candidate solo da fare adesso, che stanno nel tempo e nell\'energia', () => {
    const list = [
      make({ id: 'ok' }),
      make({ id: 'fatta', done: true, completedAt: 1 }),
      make({ id: 'lunga', duration: 45 }),
      make({ id: 'impegnativa', energy: 'high' }),
      make({ id: 'domani', date: '2026-11-11' }),
      make({ id: 'leggera', energy: 'low', duration: 10 })
    ];
    assertEqual(ids(run(list, { minutes: 30, energy: 'medium' })).sort(), ['leggera', 'ok']);
    assertEqual(ids(run(list, { minutes: 30, energy: 'low' })), ['leggera'], 'con poca energia solo le attività leggere');
    const open = run(list, { minutes: null, energy: 'high' });
    assertEqual([open.alternatives.length, ids(open).includes('domani'), ids(open).includes('fatta')], [2, false, false], '«120+» ed energia alta');
  });

  test('suggest: in ritardo prima di oggi, oggi prima di senza data', () => {
    const list = [make({ id: 'senza' }), make({ id: 'oggi', date: TODAY }), make({ id: 'ritardo', date: '2026-11-09' })];
    assertEqual(ids(run(list, { minutes: 30, energy: 'medium' })), ['ritardo', 'oggi', 'senza']);
  });

  test('suggest.score: i pesi della specifica', () => {
    const opts = { minutes: 30, energy: 'medium', today: TODAY, random: calm };
    const base = make({ duration: 15, energy: 'low', createdAt: day(10) }); // tempo: 20 × 15 / 30 = 10; energia diversa; nuova
    assertEqual(S.score({ ...base, date: null }, opts), 10 + 10, 'senza data');
    assertEqual(S.score({ ...base, date: TODAY }, opts), 30 + 10, 'oggi');
    assertEqual(S.score({ ...base, date: TODAY, time: '08:00' }, { ...opts, now: MORNING }), 130 + 10, 'oggi, con l\'ora già passata');
    assertEqual(S.score({ ...base, date: '2026-11-08' }, opts), 50 + 10 + 10, 'in ritardo da 2 giorni');
    assertEqual(S.score({ ...base, date: '2026-10-20' }, opts), 50 + 30 + 10, 'ritardo: al massimo +30');
    assertEqual(S.score({ ...base, energy: 'medium' }, opts), 10 + 10 + 10, 'stessa energia: +10');
    assertEqual(S.score({ ...base, createdAt: day(1) }, opts), 10 + 10 + 4, 'creata 9 giorni fa: +4');
    assertEqual(S.score({ ...base, createdAt: new Date(2026, 8, 1).getTime() }, opts), 10 + 10 + 10, 'anzianità: al massimo +10');
    assertEqual(S.score(base, { ...opts, random: () => 0 }), 20 - 5, 'caso: fino a -5…');
    assertEqual(S.score(base, { ...opts, random: () => 1 }), 20 + 5, '…e fino a +5');
    assertEqual(S.score({ ...base, duration: 200 }, { ...opts, minutes: null }), 10 + 20, '«120+» conta come 120 minuti');
  });

  test('suggest: a parità di urgenza vince quella che usa meglio il tempo', () => {
    const list = [make({ id: 'corta', duration: 10 }), make({ id: 'giusta', duration: 30 })];
    assertEqual(ids(run(list, { minutes: 30, energy: 'medium' }))[0], 'giusta');
  });

  test('suggest: «Un\'altra proposta» salta quelle già proposte', () => {
    const list = [make({ id: 'a', date: '2026-11-08' }), make({ id: 'b', date: TODAY }), make({ id: 'c' })];
    assertEqual(run(list, { exclude: ['a'] }).best.task.id, 'b');
    assertEqual(run(list, { exclude: ['a', 'b', 'c'] }).fallback, { kind: 'exhausted' });
  });

  test('suggest: il motivo in italiano', () => {
    const reason = (overrides, minutes) => run([make(overrides)], { minutes, energy: 'high' }).best.reason;
    assertEqual(reason({ date: '2026-11-08', duration: 20 }, 30), 'È in ritardo da 2 giorni e ci sta nei tuoi 30 minuti');
    assertEqual(reason({ date: '2026-11-09', duration: 15 }, 30), 'È in ritardo da ieri e ci sta nei tuoi 30 minuti');
    assertEqual(reason({ date: TODAY }, 90), 'È per oggi e ci sta nella tua ora e mezza');
    assertEqual(reason({ date: TODAY, duration: 60 }, 60), 'È per oggi e occupa giusto la tua ora');
    assertEqual(reason({ createdAt: day(1) }, null), 'Aspetta da 9 giorni e dura 30 minuti');
    assertEqual(reason({ duration: 75 }, null), 'Non ha una data e dura 1 h 15 min');
    assertEqual(reason({}, 60), 'Non ha una data e ci sta nella tua ora');
  });

  test('suggest: niente da proporre → con più tempo, una pausa, oppure niente da fare', () => {
    const lunga = make({ id: 'lunga', duration: 40 });
    const tanta = make({ id: 'tanta', duration: 100 });
    assertEqual(run([lunga, tanta], { minutes: 30 }).fallback, { kind: 'more-time', task: lunga, minutes: 45 });
    assertEqual(run([tanta], { minutes: 30 }).fallback.minutes, null, 'serve «120+»');
    const alta = make({ id: 'alta', energy: 'high', duration: 20 });
    const altaLunga = make({ id: 'alta-lunga', energy: 'high', duration: 60 });
    assertEqual(run([altaLunga, alta], { minutes: 30, energy: 'low' }).fallback, { kind: 'rest', task: alta }, 'poca energia: la più breve');
    assertEqual(run([make({ date: '2026-11-12' })], {}).fallback, { kind: 'rest', task: null }, 'niente da fare adesso');
    assertEqual([run([], {}).best, run([], {}).alternatives], [null, []]);
  });

  test('suggest: al massimo due alternative, in ordine di punteggio', () => {
    const list = ['a', 'b', 'c', 'd'].map((id, i) => make({ id, date: i === 0 ? TODAY : null, duration: 30 - i }));
    const result = run(list, {});
    assertEqual(ids(result), ['a', 'b', 'c']);
    assert(result.alternatives[0].score >= result.alternatives[1].score, 'ordinate');
  });

  test('suggest: un\'attività di oggi con l\'orario lontano non si propone', () => {
    const dentista = make({ id: 'dentista', date: TODAY, time: '16:30', duration: 60 });
    const palestra = make({ id: 'palestra', date: TODAY, time: '18:00', duration: 90, energy: 'high' });
    const libera = make({ id: 'libera', duration: 20 });
    assertEqual(ids(run([dentista, libera], { minutes: 60, energy: 'medium' })), ['libera'], 'di mattina, con 60 minuti: niente «Dentista» delle 16:30');
    assertEqual(ids(run([palestra, libera], { minutes: null, energy: 'high' })), ['libera'], 'con «120+» ed energia alta: niente «Palestra» delle 18:00');
    assertEqual(run([dentista], { minutes: 60, energy: 'medium' }).fallback, { kind: 'rest', task: null }, 'solo attività più tardi: una pausa');
  });

  test('suggest: con l\'orario si propone da 15 minuti prima, e dopo', () => {
    const dentista = make({ id: 'dentista', date: TODAY, time: '16:30', duration: 60 });
    const proposed = now => ids(run([dentista], { minutes: 60, now })).includes('dentista');
    assertEqual([at(16, 14), at(16, 15), at(16, 30), at(17, 45), at(23, 59)].map(proposed), [false, true, true, true, true]);
    assertEqual(S.SUGGEST.soonMinutes, 15);
    const ieri = make({ id: 'ieri', date: '2026-11-09', time: '23:00' });
    assertEqual(ids(run([ieri], { now: at(0, 5) })), ['ieri'], 'in ritardo: si propone a qualsiasi ora');
    const presto = make({ id: 'presto', date: TODAY, time: '00:10' });
    assertEqual(ids(run([presto], { now: at(0, 0) })), ['presto'], 'subito dopo mezzanotte, mancano 10 minuti');
  });

  test('suggest: un\'attività al suo momento viene prima di tutte, anche se dura di più o chiede più energia', () => {
    const riunione = make({ id: 'riunione', date: TODAY, time: '11:00', duration: 60, energy: 'high' });
    const list = [make({ id: 'ritardo', date: '2026-10-20' }), make({ id: 'passata', date: TODAY, time: '08:00' }), riunione, make({ id: 'oggi', date: TODAY })];
    const best = (now, options) => {
      const item = run(list, { minutes: 30, energy: 'medium', now, ...options }).best;
      return [item.task.id, item.reason];
    };
    assertEqual(best(at(10, 44)), ['passata', 'Era alle 08:00 e occupa giusto i tuoi 30 minuti'], '16 minuti prima: non ancora');
    assertEqual(best(at(10, 45)), ['riunione', 'Comincia tra 15 minuti e dura 1 h']);
    assertEqual(best(at(10, 59)), ['riunione', 'Comincia tra 1 minuto e dura 1 h']);
    assertEqual(best(at(11, 0)), ['riunione', 'Comincia adesso e dura 1 h']);
    assertEqual(best(at(11, 20)), ['riunione', 'È adesso, dalle 11:00 alle 12:00']);
    assertEqual(best(at(11, 59)), ['riunione', 'È adesso, dalle 11:00 alle 12:00']);
    assertEqual(best(at(12, 0)), ['passata', 'Era alle 08:00 e occupa giusto i tuoi 30 minuti'], 'finita: torna a guardare tempo ed energia');
    assertEqual(best(at(12, 0), { minutes: 60, energy: 'high' }), ['riunione', 'Era alle 11:00 e occupa giusto la tua ora']);
    // Chi ha appena scelto 30 minuti ed energia media vuole un'attività che ci sta: quella dopo le 11 può aspettare.
    assertEqual(best(at(10, 50), { strict: true }), ['passata', 'Era alle 08:00 e occupa giusto i tuoi 30 minuti']);
    assertEqual(best(at(10, 50), { strict: true, minutes: 60, energy: 'high' }), ['riunione', 'Comincia tra 10 minuti e dura 1 h'], 'se ci sta, resta la prima');
    assertEqual(run(list, { minutes: 30, now: at(10, 50), exclude: ['riunione'] }).best.task.id, 'passata', '«Un\'altra proposta» va avanti');
    const notte = make({ id: 'notte', date: TODAY, time: '23:30', duration: 60 });
    assertEqual(run([notte], { minutes: 30, now: at(23, 45) }).best.reason, 'È adesso, dalle 23:30 alle 00:30', 'oltre la mezzanotte');
  });

  test('suggest: due attività al loro momento, prima la più vicina alla sua ora', () => {
    const lavoro = make({ id: 'lavoro', date: TODAY, time: '10:00', duration: 90 });
    const riunione = make({ id: 'riunione', date: TODAY, time: '11:00', duration: 15 });
    const first = now => run([lavoro, riunione], { now }).best.task.id;
    assertEqual([at(10, 30), at(10, 50), at(11, 10), at(11, 20)].map(first), ['lavoro', 'riunione', 'riunione', 'lavoro']);
  });

  test('suggest: un\'attività lunga è al suo momento per le prime 2 ore, poi torna a guardare il tempo che hai', () => {
    const lavoro = make({ id: 'lavoro', date: TODAY, time: '09:00', duration: 480 });
    const email = make({ id: 'email', duration: 20 });
    const first = (now, minutes) => ids(run([lavoro, email], { now, minutes }))[0];
    assertEqual([at(8, 45), at(10, 59), at(11, 0), at(16, 0)].map(now => first(now, 30)), ['lavoro', 'lavoro', 'email', 'email']);
    const item = run([lavoro, email], { now: at(14, 0), minutes: null }).best;
    assertEqual([item.task.id, item.reason], ['lavoro', 'È adesso, dalle 09:00 alle 17:00'], 'con tanto tempo resta la prima');
  });

  test('suggest: l\'ora passata di oggi viene prima dei ritardi e delle altre, se sta nel tempo', () => {
    const list = [
      make({ id: 'pastiglia', date: TODAY, time: '08:00', duration: 5, energy: 'low' }),
      make({ id: 'ritardo', date: '2026-10-20', createdAt: new Date(2026, 8, 1).getTime() }),
      make({ id: 'oggi', date: TODAY })
    ];
    assertEqual(ids(run(list, { now: at(9, 40) })), ['pastiglia', 'ritardo', 'oggi']);
    assertEqual(run(list, { now: at(9, 40) }).best.reason, 'Era alle 08:00 e ci sta nei tuoi 30 minuti');
    list[0].duration = 60;
    assertEqual(ids(run(list, { now: at(9, 40) })), ['ritardo', 'oggi'], 'un\'ora di palestra persa non sta in 30 minuti');
  });

  test('suggest: prima della prossima attività con un orario, quelle che finiscono in tempo', () => {
    const list = [
      make({ id: 'riunione', date: TODAY, time: '11:00', duration: 60 }),
      make({ id: 'lunga', date: '2026-11-08', duration: 60 }),
      make({ id: 'corta', duration: 20 })
    ];
    const at1020 = options => run(list, { minutes: 60, now: at(10, 20), ...options });
    assertEqual(ids(at1020()), ['corta', 'lunga'], 'un\'ora di lavoro scavalcherebbe la riunione, tra 40 minuti');
    assertEqual(at1020().best.reason, 'Non ha una data e ci sta prima delle 11:00');
    assertEqual(at1020().alternatives[0].reason, 'È in ritardo da 2 giorni e occupa giusto la tua ora', 'resta tra le alternative');
    assertEqual(ids(at1020({ minutes: 30 })), ['corta'], '30 minuti finiscono prima delle 11: la riunione non cambia niente');
    assertEqual(at1020({ minutes: 30 }).best.reason, 'Non ha una data e ci sta nei tuoi 30 minuti');
    assertEqual(ids(at1020({ minutes: null })), ['corta', 'lunga'], 'anche con «120+»');
    // Con «120+» e la riunione lontana il motivo dice quanto dura, ma tre ore di lavoro non la scavalcano lo stesso.
    const studio = [list[0], make({ id: 'studio', date: '2026-11-08', duration: 180 }), list[2]];
    const early = run(studio, { minutes: null, now: at(8, 30) });
    assertEqual([ids(early), early.best.reason], [['corta', 'studio'], 'Non ha una data e dura 20 minuti']);
    assertEqual(S.score(list[2], { minutes: 60, energy: 'low', today: TODAY, now: at(10, 20), limit: S.limitFor(list, { minutes: 60, today: TODAY, now: at(10, 20) }), random: calm }),
      10 + 20 * 20 / 40, 'il tempo che si usa è quello che c\'è davvero: 40 minuti');
  });

  test('suggest.stillGood: la proposta di prima vale finché non arriva il momento di un\'altra con l\'ora', () => {
    const list = [
      make({ id: 'libro' }), make({ id: 'riunione', date: TODAY, time: '11:00', duration: 60 }), make({ id: 'pastiglia', date: TODAY, time: '08:00', duration: 5 }),
      make({ id: 'lunga', duration: 90 })
    ];
    const good = (id, now) => {
      const task = S.stillGood(list, id, { minutes: 30, energy: 'medium', today: TODAY, now });
      return task && task.id;
    };
    assertEqual([at(9, 0), at(10, 44), at(10, 45), at(11, 59), at(12, 0)].map(now => good('libro', now)), ['libro', 'libro', null, null, 'libro']);
    assertEqual([good('riunione', at(10, 50)), good('riunione', at(9, 0)), good('riunione', at(12, 0))], ['riunione', null, null], 'lei sì, ma solo al suo momento');
    assertEqual([good('lunga', at(9, 0)), good('sparita', at(9, 0))], [null, null]);
  });

  test('suggest.aheadText: la prossima attività con un orario, se comincia entro 2 ore', () => {
    const list = [
      make({ title: 'Riunione', date: TODAY, time: '11:00' }), make({ title: 'Pranzo', date: TODAY, time: '13:00' }),
      make({ title: 'Fatta', date: TODAY, time: '10:30', done: true, completedAt: 1 }), make({ title: 'Domani', date: '2026-11-11', time: '10:00' })
    ];
    const text = now => S.aheadText(list, TODAY, now);
    assertEqual([at(8, 59), at(9, 0), at(10, 59)].map(text), [null, 'Alle 11:00 hai «Riunione»', 'Alle 11:00 hai «Riunione»']);
    assertEqual([at(11, 0), at(12, 59), at(13, 0)].map(text), ['Alle 13:00 hai «Pranzo»', 'Alle 13:00 hai «Pranzo»', null], 'cominciata: conta la prossima');
    assertEqual(S.aheadText([], TODAY, MORNING), null);
  });

  test('suggest.candidates: tutte le adatte, senza caso, con la regola dell\'orario', () => {
    const list = [
      make({ id: 'a', duration: 10 }), make({ id: 'b', duration: 20 }), make({ id: 'c', duration: 25 }), make({ id: 'd', duration: 30 }),
      make({ id: 'lunga', duration: 45 }), make({ id: 'alta', energy: 'high' }), make({ id: 'domani', date: '2026-11-11' }),
      make({ id: 'fatta', done: true, completedAt: 1 }), make({ id: 'pomeriggio', date: TODAY, time: '16:30' })
    ];
    const ids4 = opts => S.candidates(list, { today: TODAY, now: MORNING, ...opts }).map(task => task.id).sort();
    assertEqual(ids4({ minutes: 30, energy: 'medium' }), ['a', 'b', 'c', 'd'], 'quattro adatte: più delle prime tre di suggest()');
    assertEqual(ids4({ minutes: 40, energy: 'medium' }), ['a', 'b', 'c', 'd'], 'minuti detti (40), non solo le scelte');
    assertEqual(ids4({ minutes: null, energy: 'high' }), ['a', 'alta', 'b', 'c', 'd', 'lunga'], '«120+» ed energia alta');
    assertEqual(ids4({ minutes: 90, energy: 'medium', now: at(16, 20) }), ['a', 'b', 'c', 'd', 'lunga', 'pomeriggio'], 'con l\'orario solo da 15 minuti prima');
    assertEqual(ids4({ minutes: 10, energy: 'medium', now: at(16, 20) }), ['a', 'pomeriggio'], 'al suo momento c\'è anche se dura di più…');
    assertEqual(ids4({ minutes: 10, energy: 'medium', now: at(16, 20), strict: true }), ['a'], '…ma non se i 10 minuti sono stati appena scelti');
    // Stesso risultato a ogni chiamata, qualunque sia il caso: una proposta dell'IA è accettata o scartata sempre allo stesso modo.
    const again = Array.from({ length: 20 }, () => ids4({ minutes: 30, energy: 'medium' }).join());
    assert(again.every(value => value === 'a,b,c,d'), 'nessun caso');
    const shown = ids(run(list, { minutes: 30, energy: 'medium' }));
    assertEqual(shown.length, 3, 'suggest() ne mostra solo tre…');
    assert(['a', 'b', 'c', 'd'].some(id => !shown.includes(id)), '…quindi una candidata resta fuori');
  });

  test('suggest: «first» propone per prima l\'attività della striscia, se è adatta', () => {
    const list = [make({ id: 'ritardo', date: '2026-11-08' }), make({ id: 'oggi', date: TODAY }), make({ id: 'b' }), make({ id: 'c' })];
    const wild = () => Math.random(); // con il caso vero: la prima resta quella chiesta
    for (let i = 0; i < 20; i++) assertEqual(run(list, { first: 'c', random: wild }).best.task.id, 'c');
    const fixed = run(list, { first: 'c' });
    assertEqual([fixed.best.reason, fixed.alternatives.map(item => item.task.id)], ['Non ha una data e occupa giusto i tuoi 30 minuti', ['ritardo', 'oggi']],
      'motivo delle regole e alternative senza di lei');
    assertEqual(run(list, { first: 'sparita' }).best.task.id, 'ritardo', 'non c\'è più: si ricalcola');
    assertEqual(run(list, { first: 'c', exclude: ['c'] }).best.task.id, 'ritardo', 'esclusa con «Un\'altra proposta»');
    assertEqual(run([make({ id: 'lunga', duration: 60 })].concat(list), { first: 'lunga' }).best.task.id, 'ritardo', 'non sta nel tempo: si ricalcola');
  });

  test('suggest.countNow conta le attività da fare adesso', () => {
    const list = [make({}), make({ date: TODAY }), make({ date: '2026-11-11' }), make({ done: true, completedAt: 1 }), make({ date: TODAY, time: '16:30' })];
    assertEqual(S.countNow(list, TODAY, MORNING), 2);
    assertEqual(S.countNow(list, TODAY, at(16, 30)), 3, 'all\'ora giusta conta anche quella con l\'orario');
  });

  /* ---------- Con una lista scelta (P-013, passo 13.2) ---------- */

  const LAVORO = { id: 'lavoro', name: 'Lavoro', color: 'blue', createdAt: 1 };

  test('suggest.hasOnTime: da un quarto d\'ora prima a quando finisce, e non se è già fatta', () => {
    const meeting = make({ date: TODAY, time: '11:00', duration: 60 });
    const has = (now, task = meeting) => S.hasOnTime([make(), task], TODAY, now);
    assertEqual([has(at(10, 44)), has(at(10, 45)), has(at(11, 59)), has(at(12, 0))], [false, true, true, false]);
    assertEqual([has(at(11), { ...meeting, done: true }), has(at(11), { ...meeting, date: '2026-11-11' }), S.hasOnTime([], TODAY, at(11))], [false, false, false]);
  });

  test('suggest con una lista scelta: propone le sue attività, e di un\'altra solo quella al suo momento', () => {
    const list = [
      make({ id: 'ritardo', date: '2026-11-09' }), make({ id: 'mio', list: 'lavoro' }), make({ id: 'mio2', list: 'lavoro', duration: 10 }),
      make({ id: 'riunione', date: TODAY, time: '09:10', duration: 60, energy: 'high' })
    ];
    assertEqual(ids(run(list.slice(0, 3), { list: LAVORO })), ['mio', 'mio2'], 'quella in ritardo sta in un\'altra lista');
    assertEqual(ids(run(list, { list: LAVORO })), ['riunione', 'mio2', 'mio'], 'un impegno che comincia tra 10 minuti non aspetta, e poi quella che ci sta prima');
    assertEqual(ids(run(list.slice(0, 3))), ['ritardo', 'mio', 'mio2'], 'senza, come sempre');
    assertEqual(S.candidates(list, { today: TODAY, now: MORNING, list: LAVORO }).map(task => task.id), ['mio', 'mio2', 'riunione']);
  });

  test('suggest con una lista scelta: il tempo lo accorcia un impegno di qualunque lista', () => {
    const list = [make({ id: 'mio', list: 'lavoro', duration: 60 }), make({ id: 'corto', list: 'lavoro', duration: 15 }), make({ id: 'dentista', date: TODAY, time: '09:30' })];
    const result = run(list, { minutes: 60, list: LAVORO });
    assertEqual([ids(result), result.best.reason], [['corto', 'mio'], 'Non ha una data e ci sta prima delle 09:30']);
    assertEqual(S.aheadText(list, TODAY, MORNING), 'Alle 09:30 hai «Prova»');
  });

  test('suggest con una lista scelta: senza proposte, il perché riguarda solo lei', () => {
    const others = [make({ id: 'altra', duration: 10 })];
    assertEqual(run(others, { list: LAVORO }), { best: null, alternatives: [], fallback: { kind: 'rest', task: null } }, 'in questa lista non c\'è niente');
    const long = run(others.concat(make({ id: 'lunga', list: 'lavoro', duration: 90 })), { minutes: 30, list: LAVORO });
    assertEqual([long.fallback.kind, long.fallback.task.id, long.fallback.minutes], ['more-time', 'lunga', 90]);
    assertEqual(run(others.concat(make({ id: 'vista', list: 'lavoro' })), { list: LAVORO, exclude: ['vista'] }).fallback, { kind: 'exhausted' });
  });

  test('suggest.stillGood con una lista scelta: la proposta dell\'IA vale solo se è sua', () => {
    const list = [make({ id: 'mia', list: 'lavoro' }), make({ id: 'altra' })];
    const good = (id, options) => { const task = S.stillGood(list, id, { minutes: 30, energy: 'medium', today: TODAY, now: MORNING, ...options }); return task ? task.id : null; };
    assertEqual([good('mia', { list: LAVORO }), good('altra', { list: LAVORO }), good('altra')], ['mia', null, 'altra']);
  });
})();
