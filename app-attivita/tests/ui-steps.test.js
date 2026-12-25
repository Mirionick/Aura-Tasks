/*
 * Test dei passi nella pagina (js/ui-steps.js, P-009 passi 9.1, 9.2 e 9.4; specifica in docs/passi.md): «2/5» sulla
 * card, il gruppo «Passi» del foglio (righe, spunte, Invio, Backspace, «Togli», il limite di 10, «Dividi in passi» con
 * le righe «Proposto») e il foglio «Passi». Con un gruppo e un foglio finti che hanno gli stessi modelli e gli stessi id
 * di quelli veri.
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
  function makeGroup({ onChange = null } = {}) {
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
    const editor = UI.createEditor({ list, add, note, template, onChange });
    return { root, list, add, note, form, editor, submitted: () => submitted, done: () => root.remove() };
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

  test('Passi nella pagina: quello che dice la riga «Passi» del foglio (P-012, passo 12.3)', () => {
    const row = (title, done = false) => ({ title, done });
    assertEqual(UI.countText([]), 'Nessuno');
    assertEqual(UI.countText([row(''), row('   ')]), 'Nessuno', 'le righe vuote non si salvano');
    assertEqual(UI.countText([row('Cucina'), row('')]), '1 passo');
    assertEqual(UI.countText([row('Cucina'), row('Bagno'), row('Camera')]), '3 passi');
    assertEqual(UI.countText([row('Cucina', true), row('Bagno'), row('', true)]), '1 fatto su 2');
    assertEqual(UI.countText([row('Cucina', true), row('Bagno', true)]), '2 fatti su 2');
  });

  test('Passi nella pagina: onChange anche a ogni lettera e a ogni spunta, per la riga del foglio', () => {
    const told = [];
    const group = makeGroup({ onChange: () => told.push(UI.countText(group.editor.read())) });
    try {
      group.editor.load(three(), { checks: true });
      assertEqual(told.pop(), '1 fatto su 3');
      rows(group)[1].querySelector('.check__input').click();
      assertEqual(told.pop(), '2 fatti su 3');
      group.add.click();
      assertEqual(told.pop(), '2 fatti su 3', 'la riga nuova è ancora vuota');
      inputs(group)[3].value = 'Terrazzo';
      inputs(group)[3].dispatchEvent(new Event('input', { bubbles: true }));
      assertEqual(told.pop(), '2 fatti su 4');
    } finally {
      group.done();
    }
  });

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

  /* ---------- «Dividi in passi» (passo 9.4) ---------- */

  const tick = () => new Promise(resolve => setTimeout(resolve, 0));
  const isProposed = row => row.classList.contains('step-row--proposed');

  /** Una promessa che il test risolve quando vuole: la risposta del server che arriva dopo. */
  function deferred() {
    const box = {};
    box.promise = new Promise((resolve, reject) => {
      box.resolve = resolve;
      box.reject = reject;
    });
    return box;
  }

  test('Passi nella pagina: i passi proposti vanno dopo quelli scritti, al posto delle righe vuote, segnati «Proposto»', () => {
    let changes = 0;
    const group = makeGroup({ onChange: () => { changes += 1; } });
    try {
      group.editor.load([{ id: 'aaaaaaa1', title: 'Cucina', done: true }], { checks: true });
      group.add.click();
      group.add.click(); // due righe vuote
      inputs(group)[2].focus(); // la seconda ha il fuoco: resta, perché qualcuno ci sta scrivendo
      const before = changes;
      const added = group.editor.propose(['Bagno', ' cucina ', 'Camera', 'bagno']);
      assertEqual(added.length, 2);
      assert(added[0] === rows(group)[2] && added[1] === rows(group)[3], 'restituisce le righe aggiunte, in fondo');
      assertEqual(inputs(group).map(input => input.value), ['Cucina', '', 'Bagno', 'Camera'], 'la riga vuota senza fuoco sparisce');
      assertEqual(rows(group).map(isProposed), [false, false, true, true]);
      assertEqual(inputs(group).map(input => input.getAttribute('aria-label')), ['Passo 1', 'Passo 2', 'Passo 3, proposto', 'Passo 4, proposto']);
      const tag = rows(group)[2].querySelector('.step-row__tag');
      assertEqual([tag.textContent, tag.getAttribute('aria-hidden')], ['Proposto', 'true']);
      assert(tag.parentElement.classList.contains('step-row__field') && tag.previousElementSibling === inputs(group)[2], '«Proposto» con il campo');
      assert(tag.parentElement.nextElementSibling === rows(group)[2].querySelector('.step-row__remove'), 'prima di «Togli», come il campo');
      assert(!rows(group)[2].querySelector('.check').hidden && !rows(group)[2].querySelector('.check__input').checked, 'da fare, con la spunta come le altre');
      assert(changes > before, 'il foglio lo sa (onChange)');
      assertEqual(group.editor.read(), [{ title: 'Cucina', done: true, id: 'aaaaaaa1' }, { title: '', done: false },
        { title: 'Bagno', done: false }, { title: 'Camera', done: false }], 'si salvano come le altre, senza id');
      assertEqual(group.editor.filled(), 3);
      // Solo passi che ci sono già: niente cambia, nemmeno la riga vuota senza il fuoco
      assertEqual(group.editor.propose(['bagno', 'CUCINA']), []);
      assertEqual(group.editor.count(), 4);
      document.activeElement.blur();
      assertEqual(group.editor.propose(['bagno']), []);
      assertEqual(inputs(group).map(input => input.value), ['Cucina', '', 'Bagno', 'Camera'], 'la riga vuota resta');
      assertEqual(group.editor.room(), 7, 'le tre righe con un testo tengono il posto, quella vuota no');
      // Una riga proposta si cambia e si toglie come le altre
      rows(group)[3].querySelector('.step-row__remove').click();
      assertEqual(inputs(group).map(input => input.getAttribute('aria-label')), ['Passo 1', 'Passo 2', 'Passo 3, proposto']);
      // Fino a 10 in tutto
      group.editor.load(Array.from({ length: 8 }, (_, i) => ({ title: 'Passo ' + (i + 1) })), { checks: false });
      assertEqual(group.editor.propose(['A', 'B', 'C', 'D']).length, 2);
      assertEqual([group.editor.count(), group.add.getAttribute('aria-disabled'), group.note.textContent], [10, 'true', 'Al massimo 10 passi.']);
      assertEqual(group.editor.propose(['E', 'F']), [], 'pieno');
      // Riaprendo il foglio non resta niente di proposto
      group.editor.load([{ title: 'Uno' }], { checks: false });
      assertEqual(rows(group).map(isProposed), [false]);
    } finally {
      group.done();
    }
  });

  /**
   * «Dividi in passi» con un gruppo finto: `state.canUse` e `state.title` fanno da assistente e da titolo del foglio,
   * `state.next()` è la risposta di request(), `state.requests` le richieste, `state.reveals` le righe portate in vista.
   */
  function makeSplit() {
    let split = null;
    const group = makeGroup({ onChange: () => { if (split) split.sync(); } });
    const button = node('button', { cls: 'steps-split', text: 'Dividi in passi', attrs: { type: 'button', hidden: '' } });
    const note = node('p', { attrs: { hidden: '' } });
    group.add.after(button);
    group.note.after(note);
    const state = { canUse: true, title: 'Preparare la presentazione', duration: 90, energy: 'high', next: null, requests: [], reveals: [] };
    split = UI.createSplit({
      button,
      note,
      editor: group.editor,
      canUse: () => state.canUse,
      fields: () => ({ title: state.title.trim(), duration: state.duration, energy: state.energy }),
      request: fields => {
        state.requests.push(fields);
        return state.next();
      },
      reveal: row => state.reveals.push(row)
    });
    split.reset();
    return { ...group, button, note, split, state };
  }

  test('Passi nella pagina: «Dividi in passi» c\'è solo con l\'assistente acceso e un titolo; mentre Aura pensa è spento', async () => {
    const s = makeSplit();
    try {
      s.state.canUse = false;
      s.split.sync();
      assert(s.button.hidden, 'assistente spento: il pulsante non c\'è');
      s.button.click();
      assertEqual(s.state.requests, [], 'e nessuna richiesta');
      s.state.canUse = true;
      s.state.title = '   ';
      s.split.sync();
      assert(s.button.hidden, 'senza titolo');
      s.button.click();
      assertEqual(s.state.requests, [], 'e nessuna richiesta');
      s.state.title = 'Preparare la presentazione';
      s.split.sync();
      assert(!s.button.hidden && !s.button.hasAttribute('aria-disabled'), 'con l\'assistente e un titolo');
      const answer = deferred();
      s.state.next = () => answer.promise;
      s.button.click();
      assertEqual(s.state.requests, [{ title: 'Preparare la presentazione', duration: 90, energy: 'high' }]);
      assertEqual([s.button.getAttribute('aria-disabled'), s.button.getAttribute('aria-busy'), s.note.textContent, s.note.hidden],
        ['true', 'true', 'Ci penso…', false]);
      s.button.click();
      assertEqual(s.state.requests.length, 1, 'un altro tocco mentre pensa non chiede di nuovo');
      answer.resolve({ ok: true, steps: ['Scrivere la scaletta', 'Preparare le slide', 'Provarla a voce'] });
      await tick();
      assertEqual(inputs(s).map(input => input.value), ['Scrivere la scaletta', 'Preparare le slide', 'Provarla a voce']);
      assertEqual(rows(s).map(isProposed), [true, true, true]);
      assertEqual(s.note.textContent, 'Ecco 3 passi proposti: puoi cambiarli o toglierli. Si salvano con il foglio.');
      assert(!s.button.hasAttribute('aria-disabled') && !s.button.hasAttribute('aria-busy'), 'di nuovo acceso');
      assert(s.state.reveals.length === 1 && s.state.reveals[0] === rows(s)[0], 'la prima riga proposta in vista');
      assertEqual(s.submitted(), 0, 'il foglio non si salva da solo');
    } finally {
      s.done();
    }
  });

  test('Passi nella pagina: senza risposta «Dividi in passi» lo dice e le righe restano; dopo la riapertura o con un altro titolo, durata o energia una risposta non conta', async () => {
    const s = makeSplit();
    try {
      s.editor.load([{ id: 'aaaaaaa1', title: 'Cucina', done: false }], { checks: false });
      s.state.next = () => Promise.resolve({ ok: false });
      s.button.click();
      await tick();
      assertEqual([inputs(s).map(input => input.value), s.note.textContent], [['Cucina'], 'Adesso non riesco: scrivi tu i passi.']);
      s.state.next = () => Promise.reject(new Error('rete'));
      s.button.click();
      await tick();
      assertEqual([s.note.textContent, s.editor.count()], [Aura.assistant.TEXTS.split, 1], 'anche se la richiesta si rompe');
      s.state.next = () => Promise.resolve({ ok: true, steps: ['cucina'] });
      s.button.click();
      await tick();
      assertEqual([s.note.textContent, s.editor.count()], [UI.SPLIT.same, 1], 'solo passi che ci sono già');
      // Il foglio si riapre mentre Aura pensa: la risposta arriva dopo e non tocca il foglio nuovo
      const late = deferred();
      s.state.next = () => late.promise;
      s.button.click();
      s.editor.load([], { checks: false });
      s.split.reset();
      assertEqual([s.note.hidden, s.button.hasAttribute('aria-busy'), s.button.hasAttribute('aria-disabled')], [true, false, false]);
      late.resolve({ ok: true, steps: ['Lavare i piatti', 'Asciugarli'] });
      await tick();
      assertEqual([s.editor.count(), s.note.hidden], [0, true]);
      // Il titolo cambia mentre Aura pensa: la risposta era per il titolo di prima e non conta; si può chiedere di nuovo
      const old = deferred();
      s.state.next = () => old.promise;
      s.button.click();
      s.split.sync(); // senza cambi Aura pensa ancora
      assertEqual(s.button.getAttribute('aria-busy'), 'true');
      s.state.title = 'Cena con gli amici';
      s.split.sync(); // come a ogni lettera del titolo
      assertEqual([s.note.hidden, s.button.hasAttribute('aria-busy'), s.button.hasAttribute('aria-disabled')], [true, false, false]);
      old.resolve({ ok: true, steps: ['Lavare i piatti', 'Asciugarli'] });
      await tick();
      assertEqual([s.editor.count(), s.note.hidden], [0, true], 'la risposta per il titolo di prima non tocca niente');
      s.state.next = () => Promise.resolve({ ok: true, steps: ['Fare la spesa', 'Cucinare'] });
      s.button.click();
      await tick();
      assertEqual([s.state.requests.slice(-1)[0].title, s.editor.count()], ['Cena con gli amici', 2]);
      s.state.title = 'Cena con i colleghi';
      s.split.sync();
      assertEqual(s.note.textContent, 'Ecco 2 passi proposti: puoi cambiarli o toglierli. Si salvano con il foglio.', 'a risposta arrivata, la nota resta');
      // Lo stesso con la durata e con l'energia, che la richiesta manda
      for (const change of [() => { s.state.duration = 120; }, () => { s.state.energy = 'low'; }]) {
        const pend = deferred();
        s.state.next = () => pend.promise;
        s.editor.load([], { checks: false });
        s.button.click();
        change();
        s.split.sync();
        assertEqual([s.note.hidden, s.button.hasAttribute('aria-busy')], [true, false]);
        pend.resolve({ ok: true, steps: ['Uno', 'Due'] });
        await tick();
        assertEqual(s.editor.count(), 0, 'la risposta per i valori di prima non tocca niente');
      }
    } finally {
      s.done();
    }
  });

  test('Passi nella pagina: con 10 passi scritti «Dividi in passi» è spento; con un posto solo ne arriva uno', async () => {
    const s = makeSplit();
    try {
      s.editor.load(Array.from({ length: 10 }, (_, i) => ({ id: 'aaaaaaa' + i, title: 'Passo ' + i, done: false })), { checks: false });
      assertEqual(s.button.getAttribute('aria-disabled'), 'true');
      s.button.click();
      assertEqual(s.state.requests, [], 'spento: nessuna richiesta');
      rows(s)[9].querySelector('.step-row__remove').click();
      assert(!s.button.hasAttribute('aria-disabled'), 'con un passo in meno si riaccende');
      s.state.next = () => Promise.resolve({ ok: true, steps: ['Nuovo', 'Altro'] });
      s.button.click();
      await tick();
      assertEqual([s.editor.count(), s.note.textContent], [10, 'Ecco un passo proposto: puoi cambiarlo o toglierlo. Si salva con il foglio.']);
      assertEqual(s.button.getAttribute('aria-disabled'), 'true');
      // Pieno mentre Aura pensa (scritto a mano intanto)
      rows(s)[9].querySelector('.step-row__remove').click();
      const answer = deferred();
      s.state.next = () => answer.promise;
      s.button.click();
      s.add.click();
      inputs(s)[9].value = 'Scritto a mano';
      answer.resolve({ ok: true, steps: ['Nuovo 2', 'Altro 2'] });
      await tick();
      assertEqual([s.editor.count(), s.note.textContent], [10, UI.SPLIT.full]);
      // La riga che si sta scrivendo tiene il suo posto: con 9 passi e lei, non ne arriva un undicesimo
      rows(s)[9].querySelector('.step-row__remove').click();
      const later = deferred();
      s.state.next = () => later.promise;
      s.button.click();
      s.add.click();
      inputs(s)[9].focus();
      assertEqual([s.editor.filled(), s.editor.room()], [9, 0]);
      later.resolve({ ok: true, steps: ['Nuovo 3', 'Altro 3'] });
      await tick();
      assertEqual([s.editor.count(), inputs(s)[9].value, s.note.textContent], [10, '', UI.SPLIT.full]);
    } finally {
      s.done();
    }
  });

  /* ---------- Il foglio «Passi» (passo 9.2) ---------- */

  /** Il foglio «Passi» come in index.html (stessi id), e un ctx finto: l'attività sta in `box.task`; checkStep usa ST.check. */
  function makeSheet(task) {
    const dialog = node('dialog', { attrs: { id: 'steps-sheet' } }, [
      node('h2', { attrs: { id: 'steps-sheet-title', tabindex: '-1' } }),
      node('div', { cls: 'sheet__body', attrs: { id: 'steps-sheet-body' } }, [
        node('section', { attrs: { id: 'steps-sheet-note', hidden: '' } }, [
          node('p', { attrs: { id: 'steps-sheet-note-text' } }),
          node('button', { attrs: { id: 'steps-sheet-note-more', type: 'button', 'aria-expanded': 'false', hidden: '' } }),
          node('ul', { attrs: { id: 'steps-sheet-note-links', hidden: '' } })
        ]),
        node('p', { attrs: { id: 'steps-sheet-count' } }),
        node('ul', { attrs: { id: 'steps-sheet-list' } })
      ]),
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

  /* ---------- La nota nel foglio «Passi» (P-010, passo 10.3) ---------- */

  /** I pezzi della nota nel foglio finto. */
  const notePart = f => {
    const part = name => f.dialog.querySelector('#steps-sheet-' + name);
    return { box: part('note'), text: part('note-text'), more: part('note-more'), links: part('note-links'), count: part('count'), list: part('list'), body: part('body') };
  };

  /** Misure finte per un foglio senza stile: quanto è alto il contenuto e quanto se ne vede, del foglio e della nota corta. */
  function fakeSizes(p, sizes) {
    const fixed = (el, name, value) => Object.defineProperty(el, name, { configurable: true, get: value });
    fixed(p.body, 'clientHeight', () => sizes.sheet);
    fixed(p.body, 'scrollHeight', () => (p.text.classList.contains('is-short') ? Math.min(sizes.note, sizes.short) : sizes.note) + sizes.rest);
    fixed(p.text, 'scrollHeight', () => sizes.note);
    fixed(p.text, 'clientHeight', () => (p.text.classList.contains('is-short') ? Math.min(sizes.note, sizes.short) : sizes.note));
  }

  test('Passi nella pagina: in cima al foglio la nota intera, sempre come testo, con i suoi link; senza nota non c\'è', () => {
    const note = 'Il detersivo <b>nuovo</b> è sotto il lavello\n\nIstruzioni: www.example.org/pulizie';
    const f = makeSheet(stepTask({ note }));
    try {
      const p = notePart(f);
      assert(f.sheet.open('a', { from: 'card' }));
      assert(!p.box.hidden && p.text.textContent === note && !p.text.children.length, 'tutta, con gli a capo, e mai come HTML');
      assertEqual(Array.from(p.links.querySelectorAll('a'), a => [a.href, a.textContent, a.target, a.rel]),
        [['https://www.example.org/pulizie', 'example.org', '_blank', 'noopener noreferrer']]);
      assert(!p.links.hidden && p.more.hidden, 'ci sta tutta: niente «Mostra tutta la nota»');
      assert(p.box.compareDocumentPosition(p.count) & Node.DOCUMENT_POSITION_FOLLOWING, 'prima dei passi');
      assertEqual([p.count.hidden, p.list.hidden, p.count.textContent, f.texts().length], [false, false, '1 fatto su 3', 3]);
      const [written] = p.text.childNodes;
      f.rows()[1].querySelector('.check__input').click();
      assert(p.text.firstChild === written, 'una spunta non riscrive la nota: quello che si è selezionato resta');
      f.box.task = { ...f.box.task, note: 'Solo la cucina' };
      f.sheet.sync();
      assertEqual([p.text.textContent, p.links.hidden, p.links.children.length], ['Solo la cucina', true, 0], 'cambiata su un altro dispositivo');
      f.box.task = { ...f.box.task, note: '' };
      f.sheet.sync();
      assert(f.dialog.open && p.box.hidden, 'cancellata: restano i passi');
    } finally {
      f.done();
    }
  });

  test('Passi nella pagina: dal focus il foglio si apre anche per la sola nota, e si chiude quando non resta niente', () => {
    const only = { id: 'a', title: 'Telefonare allo studio', done: false, note: 'Chiedere di Giulia' };
    const f = makeSheet(only);
    try {
      const p = notePart(f);
      assert(f.sheet.open('a', { from: 'focus' }), 'si apre');
      assertEqual([p.box.hidden, p.text.textContent, p.count.hidden, p.count.textContent, p.list.hidden], [false, 'Chiedere di Giulia', true, '', true]);
      assert(f.dialog.querySelector('#steps-sheet-footer').hidden, 'senza «Modifica passi»');
      f.box.task = { ...only, steps: stepTask().steps };
      f.sheet.sync();
      assertEqual([p.count.hidden, p.list.hidden, f.texts().length], [false, false, 3], 'passi aggiunti altrove');
      f.box.task = { ...only, steps: [] };
      f.sheet.sync();
      assert(f.dialog.open, 'tolti i passi, resta la nota');
      assertEqual([p.count.hidden, p.list.hidden, f.texts().length], [true, true, 0]);
      f.box.task = { ...only, steps: [], note: '' };
      f.sheet.sync();
      assert(!f.dialog.open, 'senza passi e senza nota: si chiude');
      f.closed();
      assert(!f.sheet.open('a', { from: 'focus' }), 'e non si riapre');
      f.box.task = { ...only, done: true };
      assert(!f.sheet.open('a', { from: 'focus' }), 'completata: non si apre');
      f.box.task = only;
      f.sheet.open('a', { from: 'focus' });
      f.box.task = { ...only, done: true };
      f.sheet.sync();
      assert(!f.dialog.open, 'completata altrove: si chiude');
    } finally {
      f.done();
    }
  });

  test('Passi nella pagina: una nota lunga si accorcia solo se con i passi non ci sta, e «Mostra tutta la nota» la apre', () => {
    const f = makeSheet(stepTask({ note: 'Una nota lunga' }));
    try {
      const p = notePart(f);
      const sizes = { sheet: 500, rest: 200, note: 290, short: 115 };
      fakeSizes(p, sizes);
      const seen = () => [p.text.classList.contains('is-short'), p.more.hidden, p.more.textContent, p.more.getAttribute('aria-expanded')];
      f.sheet.open('a');
      assertEqual(seen().slice(0, 2), [false, true], 'nota e passi ci stanno: intera');
      sizes.note = 460;
      f.sheet.sync();
      assertEqual(seen(), [true, false, 'Mostra tutta la nota', 'false'], 'non ci stanno: si ferma alla quinta riga');
      p.more.click();
      assertEqual(seen(), [false, false, 'Mostra meno', 'true']);
      p.body.scrollTop = 0;
      f.rows()[1].querySelector('.check__input').click();
      assertEqual(seen(), [false, false, 'Mostra meno', 'true'], 'una spunta non la richiude');
      p.more.click();
      assertEqual(seen(), [true, false, 'Mostra tutta la nota', 'false']);
      p.more.click();
      f.sheet.close();
      f.closed();
      f.sheet.open('a');
      assertEqual(seen(), [true, false, 'Mostra tutta la nota', 'false'], 'riaperto: di nuovo corta');
      Object.assign(sizes, { sheet: 300, note: 155 }); // due righe in meno di nota per un pulsante alto altrettanto: non conviene
      f.sheet.sync();
      assertEqual(seen().slice(0, 2), [false, true]);
      assertEqual(p.body.getAttribute('tabindex'), null, 'con i passi si scorre già con la tastiera');
    } finally {
      f.done();
    }
  });

  test('Passi nella pagina: la sola nota si vede sempre tutta; se non sta nel foglio, si scorre anche con la tastiera', () => {
    const f = makeSheet({ id: 'a', title: 'Telefonare', done: false, note: 'Una nota lunga' });
    try {
      const p = notePart(f);
      const sizes = { sheet: 500, rest: 30, note: 900, short: 115 };
      fakeSizes(p, sizes);
      const region = () => ['tabindex', 'role', 'aria-labelledby'].map(name => p.body.getAttribute(name));
      f.sheet.open('a', { from: 'focus' });
      assert(!p.text.classList.contains('is-short') && p.more.hidden, 'intera');
      assertEqual(region(), ['0', 'region', 'steps-sheet-title']);
      sizes.note = 200;
      f.sheet.sync();
      assertEqual(region(), [null, null, null], 'ci sta: Tab non si ferma sul foglio');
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
