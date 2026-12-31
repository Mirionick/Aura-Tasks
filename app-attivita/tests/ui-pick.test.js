/*
 * Test di «Scegli più attività», nella pagina (js/ui-pick.js; P-020, passo 20.2; docs/scegliere.md): da dove si comincia, le card
 * che diventano caselle, «Tutte» e «Nessuna», la barra, il foglio con i giorni e le liste, «Annulla», la tastiera e il mouse del
 * computer. Con card, barra e foglio finti che hanno gli stessi id di quelli veri; il foglio dei giorni e il calendario sono
 * quelli di js/ui-days.js.
 */
(function () {
  'use strict';

  const { test, assert, assertEqual } = window.AuraTest;
  const { pickUI: UI, points: P, tasks: T, utils } = window.Aura;

  const TODAY = utils.todayISO();
  const day = n => utils.addDays(TODAY, n);
  const CASA = { id: 'casa', name: 'Casa <b>', color: 'orange', createdAt: 1 };
  const LAVORO = { id: 'lavoro', name: 'Lavoro', color: 'blue', createdAt: 2 };
  const SPESA = { id: 'spesa', name: 'Spesa', color: 'green', createdAt: 3, tick: true };

  const task = (id, date, more = {}) => ({
    id, title: 'Attività ' + id, duration: 30, energy: 'medium', date, time: null, done: false, createdAt: 1, completedAt: null,
    pointsAwarded: null, repeat: null, seriesId: null, ...more
  });
  /** Due in ritardo, tre di oggi (una si ripete, una ha l'ora) e due senza giorno. */
  const some = () => [
    task('r1', day(-2)), task('r2', day(-1), { list: 'casa' }), task('o1', TODAY, { list: 'casa', duration: 60 }), task('o2', TODAY, { time: '23:59' }),
    task('o3', TODAY, { repeat: { every: 'day' }, seriesId: 'o3' }), task('s1', null), task('s2', null, { list: 'casa' })
  ];

  const make = (tag, id, parent, className) => {
    const node = document.createElement(tag);
    if (id) node.id = id;
    if (className) node.className = className;
    if (tag === 'button') node.type = 'button';
    if (parent) parent.append(node);
    return node;
  };

  /** La pagina finta: due schede con le card, la barra, il foglio e i tre modelli. */
  function fixture() {
    const box = make('div', '', document.body);
    box.style.cssText = 'position:fixed;top:0;left:0;width:390px;';
    const main = make('div', 'finto-main', box);
    main.tabIndex = -1;
    const focus = make('div', '', main);
    make('div', 'sections', focus);
    const completed = make('div', 'completed', focus);
    make('div', 'day-side', focus);
    make('button', '', completed);
    const agenda = make('div', '', main);
    make('div', 'wk', agenda).hidden = true;
    ['agenda-day-body', 'agenda-upcoming-list', 'agenda-unplanned-list'].forEach(id => make('div', id, agenda));
    ['focus-pick', 'agenda-pick'].forEach((id, i) => make('button', '', make('div', id, i ? agenda : focus)));
    make('button', 'wide-pick', agenda);
    const bar = make('div', 'pick-bar', box);
    bar.style.cssText = 'position:fixed;bottom:0;';
    const inner = make('div', 'pick-inner', bar);
    make('p', 'pick-count', inner);
    ['close', 'done', 'move', 'list', 'remove'].forEach(name => make('button', 'pick-' + name, inner));
    const sheet = make('dialog', 'pick-sheet', box);
    make('h2', 'pick-title', sheet).tabIndex = -1;
    const body = make('div', 'pick-body', sheet);
    const days = make('div', 'pick-days', body);
    const answers = make('div', 'pick-answers', days);
    const lines = (button, load) => {
      make('span', '', button, 'catchup-answer__label');
      make('span', '', button, 'catchup-answer__note');
      if (load) make('span', '', make('span', '', button, 'day-load'), 'day-load__fill');
      return button;
    };
    lines(make('button', 'pick-top', answers));
    lines(make('button', '', answers), true).dataset.day = '';
    lines(make('button', 'pick-other', answers));
    lines(make('button', 'pick-none', answers));
    const cal = make('div', 'pick-cal', days);
    cal.hidden = true;
    make('h3', 'pick-month', cal);
    make('button', 'pick-prev', cal);
    make('button', 'pick-next', cal);
    make('div', 'pick-grid', cal);
    make('ul', 'pick-lists', body);
    make('button', 'pick-back', make('div', 'pick-foot', sheet));
    const row = make('template', 'pick-list-template', box);
    const button = make('button', '', make('li', '', row.content), 'setting');
    ['setting__name', 'setting__state', 'pick-list__here'].forEach(name => make('span', '', button, name));
    make('span', '', make('template', 'pick-mark-template', box).content, 'pick-mark');
    return { box, main, tabs: { focus, agenda } };
  }

  /** Una card come quella di app.js, o (`wide`) quella della settimana, che è tutta un pulsante. `onOpen`: che cosa fa toccandola. */
  function card(item, onOpen, wide) {
    if (wide) {
      const button = make('button', '', null, 'wk-card');
      button.dataset.drag = item.id;
      button.setAttribute('aria-label', 'Modifica: ' + item.title + ', 30 min');
      button.textContent = item.title;
      button.addEventListener('click', onOpen);
      return button;
    }
    const li = make('li', '', null, 'task');
    li.dataset.id = item.id;
    make('button', '', li, 'task__edit').textContent = 'Modifica: ' + item.title;
    make('label', '', li, 'check');
    make('button', '', li, 'task__later');
    li.addEventListener('click', onOpen);
    return li;
  }

  /** js/ui-pick.js avviato sulla pagina finta. `app.commits` conta i salvataggi, che ridisegnano come commit() di app.js. */
  function start(tasks, lists = [CASA, LAVORO, SPESA]) {
    const { box, main, tabs } = fixture();
    const el = id => document.getElementById(id);
    const page = {
      box, main, el, state: { tasks, lists, items: [], stats: P.emptyStats() }, tab: 'focus', wide: false, saves: true, busy: [],
      opened: [], toasts: [], commits: 0, covered: null, unfolded: false, bin: [], lit: []
    };
    const section = (title, items) => {
      const node = make('section', '', null, 'section');
      make('h2', '', make('div', '', node, 'section__header'), 'section__title').textContent = title;
      items.forEach(item => node.append(card(item, () => page.opened.push(item.id))));
      return node;
    };
    page.draw = () => {
      const open = page.state.tasks.filter(item => !item.done);
      const { sections } = T.groupTasks(page.state.tasks, TODAY);
      el('sections').replaceChildren(...sections.filter(part => part.tasks.length).map(part => section(part.title, part.tasks)));
      el('agenda-day-body').replaceChildren(section('Oggi', open.filter(item => item.date === TODAY)));
      el('agenda-unplanned-list').replaceChildren(...open.filter(item => !item.date).map(item => card(item, () => page.opened.push(item.id))));
      el('wk').replaceChildren(...open.filter(item => item.date >= TODAY).map(item => card(item, () => page.opened.push(item.id), true)));
      page.ui.render();
    };
    const close = dialog => {
      if (!dialog.open) return;
      dialog.open = false;
      dialog.dispatchEvent(new Event('close')); // con il tempo virtuale della CI quello vero può non arrivare
    };
    page.ui = UI.init({
      root: main,
      getState: () => page.state,
      stateWith: () => page.state,
      activeTab: () => page.tab,
      isWide: () => page.wide,
      canPick: id => page.state.tasks.some(item => item.id === id && !item.done) && !page.busy.includes(id),
      unfold: open => {
        const before = page.unfolded;
        page.unfolded = open;
        return before;
      },
      cover: on => { page.covered = on; },
      redraw: () => page.draw(),
      commit: (next, stats = page.state.stats) => {
        if (!page.saves) return false;
        page.state = { ...page.state, tasks: next, stats };
        page.commits += 1;
        page.draw();
        return true;
      },
      complete: ids => {
        const { tasks: next, stats, step } = window.Aura.pick.complete(page.state, ids, Date.now());
        if (!step) return null;
        page.state = { ...page.state, tasks: next, stats };
        page.commits += 1;
        page.draw();
        return { step, praise: '+30 punti', duration: 9000 };
      },
      highlight: ids => { page.lit = ids; },
      toBin: removed => page.bin.push(...removed),
      showToast: (text, options = {}) => page.toasts.push({ text: text.replace(/\u00a0/g, ' '), ...options }),
      openSheet: dialog => { dialog.open = true; },
      closeSheet: close,
      setupSheet: (dialog, { onCancel }) => { page.cancel = onCancel; },
      setAutofocus: () => {}
    });
    page.draw();
    page.card = id => Array.from(tabs[page.tab].querySelectorAll('.task, .wk-card')).find(node => (node.dataset.id || node.dataset.drag) === id && !node.closest('[hidden]'));
    page.tap = (id, keys = {}) => page.card(id).dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, ...keys }));
    page.key = (key, more = {}, target = document.body) => {
      const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...more });
      target.dispatchEvent(event);
      return event.defaultPrevented;
    };
    page.begin = () => el('focus-pick').firstElementChild.click();
    page.chosen = () => Array.from(main.querySelectorAll('.is-picked'), node => node.dataset.id || node.dataset.drag).filter((id, i, all) => all.indexOf(id) === i);
    page.count = () => el('pick-count').textContent.replace(/\u00a0/g, ' ');
    page.alls = () => Array.from(el('sections').querySelectorAll('.pick-all'));
    page.get = id => page.state.tasks.find(item => item.id === id);
    page.undo = () => page.toasts[page.toasts.length - 1].onAction();
    page.said = () => page.toasts.map(toast => toast.text);
    return page;
  }

  function pickTest(name, body, { tasks = some, lists } = {}) {
    test('scegliere più attività (pagina): ' + name, () => {
      const page = start(tasks(), lists);
      try {
        return body(page);
      } finally {
        if (page.ui.active()) page.ui.leave();
        page.box.remove();
        document.body.classList.remove('is-picking');
      }
    });
  }

  pickTest('si comincia da due attività in su, dalla riga della scheda aperta; con la settimana, da quella in alto', page => {
    const entries = () => ['focus-pick', 'agenda-pick', 'wide-pick'].filter(id => !page.el(id).hidden);
    assertEqual(entries(), ['focus-pick']);
    page.tab = 'agenda';
    page.draw();
    assertEqual(entries(), ['agenda-pick']);
    page.el('wk').hidden = false;
    page.draw();
    assertEqual(entries(), ['agenda-pick', 'wide-pick'], 'quella del giorno, con la settimana, è dentro una parte nascosta');
    page.tab = 'motivation';
    page.draw();
    assertEqual(entries(), []);
    page.tab = 'focus';
    page.state.tasks = [task('a', TODAY), task('b', TODAY, { done: true })];
    page.draw();
    assertEqual(entries(), [], 'una sola da fare: niente');
  });

  pickTest('le card diventano caselle, con il loro nome; il resto non risponde; con la × torna tutto come prima', page => {
    page.begin();
    const face = page.card('o2').querySelector('.task__edit');
    assertEqual([face.getAttribute('role'), face.getAttribute('aria-checked'), face.getAttribute('aria-label')], ['checkbox', 'false', 'Attività o2, alle 23:59']);
    assert(page.card('o2').querySelector('.check').hasAttribute('inert') && page.card('o2').querySelector('.task__later').hasAttribute('inert'));
    assert(page.el('completed').hasAttribute('inert') && page.el('day-side').hasAttribute('inert'), 'le completate e «La tua giornata» non si scelgono');
    assertEqual([page.covered, page.unfolded, document.body.classList.contains('is-picking')], [true, true, true], 'la barra al posto delle schede, e quelle in ritardo si vedono tutte');
    assertEqual([page.count(), page.el('pick-done').disabled, page.el('pick-bar').getAttribute('aria-hidden')], ['Tocca quelle che vuoi', true, 'false']);
    assert(page.el('focus-pick').hidden, 'la riga da cui si comincia non serve più');
    page.el('pick-close').click();
    assertEqual([page.ui.active(), page.covered, page.unfolded, document.body.classList.contains('is-picking')], [false, false, false, false]);
    assertEqual([page.card('o2').querySelector('.task__edit').getAttribute('role'), page.el('completed').hasAttribute('inert'), page.el('pick-bar').getAttribute('aria-hidden')], [null, false, 'true']);
    page.tap('o2');
    assertEqual(page.opened, ['o2'], 'un tocco apre di nuovo l\'attività');
  });

  pickTest('un tocco sceglie e uno toglie, senza aprire niente; la barra le conta', page => {
    page.begin();
    page.tap('r1');
    page.tap('o1');
    assertEqual([page.chosen(), page.count(), page.opened], [['r1', 'o1'], '2 scelte · 1 h 30 min', []]);
    assert(!page.el('pick-done').disabled && page.card('o1').querySelector('.task__edit').getAttribute('aria-checked') === 'true');
    page.tap('r1');
    assertEqual([page.chosen(), page.count()], [['o1'], '1 scelta · 1 h']);
    page.busy = ['r2'];
    page.tap('r2');
    assertEqual(page.chosen(), ['o1'], 'una che si sta completando non si sceglie');
  });

  pickTest('«Tutte» accanto al titolo prende quelle che mancano, poi è «Nessuna»; dove ce n\'è una sola non c\'è', page => {
    page.state.tasks = page.state.tasks.filter(item => item.id !== 's2');
    page.draw();
    page.begin();
    assertEqual(page.alls().map(button => button.getAttribute('aria-label')), ['Tutte, In ritardo', 'Tutte, Oggi']);
    page.tap('r2');
    page.alls()[0].click();
    assertEqual([page.chosen(), page.alls()[0].textContent, page.alls()[0].getAttribute('aria-label')], [['r1', 'r2'], 'Nessuna', 'Nessuna, In ritardo']);
    page.alls()[1].click();
    page.alls()[0].click();
    assertEqual(page.chosen().sort(), ['o1', 'o2', 'o3'], '«Nessuna» toglie solo quelle della sua sezione');
    page.draw();
    assertEqual([page.alls().length, page.chosen().length], [2, 3], 'dopo un disegno sono ancora due, e le scelte restano');
  });

  pickTest('sul computer: Ctrl e un clic cominciano, le Maiuscole prendono quelle in mezzo, Ctrl+A tutte, Esc smette', page => {
    page.wide = true;
    page.tap('o1');
    assertEqual([page.opened, page.ui.active()], [['o1'], false], 'un clic da solo apre');
    page.tap('r1', { ctrlKey: true });
    assertEqual([page.opened, page.chosen(), page.covered], [['o1'], ['r1'], false], 'la barra laterale resta');
    const order = Array.from(page.el('sections').querySelectorAll('.task'), node => node.dataset.id);
    page.tap(order[3], { shiftKey: true });
    assertEqual(page.chosen(), order.slice(0, 4));
    page.tap(order[1], { metaKey: true });
    assertEqual(page.chosen().length, 3);
    assert(page.key('a', { ctrlKey: true }), 'Ctrl+A non seleziona il testo della pagina');
    assertEqual(page.chosen().length, 7);
    const field = make('input', '', page.main);
    assert(!page.key('Escape', {}, field) && page.ui.active(), 'in un campo i tasti restano i suoi');
    assert(page.key('Escape') && !page.ui.active());
    assert(!page.key('a', { ctrlKey: true }), 'senza scegliere, Ctrl+A è quello del browser');
  });

  pickTest('la card della settimana prende la sua spunta, una volta sola', page => {
    page.wide = true;
    page.tab = 'agenda';
    page.el('wk').hidden = false;
    page.draw();
    page.el('wide-pick').click();
    const node = page.card('o1');
    assertEqual([node.className, node.getAttribute('role'), node.getAttribute('aria-label'), node.querySelectorAll('.pick-mark').length], ['wk-card', 'checkbox', 'Attività o1, 30 min', 1]);
    page.tap('o1');
    page.ui.render();
    assertEqual([page.card('o1').classList.contains('is-picked'), page.card('o1').querySelectorAll('.pick-mark').length, page.opened], [true, 1, []]);
  });

  pickTest('«Fatte» le completa insieme, con la festa nell\'avviso; «Annulla» le rimette', page => {
    const before = page.state;
    page.begin();
    ['r1', 'o3'].forEach(id => page.tap(id));
    page.el('pick-done').click();
    assertEqual([page.get('r1').done, page.get('o3').done, page.ui.active(), page.commits], [true, true, false, 1]);
    assertEqual([page.said(), page.toasts[0].action, page.toasts[0].duration], [['Completate 2 attività · +30 punti'], 'Annulla', 9000]);
    page.undo();
    assertEqual([page.state.tasks, page.state.stats.done, page.lit], [before.tasks, {}, ['r1', 'o3']]);
  });

  pickTest('«Sposta»: i sette giorni, «Senza data» con quelle che si ripetono, e «Annulla»', page => {
    const before = page.state.tasks;
    page.begin();
    ['r1', 'o1', 'o3'].forEach(id => page.tap(id));
    page.el('pick-move').click();
    const days = Array.from(page.el('pick-answers').children).filter(node => !node.id);
    assertEqual([page.el('pick-sheet').open, page.el('pick-title').textContent, days.length, days.map(node => node.dataset.date)], [true, 'Sposta 3 attività', 7, [0, 1, 2, 3, 4, 5, 6].map(day)]);
    assertEqual(Array.from(page.el('pick-none').children, node => node.textContent), ['Senza data', '1 si ripete e resta']);
    days[1].click();
    assertEqual([page.el('pick-sheet').open, page.ui.active(), page.said(), page.lit], [false, false, ['3 attività a domani'], ['r1', 'o1', 'o3']]);
    assertEqual(['r1', 'o1', 'o3', 'o2'].map(id => page.get(id).date), [day(1), day(1), day(1), TODAY]);
    page.undo();
    assertEqual(page.state.tasks, before);
    page.begin();
    ['o3', 'o1'].forEach(id => page.tap(id));
    page.el('pick-move').click();
    page.el('pick-none').click();
    assertEqual([page.said()[1], page.get('o1').date, page.get('o3').date], ['1 attività senza data', null, TODAY]);
  });

  pickTest('«In cima» (P-020, passo 20.3): prima delle altre, nell\'ordine in cui si toccano; con un\'ora restano dove sono', page => {
    const before = page.state.tasks;
    const first = page.el('pick-top');
    const order = () => T.groupTasks(page.state.tasks, TODAY).sections.find(section => section.key === 'today').tasks.map(task => task.id);
    assertEqual(order(), ['o2', 'o1', 'o3']);
    page.begin();
    ['o3', 'o1', 'o2'].forEach(id => page.tap(id));
    page.el('pick-move').click();
    assertEqual([first.hidden, first.querySelector('.catchup-answer__note').textContent.replace(/\u00a0/g, ' ')], [false, 'prima delle altre di oggi · 1 ha un\'ora e resta']);
    first.click();
    assertEqual([order(), page.el('pick-sheet').open, page.ui.active(), page.said().map(text => text.replace(/\u00a0/g, ' ')), page.lit],
      [['o2', 'o3', 'o1'], false, false, ['2 attività in cima · 1 resta alla sua ora'], ['o1', 'o3']]);
    page.undo();
    assertEqual(page.state.tasks, before);
    page.begin();
    page.tap('o2');
    page.el('pick-move').click();
    assert(first.hidden, 'solo con un\'ora: «In cima» non c\'è');
  });

  pickTest('«Altro giorno» apre il calendario; Esc e «Indietro» tornano ai giorni, e un giorno le sposta', page => {
    page.begin();
    page.tap('s1');
    page.el('pick-move').click();
    page.el('pick-other').click();
    assertEqual([page.el('pick-answers').hidden, page.el('pick-cal').hidden, page.el('pick-foot').hidden], [true, false, false]);
    page.cancel();
    assertEqual([page.el('pick-sheet').open, page.el('pick-answers').hidden, page.el('pick-foot').hidden], [true, false, true], 'Esc: indietro di un passo');
    page.el('pick-other').click();
    page.el('pick-back').click();
    assert(!page.el('pick-answers').hidden);
    page.el('pick-other').click();
    page.el('pick-next').click();
    const choice = page.el('pick-grid').querySelector('.cal__day[data-date]:not(:disabled)');
    choice.click();
    assertEqual([page.get('s1').date, page.el('pick-sheet').open, page.commits], [choice.dataset.date, false, 1]);
    page.begin();
    page.tap('s2');
    page.el('pick-move').click();
    assert(!page.el('pick-answers').hidden, 'il foglio riparte dai giorni');
    page.cancel();
    assert(!page.el('pick-sheet').open && page.ui.active(), 'Esc sui giorni chiude il foglio, e si continua a scegliere');
  });

  pickTest('«Lista»: le liste con quello che hanno, la spunta dove sono già tutte; se sono già lì si continua a scegliere', page => {
    page.begin();
    ['r2', 'o1'].forEach(id => page.tap(id));
    page.el('pick-list').click();
    const rows = () => Array.from(page.el('pick-lists').querySelectorAll('button'));
    const read = button => [button.dataset.list, button.querySelector('.setting__name').textContent, button.querySelector('.setting__state').textContent, button.querySelector('.pick-list__here').hidden];
    assertEqual(rows().map(read), [['casa', 'Casa <b>', '3 da fare', false], ['lavoro', 'Lavoro', 'Niente da fare', true], ['spesa', 'Spesa', 'Niente da spuntare', true], ['', 'Nessuna lista', '', true]]);
    assertEqual(page.el('pick-title').textContent, 'Metti 2 attività in…');
    rows()[0].click();
    assertEqual([page.said(), page.ui.active(), page.commits, page.chosen()], [['Sono già lì'], true, 0, ['r2', 'o1']]);
    page.el('pick-list').click();
    rows()[1].click();
    assertEqual([page.said()[1], page.get('r2').list, page.get('o1').list], ['2 attività in «Lavoro»', 'lavoro', 'lavoro']);
    page.undo();
    assertEqual([page.get('r2').list, page.get('o1').list], ['casa', 'casa']);
    page.begin();
    ['r2', 'o1'].forEach(id => page.tap(id));
    page.el('pick-list').click();
    rows()[3].click();
    assertEqual([page.said()[2], page.get('r2').list || null], ['2 attività senza lista', null]);
  });

  pickTest('senza liste «Lista» non c\'è', page => {
    page.begin();
    assert(page.el('pick-list').hidden && !page.el('pick-move').hidden);
  }, { lists: [] });

  pickTest('«Elimina»: tutte tra le eliminate di recente, con il loro posto; «Annulla» le rimette', page => {
    const before = page.state.tasks;
    page.begin();
    ['o3', 'r2'].forEach(id => page.tap(id));
    page.el('pick-remove').click();
    assertEqual([page.state.tasks.length, page.bin.map(({ task: { id }, index }) => [id, index])], [5, [['o3', 4], ['r2', 1]]]);
    assertEqual(page.said(), ['Eliminate 2 attività · 1 non si ripete più']);
    page.undo();
    assertEqual(page.state.tasks, before);
  });

  pickTest('se non si può salvare non dice niente: l\'ha già detto il salvataggio', page => {
    page.begin();
    page.tap('r1');
    page.saves = false;
    page.el('pick-remove').click();
    assertEqual([page.toasts, page.bin, page.state.tasks.length], [[], [], 7]);
  });

  pickTest('quello che sparisce non è più scelto; quando non resta niente si smette da soli, anche con il foglio aperto', page => {
    page.begin();
    ['r1', 'o1'].forEach(id => page.tap(id));
    page.state = { ...page.state, tasks: page.state.tasks.filter(item => item.id !== 'r1') };
    page.draw();
    assertEqual([page.count(), page.chosen()], ['1 scelta · 1 h', ['o1']]);
    page.el('pick-move').click();
    page.state = { ...page.state, tasks: page.state.tasks.filter(item => item.id !== 'o1') };
    page.draw();
    assertEqual([page.el('pick-sheet').open, page.ui.active(), page.count()], [false, true, 'Tocca quelle che vuoi'], 'il foglio non ha più di che parlare');
    page.state = { ...page.state, tasks: [] };
    page.draw();
    assertEqual([page.ui.active(), page.covered, page.unfolded], [false, false, false]);
  });

  pickTest('smettendo, il fuoco resta sulla card, o torna da dove si è cominciato', page => {
    const button = page.el('focus-pick').firstElementChild;
    page.begin();
    assertEqual(document.activeElement.getAttribute('role'), 'checkbox', 'cominciando, il fuoco è su una card');
    page.card('o1').querySelector('.task__edit').focus();
    assert(page.key('Escape', {}, document.activeElement));
    assert(document.activeElement === page.card('o1').querySelector('.task__edit'), 'la card è stata ridisegnata, e il fuoco è su quella nuova');
    page.begin();
    page.el('pick-close').focus();
    page.el('pick-close').click();
    assert(document.activeElement === button, 'era nella barra: torna alla riga');
  });
})();
