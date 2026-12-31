/*
 * Test di quello che si stava scrivendo (js/draft.js, P-015 passo 15.1; specifica in docs/bozze.md): che cosa si tiene di un
 * foglio chiuso senza salvare, che cosa è cambiato in una modifica, quante bozze restano e per quanto, quando il foglio si
 * riapre da solo e le frasi della riga. Come si comporta il foglio è in ui-draft.test.js.
 */
(function () {
  'use strict';

  const { test, assert, assertEqual } = window.AuraTest;
  const { draft: D } = window.Aura;

  const NOW = 1800000000000;
  const MINUTE = 60000;
  const HOUR = 60 * MINUTE;
  const CASA = { id: 'l-casa', name: 'Casa', color: 'orange', createdAt: 1 };
  const READY = { id: 'l-spesa', name: 'Spesa', color: 'green', createdAt: 2 };
  const NO_LIST = { chosen: null, touched: false, fresh: null };
  const NONE = { duration: false, energy: false, list: false };
  const FIELDS = { title: '', duration: '30', energy: 'medium', date: '', time: '', repeat: null, deadline: '', alerts: 1, lead: null };
  const step = (id, title, done = false) => ({ id, title, done });

  /** Quello che dà il foglio di «Nuova attività» (readDraft() in app.js). */
  const sheet = (name, more = {}) => ({
    at: NOW, name, fields: { ...FIELDS, title: name }, picked: { own: NONE, said: NONE }, fromTime: false, note: { text: '', left: '' }, steps: [],
    list: NO_LIST, phrase: { text: '', at: null, live: false, title: '', note: '' }, source: null, item: null, seed: '', ...more
  });
  const made = (name, more) => D.clean(sheet(name, more));
  const edit = (id, more = {}) => D.clean({ id, done: false, at: NOW, fromTime: false, fields: { title: 'Un titolo nuovo' }, ...more });
  const names = drafts => drafts.map(draft => draft.id || D.nameOf(draft));

  /** Archivio finto con i metodi del localStorage; `broken`: ogni accesso fallisce, come a memoria piena o disattivata. */
  function fakeArea({ broken = false } = {}) {
    const data = {};
    const guard = () => { if (broken) throw new Error('niente archivio'); };
    return {
      data,
      getItem: key => { guard(); return key in data ? data[key] : null; },
      setItem: (key, value) => { guard(); data[key] = String(value); },
      removeItem: key => { guard(); delete data[key]; }
    };
  }

  /* ---------- «Nuova attività» ---------- */

  test('draft.clean: il foglio com\'è scritto torna uguale', () => {
    const full = sheet('Dentista', {
      fields: { title: 'Dentista', duration: '45', energy: 'high', date: '2026-12-22', time: '15:00', repeat: { every: 'week', days: [2] }, deadline: '2026-12-24', alerts: 2, lead: 60 },
      picked: { own: { ...NONE, duration: true }, said: { ...NONE, energy: true } },
      fromTime: true,
      note: { text: 'Portare le lastre\n\nPiano 2', left: 'troppo lunga' },
      steps: [step('abcdefg1', 'Prenotare'), step('abcdefg2', 'Andarci')],
      list: { chosen: READY.id, touched: true, fresh: READY },
      phrase: { text: 'dentista martedì alle 15', at: NOW - HOUR, live: false, title: 'Dentista', note: '' },
      source: { text: 'Da Siri\u00a0· 1\u00a0di\u00a02', icon: '#i-mic' },
      item: 'frase-1',
      seed: 'latte\npane'
    });
    assertEqual(D.clean(full), full);
    assertEqual(D.clean(D.clean(full)), full, 'ripulita due volte è la stessa');
  });

  test('draft.clean: senza niente di scritto non c\'è niente da riprendere', () => {
    assertEqual(made(''), null, 'il foglio appena aperto');
    assertEqual(made('', { fields: { ...FIELDS, duration: '90', date: '2026-12-22', time: '15:00' } }), null, 'un giorno e una durata, da soli');
    assertEqual(made('   '), null, 'solo spazi');
    assertEqual([made('a'), D.nameOf(made('🎁')), D.nameOf(made('PC'))], [null, '🎁', 'PC'], 'una lettera sola è uno sbaglio, un\'emoji no');
    assertEqual(D.nameOf(made('X', { note: { text: 'https://www.example.com', left: '' } })), 'X', 'con una nota sì');
    assertEqual(made('', { list: { chosen: CASA.id, touched: true, fresh: null } }), null, 'una lista, da sola');
    [null, undefined, 'x', [], {}, { ...sheet('Dentista'), at: 'ieri' }].forEach(raw => assertEqual(D.clean(raw), null, JSON.stringify(raw)));
  });

  test('draft.clean: bastano la frase, la nota o un passo', () => {
    const phrase = made('', { phrase: { text: 'domani alle 15', at: null, live: true, title: '', note: '' } });
    assertEqual(D.nameOf(phrase), 'domani alle 15');
    assertEqual(D.nameOf(made('', { note: { text: '\n  Portare i documenti  \nIl resto', left: '' } })), 'Portare i documenti', 'la prima riga della nota');
    assertEqual(D.nameOf(made('', { steps: [step('abcdefg1', '  '), step('abcdefg2', 'Fare la valigia')] })), 'Fare la valigia', 'il primo passo con qualcosa scritto');
    assertEqual(D.nameOf(made(' Due   parole ', { phrase: { text: 'altro' } })), 'Due parole', 'il titolo vale di più');
  });

  test('draft.clean: un valore che non può esserci torna com\'è nel foglio vuoto', () => {
    const odd = made('Dentista', {
      fields: { title: 'Dentista', duration: 45, energy: 'enorme', date: '2026-02-31', time: '25:00', repeat: { every: 'ogni tanto' }, deadline: 'venerdì', alerts: 9, lead: -5, altro: 1 },
      picked: 'sì', fromTime: 1, note: 'x', steps: 'y', list: 7, source: { text: 'Da Siri', icon: 'javascript:1' }, item: 3, seed: null
    });
    assertEqual(odd, sheet('Dentista'));
    assertEqual(made('Dentista', { phrase: null }).phrase, null, '«Fai di nuovo» non ha la frase');
    assertEqual(made('x'.repeat(500)).name.length, 120);
    assertEqual(made('Dentista', { fields: { ...FIELDS, title: 'Dentista', duration: '900' } }).fields.duration, '900', 'una durata sbagliata resta: l\'errore si vede salvando');
  });

  test('draft.clean: «Nessuno» nella riga «Avviso» si riprende com\'era (P-015, passo 15.4)', () => {
    const lead = value => made('Yoga', { fields: { ...FIELDS, title: 'Yoga', date: '2026-12-18', time: '18:00', lead: value } }).fields.lead;
    assertEqual([-1, 0, 60, null, -2, 1.5, '60'].map(lead), [-1, 0, 60, null, null, null, null]);
  });

  test('draft.clean: la riga di chi si è riaperto da solo non è da dove veniva', () => {
    const label = text => made('Dentista', { source: { text, icon: '#i-restore' } }).source;
    assertEqual(label(D.TEXTS.back.task), null);
    assertEqual(label(D.TEXTS.back.edit), null);
    assertEqual(label('Come l\'altra volta').text, 'Come l\'altra volta');
  });

  test('draft.sourceText: ripresa dopo, dice da dove veniva senza «1 di 2»', () => {
    assertEqual(D.sourceText({ text: 'Da Siri\u00a0· 1\u00a0di\u00a02' }), 'Da Siri');
    assertEqual(D.sourceText({ text: 'Da Claude\u00a0· 12\u00a0di\u00a015' }), 'Da Claude');
    assertEqual(D.sourceText({ text: 'Da un\'altra app' }), 'Da un\'altra app');
  });

  test('draft.listNow: una lista eliminata intanto non torna, una pronta e non ancora nata sì', () => {
    const list = { chosen: CASA.id, touched: true, fresh: null };
    assertEqual(D.listNow(list, [CASA]), list);
    assertEqual(D.listNow(list, []), NO_LIST);
    const ready = { chosen: READY.id, touched: true, fresh: READY };
    assertEqual(D.listNow(ready, [CASA]), ready);
    assertEqual(D.listNow(NO_LIST, []), NO_LIST);
  });

  /* ---------- «Modifica attività» ---------- */

  const look = (fields = {}, more = {}) => ({
    fields: { ...FIELDS, title: 'Spesa', duration: '45', date: '2026-12-22', repeat: { every: 'week', days: [1, 4] }, ...fields },
    note: { text: 'Due righe\nqui', left: '' }, steps: [step('abcdefg1', 'Latte'), step('abcdefg2', 'Pane', true)], list: { chosen: CASA.id, touched: false, fresh: null }, ...more
  });

  test('draft.changes: solo quello che è diverso da com\'era', () => {
    assertEqual(D.changes(look(), look()), { fields: {} });
    assertEqual(D.changes(look(), look({ title: 'Spesa grande', time: '18:30', repeat: null })), { fields: { title: 'Spesa grande', time: '18:30', repeat: null } });
    assertEqual(D.changes(look(), look({ repeat: { every: 'week', days: [1, 4] } })).fields, {}, 'la stessa ripetizione, riscritta');
    assertEqual(D.changes(look(), look({ title: ' Spesa ', duration: 45 })).fields, {}, 'gli spazi intorno non sono una modifica');
    assertEqual(D.changes(look(), look({ date: '' })).fields, { date: '' }, 'togliere il giorno sì');
    assertEqual(D.changes(look(), look({ title: '  ', duration: '' })).fields, {}, 'un titolo o una durata svuotati non sono qualcosa di scritto');
  });

  test('draft.changes: la nota, i passi e la lista', () => {
    const note = { text: 'Una riga in più', left: 'rimasto' };
    assertEqual(D.changes(look(), look({}, { note })), { fields: {}, note });
    assertEqual(D.changes(look(), look({}, { note: { text: ' Due righe\nqui\n', left: '' } })), { fields: {} });
    const ticked = [step('abcdefg1', 'Latte', true), step('abcdefg2', 'Pane', true), step('', '  ')];
    assertEqual(D.changes(look(), look({}, { steps: ticked })), { fields: {}, steps: ticked.slice(0, 2) }, 'una spunta conta, un passo vuoto no');
    assertEqual(D.changes(look(), look({}, { steps: [] })), { fields: {}, steps: [] }, 'tolti tutti');
    assertEqual(D.changes(look(), look({}, { list: NO_LIST })), { fields: {}, list: NO_LIST });
    assertEqual(D.changes(look(), look({}, { list: { chosen: CASA.id, touched: true, fresh: null } })), { fields: {} }, 'la stessa lista, toccata');
  });

  test('draft.clean: di una modifica resta solo quello che è cambiato', () => {
    assertEqual(edit('t1'), { id: 't1', done: false, at: NOW, fields: { title: 'Un titolo nuovo' }, fromTime: false });
    assertEqual(edit('t1', { fields: {} }), null, 'niente di cambiato, niente da riprendere');
    assertEqual(edit('t1', { fields: {}, steps: [] }).steps, [], 'passi tolti');
    assertEqual(edit('t1', { fields: {}, note: { text: '' } }).note, { text: '', left: '' }, 'nota tolta');
    assertEqual(edit('t1', { fields: { date: '', energy: 'boh', repeat: null } }).fields, { date: '', repeat: null });
    assertEqual(edit('t1', { done: true }).done, true);
    ['', null, 7].forEach(id => assertEqual(edit(id), null, String(id)));
  });

  /* ---------- Quelle che aspettano ---------- */

  test('draft.keep: la più recente in cima, al massimo cinque, una per nome', () => {
    const list = ['Uno', 'Due', 'Tre', 'Quattro', 'Cinque', 'Sei'].map((name, at) => made(name, { at: NOW + at })).reduce((drafts, draft) => D.keep(drafts, draft), []);
    assertEqual(names(list), ['Sei', 'Cinque', 'Quattro', 'Tre', 'Due']);
    const again = D.keep(list, made('QUATTRO!', { at: NOW + 100 }));
    assertEqual(names(again), ['QUATTRO!', 'Sei', 'Cinque', 'Tre', 'Due'], 'lo stesso nome prende il posto di quello di prima');
    const together = D.keep([made('Uno')], made('Due'));
    assertEqual([names(together), names(D.sanitize({ drafts: together }, NOW).drafts)], [['Due', 'Uno'], ['Due', 'Uno']], 'nello stesso istante, prima l\'ultima');
    assertEqual(names(D.keep([], made('???'))), ['???']);
    assertEqual(D.alike(made('???'), made('!!!')), false, 'due nomi di soli segni non sono lo stesso');
  });

  test('draft.keep: le modifiche della stessa attività sono una sola, e non si confondono con un\'attività nuova', () => {
    const list = [edit('t1'), edit('t2', { at: NOW + 1 }), edit('t1', { at: NOW + 2, fields: { title: 'Un altro' } })].reduce((drafts, draft) => D.keep(drafts, draft), []);
    assertEqual(list.map(draft => [draft.id, draft.fields.title]), [['t1', 'Un altro'], ['t2', 'Un titolo nuovo']]);
    assertEqual(D.keep([edit('t1')], made('Un titolo nuovo')).length, 2);
    assertEqual(names(D.without(list, edit('t2'))), ['t1']);
  });

  test('draft.latest: quella che dice la riga, in «Nuova attività» e in ogni «Modifica attività»', () => {
    const list = [edit('t1', { at: NOW + 3 }), made('Dentista', { at: NOW + 2 }), made('Spesa', { at: NOW + 1 }), edit('t2', { done: true })];
    assertEqual(D.nameOf(D.latest(list)), 'Dentista');
    assertEqual(D.latest(list, { id: 't1', done: false }).id, 't1');
    assertEqual(D.latest(list, { id: 't3' }), null);
    assertEqual(D.latest(list, { id: 't2', done: false }), null, 'intanto non è più completata: il foglio è un altro');
    assertEqual(D.latest(list, { id: 't2', done: true }).id, 't2');
    assertEqual(D.latest([edit('t1')]), null);
  });

  test('draft.settled: aggiunta l\'attività, la bozza con quel nome non serve più', () => {
    const list = [made('Dentista'), made('Spesa'), edit('t1')];
    assertEqual(names(D.settled(list, { titles: ['dentista', 'Altro'] })), ['Spesa', 't1']);
    assertEqual(names(D.settled(list, { titles: ['Un titolo nuovo'] })), ['Dentista', 'Spesa', 't1'], 'una modifica non è un\'attività nuova');
    assertEqual(names(D.settled(list)), ['Dentista', 'Spesa', 't1']);
  });

  test('draft.settled: salvata una modifica, di quelle che aspettavano resta il resto', () => {
    const note = { text: 'Una nota lunga', left: '' };
    const list = [edit('t1', { fields: { title: 'Un altro', time: '15:00' }, note }), edit('t2')];
    const after = saved => D.settled(list, { id: 't1', saved }).filter(({ id }) => id === 't1').map(({ fields, note: left }) => [fields, left && left.text])[0];
    assertEqual(after({ fields: {} }), [{ title: 'Un altro', time: '15:00' }, 'Una nota lunga'], 'niente di salvato, niente di cambiato');
    assertEqual(after({ fields: { title: 'Un terzo' } }), [{ time: '15:00' }, 'Una nota lunga'], 'il titolo appena salvato vale di più');
    assertEqual(after({ fields: { title: 'Un altro' }, note }), [{ time: '15:00' }, undefined]);
    assertEqual(after({ fields: { title: 'Un altro', time: '' }, note: { text: '' } }), undefined, 'salvate tutte: non aspetta più niente');
    assertEqual(names(D.settled(list, { id: 't1', saved: { fields: { title: 'x', time: '' }, note } })), ['t2'], 'quelle delle altre restano');
  });

  /* ---------- Per quanto ---------- */

  const many = (at, open = false) => ({ at, text: 'latte\npane', day: '2026-12-22', list: CASA.id, open });

  test('draft.sanitize: dopo un giorno non resta niente', () => {
    const at = age => ({ at: NOW - age });
    const old = 24 * HOUR;
    const record = { sheet: sheet('Dentista', at(old - 1)), drafts: [sheet('Spesa', at(old)), sheet('Valigia', at(5))], many: many(NOW - old) };
    const kept = D.sanitize(record, NOW);
    assertEqual([D.nameOf(kept.sheet), names(kept.drafts), kept.many], ['Dentista', ['Valigia'], null]);
    assert(D.isEmpty(D.sanitize(record, NOW + old)), 'il giorno dopo');
    assert(D.isEmpty(D.sanitize({ drafts: [sheet('Spesa', at(-old))] }, NOW)), 'un orologio andato avanti di un giorno non la tiene per sempre');
  });

  test('draft.sanitize: quello che non si legge non rompe niente', () => {
    [null, undefined, 7, 'x', [], { sheet: 1, drafts: 'x', many: [] }, { drafts: [null, {}, 3] }, { many: { at: NOW, text: '  \n' } }].forEach(raw => {
      assertEqual(D.sanitize(raw, NOW), { sheet: null, drafts: [], many: null }, JSON.stringify(raw));
    });
    const drafts = Array.from({ length: 9 }, (_, i) => sheet('Attività ' + i, { at: NOW - i }));
    assertEqual(D.sanitize({ drafts }, NOW).drafts.length, 5);
    assertEqual(D.sanitize({ many: { ...many(NOW), day: '2026-02-31', list: 4, open: 'sì' } }, NOW).many, { at: NOW, text: 'latte\npane', day: '', list: null, open: false });
  });

  test('draft.again: il foglio si riapre entro un\'ora', () => {
    const at = (minutes, list = null) => D.again(D.sanitize({ sheet: sheet('Dentista', { at: NOW - minutes * MINUTE }), many: list }, NOW), NOW);
    assertEqual([D.nameOf(at(59).sheet), at(59).many], ['Dentista', false]);
    assertEqual(at(60), null);
    assertEqual(at(0, many(NOW)).many, false, 'l\'elenco c\'è, ma il suo foglio era chiuso');
    assertEqual(at(0, many(NOW, true)).many, true);
    assertEqual(at(90, many(NOW, true)), { sheet: null, many: true }, 'si scriveva solo nell\'elenco');
    assertEqual(at(90, many(NOW - 2 * HOUR, true)), null);
    assertEqual(D.again(D.sanitize({ drafts: [sheet('Dentista')] }, NOW), NOW), null, 'quella chiusa a mano non si riapre da sola');
  });

  test('draft.rested: se il foglio non si riapre, quello che c\'era dentro aspetta con le altre', () => {
    const record = D.sanitize({ sheet: sheet('Dentista'), drafts: [sheet('Spesa', { at: NOW - 5 })], many: many(NOW, true) }, NOW);
    const rested = D.rested(record);
    assertEqual([rested.sheet, names(rested.drafts), rested.many.open, rested.many.text], [null, ['Dentista', 'Spesa'], false, 'latte\npane']);
    assertEqual(D.rested({ sheet: null, drafts: [], many: null }), { sheet: null, drafts: [], many: null });
  });

  test('draft.save e draft.load: nel browser resta solo quello che serve', () => {
    const area = fakeArea();
    const record = D.sanitize({ sheet: sheet('Dentista'), drafts: [edit('t1')], many: many(NOW) }, NOW);
    assertEqual(D.save(record, area), true);
    assertEqual(D.load(NOW, area), record);
    assertEqual(Object.keys(area.data), ['aura-tasks:draft']);
    assertEqual(D.save({ sheet: null, drafts: [], many: null }, area), true);
    assertEqual(Object.keys(area.data), [], 'senza niente da tenere la chiave non c\'è');
    area.data['aura-tasks:draft'] = '{non è JSON';
    assert(D.isEmpty(D.load(NOW, area)));
    const broken = fakeArea({ broken: true });
    assertEqual([D.save(record, broken), D.isEmpty(D.load(NOW, broken))], [false, true], 'senza archivio si continua lo stesso');
  });

  /* ---------- Le frasi ---------- */

  test('draft.rowText e dropLabel: dicono quale, accorciando i titoli lunghi', () => {
    assertEqual([D.rowText(made('Dentista')), D.dropLabel(made('Dentista'))], ['Riprendi «Dentista»', 'Togli la bozza «Dentista»']);
    assertEqual([D.rowText(edit('t1')), D.dropLabel(edit('t1'))], ['Riprendi le modifiche non salvate', 'Togli le modifiche non salvate']);
    const long = D.rowText(made('Prenotare la visita di controllo dal dentista per tutta la famiglia prima di Natale'));
    assert(long.endsWith('…»') && long.length <= 'Riprendi «»'.length + D.LIMITS.name, long);
  });
})();
