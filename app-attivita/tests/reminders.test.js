/*
 * Test dei promemoria (js/reminders.js) e delle funzioni pure del collegamento al server (js/remote.js).
 * Adesso fisso: giovedì 29/10/2026 alle 9:00, così i risultati non dipendono dal giorno in cui girano.
 */
(function () {
  'use strict';

  const { test, assert, assertEqual } = window.AuraTest;
  const { reminders: RM, remote: R } = window.Aura;

  const NOW = new Date(2026, 9, 29, 9, 0);
  const moment = (y, m, d, h, min) => new Date(y, m - 1, d, h, min).getTime();

  function task(id, fields) {
    return Object.assign({
      id, title: 'Attività ' + id, duration: 30, energy: 'medium', date: null, time: null,
      done: false, createdAt: 1, completedAt: null, pointsAwarded: null
    }, fields);
  }

  /* ---------- Promemoria ---------- */

  test('promemoria: solo attività da fare, con giorno e ora, ancora da venire', () => {
    const list = RM.buildReminders([
      task('ok', { date: '2026-10-29', time: '10:00' }),
      task('senza-ora', { date: '2026-10-29' }),
      task('senza-giorno', { time: '10:00' }),
      task('fatta', { date: '2026-10-29', time: '11:00', done: true }),
      task('passata', { date: '2026-10-29', time: '08:30' }),
      task('adesso', { date: '2026-10-29', time: '09:00' }),
      task('domani', { date: '2026-10-30', time: '08:00' })
    ], { lead: 10, now: NOW });
    assertEqual(list.map(r => r.id), ['ok', 'domani']);
  });

  test('promemoria: istante in ora locale, avviso = ora dell\'attività meno l\'anticipo', () => {
    const list = RM.buildReminders([task('a', { title: 'Dentista', date: '2026-10-30', time: '10:00' })], { lead: 10, now: NOW });
    assertEqual(list, [{ id: 'a', at: moment(2026, 10, 30, 10, 0), fireAt: moment(2026, 10, 30, 9, 50), title: 'Dentista', time: '10:00' }]);
  });

  test('promemoria: dentro l\'anticipo l\'avviso è già passato, e il server avvisa subito', () => {
    const [reminder] = RM.buildReminders([task('a', { date: '2026-10-29', time: '09:05' })], { lead: 10, now: NOW });
    assertEqual(reminder.fireAt, moment(2026, 10, 29, 8, 55));
    assert(reminder.fireAt < NOW.getTime() && reminder.at > NOW.getTime(), 'avviso passato, attività futura');
  });

  test('promemoria: anticipo 0, 60 e non valido (vale 10 minuti)', () => {
    const tasks = [task('a', { date: '2026-10-29', time: '12:00' })];
    assertEqual(RM.buildReminders(tasks, { lead: 0, now: NOW })[0].fireAt, moment(2026, 10, 29, 12, 0));
    assertEqual(RM.buildReminders(tasks, { lead: 60, now: NOW })[0].fireAt, moment(2026, 10, 29, 11, 0));
    assertEqual(RM.buildReminders(tasks, { lead: 7, now: NOW })[0].fireAt, moment(2026, 10, 29, 11, 50));
    assertEqual(RM.buildReminders(tasks, { lead: undefined, now: NOW.getTime() })[0].fireAt, moment(2026, 10, 29, 11, 50), 'adesso anche in millisecondi');
  });

  test('promemoria: in ordine di avviso, al massimo 100 (i più vicini)', () => {
    const tasks = [];
    for (let i = 0; i < 120; i++) tasks.push(task('t' + String(i).padStart(3, '0'), { date: '2026-11-0' + (1 + i % 9), time: '10:00' }));
    const list = RM.buildReminders(tasks, { lead: 10, now: NOW });
    assertEqual(list.length, RM.MAX_REMINDERS);
    assert(list.every((r, i) => i === 0 || list[i - 1].fireAt <= r.fireAt), 'ordinati');
    assertEqual(list[0].at, moment(2026, 11, 1, 10, 0));
    assertEqual(list[99].at, moment(2026, 11, 8, 10, 0), 'restano fuori gli ultimi giorni');
  });

  test('promemoria: giorno del cambio dell\'ora (25/10/2026), le 10 restano le 10', () => {
    const [reminder] = RM.buildReminders([task('a', { date: '2026-10-25', time: '10:00' })], { lead: 0, now: new Date(2026, 9, 24, 20, 0) });
    const local = new Date(reminder.at);
    assertEqual([local.getDate(), local.getHours(), local.getMinutes()], [25, 10, 0]);
    assertEqual(RM.taskMoment({ date: '2026-10-25', time: '23:30' }), moment(2026, 10, 25, 23, 30));
    assertEqual(RM.taskMoment({ date: '2026-10-25', time: null }), null);
    assertEqual(RM.taskMoment({ date: '2026-02-30', time: '10:00' }), null, 'data impossibile');
  });

  test('promemoria: titolo accorciato a 120 caratteri', () => {
    const [reminder] = RM.buildReminders([task('a', { title: 'x'.repeat(200), date: '2026-10-30', time: '10:00' })], { lead: 10, now: NOW });
    assertEqual(reminder.title.length, 120);
  });

  test('promemoria: l\'impronta dell\'elenco non cambia col tempo, cambia con anticipo o titolo', () => {
    const tasks = [task('a', { date: '2026-10-30', time: '10:00' })];
    const key = RM.listKey(RM.buildReminders(tasks, { lead: 10, now: NOW }));
    assertEqual(RM.listKey(RM.buildReminders(tasks, { lead: 10, now: new Date(2026, 9, 29, 9, 30) })), key, 'mezz\'ora dopo è uguale');
    assert(RM.listKey(RM.buildReminders(tasks, { lead: 15, now: NOW })) !== key, 'anticipo diverso');
    assert(RM.listKey(RM.buildReminders([{ ...tasks[0], title: 'Altro' }], { lead: 10, now: NOW })) !== key, 'titolo diverso');
    assert(RM.listKey([]).indexOf('0:') === 0, 'elenco vuoto');
  });

  /* ---------- Fine del focus (tre modalità, fase 2b) ---------- */

  const { focus: F } = window.Aura;
  const NOW_MS = NOW.getTime();
  // Focus di 25 minuti su «Relazione», iniziato alle 9:00 (adesso)
  const relazione = task('t1', { title: 'Relazione', duration: 25 });
  const running = F.start(relazione, NOW_MS);
  const END = moment(2026, 10, 29, 9, 25);

  test('fine del focus: un avviso all\'ora di fine, con «Tempo finito:» e l\'id «focus-<id>»', () => {
    assertEqual(RM.focusReminder(running, [relazione], NOW), { id: 'focus-t1', at: END, fireAt: END, title: 'Tempo finito: Relazione', time: '09:25' });
    assertEqual(RM.focusReminder(running, [relazione], NOW_MS + 60000).at, END, 'adesso anche in millisecondi, e la fine non cambia col tempo');
    // Iniziato alle 9:00:40: la fine ha i secondi, l'ora scritta resta quella del minuto
    const late = F.start(relazione, NOW_MS + 40000);
    assertEqual(RM.focusReminder(late, [relazione], NOW).time, '09:25');
    assertEqual(RM.focusReminder(late, [relazione], NOW).at, END + 40000);
  });

  test('fine del focus: in pausa niente; con «Riprendi» e «+5 min» la fine nuova', () => {
    const paused = F.pause(running, NOW_MS + 10 * 60000); // pausa alle 9:10
    assertEqual(RM.focusReminder(paused, [relazione], NOW_MS + 12 * 60000), null);
    const resumed = F.resume(paused, NOW_MS + 13 * 60000); // tre minuti di pausa
    assertEqual(RM.focusReminder(resumed, [relazione], NOW_MS + 13 * 60000).at, END + 3 * 60000);
    assertEqual(RM.focusReminder(resumed, [relazione], NOW_MS + 13 * 60000).time, '09:28');
    const extended = F.extend(running, NOW_MS + 20 * 60000);
    assertEqual(RM.focusReminder(extended, [relazione], NOW_MS + 20 * 60000).at, END + 5 * 60000);
    // «+5 min» a tempo finito: i minuti partono da adesso
    const again = F.extend(running, END + 2 * 60000);
    assertEqual(RM.focusReminder(again, [relazione], END + 2 * 60000).at, END + 7 * 60000);
  });

  test('fine della pausa (P-013, passo 13.4): con una durata scelta l\'avviso è «Pausa finita:», con lo stesso id', () => {
    const paused = F.pause(running, NOW_MS + 10 * 60000); // pausa alle 9:10
    const rest = F.startBreak(paused, NOW_MS + 11 * 60000, 5); // cinque minuti dalle 9:11
    const OVER = NOW_MS + 16 * 60000;
    assertEqual(RM.focusReminder(rest, [relazione], NOW_MS + 11 * 60000), { id: 'focus-t1', at: OVER, fireAt: OVER, title: 'Pausa finita: Relazione', time: '09:16' });
    assertEqual(RM.focusReminder(F.extendBreak(rest, NOW_MS + 12 * 60000), [relazione], NOW_MS + 12 * 60000).time, '09:21', '«+5 min»');
    assertEqual(RM.focusReminder(rest, [relazione], OVER), null, 'a pausa finita niente: il tempo è fermo');
    assertEqual(RM.focusReminder(rest, [{ ...relazione, done: true }], NOW_MS + 12 * 60000), null);
    const resumed = RM.focusReminder(F.resume(rest, NOW_MS + 14 * 60000), [relazione], NOW_MS + 14 * 60000);
    assertEqual([resumed.title, resumed.time], ['Tempo finito: Relazione', '09:29'], '«Riprendi» prima della fine: torna quello del focus');
    const big = task('t1', { title: 'P'.repeat(120) });
    assertEqual(RM.focusReminder(rest, [big], NOW_MS + 12 * 60000).title.length, 120);
  });

  test('fine del focus: niente a tempo finito, senza focus, per un\'attività completata o che non c\'è più', () => {
    assertEqual(RM.focusReminder(running, [relazione], END), null, 'alla fine esatta');
    assertEqual(RM.focusReminder(running, [relazione], END + 1000), null, 'dopo la fine');
    assertEqual(RM.focusReminder(null, [relazione], NOW), null);
    assertEqual(RM.focusReminder(running, [{ ...relazione, done: true }], NOW), null);
    assertEqual(RM.focusReminder(running, [task('altra')], NOW), null);
  });

  test('fine del focus: un id che il server non accetta resta fuori (rifiuterebbe tutto l\'elenco)', () => {
    const uuid = task('0f8fad5b-d9cb-469f-a165-70867728950e', { title: 'Con un id vero' });
    assertEqual(RM.focusReminder(F.start(uuid, NOW_MS), [uuid], NOW).id, 'focus-0f8fad5b-d9cb-469f-a165-70867728950e');
    const long = task('a'.repeat(59));
    assertEqual(RM.focusReminder(F.start(long, NOW_MS), [long], NOW), null, '«focus-» + 59 caratteri = 65');
    const odd = task('id con spazi');
    assertEqual(RM.focusReminder(F.start(odd, NOW_MS), [odd], NOW), null);
  });

  test('fine del focus: titolo accorciato a 120 caratteri, «Tempo finito:» compreso', () => {
    const big = task('a', { title: 'x'.repeat(200) });
    const reminder = RM.focusReminder(F.start(big, NOW_MS), [big], NOW);
    assertEqual(reminder.title.length, 120);
    assert(reminder.title.indexOf('Tempo finito: x') === 0, reminder.title.slice(0, 20));
  });

  test('fine del focus: nell\'elenco, in ordine di avviso, anche oltre i 100 promemoria', () => {
    const tasks = [
      relazione,
      task('presto', { date: '2026-10-29', time: '09:20' }), // avviso alle 9:10, prima della fine
      task('tardi', { date: '2026-10-29', time: '10:00' })   // avviso alle 9:50, dopo
    ];
    const list = RM.buildReminders(tasks, { lead: 10, now: NOW, focus: running });
    assertEqual(list.map(r => r.id), ['presto', 'focus-t1', 'tardi']);
    assertEqual(RM.buildReminders(tasks, { lead: 10, now: NOW }).map(r => r.id), ['presto', 'tardi'], 'senza focus come prima');
    const many = [relazione];
    for (let i = 0; i < 120; i++) many.push(task('t' + String(i).padStart(3, '0'), { date: '2026-10-29', time: '09:3' + (i % 10) }));
    const full = RM.buildReminders(many, { lead: 10, now: NOW, focus: running });
    assertEqual(full.length, RM.MAX_REMINDERS + 1, '100 promemoria e la fine del focus: il server ne accetta 200');
    assert(full.some(r => r.id === 'focus-t1'), 'la fine del focus c\'è');
  });

  test('fine del focus: l\'impronta cambia con la pausa, «Riprendi» e «+5 min», non col tempo', () => {
    const tasks = [relazione];
    const key = RM.listKey(RM.buildReminders(tasks, { lead: 10, now: NOW, focus: running }));
    assertEqual(RM.listKey(RM.buildReminders(tasks, { lead: 10, now: NOW_MS + 5 * 60000, focus: running })), key, 'cinque minuti dopo è uguale');
    const paused = F.pause(running, NOW_MS + 5 * 60000);
    const pausedKey = RM.listKey(RM.buildReminders(tasks, { lead: 10, now: NOW_MS + 5 * 60000, focus: paused }));
    assert(pausedKey !== key, 'in pausa cambia');
    assertEqual(pausedKey, RM.listKey([]), 'in pausa l\'elenco è vuoto');
    const resumed = F.resume(paused, NOW_MS + 6 * 60000);
    assert(RM.listKey(RM.buildReminders(tasks, { lead: 10, now: NOW_MS + 6 * 60000, focus: resumed })) !== key, 'ripreso: un minuto dopo');
  });

  const SERVER_ID = /^[A-Za-z0-9_-]{1,64}$/; // ITEM_ID di server/src/index.js

  test('promemoria: un id che non si può mandare così com\'è diventa la sua impronta, sempre la stessa', () => {
    // Gli id che fa Aura (crypto.randomUUID, oppure tempo e caso in base 36) restano com'erano
    ['t1', '0f8fad5b-d9cb-469f-a165-70867728950e', 'mbx3k9q2-4f7a', 'a'.repeat(64)].forEach(id => assertEqual(RM.reminderId(id), id));
    // Da un backup scritto a mano: «focus-» è della fine del focus, «x-» delle impronte, gli altri il server li rifiuta
    ['focus-a1', 'x-abc', 'id con spazi', 'a'.repeat(65), 'perché', ''].forEach(id => {
      const hashed = RM.reminderId(id);
      assert(/^x-[0-9a-f]{16}$/.test(hashed), JSON.stringify(id) + ' → ' + hashed);
      assert(SERVER_ID.test(hashed), 'il server la accetta: ' + hashed);
      assertEqual(RM.reminderId(id), hashed, 'sempre la stessa per ' + JSON.stringify(id));
    });
    assert(RM.reminderId('focus-a1') !== RM.reminderId('focus-a2'), 'id diversi, impronte diverse');
    // La stessa impronta delle versioni di prima (ora la fa Aura.utils.fingerprint): i promemoria già sul server restano quelli
    assertEqual([RM.reminderId('id con spazi'), window.Aura.utils.fingerprint('id con spazi')], ['x-dc939e8336ca38f1', 'dc939e8336ca38f1']);
    // Un id che sembra già un'impronta non resta com'è: non può essere uguale all'impronta di un altro
    const look = RM.reminderId('focus-a1');
    assert(RM.reminderId(look) !== look);
    // Nell'elenco: tutte accettate dal server, nessun doppione, e con lo stesso giorno e la stessa ora di prima
    const tasks = [task('ok', { date: '2026-10-29', time: '10:00' }), task('id con spazi', { date: '2026-10-29', time: '10:30' })];
    const list = RM.buildReminders(tasks, { lead: 10, now: NOW });
    assertEqual(list.map(r => r.id), ['ok', RM.reminderId('id con spazi')]);
    assertEqual(list[1].at, moment(2026, 10, 29, 10, 30));
    assertEqual(list[1].title, 'Attività id con spazi');
  });

  test('fine del focus: «focus-» solo per la fine, anche con un\'attività importata «focus-t1»', () => {
    // Con un id gemello passato com'è, i due elementi avrebbero lo stesso id: il server tiene il primo e perde l'altro,
    // e la notifica dell'attività prenderebbe il tag e il testo della fine del focus
    const imported = task('focus-t1', { title: 'Importata', date: '2026-10-29', time: '10:00' });
    const list = RM.buildReminders([relazione, imported], { lead: 10, now: NOW, focus: running });
    const focusItems = list.filter(r => r.id.indexOf(RM.FOCUS_PREFIX) === 0);
    assertEqual(focusItems.map(r => r.id), ['focus-t1']);
    assert(focusItems[0].title.indexOf('Tempo finito: ') === 0, focusItems[0].title);
    assert(list.some(r => r.id === RM.reminderId('focus-t1') && r.title === 'Importata'), 'l\'importata c\'è, con la sua impronta');
    assertEqual(new Set(list.map(r => r.id)).size, list.length, 'nessun id doppio');
    assert(list.every(r => SERVER_ID.test(r.id)), 'tutti accettati dal server');
  });

  test('promemoria: il tocco sulla notifica ritrova l\'attività dall\'id del promemoria, prima per impronta', () => {
    // Da un backup: un'attività che ha per id l'impronta di «id con spazi». Il suo promemoria ha un'impronta diversa.
    const twin = task(RM.reminderId('id con spazi'));
    const tasks = [task('t1'), twin, task('id con spazi'), task('x-abc')];
    const found = id => {
      const item = RM.taskOfReminder(tasks, id);
      return item ? item.id : null;
    };
    assertEqual(found('t1'), 't1');
    assertEqual(found(RM.reminderId('id con spazi')), 'id con spazi', 'la notifica di «id con spazi» apre quella, non la gemella');
    assertEqual(found(RM.reminderId(twin.id)), twin.id);
    assertEqual(found(RM.reminderId('x-abc')), 'x-abc');
    // Una notifica arrivata prima della fase 2b, con l'id dell'attività com'era
    assertEqual(found('x-abc'), 'x-abc');
    assertEqual(found('nessuna'), null);
    assertEqual(found(''), null);
    assertEqual(found(null), null);
  });

  test('promemoria: etichette dell\'anticipo', () => {
    assertEqual([0, 5, 10, 60].map(RM.leadLabel), ['all\'ora esatta', '5 minuti prima', '10 minuti prima', 'un\'ora prima']);
  });

  /* ---------- Quante volte avvisare e avviso alla fine (P-002, passo 4) ---------- */

  const { tasks: T, storage, utils } = window.Aura;
  const plan = options => RM.alertPlan(options).map(item => [item.name, item.minutes, item.end]);
  const DAY_MS = 24 * 60 * 60000;
  const byTime = (a, b) => a.fireAt - b.fireAt || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

  test('avvisi: dall\'anticipo all\'inizio, a distanze uguali arrotondate al minuto, l\'ultimo all\'inizio', () => {
    assertEqual(plan({ alerts: 1, lead: 10 }), [['', -10, false]], 'una volta: come prima');
    assertEqual(plan({ alerts: 2, lead: 10 }), [['', -10, false], ['2', 0, false]]);
    assertEqual(plan({ alerts: 3, lead: 10 }), [['', -10, false], ['2', -5, false], ['3', 0, false]]);
    assertEqual(RM.alertPlan({ alerts: 3, lead: 5 }).map(item => item.minutes), [-5, -3, 0], '2,5 minuti diventano 3');
    assertEqual(RM.alertPlan({ alerts: 3, lead: 15 }).map(item => item.minutes), [-15, -8, 0]);
    assertEqual(RM.alertPlan({ alerts: 3, lead: 30 }).map(item => item.minutes), [-30, -15, 0]);
    assertEqual(RM.alertPlan({ alerts: 3, lead: 60 }).map(item => item.minutes), [-60, -30, 0]);
    assert(RM.alertPlan({ alerts: 2, lead: 60 }).every(item => !Object.is(item.minutes, -0)), 'mai -0');
  });

  test('avvisi: con «All\'ora» quelli in più vengono dopo l\'inizio, ogni 5 minuti, dentro la durata', () => {
    assertEqual(plan({ alerts: 3, lead: 0, duration: 30 }), [['', 0, false], ['dopo5', 5, false], ['dopo10', 10, false]]);
    assertEqual(plan({ alerts: 2, lead: 0, duration: 30 }), [['', 0, false], ['dopo5', 5, false]]);
    assertEqual(plan({ alerts: 3, lead: 0, duration: 7 }), [['', 0, false], ['dopo5', 5, false]], 'dopo la fine prevista no');
    assertEqual(plan({ alerts: 3, lead: 0, duration: 5 }), [['', 0, false], ['dopo5', 5, false]], 'proprio alla fine sì');
    assertEqual(plan({ alerts: 3, lead: 0, duration: 1 }), [['', 0, false]]);
  });

  test('avviso alla fine: alla fine della durata; un avviso in più nello stesso minuto gli lascia il posto', () => {
    assertEqual(plan({ alerts: 1, lead: 10, duration: 45, end: true }), [['', -10, false], ['fine', 45, true]]);
    assertEqual(plan({ alerts: 3, lead: 0, duration: 10, end: true }), [['', 0, false], ['dopo5', 5, false], ['fine', 10, true]]);
    assertEqual(plan({ alerts: 3, lead: 0, duration: 5, end: true }), [['', 0, false], ['fine', 5, true]]);
    assertEqual(plan({ alerts: 2, lead: 0, duration: 1, end: true }), [['', 0, false], ['fine', 1, true]]);
  });

  test('avvisi: mai due nello stesso minuto, sempre in ordine, con ogni anticipo, numero, durata e fine', () => {
    let checked = 0;
    RM.LEADS.forEach(lead => [1, 2, 3].forEach(alerts => [1, 2, 4, 5, 6, 9, 10, 11, 30, 600].forEach(duration => [false, true].forEach(end => {
      const minutes = RM.alertPlan({ alerts, lead, duration, end }).map(item => item.minutes);
      const label = JSON.stringify({ lead, alerts, duration, end });
      assertEqual(new Set(minutes).size, minutes.length, 'doppione: ' + label);
      assert(minutes.every((m, i) => i === 0 || minutes[i - 1] < m), 'ordine: ' + label);
      assert(minutes.every(m => m <= duration), 'mai dopo la fine: ' + label);
      if (lead > 0) assertEqual(minutes[0], -lead, 'il primo all\'anticipo: ' + label);
      if (lead > 0 && alerts > 1) assert(minutes.includes(0), 'l\'ultimo all\'inizio: ' + label);
      checked++;
    }))));
    assertEqual(checked, 360);
  });

  test('avvisi: valori non validi tornano a 1 volta, 10 minuti e 30 minuti di durata', () => {
    assertEqual(plan({ alerts: 4, lead: 10 }), [['', -10, false]]);
    assertEqual(plan({ alerts: '3', lead: 10 }), [['', -10, false]], 'una stringa non vale');
    assertEqual(plan({ alerts: 2, lead: 2000 }), [['', -10, false], ['2', 0, false]]);
    assertEqual(plan({ alerts: 1, lead: 10, duration: 0, end: true }), [['', -10, false], ['fine', 30, true]]);
    assertEqual(plan({}), [['', -10, false]]);
  });

  test('avvisi a parole, per la riga sotto «Quante volte avvisarti»', () => {
    const say = options => RM.planLabel(RM.alertPlan(options));
    assertEqual(say({ alerts: 1, lead: 10 }), '10 minuti prima');
    assertEqual(say({ alerts: 2, lead: 10 }), '10 minuti prima e all\'ora');
    assertEqual(say({ alerts: 3, lead: 10 }), '10 minuti prima, 5 minuti prima e all\'ora');
    assertEqual(say({ alerts: 3, lead: 60 }), 'un\'ora prima, 30 minuti prima e all\'ora');
    assertEqual(say({ alerts: 3, lead: 0 }), 'all\'ora, 5 minuti dopo e 10 minuti dopo');
    assertEqual(say({ alerts: 1, lead: 0, end: true }), 'all\'ora e alla fine');
    assertEqual(say({ alerts: 2, lead: 15, end: true }), '15 minuti prima, all\'ora e alla fine');
    assertEqual(RM.noticesLabel({ lead: 10 }), '10 minuti prima');
    assertEqual(RM.noticesLabel({ lead: 0, end: true }), 'all\'ora esatta e alla fine');
  });

  test('id degli avvisi: id del promemoria, «--» e il nome; sempre accettati dal server, mai uguali', () => {
    assertEqual(RM.noticeId('t1', ''), 't1');
    assertEqual(['2', '3', 'dopo5', 'dopo10', 'fine'].map(name => RM.noticeId('t1', name)), ['t1--2', 't1--3', 't1--dopo5', 't1--dopo10', 't1--fine']);
    const uuid = '0f8fad5b-d9cb-469f-a165-70867728950e';
    assertEqual(RM.noticeId(uuid, 'dopo10'), uuid + '--dopo10', 'gli id di Aura ci stanno');
    // Un id con «--» (solo da un backup scritto a mano) diventa la sua impronta: «--» separa sempre il nome dell'avviso
    assert(/^x-[0-9a-f]{16}$/.test(RM.reminderId('a--b')), RM.reminderId('a--b'));
    assertEqual(RM.reminderId('a-b'), 'a-b', 'un trattino solo resta');
    // Troppo lungo con il nome: al posto dell'id del promemoria, la sua impronta
    const long = 'a'.repeat(60);
    assertEqual(RM.noticeId(long, ''), long);
    assert(/^x-[0-9a-f]{16}--fine$/.test(RM.noticeId(long, 'fine')), RM.noticeId(long, 'fine'));
    assertEqual(RM.noticeId('a'.repeat(61), '2'), 'a'.repeat(61) + '--2', '64 caratteri: ancora così');
    const ids = [];
    ['t1', 'a--b', 'focus-a1', 'x-abc', 'id con spazi', long, 'a'.repeat(64), uuid].forEach(id => {
      ['', '2', '3', 'dopo5', 'dopo10', 'fine'].forEach(name => ids.push(RM.noticeId(id, name)));
    });
    assert(ids.every(id => SERVER_ID.test(id)), 'tutti accettati dal server');
    assertEqual(new Set(ids).size, ids.length, 'nessun doppione');
  });

  test('id degli avvisi: il tocco sulla notifica apre sempre l\'attività dell\'avviso', () => {
    const long = 'a'.repeat(60);
    const tasks = [task('t1'), task('a'), task('a--2'), task('id con spazi'), task(long), task('t1--zz')];
    const found = id => {
      const item = RM.taskOfReminder(tasks, id);
      return item ? item.id : null;
    };
    ['2', '3', 'dopo5', 'dopo10', 'fine'].forEach(name => assertEqual(found(RM.noticeId('t1', name)), 't1', name));
    assertEqual(found('a--2'), 'a', 'il secondo avviso di «a», non l\'attività importata «a--2»');
    assertEqual(found(RM.reminderId('a--2')), 'a--2');
    assertEqual(found(RM.noticeId('a--2', 'fine')), 'a--2');
    assertEqual(found(RM.noticeId('id con spazi', '3')), 'id con spazi');
    assertEqual(found(RM.noticeId(long, 'fine')), long, 'con l\'impronta al posto dell\'id lungo');
    assertEqual(found('t1--zz'), 't1--zz', 'un nome che non è di un avviso: l\'id com\'è');
    assertEqual(found('nessuna--2'), null);
  });

  test('elenco: ogni avviso con il suo id, il suo `at` e il suo `fireAt`, in ordine', () => {
    const list = RM.buildReminders([task('a', { title: 'Dentista', date: '2026-10-30', time: '10:00', alerts: 3 })], { lead: 10, now: NOW });
    const at = moment(2026, 10, 30, 10, 0);
    assertEqual(list, [
      { id: 'a', at, fireAt: moment(2026, 10, 30, 9, 50), title: 'Dentista', time: '10:00' },
      { id: 'a--2', at, fireAt: moment(2026, 10, 30, 9, 55), title: 'Dentista', time: '10:00' },
      { id: 'a--3', at, fireAt: at, title: 'Dentista', time: '10:00' }
    ]);
    const two = RM.buildReminders([task('a', { date: '2026-10-30', time: '10:00', alerts: 2 })], { lead: 30, now: NOW });
    assertEqual(two.map(r => [r.id, r.fireAt]), [['a', moment(2026, 10, 30, 9, 30)], ['a--2', at]]);
  });

  test('elenco: con «All\'ora» gli avvisi dopo l\'inizio hanno `at` = `fireAt` e l\'ora dell\'attività', () => {
    const list = RM.buildReminders([task('a', { date: '2026-10-30', time: '10:00', alerts: 3 })], { lead: 0, now: NOW });
    assertEqual(list.map(r => [r.id, r.at, r.fireAt, r.time]), [
      ['a', moment(2026, 10, 30, 10, 0), moment(2026, 10, 30, 10, 0), '10:00'],
      ['a--dopo5', moment(2026, 10, 30, 10, 5), moment(2026, 10, 30, 10, 5), '10:00'],
      ['a--dopo10', moment(2026, 10, 30, 10, 10), moment(2026, 10, 30, 10, 10), '10:00']
    ]);
    // Alle 10:03 l'inizio è passato: restano i due dopo
    const later = RM.buildReminders([task('a', { date: '2026-10-29', time: '09:00', alerts: 3 })], { lead: 0, now: NOW_MS + 3 * 60000 });
    assertEqual(later.map(r => r.id), ['a--dopo5', 'a--dopo10']);
  });

  test('avviso alla fine (condizione 1): `at` alla fine, l\'ora della fine dall\'istante, «Tempo finito» nel titolo', () => {
    const list = RM.buildReminders([task('a', { title: 'Riunione', date: '2026-10-29', time: '09:00', duration: 45 })], { lead: 10, now: NOW_MS - 60 * 60000, end: true });
    const end = moment(2026, 10, 29, 9, 45);
    assertEqual(list[1], { id: 'a--fine', at: end, fireAt: end, title: 'Tempo finito: Riunione', time: '09:45' });
    // Oltre la mezzanotte: il giorno dopo, con la sua ora
    const [, night] = RM.buildReminders([task('n', { date: '2026-10-29', time: '23:30', duration: 60 })], { lead: 10, now: NOW, end: true });
    assertEqual([night.at, night.time], [moment(2026, 10, 30, 0, 30), '00:30']);
    // Nel giorno del cambio dell'ora la fine è la durata vera, e l'ora scritta è quella dell'istante
    const [, change] = RM.buildReminders([task('c', { date: '2026-10-25', time: '01:30', duration: 120 })], { lead: 10, now: new Date(2026, 9, 24, 20, 0), end: true });
    assertEqual(change.at - RM.taskMoment({ date: '2026-10-25', time: '01:30' }), 120 * 60000);
    assertEqual(change.time, utils.formatTime(new Date(change.at)));
    // Titolo accorciato a 120 caratteri, «Tempo finito:» compreso; spento: niente
    const [, big] = RM.buildReminders([task('b', { title: 'x'.repeat(200), date: '2026-10-30', time: '10:00' })], { lead: 10, now: NOW, end: true });
    assertEqual([big.title.length, big.title.indexOf('Tempo finito: x')], [120, 0]);
    assertEqual(RM.buildReminders([task('a', { date: '2026-10-30', time: '10:00' })], { lead: 10, now: NOW }).length, 1);
  });

  test('avviso alla fine: c\'è anche a attività cominciata, finché la fine non passa', () => {
    // Attività delle 8:30 di 45 minuti: alle 9:00 resta solo la fine, alle 9:15
    const list = RM.buildReminders([task('a', { date: '2026-10-29', time: '08:30', duration: 45, alerts: 3 })], { lead: 10, now: NOW, end: true });
    assertEqual(list.map(r => [r.id, r.fireAt]), [['a--fine', moment(2026, 10, 29, 9, 15)]]);
    assertEqual(RM.buildReminders([task('a', { date: '2026-10-29', time: '08:30', duration: 30 })], { lead: 10, now: NOW, end: true }), [], 'finita alle 9:00');
  });

  test('avvisi già passati (attività a ridosso dell\'ora): resta solo l\'ultimo, niente raffica', () => {
    const tasks = [task('a', { date: '2026-10-29', time: '09:02', alerts: 3 })]; // avvisi alle 8:52, 8:57 e 9:02
    assertEqual(RM.buildReminders(tasks, { lead: 10, now: NOW }).map(r => r.id), ['a--2', 'a--3']);
    const soon = [task('b', { date: '2026-10-29', time: '09:01', alerts: 3 })]; // 8:51, 8:56, 9:01
    assertEqual(RM.buildReminders(soon, { lead: 10, now: NOW }).map(r => r.id), ['b--2', 'b--3']);
    const two = [task('c', { date: '2026-10-29', time: '09:04', alerts: 2 })]; // 8:54 e 9:04
    assertEqual(RM.buildReminders(two, { lead: 10, now: NOW }).map(r => r.id), ['c', 'c--2'], 'uno solo passato: resta');
  });

  test('avviso alla fine e focus: durante il focus su un\'attività c\'è solo la fine del focus', () => {
    const scheduled = task('t1', { title: 'Relazione', duration: 25, date: '2026-10-29', time: '09:30' });
    const other = task('t2', { date: '2026-10-29', time: '10:00' });
    const list = RM.buildReminders([scheduled, other], { lead: 10, now: NOW, focus: F.start(scheduled, NOW_MS), end: true });
    assertEqual(list.map(r => r.id), ['t1', 'focus-t1', 't2', 't2--fine'], 'niente «t1--fine», doppione della fine del focus');
    const paused = F.pause(F.start(scheduled, NOW_MS), NOW_MS);
    assert(RM.buildReminders([scheduled, other], { lead: 10, now: NOW, focus: paused, end: true }).some(r => r.id === 't1--fine'), 'in pausa torna');
    const rest = F.startBreak(paused, NOW_MS, 5);
    assertEqual(RM.buildReminders([scheduled, other], { lead: 10, now: NOW, focus: rest, end: true }).filter(r => r.id.endsWith('t1') || r.id === 't1--fine').map(r => r.title),
      ['Pausa finita: ' + scheduled.title, scheduled.title, 'Tempo finito: ' + scheduled.title], 'e con la pausa scelta c\'è anche la sua fine');
  });

  test('limiti (condizione 4): al massimo 199 avvisi più la fine del focus, i più vicini, e sempre il conto di quelli fuori', () => {
    const tasks = [relazione];
    for (let i = 0; i < 100; i++) tasks.push(task('t' + String(i).padStart(3, '0'), { date: '2026-11-0' + (1 + i % 9), time: '10:00', alerts: 3 }));
    const { list, cut } = RM.planReminders(tasks, { lead: 10, now: NOW, focus: running });
    assertEqual([RM.MAX_NOTICES, list.length, cut], [199, 200, 101], '300 avvisi: 199, più la fine del focus');
    assert(list.some(r => r.id === 'focus-t1'), 'la fine del focus c\'è');
    assert(list.every((r, i) => i === 0 || list[i - 1].fireAt <= r.fireAt), 'in ordine');
    const all = RM.planReminders(tasks, { lead: 10, now: NOW });
    assertEqual([all.list.length, all.cut], [199, 101]);
    // Tutti gli avvisi, attività per attività (una alla volta nessun limite conta), in ordine: restano i primi 199
    const every = tasks.flatMap(item => RM.buildReminders([item], { lead: 10, now: NOW })).sort(byTime);
    assertEqual(every.length, 300);
    assertEqual(all.list, every.slice(0, 199), 'i più vicini');
    // Le attività restano al massimo 100, come prima: con un avviso ciascuna, le altre 20 sono nel conto
    const plain = [];
    for (let i = 0; i < 120; i++) plain.push(task('p' + String(i).padStart(3, '0'), { date: '2026-11-0' + (1 + i % 9), time: '10:00' }));
    assertEqual([RM.planReminders(plain, { lead: 10, now: NOW }).list.length, RM.planReminders(plain, { lead: 10, now: NOW }).cut], [100, 20]);
    assertEqual(RM.planReminders(plain.slice(0, 10), { lead: 10, now: NOW }).cut, 0);
  });

  test('planReminders(): un\'attività lontana più di 395 giorni resta fuori, e gli altri avvisi partono', () => {
    const far = [
      task('vicina', { date: '2026-10-30', time: '10:00' }),
      task('ultima', { date: '2027-11-28', time: '09:00' }),   // 395 giorni giusti
      task('oltre', { date: '2027-11-28', time: '09:01' }),
      task('anni', { date: '2028-10-29', time: '09:00', alerts: 3 })
    ];
    const { list, cut } = RM.planReminders(far, { lead: 10, now: NOW });
    assertEqual([list.map(item => item.id), cut], [['vicina', 'ultima'], 4], 'gli altri sono nel conto');
    assertEqual(RM.planReminders(far, { lead: 10, now: new Date(2027, 9, 1, 9, 0) }).list.map(item => item.id),
      ['ultima', 'oltre', 'anni', 'anni--2', 'anni--3'], 'più avanti ci vanno da soli');
    // Un titolo che per il server è vuoto (da un backup scritto a mano): senza quell'attività, l'elenco passa
    const blank = [task('muta', { title: '\u0001\u001f \u007f' }), task('giusta', {})];
    assertEqual(RM.planReminders(blank, { lead: 10, now: NOW }), RM.planReminders([blank[1]], { lead: 10, now: NOW }));
  });

  test('limiti: il corpo per il server resta sotto i 64 KB anche con titoli lunghi non latini', () => {
    const tasks = [relazione];
    for (let i = 0; i < 70; i++) {
      tasks.push(task('t'.repeat(50) + String(i).padStart(3, '0'), { title: '漢'.repeat(120), date: '2026-10-30', time: '10:' + String(i % 60).padStart(2, '0'), duration: 30, alerts: 3 }));
    }
    const { list, cut } = RM.planReminders(tasks, { lead: 10, now: NOW, focus: running, end: true });
    const bytes = new TextEncoder().encode(JSON.stringify({ reminders: list })).length;
    assert(bytes <= RM.MAX_BODY, bytes + ' byte');
    assert(RM.MAX_BODY - bytes < 1000, 'tolti solo quelli che servono: ' + bytes);
    assertEqual(list.length + cut - 1, 280, 'ogni avviso è nell\'elenco o nel conto');
    assert(list.some(r => r.id === 'focus-t1'), 'la fine del focus resta');
    assert(list.every((r, i) => i === 0 || list[i - 1].fireAt <= r.fireAt), 'in ordine');
    const every = tasks.flatMap(item => RM.buildReminders([item], { lead: 10, now: NOW, end: true })).sort(byTime);
    const kept = list.filter(r => r.id !== 'focus-t1');
    assertEqual(kept, every.slice(0, kept.length), 'via i più lontani');
  });

  test('il server accetta ogni elenco: id validi e diversi, `fireAt` ≤ `at` entro un giorno, ora e titolo', () => {
    const tasks = [];
    let n = 0;
    RM.LEADS.forEach(lead => [1, 2, 3].forEach(alerts => [5, 30, 600].forEach(duration => {
      tasks.push(task('k' + n++, { date: '2026-10-30', time: '23:' + String(n % 60).padStart(2, '0'), duration, alerts, title: 'Prova ' + lead }));
    })));
    tasks.push(task('id con spazi', { date: '2026-10-30', time: '12:00', alerts: 3 }), task('a--b', { date: '2026-10-30', time: '12:30', alerts: 2 }));
    [0, 10, 60].forEach(lead => [false, true].forEach(end => {
      const list = RM.buildReminders(tasks, { lead, now: NOW, end, focus: running });
      assertEqual(new Set(list.map(r => r.id)).size, list.length, 'nessun doppione');
      list.forEach(r => {
        assert(SERVER_ID.test(r.id) && r.fireAt <= r.at && r.at - r.fireAt <= DAY_MS && r.at > NOW_MS, JSON.stringify(r));
        assert(/^([01]\d|2[0-3]):[0-5]\d$/.test(r.time) && r.title.length > 0 && r.title.length <= 120, JSON.stringify(r));
      });
    }));
  });

  test('impronta dell\'elenco: cambia con il numero di avvisi e con l\'avviso alla fine', () => {
    const one = [task('a', { date: '2026-10-30', time: '10:00' })];
    const key = RM.listKey(RM.buildReminders(one, { lead: 10, now: NOW }));
    assert(RM.listKey(RM.buildReminders([{ ...one[0], alerts: 2 }], { lead: 10, now: NOW })) !== key, 'due avvisi');
    assert(RM.listKey(RM.buildReminders(one, { lead: 10, now: NOW, end: true })) !== key, 'con la fine');
    assertEqual(RM.listKey(RM.buildReminders([{ ...one[0], alerts: 1 }], { lead: 10, now: NOW })), key, '1 è come senza');
  });

  test('attività: «Quante volte avvisarti» si salva solo con 2 o 3 e con un\'ora', () => {
    const base = { title: 'Dentista', duration: 30, energy: 'low', date: '2026-10-30', time: '10:00' };
    assertEqual(T.validateInput({ ...base, alerts: 3 }).value.alerts, 3);
    assertEqual(T.validateInput({ ...base, alerts: '2' }).value.alerts, 2, 'dal foglio può arrivare come testo');
    ['1', 1, 4, 0, 'tre', null, undefined].forEach(alerts => assert(!('alerts' in T.validateInput({ ...base, alerts }).value), String(alerts)));
    assert(!('alerts' in T.validateInput({ ...base, time: '', alerts: 3 }).value), 'senza ora');
    assert(!('alerts' in T.validateInput({ ...base, time: '25:00', alerts: 3 }).value), 'con un\'ora sbagliata');
    const created = T.createTask(T.validateInput({ ...base, alerts: 2 }).value, 1);
    assertEqual([created.alerts, T.alertsOf(created)], [2, 2]);
    assert(!('alerts' in T.createTask(T.validateInput(base).value, 1)), 'una volta: il campo non c\'è');
    assertEqual([T.alertsOf({ time: '10:00' }), T.alertsOf({ time: null, alerts: 3 }), T.alertsOf(null)], [1, 1, 1]);
  });

  test('attività: modificare quante volte avvisare, con «Annulla», e la prossima volta di una ripetizione', () => {
    const start = { ...task('a', { date: '2026-10-30', time: '10:00' }), repeat: null, seriesId: null };
    const three = T.updateTask([start], 'a', { ...T.editableFields(start), alerts: 3 });
    assertEqual([three.changed, three.tasks[0].alerts], [true, 3]);
    assertEqual(T.editableFields(three.tasks[0]).alerts, 3);
    const back = T.updateTask(three.tasks, 'a', T.editableFields(three.previous));
    assert(back.changed && !('alerts' in back.tasks[0]), '«Annulla»: il campo sparisce');
    assertEqual(back.tasks[0], start);
    const same = T.updateTask(three.tasks, 'a', T.editableFields(three.tasks[0]));
    assertEqual(same.changed, false);
    const noTime = T.updateTask(three.tasks, 'a', { ...T.editableFields(three.tasks[0]), time: null });
    assert(!('alerts' in noTime.tasks[0]), 'senza ora non vale più');
    assert(T.sameFields({ ...T.editableFields(start) }, { ...T.editableFields(start), alerts: 1 }), '1 è come senza');
    assert(!T.sameFields(T.editableFields(start), T.editableFields(three.tasks[0])));
    const series = { ...three.tasks[0], repeat: { every: 'day' }, seriesId: 'a' };
    assertEqual(T.nextOccurrence(series, NOW_MS).alerts, 3, 'la prossima volta avvisa allo stesso modo');
    assert(!('alerts' in T.nextOccurrence({ ...series, alerts: undefined }, NOW_MS)));
  });

  test('attività salvate e backup: «alerts» resta solo se vale 2 o 3, con un\'ora', () => {
    const raw = { id: 'x', title: 'X', duration: 10, energy: 'low', date: '2026-10-30', time: '10:00', done: false, createdAt: 1 };
    assertEqual(storage.sanitizeTask({ ...raw, alerts: 3 }).alerts, 3);
    [1, 4, '3', null, 2.5].forEach(alerts => assert(!('alerts' in storage.sanitizeTask({ ...raw, alerts })), String(alerts)));
    assert(!('alerts' in storage.sanitizeTask({ ...raw, time: null, alerts: 3 })), 'senza ora');
    assert(!('alerts' in storage.sanitizeTask({ ...raw, date: null, alerts: 3 })), 'senza giorno l\'ora non c\'è');
    assert(!('alerts' in storage.sanitizeTask(raw)), 'i dati di prima restano uguali');
    // Facoltativo: è arrivato con la versione 8 dei dati senza cambiarla, e le migrazioni dopo lo lasciano com'è.
    const state = storage.parse(JSON.stringify({ version: 8, tasks: [{ ...raw, alerts: 2 }] }));
    assertEqual([state.version, state.tasks[0].alerts], [storage.SCHEMA_VERSION, 2], 'dalla versione 8 all\'ultima');
  });

  test('impostazioni: l\'avviso alla fine si salva solo acceso; le altre restano uguali', () => {
    const code = R.makeDeviceCode(new Uint8Array(24).fill(3));
    assertEqual(R.normalizeSettings({ code, reminders: { enabled: true, lead: 15, end: true } }).reminders, { enabled: true, lead: 15, end: true });
    ['sì', 1, false, null].forEach(end => assertEqual(R.normalizeSettings({ code, reminders: { enabled: true, lead: 15, end } }).reminders, { enabled: true, lead: 15 }, String(end)));
    assertEqual(R.normalizeSettings({ reminders: { enabled: true, lead: 0, end: true } }).reminders, { enabled: false, lead: 0, end: true }, 'scollegato resta, come l\'anticipo');
    assertEqual(R.defaults().reminders, { enabled: false, lead: 10 });
  });

  /* ---------- «Vuoi un avviso?» e numero sull'icona (P-002, passo 4, seconda parte) ---------- */

  test('«Vuoi un avviso?»: dopo un\'attività con giorno e ora ancora da venire, a promemoria spenti', () => {
    const off = { enabled: false, lead: 10 };
    const offer = (item, reminders = off, canEnable = true, now = NOW) => RM.shouldOffer(item, { reminders, now, canEnable });
    assertEqual(offer(task('a', { date: '2026-10-29', time: '10:00' })), true, 'oggi più tardi');
    assertEqual(offer(task('a', { date: '2026-11-02', time: '08:00' })), true, 'un altro giorno');
    assertEqual(offer(task('a', { date: '2026-10-29', time: '10:00' }), off, true, NOW.getTime()), true, 'adesso anche in ms');
    assertEqual(offer(task('a', { date: '2026-10-29' })), false, 'senza ora');
    assertEqual(offer(task('a', { time: '10:00' })), false, 'senza giorno');
    assertEqual(offer(task('a', { date: '2026-10-29', time: '09:00' })), false, 'proprio adesso');
    assertEqual(offer(task('a', { date: '2026-10-29', time: '08:30' })), false, 'ora già passata');
    assertEqual(offer(task('a', { date: '2026-10-29', time: '10:00', done: true })), false, 'completata');
    assertEqual(offer(null), false, 'nessuna attività');
  });

  test('«Vuoi un avviso?»: mai con i promemoria accesi, dopo «Disattiva» o dove non si possono accendere', () => {
    const later = task('a', { date: '2026-10-30', time: '10:00' });
    const offer = (reminders, canEnable = true) => RM.shouldOffer(later, { reminders, now: NOW, canEnable });
    assertEqual(offer({ enabled: true, lead: 10 }), false, 'già accesi');
    assertEqual(offer({ enabled: false, lead: 10, stopped: true }), false, 'dopo «Disattiva»');
    assertEqual(offer({ enabled: false, lead: 10 }, false), false, 'server o notifiche non disponibili');
    assertEqual(offer(null), false, 'senza impostazioni');
    assertEqual(offer({ enabled: false, lead: 10, stopped: 'sì' }), true, '«stopped» vale solo se è true');
  });

  test('«Vuoi un avviso?»: chi l\'ha chiesto per quell\'attività lo vuole, anche se la domanda è già arrivata oggi', () => {
    const offer = (item, reminders, canEnable = true) => RM.shouldOffer(item, { reminders: { enabled: false, lead: 10, ...reminders }, now: NOW, canEnable });
    const later = task('a', { date: '2026-10-30', time: '10:00' });
    const own = { ...later, lead: 60 };
    assertEqual([offer(own, { asked: '2026-10-29' }), offer(later, { asked: '2026-10-29' })], [true, false], 'già chiesto oggi');
    assertEqual([offer(own, { stopped: true }), offer(later, { stopped: true })], [true, false], 'dopo «Disattiva»');
    assertEqual([offer(own, { enabled: true }), offer(own, {}, false), offer({ ...own, time: null }, {}), offer({ ...own, time: '08:30', date: '2026-10-29' }, {})],
      [false, false, false, false], 'già accesi, non si può, senza ora, ora passata');
  });

  test('«Vuoi un avviso?»: al massimo una volta al giorno, con il giorno locale', () => {
    const later = task('a', { date: '2026-10-30', time: '10:00' });
    const offer = (asked, now = NOW) => RM.shouldOffer(later, { reminders: { enabled: false, lead: 10, asked }, now, canEnable: true });
    assertEqual(offer('2026-10-29'), false, 'già chiesto oggi');
    assertEqual(offer('2026-10-28'), true, 'chiesto ieri');
    assertEqual(offer('2026-10-29', new Date(2026, 9, 29, 23, 59)), false, 'fino a mezzanotte');
    assertEqual(offer('2026-10-29', new Date(2026, 9, 30, 0, 0)), true, 'da mezzanotte è un altro giorno');
  });

  test('«Vuoi un avviso?»: la domanda dice l\'anticipo che varrebbe', () => {
    const ask = lead => RM.offerQuestion(task('a', { date: '2026-10-30', time: '10:00' }), lead);
    assertEqual([0, 5, 10, 15, 30, 60].map(ask), [
      'Vuoi un avviso all\'ora esatta?', 'Vuoi un avviso 5 minuti prima?', 'Vuoi un avviso 10 minuti prima?',
      'Vuoi un avviso 15 minuti prima?', 'Vuoi un avviso 30 minuti prima?', 'Vuoi un avviso un\'ora prima?'
    ]);
    assertEqual([2000, undefined, '10'].map(ask), Array(3).fill('Vuoi un avviso 10 minuti prima?'), 'anticipi non validi: 10 minuti');
  });

  test('numero sull\'icona (decisione 5): le attività da fare di oggi, non quelle in ritardo né senza giorno', () => {
    const days = RM.badgeDays([
      task('oggi-1', { date: '2026-10-29' }),
      task('oggi-2', { date: '2026-10-29', time: '08:00' }),
      task('oggi-fatta', { date: '2026-10-29', done: true }),
      task('ieri', { date: '2026-10-28' }),
      task('senza-giorno'),
      task('domani', { date: '2026-10-30', time: '10:00' })
    ], '2026-10-29');
    assertEqual(days, { '2026-10-29': 2, '2026-10-30': 1 }, 'anche con l\'ora già passata, oggi conta');
    assertEqual(RM.badgeDays([], '2026-10-29'), {}, 'niente da fare: nessun giorno');
    assertEqual(RM.badgeDays([task('x', { date: '2026-02-30' })], '2026-10-29'), {}, 'giorno non valido');
  });

  test('numero sull\'icona: i giorni per il service worker, tutti da oggi in poi (anche fra mesi), in ordine', () => {
    const tasks = [
      task('d', { date: '2026-12-08' }),   // fra 40 giorni: Aura può restare chiusa fino al suo avviso
      task('e', { date: '2027-12-03' }),   // fra più di un anno
      task('b', { date: '2026-11-01' }),
      task('a', { date: '2026-10-29' }),
      task('c', { date: '2026-11-01', time: '09:00' }),
      task('ieri', { date: '2026-10-28', time: '09:00' })
    ];
    const days = RM.badgeDays(tasks, '2026-10-29');
    assertEqual(Object.keys(days), ['2026-10-29', '2026-11-01', '2026-12-08', '2027-12-03'], 'in ordine di giorno, senza un limite');
    assertEqual(days['2026-11-01'], 2);
    assertEqual(RM.badgeDays(tasks, '2026-12-08'), { '2026-12-08': 1, '2027-12-03': 1 }, 'il 40° giorno, ad app chiusa: c\'è ancora');
  });

  test('impostazioni: ultima domanda e «Disattiva» si salvano solo validi, e solo se ci sono', () => {
    const code = R.makeDeviceCode(new Uint8Array(24).fill(5));
    assertEqual(R.normalizeSettings({ code, reminders: { enabled: false, lead: 10, asked: '2026-10-29', stopped: true } }).reminders,
      { enabled: false, lead: 10, asked: '2026-10-29', stopped: true });
    assertEqual(R.normalizeSettings({ reminders: { enabled: false, lead: 10, asked: '29/10/2026', stopped: 'sì' } }).reminders,
      { enabled: false, lead: 10 }, 'valori non validi');
    assertEqual(R.normalizeSettings({ reminders: { lead: 5, asked: '2026-02-30', stopped: false } }).reminders,
      { enabled: false, lead: 5 }, 'giorno che non esiste, «stopped» falso');
    assertEqual(R.normalizeSettings({ reminders: { lead: 5, end: true, asked: '2026-10-29', stopped: true } }).reminders,
      { enabled: false, lead: 5, end: true, asked: '2026-10-29', stopped: true }, 'scollegato restano, come l\'anticipo');
  });

  /* ---------- Collegamento al server: funzioni pure ---------- */

  test('codice del dispositivo: 24 byte casuali → 32 caratteri base64url', () => {
    const bytes = new Uint8Array(24).map((_, i) => i * 10);
    const code = R.makeDeviceCode(bytes);
    assertEqual(code.length, 32);
    assert(R.isDeviceCode(code), code);
    assertEqual(Array.from(R.fromBase64url(code)), Array.from(bytes), 'andata e ritorno');
    assertEqual(R.toBase64url(new Uint8Array([250, 251, 252, 253, 254, 255])), '-vv8_f7_', 'alfabeto base64url');
    const a = R.newDeviceCode();
    const b = R.newDeviceCode();
    assert(R.isDeviceCode(a) && R.isDeviceCode(b) && a !== b, 'codici nuovi, diversi');
  });

  test('codice del dispositivo: formati non validi', () => {
    assert(!R.isDeviceCode('corto'));
    assert(!R.isDeviceCode('a'.repeat(31)));
    assert(!R.isDeviceCode('a'.repeat(65)));
    assert(!R.isDeviceCode('con spazio ' + 'a'.repeat(30)));
    assert(!R.isDeviceCode(null));
  });

  test('casella: frasi nuove in coda dalla più vecchia, niente doppioni né frasi già viste', () => {
    const merged = R.mergeInbox([{ id: 'a', text: 'prima', createdAt: 1 }], [
      { id: 'c', text: '  terza\n frase ', createdAt: 3 },
      { id: 'a', text: 'doppione', createdAt: 1 },
      { id: 'b', text: 'seconda', createdAt: 2 },
      { id: 'vista', text: 'già mostrata', createdAt: 0 },
      { id: 'vuota', text: '   ', createdAt: 4 },
      { text: 'senza id' },
      null
    ], ['vista']);
    assertEqual(merged, [
      { id: 'a', text: 'prima', createdAt: 1 },
      { id: 'b', text: 'seconda', createdAt: 2, source: 'siri' },
      { id: 'c', text: 'terza frase', createdAt: 3, source: 'siri' }
    ]);
  });

  test('casella: le frasi di Claude (id «claude:…») restano «Da Claude», anche salvate e già viste', () => {
    const merged = R.mergeInbox([], [
      { id: 'claude:Ab3dEf6hIj9kLm2n', text: 'Comprare il latte', createdAt: 5, source: 'claude' },
      { id: 's1', text: 'domani dentista', createdAt: 4, source: 'siri' },
      { id: 'claude:Zz9yXx8wVv7uTt6s', text: 'Chiamare Marco', createdAt: 6 }, // salvata prima che il server dicesse `source`
      { id: 's2', text: 'palestra', createdAt: 7, source: 'boh' },
      { id: 'claude:vista000000000000', text: 'già mostrata', createdAt: 1, source: 'claude' }
    ], ['claude:vista000000000000']);
    assertEqual(merged.map(item => [item.id, item.source]), [
      ['s1', 'siri'],
      ['claude:Ab3dEf6hIj9kLm2n', 'claude'],
      ['claude:Zz9yXx8wVv7uTt6s', 'claude'],
      ['s2', 'siri']
    ]);
    // Salvate e rilette: gli id con i due punti e `source` restano, anche tra quelle già viste
    const settings = R.normalizeSettings({ ...R.defaults(), inbox: merged, done: ['claude:vista000000000000', 'x'] });
    assertEqual(settings.inbox, merged);
    assertEqual(settings.done, ['claude:vista000000000000', 'x']);
  });

  test('casella: l\'intestazione del foglio dice da dove viene la frase', () => {
    assertEqual(R.inboxLabel({ source: 'siri' }, 1, 1), 'Da Siri');
    assertEqual(R.inboxLabel({ source: 'claude' }, 1, 1), 'Da Claude');
    assertEqual(R.inboxLabel({ source: 'claude' }, 1, 3), 'Da Claude\u00a0· 1\u00a0di\u00a03');
    assertEqual(R.inboxLabel({ source: 'siri' }, 2, 3), 'Da Siri\u00a0· 2\u00a0di\u00a03');
    assertEqual(R.inboxLabel({}, 1, 1), 'Da Siri', 'senza origine: Siri, come prima');
  });

  test('casella: una frase detta un altro giorno dice quando, perché il suo «domani» si conta da lì', () => {
    const now = new Date(2026, 9, 30, 0, 20).getTime();
    const label = (createdAt, extra) => R.inboxLabel({ source: 'siri', createdAt, ...extra }, 1, 1, now);
    assertEqual(label(now - 5 * 60 * 1000), 'Da Siri', 'cinque minuti fa, dopo la mezzanotte');
    assertEqual(label(new Date(2026, 9, 29, 23, 50).getTime()), 'Da Siri, ieri alle 23:50', 'mezz\'ora fa, ma era ieri');
    assertEqual(label(new Date(2026, 9, 26, 8, 5).getTime(), { source: 'claude' }), 'Da Claude, lun 26 ott alle 08:05');
    assertEqual(R.inboxLabel({ source: 'siri', createdAt: new Date(2026, 9, 29, 22, 15).getTime() }, 1, 2, now), 'Da Siri, ieri alle 22:15\u00a0· 1\u00a0di\u00a02');
    assertEqual([label(0), label(undefined), label(now + 60000)], ['Da Siri', 'Da Siri', 'Da Siri'], 'non si sa quando, o l\'orologio è indietro');
    assertEqual([R.saidAt({ createdAt: now - 1 }, now), R.saidAt({ createdAt: now + 1 }, now), R.saidAt({}, now), R.saidAt(null, now)], [now - 1, now, now, now]);
  });

  test('casella: al massimo 30 frasi in coda', () => {
    const items = Array.from({ length: 40 }, (_, i) => ({ id: 'i' + i, text: 'frase ' + i, createdAt: i }));
    const merged = R.mergeInbox([], items, []);
    assertEqual(merged.length, 30);
    assertEqual([merged[0].id, merged[29].id], ['i0', 'i29']);
  });

  test('impostazioni: dati mancanti o sbagliati tornano ai predefiniti', () => {
    assertEqual(R.normalizeSettings(null), R.defaults());
    assertEqual(R.normalizeSettings('rotto'), R.defaults());
    const settings = R.normalizeSettings({ code: 'x', reminders: { enabled: true, lead: 7 }, sent: { at: 'ieri' }, inbox: 'no', done: [1, 'a'] });
    assertEqual(settings.code, null);
    assertEqual(settings.reminders, { enabled: false, lead: 10 }, 'senza codice i promemoria sono spenti');
    assertEqual(settings.sent, { endpoint: null, at: 0, key: null });
    assertEqual(settings.inbox, []);
    assertEqual(settings.done, ['a']);
  });

  test('messaggi d\'errore: prima la spiegazione del server, poi i casi generici', () => {
    assertEqual(R.troubleMessage({ status: 429, data: { error: 'Troppe richieste da questa rete: riprova tra un minuto' } }, true),
      'Troppe richieste da questa rete: riprova tra un minuto.');
    assertEqual(R.troubleMessage({ status: 503, data: { error: 'Oggi il server di Aura ha già accolto il massimo di nuovi dispositivi: riprova domani' } }, true),
      'Oggi il server di Aura ha già accolto il massimo di nuovi dispositivi: riprova domani.');
    assertEqual(R.troubleMessage({ status: 400, data: { error: 'Già col punto.' } }, true), 'Già col punto.');
    assertEqual(R.troubleMessage({ status: 429, data: null }, true), 'Troppe richieste: riprova tra un minuto.');
    assertEqual(R.troubleMessage({ status: 0, data: null }, false), 'Serve internet: riprova quando sei online.');
    assertEqual(R.troubleMessage({ status: 0, data: null }, true), 'Il server di Aura non risponde: riprova tra poco.');
    assertEqual(R.troubleMessage({ status: 500, data: { error: 42 } }, true), 'Il server di Aura non risponde: riprova tra poco.');
    assertEqual(R.troubleMessage(null, true), 'Il server di Aura non risponde: riprova tra poco.');
  });

  test('impostazioni: i valori validi restano', () => {
    const raw = {
      code: R.makeDeviceCode(new Uint8Array(24).fill(7)),
      reminders: { enabled: true, lead: 30 },
      vapidKey: 'BAbc',
      sent: { endpoint: 'https://web.push.apple.com/x', at: 5, key: '2:abc' },
      inbox: [{ id: 'q', text: 'frase', createdAt: 9, source: 'siri' }, { id: 'claude:Q1w2E3r4T5y6U7i8', text: 'altra', createdAt: 10, source: 'claude' }],
      done: ['z']
    };
    assertEqual(R.normalizeSettings(raw), raw);
  });
})();
