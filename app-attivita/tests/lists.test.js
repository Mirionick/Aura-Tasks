/*
 * Test delle liste (P-013, passo 13.1; specifica in docs/liste.md): js/lists.js (nomi, colori, aggiungere, modificare,
 * eliminare e rimettere, la lista di un'attività) e quello che cambia in js/tasks.js, js/storage.js e js/sync.js.
 * "Adesso" è fisso: giovedì 17/12/2026 alle 9:40 (ora locale).
 */
(function () {
  'use strict';

  const { test, assert, assertEqual } = window.AuraTest;
  const { lists: LS, steps: ST, tasks: T, storage, sync: S, points: P } = window.Aura;

  const NOW = new Date(2026, 11, 17, 9, 40).getTime();
  const DAY = 24 * 60 * 60 * 1000;
  const TODAY = '2026-12-17';

  const CASA = { id: 'casa', name: 'Casa', color: 'orange', createdAt: NOW - DAY };
  const LAVORO = { id: 'lavoro', name: 'Lavoro', color: 'blue', createdAt: NOW - DAY + 1 };

  function task(id, title, extra) {
    return {
      id, title, duration: 30, energy: 'medium', date: null, time: null, done: false, createdAt: NOW - 3 * DAY,
      completedAt: null, pointsAwarded: null, repeat: null, seriesId: null, ...extra
    };
  }

  /** Una ripetizione di ogni giorno, da oggi. */
  const daily = (id, extra) => task(id, 'Pulizie', { date: TODAY, repeat: { every: 'day' }, seriesId: 'serie', ...extra });

  const has = (object, key) => Object.prototype.hasOwnProperty.call(object, key);
  const names = lists => lists.map(list => list.name);
  const value = (name, color) => LS.validateInput({ name, color }, []).value;

  /** Aggiunge liste una dopo l'altra, come dal foglio. */
  function make(...items) {
    return items.reduce((lists, name, i) => LS.addList(lists, LS.validateInput({ name }, lists).value, NOW + i).lists, []);
  }

  /* ---------- Nomi e colori ---------- */

  test('Liste: il nome sta su una riga, al massimo 24 caratteri, senza lasciare a metà un\'emoji', () => {
    assertEqual(LS.cleanName('  Casa \n di   campagna '), 'Casa di campagna');
    assertEqual(LS.cleanName('x'.repeat(40)).length, 24);
    assertEqual(LS.cleanName('x'.repeat(23) + '😀'), 'x'.repeat(23), 'niente mezza emoji');
    assertEqual(LS.cleanName('x'.repeat(22) + '😀'), 'x'.repeat(22) + '😀');
    assertEqual(LS.cleanName('x'.repeat(23) + ' yy'), 'x'.repeat(23), 'niente spazio in fondo dopo il taglio');
    [null, undefined, '', ' \n '].forEach(empty => assertEqual(LS.cleanName(empty), ''));
    [' a  b ', 'x'.repeat(23) + ' yy', '😀'.repeat(20)].forEach(text => assertEqual(LS.cleanName(LS.cleanName(text)), LS.cleanName(text)));
  });

  test('Liste: otto colori diversi, e una lista nuova prende quello meno usato', () => {
    const keys = LS.LISTS.colors.map(color => color.key);
    assertEqual(keys.length, 8);
    assertEqual(new Set(keys).size, 8);
    assertEqual(new Set(LS.LISTS.colors.map(color => color.name)).size, 8, 'ognuno ha il suo nome da leggere');
    assertEqual(LS.LISTS.order.slice().sort(), keys.slice().sort(), 'l\'ordine di scelta ha tutti i colori');
    const nine = make('1', '2', '3', '4', '5', '6', '7', '8', '9');
    assertEqual(nine.map(list => list.color), LS.LISTS.order.concat(LS.LISTS.order[0]), 'poi si ricomincia');
    assertEqual(LS.nextColor([LAVORO]), 'orange', 'il blu c\'è già');
    assertEqual(LS.colorOf({ color: 'fucsia' }), 'blue', 'un colore di una versione più nuova si vede comunque');
    LS.LISTS.ready.forEach(item => assert(keys.includes(item.color), item.name));
  });

  test('Liste: le liste pronte sono quelle che non ci sono ancora', () => {
    assertEqual(names(LS.readyFor([])), ['Casa', 'Lavoro', 'Studio', 'Spesa']);
    assertEqual(names(LS.readyFor([{ ...CASA, name: 'CASÀ' }, LAVORO])), ['Studio', 'Spesa'], 'senza badare a maiuscole e accenti');
  });

  test('Liste: il foglio vuole un nome che non sia già di un\'altra lista', () => {
    assertEqual(LS.validateInput({ name: '  ', color: 'red' }, []).errors, { name: 'Scrivi il nome della lista.' });
    assertEqual(LS.validateInput({ name: ' casa ' }, [CASA]).errors, { name: 'C\'è già una lista «Casa».' });
    assertEqual(LS.validateInput({ name: 'Casa', color: 'red' }, [CASA], 'casa'), { value: { name: 'Casa', color: 'red' }, errors: {} }, 'la sua, modificandola');
    assertEqual(LS.validateInput({ name: 'Lavoro' }, [CASA, LAVORO], 'casa').errors, { name: 'C\'è già una lista «Lavoro».' });
    assertEqual(LS.validateInput({ name: 'Palestra', color: 'fucsia' }, []).value, { name: 'Palestra', color: 'blue' }, 'un colore che non c\'è: quello di una lista nuova');
  });

  /* ---------- Aggiungere, modificare, eliminare ---------- */

  test('Liste: aggiungere mette la lista in fondo e non cambia l\'elenco di prima', () => {
    const before = [CASA];
    const { lists, list } = LS.addList(before, value('Lavoro', 'blue'), NOW);
    assertEqual(names(lists), ['Casa', 'Lavoro']);
    assertEqual(lists[1], list);
    assertEqual(list, { id: list.id, name: 'Lavoro', color: 'blue', createdAt: NOW });
    assertEqual(before, [CASA]);
  });

  test('Liste: la stessa lista creata su due dispositivi ha lo stesso id', () => {
    const here = LS.addList([], value('Casa', 'orange'), NOW).list;
    const there = LS.addList([LAVORO], value('casa', 'red'), NOW + DAY).list;
    assertEqual(here.id, there.id);
    assert(/^[A-Za-z0-9_-]{1,64}$/.test(here.id), 'un id che va bene anche alla sincronizzazione');
    assert(here.id !== LS.addList([], value('Lavoro', 'blue'), NOW).list.id);
  });

  test('Liste: una lista nuova non prende l\'id di un\'altra, né le attività di una eliminata', () => {
    const casa = LS.addList([], value('Casa', 'orange'), NOW).list;
    const renamed = LS.updateList([casa], casa.id, value('Casa al mare', 'teal')).lists;
    const second = LS.addList(renamed, value('Casa', 'red'), NOW).list;
    assert(second.id !== casa.id, 'l\'id è della lista che ha cambiato nome');
    const orphan = task('a', 'Bucato', { list: casa.id });
    const again = LS.addList([], value('Casa', 'orange'), NOW, [orphan]).list;
    assert(again.id !== casa.id, 'un\'attività della lista eliminata ha ancora quell\'id');
    assertEqual(LS.ofTask([again], orphan), null);
  });

  test('Liste: al massimo venti, e lo stesso nome non fa una lista in più', () => {
    const full = make(...Array.from({ length: LS.LISTS.max }, (_, i) => 'Lista ' + i));
    assertEqual(full.length, 20);
    assert(!LS.canAdd(full) && LS.canAdd(full.slice(1)));
    const refused = LS.addList(full, value('Una in più', 'red'), NOW);
    assert(refused.lists === full && refused.list === null);
    const twin = LS.addList([CASA], value('CASA', 'red'), NOW);
    assert(twin.list === CASA, 'creata intanto in un\'altra scheda: vale quella');
    assertEqual(twin.lists, [CASA]);
  });

  test('Liste: modificare cambia nome e colore, e tiene id, data e campi sconosciuti', () => {
    const lists = [{ ...CASA, icona: 'casa' }, LAVORO];
    const result = LS.updateList(lists, 'casa', value('Famiglia', 'pink'));
    assertEqual(result.lists[0], { ...CASA, name: 'Famiglia', color: 'pink', icona: 'casa' });
    assert(result.changed && result.previous === lists[0] && result.lists[1] === LAVORO);
    const same = LS.updateList(lists, 'casa', value('Casa', 'orange'));
    assert(!same.changed && same.lists === lists);
    assertEqual(LS.updateList(lists, 'boh', value('X', 'red')), { lists, previous: null, changed: false });
  });

  test('Liste: eliminare e «Annulla» lasciano tutto com\'era, anche se intanto è tornata da sola', () => {
    const lists = make('Casa', 'Lavoro', 'Studio');
    const { lists: left, removed, index } = LS.removeList(lists, lists[1].id);
    assertEqual(names(left), ['Casa', 'Studio']);
    assertEqual(LS.restoreList(left, removed, index), lists);
    assert(LS.restoreList(lists, removed, index) === lists, 'c\'è già: resta com\'è');
    assertEqual(names(LS.restoreList([], removed, index)), ['Lavoro'], 'le altre intanto non ci sono più');
    assertEqual(LS.removeList(lists, 'boh'), { lists, removed: null, index: -1 });
  });

  /* ---------- La lista di un'attività ---------- */

  test('Liste: un\'attività mostra la sua lista solo se c\'è ancora', () => {
    const lists = [CASA, LAVORO];
    assert(LS.ofTask(lists, task('a', 'A', { list: 'casa' })) === CASA);
    [{}, { list: null }, { list: 'eliminata' }, { list: 7 }].forEach(extra => assertEqual(LS.ofTask(lists, task('a', 'A', extra)), null));
    assertEqual(LS.idOf(task('a', 'A', { list: 'eliminata' })), 'eliminata');
    assertEqual([LS.idOf(task('a', 'A')), LS.idOf(null), LS.idOf(task('a', 'A', { list: null }))], [null, null, null]);
  });

  test('Liste: withList mette, svuota o toglie il campo, e non cambia l\'originale', () => {
    const plain = task('a', 'A');
    const inside = LS.withList(plain, 'casa');
    assertEqual(inside.list, 'casa');
    assert(!has(plain, 'list'));
    assert(LS.withList(inside, 'casa') === inside);
    assert(LS.withList(plain, null) === plain, 'senza lista, «Nessuna» non aggiunge il campo');
    assertEqual(LS.withList(inside, null).list, null);
    assert(!has(LS.withList(inside, undefined), 'list'), 'senza valore il campo sparisce («Annulla»)');
    assert(LS.withList(plain, undefined) === plain);
  });

  test('Liste: creare, modificare e «Annulla» di una modifica', () => {
    const input = extra => ({ title: 'Bucato', duration: 20, energy: 'low', ...extra });
    assert(!has(T.createTask(T.validateInput(input()).value, NOW), 'list'), 'senza sceglierla, i dati sono quelli di prima');
    assert(!has(T.createTask(T.validateInput(input({ list: null })).value, NOW), 'list'));
    assert(!has(T.validateInput(input({ list: 42 })).value, 'list'), 'un valore che non va non conta');
    const created = T.createTask(T.validateInput(input({ list: 'casa' })).value, NOW);
    assertEqual(created.list, 'casa');

    const tasks = [created];
    const untouched = T.updateTask(tasks, created.id, T.validateInput(input({ title: 'Bucato bianco' })).value);
    assertEqual(untouched.tasks[0].list, 'casa', 'chi non parla di liste (l\'assistente, «Organizza») le lascia stare');
    const moved = T.updateTask(tasks, created.id, T.validateInput(input({ list: 'lavoro' })).value);
    assert(moved.changed);
    assertEqual(moved.tasks[0].list, 'lavoro');
    const none = T.updateTask(tasks, created.id, T.validateInput(input({ list: null })).value);
    assert(none.changed && none.tasks[0].list === null, 'tolta a mano resta vuota');
    assert(!T.updateTask(tasks, created.id, T.validateInput(input({ list: 'casa' })).value).changed);

    // «Annulla»: `list` undefined toglie il campo a un'attività che non l'aveva
    const plain = task('b', 'Posta');
    const added = T.updateTask([plain], 'b', { ...T.editableFields(plain), list: 'casa' });
    const back = T.updateTask(added.tasks, 'b', { ...T.editableFields(plain), list: undefined });
    assert(back.changed);
    assertEqual(back.tasks, [plain]);
  });

  test('Liste: la volta dopo di una ripetizione è nella stessa lista, anche se la crea una versione di prima', () => {
    const { next } = T.toggleDone([daily('a', { list: 'casa' })], 'a', true, NOW, 5);
    assertEqual(next.list, 'casa');
    assertEqual(T.toggleDone([daily('a', { list: null })], 'a', true, NOW, 5).next.list, null);
    assert(!has(T.toggleDone([daily('a')], 'a', true, NOW, 5).next, 'list'));

    // Una versione dell'app di prima non copia il campo: la lettura dei dati lo riprende dalla volta completata
    const old = { ...next };
    delete old.list;
    const done = daily('a', { list: 'casa', done: true, completedAt: NOW, pointsAwarded: 5 });
    assertEqual(LS.recover([done, old])[1].list, 'casa');
    const removed = [{ ...done, list: null }, old];
    assert(LS.recover(removed) === removed, 'tolta a mano: non torna');
    const chosen = [done, { ...old, list: 'lavoro' }];
    assert(LS.recover(chosen) === chosen);
  });

  test('Liste: saltare una volta e togliere la spunta non cambiano la lista', () => {
    assertEqual(T.skipOccurrence([daily('a', { list: 'casa' })], 'a', TODAY).tasks[0].list, 'casa');
    const { tasks } = T.toggleDone([daily('a', { list: 'casa' })], 'a', true, NOW, 5);
    assertEqual(T.toggleDone(tasks, 'a', false, NOW).tasks[0].list, 'casa');
  });

  /* ---------- Dati salvati ---------- */

  test('Liste: i dati di prima ricevono un elenco vuoto e nient\'altro', () => {
    const before = { version: 9, tasks: [task('a', 'A')], rewards: [], stats: P.emptyStats(), look: { aurora: 'aurora', confetti: 'classic', sound: 'none', at: 0 } };
    const read = storage.fromData(before);
    assertEqual(read.version, 9);
    assertEqual(read.lists, []);
    const { lists, items, ...rest } = read; // le cose da spuntare (P-016): anche quelle un elenco vuoto
    assertEqual(items, []);
    assertEqual(rest, { ...before, stats: rest.stats });
    assertEqual(lists, []);
    assertEqual(storage.emptyState().lists, []);
  });

  test('Liste: la lettura ripulisce le liste e tiene quelle in più, i campi sconosciuti e l\'ordine', () => {
    const raw = [
      { ...CASA, name: '  Casa  mia ', icona: 'x' }, { ...LAVORO, color: 'fucsia' }, { id: 'casa', name: 'Doppia' }, { id: '', name: 'Senza id' },
      { id: 'vuota', name: '  ' }, { id: 'x'.repeat(101), name: 'Id lungo' }, null, 'testo', ['a'], { id: 'nuda', name: 'Nuda', color: 5, createdAt: 'ieri' }
    ];
    assertEqual(LS.sanitizeLists(raw), [
      { ...CASA, name: 'Casa mia', icona: 'x' }, { ...LAVORO, color: 'fucsia' }, { id: 'nuda', name: 'Nuda', color: 'blue', createdAt: 0 }
    ]);
    [undefined, null, {}, 'x', 3].forEach(value => assertEqual(LS.sanitizeLists(value), []));
    const many = Array.from({ length: 30 }, (_, i) => ({ id: 'l' + i, name: 'Lista ' + i, color: 'red', createdAt: i }));
    assertEqual(LS.sanitizeLists(many).length, 30, 'da un backup restano tutte');
    const once = LS.sanitizeLists(raw);
    assertEqual(LS.sanitizeLists(once), once);
  });

  test('Liste: in un\'attività resta un id o il campo vuoto; un altro valore sparisce', () => {
    const read = raw => storage.sanitizeTask(task('a', 'A', { list: raw }));
    assertEqual(read('casa').list, 'casa', 'anche senza sapere se la lista c\'è');
    assertEqual(read(null).list, null);
    ['', 3, {}, ['casa'], true, 'x'.repeat(101)].forEach(raw => assert(!has(read(raw), 'list'), JSON.stringify(raw).slice(0, 20)));
    assert(!has(storage.sanitizeTask(task('a', 'A')), 'list'));
  });

  test('Liste: stanno nel backup e tornano com\'erano', () => {
    const state = { ...storage.emptyState(), tasks: [task('a', 'A', { list: 'casa' })], lists: [CASA, LAVORO] };
    const copy = storage.parse(storage.serialize(state));
    assertEqual(copy.lists, [CASA, LAVORO]);
    assertEqual(copy.tasks[0].list, 'casa');
  });

  /* ---------- Sincronizzazione ---------- */

  test('Liste: ogni lista è un record, e i dati si rimettono insieme uguali', () => {
    const state = { ...storage.emptyState(), tasks: [task('a', 'A', { list: 'casa' })], lists: [LAVORO, CASA] };
    const records = S.toRecords(state);
    assertEqual(records.get('list:casa'), { kind: 'list', id: 'casa', body: CASA });
    const back = S.fromRecords(state, records);
    assertEqual(back.lists, [LAVORO, CASA], 'nell\'ordine di qui');
    assertEqual(back.tasks, state.tasks);
    const other = S.fromRecords(storage.emptyState(), records);
    assertEqual(names(other.lists), ['Casa', 'Lavoro'], 'su un dispositivo nuovo, dalla più vecchia');
    assert(S.KINDS.includes('list'));
  });

  test('Liste: due modifiche si uniscono campo per campo, e una cancellazione vince', () => {
    const mine = { ...CASA, name: 'Famiglia' };
    const theirs = { ...CASA, color: 'pink' };
    assertEqual(S.merge('list', 'casa', CASA, mine, theirs), { ...CASA, name: 'Famiglia', color: 'pink' });
    assertEqual(S.merge('list', 'casa', CASA, mine, { ...CASA, name: 'Nido' }).name, 'Famiglia', 'lo stesso campo: vale quella che arriva dopo');
    assertEqual(S.merge('list', 'casa', CASA, null, theirs), null);
    assertEqual(S.merge('list', 'casa', CASA, mine, null), null);
    assertEqual(S.adopt('list', 'casa', mine, theirs), theirs, 'nata da tutte e due le parti: vale quella dell\'account');
  });

  test('Liste: la lista di un\'attività si unisce come gli altri campi', () => {
    const base = task('a', 'A', { list: 'casa' });
    const renamed = { ...base, title: 'A bis' };
    const merged = (local, remote) => S.canonical(S.merge('task', 'a', base, local, remote));
    assertEqual(merged({ ...base, list: 'lavoro' }, renamed), S.canonical({ ...renamed, list: 'lavoro' }));
    assertEqual(merged(renamed, { ...base, list: null }), S.canonical({ ...renamed, list: null }));
    // Primo accesso: un'attività dell'account senza il campo non dice niente, con il campo vuoto sì
    assertEqual(S.adopt('task', 'a', base, task('a', 'A')).list, 'casa');
    assertEqual(S.adopt('task', 'a', base, task('a', 'A', { list: null })).list, null);
    assertEqual(S.adopt('task', 'a', base, task('a', 'A', { list: 'lavoro' })).list, 'lavoro');
    assert(!has(S.adopt('task', 'a', task('a', 'A'), task('a', 'A')), 'list'));
  });

  /* ---------- Frasi ---------- */

  test('Liste: quante attività da fare ha ogni lista', () => {
    const tasks = [
      task('a', 'A', { list: 'casa' }), task('b', 'B', { list: 'casa', done: true }), task('c', 'C', { list: 'eliminata' }),
      task('d', 'D'), daily('e', { list: 'casa', steps: ST.fromSheet([]) })
    ];
    assertEqual(Array.from(LS.openCounts([CASA, LAVORO], tasks)), [['casa', 2], ['lavoro', 0]]);
    assertEqual([0, 1, 12].map(LS.countText), ['Niente da fare', '1 da fare', '12 da fare']);
  });

  test('Liste: il colore proposto è quello della lista pronta, se è libero', () => {
    assertEqual(['Lavoro', ' spesa ', 'Palestra', ''].map(name => LS.colorFor(name, [])), ['blue', 'green', 'blue', 'blue']);
    assertEqual(LS.colorFor('Lavoro', [{ ...CASA, color: 'blue' }]), 'orange', 'il blu è già preso');
  });

  test('Liste: «Annulla» toglie la lista nata con una modifica, solo se è ancora com\'era e vuota', () => {
    const lists = [CASA, LAVORO];
    assertEqual(LS.dropUnused(lists, LAVORO, [task('a', 'A', { list: 'casa' })]), [CASA]);
    assert(LS.dropUnused(lists, LAVORO, [task('a', 'A', { list: 'lavoro' })]) === lists, 'un\'altra attività la usa già');
    assert(LS.dropUnused(lists, { ...LAVORO, name: 'Ufficio' }, []) === lists, 'intanto ha cambiato nome');
    assert(LS.dropUnused(lists, null, []) === lists);
    assert(LS.dropUnused([CASA], LAVORO, []).length === 1);
  });

  test('Liste: la riga delle impostazioni dice quali ci sono', () => {
    const summary = (...items) => LS.summary(items.map(name => ({ name })));
    assertEqual(summary(), 'Per dividere casa, lavoro, studio');
    assertEqual(summary('Casa'), 'Casa');
    assertEqual(summary('Casa', 'Lavoro'), 'Casa e Lavoro');
    assertEqual(summary('Casa', 'Lavoro', 'Studio'), 'Casa, Lavoro e Studio');
    assertEqual(summary('Casa', 'Lavoro', 'Studio', 'Spesa'), 'Casa, Lavoro e altre 2');
  });

  /* ---------- Una lista alla volta (passo 13.2) ---------- */

  const SPESA = { id: 'spesa', name: 'Spesa', color: 'verdone', createdAt: NOW };
  const MIXED = [
    task('a', 'A', { list: 'casa' }), task('b', 'B', { list: 'lavoro' }), task('c', 'C', { list: 'lavoro', done: true }),
    task('d', 'D'), task('e', 'E', { list: 'eliminata' }), task('f', 'F', { list: null })
  ];

  test('Una lista alla volta: si vedono solo le sue attività; senza una scelta, tutte', () => {
    assertEqual(LS.only(MIXED, LAVORO).map(item => item.id), ['b', 'c']);
    assertEqual(LS.only(MIXED, SPESA), []);
    assert(LS.only(MIXED, null) === MIXED, 'lo stesso elenco: senza liste non costa niente');
    assertEqual(MIXED.map(item => LS.isShown(item, CASA)), [true, false, false, false, false, false]);
    assert(MIXED.every(item => LS.isShown(item, null)));
  });

  test('Una lista alla volta: i pulsanti sono «Tutte» e le liste con qualcosa da fare, più quella scelta', () => {
    const lists = [CASA, LAVORO, SPESA];
    const seen = (chosen, options) => LS.choices(lists, MIXED, chosen, options)
      .map(choice => (choice.pressed ? '*' : '') + choice.name + (choice.count === null ? '' : ' ' + choice.count));
    assertEqual(seen(null), ['*Tutte', 'Casa 1', 'Lavoro 1']);
    assertEqual(seen(LAVORO), ['Tutte', 'Casa 1', '*Lavoro 1']);
    assertEqual(seen(SPESA), ['Tutte', 'Casa 1', 'Lavoro 1', '*Spesa 0'], 'quella scelta resta anche quando ha finito');
    assertEqual(seen(null, { every: true }), ['*Tutte', 'Casa 1', 'Lavoro 1', 'Spesa 0'], 'sul computer tutte');
    assertEqual(LS.choices(lists, MIXED, SPESA)[3], { id: 'spesa', name: 'Spesa', color: 'blue', count: 0, pressed: true }, 'un colore sconosciuto');
    assertEqual(LS.choices(lists, [task('d', 'D')], null), [], 'nessuna lista ha qualcosa da fare: niente riga');
    assertEqual(LS.choices([], MIXED, null, { every: true }), [], 'nessuna lista');
    assertEqual(LS.choices(lists, MIXED, null).map(LS.choiceLabel), ['Tutte le attività', 'Casa, 1 da fare', 'Lavoro, 1 da fare']);
    assertEqual(LS.choiceLabel(LS.choices(lists, MIXED, SPESA)[3]), 'Spesa, niente da fare');
  });

  test('Una lista alla volta: le frasi di quello che non si vede e della lista vuota', () => {
    assertEqual(LS.restText(0, LAVORO, 'per oggi'), '');
    assertEqual(LS.restText(1, LAVORO, 'per oggi'), 'Un\'altra attività per oggi non è in «Lavoro»');
    assertEqual(LS.restText(6, LAVORO, 'per oggi'), 'Altre 6 attività per oggi non sono in «Lavoro»');
    assertEqual(LS.emptyText(LAVORO, { done: 0, later: 0 }), { title: 'Niente in «Lavoro» ✨', text: 'Con «Nuova\u00a0attività» ne aggiungi una in questa lista.' });
    assertEqual(LS.emptyText(LAVORO, { done: 2, later: 1 }), { title: 'In «Lavoro» hai fatto tutto 🎉', text: 'C\'è 1 attività nei prossimi giorni.' });
    assertEqual(LS.emptyText(LAVORO, { done: 0, later: 3 }).text, 'Ci sono 3 attività nei prossimi giorni.');
    const place = item => LS.placeText([CASA, LAVORO], item);
    assertEqual(MIXED.map(place), ['in «Casa»', 'in «Lavoro»', 'in «Lavoro»', 'senza lista', 'senza lista', 'senza lista']);
  });

  test('Una lista alla volta: un\'attività portata su una lista ci va, e «Annulla» la rimette com\'era', () => {
    assertEqual([LS.dropRefusal(MIXED[0], 'casa'), LS.dropRefusal(MIXED[2], 'casa'), LS.dropRefusal(undefined, 'casa'), LS.dropRefusal(MIXED[0], 'lavoro'), LS.dropRefusal(MIXED[3], 'lavoro')],
      ['same', 'done', 'gone', null, null]);
    const moved = LS.moveTask(MIXED, 'd', 'lavoro');
    assert(moved.changed && moved.previous === MIXED[3]);
    assertEqual(moved.tasks[3], { ...MIXED[3], list: 'lavoro' }, 'cambia solo la lista');
    assert(moved.tasks.every((item, index) => index === 3 || item === MIXED[index]), 'le altre sono le stesse');
    const back = LS.moveTask(moved.tasks, 'd', MIXED[3].list);
    assertEqual(back.tasks, MIXED, 'senza il campo, come prima');
    assertEqual(LS.moveTask(LS.moveTask(MIXED, 'e', 'casa').tasks, 'e', 'eliminata').tasks[4].list, 'eliminata', 'anche l\'id di una lista che non c\'è più');
    assertEqual(LS.moveTask(MIXED, 'a', 'casa'), { tasks: MIXED, previous: MIXED[0], changed: false });
    assertEqual(LS.moveTask(MIXED, 'x', 'casa'), { tasks: MIXED, previous: null, changed: false });
  });

  test('storage.sanitizePrefs: la lista scelta è un id, o niente', () => {
    assertEqual(storage.sanitizePrefs({ onlyList: 'l-123' }).onlyList, 'l-123');
    [undefined, null, '', 5, {}, ['a'], 'x'.repeat(101)].forEach(value => assertEqual(storage.sanitizePrefs({ onlyList: value }).onlyList, null));
  });
})();
