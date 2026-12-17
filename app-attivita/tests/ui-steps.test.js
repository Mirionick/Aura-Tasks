/*
 * Test dei passi nella pagina (js/ui-steps.js, P-009 passi 9.1 e 9.2; specifica in docs/passi.md): «2/5» sulla card, il
 * gruppo «Passi» del foglio (righe, spunte, Invio, Backspace, «Togli», il limite di 10) e il foglio «Passi». Con un
 * gruppo e un foglio finti che hanno gli stessi modelli e gli stessi id di quelli veri.
 */
(function () {
  'use strict';

  const { test, assert, assertEqual } = window.AuraTest;
  const { stepsUI: UI, steps: ST } = window.Aura;

  /** Un elemento con classe, attributi e figli. */
  function node(tag, { cls = null, text = null, attrs = {} } = {}, children = []) {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text !== null) el.textContent = text;
    Object.keys(attrs).forEach(name => el.setAttribute(name, attrs[name]));
    children.forEach(child => el.appendChild(child));
    return el;
  }

  /** Il gruppo «Passi», come in index.html: elenco, «Aggiungi un passo», nota e modello di riga. */
  function makeGroup() {
    const root = node('div', { attrs: { style: 'position:fixed;left:0;top:0;width:360px' } });
    const list = node('ol', { cls: 'step-rows' });
    const add = node('button', { cls: 'steps-add', text: 'Aggiungi un passo', attrs: { type: 'button' } });
    const note = node('p', { attrs: { hidden: '' } });
    const template = document.createElement('template');
    template.content.appendChild(node('li', { cls: 'step-row' }, [
      node('label', { cls: 'check step-row__check' }, [node('input', { cls: 'check__input', attrs: { type: 'checkbox' } }), node('span', { cls: 'check__box' })]),
      node('input', { cls: 'input step-row__input', attrs: { type: 'text', maxlength: '80' } }),
      node('button', { cls: 'icon-btn step-row__remove', attrs: { type: 'button' } })
    ]));
    // Dentro un modulo vero: Invio in un passo non deve salvarlo
    const form = node('form', {}, [list, add, note]);
    let submitted = 0;
    form.addEventListener('submit', event => {
      event.preventDefault();
      submitted += 1;
    });
    form.appendChild(node('button', { text: 'Salva', attrs: { type: 'submit' } }));
    root.appendChild(form);
    document.body.appendChild(root);
    const editor = UI.createEditor({ list, add, note, template });
    return { root, list, add, note, editor, submitted: () => submitted, done: () => root.remove() };
  }

  const rows = group => Array.from(group.list.querySelectorAll('.step-row'));
  const inputs = group => rows(group).map(row => row.querySelector('.step-row__input'));
  const three = () => [{ id: 'aaaaaaa1', title: 'Cucina', done: true }, { id: 'aaaaaaa2', title: 'Bagno', done: false }, { id: 'aaaaaaa3', title: 'Camera', done: false }];

  function key(target, name) {
    const event = new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true });
    target.dispatchEvent(event);
    return event;
  }

  /* ---------- «2/5» sulla card ---------- */

  function chip() {
    return node('span', { cls: 'meta meta--steps' }, [node('span', { cls: 'sr-only' }), node('span', { cls: 'meta__steps', attrs: { 'aria-hidden': 'true' } })]);
  }

  test('Passi nella pagina: «2/5» sulla card, con il testo per il lettore di schermo', () => {
    const el = chip();
    UI.fillChip(el, { done: 2, total: 5 });
    assertEqual(el.querySelector('.meta__steps').textContent, '2/5');
    assertEqual(el.querySelector('.sr-only').textContent, 'Passi: 2 fatti su 5');
    assert(!el.classList.contains('meta--steps-done'), 'non tutti fatti: colore normale');
    UI.fillChip(el, { done: 1, total: 3 });
    assertEqual(el.querySelector('.sr-only').textContent, 'Passi: 1 fatto su 3');
    UI.fillChip(el, { done: 3, total: 3 });
    assert(el.classList.contains('meta--steps-done'), 'tutti fatti: il colore della spunta');
    assertEqual(el.querySelector('.meta__steps').textContent, '3/3');
    assert(UI.fillChip(el, { done: 3, total: 3 }) === el, 'senza titolo (completata) resta la riga');
  });

  test('Passi nella pagina: da fare, «2/5» è un pulsante che apre il foglio «Passi» (passo 9.2)', () => {
    const card = node('div', {}, [chip()]);
    const button = UI.fillChip(card.firstChild, { done: 2, total: 5 }, 'Preparare la presentazione');
    assert(button.tagName === 'BUTTON' && card.firstChild === button, 'al posto della riga, sulla card');
    assertEqual(button.type, 'button');
    assertEqual(button.dataset.action, 'steps', 'lo gestisce app.js come «Modifica» e il cestino');
    assertEqual(button.className, 'meta meta--steps steps-chip');
    assertEqual(button.getAttribute('aria-label'), 'Passi, 2 fatti su 5: Preparare la presentazione');
    assertEqual(button.getAttribute('aria-haspopup'), 'dialog');
    assertEqual(button.querySelector('.meta__steps').textContent, '2/5', 'si vede come prima');
    const all = UI.fillChip(node('div', {}, [chip()]).firstChild, { done: 1, total: 1 }, 'Spesa');
    assert(all.classList.contains('meta--steps-done'), 'tutti fatti: il colore della spunta');
    assertEqual(all.getAttribute('aria-label'), 'Passi, 1 fatto su 1: Spesa');
    assertEqual(UI.progressText({ done: 0, total: 2 }), '0 fatti su 2');
  });

  /* ---------- Il gruppo «Passi» del foglio ---------- */

  test('Passi nella pagina: le righe dei passi, con i nomi per il lettore di schermo', () => {
    const group = makeGroup();
    try {
      group.editor.load(three(), { checks: true });
      assertEqual(inputs(group).map(input => input.value), ['Cucina', 'Bagno', 'Camera']);
      assertEqual(inputs(group).map(input => input.getAttribute('aria-label')), ['Passo 1', 'Passo 2', 'Passo 3']);
      assertEqual(rows(group).map(row => row.querySelector('.step-row__remove').getAttribute('aria-label')), ['Togli il passo 1', 'Togli il passo 2', 'Togli il passo 3']);
      assertEqual(rows(group)[0].querySelector('.check__input').getAttribute('aria-label'), 'Passo 1 fatto');
      assertEqual(rows(group).map(row => row.querySelector('.check__input').checked), [true, false, false]);
      assert(rows(group).every(row => !row.querySelector('.check').hidden), 'modificando un\'attività da fare: le spunte');
      assertEqual(inputs(group)[0].maxLength, 80);
      assert(group.note.hidden && group.add.getAttribute('aria-disabled') === null, 'sotto i 10: niente nota');
      // Un'altra apertura del foglio riparte da capo, senza spunte (attività nuova o completata)
      group.editor.load([], { checks: false });
      assertEqual(group.editor.count(), 0);
      group.editor.load(three(), { checks: false });
      assert(rows(group).every(row => row.querySelector('.check').hidden), 'senza spunte');
      group.editor.load(three());
      assert(rows(group).every(row => row.querySelector('.check').hidden), 'senza dirlo: senza spunte');
    } finally {
      group.done();
    }
  });

  test('Passi nella pagina: read() dà le righe in ordine, con la spunta solo se si vede', () => {
    const group = makeGroup();
    try {
      group.editor.load(three(), { checks: true });
      rows(group)[1].querySelector('.check__input').click();
      inputs(group)[2].value = '  Camera da letto ';
      assertEqual(group.editor.read(), [
        { title: 'Cucina', done: true, id: 'aaaaaaa1' },
        { title: 'Bagno', done: true, id: 'aaaaaaa2' },
        { title: '  Camera da letto ', done: false, id: 'aaaaaaa3' }
      ]);
      // Senza spunte (attività completata) un passo resta com'era
      group.editor.load(three(), { checks: false });
      assertEqual(group.editor.read().map(item => item.done), [true, false, false]);
      // Quello che read() dà diventa i passi da salvare
      group.editor.load(three(), { checks: true });
      group.add.click();
      inputs(group)[3].value = 'Sala';
      const saved = ST.fromSheet(group.editor.read());
      assertEqual(saved.map(item => item.title), ['Cucina', 'Bagno', 'Camera', 'Sala']);
      assertEqual(saved.slice(0, 3).map(item => item.id), ['aaaaaaa1', 'aaaaaaa2', 'aaaaaaa3']);
    } finally {
      group.done();
    }
  });

  test('Passi nella pagina: «Aggiungi un passo» aggiunge una riga vuota in fondo e ci porta il fuoco', () => {
    const group = makeGroup();
    try {
      group.editor.load([], { checks: false });
      group.add.click();
      assertEqual(group.editor.count(), 1);
      assert(document.activeElement === inputs(group)[0], 'il fuoco nella riga nuova');
      assertEqual(inputs(group)[0].getAttribute('aria-label'), 'Passo 1');
      inputs(group)[0].value = 'Scaletta';
      group.add.click();
      assertEqual(group.editor.count(), 2);
      assert(document.activeElement === inputs(group)[1], 'il fuoco nella seconda');
      assertEqual(group.editor.read().map(item => item.title), ['Scaletta', '']);
    } finally {
      group.done();
    }
  });

  test('Passi nella pagina: Invio aggiunge il passo dopo senza salvare il foglio; su un passo vuoto non fa niente', () => {
    const group = makeGroup();
    try {
      group.editor.load(three(), { checks: true });
      inputs(group)[0].focus();
      const enter = key(inputs(group)[0], 'Enter');
      assert(enter.defaultPrevented, 'Invio non salva il foglio');
      assertEqual(group.submitted(), 0);
      assertEqual(group.editor.count(), 4);
      assertEqual(inputs(group).map(input => input.value), ['Cucina', '', 'Bagno', 'Camera'], 'la riga nuova subito dopo');
      assert(document.activeElement === inputs(group)[1], 'il fuoco nella riga nuova');
      assertEqual(inputs(group)[1].getAttribute('aria-label'), 'Passo 2', 'i numeri si rifanno');
      assertEqual(inputs(group)[3].getAttribute('aria-label'), 'Passo 4');
      // Invio mentre si compone una parola (tastiere con suggerimenti, giapponese…): non aggiunge niente
      const composing = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true, isComposing: true });
      inputs(group)[0].dispatchEvent(composing);
      assert(!composing.defaultPrevented && group.editor.count() === 4, 'Invio che chiude una composizione resta al campo');
      const again = key(inputs(group)[1], 'Enter');
      assert(again.defaultPrevented, 'anche su un passo vuoto Invio non salva');
      assertEqual(group.editor.count(), 4, 'su un passo vuoto non aggiunge');
      assert(document.activeElement === inputs(group)[1]);
    } finally {
      group.done();
    }
  });

  test('Passi nella pagina: Backspace in un passo vuoto lo toglie e torna al precedente, con il cursore in fondo', () => {
    const group = makeGroup();
    try {
      group.editor.load(three(), { checks: true });
      key(inputs(group)[0], 'Enter'); // riga vuota al posto 2
      const back = key(inputs(group)[1], 'Backspace');
      assert(back.defaultPrevented, 'non cancella una lettera del passo prima');
      assertEqual(inputs(group).map(input => input.value), ['Cucina', 'Bagno', 'Camera']);
      const first = inputs(group)[0];
      assert(document.activeElement === first, 'il fuoco torna al passo prima');
      assertEqual(first.selectionStart, first.value.length, 'cursore in fondo');
      // Backspace in un passo scritto: niente cambia
      const typed = key(inputs(group)[2], 'Backspace');
      assert(!typed.defaultPrevented);
      assertEqual(group.editor.count(), 3);
      // Il primo passo, vuoto: va al passo dopo; l'unico passo, vuoto: va su «Aggiungi un passo»
      inputs(group)[0].value = '';
      key(inputs(group)[0], 'Backspace');
      assert(document.activeElement === inputs(group)[0] && inputs(group)[0].value === 'Bagno', 'senza un passo prima: quello dopo');
      group.editor.load([], { checks: false });
      group.add.click(); // una riga vuota (load() non ne carica: i passi vuoti non esistono)
      key(inputs(group)[0], 'Backspace');
      assertEqual(group.editor.count(), 0);
      assert(document.activeElement === group.add, 'senza passi: «Aggiungi un passo»');
    } finally {
      group.done();
    }
  });

  test('Passi nella pagina: «Togli» toglie il passo e porta il fuoco su quello dopo, o su quello prima', () => {
    const group = makeGroup();
    try {
      group.editor.load(three(), { checks: true });
      rows(group)[1].querySelector('.step-row__remove').click();
      assertEqual(inputs(group).map(input => input.value), ['Cucina', 'Camera']);
      assert(document.activeElement === inputs(group)[1], 'il passo dopo');
      assertEqual(rows(group)[1].querySelector('.step-row__remove').getAttribute('aria-label'), 'Togli il passo 2');
      rows(group)[1].querySelector('.step-row__remove').click();
      assert(document.activeElement === inputs(group)[0], 'l\'ultimo: il passo prima');
      rows(group)[0].querySelector('.step-row__remove').click();
      assert(document.activeElement === group.add, 'nessuno: «Aggiungi un passo»');
      assertEqual(group.editor.read(), []);
    } finally {
      group.done();
    }
  });

  test('Passi nella pagina: al decimo passo «Aggiungi un passo» si spegne, con la nota', () => {
    const group = makeGroup();
    try {
      group.editor.load(Array.from({ length: 9 }, (_, i) => ({ title: 'Passo ' + (i + 1) })), { checks: false });
      assert(group.add.getAttribute('aria-disabled') === null);
      group.add.click();
      assertEqual(group.editor.count(), 10);
      assertEqual(group.add.getAttribute('aria-disabled'), 'true');
      assert(!group.note.hidden, 'la nota si vede');
      assertEqual(group.note.textContent, 'Al massimo 10 passi.');
      group.add.click();
      assertEqual(group.editor.count(), 10, 'spento: non aggiunge');
      inputs(group)[9].value = 'Ultimo';
      key(inputs(group)[9], 'Enter');
      assertEqual(group.editor.count(), 10, 'nemmeno con Invio');
      rows(group)[0].querySelector('.step-row__remove').click();
      assert(group.add.getAttribute('aria-disabled') === null && group.note.hidden, 'tolto un passo: si riaccende');
      // Più di 10 passi arrivati da un altro dispositivo (fino a 20): si vedono tutti, e il pulsante resta spento
      group.editor.load(Array.from({ length: 14 }, (_, i) => ({ title: 'Passo ' + (i + 1) })), { checks: false });
      assertEqual(group.editor.count(), 14);
      assertEqual(group.add.getAttribute('aria-disabled'), 'true');
    } finally {
      group.done();
    }
  });

  /* ---------- Il foglio «Passi» (passo 9.2) ---------- */

  /** Il foglio «Passi» come in index.html (stessi id), e un ctx finto: l'attività sta in `box.task`; checkStep usa ST.check. */
  function makeSheet(task) {
    const dialog = node('dialog', { attrs: { id: 'steps-sheet' } }, [
      node('h2', { attrs: { id: 'steps-sheet-title', tabindex: '-1' } }),
      node('p', { attrs: { id: 'steps-sheet-count' } }),
      node('ul', { attrs: { id: 'steps-sheet-list' } }),
      node('footer', { attrs: { id: 'steps-sheet-footer' } }, [node('button', { text: 'Modifica passi', attrs: { id: 'steps-sheet-edit', type: 'button' } })])
    ]);
    const template = document.createElement('template');
    template.id = 'steps-check-template';
    template.content.appendChild(node('li', { cls: 'steps-check__row' }, [
      node('label', { cls: 'steps-check__label' }, [
        node('span', { cls: 'check' }, [node('input', { cls: 'check__input', attrs: { type: 'checkbox' } }), node('span', { cls: 'check__box' })]),
        node('span', { cls: 'steps-check__text' })
      ])
    ]));
    document.body.append(dialog, template);
    const box = { task, calls: [], refuse: false };
    const sheet = UI.createSheet({
      getTask: id => (box.task && box.task.id === id ? box.task : null),
      checkStep: (id, stepId, done, host) => {
        box.calls.push(['checkStep', id, stepId, done, host === dialog]);
        if (!box.refuse) box.task = ST.check(box.task, stepId, done);
        return box.task;
      },
      openEdit: id => box.calls.push(['openEdit', id]),
      focusCard: id => box.calls.push(['focusCard', id]),
      openSheet: d => d.show(),
      closeSheet: d => d.close(),
      setupSheet: d => box.calls.push(['setupSheet', d === dialog]),
      setAutofocus: (d, target) => box.calls.push(['autofocus', target.id])
    });
    const rows = () => Array.from(dialog.querySelectorAll('[data-step]'));
    const texts = () => rows().map(row => (row.querySelector('.check__input').checked ? '✓ ' : '') + row.querySelector('.steps-check__text').textContent);
    /* L'evento «close» che il browser manda dopo close(). Con il tempo virtuale della CI non arriva (CLAUDE-GUIDE, «Test»):
       lo si manda a mano, come in ui-organize.test.js. Dove arriva anche quello vero, conta una volta sola (vedi sotto). */
    const closed = () => dialog.dispatchEvent(new Event('close'));
    const done = () => {
      if (dialog.open) dialog.close();
      dialog.remove();
      template.remove();
    };
    return { dialog, box, sheet, rows, texts, closed, done };
  }

  const stepTask = (extra = {}) => ({ id: 'a', title: 'Pulizie', done: false, steps: [
    { id: 'aaaaaaa1', title: 'Cucina', done: true }, { id: 'aaaaaaa2', title: 'Bagno', done: false }, { id: 'aaaaaaa3', title: 'Camera', done: false }
  ], ...extra });

  test('Passi nella pagina: il foglio «Passi» mostra il titolo, «1 fatto su 3» e i passi con la spunta', () => {
    const f = makeSheet(stepTask());
    try {
      assertEqual(f.box.calls[0], ['setupSheet', true]);
      assert(f.sheet.open('a', { from: 'card' }), 'si apre');
      assert(f.dialog.open);
      assertEqual(f.dialog.querySelector('#steps-sheet-title').textContent, 'Pulizie');
      assertEqual(f.dialog.querySelector('#steps-sheet-count').textContent, '1 fatto su 3');
      assertEqual(f.texts(), ['✓ Cucina', 'Bagno', 'Camera']);
      assertEqual(f.rows().map(row => row.dataset.step), ['aaaaaaa1', 'aaaaaaa2', 'aaaaaaa3']);
      assert(f.rows()[0].classList.contains('is-done') && !f.rows()[1].classList.contains('is-done'), 'i fatti sono barrati');
      assert(f.box.calls.some(call => call[0] === 'autofocus' && call[1] === 'steps-sheet-title'), 'il fuoco sul titolo');
      assert(!f.dialog.querySelector('#steps-sheet-footer').hidden, 'dalla card: «Modifica passi»');
    } finally {
      f.done();
    }
    const g = makeSheet(stepTask({ done: true }));
    try {
      assert(!g.sheet.open('a'), 'completata: non si apre');
      g.box.task = { id: 'a', title: 'Spesa', done: false };
      assert(!g.sheet.open('a'), 'senza passi: non si apre');
      g.box.task = { id: 'a', title: 'Spesa', done: false, steps: [] };
      assert(!g.sheet.open('a'), 'campo vuoto: non si apre');
      assert(!g.sheet.open('b'), 'un\'attività che non c\'è');
      assert(!g.dialog.open);
      g.box.task = stepTask();
      assert(g.sheet.open('a', { from: 'focus' }));
      assert(g.dialog.querySelector('#steps-sheet-footer').hidden, 'dal focus: senza «Modifica passi»');
    } finally {
      g.done();
    }
  });

  test('Passi nella pagina: nel foglio una spunta si salva subito, e il fuoco resta sulla stessa spunta', () => {
    const f = makeSheet(stepTask());
    try {
      f.sheet.open('a');
      const second = f.rows()[1].querySelector('.check__input');
      second.focus();
      second.click();
      assertEqual(f.box.calls.filter(call => call[0] === 'checkStep'), [['checkStep', 'a', 'aaaaaaa2', true, true]]);
      assertEqual(f.texts(), ['✓ Cucina', '✓ Bagno', 'Camera']);
      assertEqual(f.dialog.querySelector('#steps-sheet-count').textContent, '2 fatti su 3');
      assert(document.activeElement === second && second.isConnected, 'la riga è la stessa');
      f.rows()[0].querySelector('.steps-check__text').click(); // tutta la riga è l'etichetta
      assertEqual(f.box.calls.filter(call => call[0] === 'checkStep').pop(), ['checkStep', 'a', 'aaaaaaa1', false, true]);
      assertEqual(f.texts(), ['Cucina', '✓ Bagno', 'Camera']);
      f.box.refuse = true; // l'attività è in animazione: niente si salva
      f.rows()[2].querySelector('.check__input').click();
      assertEqual(f.texts(), ['Cucina', '✓ Bagno', 'Camera'], 'la spunta torna com\'è nei dati');
    } finally {
      f.done();
    }
  });

  test('Passi nella pagina: il foglio segue i dati che cambiano, e si chiude se l\'attività è completata o eliminata', () => {
    const f = makeSheet(stepTask());
    try {
      f.sheet.open('a');
      const [first, second] = f.rows();
      f.box.task = { ...f.box.task, title: 'Pulizie di casa', steps: [
        { id: 'aaaaaaa3', title: 'Camera', done: true }, { id: 'aaaaaaa2', title: 'Bagno grande', done: false }, { id: 'aaaaaaa4', title: 'Balcone', done: false }
      ] };
      f.sheet.sync();
      assertEqual(f.dialog.querySelector('#steps-sheet-title').textContent, 'Pulizie di casa');
      assertEqual(f.texts(), ['✓ Camera', 'Bagno grande', 'Balcone'], 'l\'ordine e i titoli dei dati');
      assert(f.rows()[1] === second, 'la riga di un passo che resta è la stessa');
      assert(!first.isConnected, 'il passo tolto altrove sparisce');
      assertEqual(f.dialog.querySelector('#steps-sheet-count').textContent, '1 fatto su 3');
      f.box.task = { ...f.box.task, done: true };
      f.sheet.sync();
      assert(!f.dialog.open, 'completata altrove: si chiude');
      f.closed();
      f.box.task = stepTask();
      assert(f.sheet.open('a'), 'si riapre');
      f.box.task = null;
      f.sheet.sync();
      assert(!f.dialog.open, 'eliminata: si chiude');
      f.closed();
      f.box.task = stepTask();
      f.sheet.open('a');
      f.box.task = { ...f.box.task, steps: [] };
      f.sheet.sync();
      assert(!f.dialog.open, 'senza più passi: si chiude');
      f.closed();
      f.sheet.sync(); // chiuso: non fa niente
      assert(!f.dialog.open);
    } finally {
      f.done();
    }
  });

  test('Passi nella pagina: «Modifica passi» apre la modifica; chiudendo il foglio aperto dalla card il fuoco torna lì', () => {
    const f = makeSheet(stepTask());
    const focusCards = () => f.box.calls.filter(call => call[0] === 'focusCard');
    try {
      f.sheet.open('a', { from: 'card' });
      f.dialog.querySelector('#steps-sheet-edit').click();
      assert(!f.dialog.open, 'il foglio si chiude');
      assertEqual(f.box.calls.filter(call => call[0] === 'openEdit'), [['openEdit', 'a']]);
      f.closed();
      assertEqual(focusCards(), [], 'il fuoco va nella modifica, non sulla card');
      f.sheet.open('a', { from: 'card' });
      assert(f.sheet.close(), 'era aperto');
      assert(!f.sheet.close(), 'già chiuso');
      f.closed();
      assertEqual(focusCards(), [['focusCard', 'a']]);
      f.closed(); // un altro «close» per la stessa chiusura (quello vero, dopo quello a mano) non fa niente di più
      assertEqual(focusCards().length, 1, 'il fuoco torna una volta sola');
      f.sheet.open('a', { from: 'focus' });
      f.sheet.close();
      f.closed();
      assertEqual(focusCards().length, 1, 'dal focus il fuoco torna da solo nel focus');
      // Riaperto prima che arrivi l'evento della chiusura: l'apertura nuova resta com'è
      f.sheet.open('a', { from: 'card' });
      f.sheet.close();
      f.sheet.open('a', { from: 'card' });
      f.closed();
      assert(f.dialog.open, 'aperto');
      f.dialog.querySelector('.check__input').click();
      assertEqual(f.box.calls.filter(call => call[0] === 'checkStep').length, 1, 'le spunte valgono ancora');
      assertEqual(focusCards().length, 1, 'e il fuoco non è andato sulla card');
      f.sheet.close();
      f.closed();
      assertEqual(focusCards().length, 2, 'chiuso davvero, il fuoco torna sulla card');
    } finally {
      f.done();
    }
  });
})();
