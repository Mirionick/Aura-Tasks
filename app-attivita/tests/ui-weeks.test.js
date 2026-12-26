/*
 * Test del foglio «Le tue settimane» nella pagina (js/ui-weeks.js, P-013 passo 13.5; specifica in docs/settimane.md): che
 * cosa mostra, le frecce, i tasti e lo scorrimento di lato, una settimana vuota, il pulsante per pianificare quelle senza
 * data (P-015, passo 15.2) e quando si ridisegna. Con un foglio finto che ha gli stessi id di quello vero.
 */
(function () {
  'use strict';

  const { test, assert, assertEqual } = window.AuraTest;
  const { weeksUI: UI, points: P, utils } = window.Aura;

  const NOW = new Date(2026, 11, 17, 9, 40); // giovedì 17/12/2026: la settimana scorsa va dal 7 al 13
  const PARTS = [
    ['h2', 'weeks-sheet-title'], ['button', 'weeks-prev'], ['span', 'weeks-when'], ['span', 'weeks-range'], ['button', 'weeks-next'], ['p', 'weeks-live'], ['div', 'weeks-body'],
    ['div', 'weeks', 'weeks-body'], ['div', 'weeks-empty', 'weeks'], ['p', 'weeks-empty-title', 'weeks-empty'], ['p', 'weeks-empty-text', 'weeks-empty'], ['ul', 'week-tiles', 'weeks'],
    ['p', 'week-record', 'weeks'], ['span', 'week-record-text', 'week-record'], ['p', 'week-notes', 'weeks'], ['div', 'week-charts', 'weeks'], ['section', 'week-habits', 'weeks'],
    ['ul', 'week-habits-list', 'week-habits'], ['section', 'week-lists', 'weeks'], ['ul', 'week-lists-list', 'week-lists'], ['footer', 'weeks-footer'], ['button', 'weeks-plan', 'weeks-footer']
  ];

  const task = (id, fields) => ({
    id, title: id, duration: 20, energy: 'low', date: null, time: null, done: false, createdAt: 1, completedAt: null, pointsAwarded: null,
    repeat: null, seriesId: null, ...fields
  });
  const HOME = { id: 'casa', name: 'Casa <b>', color: 'orange', createdAt: 1 };
  /** Sei attività in due settimane, 25 minuti di focus, un'abitudine: quello che c'è nel foglio di quasi tutti i test. */
  function life() {
    let state = { tasks: [task('pastiglia', { title: 'Pastiglia <i>', repeat: { every: 'day' }, seriesId: 'pastiglia', date: '2026-12-11' })], stats: P.emptyStats(), lists: [HOME] };
    const finish = (id, day) => {
      const result = P.setDone(state, id, true, utils.parseISODate(day).getTime() + 9 * 60 * 60 * 1000);
      state = { ...state, tasks: result.tasks, stats: result.stats };
      return result.next;
    };
    [['a', 'casa', '2026-12-01'], ['b', 'casa', '2026-12-08'], ['c', null, '2026-12-08'], ['d', 'casa', '2026-12-10']].forEach(([id, list, day]) => {
      state = { ...state, tasks: state.tasks.concat(list ? task(id, { list }) : task(id)) };
      finish(id, day);
    });
    const next = finish('pastiglia', '2026-12-11');
    finish(next.id, '2026-12-12');
    return { ...state, stats: P.derive({ ...state.stats, focusLog: [{ id: 'f1', day: '2026-12-09', minutes: 25 }] }) };
  }

  function start(state) {
    const sheet = document.createElement('dialog');
    sheet.id = 'weeks-sheet';
    document.body.appendChild(sheet);
    const page = { sheet, state };
    PARTS.forEach(([tag, id, parent]) => {
      const node = document.createElement(tag);
      node.id = id;
      (parent ? page[parent] : sheet).appendChild(node);
      page[id] = node;
    });
    page.ui = UI.init({
      getState: () => page.state,
      setupSheet: dialog => { page.ready = dialog; },
      setAutofocus: (dialog, target) => { page.focused = target; },
      openSheet: dialog => { dialog.open = true; },
      closeSheet: dialog => { dialog.open = false; },
      openPlan: () => { page.planned = !sheet.open; } // «Un giorno per ognuna» si apre quando questo è già chiuso
    });
    page.text = id => page[id].textContent;
    page.texts = (selector, root = sheet) => Array.from(root.querySelectorAll(selector), node => node.textContent);
    page.shown = () => ['weeks-empty', 'week-tiles', 'week-record', 'week-notes', 'week-charts', 'week-habits', 'week-lists'].filter(id => !page[id].hidden);
    page.ends = () => [page['weeks-prev'], page['weeks-next']].map(button => button.getAttribute('aria-disabled')).join();
    page.key = (key, modifiers = {}) => {
      const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...modifiers });
      page['weeks-body'].dispatchEvent(event);
      return event.defaultPrevented;
    };
    page.swipe = (dx, dy, pointerType = 'touch', end = 'pointerup') => {
      const at = (x, y) => ({ bubbles: true, isPrimary: true, pointerType, clientX: x, clientY: y });
      page.weeks.dispatchEvent(new PointerEvent('pointerdown', at(200, 300)));
      page.weeks.dispatchEvent(new PointerEvent(end, at(200 + dx, 300 + dy)));
      if (end !== 'pointerup') page.weeks.dispatchEvent(new PointerEvent('pointerup', at(200 + dx, 300 + dy)));
      return page.text('weeks-range');
    };
    return page;
  }

  function weeksTest(name, state, body) {
    test('settimane (pagina): ' + name, () => {
      const page = start(state());
      try {
        page.ui.open(NOW);
        body(page);
      } finally {
        page.sheet.remove();
      }
    });
  }

  weeksTest('si apre sulla settimana scorsa, con i numeri, i grafici, le abitudini e le liste', life, page => {
    assert(page.sheet.open && page.ready === page.sheet && page.focused === page['weeks-sheet-title']);
    assertEqual([page.text('weeks-when'), page.text('weeks-range'), page.ends()], ['Settimana scorsa', '7 – 13 dicembre', 'false,false']);
    assertEqual(page.shown(), ['week-tiles', 'week-notes', 'week-charts', 'week-habits', 'week-lists'], 'la settimana migliore no: ce n\'è una sola da battere');
    assertEqual(page.texts('.week-tile'), ['5 attività 4 in più della settimana prima', '25 min di focus 25\u00a0min in più della settimana prima']);
    assertEqual(page.text('week-notes'), 'Hai completato qualcosa in 4 giorni su 7. Il giorno migliore è stato martedì, con 2 attività.');
    const [done, focus] = page['week-charts'].querySelectorAll('.week-chart');
    const plot = done.querySelector('[role="img"]');
    assertEqual(plot.getAttribute('aria-label'), 'Attività completate: lunedì 0, martedì 2, mercoledì 0, giovedì 1, venerdì 1, sabato 1, domenica 0.');
    assertEqual([page.texts('.week-col__value', done).join(' '), page.texts('.week-col__value', focus).join(' ')], ['0 2 0 1 1 1 0', '0 0 25 0 0 0 0']);
    assertEqual(Array.from(done.querySelectorAll('.week-col__bar'), bar => bar.style.getPropertyValue('--share')), ['1.000', '0.500', '0.500', '0.500'], 'dove non c\'è niente, nessuna barra');
    assertEqual(Array.from(done.querySelectorAll('.week-col')).findIndex(column => column.querySelector('.week-col__star')), 1, 'la stella è sul giorno migliore');
    assert(!focus.querySelector('.week-col__star') && !page.sheet.querySelector('.is-today'));
    const [habit] = page['week-habits-list'].children;
    assertEqual(Array.from(habit.children, child => child.textContent), ['Pastiglia <i>2 su 3', '', 'Fatta 2 volte su 3.'], 'il titolo è testo, non HTML');
    assertEqual(Array.from(habit.querySelectorAll('circle'), dot => dot.getAttribute('class').match(/[a-z]+$/)[0]), ['none', 'none', 'none', 'none', 'done', 'done', 'missed'],
      'comincia venerdì, e domenica non risulta');
    assertEqual(page.texts('.week-list'), ['Casa <b> 2', 'Senza lista 3']);
    assertEqual(Array.from(page['week-lists-list'].children, row => [row.dataset.color, row.querySelector('.week-list__fill').style.getPropertyValue('--share')]), [['orange', '0.667'], [undefined, '1.000']]);
  });

  weeksTest('le frecce e i tasti vanno di settimana in settimana, e ai due capi si fermano', life, page => {
    page['weeks-prev'].click();
    assertEqual([page.text('weeks-when'), page.text('weeks-range'), page.ends()], ['2 settimane fa', '30 novembre – 6 dicembre', 'true,false']);
    assertEqual(page.text('weeks-live'), '2 settimane fa, 30 novembre – 6 dicembre: 1 attività.');
    page['weeks-prev'].click();
    assertEqual(page.text('weeks-when'), '2 settimane fa', 'prima non c\'è niente');
    assert(!page['weeks-prev'].disabled, 'resta toccabile: il fuoco della tastiera non si perde');
    assertEqual([page.key('ArrowRight'), page.key('ArrowRight'), page.text('weeks-when'), page.ends()], [true, true, 'Questa settimana', 'false,true']);
    page.key('ArrowRight');
    assertEqual([page.key('ArrowLeft', { altKey: true }), page.key('ArrowDown'), page.text('weeks-when')], [false, false, 'Questa settimana'], 'gli altri tasti no');
    assertEqual([page.key('ArrowLeft'), page.text('weeks-when')], [true, 'Settimana scorsa']);
  });

  weeksTest('di lato con il dito si cambia settimana; in giù, con il mouse o per poco no', life, page => {
    assertEqual([page.swipe(80, 10), page.swipe(-80, 10)], ['30 novembre – 6 dicembre', '7 – 13 dicembre']);
    const same = '7 – 13 dicembre';
    assertEqual([page.swipe(30, 0), page.swipe(50, 60), page.swipe(90, 0, 'mouse'), page.swipe(90, 0, 'touch', 'pointercancel')], [same, same, same, same]);
  });

  weeksTest('una settimana vuota si dice con parole gentili, e il resto non c\'è', life, page => {
    page['weeks-next'].click();
    assertEqual([page.shown(), page.text('weeks-empty-title')], [['weeks-empty'], 'Una settimana tutta da scrivere']);
    assertEqual(page.text('weeks-live'), 'Questa settimana, 14 – 20 dicembre: una settimana tutta da scrivere.');
    page['weeks-prev'].click();
    assert(page['weeks-empty'].hidden && !page['week-tiles'].hidden);
  });

  weeksTest('in fondo, guardando questa settimana o la scorsa, il pulsante che pianifica quelle senza data', life, page => {
    assertEqual([page['weeks-footer'].hidden, page.text('weeks-plan')], [true, ''], 'senza niente da pianificare non c\'è');
    page.state = { ...page.state, tasks: page.state.tasks.concat(task('x'), task('y')) };
    page.ui.render(NOW);
    const shown = () => [page['weeks-footer'].hidden, page.text('weeks-plan').replace(/\u00a0/g, ' ')];
    assertEqual(shown(), [false, 'Pianifica 2 attività senza data']);
    page['weeks-prev'].click();
    assertEqual([page.text('weeks-when'), shown()], ['2 settimane fa', [true, '']], 'più indietro si va solo a riguardare');
    page.key('ArrowRight');
    page.key('ArrowRight');
    assertEqual([page.text('weeks-when'), shown()[0]], ['Questa settimana', false]);
    page['weeks-plan'].click();
    assertEqual([page.sheet.open, page.planned], [false, true], 'questo foglio si chiude e si apre l\'altro');
  });

  weeksTest('a foglio aperto segue i dati, e si ridisegna solo se è cambiato qualcosa', life, page => {
    const [tile] = page['week-tiles'].children;
    page.ui.render(NOW);
    assert(page['week-tiles'].firstElementChild === tile, 'niente di nuovo: resta tutto com\'è');
    page.state = { ...page.state, lists: [{ ...HOME, name: 'Famiglia' }] };
    page.ui.render(NOW);
    assertEqual(page.texts('.week-list__name'), ['Famiglia', 'Senza lista']);
    page['weeks-prev'].click();
    // Un altro backup, con dati che cominciano dopo: la settimana aperta non c'è più
    const result = P.setDone({ tasks: [task('z')], stats: P.emptyStats() }, 'z', true, utils.parseISODate('2026-12-09').getTime() + 9 * 60 * 60 * 1000);
    page.state = { tasks: result.tasks, stats: result.stats, lists: [] };
    page.ui.render(NOW);
    assertEqual([page.text('weeks-range'), page.shown()], ['7 – 13 dicembre', ['week-tiles', 'week-charts']], 'senza liste né abitudini, solo i numeri');
    page.sheet.open = false;
    page.state = life();
    page.ui.render(NOW);
    assertEqual(page.text('week-tiles'), '1 attività', 'chiuso, non fa niente');
    page.ui.open(new Date(2026, 11, 21, 8, 0));
    assertEqual([page.text('weeks-when'), page.text('weeks-range'), page.text('weeks-live')], ['2 settimane fa', '7 – 13 dicembre', ''], 'la scorsa è vuota: l\'ultima con qualcosa');
  });
})();
