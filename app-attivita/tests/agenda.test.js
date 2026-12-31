/* Test della logica pura dell'Agenda a calendario: js/agenda.js (P-003, passo 3.2). */
(function () {
  'use strict';

  const { test, assert, assertEqual } = window.AuraTest;
  const { agenda: A, storage, utils } = window.Aura;

  const TODAY = '2026-11-19'; // giovedì
  let seq = 0;

  // Attività di prova con tutti i campi; `overrides` cambia solo quelli che servono.
  function make(overrides) {
    seq += 1;
    return {
      id: 'ag-' + seq,
      title: 'Prova ' + seq,
      duration: 30,
      energy: 'medium',
      date: null,
      time: null,
      done: false,
      createdAt: seq,
      completedAt: null,
      pointsAwarded: null,
      ...overrides
    };
  }

  // Quanti giorni ha il mese 'YYYY-MM'.
  function daysIn(month) {
    const [y, m] = month.split('-').map(Number);
    return new Date(y, m, 0).getDate();
  }

  // Controlli comuni di una griglia: righe da 7, giorni del mese tutti presenti e in fila, ognuno sotto il suo giorno della settimana.
  function checkGrid(month) {
    const weeks = A.monthWeeks(month);
    weeks.forEach((row, i) => assertEqual(row.length, 7, month + ', riga ' + (i + 1)));
    const days = [].concat(...weeks).filter(Boolean);
    const expected = Array.from({ length: daysIn(month) }, (_, i) => month + '-' + String(i + 1).padStart(2, '0'));
    assertEqual(days, expected, month + ': tutti i giorni, in fila');
    weeks.forEach(row => row.forEach((day, column) => {
      if (day) assertEqual((utils.parseISODate(day).getDay() + 6) % 7, column, day + ' nella colonna giusta');
    }));
    return weeks;
  }

  /* ---------- Mesi e settimane ---------- */

  test('agenda.monthWeeks: mesi di 4, 5 e 6 righe, con i giorni degli altri mesi vuoti', () => {
    const feb = checkGrid('2027-02'); // comincia di lunedì e ha 28 giorni
    assertEqual(feb.length, 4, 'febbraio 2027');
    assertEqual([feb[0][0], feb[3][6]], ['2027-02-01', '2027-02-28']);
    const oct = checkGrid('2026-10');
    assertEqual(oct.length, 5, 'ottobre 2026');
    assertEqual(oct[0], [null, null, null, '2026-10-01', '2026-10-02', '2026-10-03', '2026-10-04']);
    assertEqual(oct[4][6], null, 'domenica 1 novembre resta vuota');
    const nov = checkGrid('2026-11'); // comincia di domenica e ha 30 giorni
    assertEqual(nov.length, 6, 'novembre 2026');
    assertEqual(nov[0], [null, null, null, null, null, null, '2026-11-01']);
    assertEqual(nov[5], ['2026-11-30', null, null, null, null, null, null]);
  });

  test('agenda.monthWeeks: febbraio bisestile e tutti i mesi del 2026', () => {
    const leap = checkGrid('2028-02');
    assertEqual(leap.length, 5);
    assertEqual(leap[4], ['2028-02-28', '2028-02-29', null, null, null, null, null]);
    for (let m = 1; m <= 12; m++) checkGrid('2026-' + String(m).padStart(2, '0'));
  });

  test('agenda.monthWeeks e weekOf: i giorni del cambio d\'ora restano in fila', () => {
    // In Italia l'ora legale finisce il 25 ottobre 2026 e comincia il 28 marzo 2027 (due domeniche).
    const march = checkGrid('2027-03');
    assertEqual(march[3][6], '2027-03-28');
    assertEqual(march[4].slice(0, 3), ['2027-03-29', '2027-03-30', '2027-03-31']);
    assertEqual(A.weekOf('2026-10-25'), ['2026-10-19', '2026-10-20', '2026-10-21', '2026-10-22', '2026-10-23', '2026-10-24', '2026-10-25']);
    assertEqual(A.weekOf('2027-03-29')[0], '2027-03-29');
    assertEqual(A.mondayOf('2027-03-28'), '2027-03-22');
  });

  test('agenda.mondayOf, weekOf e addMonths: settimane da lunedì, anche a cavallo di mesi e anni', () => {
    assertEqual(A.mondayOf('2026-11-16'), '2026-11-16', 'lunedì');
    assertEqual(A.mondayOf('2026-11-22'), '2026-11-16', 'domenica');
    assertEqual(A.weekOf(TODAY), ['2026-11-16', '2026-11-17', '2026-11-18', '2026-11-19', '2026-11-20', '2026-11-21', '2026-11-22']);
    assertEqual(A.weekOf('2026-12-31'), ['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03']);
    assertEqual(A.addMonths('2026-12', 1), '2027-01');
    assertEqual(A.addMonths('2026-01', -1), '2025-12');
    assertEqual(A.addMonths('2026-11', 14), '2028-01');
    assert(A.isMonth('2026-11') && !A.isMonth('2026-13') && !A.isMonth('2026-1') && !A.isMonth(null), 'isMonth');
  });

  /* ---------- Calendario ---------- */

  test('agenda.calendar: puntini (al massimo tre, del colore dell\'energia, rossi nei giorni passati), oggi e giorno scelto', () => {
    const tasks = [
      make({ date: TODAY, time: '15:00', energy: 'high' }),
      make({ date: TODAY, energy: 'low' }),
      make({ date: TODAY, time: '09:00', energy: 'low' }),
      make({ date: TODAY, time: '11:00', energy: 'medium' }),
      make({ date: '2026-11-17', energy: 'high' }),
      make({ date: '2026-11-17', energy: 'low' }),
      make({ date: '2026-11-20', done: true, completedAt: 5 }),
      make({ date: null })
    ];
    const cal = A.calendar(tasks, { mode: 'month', month: '2026-11', selected: '2026-11-17' }, TODAY);
    assertEqual(cal.month, '2026-11');
    assertEqual(cal.rows.length, 6);
    const cells = [].concat(...cal.rows).filter(Boolean);
    const at = date => cells.find(cell => cell.date === date);
    assertEqual(at(TODAY), { date: TODAY, day: 19, isToday: true, isSelected: false, isPast: false, count: 4, dots: ['low', 'medium', 'high'], due: 0, returns: 0, rest: null }, 'oggi: in ordine d\'ora');
    assertEqual(at('2026-11-17'), { date: '2026-11-17', day: 17, isToday: false, isSelected: true, isPast: true, count: 2, dots: ['late', 'late'], due: 0, returns: 0, rest: null });
    assertEqual([at('2026-11-20').count, at('2026-11-20').dots], [0, []], 'le completate non hanno puntini');
    assertEqual(cal.rows[0].slice(0, 6), [null, null, null, null, null, null], 'i giorni di ottobre restano vuoti');
  });

  test('agenda.calendar: i giorni di vacanza, in ogni riga con il primo e l\'ultimo della striscia', () => {
    const resting = new Set(['2026-11-20', '2026-11-21', '2026-11-22', '2026-11-23', '2026-11-30', '2026-12-01']);
    const cal = A.calendar([], { mode: 'month', month: '2026-11', selected: TODAY }, TODAY, {}, resting);
    const marks = row => row.map(cell => (!cell || !cell.rest ? '-' : cell.rest.first && cell.rest.last ? 'o' : cell.rest.first ? '(' : cell.rest.last ? ')' : '='));
    assertEqual(cal.rows.slice(3).map(row => marks(row).join('')), ['----(=)', 'o------', 'o------'], 'da venerdì a lunedì, e l\'ultimo giorno del mese');
    assertEqual(marks(A.calendar([], { mode: 'week', month: '2026-11', selected: '2026-12-01' }, TODAY, {}, resting).rows[0]).join(''), '()-----');
  });

  test('agenda.calendar: la vista settimana è la settimana del giorno scelto, con tutti e sette i giorni', () => {
    const week = A.calendar([], { mode: 'week', month: '2026-12', selected: '2026-12-31' }, TODAY);
    assertEqual(week.rows.length, 1);
    assertEqual(week.rows[0].map(cell => cell.date), A.weekOf('2026-12-31'));
    assertEqual(week.month, '2026-12', 'il titolo è il mese del giorno scelto');
    assertEqual(week.rows[0][3].isSelected, true);
  });

  /* ---------- Le prossime volte delle attività che si ripetono (P-005, passo 5.3) ---------- */

  const HORIZON = '2027-01-14'; // 8 settimane dopo giovedì 19 novembre 2026
  const datesOf = (returns, id) => Object.keys(returns).filter(day => returns[day].some(task => task.id === id)).sort();

  test('agenda.returnsByDay: i giorni in cui torna una serie, dalla volta da fare fino a 8 settimane da oggi', () => {
    const gym = make({ title: 'Palestra', date: TODAY, time: '18:00', repeat: { every: 'week', days: [1, 4] }, seriesId: 's-gym' });
    const returns = A.returnsByDay([gym], TODAY);
    const days = datesOf(returns, gym.id);
    assertEqual(days.length, 16, 'lunedì e giovedì per 8 settimane');
    assertEqual([days[0], days[1], days[days.length - 1]], ['2026-11-23', '2026-11-26', HORIZON], 'da lunedì prossimo, fino al limite compreso');
    assert(days.every(day => [1, 4].includes(window.Aura.repeat.weekdayOf(day))), 'solo lunedì e giovedì');
    assertEqual(returns['2026-11-23'], [gym], 'la volta da fare della serie');
    const longer = datesOf(A.returnsByDay([gym], TODAY, '2027-01-21'), gym.id);
    assertEqual([longer.length, ...longer.slice(-3)], [18, HORIZON, '2027-01-18', '2027-01-21'],
      'con un limite passato (il giorno del piano di «Organizza»), fino a quello');
  });

  test('agenda.returnsByDay: come dopo il completamento, una volta in ritardo torna da domani, una futura dopo il suo giorno', () => {
    const late = make({ title: 'Acqua alle piante', date: '2026-11-17', repeat: { every: 'day' }, seriesId: 's-late' });
    const ahead = make({ title: 'Affitto', date: '2026-11-30', repeat: { every: 'month', day: 31 }, seriesId: 's-rent' });
    const returns = A.returnsByDay([late, ahead], TODAY);
    const daily = datesOf(returns, late.id);
    assertEqual([daily[0], daily.length], ['2026-11-20', 56], 'ogni giorno da domani, 56 giorni');
    assertEqual(datesOf(returns, ahead.id), ['2026-12-31'], 'il 31 dopo il 30 novembre; il 31 gennaio è oltre le 8 settimane');
    assert(Object.keys(returns).every(day => day > TODAY), 'mai oggi né un giorno passato');
  });

  test('agenda.returnsByDay: «ogni 2 settimane», «ogni 10 giorni» e «ogni anno» tornano solo nei loro giorni', () => {
    const bins = make({ title: 'Vetro', date: '2026-11-17', repeat: { every: 'week', days: [2, 5], step: 2 }, seriesId: 's-bins' });
    const grass = make({ title: 'Erba', date: '2026-11-21', repeat: { every: 'day', step: 10 }, seriesId: 's-grass' });
    const eve = make({ title: 'Cenone', date: '2025-12-24', repeat: { every: 'month', day: 24, step: 12, month: 12 }, seriesId: 's-eve' });
    const returns = A.returnsByDay([bins, grass, eve], TODAY);
    assertEqual(datesOf(returns, bins.id), ['2026-11-20', '2026-12-01', '2026-12-04', '2026-12-15', '2026-12-18', '2026-12-29', '2027-01-01', '2027-01-12'],
      'quella di martedì è in ritardo: venerdì, poi una settimana sì e una no');
    assertEqual(datesOf(returns, grass.id), ['2026-12-01', '2026-12-11', '2026-12-21', '2026-12-31', '2027-01-10']);
    assertEqual(datesOf(returns, eve.id), ['2026-12-24'], 'una volta sola, e quella dell\'anno dopo è lontana');
    assertEqual(A.returnSpoken(bins), 'Torna: Vetro, ogni 2 settimane, il martedì e il venerdì. Apri quella da fare');
  });

  test('agenda.returnsByDay: niente per le completate, quelle senza regola e le serie ferme; in ordine d\'ora', () => {
    const tasks = [
      make({ title: 'Fatta', date: TODAY, done: true, completedAt: 1, repeat: { every: 'day' }, seriesId: 's-done' }),
      make({ title: 'Una volta', date: '2026-11-20' }),
      make({ title: 'Senza ora', date: TODAY, repeat: { every: 'week', days: [5] }, seriesId: 's-a' }),
      make({ title: 'Sera', date: TODAY, time: '21:00', repeat: { every: 'week', days: [5] }, seriesId: 's-b' }),
      make({ title: 'Mattina', date: TODAY, time: '07:30', repeat: { every: 'week', days: [5] }, seriesId: 's-c' })
    ];
    const returns = A.returnsByDay(tasks, TODAY);
    assertEqual(returns['2026-11-20'].map(task => task.title), ['Mattina', 'Sera', 'Senza ora'], 'prima quelle con l\'ora, in ordine');
    assert(Object.values(returns).every(list => list.every(task => !task.done && task.repeat)), 'solo volte da fare con una regola');
    assertEqual(A.returnsByDay([], TODAY), {});
  });

  test('agenda.returnsByDay: due volte da fare nella stessa serie, si parte dalla più avanti; mai sopra un\'attività della serie', () => {
    const first = make({ title: 'Yoga', date: '2026-11-20', repeat: { every: 'day' }, seriesId: 's-yoga' });
    const second = make({ title: 'Yoga', date: '2026-11-22', repeat: { every: 'day' }, seriesId: 's-yoga' });
    const loose = make({ title: 'Yoga', date: '2026-11-24', seriesId: 's-yoga' }); // tolta dalla serie con «Annulla»: senza regola
    const returns = A.returnsByDay([first, second, loose], TODAY);
    const days = Object.keys(returns).sort();
    assertEqual(days[0], '2026-11-23', 'dopo la più avanti');
    assert(!days.includes('2026-11-24'), 'il 24 c\'è già un\'attività della serie');
    assert(Object.values(returns).every(list => list.length === 1 && list[0] === second), 'una volta sola per giorno, quella più avanti');
  });

  test('agenda.calendar: le caselle contano le serie che tornano; frasi delle righe «Torna: …»', () => {
    const gym = make({ title: 'Palestra', date: TODAY, time: '18:00', repeat: { every: 'week', days: [1, 4] }, seriesId: 's-gym' });
    const run = make({ title: 'Corsa', date: '2026-11-21', repeat: { every: 'week', days: [1] }, seriesId: 's-run' });
    const cal = A.calendar([gym, run], { mode: 'month', month: '2026-11', selected: TODAY }, TODAY);
    const cells = [].concat(...cal.rows).filter(Boolean);
    const at = date => cells.find(cell => cell.date === date);
    assertEqual([at('2026-11-16').returns, at(TODAY).returns, at('2026-11-21').returns, at('2026-11-23').returns, at('2026-11-26').returns],
      [0, 0, 0, 2, 1], 'mai nel passato né oggi; il 21 c\'è la Corsa vera; il 23 tornano tutte e due');
    const label = (date, count, returns) => A.cellLabel({ date, count, returns, isToday: false, isPast: false }, TODAY);
    assertEqual(label('2026-11-26', 0, 1), 'Giovedì 26 novembre, libero, torna un\'attività che si ripete');
    assertEqual(label('2026-11-23', 1, 2), 'Lunedì 23 novembre, 1 attività, tornano 2 attività che si ripetono');
    assertEqual([A.returnText(gym), A.returnText(run)], ['Torna: Palestra\u00a0· 18:00', 'Torna: Corsa']);
    assertEqual(A.returnSpoken(gym), 'Torna: Palestra alle 18:00, ogni lunedì e giovedì. Apri quella da fare');
    assertEqual(A.returnSpoken(make({ title: 'Diario', date: TODAY, repeat: { every: 'week', days: [1, 2, 3, 4, 5] } })),
      'Torna: Diario, dal lunedì al venerdì. Apri quella da fare');
  });

  test('agenda.navigate: nel mese il primo giorno (o oggi, nel mese di oggi); nella settimana 7 giorni', () => {
    assertEqual(A.navigate({ mode: 'month', month: '2026-11', selected: TODAY }, 1, TODAY), { month: '2026-12', selected: '2026-12-01' });
    assertEqual(A.navigate({ mode: 'month', month: '2026-12', selected: '2026-12-01' }, -1, TODAY), { month: '2026-11', selected: TODAY });
    assertEqual(A.navigate({ mode: 'month', month: '2027-01', selected: '2027-01-01' }, -2, TODAY), { month: '2026-11', selected: TODAY });
    assertEqual(A.navigate({ mode: 'week', month: '2026-11', selected: '2026-11-26' }, 1, TODAY), { month: '2026-12', selected: '2026-12-03' });
    assertEqual(A.navigate({ mode: 'week', month: '2026-11', selected: TODAY }, -1, TODAY), { month: '2026-11', selected: '2026-11-12' });
  });

  /* ---------- Il giorno scelto ---------- */

  test('agenda.dayTasks: senza orario e con orario; le completate solo nei giorni passati, anche quelle senza giorno', () => {
    const doneAt = new Date(2026, 10, 17, 18, 0).getTime();
    const a = make({ date: '2026-11-17', time: '10:00' });
    const b = make({ date: '2026-11-17', done: true, completedAt: doneAt });
    const c = make({ date: null, done: true, completedAt: doneAt }); // completata il 17, senza giorno
    const d = make({ date: '2026-11-17' });
    const e = make({ date: '2026-11-17', time: '08:30', done: true, completedAt: doneAt });
    const f = make({ date: TODAY, time: '09:00' });
    const g = make({ date: TODAY, done: true, completedAt: Date.now() });
    const h = make({ date: '2026-11-25', time: '12:00', done: true, completedAt: doneAt }); // fatta in anticipo
    const tasks = [a, b, c, d, e, f, g, h];

    const past = A.dayTasks(tasks, '2026-11-17', TODAY);
    assertEqual(past.untimed.map(t => t.id), [d.id, b.id, c.id], 'prima le da fare, poi le completate');
    assertEqual(past.timed.map(t => t.id), [e.id, a.id], 'in ordine d\'ora');
    assertEqual([past.openCount, past.openMinutes, past.doneCount], [2, 60, 3]);

    const today = A.dayTasks(tasks, TODAY, TODAY);
    assertEqual([today.untimed.length, today.timed.map(t => t.id), today.doneCount], [0, [f.id], 0], 'oggi le completate stanno in Focus');
    assertEqual(A.dayTasks(tasks, '2026-11-25', TODAY).timed, [], 'un giorno futuro non mostra le completate');
    assertEqual(A.doneDay(c), '2026-11-17');
    assertEqual(A.doneDay(make({ done: true, completedAt: null })), null);
  });

  // Attività di un giorno con orario, per schedule(): [ora, durata, titolo].
  const timed = (day, list) => list.map(([time, duration, title]) => make({ date: day, time, duration, title }));
  const kinds = rows => rows.map(row => row.kind === 'task' ? row.task.title + (row.overlap ? ' ⟂ ' + row.overlap : '')
    : row.kind === 'free' ? 'free ' + A.formatMinutes(row.from) + '-' + A.formatMinutes(row.to) : 'now ' + A.formatMinutes(row.at));

  test('agenda.schedule: spazi liberi di almeno mezz\'ora tra due attività, niente linea dell\'ora fuori da oggi', () => {
    const day = '2026-11-21';
    const now = new Date(2026, 10, 19, 11, 7);
    // C e D sono separate da 20 minuti (niente riga), D ed E da 30 esatti (la riga c'è).
    const list = timed(day, [['09:00', 60, 'A'], ['11:30', 30, 'B'], ['12:00', 45, 'C'], ['13:05', 30, 'D'], ['14:05', 30, 'E']]);
    assertEqual(kinds(A.schedule(list, day, now)), ['A', 'free 10:00-11:30', 'B', 'C', 'D', 'free 13:35-14:05', 'E']);
    assertEqual(kinds(A.schedule(list.slice(0, 1), day, now)), ['A'], 'una sola attività: nessuno spazio libero');
    assertEqual(A.schedule([], day, now), [], 'nessuna attività con orario');
  });

  test('agenda.schedule: con «adesso» in mezzo gli spazi liberi contano da adesso, e la linea sta al suo posto', () => {
    const list = timed(TODAY, [['09:00', 60, 'A'], ['14:00', 30, 'B']]);
    assertEqual(kinds(A.schedule(list, TODAY, new Date(2026, 10, 19, 11, 7))), ['A', 'now 11:07', 'free 11:10-14:00', 'B'], 'adesso tra le due');
    assertEqual(kinds(A.schedule(list, TODAY, new Date(2026, 10, 19, 7, 0))), ['now 07:00', 'A', 'free 10:00-14:00', 'B'], 'adesso prima di tutte');
    assertEqual(kinds(A.schedule(list, TODAY, new Date(2026, 10, 19, 15, 0))), ['A', 'B', 'now 15:00'], 'adesso dopo tutte: lo spazio è già passato');
    assertEqual(kinds(A.schedule(list, TODAY, new Date(2026, 10, 19, 13, 40))), ['A', 'now 13:40', 'B'], 'meno di mezz\'ora da adesso');
    const running = timed(TODAY, [['09:00', 120, 'A'], ['14:00', 30, 'B']]);
    assertEqual(kinds(A.schedule(running, TODAY, new Date(2026, 10, 19, 10, 0))), ['A', 'now 10:00', 'free 11:00-14:00', 'B'], 'adesso dentro un\'attività');
    const rows = A.schedule(list, TODAY, new Date(2026, 10, 19, 11, 7));
    assertEqual([rows[1].at, rows[2].from, rows[2].to], [667, 670, 840], 'orari in minuti dalla mezzanotte');
  });

  test('agenda.schedule: sovrapposizioni (con l\'attività che finisce più tardi) e attività che finisce dopo mezzanotte', () => {
    const day = '2026-11-21';
    const now = new Date(2026, 10, 19, 8, 0);
    const list = timed(day, [['09:00', 180, 'Riunione'], ['10:00', 30, 'Telefonata'], ['11:00', 30, 'Email'], ['12:30', 30, 'Pranzo']]);
    assertEqual(kinds(A.schedule(list, day, now)), ['Riunione', 'Telefonata ⟂ Riunione', 'Email ⟂ Riunione', 'free 12:00-12:30', 'Pranzo']);
    const same = timed(day, [['10:00', 30, 'Uno'], ['10:00', 15, 'Due']]);
    assertEqual(kinds(A.schedule(same, day, now)), ['Uno', 'Due ⟂ Uno'], 'stessa ora');
    const late = timed(day, [['22:00', 180, 'Film'], ['23:30', 15, 'Tisana']]);
    const rows = A.schedule(late, day, now);
    assertEqual(kinds(rows), ['Film', 'Tisana ⟂ Film'], 'il film finisce dopo mezzanotte');
    assertEqual([rows[0].end, A.formatMinutes(rows[0].end)], [1500, '01:00']);
    const lateToday = timed(TODAY, [['23:00', 90, 'Treno'], ['23:50', 5, 'Arrivo']]);
    assertEqual(kinds(A.schedule(lateToday, TODAY, new Date(2026, 10, 19, 23, 58))), ['Treno', 'Arrivo ⟂ Treno', 'now 23:58']);
  });

  test('agenda.schedule: un giorno passato ha solo le attività, senza spazi liberi né sovrapposizioni', () => {
    const day = '2026-11-17';
    const list = timed(day, [['09:00', 120, 'A'], ['10:00', 30, 'B'], ['15:00', 30, 'C']]);
    assertEqual(kinds(A.schedule(list, day, new Date(2026, 10, 19, 11, 0))), ['A', 'B', 'C']);
  });

  /* ---------- Con una lista scelta (P-013, passo 13.2) ---------- */

  const LAVORO = { id: 'lavoro', name: 'Lavoro', color: 'blue', createdAt: 1 };
  // Come timed(), con la lista: [ora, durata, titolo, è di «Lavoro»]
  const mixed = (day, list) => list.map(([time, duration, title, mine]) => make({ date: day, time, duration, title, ...(mine ? { list: 'lavoro' } : {}) }));

  test('agenda.schedule con una lista scelta: solo le sue righe e la linea dell\'ora, mai uno spazio libero', () => {
    const list = mixed(TODAY, [['09:00', 60, 'A', true], ['11:30', 30, 'Dentista'], ['14:00', 30, 'B', true], ['16:00', 30, 'Treno']]);
    const at = (h, m) => new Date(2026, 10, 19, h, m);
    assertEqual(kinds(A.schedule(list, TODAY, at(8, 0), LAVORO)), ['now 08:00', 'A', 'B'], 'le 10:00 non sono libere: c\'è il dentista');
    assertEqual(kinds(A.schedule(list, TODAY, at(11, 7), LAVORO)), ['A', 'now 11:07', 'B'], 'la linea sta al suo posto anche se dopo di lei viene il dentista');
    assertEqual(kinds(A.schedule(list, TODAY, at(15, 0), LAVORO)), ['A', 'B', 'now 15:00']);
    assertEqual(kinds(A.schedule(list, TODAY, at(8, 0))), ['now 08:00', 'A', 'free 10:00-11:30', 'Dentista', 'free 12:00-14:00', 'B', 'free 14:30-16:00', 'Treno'], 'senza, come sempre');
    assertEqual(kinds(A.schedule(mixed('2026-11-17', [['09:00', 60, 'A', true], ['09:30', 30, 'Dentista']]), '2026-11-17', at(8, 0), LAVORO)), ['A'], 'un giorno passato');
  });

  test('agenda.schedule con una lista scelta: una sovrapposizione si dice anche se l\'altra attività non si vede', () => {
    const day = '2026-11-21';
    const now = new Date(2026, 10, 19, 8, 0);
    const rows = (...list) => kinds(A.schedule(mixed(day, list), day, now, LAVORO));
    assertEqual(rows(['09:00', 60, 'Dentista'], ['09:30', 30, 'Riunione', true]), ['Riunione ⟂ Dentista'], 'l\'altra comincia prima');
    assertEqual(rows(['09:00', 60, 'Riunione', true], ['09:30', 30, 'Dentista']), ['Riunione ⟂ Dentista'], 'l\'altra comincia dopo');
    assertEqual(rows(['09:00', 60, 'Riunione', true], ['10:00', 30, 'Dentista']), ['Riunione'], 'una finisce quando comincia l\'altra');
    assertEqual(rows(['09:00', 60, 'Riunione', true], ['09:30', 30, 'Telefonata', true]), ['Riunione', 'Telefonata ⟂ Riunione'], 'se si vedono tutte e due, come sempre');
  });

  test('agenda: con una lista scelta un giorno senza le sue attività non si dice libero', () => {
    assertEqual(A.emptyText(TODAY, TODAY, LAVORO), 'Niente in «Lavoro» per oggi.');
    assertEqual(A.emptyText('2026-11-20', TODAY, LAVORO), 'Niente in «Lavoro» per domani.');
    assertEqual(A.emptyText('2026-11-18', TODAY, LAVORO), 'Niente in «Lavoro» in questo giorno.');
    const cell = { date: '2026-11-21', count: 0, isToday: false, isPast: false };
    assertEqual([A.cellLabel(cell, TODAY, LAVORO), A.cellLabel(cell, TODAY)], ['Sabato 21 novembre, nessuna attività', 'Sabato 21 novembre, libero']);
    const none = { openCount: 0, openMinutes: 0, doneCount: 0 };
    assertEqual([A.columnInfo(none, '2026-11-21', TODAY, LAVORO), A.columnInfo(none, '2026-11-21', TODAY)], ['Nessuna attività', 'Libero']);
  });

  test('agenda.outside: quante attività di quei giorni restano fuori dalla lista scelta', () => {
    const doneAt = new Date(2026, 10, 17, 18, 0).getTime();
    const tasks = mixed(TODAY, [['09:00', 60, 'A', true], ['11:30', 30, 'Dentista']]).concat(
      make({ date: TODAY }), make({ date: '2026-11-20' }), make({ date: '2026-11-17', done: true, completedAt: doneAt }), make({ date: null }),
      make({ date: TODAY, done: true, completedAt: Date.now() })
    );
    assertEqual(A.outside(tasks, [TODAY], TODAY, LAVORO), 2, 'da fare quel giorno');
    assertEqual(A.outside(tasks, ['2026-11-17'], TODAY, LAVORO), 1, 'in un giorno passato anche le completate, come nella lista');
    assertEqual(A.outside(tasks, A.weekOf(TODAY), TODAY, LAVORO), 4, 'la settimana, da lunedì 16 a domenica 22');
    assertEqual(A.outside(tasks, [TODAY], TODAY, null), 0, 'senza una lista scelta si vedono tutte');
  });

  /* ---------- Sotto il giorno scelto ---------- */

  test('agenda.upcoming e unplanned: da domani in poi tranne il giorno scelto; senza giorno in ordine di creazione', () => {
    const t1 = make({ date: '2026-11-25', time: '10:00' });
    const t2 = make({ date: '2026-11-20' });
    const t3 = make({ date: '2026-11-20', time: '08:00' });
    const t4 = make({ date: '2026-11-22' });
    const t5 = make({ date: TODAY });
    const t6 = make({ date: '2026-11-17' });
    const t7 = make({ date: '2026-11-30', done: true, completedAt: 5 });
    const u2 = make({ createdAt: 50 });
    const u1 = make({ createdAt: 10 });
    const u3 = make({ createdAt: 20, done: true, completedAt: 5 });
    const tasks = [t1, t2, t3, t4, t5, t6, t7, u2, u1, u3];
    assertEqual(A.upcoming(tasks, TODAY, TODAY).map(t => t.id), [t3.id, t2.id, t4.id, t1.id], 'in ordine di data e ora');
    assertEqual(A.upcoming(tasks, TODAY, '2026-11-20').map(t => t.id), [t4.id, t1.id], 'senza quelle del giorno scelto');
    assertEqual(A.unplanned(tasks).map(t => t.id), [u1.id, u2.id]);
  });

  test('agenda.upcomingDays: un gruppo per giorno, nello stesso ordine, e il nome del mese dove ne comincia uno nuovo (P-012)', () => {
    const on = (date, time = null) => make({ date, time });
    const groups = list => A.upcomingDays(list, TODAY).map(day => [day.date, day.tasks.map(t => t.id), day.month]);
    const [a, b, c, d, e, f, g] = [on('2026-11-20', '08:00'), on('2026-11-20'), on('2026-11-30'), on('2026-12-01'), on('2026-12-31'), on('2027-01-01'), on('2027-12-01')];
    const list = A.upcoming([g, f, e, d, c, b, a], TODAY, TODAY);
    assertEqual(groups(list), [
      ['2026-11-20', [a.id, b.id], null],
      ['2026-11-30', [c.id], null],
      ['2026-12-01', [d.id], '2026-12'],
      ['2026-12-31', [e.id], null],
      ['2027-01-01', [f.id], '2027-01'],
      ['2027-12-01', [g.id], '2027-12']
    ], 'nel mese di oggi niente nome; poi solo al primo giorno di ogni mese');
    assertEqual(list.map(t => t.id), [a, b, c, d, e, f, g].map(t => t.id), 'l\'elenco ricevuto non cambia');
    assertEqual(groups([]), []);
    // Lo stesso mese di un altro anno è un altro mese
    assertEqual(groups([on('2027-11-19')]).map(day => day[2]), ['2027-11']);
    assertEqual([A.nextName('2026-11-20', TODAY), A.nextName('2026-11-21', TODAY), A.nextName('2027-01-05', TODAY)], ['Domani', 'Sab', 'Mar']);
    assertEqual(A.nextName('2027-01-01', '2026-12-31'), 'Domani', 'anche a cavallo dell\'anno');
  });

  test('agenda: le frasi di «La tua giornata», dove le attività senza ora stanno in una riga (P-012)', () => {
    const day = tasks => A.dayTasks(tasks, TODAY, TODAY);
    const timed = [make({ date: TODAY, time: '09:00', duration: 60 }), make({ date: TODAY, time: '18:30', duration: 95 })];
    const loose = [make({ date: TODAY, duration: 90 }), make({ date: TODAY, duration: 45 })];
    assertEqual(A.timedInfo(day(timed.concat(loose))), '2 con l\'ora · 2 h 35 min');
    assertEqual(A.timedInfo(day(loose)), '', 'niente con l\'ora, niente numeri');
    assertEqual(A.looseText(day(timed.concat(loose))), { title: '2 attività senza ora', text: '2 h 15 min · qui accanto' });
    assertEqual(A.looseText(day(loose.slice(1)), true), { title: '1 attività senza ora', text: '45 min · qui accanto' }, 'quelle di oggi vengono prima di quelle in ritardo');
    assertEqual(A.looseText(day(loose), false, { id: 'lavoro', name: 'Lavoro' }).text, '2 h 15 min', 'con una lista scelta (P-013) accanto non ci sono tutte');
    assertEqual(A.looseText(day(timed)), null, 'tutte con l\'ora: nessuna riga');
    assertEqual(A.looseText(day(timed), true), { title: 'Qualcosa è in ritardo', text: 'Con «Organizza» trova posto oggi' });
    assertEqual(A.noHoursText(false, false, TODAY), A.emptyText(TODAY, TODAY), 'giornata libera');
    assertEqual(A.noHoursText(false, true, TODAY), A.emptyText(TODAY, TODAY), 'libera anche se qualcosa è in ritardo');
    assertEqual(A.noHoursText(true, true, TODAY), 'Niente ha ancora un\'ora. Con «Organizza» Aura mette le attività in fila negli orari liberi.');
    assertEqual(A.noHoursText(true, false, TODAY), 'Oggi niente ha un\'ora precisa: decidi tu quando.');
  });

  test('agenda.isInAgenda e planDate: che cosa si vede nell\'Agenda, e mai un giorno passato per «Metti a…»', () => {
    const doneAt = new Date(2026, 10, 17, 18, 0).getTime();
    assert(A.isInAgenda(make({ date: null }), TODAY, TODAY), 'senza giorno: «Da pianificare»');
    assert(A.isInAgenda(make({ date: '2026-11-20' }), TODAY, TODAY), 'domani: «Prossimi giorni»');
    assert(A.isInAgenda(make({ date: TODAY }), TODAY, TODAY), 'oggi, con oggi scelto');
    assert(!A.isInAgenda(make({ date: TODAY }), TODAY, '2026-11-20'), 'oggi, con un altro giorno scelto');
    assert(A.isInAgenda(make({ date: '2026-11-17' }), TODAY, '2026-11-17'), 'in ritardo, con il suo giorno scelto');
    assert(!A.isInAgenda(make({ date: '2026-11-17' }), TODAY, TODAY), 'in ritardo, con oggi scelto');
    assert(A.isInAgenda(make({ date: null, done: true, completedAt: doneAt }), TODAY, '2026-11-17'), 'completata il giorno passato scelto');
    assert(!A.isInAgenda(make({ date: TODAY, done: true, completedAt: Date.now() }), TODAY, TODAY), 'completata oggi');
    assertEqual([A.planDate(TODAY, TODAY), A.planDate('2026-11-21', TODAY), A.planDate('2026-11-18', TODAY)], [TODAY, '2026-11-21', null]);
  });

  /* ---------- Frasi ---------- */

  test('agenda: frasi del mese, del giorno scelto, di «Metti a…», degli spazi liberi e del lettore di schermo', () => {
    assertEqual(A.monthTitle('2026-11'), 'Novembre 2026');
    assertEqual(A.dayTitle(TODAY, TODAY), 'Oggi · giovedì 19 novembre');
    assertEqual(A.dayTitle('2026-11-20', TODAY), 'Domani · venerdì 20 novembre');
    assertEqual(A.dayTitle('2026-11-18', TODAY), 'Ieri · mercoledì 18 novembre');
    assertEqual(A.dayTitle('2026-11-21', TODAY), 'Sabato 21 novembre');
    assertEqual(A.dayTitle('2027-01-07', TODAY), 'Giovedì 7 gennaio 2027', 'con l\'anno, se è un altro');
    assertEqual([A.dayShort(TODAY, TODAY), A.dayShort('2026-11-20', TODAY), A.dayShort('2026-11-26', TODAY), A.dayShort('2026-12-03', TODAY)],
      ['oggi', 'domani', 'gio 26', 'gio 3 dic']);
    assertEqual([A.dayWords(TODAY, TODAY), A.dayWords('2026-11-20', TODAY), A.dayWords('2026-11-26', TODAY)], ['oggi', 'domani', 'giovedì 26 novembre']);
    assertEqual(A.dayInfo({ openCount: 5, openMinutes: 210, doneCount: 0 }), '5 attività · 3 h 30 min');
    assertEqual(A.dayInfo({ openCount: 1, openMinutes: 30, doneCount: 2 }), '1 attività · 30 min · 2 completate');
    assertEqual(A.dayInfo({ openCount: 0, openMinutes: 0, doneCount: 1 }), '1 completata');
    assertEqual(A.dayInfo({ openCount: 0, openMinutes: 0, doneCount: 0 }), '');
    assertEqual([0, 1].map(openCount => A.dayInfo({ openCount, openMinutes: 30, doneCount: 0 }, true)), ['In vacanza', 'In vacanza · 1 attività · 30 min']);
    assertEqual(A.freeLabel(570, 690), 'Libero dalle 09:30 alle 11:30 · 2 h');
    assertEqual(A.freeParts(570, 690), { hours: '09:30–11:30', length: '2 h' });
    assertEqual(A.freeParts(720, 1110), { hours: '12:00–18:30', length: '6 h 30 min' }, 'due pezzi corti, per una riga sola');
    assertEqual(A.emptyText(TODAY, TODAY), 'Giornata libera. Con «Nuova\u00a0attività» aggiungi qualcosa per oggi.');
    assertEqual(A.emptyText('2026-11-21', TODAY), 'Giornata libera. Con «Nuova\u00a0attività» aggiungi qualcosa per sabato 21 novembre.');
    assertEqual(A.emptyText('2026-11-18', TODAY), 'Nessuna attività in questo giorno.');
    const cell = (date, count) => ({ date, count, isToday: date === TODAY, isPast: date < TODAY });
    assertEqual(A.cellLabel(cell(TODAY, 3), TODAY), 'Giovedì 19 novembre, oggi, 3 attività');
    assertEqual(A.cellLabel(cell('2026-11-21', 0), TODAY), 'Sabato 21 novembre, libero');
    assertEqual(A.cellLabel(cell('2026-11-17', 2), TODAY), 'Martedì 17 novembre, 2 attività in ritardo');
    assertEqual(A.cellLabel(cell('2026-11-16', 0), TODAY), 'Lunedì 16 novembre, nessuna attività');
    assertEqual(A.cellLabel({ ...cell(TODAY, 3), rest: { first: true, last: false } }, TODAY), 'Giovedì 19 novembre, oggi, in vacanza, 3 attività');
    assertEqual([A.toMinutes('00:00'), A.toMinutes('23:59'), A.formatMinutes(0), A.formatMinutes(1439), A.formatMinutes(1440)], [0, 1439, '00:00', '23:59', '00:00']);
  });

  /* ---------- La settimana sul computer e il trascinamento (P-007, passo 7.2) ---------- */

  test('agenda.weekColumns: sette colonne da lunedì, nell\'ordine del giorno scelto; le completate solo nei giorni passati', () => {
    const at = (day, hour) => new Date(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1, Number(day.slice(8)), hour).getTime();
    const tasks = [
      make({ date: TODAY, time: '18:00', title: 'Sera' }),
      make({ date: TODAY, title: 'In giornata' }),
      make({ date: TODAY, time: '09:00', title: 'Mattina' }),
      make({ date: '2026-11-17', title: 'Fatta', done: true, completedAt: at('2026-11-17', 10) }),
      make({ date: '2026-11-18', title: 'In ritardo' }),
      make({ date: TODAY, title: 'Fatta oggi', done: true, completedAt: at(TODAY, 8) }),
      make({ date: '2026-11-23', title: 'Settimana dopo' }),
      make({ title: 'Senza giorno' }),
      make({ date: '2026-11-20', time: '07:00', title: 'Corsa', repeat: { every: 'week', days: [5, 7] }, seriesId: 'corsa' })
    ];
    const columns = A.weekColumns(tasks, '2026-11-21', TODAY);
    assertEqual(columns.map(column => column.date), ['2026-11-16', '2026-11-17', '2026-11-18', TODAY, '2026-11-20', '2026-11-21', '2026-11-22']);
    assertEqual(columns.map(column => (column.isToday ? 'oggi' : column.isPast ? 'passato' : 'dopo')), ['passato', 'passato', 'passato', 'oggi', 'dopo', 'dopo', 'dopo']);
    const titles = columns.map(column => column.tasks.map(task => task.title));
    assertEqual(titles, [[], ['Fatta'], ['In ritardo'], ['In giornata', 'Mattina', 'Sera'], ['Corsa'], [], []], 'prima «In giornata», poi in ordine d\'ora');
    assertEqual([columns[3].info.openCount, columns[3].info.openMinutes, columns[3].info.doneCount], [3, 90, 0], 'la completata di oggi non c\'è, come nel giorno scelto');
    assertEqual(columns[1].info.doneCount, 1);
    // La corsa torna domenica (la volta da fare è venerdì): solo l'anteprima, e mai nel giorno dell'attività vera
    assertEqual(columns.map(column => column.returns.map(task => task.title)), [[], [], [], [], [], [], ['Corsa']]);
    assertEqual(A.weekColumns(tasks, TODAY, TODAY, {}).map(column => column.returns.length), [0, 0, 0, 0, 0, 0, 0], 'le ripetizioni già contate');
    // Qualunque giorno della settimana dà la stessa settimana
    assertEqual(A.weekColumns(tasks, '2026-11-16', TODAY).map(column => column.date), columns.map(column => column.date));
  });

  test('agenda.weekPreset e isInWeek: il giorno di «Nuova attività» e che cosa si vede con la settimana', () => {
    assertEqual(A.weekPreset(TODAY, TODAY), TODAY, 'la settimana di oggi: oggi');
    assertEqual(A.weekPreset('2026-11-16', TODAY), TODAY, 'anche dal suo lunedì');
    assertEqual(A.weekPreset('2026-11-26', TODAY), '2026-11-23', 'una settimana che deve venire: il suo lunedì');
    assertEqual(A.weekPreset('2026-11-12', TODAY), null, 'una settimana passata: nessuno');
    assertEqual(A.weekPreset('2026-11-22', '2026-11-22'), '2026-11-22', 'di domenica, la domenica');
    const week = '2026-11-20';
    const done = (date, day, hour = 10) => make({ date, done: true, completedAt: new Date(2026, 10, day, hour).getTime() });
    assert(A.isInWeek(make({}), TODAY, week), 'senza giorno: «Da pianificare»');
    assert(A.isInWeek(make({ date: '2026-11-16' }), TODAY, week), 'in ritardo, nella settimana');
    assert(A.isInWeek(make({ date: '2026-11-22' }), TODAY, week), 'domenica');
    assert(!A.isInWeek(make({ date: '2026-11-23' }), TODAY, week), 'la settimana dopo');
    assert(!A.isInWeek(make({ date: '2026-11-15' }), TODAY, week), 'la settimana prima');
    assert(A.isInWeek(done('2026-11-17', 17), TODAY, week), 'completata in un giorno passato');
    assert(A.isInWeek(done(null, 18), TODAY, week), 'completata senza giorno: il giorno in cui è stata completata');
    assert(!A.isInWeek(done(TODAY, 19), TODAY, week), 'completata oggi: non nella colonna di oggi');
  });

  test('agenda.dragAccepts e dragStarted: solo il mouse con il tasto principale, e da 6 px', () => {
    assert(A.dragAccepts({ pointerType: 'mouse', button: 0, isPrimary: true }));
    assert(A.dragAccepts({ pointerType: 'mouse', button: 0 }), 'senza isPrimary');
    assert(!A.dragAccepts({ pointerType: 'touch', button: 0, isPrimary: true }), 'il dito scorre la pagina e le card');
    assert(!A.dragAccepts({ pointerType: 'pen', button: 0, isPrimary: true }), 'la penna come il dito');
    assert(!A.dragAccepts({ pointerType: 'mouse', button: 2, isPrimary: true }), 'il tasto destro');
    assert(!A.dragAccepts({ pointerType: 'mouse', button: 0, isPrimary: false }));
    assert(!A.dragAccepts(null));
    assertEqual([A.dragStarted(0, 0), A.dragStarted(5, 0), A.dragStarted(3, 4), A.dragStarted(0, -6), A.dragStarted(-4, 4.5)], [false, false, false, true, true]);
  });

  test('agenda.dropRefusal: mai una completata, mai nel passato né sul suo giorno, mai una ripetizione su «Da pianificare»', () => {
    const open = make({ date: TODAY, time: '10:00' });
    const late = make({ date: '2026-11-17' });
    const plain = make({});
    const repeat = make({ date: TODAY, repeat: { every: 'day' }, seriesId: 'serie' });
    const done = make({ date: TODAY, done: true, completedAt: 1 });
    assertEqual(A.dropRefusal(open, '2026-11-20', TODAY), null);
    assertEqual(A.dropRefusal(open, null, TODAY), null, 'su «Da pianificare»');
    assertEqual(A.dropRefusal(open, TODAY, TODAY), 'same');
    assertEqual(A.dropRefusal(open, '2026-11-18', TODAY), 'past');
    assertEqual(A.dropRefusal(late, TODAY, TODAY), null, 'in ritardo: su oggi');
    assertEqual(A.dropRefusal(late, '2026-11-25', TODAY), null, 'o dopo');
    assertEqual(A.dropRefusal(late, '2026-11-18', TODAY), 'past', 'ma non su un altro giorno passato');
    assertEqual(A.dropRefusal(plain, TODAY, TODAY), null, 'da «Da pianificare» su oggi');
    assertEqual(A.dropRefusal(plain, null, TODAY), 'same');
    assertEqual(A.dropRefusal(repeat, '2026-11-21', TODAY), null, 'una ripetizione su un altro giorno');
    assertEqual(A.dropRefusal(repeat, null, TODAY), 'repeat');
    assertEqual(A.dropRefusal(done, '2026-11-20', TODAY), 'done');
    assertEqual(A.dropRefusal(done, null, TODAY), 'done');
    assertEqual(A.dropRefusal(null, TODAY, TODAY), 'gone');
    assertEqual([A.dropRefusal(open, '2026-02-30', TODAY), A.dropRefusal(open, undefined, TODAY), A.dropRefusal(open, 20261120, TODAY)], ['invalid', 'invalid', 'invalid']);
  });

  test('agenda.moveTask: cambia solo il giorno; «Da pianificare» toglie giorno e ora; i campi di prima rimettono tutto', () => {
    const { tasks: T } = window.Aura;
    const task = make({ date: TODAY, time: '10:00', duration: 45, energy: 'high', alerts: 2, title: 'Riunione', repeat: null, seriesId: null, extra: 'resta' });
    const other = make({ date: TODAY });
    const list = [task, other];
    const moved = A.moveTask(list, task.id, '2026-11-24', TODAY);
    assert(moved.changed && moved.refusal === null);
    assertEqual(moved.previous, task);
    const after = moved.tasks.find(item => item.id === task.id);
    assertEqual(after, { ...task, date: '2026-11-24' }, 'ora, durata, energia, promemoria e campi sconosciuti restano');
    assert(moved.tasks[1] === other, 'le altre non cambiano');
    const undo = T.updateTask(moved.tasks, task.id, T.editableFields(moved.previous));
    assertEqual(undo.tasks.find(item => item.id === task.id), task, '«Annulla» la rimette com\'era');

    const away = A.moveTask(list, task.id, null, TODAY);
    const none = away.tasks.find(item => item.id === task.id);
    assertEqual([none.date, none.time, 'alerts' in none, none.duration, none.energy, none.title], [null, null, false, 45, 'high', 'Riunione'], 'senza giorno niente ora né promemoria');
    assertEqual(A.moveText(TODAY, null, TODAY), 'Ora è in «Da pianificare»');
    const back = T.updateTask(away.tasks, task.id, T.editableFields(away.previous));
    const sorted = item => Object.keys(item).sort().reduce((copy, key) => ({ ...copy, [key]: item[key] }), {});
    assertEqual(sorted(back.tasks.find(item => item.id === task.id)), sorted(task), '«Annulla» rimette giorno, ora e promemoria');

    ['2026-11-18', TODAY].forEach(date => {
      const refused = A.moveTask(list, task.id, date, TODAY);
      assert(refused.tasks === list && !refused.changed, date);
    });
    assertEqual(A.moveTask(list, task.id, '2026-11-18', TODAY).refusal, 'past');
    assertEqual(A.moveTask(list, 'nessuna', TODAY, TODAY), { tasks: list, previous: null, changed: false, refusal: 'gone' });
  });

  test('agenda.moveTask: di un\'attività che si ripete si sposta solo quella volta; su «Da pianificare» resta dov\'è', () => {
    const rule = { every: 'week', days: [4] };
    const gym = make({ date: TODAY, time: '18:00', title: 'Palestra', repeat: rule, seriesId: 'palestra' });
    const list = [gym];
    const moved = A.moveTask(list, gym.id, '2026-11-21', TODAY);
    const after = moved.tasks[0];
    assertEqual([after.date, after.time, after.repeat, after.seriesId], ['2026-11-21', '18:00', rule, 'palestra'], 'stessa regola e stessa serie');
    // Da lì la serie riprende come sempre: completata sabato, torna giovedì
    assertEqual(window.Aura.repeat.afterDone(after.repeat, after.date, TODAY), '2026-11-26');
    const refused = A.moveTask(list, gym.id, null, TODAY);
    assertEqual([refused.changed, refused.refusal, refused.tasks === list], [false, 'repeat', true]);
    assertEqual(A.REPEAT_NEEDS_DAY, 'Si ripete, quindi ha sempre un giorno. Per smettere, aprila e in «Si ripete» scegli «Mai».');
  });

  test('agenda: frasi della settimana (titolo, colonne, card e avvisi)', () => {
    assertEqual(A.weekTitle(TODAY, TODAY), '16 – 22 novembre');
    assertEqual(A.weekTitle('2026-12-01', TODAY), '30 novembre – 6 dicembre');
    assertEqual(A.weekTitle('2026-12-31', TODAY), '28 dicembre 2026 – 3 gennaio 2027', 'a cavallo di due anni');
    assertEqual(A.weekTitle('2027-01-07', TODAY), '4 – 10 gennaio 2027', 'un altro anno');
    assertEqual(A.weekTitle('2027-01-07', '2027-01-02'), '4 – 10 gennaio');
    assertEqual(['2026-11-16', '2026-11-17', '2026-11-18', TODAY, '2026-11-20', '2026-11-21', '2026-11-22'].map(A.weekdayName), ['Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab', 'Dom']);
    assertEqual(A.columnLabel(TODAY, TODAY), 'Giovedì 19 novembre, oggi');
    assertEqual(A.columnLabel('2026-11-20', TODAY), 'Venerdì 20 novembre, domani');
    assertEqual(A.columnLabel('2026-11-18', TODAY), 'Mercoledì 18 novembre, ieri');
    assertEqual(A.columnLabel('2027-01-04', TODAY), 'Lunedì 4 gennaio 2027');
    const info = (openCount, openMinutes, doneCount) => ({ openCount, openMinutes, doneCount });
    const nb = text => text.split(' · ').map(part => part.replace(/ /g, '\u00a0')).join('\u00a0· ');
    assertEqual(A.columnInfo(info(4, 205, 0), TODAY, TODAY), '4\u00a0attività\u00a0· 3\u00a0h\u00a025\u00a0min', 'a capo solo dopo «·»');
    assertEqual(A.columnInfo(info(2, 30, 1), '2026-11-18', TODAY), nb('2 attività · 30 min · 1 completata'));
    assertEqual(A.columnInfo(info(0, 0, 0), '2026-11-20', TODAY), 'Libero');
    assertEqual(A.columnInfo(info(0, 0, 0), TODAY, TODAY), 'Libero');
    assertEqual(A.columnInfo(info(0, 0, 0), '2026-11-18', TODAY), 'Nessuna attività');
    assertEqual(A.columnInfo(info(0, 0, 0), '2026-11-20', TODAY, null, true), 'In\u00a0vacanza');
    assertEqual(A.columnInfo(info(2, 30, 0), '2026-11-20', TODAY, null, true), nb('In vacanza · 2 attività · 30 min'));
    assertEqual(A.columnInfo(info(0, 0, 2), '2026-11-18', TODAY), '2\u00a0completate');
    assertEqual(A.addLabel('2026-11-20', TODAY), 'Aggiungi un\'attività per domani');
    assertEqual(A.addLabel('2026-11-21', TODAY), 'Aggiungi un\'attività per sabato 21 novembre');
    const now = new Date(2026, 10, 19, 15, 0);
    const card = (fields, list) => A.weekCard(make({ title: 'Palestra', duration: 60, energy: 'high', ...fields }), now, list);
    assertEqual(card({ date: TODAY, time: '18:00', repeat: { every: 'week', days: [1, 4] } }), {
      time: '18:00', late: false, overdue: false, meta: nb('1 h · Alta'), due: null, repeat: true,
      label: 'Modifica: Palestra, alle 18:00, 1 h, energia alta, si ripete ogni lunedì e giovedì'
    });
    assertEqual(card({ date: TODAY, time: '09:00' }), {
      time: '09:00', late: true, overdue: false, meta: nb('1 h · Alta'), due: null, repeat: false, label: 'Modifica: Palestra, in ritardo, era alle 09:00, 1 h, energia alta'
    }, 'oggi, con l\'ora passata');
    assertEqual(card({ date: '2026-11-18', energy: 'low', duration: 20 }), {
      time: '', late: true, overdue: true, meta: nb('20 min · Bassa · in ritardo'), due: null, repeat: false, label: 'Modifica: Palestra, 20 min, energia bassa, in ritardo'
    }, 'in un giorno passato');
    assertEqual(card({ date: '2026-11-17', time: '19:00', done: true, completedAt: 1, repeat: { every: 'day' } }), {
      time: '19:00', late: false, overdue: false, meta: nb('1 h'), due: null, repeat: false, label: 'Modifica: Palestra, alle 19:00, 1 h, completata'
    }, 'completata: solo la durata');
    assertEqual(card({}).meta, nb('1 h · Alta'), 'senza giorno');
    assertEqual(card({ date: TODAY, time: '18:00' }, 'Sport'), {
      time: '18:00', late: false, overdue: false, meta: nb('1 h · Alta'), due: null, repeat: false, label: 'Modifica: Palestra, alle 18:00, 1 h, energia alta, lista Sport'
    }, 'con una lista: detta per ultima');
    assertEqual(card({ done: true, completedAt: 1 }, 'Sport').label, 'Modifica: Palestra, 1 h, completata, lista Sport');
    assertEqual(A.moveText(TODAY, '2026-11-20', TODAY), 'Spostata a domani');
    assertEqual(A.moveText('2026-11-17', TODAY, TODAY), 'Spostata a oggi');
    assertEqual(A.moveText(null, '2026-11-24', TODAY), 'Pianificata per mar 24');
    assertEqual(A.moveText(TODAY, '2026-12-03', TODAY), 'Spostata a gio 3 dic');
    assertEqual(A.moveText(TODAY, '2026-11-20', TODAY, { every: 'week', days: [4] }), 'Spostata a domani, solo questa volta', 'la regola resta quella');
    assertEqual(A.moveText(TODAY, null, TODAY), 'Ora è in «Da pianificare»');
  });

  /* ---------- Preferenza della vista ---------- */

  test('storage.sanitizePrefs: la vista dell\'Agenda è «month» o «week»; altrimenti torna al mese', () => {
    assertEqual(storage.sanitizePrefs({ agendaView: 'week' }).agendaView, 'week');
    assertEqual(storage.sanitizePrefs({ agendaView: 'month' }).agendaView, 'month');
    ['giorno', 1, null, ['week']].forEach(value => assertEqual(storage.sanitizePrefs({ agendaView: value }).agendaView, 'month', JSON.stringify(value)));
    assertEqual(storage.sanitizePrefs(null).agendaView, 'month', 'di partenza');
  });

  test('storage.sanitizePrefs: sul computer «Mese» o «Settimana» (agendaWideView), a parte dalla vista del telefono', () => {
    assertEqual(storage.sanitizePrefs({ agendaWideView: 'week' }).agendaWideView, 'week');
    assertEqual(storage.sanitizePrefs({ agendaWideView: 'week' }).agendaView, 'month', 'il telefono resta sul mese');
    assertEqual(storage.sanitizePrefs({ agendaView: 'week' }).agendaWideView, 'month', 'e il computer sul suo');
    ['giorno', 2, null, ['week'], { week: true }].forEach(value => assertEqual(storage.sanitizePrefs({ agendaWideView: value }).agendaWideView, 'month', JSON.stringify(value)));
    assertEqual(storage.sanitizePrefs(undefined).agendaWideView, 'month', 'di partenza');
  });
})();
