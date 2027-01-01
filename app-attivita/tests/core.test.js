/* Test della logica pura: js/utils.js, js/tasks.js, js/storage.js. */
(function () {
  'use strict';

  const { test, assert, assertEqual } = window.AuraTest;
  const { utils, tasks: T, points: P, storage } = window.Aura;

  // Attività di prova con tutti i campi; `overrides` cambia solo quelli che servono.
  function make(overrides) {
    return {
      id: 'id-' + Math.random().toString(36).slice(2, 8),
      title: 'Prova',
      duration: 30,
      energy: 'medium',
      date: null,
      time: null,
      done: false,
      createdAt: 1,
      completedAt: null,
      pointsAwarded: null,
      repeat: null, // v7, attività che si ripetono (P-005, passo 5.1)
      seriesId: null,
      ...overrides
    };
  }

  /* ---------- Date ---------- */

  test('toISODate usa l\'ora locale anche subito dopo mezzanotte', () => {
    assertEqual(utils.toISODate(new Date(2026, 9, 29, 0, 30)), '2026-10-29');
    assertEqual(utils.toISODate(new Date(2026, 0, 5, 23, 59)), '2026-01-05');
  });

  test('isISODate accetta solo date reali', () => {
    assert(utils.isISODate('2026-02-28'), '28 febbraio');
    assert(utils.isISODate('2028-02-29'), '29 febbraio di un anno bisestile');
    assert(!utils.isISODate('2026-02-29'), '29 febbraio di un anno non bisestile');
    assert(!utils.isISODate('2026-13-01'), 'mese 13');
    assert(!utils.isISODate('29/10/2026'), 'formato italiano');
    assert(!utils.isISODate(''), 'stringa vuota');
    assert(!utils.isISODate(null), 'null');
  });

  test('addDays attraversa mesi, anni e anni bisestili', () => {
    assertEqual(utils.addDays('2026-12-31', 1), '2027-01-01');
    assertEqual(utils.addDays('2027-01-01', -1), '2026-12-31');
    assertEqual(utils.addDays('2026-03-01', -1), '2026-02-28');
    assertEqual(utils.addDays('2028-02-28', 1), '2028-02-29');
    assertEqual(utils.addDays('2026-10-29', 7), '2026-11-05');
  });

  test('addDays e daysBetween non risentono del cambio dell\'ora', () => {
    // In Italia nel 2026 l'ora legale inizia il 29 marzo e finisce il 25 ottobre.
    assertEqual(utils.addDays('2026-03-28', 1), '2026-03-29');
    assertEqual(utils.addDays('2026-03-29', 1), '2026-03-30');
    assertEqual(utils.addDays('2026-10-25', 1), '2026-10-26');
    assertEqual(utils.daysBetween('2026-03-28', '2026-03-30'), 2);
    assertEqual(utils.daysBetween('2026-10-24', '2026-10-26'), 2);
    assertEqual(utils.daysBetween('2026-10-29', '2026-10-28'), -1);
    assertEqual(utils.daysBetween('2026-12-31', '2027-01-01'), 1);
  });

  test('formatDuration', () => {
    assertEqual(utils.formatDuration(0), '0 min');
    assertEqual(utils.formatDuration(5), '5 min');
    assertEqual(utils.formatDuration(60), '1 h');
    assertEqual(utils.formatDuration(90), '1 h 30 min');
    assertEqual(utils.formatDuration(135), '2 h 15 min');
  });

  test('formatDateLabel: Oggi, Domani, Ieri e date brevi in italiano', () => {
    const today = '2026-10-29';
    assertEqual(utils.formatDateLabel('2026-10-29', today), 'Oggi');
    assertEqual(utils.formatDateLabel('2026-10-30', today), 'Domani');
    assertEqual(utils.formatDateLabel('2026-10-28', today), 'Ieri');
    assertEqual(utils.formatDateLabel('2026-11-03', today), 'mar 3 nov');
    assertEqual(utils.formatDateLabel('2027-01-04', today), 'lun 4 gen 2027');
  });

  test('formatShortDate: il giorno in breve, anche per oggi e domani; con l\'anno se è un altro', () => {
    const today = '2026-10-29';
    assertEqual(['2026-10-29', '2026-10-30', '2026-11-03'].map(iso => utils.formatShortDate(iso, today)), ['gio 29 ott', 'ven 30 ott', 'mar 3 nov']);
    assertEqual(utils.formatShortDate('2027-01-04', today), 'lun 4 gen 2027');
    assertEqual(utils.formatShortDate('2026-10-29', '2027-01-04'), 'gio 29 ott 2026');
  });

  test('dayForTime: un\'ora senza un giorno è di oggi, o di domani se è già passata', () => {
    const at = (h, min, day = 29, month = 10) => new Date(2026, month - 1, day, h, min).getTime();
    assertEqual(utils.dayForTime('18:30', at(9, 40)), '2026-10-29');
    assertEqual(utils.dayForTime('09:41', at(9, 40)), '2026-10-29');
    assertEqual(utils.dayForTime('09:40', at(9, 40)), '2026-10-30', 'questo minuto è già cominciato');
    assertEqual(utils.dayForTime('08:00', at(9, 40)), '2026-10-30');
    assertEqual(utils.dayForTime('00:00', at(23, 59)), '2026-10-30');
    assertEqual(utils.dayForTime('00:10', at(0, 5)), '2026-10-29');
    assertEqual(utils.dayForTime('08:00', at(20, 0, 31, 12)), '2027-01-01', 'l\'ultimo giorno dell\'anno');
  });

  test('formatNumber usa il separatore delle migliaia italiano', () => {
    // Con 4 cifre l'italiano di solito non separa ("1240"): si controllano solo i casi certi.
    assertEqual(utils.formatNumber(0), '0');
    assertEqual(utils.formatNumber(240), '240');
    assertEqual(utils.formatNumber(12345), '12.345');
    assertEqual(utils.formatNumber(1234567), '1.234.567');
  });

  test('formatTime e formatMoment: ora locale e giorno rispetto a oggi', () => {
    const today = '2026-10-29';
    const at = (y, m, d, h, min) => new Date(y, m - 1, d, h, min).getTime();
    assertEqual(utils.formatTime(new Date(2026, 9, 29, 9, 5)), '09:05');
    assertEqual(utils.formatMoment(at(2026, 10, 29, 9, 5), today), 'Oggi alle 09:05');
    assertEqual(utils.formatMoment(at(2026, 10, 28, 23, 59), today), 'Ieri alle 23:59');
    assertEqual(utils.formatMoment(at(2026, 11, 3, 0, 30), today), 'mar 3 nov alle 00:30');
    assertEqual(utils.formatMoment(at(2025, 12, 31, 18, 0), today), 'mer 31 dic 2025 alle 18:00');
  });

  test('glueDots: il puntino tra due parti resta con quella prima, così nessuna riga comincia con il puntino', () => {
    assertEqual(utils.glueDots('Domani · alle 15:00 · 30 min'), 'Domani\u00a0· alle 15:00\u00a0· 30 min');
    assertEqual(utils.glueDots(utils.glueDots('Domani · alle 15:00')), 'Domani\u00a0· alle 15:00', 'due volte è come una');
    assertEqual(['Pane', '', 'a·b', '· Latte'].map(text => utils.glueDots(text)), ['Pane', '', 'a·b', '· Latte']);
  });

  test('formatLongDate e greeting', () => {
    assertEqual(utils.formatLongDate(new Date(2026, 9, 29)), 'Giovedì 29 ottobre');
    assertEqual(utils.greeting(new Date(2026, 9, 29, 8)), 'Buongiorno');
    assertEqual(utils.greeting(new Date(2026, 9, 29, 15)), 'Buon pomeriggio');
    assertEqual(utils.greeting(new Date(2026, 9, 29, 21)), 'Buonasera');
    assertEqual(utils.greeting(new Date(2026, 9, 29, 2)), 'Buonasera');
  });

  /* ---------- Validazione e modifiche ---------- */

  test('validateInput normalizza dati corretti', () => {
    const { value, errors } = T.validateInput({ title: '  Fare   la spesa ', duration: '45', energy: 'low', date: '' });
    assertEqual(errors, {});
    assertEqual(value, { title: 'Fare la spesa', duration: 45, energy: 'low', date: null, time: null, repeat: null });
  });

  test('validateInput segnala ogni campo sbagliato', () => {
    const { errors } = T.validateInput({ title: '   ', duration: '', energy: 'toString', date: '2026-02-30' });
    assertEqual(Object.keys(errors).sort(), ['date', 'duration', 'energy', 'title']);
  });

  test('validateInput: limiti della durata', () => {
    const ok = duration => !T.validateInput({ title: 'x', duration, energy: 'medium' }).errors.duration;
    assert(ok('1') && ok('600') && ok(30), 'valori ammessi');
    assert(!ok('0') && !ok('601') && !ok('abc') && !ok('-5') && !ok(''), 'valori fuori limite');
  });

  test('createTask crea un\'attività da fare', () => {
    const task = T.createTask({ title: 'Leggere', duration: 20, energy: 'low', date: '2026-10-30' }, 1000);
    assert(typeof task.id === 'string' && task.id.length > 0, 'id presente');
    assertEqual({ ...task, id: 'x' }, {
      id: 'x', title: 'Leggere', duration: 20, energy: 'low', date: '2026-10-30', time: null,
      done: false, createdAt: 1000, completedAt: null, pointsAwarded: null, repeat: null, seriesId: null
    });
  });

  test('setDone imposta e azzera completedAt e punti senza modificare l\'originale', () => {
    const list = [make({ id: 'a' }), make({ id: 'b' })];
    const done = T.setDone(list, 'a', true, 5000, 24);
    assertEqual([done[0].done, done[0].completedAt, done[0].pointsAwarded], [true, 5000, 24]);
    assertEqual(list[0].done, false, 'originale intatto');
    assert(done[1] === list[1], 'le altre attività restano le stesse');
    const undone = T.setDone(done, 'a', false, 6000);
    assertEqual([undone[0].done, undone[0].completedAt, undone[0].pointsAwarded], [false, null, null]);
  });

  /* ---------- Modifica di un'attività ---------- */

  test('updateTask cambia solo titolo, durata, energia, giorno e ora', () => {
    const original = make({
      id: 'a', title: 'Spesa', duration: 30, energy: 'medium', date: '2026-10-29', time: '10:00',
      done: true, createdAt: 7, completedAt: 99, pointsAwarded: 24, extra: { x: 1 }
    });
    const other = make({ id: 'b' });
    const list = [original, other];
    const value = { title: 'Spesa grande', duration: 90, energy: 'high', date: '2026-10-30', time: '18:30' };
    const { tasks, previous, changed } = T.updateTask(list, 'a', value);
    assert(changed && previous === original, 'cambiata, con l\'attività di prima');
    assertEqual(tasks[0], { ...original, ...value }, 'solo i 5 campi');
    assertEqual([tasks[0].id, tasks[0].createdAt, tasks[0].done, tasks[0].completedAt, tasks[0].pointsAwarded, tasks[0].extra],
      ['a', 7, true, 99, 24, { x: 1 }], 'id, creazione, completamento, punti e campi sconosciuti restano');
    assert(tasks[1] === other, 'le altre attività restano gli stessi oggetti');
    assertEqual(list[0].title, 'Spesa', 'originale intatto');
  });

  test('updateTask: senza giorno l\'ora sparisce', () => {
    const list = [make({ id: 'a', date: '2026-10-29', time: '10:00' })];
    const { tasks } = T.updateTask(list, 'a', { title: 'Prova', duration: 30, energy: 'medium', date: null, time: '10:00' });
    assertEqual([tasks[0].date, tasks[0].time], [null, null]);
  });

  test('updateTask: id inesistente o nessuna differenza → stesso elenco', () => {
    const list = [make({ id: 'a', title: 'Prova', date: '2026-10-29', time: '09:00' })];
    const missing = T.updateTask(list, 'z', { title: 'X', duration: 10, energy: 'low', date: null, time: null });
    assert(missing.tasks === list && missing.previous === null && !missing.changed, 'id inesistente');
    const same = T.updateTask(list, 'a', T.editableFields(list[0]));
    assert(same.tasks === list && same.previous === list[0] && !same.changed, 'nessuna differenza');
  });

  test('updateTask + editableFields: "Annulla" rimette i campi di prima', () => {
    const list = [make({ id: 'a', title: 'Prima', duration: 15, energy: 'low', date: '2026-10-29', time: '08:00' })];
    assertEqual(T.editableFields(list[0]), { title: 'Prima', duration: 15, energy: 'low', date: '2026-10-29', time: '08:00', repeat: null });
    const edited = T.updateTask(list, 'a', { title: 'Dopo', duration: 45, energy: 'high', date: null, time: null });
    const undone = T.updateTask(edited.tasks, 'a', T.editableFields(edited.previous));
    assertEqual(undone.tasks[0], list[0]);
  });

  test('removeTask + restoreTask rimettono l\'attività al suo posto', () => {
    const list = [make({ id: 'a' }), make({ id: 'b' }), make({ id: 'c' })];
    const { tasks, removed, index } = T.removeTask(list, 'b');
    assertEqual(tasks.map(t => t.id), ['a', 'c']);
    assertEqual(index, 1);
    assertEqual(T.restoreTask(tasks, removed, index).map(t => t.id), ['a', 'b', 'c']);
    assertEqual(T.restoreTask(list, list[0], 2).length, 3, 'nessun doppione se è già presente');
    assertEqual(T.removeTask(list, 'inesistente').removed, null, 'id inesistente');
  });

  test('removeCompleted + restoreMany ripristinano l\'ordine', () => {
    const list = [
      make({ id: 'a', done: true, completedAt: 1 }),
      make({ id: 'b' }),
      make({ id: 'c', done: true, completedAt: 2 }),
      make({ id: 'd' })
    ];
    const { tasks, removed } = T.removeCompleted(list);
    assertEqual(tasks.map(t => t.id), ['b', 'd']);
    assertEqual(T.restoreMany(tasks, removed).map(t => t.id), ['a', 'b', 'c', 'd']);
  });

  /* ---------- Sezioni e riepilogo ---------- */

  test('groupTasks divide per sezioni nell\'ordine giusto', () => {
    const today = '2026-10-29';
    const list = [
      make({ id: 'senza-data', createdAt: 1 }),
      make({ id: 'tra-5', date: '2026-11-03', createdAt: 2 }),
      make({ id: 'tra-2', date: '2026-10-31', createdAt: 3 }),
      make({ id: 'domani', date: '2026-10-30', createdAt: 4 }),
      make({ id: 'oggi', date: today, createdAt: 5 }),
      make({ id: 'ieri', date: '2026-10-28', createdAt: 6 }),
      make({ id: 'settimana-scorsa', date: '2026-10-22', createdAt: 7 }),
      make({ id: 'fatta', date: '2026-10-20', done: true, completedAt: 9 })
    ];
    const { sections, completed } = T.groupTasks(list, today);
    assertEqual(sections.map(s => s.key), ['overdue', 'today', 'tomorrow', 'upcoming', 'someday']);
    assertEqual(sections[0].tasks.map(t => t.id), ['settimana-scorsa', 'ieri'], 'in ritardo: dalla più vecchia');
    assertEqual(sections[3].tasks.map(t => t.id), ['tra-2', 'tra-5'], 'prossimi giorni: in ordine di data');
    assertEqual(completed.map(t => t.id), ['fatta'], 'una completata non è mai in ritardo');
    assertEqual(sections[1].minutes, 30, 'durata totale della sezione');
  });

  test('groupTasks omette le sezioni vuote e ordina le completate dalla più recente', () => {
    const list = [
      make({ id: 'x', done: true, completedAt: 10 }),
      make({ id: 'y', done: true, completedAt: 20 }),
      make({ id: 'z' })
    ];
    const { sections, completed } = T.groupTasks(list, '2026-10-29');
    assertEqual(sections.map(s => s.key), ['someday']);
    assertEqual(completed.map(t => t.id), ['y', 'x']);
  });

  test('summarize conta le attività per oggi, comprese quelle in ritardo, e la loro durata', () => {
    const list = [
      make({ duration: 20, date: '2026-11-10' }),
      make({ duration: 25, date: '2026-11-08' }),
      make({ duration: 60, date: '2026-11-11' }),
      make({ duration: 90, date: null }),
      make({ date: '2026-11-10', done: true, completedAt: 9, pointsAwarded: 24 })
    ];
    assertEqual(T.summarize(list, '2026-11-10'), { openCount: 2, openMinutes: 45 }, 'non domani, non senza giorno, non le fatte');
    assertEqual(T.summarize([], '2026-11-10'), { openCount: 0, openMinutes: 0 });
  });

  /* ---------- Salvataggio ---------- */

  test('storage.parse: nessun dato → elenco vuoto, nessuna lista, nessun premio, registro vuoto e i colori di partenza', () => {
    const empty = { version: storage.SCHEMA_VERSION, tasks: [], lists: [], items: [], rewards: [], stats: P.emptyStats(), look: { aurora: 'aurora', confetti: 'classic', sound: 'none', at: 0 } };
    assertEqual(storage.parse(null), empty);
    assertEqual(storage.parse(''), empty);
    assertEqual(storage.SCHEMA_VERSION, 9);
    assertEqual(P.emptyStats().focus, {}, 'registro vuoto con i minuti di focus');
    assertEqual([P.emptyStats().done, P.emptyStats().focusLog, P.emptyStats().legacy], [{}, [], { days: {}, focus: {}, points: 0 }], 'registro vuoto con gli eventi e i dati di prima (v9)');
    assertEqual(P.emptyStats().spent, [], 'registro vuoto con i riscatti dei premi');
    assertEqual(P.emptyStats().shop, [], 'registro vuoto con gli acquisti del negozio');
    assertEqual(P.emptyStats().challenges, {}, 'registro vuoto con le sfide');
  });

  test('storage.parse: testo illeggibile o formato sbagliato → errore', () => {
    let failures = 0;
    ['{rotto', '"una stringa"', '{"tasks": 5}', 'null'].forEach(raw => {
      try {
        storage.parse(raw);
      } catch (err) {
        failures++;
      }
    });
    assertEqual(failures, 4);
  });

  test('storage.parse: ripulisce le attività e corregge gli id doppi', () => {
    const raw = JSON.stringify({
      version: 1,
      tasks: [
        { id: 'a', title: '  Ok  ', duration: 15, energy: 'high', date: '2026-10-30', done: false, createdAt: 1, completedAt: null },
        { id: 'a', title: 'Doppio', duration: 9999, energy: 'boh', date: '2026-02-30', done: true, createdAt: 2 },
        { id: 'c', title: '' },
        'non un oggetto'
      ]
    });
    const state = storage.parse(raw);
    assertEqual(state.tasks.length, 2, 'scartate quelle senza titolo');
    assertEqual(state.tasks[0].title, 'Ok');
    const fixed = state.tasks[1];
    assert(fixed.id !== 'a', 'id doppio sostituito');
    assertEqual([fixed.duration, fixed.energy, fixed.date, fixed.done, fixed.completedAt], [30, 'medium', null, true, 2]);
  });

  test('storage.parse: conserva i campi sconosciuti e non abbassa la versione', () => {
    const raw = JSON.stringify({
      version: 9,
      future: { x: 1 },
      stats: { totalPoints: 10, bestStreak: 1, milestones: [], days: { '2026-10-29': { done: 1, points: 10 } }, level: 2 },
      tasks: [{ id: 'a', title: 'X', duration: 10, energy: 'low', date: null, done: false, createdAt: 1, completedAt: null, extra: 'ok' }]
    });
    const state = storage.parse(raw);
    assertEqual(state.version, 9);
    assertEqual(state.future, { x: 1 });
    assertEqual([state.stats.totalPoints, state.stats.level], [10, 2], 'registro e suoi campi sconosciuti');
    assertEqual(state.tasks[0].extra, 'ok');
  });

  test('storage.parse: dati senza versione vengono portati alla versione attuale', () => {
    assertEqual(storage.parse(JSON.stringify({ tasks: [] })).version, storage.SCHEMA_VERSION);
  });

  test('storage.parse: dalla v1 alla v2 ricostruisce punti e registro', () => {
    const at = (day, hour) => new Date(2026, 9, day, hour).getTime();
    const raw = JSON.stringify({
      version: 1,
      tasks: [
        { id: 'a', title: 'Spesa', duration: 30, energy: 'medium', date: null, done: true, createdAt: 1, completedAt: at(27, 18) },
        { id: 'b', title: 'Palestra', duration: 60, energy: 'high', date: null, done: true, createdAt: 1, completedAt: at(28, 9) },
        { id: 'c', title: 'Email', duration: 15, energy: 'low', date: null, done: true, createdAt: 1, completedAt: at(29, 8) },
        { id: 'd', title: 'Libro', duration: 15, energy: 'low', date: null, done: true, createdAt: 1, completedAt: at(29, 23) },
        { id: 'e', title: 'Da fare', duration: 20, energy: 'low', date: null, done: false, createdAt: 1, completedAt: null }
      ]
    });
    const state = storage.parse(raw);
    assertEqual(state.version, storage.SCHEMA_VERSION, 'dalla v1 si arriva fino all\'ultima versione');
    assertEqual(state.stats.focus, {}, 'minuti di focus (v4) vuoti');
    assertEqual(state.tasks.map(t => t.pointsAwarded), [24, 44, 13, 13, null]);
    assertEqual(state.stats.days, {
      '2026-10-27': { done: 1, points: 24 },
      '2026-10-28': { done: 1, points: 44 },
      '2026-10-29': { done: 2, points: 26 }
    });
    assertEqual([state.stats.totalPoints, state.stats.bestStreak], [94, 3]);
    assertEqual(state.stats.milestones, [3], 'traguardo già superato: segnato senza festa');
  });

  test('storage.sanitizeStats scarta i giorni non validi e conserva i campi sconosciuti', () => {
    const stats = storage.sanitizeStats({
      totalPoints: -5,
      bestStreak: 'tanti',
      milestones: [7, 3, 3, 0, 'x'],
      days: {
        '2026-10-28': { done: 1, points: 24 },
        '2026-10-29': { done: 2, points: -1, note: 'ok' },
        '2026-02-30': { done: 1, points: 10 },
        '2026-10-27': { done: 0, points: 10 },
        ieri: { done: 1, points: 5 }
      },
      future: true
    });
    assertEqual(Object.keys(stats.days).sort(), ['2026-10-28', '2026-10-29']);
    assertEqual(stats.days['2026-10-29'], { done: 2, points: 0, note: 'ok' });
    assertEqual([stats.totalPoints, stats.bestStreak], [24, 2], 'totale e record ricalcolati dai giorni');
    assertEqual(stats.milestones, [3, 7]);
    assertEqual(stats.future, true);
  });

  test('storage: serialize e parse sono l\'uno l\'inverso dell\'altro', () => {
    // Dati della v9 già d'accordo: il totale è il completamento (24) più le due sfide fatte (20), il record conta anche
    // il giorno riparato dopo, giorni e minuti vengono dagli eventi.
    const state = {
      version: storage.SCHEMA_VERSION,
      tasks: [make({ id: 'a', title: 'Andata e ritorno' }), make({ id: 'b', done: true, completedAt: 9, pointsAwarded: 24 })],
      lists: [{ id: 'l', name: 'Casa', color: 'orange', createdAt: 3, tick: true }],
      items: [{ id: 'i', list: 'l', title: 'Latte', got: null, createdAt: 2 }],
      rewards: [{ id: 'r', title: 'Gelato', emoji: '🍦', cost: 20, createdAt: 3 }],
      stats: {
        totalPoints: 44, bestStreak: 2, milestones: [], days: { '1970-01-01': { done: 1, points: 24 } }, focus: { '1970-01-01': 25 },
        spent: [{ id: 's', rewardId: 'r', title: 'Gelato', cost: 20, at: 10 }],
        shop: [{ id: 'k', item: 'aurora:sunset', cost: 400, at: 11 }, { id: 'q', item: 'repair', cost: 150, at: 12, day: '1970-01-02' }],
        challenges: { '1970-01-01': { at: 14, items: [{ kind: 'count', target: 2 }, { kind: 'focus', target: 10, done: 15 }, { kind: 'any', target: 1, done: 9 }] } },
        done: { b: { day: '1970-01-01', points: 24, at: 9 } },
        focusLog: [{ id: 'f', day: '1970-01-01', minutes: 25 }],
        legacy: { days: {}, focus: {}, points: 0 }
      },
      look: { aurora: 'sunset', confetti: 'classic', sound: 'brown', at: 13 }
    };
    assertEqual(storage.parse(storage.serialize(state)), state);
  });

  /* ---------- Orario (schema v3) ---------- */

  test('isTime accetta solo orari HH:MM validi', () => {
    assert(utils.isTime('00:00') && utils.isTime('09:05') && utils.isTime('23:59'), 'orari validi');
    assert(!utils.isTime('24:00') && !utils.isTime('9:05') && !utils.isTime('12:60') && !utils.isTime('') && !utils.isTime(null), 'orari non validi');
  });

  test('validateInput: orario valido, non valido, o senza giorno', () => {
    const base = { title: 'Dentista', duration: '30', energy: 'medium', date: '2026-10-30' };
    const ok = T.validateInput({ ...base, time: '10:00' });
    assertEqual([ok.errors, ok.value.time], [{}, '10:00']);
    assert(T.validateInput({ ...base, time: '25:00' }).errors.time, 'orario impossibile');
    assert(T.validateInput({ ...base, date: '', time: '10:00' }).errors.time, 'orario senza giorno');
    assertEqual(T.validateInput(base).value.time, null, 'senza orario');
  });

  test('createTask salva l\'orario solo insieme al giorno', () => {
    assertEqual(T.createTask({ title: 'A', duration: 30, energy: 'low', date: '2026-10-30', time: '10:00' }, 1).time, '10:00');
    assertEqual(T.createTask({ title: 'A', duration: 30, energy: 'low', date: null, time: '10:00' }, 1).time, null);
  });

  test('overduePeek: con tante in ritardo se ne vedono le prime due, solo se sotto c\'è altro', () => {
    assertEqual([0, 1, 3].map(count => T.overduePeek(count, true)), [0, 1, 3], 'poche: tutte, e mai un pulsante per una card sola');
    assertEqual([4, 8, 40].map(count => T.overduePeek(count, true)), [2, 2, 2]);
    assertEqual([3, 4, 40].map(count => T.overduePeek(count, false)), [3, 4, 40], 'senza niente sotto si vedono tutte');
  });

  test('groupTasks: nello stesso giorno prima le attività con orario, in ordine d\'ora', () => {
    const today = '2026-10-29';
    const list = [
      make({ id: 'senza-1', date: today, createdAt: 1 }),
      make({ id: 'alle-15', date: today, time: '15:00', createdAt: 2 }),
      make({ id: 'senza-2', date: today, createdAt: 3 }),
      make({ id: 'alle-9', date: today, time: '09:00', createdAt: 4 }),
      make({ id: 'ritardo-sera', date: '2026-10-27', time: '20:00', createdAt: 5 }),
      make({ id: 'ritardo-mattina', date: '2026-10-27', time: '08:00', createdAt: 6 })
    ];
    const { sections } = T.groupTasks(list, today);
    assertEqual(sections.find(s => s.key === 'today').tasks.map(t => t.id), ['alle-9', 'alle-15', 'senza-1', 'senza-2']);
    assertEqual(sections.find(s => s.key === 'overdue').tasks.map(t => t.id), ['ritardo-mattina', 'ritardo-sera']);
  });

  test('groupTasks: senza orari l\'ordine resta quello di prima (creazione)', () => {
    const today = '2026-10-29';
    const list = [make({ id: 'c', date: today, createdAt: 3 }), make({ id: 'a', date: today, createdAt: 1 }), make({ id: 'b', date: today, createdAt: 2 })];
    assertEqual(T.groupTasks(list, today).sections[0].tasks.map(t => t.id), ['a', 'b', 'c']);
  });

  test('storage.parse: dalla v2 alla v3 aggiunge solo l\'orario, punti e registro restano intatti', () => {
    const at = new Date(2026, 9, 28, 10).getTime(); // completata il 28 ottobre, come dice il registro
    const stats = { totalPoints: 37, bestStreak: 2, milestones: [3], days: { '2026-10-27': { done: 1, points: 13 }, '2026-10-28': { done: 1, points: 24 } }, level: 4 };
    const raw = JSON.stringify({
      version: 2,
      future: 'ok',
      stats,
      tasks: [
        { id: 'a', title: 'Fatta', duration: 30, energy: 'medium', date: '2026-10-28', done: true, createdAt: 1, completedAt: at, pointsAwarded: 24, extra: 1 },
        { id: 'b', title: 'Da fare', duration: 15, energy: 'low', date: null, done: false, createdAt: 2, completedAt: null, pointsAwarded: null }
      ]
    });
    const state = storage.parse(raw);
    assertEqual(state.version, storage.SCHEMA_VERSION);
    assertEqual(state.stats, {
      ...stats, focus: {}, spent: [], shop: [], challenges: {},
      done: { a: { day: '2026-10-28', points: 24, at } }, focusLog: [], legacy: { days: { '2026-10-27': { done: 1, points: 13 } }, focus: {}, points: 0 }
    }, 'registro identico, più i minuti di focus (v4), i riscatti (v5), gli acquisti (v6) e le sfide (v8) vuoti, e gli eventi (v9)');
    assertEqual(state.tasks.map(t => [t.time, t.pointsAwarded]), [[null, 24], [null, null]]);
    assertEqual([state.future, state.tasks[0].extra], ['ok', 1]);
  });

  /* ---------- Minuti di focus (schema v4), preferenze e schede ---------- */

  test('storage.parse: dalla v3 alla v4 (e poi all\'ultima) cambia solo la versione; il registro riceve i minuti di focus vuoti', () => {
    const at = new Date(2026, 10, 9, 10, 30).getTime(); // completata il 9 novembre, come dice il registro
    const stats = { totalPoints: 24, bestStreak: 1, milestones: [], days: { '2026-11-09': { done: 1, points: 24 } }, level: 2 };
    const tasks = [
      { id: 'a', title: 'Fatta', duration: 30, energy: 'medium', date: '2026-11-09', time: '10:00', done: true, createdAt: 1, completedAt: at, pointsAwarded: 24, extra: 1 },
      { id: 'b', title: 'Da fare', duration: 15, energy: 'low', date: null, time: null, done: false, createdAt: 2, completedAt: null, pointsAwarded: null }
    ];
    const state = storage.parse(JSON.stringify({ version: 3, future: 'ok', stats, tasks }));
    assertEqual(state.version, storage.SCHEMA_VERSION);
    assertEqual(state.tasks, tasks.map(task => ({ ...task, repeat: null, seriesId: null })), 'attività identiche, più i campi della v7');
    assertEqual(state.stats, {
      ...stats, focus: {}, spent: [], shop: [], challenges: {},
      done: { a: { day: '2026-11-09', points: 24, at } }, focusLog: [], legacy: { days: {}, focus: {}, points: 0 }
    }, 'punti, serie e campi sconosciuti intatti, più gli eventi (v9)');
    assertEqual(state.future, 'ok');
  });

  test('storage.sanitizeStats: minuti di focus solo con giorni validi e minuti interi tra 1 e 1440', () => {
    const stats = storage.sanitizeStats({
      totalPoints: 0, bestStreak: 0, milestones: [], days: {},
      focus: { '2026-11-09': 25, '2026-11-08': 0, '2026-11-07': 12.5, '2026-11-06': -3, '2026-11-05': 1441, '2026-02-30': 10, ieri: 5, '2026-11-04': '20' }
    });
    assertEqual(stats.focus, { '2026-11-09': 25 });
    ['manca', null, [], 'testo', 7].forEach(value => {
      const raw = { totalPoints: 0, bestStreak: 0, milestones: [], days: {} };
      if (value !== 'manca') raw.focus = value;
      assertEqual(storage.sanitizeStats(raw).focus, {}, 'focus: ' + JSON.stringify(value));
    });
  });

  test('storage.parse: dati più nuovi con i minuti di focus restano intatti e ripuliti', () => {
    const raw = JSON.stringify({ version: 9, tasks: [], stats: { ...P.emptyStats(), focus: { '2026-11-09': 40, rotto: 3 }, level: 5 } });
    const state = storage.parse(raw);
    assertEqual([state.version, state.stats.focus, state.stats.level], [9, { '2026-11-09': 40 }, 5]);
  });

  /** Archivio finto con i metodi del localStorage; `broken` = ogni accesso fallisce, come un archivio disattivato. */
  function fakeArea(initial, broken) {
    const items = new Map(Object.entries(initial || {}));
    const check = () => { if (broken) throw new Error('SecurityError'); };
    return {
      items,
      getItem: key => { check(); return items.has(key) ? items.get(key) : null; },
      setItem: (key, value) => { check(); items.set(key, String(value)); },
      removeItem: key => { check(); items.delete(key); }
    };
  }

  // Assistente spento, senza consenso, con i permessi di partenza (vedi docs/assistente.md)
  const ASSISTANT_OFF = { enabled: false, voice: true, autoAdd: true, autoEdit: false, consentAt: null };
  // Musica nel focus non ancora scelta, senza rimandi (vedi docs/musica.md)
  const MUSIC_START = { service: null, remind: null, mood: 'lofi', folded: false };
  // Volto di Aura: non si è ancora presentata, domanda della sera accesa (vedi docs/aura-volto.md)
  const AVATAR_START = { introAt: null, greetOn: null, eveningOn: null, awayOn: null, yearOn: null, weekOn: null, lateOn: null, evening: true };
  // «La tua giornata» di «Organizza la giornata», dalle 9 alle 20 (vedi docs/organizza-giornata.md)
  const ORGANIZE_START = { from: '09:00', to: '20:00' };

  test('storage.sanitizePrefs: valori non validi tornano a quelli di partenza, i campi sconosciuti restano', () => {
    const defaults = { lastTab: 'focus', lastTabAt: 0, suggest: { minutes: 30, energy: 'medium' }, assistant: ASSISTANT_OFF, agendaView: 'month', agendaWideView: 'month', onlyList: null, weeklyGoal: null, music: MUSIC_START, avatar: AVATAR_START, withoutAccount: false, shortcuts: true, organize: ORGANIZE_START, news: null };
    [null, undefined, 'testo', [], 5].forEach(raw => assertEqual(storage.sanitizePrefs(raw), defaults, 'prefs: ' + JSON.stringify(raw)));
    const messy = storage.sanitizePrefs({ lastTab: 'boh', lastTabAt: -5, suggest: { minutes: 25, energy: 'tanta', extra: 1 }, weeklyGoal: 10, withoutAccount: 'sì', shortcuts: 'no', organize: { from: '20:00', to: '09:00' } });
    assertEqual(messy, { lastTab: 'focus', lastTabAt: 0, suggest: { minutes: 30, energy: 'medium', extra: 1 }, weeklyGoal: 10, withoutAccount: false, shortcuts: true, organize: ORGANIZE_START, assistant: ASSISTANT_OFF, agendaView: 'month', agendaWideView: 'month', onlyList: null, music: MUSIC_START, avatar: AVATAR_START, news: null });
    const good = {
      lastTab: 'agenda', lastTabAt: 1793258400000, suggest: { minutes: null, energy: 'high' }, assistant: ASSISTANT_OFF, agendaView: 'week', agendaWideView: 'week', onlyList: 'l-lavoro', weeklyGoal: 20,
      music: { service: 'spotify', remind: null, mood: 'piano', folded: true },
      avatar: { introAt: 1793258400000, greetOn: '2026-11-01', eveningOn: '2026-10-31', awayOn: '2026-10-03', yearOn: '2025-12-29', weekOn: '2026-10-26', lateOn: '2026-10-30', evening: false },
      withoutAccount: true,
      shortcuts: false,
      organize: { from: '07:30', to: '22:00' },
      news: { from: 77, told: 84, seen: 81 }
    };
    assertEqual(storage.sanitizePrefs(good), good, '«120+» (null) è una scelta valida');
  });

  test('storage.sanitizePrefs: assistente acceso solo con il consenso; permessi non validi → quelli di partenza', () => {
    const on = { enabled: true, voice: false, autoAdd: false, autoEdit: true, consentAt: 1793258400000 };
    assertEqual(storage.sanitizePrefs({ assistant: on }).assistant, on);
    assertEqual(storage.sanitizePrefs({ assistant: { ...on, consentAt: null } }).assistant, { ...on, enabled: false, consentAt: null }, 'senza consenso resta spento');
    assertEqual(storage.sanitizePrefs({ assistant: { enabled: 'sì', autoAdd: 1, autoEdit: 'no', consentAt: -3 } }).assistant, ASSISTANT_OFF);
  });

  test('storage.loadPrefs e savePrefs: andata e ritorno; archivio rotto o vuoto → preferenze di partenza', () => {
    const area = fakeArea();
    assertEqual(storage.loadPrefs(area).lastTab, 'focus', 'niente salvato');
    assert(storage.savePrefs({ lastTab: 'motivation', lastTabAt: 1000, suggest: { minutes: 45, energy: 'low' } }, area));
    assertEqual(storage.loadPrefs(area), { lastTab: 'motivation', lastTabAt: 1000, suggest: { minutes: 45, energy: 'low' }, assistant: ASSISTANT_OFF, agendaView: 'month', agendaWideView: 'month', onlyList: null, weeklyGoal: null, music: MUSIC_START, avatar: AVATAR_START, withoutAccount: false, shortcuts: true, organize: ORGANIZE_START, news: null });
    area.items.set(storage.PREFS_KEY, '{rotto');
    assertEqual(storage.loadPrefs(area).lastTab, 'focus', 'testo illeggibile');
    const broken = fakeArea({}, true);
    assertEqual([storage.loadPrefs(broken).lastTab, storage.savePrefs({ lastTab: 'agenda' }, broken)], ['focus', false]);
  });

  test('storage.loadAssistant e saveAssistant: andata e ritorno, dati sporchi ripuliti, archivio rotto', () => {
    const empty = { log: [], memory: [], open: null, opens: null, left: null };
    const area = fakeArea();
    assertEqual(storage.loadAssistant(area), empty, 'niente salvato');
    const fields = { title: 'Dentista', duration: 30, energy: 'medium', date: '2026-11-13', time: '15:00', repeat: null };
    const data = {
      log: [{ id: 'a1', at: 1000, origin: 'siri', said: 'alle 3 dentista', type: 'add', taskId: 'x', title: 'Dentista', before: null, after: fields, undone: false }],
      memory: [{ at: 1000, said: 'alle 3 dentista', reply: 'Aggiunta', did: [{ type: 'add', taskId: 'x', after: fields }] }],
      open: { key: 'k', at: 1000, taskId: 'x', say: 'Per cominciare ti propongo:', reason: null },
      opens: { day: '2026-11-12', count: 2 },
      left: { at: 1000, count: 57 }
    };
    assert(storage.saveAssistant(data, area));
    assertEqual(storage.loadAssistant(area), data);
    area.items.set(storage.ASSISTANT_KEY, JSON.stringify({
      log: [data.log[0], { id: 'b', at: 1, origin: 'posta', type: 'add' }, { ...data.log[0], type: 'complete' }],
      memory: 'tanta', open: { key: 5 }, opens: { day: 'ieri', count: 1 }, extra: true
    }));
    assertEqual(storage.loadAssistant(area), { ...empty, log: data.log }, 'origine o tipo sconosciuti (anche «complete») si scartano');
    area.items.set(storage.ASSISTANT_KEY, '{rotto');
    assertEqual(storage.loadAssistant(area), empty, 'testo illeggibile');
    const broken = fakeArea({}, true);
    assertEqual([storage.loadAssistant(broken), storage.saveAssistant(data, broken)], [empty, false]);
  });

  test('backup: non contiene mai i dati dell\'assistente né i suoi permessi', () => {
    const file = storage.backupData(storage.emptyState(), 1000);
    const text = JSON.stringify(file);
    assert(!/assistant|memory|consentAt/.test(text), text);
  });

  test('tabOf: in ritardo, oggi e senza data → Focus; domani e oltre → Agenda; completate → Motivazione', () => {
    const today = '2026-11-10';
    const tab = overrides => T.tabOf(make(overrides), today);
    assertEqual(
      [tab({ date: '2026-11-08' }), tab({ date: today }), tab({ date: null }), tab({ date: '2026-11-11' }), tab({ date: '2026-12-01' }), tab({ done: true, completedAt: 1 })],
      ['focus', 'focus', 'focus', 'agenda', 'agenda', 'motivation']
    );
    assertEqual(T.TABS, ['focus', 'agenda', 'motivation']);
  });

  test('isInTab: Focus mostra anche le completate di oggi; Agenda solo i giorni futuri; Motivazione tutte le completate', () => {
    const today = '2026-11-10';
    const doneToday = make({ done: true, completedAt: new Date(2026, 10, 10, 9).getTime() });
    const doneYesterday = make({ done: true, completedAt: new Date(2026, 10, 9, 22).getTime() });
    const tomorrow = make({ date: '2026-11-11' });
    const where = task => T.TABS.filter(tab => T.isInTab(task, tab, today));
    assertEqual([where(doneToday), where(doneYesterday), where(tomorrow), where(make({}))],
      [['focus', 'motivation'], ['motivation'], ['agenda'], ['focus']]);
  });

  test('isTimePassed: solo le attività da fare di oggi con l\'ora già passata', () => {
    const now = new Date(2026, 10, 10, 10, 30).getTime(); // martedì 10/11/2026 alle 10:30
    const passed = overrides => T.isTimePassed(make({ date: '2026-11-10', ...overrides }), now);
    assertEqual(
      [passed({ time: '09:30' }), passed({ time: '10:29' }), passed({ time: '10:30' }), passed({ time: '18:00' }), passed({ time: null })],
      [true, true, false, false, false]
    );
    assertEqual([passed({ time: '09:30', done: true, completedAt: now }), passed({ time: '09:30', date: '2026-11-09' }), passed({ time: '09:30', date: '2026-11-11' })],
      [false, false, false], 'completata, di ieri (ha già la data in rosso), di domani');
    const list = [make({ date: '2026-11-10', time: '08:00' }), make({ date: '2026-11-10', time: '23:00' }), make({ date: '2026-11-10', time: '10:00' })];
    assertEqual([T.passedCount(list, now), T.passedCount(list, new Date(2026, 10, 10, 7).getTime())], [2, 0]);
  });

  test('completedOn: solo le completate nel giorno locale scelto, dalla più recente', () => {
    const at = (day, hour, minute) => new Date(2026, 10, day, hour, minute || 0).getTime();
    const list = [
      make({ id: 'ieri-sera', done: true, completedAt: at(9, 23, 59) }),
      make({ id: 'mattina', done: true, completedAt: at(10, 0, 1) }),
      make({ id: 'sera', done: true, completedAt: at(10, 21) }),
      make({ id: 'da-fare', done: false })
    ];
    assertEqual(T.completedOn(list, '2026-11-10').map(t => t.id), ['sera', 'mattina']);
    assertEqual(T.completedOn(list, '2026-11-09').map(t => t.id), ['ieri-sera']);
  });

  test('storage.sanitizeTask: orario tenuto solo se valido e con un giorno', () => {
    const t = (date, time) => storage.sanitizeTask({ id: 'x', title: 'X', duration: 10, energy: 'low', date, time, done: false, createdAt: 1 }).time;
    assertEqual([t('2026-10-30', '10:00'), t('2026-10-30', '99:99'), t(null, '10:00')], ['10:00', null, null]);
  });
})();
