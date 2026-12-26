/*
 * Test del foglio «Rimettiamoci in pari» nella pagina (js/ui-catchup.js, P-014 passo 14.2; specifica in docs/in-pari.md): il
 * pulsante «Sistemale», le risposte, «Altro giorno», «Indietro», «Tutte a oggi», «Sei in pari», quello che cambia altrove e la
 * chiusura a metà. Con un foglio finto che ha gli stessi id di quello vero, e l'orologio finto di ctx.now().
 */
(function () {
  'use strict';

  const { test, assert, assertEqual } = window.AuraTest;
  const { catchUpUI: UI, points: P, tasks: T } = window.Aura;

  const TODAY = '2026-12-17'; // giovedì; «adesso» sono le 10
  const WORK = { id: 'l-lavoro', name: 'Lavoro <b>', color: 'blue', createdAt: 1 };
  const PARTS = [
    ['h2', 'catchup-title'], ['p', 'catchup-live'], ['div', 'body'], ['div', 'catchup-ask', 'body'], ['p', 'catchup-count', 'catchup-ask'],
    ['span', 'catchup-fill', 'catchup-ask'], ['p', 'catchup-last', 'catchup-ask'], ['div', 'catchup-card', 'catchup-ask'], ['h3', 'catchup-task', 'catchup-card'],
    ['p', 'catchup-memo', 'catchup-card'], ['span', 'catchup-memo-text', 'catchup-memo'], ['p', 'catchup-when', 'catchup-card'], ['span', 'catchup-duration', 'catchup-card'],
    ['span', 'catchup-repeat', 'catchup-card'], ['span', 'catchup-repeat-text', 'catchup-repeat'], ['span', 'catchup-list', 'catchup-card'], ['span', 'catchup-list-name', 'catchup-list'],
    ['p', 'catchup-question', 'catchup-ask'], ['div', 'catchup-answers', 'catchup-ask'], ['button', 'catchup-other', 'catchup-answers', 'other'], ['button', 'catchup-none', 'catchup-answers', 'none'],
    ['button', 'fatta', 'catchup-answers', 'done'], ['button', 'elimina', 'catchup-answers', 'remove'], ['div', 'catchup-cal', 'catchup-ask'], ['h3', 'catchup-month', 'catchup-cal'],
    ['button', 'catchup-prev', 'catchup-cal'], ['button', 'catchup-next', 'catchup-cal'], ['div', 'catchup-grid', 'catchup-cal'], ['div', 'catchup-end', 'body'], ['p', 'catchup-praise', 'catchup-end'],
    ['p', 'catchup-sum', 'catchup-end'], ['p', 'catchup-today', 'catchup-end'], ['p', 'catchup-elsewhere', 'catchup-end'], ['button', 'catchup-organize'], ['button', 'catchup-back'],
    ['button', 'catchup-all'], ['button', 'catchup-done']
  ];

  const task = (id, date, fields = {}) => ({
    id, title: id, duration: 30, energy: 'medium', date, time: null, done: false, createdAt: 1, completedAt: null, pointsAwarded: null, repeat: null, seriesId: null, ...fields
  });
  /** Quattro in ritardo (una con l'ora e la nota, una di «Lavoro», una che si ripete) e una di oggi. */
  const some = () => [
    task('Idraulico', '2026-12-13', { time: '09:30', note: 'Il rubinetto <i>\nanche il bagno', duration: 15 }), task('Report', '2026-12-14', { list: WORK.id }),
    task('Pastiglia', '2026-12-15', { repeat: { every: 'week', days: [2] }, seriesId: 'Pastiglia' }), task('Pacco', '2026-12-16', { time: '17:00' }), task('Spesa', TODAY)
  ];

  function start(tasks) {
    const sheet = document.createElement('dialog');
    sheet.id = 'catchup-sheet';
    document.body.appendChild(sheet);
    const page = { sheet, state: { tasks, stats: P.emptyStats(), lists: [WORK] }, toasts: [], calls: [], commits: 0, now: new Date(2026, 11, 17, 10).getTime() };
    const lines = button => ['catchup-answer__label', 'catchup-answer__note'].forEach(name => {
      const span = document.createElement('span');
      span.className = name;
      button.appendChild(span);
    });
    PARTS.forEach(([tag, id, parent, answer]) => {
      const node = document.createElement(tag);
      node.id = id;
      if (id === 'body') node.className = 'sheet__body';
      if (tag === 'h2') node.tabIndex = -1;
      if (answer) node.dataset.answer = answer;
      if (id === 'catchup-other') {
        page.days = [0, 1, 2, 3].map(() => {
          const day = document.createElement('button');
          day.dataset.answer = 'day';
          lines(day);
          page[parent].appendChild(day);
          return day;
        });
      }
      if (id === 'catchup-none') lines(node);
      (parent ? page[parent] : sheet).appendChild(node);
      page[id] = node;
    });
    // Come commit() di app.js: cambia lo stato e poi chiama refresh()
    const commit = (nextTasks, stats = page.state.stats) => {
      page.state = { ...page.state, tasks: nextTasks, stats };
      page.commits += 1;
      page.ui.refresh();
    };
    const close = () => {
      page.calls.push('chiude');
      page.close();
    };
    page.ui = UI.init({
      getState: () => page.state,
      commit,
      complete: id => {
        const result = P.setDone(page.state, id, true, page.now);
        commit(result.tasks, result.stats);
        return { id, points: result.points, next: result.next, praise: page.praise || '' };
      },
      uncomplete: (from, { id, next }) => {
        page.calls.push('uncomplete ' + id);
        const without = next ? from.tasks.filter(t => t.id !== next.id) : from.tasks;
        return P.setDone({ ...from, tasks: without }, id, false, page.now);
      },
      focusTaskId: () => null,
      openOrganize: () => page.calls.push('organizza'),
      greet: () => page.calls.push('saluta'),
      showToast: (text, options) => page.toasts.push({ text, ...options }),
      openSheet: dialog => { dialog.open = true; },
      closeSheet: () => close(),
      setupSheet: (dialog, options) => {
        page.cancel = options.onCancel;
        page['catchup-done'].addEventListener('click', close); // data-close, nella pagina vera
      },
      setAutofocus: (dialog, target) => { page.focused = target.id; },
      now: () => page.now
    });
    page.close = () => {
      sheet.open = false;
      sheet.dispatchEvent(new Event('close')); // con il tempo virtuale della CI quello vero può non arrivare
    };
    page.wait = (ms = 1000) => { page.now += ms; };
    page.tap = target => {
      page.wait();
      (typeof target === 'string' ? page[target] : target).click();
    };
    page.text = id => (page[id].closest('[hidden]') ? null : page[id].textContent.replace(/\u00a0/g, ' '));
    page.get = id => page.state.tasks.find(t => t.id === id);
    page.date = id => page.get(id).date;
    page.at = () => page.text('catchup-count') + ' ' + page.text('catchup-task');
    page.labels = button => Array.from(button.querySelectorAll('span'), span => span.textContent).join(' / ');
    page.day = date => page['catchup-grid'].querySelector('.cal__day[data-date="' + date + '"]');
    page.key = (key, target, extra = {}) => {
      const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...extra });
      target.dispatchEvent(event);
      return event.defaultPrevented;
    };
    return page;
  }

  function catchUpTest(name, body, { tasks = some, open = true, list = null } = {}) {
    test('in pari (pagina): ' + name, () => {
      const page = start(tasks());
      try {
        if (open) page.ui.open(list);
        body(page);
      } finally {
        page.sheet.remove();
      }
    });
  }

  test('in pari (pagina): «Sistemale» c\'è da due attività in ritardo', () => {
    const page = start([]);
    try {
      assertEqual([page.ui.button(0), page.ui.button(1)], [null, null]);
      const button = page.ui.button(7);
      assertEqual([button.className, button.textContent, button.getAttribute('aria-label')], ['catchup-btn', 'Sistemale', 'Sistemale: 7 attività in ritardo, una alla volta']);
      page.ui.open();
      assert(!page.sheet.open, 'senza niente in ritardo il foglio non si apre');
    } finally {
      page.sheet.remove();
    }
  });

  catchUpTest('si apre sulla più vecchia, con quello che serve per decidere', page => {
    assertEqual([page.sheet.open, page.focused, page.text('catchup-title')], [true, 'catchup-title', 'Rimettiamoci in pari']);
    assertEqual([page.at(), page.text('catchup-memo-text'), page.text('catchup-when'), page.text('catchup-duration')],
      ['1 di 4 Idraulico', 'Il rubinetto <i>', 'Era per dom 13 alle 09:30 · 4 giorni fa', '15 min'], 'la nota è testo, non HTML');
    assertEqual([page.text('catchup-repeat-text'), page.text('catchup-list-name'), page.text('catchup-last'), page.text('catchup-question')], [null, null, 'Puoi fermarti quando vuoi.', 'Quando la fai?']);
    assertEqual(page.days.map(page.labels), ['Oggi / 1 attività', 'Domani / libero', 'Sab 19 / libero', 'Lun 21 / libero']);
    assertEqual(page.days[2].getAttribute('aria-label'), 'Sabato 19 dicembre, libero');
    assertEqual([page.labels(page['catchup-none']), page['catchup-cal'].hidden, page['catchup-end'].hidden], ['Senza data / ', true, true]);
    assertEqual([page['catchup-back'].getAttribute('aria-disabled'), page.text('catchup-all'), page['catchup-organize'].hidden, page['catchup-done'].hidden], ['true', 'Tutte a oggi (4)', true, true]);
  });

  catchUpTest('ogni risposta si salva subito e si passa a quella dopo', page => {
    page.tap(page.days[1]);
    assertEqual([page.date('Idraulico'), page.get('Idraulico').time, page.commits], ['2026-12-18', '09:30', 1]);
    assertEqual([page.at(), page.text('catchup-last'), page.labels(page.days[1])], ['2 di 4 Report', 'Per domani · Idraulico', 'Domani / 1 attività']);
    assertEqual(page.text('catchup-live'), 'Idraulico: per domani. 2 di 4: Report. Era per lunedì 14 dicembre, 3 giorni fa, 30 min, lista Lavoro <b>.');
    assertEqual([page.text('catchup-list-name'), page['catchup-list'].dataset.color, page['catchup-memo'].hidden], ['Lavoro <b>', 'blue', true]);
    assertEqual(page['catchup-fill'].style.transform, 'scaleX(0.25)');
    page.tap('catchup-none');
    assertEqual([page.date('Report'), page.text('catchup-last')], [null, 'Senza data · Report']);
    assertEqual([page.at(), page.text('catchup-repeat-text'), page.labels(page['catchup-none'])], ['3 di 4 Pastiglia', 'Ogni martedì', 'Salta questa volta / torna martedì']);
    page.tap('catchup-none');
    assertEqual([page.date('Pastiglia'), page.text('catchup-last')], ['2026-12-22', 'Saltata, torna martedì · Pastiglia']);
    assertEqual([page.at(), page['catchup-all'].hidden], ['4 di 4 Pacco', true], 'per una sola, «Oggi» basta');
    page.tap('elimina');
    assertEqual([page.get('Pacco'), page.commits, page.text('catchup-title')], [undefined, 4, 'Sei in pari']);
  });

  catchUpTest('il secondo tocco di un doppio tocco non risponde all\'attività dopo', page => {
    page['catchup-answers'].querySelector('button').click();
    assertEqual(page.commits, 0, 'nemmeno quello che ha aperto il foglio');
    page.tap(page.days[0]);
    page.days[0].click();
    page.wait(300);
    page.days[0].click();
    page['catchup-back'].click();
    assertEqual([page.commits, page.at()], [1, '2 di 4 Report']);
    page.wait(100);
    page.days[0].click();
    assertEqual([page.commits, page.at()], [2, '3 di 4 Pastiglia']);
    assertEqual([page.key('Enter', page.days[0], { repeat: true }), page.key('Enter', page.days[0])], [true, false], 'Invio tenuto premuto vale una volta sola');
  });

  catchUpTest('«Indietro» rimette l\'attività com\'era e la richiede', page => {
    const before = page.state;
    page.tap('catchup-back');
    assertEqual([page.commits, page.at()], [0, '1 di 4 Idraulico'], 'all\'inizio non fa niente');
    page.tap(page.days[0]);
    page.tap('elimina');
    assertEqual([page.get('Idraulico').time, page.text('catchup-last')], [null, 'Eliminata · Report'], 'le 9:30 di oggi sono già passate');
    page.tap('catchup-back');
    assertEqual([page.at(), page.text('catchup-last'), page.text('catchup-live').split('.')[0]], ['2 di 4 Report', 'Per oggi, senza ora · Idraulico', '2 di 4: Report']);
    page.tap('catchup-back');
    assertEqual([page.at(), page.text('catchup-last'), page['catchup-back'].getAttribute('aria-disabled')], ['1 di 4 Idraulico', 'Puoi fermarti quando vuoi.', 'true']);
    assertEqual(page.state.tasks, before.tasks, 'tutte com\'erano');
  });

  catchUpTest('«Indietro» lascia stare un\'attività cambiata nel frattempo', page => {
    page.tap(page.days[1]);
    page.state = { ...page.state, tasks: page.state.tasks.filter(t => t.id !== 'Idraulico') }; // eliminata da un altro dispositivo
    page.tap('catchup-back');
    assertEqual([page.commits, page.at(), page.text('catchup-last')], [1, '1 di 3 Report', 'È cambiata nel frattempo e resta com\'è · Idraulico']);
  });

  catchUpTest('«Già fatta» dà i punti, e «Indietro» li toglie', page => {
    page.tap('fatta');
    const points = page.get('Idraulico').pointsAwarded;
    assertEqual([page.get('Idraulico').done, page.state.stats.totalPoints, page.text('catchup-last')], [true, points, 'Già fatta, +' + points + ' punti · Idraulico']);
    page.praise = '🎉 7 giorni di fila! · +20 punti';
    page.tap('fatta');
    assertEqual([page.at(), page.text('catchup-last')], ['3 di 4 Pastiglia', '🎉 7 giorni di fila! · +20 punti']);
    page.tap('catchup-back');
    page.tap('catchup-back');
    assertEqual([page.calls, page.state.stats.totalPoints, page.at()], [['uncomplete Report', 'uncomplete Idraulico'], 0, '1 di 4 Idraulico']);
    page.tap('fatta');
    page.tap('catchup-all');
    assertEqual([page.text('catchup-praise'), page.text('catchup-sum')], ['🎉 7 giorni di fila! · +20 punti', '3 per oggi e 1 già fatta.'], 'la festa si vede anche alla fine');
  });

  catchUpTest('«Altro giorno»: il calendario, da oggi in poi', page => {
    page.tap('catchup-other');
    assertEqual([page.text('catchup-question'), page.text('catchup-month'), page['catchup-answers'].hidden, page['catchup-all'].hidden], ['Quale giorno?', 'Dicembre 2026', true, true]);
    assertEqual([page['catchup-prev'].getAttribute('aria-disabled'), page['catchup-back'].getAttribute('aria-disabled')], ['true', 'false']);
    assertEqual([page.day('2026-12-16').getAttribute('aria-disabled'), page.day(TODAY).hasAttribute('aria-disabled'), page.day(TODAY).tabIndex], ['true', false, 0]);
    page.day('2026-12-24').click();
    assertEqual(page.commits, 0, 'il secondo tocco non sceglie il giorno sotto il dito');
    page.tap(page.day('2026-12-16'));
    page.tap('catchup-prev');
    assertEqual([page.commits, page.text('catchup-month')], [0, 'Dicembre 2026'], 'indietro nel tempo non si va');
    page.tap('catchup-next');
    assertEqual([page.text('catchup-month'), page['catchup-prev'].getAttribute('aria-disabled')], ['Gennaio 2027', 'false']);
    page.tap(page.day('2027-01-08'));
    assertEqual([page.date('Idraulico'), page.at(), page['catchup-answers'].hidden, page['catchup-cal'].hidden], ['2027-01-08', '2 di 4 Report', false, true]);
    assertEqual([page.text('catchup-last'), document.activeElement === page['catchup-other']], ['Per ven 8 gen · Idraulico', true], 'il fuoco torna su «Altro giorno»');
    page.tap('catchup-other');
    page.tap('catchup-back');
    assertEqual([page.commits, page.at(), page['catchup-answers'].hidden], [1, '2 di 4 Report', false], '«Indietro» chiude solo il calendario');
    page.tap('catchup-other');
    page.cancel();
    assertEqual([page.sheet.open, page['catchup-answers'].hidden], [true, false], 'e così Esc');
    page.cancel();
    assert(!page.sheet.open, 'dalle risposte, Esc chiude');
  });

  catchUpTest('«Altro giorno»: le frecce della tastiera', page => {
    page.tap('catchup-other');
    const press = key => page.key(key, document.activeElement);
    assertEqual([document.activeElement.dataset.date, press('ArrowLeft'), document.activeElement.dataset.date], [TODAY, true, TODAY], 'prima di oggi non si va');
    press('ArrowDown');
    press('ArrowRight');
    assertEqual([document.activeElement.dataset.date, page.day('2026-12-25').tabIndex, page.day(TODAY).tabIndex], ['2026-12-25', 0, -1]);
    press('ArrowDown');
    assertEqual([page.text('catchup-month'), document.activeElement.dataset.date], ['Gennaio 2027', '2027-01-01'], 'il mese segue il fuoco');
    press('ArrowUp');
    assertEqual([page.text('catchup-month'), document.activeElement.dataset.date, press('Tab')], ['Dicembre 2026', '2026-12-25', false]);
  });

  catchUpTest('«Tutte a oggi» e «Sei in pari»', page => {
    page.tap(page.days[2]);
    page.tap('catchup-all');
    assertEqual(['Report', 'Pastiglia', 'Pacco'].map(page.date), [TODAY, TODAY, TODAY]);
    assertEqual([page.text('catchup-title'), page.text('catchup-sum'), page.text('catchup-today'), page.text('catchup-elsewhere')],
      ['Sei in pari', '3 per oggi e 1 per i prossimi giorni.', 'Oggi hai 4 attività, 2 h in tutto.', null]);
    assertEqual([page['catchup-ask'].hidden, page['catchup-all'].hidden, page['catchup-organize'].hidden, page['catchup-done'].hidden, page.text('catchup-back')], [true, true, false, false, '']);
    assertEqual([document.activeElement.id, page.calls], ['catchup-title', ['saluta']], 'il fuoco va sul titolo e Aura saluta');
    assertEqual(page.text('catchup-live'), '3 per oggi e 1 per i prossimi giorni. Oggi hai 4 attività, 2 h in tutto.');
    page['catchup-done'].click();
    assert(page.sheet.open, 'il secondo tocco non chiude quello che è appena arrivato');
    page.tap('catchup-back');
    assertEqual([page.at(), page.text('catchup-title'), page.date('Pacco'), page.date('Idraulico')], ['2 di 4 Report', 'Rimettiamoci in pari', '2026-12-16', '2026-12-19']);
    page.tap('catchup-all');
    page.tap('catchup-organize');
    assertEqual([page.calls.slice(-2), page.sheet.open, page.toasts], [['chiude', 'organizza'], false, []], 'dalla fine nessun avviso');
  });

  catchUpTest('alla fine «Organizza la giornata» c\'è solo se c\'è qualcosa da mettere in fila', page => {
    page.tap(page.days[1]);
    page.tap(page.days[1]);
    assertEqual([page.text('catchup-sum'), page.text('catchup-today'), page['catchup-organize'].hidden], ['2 per i prossimi giorni.', null, true]);
    page.tap('catchup-done');
    assertEqual([page.sheet.open, page.calls], [false, ['saluta', 'chiude']]);
  }, { tasks: () => some().slice(0, 2) });

  catchUpTest('con una lista scelta solo le sue, e alla fine quante ne restano fuori', page => {
    assertEqual([page.at(), page.text('catchup-all')], ['1 di 1 Report', null]);
    page.tap(page.days[0]);
    assertEqual(page.text('catchup-elsewhere'), 'Fuori da «Lavoro <b>» ne restano 3 in ritardo.');
  }, { list: WORK });

  catchUpTest('quello che cambia altrove', page => {
    const elsewhere = tasks => {
      page.state = { ...page.state, tasks };
      page.ui.refresh();
    };
    page.tap('catchup-other');
    elsewhere(page.state.tasks.map(t => (t.id === 'Report' ? { ...t, title: 'Report nuovo' } : t)));
    assertEqual([page.at(), page['catchup-cal'].hidden], ['1 di 4 Idraulico', false], 'un\'altra attività: il calendario resta');
    elsewhere(T.updateTask(page.state.tasks, 'Idraulico', { ...T.editableFields(page.get('Idraulico')), date: '2026-12-20' }).tasks.concat(task('Arrivata', '2026-12-01')));
    assertEqual([page.at(), page['catchup-cal'].hidden, document.activeElement.id], ['1 di 4 Report nuovo', true, 'catchup-title'], 'era per quella di prima: si chiude');
    assertEqual(page.text('catchup-live').split('.')[0], '1 di 4: Report nuovo');
    page.tap(page.days[0]);
    page.tap(page.days[0]);
    page.tap(page.days[0]);
    assertEqual(page.at(), '4 di 4 Arrivata', 'quella arrivata intanto è in fondo');
    elsewhere(page.state.tasks.filter(t => t.id !== 'Arrivata'));
    assertEqual([page.text('catchup-title'), page.text('catchup-sum'), page['catchup-back'].hidden], ['Sei in pari', '3 per oggi.', false]);
    elsewhere(page.state.tasks.concat(task('Tardi', '2026-12-01')));
    assertEqual(page.text('catchup-title'), 'Sei in pari', 'alla fine resta così finché non si torna indietro');
  });

  catchUpTest('finite tutte da un\'altra parte: niente da annullare', page => {
    page.state = { ...page.state, tasks: [] };
    page.ui.refresh();
    assertEqual([page.text('catchup-title'), page.text('catchup-sum'), page.text('catchup-today'), page['catchup-back'].hidden], ['Sei in pari', null, null, true]);
  });

  catchUpTest('chiudere a metà: quelle sistemate restano, e «Annulla» le rimette tutte', page => {
    const before = page.state;
    page.tap(page.days[1]);
    page.tap('fatta');
    page.tap('catchup-none');
    page.close();
    const [toast] = page.toasts;
    assertEqual([page.toasts.length, toast.text, toast.action, page.date('Idraulico')], [1, 'Sistemate 3 attività · ne resta 1', 'Annulla', '2026-12-18']);
    const { commits } = page;
    toast.onAction();
    assertEqual([page.commits - commits, page.state.stats.totalPoints], [1, 0], 'in un colpo solo, con i punti');
    assertEqual(page.state.tasks.map(t => [t.id, t.date, t.time, t.done, t.repeat]), before.tasks.map(t => [t.id, t.date, t.time, t.done, t.repeat]));
    page.wait();
    page.ui.open();
    assertEqual([page.at(), page.text('catchup-last')], ['1 di 4 Idraulico', 'Puoi fermarti quando vuoi.'], 'si ricomincia da capo');
    page.close();
    assertEqual(page.toasts.length, 1, 'senza risposte nessun avviso');
  });

  catchUpTest('il fuoco, chiudendo, va su «Sistemale» se c\'è', page => {
    const button = page.ui.button(4);
    document.body.appendChild(button);
    try {
      page['catchup-title'].focus();
      page.close();
      assert(document.activeElement === button);
      const field = document.createElement('input');
      document.body.appendChild(field);
      page.ui.open();
      field.focus();
      page.close();
      assert(document.activeElement === field, 'se il fuoco è già altrove, resta lì');
      field.remove();
    } finally {
      button.remove();
    }
  });
})();
