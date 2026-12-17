/*
 * Test dei passi di un'attività (P-009, passo 9.1; specifica in docs/passi.md): js/steps.js (pulizia, id, unione passo
 * per passo, unione senza base, recupero della volta dopo creata da una versione di prima) e quello che cambia in
 * js/tasks.js, js/storage.js e js/sync.js. "Adesso" è fisso: giovedì 17/12/2026 alle 9:40 (ora locale).
 */
(function () {
  'use strict';

  const { test, assert, assertEqual } = window.AuraTest;
  const { steps: ST, tasks: T, storage, sync: S, points: P } = window.Aura;

  const NOW = new Date(2026, 11, 17, 9, 40).getTime();
  const DAY = 24 * 60 * 60 * 1000;
  const TODAY = '2026-12-17';
  const ID = /^[A-Za-z0-9]{8}$/;

  const step = (id, title, done = false) => ({ id, title, done });

  function task(id, title, extra) {
    return {
      id, title, duration: 30, energy: 'medium', date: null, time: null, done: false, createdAt: NOW - 3 * DAY,
      completedAt: null, pointsAwarded: null, repeat: null, seriesId: null, ...extra
    };
  }

  /** Una ripetizione di ogni giorno, da oggi. */
  function daily(id, extra) {
    return task(id, 'Pulizie', { date: TODAY, repeat: { every: 'day' }, seriesId: 'serie', ...extra });
  }

  const three = () => [step('aaaaaaa1', 'Cucina', true), step('aaaaaaa2', 'Bagno'), step('aaaaaaa3', 'Camera')];

  /* ---------- Titoli, pulizia e id ---------- */

  test('Passi: il titolo si ripulisce come quello dell\'attività, fino a 80 caratteri', () => {
    assertEqual(ST.cleanTitle('  Scrivere   la\tscaletta  '), 'Scrivere la scaletta');
    assertEqual(ST.cleanTitle('x'.repeat(100)).length, 80);
    assertEqual(ST.cleanTitle('x'.repeat(81)), 'x'.repeat(80), 'ottantuno: si accorcia');
    assertEqual(ST.cleanTitle(42), '', 'un numero non è un titolo');
    assertEqual(ST.cleanTitle(null), '');
    // Un'emoji a cavallo dell'ottantesimo carattere non resta a metà
    const cut = ST.cleanTitle('x'.repeat(79) + '😀 e poi');
    assertEqual(cut, 'x'.repeat(79));
    assert(!/[\uD800-\uDBFF]$/.test(cut), 'niente mezza emoji in fondo');
    assertEqual(ST.cleanTitle('x'.repeat(78) + ' ' + 'y'), 'x'.repeat(78) + ' y', 'ottanta caratteri esatti restano');
    assertEqual(ST.cleanTitle('x'.repeat(79) + ' yyy'), 'x'.repeat(79), 'tagliato su uno spazio: niente spazio in fondo');
  });

  test('Passi: sanitize tiene solo id, titolo e spunta, toglie i passi vuoti e si ferma a 20', () => {
    assertEqual(ST.sanitize(null), []);
    assertEqual(ST.sanitize('passi'), []);
    const clean = ST.sanitize([
      { id: 'aaaaaaa1', title: '  Cucina ', done: true, extra: 1 },
      { id: 'aaaaaaa2', title: '   ', done: true },
      null,
      'Bagno',
      { id: 'aaaaaaa3', title: 'Camera', done: 'sì' }
    ]);
    assertEqual(clean, [step('aaaaaaa1', 'Cucina', true), step('aaaaaaa3', 'Camera')]);
    const many = Array.from({ length: 25 }, (_, i) => step('b' + String(i).padStart(7, '0'), 'Passo ' + (i + 1)));
    const kept = ST.sanitize(many);
    assertEqual(kept.length, 20);
    assertEqual(kept[19].title, 'Passo 20', 'restano i primi 20');
    assertEqual(ST.sanitize([step('aaaaaaa1', 'x'.repeat(90))])[0].title.length, 80);
  });

  test('Passi: un id non valido o doppio ne prende uno nuovo, sempre lo stesso per gli stessi dati', () => {
    const raw = [step('aaaaaaa1', 'Cucina'), step('aaaaaaa1', 'Bagno'), step('no', 'Camera'), { title: 'Sala' }, step('__proto__', 'Balcone')];
    const first = ST.sanitize(raw);
    const second = ST.sanitize(raw);
    assertEqual(first, second, 'la stessa lettura dà gli stessi id (la sincronizzazione non vede una modifica)');
    assertEqual(first[0].id, 'aaaaaaa1', 'il primo tiene il suo');
    assert(first.every(item => ID.test(item.id)), 'tutti gli id sono 8 lettere o cifre');
    assertEqual(new Set(first.map(item => item.id)).size, 5, 'tutti diversi');
    assertEqual(ST.sanitize(first), first, 'ripulire di nuovo non cambia niente');
  });

  test('Passi: le righe del foglio senza id ne prendono uno a caso, e le righe vuote non si salvano', () => {
    const rows = [{ id: 'aaaaaaa1', title: 'Cucina', done: true }, { title: 'Bagno' }, { title: '  ' }, { title: 'Camera', done: true }, { id: 'aaaaaaa1', title: 'Doppio' }];
    const list = ST.fromSheet(rows);
    assertEqual(list.map(item => item.title), ['Cucina', 'Bagno', 'Camera', 'Doppio']);
    assertEqual(list[0], step('aaaaaaa1', 'Cucina', true));
    assert(list.every(item => ID.test(item.id)), 'id validi');
    assertEqual(new Set(list.map(item => item.id)).size, 4, 'una riga con un id già usato ne prende un altro');
    assertEqual(list[2].done, true, 'la spunta resta');
    assertEqual(ST.fromSheet(null), []);
    assert(ID.test(ST.newId(new Set())), 'newId: 8 lettere o cifre');
    const taken = new Set(Array.from({ length: 50 }, () => ST.newId()));
    assert(taken.size === 50, 'id a caso diversi tra loro');
    // Byte finti: quelli da 248 in su si scartano, se no le prime lettere uscirebbero più spesso delle altre.
    const queue = [
      [255, 248, 0, 247, 61, 62, 249, 250, 251, 252, 253, 254, 255, 123, 124, 186],
      [249, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15],
      [10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25],
    ];
    window.crypto.getRandomValues = array => { array.set(queue.shift().slice(0, array.length)); return array; };
    try {
      assertEqual(ST.newId(new Set(['A99A9AAB'])), 'KLMNOPQR', 'scarta 248 e oltre, va avanti nel blocco dopo, evita gli id presi');
      assertEqual(queue.length, 0, 'tre blocchi di byte, non di più');
    } finally {
      delete window.crypto.getRandomValues;
    }
    assert(ID.test(ST.newId()), 'di nuovo i byte veri');
  });

  test('Passi: withSteps, of, same, progress e reset', () => {
    const plain = task('a', 'Spesa');
    assert(ST.withSteps(plain, []) === plain, 'senza passi e senza il campo: la stessa attività');
    const withList = ST.withSteps(plain, three());
    assertEqual(withList.steps, three());
    assert(!('steps' in plain), 'l\'originale non cambia');
    assertEqual(ST.withSteps(withList, []).steps, [], 'tolti tutti: il campo resta, vuoto');
    assert(!('steps' in ST.withSteps(withList, null)), 'null toglie il campo');
    assert(ST.withSteps(plain, null) === plain);
    assert(ST.hasField({ steps: [] }) && !ST.hasField(plain) && !ST.hasField(null), 'hasField');

    assert(ST.same([], undefined) && ST.same(null, []), 'vuoto e assente sono uguali');
    assert(ST.same(three(), three()));
    assert(!ST.same(three(), three().reverse()), 'l\'ordine conta');
    assert(!ST.same(three(), [step('aaaaaaa1', 'Cucina'), ...three().slice(1)]), 'la spunta conta');
    assert(!ST.same(three(), three().slice(0, 2)), 'il numero conta');

    assertEqual(ST.progress(plain), null);
    assertEqual(ST.progress({ steps: [] }), null, 'campo vuoto: niente «0/0»');
    assertEqual(ST.progress(withList), { done: 1, total: 3 });
    assertEqual(ST.of({ steps: 'x' }), []);
    assertEqual(ST.reset(three()), [step('aaaaaaa1', 'Cucina'), step('aaaaaaa2', 'Bagno'), step('aaaaaaa3', 'Camera')]);
  });

  test('Passi: check spunta o toglie la spunta di un passo, e nient\'altro (passo 9.2)', () => {
    const open = task('a', 'Pulizie', { steps: three(), date: TODAY });
    const checked = ST.check(open, 'aaaaaaa2', true);
    assertEqual(checked.steps, [step('aaaaaaa1', 'Cucina', true), step('aaaaaaa2', 'Bagno', true), step('aaaaaaa3', 'Camera')]);
    assertEqual({ ...checked, steps: null }, { ...open, steps: null }, 'gli altri campi restano');
    assertEqual(open.steps, three(), 'l\'originale non cambia');
    assertEqual(ST.check(open, 'aaaaaaa1', false).steps[0], step('aaaaaaa1', 'Cucina'), 'la spunta si toglie');
    assertEqual(ST.check(open, 'aaaaaaa1', 0).steps[0].done, false, 'done è sempre vero o falso');
    assert(ST.check(open, 'aaaaaaa1', true) === open, 'già fatto: la stessa attività');
    assert(ST.check(open, 'aaaaaaa2', false) === open, 'già da fare: la stessa attività');
    assert(ST.check(open, 'zzzzzzzz', true) === open, 'un passo che non c\'è: la stessa attività');
    const done = { ...open, done: true, completedAt: NOW };
    assert(ST.check(done, 'aaaaaaa2', true) === done, 'completata: i passi non cambiano');
    const plain = task('b', 'Spesa');
    assert(ST.check(plain, 'aaaaaaa2', true) === plain, 'senza passi');
    assertEqual(ST.check(null, 'aaaaaaa2', true), null);
  });

  test('Passi: next dà il primo passo da fare, con la sua posizione (passo 9.2)', () => {
    const open = task('a', 'Pulizie', { steps: three() });
    assertEqual(ST.next(open), { step: step('aaaaaaa2', 'Bagno'), index: 1, total: 3 });
    const gap = task('a', 'Pulizie', { steps: [step('aaaaaaa1', 'Cucina'), step('aaaaaaa2', 'Bagno', true)] });
    assertEqual(ST.next(gap), { step: step('aaaaaaa1', 'Cucina'), index: 0, total: 2 }, 'il primo da fare, anche prima di uno fatto');
    const last = task('a', 'Pulizie', { steps: [step('aaaaaaa1', 'Cucina', true), step('aaaaaaa2', 'Bagno', true), step('aaaaaaa3', 'Camera')] });
    assertEqual(ST.next(last).index, 2);
    assertEqual(ST.next(ST.check(last, 'aaaaaaa3', true)), null, 'tutti fatti');
    assertEqual(ST.next(task('b', 'Spesa')), null, 'senza passi');
    assertEqual(ST.next({ steps: [] }), null, 'campo vuoto');
  });

  /* ---------- Unione passo per passo ---------- */

  test('Passi: unione, se una parte è come la base vale l\'altra', () => {
    const base = three();
    const changed = [step('aaaaaaa1', 'Cucina e forno', true)];
    assertEqual(ST.merge(base, base, changed), changed);
    assertEqual(ST.merge(base, changed, base), changed);
    assertEqual(ST.merge(undefined, undefined, changed), changed, 'senza base e senza passi qui: valgono quelli dell\'altro');
  });

  test('Passi: unione, titolo e spunta dello stesso passo si uniscono ognuno come un campo', () => {
    const base = three();
    const local = [step('aaaaaaa1', 'Cucina e forno', true), step('aaaaaaa2', 'Bagno'), step('aaaaaaa3', 'Camera')];
    const remote = [step('aaaaaaa1', 'Cucina', false), step('aaaaaaa2', 'Bagno', true), step('aaaaaaa3', 'Camera da letto')];
    assertEqual(ST.merge(base, local, remote), [
      step('aaaaaaa1', 'Cucina e forno', false), // titolo di qui, spunta tolta altrove
      step('aaaaaaa2', 'Bagno', true),
      step('aaaaaaa3', 'Camera da letto')
    ]);
    // La spunta cambiata da tutte e due le parti: vale quella di qui
    const mine = [step('aaaaaaa1', 'Cucina', false), ...base.slice(1)];
    const theirs = [step('aaaaaaa1', 'Cucina', false), step('aaaaaaa2', 'Bagno', true), base[2]];
    assertEqual(ST.merge(base, mine, theirs)[0].done, false);
  });

  test('Passi: unione, i nuovi restano (prima quelli di qui), e vince la cancellazione', () => {
    const base = three();
    const local = [...base, step('cccccc01', 'Sala')];
    const remote = [...base, step('dddddd01', 'Balcone')];
    assertEqual(ST.merge(base, local, remote).map(item => item.title), ['Cucina', 'Bagno', 'Camera', 'Sala', 'Balcone']);
    // Tolto qui, cambiato altrove: sparisce
    const removedHere = [base[0], base[2], step('cccccc01', 'Sala')];
    const editedThere = [base[0], step('aaaaaaa2', 'Bagno grande', true), base[2]];
    assertEqual(ST.merge(base, removedHere, editedThere).map(item => item.title), ['Cucina', 'Camera', 'Sala']);
    // Tolto altrove, spuntato qui: sparisce
    const checkedHere = [base[0], step('aaaaaaa2', 'Bagno', true), base[2], step('cccccc01', 'Sala')];
    const removedThere = [base[0], base[2]];
    assertEqual(ST.merge(base, checkedHere, removedThere).map(item => item.title), ['Cucina', 'Camera', 'Sala']);
    // Tolti tutti da una parte, uno nuovo dall'altra: resta solo il nuovo
    assertEqual(ST.merge(base, [], [...base, step('dddddd01', 'Balcone')]), [step('dddddd01', 'Balcone')]);
    // Lo stesso passo nuovo da tutte e due le parti (stesso id): una volta sola, quello di qui
    const twinHere = [...base, step('eeeeeee1', 'Garage', true)];
    const twinThere = [...base, step('eeeeeee1', 'Garage')];
    const twins = ST.merge(base, twinHere, twinThere);
    assertEqual(twins.length, 4);
    assertEqual(twins[3], step('eeeeeee1', 'Garage', true));
  });

  test('Passi: unione, dieci nuovi per parte senza internet non si perdono (fino a 20)', () => {
    const base = [];
    const local = Array.from({ length: 10 }, (_, i) => step('l' + String(i).padStart(7, '0'), 'Qui ' + i));
    const remote = Array.from({ length: 10 }, (_, i) => step('r' + String(i).padStart(7, '0'), 'Altrove ' + i));
    const merged = ST.merge(base, local, remote);
    assertEqual(merged.length, 20);
    assertEqual(merged[0].title, 'Qui 0');
    assertEqual(merged[19].title, 'Altrove 9');
    const more = [step('x0000001', 'In più'), ...local];
    assertEqual(ST.merge(base, more, remote).length, 20, 'oltre i 20 restano i primi 20');
    assertEqual(ST.merge(base, more, remote)[19].title, 'Altrove 8');
  });

  test('Passi: unione, 400 casi a caso seguono la regola (seme fisso), anche dentro l\'unione di un\'attività', () => {
    let seed = 20261217;
    const random = () => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed / 2147483648;
    };
    const copy = list => list.map(item => ({ ...item }));
    // Una parte cambia i passi della base: ne toglie, spunta o toglie la spunta, cambia titoli, ne aggiunge in qualunque
    // punto (Invio a metà elenco). Gli id nuovi vengono da pochi possibili, così a volte le due parti scelgono lo stesso.
    const edit = (list, who) => {
      const out = copy(list).filter(() => random() >= 0.2);
      out.forEach(item => {
        if (random() < 0.3) item.done = !item.done;
        if (random() < 0.25) item.title += ' ' + who;
      });
      for (let k = Math.floor(random() * 4); k > 0; k--) {
        const id = 'n000000' + Math.floor(random() * 6);
        if (!out.some(item => item.id === id)) out.splice(Math.floor(random() * (out.length + 1)), 0, step(id, who + ' ' + id.slice(-1), random() < 0.2));
      }
      return out;
    };
    const ids = list => list.map(item => item.id);
    for (let round = 0; round < 400; round++) {
      const base = Array.from({ length: Math.floor(random() * 7) }, (_, i) => step('b000000' + i, 'Passo ' + i, random() < 0.3));
      const local = random() < 0.15 ? copy(base) : edit(base, 'qui');
      const remote = random() < 0.15 ? copy(base) : edit(base, 'là');
      const merged = ST.merge(base, local, remote);
      const where = 'caso ' + round;
      assertEqual(ST.sanitize(merged), merged, where + ': passi validi, id diversi');
      const B = new Map(base.map(item => [item.id, item]));
      const L = new Map(local.map(item => [item.id, item]));
      const R = new Map(remote.map(item => [item.id, item]));
      let expected;
      if (ST.same(local, base)) expected = remote;
      else if (ST.same(remote, base)) expected = local;
      else {
        // L'ordine: quelli della base rimasti da tutte e due le parti (vince la cancellazione), poi i nuovi di qui, poi i
        // nuovi dell'altro
        assertEqual(ids(merged), [
          ...base.filter(item => L.has(item.id) && R.has(item.id)).map(item => item.id),
          ...local.filter(item => !B.has(item.id)).map(item => item.id),
          ...remote.filter(item => !B.has(item.id) && !L.has(item.id)).map(item => item.id)
        ], where + ': ordine e cancellazioni');
        merged.forEach(item => {
          const before = B.get(item.id);
          if (!before) {
            assertEqual(item, L.get(item.id) || R.get(item.id), where + ': un passo nuovo com\'è (di qui, se è di tutte e due)');
            return;
          }
          const mine = L.get(item.id);
          const theirs = R.get(item.id);
          assertEqual(item.title, mine.title !== before.title ? mine.title : theirs.title, where + ': titolo come un campo');
          assertEqual(item.done, mine.done !== before.done ? mine.done : theirs.done, where + ': spunta come un campo');
        });
        assertEqual(ids(ST.merge(base, remote, local)).sort(), ids(merged).sort(), where + ': gli stessi passi a parti scambiate');
      }
      if (expected) assertEqual(merged, expected, where + ': una parte come la base, vale l\'altra');
      // Dentro l'unione di un'attività, con il titolo cambiato da una parte
      const baseTask = task('a', 'Presentazione', { steps: base });
      const localTask = { ...baseTask, title: random() < 0.5 ? 'Presentazione finale' : 'Presentazione', steps: local };
      const remoteTask = { ...baseTask, duration: 45, steps: remote };
      const result = S.merge('task', 'a', baseTask, localTask, remoteTask);
      assertEqual(ST.sanitize(result.steps), merged, where + ': sync.merge');
      assertEqual([result.title, result.duration], [localTask.title, 45], where + ': gli altri campi come prima');
    }
  });

  test('Passi: unione senza base, un passo spuntato qui resta spuntato', () => {
    const remote = ST.reset(three());
    const local = [step('aaaaaaa1', 'Cucina', true), step('aaaaaaa2', 'Bagno', true), step('aaaaaaa3', 'Camera')];
    assertEqual(ST.adopt(local, remote), [step('aaaaaaa1', 'Cucina', true), step('aaaaaaa2', 'Bagno', true), step('aaaaaaa3', 'Camera')]);
    // Spuntato nell'account e da fare qui: resta come nell'account
    assertEqual(ST.adopt(ST.reset(three()), three())[0].done, true);
    // Valgono i passi dell'account: uno che c'è solo qui non entra
    assertEqual(ST.adopt([...local, step('ffffffff', 'Solo qui', true)], remote).length, 3);
    assertEqual(ST.adopt(local, undefined), []);
  });

  /* ---------- Recupero della volta dopo creata da una versione di prima ---------- */

  /** Una volta completata della serie, con o senza il campo dei passi. */
  function doneOccurrence(id, createdAt, completedAt, steps) {
    const extra = { done: true, createdAt, completedAt, pointsAwarded: 5 };
    if (steps !== undefined) extra.steps = steps;
    return daily(id, extra);
  }

  test('Passi: la volta dopo creata da una versione di prima riprende i passi della volta da cui è nata', () => {
    const done = doneOccurrence('serie', NOW - 2 * DAY, NOW - DAY, three());
    const next = daily('serie_20261218', { date: '2026-12-18', createdAt: NOW - DAY });
    const other = task('altro', 'Altro');
    const list = [done, next, other];
    const recovered = ST.recover(list);
    assertEqual(recovered[1].steps, ST.reset(three()), 'stessi id, tutti da fare');
    assert(recovered[0] === done && recovered[2] === other, 'le altre attività non cambiano');
    assert(!('steps' in next), 'l\'originale non cambia');
    assert(ST.recover(recovered) === recovered, 'una volta ripresi, niente cambia più');
  });

  test('Passi: il recupero risale la serie e si ferma a un campo vuoto', () => {
    const first = doneOccurrence('serie', NOW - 3 * DAY, NOW - 2 * DAY, three());
    const middle = { ...doneOccurrence('serie_20261216', NOW - 2 * DAY, NOW - DAY), date: '2026-12-16' };
    const open = daily('serie_20261217', { createdAt: NOW - DAY });
    assertEqual(ST.recover([first, middle, open])[2].steps, ST.reset(three()), 'anche la volta di mezzo era senza campo');
    // La volta di mezzo ha il campo vuoto: i passi erano stati tolti a mano, e non tornano
    const emptied = { ...middle, steps: [] };
    const list = [first, emptied, open];
    assert(ST.recover(list) === list, 'campo vuoto: niente recupero');
    // E il campo vuoto sulla volta da fare: nemmeno
    const kept = [first, middle, { ...open, steps: [] }];
    assert(ST.recover(kept) === kept);
  });

  test('Passi: il recupero non tocca le volte completate, le altre serie e chi non è nato da un completamento', () => {
    const done = doneOccurrence('serie', NOW - 2 * DAY, NOW - DAY, three());
    const cases = [
      [done, { ...daily('serie_x', { createdAt: NOW - DAY }), done: true, completedAt: NOW, pointsAwarded: 5 }],
      [done, daily('altra_x', { seriesId: 'altra', createdAt: NOW - DAY })],
      [done, daily('serie_y', { createdAt: NOW - DAY + 1 })],
      [{ ...done, completedAt: null }, daily('serie_z', { createdAt: NOW - DAY })],
      [doneOccurrence('serie', NOW - 2 * DAY, NOW - DAY, []), daily('serie_w', { createdAt: NOW - DAY })],
      [daily('serie_v', { createdAt: NOW - DAY })],
      // Una volta da fare non è mai quella da cui un'altra è nata, anche con un istante di completamento (dati rovinati)
      [{ ...done, done: false, pointsAwarded: null }, daily('serie_u', { createdAt: NOW - DAY })]
    ];
    cases.forEach((list, i) => assert(ST.recover(list) === list, 'caso ' + i + ': niente cambia'));
    // Due volte completate che rimandano l'una all'altra (dati rovinati): il giro si ferma
    const a = doneOccurrence('serie_a', NOW - DAY, NOW - 2 * DAY);
    const b = doneOccurrence('serie_b', NOW - 2 * DAY, NOW - DAY);
    const loop = [a, b, daily('serie_c', { createdAt: NOW - DAY })];
    assert(ST.recover(loop) === loop, 'nessun giro infinito');
    assertEqual(ST.recover(null), null);
  });

  test('Passi: storage.fromData riprende i passi, tiene il campo vuoto e toglie un campo che non è un elenco', () => {
    const done = doneOccurrence('serie', NOW - 2 * DAY, NOW - DAY, three());
    const state = storage.fromData({
      version: 9,
      tasks: [done, daily('serie_20261218', { date: '2026-12-18', createdAt: NOW - DAY }), task('vuoto', 'Vuoto', { steps: [] }), task('rotto', 'Rotto', { steps: 'x' })],
      stats: P.emptyStats()
    });
    assertEqual(state.tasks[1].steps, ST.reset(three()));
    assertEqual(state.tasks[2].steps, []);
    assert(!('steps' in state.tasks[3]), 'un campo che non è un elenco sparisce');
    assertEqual(storage.sanitizeTask(task('a', 'A', { steps: [{ title: 'Uno' }, { title: '' }] })).steps.length, 1);
  });

  test('Passi: il backup li contiene; uno fatto da una versione di prima ridà i passi alla volta dopo', () => {
    const state = storage.fromData({
      version: 9,
      tasks: [task('a', 'Presentazione', { steps: three() }), task('b', 'Vuoto', { steps: [] }), task('c', 'Spesa')],
      stats: P.emptyStats()
    });
    const back = storage.readBackup(storage.backupFile(state, NOW).text);
    assertEqual(back.error, null);
    assertEqual(back.state.tasks[0].steps, three());
    assertEqual(back.state.tasks[1].steps, [], 'il campo vuoto resta');
    assert(!('steps' in back.state.tasks[2]), 'senza passi: senza campo');
    const old = {
      ...state,
      tasks: [doneOccurrence('serie', NOW - 2 * DAY, NOW - DAY, three()), daily('serie_20261218', { date: '2026-12-18', createdAt: NOW - DAY })]
    };
    const file = JSON.stringify({ format: 'aura-tasks-backup', exportedAt: NOW, data: old });
    assertEqual(storage.readBackup(file).state.tasks[1].steps, ST.reset(three()));
  });

  /* ---------- Attività: foglio, modifiche, ripetizioni ---------- */

  test('Passi: validateInput li prende solo se il foglio li manda, e createTask li salva', () => {
    const base = { title: 'Presentazione', duration: '60', energy: 'high' };
    assert(!('steps' in T.validateInput(base).value), 'senza passi nel modulo: niente campo');
    const { value } = T.validateInput({ ...base, steps: [{ title: 'Scaletta' }, { title: '' }, { title: 'Slide', done: true }] });
    assertEqual(value.steps.map(item => item.title), ['Scaletta', 'Slide']);
    const created = T.createTask(value, NOW);
    assertEqual(created.steps.length, 2);
    assert(ID.test(created.steps[0].id));
    assert(!('steps' in T.createTask(T.validateInput({ ...base, steps: [] }).value, NOW)), 'nessun passo: niente campo');
  });

  test('Passi: updateTask li cambia solo con `steps`; le altre modifiche li lasciano come sono', () => {
    const list = [task('a', 'Presentazione', { date: TODAY, steps: three() })];
    assert(!('steps' in T.editableFields(list[0])), 'i passi non sono tra i campi modificabili di tutti');
    // Come l'Agenda, «Organizza» e l'assistente: { ...editableFields(task), date }
    const moved = T.updateTask(list, 'a', { ...T.editableFields(list[0]), date: '2026-12-18' });
    assert(moved.changed);
    assertEqual(moved.tasks[0].steps, three(), 'spostata: i passi restano');
    // Solo i passi: è una modifica
    const fewer = T.updateTask(list, 'a', { ...T.editableFields(list[0]), steps: three().slice(0, 2) });
    assert(fewer.changed, 'cambiare solo i passi è una modifica');
    assertEqual(fewer.tasks[0].steps.length, 2);
    // Gli stessi passi: nessuna modifica
    assert(!T.updateTask(list, 'a', { ...T.editableFields(list[0]), steps: three() }).changed);
    // Tolti tutti: il campo resta vuoto; null lo toglie («Annulla» di passi aggiunti a chi non li aveva)
    assertEqual(T.updateTask(list, 'a', { ...T.editableFields(list[0]), steps: [] }).tasks[0].steps, []);
    assert(!('steps' in T.updateTask(list, 'a', { ...T.editableFields(list[0]), steps: null }).tasks[0]));
    // Un'attività senza passi salvata con il foglio vuoto non cambia
    const plain = [task('b', 'Spesa')];
    const same = T.updateTask(plain, 'b', { ...T.editableFields(plain[0]), steps: [] });
    assert(!same.changed && same.tasks === plain, 'niente cambia');
  });

  test('Passi: la volta dopo di una ripetizione ha gli stessi passi, con gli stessi id, tutti da fare', () => {
    const occurrence = daily('serie', { steps: three() });
    const { tasks, next } = T.toggleDone([occurrence], 'serie', true, NOW, 5);
    assertEqual(next.steps, ST.reset(three()));
    assertEqual(tasks[0].steps, three(), 'quella completata tiene i suoi');
    assertEqual(next.createdAt, tasks[0].completedAt, 'stesso istante: lo usa il recupero');
    assert(!('steps' in T.toggleDone([daily('serie')], 'serie', true, NOW, 5).next), 'senza il campo: la volta dopo senza');
    assertEqual(T.toggleDone([daily('serie', { steps: [] })], 'serie', true, NOW, 5).next.steps, [], 'campo vuoto: resta vuoto');
    // Togliere la spunta non tocca i passi
    const undone = T.toggleDone(tasks, 'serie', false, NOW + 1000);
    assertEqual(undone.tasks.find(item => item.id === 'serie').steps, three());
  });

  test('Passi: «Salta questa volta» li fa ripartire da capo', () => {
    const occurrence = daily('serie', { steps: three() });
    const skipped = T.skipOccurrence([occurrence], 'serie', TODAY);
    assertEqual(skipped.tasks[0].steps, ST.reset(three()));
    assertEqual(skipped.previous.steps, three(), 'previous serve ad «Annulla»');
    assert(!('steps' in T.skipOccurrence([daily('serie')], 'serie', TODAY).tasks[0]), 'senza passi: senza campo');
  });

  /* ---------- Sincronizzazione ---------- */

  test('Passi: sync.merge unisce i passi passo per passo quando cambiano da tutte e due le parti', () => {
    const base = task('a', 'Presentazione', { steps: three() });
    const local = { ...base, title: 'Presentazione finale', steps: [...three(), step('cccccc01', 'Prova')] };
    const remote = { ...base, duration: 60, steps: [step('aaaaaaa1', 'Cucina', true), step('aaaaaaa2', 'Bagno', true), step('aaaaaaa3', 'Camera')] };
    const merged = S.merge('task', 'a', base, local, remote);
    assertEqual(merged.title, 'Presentazione finale');
    assertEqual(merged.duration, 60);
    assertEqual(merged.steps.map(item => item.title + (item.done ? ' ✓' : '')), ['Cucina ✓', 'Bagno ✓', 'Camera', 'Prova']);
    // Cambiati da una parte sola: valgono quelli
    assertEqual(S.merge('task', 'a', base, { ...base, title: 'X' }, remote).steps, remote.steps);
    assertEqual(S.merge('task', 'a', base, local, { ...base, duration: 45 }).steps, local.steps);
    // Tolti tutti qui, uno nuovo altrove: resta il nuovo; tolti tutti da tutte e due: il campo vuoto
    assertEqual(S.merge('task', 'a', base, { ...base, steps: [] }, { ...base, steps: [...three(), step('dddddd01', 'Balcone')] }).steps, [step('dddddd01', 'Balcone')]);
    assertEqual(S.merge('task', 'a', base, { ...base, steps: [] }, { ...base, steps: [three()[0]] }).steps, []);
  });

  test('Passi: sync.adopt tiene i passi spuntati qui, anche con il completamento', () => {
    const remote = daily('serie_20261218', { createdAt: NOW, steps: ST.reset(three()) });
    const local = { ...remote, steps: [step('aaaaaaa1', 'Cucina', true), ...ST.reset(three()).slice(1)] };
    assertEqual(S.adopt('task', remote.id, local, remote).steps[0].done, true);
    const both = S.adopt('task', remote.id, { ...local, done: true, completedAt: NOW + 1, pointsAwarded: 5 }, remote);
    assertEqual(both.done, true);
    assertEqual(both.steps[0].done, true);
    assert(S.adopt('task', remote.id, remote, remote) === remote, 'niente da tenere: vale il record dell\'account');
    assertEqual(S.adopt('task', remote.id, local, { ...remote, steps: [] }).steps, [], 'tolti nell\'account: restano tolti');
    // L'account senza il campo (una versione di prima, o un'attività che lì non ha mai avuto passi): restano quelli di qui
    const noSteps = daily('x', { createdAt: NOW });
    assertEqual(S.adopt('task', 'x', { ...noSteps, steps: three() }, noSteps).steps, three());
    assertEqual(S.adopt('task', 'x', { ...noSteps, steps: [] }, noSteps).steps, [], 'anche il campo vuoto');
    assertEqual(S.adopt('task', 'x', { ...noSteps, title: 'Qui', steps: three() }, noSteps).title, 'Pulizie', 'il resto è dell\'account');
    const doneHere = S.adopt('task', 'x', { ...noSteps, done: true, completedAt: NOW + 1, pointsAwarded: 5, steps: three() }, noSteps);
    assertEqual([doneHere.done, doneHere.steps], [true, three()], 'con il completamento di qui');
    assert(S.adopt('task', 'x', noSteps, noSteps) === noSteps, 'senza passi da nessuna parte: vale il record dell\'account');
  });

  test('Passi: un\'attività con 20 passi di 80 caratteri resta sotto i 4 KB di un record', () => {
    const title = 'Rivedere la presentazione per la riunione di lunedì, con le note di ciascun repart';
    const steps = Array.from({ length: 20 }, (_, i) => step('s' + String(i).padStart(7, '0'), title.slice(0, 80), i % 2 === 0));
    const big = daily('3f2c1b2a-1234-4abc-9def-0123456789ab_20261217', {
      title: 'Preparare la presentazione per la riunione di lunedì con tutto il reparto commerciale e le note',
      time: '09:30', alerts: 3, steps
    });
    const bytes = new TextEncoder().encode(JSON.stringify(big)).length;
    assert(bytes < 4096, bytes + ' byte');
  });

  /* ---------- Con il server finto di tests/sync.test.js e una versione dell'app di prima ---------- */

  /** Un dispositivo: i suoi dati, il suo localStorage finto, il server. */
  function device(state, server) {
    const map = new Map();
    const area = {
      getItem: key => (map.has(key) ? map.get(key) : null),
      setItem: (key, value) => { map.set(key, String(value)); },
      removeItem: key => { map.delete(key); }
    };
    const holder = { state };
    holder.ctx = {
      get: since => server.get(since),
      post: changes => server.post(changes),
      getState: () => holder.state,
      setState: next => { holder.state = next; return true; },
      loadSync: () => S.load(area),
      saveSync: sync => S.save(sync, area),
      now: () => NOW
    };
    holder.run = () => S.run(holder.ctx);
    return holder;
  }

  const stateWith = tasks => storage.fromData({ version: 9, tasks, stats: P.emptyStats() });
  const record = id => 'task:' + S.recordId(id);

  /** Completa una volta come la versione dell'app di prima, che non conosce i passi: la volta dopo nasce senza il campo. */
  function completeAsOldVersion(holder, id, at) {
    const { tasks, next } = T.toggleDone(holder.state.tasks, id, true, at, 5);
    holder.state = { ...holder.state, tasks: tasks.map(item => (item.id === next.id ? ST.withSteps(item, null) : item)) };
    return next.id;
  }

  test('Passi: con il server, la volta dopo mandata da una versione di prima riprende i passi, e li rimanda', async () => {
    const server = window.AuraTest.fakeSyncServer();
    const fresh = device(stateWith([daily('serie', { steps: three() })]), server);
    assertEqual((await fresh.run()).status, 'ok');
    const old = device(stateWith([]), server);
    assertEqual((await old.run()).status, 'ok');
    const nextId = completeAsOldVersion(old, 'serie', NOW + 1000);
    assertEqual((await old.run()).status, 'ok');
    assert(!('steps' in server.body(record(nextId))), 'la versione di prima la manda senza passi');
    assertEqual((await fresh.run()).status, 'ok');
    assertEqual(fresh.state.tasks.find(item => item.id === nextId).steps, ST.reset(three()), 'qui riprende i passi, da fare');
    assertEqual(server.body(record(nextId)).steps, ST.reset(three()), 'e li manda all\'account');
    assertEqual((await old.run()).status, 'ok');
    assertEqual(old.state.tasks.find(item => item.id === nextId).steps, ST.reset(three()), 'la versione di prima li tiene');
  });

  test('Passi: con il server, la stessa volta completata qui e su una versione di prima senza internet tiene i passi', async () => {
    const server = window.AuraTest.fakeSyncServer();
    const fresh = device(stateWith([daily('serie', { steps: three() })]), server);
    await fresh.run();
    const old = device(stateWith([]), server);
    await old.run();
    // Senza internet: completata qui (la volta dopo ha i passi) e lì (la volta dopo senza), in due istanti diversi
    const here = T.toggleDone(fresh.state.tasks, 'serie', true, NOW + 2000, 5);
    fresh.state = { ...fresh.state, tasks: here.tasks };
    const nextId = completeAsOldVersion(old, 'serie', NOW + 1000);
    assertEqual(here.next.id, nextId, 'la stessa volta dopo, con lo stesso id');
    await old.run();
    assertEqual((await fresh.run()).status, 'ok');
    // Vince il completamento di qui, quindi la volta dopo dell'account non è nata da quell'istante e il recupero non la
    // riconosce: restano i passi di qui, perché l'account non ha il campo
    assertEqual(fresh.state.tasks.find(item => item.id === 'serie').completedAt, NOW + 2000);
    assertEqual(fresh.state.tasks.find(item => item.id === nextId).steps, ST.reset(three()));
    assertEqual(server.body(record(nextId)).steps, ST.reset(three()));
  });
})();
