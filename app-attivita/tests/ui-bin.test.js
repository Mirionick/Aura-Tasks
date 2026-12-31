/*
 * Test del foglio «Eliminate di recente» (js/ui-bin.js, P-019 passo 19.3; specifica in docs/eliminate.md): le righe,
 * «Ripristina» di una sola o di uno «Svuota» intero, «Vedi quali», «Mostrala», «Svuota» con la conferma, l'apertura da «Cerca» e il
 * fuoco della tastiera. Con un foglio finto che ha gli stessi id di quello vero, e uno stato che si comporta come quello di app.js.
 */
(function () {
  'use strict';

  const { test, assert, assertEqual } = window.AuraTest;
  const { bin: B, tasks: T, storage, binUI: UI } = window.Aura;

  const DAY = 24 * 60 * 60 * 1000;
  const PARTS = [
    ['dialog', 'bin-sheet'], ['h2', 'bin-title', 'bin-sheet'], ['div', 'bin-body', 'bin-sheet'], ['p', 'bin-intro', 'bin-body'],
    ['div', 'bin-done', 'bin-body'], ['p', 'bin-done-text', 'bin-done'], ['button', 'bin-show', 'bin-done'],
    ['ul', 'bin-list', 'bin-body'], ['p', 'bin-empty', 'bin-body'],
    ['footer', 'bin-footer', 'bin-sheet'], ['button', 'bin-clear', 'bin-footer'], ['div', 'bin-confirm', 'bin-footer'],
    ['p', 'bin-confirm-text', 'bin-confirm'], ['button', 'bin-confirm-ok', 'bin-confirm'], ['button', 'bin-confirm-cancel', 'bin-confirm'],
    ['template', 'bin-row-template']
  ];
  const task = (id, more = {}) => storage.sanitizeTask({ id, title: id, createdAt: Date.now() - 60 * DAY, ...more });
  const done = (id, more = {}) => task(id, { done: true, completedAt: Date.now(), pointsAwarded: 10, ...more });

  function row() {
    const item = document.createElement('li');
    item.className = 'bin-row';
    ['bin-row__title', 'bin-row__detail'].forEach(name => { item.appendChild(document.createElement('p')).className = name; });
    const button = item.appendChild(document.createElement('button'));
    button.dataset.restore = '';
    button.textContent = 'Ripristina';
    return item;
  }

  function start(tasks = [task('Dentista'), task('Spesa'), task('Palestra')]) {
    const box = document.body.appendChild(document.createElement('div'));
    const page = { box, tasks, items: [], calls: [], saves: true };
    PARTS.forEach(([tag, id, parent]) => {
      const node = document.createElement(tag);
      node.id = id;
      (parent ? page[parent] : box).appendChild(node);
      page[id] = node;
    });
    ['bin-title', 'bin-confirm-text'].forEach(id => { page[id].tabIndex = -1; });
    ['bin-done', 'bin-show', 'bin-empty', 'bin-confirm'].forEach(id => { page[id].hidden = true; });
    page['bin-row-template'].content.appendChild(row());
    page.commit = next => {
      if (!page.saves) return false;
      page.tasks = next;
      page.ui.sync();
      return true;
    };
    page.ui = UI.init({
      getTasks: () => page.tasks,
      getAll: () => page.tasks.concat(page.items),
      getLists: () => [],
      commit: next => page.commit(next),
      showTask: id => page.calls.push('mostra ' + id),
      changed: () => page.calls.push('cambiate'),
      openSheet: dialog => dialog.show(),
      closeAllSheets: () => page.calls.push('chiudi'),
      setupSheet: () => {},
      setAutofocus: (dialog, target) => target.focus()
    });
    page.remove = id => {
      const { tasks: next, removed, index } = T.removeTask(page.tasks, id);
      page.commit(next);
      page.ui.add([{ task: removed, index }]);
    };
    page.empty = () => {
      const { tasks: next, removed } = T.removeCompleted(page.tasks);
      page.commit(next);
      page.ui.add(removed);
    };
    page.detail = title => page.back(title).parentElement.querySelector('.bin-row__detail').textContent.replace(/\u00a0/g, ' '); // gli spazi che non vanno a capo
    page.titles = () => Array.from(page['bin-list'].querySelectorAll('.bin-row__title'), node => node.textContent);
    page.back = title => Array.from(page['bin-list'].querySelectorAll('.bin-row')).find(node => node.querySelector('.bin-row__title').textContent === title)
      .querySelector('[data-restore]');
    page.said = () => (page['bin-done'].hidden ? null : page['bin-done-text'].textContent);
    page.names = () => page.tasks.map(({ title }) => title);
    return page;
  }

  function binTest(name, body, tasks) {
    test('eliminate (pagina): ' + name, () => {
      const before = window.localStorage.getItem(B.KEY);
      window.localStorage.removeItem(B.KEY);
      const page = start(tasks);
      try {
        body(page);
      } finally {
        page.box.remove();
        if (before === null) window.localStorage.removeItem(B.KEY);
        else window.localStorage.setItem(B.KEY, before);
      }
    });
  }

  binTest('ogni attività eliminata ha la sua riga, e «Ripristina» la rimette al suo posto', page => {
    page.remove('Dentista');
    page.remove('Spesa');
    assertEqual([page.ui.count(), page.calls.filter(call => call === 'cambiate').length > 0], [2, true]);
    page.ui.open();
    assertEqual([page.titles(), page['bin-empty'].hidden, page['bin-footer'].hidden, page.said()], [['Spesa', 'Dentista'], true, false, null]);
    assertEqual([page.back('Spesa').getAttribute('aria-label'), page.detail('Spesa')], ['Ripristina Spesa', 'Eliminata oggi']);
    page.back('Spesa').click();
    assertEqual([page.names(), page.titles(), page.said()], [['Spesa', 'Palestra'], ['Dentista'], '«Spesa» è tornata al suo posto.']);
    assert(document.activeElement === page.back('Dentista'), 'il fuoco va alla riga dopo');
    page['bin-show'].click();
    assertEqual(page.calls.slice(-2), ['chiudi', 'mostra Spesa'], '«Mostrala»');
    page.back('Dentista').click();
    assertEqual([page.names(), page.titles(), page['bin-empty'].hidden, page['bin-footer'].hidden, page['bin-intro'].hidden], [['Dentista', 'Spesa', 'Palestra'], [], false, true, true]);
    assert(document.activeElement === page['bin-title'], 'finite, il fuoco va sul titolo');
    assertEqual([page.ui.count(), window.localStorage.getItem(B.KEY)], [0, null]);
  });

  binTest('«Annulla» toglie la riga, anche a foglio aperto', page => {
    const before = page.tasks;
    page.remove('Spesa');
    page.ui.open();
    assertEqual(page.titles(), ['Spesa']);
    page.commit(before);
    assertEqual([page.titles(), page.ui.count()], [[], 0]);
  });

  binTest('se il salvataggio non riesce la riga resta', page => {
    page.remove('Spesa');
    page.ui.open();
    page.saves = false;
    page.back('Spesa').click();
    assertEqual([page.names(), page.titles(), page.said()], [['Dentista', 'Palestra'], ['Spesa'], null]);
  });

  binTest('una che torna come cosa da spuntare, perché la sua lista è cambiata: la riga se ne va, senza «Mostrala»', page => {
    page.remove('Spesa');
    page.ui.open();
    const commit = page.commit;
    page.commit = next => { // come Aura.checklist.settle in app.js
      page.items = next.filter(({ title }) => title === 'Spesa');
      return commit(next.filter(({ title }) => title !== 'Spesa'));
    };
    page.back('Spesa').click();
    assertEqual([page.titles(), page.ui.count(), page.said(), page['bin-show'].hidden], [[], 0, '«Spesa» è tornata al suo posto.', true]);
  });

  binTest('le completate di «Svuota»: tutte insieme, oppure una sola con «Vedi quali»', page => {
    page.empty();
    page.ui.open();
    assertEqual([page.titles(), page.names()], [['3 attività completate'], ['Dentista']]);
    const more = () => page['bin-list'].querySelector('[data-more]');
    assertEqual([more().textContent, more().getAttribute('aria-expanded')], ['Vedi quali', 'false']);
    more().click();
    assertEqual([page.titles(), more().textContent, more().getAttribute('aria-expanded')], [['3 attività completate', 'uno', 'due', 'tre'], 'Nascondi', 'true']);
    assertEqual(page.detail('due'), 'Completata oggi');
    page.back('due').click();
    assertEqual([page.names(), page.titles()], [['Dentista', 'due'], ['2 attività completate', 'uno', 'tre']]);
    assert(document.activeElement === page.back('tre'));
    more().click();
    assertEqual(page.titles(), ['2 attività completate']);
    page.back('2 attività completate').click();
    assertEqual([page.names().sort(), page.said(), page['bin-show'].hidden], [['Dentista', 'due', 'tre', 'uno'], '2 attività sono tornate al loro posto.', true]);
  }, [done('uno'), done('due'), task('Dentista'), done('tre')]);

  binTest('di tante completate se ne vedono cinquanta alla volta', page => {
    page.empty();
    page.ui.open();
    page['bin-list'].querySelector('[data-more]').click();
    assertEqual(page.titles().length, 51);
    page['bin-list'].querySelector('[data-next]').click();
    assertEqual([page.titles().length, page['bin-list'].querySelector('[data-next]')], [71, null]);
    assert(document.activeElement === page.back('n50'), 'il fuoco va alla prima di quelle nuove');
  }, Array.from({ length: 70 }, (_, i) => done('n' + i)));

  binTest('da «Cerca» si apre sulla riga trovata, anche dentro uno «Svuota»', page => {
    page.remove('Dentista');
    page.empty();
    const [group, one] = [page.ui.find('n60')[0], page.ui.find('dentista')[0]];
    page.ui.open({ entry: group.entry.id, task: group.task.id });
    const ringed = () => Array.from(page['bin-list'].querySelectorAll('.is-shown'), node => node.querySelector('.bin-row__title').textContent);
    assertEqual([ringed(), page.titles().length], [['n60'], 72]);
    assert(document.activeElement === page.back('n60'));
    page['bin-sheet'].close();
    page.ui.open({ entry: one.entry.id, task: one.task.id });
    assertEqual([ringed(), page.titles()], [['Dentista'], ['70 attività completate', 'Dentista']]);
    page.ui.open({ entry: 'sparita', task: 'x' });
    assertEqual(ringed(), []);
  }, [task('Dentista')].concat(Array.from({ length: 70 }, (_, i) => done('n' + i))));

  binTest('«Svuota» chiede conferma, e dopo non resta niente', page => {
    page.remove('Spesa');
    page.remove('Dentista');
    page.ui.open();
    page['bin-clear'].click();
    assertEqual([page['bin-confirm'].hidden, page['bin-clear'].hidden, document.activeElement.id], [false, true, 'bin-confirm-text']);
    page['bin-confirm-cancel'].click();
    assertEqual([page['bin-confirm'].hidden, page.titles().length, document.activeElement.id], [true, 2, 'bin-clear']);
    page['bin-clear'].click();
    page['bin-confirm-ok'].click();
    assertEqual([page.titles(), page['bin-empty'].hidden, page.ui.count(), window.localStorage.getItem(B.KEY), document.activeElement.id], [[], false, 0, null, 'bin-title']);
    assertEqual([page.names(), page.ui.clear()], [['Palestra'], false]);
  });
})();
