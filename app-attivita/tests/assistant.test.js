/* Test di js/assistant.js. "Adesso" è fisso: giovedì 12/11/2026 alle 9:00 (ora locale). Le risposte del server sono
   scritte a mano, nella forma che restituisce POST /api/assistant/chat dopo i suoi controlli. */
(function () {
  'use strict';

  const { test, assert, assertEqual } = window.AuraTest;
  const { assistant: A, tasks: T } = window.Aura;

  const at = (d, h, m) => new Date(2026, 10, d, h, m || 0).getTime();
  const NOW = at(12, 9);
  const TODAY = '2026-11-12';
  const TOMORROW = '2026-11-13';
  const ON = { autoAdd: true, autoEdit: false };
  const CHOICE = { minutes: 30, energy: 'medium' };
  let seq = 0;

  function make(overrides) {
    seq++;
    return {
      id: 'id' + seq, title: 'Attività ' + seq, duration: 30, energy: 'medium', date: null, time: null,
      done: false, createdAt: at(10, 8, seq % 60), completedAt: null, pointsAwarded: null, repeat: null, seriesId: null,
      ...overrides
    };
  }
  const reply = (actions, extra) => ({ say: 'Fatto.', context: null, actions, dropped: 0, left: 50, ...extra });
  /** planReply con i valori più comuni: le sigle vengono da buildRequest, come nell'app. */
  function plan(tasks, actions, options = {}) {
    const { refs } = A.buildRequest(tasks, { kind: 'message', message: options.message || '', now: NOW, at: options.at || NOW, context: CHOICE, memory: options.memory || [] });
    return A.planReply(options.reply || reply(actions, options.extra), {
      tasks, refs, perms: options.perms || ON, now: NOW, at: options.at || NOW, message: options.message || '',
      memory: options.memory || [], choice: options.choice || CHOICE
    });
  }
  const kinds = list => list.map(entry => entry.kind + (entry.brake ? ':' + entry.brake : ''));

  /* ---------- Richiesta ---------- */

  test('assistente: la richiesta manda solo le attività da fare (in ritardo, oggi, senza data, 7 giorni), con le sigle', () => {
    const list = [
      make({ id: 'senza', title: 'Senza data' }),
      make({ id: 'lontana', date: '2026-11-25' }),
      make({ id: 'oggi10', date: TODAY, time: '10:00', list: 'l-casa' }),
      make({ id: 'fatta', done: true, completedAt: 1 }),
      make({ id: 'ritardo', date: '2026-11-10' }),
      make({ id: 'oggi', date: TODAY }),
      make({ id: 'settimana', date: '2026-11-19', time: '18:00' })
    ];
    const { payload, refs } = A.buildRequest(list, { kind: 'message', message: '  ho  mezz\'ora  ', now: NOW, context: CHOICE });
    assertEqual(payload.tasks.map(task => task.ref + '=' + refs[task.ref]), ['t1=ritardo', 't2=oggi10', 't3=oggi', 't4=senza', 't5=settimana']);
    assertEqual(payload.tasks[1], { ref: 't2', title: 'Attività 3', duration: 30, energy: 'medium', date: TODAY, time: '10:00' }, 'niente altro: nemmeno la lista (P-013)');
    assertEqual([payload.kind, payload.message, payload.now, payload.context], ['message', 'ho mezz\'ora', { date: TODAY, time: '09:00' }, CHOICE]);
    assert(!/id\d|senza"|ritardo"/.test(JSON.stringify(payload.tasks.map(({ ref, ...rest }) => rest))), 'gli id non partono mai');
  });

  test('assistente: al massimo 40 attività, titoli fino a 120 caratteri; «open» senza messaggio; Siri con l\'ora della dettatura', () => {
    const many = Array.from({ length: 45 }, () => make({ title: 'x'.repeat(130) }));
    const { payload } = A.buildRequest(many, { kind: 'open', message: 'ignorato', now: NOW, context: { minutes: null, energy: 'high' } });
    assertEqual([payload.tasks.length, payload.tasks[0].title.length, payload.message, payload.context.minutes], [40, 120, '', null]);
    const siri = A.buildRequest([], { kind: 'siri', message: 'domani dentista', now: NOW, at: at(11, 22, 15), context: CHOICE }).payload;
    assertEqual(siri.now, { date: '2026-11-11', time: '22:15' }, 'il momento della dettatura');
  });

  test('assistente: memoria breve, ultimi 3 scambi degli ultimi 10 minuti, con le sigle di adesso', () => {
    const a = make({ id: 'a' });
    const b = make({ id: 'b' });
    let memory = [];
    memory = A.addExchange(memory, { said: 'uno', reply: 'r1', did: [{ type: 'add', taskId: 'a' }] }, at(12, 8, 45));
    memory = A.addExchange(memory, { said: 'due', reply: 'r2', did: [{ type: 'suggest', taskId: 'b' }, { type: 'boh', taskId: 'b' }] }, at(12, 8, 52));
    memory = A.addExchange(memory, { said: 'tre', reply: 'r3', did: [{ type: 'add', taskId: 'sparita' }] }, at(12, 8, 55));
    memory = A.addExchange(memory, { said: 'quattro', reply: 'x'.repeat(300), did: [{ type: 'update', taskId: 'a' }] }, at(12, 8, 58));
    assertEqual(memory.map(item => item.said), ['due', 'tre', 'quattro'], 'al massimo 3');
    assertEqual(memory[2].reply.length, 200, 'risposta tagliata a 200 caratteri');
    const { payload } = A.buildRequest([a, b], { now: NOW, message: 'x', context: CHOICE, memory });
    assertEqual(payload.recent.map(item => [item.said, item.did]), [['due', ['suggest t2']], ['tre', []], ['quattro', ['update t1']]],
      'i tipi sconosciuti e le attività sparite si tolgono');
    assertEqual(A.recentExchanges(memory, at(12, 9, 3)).map(item => item.said), ['tre', 'quattro'], 'dopo 10 minuti uno scambio sparisce');
    assertEqual(A.recentExchanges(memory, at(12, 9, 30)), [], 'dopo mezz\'ora non resta niente');
  });

  /* ---------- Permessi ---------- */

  test('assistente: completare ed eliminare non sono mai automatici, con nessun permesso', () => {
    const task = make({ id: 'x', title: 'Fare la spesa' });
    [[false, false], [true, false], [false, true], [true, true]].forEach(([autoAdd, autoEdit]) => {
      const result = plan([task], [{ type: 'complete', task: 't1' }, { type: 'delete', task: 't1' }], { perms: { autoAdd, autoEdit } });
      assertEqual([result.auto, kinds(result.ask)], [[], ['complete', 'delete']], 'permessi ' + autoAdd + '/' + autoEdit);
      assertEqual(A.isAutomatic({ kind: 'complete' }, { autoAdd, autoEdit }) || A.isAutomatic({ kind: 'delete', correction: true }, { autoAdd, autoEdit }), false);
    });
  });

  test('assistente: aggiungere da solo solo con «Aggiungere da solo»; cambiare solo con «Cambiare da solo»', () => {
    const task = make({ id: 'p', title: 'Palestra', date: TODAY, time: '18:00' });
    const add = { type: 'add', title: 'Chiamare il medico', duration: 10, energy: 'low', date: TOMORROW, time: null };
    const move = { type: 'update', task: 't1', date: TOMORROW };
    assertEqual(kinds(plan([task], [add], { message: 'domani chiamare il medico' }).auto), ['add']);
    assertEqual(kinds(plan([task], [add], { message: 'domani chiamare il medico', perms: { autoAdd: false, autoEdit: true } }).ask), ['add']);
    assertEqual(kinds(plan([task], [move], { message: 'sposta la palestra a domani' }).ask), ['update']);
    const edited = plan([task], [move], { message: 'sposta la palestra a domani', perms: { autoAdd: false, autoEdit: true } });
    assertEqual([kinds(edited.auto), edited.auto[0].value.date, edited.auto[0].value.time], [['update'], TOMORROW, '18:00']);
  });

  test('assistente: durata ed energia mancanti prendono i valori del modulo; dati non validi si scartano', () => {
    const result = plan([], [
      { type: 'add', title: 'Comprare il pane', duration: null, energy: null, date: null, time: null },
      { type: 'add', title: '   ', duration: 10, energy: 'low', date: null, time: null },
      { type: 'add', title: 'Maratona', duration: 900, energy: 'high', date: null, time: null }
    ]);
    assertEqual(result.auto.map(entry => entry.value), [{ title: 'Comprare il pane', duration: 30, energy: 'medium', date: null, time: null, repeat: null }]);
    const none = plan([], [{ type: 'add', title: '', duration: 10, energy: 'low', date: null, time: null }]);
    assertEqual([none.auto, none.ask, none.say, none.modelSay], [[], [], A.TEXTS.failed, false], 'niente di valido: la frase di riserva');
  });

  test('assistente: azioni scartate dal server e nessuna azione rimasta → «Non ci sono riuscita»', () => {
    assertEqual(plan([], [], { extra: { say: 'Ho aggiunto «X».', dropped: 1 } }).say, A.TEXTS.failed);
    const asked = plan([], [], { extra: { say: 'Puoi ripetere?' } });
    assertEqual([asked.say, asked.modelSay], ['Puoi ripetere?', true], 'nessuna azione e niente scartato: la frase del modello');
  });

  /* ---------- «Dividi in passi» (P-009, passo 9.4) ---------- */

  const STEPS = ['Scrivere la scaletta', 'Preparare le slide', 'Provarla a voce'];
  const stepsAction = (task, steps = STEPS) => ({ type: 'steps', task, steps });
  const stepList = n => Array.from({ length: n }, (_, i) => ({ id: 'abcdefg' + i, title: 'Passo ' + i, done: i < 2 }));

  test('assistente: «Dividi in passi» manda solo titolo, durata ed energia, con la sigla t1', () => {
    const payload = A.buildStepsRequest({ title: '  Preparare   la presentazione ', duration: 120, energy: 'high' });
    assertEqual(payload, { kind: 'steps', tasks: [{ ref: 't1', title: 'Preparare la presentazione', duration: 120, energy: 'high', date: null, time: null }] });
    assertEqual(Object.keys(payload), ['kind', 'tasks'], 'niente ora, messaggio, memoria né ultima scelta');
    assertEqual(A.buildStepsRequest({ title: 'x'.repeat(200), duration: 30, energy: 'low' }).tasks[0].title.length, A.ASSISTANT.titleMax);
  });

  test('assistente: dalla risposta di «Dividi in passi» i passi di t1, ripuliti; con meno di 2 niente', () => {
    const answer = actions => ({ say: 'Ecco i passi.', context: null, actions, dropped: 0, left: 50 });
    assertEqual(A.stepsFrom(answer([stepsAction('t1', ['  Scrivere   la scaletta ', '', 42, 'P'.repeat(100), 'Provarla'])])),
      ['Scrivere la scaletta', 'P'.repeat(80), 'Provarla']);
    assertEqual(A.stepsFrom(answer([{ type: 'add', title: 'X' }, stepsAction('t2'), stepsAction('t1', ['Uno solo']), stepsAction('t1', ['A', 'B'])])),
      ['A', 'B'], 'la prima azione valida, solo per t1');
    assertEqual(A.stepsFrom(answer([stepsAction('t1', Array.from({ length: 12 }, (_, i) => 'Passo ' + (i + 1)))])).length, A.ASSISTANT.stepsMax);
    assertEqual(A.ASSISTANT.stepsMax, 8, 'come il server (passo 9.3)');
    for (const bad of [answer([]), answer([stepsAction('t1', 'Scrivere, provare')]), answer([stepsAction('t1', ['  ', 'Uno'])]), null, {}]) {
      assertEqual(A.stepsFrom(bad), null, JSON.stringify(bad));
    }
  });

  test('assistente: i passi proposti sono sempre una domanda, con qualunque permesso', () => {
    const task = make({ title: 'Preparare la presentazione' });
    let entry = null;
    for (const perms of [{ autoAdd: true, autoEdit: true }, { autoAdd: false, autoEdit: false }, ON]) {
      const result = plan([task], [stepsAction('t1')], { perms, extra: { say: 'Ecco i passi.' } });
      assertEqual([result.auto.length, result.ask.length, result.say], [0, 1, null], JSON.stringify(perms));
      entry = result.ask[0];
      assertEqual(entry, { kind: 'steps', taskId: task.id, title: 'Preparare la presentazione', steps: STEPS, existing: 0, auto: false });
    }
    assertEqual(A.isAutomatic({ kind: 'steps' }, { autoAdd: true, autoEdit: true }), false, 'decisione 6 di P-009');
    // Insieme ad altre azioni: le aggiunte seguono i permessi, i passi chiedono
    const both = plan([task], [{ type: 'add', title: 'Comprare il proiettore', duration: 20, energy: 'low', date: null, time: null }, stepsAction('t1')]);
    assertEqual([kinds(both.auto), kinds(both.ask)], [['add'], ['steps']]);
    assertEqual(A.askText(entry, TODAY), 'Ecco i passi per «Preparare la presentazione»:');
    assertEqual(A.confirmLabel(entry), 'Aggiungi i passi');
    assertEqual(A.recallReply({ ask: [entry] }, TODAY),
      'Ho proposto i passi per «Preparare la presentazione»: Scrivere la scaletta; Preparare le slide; Provarla a voce.',
      'nella memoria breve, con i titoli: «fanne di meno» sa di quali si parla');
  });

  test('assistente: con dei passi già scritti quelli proposti vanno dopo, fino a 10; con 10 lo dice Aura', () => {
    const eight = plan([make({ title: 'Trasloco', steps: stepList(8) })], [stepsAction('t1')]);
    assertEqual([eight.ask[0].steps, eight.ask[0].existing], [STEPS.slice(0, 2), 8], 'solo quelli che ci stanno');
    assertEqual(A.askText(eight.ask[0], TODAY), 'Ecco i passi per «Trasloco», dopo quelli che ha già:');
    const one = plan([make({ title: 'Cena', steps: stepList(1) })], [stepsAction('t1')]);
    assertEqual(A.askText(one.ask[0], TODAY), 'Ecco i passi per «Cena», dopo quello che ha già:');
    const full = plan([make({ title: 'Trasloco', steps: stepList(10) })], [stepsAction('t1')], { extra: { say: 'Ecco i passi.' } });
    assertEqual([full.ask, full.say, full.modelSay], [[], '«Trasloco» ha già 10 passi: per aggiungerne, togline qualcuno.', false]);
    const twelve = plan([make({ title: 'Trasloco', steps: stepList(12) })], [stepsAction('t1')]);
    assertEqual(twelve.say, '«Trasloco» ha già 12 passi: per aggiungerne, togline qualcuno.', 'dopo l\'unione di due dispositivi');
  });

  test('assistente: i passi proposti che l\'attività ha già non si ripetono', () => {
    const written = [{ id: 'abcdefg1', title: 'scrivere la  scaletta', done: true }];
    const some = plan([make({ title: 'Presentazione', steps: written })], [stepsAction('t1', ['Scrivere la scaletta', 'Preparare le slide', 'preparare le slide'])]);
    assertEqual([some.ask[0].steps, some.ask[0].existing], [['Preparare le slide'], 1], 'maiuscole e spazi a parte, e una volta sola');
    const same = plan([make({ title: 'Presentazione', steps: [...written, { id: 'abcdefg2', title: 'Preparare le slide', done: false }] })],
      [stepsAction('t1', ['Scrivere la scaletta', 'Preparare le slide'])], { extra: { say: 'Ecco i passi.' } });
    assertEqual([same.ask, same.say, same.modelSay], [[], '«Presentazione» ha già questi passi.', false]);
    assertEqual(Aura.steps.addable(['Uno', ' ', 'Due'], ['due', 'Tre', 42, '', 'tre', 'Quattro']), ['Tre', 'Quattro']);
    assertEqual(Aura.steps.addable(Array.from({ length: 9 }, (_, i) => 'Passo ' + i), ['A', 'B']), ['A'], 'fino a 10 in tutto');
    assertEqual(Aura.steps.addable(Array.from({ length: 9 }, (_, i) => 'Passo ' + i).concat(' '), ['A']), [], 'anche una riga vuota tiene il suo posto');
    assertEqual([Aura.steps.addable(null, null), Aura.steps.addable(Array(10).fill('X'), ['A'])], [[], []]);
  });

  test('assistente: passi per un\'attività che non c\'è, o meno di 2 passi: «Non ci sono riuscita»', () => {
    const task = make({ title: 'Pulire la cucina' });
    for (const action of [stepsAction('t2'), stepsAction('t1', ['Solo uno']), stepsAction('t1', ['  ', '']), stepsAction('t1', 'Lavare, asciugare'), { type: 'steps', steps: STEPS }]) {
      const result = plan([task], [action], { extra: { say: 'Ecco i passi.' } });
      assertEqual([result.ask, result.say, result.modelSay], [[], A.TEXTS.failed, false], JSON.stringify(action));
    }
    // Un'attività completata intanto: le sigle vengono dalla richiesta, ma i passi vanno solo a quelle da fare
    const refs = A.buildRequest([task], { kind: 'message', message: '', now: NOW, context: CHOICE }).refs;
    const after = A.planReply(reply([stepsAction('t1')]), { tasks: [{ ...task, done: true }], refs, perms: ON, now: NOW, message: '', memory: [], choice: CHOICE });
    assertEqual([after.ask, after.say], [[], A.TEXTS.failed]);
  });

  test('assistente: nella memoria breve i passi proposti diventano «steps t1»', () => {
    const a = make({ id: 'a' });
    const memory = A.addExchange([], { said: 'dividi in passi', reply: 'Ho proposto i passi…', did: [{ type: 'steps', taskId: 'a' }] }, NOW);
    const { payload } = A.buildRequest([a], { now: NOW, message: 'fanne di meno', context: CHOICE, memory });
    assertEqual(payload.recent[0].did, ['steps t1']);
  });

  test('assistente: «Aggiungi i passi» li mette dopo quelli che ci sono, fino a 10; «Annulla» li toglie', () => {
    const entry = { kind: 'steps', taskId: 'p', title: 'Presentazione', steps: STEPS, existing: 0 };
    const ok = A.applySteps([make({ id: 'p', title: 'Presentazione' })], entry);
    assertEqual([ok.status, ok.added, ok.before], ['ok', 3, null]);
    const steps = ok.tasks[0].steps;
    assertEqual(steps.map(step => [step.title, step.done]), STEPS.map(title => [title, false]));
    assert(steps.every(step => /^[A-Za-z0-9]{8}$/.test(step.id)) && new Set(steps.map(step => step.id)).size === 3, 'id nuovi, diversi');
    assertEqual(ok.after, steps);
    const back = A.undoSteps(ok.tasks, 'p', ok);
    assert(!('steps' in back[0]), 'senza il campo dei passi, come prima');
    // Dopo quelli già scritti, fino a 10; poi non ci stanno più
    const more = A.applySteps([make({ id: 'n', steps: stepList(9) })], { ...entry, taskId: 'n' });
    const nine = more.tasks[0].steps;
    assertEqual([more.added, nine.length, nine[9].title, nine[0].done, nine[0].id], [1, 10, 'Scrivere la scaletta', true, 'abcdefg0']);
    assertEqual(A.applySteps(more.tasks, { ...entry, taskId: 'n' }).status, 'full');
    assertEqual(A.applySteps(ok.tasks, entry).status, 'same', 'scritti intanto, anche dal foglio');
    const partly = A.applySteps([make({ id: 'p', steps: [{ id: 'abcdefgh', title: 'Preparare le slide', done: true }] })], entry);
    assertEqual(partly.after.map(step => step.title), ['Preparare le slide', 'Scrivere la scaletta', 'Provarla a voce']);
    assertEqual(A.undoSteps(more.tasks, 'n', more)[0].steps, stepList(9), 'tornano i 9 di prima');
    // Il campo vuoto resta vuoto con «Annulla» (per Aura.steps.recover)
    const filled = A.applySteps([make({ id: 'e', steps: [] })], { ...entry, taskId: 'e' });
    assertEqual(A.undoSteps(filled.tasks, 'e', filled)[0].steps, []);
    // «Annulla» solo se i passi sono ancora quelli lasciati e l'attività è da fare
    const checked = filled.tasks.map(task => Aura.steps.check(task, task.steps[0].id, true));
    assertEqual(A.undoSteps(checked, 'e', filled), null, 'una spunta data dopo');
    assertEqual(A.undoSteps(filled.tasks.map(task => ({ ...task, done: true })), 'e', filled), null, 'completata');
    assertEqual(A.undoSteps([], 'e', filled), null, 'eliminata');
    assertEqual(A.applySteps([make({ id: 'd', done: true })], { ...entry, taskId: 'd' }).status, 'gone');
    assertEqual(A.applySteps([], entry).status, 'gone');
  });

  /* ---------- Un'ora senza giorno, Siri, freni ---------- */

  test('assistente: un\'ora senza giorno la decide l\'app, come l\'aggiunta rapida', () => {
    const dentist = date => [{ type: 'add', title: 'Dentista', duration: 60, energy: 'medium', date, time: '15:00' }];
    const value = (date, nowAt) => {
      const result = plan([], dentist(date), { message: 'alle 3 dentista', at: nowAt });
      return [kinds(result.auto).concat(kinds(result.ask)).join(), (result.auto[0] || result.ask[0]).value.date];
    };
    assertEqual(value(null, NOW), ['add', TODAY], 'giorno vuoto: oggi');
    assertEqual(value(TODAY, NOW), ['add', TODAY], 'il modello mette oggi: vale la regola');
    assertEqual(value('2026-11-14', NOW), ['add:words', '2026-11-14'], 'il modello mette un altro giorno: chiede');
    // Alle 16 l'ora è passata: domani (vale per la dettatura di Siri come per un messaggio scritto).
    const late = plan([], dentist(TODAY), { message: 'alle 3 dentista', at: at(12, 16) });
    assertEqual([kinds(late.auto), late.auto[0].value.date], [['add'], TOMORROW]);
    const otherTime = plan([], [{ type: 'add', title: 'Dentista', duration: 60, energy: 'medium', date: null, time: '03:00' }], { message: 'alle 3 dentista' });
    assertEqual(kinds(otherTime.ask), ['add:words'], 'un\'ora diversa da quella delle regole: chiede');
  });

  test('assistente: per Siri «domani» si conta dalla dettatura; un giorno già passato chiede', () => {
    const add = date => [{ type: 'add', title: 'Dentista', duration: 30, energy: 'medium', date, time: '10:00' }];
    const lastNight = plan([], add(TODAY), { message: 'domani alle 10 dentista', at: at(11, 22) });
    assertEqual([kinds(lastNight.auto), lastNight.auto[0].value.date], [['add'], TODAY], 'dettata ieri sera: «domani» è oggi');
    const old = plan([], add('2026-11-11'), { message: 'domani alle 10 dentista', at: at(10, 20) });
    assertEqual(kinds(old.ask), ['add:past'], 'dettata due giorni fa: il giorno è passato, chiede');
  });

  test('assistente: freni — più di 3 azioni, stesso titolo nello stesso giorno, data passata', () => {
    const add = (title, date) => ({ type: 'add', title, duration: 15, energy: 'low', date, time: null });
    const four = plan([], [add('Uno', null), add('Due', null), add('Tre', null), add('Quattro', null)], { message: 'quattro cose' });
    assertEqual([four.auto.length, kinds(four.ask)], [0, ['add:many', 'add:many', 'add:many', 'add:many']]);
    const three = plan([], [add('Uno', null), add('Due', null), add('Tre', null)], { message: 'tre cose' });
    assertEqual(three.auto.length, 3, 'tre vanno ancora da sole');
    const existing = make({ title: 'Caffè con Anna', date: TOMORROW });
    const twin = plan([existing], [add('caffe con  anna', TOMORROW)], { message: 'domani caffè con Anna' });
    assertEqual(kinds(twin.ask), ['add:duplicate'], 'stesso titolo (senza accenti e maiuscole) nello stesso giorno');
    assertEqual(kinds(plan([existing], [add('Caffè con Anna', '2026-11-14')], { message: 'sabato caffè con Anna' }).auto), ['add'], 'un altro giorno va bene');
    assertEqual(kinds(plan([], [add('Doppia', null), add('Doppia', null)], { message: 'x' }).ask), ['add:duplicate'], 'doppione nella stessa risposta');
    assertEqual(kinds(plan([], [add('Ieri', '2026-11-11')]).ask), ['add:past']);
  });

  /* ---------- Correzioni ---------- */

  test('assistente: «no, facciamo alle 5» corregge da sola solo l\'attività appena aggiunta e non toccata', () => {
    const fields = { title: 'Chiamare il medico', duration: 10, energy: 'low', date: TOMORROW, time: '15:00' };
    const task = make({ id: 'med', ...fields });
    const memory = A.addExchange([], { said: 'domani alle 3 chiamare il medico', reply: 'Aggiunta', did: [{ type: 'add', taskId: 'med', after: fields }] }, at(12, 8, 57));
    const fix = [{ type: 'update', task: 't1', time: '17:00' }];
    const done = plan([task], fix, { message: 'no, facciamo alle 5', memory });
    assertEqual([kinds(done.auto), done.auto[0].correction, done.auto[0].value.date, done.auto[0].value.time], [['update'], true, TOMORROW, '17:00']);
    // Il modello mette anche oggi come giorno: l'utente non l'ha nominato, quindi resta domani.
    const withToday = plan([task], [{ type: 'update', task: 't1', date: TODAY, time: '17:00' }], { message: 'no, facciamo alle 5', memory });
    assertEqual([kinds(withToday.auto), withToday.auto[0].value.date], [['update'], TOMORROW]);
    const touched = plan([{ ...task, duration: 20 }], fix, { message: 'no, facciamo alle 5', memory });
    assertEqual(kinds(touched.ask), ['update'], 'toccata dall\'utente nel frattempo: chiede');
    assertEqual(kinds(plan([task], fix, { message: 'no, facciamo alle 5', memory, perms: { autoAdd: false, autoEdit: false } }).ask), ['update'], 'con «Aggiungere da solo» spento: chiede');
    const later = A.addExchange([], { said: 'x', reply: 'y', did: [{ type: 'add', taskId: 'med', after: fields }] }, at(12, 8, 45));
    assertEqual(kinds(plan([task], fix, { message: 'no, facciamo alle 5', memory: later }).ask), ['update'], 'più di 10 minuti fa: chiede');
    const other = make({ id: 'other', ...fields, title: 'Altra' });
    assertEqual(kinds(plan([other], fix, { message: 'no, facciamo alle 5', memory }).ask), ['update'], 'un\'attività che non ha aggiunto l\'assistente: chiede');
    // Seconda correzione di fila: vale l'ultimo stato lasciato dall'assistente.
    const moved = { ...fields, time: '17:00' };
    const twice = A.addExchange(memory, { said: 'no, alle 5', reply: 'Corretta', did: [{ type: 'update', taskId: 'med', after: moved }] }, at(12, 8, 58));
    assertEqual(kinds(plan([{ ...task, time: '17:00' }], [{ type: 'update', task: 't1', time: '18:00' }], { message: 'anzi alle 6', memory: twice }).auto), ['update']);
  });

  /* ---------- Correzioni senza nome: decide l'app, non il modello ---------- */

  // La lista delle misure con l'IA vera: il modello, invece dell'attività appena aggiunta, sposta spesso la riunione.
  const fieldsOf = ({ title, duration, energy, date, time }) => ({ title, duration, energy, date, time });
  const day = () => [
    make({ id: 'bol', title: 'Pagare la bolletta', duration: 15, energy: 'low', date: '2026-11-10' }),
    make({ id: 'riu', title: 'Riunione di lavoro', duration: 60, energy: 'high', date: TODAY, time: '09:00' }),
    make({ id: 'pal', title: 'Palestra', duration: 60, energy: 'high', date: TODAY, time: '18:00' }),
    make({ id: 'non', title: 'Chiamare la nonna', duration: 15, energy: 'low', date: TODAY }),
    make({ id: 'scr', title: 'Riordinare la scrivania' }),
    make({ id: 'mec', title: 'Portare la macchina dal meccanico', duration: 45, date: TOMORROW, time: '08:30' })
  ];
  const medico = () => make({ id: 'med', title: 'Chiamare il medico', duration: 20, energy: 'low', date: TOMORROW });
  const dentista = () => make({ id: 'den', title: 'Dentista', date: TODAY, time: '15:00' });
  const refFor = (tasks, id) => {
    const { refs } = A.buildRequest(tasks, { kind: 'message', message: '', now: NOW, context: CHOICE });
    return Object.keys(refs).find(ref => refs[ref] === id);
  };
  /** La memoria breve dopo un'aggiunta fatta dall'assistente tre minuti fa. */
  const afterAdd = (task, said) => A.addExchange([], { said, reply: A.recallDone({ type: 'add', title: task.title, after: fieldsOf(task) }, TODAY), did: [{ type: 'add', taskId: task.id, after: fieldsOf(task) }] }, at(12, 8, 57));
  /** Il modello risponde con una sola modifica sull'attività `id`; restituisce [dove finisce, automatica?, spostata dall'app?]. */
  function fix(tasks, id, change, options) {
    const result = plan(tasks, [{ type: 'update', task: refFor(tasks, id), ...change }], options);
    const entry = result.auto[0] || result.ask[0];
    return [result.auto.length + result.ask.length, entry.taskId, Boolean(result.auto.length), entry.redirected];
  }

  test('assistente: «no, facciamo alle 5» va all\'attività appena aggiunta, anche se il modello ne indica un\'altra', () => {
    const tasks = day().concat(medico());
    const memory = afterAdd(tasks[6], 'domani devo chiamare il medico');
    const wrong = plan(tasks, [{ type: 'update', task: refFor(tasks, 'riu'), time: '17:00' }], { message: 'no, facciamo alle 5', memory });
    assertEqual([wrong.ask, kinds(wrong.auto)], [[], ['update']], 'una sola azione, automatica');
    const entry = wrong.auto[0];
    assertEqual([entry.taskId, entry.redirected, entry.correction, entry.value.date, entry.value.time], ['med', true, true, TOMORROW, '17:00']);
    assertEqual(A.applyAuto(tasks, wrong.auto, { now: NOW }).tasks.find(task => task.id === 'riu').time, '09:00', 'la riunione non si muove');
    assertEqual(fix(tasks, 'med', { time: '17:00' }, { message: 'no, facciamo alle 5', memory }), [1, 'med', true, false], 'se il modello indica quella giusta non cambia niente');
    // Con «Cambiare da solo» acceso l'errore del modello veniva fatto: adesso no.
    assertEqual(fix(tasks, 'riu', { time: '17:00' }, { message: 'no, facciamo alle 5', memory, perms: { autoAdd: true, autoEdit: true } }), [1, 'med', true, true]);
    assertEqual(fix(tasks, 'riu', { time: '17:00' }, { message: 'no, facciamo alle 5', memory, perms: { autoAdd: false, autoEdit: false } }), [1, 'med', false, true], 'senza permessi: chiede, ma sull\'attività giusta');
    assertEqual(fix(tasks, 'riu', { time: '17:00' }, { message: 'facciamo verso le cinque', memory }), [1, 'med', true, true], 'l\'ora nuova scritta in lettere');
    // «Alle 5 e mezza»: l'ora nuova sono le 17:30, anche per le regole (P-011, passo 11.1), e non indica nessuna attività.
    const half = plan(tasks, [{ type: 'update', task: refFor(tasks, 'riu'), time: '17:30' }], { message: 'no, facciamo alle 5 e mezza', memory });
    assertEqual([half.ask.length, kinds(half.auto), half.auto[0].taskId, half.auto[0].redirected, half.auto[0].value.time], [0, ['update'], 'med', true, '17:30']);
    // «Poco dopo le 5»: per le regole sono le 17:00, quindi scatta il freno e l'app chiede: ma sull'attività giusta.
    const past = plan(tasks, [{ type: 'update', task: refFor(tasks, 'riu'), time: '17:10' }], { message: 'no, facciamo poco dopo le 5', memory });
    assertEqual([past.auto.length, kinds(past.ask), past.ask[0].taskId, past.ask[0].redirected, past.ask[0].value.time], [0, ['update:words'], 'med', true, '17:10']);
  });

  test('assistente: «anzi domani» va all\'attività appena aggiunta; il giorno nuovo non la indica', () => {
    const tasks = day().concat(dentista());
    const memory = afterAdd(tasks[6], 'alle 3 dentista');
    const wrong = plan(tasks, [{ type: 'update', task: refFor(tasks, 'riu'), date: TOMORROW }], { message: 'anzi domani', memory });
    assertEqual([kinds(wrong.auto), wrong.auto[0].taskId, wrong.auto[0].redirected, wrong.auto[0].value.date, wrong.auto[0].value.time], [['update'], 'den', true, TOMORROW, '15:00']);
    // Il modello indica un'attività che è già di domani: per lei non cambierebbe niente, ma la correzione va fatta lo stesso.
    assertEqual(fix(tasks, 'mec', { date: TOMORROW }, { message: 'anzi domani', memory }), [1, 'den', true, true]);
    assertEqual(fix(tasks, 'den', { date: TOMORROW }, { message: 'anzi domani', memory }), [1, 'den', true, false]);
  });

  test('assistente: se il messaggio indica l\'attività del modello (titolo, ora, giorno) resta la scelta del modello', () => {
    const tasks = day().concat(medico());
    const memory = afterAdd(tasks[6], 'domani devo chiamare il medico');
    assertEqual(fix(tasks, 'riu', { time: '17:00' }, { message: 'sposta quella delle 9 alle 5', memory }), [1, 'riu', false, false], '«quella delle 9»: la sua ora');
    assertEqual(fix(tasks, 'riu', { time: '17:00' }, { message: 'sposta la riunione alle 5', memory }), [1, 'riu', false, false], '«la riunione»: il suo titolo');
    assertEqual(fix(tasks, 'riu', { time: '17:00' }, { message: 'sposta le riunioni alle 17:00', memory }), [1, 'riu', false, false], 'anche al plurale');
    assertEqual(fix(tasks, 'pal', { time: '17:00' }, { message: 'sposta quella delle 6 alle 5', memory }), [1, 'pal', false, false], '«delle 6» sono anche le 18:00');
    assertEqual(fix(tasks, 'riu', { time: '17:00' }, { message: 'sposta quella delle nove alle cinque', memory }), [1, 'riu', false, false], 'ore scritte in lettere');
    assertEqual(fix(tasks, 'riu', { time: '09:30' }, { message: 'sposta quella delle 9 alle 9 e mezza', memory }), [1, 'riu', false, false], 'l\'ora nuova (9:30) non cancella «delle 9»');
    // «Quella di domani»: il giorno dell'attività del modello. Il lunedì è il giorno nuovo e non conta.
    const withDentist = day().concat(dentista());
    const dentistMemory = afterAdd(withDentist[6], 'alle 3 dentista');
    assertEqual(fix(withDentist, 'mec', { date: '2026-11-16' }, { message: 'sposta quella di domani a lunedì', memory: dentistMemory }), [1, 'mec', false, false]);
    assertEqual(fix(withDentist, 'riu', { date: '2026-11-16' }, { message: 'sposta quella di oggi a lunedì', memory: dentistMemory }), [1, 'riu', false, false], 'a parità di giorno resta il modello');
  });

  test('assistente: la correzione senza nome non scatta se l\'ultimo scambio non ha toccato una sola attività, o se il messaggio indica altro', () => {
    const tasks = day().concat(medico());
    const med = tasks[6];
    const memory = afterAdd(med, 'domani devo chiamare il medico');
    const said = { message: 'no, facciamo alle 5' };
    const stays = (list, options, why) => assertEqual(fix(list, 'riu', { time: '17:00' }, { ...said, ...options }), [1, 'riu', false, false], why);
    stays(tasks, {}, 'memoria breve vuota');
    const two = A.addExchange([], { said: 'x', reply: 'y', did: [{ type: 'add', taskId: 'med', after: fieldsOf(med) }, { type: 'ask', taskId: 'pal' }] }, at(12, 8, 57));
    stays(tasks, { memory: two }, 'l\'ultimo scambio ha toccato due attività');
    stays(tasks, { memory: A.addExchange(memory, { said: 'che tempo fa?', reply: 'Non lo so.', did: [] }, at(12, 8, 58)) }, 'l\'ultimo scambio non ha toccato niente');
    stays(tasks, { memory: A.addExchange([], { said: 'x', reply: 'y', did: [{ type: 'add', taskId: 'med', after: fieldsOf(med) }] }, at(12, 8, 45)) }, 'più di 10 minuti fa');
    stays(tasks.map(task => (task.id === 'med' ? { ...task, done: true, completedAt: NOW } : task)), { memory }, 'l\'attività dell\'ultimo scambio è già fatta');
    stays(tasks, { memory, message: 'sposta quella delle 7 alle 5' }, 'un\'ora che non è né dell\'una né dell\'altra');
    stays(tasks, { memory, message: 'sposta quella di ieri alle 5' }, 'un giorno che non è quello dell\'attività dell\'ultimo scambio');
    stays(tasks, { memory, message: 'sposta la palestra alle 5' }, 'il titolo di una terza attività');
    // Due modifiche nella stessa risposta: nessuna è «la» correzione.
    const both = plan(tasks, [{ type: 'update', task: refFor(tasks, 'riu'), time: '17:00' }, { type: 'update', task: refFor(tasks, 'pal'), time: '19:00' }], { ...said, memory });
    assertEqual(both.ask.map(entry => [entry.taskId, entry.redirected]), [['riu', false], ['pal', false]]);
    // Una parola che sta anche nel titolo dell'attività dell'ultimo scambio («chiamare») non indica la nonna.
    assertEqual(fix(tasks, 'riu', { time: '17:00' }, { memory, message: 'no, chiamalo alle 5' }), [1, 'med', true, true]);
    assertEqual(fix(tasks, 'non', { time: '17:00' }, { memory, message: 'no, chiamalo alle 5' }), [1, 'non', false, false], 'a parità resta la scelta del modello');
    assertEqual(fix(tasks, 'riu', { time: '17:00' }, { memory, message: 'no, alle 5: constructor toString' }), [1, 'med', true, true], 'parole strane non rompono niente');
    // L'ora e il giorno dell'attività dell'ultimo scambio la indicano: la correzione va lì.
    const timed = tasks.map(task => (task.id === 'med' ? { ...task, time: '15:00' } : task));
    assertEqual(fix(timed, 'riu', { time: '17:00' }, { memory: afterAdd(timed[6], 'domani alle 3 chiamare il medico'), message: 'sposta quella delle 3 alle 5' }), [1, 'med', true, true]);
    // Dopo una proposta («Ti propongo «Chiamare la nonna»»): la modifica va alla proposta, ma chiede, perché non l'ha aggiunta l'assistente.
    const proposed = A.addExchange([], { said: 'ho un quarto d\'ora', reply: 'Ti propongo «Chiamare la nonna».', did: [{ type: 'suggest', taskId: 'non' }] }, at(12, 8, 57));
    assertEqual(fix(tasks, 'riu', { time: '17:00' }, { memory: proposed, message: 'facciamo alle 5' }), [1, 'non', false, true]);
  });

  test('assistente: se il modello e le regole leggono un\'ora diversa, la domanda propone quella delle regole', () => {
    const tasks = day().concat(medico());
    const memory = afterAdd(tasks[6], 'domani devo chiamare il medico');
    /** Il modello mette `time` sull'attività `id`: restituisce [automatiche, domande, attività della domanda, ora proposta]. */
    const asked = (id, time, message, options) => {
      const result = plan(tasks, [{ type: 'update', task: refFor(tasks, id), time }], { message, memory, ...options });
      return [result.auto.length, kinds(result.ask), result.ask[0].taskId, result.ask[0].value.time];
    };
    // «Alle 6»: il modello scrive 06:00, le regole leggono 18:00. L'app chiede, e propone le 18:00.
    assertEqual(asked('med', '06:00', 'no, facciamo alle 6'), [0, ['update:words'], 'med', '18:00']);
    assertEqual(asked('riu', '06:00', 'no, facciamo alle 6'), [0, ['update:words'], 'med', '18:00'], 'anche quando il modello indica un\'altra attività');
    assertEqual(asked('med', '15:00', 'no, facciamo alle 5'), [0, ['update:words'], 'med', '17:00'], 'un\'altra ora del tutto: vale quella delle regole');
    assertEqual(asked('med', '06:00', 'no, facciamo alle 6', { perms: { autoAdd: true, autoEdit: true } }), [0, ['update:words'], 'med', '18:00'], 'resta una domanda con ogni permesso');
    // «Alle 5 e mezza» e «alle 5 meno un quarto» le regole le leggono (P-011, passo 11.1): d'accordo con il modello niente
    // domanda, e se lui scrive la mattina l'app propone il pomeriggio.
    assertEqual(asked('med', '05:30', 'no, facciamo alle 5 e mezza'), [0, ['update:words'], 'med', '17:30']);
    assertEqual(asked('med', '04:45', 'no, alle 5 meno un quarto'), [0, ['update:words'], 'med', '16:45']);
    assertEqual(['17:30', '16:45'].map((time, i) => {
      const { auto, ask } = plan(tasks, [{ type: 'update', task: refFor(tasks, 'med'), time }], { message: ['no, facciamo alle 5 e mezza', 'no, alle 5 meno un quarto'][i], memory });
      return [kinds(auto), ask.length, auto[0].taskId, auto[0].value.time];
    }), [[['update'], 0, 'med', '17:30'], [['update'], 0, 'med', '16:45']]);
    // I minuti che le regole non leggono restano quelli del modello, nella metà del giorno delle regole.
    assertEqual(asked('med', '17:10', 'no, facciamo poco dopo le 5'), [0, ['update:words'], 'med', '17:10']);
    assertEqual(asked('med', '05:10', 'no, facciamo poco dopo le 5'), [0, ['update:words'], 'med', '17:10']);
    // Togliere l'ora non è un'ora letta in un altro modo: la domanda resta quella del modello.
    const removal = plan(tasks, [{ type: 'update', task: refFor(tasks, 'pal'), time: null }], { message: 'alle 6 togli l\'ora alla palestra' });
    assertEqual([kinds(removal.ask), removal.ask[0].taskId, removal.ask[0].value.time], [['update:words'], 'pal', null]);
    // Un'aggiunta: stessa regola, e senza un giorno detto il giorno segue l'ora delle regole (alle 9:00, le 18:00 sono di oggi).
    const add = time => plan([], [{ type: 'add', title: 'Dentista', duration: 30, energy: 'medium', date: null, time }], { message: 'alle 6 dentista' });
    assertEqual([add('06:00').auto.length, kinds(add('06:00').ask), add('06:00').ask[0].value.date, add('06:00').ask[0].value.time], [0, ['add:words'], TODAY, '18:00']);
    assertEqual([kinds(add(null).ask), add(null).ask[0].value.time], [['add:words'], '18:00'], 'il modello non ha letto l\'ora: vale quella delle regole');
    assertEqual(kinds(add('18:00').auto), ['add'], 'stessa ora per tutti e due: nessun freno');
  });

  test('assistente: l\'ora che le regole scelgono da «domani mattina» non è detta: vale solo se il modello non ne dà una', () => {
    const add = (time, message) => {
      const result = plan([], [{ type: 'add', title: 'Spesa', duration: 30, energy: 'medium', date: TOMORROW, time }], { message });
      const entry = result.auto[0] || result.ask[0];
      return [kinds(result.auto).concat(kinds(result.ask)).join(), entry.value.date, entry.value.time];
    };
    assertEqual(add(null, 'domani mattina spesa'), ['add', TOMORROW, '09:00'], 'il modello non dà un\'ora: quella delle regole');
    assertEqual(add('10:00', 'domani mattina spesa'), ['add', TOMORROW, '10:00'], 'il modello ne dà una: vale la sua, senza domande');
    assertEqual(add('07:00', 'domani mattina alle 7 spesa'), ['add', TOMORROW, '07:00']);
    assertEqual(add('19:00', 'domani mattina alle 7 spesa'), ['add:words', TOMORROW, '07:00'], 'un\'ora detta frena come sempre');
    const tasks = day();
    const moved = plan(tasks, [{ type: 'update', task: refFor(tasks, 'pal'), date: TOMORROW, time: '10:00' }], { message: 'sposta la palestra a domani mattina', perms: { autoAdd: true, autoEdit: true } });
    assertEqual([kinds(moved.auto), moved.ask.length, moved.auto[0].value.date, moved.auto[0].value.time], [['update'], 0, TOMORROW, '10:00'], 'anche per una modifica');
  });

  test('assistente: se il modello e le regole leggono un giorno diverso, la domanda propone quello delle regole', () => {
    const ALL = { autoAdd: true, autoEdit: true };
    const SATURDAY = '2026-11-14';
    const SUNDAY = '2026-11-15';
    // Un'aggiunta. «Sabato dentista»: il modello scrive domenica, le regole leggono sabato. L'app chiede, e propone sabato.
    const add = (date, message, perms) => {
      const result = plan([], [{ type: 'add', title: 'Dentista', duration: 30, energy: 'medium', date, time: null }], { message, perms });
      const entry = result.auto[0] || result.ask[0];
      return [result.auto.length, kinds(result.ask), entry.value.date];
    };
    assertEqual(add(SUNDAY, 'sabato dentista'), [0, ['add:words'], SATURDAY]);
    assertEqual(add(SUNDAY, 'sabato dentista', ALL), [0, ['add:words'], SATURDAY], 'resta una domanda con ogni permesso');
    assertEqual(add(null, 'domani dentista'), [0, ['add:words'], TOMORROW], 'il modello non ha letto il giorno: vale quello delle regole');
    assertEqual(add(SATURDAY, 'sabato dentista'), [1, [], SATURDAY], 'stesso giorno per tutti e due: nessun freno');
    assertEqual(A.askText(plan([], [{ type: 'add', title: 'Dentista', duration: 30, energy: 'medium', date: SUNDAY, time: null }], { message: 'sabato dentista' }).ask[0], TODAY),
      'Aggiungo «Dentista» · sab 14 nov?');
    // «La settimana prossima»: per le regole è il lunedì, ma l'hanno scelto loro (P-011, passo 11.1). Va bene se il modello
    // dice lo stesso giorno o nessuno; un altro giorno resta il suo, sempre come domanda.
    assertEqual(add('2026-11-19', 'la settimana prossima dentista', ALL), [0, ['add:words'], '2026-11-19']);
    assertEqual(add('2026-11-16', 'la settimana prossima dentista'), [1, [], '2026-11-16']);
    assertEqual(add(null, 'la settimana prossima dentista'), [1, [], '2026-11-16']);

    // Una modifica: stessa regola. L'ora dell'attività non si tocca.
    const tasks = day();
    const move = (id, date, message, perms) => {
      const result = plan(tasks, [{ type: 'update', task: refFor(tasks, id), date }], { message, perms });
      const entry = result.auto[0] || result.ask[0];
      return [result.auto.length, kinds(result.ask), entry.taskId, entry.value.date, entry.value.time];
    };
    assertEqual(move('pal', SUNDAY, 'sposta la palestra a sabato'), [0, ['update:words'], 'pal', SATURDAY, '18:00']);
    assertEqual(move('pal', SUNDAY, 'sposta la palestra a sabato', ALL), [0, ['update:words'], 'pal', SATURDAY, '18:00'], 'resta una domanda con ogni permesso');
    assertEqual(move('pal', SATURDAY, 'sposta la palestra a sabato', ALL), [1, [], 'pal', SATURDAY, '18:00'], 'stesso giorno per tutti e due: nessun freno');
    assertEqual(move('mec', TOMORROW, 'sposta il meccanico a sabato'), [0, ['update:words'], 'mec', SATURDAY, '08:30'], 'il modello lascia il giorno che c\'è: vale quello delle regole');
    assertEqual(move('pal', '2026-11-19', 'sposta la palestra alla settimana prossima', ALL), [0, ['update:words'], 'pal', '2026-11-19', '18:00'], 'nessun giorno detto: resta quello del modello');
    // Togliere il giorno non è un giorno letto in un altro modo: la domanda resta quella del modello.
    const removal = plan(tasks, [{ type: 'update', task: refFor(tasks, 'pal'), date: null }], { message: 'domani togli il giorno alla palestra', perms: ALL });
    assertEqual([removal.auto.length, kinds(removal.ask), removal.ask[0].value.date, A.askText(removal.ask[0], TODAY)], [0, ['update:words'], null, 'Tolgo il giorno a «Palestra»?']);
    // Una correzione sull'attività appena aggiunta sarebbe automatica: con due giorni diversi no.
    const withDoctor = day().concat(medico());
    const memory = afterAdd(withDoctor[6], 'domani devo chiamare il medico');
    const fixed = plan(withDoctor, [{ type: 'update', task: refFor(withDoctor, 'med'), date: SUNDAY }], { message: 'no, facciamo sabato', memory });
    assertEqual([fixed.auto.length, kinds(fixed.ask), fixed.ask[0].taskId, fixed.ask[0].value.date], [0, ['update:words'], 'med', SATURDAY]);
  });

  test('assistente: se le regole leggono l\'ora o il giorno che l\'attività ha già, la domanda propone il valore del modello', () => {
    const ALL = { autoAdd: true, autoEdit: true };
    const tasks = day().concat(make({ id: 'cen', title: 'Cena con Anna', duration: 90, date: TODAY, time: '21:00' }));
    /** Il modello mette `change` sull'attività `id`: restituisce [automatiche, domande, attività, giorno, ora, frase della domanda]. */
    const asked = (id, change, message, perms) => {
      const result = plan(tasks, [{ type: 'update', task: refFor(tasks, id), ...change }], { message, perms });
      const entry = result.ask[0];
      return [result.auto.length, kinds(result.ask), entry.taskId, entry.value.date, entry.value.time, A.askText(entry, TODAY)];
    };
    // «Sposta la riunione dalle 9 alle 5»: le regole leggono la prima ora, le 9:00, che la riunione ha già.
    // Prima Aura rispondeva «è già così»; adesso chiede, con l'ora del modello.
    assertEqual(asked('riu', { time: '17:00' }, 'sposta la riunione dalle 9 alle 5'),
      [0, ['update:words'], 'riu', TODAY, '17:00', 'Sposto «Riunione di lavoro» a oggi alle 17:00?']);
    assertEqual(asked('riu', { time: '17:00' }, 'sposta la riunione dalle 9 alle 5', ALL).slice(0, 2), [0, ['update:words']], 'mai automatica, con nessun permesso');
    assertEqual(asked('riu', { time: '10:00' }, 'sposta la riunione dalle 9 alle 10', ALL).slice(0, 5), [0, ['update:words'], 'riu', TODAY, '10:00'], 'un\'ora dopo');
    // Mattina e pomeriggio. «Dalle 6» per le regole sono le 18:00, l'ora della palestra.
    assertEqual(asked('pal', { time: '19:00' }, 'sposta la palestra dalle 6 alle 7', ALL).slice(0, 5), [0, ['update:words'], 'pal', TODAY, '19:00']);
    // «Dalle 9» per le regole sono le 9:00, ma la cena è alle 21:00: la frase dice la stessa ora, nell'altra metà del giorno.
    assertEqual(asked('cen', { time: '22:00' }, 'sposta la cena dalle 9 alle 10', ALL).slice(0, 5), [0, ['update:words'], 'cen', TODAY, '22:00']);
    // Il modello scrive l'ora nuova di mattina (05:00): la domanda mostra la sua proposta così com'è, e per questo chiede.
    assertEqual(asked('riu', { time: '05:00' }, 'sposta la riunione dalle 9 alle 5', ALL).slice(0, 5), [0, ['update:words'], 'riu', TODAY, '05:00']);
    // Se l'ora letta dalle regole NON è quella dell'attività, vale ancora quella delle regole.
    assertEqual(asked('riu', { time: '15:00' }, 'sposta la riunione alle 5', ALL).slice(0, 5), [0, ['update:words'], 'riu', TODAY, '17:00']);
    assertEqual(asked('cen', { time: '22:00' }, 'sposta la cena dalle 17 alle 10', ALL).slice(0, 5), [0, ['update:words'], 'cen', TODAY, '17:00'], '«dalle 17» non sono le 21:00 della cena');
    // La stessa ora letta in due modi resta «è già così», come prima («facciamo alle 6», palestra già alle 18:00).
    const already = plan(tasks, [{ type: 'update', task: refFor(tasks, 'pal'), time: '06:00' }], { message: 'facciamo la palestra alle 6', perms: ALL });
    assertEqual([already.auto, already.ask, already.say], [[], [], '«Palestra» è già così.']);

    // Giorni uguali. «Sposta quella di domani a lunedì»: le regole leggono «domani», il giorno che il meccanico ha già.
    assertEqual(asked('mec', { date: '2026-11-16' }, 'sposta quella di domani a lunedì'),
      [0, ['update:words'], 'mec', '2026-11-16', '08:30', 'Sposto «Portare la macchina dal meccanico» a lun 16 nov alle 08:30?']);
    assertEqual(asked('mec', { date: '2026-11-16' }, 'sposta quella di domani a lunedì', ALL).slice(0, 2), [0, ['update:words']], 'mai automatica, con nessun permesso');
    assertEqual(asked('riu', { date: '2026-11-16' }, 'sposta la riunione da oggi a lunedì', ALL).slice(0, 4), [0, ['update:words'], 'riu', '2026-11-16']);
    // «Quella di martedì» per le regole è martedì prossimo (17/11); la bolletta è di martedì scorso (10/11): è lo stesso giorno detto.
    assertEqual(asked('bol', { date: TOMORROW }, 'sposta quella di martedì a venerdì', ALL).slice(0, 4), [0, ['update:words'], 'bol', TOMORROW]);
    // «Dalle 8 e mezza alle 10» per le regole comincia alle 8:30, che è già l'ora del meccanico: vale il modello.
    assertEqual(asked('mec', { time: '10:00' }, 'sposta il meccanico dalle 8 e mezza alle 10', ALL).slice(0, 5), [0, ['update:words'], 'mec', TOMORROW, '10:00']);
    // Giorno e ora insieme: «domani» e «alle 8 e mezza» sono già quelli del meccanico, vale il modello per tutti e due.
    assertEqual(asked('mec', { date: '2026-11-16', time: '10:00' }, 'sposta quella di domani alle 8 e mezza a lunedì alle 10', ALL).slice(0, 5), [0, ['update:words'], 'mec', '2026-11-16', '10:00']);
    // Tutti d'accordo sul giorno che c'è già: niente da cambiare.
    const sameDay = plan(tasks, [{ type: 'update', task: refFor(tasks, 'mec'), date: TOMORROW }], { message: 'sposta il meccanico a domani', perms: ALL });
    assertEqual([sameDay.auto, sameDay.ask, sameDay.say], [[], [], '«Portare la macchina dal meccanico» è già così.']);
  });

  test('assistente: una modifica che non cambia niente si ignora; il titolo non cambia mai', () => {
    const task = make({ id: 'p', title: 'Palestra', date: TODAY, time: '18:00' });
    const same = plan([task], [{ type: 'update', task: 't1', time: '18:00' }], { perms: { autoAdd: true, autoEdit: true } });
    assertEqual([same.auto, same.ask], [[], []]);
    assertEqual([same.say, same.modelSay], ['«Palestra» è già così.', false], 'lo dice l\'app, non la frase del modello («Ho spostato…»)');
    // «Alle 6» su un'attività che è già alle 18:00: il modello scrive 06:00, ma per le regole non c'è niente da cambiare.
    const already = plan([task], [{ type: 'update', task: 't1', time: '06:00' }], { message: 'facciamo alle 6', perms: { autoAdd: true, autoEdit: true } });
    assertEqual([already.auto, already.ask, already.say], [[], [], '«Palestra» è già così.']);
    const titled = plan([task], [{ type: 'update', task: 't1', title: 'Altro', duration: 45 }], { perms: { autoAdd: true, autoEdit: true } });
    assertEqual(titled.auto[0].value.title, 'Palestra');
    assertEqual(plan([task], [{ type: 'update', task: 't1', time: null }], { perms: { autoAdd: true, autoEdit: true } }).auto[0].value, { title: 'Palestra', duration: 30, energy: 'medium', date: TODAY, time: null, repeat: null }, 'togliere l\'ora');
  });

  /* ---------- Proposte ---------- */

  test('assistente: la proposta dell\'IA vale se è tra TUTTE le candidate delle regole, sempre con lo stesso esito', () => {
    const list = [make({ id: 'a', duration: 10 }), make({ id: 'b', duration: 20 }), make({ id: 'c', duration: 25 }), make({ id: 'd', duration: 30 }),
      make({ id: 'domani', date: TOMORROW }), make({ id: 'lunga', duration: 50 })];
    const suggestOf = ref => plan(list, [{ type: 'suggest', task: ref, reason: 'È breve', alternatives: [] }], { extra: { say: 'Ti propongo questa:' } });
    for (let i = 0; i < 10; i++) assertEqual(suggestOf('t4').proposal, { taskId: 'd', reason: 'È breve' }, 'anche fuori dalle prime tre');
    const lower = plan(list, [{ type: 'suggest', task: 't1', reason: 'è breve e ti sblocca', alternatives: [] }]);
    assertEqual(lower.proposal.reason, 'È breve e ti sblocca', 'il motivo del modello comincia con la maiuscola');
    const later = suggestOf('t6');
    assertEqual(later.proposal.taskId === 'domani', false, 'un\'attività di domani non si propone');
    assertEqual(later.say.startsWith('Ti propongo «'), true, 'la frase dice la proposta delle regole, non quella del modello');
    const long = suggestOf('t5');
    assertEqual(long.proposal.taskId === 'lunga', false, 'non sta nei 30 minuti');
    const said = plan(list, [{ type: 'suggest', task: 't5', reason: '', alternatives: [] }], { extra: { context: { minutes: 60, energy: null } } });
    assertEqual([said.proposal, said.context], [{ taskId: 'lunga', reason: null }, { use: { minutes: 60, energy: 'medium' }, save: { minutes: 60, energy: 'medium' } }],
      'con i minuti detti nel messaggio');
  });

  test('assistente: i minuti detti valgono così come sono; nelle preferenze la scelta più vicina per difetto', () => {
    assertEqual([A.chipFor(40), A.chipFor(5), A.chipFor(90), A.chipFor(119), A.chipFor(150)], [30, 10, 90, 90, null]);
    assertEqual(A.contextOf({ minutes: 40, energy: 'low' }, CHOICE), { use: { minutes: 40, energy: 'low' }, save: { minutes: 30, energy: 'low' } });
    assertEqual(A.contextOf({ minutes: null, energy: 'high' }, { minutes: null, energy: 'low' }), { use: { minutes: null, energy: 'high' }, save: { minutes: null, energy: 'high' } });
    assertEqual(A.contextOf(null, CHOICE), null);
  });

  /* ---------- Applicare e annullare ---------- */

  test('assistente: applica, registra e annulla finché l\'attività non è cambiata', () => {
    const gym = make({ id: 'p', title: 'Palestra', date: TODAY, time: '18:00' });
    const result = plan([gym], [
      { type: 'add', title: 'Chiamare il medico', duration: 10, energy: 'low', date: TOMORROW, time: null },
      { type: 'update', task: 't1', date: TOMORROW }
    ], { message: 'x', perms: { autoAdd: true, autoEdit: true } });
    const applied = A.applyAuto([gym], result.auto, { now: NOW, origin: 'text', said: 'x' });
    assertEqual(applied.tasks.length, 2);
    assertEqual(applied.log.map(entry => [entry.type, entry.title, entry.origin, entry.after.date]), [['add', 'Chiamare il medico', 'text', TOMORROW], ['update', 'Palestra', 'text', TOMORROW]]);
    assertEqual(applied.did.map(entry => entry.type), ['add', 'update']);
    assert(applied.log.every(entry => A.canUndo(applied.tasks, entry)));
    const undo = A.undoEntries(applied.tasks, applied.log);
    assertEqual([undo.tasks, undo.undone.length], [[gym], 2], 'tutto come prima');
    // Cambiata dall'utente dopo: non si annulla più (e nemmeno completata).
    const added = applied.tasks.find(task => task.title === 'Chiamare il medico');
    const changed = applied.tasks.map(task => (task === added ? { ...task, duration: 25 } : task));
    assertEqual(A.canUndo(changed, applied.log[0]), false);
    assertEqual(A.canUndo(applied.tasks.map(task => (task === added ? { ...task, done: true } : task)), applied.log[0]), false);
    assertEqual(A.canUndo(applied.tasks, { ...applied.log[0], undone: true }), false, 'già annullata');
    assertEqual(A.undoEntries(changed, applied.log).undone, [applied.log[1].id], 'si annulla solo ciò che si può');
  });

  test('assistente: l\'elenco tiene le ultime 50 azioni degli ultimi 30 giorni, la più recente in cima', () => {
    const entry = (id, ms) => ({ id, at: ms });
    let log = [];
    for (let i = 0; i < 60; i++) log = A.addToLog(log, [entry('e' + i, NOW - (60 - i) * 1000)], NOW);
    assertEqual([log.length, log[0].id, log[49].id], [50, 'e59', 'e10']);
    assertEqual(A.pruneLog([entry('vecchia', NOW - 31 * 86400000), entry('nuova', NOW)], NOW).map(item => item.id), ['nuova']);
    assertEqual(A.markUndone([{ id: 'x', undone: false }, { id: 'y', undone: false }], ['y']).map(item => item.undone), [false, true]);
  });

  /* ---------- Frasi scritte dall'app ---------- */

  test('assistente: le frasi di Claude valgono come quelle di Siri, con «Da Claude» negli avvisi e nell\'elenco', () => {
    const add = { type: 'add', title: 'Chiamare il medico', before: null, after: { title: 'Chiamare il medico', duration: 10, energy: 'low', date: TOMORROW, time: null, repeat: null } };
    const dentist = { ...add, title: 'Dentista', after: { ...add.after, title: 'Dentista', time: '10:00' } };
    assertEqual(A.summarizeDone([dentist], TODAY, 'claude'), 'Da Claude: aggiunta «Dentista» · Domani alle 10:00');
    assertEqual(A.summarizeDone([add, add], TODAY, 'claude'), 'Da Claude: aggiunte 2 attività');
    assertEqual(A.summarizeDone([add, dentist], TODAY, 'inbox'), 'Da Siri e da Claude: aggiunte 2 attività');
    assertEqual(A.summarizeDone([dentist], TODAY, 'siri'), 'Da Siri: aggiunta «Dentista» · Domani alle 10:00', 'Siri come prima');
    // Da dove vengono le frasi gestite insieme
    assertEqual(A.inboxOrigin(['siri', 'siri']), 'siri');
    assertEqual(A.inboxOrigin(['claude', 'claude']), 'claude');
    assertEqual(A.inboxOrigin(['claude', 'siri', 'claude']), 'inbox');
    assertEqual(A.inboxOrigin([]), 'siri');
    assertEqual(A.fromPrefix('claude') + 'serve un tuo tocco.', 'Da Claude: serve un tuo tocco.');
    assertEqual(A.fromPrefix('inbox') + 'serve un tuo tocco.', 'Da Siri e da Claude: serve un tuo tocco.');
    assertEqual([A.fromPrefix('text'), A.fromPrefix('voice'), A.fromPrefix(undefined)], ['', '', '']);
    // Le azioni fatte per una frase di Claude restano nell'elenco «Cosa ha fatto l'assistente», con la loro origine
    const result = plan([], [{ type: 'add', title: 'Comprare il latte', duration: 15, energy: 'low', date: TOMORROW, time: null }], { message: 'Comprare il latte domani' });
    const applied = A.applyAuto([], result.auto, { now: NOW, origin: 'claude', said: 'Comprare il latte domani' });
    assertEqual(applied.log.map(entry => [entry.type, entry.origin, entry.said]), [['add', 'claude', 'Comprare il latte domani']]);
    assertEqual(A.sanitizeStore({ log: applied.log }).log, applied.log, 'origine «claude» valida, salvata e riletta');
  });

  test('assistente: le frasi delle azioni le scrive l\'app, dai dati veri', () => {
    const fields = { title: 'Palestra', duration: 60, energy: 'high', date: TODAY, time: '18:00' };
    const add = { type: 'add', title: 'Chiamare il medico', before: null, after: { title: 'Chiamare il medico', duration: 10, energy: 'low', date: TOMORROW, time: null } };
    assertEqual(A.describeDone(add, TODAY), 'Aggiunta: Chiamare il medico · Domani');
    assertEqual(A.describeDone({ type: 'correct', title: 'Chiamare il medico', before: add.after, after: { ...add.after, time: '17:00' } }, TODAY), 'Corretta: Chiamare il medico · Domani alle 17:00');
    assertEqual(A.describeDone({ type: 'update', title: 'Palestra', before: fields, after: { ...fields, duration: 45, energy: 'medium' } }, TODAY), 'Cambiata: Palestra · 45 min, energia media');
    assertEqual(A.summarizeDone([add], TODAY, 'text'), 'Aggiunta: Chiamare il medico · Domani');
    assertEqual(A.summarizeDone([{ ...add, title: 'Dentista', after: { ...add.after, time: '10:00' } }], TODAY, 'siri'), 'Da Siri: aggiunta «Dentista» · Domani alle 10:00');
    assertEqual(A.summarizeDone([add, add, add], TODAY, 'siri'), 'Da Siri: aggiunte 3 attività');
    assertEqual(A.summarizeDone([add, add, { type: 'update', title: 'Palestra', before: fields, after: { ...fields, date: TOMORROW } }], TODAY, 'text'), 'Aggiunte 2 attività e cambiata 1');
    const move = { kind: 'update', title: 'Palestra', before: fields, value: { ...fields, date: TOMORROW } };
    // Per la memoria breve le stesse azioni sono frasi intere, scritte come quelle del modello.
    const corrected = { type: 'correct', title: 'Chiamare il medico', before: add.after, after: { ...add.after, time: '17:00' } };
    const changed = { type: 'update', title: 'Palestra', before: fields, after: { ...fields, duration: 45, energy: 'medium' } };
    assertEqual(A.recallDone(add, TODAY), 'Ho aggiunto «Chiamare il medico» per domani.');
    assertEqual(A.recallDone({ ...add, after: { ...add.after, time: '15:00' } }, TODAY), 'Ho aggiunto «Chiamare il medico» per domani alle 15:00.');
    assertEqual(A.recallDone({ ...add, after: { ...add.after, date: null } }, TODAY), 'Ho aggiunto «Chiamare il medico».');
    assertEqual(A.recallDone(corrected, TODAY), 'Ho spostato «Chiamare il medico» a domani alle 17:00.');
    assertEqual(A.recallDone(changed, TODAY), 'Ho cambiato «Palestra»: 45 min, energia media.');
    assertEqual(A.recallDone({ ...changed, after: { ...fields, time: null } }, TODAY), 'Ho tolto l\'ora a «Palestra».');
    assertEqual(A.recallDone({ ...changed, after: { ...fields, date: null, time: null } }, TODAY), 'Ho tolto il giorno a «Palestra».');
    assertEqual(A.recallReply({ log: [add], ask: [move] }, TODAY), 'Ho aggiunto «Chiamare il medico» per domani. Sposto «Palestra» a domani alle 18:00?');
    assertEqual(A.recallReply({ say: ' Ti propongo «Palestra». ' }, TODAY), 'Ti propongo «Palestra».', 'senza azioni resta la frase');
    assertEqual(A.recallReply({}, TODAY), '');
    assertEqual([A.askText(move, TODAY), A.confirmLabel(move)], ['Sposto «Palestra» a domani alle 18:00?', 'Sposta']);
    assertEqual(A.askText({ ...move, value: { ...fields, time: null } }, TODAY), 'Tolgo l\'ora a «Palestra»?');
    assertEqual(A.askText({ ...move, value: { ...fields, duration: 45 } }, TODAY), 'Cambio «Palestra»: 45 min?');
    assertEqual([A.askText({ kind: 'complete', title: 'Fare la spesa' }), A.confirmLabel({ kind: 'complete' })], ['Segno «Fare la spesa» come fatta?', 'Fatto']);
    assertEqual([A.askText({ kind: 'delete', title: 'Riunione' }), A.confirmLabel({ kind: 'delete' })], ['Elimino «Riunione»?', 'Elimina']);
    assertEqual(A.askText({ kind: 'add', title: 'Dentista', value: { ...fields, title: 'Dentista', time: null }, brake: 'duplicate' }, TODAY), 'C\'è già «Dentista» · Oggi: la aggiungo lo stesso?');
    assertEqual(A.askText({ kind: 'add', title: 'Dentista', value: { ...fields, title: 'Dentista', date: '2026-11-11', time: null }, brake: 'past' }, TODAY), '«Dentista» sarebbe per ieri, che è passato: la aggiungo lo stesso?');
  });

  /* ---------- Quanto prima avvisare (P-011, passo 11.3) ---------- */

  const DENTIST = { type: 'add', title: 'Dentista', duration: 30, energy: 'medium', date: TOMORROW, time: '15:00' };

  test('assistente: l\'avviso chiesto con un\'attività nuova lo leggono le regole, e la frase di Aura lo dice', () => {
    const said = 'Dentista domani alle 15, avvisami un\'ora prima';
    const add = plan([], [DENTIST], { message: said }).auto[0];
    assertEqual([add.value.title, add.value.date, add.value.time, add.value.lead, add.value.alerts], ['Dentista', TOMORROW, '15:00', 60, undefined]);
    const { tasks, log } = A.applyAuto([], [add], { now: NOW, said });
    assertEqual(tasks[0].lead, 60);
    assertEqual(A.describeDone(log[0], TODAY), 'Aggiunta: Dentista · Domani alle 15:00, avviso un\'ora prima');
    assertEqual(A.recallDone(log[0], TODAY), 'Ho aggiunto «Dentista» per domani alle 15:00, avviso un\'ora prima.', 'così la dice anche a voce');
    assertEqual([A.setsAlert(log[0]), A.setsAlert(add)], [true, true]);
    assertEqual(A.sanitizeStore({ log }).log, log, 'la riga salvata tiene l\'avviso');
    assertEqual(A.undoEntries(tasks, log).tasks, [], '«Annulla» la toglie');

    const two = plan([], [DENTIST], { message: 'Dentista domani alle 15, avvisami due volte, un giorno prima e un\'ora prima', perms: {} }).ask[0];
    assertEqual([two.value.lead, two.value.alerts], [1440, 2]);
    assertEqual(A.askText(two, TODAY), 'Aggiungo «Dentista» · Domani alle 15:00, avvisi un giorno prima e un\'ora prima?');
    assertEqual(plan([], [{ ...DENTIST, title: 'Dentista, avvisami un\'ora prima' }], { message: said }).auto[0].title, 'Dentista', 'il modello ha lasciato la richiesta nel titolo');
    assertEqual(plan([], [{ ...DENTIST, title: 'Visita dal dentista' }], { message: said }).auto[0].title, 'Visita dal dentista', 'altrimenti il titolo è il suo');
    const plain = plan([], [DENTIST], { message: 'Dentista domani alle 15' }).auto[0];
    assert(!('lead' in plain.value) && !('alerts' in plain.value) && !A.setsAlert(plain), 'senza richiesta, gli avvisi di sempre');
    assertEqual(plan([], [{ ...DENTIST, time: '14:00' }], { message: said }).ask[0].value.time, '15:00', 'l\'ora dell\'avviso non è quella dell\'attività');
  });

  test('assistente: spostando un\'attività l\'avviso si conta dalla sua ora, e chi non lo chiede tiene il suo', () => {
    const task = make({ id: 'den', title: 'Dentista', date: TOMORROW, time: '15:00' });
    const move = { type: 'update', task: 't1', date: '2026-11-16' };
    const perms = { autoAdd: true, autoEdit: true };
    const [entry] = plan([task], [move], { message: 'Sposta il dentista a lunedì e ricordamelo la sera prima', perms }).auto;
    assertEqual([entry.value.date, entry.value.time, entry.value.lead], ['2026-11-16', '15:00', 1140], 'le 20:00 della domenica');
    const { log } = A.applyAuto([task], [entry], { now: NOW });
    assertEqual(A.describeDone(log[0], TODAY), 'Cambiata: Dentista · lun 16 nov alle 15:00, avviso 19 ore prima');
    const own = { ...task, lead: 60, alerts: 2 };
    const [moved] = plan([own], [move], { message: 'Sposta il dentista a lunedì', perms }).auto;
    assertEqual([moved.value.lead, moved.value.alerts], [60, 2]);
    assertEqual(A.describeDone({ type: 'update', title: 'Dentista', before: moved.before, after: moved.value }, TODAY), 'Spostata: Dentista · lun 16 nov alle 15:00');
    assertEqual([A.setsAlert(moved), A.setsAlert(entry), A.setsAlert({ ...moved, value: { ...moved.value, lead: null, alerts: 1 } })], [false, true, false]);
  });

  test('assistente: «avvisami un\'ora prima del dentista» non ha bisogno del server', () => {
    const task = make({ id: 'den', title: 'Visita dal dentista', date: TOMORROW, time: '15:00' });
    const others = [make({ id: 'ieri', title: 'Dentista', date: '2026-11-11', time: '15:00' }), make({ id: 'dopo', title: 'Dentista', date: '2026-11-20', time: '9:00' }),
      make({ id: 'senza', title: 'Chiamare il dentista', date: TODAY }), make({ id: 'fatta', title: 'Dentista', date: TODAY, time: '18:00', done: true }),
      make({ id: 'riunione', title: 'Riunione', date: TODAY, time: '11:00' })];
    const tasks = others.concat(task);
    const ask = (message, options) => A.alertReply(message, { tasks, memory: [], now: NOW, ...options });
    const local = ask('Avvisami un\'ora prima del dentista');
    assertEqual(local, { data: { actions: [{ type: 'update', task: 't1' }] }, refs: { t1: 'den' } }, 'la prima che viene, da fare e con un\'ora');
    const read = (message, reply, perms) => A.planReply(reply.data, { tasks, refs: reply.refs, perms, now: NOW, message, choice: CHOICE });
    const auto = read('Avvisami un\'ora prima del dentista', local, { autoEdit: true }).auto[0];
    assertEqual([auto.taskId, auto.value.time, auto.value.lead], ['den', '15:00', 60]);
    assertEqual(A.describeDone({ type: 'update', title: auto.title, before: auto.before, after: auto.value }, TODAY), 'Cambiata: Visita dal dentista · avviso un\'ora prima');
    const asked = read('Avvisami un\'ora prima del dentista', local, ON).ask[0];
    assertEqual([A.askText(asked, TODAY), A.confirmLabel(asked)], ['Cambio «Visita dal dentista»: avviso un\'ora prima?', 'Cambia'], 'senza il permesso di cambiare, chiede');
    assertEqual(ask('ricordami il dentista di venerdì prossimo, due avvisi').refs, { t1: 'dopo' }, 'il giorno detto');
    const memory = [{ at: NOW - 60000, said: 'aggiungi la riunione', reply: 'Fatto.', did: [{ type: 'add', taskId: 'riunione' }] }];
    ['e avvisami mezz\'ora prima', 'anzi, avvisami mezz\'ora prima', 'ok, allora avvisami mezz\'ora prima, grazie', 'Aura, mi avvisi mezz\'ora prima?', 'puoi avvisarmi mezz\'ora prima per favore']
      .forEach(message => assertEqual((ask(message, { memory }) || {}).refs, { t1: 'riunione' }, 'senza nome, quella dell\'ultimo scambio: «' + message + '»'));
    assertEqual(ask('avvisami un\'ora prima della TV', { memory }), null, 'un nome corto è un nome');
    ['e avvisami mezz\'ora prima', 'avvisami un\'ora prima della palestra', 'dentista domani alle 15, avvisami un\'ora prima', 'avvisami due giorni prima del dentista', 'sposta il dentista a lunedì']
      .forEach(message => assertEqual(ask(message), null, '«' + message + '»'));
  });

  test('assistente: un\'attività senza avviso, nuova o che c\'è già (P-015, passo 15.4)', () => {
    const said = 'Dentista domani alle 15 senza avviso';
    const add = plan([], [{ ...DENTIST, title: 'Dentista senza avviso' }], { message: said }).auto[0];
    assertEqual([add.value.title, add.value.lead], ['Dentista', T.NO_ALERT]);
    const { tasks, log } = A.applyAuto([], [add], { now: NOW, said });
    assertEqual([tasks[0].lead, A.describeDone(log[0], TODAY)], [T.NO_ALERT, 'Aggiunta: Dentista · Domani alle 15:00, senza avviso']);
    assertEqual(A.setsAlert(log[0]), false, 'con i promemoria spenti non c\'è niente da dire');

    const task = make({ id: 'den', title: 'Dentista', date: TOMORROW, time: '15:00', lead: 60, alerts: 2 });
    ['togli l\'avviso al dentista', 'non avvisarmi per il dentista', 'dentista senza avviso', 'Elimina i promemoria del dentista'].forEach(message => {
      const reply = A.alertReply(message, { tasks: [task], memory: [], now: NOW });
      assertEqual(reply && reply.refs, { t1: 'den' }, '«' + message + '»');
      const [entry] = A.planReply(reply.data, { tasks: [task], refs: reply.refs, perms: { autoEdit: true }, now: NOW, message, choice: CHOICE }).auto;
      assertEqual([entry.value.lead, 'alerts' in entry.value], [T.NO_ALERT, false]);
      const done = A.applyAuto([task], [entry], { now: NOW });
      assertEqual(A.describeDone(done.log[0], TODAY), 'Cambiata: Dentista · senza avviso');
      assertEqual(A.undoEntries(done.tasks, done.log).tasks, [task], '«Annulla»: di nuovo due avvisi');
    });
    assertEqual(A.alertReply('togli l\'avviso alla palestra', { tasks: [task], memory: [], now: NOW }), null, 'non c\'è: decide il modello');
  });

  /* ---------- Proposta all'apertura ---------- */

  /* ---------- Le liste (P-013, passo 13.3) ---------- */

  const LISTS = ['Casa', 'Lavoro', 'Spesa'].map((name, index) => ({ id: 'l-' + name.toLowerCase(), name, color: 'blue', createdAt: index }));
  const [CASA, LAVORO, SPESA] = LISTS;
  const onList = (message, tasks, options = {}) => A.listReply(message, { tasks, lists: LISTS, memory: options.memory || [], now: NOW, at: options.at });
  /** Le attività di una risposta «move», nell'ordine delle domande. */
  const targets = answer => answer.data.actions.map(action => answer.refs[action.task]);

  test('assistente: di una frase che nomina una lista al server va il resto, e il nome mai', () => {
    const tasks = [make({ id: 'a', list: SPESA.id }), make({ id: 'b' }), make({ id: 'c', list: CASA.id })];
    const sent = message => { const { text, list, about, tasks: mine } = A.withoutList(message, { tasks, lists: LISTS }); return [text, list, about, mine.map(task => task.id).join('')]; };
    // Un'aggiunta o una modifica: la lista la mette l'app, e il modello vede tutte le attività di sempre
    assertEqual(sent('aggiungi latte e uova alla lista della spesa'), ['aggiungi latte e uova', SPESA.id, null, 'abc']);
    assertEqual(sent('nella lista lavoro: chiamare Rossi domani alle 10'), ['chiamare Rossi domani alle 10', LAVORO.id, null, 'abc']);
    assertEqual(sent('#casa cambiare la lampadina'), ['cambiare la lampadina', CASA.id, null, 'abc']);
    assertEqual(sent('sposta il dentista a venerdì, lista casa'), ['sposta il dentista a venerdì', CASA.id, null, 'abc']);
    assertEqual(sent('ricordami il latte nella lista spesa e nella lista casa'), ['ricordami il latte e', SPESA.id, null, 'abc'], 'vale la prima, e non parte nemmeno la seconda');
    // Quello che nella lista c'è già: solo le sue attività, e nessuna lista da mettere
    ['togli il latte dalla lista della spesa', 'nella lista spesa ho comprato il latte', 'completa il latte nella lista spesa', 'segna il latte come fatto, lista spesa',
      'qual è la più corta nella lista spesa?', 'a che ora finisco la lista della spesa?', 'cosa mi conviene fare per primo nella lista spesa?'].forEach(message => {
      const [text, list, about, mine] = sent(message);
      assertEqual([list, about, mine], [null, SPESA.id, 'a'], message);
      assert(!/spesa/i.test(text), text);
    });
    assertEqual(sent('a che ora finisco la lista della spesa?')[0], 'a che ora finisco queste attività?');
    // La cosa da fare è la lista, oppure non è una lista che c'è: la frase com'è
    ['fare la lista della spesa', 'latte nella lista viaggio', 'chiamare Rossi per il lavoro', ''].forEach(message =>
      assertEqual(sent(message), [message, null, null, 'abc'], '«' + message + '»'));
    assertEqual(A.withoutList('latte nella lista spesa', { tasks, lists: [] }).text, 'latte nella lista spesa', 'senza liste non cambia niente');
  });

  test('assistente: «che cosa ho nella lista Lavoro?» ha la risposta delle regole, nell\'ordine di Focus', () => {
    const tasks = [
      make({ id: 'senza', title: 'Riordinare', list: LAVORO.id }), make({ id: 'casa', title: 'Lampadina', list: CASA.id }), make({ id: 'nessuna', title: 'Palestra' }),
      make({ id: 'domani', title: 'Report', date: TOMORROW, list: LAVORO.id }), make({ id: 'oggi', title: 'Chiamare Rossi', date: TODAY, time: '10:00', list: LAVORO.id }),
      make({ id: 'fatta', title: 'Riunione', done: true, completedAt: 1, list: LAVORO.id }), make({ id: 'ritardo', title: 'Fattura', date: '2026-11-10', list: LAVORO.id })
    ];
    const ask = message => onList(message, tasks);
    const whole = ask('che cosa ho nella lista Lavoro?');
    assertEqual([whole.kind, whole.list, whole.plain], ['answer', LAVORO.id, false]);
    assertEqual(whole.answer, {
      say: 'In «Lavoro» hai 4 attività da fare:',
      rows: ['Fattura · mar 10 nov', 'Chiamare Rossi · Oggi alle 10:00', 'Report · Domani', 'Riordinare · Senza data'],
      more: '',
      reply: 'In «Lavoro» hai 4 attività da fare: Fattura, mar 10 nov; Chiamare Rossi, oggi alle 10:00; Report, domani; Riordinare.',
      recall: 'Hai 4 attività da fare: Fattura, mar 10 nov; Chiamare Rossi, oggi alle 10:00; Report, domani; Riordinare.',
      did: []
    });
    assertEqual(ask('cosa devo fare oggi nella lista lavoro?').answer.rows, ['Fattura · mar 10 nov', 'Chiamare Rossi · Oggi alle 10:00'], 'oggi, anche quelle in ritardo');
    const tomorrow = ask('cosa ho domani nella lista lavoro?').answer;
    assertEqual([tomorrow.say, tomorrow.rows, tomorrow.did], ['In «Lavoro» hai 1 attività per domani:', ['Report · Domani'], [{ type: 'suggest', taskId: 'domani' }]], 'una sola: «spostala» è lei');
    assertEqual(ask('mostrami la lista della spesa').answer, { say: 'In «Spesa» non hai niente da fare.', rows: [], more: '',
      reply: 'In «Spesa» non hai niente da fare.', recall: 'Non hai niente da fare.', did: [] });
    assertEqual(ask('cosa ho domani nella lista casa?').answer.say, 'In «Casa» non hai niente per domani.');
    assertEqual([ask('lista lavoro').plain, ask('#lavoro').plain, ask('leggimi la lista lavoro').plain], [true, true, false]);
    assertEqual(ask('togli il latte dalla lista della spesa').answer.say, 'In «Spesa» non hai niente da fare.', 'la lista è vuota: non serve il modello');
    assertEqual([ask('nella lista lavoro qual è la più corta?'), ask('che cosa ho nella lista viaggio?'), ask('che cosa ho oggi?'), ask('')], [null, null, null, null]);
    // Più di cinque: le prime cinque, e quante altre
    const many = Array.from({ length: 8 }, (_, n) => make({ title: 'Cosa ' + n, createdAt: n, list: CASA.id }));
    const { say, rows, more, reply: spoken } = onList('che cosa ho nella lista casa?', many).answer;
    assertEqual([say, rows.length, more, spoken.endsWith('Cosa 4; e altre 3.')], ['In «Casa» hai 8 attività da fare:', 5, 'e altre 3', true]);
    assertEqual([5, 6].map(count => onList('che cosa ho nella lista casa?', many.slice(0, count)).answer.more), ['', 'e un\'altra']);
  });

  test('assistente: di una lista da spuntare dice le cose da prendere, e nella memoria breve solo quante sono (P-016)', () => {
    const lists = LISTS.map(list => (list === SPESA ? { ...list, tick: true } : list));
    const thing = (title, extra) => ({ id: title, list: SPESA.id, title, got: null, createdAt: 1, ...extra });
    const items = [thing('Latte', { createdAt: 3 }), thing('Pane', { createdAt: 2 }), thing('Sale', { got: 5 }), thing('Altrove', { list: CASA.id })];
    const big = make({ title: 'Fare la spesa grande', list: SPESA.id, date: TODAY, time: '18:00' });
    const ask = (message, tasks, things) => A.listReply(message, { tasks, lists, items: things, memory: [], now: NOW }).answer;
    assertEqual(ask('che cosa ho nella lista della spesa?', [], items), {
      say: 'In «Spesa» hai 2 cose da spuntare:', rows: ['Pane', 'Latte'], more: '',
      reply: 'In «Spesa» hai 2 cose da spuntare: Pane; Latte.', recall: 'Hai 2 cose da spuntare.', did: []
    }, 'nell\'ordine dei reparti, come in Focus');
    const both = ask('cosa ho oggi nella lista spesa?', [big], items);
    assertEqual([both.say, both.rows], ['In «Spesa» hai 1 attività per oggi e 2 cose da spuntare:', ['Fare la spesa grande · Oggi alle 18:00', 'Pane', 'Latte']], 'un giorno le cose non ce l\'hanno');
    assertEqual([both.recall, both.did], ['Hai 1 attività per oggi e 2 cose da spuntare: Fare la spesa grande, oggi alle 18:00.', []]);
    const many = Array.from({ length: 13 }, (_, i) => thing('Cosa ' + i, { createdAt: 50 - i }));
    const long = ask('che cosa ho nella lista spesa?', [], many);
    assertEqual([long.rows.length, long.rows[9], long.more, long.recall], [10, 'Cosa 9', 'e altre 3', 'Hai 13 cose da spuntare.']);
    assertEqual(ask('che cosa ho nella lista spesa?', [], []).say, 'In «Spesa» non hai niente da spuntare.');
    // Quello che c'è già, per ora, si spunta nella lista: la risposta la mostra
    assertEqual(ask('togli il latte dalla lista della spesa', [], items).rows, ['Pane', 'Latte']);
  });

  test('assistente: «sposta il dentista nella lista Casa» lo fanno le regole, se si capisce quale attività è', () => {
    const tasks = [
      make({ id: 'dentista', title: 'Dentista', date: TOMORROW, time: '15:00' }), make({ id: 'latte', title: 'Comprare il latte' }), make({ id: 'soia', title: 'Latte di soia' }),
      make({ id: 'sara', title: 'Riunione con Sara', date: TODAY, time: '15:00' }), make({ id: 'luca', title: 'Riunione con Luca', date: TODAY, time: '18:00' }),
      make({ id: 'fatta', title: 'Dentista', done: true, completedAt: 1 })
    ];
    const move = (message, options) => { const answer = onList(message, tasks, options); return answer && answer.kind === 'move' ? [targets(answer).join(' '), answer.list, answer.move] : answer; };
    assertEqual(move('sposta il dentista nella lista Casa'), ['dentista', CASA.id, 'all']);
    assertEqual(onList('sposta il dentista nella lista Casa', tasks).data, { actions: [{ type: 'update', task: 't1' }] });
    assertEqual(move('puoi spostare il dentista di domani nella lista casa?'), ['dentista', CASA.id, 'all']);
    assertEqual(move('trasferisci la riunione con sara alla lista lavoro'), ['sara', LAVORO.id, 'all']);
    assertEqual(move('sposta la riunione delle 6 nella lista lavoro'), ['luca', LAVORO.id, 'all'], 'le 6 sono anche le 18');
    assertEqual(move('sposta quella delle 15 nella lista lavoro'), ['sara dentista', LAVORO.id, 'which'], 'basta l\'ora; sono due, nell\'ordine di Focus');
    // Più di una: una domanda per ognuna. Il titolo preciso vince su uno più lungo
    assertEqual(move('sposta la riunione nella lista lavoro'), ['sara luca', LAVORO.id, 'which']);
    assertEqual(move('sposta tutte le riunioni nella lista lavoro'), ['sara luca', LAVORO.id, 'all']);
    assertEqual(move('sposta il latte nella lista spesa'), ['latte', SPESA.id, 'all']);
    assertEqual(move('sposta la visita dal dentista nella lista casa'), ['dentista', CASA.id, 'which'], 'solo una parola è del titolo: chiede');
    // «Metti…» può essere un'attività nuova: vale solo per un titolo che c'è
    assertEqual(move('metti il latte nella lista della spesa'), ['latte', SPESA.id, 'all']);
    assertEqual([move('metti il pane nella lista della spesa'), move('metti la riunione nella lista lavoro'), move('aggiungi il latte alla lista della spesa')], [null, null, null]);
    // Un giorno o un'ora che l'attività non ha: è una modifica in più, e la capisce il modello
    assertEqual([move('sposta il dentista a venerdì prossimo nella lista casa'), move('sposta la riunione con luca alle 20 nella lista lavoro')], [null, null]);
    assertEqual(move('sposta la palestra nella lista casa').answer.say, 'Non trovo «la palestra» tra le attività da fare.');
    assertEqual(move('sposta il Caffè nella lista casa').answer.say, 'Non trovo «il Caffè» tra le attività da fare.', 'come l\'ha scritto la persona');
  });

  test('assistente: «spostala nella lista Casa» è l\'attività di cui si parlava', () => {
    const tasks = [make({ id: 'a', title: 'Latte' }), make({ id: 'b', title: 'Pane' }), make({ id: 'c', title: 'Uova' })];
    const after = ids => A.addExchange([], { said: 'x', reply: 'y', did: ids.map(taskId => ({ type: 'add', taskId })) }, NOW);
    const move = (message, ids) => { const answer = onList(message, tasks, { memory: ids && after(ids) }); return answer.kind === 'move' ? [targets(answer).join(''), answer.move] : answer.answer.say; };
    assertEqual([move('spostala nella lista casa', ['b']), move('nella lista casa', ['b']), move('mettila nella lista casa', ['b'])], [['b', 'all'], ['b', 'all'], ['b', 'all']]);
    assertEqual([move('mettile nella lista spesa', ['a', 'b', 'c']), move('mettile tutte nella lista spesa', ['a', 'c'])], [['abc', 'all'], ['ac', 'all']]);
    assertEqual(move('spostalo nella lista spesa', ['a', 'b']), ['ab', 'which'], 'una sola, ma non si sa quale: chiede');
    assertEqual([move('spostala nella lista casa'), move('spostala nella lista casa', ['sparita'])], ['Di quale attività parli? Dimmi il suo nome.', 'Di quale attività parli? Dimmi il suo nome.']);
    const old = A.addExchange([], { said: 'x', reply: 'y', did: [{ type: 'add', taskId: 'a' }] }, at(12, 8, 40));
    assertEqual(onList('spostala nella lista casa', tasks, { memory: old }).kind, 'none', 'dopo dieci minuti non se ne parla più');
  });

  test('assistente: la lista detta va alle aggiunte e all\'unica modifica, e «Annulla» la rimette com\'era', () => {
    const add = title => ({ type: 'add', title, duration: 10, energy: 'low' });
    const both = { autoAdd: true, autoEdit: true };
    const withList = (tasks, actions, options = {}) => {
      const { refs } = A.buildRequest(tasks, { message: 'x', now: NOW, context: CHOICE });
      return A.planReply(reply(actions), { tasks, refs, perms: both, now: NOW, message: options.message || 'x', memory: [], choice: CHOICE, list: SPESA.id, lists: LISTS, move: options.move || null });
    };
    const two = withList([], [add('Latte'), add('Uova')]);
    assertEqual(two.auto.map(entry => [entry.title, entry.value.list]), [['Latte', SPESA.id], ['Uova', SPESA.id]]);
    const added = A.applyAuto([], two.auto, { now: NOW });
    assertEqual([added.tasks.map(task => task.list), added.log[0].after.list], [[SPESA.id, SPESA.id], SPESA.id]);
    // Una modifica: l'attività non aveva il campo, e senza torna
    const plainTask = make({ id: 'p', title: 'Dentista', date: TODAY });
    const moved = withList([plainTask], [{ type: 'update', task: 't1', date: TOMORROW }], { message: 'sposta il dentista a domani' });
    assertEqual([moved.auto[0].value.date, moved.auto[0].value.list, 'list' in moved.auto[0].before], [TOMORROW, SPESA.id, false]);
    const done = A.applyAuto([plainTask], moved.auto, { now: NOW });
    assertEqual([done.tasks[0].date, done.tasks[0].list], [TOMORROW, SPESA.id]);
    const saved = A.sanitizeStore(JSON.parse(JSON.stringify({ log: done.log }))).log; // anche riletta dal localStorage
    assertEqual([A.canUndo(done.tasks, saved[0]), A.undoEntries(done.tasks, saved).tasks], [true, [plainTask]], 'com\'era, senza il campo');
    // Cambiata lista a mano dopo: non è più come l'ha lasciata l'assistente
    assertEqual(A.canUndo([{ ...done.tasks[0], list: CASA.id }], saved[0]), false);
    // Con una lista prima, torna quella
    const listed = make({ id: 'q', title: 'Pane', list: CASA.id });
    const again = A.applyAuto([listed], withList([listed], [{ type: 'update', task: 't1' }], { move: 'all' }).auto, { now: NOW });
    assertEqual([again.tasks[0].list, A.undoEntries(again.tasks, again.log).tasks[0].list], [SPESA.id, CASA.id]);
    // Due modifiche nella stessa frase: la frase non dice a quale va, e la lista resta com'è
    const pair = withList([plainTask, listed], [{ type: 'update', task: 't1', duration: 45 }, { type: 'update', task: 't2', duration: 45 }]);
    assertEqual(pair.auto.map(entry => 'list' in entry.value ? entry.value.list : null), [null, null]);
    // Le modifiche di sempre non sanno niente della lista, e «Annulla» non la tocca
    const plainPlan = plan([listed], [{ type: 'update', task: 't1', duration: 45 }], { perms: both, message: 'pane 45 minuti' });
    const other = A.applyAuto([listed], plainPlan.auto, { now: NOW });
    assertEqual(['list' in other.log[0].after, A.undoEntries([{ ...other.tasks[0], list: LAVORO.id }], other.log).tasks[0].list], [false, LAVORO.id]);
  });

  /* ---------- Un titolo già usato (P-014, passo 14.3) ---------- */

  const doneTask = (title, overrides) => make({ title, done: true, completedAt: at(10, 18), pointsAwarded: 12, ...overrides });
  /** «Aggiungi `title`» detto con `message`; il modello stima sempre 90 minuti ed energia media. */
  const added = (tasks, message, title, { list = null, lists = LISTS, action = {} } = {}) => {
    const { refs } = A.buildRequest(tasks, { message, now: NOW, context: CHOICE });
    const { auto, ask } = A.planReply(reply([{ type: 'add', title, duration: 90, energy: 'medium', ...action }]), {
      tasks, refs, perms: ON, now: NOW, message, memory: [], choice: CHOICE, list, lists
    });
    return [...auto, ...ask][0];
  };
  const kept = entry => [entry.value.duration, entry.value.energy, entry.value.list || null];

  test('assistente: un titolo già usato riporta la lista, la durata e l\'energia dell\'ultima volta', () => {
    const tasks = [doneTask('Palestra', { duration: 60, energy: 'high', list: CASA.id })];
    ['palestra domani alle 19', 'segnami la palestra per stasera', 'ciao, potresti aggiungermi palestra venerdì?', 'devo andare in palestra', 'mettimi in agenda la palestra, grazie']
      .forEach(message => assertEqual(kept(added(tasks, message, 'Palestra')), [60, 'high', CASA.id], message));
    assertEqual(kept(added(tasks, 'corsa domani', 'Corsa')), [90, 'medium', null], 'un titolo nuovo resta com\'è');
    assertEqual(kept(added([make({ title: 'Palestra', duration: 45 })], 'palestra domani', 'Palestra')), [45, 'medium', null], 'anche da una ancora da fare');
  });

  test('assistente: vale quello che la frase dice, o che il modello ci ha letto', () => {
    const tasks = [doneTask('Palestra', { duration: 60, energy: 'high', list: CASA.id })];
    ['palestra 90 minuti domani', 'palestra domani, energia media', 'palestra tutta la mattina', 'una palestra leggera domani', 'palestra di mezza giornata']
      .forEach(message => assertEqual(kept(added(tasks, message, 'Palestra')), [90, 'medium', CASA.id], message));
    assertEqual(kept(added(tasks, 'palestra domani', 'Palestra', { list: LAVORO.id })), [60, 'high', LAVORO.id], 'la lista detta');
    assertEqual(kept(added(tasks, 'palestra domani', 'Palestra', { lists: [LAVORO] })), [60, 'high', null], 'la lista di allora non c\'è più');
  });

  test('assistente: con due aggiunte insieme la frase non dice di chi parla, e torna solo la lista', () => {
    const tasks = [doneTask('Latte', { duration: 5, energy: 'low', list: SPESA.id }), doneTask('Uova', { duration: 5, energy: 'low' })];
    const { refs } = A.buildRequest(tasks, { message: 'x', now: NOW, context: CHOICE });
    const { auto } = A.planReply(reply(['Latte', 'Uova'].map(title => ({ type: 'add', title, duration: 90, energy: 'medium' }))), {
      tasks, refs, perms: ON, now: NOW, message: 'aggiungi latte e uova', memory: [], choice: CHOICE, lists: LISTS
    });
    assertEqual(auto.map(kept), [[90, 'medium', SPESA.id], [90, 'medium', null]]);
  });

  test('assistente: la lista ricordata si dice a chi legge, e non resta nella memoria breve', () => {
    const tasks = [doneTask('Latte', { duration: 5, energy: 'low', list: SPESA.id })];
    const { log } = A.applyAuto(tasks, [added(tasks, 'aggiungi il latte per domani', 'Latte', { action: { date: TOMORROW } })], { now: NOW });
    assertEqual(A.recallDone(log[0], TODAY, LISTS), 'Ho aggiunto «Latte» per domani, in «Spesa».');
    assert(!/spesa/i.test(A.recallDone(log[0], TODAY)), 'senza le liste il nome non c\'è');
  });

  test('assistente: spostare in una lista segue i permessi; se le attività possono essere più di una chiede sempre', () => {
    const tasks = [make({ id: 'a', title: 'Riunione con Sara', date: TODAY, time: '15:00' }), make({ id: 'b', title: 'Riunione con Luca', list: LAVORO.id })];
    const run = (message, perms, memory = []) => {
      const { data, refs, list, move } = onList(message, tasks, { memory });
      return A.planReply(data, { tasks, refs, perms, now: NOW, message: A.withoutList(message, { tasks, lists: LISTS }).text, memory, choice: CHOICE, list, lists: LISTS, move });
    };
    const both = { autoAdd: true, autoEdit: true };
    assertEqual([kinds(run('sposta la riunione con sara nella lista casa', both).auto), kinds(run('sposta la riunione con sara nella lista casa', ON).ask)], [['update'], ['update']]);
    assertEqual(kinds(run('sposta la riunione nella lista casa', both).ask), ['update:which', 'update:which']);
    const partly = run('sposta la riunione nella lista lavoro', both);
    assertEqual([partly.ask.map(entry => entry.taskId), partly.say], [['a'], null], 'quella che c\'è già non si chiede');
    const same = run('sposta la riunione con luca nella lista lavoro', both);
    assertEqual([same.say, same.recall, same.auto.length + same.ask.length], ['«Riunione con Luca» è già in «Lavoro».', '«Riunione con Luca» è già così.', 0]);
    // Appena aggiunta da Aura: è una correzione, e basta il permesso di aggiungere
    const added = A.applyAuto([], [{ kind: 'add', value: { title: 'Latte', duration: 10, energy: 'low', date: null, time: null } }], { now: NOW });
    const memory = A.addExchange([], { said: 'latte', reply: 'x', did: added.did }, NOW);
    const answer = onList('mettila nella lista spesa', added.tasks, { memory });
    const fix = A.planReply(answer.data, { tasks: added.tasks, refs: answer.refs, perms: ON, now: NOW, message: 'mettila', memory, choice: CHOICE, list: answer.list, lists: LISTS, move: answer.move });
    assertEqual([kinds(fix.auto), A.applyAuto(added.tasks, fix.auto, { now: NOW }).log[0].type], [['update'], 'correct']);
    const sameTwo = [make({ id: 'x', list: SPESA.id }), make({ id: 'y', list: SPESA.id })];
    const touched = A.addExchange([], { said: 'x', reply: 'y', did: sameTwo.map(task => ({ type: 'add', taskId: task.id })) }, NOW);
    const already = A.listReply('mettile nella lista spesa', { tasks: sameTwo, lists: LISTS, memory: touched, now: NOW });
    assertEqual(A.planReply(already.data, { tasks: sameTwo, refs: already.refs, perms: both, now: NOW, message: 'mettile', memory: touched, choice: CHOICE, list: already.list, lists: LISTS, move: already.move }).say,
      'Sono già in «Spesa».');
  });

  test('assistente: le frasi dicono la lista; nella memoria breve, che va al server, no', () => {
    const milk = { title: 'Latte', duration: 10, energy: 'low', date: null, time: null };
    const dentist = make({ id: 'd', title: 'Dentista', date: TODAY, time: '15:00' });
    const texts = (tasks, entry) => {
      const { log } = A.applyAuto(tasks, [entry], { now: NOW });
      const all = [A.describeDone(log[0], TODAY, LISTS), A.summarizeDone(log, TODAY, 'siri', LISTS), A.recallDone(log[0], TODAY, LISTS), A.askText(entry, TODAY, LISTS)];
      const kept = [A.recallReply({ log, ask: [entry] }, TODAY), A.describeDone(log[0], TODAY)].join(' ');
      assert(!/Casa|Spesa/.test(kept) && !/undefined|· *$|, *$/.test(kept), kept);
      return all;
    };
    assertEqual(texts([], { kind: 'add', title: 'Latte', value: { ...milk, list: SPESA.id } }),
      ['Aggiunta: Latte · Senza data, in «Spesa»', 'Da Siri: aggiunta «Latte» · Senza data, in «Spesa»', 'Ho aggiunto «Latte» in «Spesa».', 'Aggiungo «Latte» · Senza data, in «Spesa»?']);
    assertEqual(texts([], { kind: 'add', title: 'Latte', value: { ...milk, date: TOMORROW, list: SPESA.id } })[2], 'Ho aggiunto «Latte» per domani, in «Spesa».');
    const update = change => ({ kind: 'update', taskId: 'd', title: 'Dentista', before: { ...dentist }, value: { title: 'Dentista', duration: 30, energy: 'medium', date: TODAY, time: '15:00', repeat: null, list: CASA.id, ...change } });
    assertEqual(texts([dentist], update({})),
      ['Spostata: Dentista · in «Casa»', 'Da Siri: spostata «Dentista» · in «Casa»', 'Ho spostato «Dentista» in «Casa».', 'Sposto «Dentista» in «Casa»?']);
    assertEqual(texts([dentist], update({ date: TOMORROW })),
      ['Spostata: Dentista · Domani alle 15:00, in «Casa»', 'Da Siri: spostata «Dentista» · Domani alle 15:00, in «Casa»', 'Ho spostato «Dentista» a domani alle 15:00, in «Casa».', 'Sposto «Dentista» a domani alle 15:00, in «Casa»?']);
    assertEqual(texts([dentist], update({ duration: 45 })),
      ['Cambiata: Dentista · 45 min, in «Casa»', 'Da Siri: cambiata «Dentista» · 45 min, in «Casa»', 'Ho cambiato «Dentista»: 45 min, in «Casa».', 'Cambio «Dentista»: 45 min, in «Casa»?']);
    assertEqual(texts([dentist], update({ time: null })).slice(2), ['Ho tolto l\'ora a «Dentista», in «Casa».', 'Tolgo l\'ora a «Dentista», in «Casa»?']);
    // Se può essere più di una, il giorno dice di quale si parla
    assertEqual(A.askText({ ...update({}), brake: 'which' }, TODAY, LISTS), 'Sposto «Dentista» (oggi alle 15:00) in «Casa»?');
    assertEqual(A.askText({ kind: 'add', title: 'Latte', value: { ...milk, list: SPESA.id }, brake: 'duplicate' }, TODAY, LISTS), 'C\'è già «Latte» · Senza data: la aggiungo lo stesso in «Spesa»?');
    assertEqual([A.recallReply({ ask: [update({})] }, TODAY), A.recallReply({ ask: [update({})] }, TODAY, LISTS)], ['Cambio «Dentista»?', 'Sposto «Dentista» in «Casa»?']);
    // Eliminata la lista, l'elenco «Cosa ha fatto l'assistente» si legge ancora
    const { log } = A.applyAuto([dentist], [update({})], { now: NOW });
    assertEqual(A.describeDone(log[0], TODAY, [SPESA]), 'Spostata: Dentista · Oggi alle 15:00');
  });

  test('assistente: proposta all\'apertura riusata per 3 ore con la stessa lista e la stessa fascia; al massimo 8 al giorno', () => {
    const list = [make({ id: 'a' }), make({ id: 'b', date: TODAY })];
    const keyAt = (ms, tasks = list, context = CHOICE) => A.openKey(A.buildRequest(tasks, { kind: 'open', now: ms, context }).payload, ms);
    const key = keyAt(NOW);
    assertEqual(keyAt(at(12, 11, 30)), key, 'stessa mattina, stessa lista');
    assert(keyAt(at(12, 12, 30)) !== key, 'pomeriggio: un\'altra fascia');
    assert(keyAt(NOW, list.concat(make({}))) !== key, 'un\'attività in più');
    assert(keyAt(NOW, list, { minutes: 60, energy: 'medium' }) !== key, 'un\'altra scelta di tempo');
    const cache = { key, at: NOW, taskId: 'a', say: 'Per cominciare ti propongo:', reason: null };
    assertEqual([A.canReuseOpen(cache, key, NOW + 2 * 3600000), A.canReuseOpen(cache, key, NOW + 3 * 3600000), A.canReuseOpen(cache, 'altra', NOW), A.canReuseOpen(null, key, NOW)],
      [true, false, false, false]);
    let opens = null;
    for (let i = 0; i < 8; i++) {
      assert(A.openAllowed(opens, NOW), 'richiesta ' + (i + 1));
      opens = A.countOpen(opens, NOW);
    }
    assertEqual([A.openAllowed(opens, NOW), A.openAllowed(opens, at(13, 9))], [false, true], 'la nona no; domani si riparte');
    assertEqual([A.partOfDay(at(12, 4, 59)), A.partOfDay(at(12, 5)), A.partOfDay(at(12, 12)), A.partOfDay(at(12, 18))], ['evening', 'morning', 'afternoon', 'evening']);
  });
})();
