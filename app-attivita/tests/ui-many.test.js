/*
 * Test del foglio «Più attività» nella pagina (js/ui-many.js, P-014 passo 14.4; specifica in docs/piu-attivita.md): le righe
 * capite mentre si scrive, il giorno e la lista di chi non li dice, la ×, le frecce, che cosa si aggiunge, e l'elenco che
 * resta o se ne va chiudendo. Con un foglio finto che ha gli stessi id di quello vero. Come si legge un elenco è in many.test.js.
 */
(function () {
  'use strict';

  const { test, assert, assertEqual } = window.AuraTest;
  const { utils, manyUI: UI } = window.Aura;

  const DOT = '\u00a0· ';
  const CASA = { id: 'l-casa', name: 'Casa', color: 'orange', createdAt: 1 };
  const LAVORO = { id: 'l-lavoro', name: 'Lavoro <b>', color: 'blue', createdAt: 2 };
  const REST = 'Scrivile come le diresti, o incolla un elenco.';
  const NONE = 'Senza data' + DOT + '30 min';
  const PARTS = [
    ['header', 'testa'], ['h2', 'many-title', 'testa'], ['div', 'many-body'], ['textarea', 'many-text', 'many-body'], ['p', 'many-error', 'many-body'],
    ['p', 'many-hint', 'many-body'], ['span', 'many-legend', 'many-body'], ['div', 'many-days', 'many-body'], ['button', 'none', 'many-days'],
    ['button', 'today', 'many-days'], ['button', 'tomorrow', 'many-days'], ['span', 'many-day', 'many-days'], ['span', 'many-day-label', 'many-day'],
    ['input', 'many-date', 'many-day'], ['div', 'many-lists', 'many-body'], ['section', 'many-read', 'many-body'], ['div', 'many-found', 'many-read'],
    ['ul', 'many-list', 'many-found'], ['p', 'many-last', 'many-found'], ['p', 'many-ticked', 'many-found'], ['p', 'many-alerts', 'many-found'],
    ['ul', 'many-tips', 'many-read'], ['li', 'many-tip-list', 'many-tips'], ['span', 'consiglio', 'many-tip-list'], ['footer', 'piede'],
    ['button', 'aggiungi', 'piede'], ['span', 'many-submit-text', 'aggiungi']
  ];

  function el(tag, cls, ...children) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    children.forEach(child => node.appendChild(child));
    return node;
  }

  /** Come il modello #many-row-template di index.html. */
  function rowTemplate() {
    const template = document.createElement('template');
    const mark = el('span', 'many-row__list list-mark', el('span', 'many-row__name'));
    const meta = el('span', 'many-row__meta', el('span', 'many-row__how'), mark, el('span', 'many-row__missing'));
    const main = el('button', 'many-row__main', el('span', 'many-row__title'), meta);
    const remove = el('button', 'icon-btn many-row__remove');
    [main, remove].forEach(button => { button.type = 'button'; button.tabIndex = -1; });
    template.content.appendChild(el('li', 'many-row', main, remove));
    template.id = 'many-row-template';
    return template;
  }

  /** Il foglio finto e quello che app.js farebbe: `page.added` sono gli elenchi salvati, `page.toasts` gli avvisi. */
  function start({ lists = [CASA, LAVORO], tasks = [] } = {}) {
    const root = el('div');
    const page = { root, lists, tasks, added: [], toasts: [], back: 0, note: '', closed: 0, changes: 0 };
    const openText = el('span');
    openText.id = 'many-open-text';
    const sheet = el('dialog', 'sheet');
    sheet.id = 'many-sheet';
    const form = el('form');
    form.id = 'many-form';
    PARTS.forEach(([tag, id, parent]) => {
      const node = document.createElement(tag);
      node.id = id;
      if (tag === 'button') node.type = id === 'aggiungi' ? 'submit' : 'button';
      if (['none', 'today', 'tomorrow'].includes(id)) node.dataset.day = id;
      if (tag === 'h2') node.tabIndex = -1;
      if (id === 'many-date') node.type = 'date';
      if (id === 'many-found') node.hidden = true;
      (parent ? page[parent] : form).appendChild(node);
      page[id] = node;
    });
    sheet.appendChild(form);
    [openText, sheet, rowTemplate()].forEach(node => root.appendChild(node));
    document.body.appendChild(root);
    Object.assign(page, { sheet, form, text: page['many-text'], open: openText });
    // L'evento «close» di un dialog può non arrivare con il tempo finto della CI: lo si manda qui, come arriverebbe
    const shut = () => {
      sheet.close();
      sheet.dispatchEvent(new Event('close'));
    };
    page.ui = UI.init({
      getTasks: () => page.tasks,
      getLists: () => page.lists,
      add: (tasks, text) => page.added.push({ tasks, text }),
      alertNote: () => page.note,
      onChange: () => { page.changes++; },
      showToast: (text, options) => page.toasts.push({ text, ...options }),
      openSheet: node => node.showModal(),
      closeSheet: () => { page.closed++; }, // chiude sfumando: finché non è finito il foglio è ancora aperto
      setupSheet: () => {},
      setAutofocus: (node, target) => { page.autofocus = target.id; }
    });
    return Object.assign(page, {
      close: shut,
      write(text, at = text.length) {
        page.text.value = text;
        page.text.setSelectionRange(at, at);
        page.text.dispatchEvent(new Event('input', { bubbles: true }));
      },
      nodes: () => Array.from(page['many-list'].children),
      /** Le righe come si vedono: «# titolo», «? riga persa», «titolo | come | lista». */
      rows: () => page.nodes().map(node => {
        const says = name => node.querySelector('.many-row__' + name).textContent;
        if (node.classList.contains('many-row--title')) return '# ' + says('title');
        const parts = [says('title'), says('how'), node.querySelector('.many-row__list').hidden ? '' : says('name'), says('missing')];
        return (node.classList.contains('many-row--lost') ? '? ' : '') + parts.filter(Boolean).join(' | ');
      }),
      hint: () => page['many-hint'].textContent,
      button: () => page['many-submit-text'].textContent,
      error: () => (page['many-error'].hidden ? '' : page['many-error'].textContent),
      pressed: parent => Array.from(page[parent].querySelectorAll('[aria-pressed="true"]'), chip => chip.dataset.day || chip.textContent),
      remover: at => page.nodes()[at].lastElementChild,
      main: at => page.nodes()[at].firstElementChild,
      list: name => Array.from(page['many-lists'].children).find(chip => chip.textContent === name),
      /** L'elemento con il fuoco: «0» la prima riga, «0×» la sua ×, altrimenti l'id. */
      focus() {
        const at = page.nodes().findIndex(node => node.contains(document.activeElement));
        return at === -1 ? document.activeElement.id : at + (document.activeElement.matches('.many-row__remove') ? '×' : '');
      },
      submit: () => page.form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    });
  }

  const press = (node, key, more = {}) => {
    const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...more });
    node.dispatchEvent(event);
    return event;
  };

  /** Una prova con il foglio finto, che si toglie comunque alla fine. */
  const manyTest = (name, run, options) => test('più attività, il foglio: ' + name, () => {
    const page = start(options);
    try {
      run(page);
    } finally {
      if (page.sheet.open) page.sheet.close();
      page.root.remove();
    }
  });

  /* ---------- Le righe capite ---------- */

  manyTest('si apre vuoto, con i consigli e il cursore nel campo', page => {
    page.ui.open();
    assert(page.sheet.open);
    assertEqual([page.text.value, page.rows(), page.hint(), page.button(), page.error()], ['', [], REST, 'Aggiungi attività', '']);
    assertEqual([page.autofocus, page.focus()], ['many-text', 'many-text']);
    assert(page['many-found'].hidden && !page['many-tips'].hidden);
    assertEqual(page.consiglio.textContent, '«Casa:», da solo su una riga, le mette nella lista «Casa».');
    assertEqual([page.pressed('many-days'), page.pressed('many-lists'), page['many-legend'].textContent], [['none'], ['Nessuna lista'], 'Giorno e lista, se non li scrivi']);
  });

  manyTest('mentre si scrive: le righe, quante sono, e sotto il campo quella del cursore', page => {
    page.ui.open();
    page.write('dentista domani alle 15');
    assertEqual([page.rows(), page.button()], [['Dentista | Domani alle 15:00' + DOT + '30 min'], 'Aggiungi attività']);
    assertEqual(page.hint(), 'Capito: Domani · alle 15:00');
    assert(!page['many-found'].hidden && page['many-tips'].hidden);
    page.write('dentista domani alle 15\n');
    assertEqual(page.hint(), 'Fin qui un\'attività.');
    page.write('dentista domani alle 15\nCasa:\nbucato\n<b>pane</b> #lavoro <b>');
    assertEqual(page.rows(), ['Dentista | Domani alle 15:00' + DOT + '30 min', '# Casa', 'Bucato | ' + NONE + ' | Casa', '<b>pane</b> | ' + NONE + ' | Lavoro <b>'], 'i segni restano testo');
    assertEqual(page.button(), 'Aggiungi 3 attività');
    page.text.setSelectionRange(0, 0);
    page.text.dispatchEvent(new Event('keyup', { bubbles: true }));
    assertEqual(page.hint(), 'Capito: Domani · alle 15:00', 'il cursore è tornato sulla prima');
    page.write('');
    assertEqual([page.rows(), page.hint(), page.button()], [[], REST, 'Aggiungi attività']);
    assert(!page['many-tips'].hidden);
  });

  manyTest('un\'ora di nessuna e un avviso senza ora dicono che cosa manca', page => {
    page.ui.open();
    page.write('bucato, avvisami un\'ora prima\ndentista domani alle 15\nalle 16');
    assertEqual(page.rows(), ['Bucato | ' + NONE + ' | Per l\'avviso scrivi l\'ora', 'Dentista | Domani alle 15:00' + DOT + '30 min', '? Alle 16 | Scrivi anche che cosa devi fare.']);
    assertEqual([page.button(), page.error()], ['Aggiungi 2 attività', ''], 'quella di nessuna non conta');
    assertEqual(page.remover(2).getAttribute('aria-label'), 'Togli «Alle 16»');
  });

  manyTest('si ridisegnano solo le righe cambiate', page => {
    page.ui.open();
    page.write('uno\ndue\ntre');
    const [one, two, three] = page.nodes();
    page.write('uno\ndue alle 9\ntre');
    assertEqual(page.nodes().map((node, i) => node === [one, two, three][i]), [true, true, true], 'la riga cambiata è la stessa, con il testo nuovo');
    page.write('uno\ndue alle 9\nin mezzo\ntre');
    const now = page.nodes();
    assert(now[0] === one && now[1] === two && now[3] === three, 'quella nuova entra in mezzo, le altre restano');
    page.write('uno\ntre');
    assert(page.nodes()[0] === one && page.nodes()[1] === three && page.nodes().length === 2);
    assertEqual(new Set(page.nodes().map(node => node.dataset.flip)).size, 2, 'ognuna ha il suo segno per scivolare');
  });

  manyTest('le note: i valori dell\'ultima volta, le spuntate, i promemoria spenti solo se serve', page => {
    page.ui.open();
    page.note = 'I promemoria sono spenti.';
    const notes = () => ['many-last', 'many-ticked', 'many-alerts'].map(id => (page[id].hidden ? '' : page[id].textContent));
    page.write('[x] latte\npane\nspesa');
    assertEqual(notes(), ['Durata, energia e lista dell\'ultima volta, per un titolo già usato.', 'Una riga ha già la spunta: non la aggiungo.', '']);
    assertEqual(page.rows()[1], 'Spesa | Senza data' + DOT + '45 min | Casa');
    page.write('volo domani alle 9, avvisami un\'ora prima');
    assertEqual(notes(), ['', '', 'I promemoria sono spenti.']);
    page.note = '';
    page.ui.refresh();
    assertEqual(notes(), ['', '', '']);
  }, {
    tasks: [{
      id: 'a', title: 'Spesa', duration: 45, energy: 'medium', date: null, time: null, done: true, createdAt: 1, completedAt: 2, pointsAwarded: 10, repeat: null, seriesId: null, list: CASA.id
    }]
  });

  /* ---------- Il giorno e la lista di chi non li dice ---------- */

  manyTest('il giorno scelto vale per chi non lo dice', page => {
    page.ui.open();
    page.write('latte\ndentista domani');
    page.today.click();
    assertEqual([page.pressed('many-days'), page.rows()], [['today'], ['Latte | Oggi' + DOT + '30 min', 'Dentista | Domani' + DOT + '30 min']]);
    const far = utils.addDays(utils.todayISO(), 40);
    page['many-date'].value = far;
    page['many-date'].dispatchEvent(new Event('input', { bubbles: true }));
    const label = utils.formatShortDate(far, utils.todayISO());
    assertEqual([page.pressed('many-days'), page['many-day-label'].textContent, page.rows()[0]], [[], label, 'Latte | ' + label + DOT + '30 min']);
    assert(page['many-day'].classList.contains('is-custom'));
    page.tomorrow.click();
    assertEqual([page['many-date'].value, page['many-day-label'].textContent], [utils.addDays(utils.todayISO(), 1), '']);
    page.none.click();
    assertEqual([page['many-date'].value, page.rows()[0]], ['', 'Latte | ' + NONE]);
  });

  manyTest('la lista scelta vale per chi non la dice; una eliminata altrove si toglie', page => {
    page.ui.open();
    page.write('latte\nbucato #casa');
    page.list('Lavoro <b>').click();
    assertEqual([page.pressed('many-lists'), page.rows()], [['Lavoro <b>'], ['Latte | ' + NONE + ' | Lavoro <b>', 'Bucato | ' + NONE + ' | Casa']]);
    const casa = page.list('Casa');
    page.ui.refresh();
    assert(page.list('Casa') === casa, 'se non cambiano, i pulsanti restano gli stessi');
    page.lists = [CASA];
    page.ui.refresh();
    assertEqual([page.pressed('many-lists'), page.rows()], [['Nessuna lista'], ['Latte | ' + NONE, 'Bucato | ' + NONE + ' | Casa']]);
    page.lists = [];
    page.ui.refresh();
    assert(page['many-lists'].hidden && page['many-tip-list'].hidden);
    assertEqual([page['many-legend'].textContent, page.rows()[1]], ['Giorno, se non lo scrivi', 'Bucato #casa | ' + NONE]);
  });

  manyTest('si apre con il giorno, la lista e il testo di «Nuova attività»; un giorno passato no', page => {
    const tomorrow = utils.addDays(utils.todayISO(), 1);
    page.ui.open({ day: tomorrow, list: CASA.id, seed: '  dentista \n' });
    assertEqual([page.text.value, page.pressed('many-days'), page.pressed('many-lists'), page.rows()],
      ['dentista\n', ['tomorrow'], ['Casa'], ['Dentista | Domani' + DOT + '30 min | Casa']]);
    page.close();
    page.ui.open({ day: utils.addDays(utils.todayISO(), -1) });
    assertEqual([page.text.value, page.pressed('many-days'), page.pressed('many-lists')], ['', ['none'], ['Nessuna lista']]);
  });

  /* ---------- Correggere e togliere ---------- */

  manyTest('un tocco su una riga porta il cursore in fondo alla sua, nel testo', page => {
    page.ui.open();
    page.write('Domani\ndentista alle 15\nlatte');
    page.main(1).click();
    assertEqual([page.focus(), page.text.selectionStart, page.hint()], ['many-text', 'Domani\ndentista alle 15'.length, 'Capito: Domani · alle 15:00']);
    page.main(0).click();
    assertEqual(page.text.selectionStart, 'Domani'.length, 'anche un titolo');
  });

  manyTest('la × toglie la riga dal testo, e «Annulla» la rimette dov\'era', page => {
    page.ui.open();
    page.write('uno\ndue\ntre');
    page.remover(1).click();
    assertEqual([page.text.value, page.rows().length, page.button()], ['uno\ntre', 2, 'Aggiungi 2 attività']);
    const [toast] = page.toasts;
    assertEqual([toast.text, toast.action, toast.host === page.sheet], ['Riga tolta', 'Annulla', true]);
    page.write('uno\ntre\nquattro');
    toast.onAction();
    assertEqual(page.text.value, 'uno\ndue\ntre\nquattro', 'quello che si è scritto nel frattempo resta');
  });

  manyTest('con la tastiera: un punto solo per Tab, le frecce, la × e Canc', page => {
    page.ui.open();
    page.write('uno\nCasa:\ndue\ntre');
    const stops = () => page['many-list'].querySelectorAll('[tabindex="0"]').length;
    assertEqual([stops(), page.main(0).tabIndex], [1, 0]);
    page.main(0).focus();
    assert(press(document.activeElement, 'ArrowDown').defaultPrevented);
    assertEqual(page.focus(), '1');
    press(document.activeElement, 'ArrowRight');
    assertEqual(page.focus(), '1', 'un titolo non si toglie');
    press(document.activeElement, 'End');
    press(document.activeElement, 'ArrowRight');
    assertEqual([page.focus(), stops()], ['3×', 1]);
    press(document.activeElement, 'ArrowUp');
    press(document.activeElement, 'ArrowUp');
    assertEqual(page.focus(), '1');
    press(document.activeElement, 'ArrowUp');
    assertEqual(page.focus(), '0×', 'dopo un titolo si resta sulle ×');
    press(document.activeElement, 'ArrowUp');
    assertEqual(page.focus(), '0×', 'in cima si resta lì');
    press(document.activeElement, 'ArrowLeft');
    assertEqual(page.focus(), '0');
    assert(!press(document.activeElement, 'ArrowDown', { ctrlKey: true }).defaultPrevented, 'le combinazioni restano al browser');
    assert(!press(document.activeElement, 'a').defaultPrevented);
    press(document.activeElement, 'Delete');
    assertEqual([page.text.value, page.focus()], ['Casa:\ndue\ntre', '0'], 'il fuoco va a quella dopo');
    press(document.activeElement, 'Delete');
    assertEqual(page.text.value, 'Casa:\ndue\ntre', 'un titolo resta');
    page.remover(2).focus();
    page.remover(2).click();
    assertEqual([page.text.value, page.focus()], ['Casa:\ndue', '1×'], 'tolta l\'ultima, il fuoco va a quella prima');
    page.remover(1).click();
    assert(['many-text', 'many-title', '0'].includes(page.focus()), 'mai perso: ' + page.focus());
  });

  /* ---------- Aggiungere ---------- */

  manyTest('aggiunge una volta sola, poi l\'elenco ricomincia', page => {
    page.ui.open();
    page.write('Domani\nuno alle 9\ndue');
    page.submit();
    page.submit();
    assertEqual([page.added.length, page.closed], [1, 1], 'un doppio tocco non le aggiunge due volte');
    const [{ tasks, text }] = page.added;
    assertEqual(tasks.map(task => [task.title, task.date, task.time]), [['Uno', utils.addDays(utils.todayISO(), 1), '09:00'], ['Due', utils.addDays(utils.todayISO(), 1), null]]);
    assertEqual(text, 'Domani\nuno alle 9\ndue');
    page.write('Domani\nuno alle 9\ndue');
    page.lists = [];
    page.ui.refresh();
    assert(!page['many-lists'].hidden, 'mentre si chiude non cambia più niente');
    page.close();
    assertEqual([page.text.value, page.open.textContent], ['', 'Più di una']);
    page.ui.open();
    assertEqual(page.rows(), []);
  });

  manyTest('vuoto, o con sole righe spuntate, dice che cosa manca', page => {
    page.ui.open();
    page.submit();
    assertEqual([page.error(), page.text.getAttribute('aria-invalid'), page.focus(), page.added.length, page.closed], ['Scrivi almeno un\'attività.', 'true', 'many-text', 0, 0]);
    page.write('[x] latte');
    assertEqual([page.error(), page.text.hasAttribute('aria-invalid')], ['', false], 'scrivendo se ne va');
    page.submit();
    assertEqual([page.error(), page.added.length], ['Scrivi almeno un\'attività.', 0]);
  });

  manyTest('più di cento: lo dice subito, e non aggiunge niente', page => {
    page.ui.open();
    page.write(Array.from({ length: 102 }, (item, i) => 'cosa ' + (i + 1)).join('\n'));
    assertEqual([page.error(), page.rows().length], ['Al massimo 100 righe alla volta: togline 2.', 100]);
    page.submit();
    assertEqual([page.added.length, page.sheet.open], [0, true]);
    assertEqual(page.error(), 'Al massimo 100 righe alla volta: togline 2.');
  });

  manyTest('Invio va a capo; Ctrl+Invio e ⌘+Invio le aggiungono', page => {
    page.ui.open();
    page.write('uno\ndue');
    assert(!press(page.text, 'Enter').defaultPrevented);
    assert(!press(page.text, 'Enter', { ctrlKey: true, isComposing: true }).defaultPrevented);
    assertEqual(page.added.length, 0);
    assert(press(page.text, 'Enter', { ctrlKey: true }).defaultPrevented);
    assertEqual(page.added.length, 1);
    page.close();
    page.ui.open();
    page.write('tre');
    press(page.main(0), 'Enter', { metaKey: true });
    assertEqual(page.added.length, 2, 'da qualunque punto del foglio');
  });

  /* ---------- Quello che resta chiudendo ---------- */

  manyTest('un elenco scritto resta, con le sue scelte, finché non lo si aggiunge o lo si svuota', page => {
    page.ui.open();
    page.write('uno\ndue');
    page.today.click();
    page.list('Casa').click();
    page.close();
    assertEqual(page.open.textContent, 'Riprendi l\'elenco');
    page.ui.reset();
    assertEqual(page.open.textContent, 'Riprendi l\'elenco', 'anche riaprendo «Nuova attività»');
    page.ui.open({ day: '', list: null, seed: 'altro' });
    assertEqual([page.text.value, page.pressed('many-days'), page.pressed('many-lists')], ['uno\ndue', ['today'], ['Casa']]);
    page.write('');
    page.close();
    assertEqual(page.open.textContent, 'Più di una');
    page.ui.open();
    assertEqual([page.pressed('many-days'), page.pressed('many-lists')], [['none'], ['Nessuna lista']], 'svuotato, si ricomincia');
  });

  manyTest('il testo preso da «Nuova attività» e mai toccato non resta', page => {
    page.ui.open({ seed: 'dentista', onBack: () => { page.back++; } });
    assertEqual(page.text.value, 'dentista\n');
    page.close();
    assertEqual([page.text.value, page.open.textContent, page.back], ['', 'Più di una', 1]);
    page.ui.open({ seed: 'dentista', onBack: () => { page.back++; } });
    page.write('dentista\nlatte');
    page.close();
    assertEqual([page.back, page.open.textContent], [1, 'Riprendi l\'elenco']);
  });

  manyTest('un elenco incollato: chiuso senza toccarlo torna nel campo, toccato resta', page => {
    const back = () => { page.back++; };
    page.ui.open({ pasted: '• uno\r\n• due\n', onBack: back });
    assertEqual([page.text.value, page.rows().length], ['• uno\n• due', 2]);
    assert(['many-title', 'many-text'].includes(page.autofocus));
    page.close();
    assertEqual([page.back, page.open.textContent], [1, 'Riprendi l\'elenco'], 'finché «Nuova attività» è aperta si può riprendere');
    page.ui.reset();
    assertEqual([page.text.value, page.open.textContent], ['', 'Più di una']);
    page.ui.open({ pasted: 'uno\ndue', onBack: back });
    page.write('uno\ndue\ntre');
    page.close();
    page.ui.reset();
    assertEqual([page.back, page.open.textContent], [1, 'Riprendi l\'elenco']);
    page.ui.open({ pasted: 'quattro\ncinque', onBack: back });
    assertEqual(page.text.value, 'uno\ndue\ntre\nquattro\ncinque', 'va in fondo a quello che c\'è');
    page.close();
    assertEqual(page.back, 1, 'quello scritto a mano non torna nel campo');
  });

  manyTest('dopo «Annulla» l\'elenco appena aggiunto torna lì', page => {
    page.ui.open();
    page.write('uno\ndue');
    page.submit();
    page.close();
    page.ui.keep(page.added[0].text);
    assertEqual(page.open.textContent, 'Riprendi l\'elenco');
    page.ui.open();
    assertEqual([page.text.value, page.button()], ['uno\ndue', 'Aggiungi 2 attività']);
    page.submit();
    assertEqual(page.added.length, 2);
  });

  /* ---------- Tenerlo anche se il telefono chiude Aura (P-015, passo 15.1) ---------- */

  manyTest('l\'elenco a metà si può mettere da parte e riprendere, con il giorno e la lista', page => {
    assertEqual(page.ui.read(), null);
    page.ui.open({ seed: 'dentista' });
    assertEqual(page.ui.read(), { text: 'dentista\n', day: '', list: null, open: true }, 'a foglio aperto anche quello preso da «Nuova attività»');
    page.close();
    assertEqual(page.ui.read(), null, 'mai toccato: non resta');
    page.ui.open();
    page.write('uno\ndue');
    page.today.click();
    page.list('Casa').click();
    page.close();
    const kept = page.ui.read();
    assertEqual(kept, { text: 'uno\ndue', day: utils.todayISO(), list: CASA.id, open: false });
    page.ui.open();
    page.submit();
    assertEqual(page.ui.read(), null, 'aggiunto');
    page.close();
    page.ui.load(kept);
    assertEqual([page.open.textContent, page.ui.read()], ['Riprendi l\'elenco', kept]);
    page.ui.open();
    assertEqual([page.text.value, page.pressed('many-days'), page.pressed('many-lists'), page.button()], ['uno\ndue', ['today'], ['Casa'], 'Aggiungi 2 attività']);
  });

  manyTest('dice quando cambia qualcosa: aprendo, scrivendo, scegliendo, togliendo, chiudendo', page => {
    const changed = work => {
      const before = page.changes;
      work();
      return page.changes > before;
    };
    assert(changed(() => page.ui.open()), 'aperto');
    assert(changed(() => page.write('uno\ndue')), 'scritto');
    assert(changed(() => page.tomorrow.click()), 'un giorno');
    assert(changed(() => page.list('Casa').click()), 'una lista');
    assert(changed(() => page.remover(0).click()), 'una riga tolta');
    assert(changed(() => page.toasts[0].onAction()), 'e rimessa');
    assert(changed(() => page.close()), 'chiuso');
    assert(changed(() => page.ui.keep('uno')), 'tornato dopo «Annulla»');
  });
})();
