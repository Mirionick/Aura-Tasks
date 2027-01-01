/*
 * Test delle ripetizioni che finiscono, e di quelle che si contano da quando le si fa (P-021, passo 21.2; specifica in
 * docs/ripetizioni.md): le regole e i testi di js/repeat.js, la volta dopo e l'ultima in js/tasks.js e js/points.js, e chi le legge:
 * l'Agenda, le abitudini, le vacanze, «Rimettiamoci in pari», l'archivio. Le frasi stanno in tests/nlp-fine.test.js, il foglio in
 * tests/ui-repeat-end.test.js.
 */
(function () {
  'use strict';

  const { test, assert, assertEqual } = window.AuraTest;
  const { utils, repeat: RP, tasks: T, points: P, agenda: A, habits: H, vacation: V, catchUp: C, storage, sync: S } = window.Aura;

  const TODAY = '2027-01-08'; // venerdì
  const at = (day, hour = 9) => utils.parseISODate(day).getTime() + hour * 60 * 60 * 1000;
  const DAY = { every: 'day' };
  const FRIDAY = { every: 'week', days: [5] };
  const ANY_3 = { every: 'day', step: 3, from: 'done' };

  /** Un'attività che si ripete, da fare, con i campi di createTask(). */
  const repeating = overrides => ({
    id: 'a', title: 'Antibiotico', duration: 5, energy: 'low', date: TODAY, time: null, done: false, createdAt: 1, completedAt: null,
    pointsAwarded: null, repeat: DAY, seriesId: 'a', ...overrides
  });

  /* ---------- Le regole ---------- */

  test('ripetizioni che finiscono: clean tiene la fine solo se va bene, o il giorno o le volte', () => {
    const clean = more => RP.clean({ ...DAY, ...more });
    assertEqual(clean({ until: '2027-01-17' }), { ...DAY, until: '2027-01-17' });
    assertEqual(clean({ until: '2027-02-30' }), DAY, 'un giorno che non c\'è');
    assertEqual(clean({ times: 10 }), { ...DAY, times: 10 });
    assertEqual(clean({ times: 10, nth: 3 }), { ...DAY, times: 10, nth: 3 });
    assertEqual(clean({ times: 10, nth: 1 }), { ...DAY, times: 10 }, 'la prima non si scrive');
    assertEqual(clean({ times: 10, nth: 14 }), { ...DAY, times: 10, nth: 10 });
    assertEqual([0, 366, 2.5, '10', null].map(times => clean({ times })), [DAY, DAY, DAY, DAY, DAY]);
    assertEqual(clean({ nth: 3 }), DAY, 'senza «Dopo 10 volte» il numero non vuole dire niente');
    assertEqual(clean({ until: '2027-01-17', times: 10, nth: 3 }), { ...DAY, until: '2027-01-17' }, 'una fine sola');
  });

  test('ripetizioni che finiscono: «da quando la fai» vale solo dove cambia qualcosa', () => {
    const from = rule => RP.clean({ ...rule, from: 'done' }).from || null;
    assertEqual([{ ...DAY, step: 3 }, FRIDAY, { ...FRIDAY, step: 2 }, { every: 'month', day: 15 }, { every: 'month', day: 12, step: 12, month: 3 }].map(from),
      ['done', 'done', 'done', 'done', 'done']);
    assertEqual([DAY, { every: 'week', days: [1, 4] }, { every: 'week', days: [1, 2, 3, 4, 5] }].map(from), [null, null, null]);
    assertEqual(RP.clean({ ...DAY, step: 3, from: 'ieri' }), { ...DAY, step: 3 });
  });

  test('ripetizioni che finiscono: lo stesso ritmo non è la stessa regola', () => {
    const until = { ...FRIDAY, until: '2027-03-12' };
    assertEqual([RP.samePace(FRIDAY, until), RP.same(FRIDAY, until), RP.same(until, { ...until })], [true, false, true]);
    assertEqual([RP.same({ ...DAY, times: 10 }, { ...DAY, times: 10, nth: 2 }), RP.same({ ...DAY, times: 10 }, { ...DAY, times: 8 })], [false, false]);
    assertEqual([RP.samePace({ ...DAY, step: 3 }, ANY_3), RP.samePace(ANY_3, { ...ANY_3, times: 4 })], [false, true]);
    const on = date => RP.moved({ ...FRIDAY, from: 'done' }, date);
    assertEqual(RP.samePace(on('2027-01-11'), on('2027-01-14')), true, 'contando da quando la fai, il giorno della settimana non conta');
  });

  test('ripetizioni che finiscono: cambiare il giorno o la scelta non toglie la fine', () => {
    const rule = { ...FRIDAY, times: 10, nth: 3 };
    assertEqual(RP.moved(rule, '2027-01-11'), { every: 'week', days: [1], times: 10, nth: 3 });
    assertEqual(RP.moved({ every: 'month', day: 8, step: 12, month: 1, until: '2030-01-08' }, '2027-02-03'), { every: 'month', day: 3, step: 12, month: 2, until: '2030-01-08' });
    assertEqual(RP.withKind(rule, 'month', TODAY), { every: 'month', day: 8, times: 10, nth: 3 });
    assertEqual(RP.withKind({ ...FRIDAY, step: 2, from: 'done', until: '2027-03-12' }, 'month', TODAY), { every: 'month', day: 8, until: '2027-03-12', from: 'done' });
    assertEqual(RP.withKind(ANY_3, 'day', TODAY), DAY, '«ogni giorno» non conta da quando la fai');
    assertEqual(RP.withKind(null, 'week', TODAY), FRIDAY);
    assertEqual([RP.withEnd(rule), RP.withEnd(rule, { until: '2027-03-12' }), RP.withEnd(rule, { times: 1000 })],
      [FRIDAY, { ...FRIDAY, until: '2027-03-12' }, { ...FRIDAY, times: RP.TIMES_MAX }]);
  });

  test('ripetizioni che finiscono: dopo l\'ultima non torna più', () => {
    const until = { ...DAY, until: '2027-01-10' };
    assertEqual([TODAY, '2027-01-09', '2027-01-10'].map(day => RP.afterDone(until, day, day)), ['2027-01-09', '2027-01-10', null]);
    assertEqual(RP.afterDone(until, TODAY, '2027-01-12'), null, 'fatta quando il tempo era già passato');
    assertEqual([1, 2, 3].map(nth => RP.afterDone(RP.withEnd(FRIDAY, { times: 3, nth }), TODAY, TODAY)), ['2027-01-15', '2027-01-15', null]);
    assertEqual([RP.afterSkip(until, '2027-01-10', '2027-01-10'), RP.afterSkip({ ...FRIDAY, times: 3, nth: 3 }, TODAY, TODAY)], [null, '2027-01-15'],
      'con «Dopo 3 volte» una saltata non conta: dopo c\'è sempre');
    assertEqual(RP.afterSkip({ ...FRIDAY, until: '2027-01-14' }, TODAY, TODAY), null);
  });

  test('ripetizioni che finiscono: da quando la si fa, prima e dopo il suo giorno', () => {
    const next = (rule, date, today) => RP.afterDone(RP.clean({ ...rule, from: 'done' }), date, today);
    assertEqual([next(ANY_3, TODAY, TODAY), next(ANY_3, TODAY, '2027-01-12'), next(ANY_3, TODAY, '2027-01-06')], ['2027-01-11', '2027-01-15', '2027-01-09']);
    assertEqual(next({ ...FRIDAY, step: 2 }, TODAY, '2027-01-10'), '2027-01-24', 'fatta di domenica: due settimane dopo');
    assertEqual(next({ every: 'month', day: 8 }, TODAY, '2027-01-31'), '2027-02-28', 'nei mesi più corti l\'ultimo giorno');
    assertEqual(next({ every: 'month', day: 8, step: 12, month: 1 }, TODAY, '2027-03-02'), '2028-03-02');
    assertEqual(RP.afterDone({ ...ANY_3, until: '2027-01-12' }, TODAY, '2027-01-10'), null, 'il giro dopo sarebbe il 13');
    assertEqual([RP.afterSkip(ANY_3, TODAY, TODAY), RP.afterSkip(ANY_3, '2027-01-05', TODAY)], ['2027-01-11', '2027-01-11'], 'saltata: un altro giro da oggi');
    const [task] = T.toggleDone([repeating({ repeat: { ...FRIDAY, step: 2, from: 'done' } })], 'a', true, at('2027-01-11')).tasks.slice(-1);
    assertEqual([task.date, task.repeat], ['2027-01-25', { every: 'week', days: [1], step: 2, from: 'done' }], 'la regola prende il giorno nuovo');
  });

  test('ripetizioni che finiscono: contate una per una, sono quante devono e nei giorni della regola senza fine', () => {
    const rules = [DAY, { ...DAY, step: 3 }, FRIDAY, { every: 'week', days: [1, 4] }, { every: 'week', days: [2, 6], step: 2 }, { every: 'month', day: 31 }, ANY_3];
    rules.forEach(rule => {
      const start = RP.onOrAfter(rule, TODAY);
      const free = [start];
      while (free.length < 12) free.push(RP.nextAfter(rule, free[free.length - 1]));
      const lived = ended => {
        const days = [];
        let state = { tasks: [repeating({ repeat: ended, date: start })], stats: P.emptyStats() };
        for (let open = state.tasks[0]; open && days.length < 20; open = state.tasks.find(task => !task.done)) {
          days.push(open.date);
          state = P.setDone(state, open.id, true, at(open.date));
        }
        return days;
      };
      const name = RP.label(rule);
      assertEqual(lived({ ...rule, times: 7 }), free.slice(0, 7), name + ', per 7 volte');
      assertEqual(lived({ ...rule, until: free[4] }), free.slice(0, 5), name + ', fino al giorno della quinta');
      assertEqual(lived({ ...rule, until: utils.addDays(free[4], -1) }), free.slice(0, 4), name + ', fino al giorno prima della quinta');
      assertEqual(RP.lastDay({ ...rule, times: 7 }, start, start), free[6], name + ': l\'ultima delle 7');
      assertEqual(RP.comingDays({ ...rule, times: 7, nth: 3 }, free[2], free[2], '2030-01-01'), free.slice(3, 7), name + ': quelle che restano');
    });
  });

  /* ---------- I testi ---------- */

  test('ripetizioni che finiscono: i testi della regola', () => {
    const labels = [{ ...DAY, until: '2027-01-17' }, { ...FRIDAY, until: '2027-03-08' }, { ...FRIDAY, until: '2027-05-01' }, { ...FRIDAY, until: '2027-12-31' },
      { ...FRIDAY, times: 8 }, { every: 'week', days: [1, 2, 3, 4, 5], times: 1 }, ANY_3, { ...ANY_3, times: 4 }, { ...FRIDAY, from: 'done', until: '2027-06-30' }];
    assertEqual(labels.map(rule => RP.label(rule, TODAY)), ['Ogni giorno, fino al 17 gennaio', 'Ogni venerdì, fino all\'8 marzo', 'Ogni venerdì, fino al 1° maggio',
      'Ogni venerdì, fino al 31 dicembre 2027', 'Ogni venerdì, per 8 volte', 'Dal lunedì al venerdì, per 1 volta', 'Ogni 3 giorni da quando la fai',
      'Ogni 3 giorni da quando la fai, per 4 volte', 'Ogni settimana da quando la fai, fino al 30 giugno']);
  });

  test('ripetizioni che finiscono: sulla card, e per il lettore di schermo', () => {
    const say = (rule, date = TODAY) => [RP.cardText(rule, date, TODAY), RP.spokenLabel(rule, TODAY, date)];
    assertEqual(say(FRIDAY), ['', 'Si ripete ogni venerdì']);
    assertEqual(say({ ...FRIDAY, times: 10, nth: 3 }), ['3ª di 10', 'Si ripete ogni venerdì, per 10 volte: questa è la 3ª']);
    assertEqual(say({ ...FRIDAY, times: 10, nth: 10 }), ['10ª di 10', 'Si ripete ogni venerdì, per 10 volte: questa è l\'ultima volta']);
    assertEqual(say({ ...DAY, until: '2027-01-10' }), ['', 'Si ripete ogni giorno, fino al 10 gennaio']);
    assertEqual(say({ ...DAY, until: '2027-01-10' }, '2027-01-10'), ['ultima volta', 'Si ripete ogni giorno, fino al 10 gennaio: questa è l\'ultima volta']);
    assertEqual(RP.spokenLabel({ ...FRIDAY, times: 10, nth: 3 }, TODAY), 'Si ripete ogni venerdì, per 10 volte', 'dove non c\'è una volta precisa');
    assertEqual([RP.endedText({ ...DAY, times: 7, nth: 7 }), RP.endedText({ ...DAY, until: TODAY })], ['fatte tutte e 7!', 'era l\'ultima volta']);
  });

  test('ripetizioni che finiscono: la riga sotto le scelte, nel foglio', () => {
    const hint = (rule, date = TODAY, coming) => RP.hintText(rule, date, TODAY, coming).replace(/\u00a0/g, ' ');
    assertEqual(hint(FRIDAY), 'Ogni venerdì · dopo questa, venerdì 15 gennaio');
    assertEqual(hint({ ...FRIDAY, times: 10 }), 'Ogni venerdì, per 10 volte · dopo questa, venerdì 15 gennaio · l\'ultima, venerdì 12 marzo');
    assertEqual(hint({ ...FRIDAY, times: 10, nth: 3 }), 'Ogni venerdì, per 10 volte · questa è la 3ª, poi venerdì 15 gennaio · l\'ultima, venerdì 26 febbraio');
    assertEqual(hint({ ...FRIDAY, times: 2 }), 'Ogni venerdì, per 2 volte · dopo questa, venerdì 15 gennaio, che è l\'ultima');
    assertEqual(hint({ ...FRIDAY, times: 2, nth: 2 }), 'Ogni venerdì, per 2 volte · questa è l\'ultima volta');
    assertEqual(hint({ ...DAY, until: '2027-01-10' }), 'Ogni giorno, fino al 10 gennaio · dopo questa, domani');
    assertEqual(hint({ ...DAY, until: '2027-01-09' }), 'Ogni giorno, fino al 9 gennaio · dopo questa, domani, che è l\'ultima');
    assertEqual(hint({ ...DAY, until: TODAY }), 'Ogni giorno, fino all\'8 gennaio · questa è l\'ultima volta');
    assertEqual(hint(ANY_3), 'Ogni 3 giorni da quando la fai · facendola oggi, torna lunedì 11 gennaio');
    assertEqual(hint(ANY_3, '2027-01-14'), 'Ogni 3 giorni da quando la fai · facendola giovedì 14 gennaio, torna domenica 17 gennaio');
    assertEqual(hint(ANY_3, '2027-01-05'), 'Ogni 3 giorni da quando la fai · facendola oggi, torna lunedì 11 gennaio', 'in ritardo: da oggi');
    assertEqual(hint({ ...ANY_3, times: 4, nth: 2 }), 'Ogni 3 giorni da quando la fai, per 4 volte · questa è la 2ª · facendola oggi, torna lunedì 11 gennaio');
    assertEqual(hint(FRIDAY, TODAY, () => '2027-01-29'), 'Ogni venerdì · dopo questa, venerdì 29 gennaio', 'con una vacanza, il giorno vero');
    assert(!/ · /.test(RP.hintText({ ...FRIDAY, times: 10, nth: 3 }, TODAY, TODAY)), 'un puntino non comincia mai una riga');
  });

  /* ---------- Fatte, saltate, annullate ---------- */

  test('ripetizioni che finiscono: ogni volta sa che numero ha, e l\'ultima non lascia niente da fare', () => {
    let state = { tasks: [repeating({ repeat: { ...DAY, times: 3 } })], stats: P.emptyStats() };
    const steps = ['2027-01-08', '2027-01-09', '2027-01-10'].map(day => {
      const result = P.setDone(state, state.tasks.find(task => !task.done).id, true, at(day));
      state = { tasks: result.tasks, stats: result.stats };
      return [result.next && [result.next.date, result.next.repeat.nth], result.ended];
    });
    assertEqual(steps, [[['2027-01-09', 2], false], [['2027-01-10', 3], false], [null, true]]);
    assertEqual(state.tasks.map(task => [task.done, task.date]), [[true, '2027-01-08'], [true, '2027-01-09'], [true, '2027-01-10']]);
    const last = state.tasks[2];
    const back = P.uncomplete(state, [{ id: last.id, next: null }], at('2027-01-10', 10));
    assertEqual([back.tasks.length, back.tasks[2].done, back.tasks[2].repeat], [3, false, { ...DAY, times: 3, nth: 3 }], 'annullata: è di nuovo la terza, con la sua regola');
    assertEqual(P.setDone({ tasks: [repeating({ repeat: null })], stats: P.emptyStats() }, 'a', true, at(TODAY)).ended, false, 'una che non si ripete non finisce niente');
  });

  test('ripetizioni che finiscono: fatta la stessa volta su due dispositivi, i conti tornano', () => {
    const rule = nth => ({ ...FRIDAY, times: 4, nth });
    const open = [repeating({ repeat: rule(2) }), repeating({ id: 'b', date: '2027-01-15', repeat: rule(3) })];
    const [, other] = T.toggleDone(open, 'a', true, at(TODAY)).tasks;
    assertEqual([other.id, other.repeat], ['b', rule(4)], 'quella che resta sale di uno');
    const full = [repeating({ repeat: rule(4) }), repeating({ id: 'b', date: '2027-01-15', repeat: rule(4) })];
    assertEqual(T.toggleDone(full, 'a', true, at(TODAY)).tasks.map(task => task.id), ['a'], 'erano già abbastanza: l\'altra esce');
    const free = [repeating({ repeat: FRIDAY }), repeating({ id: 'b', date: '2027-01-15', repeat: FRIDAY })];
    assertEqual(T.toggleDone(free, 'a', true, at(TODAY)).tasks[1], free[1], 'senza una fine non cambia niente');
  });

  test('ripetizioni che finiscono: «Salta questa volta» non conta, e l\'ultima saltata esce', () => {
    const counted = T.skipOccurrence([repeating({ repeat: { ...FRIDAY, times: 3, nth: 3 } })], 'a', TODAY);
    assertEqual([counted.date, counted.tasks[0].repeat], ['2027-01-15', { ...FRIDAY, times: 3, nth: 3 }], 'è ancora la terza');
    const list = [repeating({ id: 'x', repeat: null }), repeating({ repeat: { ...DAY, until: TODAY } }), repeating({ id: 'y', repeat: null })];
    const gone = T.skipOccurrence(list, 'a', TODAY);
    assertEqual([gone.tasks.map(task => task.id), gone.previous, gone.date, gone.index], [['x', 'y'], list[1], null, 1]);
    assertEqual(T.restoreTask(gone.tasks, gone.previous, gone.index), list, 'con «Annulla» torna al suo posto');
    assertEqual(T.skipOccurrence([repeating({ repeat: ANY_3 })], 'a', TODAY).date, '2027-01-11');
  });

  test('ripetizioni che finiscono: nel foglio cambiare la fine è una modifica', () => {
    const task = repeating({ repeat: FRIDAY });
    const edit = repeat => T.updateTask([task], 'a', { ...T.editableFields(task), repeat });
    assertEqual([edit({ ...FRIDAY }).changed, edit({ ...FRIDAY, times: 10 }).changed, edit({ ...FRIDAY, until: '2027-03-12' }).changed], [false, true, true]);
    assertEqual(edit({ ...FRIDAY, times: 10 }).tasks[0].seriesId, 'a', 'la serie resta la stessa');
    const { value, errors } = T.validateInput({ title: 'Prova', duration: '30', energy: 'low', date: TODAY, time: '', repeat: { ...FRIDAY, times: 10, nth: 2 } });
    assertEqual([value.repeat, errors], [{ ...FRIDAY, times: 10, nth: 2 }, {}]);
  });

  /* ---------- Chi le legge ---------- */

  test('ripetizioni che finiscono: l\'Agenda mostra solo le volte che restano', () => {
    const days = rule => Object.keys(A.returnsByDay([repeating({ repeat: rule })], TODAY, '2027-03-31')).sort();
    assertEqual(days({ ...FRIDAY, times: 3 }), ['2027-01-15', '2027-01-22']);
    assertEqual(days({ ...FRIDAY, until: '2027-01-28' }), ['2027-01-15', '2027-01-22']);
    assertEqual(days({ ...FRIDAY, times: 3, nth: 3 }), []);
    assertEqual(days({ ...ANY_3, until: '2027-01-15' }), ['2027-01-11', '2027-01-14']);
  });

  test('ripetizioni che finiscono: nelle abitudini il punto a cui si è, e nessuna volta mancata dopo la fine', () => {
    const life = rule => {
      let state = { tasks: [repeating({ repeat: rule, date: '2027-01-04' })], stats: P.emptyStats() };
      ['2027-01-04', '2027-01-05', '2027-01-07'].forEach(day => {
        const open = state.tasks.find(task => !task.done);
        if (open) state = P.setDone(state, open.id, true, at(day));
      });
      return H.list(state.tasks, state.stats, TODAY)[0];
    };
    const counted = life({ ...DAY, times: 10 });
    assertEqual([counted.rule.replace(/\u00a0/g, ' '), counted.dots.map(dot => dot.state)], ['Ogni giorno · 4ª di 10', ['done', 'done', 'missed', 'done', 'open']]);
    assertEqual(life({ ...DAY, until: '2027-01-09' }).rule, 'Ogni giorno, fino al 9 gennaio');
    const fromDone = P.setDone({ tasks: [repeating({ repeat: ANY_3, date: '2027-01-01' })], stats: P.emptyStats() }, 'a', true, at('2027-01-05'));
    assertEqual(H.list(fromDone.tasks, fromDone.stats, TODAY)[0].dots.map(dot => dot.state), ['done', 'open'], 'quella che si conta da quando la fai non ne ha di mancate');
  });

  test('ripetizioni che finiscono: una vacanza non toglie l\'ultima volta', () => {
    const vacation = { id: 'v1', from: '2027-01-15', to: '2027-01-24', stop: ['a'], createdAt: 1 };
    const settle = rule => V.settle([repeating({ repeat: rule, date: '2027-01-15' })], [vacation], TODAY)[0];
    assertEqual([settle(FRIDAY).date, settle({ ...FRIDAY, times: 3 }).date], ['2027-01-29', '2027-01-29']);
    assertEqual(settle({ ...FRIDAY, times: 3, nth: 2 }).repeat, { ...FRIDAY, times: 3, nth: 2 }, 'il numero resta quello');
    assertEqual(settle({ ...FRIDAY, until: '2027-01-20' }).date, '2027-01-25', 'la regola finisce in vacanza: si fa il giorno del ritorno');
    assertEqual(V.settle([repeating({ repeat: { ...FRIDAY, from: 'done' }, date: '2027-01-15' })], [vacation], TODAY)[0].date, '2027-01-25', 'da quando la fai: il giorno del ritorno');
  });

  test('ripetizioni che finiscono: «Rimettiamoci in pari» salta l\'ultima e la può rimettere', () => {
    const late = repeating({ repeat: { ...DAY, until: '2027-01-07' }, date: '2027-01-05' });
    const other = repeating({ id: 'b', seriesId: 'b', repeat: { ...FRIDAY, times: 4 }, date: '2027-01-01' });
    assertEqual([C.skipText(late, TODAY), C.skipText(other, TODAY)], ['è l\'ultima volta', 'torna oggi']);
    const { tasks, step } = C.skip([late, other], 'a', at(TODAY));
    assertEqual([tasks.map(task => task.id), step.date, C.answerText(step, TODAY)], [['b'], null, 'saltata, era l\'ultima volta']);
    assertEqual(C.revert(tasks, step).tasks, [late, other]);
    assertEqual(C.summaryText([step], TODAY), C.summaryText([C.remove([late, other], 'a').step], TODAY), 'nel conto finale è una che non c\'è più');
    assertEqual(C.answerText({ kind: 'done', points: 12, changes: [], ended: { ...DAY, times: 7, nth: 7 } }, TODAY), 'già fatta, +12 punti · fatte tutte e 7!');
  });

  test('ripetizioni che finiscono: l\'archivio tiene la fine, anche quella che non conosce', () => {
    const rule = { ...FRIDAY, times: 10, nth: 3, domani: 'sì' };
    assertEqual(storage.sanitizeTask(repeating({ repeat: rule })).repeat, rule);
    assertEqual(storage.sanitizeTask(repeating({ repeat: { ...FRIDAY, until: 'mai' } })).repeat, FRIDAY);
  });

  test('ripetizioni che finiscono: due dispositivi che cambiano campi diversi li tengono tutti e due', () => {
    const base = repeating({ repeat: FRIDAY, note: '' });
    const merged = S.merge('task', 'a', base, { ...base, repeat: { ...FRIDAY, times: 10 } }, { ...base, title: 'Fisioterapia' });
    const body = merged && merged.body ? merged.body : merged;
    assertEqual([body.title, body.repeat], ['Fisioterapia', { ...FRIDAY, times: 10 }]);
  });
})();
