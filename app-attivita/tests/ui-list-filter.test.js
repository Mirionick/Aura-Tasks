/*
 * Test di «una lista alla volta» nella pagina (js/ui-list-filter.js, P-013 passo 13.2; specifica in docs/liste.md): la riga
 * di pulsanti di Focus e dell'Agenda sul telefono, le liste della barra laterale sul computer e la riga che dice quante
 * attività restano fuori. Con elementi finti che hanno gli stessi id di quelli veri.
 */
(function () {
  'use strict';

  const { test, assert, assertEqual } = window.AuraTest;
  const { listFilterUI: UI, lists: L } = window.Aura;

  const CASA = { id: 'casa', name: 'Casa', color: 'orange', createdAt: 1 };
  const LAVORO = { id: 'lavoro', name: 'Lavoro', color: 'blue', createdAt: 2 };
  const SPESA = { id: 'spesa', name: 'Spesa', color: 'green', createdAt: 3 };
  const task = (id, list, done = false) => ({ id, title: id, done, list });
  const TASKS = [task('a', 'casa'), task('b', 'lavoro'), task('c', 'lavoro'), task('d')];

  /**
   * Le due righe, la barra laterale e le frasi in fondo alle schede, con un ctx finto: `page.lists`, `page.tasks`, la lista
   * scelta in `page.chosen`, la finestra larga in `page.wide`, e in `page.calls` quello che i pulsanti chiedono ad app.js.
   */
  function start({ lists = [CASA, LAVORO, SPESA], tasks = TASKS, wide = false } = {}) {
    const make = (tag, id, parent, text = '') => {
      const el = document.createElement(tag);
      if (id) el.id = id;
      el.textContent = text;
      if (tag === 'button') el.type = 'button';
      parent.appendChild(el);
      return el;
    };
    const box = make('div', 'liste-alla-volta', document.body);
    box.style.cssText = 'position: fixed; top: 0; left: 0; width: 200px;';
    ['focus', 'agenda'].forEach(tab => {
      const row = make('div', tab + '-lists', box);
      row.style.cssText = 'display: flex; overflow-x: auto;';
      const rest = make('p', tab + '-rest', box);
      rest.hidden = true;
      make('span', null, rest);
      make('button', null, rest, 'Mostra tutte');
    });
    const side = make('section', 'side-lists', box);
    make('button', 'side-lists-edit', side, 'Modifica');
    make('div', 'side-lists-rows', side);
    make('button', 'side-lists-add', side, 'Nuova lista');
    const page = { lists, tasks, wide, chosen: null, filters: true, calls: [], box, el: id => document.getElementById(id) };
    page.ui = UI.init({
      getState: () => ({ lists: page.lists, tasks: page.tasks, items: page.items || [] }),
      shown: () => page.chosen,
      filters: () => page.filters,
      isWide: () => page.wide,
      choose: id => page.calls.push('scegli ' + id),
      showAll: () => page.calls.push('mostra tutte'),
      newList: () => page.calls.push('nuova lista'),
      openLists: () => page.calls.push('le tue liste')
    });
    page.buttons = id => Array.from(page.el(id).querySelectorAll('[data-only]'));
    // Quello che si vede: «*» per il pulsante premuto
    page.seen = id => page.buttons(id).map(button => (button.getAttribute('aria-pressed') === 'true' ? '*' : '') +
      Array.from(button.querySelectorAll('.only__name, .only__count, .side-list__name, .side-list__count'), part => part.textContent).join(' '));
    page.show = change => {
      Object.assign(page, change);
      page.ui.render();
    };
    return page;
  }

  function filterTest(name, body, options) {
    test('Una lista alla volta (pagina): ' + name, async () => {
      const page = start(options);
      try {
        await body(page);
      } finally {
        page.box.remove();
      }
    });
  }

  filterTest('sul telefono «Tutte» e le liste con qualcosa da fare, in Focus e nell\'Agenda; un tocco ne chiede una', page => {
    page.ui.render();
    ['focus-lists', 'agenda-lists'].forEach(id => {
      assertEqual(page.seen(id), ['*Tutte', 'Casa 1', 'Lavoro 2'], id);
      assert(!page.el(id).hidden);
    });
    assert(page.el('side-lists').hidden, 'la barra laterale è solo del computer');
    assertEqual(page.buttons('focus-lists').map(button => button.getAttribute('aria-label')), ['Tutte le attività', 'Casa, 1 da fare', 'Lavoro, 2 da fare']);
    assertEqual(page.buttons('focus-lists').map(button => button.querySelector('.only__pill').dataset.color), [undefined, 'orange', 'blue']);
    page.buttons('focus-lists')[2].querySelector('.only__name').click();
    page.buttons('agenda-lists')[0].click();
    assertEqual(page.calls, ['scegli lavoro', 'scegli null']);
    // Quella scelta resta anche quando ha finito
    page.show({ chosen: SPESA });
    assertEqual(page.seen('focus-lists'), ['Tutte', 'Casa 1', 'Lavoro 2', '*Spesa']);
    // Nessuna lista ha qualcosa da fare: niente riga
    page.show({ chosen: null, tasks: [task('d'), task('e', 'casa', true)] });
    assertEqual([page.el('focus-lists').hidden, page.el('agenda-lists').hidden, page.seen('focus-lists')], [true, true, []]);
  });

  filterTest('una lista da spuntare si vede anche vuota, con quante cose mancano (P-016, passo 16.1)', page => {
    const item = (id, got = null) => ({ id, list: 'spesa', title: id, got, createdAt: 1 });
    page.show({ lists: [CASA, { ...SPESA, tick: true }] });
    assertEqual([page.seen('focus-lists'), page.buttons('focus-lists')[2].getAttribute('aria-label')], [['*Tutte', 'Casa 1', 'Spesa'], 'Spesa, niente da spuntare']);
    page.show({ items: [item('latte'), item('pane'), item('sale', 5)] });
    assertEqual([page.seen('focus-lists')[2], page.buttons('focus-lists')[2].getAttribute('aria-label')], ['Spesa 2', 'Spesa, 2 da spuntare']);
    page.show({ wide: true });
    assertEqual(page.seen('side-lists-rows'), ['*Tutte', 'Casa 1', 'Spesa 2'], 'e così nella barra laterale');
  });

  filterTest('i pulsanti si ridisegnano solo quando cambiano, e il fuoco resta sulla sua lista', page => {
    page.ui.render();
    const [, casa] = page.buttons('focus-lists');
    page.ui.render();
    assert(page.buttons('focus-lists')[1] === casa, 'niente di nuovo: gli stessi pulsanti');
    casa.focus();
    page.show({ tasks: TASKS.concat(task('f', 'casa')) });
    assert(page.buttons('focus-lists')[1] !== casa && document.activeElement === page.buttons('focus-lists')[1], 'sul pulsante nuovo della stessa lista');
    assertEqual(document.activeElement.dataset.only, 'casa');
    page.show({ tasks: [task('b', 'lavoro')] });
    assertEqual(document.activeElement.dataset.only, '', 'la lista ha finito: il fuoco va su «Tutte»');
    // Un nome o un colore cambiati
    page.show({ lists: [CASA, { ...LAVORO, name: 'Ufficio', color: 'red' }] });
    assertEqual([page.seen('focus-lists'), page.buttons('focus-lists')[1].querySelector('.only__pill').dataset.color], [['*Tutte', 'Ufficio 1'], 'red']);
  });

  filterTest('aprendo una scheda la riga parte dalla lista scelta, anche se è l\'ultima', page => {
    const many = Array.from({ length: 12 }, (_, i) => ({ id: 'l' + i, name: 'Lista numero ' + i, color: 'red', createdAt: i }));
    page.show({ lists: many, tasks: many.map(list => task('t' + list.id, list.id)), chosen: many[11] });
    page.el('focus-lists').scrollLeft = 0;
    page.ui.enter();
    const row = page.el('focus-lists').getBoundingClientRect();
    const place = page.buttons('focus-lists')[12].getBoundingClientRect();
    assert(place.left >= row.left - 1 && place.right <= row.right + 1, 'si vede: ' + Math.round(place.left) + '–' + Math.round(place.right) + ' in ' + Math.round(row.left) + '–' + Math.round(row.right));
    page.chosen = null;
    page.ui.enter();
    assert(page.el('focus-lists').scrollLeft < 1, '«Tutte», la prima: la riga torna all\'inizio');
  });

  filterTest('sul computer le liste stanno nella barra laterale, anche quelle vuote, e su ognuna si può lasciare una card', page => {
    page.ui.render();
    assertEqual([page.el('focus-lists').hidden, page.el('agenda-lists').hidden, page.el('side-lists').hidden], [true, true, false]);
    assertEqual(page.seen('side-lists-rows'), ['*Tutte', 'Casa 1', 'Lavoro 2', 'Spesa']);
    assertEqual(page.buttons('side-lists-rows').map(button => [button.dataset.dropList, button.dataset.color]),
      [[undefined, undefined], ['casa', 'orange'], ['lavoro', 'blue'], ['spesa', 'green']]);
    page.show({ chosen: LAVORO });
    assertEqual(page.seen('side-lists-rows'), ['Tutte', 'Casa 1', '*Lavoro 2', 'Spesa']);
    // In Motivazione, che mostra sempre tutto, nessuna sembra scelta
    page.show({ filters: false });
    assertEqual(page.seen('side-lists-rows'), ['Tutte', 'Casa 1', 'Lavoro 2', 'Spesa']);
    page.buttons('side-lists-rows')[1].click();
    page.el('side-lists-add').click();
    page.el('side-lists-edit').click();
    assertEqual(page.calls, ['scegli casa', 'nuova lista', 'le tue liste']);
    // Con 20 liste «Nuova lista» non c'è; senza liste non c'è niente
    page.show({ lists: Array.from({ length: L.LISTS.max }, (_, i) => ({ id: 'l' + i, name: 'Lista ' + i, color: 'red', createdAt: i })) });
    assertEqual([page.el('side-lists-add').hidden, page.buttons('side-lists-rows').length], [true, L.LISTS.max + 1]);
    page.show({ lists: [] });
    assertEqual([page.el('side-lists').hidden, page.seen('side-lists-rows')], [true, []]);
  }, { wide: true });

  filterTest('la finestra si allarga o si stringe: le liste passano da una parte all\'altra', page => {
    page.ui.render();
    page.show({ wide: true });
    assertEqual([page.el('focus-lists').hidden, page.seen('focus-lists'), page.seen('side-lists-rows').length], [true, [], 4]);
    page.show({ wide: false });
    assertEqual([page.el('focus-lists').hidden, page.seen('focus-lists').length, page.el('side-lists').hidden], [false, 3, true]);
  });

  filterTest('quante attività restano fuori, con «Mostra tutte»; il fuoco si può portare su una lista', page => {
    page.ui.render();
    page.ui.rest('focus', 'Altre 6 attività per oggi non sono in «Lavoro»');
    assertEqual([page.el('focus-rest').hidden, page.el('focus-rest').firstElementChild.textContent, page.el('agenda-rest').hidden],
      [false, 'Altre 6 attività per oggi non sono in «Lavoro»', true]);
    page.el('focus-rest').querySelector('button').click();
    page.el('agenda-rest').querySelector('button').click();
    assertEqual(page.calls, ['mostra tutte', 'mostra tutte']);
    page.ui.rest('focus', '');
    assert(page.el('focus-rest').hidden);
    page.ui.focus('lavoro');
    assert(document.activeElement === page.buttons('focus-lists')[2], 'nella prima riga che si vede');
    page.ui.focus(null);
    assert(document.activeElement === page.buttons('focus-lists')[0], '«Tutte»');
    page.show({ wide: true });
    page.ui.focus('spesa'); // appena creata: vuota, ma nella barra laterale c'è
    assert(document.activeElement === page.buttons('side-lists-rows')[3]);
  });
})();
