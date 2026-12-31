/*
 * Test di «Il tuo anno» (js/year.js, P-018 passi 18.1 e 18.2; specifica in docs/anno.md): quali anni si raccontano, la riga che
 * li apre, quando Aura propone quello che finisce, il cielo, i riquadri, i momenti più pieni, quando si completa di più, le
 * abitudini, le liste, il saluto, che cosa va nell'immagine e le idee per l'anno nuovo. In fondo, registri a caso: l'anno è la
 * somma dei suoi giorni.
 */
(function () {
  'use strict';

  const { test, assert, assertEqual } = window.AuraTest;
  const { utils, points: P, motivation: Mo, habits: H, phrase: PH, year: Y } = window.Aura;

  const TODAY = '2026-12-29'; // martedì
  const at = (day, hour = 9) => utils.parseISODate(day).getTime() + hour * 60 * 60 * 1000;

  /** Un registro con questi completamenti e questi minuti di focus per giorno, senza eventi. */
  function stats(days = {}, focus = {}) {
    const base = P.emptyStats();
    Object.keys(days).forEach(day => { base.days[day] = { done: days[day], points: days[day] * 10 }; });
    return { ...base, focus: { ...focus } };
  }

  /** `count` giorni di fila dal giorno `from`, con `done` completamenti l'uno. */
  function row(from, count, done = 1) {
    const days = {};
    for (let i = 0; i < count; i++) days[utils.addDays(from, i)] = done;
    return days;
  }

  /** Un registro vero, con gli eventi: [giorno, ora, lista] per ogni attività completata. */
  function lived(...times) {
    let state = { tasks: [], stats: P.emptyStats() };
    times.forEach(([day, hour, list], i) => {
      const task = {
        id: 'a' + i, title: 'Attività ' + i, duration: 30, energy: 'medium', date: null, time: null, done: false, createdAt: i + 1, completedAt: null,
        pointsAwarded: null, repeat: null, seriesId: null
      };
      state = { ...state, tasks: state.tasks.concat(list ? { ...task, list } : task) };
      const result = P.setDone(state, task.id, true, at(day, hour));
      state = { tasks: result.tasks, stats: result.stats };
    });
    return state.stats;
  }

  const show = (data, year = 2026, today = TODAY, lists = [], histories = []) => Y.describe({ stats: data, lists }, year, today, histories);

  /* ---------- Quali anni ---------- */

  test('year.yearsOf: gli anni con almeno dieci attività completate, dal primo', () => {
    assertEqual(Y.yearsOf(stats(), TODAY), []);
    assertEqual(Y.yearsOf(stats({ '2026-11-09': 9 }, { '2026-11-10': 600 }), TODAY), [], 'nove non bastano, e il focus da solo nemmeno');
    assertEqual(Y.yearsOf(stats({ '2025-06-01': 10, '2024-02-29': 12, '2023-01-01': 3, '2026-11-09': 4, '2026-12-29': 6 }), TODAY), [2024, 2025, 2026]);
    assertEqual(Y.yearsOf(stats({ '2026-12-29': 5, '2026-12-30': 8 }), TODAY), [], 'un giorno nel futuro non conta');
  });

  test('year.startYear: a gennaio quello appena finito, poi l\'ultimo che ha qualcosa da raccontare', () => {
    const data = stats({ '2025-06-01': 10, '2026-11-09': 30, '2027-01-04': 15 });
    assertEqual([Y.startYear(data, '2026-12-31'), Y.startYear(data, '2027-01-05'), Y.startYear(data, '2027-01-31')], [2026, 2026, 2026]);
    assertEqual(Y.startYear(data, '2027-02-01'), 2027);
    assertEqual(Y.startYear(stats({ '2026-11-09': 30, '2027-02-01': 3 }), '2027-03-01'), 2026, 'il nuovo ha ancora poco da dire');
    assertEqual(Y.startYear(stats({ '2025-06-01': 10, '2027-01-04': 15 }), '2027-01-05'), 2027, 'quello appena finito è vuoto');
    assertEqual(Y.startYear(stats({ '2026-12-01': 9 }), TODAY), null);
  });

  test('year.move: di anno in anno, saltando quelli senza niente', () => {
    const data = stats({ '2023-06-01': 10, '2025-01-01': 4, '2026-11-09': 30 });
    assertEqual([Y.move(data, 2026, -1, TODAY), Y.move(data, 2023, 1, TODAY)], [2023, 2026]);
    assertEqual([Y.move(data, 2023, -1, TODAY), Y.move(data, 2026, 1, TODAY)], [2023, 2026], 'ai due capi si resta lì');
  });

  test('year.entry: la riga in fondo a «I tuoi numeri»', () => {
    assertEqual(Y.entry(stats({ '2026-12-01': 9 }), TODAY), null);
    assertEqual(Y.entry(stats({ '2026-12-01': 12 }), TODAY), { year: 2026, tag: 'Il tuo 2026', text: '12 attività' });
    assertEqual(Y.entry(stats({ '2026-12-01': 12345 }, { '2026-12-02': 500, '2026-12-03': 400 }), '2027-01-20'),
      { year: 2026, tag: 'Il tuo 2026', text: '12.345 attività\u00a0· 15\u00a0h di focus' });
  });

  test('year.isDue: Aura lo propone una volta, dal 27 dicembre al 15 gennaio, a chi ha qualcosa da rivedere', () => {
    const data = stats(row('2026-12-01', 15, 2));
    const due = (day, shownOn = null, from = data) => Y.isDue(from, shownOn, day);
    assertEqual(['2026-12-26', '2026-12-27', '2026-12-31', '2027-01-01', '2027-01-15', '2027-01-16'].map(day => due(day)), [false, true, true, true, true, false]);
    assertEqual([due(TODAY, '2026-12-27'), due('2027-01-10', '2026-12-31'), due('2027-01-10', '2027-01-03')], [false, false, false], 'già proposto');
    assertEqual([due(TODAY, '2026-01-04'), due('2027-01-10', '2026-01-04')], [true, true], 'quella volta era il 2025');
    assertEqual(due(TODAY, null, stats(row('2026-12-01', 14, 2))), false, 'ventotto attività non bastano');
    assertEqual(due(TODAY, null, stats(row('2026-12-01', 13, 9))), false, 'e nemmeno tredici giorni');
    assertEqual([Y.stripText(TODAY), Y.stripText('2027-01-03')], Array(2).fill({ kicker: 'Il tuo 2026', title: 'Rivediamolo' }));
  });

  /* ---------- Il cielo ---------- */

  test('year.monthsOf: dal primo mese con qualcosa a questo, o a dicembre', () => {
    const list = (data, year, today) => Y.monthsOf(Y.gather(data, year, today), today).map(({ key, name, length, done }) => [key, name, length, done]);
    const data = stats({ '2024-02-10': 2, '2024-04-30': 3, '2026-11-30': 4, '2026-12-29': 5 }, { '2026-10-31': 25 });
    assertEqual(list(data, 2026, TODAY), [['2026-10', 'ottobre', 31, 0], ['2026-11', 'novembre', 30, 4], ['2026-12', 'dicembre', 31, 5]], 'anche solo il focus');
    assertEqual(list(data, 2026, '2026-11-30').length, 2, 'l\'anno in corso finisce adesso');
    assertEqual(list(data, 2024, TODAY).map(month => month[2]), [29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31], 'il 2024 era bisestile');
  });

  test('year.sky: una stella per attività nella colonna del suo mese, e i mesi più in alto se più pieni', () => {
    const data = Y.gather(stats({ '2026-10-01': 1, '2026-10-31': 40, '2026-12-01': 82 }), 2026, TODAY);
    const months = Y.monthsOf(data, TODAY);
    const { layers, months: big, line } = Y.sky(data, months);
    const stars = layers.flat();
    assertEqual(stars.length, 1 + 30 + 30, 'al massimo trenta in un giorno, come nella settimana');
    assert(layers.every(layer => layer.length > 0), 'tre gruppi, dal più tenue');
    const column = (336 - 12) / 3;
    assert(stars.every(({ x, y, r }) => x >= 6 && x <= 330 && y >= 8 && y <= 182 && r > 0.5 && r < 2.5));
    assertEqual([0, 1, 2].map(slot => stars.filter(({ x }) => x >= 6 + slot * column && x < 6 + (slot + 1) * column).length), [31, 0, 30], 'novembre è vuoto');
    assertEqual(big, [{ x: 60, y: 93, isBest: false }, { x: 276, y: 28, isBest: true }], 'la metà delle attività, a metà altezza');
    assertEqual(line, 'M60 93L276 28');
    const same = Y.sky(data, months);
    assertEqual(same, { layers, months: big, line }, 'lo stesso anno, lo stesso cielo');
    const alone = Y.gather(stats({ '2026-12-01': 12 }), 2026, TODAY);
    const small = Y.sky(alone, Y.monthsOf(alone, TODAY));
    assertEqual([small.months, small.line, small.layers.flat().length > 0], [[], '', true], 'un mese solo: ci sono le stelle, ma nessuna grande');
    const late = Y.gather({ ...stats({ '2026-12-20': 8, '2026-12-23': 8 }), focus: { '2026-12-02': 25 } }, 2026, TODAY);
    const across = Y.sky(late, Y.monthsOf(late, TODAY)).layers.flat().map(({ x }) => x).sort((a, b) => a - b);
    assert(across[0] < 6 + 324 / 4 && across[7] < 6 + 324 / 4 && across[8] > 6 + 324 * 3 / 4 && across[15] <= 330, 'un mese solo cominciato tardi riempie il cielo: ' + across);
    const largest = count => {
      const crowd = Y.gather(stats({ ...row('2026-10-01', 90, 1), '2026-12-30': count - 90 }), 2026, '2026-12-31');
      return Math.max(...Y.sky(crowd, Y.monthsOf(crowd, '2026-12-31')).layers.flat().map(({ r }) => r));
    };
    const sizes = [100, 500, 1500, 6000].map(largest);
    assert(sizes[0] > sizes[1] && sizes[1] === sizes[2] && Math.abs(sizes[3] - sizes[2] / 2) < 0.02, 'con tante stelle si fanno più piccole: ' + sizes);
  });

  test('year.pathOf: tutte le stelle di un gruppo in un tracciato', () => {
    assertEqual(Y.pathOf([{ x: 10, y: 20, r: 1.5 }, { x: 30.4, y: 8, r: 0.7 }]),
      'M8.5 20a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0 -3 0M29.7 8a0.7 0.7 0 1 0 1.4 0a0.7 0.7 0 1 0 -1.4 0');
    assertEqual(Y.pathOf([]), '');
  });

  test('year: i nomi dei mesi, e quello che il cielo dice al lettore di schermo', () => {
    const few = show(stats({ '2026-11-09': 8, '2026-12-01': 12 }));
    assertEqual([few.months, few.skyLabel], [['Nov', 'Dic'], 'Il cielo del tuo 2026: 20 attività. Novembre 8, dicembre 12.']);
    assertEqual(few.skyNote, 'Ogni attività completata è una stella. Quelle grandi sono i mesi: più in alto, più attività.');
    const all = show(stats({ '2025-01-09': 8, '2025-12-01': 12 }), 2025);
    assertEqual(all.months.join(''), 'GFMAMGLASOND');
    assert(all.skyLabel.endsWith('Gennaio 8, febbraio 0, marzo 0, aprile 0, maggio 0, giugno 0, luglio 0, agosto 0, settembre 0, ottobre 0, novembre 0, dicembre 12.'));
    assertEqual(show(stats({ '2026-12-01': 12 })).skyNote, 'Ogni attività completata è una stella.');
  });

  /* ---------- I numeri e i momenti ---------- */

  test('year: in quanti giorni, da quando si usa Aura', () => {
    const days = (data, year, today) => show(data, year, today).days;
    assertEqual(days(stats(row('2026-11-09', 12))), 'In 12 giorni diversi, da lunedì 9\u00a0novembre.');
    assertEqual(days(stats(row('2026-11-09', 12)), 2026, '2026-12-26'), 'Finora in 12 giorni diversi, da lunedì 9\u00a0novembre.');
    assertEqual(days(stats(row('2026-01-31', 12))), 'In 12 giorni diversi.', 'chi ha cominciato a gennaio c\'era quasi dall\'inizio');
    assertEqual(days(stats({ ...row('2025-03-01', 12), ...row('2026-03-01', 11) })), 'In 11 giorni diversi.', 'l\'anno prima c\'era già');
    assertEqual(days(stats({ ...row('2025-03-01', 12), ...row('2026-03-01', 11) }), 2025), 'In 12 giorni diversi, da sabato 1\u00a0marzo.');
    assertEqual(days(stats({ '2026-02-10': 10 })), 'In un giorno solo, da martedì 10\u00a0febbraio.');
  });

  test('year.longestRun: la serie più lunga dentro l\'anno, con i giorni riparati', () => {
    const run = (data, repaired = []) => Y.longestRun(Y.gather(data, 2026, TODAY), new Set(repaired));
    const data = stats({ ...row('2026-03-26', 5), ...row('2026-10-03', 4), ...row('2026-10-08', 2) });
    assertEqual(run(data), { length: 5, from: '2026-03-26', to: '2026-03-30' }, 'con il cambio d\'ora in mezzo');
    assertEqual(run(data, ['2026-10-07', '2025-10-01']), { length: 7, from: '2026-10-03', to: '2026-10-09' }, 'il giorno riparato unisce le due');
    assertEqual(run(stats(row('2025-12-20', 20))), { length: 8, from: '2026-01-01', to: '2026-01-08' }, 'una serie a cavallo comincia il primo gennaio');
    assertEqual(run(stats({ ...row('2026-05-01', 3), ...row('2026-06-01', 3) })).from, '2026-05-01', 'a parità, la prima');
    assertEqual(run(stats({}, { '2026-05-01': 25 })), null);
  });

  test('year: i riquadri, solo per quello che c\'è stato', () => {
    const tiles = (data, year, today) => show(data, year, today).tiles.map(({ key, value, label, note }) => [key, value, label, note].join('|'));
    const data = { ...stats(row('2026-10-28', 23, 2), { '2026-11-02': 90, '2026-11-03': 200 }), totalPoints: 2000 };
    assertEqual(tiles(data), ['focus|4\u00a0h\u00a050\u00a0min|di focus|Il tempo di 2 film', 'run|23\u00a0giorni|di fila|28\u00a0ottobre – 19\u00a0novembre', 'points|460|punti guadagnati|Il tuo livello: Cometa']);
    assertEqual(tiles(stats({ '2026-11-02': 5, '2026-11-03': 5 }, { '2026-11-02': 100 })).slice(0, 2),
      ['focus|1\u00a0h\u00a040\u00a0min|di focus|', 'points|100|punti guadagnati|Il tuo livello: Scintilla'], 'due giorni non sono una serie, e un film solo non si dice');
    assertEqual(tiles(data, 2026, '2027-02-01')[2], 'points|460|punti guadagnati|', 'riguardando un anno di prima il livello di adesso non c\'entra');
    assertEqual([Y.rangeText('2026-10-03', '2026-10-25'), Y.rangeText('2026-01-01', '2026-02-01')], ['3 – 25\u00a0ottobre', '1\u00a0gennaio – 1\u00a0febbraio']);
  });

  test('year: il giorno, la settimana e il mese più pieni', () => {
    const moments = (data, year) => show(data, year).moments.map(({ label, value, count }) => [label, value, count].join('|'));
    assertEqual(moments(stats({ '2026-09-15': 14, '2026-09-16': 1, '2026-10-05': 8, '2026-10-06': 8, '2026-10-26': 7 })),
      ['Il giorno|martedì 15\u00a0settembre|14 attività', 'La settimana|5 – 11 ottobre|16 attività', 'Il mese|ottobre|23 attività']);
    assertEqual(moments(stats({ '2026-12-28': 12 })), [], 'un giorno solo non batte nessuno');
    assertEqual(moments(stats({ '2026-12-28': 1, '2026-12-29': 11 })), ['Il giorno|martedì 29\u00a0dicembre|11 attività'], 'stessa settimana e stesso mese');
    assertEqual(moments(stats({ '2025-12-29': 9, '2025-12-30': 1, '2025-06-02': 2, '2026-01-01': 30 }), 2025)[1], 'La settimana|29 dicembre 2025 – 4 gennaio 2026|10 attività',
      'a cavallo di due anni contano solo i giorni di qui');
    assertEqual(moments(stats(row('2026-03-02', 10))), ['La settimana|2 – 8 marzo|7 attività'], 'un\'attività al giorno: nessun giorno è più pieno');
  });

  /* ---------- Quando ---------- */

  test('year: quando completi di più, il giorno e la parte del giorno', () => {
    const chart = (data, today) => show(data, 2026, today).when;
    assertEqual(chart(stats({ '2026-12-01': 19 })), null, 'diciannove sono poche');
    const when = chart(stats({ '2026-12-01': 9, '2026-12-08': 6, '2026-12-06': 5 }));
    assertEqual(when.bars.map(bar => [bar.letter, bar.value, bar.share, bar.isBest].join()), ['L,0,0,false', 'M,15,1,true', 'M,0,0,false', 'G,0,0,false', 'V,0,0,false', 'S,0,0,false', `D,5,${1 / 3},false`]);
    assertEqual(when.label, 'Attività completate per giorno della settimana: lunedì 0, martedì 15, mercoledì 0, giovedì 0, venerdì 0, sabato 0, domenica 5.');
    assertEqual(when.text, 'Il tuo giorno è stato il martedì.', 'senza l\'ora non si dice la parte del giorno');
    assertEqual(chart(stats({ '2026-12-06': 25 })).text, 'Il tuo giorno è stato la domenica.');
    const tied = chart(stats({ '2026-12-01': 10, '2026-12-02': 10 }));
    assertEqual([tied.text, tied.bars.some(bar => bar.isBest)], ['', false], 'pari: nessuno vince');
  });

  test('year: le parti del giorno vengono dagli eventi, e la notte passa la mezzanotte', () => {
    const many = (count, hour, day = '2026-12-01') => Array.from({ length: count }, () => [day, hour]);
    assertEqual(Y.partsOf(lived(['2026-12-01', 5], ['2026-12-01', 11], ['2026-12-01', 12], ['2026-12-01', 18], ['2026-12-01', 22], ['2026-12-01', 23], ['2026-12-02', 4], ['2025-12-02', 9]), 2026), [2, 1, 2, 2]);
    assertEqual(show(lived(...many(15, 8), ...many(10, 20))).when.text, 'Il tuo giorno è stato il martedì. Hai completato di più la mattina, 60 volte su 100.');
    assertEqual(Y.partText([19, 0, 0, 0]), '', 'è presto per dirlo');
    assertEqual(Y.partText([0, 0, 0, 20]), 'Hai completato di più la notte, sempre.');
    assertEqual(Y.partText([7, 7, 6, 0]), 'Hai completato un po\' a tutte le ore.');
    assertEqual(Y.partText([0, 8, 6, 6]), 'Hai completato di più il pomeriggio, 40 volte su 100.');
  });

  /* ---------- Abitudini, liste, saluto ---------- */

  test('year: le abitudini fatte più volte nell\'anno, dalla più tenuta', () => {
    const history = (count, from = '2026-10-01', state = 'done') => Array.from({ length: count }, (_, i) => ({ day: utils.addDays(from, i), state }));
    const habit = (title, turns) => ({ habit: { title }, series: 's-' + title, history: turns });
    const rows = Y.habitRows([
      habit('Leggere', history(4)), habit('Correre', history(2)), habit('Bere acqua', history(900, '2023-01-01')), habit('Camminare', history(40).concat(history(5, '2026-11-20', 'missed')))
    ], 2026);
    assertEqual(rows, [{ series: 's-Camminare', title: 'Camminare', count: '40 volte' }, { series: 's-Leggere', title: 'Leggere', count: '4 volte' }], 'due volte sono poche, e il resto era prima');
    assertEqual(Y.habitRows(Array.from({ length: 8 }, (_, i) => habit('A' + i, history(3 + i))), 2026).map(row => row.title), ['A7', 'A6', 'A5', 'A4', 'A3']);
    assertEqual(H.histories([], P.emptyStats(), TODAY, true), []);
  });

  test('year: le liste contano tutto l\'anno, e solo quello', () => {
    const data = lived(['2025-12-31', 9, 'casa'], ['2026-01-01', 9, 'casa'], ['2026-06-01', 9, 'casa'], ['2026-12-29', 9, 'lavoro'], ['2026-12-29', 10]);
    const lists = [{ id: 'lavoro', name: 'Lavoro', color: 'blue', createdAt: 1 }, { id: 'casa', name: 'Casa', color: 'orange', createdAt: 2 }];
    assertEqual(show(data, 2026, TODAY, lists).lists.map(row => [row.name, row.color, row.count, row.share]), [['Casa', 'orange', 2, 1], ['Lavoro', 'blue', 1, 0.5], ['Senza lista', null, 1, 0.5]]);
  });

  test('year.closing: il saluto quando l\'anno finisce, e per tutto gennaio', () => {
    const on = (year, today) => { const text = Y.closing(year, today); return text && text.title + ' ' + text.text; };
    assertEqual([on(2026, '2026-12-26'), on(2026, '2026-12-27')], [null, 'Buon 2027! Grazie di aver passato il 2026 con me.']);
    assertEqual([on(2026, '2027-01-31'), on(2026, '2027-02-01')], ['Buon 2027! Il 2026 resta qui, quando vuoi riguardarlo.', null]);
    assertEqual([on(2025, TODAY), on(2027, '2027-01-02')], [null, null]);
  });

  /* ---------- L'immagine e l'anno nuovo ---------- */

  test('year.picture: nell\'immagine solo numeri, al massimo tre, e a parole per il lettore di schermo', () => {
    const data = stats({ ...row('2026-10-01', 40, 30), '2026-12-29': 5 }, { '2026-10-02': 90, '2026-10-03': 200 });
    const card = Y.picture(data, 2026, TODAY);
    assertEqual([card.year, card.title, card.done, card.doneLabel, card.days], [2026, 'Il mio 2026', '1205', 'attività completate', 'in 41 giorni diversi']);
    assertEqual(card.numbers, [{ value: '4\u00a0h\u00a050\u00a0min', label: 'di focus' }, { value: '40\u00a0giorni', label: 'di fila' }, { value: 'ottobre', label: 'il mese più pieno' }]);
    assertEqual([card.months, card.sky.layers.flat().length], [['Ott', 'Nov', 'Dic'], 1205]);
    assertEqual(card.label.replace(/\u00a0/g, ' '), 'Il mio 2026: 1205 attività completate in 41 giorni diversi; 4 h 50 min di focus; 40 giorni di fila; ottobre, il mese più pieno.');
    const small = Y.picture(stats({ '2026-12-28': 12 }), 2026, TODAY);
    assertEqual([small.numbers, small.label], [[], 'Il mio 2026: 12 attività completate in un giorno solo.'], 'senza focus, serie e mesi da confrontare restano le attività');
    assertEqual([Y.picture(data, 2026, '2026-12-26').title, Y.picture(data, 2026, '2027-06-01').title], ['Il mio 2026, finora', 'Il mio 2026']);
  });

  test('year.picture: né i titoli delle attività né i nomi delle liste', () => {
    const data = lived(...Array.from({ length: 12 }, (_, i) => ['2026-12-' + (10 + i), 9, 'casa']));
    const text = JSON.stringify(Y.picture(data, 2026, TODAY));
    assertEqual([text.includes('Attività '), text.includes('casa')], [false, false]);
  });

  const task = (title, fields = {}) => ({ title, repeat: { every: 'day' }, done: false, ...fields });
  const says = (...args) => { const found = Y.ideas(...args); return found && found.items.map(({ say }) => say.split(' ')[0]).join(' '); };

  test('year.ideas: qualche idea a fine anno e per tutto gennaio, tra quelle che non ci sono già', () => {
    assertEqual([says([], 2026, '2026-12-26'), says([], 2026, '2027-02-01'), says([], 2025, TODAY)], [null, null, null], 'negli altri mesi no');
    const { title, items } = Y.ideas([], 2026, TODAY);
    assertEqual([title, items.length, items[0]],
      ['E nel 2027?', 4, { say: 'Camminare mezz\'ora ogni giorno alle 18', phrase: 'Camminare mezz\'ora ogni giorno alle 18 dal 1 gennaio', isOwn: false }]);
    assertEqual(Y.ideas([], 2026, '2027-01-10').items[0].phrase, 'Camminare mezz\'ora ogni giorno alle 18', 'a gennaio si comincia subito');
    const own = [task('Fare una passeggiata'), task('LÉGGERE a letto'), task('Bere acqua', { repeat: null }), task('Chiamare la nonna', { done: true })];
    assertEqual(says(own, 2026, TODAY), 'Bere Chiamare Stretching Mettere', 'conta solo quello che si ripete ed è da fare');
    assertEqual(Y.ideas(Y.IDEAS.map(idea => task(idea.say)), 2026, TODAY), null, 'ci sono già tutte');
  });

  test('year.ideas: quelle già nella pagina restano al loro posto, anche aggiunte', () => {
    const shown = Y.ideas([], 2026, TODAY).items.map(({ say }) => say);
    const { items } = Y.ideas([task('Leggere')], 2026, TODAY, shown);
    assertEqual(items.map(({ say, isOwn }) => [say === shown[1], isOwn]), [[false, false], [true, true], [false, false], [false, false]]);
    assertEqual(items.map(({ say }) => say), shown);
  });

  test('year.ideas: ogni idea è una frase che «Nuova attività» capisce, con l\'ora, la ripetizione e il suo inizio', () => {
    const parse = (phrase, now) => PH.parse(phrase, now, { lists: [] });
    Y.IDEAS.forEach(({ say }) => {
      const later = parse(say + ' dal 1 gennaio', new Date(2026, 11, 29, 23, 30));
      const soon = parse(say, new Date(2027, 0, 10, 9));
      assert(later.repeat && /^[0-9]{2}:[0-9]{2}$/.test(later.time) && later.date >= '2027-01-01' && later.date <= '2027-01-07', say + ': ' + JSON.stringify(later));
      assert(soon.repeat && soon.time === later.time && soon.date >= '2027-01-10' && soon.date <= '2027-01-17', say);
      assertEqual([soon.title, /ogni|alle|gennaio|[0-9]/.test(later.title)], [later.title, false], say);
      assertEqual(says([task(later.title)], 2026, TODAY).includes(say.split(' ')[0]), false, 'aggiunta così com\'è, Aura la riconosce: ' + say);
    });
  });

  /* ---------- Tutto insieme ---------- */

  test('year.describe: l\'anno pronto da disegnare', () => {
    const view = show(stats({ '2025-05-01': 11, ...row('2026-11-09', 20, 60) }, { '2026-11-10': 45 }), 2026);
    assertEqual([view.title, view.hasBefore, view.hasAfter, view.done, view.doneLabel], ['Il tuo 2026', true, false, '1200', 'attività completate']);
    assertEqual(view.say, 'Il tuo 2026: 1200 attività e 45 min di focus.');
    assertEqual([view.habits, view.lists, view.closing.title], [[], [], 'Buon 2027!']);
    const before = show(stats({ '2025-05-01': 11, '2026-11-09': 20 }), 2025);
    assertEqual([before.hasBefore, before.hasAfter, before.closing, before.say], [false, true, null, 'Il tuo 2025: 11 attività.']);
  });

  test('year: con registri a caso, l\'anno è la somma dei suoi giorni e il cielo ha tante stelle quante attività', () => {
    let seed = 20261231;
    const random = max => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % max; };
    for (let run = 0; run < 25; run++) {
      const days = {};
      const focus = {};
      for (let i = 0; i < 120; i++) {
        days[utils.addDays('2024-12-01', random(760))] = 1 + random(9);
        focus[utils.addDays('2024-12-01', random(760))] = 5 + random(90);
      }
      const data = stats(days, focus);
      Y.yearsOf(data, TODAY).forEach(year => {
        const own = map => Object.keys(map).filter(day => day.startsWith(year + '-') && day <= TODAY);
        const done = own(days).reduce((total, day) => total + days[day], 0);
        const gathered = Y.gather(data, year, TODAY);
        assertEqual([gathered.done, gathered.focus, gathered.activeDays], [done, own(focus).reduce((total, day) => total + focus[day], 0), own(days).length]);
        const months = Y.monthsOf(gathered, TODAY);
        assertEqual(months.reduce((total, month) => total + month.done, 0), done, 'i mesi');
        const view = show(data, year);
        assertEqual(view.sky.layers.flat().length, done, 'il cielo');
        if (view.when) assertEqual(view.when.bars.reduce((total, bar) => total + Number(bar.value), 0), done, 'i giorni della settimana');
        const week = view.moments.find(({ key }) => key === 'week');
        const weeks = Mo.weekFrom(data, '2026-12-28').done;
        assert(!week || year !== 2026 || Number(week.count.split(' ')[0]) >= Math.min(weeks, done), 'nessuna settimana batte la più piena');
        assertEqual(Y.monthNames(months).length, months.length);
      });
    }
  });
})();
