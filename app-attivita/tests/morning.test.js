/*
 * Test di js/morning.js: il buongiorno di Aura (P-011, passo 11.4; specifica in docs/promemoria-e-siri.md).
 * I giorni in cui arriva, il testo della notifica, gli elementi per il server, la riga del foglio e la domanda. Quello che fa
 * il service worker quando arriva è in sw.test.js; il server vero, con questi elementi, in server/test/reminders-app.test.mjs.
 */
(function () {
  'use strict';

  const { test, assert, assertEqual } = window.AuraTest;
  const { utils, repeat: RP, agenda: A, reminders: RM, remote: R, morning: MO } = Aura;

  // Venerdì 25 dicembre 2026, in ora locale
  const at = (day, hour, minute = 0) => new Date(2026, 11, day, hour, minute).getTime();
  const TODAY = '2026-12-25';
  const EVENING = at(25, 21);
  let born = 0;
  const task = (title, date, time = null, extra = {}) => ({
    id: 'id-' + (born += 1), title, date, time, duration: 30, energy: 'medium', done: false, createdAt: born, ...extra
  });
  const daily = (title, date, time, extra) => task(title, date, time, { repeat: { every: 'day' }, seriesId: 's-' + title, ...extra });
  const textOn = (tasks, date, now = EVENING, time = '08:00') => MO.texts(tasks, { now, time })[date] || null;
  const daysOf = (tasks, now = EVENING, time = '08:00') => Object.keys(MO.texts(tasks, { now, time }));
  const tomorrow = '2026-12-26';

  test('Buongiorno: il testo con una, due, tre e tante attività, prima quelle con l\'ora', () => {
    const list = [
      task('Spesa', tomorrow), task('Riunione', tomorrow, '15:00'), task('Dentista', tomorrow, '10:00'),
      task('Bucato', tomorrow), task('Telefonare al nonno', tomorrow, '18:30')
    ];
    const first = n => textOn(list.slice(0, n), tomorrow);
    assertEqual(first(1), 'Oggi hai una cosa: Spesa.');
    assertEqual(first(2), 'Oggi hai 2 cose: Riunione alle 15:00 e Spesa.');
    assertEqual(first(3), 'Oggi hai 3 cose: Dentista alle 10:00, Riunione alle 15:00 e Spesa.');
    assertEqual(first(4), 'Oggi hai 4 cose: Dentista alle 10:00, Riunione alle 15:00 e altre 2.');
    assertEqual(first(5), 'Oggi hai 5 cose: Dentista alle 10:00, Riunione alle 15:00 e altre 3.');
    assertEqual(textOn([task('Dentista', tomorrow, '10:00')], tomorrow), 'Oggi hai una cosa: Dentista alle 10:00.');
  });

  test('Buongiorno: quelle in ritardo, dopo quelle di oggi o da sole', () => {
    const late = [task('Revisione auto', '2026-12-20'), task('Bolletta', '2026-12-18', '09:00'), task('Biglietti', TODAY), task('Lettera', '2026-12-23')];
    const own = task('Dentista', tomorrow, '10:00');
    const line = tasks => textOn(tasks, tomorrow);
    assertEqual(line([own, late[0]]), 'Oggi hai una cosa: Dentista alle 10:00. In ritardo: Revisione auto.');
    assertEqual(line([own, ...late.slice(0, 2)]), 'Oggi hai una cosa: Dentista alle 10:00. Altre 2 sono in ritardo.');
    assertEqual(line(late.slice(0, 1)), 'Oggi niente in programma. In ritardo: Revisione auto.');
    assertEqual(line(late.slice(0, 3)), 'Oggi niente in programma. In ritardo: Bolletta, Revisione auto e Biglietti.', 'dalla più vecchia, senza l\'ora di allora');
    assertEqual(line(late), 'Oggi niente in programma. In ritardo: Bolletta, Revisione auto e altre 2.');
  });

  test('Buongiorno: quelle che scadono si dicono sempre, per nome', () => {
    const due = (title, date = null, time = null, extra = {}) => task(title, date, time, { deadline: tomorrow, ...extra });
    const line = (...tasks) => textOn(tasks, tomorrow);
    const own = [task('Dentista', tomorrow, '10:00'), task('Riunione', tomorrow, '15:00'), task('Bucato', tomorrow)];
    assertEqual(line(due('Bolletta')), 'Oggi hai una cosa: Bolletta (scade oggi).', 'senza un giorno, è del suo ultimo');
    assertEqual(line(due('Relazione', tomorrow, '12:00')), 'Oggi hai una cosa: Relazione alle 12:00 (scade oggi).');
    assertEqual(line(own[0], due('Bolletta')), 'Oggi hai 2 cose: Dentista alle 10:00 e Bolletta (scade oggi).');
    assertEqual(line(...own, due('Bolletta')), 'Oggi hai 4 cose: Dentista alle 10:00, Riunione alle 15:00 e altre 2. Scade oggi: Bolletta.', 'mai nascosta tra le altre');
    assertEqual(line(...own, due('Bolletta'), due('Relazione')), 'Oggi hai 5 cose: Dentista alle 10:00, Riunione alle 15:00 e altre 3. Scadono oggi: Bolletta e Relazione.');
    // Messa in un altro giorno: rimasta indietro, o più avanti
    assertEqual(line(due('Bolletta', '2026-12-20')), 'Oggi niente in programma. In ritardo: Bolletta (scade oggi).');
    assertEqual(line(own[0], due('Bolletta', '2026-12-20')), 'Oggi hai una cosa: Dentista alle 10:00. In ritardo: Bolletta (scade oggi).');
    assertEqual(line(own[0], due('Bolletta', '2026-12-20'), task('Lettera', '2026-12-21')), 'Oggi hai una cosa: Dentista alle 10:00. Altre 2 sono in ritardo. Scade oggi: Bolletta.');
    assertEqual(line(due('Bolletta', '2026-12-30')), 'Oggi niente in programma. Scade oggi: Bolletta.');
    // Anche nei giorni dopo il primo, e mai di una già fatta
    assertEqual(textOn([task('Lettera', tomorrow), due('Bolletta', '2026-12-20', null, { deadline: '2026-12-28' })], '2026-12-28'), 'Oggi niente in programma. Scade oggi: Bolletta.');
    assertEqual(daysOf([due('Bolletta', null, null, { done: true, completedAt: at(25, 9) }), due('Fra un mese', null, null, { deadline: '2027-01-25' })]), []);
    assertEqual([0, 14, 15, -1].map(n => MO.covers(utils.addDays(TODAY, n), EVENING)), [true, true, false, false]);
  });

  test('Buongiorno: titoli lunghi, con la loro punteggiatura o senza lettere', () => {
    const one = title => textOn([task(title, tomorrow)], tomorrow);
    assertEqual(one('Chiamare Luca?'), 'Oggi hai una cosa: Chiamare Luca?', 'il suo segno chiude la frase');
    assertEqual(one('Spesa.'), 'Oggi hai una cosa: Spesa.');
    assertEqual(one('Auguri!!'), 'Oggi hai una cosa: Auguri!!');
    assertEqual(one('  Pane\n e\tlatte ,; '), 'Oggi hai una cosa: Pane e latte.');
    assertEqual(one('Preparare la presentazione per la riunione di lunedì'), 'Oggi hai una cosa: Preparare la presentazione per la…');
    assertEqual(textOn([task('Preparare la presentazione per la riunione di lunedì', tomorrow, '09:00')], tomorrow),
      'Oggi hai una cosa: Preparare la presentazione per la… alle 09:00.');
    assertEqual(one('a'.repeat(120)), 'Oggi hai una cosa: ' + 'a'.repeat(39) + '…', 'una parola sola si taglia');
    assertEqual(one('🎄'.repeat(60)), 'Oggi hai una cosa: ' + '🎄'.repeat(19) + '…', 'mai mezza emoji');
    assertEqual(one('...'), 'Oggi hai una cosa: un\'attività senza nome.');
    const longest = MO.texts([1, 2, 3].map(n => task('parola '.repeat(17) + n, tomorrow, '10:0' + n)).concat(task('x', TODAY)), { now: EVENING });
    assert(longest[tomorrow].length < 200, 'il testo sta in una notifica: ' + longest[tomorrow].length);
  });

  test('Buongiorno: solo nei giorni con qualcosa da fare, e per 14 giorni dopo oggi', () => {
    const list = [
      task('Domani', tomorrow), task('Lunedì', '2026-12-28', '10:00'), task('Ultimo giorno', '2027-01-08'), task('Troppo in là', '2027-01-09'),
      task('Fatta', '2026-12-27', null, { done: true, completedAt: at(25, 9) }), task('Senza giorno', null)
    ];
    assertEqual(daysOf(list), [tomorrow, '2026-12-28', '2027-01-08']);
    assertEqual(daysOf([task('Senza giorno', null), task('Fatta', tomorrow, null, { done: true })]), []);
    assertEqual(MO.notices(list, { now: EVENING, time: '08:00' }).map(item => item.id), ['giorno-20261226', 'giorno-20261228', 'giorno-20270108']);
    assertEqual(MO.notices([], { now: EVENING, time: '08:00' }), []);
  });

  test('Buongiorno: quelle in ritardo si dicono solo fino al primo che deve arrivare', () => {
    const late = task('Bolletta', '2026-12-20');
    const list = [late, task('Dentista', '2026-12-28', '10:00')];
    // La sera: il primo è domani, e c'è solo quella in ritardo; lunedì non si sa se sarà ancora da fare
    assertEqual(MO.texts(list, { now: EVENING, time: '08:00' }), {
      '2026-12-25': 'Oggi niente in programma. In ritardo: Bolletta.',
      '2026-12-26': 'Oggi niente in programma. In ritardo: Bolletta.',
      '2026-12-28': 'Oggi hai una cosa: Dentista alle 10:00.'
    });
    // La mattina presto: il primo è oggi
    assertEqual(MO.texts(list, { now: at(25, 7), time: '08:00' }), {
      '2026-12-25': 'Oggi niente in programma. In ritardo: Bolletta.',
      '2026-12-28': 'Oggi hai una cosa: Dentista alle 10:00.'
    });
    assertEqual(MO.notices(list, { now: at(25, 7), time: '08:00' }).map(item => item.id), ['giorno-20261225', 'giorno-20261228']);
    assertEqual(MO.notices(list, { now: EVENING, time: '08:00' }).map(item => item.id), ['giorno-20261226', 'giorno-20261228'], 'quello di oggi è già passato');
    // Le cose di oggi ancora da fare, domani mattina saranno in ritardo
    assertEqual(textOn([task('Spesa', TODAY)], tomorrow), 'Oggi niente in programma. In ritardo: Spesa.');
    assertEqual(textOn([task('Spesa', TODAY)], TODAY, at(25, 7)), 'Oggi hai una cosa: Spesa.');
  });

  test('Buongiorno: in vacanza non parla di quelle in ritardo, e di quello che c\'è sì', () => {
    const list = [task('Bolletta', '2026-12-20'), task('Volo', '2026-12-28', '10:00')];
    const vacations = [{ id: 'v1', from: '2026-12-26', to: '2027-01-02', stop: [], createdAt: 1 }];
    assertEqual(MO.texts(list, { now: at(25, 7), time: '08:00', vacations }), {
      '2026-12-25': 'Oggi niente in programma. In ritardo: Bolletta.',
      '2026-12-28': 'Oggi hai una cosa: Volo alle 10:00.'
    }, 'oggi non è ancora vacanza');
    assertEqual(MO.texts(list, { now: at(26, 7), time: '08:00', vacations }), { '2026-12-28': 'Oggi hai una cosa: Volo alle 10:00.' });
    assertEqual(MO.notices(list, { now: at(26, 7), time: '08:00', vacations }).map(item => item.id), ['giorno-20261228']);
    assertEqual(MO.hint(list.slice(0, 1), { now: at(26, 7), time: '08:00', enabled: true, vacations }), 'Arriva solo nei giorni con qualcosa da fare: per ora non ce ne sono.');
  });

  test('Buongiorno: un\'attività che si ripete torna nei suoi giorni, e una volta rimasta indietro è quella di oggi', () => {
    // Ogni giorno, con quella di oggi ancora da fare: da domani c'è ogni mattina, e non è mai «in ritardo»
    const pill = daily('Pastiglia', TODAY, '08:00');
    assertEqual(daysOf([pill]).length, 15);
    ['2026-12-25', '2026-12-26', '2027-01-08'].forEach(day => assertEqual(textOn([pill], day), 'Oggi hai una cosa: Pastiglia alle 08:00.', day));
    // Ferma da tre giorni: è una sola, e la mattina è quella del giorno
    const old = daily('Pastiglia', '2026-12-22', '08:00');
    assertEqual(textOn([old], tomorrow), 'Oggi hai una cosa: Pastiglia alle 08:00.');
    assertEqual(textOn([old], TODAY, at(25, 7)), 'Oggi hai una cosa: Pastiglia alle 08:00.');
    // Il lunedì: rimasta indietro è in ritardo fino al primo buongiorno, poi torna lunedì
    const gym = task('Palestra', '2026-12-21', '18:00', { repeat: { every: 'week', days: [1] }, seriesId: 's-palestra' });
    assertEqual(MO.texts([gym], { now: EVENING, time: '08:00' }), {
      '2026-12-25': 'Oggi niente in programma. In ritardo: Palestra.',
      '2026-12-26': 'Oggi niente in programma. In ritardo: Palestra.',
      '2026-12-28': 'Oggi hai una cosa: Palestra alle 18:00.',
      '2027-01-04': 'Oggi hai una cosa: Palestra alle 18:00.'
    });
    // Ogni due settimane: solo nel suo giro
    const court = task('Calcetto', '2026-12-28', '21:00', { repeat: { every: 'week', days: [1], step: 2 }, seriesId: 's-calcetto' });
    assertEqual(daysOf([court]), ['2026-12-28']);
    assertEqual(daysOf([court], at(29, 9)), ['2026-12-29', '2026-12-30', '2027-01-11'], 'rimasta indietro il 28, poi torna l\'11');
    // Insieme alle altre, in ordine d'ora
    assertEqual(textOn([pill, task('Colazione', tomorrow, '07:30'), task('Spesa', tomorrow)], tomorrow),
      'Oggi hai 3 cose: Colazione alle 07:30, Pastiglia alle 08:00 e Spesa.');
  });

  /** Elenchi a caso, sempre gli stessi (mulberry32): attività semplici e che si ripetono, prima e dopo oggi, fatte e no. */
  function randomLists(count, seed) {
    let state = seed;
    const random = () => {
      state = (state + 0x6D2B79F5) | 0;
      let t = Math.imul(state ^ (state >>> 15), 1 | state);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    const int = max => Math.floor(random() * max);
    const pick = list => list[int(list.length)];
    const rules = () => pick([
      { every: 'day' }, { every: 'day', step: 2 + int(5) }, { every: 'week', days: [1 + int(7)] }, { every: 'week', days: [1, 2, 3, 4, 5] },
      { every: 'week', days: [1 + int(7)], step: 2 }, { every: 'month', day: 1 + int(31) }, { every: 'month', day: 26, step: 12, month: 12 }
    ]);
    return Array.from({ length: count }, () => Array.from({ length: 1 + int(9) }, (_, n) => {
      const time = random() < .6 ? utils.formatTime(new Date(2026, 0, 1, int(24), int(60))) : null;
      const base = task('Attività ' + n, random() < .1 ? null : utils.addDays(TODAY, int(24) - 6), time, { done: random() < .2 });
      return base.date && random() < .4 ? { ...base, repeat: rules(), seriesId: 's' + (random() < .1 ? 0 : n) } : base;
    }));
  }

  test('Buongiorno: 300 elenchi a caso, le stesse cose dell\'Agenda, e la sera prima come la mattina stessa', () => {
    let seen = 0;
    let withBack = 0;
    randomLists(300, 1104).forEach((tasks, round) => {
      const own = A.openByDay(tasks);
      const back = A.returnsByDay(tasks, TODAY);
      const evening = MO.plan(tasks, { now: EVENING });
      for (let n = 1; n <= MO.MORNING.days; n++) {
        const date = utils.addDays(TODAY, n);
        const inAgenda = (own[date] || []).concat(back[date] || []).map(item => item.id).sort();
        const day = evening.find(item => item.date === date);
        assertEqual(day ? day.tasks.map(item => item.id).sort() : [], inAgenda, 'elenco ' + round + ', ' + date);
        if (n > 1) assertEqual(day ? day.late.length : 0, 0, 'in ritardo solo nel primo');
        seen += inAgenda.length;
        withBack += (back[date] || []).length;
      }
      // Quello preparato la sera è quello che si preparerebbe riaprendo Aura la mattina, prima dell'ora
      const morning = MO.plan(tasks, { now: at(26, 7) });
      const textIn = days => (days.find(item => item.date === tomorrow) || {}).text;
      assertEqual(textIn(evening), textIn(morning), 'elenco ' + round);
      // Nessuna attività due volte nella stessa mattina, e tutte quelle da fare fino a quel giorno ci sono
      const first = evening.find(item => item.date === tomorrow) || { tasks: [], late: [] };
      const ids = first.tasks.concat(first.late).map(item => item.id);
      assertEqual(new Set(ids).size, ids.length, 'elenco ' + round + ': una volta sola');
      const series = new Set(first.tasks.concat(first.late).map(item => item.seriesId || item.id));
      tasks.filter(item => !item.done && item.date && item.date <= tomorrow).forEach(item => {
        assert(series.has(item.seriesId || item.id), 'elenco ' + round + ': manca ' + item.title);
      });
    });
    assert(seen > 1000 && withBack > 500, 'le prove hanno guardato davvero: ' + seen + ', ' + withBack);
  });

  test('Buongiorno: gli elementi per il server hanno solo l\'ora, mai un titolo delle attività', () => {
    const list = [task('Segreta', tomorrow, '10:00'), task('Un\'altra', '2026-12-28'), task('Vecchia', '2026-12-01')];
    const notices = MO.notices(list, { now: EVENING, time: '08:00' });
    assertEqual(notices, [
      { id: 'giorno-20261226', at: at(26, 12), fireAt: at(26, 8), title: 'Buongiorno', time: '08:00' },
      { id: 'giorno-20261228', at: at(28, 12), fireAt: at(28, 8), title: 'Buongiorno', time: '08:00' }
    ]);
    assertEqual(MO.notices(list, { now: new Date(EVENING), time: '08:00' }), notices, 'anche con una data');
    // Fino a quando serve: quattro ore, ma mai il giorno dopo
    const untilOf = time => MO.notices(list, { now: EVENING, time }).find(item => item.id === 'giorno-20261226').at;
    assertEqual([untilOf('06:15'), untilOf('19:59'), untilOf('20:00'), untilOf('23:59'), untilOf('00:00')],
      [at(26, 10, 15), at(26, 23, 59), at(26, 23, 59), at(26, 23, 59), at(26, 4)]);
    // All'ora esatta è già partito
    const today = [task('Oggi', TODAY)];
    assertEqual([MO.notices(today, { now: at(25, 8) - 1, time: '08:00' }).length, MO.notices(today, { now: at(25, 8), time: '08:00' })[0].id],
      [1, 'giorno-20261226'], 'e di domani è la prima, con «Oggi» in ritardo');
  });

  test('Buongiorno: alla stessa ora anche quando cambia l\'ora legale', () => {
    // In Italia l'ora cambia il 28 marzo e il 31 ottobre 2027; negli altri fusi sono giorni come gli altri
    [[2027, 2, 26], [2027, 9, 29]].forEach(([year, month, day]) => {
      const now = new Date(year, month, day, 21, 0);
      const list = [1, 2, 3].map(n => task('Giorno ' + n, utils.toISODate(new Date(year, month, day + n))));
      const notices = MO.notices(list, { now, time: '08:00' });
      assertEqual(notices.map(item => utils.formatTime(new Date(item.fireAt))), ['08:00', '08:00', '08:00']);
      assertEqual(notices.map(item => utils.toISODate(new Date(item.fireAt))), list.map(item => item.date));
      notices.forEach(item => assertEqual(item.at - item.fireAt, 4 * 3600 * 1000));
    });
  });

  test('Buongiorno: nell\'elenco per il server ha il suo posto, e i nomi non si confondono', () => {
    const many = Array.from({ length: 100 }, (_, n) => task('Attività ' + n, utils.addDays(TODAY, 20 + n), '10:00', { alerts: 3 }));
    const mornings = MO.notices([daily('Pastiglia', TODAY)], { now: EVENING, time: '08:00' });
    assertEqual(mornings.length, 14);
    const { list, cut } = RM.planReminders(many, { lead: 10, now: EVENING, mornings });
    assertEqual([list.length, cut], [RM.MAX_NOTICES, 300 - (RM.MAX_NOTICES - 14)], 'il posto lo lasciano gli avvisi più lontani');
    assertEqual(list.filter(item => item.id.startsWith('giorno-')), mornings);
    assertEqual(list.map(item => item.fireAt), list.map(item => item.fireAt).slice().sort((a, b) => a - b), 'in ordine');
    assertEqual(RM.planReminders(many, { lead: 10, now: EVENING }), RM.planReminders(many, { lead: 10, now: EVENING, mornings: [] }), 'spento, tutto come prima');
    // Un'attività di un backup con un id così non prende il suo posto, e il tocco la ritrova
    const odd = { ...task('Strana', tomorrow, '10:00'), id: 'giorno-20261226' };
    const id = RM.reminderId(odd.id);
    assert(/^x-[0-9a-f]{16}$/.test(id), id);
    assertEqual([RM.taskOfReminder([odd], id).title, RM.taskOfReminder([odd], 'giorno-20261226').title], ['Strana', 'Strana']);
  });

  test('Buongiorno: la riga del foglio dice quando arriva il prossimo e che cosa scrive', () => {
    const line = (tasks, now = EVENING, enabled = true, time = '08:00') => MO.hint(tasks, { now, time, enabled });
    assertEqual(line([task('Dentista', tomorrow, '10:00')]), 'Arriva nei giorni con qualcosa da fare. Domani ti scriverà: «Oggi hai una cosa: Dentista alle 10:00.»');
    assertEqual(line([task('Dentista', TODAY, '10:00')], at(25, 7)), 'Arriva nei giorni con qualcosa da fare. Oggi ti scriverà: «Oggi hai una cosa: Dentista alle 10:00.»');
    assertEqual(line([task('Dentista', '2026-12-28')]), 'Arriva nei giorni con qualcosa da fare. Lunedì 28 dicembre ti scriverà: «Oggi hai una cosa: Dentista.»');
    assertEqual(line([]), 'Arriva solo nei giorni con qualcosa da fare: per ora non ce ne sono.');
    assertEqual(line([task('Lontana', '2027-02-01')]), 'Arriva solo nei giorni con qualcosa da fare: per ora non ce ne sono.');
    assertEqual(line([task('Dentista', tomorrow)], EVENING, false), 'Arriva con i promemoria attivi, nei giorni con qualcosa da fare.');
    // Le cose di oggi oggi si possono ancora fare: nella riga non sono già «in ritardo»
    const today = [task('Spesa', TODAY), task('Dentista', tomorrow, '10:00'), task('Bolletta', '2026-12-20')];
    assertEqual(line(today, at(25, 9)), 'Arriva nei giorni con qualcosa da fare. Domani ti scriverà: «Oggi hai una cosa: Dentista alle 10:00. In ritardo: Bolletta.»');
    assertEqual(line(today.slice(0, 1), at(25, 9)), 'Arriva nei giorni con qualcosa da fare. Domani ti ricorderà quello che oggi resta da fare.');
    assertEqual(line([today[0], task('Lunedì', '2026-12-28')], at(25, 9)), 'Arriva nei giorni con qualcosa da fare. Domani ti ricorderà quello che oggi resta da fare.');
    assertEqual(line([daily('Pastiglia', TODAY, '08:00')], at(25, 9)), 'Arriva nei giorni con qualcosa da fare. Domani ti scriverà: «Oggi hai una cosa: Pastiglia alle 08:00.»');
  });

  test('Buongiorno: la domanda arriva una volta sola, con i promemoria attivi e qualcosa da fare domani', () => {
    const ready = { enabled: true, lead: 10 };
    const list = [task('Dentista', tomorrow, '10:00')];
    const ask = (reminders, tasks = list) => MO.shouldAsk(tasks, { reminders, now: EVENING });
    assertEqual(ask(ready), true);
    assertEqual(ask(ready, [daily('Pastiglia', TODAY)]), true, 'domani torna');
    assertEqual([ask({ ...ready, enabled: false }), ask({ ...ready, morning: '07:00' }), ask({ ...ready, morningAsked: true }), ask(null)], [false, false, false, false]);
    assertEqual([ask(ready, []), ask(ready, [task('Oggi', TODAY)]), ask(ready, [task('Lunedì', '2026-12-28')])], [false, false, false], 'domani non c\'è niente');
    assertEqual(MO.QUESTION, 'Vuoi un buongiorno alle 8, con le cose del giorno?');
  });

  test('Buongiorno: le impostazioni salvate e la loro riga', () => {
    const code = R.makeDeviceCode(new Uint8Array(24).fill(7));
    const read = reminders => R.normalizeSettings({ code, reminders }).reminders;
    assertEqual(read({ enabled: true, lead: 10, morning: '07:30', morningAsked: true }), { enabled: true, lead: 10, morning: '07:30', morningAsked: true });
    assertEqual(read({ enabled: false, lead: 10, morning: '07:30' }), { enabled: false, lead: 10, morning: '07:30' }, 'spenti i promemoria, la scelta resta');
    ['7:30', '24:00', '', null, true, 730].forEach(morning => {
      assertEqual(read({ enabled: true, lead: 10, morning, morningAsked: 'sì' }), { enabled: true, lead: 10 }, String(morning));
    });
    assertEqual(RM.noticesLabel({ lead: 10, morning: '08:00' }), '10 minuti prima · buongiorno alle 08:00');
    assertEqual(RM.noticesLabel({ lead: 0, end: true, morning: '06:45' }), 'all\'ora esatta e alla fine · buongiorno alle 06:45');
    assertEqual([MO.isOn({ morning: '08:00' }), MO.isOn({}), MO.isOn(null)], [true, false, false]);
  });
})();
