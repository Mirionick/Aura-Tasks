/*
 * Test di «Aura si ricorda» (js/recall.js, P-014 passo 14.3; specifica in docs/si-ricorda.md): quando due titoli sono lo
 * stesso, che cosa riporta l'ultima volta, i titoli già usati mentre si scrive, «Fai di nuovo», «Duplica» e le frasi.
 */
(function () {
  'use strict';

  const { test, assert, assertEqual } = window.AuraTest;
  const { utils, lists: LS, steps: ST, note: NT, tasks: T, recall: R } = window.Aura;

  const TODAY = '2026-12-17'; // giovedì
  const DAY = 86400000;
  const NOW = utils.parseISODate(TODAY).getTime() + 10 * 3600000;
  const SPESA = { id: 'l-spesa', name: 'Spesa', color: 'green', createdAt: 1 };
  const CASA = { id: 'l-casa', name: 'Casa', color: 'orange', createdAt: 2 };
  const LISTS = [SPESA, CASA];
  const DOT = '\u00a0· ';

  let made = 0;
  /** Un'attività intera, come la fa «Nuova attività»; `daysAgo`: completata quel giorno. */
  function make(title, { daysAgo = null, steps = null, note = null, list = null, ...fields } = {}) {
    const { value, errors } = T.validateInput({ title, duration: 30, energy: 'medium', date: null, time: null, ...fields });
    assertEqual(errors, {}, 'attività di prova valida: ' + title);
    const task = LS.withList(NT.withNote(ST.withSteps(T.createTask(value, NOW - 100 * DAY + made++), steps), note), list || undefined);
    return daysAgo === null ? task : { ...task, done: true, completedAt: NOW - daysAgo * DAY, pointsAwarded: 12 };
  }

  const titles = list => list.map(task => task.title);

  /* ---------- Lo stesso titolo ---------- */

  test('recall.key: maiuscole, accenti, segni e spazi non contano; le parole sì', () => {
    ['Caffè con Anna', 'caffe  con anna', ' CAFFÈ, con Anna! ', 'Caffe\u0300 con Anna…'].forEach(title => assertEqual(R.key(title), 'caffe con anna', title));
    assertEqual(R.key('Chiamare l’idraulico'), R.key('chiamare l\'idraulico'));
    assert(R.key('Caffè con Luca') !== R.key('Caffè con Anna'), 'un\'altra persona');
    assertEqual(R.key('🎁 Regalo ❤️'), R.key('🎁 regalo ❤'), 'il segno invisibile dopo un\'emoji');
    assert(R.key('🎁') !== '', 'anche solo un\'emoji');
    ['', '  ', '!?', null, undefined].forEach(title => assertEqual(R.key(title), '', String(title)));
  });

  test('recall.find: l\'ultima volta completata, non l\'ultima della fila; solo da fare, l\'ultima aggiunta', () => {
    const tasks = [
      make('Spesa', { daysAgo: 2, duration: 45 }), make('Spesa', { daysAgo: 9, duration: 90 }), make('spesa!', { daysAgo: 5, duration: 60 }),
      make('Spesa', { duration: 10 }), make('Dentista', { duration: 50 }), make('dentista', { duration: 70 })
    ];
    assertEqual(R.find(tasks, 'SPESA').duration, 45, 'completata due giorni fa');
    assertEqual(R.find(tasks, 'dentista').duration, 70, 'mai completata: l\'ultima scritta');
    assertEqual(R.find(tasks, 'Spesa grande'), null);
    assertEqual(R.find(tasks, ''), null);
    assertEqual(R.find([], 'Spesa'), null);
    assertEqual(R.find([make('!!!')], '???'), null, 'un titolo di soli segni non è lo stesso di un altro');
  });

  test('recall.find: si accorge di un elenco nuovo e di un titolo cambiato', () => {
    const task = make('Spesa', { daysAgo: 1, duration: 45 });
    assertEqual(R.find([task], 'Spesa').duration, 45);
    assertEqual(R.find([{ ...task, title: 'Spesa grande' }], 'Spesa'), null);
    assertEqual(R.find([{ ...task, duration: 20 }], 'Spesa').duration, 20);
  });

  test('recall.details: durata, energia e lista, senza quelle già scelte o dette', () => {
    const task = make('Spesa', { daysAgo: 1, duration: 45, energy: 'low', list: SPESA.id });
    assertEqual(R.details(task, LISTS), { duration: 45, energy: 'low', list: SPESA.id });
    assertEqual(R.details(task, LISTS, { duration: true }), { energy: 'low', list: SPESA.id });
    assertEqual(R.details(task, LISTS, { duration: false, energy: true, list: true }), { duration: 45 });
    assertEqual(R.details(task, [CASA]), { duration: 45, energy: 'low' }, 'la lista non c\'è più');
    assertEqual(R.details(make('Spesa'), LISTS), { duration: 30, energy: 'medium' }, 'non aveva una lista');
  });

  /* ---------- Mentre si scrive ---------- */

  test('recall.suggest: da due lettere, al massimo tre titoli, ognuno una volta sola', () => {
    const tasks = [make('Spesa al mercato', { daysAgo: 1 }), make('Spesa al mercato', { daysAgo: 8 }), make('Spesa online', { daysAgo: 3 }),
      make('Spedire il pacco', { daysAgo: 4 }), make('Spegnere il gas', { daysAgo: 5 }), make('Palestra', { daysAgo: 1 })];
    assertEqual(titles(R.suggest(tasks, 's')), [], 'una lettera è poca');
    assertEqual(titles(R.suggest(tasks, 'sp')), ['Spesa al mercato', 'Spesa online', 'Spedire il pacco']);
    assertEqual(titles(R.suggest(tasks, 'spe g')), ['Spegnere il gas']);
    assertEqual(titles(R.suggest(tasks, 'zz')), []);
    assertEqual(titles(R.suggest(tasks, '')), []);
  });

  test('recall.suggest: prima chi comincia così, poi chi è stato fatto più di una volta, poi i più recenti', () => {
    const tasks = [make('Chiamare la mamma', { daysAgo: 1 }), make('Mamma: regalo', { daysAgo: 30 }), make('Mamma dal medico', { daysAgo: 60 }),
      make('Mamma dal medico', { daysAgo: 90 }), make('Mamma al mare', { daysAgo: 10 })];
    assertEqual(titles(R.suggest(tasks, 'mam')), ['Mamma dal medico', 'Mamma al mare', 'Mamma: regalo']);
    assertEqual(titles(R.suggest(tasks.slice(0, 2), 'mamma')), ['Mamma: regalo', 'Chiamare la mamma'], 'poi chi ce l\'ha più avanti');
  });

  test('recall.suggest: ogni parola scritta ne comincia una, nell\'ordine; dentro il titolo solo da tre lettere', () => {
    const tasks = [make('Preparare la valigia', { daysAgo: 1 }), make('Spesa al mercato', { daysAgo: 2 })];
    assertEqual(titles(R.suggest(tasks, 'val')), ['Preparare la valigia']);
    assertEqual(titles(R.suggest(tasks, 'prep val')), ['Preparare la valigia']);
    assertEqual(titles(R.suggest(tasks, 'val prep')), [], 'un altro ordine');
    assertEqual(titles(R.suggest(tasks, 'ligia')), [], 'non in mezzo a una parola');
    assertEqual(titles(R.suggest(tasks, 'al')), [], '«al» è in troppi titoli');
    assertEqual(titles(R.suggest(tasks, 'prep prep')), [], 'una parola del titolo vale una volta');
  });

  test('recall.suggest: solo titoli già fatti, e niente con il titolo scritto intero', () => {
    const tasks = [make('Spesa', { daysAgo: 1 }), make('Spesa online', { daysAgo: 2 }), make('Spesa per la festa')];
    assertEqual(titles(R.suggest(tasks, 'spes')), ['Spesa', 'Spesa online'], 'quella ancora da fare non è «già usata»');
    assertEqual(titles(R.suggest(tasks, 'Spesa!')), []);
    assertEqual(titles(R.suggest(tasks, 'spesa o')), ['Spesa online']);
  });

  test('recall.suggest: l\'attività proposta è l\'ultima volta di quel titolo, scritto come allora', () => {
    const tasks = [make('spesa al mercato', { daysAgo: 20, duration: 90 }), make('Spesa al mercato', { daysAgo: 3, duration: 45 })];
    const [task] = R.suggest(tasks, 'sp');
    assertEqual([task.title, task.duration], ['Spesa al mercato', 45]);
  });

  /* ---------- «Fai di nuovo» ---------- */

  test('recall.again: la stessa attività da fare, con lista, nota e passi; senza giorno, ora né ripetizione', () => {
    const steps = [{ id: 'abcdefg1', title: 'Documenti', done: true }, { id: 'abcdefg2', title: 'Scarpe', done: false }];
    const task = make('Valigia', { daysAgo: 1, duration: 45, energy: 'low', date: '2026-12-16', time: '18:00', repeat: { every: 'day' }, alerts: 2, lead: 60, list: CASA.id, note: 'Sul frigo', steps });
    const before = JSON.stringify(task);
    assertEqual(R.again(task, LISTS), {
      title: 'Valigia', duration: 45, energy: 'low', alerts: 2, lead: 60, list: CASA.id,
      steps: steps.map(step => ({ ...step, done: false })), note: 'Sul frigo'
    });
    assertEqual(JSON.stringify(task), before, 'quella completata non cambia');
  });

  test('recall.again: chi non voleva avvisi non li vuole nemmeno adesso (P-015, passo 15.4)', () => {
    const again = R.again(make('Yoga', { daysAgo: 1, date: '2026-12-16', time: '18:00', alerts: 2, lead: -1 }), LISTS);
    assertEqual([again.lead, again.alerts], [-1, 1]);
  });

  test('recall.again: chi non ha niente in più, e una lista che non c\'è più', () => {
    const plain = { title: 'Correre', duration: 30, energy: 'medium', alerts: 1, lead: null, list: null, steps: [], note: '' };
    assertEqual(R.again(make('Correre', { daysAgo: 1 }), LISTS), plain);
    assertEqual(R.again(make('Correre', { daysAgo: 1, list: 'l-vecchia' }), LISTS), plain);
  });

  /* ---------- «Duplica» (P-021, passo 21.3) ---------- */

  /** I campi del foglio, come li dà readFields() in js/app.js. */
  const sheet = more => ({ title: 'Dentista', duration: '45', energy: 'low', date: '2026-12-18', time: '15:00', repeat: null, deadline: '', alerts: 2, lead: 60, steps: [], note: undefined, list: undefined, ...more });

  test('recall.copy: gli stessi campi, e i passi tutti da fare', () => {
    const steps = [{ id: 'abcdefg1', title: 'Impegnativa', done: true }, { id: 'abcdefg2', title: '  Referto ', done: false }, { id: null, title: ' ' }];
    const fields = sheet({ deadline: '2026-12-20', steps });
    const before = JSON.stringify(fields);
    const copy = R.copy(fields, TODAY);
    assertEqual({ ...copy, steps: copy.steps.map(step => [step.title, step.done]) },
      { ...fields, steps: [['Impegnativa', false], ['Referto', false]] }, 'una riga vuota non conta');
    assertEqual(JSON.stringify(fields), before, 'il foglio dell\'originale non cambia');
    const { value, errors } = T.validateInput(copy);
    assertEqual([errors, value.date, value.time, value.alerts, value.lead, value.deadline], [{}, '2026-12-18', '15:00', 2, 60, '2026-12-20'], 'si può salvare così');
  });

  test('recall.copy: senza un giorno resta senza; di uno già passato si fa per oggi', () => {
    assertEqual([R.copy(sheet({ date: '', time: '' }), TODAY).date, R.copy(sheet({ date: '2026-12-15' }), TODAY).date, R.copy(sheet({ date: TODAY }), TODAY).date], ['', TODAY, TODAY]);
    assertEqual(R.copy(sheet({ date: '2026-12-15' }), TODAY).time, '15:00', 'l\'ora resta');
  });

  test('recall.copy: una scadenza già passata non c\'è più', () => {
    const deadline = day => R.copy(sheet({ date: '', time: '', deadline: day }), TODAY).deadline;
    assertEqual(['2026-12-16', TODAY, '2026-12-20', ''].map(deadline), ['', TODAY, '2026-12-20', '']);
  });

  test('recall.copy: una ripetizione tiene la sua regola, e ricomincia dalla prima volta', () => {
    const copy = (date, repeat) => { const made = R.copy(sheet({ date, repeat }), TODAY); return [made.date, made.repeat]; };
    const monday = { every: 'week', days: [1] };
    assertEqual(copy('2026-12-21', monday), ['2026-12-21', monday]);
    assertEqual(copy('2026-12-14', monday), ['2026-12-21', monday], 'rimasta indietro: il prossimo lunedì');
    assertEqual(copy('2026-12-21', { ...monday, times: 10, nth: 3 }), ['2026-12-21', { ...monday, times: 10 }], '«3ª di 10»: dieci da capo');
    assertEqual(copy('2026-12-16', { every: 'day', step: 10, from: 'done' }), [TODAY, { every: 'day', step: 10, from: 'done' }], 'contata da quando la si fa: oggi');
    assertEqual(copy('2026-12-10', { every: 'month', day: 10 }), ['2027-01-10', { every: 'month', day: 10 }]);
  });

  test('recall.copy: una fine che deve ancora venire resta, una già passata no', () => {
    const until = (date, last) => R.copy(sheet({ date, repeat: { every: 'day', until: last } }), TODAY).repeat;
    assertEqual(until('2026-12-16', '2026-12-20'), { every: 'day', until: '2026-12-20' });
    assertEqual(until('2026-12-16', TODAY), { every: 'day', until: TODAY });
    assertEqual(until('2026-12-16', '2026-12-16'), { every: 'day' }, 'era l\'ultima, rimasta indietro');
  });

  /* ---------- Le frasi ---------- */

  test('recall.line: dice che cosa ha ripreso, e da quale volta', () => {
    const plain = { duration: 30, energy: 'medium', list: null };
    const done = make('Spesa', { daysAgo: 1, duration: 45, energy: 'low', list: SPESA.id });
    const say = (task, taken) => R.line(task, R.details(task, LISTS, taken), plain, { lists: LISTS, today: TODAY });
    assertEqual(say(done), 'Come l\'ultima volta: 45 min' + DOT + 'energia bassa' + DOT + 'lista «Spesa»');
    assertEqual(say(done, { duration: true, list: true }), 'Come l\'ultima volta: energia bassa');
    assertEqual(say(make('Spesa', { duration: 90, date: '2026-12-18' })), 'Come quella per domani: 1 h 30 min' + DOT + 'energia media');
    assertEqual(say(make('Spesa', { duration: 90, date: '2026-12-21' })), 'Come quella per lun 21 dic: 1 h 30 min' + DOT + 'energia media');
    assertEqual(say(make('Spesa', { energy: 'high' })), 'Come quella che hai già: 30 min' + DOT + 'energia alta');
    assertEqual(R.spoken(say(done)), 'Come l\'ultima volta: 45 min, energia bassa, lista «Spesa»');
  });

  test('recall.line: niente da dire se il foglio è già così', () => {
    const task = make('Spesa', { daysAgo: 1 });
    const say = plain => R.line(task, R.details(task, LISTS), plain, { lists: LISTS, today: TODAY });
    assertEqual(say({ duration: 30, energy: 'medium', list: null }), '');
    assertEqual(say({ duration: 60, energy: 'medium', list: null }), 'Come l\'ultima volta: 30 min' + DOT + 'energia media');
    assertEqual(R.line(task, {}, {}, { lists: LISTS, today: TODAY }), '', 'tutto scelto a mano');
  });

  test('recall.extraText e againText: la nota, i passi e quando è stata fatta', () => {
    const steps = n => Array.from({ length: n }, (_, i) => ({ id: 'abcdefg' + i, title: 'Passo ' + i, done: false }));
    assertEqual(R.extraText({ note: 'Sul frigo', steps: steps(6) }), 'Aggiungi anche la nota e i 6 passi');
    assertEqual(R.extraText({ note: '', steps: steps(1) }), 'Aggiungi anche il passo');
    assertEqual(R.extraText({ note: 'Sul frigo', steps: [] }), 'Aggiungi anche la nota');
    assertEqual(R.extraText({ note: '', steps: [] }), '');
    assertEqual(R.againText(make('Spesa', { daysAgo: 1 }), TODAY), 'Di nuovo' + DOT + 'fatta ieri');
    assertEqual(R.againText(make('Spesa', { daysAgo: 4 }), TODAY), 'Di nuovo' + DOT + 'fatta dom 13 dic');
    assertEqual(R.againText({ ...make('Spesa', { daysAgo: 4 }), completedAt: null }, TODAY), 'Di nuovo');
  });

  test('recall: con cinquemila attività non fa aspettare', () => {
    const tasks = Array.from({ length: 5000 }, (_, i) => ({ ...make('x'), title: 'Attività numero ' + (i % 900) + ' di prova', done: true, completedAt: NOW - i * 3600000 }));
    const started = performance.now();
    assertEqual(R.suggest(tasks, 'attività num').length, 3);
    const first = performance.now() - started;
    const again = performance.now();
    for (let i = 0; i < 20; i++) R.suggest(tasks, 'prova ' + i);
    const later = (performance.now() - again) / 20;
    assert(first < 400 && later < 40, 'la prima volta ' + Math.round(first) + ' ms, poi ' + later.toFixed(1) + ' ms a lettera');
  });
})();
