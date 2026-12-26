/*
 * Test delle solite cose (P-016, passo 16.4; specifica in docs/le-solite.md): js/usual.js (quali sono, in che ordine e con
 * quali parole) e quello che js/checklist.js e js/sync.js ricordano delle volte in cui una cosa è stata spuntata.
 * "Adesso" è fisso: giovedì 17/12/2026 alle 9:40 (ora locale).
 */
(function () {
  'use strict';

  const { test, assert, assertEqual } = window.AuraTest;
  const { usual: US, checklist: CK, storage, sync: S } = window.Aura;

  const NOW = new Date(2026, 11, 17, 9, 40).getTime();
  const HOUR = 60 * 60 * 1000;
  const DAY = 24 * HOUR;
  const SPESA = { id: 'spesa', name: 'Spesa', color: 'green', createdAt: NOW - DAY, tick: true };

  const ago = (...days) => days.map(day => NOW - day * DAY);
  const titles = list => list.map(item => item.title);
  const state = items => ({ ...storage.emptyState(), lists: [SPESA], items });
  const item = (title, extra) => ({ id: title, list: 'spesa', title, got: null, createdAt: NOW - 90 * DAY, ...extra });
  /** Una cosa tolta di cui resta il ricordo, spuntata tanti giorni fa. */
  const gone = (title, days, extra) => item(title, { got: NOW - days[days.length - 1] * DAY, past: ago(...days), away: true, ...extra });
  const usual = (items, now = NOW) => titles(US.of(items, 'spesa', now));
  /** Quelle che si aggiungono dicendo «le solite cose». */
  const wanted = (items, now = NOW, name = 'Spesa') => titles(US.wanted(items, { ...SPESA, name }, now));

  /* ---------- Le altre volte ---------- */

  test('le solite: di una cosa si ricordano le ultime volte in cui è stata spuntata', () => {
    let items = [item('Latte')];
    for (let week = 9; week > 0; week--) {
      items = CK.setGot(items, 'Latte', true, NOW - week * 7 * DAY);
      items = week % 3 === 0 ? CK.reset(items, 'spesa')
        : week % 3 === 1 ? CK.add(state(items), 'spesa', ['Latte'], NOW - week * 7 * DAY + DAY).items
          : CK.add(state(CK.remove(items, ['Latte'])), 'spesa', ['latte'], NOW - week * 7 * DAY + DAY).items;
    }
    assertEqual([items.length, items[0].got, items[0].past], [1, null, ago(42, 35, 28, 21, 14, 7)], 'rimessa, riscritta o tolta: le ultime sei');
    const ticked = CK.setGot(items, 'Latte', true, NOW);
    assertEqual(CK.timesOf(ticked[0]), ago(35, 28, 21, 14, 7, 0), 'con quella di adesso');
  });

  test('le solite: una spunta tolta subito era uno sbaglio, e due nello stesso giorno sono una', () => {
    const items = CK.setGot([item('Latte')], 'Latte', true, NOW);
    const wrong = CK.setGot(items, 'Latte', false, NOW + 5000)[0];
    assertEqual([wrong.got, 'past' in wrong], [null, false]);
    assertEqual(CK.setGot(items, 'Latte', false, NOW + 2 * DAY)[0].past, [NOW], 'rimessa dopo due giorni: quella volta c\'è stata');
    assertEqual(CK.joinPast([NOW, NOW - DAY], [NOW + HOUR, NOW - DAY + 2 * HOUR]), [NOW - DAY, NOW]);
    assertEqual(CK.joinPast(undefined, null, ['ieri', NaN]), []);
  });

  test('le solite: di una cosa tolta resta il ricordo solo se è stata spuntata', () => {
    const items = [item('Latte', { note: 'intero', got: NOW }), item('Pane'), item('Sale', { usual: false })];
    const left = CK.remove(items, ['Latte', 'Pane', 'Sale']);
    assertEqual(left, [
      { id: 'Latte', list: 'spesa', title: 'Latte', got: NOW, createdAt: items[0].createdAt, past: [NOW], away: true },
      { id: 'Sale', list: 'spesa', title: 'Sale', got: items[2].createdAt, createdAt: items[2].createdAt, usual: false, away: true }
    ], 'senza la nota; il pane, mai preso, non lascia niente');
    assertEqual(CK.visible(left), []);
    const back = CK.putBack(left, 'Latte', NOW + DAY);
    assertEqual([back[0].got, back[0].past, 'away' in back[0]], [null, [NOW], false]);
    assertEqual(titles(CK.ofList(CK.putBack(back.concat(item('Uova', { createdAt: NOW + 2 * DAY })), 'Sale', NOW), 'spesa').open), ['Sale', 'Uova', 'Latte'], 'sopra le altre');
    assert(CK.putBack(back, 'Latte', NOW) === back, 'è già da prendere');
  });

  test('le solite: i dati letti, ripuliti', () => {
    const read = extra => CK.sanitizeItem({ ...item('Latte'), ...extra });
    assertEqual(read({ past: [NOW, 'x', NOW - DAY, NOW + 1, null] }).past, [NOW - DAY, NOW]);
    ['past' in read({ past: [] }), 'past' in read({ past: 'ieri' }), 'usual' in read({ usual: true }), 'usual' in read({ usual: 0 })].forEach(has => assert(!has));
    assertEqual(read({ usual: false }).usual, false);
  });

  test('le solite: su due dispositivi valgono le volte di tutti e due', () => {
    const base = item('Latte', { past: ago(20, 13) });
    const merge = (local, remote) => S.merge('item', 'Latte', base, local, remote);
    const phone = CK.remove(CK.setGot([base], 'Latte', true, NOW - 6 * DAY), ['Latte'])[0];
    const computer = { ...base, title: 'Latte intero', past: ago(20, 13, 2) };
    const left = merge(phone, computer);
    assertEqual([left.title, left.got, 'away' in left, left.past], ['Latte intero', null, false, ago(20, 13, 6, 2)], 'da una parte è ancora da prendere: resta, e si ricorda di tutte');
    assertEqual(merge(computer, phone), left, 'chi arriva dopo non cambia il risultato');
    const both = merge(phone, { ...phone, past: ago(20, 13, 9) });
    assertEqual([both.away, both.past], [true, ago(20, 13, 9, 6)]);
    assertEqual(merge(phone, null), null, 'tolta del tutto da una parte: se ne va');
    assertEqual(S.adopt('item', 'Latte', { ...base, past: ago(6) }, { ...base, past: ago(20) }).past, ago(20, 6), 'scritta su tutti e due prima di sincronizzarli');
    const plain = item('Pane');
    assert(!('past' in S.merge('item', 'Pane', plain, { ...plain, got: NOW }, plain)), 'una mai spuntata prima non prende campi in più');
  });

  /* ---------- Quali sono ---------- */

  test('le solite: chi torna più volte e adesso non è da prendere', () => {
    const items = [
      gone('Latte', [22, 15, 8]), gone('Candeline', [8]), gone('Sale', [30, 8], { usual: false }), gone('Pane', [21, 14, 7], { list: 'altra' }),
      item('Uova', { past: ago(21, 14, 7) }), item('Mele', { got: NOW - 7 * DAY, past: ago(21, 14) }), gone('Uova fresche', [21, 14, 7]),
      gone('6 uova', [40, 7])
    ];
    assertEqual(usual(items), ['Latte', 'Mele', 'Uova fresche'],
      'non chi è stato preso una volta sola, chi non si vuole, chi è di un\'altra lista, o chi è già in lista con un\'altra quantità');
    assertEqual(usual([]), []);
  });

  test('le solite: prima quelle che di solito a quest\'ora mancano', () => {
    const items = [
      gone('Riso', [50, 2]), gone('Vino', [170, 163, 156]), gone('Caffè', [40, 20]), gone('Pane', [20, 17, 14, 11, 8, 4]),
      gone('Latte', [22, 15, 8]), gone('Detersivo', [62, 31]), gone('Yogurt', [9, 5])
    ];
    assertEqual(usual(items), ['Pane', 'Latte', 'Yogurt', 'Caffè', 'Detersivo', 'Riso', 'Vino'],
      'le più spuntate davanti; il riso è stato preso da poco, il vino è stato saltato per mesi');
    assertEqual(wanted(items), ['Pane', 'Latte', 'Yogurt', 'Caffè', 'Detersivo'], 'dicendo «le solite cose», solo quelle che mancano');
    assertEqual(wanted(items, NOW, 'Valigia'), ['Pane', 'Latte', 'Yogurt', 'Caffè', 'Detersivo', 'Riso'], 'la valigia si rifà da capo: anche quelle prese da poco');
  });

  test('le solite: appena presa non si propone, e mentre si spunta la riga non cambia', () => {
    const items = [gone('Latte', [22, 15, 8]), gone('Pane', [9, 8.6, 8.2]), item('Uova', { past: ago(15, 8) }), item('Mele')];
    const before = usual(items);
    assertEqual(before, ['Latte', 'Pane']);
    const ticking = CK.setGot(CK.setGot(items, 'Uova', true, NOW), 'Mele', true, NOW + 1000);
    assertEqual(usual(ticking, NOW + 2000), before);
    assertEqual(usual(ticking, NOW + 11 * HOUR), before);
    assert(usual(ticking, NOW + 6 * DAY).includes('Uova'));
  });

  test('le solite: dopo una vacanza mancano ancora tutte; quella che non si prende più va in fondo, e poi via', () => {
    const weekly = [gone('Latte', [21, 14, 7]), gone('Pane', [21, 14, 7])];
    assertEqual(wanted(weekly, NOW + 60 * DAY), ['Latte', 'Pane'], 'due mesi senza spesa');
    let items = weekly;
    for (let week = 0; week < 40; week++) {
      const now = NOW + week * 7 * DAY;
      items = CK.setGot(CK.putBack(items, 'Pane', now - HOUR), 'Pane', true, now);
      const [first] = wanted(items.concat(gone('Sale', [21, 14, 7])), now + 6 * DAY);
      assertEqual(first, 'Pane');
      const all = usual(items, now + 6 * DAY);
      assertEqual(all, week * 7 <= 180 - 7 ? ['Pane', 'Latte'] : ['Pane'], 'settimana ' + week);
    }
    const suitcase = [gone('Costume', [540, 180])];
    assertEqual(usual(suitcase, NOW + 180 * DAY), ['Costume'], 'la valigia si fa una volta l\'anno');
  });

  test('le solite: se ne propongono poche per volta, e quelle dopo prendono il posto di quelle rimesse', () => {
    let items = Array.from({ length: 30 }, (_, i) => gone('Cosa ' + 'abcdefghij'[i % 10] + 'xyz'[Math.floor(i / 10)], [28 + i / 100, 18, 9]));
    const first = usual(items);
    assertEqual([first.length, wanted(items).length], [US.LIMITS.shown, 30], 'a parole, invece, tutte');
    first.slice(0, 5).forEach(id => { items = CK.putBack(items, id, NOW); });
    const next = usual(items);
    assertEqual([next.length, next.slice(0, first.length - 5)], [first.length, first.slice(5)]);
  });

  /* ---------- Le parole ---------- */

  test('le solite: ogni quanto torna una cosa, a parole', () => {
    const every = days => US.rhythmText(ago(2 * days, days, 0));
    assertEqual([1, 2, 3, 5, 7, 10, 14, 21, 30, 61, 180, 365].map(every), ['ogni giorno', 'ogni 2 giorni', 'ogni 3 giorni', 'ogni 5 giorni', 'ogni settimana',
      'ogni settimana', 'ogni due settimane', 'ogni tre settimane', 'ogni mese', 'ogni 2 mesi', 'ogni 6 mesi', 'ogni anno']);
    assertEqual(US.rhythmText(ago(7, 0)), '', 'due volte sono poche per dirlo');
    assertEqual(US.hintText(gone('Latte', [22, 15, 8]), true), 'Di solito torna ogni settimana: quando manca, la trovi sotto il campo.');
    assertEqual(US.hintText(gone('Latte', [15, 8]), true), 'L\'hai spuntata 2 volte: quando manca, la trovi sotto il campo.');
    assertEqual(US.hintText(gone('Latte', [15, 8]), false), 'Aura non te la propone più.');
    assertEqual([item('Pane'), gone('Pane', [8]), gone('Pane', [15, 8]), item('Pane', { usual: false })].map(US.isKnown), [false, false, true, true]);
  });
})();
