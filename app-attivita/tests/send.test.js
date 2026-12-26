/*
 * Test di «Invia» (js/send.js, P-015 passo 15.3; specifica in docs/invia.md): un'attività, una lista e un giorno scritti come un
 * messaggio, e lo stesso messaggio riletto da js/many.js, che ne rifà le attività.
 */
(function () {
  'use strict';

  const { test, assert, assertEqual } = window.AuraTest;
  const { repeat: RP, note: NT, steps: ST, many: M, send: S } = window.Aura;

  const TODAY = '2026-12-17'; // giovedì
  const NOW = new Date(2026, 11, 17, 9, 40);
  const TOMORROW = '2026-12-18';
  const CASA = { id: 'l-casa', name: 'Casa', color: 'orange', createdAt: 1 };
  const SPESA = { id: 'l-spesa', name: 'Spesa', color: 'green', createdAt: 2 };

  let made = 0;
  const task = (title, fields = {}) => ({
    id: 't' + (made += 1), title, duration: 30, energy: 'medium', date: null, time: null, done: false, createdAt: made, completedAt: null, pointsAwarded: null, repeat: null, seriesId: null, ...fields
  });
  const steps = (...rows) => rows.map((row, i) => ({ id: 's' + i, title: row.slice(1), done: row[0] === '+' }));
  /** Completata `days` giorni fa, alle 12. */
  const done = (title, days, fields) => task(title, { done: true, completedAt: new Date(2026, 11, 17 - days, 12).getTime(), pointsAwarded: 10, ...fields });
  const rows = (...lines) => lines.join('\n');

  /* ---------- Quando ---------- */

  test('send.whenText: il giorno per esteso, l\'ora, la ripetizione', () => {
    const when = (fields, inDay) => S.whenText({ date: null, time: null, repeat: null, ...fields }, TODAY, inDay);
    assertEqual([when({}), when({ date: TODAY }), when({ date: TOMORROW, time: '15:00' })], ['', 'giovedì 17 dicembre', 'venerdì 18 dicembre alle 15:00'], 'mai «oggi» o «domani»');
    assertEqual(when({ date: '2027-01-08' }), 'venerdì 8 gennaio 2027', 'con l\'anno, se è un altro');
    assertEqual(when({ date: '2026-12-14', time: '09:00' }), '', 'un giorno passato non si dice: è da fare');
    assertEqual([when({ date: TOMORROW, time: '15:00' }, true), when({ date: TOMORROW }, true)], ['alle 15:00', ''], 'dentro il suo giorno');
    assertEqual(when({ date: TODAY, time: '18:00', repeat: { every: 'week', days: [4] } }), 'ogni giovedì alle 18:00');
    assertEqual(when({ date: '2026-12-14', repeat: { every: 'day' } }), 'ogni giorno', 'una che si ripete dice quando, anche in ritardo');
    assertEqual(when({ date: '2027-01-30', repeat: { every: 'month', day: 30 } }), 'ogni mese, il giorno 30', 'senza «(a febbraio l\'ultimo)»');
  });

  /* ---------- Un'attività ---------- */

  test('send.ofTask: quando, la nota e i passi', () => {
    const trip = task('Valigia per Roma', { date: TOMORROW, time: '18:30', note: 'Treno alle 20:10\n\n  Portare il caricatore', steps: steps('-Spazzolino', '+Documenti') });
    assertEqual(S.ofTask(trip, TODAY), {
      text: rows('Valigia per Roma, venerdì 18 dicembre alle 18:30', 'Nota: Treno alle 20:10', '  Portare il caricatore', '  ☐ Spazzolino', '  ☑ Documenti'), open: 1, notes: 1, done: 0
    });
    assertEqual(S.ofTask(trip, TODAY, { notes: false }).text, rows('Valigia per Roma, venerdì 18 dicembre alle 18:30', '  ☐ Spazzolino', '  ☑ Documenti'));
    assertEqual(S.ofTask(task('Latte'), TODAY), { text: 'Latte', open: 1, notes: 0, done: 0 });
    assertEqual(S.ofTask(task('Comprare:'), TODAY).text, 'Comprare', 'i due punti in fondo sembrerebbero un titolo');
    assertEqual(S.ofTask(task('Palestra', { date: TODAY, time: '18:00', repeat: { every: 'week', days: [4] } }), TODAY).text, 'Palestra, ogni giovedì alle 18:00');
  });

  /* ---------- Una lista ---------- */

  test('send.ofList: prima quelle con un giorno, poi le altre', () => {
    const tasks = [
      task('Latte', { list: SPESA.id }), task('Pane', { list: SPESA.id }), task('Bucato', { list: CASA.id }), task('Torta', { list: SPESA.id, date: '2026-12-20' }),
      task('Vino?', { list: SPESA.id, date: TOMORROW, time: '10:00' }), task('Uova', { list: SPESA.id, date: '2026-12-15' })
    ];
    assertEqual(S.ofList(SPESA, tasks, TODAY), {
      text: rows('Spesa:', '- Uova', '- Vino? venerdì 18 dicembre alle 10:00', '- Torta, domenica 20 dicembre', '- Latte', '- Pane'), open: 5, notes: 0, done: 0
    });
    assertEqual(S.ofList(CASA, tasks, TODAY).text, rows('Casa:', '- Bucato'));
    assertEqual(S.ofList({ ...CASA, id: 'l-vuota' }, tasks, TODAY), { text: '', open: 0, notes: 0, done: 0 });
  });

  test('send.ofList: le note, i passi e le già fatte', () => {
    const tasks = [
      task('Detersivo', { list: SPESA.id, note: 'quello blu\nda 2 litri' }), task('Festa', { list: SPESA.id, steps: steps('-piatti', '+bicchieri') }),
      done('Pane', 1, { list: SPESA.id }), done('Mele', 6, { list: SPESA.id }), done('Pane', 3, { list: SPESA.id }), done('Riso', 7, { list: SPESA.id }), done('Vernice', 1, { list: CASA.id })
    ];
    const plain = S.ofList(SPESA, tasks, TODAY);
    assertEqual([plain.text, plain.open, plain.notes, plain.done], [rows('Spesa:', '- Detersivo', '- Festa', '  ☐ piatti'), 2, 1, 2], 'da sole: niente note, e solo i passi da fare');
    assertEqual(S.ofList(SPESA, tasks, TODAY, { notes: true, done: true }).text, rows(
      'Spesa:', '- Detersivo', '  Nota: quello blu', '  da 2 litri', '- Festa', '  ☐ piatti', '  ☑ bicchieri', '', 'Già fatte:', '- Mele', '- Pane'
    ), 'le già fatte degli ultimi sette giorni, ognuna una volta');
    const over = S.ofList(SPESA, tasks.filter(item => item.done), TODAY);
    assertEqual([over.text, over.open, over.done], [rows('Spesa, già fatte:', '- Mele', '- Pane'), 0, 2], 'senza niente da fare le già fatte ci sono comunque');
  });

  /* ---------- Un giorno ---------- */

  test('send.ofDay: nell\'ordine dell\'Agenda, con quelle che tornano', () => {
    const tasks = [
      task('Dentista', { date: TOMORROW, time: '15:00' }), task('Bucato', { date: TOMORROW, list: CASA.id }), task('Cinema', { date: TOMORROW, time: '21:00', note: 'con Luca' }), task('Altro', { date: TODAY }),
      task('Pastiglia', { date: TODAY, time: '08:00', repeat: { every: 'day' }, seriesId: 'p', steps: steps('+acqua', '-segnarlo') })
    ];
    assertEqual(S.ofDay(TOMORROW, tasks, TODAY), {
      text: rows('Venerdì 18 dicembre:', '- Bucato', '- Pastiglia alle 08:00', '  ☐ acqua', '  ☐ segnarlo', '- Dentista alle 15:00', '- Cinema alle 21:00'), open: 4, notes: 1, done: 0
    }, 'la volta dopo i passi ripartono');
    assertEqual(S.ofDay(TOMORROW, tasks, TODAY, { list: CASA }).text, rows('Casa, venerdì 18 dicembre:', '- Bucato'));
    assertEqual(S.ofDay(TODAY, tasks, TODAY).text, rows('Giovedì 17 dicembre:', '- Altro', '- Pastiglia alle 08:00', '  ☐ segnarlo'));
    assertEqual(S.ofDay('2026-12-19', tasks.slice(0, 4), TODAY).text, '');
  });

  test('send.ofDay: le già fatte di oggi e di un giorno passato', () => {
    const tasks = [task('Report', { date: '2026-12-16' }), done('Spesa', 1), done('Bucato', 0, { date: '2026-12-16' }), done('Pane', 0), task('Latte', { date: TODAY })];
    const yesterday = S.ofDay('2026-12-16', tasks, TODAY, { done: true });
    assertEqual([yesterday.text, yesterday.open, yesterday.done], [rows('Mercoledì 16 dicembre:', '- Report', '', 'Già fatte:', '- Spesa', '- Bucato'), 1, 2], 'come nell\'Agenda: nel loro giorno, o in quello in cui sono state completate');
    const today = S.ofDay(TODAY, tasks, TODAY);
    assertEqual([today.text, today.done], [rows('Giovedì 17 dicembre:', '- Latte'), 2], 'di oggi, quelle completate oggi');
    assertEqual(S.ofDay('2026-12-16', tasks.slice(1), TODAY).text, rows('Mercoledì 16 dicembre, già fatte:', '- Spesa', '- Bucato'));
  });

  /* ---------- Le frasi ---------- */

  test('send: le frasi del foglio, al singolare e al plurale', () => {
    assertEqual([S.countText({ open: 1, done: 3 }), S.countText({ open: 5, done: 0 }), S.countText({ open: 0, done: 1 }), S.countText({ open: 0, done: 3 })], ['1 attività', '5 attività', '1 già fatta', '3 già fatte']);
    assertEqual([S.notesText(1), S.notesText(2)], ['Con la nota', 'Con le note\u00a0(2)']);
    assertEqual([S.doneText(1), S.doneText(3)], ['Con quella già fatta', 'Con quelle già fatte\u00a0(3)']);
  });

  /* ---------- Andata e ritorno: chi lo riceve lo incolla in Aura ---------- */

  const LISTS = [CASA, SPESA];
  const again = (text, lists = LISTS) => M.create(M.read(text, { now: NOW, lists, tasks: [] }), NOW.getTime());
  const brief = item => [item.title, item.date, item.time, JSON.stringify(item.repeat || null), item.list || null, NT.of(item), ST.of(item).map(step => (step.done ? '☑' : '☐') + step.title).join(' ')].join(' | ');

  test('send e many: una lista mandata e incollata torna uguale', () => {
    const tasks = [
      task('Dentista', { date: TOMORROW, time: '15:00', note: 'via Roma 3\nportare gli esami' }), task('Palestra', { date: TODAY, time: '18:00', repeat: { every: 'week', days: [4] } }),
      task('Festa di Marta', { date: '2027-01-09', steps: steps('-invitare Luca', '-torta') }), task('Bucato'), task('Chi porta il vino?', { date: '2026-12-20' })
    ].map(item => ({ ...item, list: CASA.id }));
    const { text } = S.ofList(CASA, tasks, TODAY, { notes: true });
    const back = again(text);
    assertEqual(back.map(brief), tasks.slice().sort((a, b) => (a.date || '9').localeCompare(b.date || '9')).map(brief));
    assert(M.isList(text, { now: NOW, lists: LISTS, tasks: [] }));
    assertEqual(again(text, []).map(item => item.title), back.map(item => item.title), 'anche se chi lo riceve non ha quella lista');
  });

  test('send e many: un giorno mandato e incollato torna uguale', () => {
    const tasks = [task('Bucato', { date: TOMORROW }), task('Dentista', { date: TOMORROW, time: '15:00', note: 'via Roma 3' }), task('Cinema', { date: TOMORROW, time: '21:00', steps: steps('-biglietti') }), done('Pane', 0)];
    assertEqual(again(S.ofDay(TOMORROW, tasks, TODAY, { notes: true, done: true }).text).map(brief), tasks.slice(0, 3).map(brief));
    const mixed = again(rows(S.ofDay(TODAY, [task('Latte', { date: TODAY }), done('Pane', 0)], TODAY, { done: true }).text, '', S.ofDay(TOMORROW, tasks, TODAY).text));
    assertEqual(mixed.map(item => item.title + ' ' + item.date), ['Latte ' + TODAY, 'Bucato ' + TOMORROW, 'Dentista ' + TOMORROW, 'Cinema ' + TOMORROW], 'due giorni in fila, e le già fatte restano fuori');
    const own = [task('Bucato', { date: TOMORROW, list: CASA.id }), task('Piante', { date: TOMORROW, time: '19:00', list: CASA.id })];
    assertEqual(again(S.ofDay(TOMORROW, own, TODAY, { list: CASA }).text).map(brief), own.map(brief), 'un giorno di una lista sola');
  });

  test('send e many: un\'attività da sola torna uguale', () => {
    [
      task('Dentista', { date: TOMORROW, time: '15:00', note: 'via Roma 3\nportare gli esami' }), task('Valigia', { steps: steps('-spazzolino', '+documenti') }),
      task('Palestra', { date: TODAY, time: '18:00', repeat: { every: 'week', days: [4] }, note: 'scarpe' }), task('Festa', { date: '2027-01-09', note: 'da Marta', steps: steps('-torta') })
    ].forEach(item => assertEqual(again(S.ofTask(item, TODAY).text).map(brief), [brief(item)], item.title));
  });

  test('send e many: le ripetizioni si rileggono come sono scritte', () => {
    [
      { every: 'day' }, { every: 'day', step: 3 }, { every: 'week', days: [1] }, { every: 'week', days: [1, 3, 5] }, { every: 'week', days: [1, 2, 3, 4, 5] }, { every: 'week', step: 2, days: [2] },
      { every: 'month', day: 15 }, { every: 'month', day: 30 }, { every: 'month', day: 31 }, { every: 'month', step: 3, day: 1 }, { every: 'month', step: 12, month: 3, day: 3 }
    ].forEach(rule => {
      const text = S.ofList(CASA, [task('Pastiglia', { date: '2027-03-03', list: CASA.id, repeat: rule })], TODAY).text;
      const [back] = again(text);
      assert(RP.same(back.repeat, rule), text + ' → ' + JSON.stringify(back.repeat));
      assertEqual(back.title, 'Pastiglia', text);
    });
  });

  test('send: una nota e dei passi che non vanno non finiscono nel testo', () => {
    const odd = task('Strana', { list: CASA.id, note: 5, steps: 'x' });
    assertEqual(S.ofList(CASA, [odd, task('Bene', { list: CASA.id })], TODAY, { notes: true, done: true }), { text: rows('Casa:', '- Strana', '- Bene'), open: 2, notes: 0, done: 0 });
    assertEqual(S.ofList(CASA, [], TODAY, { notes: true, done: true }).text, '');
  });
})();
