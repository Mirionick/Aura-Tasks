/*
 * Test di «Cerca» nella pagina (js/ui-search.js, P-010 passo 10.2; specifica in docs/cerca.md): il campo, i risultati a
 * ogni lettera, «Mostra altre», la tastiera, il tocco su un risultato, le voci della guida (P-017, passo 17.2) e quello che
 * sente il lettore dello schermo. Con un foglio finto che ha gli stessi id di quello vero.
 */
(function () {
  'use strict';

  const { test, assert, assertEqual } = window.AuraTest;
  const { searchUI: UI, search: S, ask: K, guide: G } = window.Aura;

  /** Un elemento con id, classe, testo, attributi e figli. */
  function node(tag, { id = null, cls = null, text = null, attrs = {} } = {}, children = []) {
    const el = document.createElement(tag);
    if (id) el.id = id;
    if (cls) el.className = cls;
    if (text !== null) el.textContent = text;
    Object.keys(attrs).forEach(name => el.setAttribute(name, attrs[name]));
    children.forEach(child => el.appendChild(child));
    return el;
  }

  let created = 0;
  const task = (id, fields) => ({
    id, title: id, duration: 30, energy: 'medium', date: null, time: null, done: false, createdAt: ++created, completedAt: null, ...fields
  });
  const some = () => [
    task('dentista', { title: 'Telefonare al dentista' }),
    task('spesa', { title: 'Spesa', note: 'Dentifricio' }),
    task('studente', { title: 'Badge da studente', done: true, completedAt: Date.now() })
  ];

  const group = key => node('section', { id: 'search-' + key, attrs: { hidden: '' } }, [
    node('h3', {}, [node('span', { id: 'search-' + key + '-count' })]),
    node('ul', { id: 'search-' + key + '-list' }),
    node('button', { id: 'search-' + key + '-more', cls: 'search__more', text: 'Mostra altre', attrs: { type: 'button', hidden: '' } })
  ]);

  /**
   * La lente e il foglio, come in index.html, e ctx finti: le attività stanno in `page.tasks`, le chiamate in `page.calls`.
   * `phone`: si scrive con la tastiera del telefono; `viewport`: al posto di window.visualViewport.
   */
  function start({ tasks = some(), phone = false, viewport = null } = {}) {
    const real = window.visualViewport;
    if (viewport) Object.defineProperty(window, 'visualViewport', { configurable: true, writable: true, value: viewport });
    const lens = node('button', { id: 'search-button', attrs: { type: 'button' } });
    const input = node('input', { id: 'search-input', attrs: { type: 'text', placeholder: 'Titolo', 'aria-label': 'Cerca: titolo' } });
    const body = node('div', { id: 'search-body' }, [
      node('p', { id: 'search-status' }),
      node('p', { id: 'search-intro', text: 'Dove cerca' }),
      node('p', { id: 'search-tip', text: 'Si può anche chiedere' }),
      node('div', { id: 'search-none', attrs: { hidden: '' } }, [node('p'), node('p')]),
      group('open'),
      group('things'),
      group('done'),
      group('bin'),
      node('section', { id: 'search-guide', attrs: { hidden: '' } }, [node('ul', { id: 'search-guide-list' })])
    ]);
    const sheet = node('dialog', { id: 'search-sheet', attrs: { style: 'position:fixed;top:20px;bottom:auto;height:300px;margin:0;padding:0;border:0' } }, [
      node('h2', { id: 'search-sheet-title', attrs: { tabindex: '-1' } }),
      node('form', { id: 'search-form' }, [input, node('button', { id: 'search-clear', attrs: { type: 'button', hidden: '' } })]),
      body
    ]);
    document.body.append(lens, sheet);
    const page = { tasks, calls: [], sheet, input, body, lens };
    page.ui = UI.init({
      getTasks: () => page.tasks,
      getLists: () => page.lists || [],
      getItems: () => page.items || [],
      showTask: id => page.calls.push('showTask ' + id),
      focusCard: id => page.calls.push('focusCard ' + id),
      bin: () => ({
        find: text => window.Aura.bin.find(page.deleted || [], text),
        open: ({ entry, task: id }) => page.calls.push('eliminate ' + entry + ' ' + id)
      }),
      guide: () => ({
        sure: text => K.sure(text, G.topicsFor({})),
        open: ({ entry }) => page.calls.push('guida ' + entry)
      }),
      hasScreenKeyboard: () => phone,
      openSheet: dialog => { if (!dialog.open) dialog.show(); },
      closeSheet: dialog => dialog.close(),
      setupSheet: dialog => page.calls.push('setupSheet ' + (dialog === sheet)),
      setAutofocus: (dialog, target) => page.calls.push('autofocus ' + target.id)
    });
    page.el = id => document.getElementById('search-' + id);
    page.type = text => {
      input.value = text;
      input.dispatchEvent(new Event('input', { bubbles: true }));
    };
    page.key = (target, key, extra) => {
      const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...extra });
      target.dispatchEvent(event);
      return event;
    };
    page.enter = () => page.el('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    page.hits = () => Array.from(body.querySelectorAll('.hit'));
    page.ids = () => ['open', 'done'].map(key => (page.el(key).hidden ? '-' : Array.from(page.el(key).querySelectorAll('.hit'), hit => hit.dataset.hit).join(' ')));
    // L'evento «close» che il browser manda dopo close(): con il tempo virtuale della CI non arriva (CLAUDE-GUIDE, «Test»)
    page.closed = () => sheet.dispatchEvent(new Event('close'));
    page.done = () => {
      if (sheet.open) sheet.close();
      sheet.remove();
      lens.remove();
      if (viewport) Object.defineProperty(window, 'visualViewport', { configurable: true, writable: true, value: real });
    };
    return page;
  }

  function searchTest(name, body, options) {
    test('Cerca nella pagina: ' + name, async () => {
      const page = start(options);
      try {
        await body(page);
      } finally {
        page.done();
      }
    });
  }

  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

  searchTest('la lente apre il foglio con il fuoco nel campo; prima di scrivere una riga dice dove cerca, e una che si può chiedere', page => {
    assertEqual(page.calls, ['setupSheet true']);
    page.lens.click();
    assert(page.sheet.open, 'aperto');
    assert(document.activeElement === page.input, 'pronto per scrivere');
    assertEqual(page.calls[1], 'autofocus search-sheet-title', 'il lettore dello schermo parte dal titolo del foglio');
    assert(!page.el('intro').hidden && !page.el('tip').hidden && page.el('none').hidden && page.el('clear').hidden);
    assertEqual(page.ids(), ['-', '-']);
    assertEqual(page.input.maxLength, S.LIMITS.query);
  });

  searchTest('chi ha delle liste legge che si cerca anche nel loro nome, e il risultato dice quale (P-013, passo 13.2)', page => {
    const where = () => [page.input.placeholder, page.input.getAttribute('aria-label'), page.el('intro').textContent];
    page.ui.open();
    const plain = where();
    assertEqual(plain, ['Titolo', 'Cerca: titolo', 'Dove cerca'], 'senza liste, i testi della pagina');
    page.type('casa');
    assertEqual(page.ids(), ['-', '-']);
    page.lists = [{ id: 'casa', name: 'Casa nuova', color: 'orange', createdAt: 1 }];
    page.tasks[0].list = 'casa';
    page.ui.open();
    assertEqual(where(), [S.TEXTS.withLists.hint, S.TEXTS.withLists.label, S.TEXTS.withLists.intro]);
    assertEqual(page.ids(), ['dentista', '-']);
    const piece = page.hits()[0].querySelector('.hit__piece');
    assertEqual([piece.textContent, piece.dataset.color, piece.querySelectorAll('.icon').length, piece.querySelector('mark').textContent], ['Casa nuova', 'orange', 0, 'Casa']);
    page.lists = [];
    page.ui.open();
    assertEqual([where(), page.ids()], [plain, ['-', '-']], 'eliminata: come prima');
  });

  searchTest('le cose da spuntare hanno il loro gruppo, e un tocco ci porta (P-016, passo 16.1)', async page => {
    const SPESA = { id: 'spesa', name: 'Spesa', color: 'green', createdAt: 1, tick: true };
    page.lists = [{ ...SPESA, tick: false }];
    page.items = [{ id: 'dentifricio', list: 'spesa', title: 'Dentifricio', got: null, createdAt: 2 }, { id: 'filo', list: 'spesa', title: 'Filo per i denti', got: 5, createdAt: 1 }];
    page.ui.open();
    assertEqual(page.el('intro').textContent, S.TEXTS.withLists.intro);
    page.lists = [SPESA];
    page.ui.open();
    assertEqual(page.el('intro').textContent, S.TEXTS.withLists.introTick, 'e la spiegazione lo dice');
    page.type('dent');
    const hits = Array.from(page.el('things').querySelectorAll('.hit'));
    assertEqual([page.el('things').hidden, page.el('things-count').textContent, hits.map(hit => hit.dataset.hit)], [false, '2', ['dentifricio', 'filo']]);
    assertEqual([hits[0].querySelector('.hit__title').textContent, hits[0].getAttribute('aria-label'), hits[1].getAttribute('aria-label')],
      ['Dentifricio', 'Dentifricio, in Spesa', 'Filo per i denti, in Spesa, già spuntata']);
    await wait(700);
    assert(page.el('status').textContent.includes('2 da spuntare'), page.el('status').textContent);
    hits[1].click();
    assertEqual(page.calls[page.calls.length - 1], 'showTask filo');
    page.items = [];
    page.ui.open();
    assert(page.el('things').hidden);
  });

  searchTest('i risultati cambiano a ogni lettera: da fare e completate, con il numero e le parti trovate in evidenza', page => {
    page.ui.open();
    page.type('den');
    assertEqual(page.ids(), ['dentista spesa', 'studente']);
    assertEqual([page.el('open-count').textContent, page.el('done-count').textContent], ['2', '1']);
    assert(page.el('intro').hidden && page.el('tip').hidden && !page.el('clear').hidden);
    const [first, second, third] = page.hits();
    assertEqual(first.querySelector('.hit__title').textContent, 'Telefonare al dentista');
    assertEqual(Array.from(first.querySelectorAll('mark'), mark => mark.textContent), ['den']);
    assertEqual(first.querySelector('.hit__when').textContent, 'Senza data');
    assert(!first.querySelector('.hit__piece'), 'la parola è nel titolo: niente sotto');
    assertEqual(second.querySelector('.hit__piece').textContent, 'Dentifricio', 'il pezzo di nota');
    assertEqual(second.querySelector('.hit__piece use').getAttribute('href'), '#i-note');
    assertEqual(second.getAttribute('aria-label'), 'Spesa, senza data. Nella nota: Dentifricio');
    assertEqual(third.querySelector('.hit__when').textContent, 'Completata oggi');
    page.type('dent');
    assertEqual(page.ids(), ['dentista spesa', 'studente']);
    page.type('denti');
    assertEqual(page.ids(), ['dentista spesa', '-'], 'un gruppo senza risultati non c\'è');
  });

  searchTest('un passo ha la sua icona, e un\'ora passata è rossa', page => {
    page.ui.open();
    page.type('chiamare');
    const hit = page.hits()[0];
    assertEqual(hit.querySelector('.hit__piece use').getAttribute('href'), '#i-steps');
    assert(hit.querySelector('.hit__when').classList.contains('is-late'));
  }, { tasks: [task('festa', { title: 'Festa', date: '2020-01-02', time: '10:00', steps: [{ id: 'aaaaaaa1', title: 'Chiamare Sara', done: false }] })] });

  searchTest('i testi restano testo, anche se sembrano codice della pagina', page => {
    page.ui.open();
    page.type('img');
    const hit = page.hits()[0];
    assertEqual(hit.querySelector('.hit__title').textContent, '<img src=x> da provare');
    assert(!hit.querySelector('img'), 'nessun elemento nuovo');
    page.type('<b>');
    assertEqual(page.el('none').firstElementChild.textContent, 'Nessuna attività con «<b>»');
    assert(!page.el('none').querySelector('b'));
  }, { tasks: [task('codice', { title: '<img src=x> da provare' })] });

  searchTest('senza risultati lo dice, con un consiglio; «Cancella» svuota e riporta nel campo', page => {
    page.ui.open();
    page.type('zzz');
    assertEqual(page.ids(), ['-', '-']);
    assert(!page.el('none').hidden && page.el('intro').hidden);
    assertEqual(Array.from(page.el('none').children, p => p.textContent), ['Nessuna attività con «zzz»', S.TEXTS.noneOne]);
    page.type('den zzz');
    assertEqual(page.el('none').lastElementChild.textContent, S.TEXTS.noneMany);
    page.el('clear').focus();
    page.el('clear').click();
    assertEqual(page.input.value, '');
    assert(document.activeElement === page.input);
    assert(page.el('none').hidden && !page.el('intro').hidden && !page.el('tip').hidden && page.el('clear').hidden);
  });

  searchTest('20 risultati per gruppo, poi «Mostra altre»: altri 20, con il fuoco sul primo di loro', page => {
    page.ui.open();
    page.type('casa');
    assertEqual([page.hits().length, page.el('open-count').textContent], [20, '45'], 'il numero è quello di tutti');
    assert(!page.el('open-more').hidden && page.el('done-more').hidden);
    page.el('open-more').click();
    assertEqual(page.hits().length, 40);
    assert(document.activeElement === page.hits()[20], 'il primo dei nuovi, al posto del pulsante');
    page.el('open-more').click();
    assertEqual(page.hits().length, 45);
    assert(page.el('open-more').hidden, 'finiti');
    assertEqual(page.hits().map(hit => hit.dataset.hit), page.tasks.map(item => item.id), 'nell\'ordine');
    page.type('cas');
    assertEqual(page.hits().length, 20, 'una ricerca nuova riparte da 20');
  }, { tasks: Array.from({ length: 45 }, (_, index) => task('t' + index, { title: 'Casa ' + index })) });

  /** «Palestra» completata `count` volte, una al giorno fino a ieri, tra un'attività di oggi e una di molto tempo fa. */
  const gym = count => [task('spesa', { title: 'Spesa e palestra', done: true, completedAt: Date.now() })]
    .concat(Array.from({ length: count }, (_, index) => task('p' + index, { title: 'Palestra', done: true, completedAt: new Date().setHours(12, 0, 0, 0) - (index + 1) * 86400000 })))
    .concat(task('gita', { title: 'Gita con la palestra', done: true, completedAt: 5 }));

  searchTest('un\'attività completata più volte ha una riga sola: «45 volte» apre le altre, 20 alla volta, e le chiude', page => {
    page.ui.open();
    page.type('palestra');
    const times = () => page.body.querySelector('.hit-times');
    const shown = () => page.hits().map(hit => hit.dataset.hit).join(' ');
    const days = (from, to) => Array.from({ length: to - from }, (_, index) => 'p' + (from + index)).join(' ');
    assertEqual([shown(), page.el('done-count').textContent], ['spesa p0 gita', '3'], 'il numero è quello delle attività');
    assertEqual([times().textContent, times().getAttribute('aria-expanded'), times().getAttribute('aria-label')],
      ['45 volte', 'false', '45 volte, mostra le altre 44 di «Palestra»']);
    assertEqual(page.body.querySelectorAll('.hit-times').length, 1, 'chi è stata completata una volta sola non ce l\'ha');
    const first = page.hits()[1];
    assertEqual([first.getAttribute('aria-label'), Boolean(first.querySelector('.hit__go'))], ['Palestra, completata 45 volte, l\'ultima ieri', false]);

    times().focus();
    times().click();
    assertEqual([times().getAttribute('aria-expanded'), document.activeElement === times()], ['true', true], 'aperta, e il fuoco resta sul pulsante');
    assertEqual(shown(), 'spesa ' + days(0, 21) + ' gita', 'le altre sotto la sua riga, dalla più recente');
    const again = page.hits()[2];
    const when = S.when(page.tasks[2], new Date()).text;
    assertEqual([Boolean(again.querySelector('.hit__title')), again.querySelector('.hit__when').textContent, again.getAttribute('aria-label')],
      [false, when, 'Palestra, ' + when.replace('C', 'c')], 'il titolo è già nella riga sopra');
    const more = () => page.body.querySelector('.hit-more');
    more().click();
    assertEqual(document.activeElement.dataset.hit, 'p21', 'il fuoco sulla prima delle nuove');
    more().click();
    assertEqual([shown(), more()], ['spesa ' + days(0, 45) + ' gita', null], 'tutte, e il pulsante non serve più');

    // Una volta tolta da un'altra parte: la riga resta aperta. Una ricerca nuova la richiude.
    page.tasks = page.tasks.filter(item => item.id !== 'p3');
    page.ui.sync();
    assertEqual([times().textContent, shown()], ['44 volte', 'spesa ' + days(0, 3) + ' ' + days(4, 45) + ' gita']);
    times().click();
    assertEqual([times().getAttribute('aria-expanded'), shown()], ['false', 'spesa p0 gita']);
    times().click();
    page.type('palestr');
    assertEqual([times().getAttribute('aria-expanded'), shown()], ['false', 'spesa p0 gita']);
    page.tasks = page.tasks.filter(item => item.id === 'p0' || item.id === 'spesa');
    page.ui.sync();
    assert(!times() && page.hits().every(hit => hit.querySelector('.hit__go')), 'rimasta una volta sola: torna una riga come le altre');
  }, { tasks: gym(45) });

  searchTest('con le frecce si passa anche dalle altre volte di un\'attività, e un tocco porta alla sua card', page => {
    page.ui.open();
    page.type('palestra');
    page.body.querySelector('.hit-times').click();
    const stops = () => page.body.querySelectorAll('.hit, .hit-more');
    page.input.focus();
    for (let i = 0; i < stops().length; i++) page.key(document.activeElement, 'ArrowDown');
    assertEqual([document.activeElement.dataset.hit, stops().length], ['gita', 24], 'le tre righe, venti volte e «Mostra altre volte»');
    page.key(document.activeElement, 'ArrowUp');
    assert(document.activeElement.classList.contains('hit-more'));
    page.hits().find(hit => hit.dataset.hit === 'p7').click();
    assert(!page.sheet.open && page.calls.includes('showTask p7'));
  }, { tasks: gym(30) });

  searchTest('con le frecce si va dal campo ai risultati e da uno all\'altro, e si torna nel campo', page => {
    page.ui.open();
    page.type('den');
    const [first, second, third] = page.hits();
    assert(page.key(page.input, 'ArrowDown').defaultPrevented);
    assert(document.activeElement === first, 'il primo risultato');
    page.key(first, 'ArrowDown');
    page.key(second, 'ArrowDown');
    assert(document.activeElement === third, 'anche da un gruppo all\'altro');
    assert(!page.key(third, 'ArrowDown').defaultPrevented && document.activeElement === third, 'dopo l\'ultimo niente');
    page.key(third, 'ArrowUp');
    page.key(second, 'ArrowUp');
    page.key(first, 'ArrowUp');
    assert(document.activeElement === page.input, 'dal primo si torna nel campo');
    assert(!page.key(page.input, 'ArrowUp').defaultPrevented, 'nel campo Freccia su sposta il cursore, come sempre');
    ['shiftKey', 'ctrlKey', 'altKey', 'metaKey'].forEach(name => assert(!page.key(page.input, 'ArrowDown', { [name]: true }).defaultPrevented, name));
    assert(!page.key(page.input, 'ArrowDown', { isComposing: true }).defaultPrevented, 'mentre si compone un carattere le frecce sono sue');
    assert(document.activeElement === page.input);
  });

  searchTest('Invio nel campo va al primo risultato; senza risultati resta lì', page => {
    page.ui.open();
    page.type('den');
    page.enter();
    assert(document.activeElement === page.hits()[0]);
    page.input.focus();
    page.type('zzz');
    page.enter();
    assert(document.activeElement === page.input);
  });

  searchTest('sul telefono Invio chiude la tastiera anche senza risultati', page => {
    page.ui.open();
    page.type('zzz');
    page.enter();
    assert(document.activeElement !== page.input, 'il campo non ha più il fuoco');
    page.input.focus();
    page.type('den');
    page.enter();
    assert(document.activeElement === page.hits()[0]);
  }, { phone: true });

  searchTest('un tocco chiude il foglio e porta alla card; a foglio chiuso il fuoco va su di lei', page => {
    page.ui.open();
    page.type('den');
    page.calls.length = 0;
    page.hits()[1].querySelector('.hit__title').click();
    assert(!page.sheet.open, 'chiuso');
    assertEqual(page.calls, ['showTask spesa']);
    page.closed();
    assertEqual(page.calls.slice(0, 2), ['showTask spesa', 'focusCard spesa']);
    page.closed();
    assertEqual(page.calls.length, 2, 'una volta sola');
    // Chiuso senza scegliere: il fuoco torna dove il browser lo rimette, sulla lente
    page.ui.open();
    page.sheet.close();
    page.closed();
    assertEqual(page.calls.filter(call => call.startsWith('focusCard')).length, 1);
  });

  searchTest('riaperto, ha ancora la ricerca di prima, selezionata, con i risultati di adesso', page => {
    page.ui.open();
    page.type('den');
    page.sheet.close();
    page.closed();
    page.tasks = page.tasks.slice(1);
    page.ui.open();
    assertEqual([page.input.value, page.input.selectionStart, page.input.selectionEnd], ['den', 0, 3]);
    assertEqual(page.ids(), ['spesa', 'studente']);
  });

  searchTest('se i dati cambiano a foglio aperto i risultati si aggiornano, senza perdere il fuoco', page => {
    page.ui.open();
    page.type('den');
    const [first, second] = page.hits();
    second.focus();
    page.tasks = page.tasks.map(item => (item.id === 'spesa' ? { ...item, title: 'Spesa grande' } : item));
    page.ui.sync();
    assert(page.hits()[1] === second && document.activeElement === second, 'la stessa riga');
    assertEqual(second.querySelector('.hit__title').textContent, 'Spesa grande');
    assert(page.hits()[0] === first);
    // Cambiata su un altro dispositivo: la riga passa davanti, poi nell'altro gruppo, e il fuoco la segue
    const change = fields => {
      page.tasks = page.tasks.map(item => (item.id === 'spesa' ? { ...item, ...fields } : item));
      page.ui.sync();
    };
    change({ title: 'Spesa e dentifricio', date: '2020-01-02' });
    assertEqual(page.ids(), ['spesa dentista', 'studente']);
    assert(document.activeElement === second, 'davanti');
    change({ done: true, completedAt: Date.now() + 1000 });
    assertEqual(page.ids(), ['dentista', 'spesa studente']);
    assertEqual(document.activeElement.dataset.hit, 'spesa', 'tra le completate');
    // Eliminata: il fuoco va sul titolo del foglio, non si perde nella pagina
    page.tasks = page.tasks.filter(item => item.id !== 'spesa');
    page.ui.sync();
    assertEqual(page.ids(), ['dentista', 'studente']);
    assert(document.activeElement === page.el('sheet-title'), 'sul titolo');
    // A foglio chiuso non fa niente
    page.sheet.close();
    page.tasks = [];
    page.ui.sync();
    assertEqual(page.ids(), ['dentista', 'studente']);
  });

  /* ---------- Le voci della guida (P-017, passo 17.2) ---------- */

  const answers = page => (page.el('guide').hidden ? [] : Array.from(page.el('guide').querySelectorAll('.hit'), hit => hit.dataset.entry));

  searchTest('il nome di una funzione trova la sua voce, sotto le attività, e un tocco apre la guida lì', page => {
    page.ui.open();
    assertEqual(answers(page), []);
    page.type('tema');
    assertEqual([page.ids(), answers(page)[0]], [['tesi', '-'], 'tema'], 'prima quello che si è scritto, poi la guida');
    const hit = page.el('guide').querySelector('.hit');
    assertEqual(hit.textContent, 'Chiaro o scuro Aura segue il dispositivo, oppure scegli tu.', 'uno spazio stacca le parole per chi le ascolta');
    assertEqual(hit.getAttribute('aria-haspopup'), 'dialog');
    assert(page.el('none').hidden);
    hit.click();
    assertEqual(page.calls[page.calls.length - 1], 'guida tema');
    assert(page.sheet.open, 'la guida si apre sopra: chiudendola si torna ai risultati');
    page.type('dent');
    assertEqual(answers(page), [], 'una parola di tutti i giorni non c\'entra');
  }, { tasks: [task('tesi', { title: 'Scegliere il tema della tesi' })] });

  searchTest('se nessuna attività ha quella parola lo dice, e la guida risponde lì sotto', page => {
    page.ui.open();
    page.type('backup');
    const [title, hint] = page.el('none').children;
    assertEqual([page.el('none').hidden, title.textContent, hint.hidden], [false, 'Nessuna attività con «backup»', true]);
    assertEqual(answers(page)[0], 'backup');
    page.type('xyzzy');
    assertEqual([page.el('none').hidden, hint.hidden, answers(page)], [false, false, []], 'senza la guida, il consiglio di sempre');
  });

  searchTest('a una domanda risponde la guida, senza dire che non ci sono attività; e non più di tre voci', page => {
    page.ui.open();
    page.type('come rimando un\'attività?');
    assertEqual([page.el('none').hidden, answers(page)[0]], [true, 'rimandare']);
    ['come cambio il tema?', 'come mando la lista?', 'colori', 'lista'].forEach(text => {
      page.type(text);
      assert(answers(page).length >= 1 && answers(page).length <= 3, text + ': ' + answers(page));
    });
    page.type('come arrivo in stazione?');
    assertEqual([page.el('none').hidden, answers(page)], [false, []], 'quella non è sull\'app');
  });

  searchTest('a «che cosa sai fare?» una riga apre la guida dall\'inizio', page => {
    page.ui.open();
    page.type('che cosa sai fare?');
    assertEqual(answers(page), ['']);
    const hit = page.el('guide').querySelector('.hit');
    assertEqual(hit.querySelector('.hit__title').textContent, S.TEXTS.guide.title);
    hit.click();
    assertEqual(page.calls[page.calls.length - 1], 'guida ');
  });

  searchTest('con le frecce e con Invio si arriva anche alle voci della guida', page => {
    page.ui.open();
    page.type('backup');
    page.input.focus();
    page.key(page.input, 'ArrowDown');
    const [hit] = page.hits();
    assert(document.activeElement === hit && hit.dataset.entry === 'backup');
    page.key(hit, 'ArrowUp');
    assert(document.activeElement === page.input);
    page.enter();
    assert(document.activeElement === hit, 'Invio va al primo risultato, qui la guida');
  });

  searchTest('il lettore dello schermo sente anche quante voci della guida ci sono', async page => {
    page.ui.open();
    page.type('backup');
    await wait(760);
    assertEqual(page.el('status').textContent, S.countText(0, 0, 0, answers(page).length));
    assert(/nella guida$/.test(page.el('status').textContent));
  });

  searchTest('quelle eliminate di recente stanno in fondo, e un tocco apre il loro foglio', page => {
    const { bin: B, tasks: T } = window.Aura;
    const { tasks: left, removed, index } = T.removeTask(page.tasks, 'spesa');
    page.deleted = B.add([], [{ task: removed, index }], Date.now() - 24 * 60 * 60 * 1000);
    page.tasks = left;
    page.ui.open();
    page.type('spesa');
    assertEqual([page.el('bin').hidden, page.el('bin-count').textContent, page.el('none').hidden], [false, '1', true], 'non è «Nessuna attività»');
    const row = page.el('bin-list').querySelector('.hit');
    assertEqual([row.querySelector('.hit__title').textContent, row.querySelector('.hit__when').textContent, row.getAttribute('aria-label')], ['Spesa', 'Eliminata ieri', 'Spesa, eliminata ieri']);
    row.click();
    assertEqual(page.calls.slice(-1), ['eliminate ' + page.deleted[0].id + ' spesa']);
    page.type('dentif');
    assertEqual(page.el('bin-list').querySelector('.hit__piece').textContent, 'Dentifricio', 'anche nella nota');
    page.type('badge');
    assertEqual([page.el('bin').hidden, page.el('done').hidden], [true, false]);
  });

  searchTest('il lettore dello schermo sente quanti risultati ci sono quando si smette di scrivere', async page => {
    page.ui.open();
    page.type('d');
    page.type('de');
    page.type('den');
    assertEqual(page.el('status').textContent, '', 'non a ogni lettera');
    await wait(800);
    assertEqual(page.el('status').textContent, '2 da fare, 1 completata');
    page.type('dent');
    assertEqual(page.el('status').textContent, '', 'svuotato: lo stesso numero si risente');
    page.sheet.close();
    page.closed();
    await wait(800);
    assertEqual(page.el('status').textContent, '', 'a foglio chiuso non dice più niente');
  });

  test('Cerca nella pagina: l\'ultimo risultato si scorre fin sopra la tastiera del telefono', () => {
    const viewport = Object.assign(new EventTarget(), { offsetTop: 0, height: 200 });
    const page = start({ viewport });
    try {
      const covered = () => page.sheet.style.getPropertyValue('--covered');
      page.ui.open();
      assertEqual(covered(), '120px', 'il foglio finisce a 320 px, la parte che si vede a 200');
      viewport.height = 150;
      viewport.dispatchEvent(new Event('resize'));
      assertEqual(covered(), '170px');
      viewport.offsetTop = 50;
      viewport.dispatchEvent(new Event('scroll'));
      assertEqual(covered(), '120px', 'la pagina è scesa di 50 px');
      viewport.height = 700;
      viewport.dispatchEvent(new Event('resize'));
      assertEqual(covered(), '0px', 'tastiera chiusa');
    } finally {
      page.done();
    }
  });
})();
