/*
 * Test di «Pianificale» (js/planner.js, P-015 passo 15.2; specifica in docs/pianificale.md): quali attività, quanto sono pieni
 * i prossimi giorni, «Senza data», «Scegli tu», com'è venuta la settimana e le frasi.
 */
(function () {
  'use strict';

  const { test, assert, assertEqual } = window.AuraTest;
  const { utils, lists: LS, tasks: T, agenda: A, catchUp: C, planner: PL } = window.Aura;

  const TODAY = '2026-12-17'; // giovedì
  const DAY = 86400000;
  const at = (day, hour, minute = 0) => {
    const date = utils.parseISODate(day);
    date.setHours(hour, minute, 0, 0);
    return date.getTime();
  };
  const NOW = at(TODAY, 9); // alle 9 di oggi non è ancora passato niente
  const LAVORO = { id: 'l-lavoro', name: 'Lavoro', color: 'blue', createdAt: 1 };

  let made = 0;
  /** Un'attività intera, come la fa «Nuova attività», aggiunta `ago` giorni fa. */
  function make(title, { ago = 3, list = null, duration = 30, ...fields } = {}) {
    const { value, errors } = T.validateInput({ title, duration, energy: 'medium', date: null, time: null, ...fields });
    assertEqual(errors, {}, 'attività di prova valida: ' + title);
    return LS.withList(T.createTask(value, NOW - ago * DAY + made++), list || undefined);
  }

  const titles = list => list.map(task => task.title);
  const get = (tasks, title) => tasks.find(task => task.title === title);
  const datesOf = tasks => tasks.map(task => task.date);
  const plain = text => text.replace(/\u00a0/g, ' ');
  const on = (title, ahead, duration, fields = {}) => make(title, { date: utils.addDays(TODAY, ahead), duration, ...fields });
  const ids = tasks => PL.waiting(tasks).map(task => task.id);

  /* ---------- Quali attività ---------- */

  test('planner.waiting: quelle senza giorno ancora da fare, come in «Da pianificare»', () => {
    const tasks = [
      make('Seconda', { ago: 2 }), make('Oggi', { date: TODAY }), make('Prima', { ago: 5, list: LAVORO.id }), { ...make('Fatta'), done: true, completedAt: NOW }
    ];
    assertEqual(titles(PL.waiting(tasks, TODAY)), ['Prima', 'Seconda']);
    assertEqual(titles(PL.waiting(tasks, TODAY)), titles(A.unplanned(tasks)), 'lo stesso ordine dell\'Agenda');
    assertEqual(titles(PL.waiting(tasks, TODAY, LAVORO)), ['Prima'], 'con una lista scelta solo le sue');
  });

  /* ---------- I prossimi giorni ---------- */

  test('planner.dayChoices: sette giorni da oggi, con quanto è già pieno ognuno', () => {
    const tasks = [
      on('Riunione', 0, 90, { time: '15:00' }), on('Spesa', 0, 60), on('Corso', 2, 480), on('Trasloco', 3, 480), on('Pulizie', 3, 120), on('Bolletta', 4, 5), make('Senza data', { duration: 240 }),
      { ...on('Fatta', 1, 60), done: true, completedAt: NOW }, on('In ritardo', -1, 60)
    ];
    const choices = PL.dayChoices(tasks, TODAY);
    assertEqual(choices.map(day => day.label), ['Oggi', 'Domani', 'Sab 19', 'Dom 20', 'Lun 21', 'Mar 22', 'Mer 23']);
    assertEqual(choices.map(day => plain(day.text)), ['2 h 30 min', 'libero', '8 h', '10 h', '5 min', 'libero', 'libero'], 'conta solo quello che è ancora da fare quel giorno');
    assertEqual(choices.map(day => plain(day.spoken)).slice(0, 2), ['già 2 h 30 min', 'libero']);
    assertEqual(choices.map(day => day.share), [0.3125, 0, 1, 1, 5 / 480, 0, 0], 'piena a otto ore, e non di più');
    assertEqual(choices[0].text, '2\u00a0h 30\u00a0min', 'a capo, se serve, solo tra le ore e i minuti');
    assertEqual(PL.dayChoices([], '2026-12-29').map(day => day.label), ['Oggi', 'Domani', 'Gio 31', 'Ven 1 gen', 'Sab 2 gen', 'Dom 3 gen', 'Lun 4 gen'], 'a cavallo dell\'anno');
  });

  test('planner.loads: anche le attività che si ripetono, nei giorni in cui tornano', () => {
    const daily = { ...on('Camminata', 0, 45), repeat: { every: 'day' }, seriesId: 's1' };
    assertEqual(PL.loads([daily, on('Cena', 2, 60)], PL.nextDays(TODAY), TODAY), [45, 45, 105, 45, 45, 45, 45]);
    const mondays = { ...on('Palestra', 4, 60), repeat: { every: 'week', days: [1] }, seriesId: 's2' };
    assertEqual(PL.loads([mondays], PL.nextDays(TODAY), TODAY), [0, 0, 0, 0, 60, 0, 0], 'il lunedì una volta sola');
  });

  /* ---------- Le risposte ---------- */

  test('planner.keep: resta senza data, e tornare indietro non cambia niente', () => {
    const tasks = [make('Foto')];
    const result = PL.keep(tasks, tasks[0].id);
    assert(result.tasks === tasks, 'niente da salvare');
    assertEqual(result.step, { kind: 'keep', id: tasks[0].id, changes: [] });
    assertEqual(C.revert(tasks, result.step), { tasks, count: 0 });
    assertEqual(C.answered([result.step, { kind: 'done', changes: [] }]), 2, 'è una risposta come le altre');
  });

  test('planner.spread: ognuna nel giorno più libero, a parità nel primo, contando quelle appena messe', () => {
    const tasks = [
      on('Giornata piena', 0, 300), on('Dentista', 1, 60), on('Corso', 2, 120),
      make('A', { duration: 90 }), make('B'), make('C'), make('D'), make('E'), make('F', { duration: 60 })
    ];
    const { tasks: next, step } = PL.spread(tasks, ids(tasks), NOW);
    // Liberi domenica, lunedì, martedì e mercoledì; la quinta trova lunedì, martedì e mercoledì con 30 minuti
    assertEqual(['A', 'B', 'C', 'D', 'E', 'F'].map(title => get(next, title).date), ['2026-12-20', '2026-12-21', '2026-12-22', '2026-12-23', '2026-12-21', '2026-12-22']);
    assertEqual([step.kind, step.changes.length], ['all', 6]);
    assertEqual(titles(next.slice(0, 3)).concat(datesOf(next.slice(0, 3))), ['Giornata piena', 'Dentista', 'Corso', TODAY, '2026-12-18', '2026-12-19'], 'quelle che un giorno ce l\'hanno non si muovono');
    const back = C.revert(next, step);
    assertEqual([back.count, back.tasks], [6, tasks], '«Indietro» le toglie tutte insieme');
  });

  test('planner.spread: di oggi conta anche il tempo già passato, e dalle 18 oggi non c\'è', () => {
    const tasks = [make('Foto')];
    const day = now => PL.spread(tasks, ids(tasks), now).tasks[0].date;
    assertEqual([day(at(TODAY, 7)), day(NOW)], [TODAY, TODAY], 'la mattina presto oggi è libero come gli altri');
    assertEqual([day(at(TODAY, 9, 1)), day(at(TODAY, 17, 59))], ['2026-12-18', '2026-12-18']);
    const busy = tasks.concat([1, 2, 3, 4, 5, 6].map(ahead => on('Giorno ' + ahead, ahead, 240)));
    const busyDay = now => get(PL.spread(busy, ids(busy), now).tasks, 'Foto').date;
    assertEqual([busyDay(at(TODAY, 12)), busyDay(at(TODAY, 13)), busyDay(at(TODAY, 14))], [TODAY, TODAY, '2026-12-18'], 'fino alle 13 oggi è ancora il più libero');
    assertEqual([busyDay(at(TODAY, 18)), busyDay(at(TODAY, 23, 59))], ['2026-12-18', '2026-12-18'], 'la sera no, anche se è il più libero');
  });

  test('planner.spread: solo quelle ancora senza giorno', () => {
    const tasks = [make('Foto'), make('Libro'), make('Latte')];
    const all = ids(tasks);
    const changed = [{ ...tasks[0], date: '2026-12-30' }, { ...tasks[1], done: true, completedAt: NOW }];
    assertEqual(PL.spread(changed, all, NOW), { tasks: changed, step: null }, 'una spostata, una completata e una eliminata nel frattempo');
    assertEqual(PL.spread([], [], NOW).step, null);
  });

  test('planner.spread: 60 giornate a caso, ognuna nel più libero dei sette e tutto torna indietro', () => {
    let seed = 11;
    const random = max => { seed = (seed * 16807) % 2147483647; return seed % max; };
    const durations = [5, 15, 30, 45, 60, 120, 240];
    for (let round = 0; round < 60; round += 1) {
      const now = at(TODAY, random(24), random(60));
      const tasks = Array.from({ length: random(14) }, (_, i) => on('Fissa ' + i, random(9), durations[random(7)]))
        .concat(Array.from({ length: random(9) }, (_, i) => make('Libera ' + i, { duration: durations[random(7)] })));
      const waiting = ids(tasks);
      const { tasks: next, step } = PL.spread(tasks, waiting, now);
      assertEqual(PL.waiting(next), [], 'nessuna resta senza giorno');
      if (!waiting.length) {
        assert(next === tasks && !step);
        continue;
      }
      const evening = new Date(now).getHours() >= 18;
      const days = PL.nextDays(TODAY).slice(evening ? 1 : 0);
      assert(step.changes.every(({ after }) => days.includes(after.date)), 'tutte nei prossimi sette giorni, la sera da domani');
      // L'ultima è andata nel più libero, con tutte le altre già al loro posto
      const last = step.changes[step.changes.length - 1];
      const loads = PL.loads(next.map(task => (task.id === last.id ? last.before : task)), days, TODAY);
      if (!evening) loads[0] += Math.max(0, new Date(now).getHours() * 60 + new Date(now).getMinutes() - 9 * 60);
      assertEqual(loads[days.indexOf(last.after.date)], Math.min(...loads));
      assertEqual(C.revert(next, step).tasks, tasks);
    }
  });

  /* ---------- Alla fine ---------- */

  test('planner.week: i sette giorni, con le attività appena messe lì, e i giorni più avanti', () => {
    const tasks = [on('Corso', 2, 120), make('Foto'), make('Libro'), make('Latte'), make('Gomme'), make('Regalo'), make('Vecchia')];
    const answers = [['Foto', '2026-12-19'], ['Libro', '2027-01-08'], ['Latte', TODAY], ['Gomme', '2027-01-08'], ['Regalo', '2026-12-30']];
    const steps = [];
    const placed = answers.reduce((list, [title, date]) => {
      const result = C.move(list, get(list, title).id, date, NOW);
      steps.push(result.step);
      return result.tasks;
    }, tasks);
    steps.push(PL.keep(placed, get(placed, 'Vecchia').id).step);
    const { days, later } = PL.week(placed, steps, TODAY);
    assertEqual(days.map(day => day.added), [['Latte'], [], ['Foto'], [], [], [], []], 'il corso c\'era già');
    assertEqual([days[2].label, plain(days[2].text)], ['Sab 19', '2 h 30 min'], 'con la foto');
    assertEqual(later, [{ date: '2026-12-30', label: 'Mer 30', added: ['Regalo'] }, { date: '2027-01-08', label: 'Ven 8 gen', added: ['Libro', 'Gomme'] }]);
    // Completata, rimessa senza data o eliminata nel frattempo: non si dice più
    const changed = placed.map(task => (task.title === 'Foto' ? { ...task, done: true, completedAt: NOW } : task.title === 'Latte' ? { ...task, date: null } : task)).filter(task => task.title !== 'Regalo');
    const after = PL.week(changed, steps, TODAY);
    assertEqual([after.days.every(day => !day.added.length), after.later.length], [true, 1]);
  });

  /* ---------- Le frasi ---------- */

  test('planner.whenText: da quanto è lì', () => {
    const when = ago => plain(PL.whenText({ createdAt: NOW - ago * DAY }, TODAY));
    assertEqual([0, 1, 2, 13, 14, 70, 400].map(when),
      ['Aggiunta oggi', 'Aggiunta ieri', 'Aggiunta 2 giorni fa', 'Aggiunta 13 giorni fa', 'Aggiunta 2 settimane fa', 'Aggiunta 2 mesi fa', 'Aggiunta più di un anno fa']);
    assertEqual(PL.whenText({ createdAt: at('2026-12-16', 23, 59) }, TODAY), 'Aggiunta ieri', 'contano i giorni, non le ore');
    assertEqual([PL.whenText({ createdAt: NOW + 2 * DAY }, TODAY), PL.whenText({}, TODAY)], ['Aggiunta oggi', ''], 'un orologio avanti, e dati senza quando');
  });

  test('planner.answerText e planner.sayText: che cosa è successo e che cosa si vede adesso', () => {
    const tasks = [make('Foto', { duration: 90, ago: 3 }), make('Libro'), make('Latte')];
    const [foto] = tasks;
    const say = step => PL.answerText(step, TODAY);
    assertEqual([say(C.move(tasks, foto.id, '2026-12-19', NOW).step), say(C.move(tasks, foto.id, TODAY, NOW).step), say(PL.keep(tasks, foto.id).step), say(C.remove(tasks, foto.id).step), say({ kind: 'done', points: 20 })],
      ['per sab 19', 'per oggi', 'resta senza data', 'eliminata', 'già fatta, +20 punti']);
    assertEqual([say(PL.spread(tasks, ids(tasks), NOW).step), say(PL.spread(tasks, [foto.id], NOW).step)], ['3 nei giorni più liberi', '1 nel giorno più libero']);
    assertEqual(plain(PL.sayText(foto, { position: 2, total: 3, today: TODAY })), '2 di 3: Foto. Aggiunta 3 giorni fa, 1 h 30 min.');
    assertEqual(plain(PL.sayText(foto, { position: 1, total: 1, today: TODAY, list: LAVORO })), '1 di 1: Foto. Aggiunta 3 giorni fa, 1 h 30 min, lista Lavoro.');
    assertEqual(plain(PL.sayText({ ...foto, createdAt: undefined }, { position: 1, total: 1, today: TODAY })), '1 di 1: Foto. 1 h 30 min.');
  });

  test('planner.summaryText, elsewhereText, closedText e weekText', () => {
    const tasks = [make('Foto'), make('Libro'), make('Latte'), make('Gomme'), make('Regalo')];
    const [foto, libro, latte, gomme] = tasks;
    const day = (task, date) => C.move(tasks, task.id, date, NOW).step;
    const some = [day(foto, TODAY), day(libro, '2026-12-19'), PL.keep(tasks, latte.id).step, C.remove(tasks, gomme.id).step, { kind: 'done', changes: [] }];
    assertEqual(plain(PL.summaryText(some, TODAY)), '1 per oggi, 1 per i prossimi giorni, 1 senza data, 1 già fatta e 1 eliminata.');
    assertEqual(plain(PL.summaryText([PL.spread(tasks, ids(tasks), at(TODAY, 8)).step], TODAY)), '1 per oggi e 4 per i prossimi giorni.', 'quelle di «Scegli tu» una per una');
    assertEqual([PL.summaryText([], TODAY), plain(PL.summaryText([some[2]], TODAY))], ['', '1 senza data.']);
    assertEqual([PL.elsewhereText(2, LAVORO), PL.elsewhereText(1, LAVORO), PL.elsewhereText(0, LAVORO)], ['Fuori da «Lavoro» ne restano 2 senza data.', 'Fuori da «Lavoro» ne resta 1 senza data.', '']);
    assertEqual([PL.closedText(some, 3), PL.closedText(some.slice(0, 1), 1), PL.closedText(some, 0)],
      ['Sistemate 4 attività · ne restano 3 senza data', 'Sistemata 1 attività · ne resta 1 senza data', 'Sistemate 4 attività'], 'quella lasciata senza data non è sistemata');
    assertEqual(PL.weekText(4), 'Pianifica 4 attività senza\u00a0data');
  });
})();
