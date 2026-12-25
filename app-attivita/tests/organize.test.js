/*
 * Test della logica di «Organizza la giornata» (js/organize.js, P-008 passo 8.1; specifica in docs/organizza-giornata.md):
 * chi entra nel piano, gli impegni, gli spazi liberi con le pause, la fila, il piano con le sue ore, apply() e undo(), le
 * frasi. Gli istanti di «adesso» si costruiscono in ora locale, così i test valgono in ogni fuso orario.
 */
(function () {
  'use strict';

  const { test, assert, assertEqual } = window.AuraTest;
  const { organize: O, agenda: A, storage } = window.Aura;

  const DAY = '2026-12-17'; // giovedì
  const TOMORROW = '2026-12-18';
  const START = { from: '09:00', to: '20:00' };
  /** Il 17 dicembre 2026 (o il giorno `day` di dicembre) alle `hour`:`minute`, ora locale, in millisecondi. */
  const at = (hour, minute = 0, day = 17) => new Date(2026, 11, day, hour, minute).getTime();
  let seq = 0;

  // Attività di prova con tutti i campi; `fields` cambia solo quelli che servono. Create in quest'ordine.
  function make(id, fields = {}) {
    seq += 1;
    return {
      id, title: id, duration: 30, energy: 'medium', date: null, time: null, done: false, createdAt: seq,
      completedAt: null, pointsAwarded: null, repeat: null, seriesId: null, ...fields
    };
  }

  const ids = list => list.map(task => task.id);
  /** Le righe del piano come [id, inizio, fine, in ritardo], con le ore in 'HH:MM'. */
  const rows = result => result.items.map(item => [item.task.id, A.formatMinutes(item.start), A.formatMinutes(item.end), item.late]);

  /** La giornata di esempio della proposta (P-008): due impegni, quattro attività di oggi, una di ieri, una che si ripete. */
  function sample() {
    return [
      make('riunione', { duration: 60, date: DAY, time: '11:00' }),
      make('palestra', { duration: 60, energy: 'high', date: DAY, time: '18:00', repeat: { every: 'week', days: [2, 4] }, seriesId: 'palestra' }),
      make('presentazione', { duration: 90, energy: 'high', date: DAY }),
      make('spesa', { duration: 45, date: DAY }),
      make('email', { duration: 30, energy: 'low', date: DAY }),
      make('bollette', { duration: 20, date: DAY }),
      make('banca', { duration: 15, energy: 'low', date: '2026-12-16' }),
      make('meditare', { title: 'Meditare', duration: 10, energy: 'low', date: DAY, repeat: { every: 'day' }, seriesId: 'meditare' }),
      make('leggere', { duration: 25, energy: 'low' }),
      make('dentista', { duration: 45, date: '2026-12-21', time: '10:00' })
    ];
  }

  /* ---------- La tua giornata ---------- */

  test('organize.cleanDay: «la tua giornata» valida resta; altrimenti quella di partenza, dalle 9 alle 20', () => {
    assertEqual(O.cleanDay({ from: '07:30', to: '22:00' }), { from: '07:30', to: '22:00' });
    assertEqual(O.cleanDay({ from: '08:00', to: '08:30', extra: 1 }), { from: '08:00', to: '08:30' }, 'mezz\'ora basta; i campi in più no');
    [null, undefined, 'testo', [], 5, {}, { from: '08:00' }, { from: '08:00', to: '08:29' }, { from: '20:00', to: '09:00' },
      { from: '8:00', to: '20:00' }, { from: '24:00', to: '23:00' }, { from: 900, to: 2000 }]
      .forEach(raw => assertEqual(O.cleanDay(raw), START, JSON.stringify(raw)));
    const copy = O.cleanDay(null);
    copy.from = '06:00';
    assertEqual(O.ORGANIZE.day, START, 'una copia: chi la cambia non cambia quella di partenza');
  });

  test('storage.sanitizePrefs: «la tua giornata» (organize) valida resta, altrimenti dalle 9 alle 20', () => {
    assertEqual(storage.sanitizePrefs({ organize: { from: '07:00', to: '21:30' } }).organize, { from: '07:00', to: '21:30' });
    assertEqual(storage.sanitizePrefs({ organize: { from: '21:30', to: '07:00' } }).organize, START);
    assertEqual(storage.sanitizePrefs(null).organize, START, 'di partenza');
  });

  /* ---------- Chi entra nel piano ---------- */

  test('organize.candidates: oggi prima quelle in ritardo (dalla più vecchia), poi quelle di oggi; mai completate, ripetute, con l\'ora, senza giorno o nel focus', () => {
    const list = [
      make('oggi-1', { date: DAY }),
      make('ieri', { date: '2026-12-16' }),
      make('fatta', { date: DAY, done: true, completedAt: at(8) }),
      make('ripete', { date: DAY, repeat: { every: 'day' }, seriesId: 'ripete' }),
      make('con-ora', { date: DAY, time: '11:00' }),
      make('senza-giorno'),
      make('lunedi', { date: '2026-12-14' }),
      make('oggi-2', { date: DAY }),
      make('ieri-2', { date: '2026-12-16' }),
      make('focus', { date: DAY }),
      make('domani', { date: TOMORROW }),
      make('ritardo-con-ora', { date: '2026-12-15', time: '09:00' }),
      make('ritardo-ripete', { date: '2026-12-15', repeat: { every: 'day' }, seriesId: 'ritardo-ripete' })
    ];
    assertEqual(ids(O.candidates(list, DAY, DAY, 'focus')), ['lunedi', 'ieri', 'ieri-2', 'oggi-1', 'oggi-2']);
    assertEqual(ids(O.candidates(list, DAY, DAY)), ['lunedi', 'ieri', 'ieri-2', 'oggi-1', 'oggi-2', 'focus'], 'senza focus c\'è anche lei');
    assertEqual(ids(O.candidates(list, TOMORROW, DAY)), ['domani'], 'un altro giorno: solo le sue, senza quelle in ritardo');
    assertEqual(ids(O.candidates(list, '2026-12-16', DAY)), [], 'un giorno passato non ne ha');
    assertEqual(ids(O.candidates(list, 'boh', DAY)), [], 'un giorno non valido neanche');
    assertEqual(ids(O.repeating(list, DAY)), ['ripete'], 'quelle senza ora che si ripetono restano fuori, e il foglio lo dice');
    assertEqual(ids(O.repeating(list, DAY, 'ripete')), [], 'tranne quella del focus');
  });

  test('organize.commitments: le attività da fare con l\'ora e le volte che tornano con l\'ora, in ordine d\'ora; le completate no', () => {
    const corsa = make('corsa', { date: DAY, time: '07:30', duration: 45, repeat: { every: 'day' }, seriesId: 'corsa' });
    const list = [
      make('riunione', { date: DAY, time: '11:00', duration: 60 }),
      make('fatta', { date: TOMORROW, time: '10:00', done: true, completedAt: at(8) }),
      make('medico', { date: TOMORROW, time: '09:00', duration: 20 }),
      corsa,
      make('senza-ora', { date: TOMORROW })
    ];
    const shape = blocks => blocks.map(block => [block.task.id, block.start, block.end, block.back]);
    assertEqual(shape(O.commitments(list, DAY, DAY)), [['corsa', 450, 495, false], ['riunione', 660, 720, false]]);
    assertEqual(shape(O.commitments(list, TOMORROW, DAY)), [['corsa', 450, 495, true], ['medico', 540, 560, false]],
      'domani la corsa torna (A.returnsByDay)');
    const returns = { [TOMORROW]: [corsa, make('senza', { date: DAY, repeat: { every: 'day' } })] };
    assertEqual(ids(O.commitments([], TOMORROW, DAY, returns).map(block => block.task)), ['corsa'], 'una volta che torna senza ora non occupa tempo');
  });

  test('organize.freeSpans: gli spazi intorno agli impegni, con 10 minuti di pausa prima e dopo, dentro la giornata', () => {
    const block = (start, end) => ({ start, end });
    assertEqual(O.freeSpans(540, 1200, []), [{ from: 540, to: 1200 }]);
    assertEqual(O.freeSpans(540, 1200, [block(660, 720), block(1080, 1140)]),
      [{ from: 540, to: 650 }, { from: 730, to: 1070 }, { from: 1150, to: 1200 }]);
    assertEqual(O.freeSpans(540, 1200, [block(530, 560)]), [{ from: 570, to: 1200 }], 'a cavallo dell\'inizio');
    assertEqual(O.freeSpans(540, 1200, [block(1180, 1260)]), [{ from: 540, to: 1170 }], 'a cavallo della fine');
    assertEqual(O.freeSpans(540, 1200, [block(600, 700), block(650, 660)]), [{ from: 540, to: 590 }, { from: 710, to: 1200 }], 'uno dentro l\'altro');
    assertEqual(O.freeSpans(540, 1200, [block(600, 620), block(635, 700)]), [{ from: 540, to: 590 }, { from: 710, to: 1200 }],
      'troppo vicini: tra loro non c\'è spazio');
    assertEqual(O.freeSpans(540, 600, [block(500, 700)]), [], 'tutto occupato');
  });

  /* ---------- Il piano ---------- */

  test('organize.plan: la giornata di esempio alle 9:40, intorno a riunione e palestra', () => {
    const list = sample();
    const result = O.plan(list, { day: DAY, now: at(9, 40) });
    assertEqual([result.day, result.today, result.begin, result.end], [DAY, DAY, 585, 1200]);
    assertEqual(rows(result), [
      ['banca', '09:45', '10:00', true],
      ['bollette', '10:10', '10:30', false],
      ['presentazione', '12:10', '13:40', false],
      ['spesa', '13:50', '14:35', false],
      ['email', '14:45', '15:15', false]
    ]);
    assertEqual(ids(result.busy.map(block => block.task)), ['riunione', 'palestra']);
    assertEqual(ids(result.repeats), ['meditare']);
    assertEqual([result.off, result.left], [[], []]);
    assertEqual(O.plan(list, { day: DAY, now: at(9, 40) }), result, 'stessi dati, stesso piano');
  });

  test('organize.plan: anche oltre le 8 settimane che mostra l\'Agenda, le volte che tornano con l\'ora occupano il loro tempo', () => {
    const far = '2027-03-04'; // giovedì, 11 settimane dopo il 17 dicembre 2026
    const list = [
      make('palestra', { duration: 60, energy: 'high', date: DAY, time: '09:00', repeat: { every: 'week', days: [4] }, seriesId: 'palestra' }),
      make('lontana', { date: far })
    ];
    assertEqual(A.returnsByDay(list, DAY)[far], undefined, 'l\'Agenda la mostra solo fino a 8 settimane da oggi');
    const result = O.plan(list, { day: far, now: at(8) });
    assertEqual(result.busy.map(block => [block.task.id, block.start, block.end, block.back]), [['palestra', 540, 600, true]],
      'la palestra torna anche quel giovedì');
    assertEqual(rows(result), [['lontana', '10:10', '10:40', false]], 'dopo la palestra e la sua pausa, non sopra');
  });

  test('organize.plan: oggi si parte dopo adesso, alla prima ora tonda ai 5 minuti; un altro giorno dall\'inizio della giornata', () => {
    const list = [make('una', { date: DAY }), make('domani', { date: TOMORROW })];
    const first = (now, day = DAY) => A.formatMinutes(O.plan(list, { day, now }).items[0].start);
    assertEqual([first(at(9, 40)), first(at(9, 42)), first(at(9, 44) + 59000), first(at(9, 45)), first(at(7))],
      ['09:45', '09:45', '09:45', '09:50', '09:00']);
    assertEqual(first(at(15, 12), TOMORROW), '09:00');
    assertEqual(A.formatMinutes(O.plan(list, { day: TOMORROW, now: at(15), range: { from: '07:03', to: '12:00' } }).items[0].start), '07:05',
      'anche quando la giornata comincia a un\'ora non tonda');
    // Dalle 9:03 alle 9:34 (poi la pausa prima dell'impegno delle 9:44) ci sono 31 minuti, ma dalle 9:05, la prima ora
    // tonda, mezz'ora non ci sta più: si va dopo l'impegno, alle 10:25 (fine alle 10:14, più la pausa, arrotondato)
    const tight = [make('impegno', { date: TOMORROW, time: '09:44' }), make('mezzora', { date: TOMORROW })];
    assertEqual(rows(O.plan(tight, { day: TOMORROW, now: at(15), range: { from: '09:03', to: '20:00' } })), [['mezzora', '10:25', '10:55', false]]);
  });

  test('organize.plan: con il focus in corso si parte dopo la sua fine, e la sua attività resta fuori', () => {
    const list = [make('studio', { date: DAY, duration: 25 }), make('dopo', { date: DAY }), make('domani', { date: TOMORROW })];
    const session = { taskId: 'studio', startedAt: at(9, 30), durationMs: 25 * 60000, pausedAt: null, pausedTotalMs: 0 };
    const result = O.plan(list, { day: DAY, now: at(9, 40), focus: session });
    assertEqual(rows(result), [['dopo', '10:00', '10:30', false]], 'il focus finisce alle 9:55');
    assertEqual([result.left, result.off], [[], []]);
    const paused = { ...session, pausedAt: at(9, 35) };
    assertEqual(rows(O.plan(list, { day: DAY, now: at(9, 40), focus: paused })), [['dopo', '10:05', '10:35', false]],
      'in pausa mancano ancora 20 minuti: finisce alle 10:00');
    const rest = { ...paused, breakAt: at(9, 38), breakMs: 15 * 60000 };
    assertEqual(rows(O.plan(list, { day: DAY, now: at(9, 40), focus: rest })), [['dopo', '10:15', '10:45', false]],
      'con 15 minuti di pausa dalle 9:38: riprende alle 9:53 e finisce alle 10:13');
    const night = { taskId: 'studio', startedAt: at(23, 30), durationMs: 60 * 60000, pausedAt: null, pausedTotalMs: 0 };
    const late = O.plan(list, { day: DAY, now: at(23, 40), focus: night, range: { from: '00:00', to: '23:59' } });
    assert(late.begin >= late.end, 'un focus che finisce domani chiude la giornata di oggi');
    assertEqual([late.items, ids(late.left)], [[], ['dopo']]);
    assertEqual(rows(O.plan(list, { day: TOMORROW, now: at(9, 40), focus: session })), [['domani', '09:00', '09:30', false]],
      'domani il focus di oggi non conta');
  });

  test('organize.plan: a giornata finita restano tutte in «Non ci stanno», nell\'ordine dell\'urgenza; un giorno passato non ha piano', () => {
    const result = O.plan(sample(), { day: DAY, now: at(19, 58) });
    assert(result.begin >= result.end, 'oggi la giornata è finita');
    assertEqual(result.items, []);
    assertEqual(ids(result.left), ['banca', 'presentazione', 'spesa', 'email', 'bollette']);
    assertEqual(result.busy, [], 'niente impegni dopo la fine');
    const past = O.plan(sample(), { day: '2026-12-16', now: at(9, 40) });
    assertEqual([past.items, past.left, past.off], [[], [], []]);
  });

  test('organize.plan: quelle tolte con la spunta vanno in «Tolte dal piano» e il piano si rifà senza di loro', () => {
    const result = O.plan(sample(), { day: DAY, now: at(9, 40), exclude: ['banca', 'presentazione', 'nessuna', 'riunione'] });
    assertEqual(ids(result.off), ['banca', 'presentazione'], 'nell\'ordine dell\'urgenza; gli id che non sono nel piano non contano');
    assertEqual(rows(result), [['spesa', '09:45', '10:30', false], ['bollette', '12:10', '12:30', false], ['email', '12:40', '13:10', false]]);
    assertEqual(ids(result.busy.map(block => block.task)), ['riunione', 'palestra'], 'un impegno non si toglie');
  });

  test('organize.plan: prima quelle in ritardo, poi dalle più impegnative; a pari energia nell\'ordine dell\'urgenza', () => {
    const list = [
      make('bassa', { date: TOMORROW, energy: 'low' }),
      make('media-1', { date: TOMORROW }),
      make('alta', { date: TOMORROW, energy: 'high' }),
      make('media-2', { date: TOMORROW }),
      make('strana', { date: TOMORROW, energy: 'boh' })
    ];
    assertEqual(rows(O.plan(list, { day: TOMORROW, now: at(9) })).map(row => row.slice(0, 2)),
      [['alta', '09:00'], ['media-1', '09:40'], ['media-2', '10:20'], ['strana', '11:00'], ['bassa', '11:40']],
      'un\'energia sconosciuta vale Media');
    const today = [make('alta-oggi', { date: DAY, energy: 'high' }), make('ritardo', { date: '2026-12-15', energy: 'low' })];
    assertEqual(rows(O.plan(today, { day: DAY, now: at(8) })), [['ritardo', '09:00', '09:30', true], ['alta-oggi', '09:40', '10:10', false]]);
  });

  test('organize.plan: se c\'è posto per poche, entrano le più urgenti; se la fila dell\'energia non ci sta, vale il modo trovato spostandole', () => {
    // Dalle 9 alle 10: «media» entra per prima, «alta» (40 min) non ci sta più, «bassa» (20) sì
    const few = [make('media', { date: TOMORROW }), make('alta', { date: TOMORROW, energy: 'high', duration: 40 }), make('bassa', { date: TOMORROW, energy: 'low', duration: 20 })];
    const one = O.plan(few, { day: TOMORROW, now: at(9), range: { from: '09:00', to: '10:00' } });
    assertEqual(rows(one).map(row => row.slice(0, 2)), [['media', '09:00'], ['bassa', '09:40']]);
    assertEqual(ids(one.left), ['alta']);
    // Dalle 9 alle 11:10 con un impegno dalle 10 alle 10:30: «alta» per prima alle 9 non lascerebbe posto a «bassa» (50 min)
    const tight = [
      make('impegno', { date: TOMORROW, time: '10:00', duration: 30 }),
      make('bassa-lunga', { date: TOMORROW, energy: 'low', duration: 50 }),
      make('alta-breve', { date: TOMORROW, energy: 'high', duration: 30 })
    ];
    const two = O.plan(tight, { day: TOMORROW, now: at(9), range: { from: '09:00', to: '11:10' } });
    assertEqual(rows(two).map(row => row.slice(0, 2)), [['bassa-lunga', '09:00'], ['alta-breve', '10:40']]);
    assertEqual(two.left, []);
  });

  test('organize.plan: chi entra si decide provando anche a spostare le altre da uno spazio all\'altro', () => {
    // Spazi da 100 e 90 minuti (dalle 9 alle 10:40 e dalle 11:40 alle 13:10), attività da 85, 65 e 20 minuti (revisione di
    // Codex sulla PR 45): nella fila dell'energia «alta» prende il primo spazio, «media» il secondo e per «bassa» non resta
    // posto; con «alta» nel secondo spazio ci stanno tutte e tre, e nel primo vale l'ordine dell'energia, non quello
    // dell'urgenza («bassa» è stata creata prima di «media»).
    const codex = [
      make('impegno', { date: TOMORROW, time: '10:50', duration: 40 }),
      make('alta', { date: TOMORROW, energy: 'high', duration: 85 }),
      make('bassa', { date: TOMORROW, energy: 'low', duration: 20 }),
      make('media', { date: TOMORROW, duration: 65 })
    ];
    const one = O.plan(codex, { day: TOMORROW, now: at(9), range: { from: '09:00', to: '13:10' } });
    assertEqual(rows(one).map(row => row.slice(0, 3)), [['media', '09:00', '10:05'], ['bassa', '10:15', '10:35'], ['alta', '11:40', '13:05']]);
    assertEqual(one.left, []);
    // Dalle 9 alle 13:20 con un impegno dalle 10:10 alle 11:30: nella fila dell'urgenza «bassa» andrebbe alle 9 e per
    // «media» non resterebbe posto; entrano tutte, e la fila dell'energia ci sta
    const three = [
      make('impegno', { date: TOMORROW, time: '10:10', duration: 80 }),
      make('bassa', { date: TOMORROW, energy: 'low', duration: 40 }),
      make('alta', { date: TOMORROW, energy: 'high', duration: 50 }),
      make('media', { date: TOMORROW, duration: 45 })
    ];
    const two = O.plan(three, { day: TOMORROW, now: at(9), range: { from: '09:00', to: '13:20' } });
    assertEqual(rows(two).map(row => row.slice(0, 3)), [['alta', '09:00', '09:50'], ['media', '11:40', '12:25'], ['bassa', '12:35', '13:15']]);
    assertEqual(two.left, []);
  });

  test('organize.plan: in uno spazio stretto per ultima va quella che arrotondando ai 5 minuti perde di più', () => {
    // Dalle 9 alle 9:34: «dodici» (12 min, Alta) per prima farebbe partire «dieci» alle 9:25, fino alle 9:35; al contrario
    // «dieci» va alle 9 e «dodici» alle 9:20, fino alle 9:32
    const list = [make('dodici', { date: TOMORROW, energy: 'high', duration: 12 }), make('dieci', { date: TOMORROW, energy: 'low', duration: 10 })];
    const result = O.plan(list, { day: TOMORROW, now: at(9), range: { from: '09:00', to: '09:34' } });
    assertEqual(rows(result).map(row => row.slice(0, 3)), [['dieci', '09:00', '09:10'], ['dodici', '09:20', '09:32']]);
    assertEqual(result.left, []);
  });

  test('organize.plan: la ricerca tra i modi ha un tetto di passi; finiti, entrano solo quelle che trovano posto alla prima prova', () => {
    // Due spazi da 90 minuti (dalle 9 alle 10:30 e dalle 11:10 alle 12:40): 30 + 20 + 20 minuti per spazio, con le pause.
    // Le prove veloci (dalle più lunghe, nel primo spazio o in quello più pieno) lasciano fuori l'ultima da 20.
    const list = [make('impegno', { date: TOMORROW, time: '10:40', duration: 20 })]
      .concat(['a', 'b'].map(id => make(id, { date: TOMORROW, duration: 30 })), ['c', 'd', 'e', 'f'].map(id => make(id, { date: TOMORROW, duration: 20 })));
    const options = { day: TOMORROW, now: at(9), range: { from: '09:00', to: '12:40' } };
    const full = O.plan(list, options);
    assertEqual([full.items.length, full.left], [6, []]);
    full.items.forEach((item, index) => assert(!index || item.start >= full.items[index - 1].end + 10, 'con la pausa'));
    const tries = O.ORGANIZE.tries;
    try {
      O.ORGANIZE.tries = 0;
      assertEqual(ids(O.plan(list, options).left), ['f'], 'senza passi la ricerca dice di no');
    } finally {
      O.ORGANIZE.tries = tries;
    }
  });

  test('organize.plan: 400 giornate a caso rispettano le regole (seme fisso)', () => {
    let seed = 20261217;
    const random = () => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed / 2147483648;
    };
    const pick = list => list[Math.floor(random() * list.length)];
    const time = (from, to) => A.formatMinutes(from + Math.floor(random() * (to - from)));
    const days = ['2026-12-14', '2026-12-16', DAY, DAY, DAY, TOMORROW];
    for (let run = 0; run < 400; run += 1) {
      const list = [];
      const count = 1 + Math.floor(random() * 12);
      for (let i = 0; i < count; i += 1) {
        const kind = pick(['senza-ora', 'senza-ora', 'senza-ora', 'con-ora', 'con-ora', 'fatta', 'ripete', 'senza-giorno']);
        const fields = {
          date: kind === 'senza-giorno' ? null : pick(days),
          duration: pick([5, 10, 15, 20, 25, 30, 45, 60, 90, 120, 240]),
          energy: pick(['low', 'medium', 'high'])
        };
        if (kind === 'con-ora' || (kind === 'ripete' && random() < 0.5)) fields.time = time(0, 1440);
        if (kind === 'fatta') Object.assign(fields, { done: true, completedAt: at(8) });
        if (kind === 'ripete') Object.assign(fields, { repeat: { every: 'day' }, seriesId: 's' + run + '-' + i });
        list.push(make('t' + run + '-' + i, fields));
      }
      const fromMinutes = Math.floor(random() * 1200);
      const range = { from: A.formatMinutes(fromMinutes), to: time(fromMinutes + 30, 1440) };
      const day = pick([DAY, DAY, TOMORROW, '2026-12-16']);
      const now = at(0) + Math.floor(random() * 1440) * 60000 + Math.floor(random() * 60000);
      const all = O.candidates(list, day, DAY);
      const exclude = all.filter(() => random() < 0.15).map(task => task.id);
      const result = O.plan(list, { day, now, range, exclude });
      const label = 'giro ' + run;
      const window = O.cleanDay(range);
      const blocks = O.commitments(list, day, DAY);
      // Ognuna una volta sola, in uno dei tre gruppi
      const seen = ids(result.items.map(item => item.task)).concat(ids(result.off), ids(result.left));
      assertEqual(seen.slice().sort(), ids(all).sort(), label + ': ogni attività da mettere in fila sta in un gruppo, una volta');
      assertEqual(ids(result.off).sort(), exclude.slice().sort(), label + ': le tolte con la spunta');
      result.items.forEach((item, index) => {
        assert(item.start % 5 === 0, label + ': ore tonde ai 5 minuti');
        assertEqual(item.end - item.start, item.task.duration, label + ': dura quanto l\'attività');
        assert(item.start >= result.begin && item.end <= A.toMinutes(window.to), label + ': dentro la giornata');
        assert(item.start >= A.toMinutes(window.from), label + ': non prima dell\'inizio della giornata');
        if (day === DAY) assert(item.start > new Date(now).getHours() * 60 + new Date(now).getMinutes(), label + ': oggi dopo adesso');
        assertEqual(item.late, item.task.date < day, label + ': in ritardo solo se era per un giorno prima');
        blocks.forEach(block => assert(item.end + 10 <= block.start || item.start >= block.end + 10, label + ': mai sopra un impegno o nella sua pausa'));
        if (index) assert(item.start >= result.items[index - 1].end + 10, label + ': in ordine d\'ora, con la pausa tra una e l\'altra');
      });
      // Chi resta fuori non ci sta davvero: non c'è uno spazio libero dove entrerebbe intera
      const taken = result.items.map(item => ({ start: item.start, end: item.end })).concat(blocks);
      const busy = taken.slice().sort((a, b) => a.start - b.start || a.end - b.end);
      const free = result.begin < result.end ? O.freeSpans(result.begin, result.end, busy) : [];
      result.left.forEach(task => assert(!free.some(span => Math.ceil(span.from / 5) * 5 + task.duration <= span.to),
        label + ': «' + task.id + '» resta fuori ma ci starebbe'));
    }
  });

  /* ---------- Mettere in fila: il confronto con la prova di tutti i modi ---------- */

  const tondo = minutes => Math.ceil(minutes / 5) * 5;
  const room = span => span.to - tondo(span.from);
  /** Quanto serve a un gruppo in uno spazio: durate tonde e pause, tranne l'ultima, che conta solo la sua durata; per
   *  ultima quella che arrotondando perde di più. */
  const need = group => group.reduce((sum, task) => sum + tondo(task.duration) + 10, 0) - 10 -
    Math.max(...group.map(task => tondo(task.duration) - task.duration));
  /** Il gruppo sta nello spazio in qualche ordine? Li prova tutti, come place(): da un'ora tonda, con la pausa dopo. */
  function anyOrder(group, span) {
    const fits = list => {
      let start = tondo(span.from);
      return list.every(task => {
        const ok = start + task.duration <= span.to;
        start = tondo(start + task.duration + 10);
        return ok;
      });
    };
    const orders = list => (list.length < 2 ? [list] : list.flatMap((task, i) => orders(list.slice(0, i).concat(list.slice(i + 1))).map(rest => [task].concat(rest))));
    return orders(group).some(fits);
  }
  /** Ci stanno tutte, in qualche modo di dividerle tra gli spazi? Prova ogni modo. */
  function somehow(list, spans) {
    const total = Math.pow(spans.length, list.length);
    for (let code = 0; code < total; code += 1) {
      const groups = spans.map(() => []);
      let rest = code;
      list.forEach(task => {
        groups[rest % spans.length].push(task);
        rest = Math.floor(rest / spans.length);
      });
      if (groups.every((group, j) => !group.length || need(group) <= room(spans[j]))) return true;
    }
    return list.length === 0;
  }
  /** Prove a caso con il seme fisso: spazi da 0 a 3 ore, attività lunghe anche minuti non tondi. */
  function randomCases(seedStart) {
    let seed = seedStart;
    const random = () => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed / 2147483648;
    };
    const pick = list => list[Math.floor(random() * list.length)];
    return {
      random,
      pick,
      spans(count) {
        const list = [];
        let from = 540 + Math.floor(random() * 20);
        for (let j = 0; j < count; j += 1) {
          const length = Math.floor(random() * 120);
          list.push({ from, to: from + length });
          from += length + 20 + Math.floor(random() * 30);
        }
        return list;
      },
      tasks(count, prefix) {
        return Array.from({ length: count }, (_, i) => make(prefix + '-' + i, {
          date: pick([DAY, TOMORROW]),
          duration: random() < 0.5 ? pick([5, 10, 15, 20, 25, 30, 45, 60]) : 1 + Math.floor(random() * 70),
          energy: pick(['low', 'medium', 'high'])
        }));
      }
    };
  }

  test('need(): a un gruppo in uno spazio basta l\'ordine con per ultima quella che perde di più (prova di tutti gli ordini)', () => {
    const cases = randomCases(31);
    for (let run = 0; run < 400; run += 1) {
      const group = cases.tasks(1 + Math.floor(cases.random() * 5), 'g' + run);
      const span = { from: 540 + Math.floor(cases.random() * 10), to: 540 + Math.floor(cases.random() * 200) };
      assertEqual(need(group) <= room(span), anyOrder(group, span), 'giro ' + run + ': ' + JSON.stringify([span, group.map(task => task.duration)]));
    }
  });

  test('organize.pack: trova un modo se e solo se c\'è, provando ogni modo; e il modo trovato va bene (seme fisso)', () => {
    const cases = randomCases(20261217);
    let found = 0;
    for (let run = 0; run < 400; run += 1) {
      const spans = cases.spans(1 + Math.floor(cases.random() * 3));
      const list = cases.tasks(1 + Math.floor(cases.random() * 6), 'p' + run);
      const label = 'giro ' + run + ': ' + JSON.stringify([spans, list.map(task => task.duration)]);
      const groups = O.pack(list, spans, { tries: Infinity });
      assertEqual(Boolean(groups), somehow(list, spans), label);
      if (!groups) continue;
      found += 1;
      assertEqual(ids(groups.flat()).sort(), ids(list).sort(), label + ': ognuna una volta');
      groups.forEach((group, j) => {
        assert(!group.length || need(group) <= room(spans[j]), label + ': ogni gruppo sta nel suo spazio');
        assertEqual(ids(group), ids(list.filter(task => group.includes(task))), label + ': nell\'ordine della lista');
      });
    }
    assert(found > 100 && found < 350, 'le prove a caso hanno sia modi trovati sia no (' + found + ')');
  });

  test('organize.arrange: entra chi entrerebbe provando ogni modo, nell\'ordine dell\'urgenza; il piano va bene (seme fisso)', () => {
    const cases = randomCases(17122026);
    for (let run = 0; run < 300; run += 1) {
      const spans = cases.spans(1 + Math.floor(cases.random() * 3));
      const list = cases.tasks(1 + Math.floor(cases.random() * 6), 'a' + run);
      const label = 'giro ' + run + ': ' + JSON.stringify([spans, list.map(task => task.duration)]);
      let chosen = [];
      const left = list.filter(task => {
        if (!somehow(chosen.concat(task), spans)) return true;
        chosen = chosen.concat(task);
        return false;
      });
      const result = O.arrange(list, spans, TOMORROW);
      assertEqual(ids(result.left), ids(left), label + ': restano fuori');
      assertEqual(ids(result.placed.map(item => item.task)).sort(), ids(chosen).sort(), label + ': entrano');
      result.placed.forEach((item, index) => {
        assert(item.start % 5 === 0 && item.end === item.start + item.task.duration, label + ': ora tonda, dura quanto l\'attività');
        assert(spans.some(span => item.start >= span.from && item.end <= span.to), label + ': dentro uno spazio');
        assert(!index || item.start >= result.placed[index - 1].end + 10, label + ': in ordine d\'ora, con la pausa');
      });
    }
  });

  /* ---------- Applicare e annullare ---------- */

  test('organize.apply: dà l\'ora del piano, e oggi a quelle in ritardo anche il giorno; undo() rimette tutto com\'era', () => {
    const list = sample();
    const result = O.plan(list, { day: DAY, now: at(9, 40) });
    const done = O.apply(list, result.items, DAY);
    assertEqual(done.count, 5);
    const by = id => done.tasks.find(task => task.id === id);
    assertEqual([by('banca').date, by('banca').time], [DAY, '09:45'], 'quella di ieri passa a oggi');
    assertEqual([by('presentazione').date, by('presentazione').time], [DAY, '12:10']);
    assertEqual(by('email').title, 'email', 'il resto non cambia');
    assertEqual(done.tasks.filter(task => !result.items.some(item => item.task.id === task.id)), list.filter(task => !result.items.some(item => item.task.id === task.id)),
      'le altre restano com\'erano');
    assertEqual(done.changes.find(item => item.id === 'banca'), { id: 'banca', before: { date: '2026-12-16', time: null }, after: { date: DAY, time: '09:45' } });
    const back = O.undo(done.tasks, done.changes);
    assertEqual(back.count, 5);
    assertEqual(back.tasks, list, 'tutto com\'era prima');
  });

  test('organize.apply: non tocca quelle che intanto sono sparite, completate, ripetute o con un\'ora; undo() salta quelle sparite', () => {
    const list = [make('a', { date: DAY }), make('b', { date: DAY }), make('c', { date: DAY }), make('d', { date: DAY }), make('e', { date: DAY })];
    const result = O.plan(list, { day: DAY, now: at(8) });
    const changed = list
      .filter(task => task.id !== 'a')
      .map(task => (task.id === 'b' ? { ...task, done: true, completedAt: at(8, 30) }
        : task.id === 'c' ? { ...task, repeat: { every: 'day' }, seriesId: 'c' }
          : task.id === 'd' ? { ...task, time: '17:00' } : task));
    const done = O.apply(changed, result.items, DAY);
    assertEqual([done.count, ids(done.changes)], [1, ['e']]);
    assertEqual(done.tasks.find(task => task.id === 'd').time, '17:00', 'l\'ora data a mano resta');
    const back = O.undo(done.tasks.filter(task => task.id !== 'e'), done.changes);
    assertEqual(back.count, 0, 'sparita anche lei: niente da rimettere');
    assertEqual(O.apply(list, [], DAY), { tasks: list, changes: [], count: 0 });
  });

  test('organize.undo: lascia com\'è un\'attività cambiata dopo il piano, anche da un altro dispositivo: vince la modifica più recente', () => {
    const list = ['a', 'b', 'c', 'd', 'e', 'f'].map(id => make(id, { date: TOMORROW }));
    const done = O.apply(list, O.plan(list, { day: TOMORROW, now: at(8) }).items, TOMORROW);
    assertEqual(done.count, 6);
    const later = done.tasks.map(task => {
      if (task.id === 'a') return { ...task, time: '18:00' };                                  // un'altra ora, dalla sincronizzazione
      if (task.id === 'b') return { ...task, date: '2026-12-20' };                             // un altro giorno, con «Metti a…»
      if (task.id === 'c') return { ...task, done: true, completedAt: at(9, 30, 18) };         // completata
      if (task.id === 'd') return { ...task, repeat: { every: 'day' }, seriesId: 'd' };         // ora si ripete
      if (task.id === 'e') return { ...task, title: 'Nuovo titolo', energy: 'high' };          // cambiata, ma non giorno e ora
      return task;
    });
    const back = O.undo(later, done.changes);
    assertEqual(back.count, 2, 'solo «e» e «f»');
    const by = id => back.tasks.find(task => task.id === id);
    assertEqual([by('a').time, by('b').date, by('c').time, by('d').time], ['18:00', '2026-12-20', '10:20', '11:00'], 'le modifiche venute dopo restano');
    assertEqual([by('e').date, by('e').time, by('e').title, by('e').energy], [TOMORROW, null, 'Nuovo titolo', 'high'], 'giorno e ora di prima, il resto com\'è');
    assertEqual(by('f').time, null);
    assertEqual(O.undo(back.tasks, done.changes).count, 0, 'un secondo «Annulla» non trova più niente');
  });

  /* ---------- Frasi ---------- */

  test('organize: le frasi del foglio e dell\'avviso', () => {
    assertEqual(O.rangeText({ from: '08:30', to: '19:00' }), 'Dalle 08:30 alle 19:00');
    assertEqual(O.rangeText(null), 'Dalle 09:00 alle 20:00');
    assertEqual(O.lateText({ date: '2026-12-16' }, DAY), 'Era per ieri');
    assertEqual(O.lateText({ date: '2026-12-14' }, DAY), 'Era per ' + A.dayShort('2026-12-14', DAY));
    assert(/^Era per lun 14$/.test(O.lateText({ date: '2026-12-14' }, DAY)), O.lateText({ date: '2026-12-14' }, DAY));
    assertEqual(O.repeatsText([]), '');
    assertEqual(O.repeatsText([{ title: 'Meditare' }]), '«Meditare» si ripete: resta senza ora.');
    assertEqual(O.repeatsText([{ title: 'Meditare' }, { title: 'Leggere' }, { title: 'Stretching' }]),
      '«Meditare», «Leggere» e «Stretching» si ripetono: restano senza ora.');
    assertEqual([O.applyLabel(4), O.doneText(1), O.doneText(4)], ['Organizza (4)', 'Giornata organizzata: 1 attività', 'Giornata organizzata: 4 attività']);
  });
})();
