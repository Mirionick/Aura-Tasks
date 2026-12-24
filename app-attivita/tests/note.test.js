/*
 * Test della nota di un'attività (P-010, passo 10.1; specifica in docs/note.md): js/note.js (pulizia, prima riga,
 * caratteri rimasti, link, recupero della volta dopo creata da una versione di prima) e quello che cambia in js/tasks.js,
 * js/storage.js e js/sync.js. "Adesso" è fisso: giovedì 17/12/2026 alle 9:40 (ora locale).
 */
(function () {
  'use strict';

  const { test, assert, assertEqual } = window.AuraTest;
  const { note: NT, steps: ST, tasks: T, storage, sync: S, points: P, assistant: A, reminders: RM } = window.Aura;

  const NOW = new Date(2026, 11, 17, 9, 40).getTime();
  const DAY = 24 * 60 * 60 * 1000;
  const TODAY = '2026-12-17';

  function task(id, title, extra) {
    return {
      id, title, duration: 30, energy: 'medium', date: null, time: null, done: false, createdAt: NOW - 3 * DAY,
      completedAt: null, pointsAwarded: null, repeat: null, seriesId: null, ...extra
    };
  }

  /** Una ripetizione di ogni giorno, da oggi. */
  const daily = (id, extra) => task(id, 'Pulizie', { date: TODAY, repeat: { every: 'day' }, seriesId: 'serie', ...extra });

  /** Una volta completata della serie: nata a `createdAt`, completata a `completedAt`. */
  const doneOnce = (id, createdAt, completedAt, extra) => daily(id, { done: true, createdAt, completedAt, pointsAwarded: 5, ...extra });

  const NOTE = 'Citofono 12, secondo piano\nPortare la chiavetta';
  const hrefs = text => NT.links(text).map(link => link.href);

  /* ---------- Pulizia ---------- */

  test('Nota: clean tiene gli a capo e toglie spazi in fondo, righe vuote di troppo e caratteri di controllo', () => {
    assertEqual(NT.clean('  uno  \r\n\r\n\r\n\r\ndue\rtre\u2028quattro\u0085cinque\n\n'), '  uno\n\ndue\ntre\nquattro\ncinque');
    assertEqual(NT.clean('\n \n\t\nciao'), 'ciao', 'le righe vuote all\'inizio spariscono, anche con degli spazi');
    assertEqual(NT.clean('Nome\tTelefono'), 'Nome Telefono', 'un Tab è uno spazio');
    assertEqual(NT.clean('a\u0000b\u0007c\u001bd\u007fe\u009ff'), 'abcdef');
    assertEqual(NT.clean('- uno\n  - due'), '- uno\n  - due', 'gli spazi all\'inizio di una riga restano: sono un elenco');
    [null, undefined, 42, {}, ['x'], true].forEach(value => assertEqual(NT.clean(value), '', String(value)));
    assertEqual(NT.clean(' \n\n '), '');
    assertEqual(NT.clean('𝒳 è «così» — 😀'), '𝒳 è «così» — 😀', 'accenti, emoji e segni restano');
  });

  test('Nota: clean si ferma a 1000 caratteri, senza lasciare a metà un\'emoji né uno spazio in fondo', () => {
    assertEqual(NT.LIMITS.max, 1000);
    assertEqual(NT.clean('x'.repeat(1000)).length, 1000);
    assertEqual(NT.clean('x'.repeat(1001)), 'x'.repeat(1000));
    assertEqual(NT.clean('x'.repeat(999) + '😀 e poi'), 'x'.repeat(999), 'niente mezza emoji');
    assertEqual(NT.clean('x'.repeat(998) + '😀 e poi'), 'x'.repeat(998) + '😀', 'l\'emoji che ci sta resta intera');
    assertEqual(NT.clean('x'.repeat(998) + '\n\nyyy'), 'x'.repeat(998), 'tagliata su una riga vuota: niente a capo in fondo');
    // Pulire due volte dà lo stesso testo: ogni lettura degli stessi dati è uguale, e la sincronizzazione non vede modifiche
    ['  a \n\n\n b\t\n', 'x'.repeat(997) + ' 😀😀', '\r\n\r\nz\u0000 \n \n q'].forEach(text => {
      const once = NT.clean(text);
      assertEqual(NT.clean(once), once, JSON.stringify(text.slice(-12)));
    });
  });

  test('Nota: clean non si impunta su un testo lunghissimo di spazi o di a capo', () => {
    const started = performance.now();
    assertEqual(NT.clean(' '.repeat(300000) + 'x' + ' '.repeat(300000) + 'y').length, 1000 - 1000, 'solo spazi nei primi 1000');
    assertEqual(NT.clean('\n'.repeat(300000) + 'x' + '\n'.repeat(300000)), 'x');
    assert(performance.now() - started < 2000, 'meno di 2 secondi');
  });

  test('Nota: withNote, of e hasField, con il campo che resta vuoto quando la nota si cancella', () => {
    const plain = task('a', 'Presentazione');
    assert(NT.withNote(plain, '') === plain, 'senza nota e senza campo: la stessa attività');
    assert(NT.withNote(plain, undefined) === plain, 'nessuna nota mandata');
    assert(NT.withNote(plain, null) === plain, 'niente da togliere');
    const noted = NT.withNote(plain, ' uno \n');
    assertEqual(noted.note, ' uno', 'ripulita');
    assert(!('note' in plain), 'l\'originale non cambia');
    assertEqual(NT.withNote(noted, '').note, '', 'cancellata a mano: il campo resta, vuoto');
    assert(!('note' in NT.withNote(noted, null)), 'null toglie il campo');
    assertEqual([NT.hasField(plain), NT.hasField(noted), NT.hasField({ note: '' }), NT.hasField(null)], [false, true, true, false]);
    assertEqual([NT.of(plain), NT.of(noted), NT.of({ note: 7 }), NT.of(null)], ['', ' uno', '', '']);
  });

  test('Nota: la prima riga per la card, al massimo 160 caratteri', () => {
    assertEqual(NT.firstLine(NOTE), 'Citofono 12, secondo piano');
    assertEqual(NT.firstLine('\n\n   uno  \ndue'), 'uno');
    assertEqual(NT.firstLine(''), '');
    assertEqual(NT.firstLine(undefined), '');
    assertEqual(NT.firstLine('x'.repeat(160)), 'x'.repeat(160));
    assertEqual(NT.firstLine('x'.repeat(161)), 'x'.repeat(159) + '…');
    assertEqual(NT.firstLine('x'.repeat(158) + '😀yy'), 'x'.repeat(158) + '…', 'niente mezza emoji prima dei puntini');
  });

  test('Nota: quanti caratteri restano, a vista dagli ultimi 100 e per il lettore dello schermo in tre momenti', () => {
    assertEqual([NT.leftText(0), NT.leftText(899)], ['', '']);
    assertEqual(NT.leftText(900), 'Ti restano 100 caratteri.');
    assertEqual(NT.leftText(998), 'Ti restano 2 caratteri.');
    assertEqual(NT.leftText(999), 'Ti resta 1 carattere.');
    assertEqual(NT.leftText(1000), 'La nota è piena: al massimo 1000 caratteri.');
    assertEqual(NT.leftText(1200), 'La nota è piena: al massimo 1000 caratteri.');
    const spoken = Array.from({ length: 1001 }, (_, length) => NT.leftSpoken(length));
    const changes = spoken.filter((text, i) => i > 0 && text !== spoken[i - 1]);
    assertEqual(changes, ['Ti restano 100 caratteri o meno.', 'Ti restano 20 caratteri o meno.', 'La nota è piena: al massimo 1000 caratteri.']);
    assertEqual([spoken[899], spoken[900], spoken[979], spoken[980]], ['', changes[0], changes[0], changes[1]]);
  });

  /* ---------- Link ---------- */

  test('Nota: i link, solo indirizzi web, senza la punteggiatura della frase', () => {
    assertEqual(NT.links('Vedi https://www.ilpost.it/2026/12/24/pezzo?a=1#b.'), [{ href: 'https://www.ilpost.it/2026/12/24/pezzo?a=1#b', name: 'ilpost.it' }]);
    assertEqual(NT.links('Biglietti: www.trenitalia.com, poi il taxi'), [{ href: 'https://www.trenitalia.com/', name: 'trenitalia.com' }], 'www. si apre in https');
    assertEqual(hrefs('(guarda https://it.wikipedia.org/wiki/Roma_(nave))!'), ['https://it.wikipedia.org/wiki/Roma_(nave)'], 'la parentesi sua resta, quella della frase no');
    assertEqual(hrefs('«https://ilpost.it/x» “https://ilpost.it/y” **https://ilpost.it/z**…'), ['https://ilpost.it/x', 'https://ilpost.it/y', 'https://ilpost.it/z']);
    assertEqual(hrefs('https://a.example,https://b.example;https://c.example'), ['https://a.example/', 'https://b.example/', 'https://c.example/'], 'più indirizzi attaccati');
    assertEqual(hrefs('https://youtu.be/abcdefghij_'), ['https://youtu.be/abcdefghij_'], 'un trattino basso in fondo è dell\'indirizzo');
    assertEqual(hrefs('https://web.archive.org/web/2020/https://example.com/'), ['https://web.archive.org/web/2020/https://example.com/'], 'un indirizzo dentro un altro');
    assertEqual(hrefs('HTTPS://ILPOST.IT/Pezzo'), ['https://ilpost.it/Pezzo']);
    assertEqual(hrefs('Link:https://ilpost.it/a'), ['https://ilpost.it/a'], 'attaccato ai due punti');
    assertEqual(hrefs('http://192.168.1.1/admin'), ['http://192.168.1.1/admin']);
  });

  test('Nota: quello che non è un sito resta testo', () => {
    [
      'javascript:alert(1)', 'data:text/html,<b>x</b>', 'ftp://ilpost.it/x', 'file:///etc/hosts', 'mailto:qualcuno',
      'xhttps://ilpost.it', 'awww.ilpost.it', 'nome.cognome/www.ilpost.it', 'https://', 'https:// ilpost.it', 'www.', 'http://?', 'https://...',
      'https://nome:segreto' + '@' + 'altro.example/x', 'https://ilpost.it' + '@' + 'altro.example', 'ilpost.it', 'alle 10.30', '3.14'
    ].forEach(text => assertEqual(NT.links(text), [], text));
    // Mentre si scrive, il pulsante compare quando il nome del sito è finito
    ['https://i', 'https://ilpost', 'https://ilpost.', 'https://ilpost.i', 'www.ilpost'].forEach(text => assertEqual(NT.links(text), [], text));
    assertEqual(hrefs('https://ilpost.it'), ['https://ilpost.it/']);
    // L'intranet di un ufficio: un nome senza punti, solo con http:// e la barra
    assertEqual(NT.links('http://intranet/pratica/12'), [{ href: 'http://intranet/pratica/12', name: 'intranet' }]);
    assertEqual(NT.links('http://intranet'), []);
  });

  test('Nota: i link sono al massimo 3, diversi; due dello stesso sito hanno anche il resto dell\'indirizzo', () => {
    assertEqual(hrefs('https://a.example https://b.example https://c.example https://d.example').length, 3);
    assertEqual(hrefs('https://ilpost.it https://ilpost.it/ https://ilpost.it'), ['https://ilpost.it/'], 'lo stesso indirizzo una volta sola');
    assertEqual(NT.links('https://www.ilpost.it/uno/ https://ilpost.it/due?x=1 https://a.example/tre').map(link => link.name), ['ilpost.it/uno', 'ilpost.it/due?x=1', 'a.example']);
    NT.links('https://a.example/<script> www.b.example/"x').forEach(link => assert(/^https?:\/\//.test(link.href) && !/[<>"]/.test(link.href), link.href));
  });

  test('Nota: gli indirizzi di un testo, con il posto dove stanno, com\'è scritto e dove portano', () => {
    const text = 'Vedi (https://www.ilpost.it/uno/), poi www.b.example e https://www.ilpost.it/uno/.';
    const found = NT.addresses(text);
    assertEqual(found.map(link => text.slice(link.start, link.end)), found.map(link => link.text), 'start ed end sono i suoi');
    assertEqual(found.map(link => [link.text, link.href, link.site, link.rest]), [
      ['https://www.ilpost.it/uno/', 'https://www.ilpost.it/uno/', 'ilpost.it', '/uno'],
      ['www.b.example', 'https://www.b.example/', 'b.example', ''],
      ['https://www.ilpost.it/uno/', 'https://www.ilpost.it/uno/', 'ilpost.it', '/uno']
    ], 'tutti, anche quelli ripetuti');
    assertEqual(NT.distinct(found).map(link => link.start), [found[0].start, found[1].start], 'di due uguali il primo');
    assertEqual(NT.addresses('niente'), []);
    assertEqual(NT.addresses(Array.from({ length: 9 }, (_, i) => 'https://a.example/' + i).join(' ')).length, 9, 'anche più dei 3 che hanno un pulsante');
  });

  test('Nota: tidy pulisce come clean, senza fermarsi a 1000 caratteri', () => {
    assertEqual(NT.tidy('  uno  \r\n\r\n\r\n\r\ndue\tx\u0007\n\n'), '  uno\n\ndue x');
    assertEqual(NT.tidy('x'.repeat(1500) + ' ').length, 1500);
    assertEqual([NT.tidy(null), NT.tidy(42)], ['', '']);
  });

  /* ---------- Attività: foglio, modifiche, ripetizioni ---------- */

  test('Nota: validateInput la prende solo se il foglio la manda, e createTask la salva solo se c\'è', () => {
    const base = { title: 'Presentazione', duration: '60', energy: 'high' };
    assert(!('note' in T.validateInput(base).value), 'nessuna nota mandata');
    assertEqual(T.validateInput({ ...base, note: ' a \n\n\n b' }).value.note, ' a\n\n b');
    assertEqual(T.validateInput({ ...base, note: '' }).value.note, '');
    assert(!('note' in T.validateInput({ ...base, note: 5 }).value));
    const created = T.createTask(T.validateInput({ ...base, note: NOTE, steps: [{ title: 'Uno' }] }).value, NOW);
    assertEqual(created.note, NOTE);
    assertEqual(created.steps.length, 1, 'insieme ai passi');
    assert(!('note' in T.createTask(T.validateInput({ ...base, note: '  ' }).value, NOW)), 'vuota: l\'attività resta senza il campo');
    assert(!T.EDITABLE_FIELDS.includes('note'), 'non è tra i campi modificabili di tutti');
  });

  test('Nota: updateTask la cambia solo con `note`; le altre modifiche la lasciano com\'è', () => {
    const list = [task('a', 'Presentazione', { note: NOTE }), task('b', 'Spesa')];
    const fields = T.editableFields(list[0]);
    assert(T.updateTask(list, 'a', fields).tasks === list, 'niente da cambiare');
    assert(T.updateTask(list, 'a', { ...fields, note: NOTE + '  \n' }).tasks === list, 'la stessa nota, ripulita');
    const moved = T.updateTask(list, 'a', { ...fields, date: TODAY });
    assertEqual([moved.tasks[0].date, moved.tasks[0].note], [TODAY, NOTE], 'spostata dall\'Agenda o dall\'assistente');
    const edited = T.updateTask(list, 'a', { ...fields, note: 'Altro' });
    assertEqual([edited.changed, edited.tasks[0].note, edited.previous.note], [true, 'Altro', NOTE], 'cambiare solo la nota è una modifica');
    assertEqual(T.updateTask(list, 'a', { ...fields, note: '' }).tasks[0].note, '', 'cancellata: il campo resta vuoto');
    assert(T.updateTask(list, 'b', { ...T.editableFields(list[1]), note: '' }).tasks === list, 'una nota mai scritta non è una modifica');
    // «Annulla» di una nota aggiunta a un'attività senza il campo: torna senza
    const added = T.updateTask(list, 'b', { ...T.editableFields(list[1]), note: 'Uova' });
    const undone = T.updateTask(added.tasks, 'b', { ...T.editableFields(list[1]), note: null });
    assertEqual([undone.changed, 'note' in undone.tasks[1]], [true, false]);
  });

  test('Nota: la volta dopo di una ripetizione ha la stessa nota; «Salta questa volta» la lascia com\'è', () => {
    const list = [daily('serie', { note: NOTE, steps: [{ id: 'aaaaaaa1', title: 'Cucina', done: true }] })];
    const { next } = T.toggleDone(list, 'serie', true, NOW, 5);
    assertEqual([next.note, next.steps[0].done], [NOTE, false], 'la nota uguale, i passi da capo');
    assertEqual(T.toggleDone([daily('serie', { note: '' })], 'serie', true, NOW, 5).next.note, '', 'un campo vuoto resta vuoto');
    assert(!('note' in T.toggleDone([daily('serie')], 'serie', true, NOW, 5).next), 'senza campo, la volta dopo nasce senza');
    const skipped = T.skipOccurrence(list, 'serie', TODAY);
    assertEqual([skipped.tasks[0].date > TODAY, skipped.tasks[0].note], [true, NOTE]);
  });

  /* ---------- Recupero della volta dopo creata da una versione di prima ---------- */

  test('Nota: la volta dopo creata da una versione di prima la riprende, risalendo la serie fino a un campo', () => {
    const at = n => NOW - (4 - n) * DAY;
    const chain = first => [
      doneOnce('v0', at(0), at(1), first), doneOnce('v1', at(1), at(2)), daily('v2', { createdAt: at(2) })
    ];
    assertEqual(NT.recover(chain({ note: NOTE }))[2].note, NOTE);
    assert(!('note' in NT.recover(chain({ note: NOTE }))[1]), 'le volte completate non cambiano');
    const cleared = chain({ note: NOTE });
    cleared[1].note = '';
    assert(NT.recover(cleared) === cleared, 'una nota cancellata a mano ferma tutto');
    const mine = chain({ note: NOTE });
    mine[2].note = 'Mia';
    assert(NT.recover(mine) === mine, 'chi ha già il campo non cambia');
    const other = [doneOnce('v0', at(0), at(1), { note: NOTE }), daily('v1', { createdAt: at(1) + 1 })];
    assert(NT.recover(other) === other, 'nata in un altro istante: non è la sua');
    assert(NT.recover(null) === null);
    // Un giro nei dati (nata e completata nello stesso istante) non blocca la pagina
    const loop = [doneOnce('v0', at(1), at(1)), daily('v1', { createdAt: at(1) })];
    assert(NT.recover(loop) === loop);
  });

  test('Nota: nota e passi si recuperano ognuno per conto suo', () => {
    const steps = [{ id: 'aaaaaaa1', title: 'Cucina', done: true }];
    const state = tasks => storage.fromData({ version: 9, tasks, stats: P.emptyStats() }).tasks;
    const born = NOW - DAY;
    const next = extra => daily('v1', { date: '2026-12-18', createdAt: born, ...extra });
    const [, both] = state([doneOnce('v0', NOW - 2 * DAY, born, { note: NOTE, steps }), next()]);
    assertEqual([both.note, both.steps], [NOTE, ST.reset(steps)]);
    const [, onlyNote] = state([doneOnce('v0', NOW - 2 * DAY, born, { note: NOTE, steps }), next({ steps: [] })]);
    assertEqual([onlyNote.note, onlyNote.steps], [NOTE, []], 'i passi tolti a mano non fermano la nota');
    const [, onlySteps] = state([doneOnce('v0', NOW - 2 * DAY, born, { note: '', steps }), next()]);
    assertEqual(['note' in onlySteps, onlySteps.steps.length], [false, 1], 'e la nota cancellata non ferma i passi');
  });

  /* ---------- Dati, backup, assistente, promemoria ---------- */

  test('Nota: i dati letti la ripuliscono, tengono il campo vuoto e tolgono quello che non è un testo', () => {
    const state = storage.fromData({
      version: 9,
      tasks: [task('a', 'A', { note: 'uno \r\n\n\n\ndue' }), task('b', 'B', { note: '' }), task('c', 'C', { note: ['x'] }), task('d', 'D'), task('e', 'E', { note: 'x'.repeat(1500) })],
      stats: P.emptyStats()
    });
    assertEqual(state.tasks.map(item => ('note' in item ? item.note : null)), ['uno\n\ndue', '', null, null, 'x'.repeat(1000)]);
    assertEqual(state.version, 9, 'la versione dei dati non cambia');
    const plain = task('d', 'D');
    assertEqual(Object.keys(storage.sanitizeTask(plain)), Object.keys(plain), 'un\'attività senza nota resta uguale');
  });

  test('Nota: il backup la contiene; uno fatto da una versione di prima la ridà alla volta dopo', () => {
    const state = storage.fromData({ version: 9, tasks: [task('a', 'A', { note: NOTE }), task('b', 'B', { note: '' })], stats: P.emptyStats() });
    const back = storage.readBackup(storage.backupFile(state, NOW).text);
    assertEqual([back.error, back.state.tasks[0].note, back.state.tasks[1].note], [null, NOTE, '']);
    const old = { ...state, tasks: [doneOnce('v0', NOW - 2 * DAY, NOW - DAY, { note: NOTE }), daily('v1', { createdAt: NOW - DAY })] };
    const file = JSON.stringify({ format: 'aura-tasks-backup', exportedAt: NOW, data: old });
    assertEqual(storage.readBackup(file).state.tasks[1].note, NOTE);
  });

  test('Nota: all\'assistente e ai promemoria non arriva mai', () => {
    const words = 'parole della nota';
    const list = [task('a', 'Dentista', { date: TODAY, time: '18:00', alerts: 2, note: words, steps: [{ id: 'aaaaaaa1', title: 'Impegnativa', done: false }] })];
    ['message', 'open', 'siri'].forEach(kind => {
      const { payload } = A.buildRequest(list, { kind, message: 'ciao', now: NOW });
      assertEqual(payload.tasks.length, 1);
      assert(!JSON.stringify(payload).includes(words), kind);
    });
    assert(!JSON.stringify(A.buildStepsRequest({ title: 'Dentista', duration: 30, energy: 'low', note: words })).includes(words), 'Dividi in passi');
    const reminders = RM.buildReminders(list, { lead: 10, now: NOW });
    assert(JSON.stringify(reminders).includes('Dentista'), 'il promemoria c\'è');
    assert(!JSON.stringify(reminders).includes(words), 'senza la nota');
  });

  /* ---------- Sincronizzazione ---------- */

  test('Nota: sync.merge la unisce come il titolo', () => {
    const base = task('a', 'A', { note: 'Base' });
    const merged = (local, remote) => S.merge('task', 'a', base, { ...base, ...local }, { ...base, ...remote });
    assertEqual(merged({ note: 'Qui' }, { duration: 45 }).note, 'Qui');
    assertEqual(merged({ title: 'B' }, { note: 'Là' }).note, 'Là', 'qui non è cambiata: vale l\'altra');
    assertEqual(merged({ note: 'Qui' }, { note: 'Là' }).note, 'Qui', 'cambiate tutte e due: vale quella di qui');
    assertEqual(merged({ note: '' }, { title: 'B' }).note, '', 'cancellata qui');
    assertEqual(merged({ title: 'B' }, { note: '' }).note, '', 'cancellata là');
    const without = task('a', 'A');
    const added = S.merge('task', 'a', without, { ...without, note: 'Nuova' }, { ...without, duration: 45 });
    assertEqual([added.note, added.duration], ['Nuova', 45]);
  });

  test('Nota: sync.merge, 300 casi a caso (seme fisso): nota, titolo e passi si uniscono ognuno per conto suo', () => {
    let seed = 20261224;
    const random = () => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed / 2147483648;
    };
    const pick = list => list[Math.floor(random() * list.length)];
    const NOTES = [undefined, '', 'uno', 'due\ntre', 'https://ilpost.it'];
    const put = (item, note) => (note === undefined ? item : { ...item, note });
    for (let round = 0; round < 300; round++) {
      const base = put(task('a', 'A', { steps: [{ id: 'aaaaaaa1', title: 'Uno', done: false }] }), pick(NOTES));
      // Una versione che conosce la nota non toglie mai il campo: al massimo lo svuota
      const change = item => {
        let next = { ...item };
        if (random() < 0.5) next = NT.withNote(next, pick(NOTES.slice(1)));
        if (random() < 0.4) next.title = pick(['A', 'B', 'C']);
        if (random() < 0.4) next = ST.check(next, 'aaaaaaa1', random() < 0.5);
        return next;
      };
      const local = change(base);
      const remote = change(base);
      const result = S.merge('task', 'a', base, local, remote);
      const expected = local.note !== base.note ? local.note : remote.note;
      const where = 'caso ' + round;
      assertEqual(result.note, expected, where + ': nota');
      assertEqual(result.title, local.title !== base.title ? local.title : remote.title, where + ': titolo');
      const doneOf = item => item.steps[0].done;
      assertEqual(doneOf(result), doneOf(local) !== doneOf(base) ? doneOf(local) : doneOf(remote), where + ': passo');
      assertEqual('note' in result, expected !== undefined, where + ': il campo');
    }
  });

  test('Nota: senza base vale quella dell\'account; se l\'account non ha il campo resta quella di qui', () => {
    const local = task('a', 'A', { note: 'Qui' });
    assertEqual(S.adopt('task', 'a', local, task('a', 'A', { note: 'Account' })).note, 'Account');
    assertEqual(S.adopt('task', 'a', local, task('a', 'A', { note: '' })).note, '', 'cancellata nell\'account');
    assertEqual(S.adopt('task', 'a', local, task('a', 'A')).note, 'Qui');
    assertEqual(S.adopt('task', 'a', { ...local, note: '' }, task('a', 'A')).note, '', 'anche il campo vuoto');
    const remote = task('a', 'A');
    assert(S.adopt('task', 'a', task('a', 'A'), remote) === remote, 'nessuno ha la nota: vale l\'account così com\'è');
    // Con il completamento e i passi di qui, tutto insieme
    const steps = [{ id: 'aaaaaaa1', title: 'Uno', done: true }];
    const all = S.adopt('task', 'a', { ...local, done: true, completedAt: NOW, pointsAwarded: 5, steps }, task('a', 'A', { title: 'B' }));
    assertEqual([all.title, all.done, all.steps, all.note], ['B', true, steps, 'Qui']);
  });

  test('Nota: il peso di un\'attività, in italiano sotto i 4 KB, e quando non ci sta più', () => {
    const steps = Array.from({ length: 20 }, (_, i) => ({ id: 's' + String(i).padStart(7, '0'), title: 'Rivedere la presentazione per la riunione di lunedì, con le note di ciascun repart'.slice(0, 80), done: i % 2 === 0 }));
    const text = 'Chiamare l\'ufficio prima delle 12: chiedere se è già pronta la pratica, e perché manca l\'allegato.\n';
    const full = extra => daily('3f2c1b2a-1234-4abc-9def-0123456789ab_20261217', {
      title: 'Preparare la presentazione per la riunione di lunedì con tutto il reparto commerciale e le note', time: '09:30', alerts: 3,
      repeat: { every: 'week', days: [1, 2, 3, 4, 5, 6, 7] }, seriesId: '3f2c1b2a-1234-4abc-9def-0123456789ab', ...extra
    });
    const italian = NT.clean(text.repeat(11));
    assert(italian.length >= 990 && italian.length <= 1000, italian.length + ' caratteri');
    assertEqual(S.fits(full({ steps, note: italian })), true, 'italiano, con 20 passi');
    // Emoji e ideogrammi pesano di più: da soli ci stanno, insieme a tanti passi no. La nota resta comunque intera
    const emoji = '😀'.repeat(500);
    const ideograms = '私'.repeat(1000);
    assertEqual([NT.clean(emoji), NT.clean(ideograms)], [emoji, ideograms]);
    assertEqual([S.fits(full({ note: emoji })), S.fits(full({ note: ideograms }))], [true, true], 'senza passi');
    assertEqual([S.fits(full({ steps, note: emoji })), S.fits(full({ steps, note: ideograms }))], [false, false], 'con 20 passi');
    // Quando non ci sta resta solo qui, senza fermare il resto, e parte quando torna sotto
    const records = item => S.toRecords(storage.fromData({ version: 9, tasks: [item, task('b', 'B')], stats: P.emptyStats() }));
    const ids = diff => diff.changes.filter(change => change.kind === 'task').map(change => change.id);
    const big = S.diff(records(full({ steps, note: ideograms })), {});
    assertEqual([ids(big), big.skipped], [['b'], 1]);
    assertEqual(ids(S.diff(records(full({ steps, note: '' })), {})).length, 2);
  });

  test('Nota: un\'attività che ci sta per un pelo ci sta anche da completata, e così la volta dopo', () => {
    const bytes = value => new TextEncoder().encode(JSON.stringify(value)).length;
    const id = '3f2c1b2a-1234-4abc-9def-0123456789ab';
    const steps = Array.from({ length: 20 }, (_, i) => ({ id: 's' + String(i).padStart(7, '0'), title: '私'.repeat(10), done: true }));
    const make = length => daily(id, { seriesId: id, steps, note: '私'.repeat(700) + 'a'.repeat(length) });
    let length = 0;
    while (S.fits(make(length + 1))) length++;
    assert(length > 0 && length < 300, 'la nota resta sotto i 1000 caratteri: ' + (700 + length));
    assertEqual(bytes(make(length)) + S.LIMITS.spare, S.LIMITS.body, 'la nota più lunga che ci sta');
    const result = T.toggleDone([make(length)], id, true, NOW, 99999);
    const [done, next] = [result.tasks.find(t => t.id === id), result.tasks.find(t => t.id !== id)];
    assertEqual([done.done, next.done, next.note], [true, false, done.note]);
    assert(bytes(done) <= S.LIMITS.body, 'completata: ' + bytes(done) + ' byte');
    assert(bytes(next) <= S.LIMITS.body, 'la volta dopo: ' + bytes(next) + ' byte');
    const again = T.toggleDone([next], next.id, true, NOW, 99999).tasks.find(t => t.id === next.id);
    assert(bytes(again) <= S.LIMITS.body, 'la volta dopo, completata: ' + bytes(again) + ' byte');
  });

  /** Un dispositivo con il suo localStorage finto, sullo stesso server finto (tests/sync.test.js). */
  function device(tasks, server) {
    const map = new Map();
    const area = {
      getItem: key => (map.has(key) ? map.get(key) : null),
      setItem: (key, value) => { map.set(key, String(value)); },
      removeItem: key => { map.delete(key); }
    };
    const holder = { state: storage.fromData({ version: 9, tasks, stats: P.emptyStats() }) };
    holder.run = () => S.run({
      get: since => server.get(since),
      post: changes => server.post(changes),
      getState: () => holder.state,
      setState: next => { holder.state = next; return true; },
      loadSync: () => S.load(area),
      saveSync: sync => S.save(sync, area),
      now: () => NOW
    });
    holder.find = id => holder.state.tasks.find(item => item.id === id);
    return holder;
  }

  test('Nota: con il server, va agli altri dispositivi e torna alla volta dopo creata da una versione di prima', async () => {
    const server = window.AuraTest.fakeSyncServer();
    const fresh = device([daily('serie', { note: NOTE })], server);
    assertEqual((await fresh.run()).status, 'ok');
    const old = device([], server);
    assertEqual((await old.run()).status, 'ok');
    assertEqual(old.find('serie').note, NOTE, 'l\'altro dispositivo la riceve');
    // Completata da una versione dell'app che non conosce la nota: la volta dopo nasce senza il campo
    const { tasks, next } = T.toggleDone(old.state.tasks, 'serie', true, NOW + 1000, 5);
    old.state = { ...old.state, tasks: tasks.map(item => (item.id === next.id ? NT.withNote(item, null) : item)) };
    assertEqual((await old.run()).status, 'ok');
    assert(!('note' in server.body('task:' + S.recordId(next.id))), 'arriva all\'account senza nota');
    assertEqual((await fresh.run()).status, 'ok');
    assertEqual(fresh.find(next.id).note, NOTE, 'qui la riprende');
    assertEqual(server.body('task:' + S.recordId(next.id)).note, NOTE, 'e la rimanda all\'account');
  });
})();
