/*
 * Test di «Le tue settimane» (js/weeks.js, P-013 passo 13.5; specifica in docs/settimane.md): quali settimane ci sono, la
 * riga che le apre, quando Aura propone quella scorsa, il confronto, i grafici, le frasi, le abitudini tenute, le attività
 * di ogni lista e la settimana intera pronta da disegnare. In fondo, registri a caso: le settimane insieme fanno il totale.
 */
(function () {
  'use strict';

  const { test, assert, assertEqual } = window.AuraTest;
  const { utils, tasks: T, lists: LS, points: P, motivation: Mo, habits: H, weeks: W } = window.Aura;

  const TODAY = '2026-12-17'; // giovedì: questa settimana comincia lunedì 14, la scorsa lunedì 7
  const THIS = '2026-12-14';
  const LAST = '2026-12-07';
  const at = (day, hour = 9) => utils.parseISODate(day).getTime() + hour * 60 * 60 * 1000;

  /** Un registro con questi completamenti e questi minuti di focus per giorno, senza eventi. */
  function stats(days = {}, focus = {}) {
    const base = P.emptyStats();
    Object.keys(days).forEach(day => { base.days[day] = { done: days[day], points: days[day] * 10 }; });
    return { ...base, focus: { ...focus } };
  }

  /** Una pagina che si vive come nell'app: add(titolo, lista, ripetizione) e done(id, giorno), con attività e registro. */
  function page(lists = []) {
    const state = { tasks: [], stats: P.emptyStats(), lists };
    let count = 0;
    return Object.assign(state, {
      add(title, { list, repeat = null, date = null } = {}) {
        count += 1;
        const id = 'a' + count;
        const task = {
          id, title, duration: 30, energy: 'medium', date, time: null, done: false, createdAt: count, completedAt: null,
          pointsAwarded: null, repeat, seriesId: repeat ? id : null
        };
        state.tasks = state.tasks.concat(list === undefined ? task : { ...task, list });
        return id;
      },
      done(id, day, hour) {
        const result = P.setDone(state, id, true, at(day, hour));
        Object.assign(state, { tasks: result.tasks, stats: result.stats });
        return result.next ? result.next.id : null;
      },
      /** Tutte le attività di una volta: [titolo, lista, giorno]. */
      fill(...items) {
        items.forEach(([title, list, day]) => state.done(state.add(title, { list }), day));
        return state;
      },
      show: (monday, today = TODAY) => W.describe(state, monday, today, H.histories(state.tasks, state.stats, today, true))
    });
  }

  const HOME = { id: 'casa', name: 'Casa', color: 'orange', createdAt: 1 };
  const WORK = { id: 'lavoro', name: 'Lavoro', color: 'blue', createdAt: 2 };
  const EMPTY = { id: 'studio', name: 'Studio', color: 'violet', createdAt: 3 };

  /* ---------- Quali settimane ---------- */

  test('weeks.bounds e weeks.move: dalla settimana della prima cosa a questa, un passo alla volta', () => {
    assertEqual(W.bounds(stats(), TODAY), { first: THIS, last: THIS }, 'registro vuoto: solo questa');
    const data = stats({ '2026-11-26': 2, '2026-12-08': 0 }, { '2026-12-01': 25 });
    assertEqual(W.bounds(data, TODAY), { first: '2026-11-23', last: THIS }, 'da giovedì 26 novembre');
    assertEqual(W.bounds(stats({}, { '2026-12-01': 25 }), TODAY).first, '2026-11-30', 'anche solo il focus');
    assertEqual(W.bounds(stats({ '2027-01-05': 1 }), TODAY), { first: THIS, last: THIS }, 'un giorno nel futuro non conta');
    assertEqual([W.move(data, LAST, -1, TODAY), W.move(data, LAST, 1, TODAY)], ['2026-11-30', THIS]);
    assertEqual([W.move(data, '2026-11-23', -1, TODAY), W.move(data, THIS, 1, TODAY)], ['2026-11-23', THIS], 'ai due capi si resta lì');
    assertEqual(W.move(stats({ '2026-03-20': 1 }), '2026-03-30', -1, '2026-04-02'), '2026-03-23', 'con il cambio d\'ora');
  });

  test('weeks.startWeek: la scorsa o, se è vuota, l\'ultima di prima con qualcosa', () => {
    assertEqual(W.startWeek(stats({ '2026-12-10': 1 }), TODAY), LAST);
    assertEqual(W.startWeek(stats({ '2026-11-26': 2 }, { '2026-11-05': 10 }), TODAY), '2026-11-23');
    assertEqual(W.startWeek(stats({ '2026-12-16': 3 }), TODAY), null, 'solo questa settimana');
    assertEqual(W.startWeek(stats(), TODAY), null);
  });

  test('weeks.entry: la riga dice la settimana scorsa, o che ce ne sono altre; la prima settimana non c\'è', () => {
    assertEqual(W.entry(stats({ '2026-12-08': 2, '2026-12-10': 3 }), TODAY), { tag: 'Settimana scorsa', text: '5\u00a0attività\u00a0· il giorno migliore è stato giovedì' });
    assertEqual(W.entry(stats({ '2026-11-26': 2 }), TODAY), { tag: 'Le tue settimane', text: 'Riguarda quelle di prima' });
    assertEqual(W.entry(stats({ '2026-12-15': 2 }), TODAY), null);
  });

  test('weeks.isDue: Aura propone la settimana scorsa una volta sola, se c\'è qualcosa da raccontare', () => {
    const data = stats({ '2026-12-10': 1 });
    assert(W.isDue(data, null, THIS), 'il lunedì');
    assert(W.isDue(data, null, TODAY), 'o alla prima apertura della settimana, se il lunedì Aura non si è aperta');
    assert(W.isDue(data, '2026-12-13', THIS), 'proposta l\'ultima volta la settimana prima');
    assert(!W.isDue(data, THIS, TODAY) && !W.isDue(data, TODAY, TODAY), 'già proposta questa settimana');
    assert(!W.isDue(data, '2026-12-20', THIS), 'la settimana arriva a domenica');
    assert(W.isDue(data, '2027-06-01', THIS), 'un giorno nel futuro (l\'orologio era sbagliato) non la blocca');
    assert(W.isDue(stats({}, { '2026-12-13': 5 }), null, THIS), 'anche solo il focus');
    assert(!W.isDue(stats({ '2026-12-14': 4, '2026-12-06': 4 }), null, THIS), 'la settimana scorsa era vuota');
  });

  test('weeks.whenText: questa, scorsa, e quante settimane fa', () => {
    const when = monday => W.whenText(monday, TODAY);
    assertEqual([THIS, LAST, '2026-11-30', '2025-12-15'].map(when), ['Questa settimana', 'Settimana scorsa', '2 settimane fa', '52 settimane fa']);
    assertEqual(W.whenText('2026-03-23', '2026-04-05'), 'Settimana scorsa', 'con il cambio d\'ora');
  });

  /* ---------- Numeri, grafici, frasi ---------- */

  test('weeks.compareText: di più si dice quanto, di meno soltanto quant\'era', () => {
    const say = (value, before) => W.compareText(value, before, utils.formatNumber);
    assertEqual([say(23, 18), say(5, 5), say(23, 26), say(4, 0)],
      ['5 in più della settimana prima', 'Come la settimana prima', 'La settimana prima: 26', '4 in più della settimana prima']);
    assertEqual(W.compareText(250, 210, utils.formatDuration), '40\u00a0min in più della settimana prima');
    assertEqual(W.compareText(90, 250, utils.formatDuration), 'La settimana prima: 4\u00a0h\u00a010\u00a0min', 'la durata non si divide a fine riga');
  });

  test('weeks.tiles: solo quello che c\'è stato, e dopo una settimana vuota nessun confronto', () => {
    const data = stats({ '2026-12-08': 1, '2026-12-01': 3 }, { '2026-12-09': 130 });
    const week = monday => Mo.weekFrom(data, monday);
    assertEqual(W.tiles(week(LAST), week('2026-11-30')), [
      { key: 'done', value: '1', label: 'attività', note: 'La settimana prima: 3' },
      { key: 'focus', value: '2 h 10 min', label: 'di focus', note: '2\u00a0h\u00a010\u00a0min in più della settimana prima' }
    ]);
    assertEqual(W.tiles(week('2026-11-30'), week('2026-11-23')), [{ key: 'done', value: '3', label: 'attività', note: '' }]);
    assertEqual(W.tiles(week('2026-11-23'), week('2026-11-16')), []);
  });

  test('weeks.charts: una colonna per giorno, con il numero, il giorno migliore e un puntino per quelli che verranno', () => {
    const data = stats({ '2026-12-14': 2, '2026-12-15': 4, '2026-12-17': 1 }, { '2026-12-15': 50 });
    const [done, focus] = W.charts(Mo.weekFrom(data, THIS), TODAY);
    assertEqual([done.key, done.title, focus.key, focus.title], ['done', 'Attività completate', 'focus', 'Minuti di focus']);
    assertEqual(done.bars.map(bar => bar.letter).join(''), 'LMMGVSD');
    assertEqual(done.bars.map(bar => bar.value), ['2', '4', '0', '1', '·', '·', '·']);
    assertEqual(done.bars.map(bar => bar.share), [0.5, 1, 0, 0.25, 0, 0, 0]);
    assertEqual(done.bars.findIndex(bar => bar.isToday), 3);
    assertEqual([done.bars.findIndex(bar => bar.isBest), focus.bars.findIndex(bar => bar.isBest)], [1, -1], 'il migliore è per le attività');
    assertEqual(done.label, 'Attività completate: lunedì 2, martedì 4, mercoledì 0, giovedì 1.');
    assertEqual(focus.bars.map(bar => bar.value).slice(0, 4), ['0', '50', '0', '0']);
    assert(W.charts(Mo.weekFrom(stats({ '2026-12-08': 3 }), LAST), TODAY)[0].bars.every(bar => !bar.isBest), 'un giorno solo non è il migliore');
    assertEqual(W.charts(Mo.weekFrom(data, LAST), TODAY), [], 'una settimana vuota non ha grafici');
  });

  test('weeks.notes: in quanti giorni e il giorno migliore, solo quando hanno senso', () => {
    const notes = (data, monday = LAST) => W.notes({ ...Mo.weekFrom(data, monday), isCurrent: monday === THIS });
    assertEqual(notes(stats({ '2026-12-07': 1, '2026-12-08': 6, '2026-12-11': 2 })),
      ['Hai completato qualcosa in 3 giorni su 7.', 'Il giorno migliore è stato martedì, con 6 attività.']);
    const all = {};
    for (let i = 0; i < 7; i += 1) all[utils.addDays(LAST, i)] = i + 1;
    assertEqual(notes(stats(all)), ['Hai completato qualcosa ogni giorno.', 'Il giorno migliore è stato domenica, con 7 attività.']);
    assertEqual(notes(stats({ '2026-12-14': 1, '2026-12-16': 5 }), THIS), ['Finora il giorno migliore è mercoledì, con 5 attività.'],
      'questa settimana non è ancora finita');
    assertEqual(notes(stats({ '2026-12-08': 4 })), [], 'un giorno solo: lo dice già il grafico');
    assertEqual(notes(stats({}, { '2026-12-08': 40 })), [], 'solo focus');
  });

  test('weeks.isRecord e weeks.recordText: più di ogni altra settimana, e con almeno altre due da battere', () => {
    const say = (data, monday) => W.recordText(data, { ...Mo.weekFrom(data, monday), isCurrent: monday === THIS });
    const best = stats({ '2026-12-14': 9, '2026-12-08': 8, '2026-11-30': 7 });
    assertEqual([say(best, THIS), say(best, LAST)], ['È già la tua settimana migliore', '']);
    assertEqual(say(stats({ '2026-12-14': 3, '2026-12-08': 8, '2026-11-30': 7 }), LAST), 'La tua settimana migliore');
    assertEqual(say(stats({ '2026-11-30': 7 }, { '2026-12-08': 90 }), LAST), '', 'solo focus: niente da battere');
    const record = data => W.isRecord(data, Mo.weekFrom(data, LAST));
    assert(record(stats({ '2026-12-08': 5, '2026-12-13': 3, '2026-11-30': 7, '2026-12-14': 6 })), '8 contro 7 e 6');
    assert(!record(stats({ '2026-12-08': 5, '2026-12-13': 3, '2026-11-30': 7, '2026-12-14': 4, '2026-12-16': 4 })), 'a pari merito no');
    assert(!record(stats({ '2026-12-08': 8, '2026-11-30': 2 })), 'due settimane sono poche');
    assert(!record(stats({ '2026-12-08': 8, '2026-11-30': 2, '2026-11-20': 0 })), 'una settimana vuota non conta');
  });

  test('weeks.emptyText: una settimana vuota non è un rimprovero', () => {
    [true, false].map(W.emptyText).forEach(({ title, text }) => {
      assert(!/non hai|dovev|perso|mancat|peccato|niente di fatto/i.test(title + text), title + ': ' + text);
    });
  });

  /* ---------- Abitudini ---------- */

  test('weeks.habitRows: le volte della settimana, nel giorno per cui erano, e quali abitudini sono state tenute', () => {
    const state = page();
    let walk = state.add('Camminata', { repeat: { every: 'day' }, date: LAST });
    ['2026-12-07', '2026-12-08', '2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13', '2026-12-14'].forEach(day => { walk = state.done(walk, day); });
    let gym = state.add('Palestra', { repeat: { every: 'week', days: [1, 4] }, date: LAST });
    gym = state.done(gym, '2026-12-08'); // quella di lunedì, fatta martedì: vale per lunedì
    gym = state.done(gym, '2026-12-10');
    state.add('Bollette', { repeat: { every: 'month', day: 9 }, date: '2026-12-09' }); // mai fatta
    state.add('Tasse', { repeat: { every: 'year', month: 12, day: 8 }, date: '2026-12-08' }); // una scadenza, non un'abitudine

    const rows = state.show(LAST).habits;
    assertEqual(rows.map(row => [row.title, row.countText, row.isKept]), [['Camminata', '6 su 7', false], ['Palestra', '2 su 2', true]],
      'quella mai fatta non si nomina');
    assertEqual(rows[0].days, ['done', 'done', 'missed', 'done', 'done', 'done', 'done']);
    assertEqual(rows[1].days, ['done', null, null, 'done', null, null, null]);
    assertEqual(rows.map(row => row.text), ['Fatta 6 volte su 7.', 'Fatta 2 volte su 2.']);

    const now = state.show(THIS).habits;
    assertEqual(now.map(row => [row.title, row.countText, row.isKept]), [['Camminata', '1 su 3', false]], 'questa settimana, fin qui');
    assertEqual(now[0].days, ['done', 'missed', 'missed', 'open', null, null, null]);
    assertEqual(now[0].text, 'Fatta 1 volta su 3. Da fare oggi.');
    state.tasks = T.removeCompleted(state.tasks).tasks;
    assertEqual(state.show(LAST).habits, rows, 'dopo «Svuota» è lo stesso');
  });

  test('weeks.habitRows: anche una settimana di molto tempo fa, oltre i pallini di Motivazione', () => {
    const state = page();
    let walk = state.add('Camminata', { repeat: { every: 'day' }, date: '2026-09-07' });
    for (let day = '2026-09-07'; day < TODAY; day = utils.addDays(day, 1)) {
      if (day !== '2026-09-16' && day !== '2026-11-20') walk = state.done(walk, day);
    }
    assertEqual(state.show('2026-09-07').habits[0].countText, '7 su 7');
    assertEqual(state.show('2026-09-14').habits[0].days, ['done', 'done', 'missed', 'done', 'done', 'done', 'done']);
    assertEqual(H.list(state.tasks, state.stats, TODAY)[0].dots.length, 14, 'la card resta con le ultime 14');
  });

  /* ---------- Liste ---------- */

  test('weeks.listRows: le completate di ogni lista, dalla più usata, e in fondo quelle senza', () => {
    const state = page([HOME, WORK, EMPTY]).fill(
      ['Piatti', 'casa', '2026-12-07'], ['Relazione', 'lavoro', '2026-12-08'], ['Riunione', 'lavoro', '2026-12-13'], ['Latte', undefined, '2026-12-09'],
      ['Posta', null, '2026-12-10'], ['Libro', undefined, '2026-12-10'], ['Email', 'lavoro', '2026-12-14'], ['Bucato', 'casa', '2026-12-06']);
    const rows = [
      { id: 'lavoro', name: 'Lavoro', color: 'blue', count: 2, share: 2 / 3 },
      { id: 'casa', name: 'Casa', color: 'orange', count: 1, share: 1 / 3 },
      { id: null, name: 'Senza lista', color: null, count: 3, share: 1 }
    ];
    assertEqual(state.show(LAST).lists, rows, 'dal lunedì alla domenica compresi');
    state.tasks = T.removeCompleted(state.tasks).tasks;
    assertEqual(state.show(LAST).lists, rows, 'dopo «Svuota» è lo stesso');
    assertEqual(state.show(THIS).lists, [{ id: 'lavoro', name: 'Lavoro', color: 'blue', count: 1, share: 1 }], 'tutte in una lista');
    state.lists = [HOME];
    assertEqual(state.show(LAST).lists.map(row => [row.name, row.count]), [['Casa', 1], ['Senza lista', 5]], 'una lista eliminata non ha più un nome');
    state.lists = [EMPTY];
    assertEqual(state.show(LAST).lists, [], 'nessuna attività in una lista: la parte non c\'è');
  });

  test('weeks.listRows: a pari attività nell\'ordine delle liste, e quelle di prima della v9 sono senza lista', () => {
    const state = page([HOME, WORK]).fill(['Relazione', 'lavoro', '2026-12-08'], ['Piatti', 'casa', '2026-12-08']);
    assertEqual(state.show(LAST).lists.map(row => row.name), ['Casa', 'Lavoro']);
    state.stats = P.derive({ ...state.stats, legacy: { ...P.emptyLegacy(), days: { '2026-12-09': { done: 4, points: 90 } } } });
    assertEqual(state.show(LAST).lists.map(row => [row.name, row.count]), [['Casa', 1], ['Lavoro', 1], ['Senza lista', 4]]);
  });

  test('weeks.listRows: un colore di una versione più nuova mostra quello di sempre', () => {
    const state = page([{ ...HOME, color: 'lime' }]).fill(['Piatti', 'casa', '2026-12-08']);
    assertEqual(state.show(LAST).lists[0].color, LS.LISTS.order[0]);
  });

  /* ---------- La settimana intera ---------- */

  test('weeks.describe: la settimana scorsa, pronta da disegnare', () => {
    const state = page([WORK]).fill(['Relazione', 'lavoro', '2026-12-08'], ['Latte', undefined, '2026-12-08'], ['Riunione', 'lavoro', '2026-12-10'], ['Email', 'lavoro', '2026-12-02']);
    state.stats = { ...state.stats, focus: { '2026-12-10': 65 } };
    const view = state.show(LAST);
    assertEqual([view.range, view.when, view.hasBefore, view.hasAfter, view.empty], ['7 – 13 dicembre', 'Settimana scorsa', true, true, null]);
    assertEqual(view.tiles.map(tile => tile.value + ' ' + tile.label), ['3 attività', '1 h 5 min di focus']);
    assertEqual(view.record, '', 'due settimane sono poche per dire la migliore');
    assertEqual(view.charts.map(chart => chart.key), ['done', 'focus']);
    assertEqual(view.notes, ['Hai completato qualcosa in 2 giorni su 7.', 'Il giorno migliore è stato martedì, con 2 attività.']);
    assertEqual([view.habits, view.lists.length], [[], 2]);
    assertEqual(view.say, 'Settimana scorsa, 7 – 13 dicembre: 3 attività e 1 h 5 min di focus.');
    assertEqual([state.show('2026-11-30').hasBefore, state.show(THIS).hasAfter], [false, false], 'ai due capi le frecce si fermano');
  });

  test('weeks.describe: in una settimana vuota c\'è solo la sua frase, senza le abitudini mancate', () => {
    const state = page([WORK]).fill(['Email', 'lavoro', '2026-11-24']);
    const walk = state.add('Camminata', { repeat: { every: 'day' }, date: '2026-11-24' });
    state.done(walk, '2026-11-24');
    const view = state.show(LAST);
    assertEqual([view.tiles, view.charts, view.notes, view.habits, view.lists], [[], [], [], [], []]);
    assertEqual(view.empty, W.emptyText(false));
    assertEqual(view.say, 'Settimana scorsa, 7 – 13 dicembre: una settimana di pausa.');
    assertEqual(state.show(THIS).empty, W.emptyText(true), 'questa è ancora da scrivere');
    assertEqual(page().show(THIS).say, 'Questa settimana, 14 – 20 dicembre: una settimana tutta da scrivere.', 'al primo avvio');
  });

  test('weeks.planText: da due attività senza data, guardando questa settimana o la scorsa', () => {
    const state = page([WORK]).fill(['Email', 'lavoro', '2026-11-24']);
    const texts = () => ['2026-11-30', LAST, THIS].map(monday => W.planText(state.tasks, monday, TODAY).replace(/\u00a0/g, ' '));
    state.add('Foto');
    assertEqual(texts(), ['', '', ''], 'una sola si sistema da sé');
    state.add('Libro', { list: 'lavoro' });
    assertEqual(texts(), ['', 'Pianifica 2 attività senza data', 'Pianifica 2 attività senza data']);
    assertEqual([LAST, THIS].map(monday => Boolean(state.show(monday).plan)), [true, true], 'anche in una settimana vuota');
    state.add('Dentista', { date: TODAY });
    assertEqual(texts()[2], 'Pianifica 2 attività senza data', 'chi un giorno ce l\'ha non conta');
  });

  test('weeks: 25 registri a caso, le settimane insieme fanno il totale, e ogni settimana torna con le sue parti', () => {
    let seed = 7;
    const random = max => { seed = (seed * 16807) % 2147483647; return seed % max; };
    for (let round = 0; round < 25; round += 1) {
      const state = page([HOME, WORK, EMPTY]);
      const count = random(60);
      for (let i = 0; i < count; i += 1) state.done(state.add('Cosa ' + i, { list: [undefined, null, 'casa', 'lavoro', 'via'][random(5)] }), utils.addDays(TODAY, -random(70)), random(24));
      const focus = {};
      for (let i = random(20); i > 0; i -= 1) focus[utils.addDays(TODAY, -random(80))] = 1 + random(200);
      state.stats = { ...state.stats, focus };
      if (random(2)) state.tasks = T.removeCompleted(state.tasks).tasks;

      const { first, last } = W.bounds(state.stats, TODAY);
      const seen = { done: 0, focus: 0 };
      let monday = last;
      for (let steps = 0; steps < 40; steps += 1) {
        const week = Mo.weekFrom(state.stats, monday);
        const view = state.show(monday);
        seen.done += week.done;
        seen.focus += week.focus;
        assertEqual(view.tiles.length, view.charts.length, 'un riquadro, un grafico');
        view.charts.forEach(chart => {
          assertEqual(chart.bars.reduce((sum, bar) => sum + (Number(bar.value) || 0), 0), week[chart.key], 'le colonne fanno il riquadro');
          assertEqual(Math.max(...chart.bars.map(bar => bar.share)), 1);
        });
        if (view.lists.length) assertEqual(view.lists.reduce((sum, row) => sum + row.count, 0), week.done, 'le liste fanno il totale');
        assertEqual(Boolean(view.empty), !view.tiles.length);
        if (monday === first) break;
        monday = W.move(state.stats, monday, -1, TODAY);
      }
      assertEqual(monday, first, 'indietro si arriva alla prima');
      assertEqual(seen, { done: count, focus: Object.values(focus).reduce((sum, minutes) => sum + minutes, 0) });
    }
  });
})();
