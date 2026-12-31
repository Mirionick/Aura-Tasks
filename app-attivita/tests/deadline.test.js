/*
 * Test di js/deadline.js (P-021, passo 21.1; specifica in docs/scadenze.md): che cos'è una scadenza, dove finisce l'attività e le
 * frasi che la dicono. "Oggi" è fisso: venerdì 8 gennaio 2027.
 */
(function () {
  'use strict';

  const { test, assert, assertEqual } = window.AuraTest;
  const { deadline: DL, tasks: T, utils, storage } = window.Aura;

  const TODAY = '2027-01-08';
  const day = left => utils.addDays(TODAY, left);
  const daily = { every: 'day' };
  const make = (id, fields = {}) => ({ id, title: id, duration: 30, energy: 'medium', done: false, date: null, time: null, createdAt: 1, ...fields });
  const due = (left, fields = {}) => make('t', { deadline: day(left), ...fields });

  /* ---------- Il campo ---------- */

  test('deadline.of: un giorno vero, e mai in una che si ripete', () => {
    assertEqual([due(3), make('a'), make('a', { deadline: null }), make('a', { deadline: '2027-02-30' }), make('a', { deadline: 'venerdì' }), due(3, { repeat: daily }), null].map(DL.of),
      [day(3), null, null, null, null, null, null]);
  });

  test('deadline.withDeadline: mette il campo, o lo toglie, senza toccare l\'originale', () => {
    const task = make('a');
    assertEqual(DL.withDeadline(task, day(2)).deadline, day(2));
    assert(DL.withDeadline(task, null) === task, 'niente da togliere: la stessa attività');
    const full = due(3);
    assert(!('deadline' in DL.withDeadline(full, null)), 'tolta, il campo non c\'è più');
    assertEqual(full.deadline, day(3));
    assert(!('deadline' in DL.withDeadline({ ...full, repeat: daily }, day(3))), 'una che si ripete non ce l\'ha');
  });

  test('tasks: la scadenza si salva solo se c\'è, e una modifica può metterla, cambiarla e toglierla', () => {
    const input = { title: 'Bollo', duration: 30, energy: 'medium', date: '', time: '' };
    const value = fields => T.validateInput({ ...input, ...fields }).value;
    assertEqual(value({ deadline: day(4) }).deadline, day(4));
    assert(!('deadline' in value({})) && !('deadline' in value({ deadline: '' })) && !('deadline' in value({ deadline: 'boh' })), 'senza, o con un valore che non è un giorno, il campo non c\'è');
    assert(!('deadline' in value({ deadline: day(4), date: TODAY, repeat: daily })), 'con una ripetizione no');
    const task = T.createTask(value({ deadline: day(4) }), 5);
    assertEqual([task.deadline, task.date], [day(4), null]);
    assert(!('deadline' in T.createTask(value({}), 5)));

    const change = fields => T.updateTask([task], task.id, { ...T.editableFields(task), ...fields });
    assertEqual(change({ deadline: day(9) }).tasks[0].deadline, day(9));
    const without = change({ deadline: null });
    assert(without.changed && !('deadline' in without.tasks[0]), 'tolta');
    const undone = T.updateTask(without.tasks, task.id, T.editableFields(task)).tasks[0];
    assertEqual(undone.deadline, day(4), '«Annulla» la rimette');
    assert(!change({}).changed, 'niente di nuovo');
    assert(!('deadline' in change({ date: TODAY, repeat: daily }).tasks[0]), 'se comincia a ripetersi la perde');
  });

  test('storage: una scadenza che non è un giorno se ne va, e l\'attività resta', () => {
    const load = task => storage.sanitizeTask(task);
    assertEqual([load(due(3)).deadline, load(due(-300)).deadline], [day(3), day(-300)]);
    [{ deadline: '2027-02-30' }, { deadline: 7 }, { deadline: null }, { deadline: day(3), date: TODAY, repeat: daily }].forEach(fields => {
      const task = load(make('a', fields));
      assert(task && !('deadline' in task), JSON.stringify(fields));
    });
  });

  /* ---------- Dove finisce ---------- */

  test('deadline.isNear: senza un giorno suo, da domani ai prossimi sette giorni', () => {
    assertEqual([-1, 0, 1, 7, 8].map(left => DL.isNear(due(left), TODAY)), [false, false, true, true, false]);
    assertEqual([due(3, { done: true }), due(3, { date: day(1) }), due(3, { date: day(3) }), make('a')].map(task => DL.isNear(task, TODAY)), [false, false, false, false],
      'completata, con un giorno suo, fatta proprio l\'ultimo giorno, senza scadenza');
    assert(DL.isNear(due(3, { date: day(3), time: '12:00' }), TODAY), 'con l\'ora della scadenza sì: «entro lunedì alle 12»');
  });

  test('deadline.isTimed: l\'ora è della scadenza finché quel giorno non arriva', () => {
    const at = (left, fields) => DL.isTimed(due(left, { date: day(left), time: '12:00', ...fields }), TODAY);
    assertEqual([at(3), at(20), at(0), at(-1), at(3, { date: day(1) }), at(3, { time: null }), at(3, { done: true })], [true, true, false, false, false, false, false]);
  });

  test('Focus: sotto «Oggi» le prossime scadenze, dalla più vicina, e poi quelle senza data', () => {
    const tasks = [due(7, { id: 'sette' }), make('libera'), due(1, { id: 'domani' }), due(8, { id: 'otto' }), make('oggi', { date: TODAY }), due(3, { id: 'tre' }), due(3, { id: 'ora', date: day(3), time: '12:00' }),
      due(5, { id: 'prevista', date: day(2) })];
    const sections = T.groupTasks(tasks, TODAY).sections.filter(section => T.TAB_SECTIONS.focus.includes(section.key));
    assertEqual(sections.map(section => [section.title, section.tasks.map(task => task.id)]),
      [['Oggi', ['oggi']], ['In scadenza', ['domani', 'ora', 'tre', 'sette']], ['Senza data', ['libera', 'otto']]]);
    assertEqual([tasks[2], tasks[6], tasks[7], tasks[3]].map(task => T.tabOf(task, TODAY)), ['focus', 'focus', 'agenda', 'focus']);
  });

  test('deadline.settle: arrivato l\'ultimo giorno, una senza data è di quel giorno', () => {
    const tasks = [due(0, { id: 'oggi' }), due(-2, { id: 'passata' }), due(1, { id: 'domani' }), due(0, { id: 'fatta', done: true }), due(0, { id: 'sua', date: day(4) }), make('libera')];
    const settled = DL.settle(tasks, TODAY);
    assertEqual(settled.map(task => task.date), [TODAY, day(-2), null, null, day(4), null]);
    assertEqual(settled[0].deadline, TODAY, 'la scadenza resta');
    assert(DL.settle(settled, TODAY) === settled, 'rifarlo non cambia niente: lo stesso elenco');
    assert(tasks[0].date === null, 'l\'originale non cambia');
    assertEqual(DL.settle(tasks, day(1)).map(task => task.date), [TODAY, day(-2), day(1), null, day(4), null], 'il giorno dopo tocca a quella di domani');
  });

  test('deadline.keptAt: spostata senza data, quella di oggi o passata se ne va', () => {
    assertEqual([DL.keptAt(due(3), null, TODAY), DL.keptAt(due(0), null, TODAY), DL.keptAt(due(-4), null, TODAY)], [day(3), null, null]);
    assertEqual([DL.keptAt(due(0), day(2), TODAY), DL.keptAt(due(-4), TODAY, TODAY), DL.keptAt(make('a'), null, TODAY)], [TODAY, day(-4), null], 'con un giorno resta');
  });

  test('deadline.byDeadline e isLast: dalla più vicina, e in fondo chi non ce l\'ha', () => {
    const tasks = [make('a'), due(5, { id: 'b' }), due(-1, { id: 'c' }), make('d'), due(5, { id: 'e' })];
    const order = tasks.slice().sort(DL.byDeadline((x, y) => y.id.localeCompare(x.id))).map(task => task.id);
    assertEqual(order.join(''), 'cebda', 'a parità vale l\'altro ordine');
    assertEqual([DL.isLast(due(2), day(1)), DL.isLast(due(2), day(2)), DL.isLast(due(2), day(3)), DL.isLast(make('a'), TODAY)], [false, true, true, false]);
  });

  test('deadline.byDay: nel calendario quelle da fare che si fanno in un altro giorno', () => {
    const tasks = [due(3, { id: 'a' }), due(3, { id: 'b', date: TODAY }), due(3, { id: 'c', date: day(3) }), due(3, { id: 'd', done: true }), due(-1, { id: 'e', date: TODAY }), make('f')];
    const days = DL.byDay(tasks);
    assertEqual(Object.keys(days).map(key => [key, days[key].map(task => task.id)]), [[day(3), ['a', 'b']], [day(-1), ['e']]]);
  });

  /* ---------- Le frasi ---------- */

  test('deadline.dayText: «entro venerdì», «scade oggi», «scaduta ieri»', () => {
    const say = left => DL.dayText(day(left), TODAY);
    assertEqual([1, 2, 3, 6, 7, 40].map(say), ['entro domani', 'entro domenica', 'entro lunedì', 'entro giovedì', 'entro ven 15 gen', 'entro mer 17 feb']);
    assertEqual([0, -1, -2, -13, -14, -59, -60, -364, -365].map(say),
      ['scade oggi', 'scaduta ieri', 'scaduta da 2 giorni', 'scaduta da 13 giorni', 'scaduta da 2 settimane', 'scaduta da 8 settimane', 'scaduta da 2 mesi', 'scaduta da 12 mesi', 'scaduta da più di un anno']);
    assertEqual([3, 0, -1].map(left => DL.aloneText(due(left), TODAY)).concat(DL.aloneText(make('a'), TODAY)), ['Scade lunedì', 'Scade oggi', 'Scaduta ieri', '']);
  });

  test('deadline.chip: la bandierina dice le parole e, con il colore, quanto manca', () => {
    const chip = (left, fields, withTime) => { const found = DL.chip(due(left, fields), TODAY, withTime); return found && [found.text, found.tone]; };
    assertEqual([chip(20), chip(3), chip(2), chip(1), chip(0), chip(-1)],
      [['entro gio 28 gen', ''], ['entro lunedì', ''], ['entro domenica', 'soon'], ['entro domani', 'soon'], ['scade oggi', 'soon'], ['scaduta ieri', 'late']]);
    assertEqual([chip(3, { date: day(1) }), chip(3, { date: day(4) }), chip(0, { date: day(4) })], [['entro lunedì', ''], ['scade prima, lunedì', 'late'], ['scade oggi', 'late']], 'il giorno scelto viene prima, o dopo');
    assertEqual([chip(3, { date: day(3), time: '12:00' }, true), chip(3, { date: day(3), time: '12:00' }), chip(0, { date: TODAY, time: '12:00' }, true)],
      [['entro lunedì alle 12:00', ''], ['entro lunedì', ''], ['scade oggi', 'soon']], 'con l\'ora, solo quando è della scadenza');
    assertEqual([chip(3, { done: true }), DL.chip(make('a'), TODAY)], [null, null]);
  });

  test('deadline.besideText e label: accanto a un giorno, e nel foglio', () => {
    assertEqual([DL.besideText(due(3, { date: day(1) }), TODAY), DL.besideText(due(3, { date: day(4) }), TODAY), DL.besideText(make('a', { date: day(1) }), TODAY)], ['entro lunedì', 'dopo la scadenza', '']);
    assertEqual([DL.label('', TODAY), DL.label(TODAY, TODAY), DL.label(day(1), TODAY), DL.label(day(7), TODAY)], ['Nessuna', 'Oggi', 'Domani', 'Ven 15 gen']);
  });

  test('deadline.moveNote e manyNote: l\'avviso dice se il giorno nuovo viene dopo, o se la perde', () => {
    assertEqual([DL.moveNote(due(3), day(4), TODAY), DL.moveNote(due(3), day(3), TODAY), DL.moveNote(due(3), null, TODAY), DL.moveNote(due(8), null, TODAY), DL.moveNote(due(0), null, TODAY), DL.moveNote(due(-3), day(1), TODAY), DL.moveNote(make('a'), day(1), TODAY)],
      [' · scade lunedì', '', ' · scade lunedì', '', ' · senza più scadenza', '', '']);
    const many = (tasks, date) => DL.manyNote(tasks, date, TODAY);
    assertEqual([many([due(3), make('a')], day(4)), many([due(3), due(2)], day(4)), many([due(3)], day(1)), many([due(0), due(-1), due(4)], null)], ['1 scade prima', '2 scadono prima', '', '2 senza più scadenza']);
  });

  test('deadline.dayRow e cellText: in Agenda, il giorno in cui scade', () => {
    const row = (left, fields) => { const { title, note } = DL.dayRow(due(left, { title: 'Bollo', ...fields }), TODAY); return title + ' | ' + note; };
    assertEqual([row(3), row(3, { date: day(1) }), row(3, { date: day(9) }), row(3, { date: day(-1) }), row(-1, { date: TODAY })],
      ['Scade: Bollo | Ancora senza un giorno', 'Scade: Bollo | In programma per domani', 'Scade: Bollo | In programma per dom 17 gen, dopo la scadenza', 'Scade: Bollo | È in ritardo', 'Scaduta: Bollo | In programma per oggi, dopo la scadenza']);
    assertEqual([DL.cellText(1, false), DL.cellText(2, false), DL.cellText(1, true), DL.cellText(3, true)], ['scade un\'attività', 'scadono 2 attività', 'è scaduta un\'attività', 'sono scadute 3 attività']);
  });

  test('deadline.lateHint: sotto «Quando», solo se il giorno viene dopo', () => {
    assertEqual([DL.lateHint(day(4), day(3), TODAY), DL.lateHint(day(3), day(3), TODAY), DL.lateHint('', day(3), TODAY), DL.lateHint(day(4), '', TODAY), DL.lateHint(TODAY, day(-1), TODAY)],
      ['Viene dopo la scadenza, che è lunedì.', '', '', '', '']);
  });

  test('deadline.presets: domani, tra una settimana e la fine del mese, sempre tre giorni diversi', () => {
    const days = today => DL.presets(today).map(({ key, day: iso }) => key + ' ' + iso);
    assertEqual(days(TODAY), ['tomorrow 2027-01-09', 'week 2027-01-15', 'month 2027-01-31']);
    assertEqual(days('2027-01-30'), ['tomorrow 2027-01-31', 'week 2027-02-06', 'month 2027-02-28'], 'la fine del mese è già domani: quella del prossimo');
    assertEqual(days('2027-01-31'), ['tomorrow 2027-02-01', 'week 2027-02-07', 'month 2027-02-28']);
    assertEqual(days('2026-12-31'), ['tomorrow 2027-01-01', 'week 2027-01-07', 'month 2027-01-31']);
    for (let today = '2026-12-01'; today < '2028-03-02'; today = utils.addDays(today, 1)) {
      const all = DL.presets(today).map(item => item.day);
      assert(all.every(iso => iso > today) && all[0] < all[1] && all[0] < all[2], today + ': ' + all.join(' '));
    }
  });
})();
