/*
 * Test di «Quanto prima avvisarti» in una sola attività (P-011, passo 11.3; docs/promemoria-e-siri.md): il campo `lead`
 * nei dati (js/tasks.js, js/storage.js, js/sync.js) e gli avvisi più di un'ora prima (js/reminders.js). E un'attività che non
 * avvisa, «Nessuno» (P-015, passo 15.4).
 * Adesso fisso: giovedì 29/10/2026 alle 9:00, così i risultati non dipendono dal giorno in cui girano.
 */
(function () {
  'use strict';

  const { test, assert, assertEqual } = window.AuraTest;
  const { reminders: RM, tasks: T, storage, sync: S, focus: F, morning: MO, utils } = window.Aura;

  const NOW = new Date(2026, 9, 29, 9, 0);
  const NOW_MS = NOW.getTime();
  const MINUTE = 60000;
  const DAY = 24 * 60 * MINUTE;
  const TODAY = '2026-10-29';
  const moment = (y, m, d, h, min) => new Date(y, m - 1, d, h, min).getTime();
  const has = (object, field) => Object.prototype.hasOwnProperty.call(object, field);

  /** Un'attività come la salva l'app, nata molto prima dei suoi avvisi. */
  const task = (id, fields) => ({
    id, title: 'Attività ' + id, duration: 30, energy: 'medium', date: '2026-10-31', time: '10:00',
    done: false, createdAt: 1, completedAt: null, pointsAwarded: null, repeat: null, seriesId: null, ...fields
  });
  const INPUT = { title: 'Dentista', duration: 30, energy: 'low', date: '2026-10-31', time: '10:00' };

  /* ---------- Il campo `lead` ---------- */

  test('quanto prima, nei dati: minuti interi da 0 a un giorno, solo con l\'ora; senza il campo è «Come sempre»', () => {
    [0, 1, 10, 60, 90, 120, 1440].forEach(lead => assertEqual(T.leadOf(task('a', { lead })), lead));
    [undefined, null, -2, 1441, 10.5, '60', NaN, Infinity, true, {}].forEach(lead => assertEqual(T.leadOf(task('a', { lead })), null, String(lead)));
    assertEqual([T.leadOf(task('a', { lead: 60, time: null })), T.leadOf(task('a')), T.leadOf(null)], [null, null, null]);

    assertEqual(T.validateInput({ ...INPUT, lead: 60 }).value.lead, 60);
    assertEqual(T.validateInput({ ...INPUT, lead: null }).value.lead, null, '«Come sempre» scelto nel foglio');
    assert(!has(T.validateInput(INPUT).value, 'lead'), 'chi non lo manda non lo riceve');
    ['60', 2000, -5, 7.5].forEach(lead => assertEqual(T.validateInput({ ...INPUT, lead }).value.lead, null, String(lead)));
    assertEqual(T.validateInput({ ...INPUT, time: '', lead: 60 }).value.lead, null, 'senza ora');
    const wrong = T.validateInput({ ...INPUT, time: '25:00', lead: 60 });
    assertEqual([wrong.value.lead, Object.keys(wrong.errors)], [null, ['time']], 'con un\'ora sbagliata, senza un errore in più');

    assertEqual(T.createTask(T.validateInput({ ...INPUT, lead: 1440 }).value, 1).lead, 1440);
    [{ ...INPUT, lead: null }, INPUT, { ...INPUT, time: '', lead: 60 }].forEach(input => {
      assert(!has(T.createTask(T.validateInput(input).value, 1), 'lead'), '«Come sempre»: il campo non c\'è');
    });
  });

  test('quanto prima: si cambia dal foglio, torna «Come sempre» lasciando il segno, e «Annulla» rimette tutto com\'era', () => {
    const plain = task('a');
    const set = lead => T.updateTask([plain], 'a', { ...T.editableFields(plain), lead });
    const hour = set(60);
    assertEqual([hour.changed, hour.tasks[0].lead], [true, 60]);
    const undone = T.updateTask(hour.tasks, 'a', T.editableFields(hour.previous));
    assert(undone.changed);
    assertEqual(undone.tasks[0], plain, '«Annulla»: il campo sparisce');
    const nothing = set(null);
    assert(!nothing.changed && nothing.tasks[0] === plain, 'era già «Come sempre»: non cambia niente');

    const usual = T.updateTask(hour.tasks, 'a', { ...T.editableFields(hour.tasks[0]), lead: null });
    assertEqual([usual.changed, has(usual.tasks[0], 'lead'), usual.tasks[0].lead], [true, true, null], 'resta il campo vuoto');
    assertEqual(T.updateTask(usual.tasks, 'a', T.editableFields(usual.previous)).tasks[0], hour.tasks[0], '«Annulla»: di nuovo un\'ora');
    const title = T.updateTask(usual.tasks, 'a', { ...T.editableFields(usual.tasks[0]), title: 'Altro' });
    assertEqual([title.tasks[0].title, title.tasks[0].lead], ['Altro', null], 'il segno resta quando cambia altro');
    const same = T.updateTask(hour.tasks, 'a', T.editableFields(hour.tasks[0]));
    assert(!same.changed && same.tasks === hour.tasks);

    const noTime = T.updateTask(hour.tasks, 'a', { ...T.editableFields(hour.tasks[0]), time: null });
    assertEqual([noTime.tasks[0].time, noTime.tasks[0].lead], [null, null], 'tolta l\'ora non vale più');
    const noDay = T.updateTask(hour.tasks, 'a', { ...T.editableFields(hour.tasks[0]), date: null });
    assertEqual([noDay.tasks[0].date, noDay.tasks[0].time, noDay.tasks[0].lead], [null, null, null]);
    const moved = T.updateTask(hour.tasks, 'a', { ...T.editableFields(hour.tasks[0]), date: '2026-11-05', time: '18:30' });
    assertEqual([moved.tasks[0].date, moved.tasks[0].lead], ['2026-11-05', 60], 'spostata: lo stesso anticipo');

    const fields = T.editableFields(plain);
    assert(T.sameFields(fields, { ...fields, lead: null }), 'il segno è come niente');
    assert(!T.sameFields(fields, { ...fields, lead: 0 }), '«All\'ora» è una scelta');
    assert(!T.sameFields({ ...fields, lead: 60 }, { ...fields, lead: 120 }));
  });

  test('quanto prima: passa alla volta dopo di una ripetizione, anche quando la crea una versione di prima', () => {
    const daily = (id, fields) => task(id, { repeat: { every: 'day' }, seriesId: 's', ...fields });
    assertEqual(T.nextOccurrence(daily('s', { lead: 1440 }), NOW_MS).lead, 1440);
    assertEqual(T.nextOccurrence(daily('s', { lead: null }), NOW_MS).lead, null, 'anche «Come sempre» scelto a mano');
    assert(!has(T.nextOccurrence(daily('s'), NOW_MS), 'lead'));

    const at = n => NOW_MS - (4 - n) * DAY;
    const doneOnce = (id, created, completedAt, fields) => daily(id, { done: true, createdAt: created, completedAt, ...fields });
    const chain = (first, last) => [doneOnce('v0', at(0), at(1), first), doneOnce('v1', at(1), at(2)), daily('v2', { createdAt: at(2), ...last })];
    const list = chain({ lead: 60 });
    const recovered = T.recoverLead(list);
    assertEqual([recovered[2].lead, has(recovered[1], 'lead'), has(list[2], 'lead')], [60, false, false], 'solo la volta da fare, in un elenco nuovo');
    const keeps = (tasks, message) => assert(T.recoverLead(tasks) === tasks, message);
    keeps(chain({ lead: null }), '«Come sempre» scelto a mano ferma tutto');
    keeps(chain({ lead: 60 }, { lead: null }), 'chi ha già il campo non cambia');
    keeps(chain({ lead: 60 }, { time: null }), 'senza ora non serve');
    keeps(chain({}), 'niente da riprendere');
    keeps(null);
    // Quando si aprono i dati succede da solo
    const state = storage.fromData({ version: storage.SCHEMA_VERSION, tasks: list });
    assertEqual(state.tasks.find(item => item.id === 'v2').lead, 60);
  });

  test('quanto prima, nei dati salvati e nei backup: resta se va bene, vuoto se non vale, e i dati di prima sono uguali', () => {
    const clean = fields => storage.sanitizeTask(task('a', fields));
    assertEqual([clean({ lead: 0 }).lead, clean({ lead: 1440 }).lead, clean({ lead: null }).lead], [0, 1440, null]);
    [1441, -2, 7.5].forEach(lead => assertEqual(clean({ lead }).lead, null, String(lead)));
    assertEqual([clean({ lead: 60, time: null }).lead, clean({ lead: 60, date: null }).lead], [null, null], 'senza ora');
    ['60', true, {}, [60]].forEach(lead => assert(!has(clean({ lead }), 'lead'), JSON.stringify(lead)));
    assert(!has(clean({}), 'lead'));
    const state = storage.parse(JSON.stringify({ version: 8, tasks: [task('a', { lead: 120 }), task('b')] }));
    assertEqual([state.version, state.tasks[0].lead, has(state.tasks[1], 'lead')], [storage.SCHEMA_VERSION, 120, false], 'facoltativo: la versione dei dati è la stessa');
  });

  test('quanto prima, tra due dispositivi: si unisce con l\'orario', () => {
    const base = task('a', { lead: 60 });
    const plain = task('a');
    const merge = (from, local, remote) => S.merge('task', 'a', from, local, remote);
    const both = merge(plain, { ...plain, lead: 1440 }, { ...plain, title: 'Dentista' });
    assertEqual([both.lead, both.title], [1440, 'Dentista'], 'scelto qui, titolo cambiato altrove');
    assertEqual(merge(plain, { ...plain, title: 'Dentista' }, { ...plain, lead: 1440 }).lead, 1440, 'scelto altrove');
    assertEqual(merge(base, { ...base, lead: null }, { ...base, time: '11:00' }).lead, null, '«Come sempre» scelto qui');
    const gone = merge(base, { ...base, lead: 120 }, { ...base, time: null, lead: null });
    assertEqual([gone.time, gone.lead], ['10:00', 120], 'l\'ora tolta altrove, l\'anticipo cambiato qui: tutto l\'orario di qui');
  });

  /* ---------- Gli avvisi ---------- */

  const minutes = options => RM.alertPlan(options).map(item => item.minutes);

  test('avvisi oltre un\'ora prima: il secondo è un\'ora prima, il terzo all\'ora', () => {
    assertEqual([1, 2, 3].map(alerts => minutes({ alerts, lead: 1440 })), [[-1440], [-1440, -60], [-1440, -60, 0]]);
    assertEqual([1, 2, 3].map(alerts => minutes({ alerts, lead: 120 })), [[-120], [-120, -60], [-120, -60, 0]]);
    assertEqual(minutes({ alerts: 3, lead: 61 }), [-61, -60, 0]);
    assertEqual(minutes({ alerts: 3, lead: 60 }), [-60, -30, 0], 'fino a un\'ora come prima');
    assertEqual(RM.alertPlan({ alerts: 3, lead: 1440, duration: 45, end: true }), [
      { name: '', minutes: -1440, end: false }, { name: '2', minutes: -60, end: false }, { name: '3', minutes: 0, end: false }, { name: 'fine', minutes: 45, end: true }
    ]);
    assertEqual(minutes({ alerts: 2, lead: 7 }), [-7, 0], 'ogni minuto va bene');
    [1441, -2, 0.5, '60', null].forEach(lead => assertEqual(minutes({ lead }), [-10], String(lead)));
  });

  test('avvisi oltre un\'ora prima: se quel momento era già passato quando l\'attività è nata, il primo ancora possibile', () => {
    const plan = (alerts, ahead) => minutes({ alerts, lead: 1440, ahead });
    assertEqual([1, 2, 3].map(alerts => plan(alerts, 19 * 60)), [[-60], [-60, 0], [-60, 0]]);
    assertEqual([1, 2, 3].map(alerts => plan(alerts, 40)), [[0], [0], [0]], 'a meno di un\'ora resta l\'inizio');
    assertEqual([plan(1, 1440), plan(1, 1439.5)], [[-1440], [-60]], 'proprio allora vale ancora');
    assertEqual(plan(1, -30), [0], 'nata dopo l\'inizio');
    assertEqual(minutes({ alerts: 1, lead: 60, ahead: 40 }), [-60], 'fino a un\'ora come prima: il server avvisa subito');
  });

  test('avvisi: con ogni anticipo fino a un giorno mai due nello stesso minuto, in ordine, il primo all\'anticipo', () => {
    let checked = 0;
    for (let lead = 0; lead <= 1440; lead += 7) {
      [1, 2, 3].forEach(alerts => [Infinity, 1000, 59].forEach(ahead => {
        const list = minutes({ alerts, lead, ahead });
        const label = JSON.stringify([lead, alerts, ahead]);
        assert(list.length >= 1 && list.length <= alerts, label);
        assert(list.every((m, i) => i === 0 || list[i - 1] < m), 'ordine: ' + label);
        if (lead <= ahead || lead <= 60) assertEqual(Math.abs(list[0]), lead, label);
        checked++;
      }));
    }
    assertEqual(checked, 206 * 9);
  });

  test('elenco per il server: l\'attività con il suo anticipo, le altre con quello di tutte; oltre un\'ora il giorno è nel nome', () => {
    const list = RM.buildReminders([
      task('a', { title: 'Dentista', lead: 1440, alerts: 2 }), task('b', { lead: 120 }), task('c', { lead: 60 }), task('d'), task('e', { lead: 0 }), task('f', { lead: null })
    ], { lead: 10, now: NOW });
    const at = moment(2026, 10, 31, 10, 0);
    assertEqual(list[0], { id: 'a--g20261031', at, fireAt: moment(2026, 10, 30, 10, 0), title: 'Dentista', time: '10:00' });
    assertEqual(list.map(item => [item.id, (at - item.fireAt) / MINUTE]), [
      ['a--g20261031', 1440], ['b--g20261031', 120], ['a--2', 60], ['c', 60], ['d', 10], ['f', 10], ['e', 0]
    ]);
    assert(list.every(item => item.at === at));
  });

  test('un giorno prima è alla stessa ora anche quando cambia l\'ora legale, e mai più di 24 ore prima', () => {
    let changes = 0;
    ['02:30', '10:00', '23:59'].forEach(time => {
      for (let day = '2026-10-31'; day < '2027-11-05'; day = utils.addDays(day, 1)) {
        const [item] = RM.buildReminders([task('a', { date: day, time, lead: 1440 })], { lead: 10, now: NOW });
        const hours = (item.at - item.fireAt) / (60 * MINUTE);
        const before = new Date(item.fireAt);
        assert(hours <= 24 && hours >= 23, day + ' ' + time + ': ' + hours);
        const exists = new Date(utils.addDays(day, -1) + 'T' + time).getHours() === Number(time.slice(0, 2)); // non alle 2:30 della notte in cui dalle 2 si passa alle 3
        if (new Date(item.at).getTimezoneOffset() !== before.getTimezoneOffset()) changes++;
        else if (exists) assertEqual([utils.toISODate(before), utils.formatTime(before)], [utils.addDays(day, -1), time]);
      }
    });
    // Con il fuso italiano: il 28/3/2027 l'orologio va avanti (stessa ora, 23 ore), il 31/10/2027 torna indietro (24 ore)
    const rome = moment(2027, 3, 28, 10, 0) - moment(2027, 3, 27, 10, 0) === 23 * 60 * MINUTE && moment(2027, 10, 31, 10, 0) - moment(2027, 10, 30, 10, 0) === 25 * 60 * MINUTE;
    if (!rome) return;
    const fire = date => {
      const [item] = RM.buildReminders([task('a', { date, time: '10:00', lead: 1440 })], { lead: 10, now: NOW });
      const day = new Date(item.fireAt);
      return utils.toISODate(day) + ' ' + utils.formatTime(day);
    };
    assertEqual([fire('2027-03-28'), fire('2027-10-31')], ['2027-03-27 10:00', '2027-10-30 11:00']);
    assert(changes > 0);
  });

  test('elenco: aggiunta quando il giorno prima è già passato avvisa un\'ora prima; spostata a ridosso, subito', () => {
    const tomorrow = { date: '2026-10-30', time: '08:00', lead: 1440 }; // il giorno prima alle 8:00: un'ora fa
    const ids = fields => RM.buildReminders([task('a', { ...tomorrow, ...fields })], { lead: 10, now: NOW }).map(item => [item.id, (item.at - item.fireAt) / MINUTE]);
    assertEqual(ids({ createdAt: NOW_MS }), [['a', 60]], 'nata adesso');
    assertEqual(ids({ createdAt: NOW_MS, alerts: 3 }), [['a', 60], ['a--2', 0]]);
    assertEqual(ids({}), [['a--g20261030', 1440]], 'nata prima: parte al primo giro del server');
    assertEqual(ids({ alerts: 2 }), [['a--g20261030', 1440], ['a--2', 60]]);
    assertEqual(ids({ createdAt: NOW_MS, time: '09:30' }), [['a--g20261030', 1440]], 'nata in tempo');
  });

  test('id degli avvisi con il giorno: accettati dal server, e il tocco apre la loro attività', () => {
    const long = 'a'.repeat(60);
    const tasks = [task('t1'), task('id con spazi'), task(long)];
    ['g20261031', '2g20261031', '3g20261031'].forEach(name => tasks.forEach(item => {
      const id = RM.noticeId(item.id, name);
      assert(/^[A-Za-z0-9_-]{1,64}$/.test(id), id);
      assertEqual(RM.taskOfReminder(tasks, id).id, item.id, id);
    }));
    assertEqual(RM.noticeId('t1', 'g20261031'), 't1--g20261031');
    ['t1--g2026', 't1--4g20261031', 't1--g202610311'].forEach(id => assertEqual(RM.taskOfReminder(tasks, id), null, id));
  });

  /* ---------- A parole ---------- */

  test('quanto prima, a parole: minuti, ore e un giorno', () => {
    assertEqual([0, 1, 2, 60, 61, 75, 90, 120, 150, 181, 780, 1439, 1440].map(RM.leadLabel), [
      'all\'ora esatta', 'un minuto prima', '2 minuti prima', 'un\'ora prima', 'un\'ora e un minuto prima', 'un\'ora e 15 minuti prima',
      'un\'ora e mezza prima', '2 ore prima', '2 ore e mezza prima', '3 ore e un minuto prima', '13 ore prima', '23 ore e 59 minuti prima', 'un giorno prima'
    ]);
    assertEqual(RM.planLabel(RM.alertPlan({ alerts: 3, lead: 1440, end: true })), 'un giorno prima, un\'ora prima, all\'ora e alla fine');
  });

  test('la riga del foglio dice anche il momento degli avvisi di più di un\'ora prima', () => {
    const hint = (fields, options) => RM.alertsHint(task('a', { createdAt: NOW_MS, ...fields }), { lead: 10, now: NOW, ...options });
    assertEqual(hint({}), 'Ti avviso 10 minuti prima.', '«Come sempre»');
    assertEqual(hint({ alerts: 2 }, { end: true }), 'Ti avviso 10 minuti prima, all\'ora e alla fine.');
    assertEqual(hint({ lead: 60, alerts: 3 }), 'Ti avviso un\'ora prima, 30 minuti prima e all\'ora.');
    assertEqual(hint({ lead: 0 }), 'Ti avviso all\'ora.');
    assertEqual(hint({ lead: 1440 }), 'Ti avviso un giorno prima (domani alle 10:00).');
    assertEqual(hint({ lead: 1440, alerts: 2 }), 'Ti avviso un giorno prima (domani alle 10:00) e un\'ora prima.');
    assertEqual(hint({ lead: 1440, alerts: 3, date: '2026-11-05' }, { end: true }), 'Ti avviso un giorno prima (mercoledì 4 novembre alle 10:00), un\'ora prima, all\'ora e alla fine.');
    assertEqual(hint({ lead: 120, date: TODAY, time: '18:30' }), 'Ti avviso 2 ore prima (oggi alle 16:30).');
    assertEqual(hint({ lead: 120, date: '2026-10-30', time: '01:00' }), 'Ti avviso 2 ore prima (oggi alle 23:00).');
    assertEqual(hint({ lead: 90, date: '2026-10-30' }, { now: NOW_MS }), 'Ti avviso un\'ora e mezza prima (domani alle 08:30).', 'adesso anche in millisecondi');
  });

  test('la riga del foglio, quando il momento è già passato: dice che cosa succede davvero', () => {
    const soon = { date: '2026-10-30', time: '08:00', lead: 1440 };
    const hint = (fields, options) => RM.alertsHint(task('a', { ...soon, ...fields }), { lead: 10, now: NOW, ...options });
    const fresh = { createdAt: NOW_MS };
    assertEqual(hint(fresh), 'Un giorno prima è già passato: ti avviso un\'ora prima.');
    assertEqual(hint({ ...fresh, alerts: 3 }), 'Un giorno prima è già passato: ti avviso un\'ora prima e all\'ora.');
    assertEqual(hint({ ...fresh, date: TODAY, time: '09:40' }), 'Un giorno prima è già passato: ti avviso all\'ora.');
    assertEqual(hint({ ...fresh, date: TODAY, time: '10:30', lead: 120 }), '2 ore prima è già passato: ti avviso un\'ora prima.');
    assertEqual(hint({}), 'Un giorno prima è già passato: ti avviso subito.', 'un\'attività di prima, spostata a domani');
    assertEqual(hint({ alerts: 2 }), 'Un giorno prima è già passato: ti avviso subito e un\'ora prima.');
    // Aperta com'è salvata: quell'avviso è già arrivato
    const saved = task('a', soon);
    assertEqual(hint({}, { saved }), 'Un giorno prima è già passato.');
    assertEqual(hint({ alerts: 2 }, { saved }), 'Un giorno prima è già passato: ti avviso un\'ora prima.');
    assertEqual(hint({ title: 'Altro', duration: 45 }, { saved, end: true }), 'Un giorno prima è già passato: ti avviso alla fine.');
    [{ date: '2026-10-31' }, { time: '10:00' }, { lead: 120 }].forEach(other => {
      assertEqual(hint({}, { saved: { ...saved, ...other } }), 'Un giorno prima è già passato: ti avviso subito.', JSON.stringify(other));
    });
    // Con l'ora già passata non ci sono avvisi: la riga dice la regola, come per gli altri anticipi
    assertEqual(hint({ ...fresh, date: TODAY, time: '08:00' }), 'Ti avviso un giorno prima.');
  });

  test('la riga del foglio e l\'elenco per il server dicono la stessa cosa', () => {
    const LABELS = { 1440: 'un giorno prima', 120: '2 ore prima', 60: 'un\'ora prima', 0: 'all\'ora' };
    let checked = 0;
    [1440, 120].forEach(lead => [1, 2, 3].forEach(alerts => [NOW_MS, NOW_MS - DAY, 1].forEach(createdAt => {
      ['2026-10-29 09:30', '2026-10-29 10:30', '2026-10-29 12:00', '2026-10-30 08:00', '2026-10-30 09:30', '2026-11-20 10:00'].forEach(when => {
        const [date, time] = when.split(' ');
        const item = task('a', { date, time, lead, alerts, createdAt });
        const hint = RM.alertsHint(item, { lead: 10, now: NOW });
        const list = RM.buildReminders([item], { lead: 10, now: NOW });
        const label = JSON.stringify([lead, alerts, createdAt, when, hint]);
        assertEqual(hint.includes('subito'), list.some(notice => notice.fireAt <= NOW_MS), label);
        const said = hint.slice(hint.indexOf('ti avviso') + 1);
        const after = hint.startsWith('Ti avviso') ? hint : said;
        const coming = list.filter(notice => notice.fireAt > NOW_MS).map(notice => LABELS[Math.round((notice.at - notice.fireAt) / MINUTE)]);
        Object.values(LABELS).forEach(text => assertEqual(after.includes(text), coming.includes(text), text + ' ' + label));
        checked++;
      });
    })));
    assertEqual(checked, 108);
  });

  test('la riga «Avviso», chiusa, dice gli stessi avvisi in poche parole (P-012, passo 12.3)', () => {
    const label = (fields, options) => RM.alertsLabel(task('a', { createdAt: NOW_MS, ...fields }), { enabled: true, lead: 10, now: NOW, ...options });
    assertEqual(label({}), '10 minuti prima', '«Come sempre»');
    assertEqual(label({ alerts: 2 }), '10 minuti prima e all\'ora');
    assertEqual(label({ alerts: 2 }, { end: true }), '10 minuti prima, all\'ora e alla fine');
    assertEqual(label({ lead: 0 }), 'All\'ora');
    assertEqual(label({ lead: 60 }), 'Un\'ora prima');
    assertEqual(label({ lead: 1440, alerts: 2 }), 'Un giorno prima e un\'ora prima', 'senza il momento: lo dice la riga aperta');
    assertEqual(label({}, { lead: 0 }), 'All\'ora', 'l\'anticipo di tutte');
    // Il momento è già passato: quello che succede davvero, come nella riga lunga
    const soon = { date: '2026-10-30', time: '08:00', lead: 1440 };
    assertEqual(label(soon), 'Un\'ora prima', 'aggiunta adesso: il primo avviso ancora possibile');
    assertEqual(label({ ...soon, createdAt: 1 }), 'Subito');
    assertEqual(label({ ...soon, createdAt: 1, alerts: 2 }), 'Subito e un\'ora prima');
    assertEqual(label({ ...soon, createdAt: 1 }, { saved: task('a', soon) }), 'Già passato', 'quell\'avviso è già arrivato');
    assertEqual(label({ ...soon, createdAt: 1 }, { saved: task('a', soon), end: true }), 'Alla fine');
  });

  test('la riga «Avviso» con i promemoria spenti lo dice, dopo quello che si è scelto', () => {
    const label = fields => RM.alertsLabel(task('a', { createdAt: NOW_MS, ...fields }), { enabled: false, lead: 10, end: true, now: NOW });
    assertEqual(label({}), 'Promemoria spenti');
    assertEqual(label({ lead: null, alerts: 1 }), 'Promemoria spenti');
    assertEqual(label({ lead: 60 }), 'Un\'ora prima · promemoria spenti');
    assertEqual(label({ alerts: 2 }), '10 minuti prima e all\'ora · promemoria spenti', 'l\'anticipo di tutte, ma due volte');
    assertEqual(label({ lead: 1440, date: '2026-10-30', time: '08:00' }), 'Un giorno prima · promemoria spenti', 'non parte niente: dice la scelta');
    assertEqual([{}, { lead: 0 }, { lead: null }, { alerts: 2 }, { lead: 60, time: null }].map(fields => RM.hasOwnAlerts(task('a', fields))), [false, true, false, true, false]);
  });

  test('la riga «Avviso» e la riga lunga dicono gli stessi avvisi', () => {
    let checked = 0;
    [null, 0, 10, 60, 120, 1440].forEach(lead => [1, 2, 3].forEach(alerts => [NOW_MS, 1].forEach(createdAt => [false, true].forEach(end => {
      ['2026-10-29 08:00', '2026-10-29 09:05', '2026-10-29 10:30', '2026-10-30 08:00', '2026-11-20 10:00'].forEach(when => {
        const [date, time] = when.split(' ');
        const item = task('a', { date, time, lead, alerts, createdAt });
        const options = { lead: 10, end, now: NOW };
        const short = RM.alertsLabel(item, { ...options, enabled: true });
        const long = RM.alertsHint(item, options).replace(/ \([^)]*\)/g, ''); // senza i momenti
        const said = long.slice(long.toLowerCase().indexOf('ti avviso ') + 10, -1);
        assertEqual(short, utils.capitalize(said), JSON.stringify([lead, alerts, createdAt, end, when]));
        checked++;
      });
    }))));
    assertEqual(checked, 360);
  });

  /* ---------- «Nessuno» (P-015, passo 15.4) ---------- */

  const NONE = T.NO_ALERT;

  test('senza avviso, nei dati: resta solo con l\'ora, e non c\'è un «quante volte»', () => {
    assertEqual([T.leadOf(task('a', { lead: NONE })), T.leadOf(task('a', { lead: NONE, time: null }))], [NONE, null]);
    assertEqual([T.alertsOf(task('a', { lead: NONE, alerts: 3 })), T.alertsOf(task('a', { alerts: 3 }))], [1, 3]);
    const { value, errors } = T.validateInput({ ...INPUT, lead: NONE, alerts: 3 });
    assertEqual([value.lead, has(value, 'alerts'), Object.keys(errors)], [NONE, false, []]);
    assertEqual(T.createTask(value, 1).lead, NONE);
    assertEqual(T.validateInput({ ...INPUT, time: '', lead: NONE }).value.lead, null, 'senza ora');

    const clean = storage.sanitizeTask(task('a', { lead: NONE, alerts: 2 }));
    assertEqual([clean.lead, has(clean, 'alerts')], [NONE, false], 'nei dati salvati e nei backup');
    assertEqual(storage.sanitizeTask(task('a', { lead: NONE, date: null })).lead, null);
  });

  test('senza avviso: si sceglie dal foglio, si toglie, «Annulla» rimette tutto, e vale per le prossime volte', () => {
    const twice = task('a', { lead: 60, alerts: 2 });
    const none = T.updateTask([twice], 'a', { ...T.editableFields(twice), lead: NONE });
    assertEqual([none.changed, none.tasks[0].lead, has(none.tasks[0], 'alerts')], [true, NONE, false]);
    assertEqual(T.updateTask(none.tasks, 'a', T.editableFields(none.previous)).tasks[0], twice, '«Annulla»: un\'ora prima, due volte');
    const usual = T.updateTask(none.tasks, 'a', { ...T.editableFields(none.tasks[0]), lead: null }).tasks[0];
    assertEqual([usual.lead, T.alertsOf(usual)], [null, 1], 'di nuovo «Come sempre»');
    const fields = T.editableFields(task('a'));
    assert(!T.sameFields(fields, { ...fields, lead: NONE }), 'è una scelta');
    assert(T.sameFields({ ...fields, lead: NONE }, { ...fields, lead: NONE, alerts: 3 }), 'senza avviso, quante volte non conta');

    const weekly = task('s', { repeat: { every: 'week', days: [6] }, seriesId: 's', lead: NONE });
    assertEqual(T.nextOccurrence(weekly, NOW_MS).lead, NONE);
    const merged = S.merge('task', 'a', task('a'), task('a', { lead: NONE }), task('a', { title: 'Dentista' }));
    assertEqual([merged.lead, merged.title], [NONE, 'Dentista'], 'scelto qui, titolo cambiato altrove');
  });

  test('senza avviso: nell\'elenco per il server non c\'è, nemmeno alla fine; le altre sì', () => {
    const tasks = [task('a', { lead: NONE }), task('b'), task('c', { lead: NONE, alerts: 3 })];
    const ids = options => RM.buildReminders(tasks, { lead: 10, now: NOW, ...options }).map(item => item.id);
    assertEqual([ids(), ids({ end: true })], [['b'], ['b', 'b--fine']]);
    assertEqual(RM.alertPlan({ lead: NONE, alerts: 3, end: true }), []);
    assertEqual(ids({ focus: F.start(tasks[0], NOW_MS) }), ['focus-a', 'b'], 'la fine del focus è un\'altra cosa');
    assertEqual(RM.badgeDays(tasks, TODAY), { '2026-10-31': 3 }, 'il numero sull\'icona le conta tutte');
    assertEqual(Object.keys(MO.texts([tasks[0]], { now: NOW, time: '08:00' })), ['2026-10-31'], 'e il buongiorno la dice');
  });

  test('senza avviso, a parole: nel foglio, in una frase, e niente «Vuoi un avviso?»', () => {
    const item = task('a', { lead: NONE, createdAt: NOW_MS });
    [true, false].forEach(enabled => assertEqual(RM.alertsLabel(item, { enabled, lead: 10, end: true, now: NOW }), 'Nessuno', 'anche con i promemoria spenti'));
    assertEqual(RM.alertsHint(item, { lead: 10, end: true, now: NOW }), 'Per questa attività non ti avviso.');
    assertEqual([RM.isSilent(item), RM.isSilent(task('a')), RM.isSilent(task('a', { lead: NONE, time: null })), RM.hasOwnAlerts(item)], [true, false, false, true]);
    assertEqual(RM.alertText({ lead: NONE, alerts: null }), 'senza avviso');
    const offer = fields => RM.shouldOffer(task('a', fields), { reminders: { enabled: false }, now: NOW, canEnable: true });
    assertEqual([offer({}), offer({ lead: 60 }), offer({ lead: NONE })], [true, true, false]);
  });

  test('«Vuoi un avviso?» dice l\'anticipo dell\'attività', () => {
    assertEqual(RM.offerQuestion(task('a', { lead: 1440 }), 10), 'Vuoi un avviso un giorno prima?');
    assertEqual(RM.offerQuestion(task('a', { lead: 0 }), 10), 'Vuoi un avviso all\'ora esatta?');
    assertEqual(RM.offerQuestion(task('a', { date: '2026-10-30', time: '08:00', lead: 1440, createdAt: NOW_MS }), 10), 'Vuoi un avviso un\'ora prima?');
  });
})();
