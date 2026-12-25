/*
 * Test delle liste nella pagina (js/ui-lists.js, P-013 passo 13.1; specifica in docs/liste.md): la riga «Lista» del foglio
 * di un'attività, la card, «Le tue liste» e il foglio di una lista. Con elementi finti che hanno gli stessi id di quelli veri.
 */
(function () {
  'use strict';

  const { test, assert, assertEqual } = window.AuraTest;
  const { listsUI: UI, lists: L, foldsUI: F } = window.Aura;

  const CASA = { id: 'casa', name: 'Casa', color: 'orange', createdAt: 1 };
  const LAVORO = { id: 'lavoro', name: 'Lavoro', color: 'blue', createdAt: 2 };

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

  const button = (id, text) => node('button', { id, text, attrs: { type: 'button' } });
  const hidden = { hidden: '' };

  function template() {
    const row = node('li', {}, [node('button', { cls: 'setting', attrs: { type: 'button' } }, [
      node('span', { cls: 'list-dot' }), node('span', { cls: 'setting__name' }), node('span', { cls: 'setting__state' })
    ])]);
    const holder = node('template', { id: 'list-row-template' });
    holder.content.appendChild(row);
    return holder;
  }

  /** La riga (aperta), i due fogli e un ctx finto: lo stato in `page.state`, gli avvisi in `page.toasts`, i salvataggi in `page.saves`. */
  function start({ lists = [], tasks = [] } = {}) {
    const fold = node('div', { id: 'list-fold' }, [
      node('button', { cls: 'fold__button', attrs: { type: 'button', 'aria-expanded': 'false' } }, [node('span', { id: 'list-value', cls: 'fold__value' })]),
      node('div', { cls: 'fold__body' }, [node('div', { id: 'list-chips' }, [button('list-new', 'Nuova lista')]), node('p', { id: 'list-full', attrs: hidden })])
    ]);
    const sheet = node('dialog', { id: 'list-sheet' }, [node('form', { id: 'list-form' }, [
      node('h2', { id: 'list-sheet-title', attrs: { tabindex: '-1' } }),
      node('input', { id: 'list-name', attrs: { type: 'text', name: 'name' } }), node('div', { id: 'list-names' }), node('p', { id: 'err-list-name' }),
      node('div', { id: 'list-colors' }), node('p', { id: 'list-kept', attrs: hidden }), button('list-delete', 'Elimina lista'),
      node('button', { id: 'list-submit', attrs: { type: 'submit' } }, [node('span', { id: 'list-submit-icon' }), node('span', { id: 'list-submit-text' })])
    ])]);
    const all = node('dialog', { id: 'lists-sheet' }, [
      node('h2', { id: 'lists-sheet-title', attrs: { tabindex: '-1' } }), node('p', { id: 'lists-empty' }), node('ul', { id: 'lists-rows' }), node('p', { id: 'lists-drag', attrs: hidden }),
      node('p', { id: 'lists-say', attrs: hidden }),
      button('lists-add', 'Nuova lista'), node('p', { id: 'lists-full', attrs: hidden })
    ]);
    const box = node('div', {}, [fold, all, sheet, template()]);
    document.body.appendChild(box);
    const page = { state: { lists, tasks }, toasts: [], saves: 0, made: [], box, el: id => document.getElementById(id) };
    const row = F.createFold(fold);
    row.open(); // chiusa, le scelte non prendono il fuoco
    page.ui = UI.init({
      getState: () => page.state,
      commitState: change => {
        page.state = { ...page.state, ...change };
        page.saves++;
        page.ui.render();
        return true;
      },
      showToast: (message, options = {}) => page.toasts.push({ message, ...options }),
      openSheet: dialog => { if (!dialog.open) dialog.show(); },
      // «close» il browser lo manda con un fotogramma, che nella pagina dei test può non arrivare: qui subito
      closeSheet: dialog => {
        dialog.close();
        dialog.dispatchEvent(new Event('close'));
      },
      setupSheet: () => {},
      setAutofocus: () => {},
      showPart: () => {},
      fold: row,
      onMade: id => page.made.push(id)
    });
    page.chips = () => Array.from(page.el('list-chips').children, chip => chip.textContent + (chip.getAttribute('aria-pressed') === 'true' ? '*' : ''));
    page.pick = text => Array.from(page.el('list-chips').children).find(chip => chip.textContent === text).click();
    page.rows = () => Array.from(page.el('lists-rows').children, row => row.querySelector('.setting__name').textContent + ': ' + row.querySelector('.setting__state').textContent);
    page.color = () => (Array.from(page.el('list-colors').querySelectorAll('input')).find(input => input.checked) || {}).value;
    page.write = text => {
      page.el('list-name').value = text;
      page.el('list-name').dispatchEvent(new Event('input'));
    };
    page.submit = () => page.el('list-form').dispatchEvent(new Event('submit', { cancelable: true }));
    page.end = () => box.remove();
    return page;
  }

  /** Un test con la pagina finta, che alla fine sparisce anche se qualcosa non va. */
  function pageTest(name, options, run) {
    test(name, () => {
      const page = start(options);
      try {
        run(page);
      } finally {
        page.end();
      }
    });
  }

  const task = (id, list) => ({ id, title: id, done: false, ...(list === undefined ? {} : { list }) });

  /* ---------- «Lista» nel foglio di un'attività ---------- */

  pageTest('Lista: senza liste ci sono quattro nomi pronti, e la lista nasce solo salvando', {}, page => {
    const { picker } = page.ui;
    picker.load(null);
    assertEqual(page.chips(), ['Nessuna*', 'Casa', 'Lavoro', 'Studio', 'Spesa', 'Nuova lista']);
    assertEqual([page.el('list-value').textContent, picker.read()], ['Nessuna', undefined], 'finché non si tocca niente non cambia niente');
    page.pick('Casa');
    const casa = picker.read();
    page.pick('Lavoro');
    const id = picker.read();
    assertEqual(page.chips(), ['Nessuna', 'Casa', 'Lavoro*', 'Studio', 'Spesa', 'Nuova lista']);
    assertEqual([page.el('list-value').textContent, page.el('list-value').dataset.color], ['Lavoro', 'blue']);
    assertEqual(page.saves, 0);
    const made = picker.withNew([], id);
    assertEqual(made.map(list => [list.id, list.name, list.color]), [[id, 'Lavoro', 'blue']]);
    assert(picker.withNew(made, id) === made, 'c\'è già: lo stesso elenco');
    const none = [];
    assert(picker.withNew(none, casa) === none && picker.withNew(none, null) === none, 'quella provata prima non nasce');
    page.pick('Nessuna');
    assertEqual([picker.read(), page.el('list-value').textContent, 'color' in page.el('list-value').dataset], [null, 'Nessuna', false]);
  });

  pageTest('Lista: con le liste si sceglie tra quelle, e il fuoco resta sulla scelta', { lists: [CASA, LAVORO] }, page => {
    const { picker } = page.ui;
    picker.load(task('a', 'casa'));
    assertEqual(page.chips(), ['Nessuna', 'Casa*', 'Lavoro', 'Nuova lista']);
    assertEqual(picker.read(), undefined);
    const chip = Array.from(page.el('list-chips').children)[2];
    chip.focus();
    chip.click();
    assertEqual(picker.read(), 'lavoro');
    assert(document.activeElement && document.activeElement.textContent === 'Lavoro' && page.el('list-chips').contains(document.activeElement), 'il fuoco sulla scelta ridisegnata');
    picker.load(task('b'));
    assertEqual([picker.read(), page.el('list-value').textContent], [undefined, 'Nessuna'], 'un altro foglio riparte da capo');
  });

  pageTest('Lista: l\'attività di una lista eliminata mostra «Nessuna», e salvando non cambia', { lists: [CASA] }, page => {
    page.ui.picker.load(task('a', 'eliminata'));
    assertEqual(page.chips(), ['Nessuna*', 'Casa', 'Nuova lista']);
    assertEqual(page.ui.picker.read(), undefined);
  });

  pageTest('Lista: una lista che arriva o sparisce con il foglio aperto', {}, page => {
    const { picker, render } = page.ui;
    picker.load(null);
    page.pick('Casa');
    const id = picker.read();
    page.state = { ...page.state, lists: [LAVORO] }; // da un altro dispositivo
    render();
    assertEqual(page.chips(), ['Nessuna', 'Lavoro', 'Casa*', 'Nuova lista'], 'quella scelta qui resta');
    page.pick('Lavoro');
    page.state = { ...page.state, lists: [] };
    render();
    assertEqual([page.el('list-value').textContent, picker.read()], ['Nessuna', 'lavoro'], 'sparita: la riga lo dice');
    assert(id !== 'lavoro');
  });

  pageTest('Lista: con venti liste non se ne aggiungono altre, e si dice perché', { lists: Array.from({ length: 20 }, (_, i) => ({ ...CASA, id: 'x' + i, name: 'Lista ' + i })) }, page => {
    page.ui.picker.load(null);
    assert(!page.el('list-new'), '«Nuova lista» non c\'è');
    assertEqual([page.el('list-full').hidden, page.el('list-full').textContent], [false, 'Hai 20 liste, il massimo: per farne un\'altra eliminane una dalle Impostazioni.']);
    page.ui.open();
    assertEqual([page.el('lists-add').hidden, page.el('lists-full').hidden], [true, false]);
  });

  /* ---------- Il foglio di una lista ---------- */

  pageTest('Nuova lista: dal foglio di un\'attività è già scelta, e il fuoco ci va sopra', { lists: [CASA] }, page => {
    page.ui.picker.load(null);
    page.el('list-new').click();
    assertEqual([page.el('list-sheet').open, page.el('list-sheet-title').textContent, page.el('list-submit-text').textContent, page.el('list-delete').hidden], [true, 'Nuova lista', 'Crea lista', true]);
    page.submit();
    assertEqual([page.el('err-list-name').textContent, page.el('list-name').getAttribute('aria-invalid'), page.saves], ['Scrivi il nome della lista.', 'true', 0]);
    page.write('casa');
    assertEqual(page.el('err-list-name').hidden, true);
    page.submit();
    assertEqual(page.el('err-list-name').textContent, 'C\'è già una lista «Casa».');
    page.write('Palestra');
    page.submit();
    assertEqual([page.el('list-sheet').open, page.saves, page.state.lists.map(list => list.name)], [false, 1, ['Casa', 'Palestra']]);
    assertEqual(page.ui.picker.read(), page.state.lists[1].id);
    assertEqual(page.chips(), ['Nessuna', 'Casa', 'Palestra*', 'Nuova lista']);
    assertEqual(document.activeElement.textContent, 'Palestra');
  });

  pageTest('Nuova lista: il colore segue il nome finché non lo si sceglie a mano', { lists: [CASA] }, page => {
    page.ui.open();
    page.el('lists-add').click();
    const names = () => Array.from(page.el('list-names').children, chip => chip.textContent + (chip.getAttribute('aria-pressed') === 'true' ? '*' : ''));
    assertEqual(names(), ['Lavoro', 'Studio', 'Spesa'], '«Casa» c\'è già');
    assertEqual(page.color(), 'blue', 'il primo colore libero');
    page.el('list-names').children[2].click();
    assertEqual([page.el('list-name').value, page.color(), names()], ['Spesa', 'green', ['Lavoro', 'Studio', 'Spesa*']]);
    page.write('Spese di casa');
    assertEqual([page.color(), names()], ['blue', ['Lavoro', 'Studio', 'Spesa']]);
    const pink = Array.from(page.el('list-colors').querySelectorAll('input')).find(input => input.value === 'pink');
    pink.click();
    page.write('Studio');
    assertEqual(page.color(), 'pink');
    page.submit();
    assertEqual(page.state.lists[1].color, 'pink');
    assertEqual(document.activeElement.dataset.list, page.state.lists[1].id, 'il fuoco sulla riga nuova');
  });

  pageTest('Le tue liste: quante attività, modificare con «Annulla»', { lists: [CASA, LAVORO], tasks: [task('a', 'casa'), task('b', 'casa'), task('c')] }, page => {
    page.ui.open();
    assertEqual(page.rows(), ['Casa: 2 da fare', 'Lavoro: Niente da fare']);
    assertEqual([page.el('lists-empty').hidden, page.el('lists-rows').hidden, page.el('lists-drag').hidden, page.el('lists-say').hidden], [true, false, false, false]);
    assertEqual(page.el('lists-say').textContent, 'In una frase, anche con Siri, basta dire «nella lista Casa».');
    page.el('lists-rows').querySelector('[data-list="casa"]').click();
    assertEqual([page.el('list-sheet-title').textContent, page.el('list-name').value, page.color(), page.el('list-delete').hidden, page.el('list-kept').hidden, page.el('list-names').hidden],
      ['Modifica lista', 'Casa', 'orange', false, false, true]);
    page.submit();
    assertEqual([page.saves, page.toasts.length, page.el('list-sheet').open], [0, 0, false], 'senza modifiche si chiude e basta');
    page.el('lists-rows').querySelector('[data-list="casa"]').click();
    page.write('Famiglia');
    assertEqual(page.color(), 'orange', 'modificando, il nome non cambia il colore');
    page.submit();
    assertEqual(page.rows()[0], 'Famiglia: 2 da fare');
    assertEqual([page.toasts[0].message, page.toasts[0].host === page.el('lists-sheet')], ['Modifiche salvate', true]);
    page.toasts[0].onAction();
    assertEqual(page.state.lists, [CASA, LAVORO]);
  });

  pageTest('Le tue liste: eliminarne una lascia le attività come sono, e «Annulla» la rimette', { lists: [CASA, LAVORO], tasks: [task('a', 'casa')] }, page => {
    const { tasks } = page.state;
    page.ui.open();
    page.el('lists-rows').querySelector('[data-list="casa"]').click();
    page.el('list-delete').click();
    assertEqual(page.state.lists, [LAVORO]);
    assert(page.state.tasks === tasks);
    assertEqual(page.toasts[0].message, 'Lista «Casa» eliminata');
    assert(document.activeElement === page.el('lists-add'), 'il fuoco va a «Nuova lista»');
    page.toasts[0].onAction();
    assertEqual(page.state.lists, [CASA, LAVORO]);
  });

  pageTest('Le tue liste: senza liste si spiega che cosa sono; una sparita intanto si dice', { lists: [CASA] }, page => {
    page.ui.open();
    page.el('lists-rows').querySelector('[data-list="casa"]').click();
    page.state = { ...page.state, lists: [] }; // eliminata in un'altra scheda
    page.ui.render();
    assertEqual([page.el('lists-empty').hidden, page.el('lists-rows').hidden, page.el('lists-drag').hidden, page.el('lists-say').hidden], [false, true, true, true]);
    page.write('Nido');
    page.submit();
    assertEqual([page.saves, page.toasts.map(toast => toast.message)], [0, ['Questa lista non c\'è più']]);
  });

  /* ---------- Con una lista scelta (passo 13.2) ---------- */

  pageTest('Lista: con una lista scelta in Focus un\'attività nuova la propone, e si può togliere', { lists: [CASA, LAVORO] }, page => {
    const { picker } = page.ui;
    picker.load(null, LAVORO);
    assertEqual([page.chips(), page.el('list-value').textContent, picker.read()], [['Nessuna', 'Casa', 'Lavoro*', 'Nuova lista'], 'Lavoro', 'lavoro'], 'si salva anche senza toccarla');
    page.pick('Nessuna');
    assertEqual(picker.read(), null);
    picker.load(null);
    assertEqual([page.el('list-value').textContent, picker.read()], ['Nessuna', undefined], 'la prossima volta riparte da capo');
  });

  pageTest('Lista: una frase dice la sua, e senza più la frase la riga torna com\'era', { lists: [CASA, LAVORO] }, page => {
    const { picker } = page.ui;
    const row = () => [page.el('list-value').textContent, picker.read()];
    picker.load(null);
    const empty = picker.current();
    picker.say('lavoro', empty);
    assertEqual([row(), page.el('list-value').dataset.color, page.chips()], [['Lavoro', 'lavoro'], 'blue', ['Nessuna', 'Casa', 'Lavoro*', 'Nuova lista']]);
    picker.say(null, empty);
    assertEqual([row(), page.chips()], [['Nessuna', undefined], ['Nessuna*', 'Casa', 'Lavoro', 'Nuova lista']], 'come se nessuno l\'avesse toccata');
    picker.load(null, CASA);
    const preset = picker.current();
    picker.say('lavoro', preset);
    assertEqual(row(), ['Lavoro', 'lavoro'], 'vince su quella proposta');
    picker.say(null, preset);
    assertEqual(row(), ['Casa', 'casa'], 'che poi torna');
    page.pick('Nessuna');
    picker.say(null, picker.current());
    assertEqual(row(), ['Nessuna', null], 'una scelta fatta a mano resta');
  });

  pageTest('Lista: una lista pronta scelta a mano resta, anche dopo una frase che non ne dice', {}, page => {
    const { picker } = page.ui;
    picker.load(null);
    page.pick('Casa');
    const id = picker.read();
    picker.say(null, picker.current());
    assertEqual([picker.read(), picker.withNew([], id).map(list => list.name)], [id, ['Casa']], 'e nasce salvando');
  });

  pageTest('Nuova lista dalla barra laterale: creata, si dice qual è, perché il fuoco ci vada', { lists: [CASA] }, page => {
    page.ui.openList(null);
    assertEqual(page.el('list-sheet-title').textContent, 'Nuova lista');
    page.write('Viaggio');
    page.submit();
    assertEqual([page.state.lists.map(list => list.name), page.made], [['Casa', 'Viaggio'], [page.state.lists[1].id]]);
    // Chiusa senza crearla, niente; da «Le tue liste» il fuoco va sulla sua riga
    page.ui.openList(null);
    page.el('list-sheet').close();
    page.el('list-sheet').dispatchEvent(new Event('close'));
    page.ui.open();
    page.el('lists-add').click();
    page.write('Studio');
    page.submit();
    assertEqual(page.made.length, 1);
    assertEqual(document.activeElement.dataset.list, page.state.lists[2].id);
  });

  /* ---------- La card ---------- */

  pageTest('Liste: la card ha il colore e il nome, e senza lista resta quella di sempre', { lists: [CASA] }, page => {
    const card = () => node('li', { cls: 'task' }, [node('span', { cls: 'meta--list' }, [node('span', { cls: 'meta__list' })])]);
    const inside = card();
    page.ui.fillCard(inside, task('a', 'casa'));
    assertEqual([inside.dataset.color, inside.querySelector('.meta--list').dataset.color, inside.textContent], ['orange', 'orange', 'Casa']);
    [task('b'), task('c', null), task('d', 'eliminata')].forEach(other => {
      const plain = card();
      page.ui.fillCard(plain, other);
      assertEqual([plain.childElementCount, 'color' in plain.dataset], [0, false], other.id);
    });
    // Con una lista scelta le card sono tutte sue: resta il colore della spunta, senza il nome
    const unnamed = card();
    page.ui.fillCard(unnamed, task('a', 'casa'), false);
    assertEqual([unnamed.childElementCount, unnamed.dataset.color], [0, 'orange']);
    assertEqual(L.LISTS.colors.length, page.el('list-colors').children.length);
  });
})();
