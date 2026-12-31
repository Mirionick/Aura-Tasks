/*
 * Test della scadenza (P-021, passo 21.1; docs/scadenze.md) nelle altre parti di Aura: la frase, più attività insieme, la bozza, le
 * liste da spuntare, «Invia», «Cerca», l'Agenda, l'ordine a mano, «Scegli più attività», «Sistemale», «Pianificale», «Organizza»,
 * «Cosa faccio adesso?», l'account e l'assistente. "Adesso" è fisso: venerdì 8 gennaio 2027 alle 10:00 (ora locale).
 */
(function () {
  'use strict';

  const { test, assert, assertEqual } = window.AuraTest;
  const { deadline: DL, tasks: T, phrase: PH, many: MN, checklist: CK, send: SD, search: SR, agenda: A, order: O, pick: PK, catchUp: C, planner: PL, organize: OG, suggest: SG, sync: S, assistant: AS, utils } = window.Aura;

  const NOW = new Date(2027, 0, 8, 10, 0);
  const NOW_MS = NOW.getTime();
  const TODAY = '2027-01-08';
  const day = left => utils.addDays(TODAY, left);
  const plain = text => (typeof text === 'string' ? text.replace(/\u00a0/g, ' ') : text);
  let made = 0;
  const make = (id, fields = {}) => ({
    id, title: id, duration: 30, energy: 'medium', done: false, date: null, time: null, createdAt: NOW_MS - 30 * 86400000 + (made += 60000), completedAt: null, pointsAwarded: null, repeat: null, seriesId: null, ...fields
  });
  const byId = (tasks, id) => tasks.find(task => task.id === id);

  /* ---------- Scrivere ---------- */

  test('Scadenza, la frase: compila la riga, e «Capito» la dice', () => {
    const now = NOW;
    const said = text => PH.parse(text, now);
    const summary = text => plain(PH.summary(said(text), { today: TODAY }));
    assertEqual([summary('bolletta entro lunedì'), summary('domani comincio la tesi, entro venerdì 15'), summary('bolletta entro lunedì alle 12')],
      ['Capito: entro lunedì', 'Capito: Domani · entro ven 15 gen', 'Capito: entro lunedì alle 12:00']);
    const base = { title: '', duration: 30, energy: 'medium', date: '', time: '', repeat: null, deadline: '', alerts: 1, lead: null, list: null };
    const over = (text, fields = {}) => { const next = PH.over({ ...base, ...fields }, said(text)); return [next.title, next.date, next.deadline]; };
    assertEqual(over('bolletta entro lunedì'), ['Bolletta', '', day(3)]);
    assertEqual([over('bolletta entro lunedì', { date: day(2) }), over('bolletta entro lunedì', { date: day(6) })], [['Bolletta', day(2), day(3)], ['Bolletta', '', day(3)]],
      'il giorno scelto nell\'Agenda resta, se non viene dopo');
    assertEqual(over('comprare il pane', { deadline: day(4) })[2], day(4), 'una frase senza scadenza non la toglie');
  });

  test('Scadenza, più attività insieme: ognuna la sua, e il riassunto la dice', () => {
    const result = MN.read('Bolletta entro lunedì\nTelefonare a Luca domani\nTesi: domani, entro venerdì 15\nModulo entro lunedì alle 12', { now: NOW, lists: [], tasks: [] });
    const rows = result.rows.filter(row => row.kind === 'task').map(row => {
      const { when, more } = MN.details(row, { today: TODAY, lists: [] });
      return [row.value.title, when, more.filter(text => /^(?:entro|scad)/.test(text)).join()];
    });
    assertEqual(rows, [['Bolletta', 'Entro lunedì', ''], ['Telefonare a Luca', 'Domani', ''], ['Tesi', 'Domani', 'entro ven 15 gen'], ['Modulo', 'Entro lunedì alle 12:00', '']]);
  });

  test('Scadenza, una lista da spuntare: con una scadenza è un\'attività, non una cosa', () => {
    const lists = [{ id: 'spesa', name: 'Spesa', color: 'green', createdAt: 1, tick: true }];
    assertEqual([CK.willTick(make('Latte', { list: 'spesa' }), lists), CK.willTick(make('Latte', { list: 'spesa', deadline: day(1) }), lists)], [true, false]);
  });

  test('Scadenza, «Invia»: detta per esteso, e chi riceve la rilegge uguale', () => {
    const when = (fields, inDay) => SD.whenText(make('x', fields), TODAY, inDay);
    assertEqual([when({ deadline: day(3) }), when({ deadline: day(3), date: day(1) }), when({ deadline: day(3), date: day(3), time: '12:00' }), when({ deadline: day(3), date: day(-1) }), when({ deadline: day(-1), date: day(-1) })],
      ['entro lunedì 11 gennaio', 'sabato 9 gennaio, entro lunedì 11 gennaio', 'entro lunedì 11 gennaio alle 12:00', 'entro lunedì 11 gennaio', '']);
    assertEqual([when({ deadline: day(3), date: day(1), time: '15:00' }, true), when({ deadline: day(1), date: day(1), time: '15:00' }, true)], ['alle 15:00, entro lunedì 11 gennaio', 'alle 15:00'], 'dentro il suo giorno');
    [{ deadline: day(3) }, { deadline: day(5), date: day(1) }, { deadline: day(3), date: day(3), time: '12:00' }].forEach(fields => {
      const back = PH.parse('Consegnare il modulo ' + when(fields), NOW);
      assertEqual([back.title, back.date, back.time, back.deadline], ['Consegnare il modulo', fields.date || null, fields.time || null, fields.deadline], when(fields));
    });
  });

  test('Scadenza, «Cerca»: sotto il titolo, e prima di quelle senza data', () => {
    assertEqual([SR.when(make('a', { deadline: day(3) }), NOW), SR.when(make('a'), NOW), SR.when(make('a', { date: day(1), deadline: day(3) }), NOW)].map(({ text, late }) => [plain(text), late]),
      [['Entro lunedì', false], ['Senza data', false], ['Domani', false]]);
    const tasks = [make('uno libera'), make('uno lontana', { deadline: day(30) }), make('uno vicina', { deadline: day(2) }), make('uno domani', { date: day(1) })];
    assertEqual(SR.find(tasks, 'uno').open.map(task => task.id), ['uno domani', 'uno vicina', 'uno lontana', 'uno libera']);
  });

  /* ---------- L'Agenda ---------- */

  test('Scadenza, l\'Agenda: il giorno in cui scade lo mostra, se la si fa in un altro', () => {
    const tasks = [make('a', { deadline: day(3) }), make('b', { deadline: day(3), date: day(1) }), make('c', { deadline: day(3), date: day(3) }), make('d', { deadline: day(3), done: true, completedAt: 1 })];
    assertEqual([A.dueOn(tasks, day(3)).map(task => task.id), A.dueOn(tasks, day(1))], [['a', 'b'], []]);
    const cells = [].concat(...A.calendar(tasks, { mode: 'month', month: '2027-01', selected: TODAY }, TODAY).rows).filter(Boolean);
    const cell = cells.find(item => item.date === day(3));
    assertEqual([cell.count, cell.due], [1, 2], 'da fare quel giorno una, e ne scadono altre due');
    assertEqual(A.cellLabel(cell, TODAY), 'Lunedì 11 gennaio, 1 attività, scadono 2 attività');
    const column = A.weekColumns(tasks, day(3), TODAY, NOW).find(item => item.date === day(3));
    assertEqual([column.tasks.map(task => task.id), column.due.map(task => task.id)], [['c'], ['a', 'b']]);
    const card = A.weekCard(make('Bollo', { deadline: day(1), date: TODAY }), NOW);
    assertEqual([card.due, /, entro domani$/.test(card.label)], [{ text: 'entro domani', tone: 'soon' }, true]);
  });

  test('Scadenza, spostare: senza data quella di oggi, o passata, se ne va, e «Annulla» la rimette', () => {
    const tasks = [make('a', { deadline: TODAY, date: TODAY }), make('b', { deadline: day(4), date: TODAY })];
    const free = A.moveTask(tasks, 'a', null, TODAY);
    assertEqual([byId(free.tasks, 'a').date, 'deadline' in byId(free.tasks, 'a')], [null, false]);
    assert(DL.settle(free.tasks, TODAY) === free.tasks, 'non torna a oggi da sola');
    assertEqual(T.updateTask(free.tasks, 'a', T.editableFields(free.previous)).tasks[0].deadline, TODAY);
    assertEqual([byId(A.moveTask(tasks, 'b', null, TODAY).tasks, 'b').deadline, byId(A.moveTask(tasks, 'a', day(2), TODAY).tasks, 'a').deadline], [day(4), TODAY], 'le altre volte resta');
  });

  test('Scadenza, l\'ordine a mano: una vicina sta al posto che le dà la scadenza', () => {
    const tasks = [make('a'), make('b', { deadline: day(3) }), make('c', { deadline: day(30) }), make('t', { date: TODAY, time: '15:00' })];
    const top = O.top(tasks, ['b', 'c'], NOW).step;
    assertEqual([top.total, top.left, top.timed, plain(O.topText(top))], [1, 1, false, 'In cima · 1 resta dov\'è']);
    assertEqual([O.top(tasks, ['b'], NOW).step, plain(O.topNote([byId(tasks, 'b')], TODAY))], [null, '']);
    const mixed = O.top(tasks, ['c', 'b', 't'], NOW).step;
    assertEqual([plain(O.topText(mixed)), plain(O.topNote([tasks[0], tasks[1], tasks[3]], TODAY)), plain(O.topNote([tasks[0], tasks[3]], TODAY))],
      ['In cima · 2 restano dove sono', 'prima delle altre senza data · 2 restano dove sono', 'prima delle altre senza data · 1 ha un\'ora e resta']);
    assertEqual(plain(O.dueText(tasks[1], TODAY)), 'Scade lunedì: resta sotto «In scadenza»');
  });

  test('Scadenza, più attività scelte: l\'avviso conta quelle spostate dopo', () => {
    const tasks = [make('a', { deadline: day(2) }), make('b', { deadline: day(3), date: TODAY }), make('c')];
    const said = date => PK.doneText(PK.move(tasks, ['a', 'b', 'c'], date, NOW).step, { today: TODAY });
    assertEqual([said(day(5)), said(day(3)), said(day(2))], [['3 attività a mer 13', '2 scadono prima'], ['3 attività a lun 11', '1 scade prima'], ['3 attività a dom 10']]);
    const last = [make('a', { deadline: TODAY, date: TODAY }), make('b', { date: TODAY })];
    const free = PK.move(last, ['a', 'b'], null, NOW);
    assertEqual(PK.doneText(free.step, { today: TODAY }), ['2 attività senza data', '1 senza più scadenza']);
    assertEqual(free.tasks.map(task => [task.date, 'deadline' in task]), [[null, false], [null, false]]);
  });

  /* ---------- Mettere a posto ---------- */

  test('Scadenza, «Sistemale»: dice che cosa è scaduto, e l\'ultimo giorno delle altre', () => {
    const when = fields => plain(C.whenText(make('x', fields), TODAY));
    assertEqual([when({ date: day(-1), deadline: day(-1) }), when({ date: day(-2), deadline: day(3) }), when({ date: day(-2) })],
      ['Scadeva ieri', 'Era per mer 6 · 2 giorni fa · entro lunedì', 'Era per mer 6 · 2 giorni fa']);
    const tasks = [make('x', { date: day(-1), deadline: day(3) })];
    const answer = date => plain(C.answerText(C.move(tasks, 'x', date, NOW).step, TODAY));
    assertEqual([answer(day(5)), answer(day(2)), answer(null)], ['per mer 13 · scade lunedì', 'per dom 10', 'senza data · scade lunedì']);
    const past = C.move([make('x', { date: day(-1), deadline: day(-1) })], 'x', null, NOW);
    assertEqual([plain(C.answerText(past.step, TODAY)), 'deadline' in past.tasks[0]], ['senza data · senza più scadenza', false]);
  });

  test('Scadenza, «Pianificale»: dalla più vicina, e mai dopo l\'ultimo giorno', () => {
    const tasks = [make('libera'), make('lontana', { deadline: day(20) }), make('vicina', { deadline: day(2) })];
    assertEqual(PL.waiting(tasks, TODAY).map(task => task.id), ['vicina', 'lontana', 'libera']);
    assertEqual([PL.whenText(tasks[2], TODAY), /^Aggiunta/.test(PL.whenText(tasks[0], TODAY))], ['Scade domenica', true]);
    // Con i primi giorni pieni la più vicina va comunque entro domenica
    const busy = [0, 1, 2].map(left => make('p' + left, { date: day(left), duration: 480 }));
    const all = busy.concat(tasks);
    const spread = PL.spread(all, PL.waiting(all, TODAY).map(task => task.id), NOW);
    const next = byId(spread.tasks, 'vicina');
    assert(next.date && next.date <= day(2), 'vicina: ' + next.date);
    assert(byId(spread.tasks, 'libera').date > day(2), 'le altre nei giorni più liberi');
  });

  test('Scadenza, «Organizza»: tra quelle di oggi comincia da quelle all\'ultimo giorno', () => {
    const tasks = [make('a', { date: TODAY }), make('b', { date: TODAY, deadline: day(5) }), make('c', { date: TODAY, deadline: TODAY })];
    assertEqual(OG.candidates(tasks, TODAY, NOW).map(task => task.id), ['c', 'a', 'b']);
    assertEqual([OG.lateText(make('x', { date: day(-1), deadline: day(-1) }), TODAY), OG.lateText(make('x', { date: day(-1) }), TODAY)], ['Scadeva ieri', 'Era per ieri']);
  });

  test('Scadenza, «Cosa faccio adesso?»: una che scade domani passa davanti a una di oggi', () => {
    const pickOf = tasks => { const { best } = SG.suggest(tasks, { minutes: 30, energy: 'medium', today: TODAY, now: NOW_MS, random: () => 0.5 }); return [best.task.id, best.reason]; };
    assertEqual(pickOf([make('oggi', { date: TODAY }), make('domani', { deadline: day(1) })]), ['domani', 'Scade domani e occupa giusto i tuoi 30 minuti']);
    assertEqual(pickOf([make('oggi', { date: TODAY }), make('settimana', { deadline: day(7) })])[0], 'oggi');
    assertEqual(pickOf([make('oggi', { date: TODAY }), make('ultimo', { date: TODAY, deadline: TODAY })]), ['ultimo', 'Scade oggi e occupa giusto i tuoi 30 minuti']);
    assertEqual(pickOf([make('ieri', { date: day(-1), deadline: day(-1) })])[1], 'È scaduta ieri e occupa giusto i tuoi 30 minuti');
    assertEqual(SG.candidates([make('ora', { date: day(3), time: '12:00', deadline: day(3) }), make('poi', { date: day(3) }), make('lontana', { deadline: day(30) })], { minutes: 30, energy: 'medium', today: TODAY, now: NOW_MS }).map(task => task.id),
      ['ora', 'lontana'], 'anche quella con l\'ora della scadenza; una di un altro giorno no');
  });

  /* ---------- L'account e l'assistente ---------- */

  test('Scadenza, l\'account: due dispositivi la cambiano come il giorno, e il giorno che si è data da sola non vince', () => {
    const base = make('a', { deadline: day(3) });
    assertEqual(S.merge('task', 'a', base, { ...base, title: 'Qui' }, { ...base, deadline: day(9) }).deadline, day(9));
    assertEqual(S.merge('task', 'a', base, { ...base, deadline: day(5) }, { ...base, deadline: day(9) }).deadline, day(5), 'cambiata da tutti e due: vale questa');
    // Qui è arrivato l'ultimo giorno (settle), mentre altrove l'aveva già messa a domani
    const last = make('a', { deadline: TODAY });
    const merged = S.merge('task', 'a', last, { ...last, date: TODAY }, { ...last, date: day(1), time: '10:00' });
    assertEqual([merged.date, merged.time, merged.deadline], [day(1), '10:00', TODAY]);
    const chosen = S.merge('task', 'a', last, { ...last, date: day(2) }, { ...last, date: day(1) });
    assertEqual(chosen.date, day(2), 'un giorno scelto qui sì');
  });

  test('Scadenza, l\'assistente: la leggono le regole, e il giorno del modello non diventa il giorno dell\'attività', () => {
    const perms = { autoAdd: true, autoEdit: true };
    const refs = { t1: 'a' };
    const plan = (message, action, tasks = [make('a', { title: 'Relazione' })]) => {
      const { auto, ask } = AS.planReply({ actions: [action] }, { tasks, refs, perms, now: NOW_MS, message, choice: {} });
      const entry = auto[0] || ask[0];
      return entry && { ...entry, asked: ask.length > 0 };
    };
    const added = plan('bolletta entro lunedì', { type: 'add', title: 'Bolletta', date: day(3) });
    assertEqual([added.value.date, added.value.deadline, added.asked], [null, day(3), false]);
    const { tasks, log } = AS.applyAuto([], [added], { now: NOW_MS });
    assertEqual([tasks[0].deadline, AS.describeDone(log[0], TODAY)], [day(3), 'Aggiunta: Bolletta · Entro lunedì']);
    assertEqual(AS.recallReply({ log }, TODAY), 'Ho aggiunto «Bolletta», entro lunedì.');
    assert(AS.canUndo(tasks, log[0]));

    const timed = plan('bolletta entro lunedì alle 12', { type: 'add', title: 'Bolletta', date: day(3), time: '12:00' });
    assertEqual([timed.value.date, timed.value.time, timed.value.deadline], [day(3), '12:00', day(3)]);
    assertEqual(AS.describeDone({ type: 'add', title: 'Bolletta', before: null, after: timed.value }, TODAY), 'Aggiunta: Bolletta · Entro lunedì alle 12:00');
    const today = plan('la bolletta scade oggi', { type: 'add', title: 'Bolletta', date: TODAY });
    assertEqual([today.value.date, today.value.deadline], [TODAY, TODAY], 'oggi: ha già il giorno che si darebbe da sola');

    const due = plan('la relazione scade lunedì', { type: 'update', task: 't1', date: day(3) });
    assertEqual([due.value.date, due.value.deadline, due.asked], [null, day(3), false]);
    assertEqual(AS.askText({ ...due, brake: null }, TODAY), 'Cambio «Relazione»: entro lunedì?');
    const old = [make('a', { title: 'Relazione', deadline: day(3), date: day(1) })];
    const moved = plan('sposta la scadenza della relazione a mercoledì', { type: 'update', task: 't1', date: day(5) }, old);
    assertEqual([moved.value.date, moved.value.deadline, moved.asked], [day(1), day(5), false], 'il giorno in cui la si fa resta');
    const gone = plan('togli la scadenza alla relazione', { type: 'update', task: 't1', date: null }, old);
    assertEqual([gone.value.date, 'deadline' in gone.value, AS.askText(gone, TODAY)], [day(1), false, 'Cambio «Relazione»: senza scadenza?']);
    const later = plan('sposta la relazione a mercoledì', { type: 'update', task: 't1', date: day(5) }, old);
    assertEqual([later.value.date, later.value.deadline, AS.askText(later, TODAY)], [day(5), day(3), 'Sposto «Relazione» a mer 13 gen, dopo la scadenza?']);
  });

  test('Scadenza, l\'assistente: al modello prima quelle che scadono presto', () => {
    const many = Array.from({ length: 45 }, (_, i) => make('n' + i)).concat(make('presto', { deadline: day(2) }));
    const { payload, refs } = AS.buildRequest(many, { message: 'ciao', now: NOW_MS });
    assertEqual([payload.tasks.length, refs.t1], [40, 'presto']);
    assert(payload.tasks.every(task => !('deadline' in task)), 'il server non conosce la scadenza');
  });
})();
