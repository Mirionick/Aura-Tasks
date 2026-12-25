/* Test della modalità focus (js/focus.js) e del suo salvataggio (js/storage.js, con un archivio finto). */
(function () {
  'use strict';

  const { test, assert, assertEqual } = window.AuraTest;
  const { focus: F, points: P, storage } = window.Aura;

  const MIN = 60 * 1000;
  const T0 = new Date(2026, 10, 10, 10, 0).getTime(); // martedì 10/11/2026 alle 10:00
  const task = { id: 'palestra', duration: 25 };

  test('focus.start: la sessione dura quanto l\'attività e parte adesso', () => {
    assertEqual(F.start(task, T0), { taskId: 'palestra', startedAt: T0, durationMs: 25 * MIN, pausedAt: null, pausedTotalMs: 0 });
  });

  test('focus: tempo passato e tempo che manca si calcolano dagli istanti, non dai tick', () => {
    const s = F.start(task, T0);
    assertEqual([F.elapsedMs(s, T0 + 10 * MIN), F.remainingMs(s, T0 + 10 * MIN)], [10 * MIN, 15 * MIN]);
    assertEqual([F.remainingMs(s, T0 + 40 * MIN), F.isFinished(s, T0 + 25 * MIN), F.isFinished(s, T0 + 25 * MIN - 1)], [0, true, false]);
    assertEqual(F.endsAt(s), T0 + 25 * MIN);
  });

  test('focus: in pausa il tempo resta fermo, e il tempo in pausa non conta', () => {
    let s = F.start(task, T0);
    s = F.pause(s, T0 + 5 * MIN);
    assert(F.isPaused(s), 'in pausa');
    assertEqual([F.remainingMs(s, T0 + 50 * MIN), F.endsAt(s)], [20 * MIN, null], 'fermo in pausa');
    s = F.resume(s, T0 + 15 * MIN);
    assertEqual([s.pausedTotalMs, F.remainingMs(s, T0 + 20 * MIN), F.endsAt(s)], [10 * MIN, 15 * MIN, T0 + 35 * MIN]);
    assertEqual(F.pause(F.pause(s, T0 + 21 * MIN), T0 + 22 * MIN).pausedAt, T0 + 21 * MIN, 'una seconda pausa non cambia nulla');
    assertEqual(F.resume(s, T0 + 30 * MIN), s, 'riprendere senza pausa non cambia nulla');
    assertEqual(F.pause(F.start(task, T0), T0 + 30 * MIN).pausedAt, null, 'a tempo finito non si va in pausa');
  });

  test('focus.extend: +5 min allunga; a tempo finito i minuti in più partono da adesso', () => {
    const s = F.start(task, T0);
    assertEqual(F.remainingMs(F.extend(s, T0 + 10 * MIN), T0 + 10 * MIN), 20 * MIN, 'mentre scorre');
    const late = F.extend(s, T0 + 40 * MIN); // finito da 15 minuti
    assertEqual([F.remainingMs(late, T0 + 40 * MIN), F.isFinished(late, T0 + 40 * MIN)], [5 * MIN, false]);
    assertEqual(F.sessionResult(late, T0 + 45 * MIN).minutes, 30, 'il tempo dopo la fine non conta come focus');
    assertEqual(F.extend(F.pause(s, T0 + MIN), T0 + 2 * MIN).durationMs, 30 * MIN, 'anche in pausa');
  });

  /* ---------- La pausa che finisce (P-013, passo 13.4) ---------- */

  const long = { id: 'studio', duration: 90 };

  test('focus.startBreak: la pausa scelta conta da adesso, e il tempo del focus resta fermo', () => {
    const paused = F.pause(F.start(task, T0), T0 + 5 * MIN);
    assertEqual([F.breakEndsAt(paused), F.breakLeftMs(paused, T0 + 6 * MIN), F.isBreakOver(paused, T0 + 6 * MIN)], [null, 0, false], 'in pausa senza una durata');
    const s = F.startBreak(paused, T0 + 7 * MIN, 10); // scelta due minuti dopo «Pausa»
    assertEqual([F.breakEndsAt(s), F.breakLeftMs(s, T0 + 7 * MIN), F.breakLeftMs(s, T0 + 9 * MIN)], [T0 + 17 * MIN, 10 * MIN, 8 * MIN]);
    assertEqual([F.isBreakOver(s, T0 + 17 * MIN - 1), F.isBreakOver(s, T0 + 17 * MIN), F.breakLeftMs(s, T0 + 60 * MIN)], [false, true, 0]);
    assertEqual([F.remainingMs(s, T0 + 7 * MIN), F.remainingMs(s, T0 + 60 * MIN), F.endsAt(s)], [20 * MIN, 20 * MIN, null], 'il focus aspetta, anche a pausa finita');
    assertEqual(F.breakLeftMs(s, T0), 10 * MIN, 'con l\'orologio spostato indietro, mai più della sua durata');
    const running = F.start(task, T0);
    assertEqual(F.startBreak(running, T0 + MIN, 5), running, 'solo in pausa');
  });

  test('focus.resume: «Riprendi» chiude la pausa scelta, prima o dopo la sua fine, e la pausa non conta nei minuti', () => {
    const s = F.startBreak(F.pause(F.start(task, T0), T0 + 5 * MIN), T0 + 5 * MIN, 5);
    const early = F.resume(s, T0 + 8 * MIN);
    assertEqual([early.breakAt, early.breakMs, 'breakAt' in early, early.resumedAt], [undefined, undefined, false, T0 + 8 * MIN]);
    assertEqual([F.breakEndsAt(early), F.remainingMs(early, T0 + 8 * MIN), F.endsAt(early)], [null, 20 * MIN, T0 + 28 * MIN]);
    const late = F.resume(s, T0 + 45 * MIN); // la pausa è finita alle 10:10, e si riprende alle 10:45
    assertEqual([F.remainingMs(late, T0 + 45 * MIN), F.sessionResult(late, T0 + 50 * MIN).minutes], [20 * MIN, 10]);
    assertEqual(F.sessionResult(s, T0 + 45 * MIN).minutes, 5, '«Esci» a pausa finita: i minuti di prima');
    const again = F.pause(early, T0 + 12 * MIN);
    assertEqual([F.phase(again, T0 + 12 * MIN), F.breakEndsAt(again)], ['pause', null], 'la pausa dopo ricomincia senza una durata');
  });

  test('focus.extendBreak: +5 min allunga la pausa, non il focus; a pausa finita sono 5 minuti da adesso', () => {
    const s = F.startBreak(F.pause(F.start(task, T0), T0 + 5 * MIN), T0 + 5 * MIN, 10);
    const more = F.extendBreak(s, T0 + 9 * MIN);
    assertEqual([F.breakEndsAt(more), F.breakLeftMs(more, T0 + 9 * MIN), more.durationMs], [T0 + 20 * MIN, 11 * MIN, 25 * MIN]);
    const after = F.extendBreak(s, T0 + 40 * MIN);
    assertEqual([F.breakEndsAt(after), after.breakMs, F.isBreakOver(after, T0 + 44 * MIN)], [T0 + 45 * MIN, 5 * MIN, false]);
    const open = F.pause(F.start(task, T0), T0 + 5 * MIN);
    assertEqual(F.extendBreak(open, T0 + 6 * MIN), open, 'senza una durata non c\'è niente da allungare');
    let endless = s;
    for (let i = 0; i < 400; i++) endless = F.extendBreak(endless, T0 + 6 * MIN);
    assertEqual([endless.breakMs, F.sanitizeSession(endless)], [24 * 60 * MIN, endless], 'al massimo un giorno, e si rilegge');
  });

  test('focus.phase: conta, in pausa, nella pausa scelta, a pausa finita, a tempo finito', () => {
    const s = F.start(task, T0);
    const paused = F.pause(s, T0 + 5 * MIN);
    const rest = F.startBreak(paused, T0 + 6 * MIN, 5);
    assertEqual(
      [F.phase(s, T0 + MIN), F.phase(paused, T0 + 60 * MIN), F.phase(rest, T0 + 10 * MIN), F.phase(rest, T0 + 11 * MIN), F.phase(s, T0 + 25 * MIN)],
      ['run', 'pause', 'break', 'back', 'done']
    );
    assertEqual(F.phase(F.resume(rest, T0 + 11 * MIN), T0 + 11 * MIN), 'run');
  });

  test('focus.expectedEnd: adesso, più la pausa che manca, più il tempo che resta', () => {
    const s = F.start(task, T0);
    const paused = F.pause(s, T0 + 5 * MIN);
    const rest = F.startBreak(paused, T0 + 6 * MIN, 10);
    assertEqual(
      [F.expectedEnd(s, T0 + 10 * MIN), F.expectedEnd(paused, T0 + 10 * MIN), F.expectedEnd(rest, T0 + 10 * MIN), F.expectedEnd(rest, T0 + 30 * MIN)],
      [T0 + 25 * MIN, T0 + 30 * MIN, T0 + 36 * MIN, T0 + 50 * MIN]
    );
  });

  test('focus.offerBreak: dopo 25 minuti di fila, per 5 minuti, se ne mancano almeno 15; poi a 50, 75…', () => {
    const s = F.start(long, T0);
    const at = minutes => F.offerBreak(s, T0 + minutes * MIN);
    assertEqual([at(0), at(24.99), at(25), at(29.99), at(30), at(49.99), at(50), at(54), at(55), at(75), at(79), at(80), at(90)], [0, 0, 25, 25, 0, 0, 50, 50, 0, 75, 75, 0, 0]);
    // Chi ha quasi finito finisce: si guarda quanto manca quando la riga compare, e non sparisce a metà
    const offered = duration => [25, 29, 50].map(minutes => F.offerBreak(F.start({ id: 'x', duration }, T0), T0 + minutes * MIN));
    assertEqual([offered(25), offered(30), offered(39), offered(40), offered(60)], [[0, 0, 0], [0, 0, 0], [0, 0, 0], [25, 25, 0], [25, 25, 0]]);
  });

  test('focus.offerBreak: «di fila» ricomincia con «Riprendi», e con «+5 min» a tempo finito', () => {
    let s = F.pause(F.start(long, T0), T0 + 20 * MIN);
    assertEqual([F.stretchMs(s, T0 + 30 * MIN), F.offerBreak(s, T0 + 30 * MIN)], [0, 0], 'in pausa niente');
    s = F.resume(s, T0 + 30 * MIN);
    assertEqual([F.stretchMs(s, T0 + 40 * MIN), F.offerBreak(s, T0 + 40 * MIN), F.offerBreak(s, T0 + 55 * MIN)], [10 * MIN, 0, 25]);
    let over = F.start(task, T0);
    [1, 2, 3, 4].forEach(() => { over = F.extend(over, T0 + 40 * MIN); }); // finito alle 10:25; alle 10:40 altri 20 minuti
    assertEqual([F.remainingMs(over, T0 + 40 * MIN), F.stretchMs(over, T0 + 41 * MIN), F.offerBreak(over, T0 + 41 * MIN)], [20 * MIN, MIN, 0]);
    const kept = F.extend(F.start(long, T0), T0 + 10 * MIN);
    assertEqual([kept.resumedAt, F.offerBreak(kept, T0 + 25 * MIN)], [undefined, 25], '«+5 min» mentre il tempo conta non interrompe');
    // Una sessione salvata dalla versione di prima, con una pausa già fatta: quando è ripresa non si sa, e non si propone
    const old = { taskId: 'studio', startedAt: T0, durationMs: 90 * MIN, pausedAt: null, pausedTotalMs: 5 * MIN };
    assertEqual([F.stretchMs(old, T0 + 60 * MIN), F.offerBreak(old, T0 + 57 * MIN)], [0, 0]);
  });

  test('focus.sessionResult: minuti effettivi, pause escluse, al massimo la durata; sotto un minuto niente', () => {
    const s = F.start(task, T0);
    assertEqual(F.sessionResult(s, T0 + 12 * MIN + 20 * 1000), { minutes: 12, day: '2026-11-10' });
    assertEqual(F.sessionResult(s, T0 + 12 * MIN + 40 * 1000).minutes, 13, 'arrotondati al minuto');
    assertEqual(F.sessionResult(s, T0 + 59 * 1000).minutes, 0, 'meno di un minuto');
    assertEqual(F.sessionResult(s, T0 + 3 * 60 * MIN).minutes, 25, 'mai più della durata');
    const paused = F.resume(F.pause(s, T0 + 5 * MIN), T0 + 60 * MIN);
    assertEqual(F.sessionResult(paused, T0 + 70 * MIN).minutes, 15, '5 prima della pausa e 10 dopo');
  });

  test('focus.sessionResult: il giorno è quello in cui il focus si è fermato, anche a cavallo di mezzanotte', () => {
    const night = new Date(2026, 10, 10, 23, 50).getTime();
    const s = F.start(task, night); // il tempo finisce alle 00:15 di mercoledì
    assertEqual(F.sessionResult(s, night + 5 * MIN).day, '2026-11-10', 'fermato prima di mezzanotte');
    assertEqual(F.sessionResult(s, night + 60 * MIN).day, '2026-11-11', 'tempo finito dopo mezzanotte');
    assertEqual(F.sessionResult(F.pause(s, night + 5 * MIN), night + 60 * MIN).day, '2026-11-10', 'in pausa dalle 23:55');
  });

  test('focus.sessionResult: col cambio dell\'ora contano i minuti veri', () => {
    // Domenica 25/10/2026, in Italia, alle 3:00 l'orologio torna alle 2:00.
    const before = new Date(2026, 9, 25, 1, 50).getTime();
    const s = F.start({ id: 'x', duration: 90 }, before);
    assertEqual(F.sessionResult(s, before + 90 * MIN), { minutes: 90, day: '2026-10-25' });
  });

  test('focus.addMinutes e removeMinutes: un focus finito è un evento; i minuti del giorno si ricavano, senza toccare punti e serie', () => {
    const stats = { ...P.emptyStats(), totalPoints: 24, days: { '2026-11-10': { done: 1, points: 24 } } };
    const once = F.addMinutes(stats, '2026-11-10', 25, 'f1');
    const twice = F.addMinutes(once.stats, '2026-11-10', 10, 'f2');
    assertEqual(once.entry, { id: 'f1', day: '2026-11-10', minutes: 25 }, 'l\'evento registrato');
    assertEqual(twice.stats.focusLog.map(entry => entry.id), ['f1', 'f2']);
    assertEqual([F.minutesOn(twice.stats, '2026-11-10'), F.totalMinutes(twice.stats), twice.stats.totalPoints, twice.stats.days], [35, 35, 24, stats.days]);
    assertEqual([stats.focus, stats.focusLog], [{}, []], 'il registro di prima non cambia');
    const undone = F.removeMinutes(twice.stats, 'f1');
    assertEqual([undone.focus, undone.focusLog.map(entry => entry.id)], [{ '2026-11-10': 10 }, ['f2']], '«Annulla» toglie proprio quel focus');
    assertEqual(F.removeMinutes(F.removeMinutes(undone, 'f2'), 'f2').focus, {}, 'tornato a 0, il giorno sparisce; un focus già tolto non cambia niente');
    assert(F.removeMinutes(undone, 'mai visto') === undone, 'id che non c\'è: lo stesso registro');
    const full = F.addMinutes(stats, '2026-11-10', 2000);
    assertEqual([full.stats.focus, full.entry.minutes], [{ '2026-11-10': 1440 }, 1440], 'al massimo un giorno intero');
    const over = F.addMinutes(full.stats, '2026-11-10', 5);
    assert(over.entry === null && over.stats === full.stats, 'giorno già pieno: niente');
    assert(F.addMinutes(stats, 'ieri', 10).stats === stats, 'giorno non valido');
    assert(F.addMinutes(stats, '2026-11-10', 0).entry === null, 'niente da registrare');
    assert(F.addMinutes(stats, '2026-11-10', 2.5).entry === null, 'minuti non interi');
    assert(typeof F.addMinutes(stats, '2026-11-10', 5).entry.id === 'string', 'senza id ne riceve uno nuovo');
    const legacy = { ...stats, legacy: { days: {}, focus: { '2026-11-10': 30 }, points: 0 }, focus: { '2026-11-10': 30 } };
    assertEqual(F.addMinutes(legacy, '2026-11-10', 15, 'f3').stats.focus, { '2026-11-10': 45 }, 'con i minuti di prima della v9');
    assertEqual(F.minutesOn({ totalPoints: 0, days: {} }, '2026-11-10'), 0, 'registro senza focus (v3)');
    assertEqual(F.FOCUS.maxDayMinutes, P.FOCUS_DAY_MAX, 'lo stesso massimo in js/points.js');
  });

  test('focus.sanitizeLog: eventi con id, giorno valido e minuti interi tra 1 e 1440; un id ripetuto resta una volta', () => {
    const log = F.sanitizeLog([
      { id: 'a', day: '2026-11-10', minutes: 25, extra: 1 },
      { id: 'a', day: '2026-11-11', minutes: 10 },
      { id: 'b', day: '2026-02-30', minutes: 10 },
      { id: 'c', day: '2026-11-10', minutes: 0 },
      { id: 'd', day: '2026-11-10', minutes: 1441 },
      { id: 'e', day: '2026-11-10', minutes: 12.5 },
      { id: '', day: '2026-11-10', minutes: 5 },
      { day: '2026-11-10', minutes: 5 },
      null, 'testo', [1],
      { id: 'f', day: '2026-11-12', minutes: 1440 }
    ]);
    assertEqual(log, [{ id: 'a', day: '2026-11-10', minutes: 25, extra: 1 }, { id: 'f', day: '2026-11-12', minutes: 1440 }]);
    ['manca', null, {}, 7].forEach(value => assertEqual(F.sanitizeLog(value), [], String(value)));
  });

  test('focus.clockLabel: mm:ss, con le ore se servono, arrotondato per eccesso; clockHasHours riconosce le ore', () => {
    assertEqual(
      [F.clockLabel(25 * MIN), F.clockLabel(25 * MIN - 1), F.clockLabel(61 * 1000), F.clockLabel(0), F.clockLabel(-5), F.clockLabel(65 * MIN)],
      ['25:00', '25:00', '01:01', '00:00', '00:00', '1:05:00']
    );
    // Con le ore il focus scrive il tempo più piccolo (css .focus__clock--hours): dall'ora esatta in su, non prima
    assertEqual(
      [60 * MIN, 60 * MIN - 1000, 60 * MIN - 1, 90 * MIN, 59 * MIN, 0].map(ms => F.clockHasHours(F.clockLabel(ms))),
      [true, false, true, true, false, false]
    );
  });

  test('focus.sanitizeSession: sessioni rovinate → null; campi facoltativi ripuliti', () => {
    const good = F.start(task, T0);
    assertEqual(F.sanitizeSession(good), good);
    [null, 'testo', {}, { ...good, taskId: '' }, { ...good, startedAt: 'ieri' }, { ...good, durationMs: 0 }, { ...good, durationMs: 1.5 }, { ...good, durationMs: 25 * 60 * MIN }]
      .forEach(raw => assertEqual(F.sanitizeSession(raw), null, JSON.stringify(raw)));
    assertEqual(F.sanitizeSession({ ...good, pausedAt: T0 - 1, pausedTotalMs: -5 }), good, 'pausa prima dell\'inizio e totale negativo');
  });

  test('focus.sanitizeSession: la pausa scelta e l\'ultimo «Riprendi» restano solo se valgono', () => {
    const paused = F.pause(F.resume(F.pause(F.start(task, T0), T0 + MIN), T0 + 2 * MIN), T0 + 3 * MIN);
    const rest = F.startBreak(paused, T0 + 4 * MIN, 5);
    assertEqual(F.sanitizeSession(JSON.parse(JSON.stringify(rest))), rest, 'andata e ritorno');
    [{ breakAt: 'dopo' }, { breakAt: T0 }, { breakAt: undefined }, { breakMs: 0 }, { breakMs: 5.5 * MIN + .5 }, { breakMs: 25 * 60 * MIN }, { breakMs: undefined }]
      .forEach(wrong => assertEqual(F.sanitizeSession({ ...rest, ...wrong }), paused, JSON.stringify(wrong)));
    const { resumedAt, ...unknown } = paused;
    assertEqual([F.sanitizeSession({ ...paused, resumedAt: T0 - 1 }), F.sanitizeSession({ ...paused, resumedAt: null })], [unknown, unknown]);
    assertEqual(F.sanitizeSession({ ...F.start(task, T0), breakAt: T0 + MIN, breakMs: 5 * MIN }), F.start(task, T0), 'senza pausa, niente pausa scelta');
  });

  test('focus.fitsWithoutScroll: la schermata è ferma solo se il contenuto ci sta', () => {
    assertEqual(
      [F.fitsWithoutScroll(613, 844), F.fitsWithoutScroll(844, 844), F.fitsWithoutScroll(845, 844)],
      [true, true, true],
      'ci sta, anche con un pixel di arrotondamento'
    );
    assertEqual([F.fitsWithoutScroll(846, 844), F.fitsWithoutScroll(461, 390)], [false, false], 'non ci sta: si scorre');
    assertEqual([F.fitsWithoutScroll(0, 0), F.fitsWithoutScroll(1, 0)], [false, false], 'foglio chiuso: nessuna misura');
  });

  test('storage: loadFocus, saveFocus e clearFocus con un archivio finto', () => {
    const items = new Map();
    const area = { getItem: k => (items.has(k) ? items.get(k) : null), setItem: (k, v) => items.set(k, String(v)), removeItem: k => items.delete(k) };
    assertEqual(storage.loadFocus(area), null, 'nessun focus');
    const s = F.pause(F.start(task, T0), T0 + MIN);
    assert(storage.saveFocus(s, area), 'salvato');
    assertEqual(storage.loadFocus(area), s);
    items.set(storage.FOCUS_KEY, '{rotto');
    assertEqual(storage.loadFocus(area), null, 'illeggibile');
    storage.clearFocus(area);
    assertEqual(items.has(storage.FOCUS_KEY), false);
  });

  test('focus: l\'aurora sale con il tempo, dal 16% a zero', () => {
    const d = 25 * MIN;
    assertEqual(F.auroraRise(d, d), F.AURORA_RISE_PERCENT, 'all\'inizio è in basso');
    assertEqual(F.auroraRise(d / 2, d), 8, 'a metà');
    assertEqual(F.auroraRise(d / 4, d), 4);
    assertEqual(F.auroraRise(0, d), 0, 'alla fine è su');
    assertEqual(F.auroraRise(d - 1000, d), 16, 'un decimale: un secondo dopo non cambia ancora');
    assertEqual(F.auroraRise(d - MIN, d), 15.4, 'dopo un minuto');
    assertEqual(F.auroraRise(2 * d, d), F.AURORA_RISE_PERCENT, 'mai più in basso dell\'inizio');
    assertEqual(F.auroraRise(-5, d), 0, 'mai sopra la fine');
    assertEqual(F.auroraRise(1000, 0), 0, 'durata non valida: già su');
    // «+5 min»: la durata cresce e l'aurora scende un poco
    const s = F.extend(F.start(task, T0), T0 + 10 * MIN, 5);
    assert(F.auroraRise(F.remainingMs(s, T0 + 10 * MIN), s.durationMs) > F.auroraRise(task.duration * MIN - 10 * MIN, task.duration * MIN));
  });

  test('focus.headRow: niente, la nota, il passo da fare, il passo con la nota, e tutti i passi fatti', () => {
    const step = (n, title, done) => ({ id: 'aaaaaaa' + n, title, done });
    const steps = [step(1, 'Scaletta', true), step(2, 'Slide', false), step(3, 'Prova', false)];
    const note = 'Il modello è nei Condivisi\nChiedere a Sara il logo';
    assertEqual([null, undefined, task, { ...task, note: '' }, { ...task, steps: [] }, { ...task, note: ' \n ', steps: [] }].map(F.headRow),
      [null, null, null, null, null, null], 'niente da mostrare');
    assertEqual(F.headRow({ ...task, note }), { kind: 'note', label: 'Nota', text: 'Il modello è nei Condivisi', step: null, note: true });
    assertEqual(F.headRow({ ...task, note, steps: [] }).kind, 'note', 'senza più passi resta la nota');
    assertEqual(F.headRow({ ...task, steps }), { kind: 'step', label: 'Passo 2 di 3', text: 'Slide', step: steps[1], note: false });
    assertEqual(F.headRow({ ...task, note: '', steps }).note, false, 'una nota cancellata non ha l\'icona');
    assertEqual(F.headRow({ ...task, note, steps }), { kind: 'step', label: 'Passo 2 di 3', text: 'Slide', step: steps[1], note: true });
    const done = steps.map(s => ({ ...s, done: true }));
    assertEqual(F.headRow({ ...task, steps: done }), { kind: 'done', label: '', text: 'Tutti i passi fatti', step: null, note: false });
    assertEqual(F.headRow({ ...task, note, steps: done }), { kind: 'done', label: '', text: 'Tutti i passi fatti', step: null, note: true });
  });
})();
