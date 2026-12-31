/*
 * Test di js/sync.js (P-002, passo 5b; specifica in docs/sincronizzazione.md): record dai dati e dati dai record, id dei
 * record, unione per tipo (campo per campo, orario, cancellazioni, completamenti, sfide, dati di prima), modifiche da
 * mandare, stato salvato, e il giro intero di run() con un server finto che segue le regole di server/src/sync.js.
 * Le prove con il server vero e più dispositivi stanno in server/test/sync-devices.test.mjs.
 * "Adesso" è fisso: venerdì 11/12/2026 alle 10:00 (ora locale).
 */
(function () {
  'use strict';

  const { test, assert, assertEqual } = window.AuraTest;
  const { sync: S, storage, points: P, agenda: AG, habits: H, weeks: W, utils } = window.Aura;

  const NOW = new Date(2026, 11, 11, 10, 0).getTime();
  const HOUR = 60 * 60 * 1000;
  const DAY = 24 * HOUR;
  const TODAY = utils.todayISO(NOW);
  const POINTS = P.pointsFor({ duration: 30, energy: 'medium' });

  /* ---------- Dati di prova ---------- */

  function task(id, title, extra) {
    return {
      id, title, duration: 30, energy: 'medium', date: null, time: null, done: false, createdAt: NOW - 3 * DAY,
      completedAt: null, pointsAwarded: null, repeat: null, seriesId: null, ...extra
    };
  }

  function doneTask(id, title, at, extra) {
    return task(id, title, { done: true, completedAt: at, pointsAwarded: POINTS, ...extra });
  }

  /** Uno stato valido, come lo dà parse(). */
  function make({ tasks = [], rewards = [], stats = {}, look } = {}) {
    return storage.fromData({ version: 9, tasks, rewards, stats: { ...P.emptyStats(), ...stats }, look });
  }

  function reward(id, title, cost, extra) {
    return { id, title, emoji: '🎁', cost, createdAt: NOW - 5 * DAY, ...extra };
  }

  const challengeDay = (at, done) => ({
    at,
    items: [
      { kind: 'count', target: 2, ...(done ? { done: at + HOUR } : {}) },
      { kind: 'focus', target: 10 },
      { kind: 'any', target: 1 }
    ]
  });

  /** Uno stato con un po' di tutto: ogni tipo di record, id strani, campi sconosciuti, dati di prima su più mesi. */
  function richState() {
    const yesterday = NOW - DAY;
    return make({
      tasks: [
        task('t-1', 'Spesa', { date: TODAY, time: '09:30', alerts: 2, extra: 'campo sconosciuto' }),
        doneTask('t-2', 'Palestra', yesterday, { date: utils.todayISO(yesterday), repeat: { every: 'day' }, seriesId: 't-2' }),
        doneTask('__proto__', 'Id scritto a mano', NOW - 2 * HOUR),
        doneTask('con spazi e più di cento caratteri? no, solo spazi', 'Id che il server non accetta', NOW - 3 * HOUR),
        task('x.finto', 'Id che sembra un\'impronta')
      ],
      rewards: [reward('r-1', 'Cinema', 200), reward('r 2', 'Gelato', 50)],
      stats: {
        focusLog: [{ id: 'f 2', day: utils.todayISO(yesterday), minutes: 10 }, { id: 'f-1', day: TODAY, minutes: 25 }],
        spent: [{ id: 's-1', cost: 50, at: NOW - 4 * HOUR, rewardId: 'r 2', title: 'Gelato' }],
        shop: [
          { id: 'b-1', item: 'aurora:sunset', cost: 400, at: NOW - 6 * DAY },
          { id: 'b-2', item: 'repair', cost: 150, at: NOW - 5 * DAY, day: utils.todayISO(NOW - 9 * DAY) }
        ],
        challenges: { [TODAY]: challengeDay(NOW - 2 * HOUR, true), [utils.todayISO(yesterday)]: challengeDay(yesterday - HOUR, false) },
        milestones: [3, 7],
        vacations: [{ id: 'v 1', from: '2026-08-01', to: '2026-08-14', stop: ['t-2'], createdAt: NOW - 90 * DAY }],
        legacy: {
          days: { '2026-10-05': { done: 2, points: 40 }, '2026-11-20': { done: 1, points: 15 } },
          focus: { '2026-11-20': 30 },
          points: 40
        }
      },
      look: { aurora: 'sunset', at: NOW - 6 * DAY }
    });
  }

  /** Il localStorage finto di un dispositivo. */
  function memoryArea() {
    const map = new Map();
    return {
      getItem: key => (map.has(key) ? map.get(key) : null),
      setItem: (key, value) => { map.set(key, String(value)); },
      removeItem: key => { map.delete(key); }
    };
  }

  /* ---------- Server finto ---------- */

  const copy = value => JSON.parse(JSON.stringify(value));

  /**
   * Le regole di server/src/sync.js, in memoria: seq e rev, gli ultimi 8 op di ogni record, conflitti con il record di
   * adesso, pagine in ordine di rev, `full` sotto pruned. `offline` toglie la rete, `fail` risponde con quello stato,
   * `lose` fa sparire la risposta di un POST già scritto.
   */
  function fakeServer({ tag = 'segno-a', page = 500 } = {}) {
    const server = { tag, seq: 0, pruned: 0, records: new Map(), posts: 0, offline: false, fail: null, lose: false };
    const down = () => {
      if (server.offline) return { ok: false, status: 0, data: null };
      if (server.fail) return { ok: false, status: server.fail, data: { error: 'Testo del server ' + server.fail + '.' } };
      return null;
    };
    server.get = async since => {
      const trouble = down();
      if (trouble) return trouble;
      const list = Array.from(server.records.entries()).filter(([, row]) => row.rev > since).sort((a, b) => a[1].rev - b[1].rev);
      const changes = list.slice(0, page).map(([key, row]) => {
        const at = key.indexOf(':');
        return { kind: key.slice(0, at), id: key.slice(at + 1), rev: row.rev, deleted: row.deleted, body: row.deleted ? null : copy(row.body) };
      });
      return { ok: true, status: 200, data: { tag: server.tag, seq: server.seq, full: since < server.pruned, more: list.length > page, changes } };
    };
    server.post = async changes => {
      server.posts++;
      const trouble = down();
      if (trouble) return trouble;
      // I limiti di un invio, come sul server: al massimo 200 modifiche e 256 KB
      if (changes.length > 200) return { ok: false, status: 400, data: { error: 'Dati della sincronizzazione non validi.' } };
      if (new TextEncoder().encode(JSON.stringify({ changes })).length > 256 * 1024) {
        return { ok: false, status: 413, data: { error: 'Un dato è troppo grande per la sincronizzazione.' } };
      }
      const results = copy(changes).map(change => {
        const key = change.kind + ':' + change.id;
        const row = server.records.get(key) || null;
        const before = row && row.ops.find(entry => entry[0] === change.op);
        if (before) return { kind: change.kind, id: change.id, status: 'ok', rev: before[1] };
        if (change.baseRev !== (row ? row.rev : 0)) {
          return {
            kind: change.kind, id: change.id, status: 'conflict', rev: row ? row.rev : 0,
            current: row ? { rev: row.rev, deleted: row.deleted, body: row.deleted ? null : copy(row.body) } : null
          };
        }
        server.seq += 1;
        server.records.set(key, {
          rev: server.seq, deleted: change.deleted === true, body: change.deleted ? null : change.body,
          ops: (row ? row.ops : []).concat([[change.op, server.seq]]).slice(-8)
        });
        return { kind: change.kind, id: change.id, status: 'ok', rev: server.seq };
      });
      if (server.lose) {
        server.lose = false;
        return { ok: false, status: 0, data: null };
      }
      return { ok: true, status: 200, data: { seq: server.seq, results } };
    };
    /** La pulizia: via le cancellazioni con rev fino a `rev`. */
    server.prune = rev => {
      server.records.forEach((row, key) => { if (row.deleted && row.rev <= rev) server.records.delete(key); });
      server.pruned = Math.max(server.pruned, rev);
    };
    server.body = key => (server.records.has(key) ? server.records.get(key).body : undefined);
    return server;
  }
  window.AuraTest.fakeSyncServer = fakeServer; // anche per tests/ui-sync.test.js, che viene dopo

  /** Un dispositivo: i suoi dati, il suo localStorage, il suo collegamento al server. */
  function device(state, server) {
    const area = memoryArea();
    const holder = { state, server, area, saves: 0, failSync: false };
    holder.ctx = {
      get: since => holder.server.get(since),
      post: changes => holder.server.post(changes),
      getState: () => holder.state,
      setState: next => {
        holder.state = next;
        holder.saves++;
        return true;
      },
      loadSync: () => S.load(area),
      saveSync: sync => !holder.failSync && S.save(sync, area),
      now: () => NOW
    };
    holder.run = options => S.run(holder.ctx, options);
    holder.sync = () => S.load(area);
    return holder;
  }

  const titles = state => state.tasks.map(t => t.title).sort();
  const byId = (state, id) => state.tasks.find(t => t.id === id);

  /* ---------- Record ---------- */

  test('sync: id dei record, quelli che il server non accetta diventano un\'impronta', () => {
    assertEqual(S.recordId('3f2c-a_b.c:d'), '3f2c-a_b.c:d');
    const odd = S.recordId('con spazi');
    assert(/^x\.[0-9a-f]{16}$/.test(odd), 'impronta: ' + odd);
    assertEqual(S.recordId('con spazi'), odd, 'sempre la stessa');
    assert(S.recordId('x.abc') !== 'x.abc' && S.recordId('x.abc').startsWith('x.'), '«x.» è solo delle impronte');
    assert(S.recordId('a'.repeat(101)).startsWith('x.'), 'oltre 100 caratteri');
    assertEqual(S.recordId('a'.repeat(100)), 'a'.repeat(100));
    assert(S.recordId('__proto__') === '__proto__', '«__proto__» è un id valido per il server');
  });

  test('sync: l\'id del corpo vale solo se è quello del record; un giorno fuori dal mese del record non entra', () => {
    const records = new Map();
    records.set('task:a', { kind: 'task', id: 'a', body: task('b', 'Id diverso nel corpo') });
    records.set('task:x.0123456789abcdef', { kind: 'task', id: 'x.0123456789abcdef', body: task('qualcosa', 'Impronta che non torna') });
    records.set('legacy:days:2026-11', {
      kind: 'legacy', id: 'days:2026-11', body: { '2026-11-03': { done: 1, points: 5 }, '2026-12-01': { done: 9, points: 90 } }
    });
    const next = S.fromRecords(make(), records);
    assertEqual(next.tasks.map(t => [t.id, t.title]), [['a', 'Id diverso nel corpo']], 'vale l\'id del record; l\'impronta sbagliata non si legge');
    assertEqual(Object.keys(next.stats.legacy.days), ['2026-11-03']);
  });

  test('sync: JSON con le chiavi in ordine, uguale in qualunque ordine', () => {
    assertEqual(S.canonical({ b: 1, a: { d: 2, c: [1, { f: 1, e: 2 }] } }), S.canonical({ a: { c: [1, { e: 2, f: 1 }], d: 2 }, b: 1 }));
    assertEqual(S.canonical({ a: 1, b: undefined }), '{"a":1}');
    assertEqual(S.canonical([undefined, null]), '[null,null]');
  });

  test('sync: dati → record → dati uguali a prima, con ogni tipo e id strani', () => {
    const state = richState();
    const back = S.fromRecords(state, S.toRecords(state));
    assertEqual(S.canonical(back), S.canonical(state));
    // anche partendo da un dispositivo vuoto (ordine nuovo, nessun campo di qui)
    const fresh = S.fromRecords(make(), S.toRecords(state));
    assertEqual(titles(fresh), titles(state));
    assertEqual(S.canonical(fresh.stats), S.canonical(state.stats));
    assertEqual(fresh.stats.totalPoints, state.stats.totalPoints);
    assert(Object.prototype.hasOwnProperty.call(fresh.stats.done, '__proto__'), 'il completamento di «__proto__» c\'è');
    assertEqual(Object.getPrototypeOf(fresh.stats.done), Object.prototype, 'senza cambiare il prototipo');
  });

  test('sync: i record di ogni tipo, con gli id giusti', () => {
    const records = S.toRecords(richState());
    const kinds = {};
    records.forEach(record => { kinds[record.kind] = (kinds[record.kind] || 0) + 1; });
    assertEqual(kinds, { task: 5, reward: 2, done: 3, focus: 2, spent: 1, shop: 2, vacation: 1, challenge: 2, milestone: 2, look: 1, legacy: 4 });
    ['legacy:days:2026-10', 'legacy:days:2026-11', 'legacy:focus:2026-11', 'legacy:points', 'look:look', 'milestone:3', 'task:t-1']
      .forEach(key => assert(records.has(key), key));
    const odd = S.recordId('con spazi e più di cento caratteri? no, solo spazi');
    assertEqual(records.get('done:' + odd).body.id, 'con spazi e più di cento caratteri? no, solo spazi', 'il vero id nel corpo');
    assert(!('id' in records.get('done:t-2').body), 'con un id valido il corpo è { day, points, at }');
    records.forEach((record, key) => assert(/^[A-Za-z0-9_.:-]{1,100}$/.test(record.id), 'id valido: ' + key));
  });

  test('sync: tre anni di dati di prima, ogni record sotto i 4 KB', () => {
    const days = {};
    const focus = {};
    for (let i = 0; i < 3 * 366; i++) {
      const day = utils.addDays('2023-12-01', i);
      days[day] = { done: 9, points: 999 };
      focus[day] = 1440;
    }
    const state = make({ stats: { legacy: { days, focus, points: 123456 } } });
    let legacy = 0;
    S.toRecords(state).forEach(record => {
      if (record.kind !== 'legacy') return;
      legacy++;
      const size = new TextEncoder().encode(JSON.stringify(record.body)).length;
      assert(size <= 4096, record.id + ': ' + size + ' byte');
    });
    assert(legacy >= 72, 'un record per mese: ' + legacy);
  });

  /* ---------- Unione ---------- */

  test('sync: unione campo per campo, i campi cambiati da tutti e due restano', () => {
    const base = task('a', 'Spesa');
    const merged = S.merge('task', 'a', base, { ...base, title: 'Spesa grande' }, { ...base, duration: 60 });
    assertEqual([merged.title, merged.duration], ['Spesa grande', 60]);
  });

  test('sync: sullo stesso campo vale questo dispositivo (arriva dopo al server)', () => {
    const base = task('a', 'Spesa');
    assertEqual(S.merge('task', 'a', base, { ...base, title: 'Qui' }, { ...base, title: 'Altrove' }).title, 'Qui');
    assertEqual(S.merge('task', 'a', base, base, { ...base, title: 'Altrove' }).title, 'Altrove', 'qui non cambiato');
  });

  test('sync: completamento, istante e punti vanno insieme', () => {
    const base = task('a', 'Spesa');
    const local = { ...base, done: true, completedAt: NOW - HOUR, pointsAwarded: POINTS };
    const remote = { ...base, done: true, completedAt: NOW - 2 * HOUR, pointsAwarded: POINTS + 5, title: 'Spesa!' };
    const merged = S.merge('task', 'a', base, local, remote);
    assertEqual([merged.done, merged.completedAt, merged.pointsAwarded, merged.title], [true, NOW - HOUR, POINTS, 'Spesa!']);
    // il completamento fatto altrove, con il titolo cambiato qui: istante e punti dell'altro, senza mescolare
    const other = S.merge('task', 'a', base, { ...base, title: 'Qui' }, remote);
    assertEqual([other.title, other.completedAt, other.pointsAwarded], ['Qui', NOW - 2 * HOUR, POINTS + 5]);
    // completata di nuovo qui (istante nuovo, stessi punti) e annullata altrove: vale tutto il completamento di qui
    const doneBase = { ...base, done: true, completedAt: NOW - 3 * HOUR, pointsAwarded: POINTS };
    const again = S.merge('task', 'a', doneBase, { ...doneBase, completedAt: NOW - HOUR },
      { ...doneBase, done: false, completedAt: null, pointsAwarded: null });
    assertEqual([again.done, again.completedAt, again.pointsAwarded], [true, NOW - HOUR, POINTS]);
  });

  test('sync: cancellazione contro modifica, vince la cancellazione (di qua e di là)', () => {
    const base = reward('r', 'Cinema', 200);
    assertEqual(S.merge('task', 'a', task('a', 'X'), task('a', 'Y'), null), null, 'cancellata altrove');
    assertEqual(S.merge('task', 'a', task('a', 'X'), null, task('a', 'Z')), null, 'cancellata qui');
    assertEqual(S.merge('reward', 'r', base, { ...base, cost: 300 }, null), null);
    assertEqual(S.merge('task', 'a', task('a', 'X'), task('a', 'X'), null), null, 'non cambiata qui: segue il server');
  });

  test('sync: l\'ora cambiata qui e gli avvisi cambiati altrove restano tutti e due', () => {
    const base = task('a', 'Medico', { date: TODAY, time: '09:00' });
    const merged = S.merge('task', 'a', base, { ...base, time: '10:00' }, { ...base, alerts: 3 });
    assertEqual([merged.date, merged.time, merged.alerts], [TODAY, '10:00', 3]);
  });

  test('sync: il giorno tolto qui e l\'ora cambiata altrove danno tutto l\'orario di qui', () => {
    const base = task('a', 'Medico', { date: TODAY, time: '09:00', alerts: 2, repeat: { every: 'day' }, seriesId: 'a' });
    const local = { ...base, date: null, time: null, repeat: null };
    delete local.alerts;
    const merged = S.merge('task', 'a', base, local, { ...base, time: '11:00', title: 'Medico (studio nuovo)' });
    assertEqual([merged.date, merged.time, merged.repeat, 'alerts' in merged, merged.title], [null, null, null, false, 'Medico (studio nuovo)']);
    assert(storage.sanitizeTask(merged) !== null, 'valida');
    // il giorno tolto qui, la ripetizione aggiunta altrove: tutto l'orario di qui, anche la serie
    const plain = task('b', 'Corsa', { date: TODAY });
    const both = S.merge('task', 'b', plain, { ...plain, date: null }, { ...plain, repeat: { every: 'day' }, seriesId: 'b' });
    assertEqual([both.date, both.repeat, both.seriesId], [null, null, null]);
  });

  test('sync: il giorno di una ripetizione va con la vacanza che lo ha scelto (P-018)', () => {
    const pause = { id: 'v', from: '2026-12-28', to: '2027-01-06', now: '2027-01-07', was: '2026-12-28' };
    const base = task('a', 'Palestra', { date: '2027-01-07', repeat: { every: 'day' }, seriesId: 'a', pause });
    // qui è stata messa a mano il 2 gennaio, altrove la vacanza si è allungata: vale tutto quello di qui, non metà e metà
    const local = { ...base, date: '2027-01-02', pause: { ...pause, now: '2027-01-02', free: true, was: undefined } };
    const remote = { ...base, date: '2027-01-10', title: 'Palestra nuova', pause: { ...pause, to: '2027-01-09', now: '2027-01-10' } };
    const merged = S.merge('task', 'a', base, local, remote);
    assertEqual([merged.date, merged.pause.now, merged.pause.to, merged.title], ['2027-01-02', '2027-01-02', '2027-01-06', 'Palestra nuova']);
    // qui solo il titolo: giorno e vacanza dell'altro
    const other = S.merge('task', 'a', base, { ...base, title: 'Qui' }, remote);
    assertEqual([other.date, other.pause.to, other.title], ['2027-01-10', '2027-01-09', 'Qui']);
  });

  test('sync: una vacanza, i due giorni vanno insieme, il resto campo per campo; tolta altrove sparisce', () => {
    const base = { id: 'v', from: '2026-12-28', to: '2027-01-06', stop: ['a'], createdAt: 1 };
    const local = { ...base, to: '2027-01-02' };
    const remote = { ...base, from: '2027-01-04', to: '2027-01-08', stop: ['a', 'b'] };
    assertEqual(S.merge('vacation', 'v', base, local, remote), { ...base, to: '2027-01-02', stop: ['a', 'b'] }, 'mai dal 4 al 2');
    assertEqual(S.merge('vacation', 'v', base, local, null), null);
    assertEqual(S.merge('vacation', 'v', base, base, remote), remote);
  });

  test('sync: completamenti, vince l\'ultimo arrivato anche contro una cancellazione', () => {
    const base = { day: TODAY, points: POINTS, at: NOW - 2 * HOUR };
    const again = { day: TODAY, points: POINTS, at: NOW - HOUR };
    assertEqual(S.merge('done', 'a', base, again, null), again, 'completata di nuovo qui, annullata altrove');
    assertEqual(S.merge('done', 'a', base, null, again), null, 'annullata qui, ricompletata altrove: qui arriva dopo');
    assertEqual(S.merge('done', 'a', base, base, again), again, 'qui non cambiato');
  });

  test('sync: focus, riscatti, acquisti e traguardi, vale il server', () => {
    const entry = { id: 's', cost: 10, at: NOW, rewardId: null, title: 'Premio' };
    assertEqual(S.merge('spent', 's', entry, entry, null), null, '«Annulla» altrove');
    assertEqual(S.merge('shop', 'b', null, { id: 'b', item: 'repair', cost: 150, at: NOW, day: TODAY }, null), null);
    assertEqual(S.merge('focus', 'f', null, { id: 'f', day: TODAY, minutes: 5 }, { id: 'f', day: TODAY, minutes: 25 }).minutes, 25);
    assertEqual(S.merge('milestone', '3', null, {}, {}), {});
  });

  test('sync: sfide, il primo insieme del giorno vince, poi sfida per sfida', () => {
    const base = challengeDay(NOW - 3 * HOUR, false);
    const other = challengeDay(NOW - 2 * HOUR, false);
    assertEqual(S.merge('challenge', TODAY, base, base, other), other, 'non cambiate qui');
    const mine = { ...base, items: base.items.map((item, i) => (i === 0 ? { ...item, done: NOW - HOUR } : item)) };
    assertEqual(S.merge('challenge', TODAY, base, mine, other), other, '`at` diverso: vale quello del server');
    const theirs = { ...base, items: base.items.map((item, i) => (i === 1 ? { ...item, done: NOW - 30 * 60000 } : item)) };
    const merged = S.merge('challenge', TODAY, base, mine, theirs);
    assertEqual(merged.items.map(item => Boolean(item.done)), [true, true, false]);
    assertEqual(merged.at, base.at);
  });

  test('sync: dati di prima, per ogni giorno e numero il più alto', () => {
    const a = { '2026-11-01': { done: 2, points: 10 }, '2026-11-02': { done: 1, points: 30 } };
    const b = { '2026-11-01': { done: 1, points: 50 }, '2026-11-03': { done: 4, points: 4 } };
    assertEqual(S.canonical(S.merge('legacy', 'days:2026-11', {}, a, b)), S.canonical({
      '2026-11-01': { done: 2, points: 50 }, '2026-11-02': { done: 1, points: 30 }, '2026-11-03': { done: 4, points: 4 }
    }));
    assertEqual(S.canonical(S.merge('legacy', 'focus:2026-11', null, { '2026-11-01': 20 }, { '2026-11-01': 35, '2026-11-02': 5 })),
      S.canonical({ '2026-11-01': 35, '2026-11-02': 5 }));
    assertEqual(S.merge('legacy', 'points', null, { points: 7 }, { points: 3 }).points, 7);
    assertEqual(S.canonical(S.merge('legacy', 'days:2026-11', {}, { '2026-11-04': { done: 1, points: 9 } }, { '2026-11-04': { done: 3, points: 2 } })),
      S.canonical({ '2026-11-04': { done: 3, points: 9 } }), 'il numero più alto da tutte e due le parti');
  });

  test('sync: senza base vale l\'account (primo accesso), i dati di prima con il massimo', () => {
    assertEqual(S.adopt('task', 'a', task('a', 'Qui'), task('a', 'Account')).title, 'Account');
    assertEqual(S.adopt('task', 'a', task('a', 'Qui'), null), null, 'cancellata nell\'account');
    assertEqual(S.adopt('task', 'a', doneTask('a', 'Qui', NOW), null), null, 'cancellata nell\'account, anche se completata qui');
    assertEqual(S.adopt('legacy', 'points', { points: 9 }, { points: 4 }).points, 9);
  });

  test('sync: senza base, un completamento fatto qui resta (la volta dopo nata su due dispositivi)', () => {
    const here = doneTask('s_20261212', 'Corsa', NOW, { pointsAwarded: 24, date: '2026-12-12', repeat: { every: 'day' }, seriesId: 's' });
    const account = task('s_20261212', 'Corsa al parco', { date: '2026-12-12', repeat: { every: 'day' }, seriesId: 's', duration: 45 });
    const kept = S.adopt('task', 's_20261212', here, account);
    assertEqual([kept.done, kept.completedAt, kept.pointsAwarded], [true, NOW, 24], 'completamento di qui');
    assertEqual([kept.title, kept.duration, kept.createdAt], ['Corsa al parco', 45, account.createdAt], 'il resto dall\'account');
    const there = doneTask('s_20261212', 'Corsa', NOW - HOUR, { pointsAwarded: 12 });
    assertEqual(S.adopt('task', 's_20261212', here, there), there, 'completata anche nell\'account: vale quella');
    assertEqual(S.adopt('task', 's_20261212', task('s_20261212', 'Corsa'), there), there, 'da fare qui: vale l\'account');
  });

  /* ---------- Modifiche da mandare ---------- */

  test('sync: modifiche da mandare, nuove, cambiate e cancellate, con baseRev e op', () => {
    const records = S.toRecords(make({ tasks: [task('a', 'Uno'), task('b', 'Due cambiata')] }));
    const base = {
      'task:b': { rev: 4, body: task('b', 'Due') },
      'task:c': { rev: 5, body: task('c', 'Tre') },
      'task:d': { rev: 6, body: null }
    };
    records.forEach((record, key) => { if (record.kind !== 'task') base[key] = { rev: 1, body: record.body }; });
    const { changes, skipped } = S.diff(records, base);
    assertEqual(skipped, 0);
    assertEqual(changes.map(c => [c.kind, c.id, c.baseRev, Boolean(c.deleted)]), [['task', 'a', 0, false], ['task', 'b', 4, false], ['task', 'c', 5, true]]);
    changes.forEach(change => assert(/^[A-Za-z0-9_-]{8,64}$/.test(change.op), 'op: ' + change.op));
    assert(!('body' in changes[2]), 'una cancellazione senza corpo');
    const again = S.diff(records, base).changes;
    assertEqual(again.map(c => c.op), changes.map(c => c.op), 'la stessa modifica ha lo stesso op');
    const moved = S.diff(records, { ...base, 'task:b': { rev: 7, body: task('b', 'Due') } }).changes;
    assert(moved[1].op !== changes[1].op, 'con un\'altra baseRev cambia');
  });

  test('sync: non si cancellano focus, traguardi, sfide e dati illeggibili; gli acquisti sì', () => {
    const base = {
      'focus:f': { rev: 1, body: { id: 'f', day: TODAY, minutes: 25 } },
      'milestone:3': { rev: 2, body: {} },
      [`challenge:${TODAY}`]: { rev: 3, body: challengeDay(NOW, false) },
      'task:rotta': { rev: 4, body: { id: 'rotta', title: '' } },
      'shop:b': { rev: 5, body: { id: 'b', item: 'aurora:sunset', cost: 400, at: NOW } }
    };
    const { changes } = S.diff(new Map(), base);
    assertEqual(changes.map(c => c.kind + ':' + c.id + ':' + Boolean(c.deleted)), ['shop:b:true']);
  });

  test('sync: un corpo oltre i 4 KB resta qui, gli altri partono', () => {
    const big = task('grande', 'Grande', { altro: 'x'.repeat(5000) });
    const { changes, skipped } = S.diff(S.toRecords(make({ tasks: [big, task('piccola', 'Piccola')] })), {});
    assertEqual(skipped, 1);
    assert(changes.some(c => c.id === 'piccola') && !changes.some(c => c.id === 'grande'));
    // in byte, come sul server: 2.100 «è» sono 4.200 byte
    const accented = task('accenti', 'Accenti', { altro: 'è'.repeat(2100) });
    assertEqual(S.diff(S.toRecords(make({ tasks: [accented] })), {}).skipped, 1, 'in byte, non in caratteri');
  });

  test('sync: un\'attività troppo grande tiene qui anche il suo completamento, e il contrario', () => {
    const kinds = changes => changes.filter(c => c.kind === 'task' || c.kind === 'done')
      .map(c => c.kind + ':' + c.id + (c.deleted ? ':-' : '')).sort();
    const big = doneTask('grande', 'Grande', NOW - HOUR, { altro: 'x'.repeat(5000) });
    const state = make({ tasks: [big, doneTask('piccola', 'Piccola', NOW - 2 * HOUR)] });
    assert(state.stats.done.grande, 'il completamento c\'è');
    const { changes, skipped } = S.diff(S.toRecords(state), {});
    assertEqual([kinds(changes), skipped], [['done:piccola', 'task:piccola'], 1], 'né l\'attività né il completamento');
    // Annullata con l'attività ancora troppo grande: anche la cancellazione del completamento resta qui
    const open = task('grande', 'Grande', { altro: 'x'.repeat(5000) });
    const event = { day: TODAY, points: POINTS, at: NOW - HOUR };
    const base = { 'task:grande': { rev: 3, body: doneTask('grande', 'Grande', NOW - HOUR) }, 'done:grande': { rev: 4, body: event } };
    assertEqual(kinds(S.diff(S.toRecords(make({ tasks: [open] })), base).changes), [], 'niente parte');
    // Il completamento troppo grande (un campo sconosciuto): resta qui anche l'attività, ma la sua cancellazione parte
    const heavy = { done: { a: { ...event, extra: 'x'.repeat(5000) } } };
    const done = make({ tasks: [doneTask('a', 'Spesa', NOW - HOUR)], stats: heavy });
    const alone = S.diff(S.toRecords(done), {});
    assertEqual([kinds(alone.changes), alone.skipped], [[], 1]);
    const gone = S.diff(S.toRecords(make({ stats: heavy })), { 'task:a': { rev: 2, body: task('a', 'Spesa') } });
    assertEqual([kinds(gone.changes), gone.skipped], [['task:a:-'], 1], 'l\'attività cancellata sparisce anche altrove');
  });

  test('sync: i dati di prima non scendono mai sotto la base', () => {
    const records = new Map([['legacy:points', { kind: 'legacy', id: 'points', body: { points: 5 } }]]);
    assertEqual(S.diff(records, { 'legacy:points': { rev: 2, body: { points: 9 } } }).changes, [], 'più basso: niente');
    const up = S.diff(records, { 'legacy:points': { rev: 2, body: { points: 3 } } }).changes;
    assertEqual([up.length, up[0].body.points, up[0].baseRev], [1, 5, 2]);
  });

  test('sync: i record che non si cancellano tornano dalla base', () => {
    const records = new Map([['legacy:points', { kind: 'legacy', id: 'points', body: { points: 5 } }]]);
    const base = {
      'focus:f': { rev: 1, body: { id: 'f', day: TODAY, minutes: 25 } },
      'legacy:points': { rev: 2, body: { points: 9 } },
      'task:a': { rev: 3, body: task('a', 'Cancellata qui') }
    };
    assert(S.restoreKept(records, base));
    assertEqual([records.has('focus:f'), records.get('legacy:points').body.points, records.has('task:a')], [true, 9, false]);
    assert(!S.restoreKept(records, base), 'la seconda volta non cambia niente');
  });

  test('sync: stato salvato ripulito', () => {
    assertEqual(S.normalize(null), S.emptySync());
    assertEqual(S.normalize({ since: 9, base: { 'task:a': { rev: 1, body: {} } }, lastAt: 5 }), { ...S.emptySync(), lastAt: 5 }, 'senza segno');
    const good = { op: 'o1234567890abcdef', kind: 'task', id: 'a', baseRev: 0, body: { id: 'a' } };
    const sync = S.normalize({
      tag: 'segno', since: 12,
      base: { 'task:a': { rev: 3, body: { id: 'a' } }, 'task:b': { rev: 0, body: {} }, 'nuovo:c': { rev: 1, body: {} }, 'done:d': { rev: 2, body: null }, 'task:e': { rev: 1, body: [] } },
      pending: [good, { ...good }, { ...good, id: 'x', deleted: true }, { ...good, id: 'y', body: null }, { ...good, id: 'z', op: 'corto' }]
    });
    assertEqual(Object.keys(sync.base), ['task:a', 'done:d']);
    assertEqual(sync.pending.map(c => c.id), ['a'], 'doppione, cancellazione con corpo, corpo mancante, op sbagliato: via');
    assertEqual(sync.since, 12);
  });

  /* ---------- Dati dai record ---------- */

  test('sync: un completamento annullato altrove toglie giorni e punti, senza finire nei dati di prima', () => {
    const state = make({ tasks: [doneTask('a', 'Spesa', NOW - HOUR), doneTask('b', 'Posta', NOW - 2 * HOUR)] });
    assertEqual(state.stats.totalPoints, 2 * POINTS);
    const records = S.toRecords(state);
    records.delete('done:a');
    records.set('task:a', { kind: 'task', id: 'a', body: { ...byId(state, 'a'), done: false, completedAt: null, pointsAwarded: null } });
    const next = S.fromRecords(state, records);
    assertEqual([next.stats.totalPoints, next.stats.days[TODAY].done], [POINTS, 1]);
    assertEqual(next.stats.legacy.days, {}, 'niente nei dati di prima');
    assertEqual(Object.keys(next.stats.done), ['b']);
  });

  test('sync: un\'attività completata senza il suo completamento lo riceve nel giorno di completedAt', () => {
    const state = make({ tasks: [task('a', 'Spesa')] });
    const records = S.toRecords(state);
    records.set('task:a', { kind: 'task', id: 'a', body: doneTask('a', 'Spesa', NOW - DAY) });
    const next = S.fromRecords(state, records);
    assertEqual(next.stats.done.a, { day: utils.todayISO(NOW - DAY), points: POINTS, at: NOW - DAY });
    assertEqual(next.stats.totalPoints, POINTS);
  });

  test('sync: lo stesso colore comprato su due dispositivi, ognuno tiene il primo', () => {
    const first = { kind: 'shop', id: 'b-2', body: { id: 'b-2', item: 'aurora:forest', cost: 400, at: NOW - 2 * HOUR } };
    const second = { kind: 'shop', id: 'b-1', body: { id: 'b-1', item: 'aurora:forest', cost: 400, at: NOW - HOUR } };
    const base = make();
    const one = S.fromRecords(base, new Map([['shop:b-1', second], ['shop:b-2', first]]));
    const two = S.fromRecords(base, new Map([['shop:b-2', first], ['shop:b-1', second]]));
    assertEqual(one.stats.shop.map(e => e.id), ['b-2']);
    assertEqual(two.stats.shop.map(e => e.id), ['b-2']);
  });

  test('sync: i premi oltre 30 arrivati da un altro dispositivo restano tutti', () => {
    const records = new Map();
    for (let i = 0; i < 35; i++) records.set('reward:r' + i, { kind: 'reward', id: 'r' + i, body: reward('r' + i, 'Premio ' + i, 10 + i, { createdAt: NOW - i }) });
    assertEqual(S.fromRecords(make(), records).rewards.length, 35);
  });

  test('sync: le attività che c\'erano restano al loro posto, quelle nuove dopo, per data', () => {
    const state = make({ tasks: [task('z', 'Prima', { createdAt: NOW - DAY }), task('a', 'Seconda', { createdAt: NOW - 3 * DAY })] });
    const records = S.toRecords(state);
    records.set('task:n2', { kind: 'task', id: 'n2', body: task('n2', 'Nuova dopo', { createdAt: NOW }) });
    records.set('task:n1', { kind: 'task', id: 'n1', body: task('n1', 'Nuova prima', { createdAt: NOW - 10 * DAY }) });
    assertEqual(S.fromRecords(state, records).tasks.map(t => t.id), ['z', 'a', 'n1', 'n2']);
  });

  /* ---------- Una sincronizzazione intera ---------- */

  test('sync: primo accesso con un account vuoto, tutto parte e la volta dopo niente', async () => {
    const server = fakeServer();
    const phone = device(richState(), server);
    const result = await phone.run();
    assertEqual([result.status, result.joined, result.skipped], ['ok', { here: 5, account: 0 }, 0]);
    assertEqual(server.records.size, S.toRecords(phone.state).size);
    const sync = phone.sync();
    assertEqual([sync.tag, sync.since, sync.pending.length, sync.lastAt], ['segno-a', server.seq, 0, NOW]);
    const posts = server.posts;
    const again = await phone.run();
    assertEqual([again.status, again.joined, server.posts], ['ok', null, posts], 'niente da mandare');
  });

  test('sync: primo accesso a un account vuoto e l\'invio non arriva: la volta dopo le attività restano', async () => {
    const server = fakeServer();
    const phone = device(make({ tasks: [task('a', 'Spesa'), task('b', 'Palestra')] }), server);
    const good = server.post;
    server.post = async () => ({ ok: false, status: 0, data: null }); // la rete cade proprio all'invio
    assertEqual((await phone.run()).status, 'offline');
    server.post = good;
    const sync = phone.sync();
    const count = S.toRecords(phone.state).size;
    assertEqual([sync.tag, sync.since, sync.pending.length], ['segno-a', 0, count], 'il segno c\'è, le modifiche in sospeso');
    assertEqual((await phone.run()).status, 'ok');
    // La prima pagina, chiesta prima di rimandarle, non le ha: non vuol dire che sono state cancellate
    assertEqual(titles(phone.state), ['Palestra', 'Spesa']);
    assertEqual([server.records.size, phone.sync().since, phone.sync().pending.length], [count, server.seq, 0]);
  });

  test('sync: lo stesso backup su due telefoni, niente doppioni e niente punti contati due volte', async () => {
    const server = fakeServer();
    const one = device(richState(), server);
    const two = device(richState(), server);
    await one.run();
    const result = await two.run();
    assertEqual([result.status, result.joined], ['ok', null], 'tutto già nell\'account: niente avviso');
    assertEqual(titles(two.state), titles(one.state));
    assertEqual([two.state.stats.totalPoints, two.state.stats.bestStreak], [one.state.stats.totalPoints, one.state.stats.bestStreak]);
    assertEqual(two.state.stats.totalPoints, richState().stats.totalPoints);
  });

  test('sync: primo accesso con dati qui e nell\'account, l\'avviso li conta', async () => {
    const server = fakeServer();
    const pc = device(make({ tasks: [task('a', 'Dal PC'), task('b', 'Anche dal PC')] }), server);
    await pc.run();
    const phone = device(make({ tasks: [task('c', 'Dal telefono')] }), server);
    const result = await phone.run();
    assertEqual(result.joined, { here: 1, account: 2 });
    assertEqual(titles(phone.state), ['Anche dal PC', 'Dal PC', 'Dal telefono']);
    await pc.run();
    assertEqual(titles(pc.state), titles(phone.state));
  });

  test('sync: modifiche su campi diversi da due dispositivi restano tutte e due', async () => {
    const server = fakeServer();
    const one = device(make({ tasks: [task('a', 'Spesa')] }), server);
    await one.run();
    const two = device(make(), server);
    await two.run();
    one.state = { ...one.state, tasks: [{ ...byId(one.state, 'a'), title: 'Spesa grande' }] };
    two.state = { ...two.state, tasks: [{ ...byId(two.state, 'a'), duration: 90 }] };
    await one.run();
    await two.run();
    await one.run();
    [one, two].forEach(d => assertEqual([byId(d.state, 'a').title, byId(d.state, 'a').duration], ['Spesa grande', 90]));
  });

  test('sync: sullo stesso campo vince la modifica arrivata dopo al server', async () => {
    const server = fakeServer();
    const one = device(make({ tasks: [task('a', 'Spesa')] }), server);
    await one.run();
    const two = device(make(), server);
    await two.run();
    one.state = { ...one.state, tasks: [{ ...byId(one.state, 'a'), title: 'Dal primo' }] };
    two.state = { ...two.state, tasks: [{ ...byId(two.state, 'a'), title: 'Dal secondo' }] };
    await one.run();
    await two.run(); // conflitto: unisce e rimanda, arriva dopo
    await one.run();
    assertEqual([byId(one.state, 'a').title, byId(two.state, 'a').title], ['Dal secondo', 'Dal secondo']);
  });

  test('sync: una vacanza segnata su un dispositivo arriva all\'altro, e chi torna prima la finisce per tutti e due', async () => {
    const server = fakeServer();
    const V = window.Aura.vacation;
    const today = TODAY;
    const run = task('corsa', 'Corsa', { date: today, repeat: { every: 'day' }, seriesId: 'corsa' });
    const settle = (state, day, stats = state.stats) => ({ ...state, stats, tasks: V.settle(state.tasks, V.listOf(stats), day) });
    const phone = device(make({ tasks: [run] }), server);
    const computer = device(make({ tasks: [run] }), server);
    await phone.run();
    await computer.run();
    const { vacations, vacation } = V.save([], { from: today, to: utils.addDays(today, 9), stop: ['corsa'] }, NOW);
    phone.state = settle(phone.state, today, { ...phone.state.stats, vacations });
    await phone.run();
    await computer.run();
    assertEqual(V.listOf(computer.state.stats), [vacation]);
    assertEqual(byId(computer.state, 'corsa').date, utils.addDays(today, 10));
    assert(V.settle(computer.state.tasks, vacations, today) === computer.state.tasks, 'sul secondo dispositivo non c\'è altro da spostare');
    const back = utils.addDays(today, 4);
    computer.state = settle(computer.state, back, { ...computer.state.stats, vacations: V.end(vacations, vacation.id, back) });
    await computer.run();
    await phone.run();
    assertEqual([V.listOf(phone.state.stats)[0].to, byId(phone.state, 'corsa').date], [utils.addDays(today, 3), back]);
    assertEqual('pause' in byId(phone.state, 'corsa'), false);
  });

  test('sync: un\'attività cancellata su uno e cambiata sull\'altro sparisce da tutti e due', async () => {
    const server = fakeServer();
    const one = device(make({ tasks: [task('a', 'Spesa'), task('b', 'Resta')] }), server);
    await one.run();
    const two = device(make(), server);
    await two.run();
    one.state = { ...one.state, tasks: one.state.tasks.filter(t => t.id !== 'a') };
    two.state = { ...two.state, tasks: two.state.tasks.map(t => (t.id === 'a' ? { ...t, title: 'Spesa cambiata' } : t)) };
    await one.run();
    await two.run();
    await one.run();
    assertEqual([titles(one.state), titles(two.state)], [['Resta'], ['Resta']]);
    assert(server.records.get('task:a').deleted, 'sul server resta la cancellazione');
  });

  test('sync: risposta persa, il secondo invio è uguale e il server non scrive due volte', async () => {
    const server = fakeServer();
    const phone = device(make({ tasks: [task('a', 'Spesa')] }), server);
    await phone.run();
    phone.state = { ...phone.state, tasks: [{ ...byId(phone.state, 'a'), title: 'Spesa cambiata' }] };
    server.lose = true;
    const lost = await phone.run();
    assertEqual(lost.status, 'offline');
    const seq = server.seq;
    assertEqual(phone.sync().pending.length, 1, 'la modifica resta in sospeso');
    const result = await phone.run();
    assertEqual([result.status, server.seq, phone.sync().pending.length], ['ok', seq, 0], 'nessuna rev nuova');
    assertEqual(server.body('task:a').title, 'Spesa cambiata');
  });

  test('sync: dopo la risposta persa, la modifica arrivata dopo da un altro dispositivo vince', async () => {
    const server = fakeServer();
    const one = device(make({ tasks: [task('a', 'Spesa')] }), server);
    await one.run();
    const two = device(make(), server);
    await two.run();
    one.state = { ...one.state, tasks: [{ ...byId(one.state, 'a'), title: 'Dal primo' }] };
    server.lose = true;
    await one.run(); // scritta, ma il primo non lo sa
    two.state = { ...two.state, tasks: [{ ...byId(two.state, 'a'), title: 'Dal secondo, dopo' }] };
    await two.run();
    await one.run();
    assertEqual([byId(one.state, 'a').title, byId(two.state, 'a').title], ['Dal secondo, dopo', 'Dal secondo, dopo']);
  });

  test('sync: un altro account si ferma e chiede; con «Unisci» parte il primo accesso', async () => {
    const first = fakeServer({ tag: 'segno-a' });
    const phone = device(make({ tasks: [task('a', 'Spesa')] }), first);
    await phone.run();
    const other = fakeServer({ tag: 'segno-b' });
    await device(make({ tasks: [task('b', 'Dell\'altro account')] }), other).run();
    phone.server = other;
    const before = S.canonical(phone.state);
    const result = await phone.run();
    assertEqual([result.status, S.canonical(phone.state) === before, other.posts], ['otherAccount', true, 1], 'niente unito, niente mandato');
    assertEqual(phone.sync().tag, 'segno-a');
    const joined = await phone.run({ join: true });
    assertEqual([joined.status, joined.joined], ['ok', { here: 1, account: 1 }]);
    assertEqual([titles(phone.state), phone.sync().tag], [['Dell\'altro account', 'Spesa'], 'segno-b']);
  });

  test('sync: senza internet e con le risposte del server, il motivo dello stop', async () => {
    const server = fakeServer();
    const phone = device(make({ tasks: [task('a', 'Spesa')] }), server);
    server.offline = true;
    assertEqual((await phone.run()).status, 'offline');
    server.offline = false;
    const expected = { 401: 'signedOut', 404: 'notReady', 413: 'full', 429: 'limited', 503: 'busy', 500: 'odd' };
    for (const code of Object.keys(expected)) {
      server.fail = Number(code);
      const result = await phone.run();
      assertEqual([result.status, result.text], [expected[code], 'Testo del server ' + code + '.'], code);
    }
    server.fail = null;
    const good = server.get;
    server.get = async since => ({ ...(await good(since)), data: { tag: 'segno-a', seq: 'tanti' } });
    assertEqual((await phone.run()).status, 'odd', 'risposta strana');
    server.get = good;
    assertEqual((await phone.run()).status, 'ok');
    assertEqual(server.body('task:a').title, 'Spesa');
  });

  test('sync: 413 sull\'invio, quello che arriva dal server si unisce lo stesso', async () => {
    const server = fakeServer();
    const one = device(make({ tasks: [task('a', 'Dal primo')] }), server);
    await one.run();
    const two = device(make({ tasks: [task('b', 'Dal secondo')] }), server);
    const good = server.post;
    server.post = async () => ({ ok: false, status: 413, data: { error: 'Sincronizzazione ferma: troppi dati sul server.' } });
    const result = await two.run();
    assertEqual([result.status, titles(two.state)], ['full', ['Dal primo', 'Dal secondo']]);
    server.post = good;
  });

  test('sync: fermo oltre 180 giorni, si ricomincia da capo e le cancellazioni tolte non si perdono', async () => {
    const server = fakeServer();
    const old = device(make({ tasks: [task('a', 'Cancellata altrove'), task('b', 'Resta')] }), server);
    await old.run();
    const other = device(make(), server);
    await other.run();
    other.state = { ...other.state, tasks: other.state.tasks.filter(t => t.id !== 'a') };
    await other.run();
    server.prune(server.seq); // la pulizia toglie la cancellazione
    assert(!server.records.has('task:a'));
    old.state = { ...old.state, tasks: old.state.tasks.concat(task('c', 'Mai mandata')) };
    const result = await old.run();
    assertEqual(result.status, 'ok');
    assertEqual(titles(old.state), ['Mai mandata', 'Resta']);
    assert(!('task:a' in old.sync().base), 'via anche dalla base');
    await other.run();
    assertEqual(titles(other.state), ['Mai mandata', 'Resta']);
  });

  test('sync: a pagine, e `since` arriva al seq del server senza scaricare le proprie modifiche', async () => {
    const server = fakeServer({ page: 3 });
    const tasks = [];
    for (let i = 0; i < 10; i++) tasks.push(task('t' + i, 'Attività ' + i));
    const one = device(make({ tasks }), server);
    await one.run();
    assertEqual(one.sync().since, server.seq, 'le rev date a questo dispositivo non si riscaricano');
    const two = device(make(), server);
    const result = await two.run();
    assertEqual([result.status, two.state.tasks.length, two.sync().since], ['ok', 10, server.seq]);
  });

  test('sync: risposte del POST che non tornano con l\'invio (quante, tipo, id): risposta strana', async () => {
    const spoilers = [
      results => results.slice(1),
      results => results.concat([results[0]]),
      results => results.map(r => ({ ...r, kind: r.kind === 'task' ? 'reward' : 'task' })),
      results => results.map(r => ({ ...r, id: r.id + '-altro' }))
    ];
    for (const spoil of spoilers) {
      const server = fakeServer();
      const phone = device(make({ tasks: [task('a', 'Spesa')] }), server);
      const good = server.post;
      server.post = async changes => {
        const answer = await good(changes);
        return answer.ok ? { ...answer, data: { ...answer.data, results: spoil(answer.data.results) } } : answer;
      };
      assertEqual((await phone.run()).status, 'odd');
      server.post = good;
      assertEqual((await phone.run()).status, 'ok', 'la volta dopo, con le risposte giuste');
      assertEqual(server.body('task:a').title, 'Spesa');
    }
  });

  test('sync: 201 modifiche partono in due invii (al massimo 200 l\'uno), e 300 KB in più invii sotto i 256 KB', async () => {
    const server = fakeServer();
    const many = [];
    for (let i = 0; i < 201; i++) many.push(task('m' + i, 'Attività ' + i));
    const phone = device(make({ tasks: many }), server);
    assertEqual((await phone.run()).status, 'ok');
    assert(server.posts >= 2, 'più invii');
    assertEqual(Array.from(server.records.keys()).filter(key => key.startsWith('task:')).length, 201);
    const other = fakeServer();
    const heavy = [];
    for (let i = 0; i < 80; i++) heavy.push(task('h' + i, 'Pesante ' + i, { altro: 'x'.repeat(3500) }));
    const laptop = device(make({ tasks: heavy }), other);
    assertEqual((await laptop.run()).status, 'ok');
    assert(other.posts >= 2, 'più invii');
    assertEqual(Array.from(other.records.keys()).filter(key => key.startsWith('task:')).length, 80);
  });

  test('sync: un «fatto» con una rev più vecchia della base non la fa tornare indietro', async () => {
    const area = memoryArea();
    let state = make({ tasks: [task('a', 'Spesa')] });
    const body = state.tasks[0];
    const change = { kind: 'task', id: 'a', baseRev: 3, body, op: 'o0123456789abcdef' };
    S.save({ ...S.emptySync(), tag: 'segno-a', since: 7, base: { 'task:a': { rev: 7, body } }, pending: [change] }, area);
    let seq = 7;
    const ctx = {
      get: async () => ({ ok: true, status: 200, data: { tag: 'segno-a', seq, full: false, more: false, changes: [] } }),
      // lo stesso op era già entrato con la rev 5: il server risponde «fatto» con quella
      post: async chunk => ({
        ok: true, status: 200,
        data: { seq, results: chunk.map(c => ({ kind: c.kind, id: c.id, status: 'ok', rev: c.op === change.op ? 5 : ++seq })) }
      }),
      getState: () => state,
      setState: next => { state = next; return true; },
      loadSync: () => S.load(area),
      saveSync: sync => S.save(sync, area),
      now: () => NOW
    };
    assertEqual((await S.run(ctx)).status, 'ok');
    assertEqual(S.load(area).base['task:a'].rev, 7);
  });

  test('sync: tre conflitti di fila nello stesso giro, e alla fine la modifica entra', async () => {
    const server = fakeServer();
    const one = device(make({ tasks: [task('a', 'Spesa')] }), server);
    await one.run();
    const two = device(make(), server);
    await two.run();
    two.state = { ...two.state, tasks: two.state.tasks.map(t => ({ ...t, title: 'Spesa e frutta' })) };
    const good = server.post;
    let races = 0;
    server.post = async changes => {
      if (races < 3) {
        races++; // un altro dispositivo cambia la durata un attimo prima
        const row = server.records.get('task:a');
        server.seq += 1;
        server.records.set('task:a', { ...row, rev: server.seq, body: { ...row.body, duration: 30 + races * 5 } });
      }
      return good(changes);
    };
    const result = await two.run();
    server.post = good;
    assertEqual(result.status, 'ok');
    assertEqual([server.body('task:a').title, server.body('task:a').duration], ['Spesa e frutta', 45]);
  });

  test('sync: dopo un conflitto l\'unione non arriva al server: la volta dopo la versione vecchia non torna', async () => {
    const server = fakeServer();
    const one = device(make({ tasks: [task('a', 'Spesa')] }), server);
    await one.run();
    const start = server.seq;
    one.state = { ...one.state, tasks: [{ ...byId(one.state, 'a'), title: 'Spesa e frutta' }] };
    const good = server.post;
    let calls = 0;
    server.post = async changes => {
      calls++;
      if (calls === 2) return { ok: false, status: 0, data: null }; // l'unione non parte: la rete è caduta
      if (calls === 1) {
        // un altro dispositivo cambia la durata un attimo prima: conflitto
        const row = server.records.get('task:a');
        server.seq += 1;
        server.records.set('task:a', { ...row, rev: server.seq, body: { ...row.body, duration: 45 } });
      }
      return good(changes);
    };
    assertEqual((await one.run()).status, 'offline');
    server.post = good;
    const sync = one.sync();
    assertEqual([sync.since, sync.base['task:a'].rev, sync.pending.length], [start, start + 1, 1], 'la rev del conflitto è oltre since');
    assertEqual((await one.run()).status, 'ok');
    // La prima pagina porta la rev del conflitto, ma la base è già alla rev dell'unione: non si unisce di nuovo
    assertEqual([byId(one.state, 'a').title, byId(one.state, 'a').duration], ['Spesa e frutta', 45]);
    assertEqual([server.body('task:a').title, server.body('task:a').duration], ['Spesa e frutta', 45]);
    assertEqual(one.sync().since, server.seq);
  });

  test('sync: un altro dispositivo scrive durante l\'invio: il giro dopo lo porta qui, nella stessa sincronizzazione', async () => {
    const server = fakeServer();
    const one = device(make({ tasks: [task('a', 'Spesa')] }), server);
    await one.run();
    const good = server.post;
    let raced = false;
    server.post = async changes => {
      if (!raced) {
        raced = true;
        server.seq += 1;
        server.records.set('task:b', { rev: server.seq, deleted: false, body: task('b', 'Dall\'altro'), ops: [] });
      }
      return good(changes);
    };
    one.state = { ...one.state, tasks: one.state.tasks.concat(task('c', 'Nuova qui')) };
    assertEqual((await one.run()).status, 'ok');
    server.post = good;
    assertEqual(titles(one.state), ['Dall\'altro', 'Nuova qui', 'Spesa']);
  });

  test('sync: `since` arriva al seq dell\'ultima pagina, anche oltre l\'ultima rev ricevuta', async () => {
    const area = memoryArea();
    let state = make();
    let seq = 12;
    const ctx = {
      get: async () => ({
        ok: true, status: 200,
        data: { tag: 'segno-a', seq: 12, full: false, more: false, changes: [{ kind: 'task', id: 'a', rev: 7, deleted: false, body: task('a', 'Spesa') }] }
      }),
      post: async chunk => ({ ok: true, status: 200, data: { seq: seq + chunk.length, results: chunk.map(c => ({ kind: c.kind, id: c.id, status: 'ok', rev: ++seq })) } }),
      getState: () => state,
      setState: next => { state = next; return true; },
      loadSync: () => S.load(area),
      saveSync: sync => S.save(sync, area),
      now: () => NOW
    };
    assertEqual((await S.run(ctx)).status, 'ok');
    assertEqual(S.load(area).since, seq, 'il seq della pagina, poi le proprie rev');
  });

  test('sync: senza niente di nuovo i dati non si salvano di nuovo', async () => {
    const server = fakeServer();
    const one = device(make({ tasks: [task('a', 'Spesa')] }), server);
    await one.run();
    const two = device(make({ tasks: [task('a', 'Spesa')] }), server);
    assertEqual((await two.run()).status, 'ok');
    assertEqual(two.saves, 0, 'primo accesso con gli stessi dati dell\'account: niente da salvare');
    await one.run();
    await two.run();
    assertEqual(two.saves, 0, 'e la volta dopo nemmeno');
  });

  test('sync: memoria piena, la sincronizzazione si ferma senza perdere niente', async () => {
    const server = fakeServer();
    const phone = device(make({ tasks: [task('a', 'Spesa')] }), server);
    phone.failSync = true;
    assertEqual((await phone.run()).status, 'storage');
    phone.failSync = false;
    assertEqual((await phone.run()).status, 'ok');
    assertEqual(server.body('task:a').title, 'Spesa');
  });

  test('sync: completare, annullare e ricompletare su dispositivi diversi, i punti tornano', async () => {
    const server = fakeServer();
    const one = device(make({ tasks: [task('a', 'Spesa')] }), server);
    await one.run();
    const two = device(make(), server);
    await two.run();
    // Come l'app (Aura.points.setDone): l'evento nasce o sparisce, e i numeri si ricavano di nuovo.
    const toggle = (state, done, at) => {
      const result = P.setDone(state, 'a', done, at);
      return { ...state, tasks: result.tasks, stats: result.stats };
    };
    one.state = toggle(one.state, true, NOW - 2 * HOUR);
    await one.run();
    await two.run();
    assertEqual(two.state.stats.totalPoints, POINTS, 'completata sul primo');
    two.state = toggle(two.state, false, NOW - 90 * 60000);
    await two.run();
    await one.run();
    assertEqual([one.state.stats.totalPoints, byId(one.state, 'a').done], [0, false], 'annullata sul secondo');
    one.state = toggle(one.state, true, NOW - HOUR);
    await one.run();
    await two.run();
    [one, two].forEach(d => {
      assertEqual([d.state.stats.totalPoints, d.state.stats.done.a.at], [POINTS, NOW - HOUR]);
      assertEqual(d.state.stats.legacy.days, {}, 'niente nei dati di prima');
    });
  });

  test('sync: il giorno per cui era una volta va sull\'altro dispositivo, e le abitudini sono uguali anche dopo «Svuota»', async () => {
    const server = fakeServer();
    const twoDaysAgo = utils.addDays(TODAY, -2);
    const daily = { every: 'day' };
    const one = device(make({ tasks: [task('a', 'Camminata', { date: twoDaysAgo, repeat: daily, seriesId: 'a' })] }), server);
    await one.run();
    const two = device(make(), server);
    await two.run();
    // La prima volta, fatta il giorno dopo: né l'id né il giorno in cui è stata fatta dicono per quando era
    const done = P.setDone(one.state, 'a', true, NOW - DAY);
    one.state = { ...one.state, tasks: done.tasks.filter(t => !t.done), stats: done.stats }; // poi «Svuota»
    await one.run();
    await two.run();
    assertEqual(server.body('done:a').due, twoDaysAgo);
    const [here, there] = [one, two].map(d => H.list(d.state.tasks, d.state.stats, TODAY));
    assertEqual(there, here);
    assertEqual(there[0].dots.map(dot => [dot.day, dot.state]),
      [[twoDaysAgo, 'missed'], [utils.addDays(TODAY, -1), 'done'], [TODAY, 'open']]);
  });

  test('sync: la lista di una completata va sull\'altro dispositivo, e «Le tue settimane» sono uguali anche dopo «Svuota»', async () => {
    const server = fakeServer();
    const lists = [{ id: 'l-casa', name: 'Casa', color: 'orange', createdAt: 1 }, { id: 'l-lavoro', name: 'Lavoro', color: 'blue', createdAt: 2 }];
    const one = device({ ...make({ tasks: [task('a', 'Piatti', { list: 'l-casa' }), task('b', 'Relazione', { list: 'l-lavoro' })] }), lists }, server);
    await one.run();
    const two = device(make(), server);
    await two.run();
    ['a', 'b'].forEach(id => {
      const done = P.setDone(one.state, id, true, NOW - HOUR);
      one.state = { ...one.state, tasks: done.tasks, stats: done.stats };
    });
    await one.run();
    await two.run();
    // Sul secondo, con una versione di prima dell'app, «Piatti» passa a Lavoro: il completamento non lo sa ancora
    two.state = { ...two.state, tasks: two.state.tasks.map(t => (t.id === 'a' ? { ...t, list: 'l-lavoro' } : t)) };
    await two.run();
    await one.run();
    await two.run();
    const { posts } = server;
    await one.run();
    await two.run();
    assertEqual(server.posts, posts, 'tutto d\'accordo: nessuno manda più niente');
    assertEqual([server.body('done:a').list, server.body('done:b').list], ['l-lavoro', 'l-lavoro']);
    const monday = AG.mondayOf(utils.todayISO(NOW - HOUR));
    const show = d => W.describe(d.state, monday, TODAY, H.histories(d.state.tasks, d.state.stats, TODAY, true));
    const before = show(one);
    assertEqual(before.lists.map(row => [row.name, row.count]), [['Lavoro', 2]]);
    one.state = { ...one.state, tasks: one.state.tasks.filter(t => !t.done) }; // «Svuota»
    await one.run();
    await two.run();
    assertEqual([two.state.tasks, show(one), show(two)], [[], before, before]);
  });

  test('sync: un\'attività completata troppo grande resta qui con il suo completamento, poi partono insieme', async () => {
    const server = fakeServer();
    const one = device(make({ tasks: [task('g', 'Lunga')] }), server);
    await one.run();
    const two = device(make(), server);
    await two.run();
    const long = { ...byId(one.state, 'g'), altro: 'x'.repeat(5000) };
    const done = P.setDone({ ...one.state, tasks: [long] }, 'g', true, NOW - HOUR);
    one.state = { ...one.state, tasks: done.tasks, stats: done.stats };
    assertEqual((await one.run()).skipped, 1);
    assertEqual([server.body('task:g').done, server.body('done:g')], [false, undefined], 'sul server niente');
    const posts = server.posts;
    await two.run();
    await one.run();
    assertEqual([byId(two.state, 'g').done, server.posts], [false, posts], 'altrove resta da fare, e nessuno manda niente');
    assert(one.state.stats.done.g, 'qui il completamento resta');
    // La nota accorciata: attività e completamento partono insieme
    one.state = { ...one.state, tasks: one.state.tasks.map(t => (t.id === 'g' ? { ...t, altro: 'corta' } : t)) };
    assertEqual((await one.run()).skipped, 0);
    await two.run();
    assertEqual([byId(two.state, 'g').done, two.state.stats.done.g.at, two.state.stats.totalPoints], [true, NOW - HOUR, POINTS]);
  });
})();
