/*
 * Test della card «Le tue abitudini» nella pagina (js/ui-habits.js, P-011 passo 11.5; specifica in docs/abitudini.md): le
 * righe, i pallini, «Mostra tutte», il tocco che apre la volta da fare, e quando si ridisegna. Con una card finta che ha
 * gli stessi id di quella vera.
 */
(function () {
  'use strict';

  const { test, assert, assertEqual } = window.AuraTest;
  const { habitsUI: UI, points: P, tasks: T } = window.Aura;

  const NOW = new Date(2026, 11, 17, 9, 40); // giovedì 17/12/2026
  const DAILY = { every: 'day' };

  const repeating = (id, fields) => ({
    id, title: id, duration: 20, energy: 'low', date: '2026-12-17', time: null, done: false, createdAt: 1, completedAt: null,
    pointsAwarded: null, repeat: DAILY, seriesId: id, ...fields
  });
  /** Gli eventi di una serie nei giorni dati, dopo «Svuota». */
  const events = (series, days) => Object.fromEntries(days.map(day => [series + '_202612' + day, { day: '2026-12-' + day, points: 10, at: Number(day) }]));

  /** La card, come in index.html, e un ctx finto: lo stato sta in `page.state`, i fogli aperti in `page.opened`. */
  function start(tasks, done = {}) {
    const card = document.createElement('section');
    card.id = 'habits';
    card.hidden = true;
    const list = document.createElement('ul');
    list.id = 'habits-list';
    const more = document.createElement('button');
    more.id = 'habits-more';
    more.type = 'button';
    more.hidden = true;
    card.append(list, more);
    document.body.appendChild(card);
    const page = { card, list, more, opened: [], active: true, state: { tasks, stats: { ...P.emptyStats(), done } } };
    page.ui = UI.init({ getState: () => page.state, isActive: () => page.active, openEdit: id => page.opened.push(id) });
    page.render = (now = NOW) => {
      page.ui.render(now);
      return page;
    };
    page.rows = () => Array.from(list.children, row => row.firstElementChild);
    page.titles = () => page.rows().map(row => row.querySelector('.habit__title').textContent);
    page.dots = row => Array.from(row.querySelectorAll('circle'), dot => dot.getAttribute('class').replace('habit__dot is-', '')[0]).join('');
    return page;
  }

  function habitsTest(name, tasks, done, body) {
    test('abitudini (pagina): ' + name, () => {
      const page = start(tasks, done);
      try {
        body(page.render());
      } finally {
        page.card.remove();
      }
    });
  }

  habitsTest('una riga con titolo, regola, quante di fila e i pallini', [repeating('a', { title: 'Leggere <b>', time: '22:30', id: 'a_20261217' })],
    events('a', ['12', '14', '15', '16']), page => {
      const [row] = page.rows();
      assert(!page.card.hidden && page.rows().length === 1 && page.more.hidden);
      assertEqual([row.tagName, row.type, row.getAttribute('aria-haspopup')], ['BUTTON', 'button', 'dialog']);
      assertEqual(['title', 'streak', 'rule'].map(name => row.querySelector('.habit__' + name).textContent), ['Leggere <b>', '4 di fila', 'Ogni giorno\u00a0· 22:30'],
        'il titolo è testo, non HTML; quella del 13 non risulta: fatta prima della versione 59, o eliminata');
      assertEqual([page.dots(row), row.querySelector('svg').getAttribute('aria-hidden')], ['ddddo', 'true']);
      assertEqual(row.querySelector('.sr-only').textContent, 'Fatta 4 volte su 4. Da fare oggi.');
      row.click();
      assertEqual(page.opened, ['a_20261217'], 'un tocco apre la volta da fare');
    });

  habitsTest('senza ripetizioni la card non c\'è; una che deve cominciare dice quando', [repeating('una', { repeat: null, seriesId: null })], {}, page => {
    assert(page.card.hidden, 'nessuna abitudine');
    page.state = { ...page.state, tasks: [repeating('nonna', { date: '2026-12-20', repeat: { every: 'week', days: [7] } })] };
    const [row] = page.render().rows();
    assert(!page.card.hidden && row.querySelector('svg').hasAttribute('hidden') && row.querySelector('.habit__streak').hidden);
    assertEqual(row.querySelector('.habit__start').textContent, 'Si comincia domenica.');
    page.state = { ...page.state, tasks: [] };
    assert(page.render().card.hidden, 'tolta la ripetizione, sparisce');
  });

  const seven = ['a', 'b', 'c', 'd', 'e', 'f', 'g'].map(id => repeating(id));
  habitsTest('più di cinque: le prime quattro e «Mostra tutte»', seven, {}, page => {
    assertEqual([page.titles().join(''), page.more.hidden, page.more.textContent, page.more.getAttribute('aria-expanded')], ['abcd', false, 'Mostra tutte (7)', 'false']);
    page.more.click();
    assertEqual([page.titles().join(''), page.more.textContent, page.more.getAttribute('aria-expanded')], ['abcdefg', 'Mostra meno', 'true']);
    page.more.click();
    assertEqual(page.titles().join(''), 'abcd');
    page.state = { ...page.state, tasks: seven.slice(0, 5) };
    assertEqual([page.render().titles().join(''), page.more.hidden], ['abcde', true], 'cinque si vedono tutte: il pulsante prenderebbe il posto di una');
  });

  habitsTest('completata, la riga resta la stessa e il fuoco non si perde', [repeating('a', { id: 'a_20261217' }), repeating('b')], events('a', ['16']), page => {
    const [first] = page.rows();
    first.focus();
    const result = P.setDone(page.state, 'a_20261217', true, NOW.getTime());
    page.state = { ...page.state, tasks: result.tasks, stats: result.stats };
    page.render();
    assert(page.rows()[0] === first && document.activeElement === first, 'la stessa riga, con il fuoco');
    assertEqual([page.dots(first), first.querySelector('.habit__streak').textContent], ['dd', '2 di fila']);
    first.click();
    assertEqual(page.opened, ['a_20261218'], 'il tocco apre la volta nuova');
    const renamed = T.updateTask(page.state.tasks, 'a_20261218', { ...T.editableFields(result.next), title: 'Zeta' }).tasks;
    page.state = { ...page.state, tasks: renamed };
    assertEqual([page.render().titles(), page.rows()[1] === first], [['b', 'Zeta'], true], 'cambiato il titolo, cambia posto ma è sempre lei');
  });

  habitsTest('si disegna solo con la scheda aperta, e solo se è cambiato qualcosa', [repeating('a')], {}, page => {
    const [row] = page.rows();
    page.active = false;
    page.state = { ...page.state, tasks: [repeating('a', { title: 'Nuovo' })] };
    assertEqual(page.render().titles(), ['a'], 'un\'altra scheda aperta: non si rifà');
    page.active = true;
    assertEqual(page.render().titles(), ['Nuovo'], 'aprendo la scheda sì');
    row.querySelector('.habit__title').textContent = 'segno';
    assertEqual(page.render().titles(), ['segno'], 'niente di cambiato: non si tocca');
    assertEqual(page.render(new Date(2026, 11, 18, 0, 1)).dots(row), 'mo', 'passata la mezzanotte, ieri è mancata');
  });
})();
