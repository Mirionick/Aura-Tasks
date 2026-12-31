/*
 * Test di js/due-notice.js: gli avvisi di una scadenza (P-021, passo 21.1; specifica in docs/promemoria-e-siri.md).
 * Quando arrivano, come vanno al server, le righe dei fogli e la domanda. La riga che scrive il service worker è in sw.test.js;
 * il server vero, con questi elementi, in server/test/reminders-app.test.mjs.
 */
(function () {
  'use strict';

  const { test, assert, assertEqual } = window.AuraTest;
  const { utils, reminders: RM, morning: MO, remote: R, tasks: T, deadline: DL, dueNotice: DN } = Aura;

  // Venerdì 8 gennaio 2027, in ora locale
  const at = (day, hour, minute = 0) => new Date(2027, 0, day, hour, minute).getTime();
  const NOW = at(8, 10);
  const day = n => '2027-01-' + String(n).padStart(2, '0');
  const DAY_MS = 24 * 3600 * 1000;
  const task = (deadline, extra = {}) => ({
    id: 'bollo', title: 'Bollo auto', duration: 30, energy: 'medium', date: null, time: null, deadline, done: false, createdAt: at(1, 9), ...extra
  });
  const alerts = (item, options = {}) => DN.alertsOf(item, { time: '18:00', now: NOW, ...options });
  /** Gli avvisi in breve: [nome, 'giorno ora']. */
  const brief = list => list.map(item => [item.id.split('--')[1], utils.toISODate(new Date(item.fireAt)).slice(8) + ' ' + utils.formatTime(new Date(item.fireAt))]);

  test('Avviso della scadenza: il giorno prima all\'ora scelta, e l\'ultimo giorno alle 9', () => {
    const list = alerts(task(day(15)));
    assertEqual(brief(list), [['scade20270115', '14 18:00'], ['2scade20270115', '15 09:00']]);
    assertEqual(list[0], { id: 'bollo--scade20270115', at: at(15, 18), fireAt: at(14, 18), title: 'Bollo auto', time: '18:00' }, 'vale fino al giorno dopo');
    assertEqual(list[1], { id: 'bollo--2scade20270115', at: at(15, 23, 59), fireAt: at(15, 9), title: 'Bollo auto', time: '09:00' }, 'e questo fino a sera');
    assertEqual(brief(alerts(task(day(15)), { time: '07:30' })), [['scade20270115', '14 07:30'], ['2scade20270115', '15 09:00']]);
    // Il giorno in cui la si fa non conta: prima, dopo, o nessuno
    [day(4), day(11), day(20)].forEach(date => assertEqual(alerts(task(day(15), { date })), list, date));
    assertEqual(alerts(task(day(15), { date: day(12), time: '10:00' })), list, 'l\'ora di un altro giorno ha i suoi promemoria');
    // A cavallo del mese e dell'anno
    assertEqual(brief(DN.alertsOf(task('2027-03-01'), { time: '18:00', now: NOW })), [['scade20270301', '28 18:00'], ['2scade20270301', '01 09:00']]);
  });

  test('Avviso della scadenza: con un\'ora si dice anche quella, e l\'ultimo giorno ci pensano i suoi promemoria', () => {
    const list = alerts(task(day(11), { date: day(11), time: '12:00' }));
    assertEqual(list, [{ id: 'bollo--scade202701111200', at: at(11, 12), fireAt: at(10, 18), title: 'Bollo auto', time: '12:00' }], 'e non dopo l\'ora in cui scade');
    const { list: all } = RM.planReminders([task(day(11), { date: day(11), time: '12:00' })], { lead: 10, now: NOW, dues: DN.notices([task(day(11), { date: day(11), time: '12:00' })], { time: '18:00', now: NOW }) });
    assertEqual(all.map(item => item.id), ['bollo--scade202701111200', 'bollo'], 'il giorno prima, e dieci minuti prima');
    assertEqual(brief(alerts(task(day(11), { date: day(11), time: '00:10' }), { time: '23:59' })), [['scade202701110010', '10 23:59']]);
  });

  test('Avviso della scadenza: niente senza scadenza, fatta, con «Nessuno» tra gli avvisi, o spento', () => {
    assertEqual(alerts(task(null)), []);
    assertEqual(alerts(task(day(15), { repeat: { every: 'day' }, date: day(9) })), [], 'una che si ripete non ne ha');
    assertEqual(alerts(task(day(15), { done: true, completedAt: NOW })), []);
    assertEqual(alerts(task(day(15), { date: day(15), time: '10:00', lead: T.NO_ALERT })), []);
    assertEqual(alerts(task(day(15), { title: '\u0001 ' })), [], 'un titolo che il server non accetterebbe');
    assertEqual(alerts(null), []);
    assertEqual(alerts(task(day(15)), { time: null }), []);
    assertEqual([DN.timeOf({}), DN.timeOf({ due: '07:15' }), DN.timeOf({ due: false }), DN.timeOf({ due: '7' }), DN.timeOf(null)], ['18:00', '07:15', null, '18:00', null], 'acceso finché non lo si spegne');
  });

  test('Avviso della scadenza: quelli già passati non partono più, tranne nei primi minuti', () => {
    const due = task(day(9));
    assertEqual(brief(alerts(due, { now: at(8, 17, 59) })), [['scade20270109', '08 18:00'], ['2scade20270109', '09 09:00']]);
    assertEqual(brief(alerts(due, { now: at(8, 18, 1) })), [['scade20270109', '08 18:00'], ['2scade20270109', '09 09:00']], 'il server lo sta mandando');
    assertEqual(brief(alerts(due, { now: at(8, 18, 6) })), [['2scade20270109', '09 09:00']]);
    assertEqual(brief(alerts(due, { now: at(9, 9, 6) })), []);
    // «Entro domani» scritto la sera: il giorno prima non può più arrivare, e non arriva nemmeno subito
    assertEqual(brief(alerts(task(day(9), { createdAt: at(8, 18, 1) }), { now: at(8, 18, 2) })), [['2scade20270109', '09 09:00']]);
    assertEqual(brief(alerts(task(day(8), { createdAt: at(8, 7) }), { now: at(8, 7, 5) })), [['2scade20270108', '08 09:00']], 'entro oggi, scritto all\'alba');
    assertEqual(alerts(task(day(8), { createdAt: NOW })), [], 'e più tardi niente');
    assertEqual(alerts(task(day(4))), [], 'già scaduta');
  });

  test('Avviso della scadenza: con il buongiorno acceso l\'ultimo giorno lo dice lui', () => {
    const names = (item, options) => brief(alerts(item, { morning: '08:00', ...options })).map(([name]) => name);
    assertEqual(names(task(day(15))), ['scade20270115']);
    assertEqual(names(task(day(22))), ['scade20270122'], 'fino a quattordici giorni, quelli che prepara');
    assertEqual(names(task(day(23))), ['scade20270123', '2scade20270123']);
    assertEqual(names(task(day(8)), { now: at(8, 8, 30) }), [], 'già detto stamattina');
    assertEqual(names(task(day(8), { createdAt: at(8, 8, 20) }), { now: at(8, 8, 30) }), ['2scade20270108'], 'aggiunta dopo il buongiorno');
    const text = MO.texts([task(day(15))], { now: NOW, time: '08:00' })[day(15)];
    assertEqual(text, 'Oggi hai una cosa: Bollo auto (scade oggi).');
  });

  test('Avviso della scadenza: nell\'elenco per il server sta con gli altri, e il tocco ritrova l\'attività', () => {
    const list = [task(day(15)), task(day(12), { id: 'focus-x', title: 'Relazione' }), task(null, { id: 'dentista', title: 'Dentista', date: day(14), time: '18:10' })];
    const options = { time: '18:00', now: NOW };
    const { list: sent, cut } = RM.planReminders(list, { lead: 10, now: NOW, dues: DN.notices(list, options) });
    const id = RM.reminderId('focus-x');
    assertEqual(sent.map(item => item.id), [id + '--scade20270112', id + '--2scade20270112', 'bollo--scade20270115', 'dentista', 'bollo--2scade20270115'], 'in ordine di arrivo');
    assertEqual(cut, 0);
    sent.forEach(item => {
      assert(/^[A-Za-z0-9_-]{1,64}$/.test(item.id), item.id);
      assert(item.at >= item.fireAt && item.at - item.fireAt <= DAY_MS, 'il server lo accetta');
    });
    assertEqual(sent.map(item => RM.taskOfReminder(list, item.id).title), ['Relazione', 'Relazione', 'Bollo auto', 'Dentista', 'Bollo auto']);
    const long = task(day(15), { id: 'l'.repeat(64) });
    assert(DN.alertsOf(long, options).every(item => item.id.length <= 64 && RM.taskOfReminder([long], item.id) === long), 'anche con un id lungo');
    // Contano come gli avvisi delle attività: oltre i limiti restano fuori i più lontani
    const many = Array.from({ length: 120 }, (_, n) => task(utils.addDays(day(10), n), { id: 't' + n }));
    const plan = RM.planReminders(many, { lead: 10, now: NOW, dues: DN.notices(many, options) });
    assertEqual([plan.list.length, plan.cut], [199, 41]);
    assertEqual(RM.planReminders(many, { lead: 10, now: NOW }).list, [], 'senza, niente');
  });

  test('Avviso della scadenza: al cambio dell\'ora mai più di 24 ore', () => {
    ['2027-03-27', '2027-03-28', '2027-03-29', '2027-10-30', '2027-10-31', '2027-11-01'].forEach(last => {
      ['00:00', '02:30', '18:00', '23:59'].forEach(time => {
        DN.alertsOf(task(last), { time, now: NOW }).forEach(item => {
          assert(item.at >= item.fireAt && item.at - item.fireAt <= DAY_MS, last + ' ' + time);
          assertEqual(utils.formatTime(new Date(item.fireAt)) === item.time || time === '02:30', true, last + ' ' + time);
        });
      });
    });
  });

  test('Avviso della scadenza: la riga di «Promemoria e Siri» dice il prossimo', () => {
    const line = (tasks, options = {}) => DN.hint(tasks, { enabled: true, time: '18:00', morning: null, now: NOW, ...options });
    assertEqual(line([]), '');
    assertEqual(line([task(null)]), '');
    assertEqual(line([task(day(15))]), 'Il prossimo arriva giovedì alle 18:00: «Bollo auto».');
    assertEqual(line([task(day(15)), task(day(9), { id: 'b', title: ' Relazione ' })]), 'Il prossimo arriva oggi alle 18:00: «Relazione».');
    assertEqual(line([task(day(15)), task(day(15), { id: 'b' })]), 'Il prossimo arriva giovedì alle 18:00: «Bollo auto» e un\'altra.');
    assertEqual(line([1, 2, 3].map(n => task(day(20), { id: 'b' + n }))), 'Il prossimo arriva mar 19 gen alle 18:00: «Bollo auto» e altre 2.');
    assertEqual(line([task(day(15))], { enabled: false }), 'Arriva con i promemoria attivi.');
  });

  test('Avviso della scadenza: la riga nel foglio di un\'attività', () => {
    const line = (deadline, extra = {}, options = {}) => DN.taskHint({ ...task(deadline, extra), title: undefined }, { enabled: true, time: '18:00', morning: null, now: NOW, ...options });
    assertEqual(line(day(15)), 'Ti avviso giovedì alle 18:00 e il giorno dopo alle 09:00.');
    assertEqual(line(day(9), { createdAt: at(8, 20) }, { now: at(8, 20) }), 'Ti avviso domani alle 09:00.');
    assertEqual(line(day(11), { date: day(11), time: '12:00' }), 'Ti avviso domenica alle 18:00.');
    assertEqual(line(day(15), {}, { morning: '08:00' }), 'Ti avviso giovedì alle 18:00.');
    assertEqual([line(''), line(day(8)), line(day(15), {}, { enabled: false }), line(day(15), {}, { time: null }), line(day(15), { done: true })], ['', '', '', '', '']);
  });

  test('Avviso della scadenza: la domanda, con i promemoria spenti', () => {
    const off = { enabled: false, lead: 10 };
    const ask = (item, reminders = off, canEnable = true, now = NOW) => DN.shouldOffer(item, { reminders, now, canEnable });
    assertEqual([ask(task(day(15))), ask(task(null)), ask(task(day(15)), { enabled: true }), ask(task(day(15)), off, false), ask(task(day(15)), null)], [true, false, false, false, false]);
    assertEqual([ask(task(day(15)), { ...off, asked: day(8) }), ask(task(day(15)), { ...off, asked: day(7) }), ask(task(day(15)), { ...off, stopped: true })], [false, true, false], 'una volta al giorno, e mai dopo «Disattiva»');
    assertEqual(ask(task(day(15)), { ...off, due: false }), false, 'spento apposta');
    assertEqual(DN.offerQuestion(task(day(15)), { reminders: off, now: NOW }), 'Vuoi un avviso il giorno prima che scada?');
    assertEqual(DN.offerQuestion(task(day(9), { createdAt: at(8, 20) }), { reminders: off, now: at(8, 20) }), 'Vuoi un avviso l\'ultimo giorno, alle 9?');
  });

  test('Avviso della scadenza: la scelta resta tra le impostazioni salvate', () => {
    const code = R.makeDeviceCode(new Uint8Array(24).fill(7));
    const read = reminders => R.normalizeSettings({ code, reminders }).reminders;
    assertEqual(read({ enabled: true, lead: 10 }), { enabled: true, lead: 10 }, 'chi non ha toccato niente resta com\'era');
    assertEqual(read({ enabled: true, lead: 10, due: '07:30' }), { enabled: true, lead: 10, due: '07:30' });
    assertEqual(read({ enabled: true, lead: 10, due: false }), { enabled: true, lead: 10, due: false });
    ['7:30', '24:00', '', null, true, 730].forEach(due => assertEqual(read({ enabled: true, lead: 10, due }), { enabled: true, lead: 10 }, String(due)));
  });

  test('Avviso della scadenza: il numero sull\'icona conta l\'ultimo giorno di una senza data', () => {
    const list = [
      task(day(15)), task(day(15), { id: 'b', date: day(12) }), task(null, { id: 'c', date: day(15) }), task(null, { id: 'd' }),
      task(day(4), { id: 'e' }), task(day(12), { id: 'f', done: true })
    ];
    assertEqual(RM.badgeDays(list, day(8)), { '2027-01-12': 1, '2027-01-15': 2 });
    assertEqual([DL.lastDay(list[0]), DL.lastDay(list[1]), DL.lastDay(list[3])], [day(15), day(12), null]);
  });
})();
