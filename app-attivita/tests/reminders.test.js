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
    assertEqual(R.inboxLabel({ source: 'claude' }, 1, 3), 'Da Claude · 1 di 3');
    assertEqual(R.inboxLabel({ source: 'siri' }, 2, 3), 'Da Siri · 2 di 3');
    assertEqual(R.inboxLabel({}, 1, 1), 'Da Siri', 'senza origine: Siri, come prima');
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
