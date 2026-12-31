/*
 * Test del volto di Aura (js/avatar.js): quando si presenta, saluta e chiede com'è andata la sera; il tour; le risposte
 * fisse della sera; quanto dura ogni stato e quale prende il posto di un altro. Le ore sono locali, come nell'app.
 */
(function () {
  'use strict';

  const { test, assert, assertEqual } = window.AuraTest;
  const { avatar: AV, storage } = window.Aura;

  const at = (day, hour, minute = 0) => {
    const [y, m, d] = day.split('-').map(Number);
    return new Date(y, m - 1, d, hour, minute).getTime();
  };
  const fresh = fields => Object.assign(AV.sanitize(null), fields);

  test('volto: le preferenze ripulite, con i valori di partenza (sera accesa) e niente di estraneo', () => {
    assertEqual(AV.sanitize(null), { introAt: null, greetOn: null, eveningOn: null, awayOn: null, yearOn: null, weekOn: null, lateOn: null, evening: true });
    assertEqual(AV.sanitize([]), { introAt: null, greetOn: null, eveningOn: null, awayOn: null, yearOn: null, weekOn: null, lateOn: null, evening: true });
    assertEqual(AV.sanitize({ introAt: -5, greetOn: '2026-02-30', eveningOn: 'ieri', yearOn: 2026, weekOn: 7, lateOn: 'domani', evening: 'no', extra: 1 }),
      { introAt: null, greetOn: null, eveningOn: null, awayOn: null, yearOn: null, weekOn: null, lateOn: null, evening: true });
    const saved = { introAt: 1700000000000, greetOn: '2026-12-07', eveningOn: '2026-12-06', awayOn: '2026-10-03', yearOn: '2025-12-28', weekOn: '2026-12-07', lateOn: '2026-12-05', evening: false };
    assertEqual(AV.sanitize(saved), saved);
  });

  test('volto: nelle preferenze di aura-tasks:prefs, anche da un file vecchio senza il campo', () => {
    assertEqual(storage.sanitizePrefs(null).avatar, AV.sanitize(null));
    assertEqual(storage.sanitizePrefs({ avatar: { introAt: 5, evening: false } }).avatar,
      { introAt: 5, greetOn: null, eveningOn: null, awayOn: null, yearOn: null, weekOn: null, lateOn: null, evening: false });
    assertEqual(storage.sanitizePrefs({ avatar: 'rotto' }).avatar.evening, true);
  });

  test('volto: alla prima apertura si presenta, anche di sera e anche con l\'assistente acceso', () => {
    assertEqual(AV.moment({ avatar: fresh(), active: false, now: at('2026-12-07', 9) }), 'intro');
    assertEqual(AV.moment({ avatar: fresh(), active: true, now: at('2026-12-07', 20) }), 'intro');
  });

  test('volto: dopo la presentazione saluta una volta al giorno', () => {
    const avatar = fresh({ introAt: at('2026-12-06', 9), greetOn: '2026-12-06' });
    assertEqual(AV.moment({ avatar, active: false, now: at('2026-12-07', 8) }), 'greet');
    assertEqual(AV.moment({ avatar: { ...avatar, greetOn: '2026-12-07' }, active: false, now: at('2026-12-07', 8, 30) }), null);
  });

  test('volto: la sera, dalle 18 e una volta al giorno, solo con l\'assistente e l\'interruttore accesi', () => {
    const avatar = fresh({ introAt: 1, greetOn: '2026-12-07' });
    assertEqual(AV.moment({ avatar, active: true, now: at('2026-12-07', 17, 59) }), null);
    assertEqual(AV.moment({ avatar, active: true, now: at('2026-12-07', 18) }), 'evening');
    assertEqual(AV.moment({ avatar, active: true, now: at('2026-12-07', 23, 59) }), 'evening');
    assertEqual(AV.moment({ avatar, active: false, now: at('2026-12-07', 19) }), null, 'assistente spento');
    assertEqual(AV.moment({ avatar: { ...avatar, evening: false }, active: true, now: at('2026-12-07', 19) }), null, 'interruttore spento');
    assertEqual(AV.moment({ avatar: { ...avatar, eveningOn: '2026-12-07' }, active: true, now: at('2026-12-07', 21) }), null, 'già chiesto oggi');
    // Dopo mezzanotte è un altro giorno, ma prima delle 18: niente domanda, solo il saluto.
    assertEqual(AV.moment({ avatar: { ...avatar, eveningOn: '2026-12-07' }, active: true, now: at('2026-12-08', 0, 30) }), 'greet');
    // La sera prima del primo saluto del giorno: la domanda vale anche come saluto.
    assertEqual(AV.moment({ avatar: { ...avatar, greetOn: '2026-12-06' }, active: true, now: at('2026-12-07', 19) }), 'evening');
  });

  test('volto: la settimana scorsa si propone dopo la presentazione e dopo la sera, prima del saluto', () => {
    const avatar = fresh({ introAt: 1, greetOn: '2026-12-13' });
    const monday = hour => ({ active: true, now: at('2026-12-14', hour), week: true });
    assertEqual(AV.moment({ avatar, ...monday(8) }), 'week');
    assertEqual(AV.moment({ avatar, ...monday(8), active: false }), 'week', 'anche senza l\'assistente');
    assertEqual(AV.moment({ avatar, ...monday(8), week: false }), 'greet', 'niente da raccontare: il saluto di sempre');
    assertEqual(AV.moment({ avatar: fresh(), ...monday(8) }), 'intro');
    assertEqual(AV.moment({ avatar, ...monday(19) }), 'evening', 'la sera vale solo oggi, la settimana può aspettare');
    assertEqual(AV.moment({ avatar: { ...avatar, eveningOn: '2026-12-14' }, ...monday(19) }), 'week', 'all\'apertura dopo');
    assertEqual(AV.markShown(avatar, 'week', at('2026-12-14', 8)), { ...avatar, greetOn: '2026-12-14', weekOn: '2026-12-14' });
  });

  test('volto: l\'anno che finisce si propone prima della settimana e del ritardo, dopo la presentazione e la sera', () => {
    const avatar = fresh({ introAt: 1, greetOn: '2026-12-28' });
    const day = (hour, fields = {}) => ({ active: true, now: at('2026-12-29', hour), year: true, week: true, late: true, ...fields });
    assertEqual(AV.moment({ avatar, ...day(8) }), 'year');
    assertEqual(AV.moment({ avatar, ...day(8, { active: false }) }), 'year', 'anche senza l\'assistente');
    assertEqual(AV.moment({ avatar, ...day(8, { year: false }) }), 'week', 'senza un anno da raccontare, come sempre');
    assertEqual(AV.moment({ avatar: fresh(), ...day(8) }), 'intro');
    assertEqual(AV.moment({ avatar, ...day(19) }), 'evening', 'la sera vale solo oggi, l\'anno può aspettare');
    assertEqual(AV.markShown(avatar, 'year', at('2026-12-29', 8)), { ...avatar, greetOn: '2026-12-29', yearOn: '2026-12-29' });
  });

  test('volto: «Eri in vacanza?» viene dopo la sera e prima delle altre proposte', () => {
    const avatar = fresh({ introAt: 1, greetOn: '2026-12-28' });
    const day = (hour, fields = {}) => ({ active: true, now: at('2026-12-29', hour), away: true, year: true, week: true, late: true, ...fields });
    assertEqual(AV.moment({ avatar, ...day(8) }), 'away');
    assertEqual(AV.moment({ avatar, ...day(8, { active: false }) }), 'away', 'anche senza l\'assistente');
    assertEqual(AV.moment({ avatar, ...day(8, { away: false }) }), 'year', 'nessun giorno vuoto, come sempre');
    assertEqual([AV.moment({ avatar: fresh(), ...day(8) }), AV.moment({ avatar, ...day(19) })], ['intro', 'evening']);
    assertEqual(AV.markShown(avatar, 'away', at('2026-12-29', 8)), { ...avatar, greetOn: '2026-12-29', awayOn: '2026-12-29' });
    const stale = (hour, minute, fields = {}) => AV.overrideStale({ kind: 'away', since: '2026-12-29', seenAt: at('2026-12-29', 8), now: at('2026-12-29', hour, minute), ...fields });
    assertEqual([stale(8, 9), stale(8, 10), stale(8, 1, { busy: true }), stale(8, 1, { gone: true })], [false, true, true, true], 'se ne va come le altre, e quando i giorni sono segnati');
  });

  test('volto: di rimettersi in pari lo propone dopo la sera e la settimana scorsa, prima del saluto', () => {
    const avatar = fresh({ introAt: 1, greetOn: '2026-12-13' });
    const monday = (hour, fields = {}) => ({ active: true, now: at('2026-12-14', hour), late: true, ...fields });
    assertEqual(AV.moment({ avatar, ...monday(8) }), 'late');
    assertEqual(AV.moment({ avatar, ...monday(8, { active: false }) }), 'late', 'anche senza l\'assistente');
    assertEqual(AV.moment({ avatar, ...monday(8, { late: false }) }), 'greet', 'niente da sistemare: il saluto di sempre');
    assertEqual(AV.moment({ avatar, ...monday(8, { week: true }) }), 'week', 'la settimana scorsa si propone una volta a settimana');
    assertEqual(AV.moment({ avatar: fresh(), ...monday(8) }), 'intro');
    assertEqual(AV.moment({ avatar, ...monday(19) }), 'evening');
    assertEqual(AV.markShown(avatar, 'late', at('2026-12-14', 8)), { ...avatar, greetOn: '2026-12-14', lateOn: '2026-12-14' });
  });

  test('volto: ciò che si salva quando il momento si vede', () => {
    const now = at('2026-12-07', 19, 5);
    assertEqual(AV.markShown(fresh(), 'intro', now), { introAt: now, greetOn: '2026-12-07', eveningOn: null, awayOn: null, yearOn: null, weekOn: null, lateOn: null, evening: true });
    const seen = fresh({ introAt: 7, greetOn: '2026-12-06' });
    assertEqual(AV.markShown(seen, 'evening', now), { introAt: 7, greetOn: '2026-12-07', eveningOn: '2026-12-07', awayOn: null, yearOn: null, weekOn: null, lateOn: null, evening: true });
    assertEqual(AV.markShown(seen, 'greet', now), { introAt: 7, greetOn: '2026-12-07', eveningOn: null, awayOn: null, yearOn: null, weekOn: null, lateOn: null, evening: true });
    assertEqual(AV.markShown(seen, 'intro', now).introAt, 7, 'la prima presentazione non si riscrive');
  });

  test('volto: la domanda della sera scade a mezzanotte, la settimana scorsa già dopo dieci minuti, la presentazione no', () => {
    const stale = (kind, now, seenAt = at('2026-12-07', 18), busy = false) => AV.overrideStale({ kind, since: '2026-12-07', seenAt, now, busy });
    assertEqual([stale('evening', at('2026-12-07', 23, 59)), stale('evening', at('2026-12-08', 0, 1))], [false, true]);
    assertEqual([stale('week', at('2026-12-07', 18, 9)), stale('week', at('2026-12-07', 18, 10))], [false, true], 'poi torna che cosa fare adesso');
    assertEqual([stale('week', at('2026-12-07', 23, 59), null), stale('week', at('2026-12-08', 0, 1), null)], [false, true], 'non ancora vista: solo a mezzanotte');
    assertEqual(stale('week', at('2026-12-08', 0, 1), at('2026-12-07', 23, 58)), true, 'il giorno dopo mai');
    assertEqual(['year', 'week', 'evening', 'intro'].map(kind => stale(kind, at('2026-12-07', 18, 1), at('2026-12-07', 18), true)), [true, true, false, false],
      'un\'attività al suo momento viene prima dell\'anno e della settimana scorsa');
    assertEqual([stale('year', at('2026-12-07', 18, 9)), stale('year', at('2026-12-07', 18, 10))], [false, true], 'l\'anno fa lo stesso');
    assertEqual([stale('intro', at('2026-12-09', 9)), stale(null, at('2026-12-09', 9))], [false, false]);
  });

  test('volto: le attività in ritardo se ne vanno dalla striscia come la settimana scorsa, e quando non sono più abbastanza', () => {
    const stale = (now, fields = {}) => AV.overrideStale({ kind: 'late', since: '2026-12-07', seenAt: at('2026-12-07', 9), now, ...fields });
    assertEqual([stale(at('2026-12-07', 9, 9)), stale(at('2026-12-07', 9, 10))], [false, true], 'dopo dieci minuti');
    assertEqual(stale(at('2026-12-07', 9, 1), { busy: true }), true, 'un\'attività al suo momento viene prima');
    assertEqual(stale(at('2026-12-07', 9, 1), { gone: true }), true, 'sistemate in un altro modo');
    assertEqual([stale(at('2026-12-07', 23), { seenAt: null }), stale(at('2026-12-08', 0, 1), { seenAt: null })], [false, true], 'a mezzanotte');
    assertEqual(['week', 'evening', 'intro'].map(kind => stale(at('2026-12-07', 9, 1), { kind, gone: true })), [false, false, false], 'solo per lei');
  });

  test('volto: il tour ha al massimo 4 schermate, più il consenso e l\'invito ad accedere solo se servono', () => {
    assertEqual(AV.tourSteps({ consent: false }), ['focus', 'agenda', 'motivation', 'me']);
    assertEqual(AV.tourSteps({ consent: true }), ['focus', 'agenda', 'motivation', 'me', 'consent']);
    assert(AV.tourSteps({ consent: true }).filter(step => step !== 'consent').length <= 4);
    assertEqual(AV.tourSteps({ consent: false, account: true }), ['focus', 'agenda', 'motivation', 'me', 'account']);
    assertEqual(AV.tourSteps({ consent: true, account: true }), ['focus', 'agenda', 'motivation', 'me', 'consent', 'account'],
      'l\'invito per ultimo: «Accedi con Google» porta fuori da Aura');
    assertEqual(AV.tourSteps({ consent: true, account: false }), ['focus', 'agenda', 'motivation', 'me', 'consent']);
  });

  test('volto: le risposte della sera sono fisse, cambiano con il giorno e non parlano di ciò che non è stato fatto', () => {
    const days = ['2026-12-07', '2026-12-08', '2026-12-09'];
    AV.MOODS.forEach(mood => {
      const replies = days.map(day => AV.eveningReply(mood.id, day));
      assertEqual(new Set(replies).size, 3, 'tre giorni di fila, tre risposte diverse: ' + mood.id);
      assertEqual(AV.eveningReply(mood.id, '2026-12-07'), replies[0], 'lo stesso giorno, la stessa risposta');
      replies.forEach(reply => {
        assert(AV.REPLIES[mood.id].includes(reply), 'solo le frasi scritte dall\'app');
        assert(!/non hai|non è stat|ancora da fare|mancat|rimast/i.test(reply), 'niente accenni a ciò che non è stato fatto: ' + reply);
      });
    });
    assert(AV.REPLIES.good.includes(AV.eveningReply('sconosciuto', '2026-12-07')), 'un umore che non c\'è vale «Bene»');
    // Anche per i giorni prima del 2026 l'indice resta valido.
    assert(AV.REPLIES.meh.includes(AV.eveningReply('meh', '2025-12-30')));
  });

  test('volto: le sillabe crescono con la frase, da 4 a 10 e in numero pari', () => {
    assertEqual(AV.syllables(''), 4);
    assertEqual(AV.syllables(AV.TEXTS.remind), 4); // 21 caratteri
    assertEqual(AV.syllables('x'.repeat(25)), 6);
    assertEqual(AV.syllables('x'.repeat(48)), 8);
    assertEqual(AV.syllables('x'.repeat(500)), 10);
    for (let n = 0; n < 80; n += 1) assertEqual(AV.syllables('x'.repeat(n)) % 2, 0);
  });

  test('volto: ogni stato dura un multiplo dei token, e finisce sempre', () => {
    const tokens = { aura: 1200, mouth: 300 };
    assertEqual(AV.duration('greet', '', tokens), 2400);
    assertEqual(AV.duration('think', '', tokens), 12000);
    assertEqual(AV.duration('listen', '', tokens), 24000);
    assertEqual(AV.duration('talk', AV.TEXTS.remind, tokens), 1200);
    assertEqual(AV.duration('talk', 'x'.repeat(500), tokens), 3000);
    assertEqual(AV.duration('dorme', '', tokens), 0);
    // «Riduci movimento»: i token valgono 0, e così ogni stato.
    AV.AVATAR.states.forEach(state => assertEqual(AV.duration(state, 'ciao', { aura: 0, mouth: 0 }), 0));
  });

  test('volto: quale stato prende il posto di un altro', () => {
    AV.AVATAR.states.forEach(state => assert(AV.canReplace(null, state), 'da fermo, ' + state));
    AV.AVATAR.states.forEach(state => assert(!AV.canReplace('greet', state), 'il saluto non si interrompe: ' + state));
    assert(AV.canReplace('talk', 'talk'), 'una frase nuova');
    assert(AV.canReplace('talk', 'greet'));
    assert(!AV.canReplace('talk', 'think'));
    assert(!AV.canReplace('talk', 'listen'));
    assert(AV.canReplace('think', 'talk'));
    assert(AV.canReplace('listen', 'talk'));
    assert(AV.canReplace('think', 'listen'));
    assert(!AV.canReplace(null, 'dorme'), 'uno stato che non c\'è');
  });

  test('volto: le frasi della striscia stanno in una riga, e la domanda della sera è la stessa nel foglio', () => {
    Object.values(AV.STRIP).forEach(({ kicker, title }) => {
      assert(kicker.length <= 20, kicker);
      assert(title.length <= 26, title);
    });
    assertEqual(AV.STRIP.evening.title, AV.TEXTS.evening);
  });
})();
