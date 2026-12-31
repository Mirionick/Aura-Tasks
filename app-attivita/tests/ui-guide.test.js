/*
 * Test del foglio «Che cosa sa fare Aura» (js/ui-guide.js, P-017; specifica in docs/guida.md): gli argomenti che si aprono,
 * la ricerca, «Prova», «Mostrami» (il foglio sopra, il punto della pagina, l'avviso che riporta alla guida), il bordo che segna
 * le cose, le domande arrivate da fuori (da Aura, da Siri, da «Cerca») e le novità. Con un foglio finto che ha gli stessi id di
 * quello vero. Dove porta ogni «Mostrami» nell'app vera lo sa app.js: i nomi li controlla la CI, il resto le prove nel browser.
 */
(function () {
  'use strict';

  const { test, assert, assertEqual } = window.AuraTest;
  const { guideUI: UI, guide: G } = window.Aura;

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

  /** Un modello come quelli di index.html: un <template> con dentro l'elemento da copiare. */
  function template(id, child) {
    const el = node('template', { id });
    el.content.appendChild(child);
    return el;
  }

  const topicTemplate = () => template('guide-topic-template', node('section', { cls: 'fold' }, [
    node('h3', {}, [node('button', { cls: 'fold__button', attrs: { type: 'button', 'aria-expanded': 'false' } }, [
      node('svg', {}, [node('use')]), node('span', { cls: 'fold__name' }), document.createTextNode(' '), node('span', { cls: 'fold__value' })
    ])]),
    node('ul', { cls: 'fold__body', attrs: { hidden: '' } })
  ]));

  const entryTemplate = () => template('guide-entry-template', node('li', { cls: 'guide-entry' }, [
    node('p', { cls: 'guide-entry__topic' }),
    node('h4', { cls: 'guide-entry__title' }),
    node('p', { cls: 'guide-entry__text' }),
    // Lo spazio, come in index.html, stacca le parole per chi le ascolta
    node('button', { cls: 'guide-entry__say', attrs: { type: 'button' } }, [
      node('span', { cls: 'guide-entry__words' }), document.createTextNode(' '), node('span', { text: 'Prova' })
    ]),
    node('p', { cls: 'guide-entry__when' }),
    node('button', { cls: 'guide-entry__show', text: 'Mostrami', attrs: { type: 'button' } }, [node('span', { cls: 'sr-only' })])
  ]));

  const EVERYTHING = { server: true, voice: true, wide: true, browser: true };

  /**
   * La guida come in index.html, sopra le Impostazioni, e una pagina con un punto da mostrare. `page.places` dice dove porta
   * ogni `go` (senza, non c'è niente da mostrare), `page.calls` le chiamate, `page.toasts` gli avvisi, `page.news` fin dove si
   * è arrivati con le novità: se non si dice, sono già tutte vecchie.
   */
  function start({ here = EVERYTHING, phone = false, news = { from: 999, told: 999, seen: 999 } } = {}) {
    const input = node('input', { id: 'guide-input', attrs: { type: 'text' } });
    const body = node('div', { id: 'guide-body', attrs: { style: 'height:240px;overflow:auto' } }, [
      node('p', { id: 'guide-status' }),
      node('div', { id: 'guide-asked', attrs: { hidden: '' } }, [
        node('span', { id: 'guide-asked-text' }), node('button', { id: 'guide-asked-add', attrs: { type: 'button' } })
      ]),
      node('div', { id: 'guide-none', attrs: { hidden: '' } }, [node('p', { id: 'guide-none-title' })]),
      node('section', { id: 'guide-results', attrs: { hidden: '' } }, [node('ul', { id: 'guide-found' })]),
      node('div', { id: 'guide-topics' })
    ]);
    const sheet = node('dialog', { id: 'guide-sheet', cls: 'sheet' }, [
      node('h2', { id: 'guide-sheet-title', attrs: { tabindex: '-1' } }),
      node('form', { id: 'guide-form' }, [input, node('button', { id: 'guide-clear', attrs: { type: 'button', hidden: '' } })]),
      body
    ]);
    const under = node('dialog', { cls: 'sheet' }, [node('button', { text: 'Una riga delle Impostazioni' })]);
    const spot = node('div', { id: 'posto', text: 'Il punto da mostrare' });
    const templates = [topicTemplate(), entryTemplate()];
    document.body.append(spot, under, sheet, ...templates);
    const page = { sheet, under, spot, input, body, calls: [], toasts: [], places: {}, news };
    const close = dialog => {
      if (!dialog.open) return;
      dialog.close();
      dialog.dispatchEvent(new Event('close')); // con il tempo virtuale della CI quello vero non arriva (CLAUDE-GUIDE, «Test»)
    };
    page.ui = UI.init({
      here: () => here,
      place: go => (page.places[go] ? page.places[go]() : null),
      attempt: say => page.calls.push('prova ' + say),
      getNews: () => page.news,
      sawNews: () => {
        page.calls.push('viste');
        page.news = { ...page.news, seen: 999 };
      },
      hasScreenKeyboard: () => phone,
      showToast: (text, options) => page.toasts.push({ text, ...options }),
      openSheet: dialog => { if (!dialog.open) dialog.show(); },
      closeSheet: dialog => { page.calls.push('chiudi ' + dialog.id); close(dialog); },
      closeAllSheets: () => { page.calls.push('chiudi tutto'); [sheet, under].forEach(close); },
      setupSheet: () => {},
      setAutofocus: (dialog, target) => { page.autofocus = target; }
    });
    page.topics = () => Array.from(document.querySelectorAll('#guide-topics .fold'));
    page.fold = index => page.topics()[index].querySelector('.fold__button');
    page.isOpen = index => page.fold(index).getAttribute('aria-expanded') === 'true';
    page.entry = title => Array.from(body.querySelectorAll('.guide-entry'))
      .filter(el => !el.closest('[hidden]') || !document.getElementById('guide-topics').contains(el))
      .concat(Array.from(document.querySelectorAll('#guide-topics .guide-entry')))
      .find(el => el.querySelector('.guide-entry__title').textContent === title);
    page.part = (title, name) => page.entry(title).querySelector('.guide-entry__' + name);
    page.found = () => Array.from(document.querySelectorAll('#guide-found .guide-entry__title'), el => el.textContent);
    page.type = text => {
      input.value = text;
      input.dispatchEvent(new Event('input', { bubbles: true }));
    };
    page.el = id => document.getElementById('guide-' + id);
    page.done = () => [sheet, under, spot, ...templates].forEach(el => {
      if (el.open) el.close();
      el.remove();
    });
    return page;
  }

  function guideTest(name, body, options) {
    test('Foglio della guida: ' + name, async () => {
      const page = start(options);
      try {
        await body(page);
      } finally {
        page.done();
      }
    });
  }

  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
  const REMIND = 'Rimandarla a domani';
  const PLACE = page => () => ({ enter: () => page.calls.push('vai'), target: () => page.spot });

  /* ---------- Gli argomenti ---------- */

  guideTest('si apre con gli otto argomenti chiusi, che dicono che cosa c\'è dentro', page => {
    page.ui.open();
    assert(page.sheet.open);
    assertEqual(page.autofocus.id, 'guide-sheet-title', 'il lettore dello schermo parte dal titolo');
    assertEqual(page.topics().map(el => el.querySelector('.fold__name').textContent), G.TOPICS.map(topic => topic.title));
    assertEqual(page.fold(0).querySelector('.fold__value').textContent, G.TOPICS[0].hint);
    assertEqual(page.topics()[0].querySelector('use').getAttribute('href'), '#i-plus');
    assert(page.topics().every((el, index) => !page.isOpen(index) && el.querySelector('.fold__body').hidden));
    assertEqual(page.fold(0).getAttribute('aria-controls'), page.topics()[0].querySelector('.fold__body').id);
    assert(page.el('results').hidden && page.el('none').hidden && page.el('clear').hidden);
    assertEqual(page.el('status').textContent, '', 'aprendolo non si sente nessun conto');
  });

  guideTest('un tocco apre un argomento, e ogni voce ha il suo titolo e la sua frase', page => {
    page.ui.open();
    page.fold(1).click();
    assert(page.isOpen(1) && !page.topics()[1].querySelector('.fold__body').hidden);
    const titles = Array.from(page.topics()[1].querySelectorAll('.guide-entry__title'), el => el.textContent);
    assertEqual(titles, G.TOPICS[1].entries.map(entry => entry.title));
    assert(page.part(REMIND, 'topic').hidden, 'sotto il suo argomento il nome dell\'argomento non serve');
    assert(page.part(REMIND, 'say').hidden, 'senza un esempio, niente «Prova»');
    page.fold(1).click();
    assert(!page.isOpen(1), 'e un altro lo chiude');
  });

  guideTest('senza il server non c\'è quello che non si può usare', page => {
    page.ui.open();
    assert(!page.topics().some(el => el.querySelector('.fold__name').textContent === 'Parlare con Aura'));
  }, { here: {} });

  guideTest('«Prova» apre l\'esempio scritto lì, e la guida resta aperta sotto', page => {
    page.ui.open();
    const say = page.part('Scriverla come la diresti', 'say');
    assertEqual(say.textContent, '«dentista domani alle 15, avvisami un\'ora prima» Prova');
    say.click();
    assertEqual(page.calls, ['prova dentista domani alle 15, avvisami un\'ora prima']);
    assert(page.sheet.open && page.ui.host() === page.sheet);
  });

  /* ---------- «Mostrami» ---------- */

  guideTest('«Mostrami» c\'è solo se adesso c\'è qualcosa da mostrare; se no la voce dice quando compare', page => {
    page.ui.open();
    const when = G.TOPICS[1].entries.find(entry => entry.title === REMIND).when;
    const seen = () => [page.part(REMIND, 'show').hidden, page.part(REMIND, 'when').hidden];
    assertEqual(seen(), [true, false]);
    assertEqual(page.part(REMIND, 'when').textContent, when);
    page.places.later = PLACE(page);
    page.ui.refresh();
    assertEqual(seen(), [false, true]);
    assertEqual(page.part(REMIND, 'show').textContent, 'Mostrami: ' + REMIND, 'tra tanti uguali, il nome dice quale');
    assert(page.part('Tornare indietro', 'show').hidden && page.part('Tornare indietro', 'when').hidden, 'chi non ha un posto resta solo testo');
  });

  guideTest('la cosa in un foglio: si apre sopra la guida, con il punto segnato', page => {
    page.places.note = () => ({ open: () => page.calls.push('apri il foglio'), target: () => page.spot });
    page.places.privacy = () => ({ open: () => page.calls.push('apri la privacy') });
    page.ui.open();
    page.part('Tenerci accanto una nota', 'show').click();
    assertEqual(page.calls, ['apri il foglio']);
    assert(page.sheet.open && page.spot.classList.contains('is-shown'));
    page.part('Sapere dove sono i tuoi dati', 'show').click();
    assertEqual([page.calls.length, page.toasts.length], [2, 0], 'nessun avviso: chiudendo il foglio si è di nuovo nella guida');
  });

  guideTest('la cosa nella pagina: i fogli si chiudono, il punto è segnato e ha il fuoco, e l\'avviso riporta alla guida com\'era', async page => {
    let shown = 0;
    page.places.later = () => ({ ...PLACE(page)(), show: () => { shown += 1; } });
    page.under.show();
    page.ui.open();
    page.fold(1).click();
    page.body.scrollTop = 60;
    const button = page.part(REMIND, 'show');
    button.click();
    await wait(60);
    assertEqual(page.calls, ['vai', 'chiudi tutto']);
    assert(!page.sheet.open && !page.under.open && page.ui.host() === null);
    assert(page.spot.classList.contains('is-shown') && document.activeElement === page.spot);
    assertEqual(shown, 1, 'il gesto');
    const [toast] = page.toasts;
    assertEqual([toast.text, toast.action], ['Un po\' verso sinistra', 'Torna alla guida']);
    toast.onAction();
    assert(page.sheet.open && page.isOpen(1), 'l\'argomento è ancora aperto');
    assert(page.autofocus === button && page.body.scrollTop === 60, 'e si riparte dal pulsante toccato');
  });

  guideTest('una riga delle Impostazioni: si chiude solo la guida, e l\'avviso sta su quel foglio', async page => {
    page.places.theme = () => ({ ...PLACE(page)(), host: page.under });
    page.under.show();
    page.ui.open();
    page.part('Chiaro o scuro', 'show').click();
    await wait(60);
    assertEqual(page.calls, ['vai', 'chiudi guide-sheet']);
    assert(!page.sheet.open && page.under.open);
    assertEqual([page.toasts[0].text, page.toasts[0].host === page.under], ['È qui', true]);
  });

  guideTest('se arrivati là non c\'è più niente, l\'avviso dice quando compare', async page => {
    page.places.later = () => ({ enter: () => { page.spot.hidden = true; }, target: () => page.spot });
    page.ui.open();
    page.part(REMIND, 'show').click();
    await wait(60);
    assertEqual([page.toasts[0].text, page.toasts[0].action], ['Serve almeno un\'attività in Focus.', 'Torna alla guida']);
    assert(!page.spot.classList.contains('is-shown'));
  });

  guideTest('se sparisce mentre la guida è aperta, il tocco non porta da nessuna parte', page => {
    page.places.later = PLACE(page);
    page.ui.open();
    page.places = {};
    page.part(REMIND, 'show').click();
    assertEqual([page.calls, page.toasts], [[], []]);
    assert(page.sheet.open && page.part(REMIND, 'show').hidden && !page.part(REMIND, 'when').hidden);
    assertEqual(document.activeElement.id, 'guide-sheet-title', 'il fuoco non resta su un pulsante che non c\'è più');
  });

  /* ---------- La ricerca ---------- */

  guideTest('scrivendo, le voci trovate prendono il posto degli argomenti, ognuna con il suo', page => {
    page.places.later = PLACE(page);
    page.ui.open();
    page.type('come faccio a rimandare un\'attività?');
    assertEqual(page.found()[0], REMIND);
    assert(!page.el('results').hidden && page.el('topics').hidden && page.el('none').hidden && !page.el('clear').hidden);
    const topic = page.el('found').querySelector('.guide-entry__topic');
    assertEqual([topic.hidden, topic.textContent], [false, 'Fare e rimandare']);
    assert(!page.el('found').querySelector('.guide-entry__show').hidden, '«Mostrami» c\'è anche qui');
    page.el('clear').click();
    assertEqual([page.input.value, page.found().length], ['', 0]);
    assert(page.el('results').hidden && !page.el('topics').hidden && page.el('clear').hidden);
    assert(document.activeElement === page.input, 'pronto per riscrivere');
  });

  guideTest('se non trova niente lo dice, e gli argomenti restano lì', page => {
    page.ui.open();
    page.type('xy');
    assert(page.el('none').hidden, 'con due lettere si sta ancora scrivendo');
    page.type('xyzzy');
    assert(!page.el('none').hidden && !page.el('topics').hidden && page.el('results').hidden);
    assertEqual(page.el('none-title').textContent, 'Niente con «xyzzy»');
    page.type('siri');
    assert(page.el('none').hidden && !page.el('results').hidden);
  });

  guideTest('riaprendola riparte dall\'inizio: niente nel campo e argomenti chiusi', page => {
    page.ui.open();
    page.fold(2).click();
    page.type('siri');
    page.sheet.close();
    page.ui.open();
    assertEqual([page.input.value, page.found().length, page.isOpen(2)], ['', 0, false]);
    assertEqual(page.topics().length, 8);
  });

  guideTest('Invio va sulla prima voce trovata; con la tastiera del telefono la chiude', page => {
    page.places.later = PLACE(page);
    page.ui.open();
    page.input.focus();
    page.type('rimandare');
    page.el('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    assert(document.activeElement === page.el('found').querySelector('.guide-entry__show'));
  });

  guideTest('sul telefono «cerca» chiude la tastiera, che ne copriva metà', page => {
    page.ui.open();
    page.input.focus();
    page.type('rimandare');
    page.el('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    assert(document.activeElement !== page.input);
  }, { phone: true });

  guideTest('il lettore dello schermo sente quante voci ci sono, quando si smette di scrivere', async page => {
    page.ui.open();
    page.type('siri');
    const count = page.found().length;
    assertEqual(page.el('status').textContent, '');
    await wait(760);
    assertEqual(page.el('status').textContent, G.countText(count));
    page.type('xyzzy');
    await wait(760);
    assertEqual(page.el('status').textContent, 'Nessuna voce');
  });

  /* ---------- Le domande arrivate da fuori (passo 17.2) ---------- */

  const entryOf = title => [].concat(...G.TOPICS.map(topic => topic.entries)).find(entry => entry.title === title);

  guideTest('con una domanda si apre già con le risposte, prima quella giusta', page => {
    page.places.later = PLACE(page);
    page.ui.open({ query: 'come faccio a rimandare un\'attività?' });
    assertEqual([page.input.value, page.found()[0]], ['come faccio a rimandare un\'attività?', REMIND]);
    assert(page.el('topics').hidden && !page.el('clear').hidden && page.el('asked').hidden);
    assertEqual(page.autofocus.id, 'guide-sheet-title', 'la tastiera del telefono non copre la risposta');
    page.sheet.close();
    page.ui.open({ query: 'che cosa sai fare?' });
    assert(page.el('results').hidden && page.el('none').hidden && !page.el('topics').hidden, 'a chi chiede di tutto, tutti gli argomenti');
  });

  guideTest('su una voce si apre lì: il suo argomento aperto, e lei segnata', page => {
    page.ui.open({ entry: 'rimandare' });
    assert(page.isOpen(1) && !page.isOpen(0) && page.input.value === '');
    assert(page.entry(REMIND).classList.contains('is-shown') && document.activeElement === page.entry(REMIND));
    page.sheet.close();
    page.ui.open({ entry: 'non-esiste' });
    assert(page.topics().every((el, index) => !page.isOpen(index)), 'una voce che qui non c\'è: la guida dall\'inizio');
  });

  guideTest('una domanda di Siri dice da dove viene, e si può mettere tra le attività; se si scrive altro, non più', page => {
    const asked = { label: 'Da Siri', add: () => page.calls.push('aggiungi') };
    page.ui.open({ query: 'come annullo?', asked });
    assertEqual([page.el('asked').hidden, page.el('asked-text').textContent], [false, 'Da Siri']);
    page.el('asked-add').click();
    assertEqual(page.calls, ['aggiungi']);
    assert(page.sheet.open, 'la guida resta sotto');
    page.type('siri');
    assert(page.el('asked').hidden, 'non è più quella domanda');
    page.ui.open({ query: 'come annullo?', asked });
    page.el('clear').click();
    assert(page.el('asked').hidden && page.input.value === '');
    page.ui.open({ query: '', asked });
    assert(!page.el('asked').hidden && !page.el('topics').hidden, '«che cosa sai fare?»: tutti gli argomenti, e la stessa riga');
    page.ui.open();
    assert(page.el('asked').hidden, 'aperta dalle Impostazioni non c\'è');
  });

  guideTest('che cosa risponde ad Aura, a Siri e a «Cerca»: solo le voci di questo dispositivo', page => {
    assertEqual(page.ui.read('come rimando un\'attività?').hits[0].entry.id, 'rimandare');
    assertEqual([page.ui.read('come uso siri?'), page.ui.read('rimanda il dentista'), page.ui.read('tema')], [null, null, null]);
    assertEqual([page.ui.sure('tema').hits[0].entry.id, page.ui.sure('siri')], ['tema', null]);
    assertEqual(page.ui.canShow(entryOf(REMIND)), false);
    page.places.later = PLACE(page);
    assertEqual([page.ui.canShow(entryOf(REMIND)), page.ui.canShow(entryOf('Tornare indietro'))], [true, false]);
  }, { here: {} });

  guideTest('«Mostrami» da un altro foglio lo chiude e porta lì; l\'avviso apre la guida su quella voce', async page => {
    page.places.later = PLACE(page);
    page.under.show();
    assertEqual(page.ui.show(entryOf(REMIND), page.under), true);
    await wait(60);
    assertEqual([page.calls, page.under.open], [['vai', 'chiudi tutto'], false]);
    assert(page.spot.classList.contains('is-shown') && document.activeElement === page.spot);
    const [toast] = page.toasts;
    assertEqual([toast.text, toast.action, toast.kind], ['Un po\' verso sinistra', 'Apri la guida', 'guide']);
    toast.onAction();
    assert(page.sheet.open && page.isOpen(1) && page.entry(REMIND).classList.contains('is-shown'));
  });

  guideTest('«Mostrami» da un altro foglio, se la cosa sta in un foglio: si chiude quello e si apre lei', page => {
    page.places.note = () => ({ open: () => page.calls.push('apri il foglio'), target: () => page.spot });
    page.under.id = 'suggest-sheet';
    page.under.show();
    assertEqual(page.ui.show(entryOf('Tenerci accanto una nota'), page.under), true);
    assertEqual([page.calls, page.under.open, page.toasts.length], [['chiudi suggest-sheet', 'apri il foglio'], false, 0]);
    assert(page.spot.classList.contains('is-shown'));
  });

  guideTest('«Mostrami» da un altro foglio, se intanto la cosa non c\'è più: non si chiude niente', page => {
    page.under.show();
    assertEqual(page.ui.show(entryOf(REMIND), page.under), false);
    assertEqual([page.calls, page.toasts, page.under.open], [[], [], true]);
  });

  /* ---------- Le novità (passo 17.3) ---------- */

  // Delle otto che la guida fa ritrovare la più vecchia si è già vista: le altre sono nuove
  const OLDEST = window.Aura.news.NEWS[7][0];
  const NEWS = { news: { from: OLDEST - 1, told: OLDEST - 1, seen: OLDEST } };
  const inNews = page => Array.from(page.topics()[0].querySelectorAll('.guide-entry'),
    el => ['topic', 'title'].map(part => el.querySelector('.guide-entry__' + part).textContent.replace(/\u00a0/g, ' ')));
  const value = page => {
    const el = page.fold(0).querySelector('.fold__value');
    return [el.textContent, el.classList.contains('is-set')];
  };

  guideTest('«Novità» sta in cima, chiusa, e dice quante sono da vedere; aperta, sono viste', page => {
    page.ui.open();
    assertEqual(page.topics().length, 9);
    assertEqual([page.fold(0).querySelector('.fold__name').textContent, page.isOpen(0)], ['Novità', false]);
    const news = page.ui.news();
    assertEqual(value(page), [news.length - 1 + ' da vedere', true]);
    const lines = inNews(page);
    assertEqual(lines, news.map(({ topic, entry }, i) => [(i < news.length - 1 ? 'Nuova · ' : '') + topic.title, entry.title]));
    assertEqual(page.calls, []);
    page.fold(0).click();
    assertEqual([page.isOpen(0), page.calls, value(page)], [true, ['viste'], ['Le ultime cose arrivate', false]]);
    assertEqual(inNews(page), lines, 'finché si guarda, il segno resta');
    page.fold(0).click();
    assertEqual(page.calls, ['viste'], 'chiuderla non conta');
    page.sheet.close();
    page.ui.open();
    assertEqual([value(page), inNews(page)[0][0].startsWith('Nuova')], [['Le ultime cose arrivate', false], false], 'poi si ritrovano, senza segno');
  }, NEWS);

  guideTest('dall\'avviso si apre su «Novità», con il fuoco lì', page => {
    page.ui.open({ news: true });
    assert(page.sheet.open && page.isOpen(0) && !page.isOpen(1));
    assert(page.autofocus === page.fold(0), 'il lettore dello schermo sente «Novità»');
    assertEqual(page.calls, ['viste']);
  }, NEWS);

  guideTest('dalla guida già aperta, «Avere l\'ultima versione» porta a «Novità»', page => {
    page.places.news = () => ({ open: () => page.ui.open({ news: true }) });
    page.ui.open({ query: 'come aggiorno l\'app?' });
    page.el('found').querySelector('.guide-entry__show').click();
    assert(page.sheet.open && page.isOpen(0) && !page.el('topics').hidden && page.input.value === '');
    assert(document.activeElement === page.fold(0));
  }, NEWS);

  guideTest('una voce si apre nel suo argomento, anche se è tra le novità', page => {
    page.ui.open({ entry: 'solite' });
    const at = G.TOPICS.findIndex(topic => topic.id === 'liste') + 1;
    assert(!page.isOpen(0) && page.isOpen(at));
    assertEqual(Array.from(page.topics()[at].querySelectorAll('.is-shown .guide-entry__title'), el => el.textContent), ['Ricomprare le solite cose']);
    assertEqual(page.calls, [], 'e le novità sono ancora da vedere');
  }, NEWS);

  guideTest('senza novità la guida comincia dagli argomenti, e l\'avviso non ha niente da dire', page => {
    page.ui.open({ news: true });
    assertEqual([page.topics().length, page.autofocus.id, page.calls, page.ui.news(), page.ui.untold()], [8, 'guide-sheet-title', [], [], []]);
  });

  guideTest('l\'avviso deve dire solo quelle mai dette', page => {
    assert(page.ui.untold().length > 0 && page.ui.untold().every(({ fresh }) => fresh));
    page.news = { ...page.news, told: 999 };
    assertEqual([page.ui.untold(), page.ui.news().length > 0], [[], true]);
  }, NEWS);

  /* ---------- Il bordo ---------- */

  test('Guida, il bordo: resta per un momento, uno alla volta, e una sezione tiene il fuoco solo finché ce l\'ha', async () => {
    const first = node('section', { text: 'Uno' });
    const second = node('button', { text: 'Due', attrs: { type: 'button' } });
    document.body.append(first, second);
    try {
      UI.mark(first);
      assert(first.classList.contains('is-shown') && document.activeElement === first);
      assertEqual(first.getAttribute('tabindex'), '-1');
      UI.mark(second);
      assert(!first.classList.contains('is-shown') && second.classList.contains('is-shown'), 'uno alla volta');
      assert(document.activeElement === second && !second.hasAttribute('tabindex'), 'un pulsante il fuoco lo prende già');
      first.dispatchEvent(new Event('blur')); // nella CI la finestra può non avere il fuoco, e il browser non lo manda
      assert(!first.hasAttribute('tabindex'));
      await wait(UI.MARK_MS + 700);
      assert(!second.classList.contains('is-shown'), 'poi se ne va');
    } finally {
      first.remove();
      second.remove();
    }
  });
})();
