/*
 * Test della nota nella pagina (js/ui-note.js, P-010 passo 10.1; specifica in docs/note.md): la riga sulla card, i link e
 * il campo «Nota» del foglio (il pulsante che lo apre, l'attività completata, i caratteri rimasti, l'altezza, l'avviso
 * «troppo grande per l'account»). Con elementi finti che hanno le stesse classi di quelli veri.
 */
(function () {
  'use strict';

  const { test, assert, assertEqual } = window.AuraTest;
  const { noteUI: UI } = window.Aura;

  function node(tag, { cls = null, text = null, attrs = {} } = {}, children = []) {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text !== null) el.textContent = text;
    Object.keys(attrs).forEach(name => el.setAttribute(name, attrs[name]));
    children.forEach(child => el.appendChild(child));
    return el;
  }

  /** Il campo «Nota», come in index.html. `tooBig`: la risposta di «è troppo grande per l'account?». */
  function makeField({ tooBig = () => false, grows = null } = {}) {
    const root = node('div', { cls: 'sheet__body', attrs: { style: 'position:fixed;left:0;top:0;width:320px;height:200px;overflow:auto' } });
    const els = {
      button: node('button', { text: 'Nota', attrs: { type: 'button' } }),
      field: node('div', { attrs: { hidden: '' } }),
      input: node('textarea', { attrs: { rows: '2', maxlength: '1000', style: 'width:200px;font:16px/20px sans-serif;padding:10px;border:1px solid;box-sizing:border-box' } }),
      optional: node('span', { text: '· facoltativa' }),
      left: node('p', { attrs: { hidden: '' } }),
      live: node('p'),
      big: node('p'),
      links: node('ul', { attrs: { hidden: '' } }),
      tooBig
    };
    els.field.append(els.optional, els.input, els.left, els.live, els.big, els.links);
    root.append(els.button, els.field);
    document.body.appendChild(root);
    const real = CSS.supports;
    if (grows !== null) CSS.supports = (...args) => (args[0] === 'field-sizing' ? grows : real.apply(CSS, args));
    let field;
    try {
      field = UI.createField(els);
    } finally {
      CSS.supports = real;
    }
    const write = text => {
      els.input.value = text;
      els.input.dispatchEvent(new Event('input', { bubbles: true }));
    };
    return { ...els, root, api: field, write, done: () => root.remove() };
  }

  const anchors = list => Array.from(list.querySelectorAll('a'));

  /* ---------- La riga sulla card ---------- */

  const line = () => {
    const el = node('p', { cls: 'task__memo' }, [node('span', { cls: 'sr-only', text: 'Nota:' }), node('span', { cls: 'task__memo-text' })]);
    return { el, box: node('div', {}, [el]) };
  };

  test('Nota nella pagina: sulla card c\'è la prima riga, come testo; senza nota la riga non c\'è', () => {
    const one = line();
    UI.fillLine(one.el, { note: '<b>Citofono</b> 12\nsecondo piano' });
    assertEqual(one.el.querySelector('.task__memo-text').textContent, '<b>Citofono</b> 12');
    assertEqual(one.el.querySelectorAll('b').length, 0, 'mai HTML');
    assertEqual(one.box.children.length, 1);
    [{}, { note: '' }, { note: ' \n ' }, { note: 5 }].forEach(task => {
      const none = line();
      UI.fillLine(none.el, task);
      assertEqual(none.box.children.length, 0, JSON.stringify(task));
    });
  });

  /* ---------- Link ---------- */

  test('Nota nella pagina: un pulsante per link, in un\'altra scheda e senza dire da dove si arriva', () => {
    const list = node('ul', { attrs: { hidden: '' } });
    UI.fillLinks(list, 'https://www.ilpost.it/a?x=<i> e www.trenitalia.com');
    assertEqual([list.hidden, anchors(list).length, list.children.length], [false, 2, 2]);
    const [first, second] = anchors(list);
    assertEqual([first.target, first.rel, first.textContent], ['_blank', 'noopener noreferrer', 'ilpost.it']);
    assertEqual(first.getAttribute('aria-label'), 'Apri ilpost.it in un\'altra scheda');
    assertEqual(second.href, 'https://www.trenitalia.com/');
    // Finché i link sono gli stessi restano gli stessi pulsanti: scrivendo intorno il fuoco non si perde
    UI.fillLinks(list, 'Prima https://www.ilpost.it/a?x=<i> e poi www.trenitalia.com, fatto');
    assert(anchors(list)[0] === first && anchors(list)[1] === second, 'gli stessi elementi');
    UI.fillLinks(list, 'www.trenitalia.com');
    assertEqual(anchors(list).map(link => link.textContent), ['trenitalia.com']);
    UI.fillLinks(list, 'niente link');
    assertEqual([list.hidden, anchors(list).length], [true, 0]);
  });

  /* ---------- Il campo del foglio ---------- */

  test('Nota nella pagina: senza nota c\'è solo il pulsante, che apre il campo e ci porta il fuoco', () => {
    const f = makeField();
    f.api.load('');
    assertEqual([f.field.hidden, f.button.hidden, f.api.read()], [true, false, undefined]);
    f.button.click();
    assertEqual([f.field.hidden, f.button.hidden], [false, true]);
    assert(document.activeElement === f.input, 'il fuoco è nel campo');
    f.write('Citofono 12');
    assertEqual(f.api.read(), 'Citofono 12');
    f.api.load(''); // il foglio si riapre per un'altra attività
    assertEqual([f.field.hidden, f.button.hidden, f.input.value, f.api.read()], [true, false, '', undefined], 'riparte chiuso e vuoto');
    f.done();
  });

  test('Nota nella pagina: il foglio la manda solo se è cambiata; tolta, la manda vuota', () => {
    const f = makeField();
    f.api.load('Citofono 12');
    assertEqual(f.api.read(), undefined, 'com\'era: resta quella dell\'attività, anche se intanto è cambiata altrove');
    f.write('Citofono 14');
    assertEqual(f.api.read(), 'Citofono 14');
    f.write('Citofono 12');
    assertEqual(f.api.read(), undefined, 'di nuovo com\'era');
    f.write('');
    assertEqual(f.api.read(), '', 'tolta');
    f.done();
  });

  test('Nota nella pagina: con una nota il campo è già aperto, con i suoi link', () => {
    const f = makeField();
    f.api.load('Traccia: https://ilpost.it/x\r\n\r\n\r\nfine');
    assertEqual([f.field.hidden, f.button.hidden, f.optional.hidden, f.input.readOnly], [false, true, false, false]);
    assertEqual(f.input.value, 'Traccia: https://ilpost.it/x\n\nfine', 'ripulita');
    assertEqual(anchors(f.links).map(link => link.textContent), ['ilpost.it']);
    f.write('Traccia: ');
    assertEqual([f.links.hidden, f.field.hidden], [true, false], 'cancellando il testo il campo resta aperto');
    f.done();
  });

  test('Nota nella pagina: per un\'attività completata si legge e i link si aprono, ma non si cambia', () => {
    const f = makeField({ tooBig: () => true });
    f.api.load('Traccia: https://ilpost.it/x', { locked: true });
    assertEqual([f.field.hidden, f.button.hidden, f.optional.hidden, f.input.readOnly], [false, true, true, true]);
    assertEqual(f.api.read(), undefined, 'il foglio non la manda: resta com\'è');
    assertEqual(anchors(f.links).length, 1);
    assertEqual([f.left.hidden, f.big.textContent], [true, ''], 'niente caratteri rimasti né avvisi: non si scrive');
    f.api.load('', { locked: true });
    assertEqual([f.field.hidden, f.button.hidden], [true, true], 'senza nota non c\'è nemmeno il pulsante');
    f.api.load('');
    assertEqual([f.button.hidden, f.input.readOnly, f.optional.hidden], [false, false, false], 'un foglio dopo torna come prima');
    f.done();
  });

  test('Nota nella pagina: quello che arriva dalla frase apre il campo, e tolto lo richiude', () => {
    const f = makeField();
    f.api.load('');
    f.api.write('https://ilpost.it/x');
    assertEqual([f.field.hidden, f.button.hidden, f.input.value, f.api.text()], [false, true, 'https://ilpost.it/x', 'https://ilpost.it/x']);
    assertEqual(f.api.read(), 'https://ilpost.it/x', 'per il foglio è scritto adesso');
    assertEqual(anchors(f.links).map(link => link.textContent), ['ilpost.it']);
    f.api.write('');
    assertEqual([f.field.hidden, f.button.hidden, f.links.hidden, f.api.read()], [true, false, true, undefined], 'com\'era');
    f.done();
  });

  test('Nota nella pagina: il campo aperto o scritto a mano resta aperto anche se la frase lo svuota', () => {
    const f = makeField();
    f.api.load('');
    f.button.click();
    f.api.write('');
    assertEqual(f.field.hidden, false, 'aperto con «Nota»');
    f.api.load('');
    f.api.write('https://ilpost.it/x');
    f.write('https://ilpost.it/x da leggere');
    f.api.write('');
    assertEqual([f.field.hidden, f.button.hidden], [false, true], 'ci ha scritto chi usa il foglio');
    f.api.load('');
    assertEqual([f.field.hidden, f.button.hidden], [true, false], 'il foglio dopo riparte chiuso');
    f.done();
  });

  test('Nota nella pagina: che cosa non ci sta si legge sotto, e si sente, finché la nota non si cambia a mano', () => {
    const f = makeField();
    const cut = 'Il testo è più lungo di una nota: qui ce n\'è solo l\'inizio.';
    f.api.load('');
    f.api.write('x'.repeat(995), cut);
    assertEqual([f.left.hidden, f.left.textContent, f.live.textContent, f.api.left()], [false, cut, cut, cut], 'al posto dei caratteri rimasti');
    f.write('x'.repeat(990));
    assertEqual([f.left.textContent, f.live.textContent, f.api.left()], ['Ti restano 10 caratteri.', 'Ti restano 20 caratteri o meno.', ''], 'cambiata: tornano i caratteri rimasti');
    f.api.write('', 'Il link non ci sta nella nota.');
    assertEqual([f.field.hidden, f.left.textContent], [false, 'Il link non ci sta nella nota.'], 'anche senza testo, se c\'è qualcosa da dire');
    f.api.load('');
    assertEqual([f.field.hidden, f.left.hidden, f.api.left()], [true, true, ''], 'il foglio dopo non lo ripete');
    f.done();
  });

  test('Nota nella pagina: i caratteri rimasti si vedono dagli ultimi 100, e si sentono solo in tre momenti', () => {
    const f = makeField();
    const heard = [];
    const observer = new MutationObserver(() => {});
    observer.observe(f.live, { childList: true, characterData: true, subtree: true });
    f.api.load('');
    f.button.click();
    f.write('x'.repeat(899));
    assertEqual([f.left.hidden, f.live.textContent], [true, '']);
    f.write('x'.repeat(900));
    assertEqual([f.left.hidden, f.left.textContent], [false, 'Ti restano 100 caratteri.']);
    observer.takeRecords();
    for (let n = 901; n <= 1000; n++) {
      f.write('x'.repeat(n));
      if (observer.takeRecords().length) heard.push(n + ': ' + f.live.textContent);
    }
    assertEqual(heard, ['980: Ti restano 20 caratteri o meno.', '1000: La nota è piena: al massimo 1000 caratteri.']);
    assertEqual(f.left.textContent, 'La nota è piena: al massimo 1000 caratteri.');
    f.write('corta');
    assertEqual([f.left.hidden, f.live.textContent], [true, '']);
    observer.disconnect();
    f.done();
  });

  test('Nota nella pagina: «troppo grande per l\'account» compare solo con una nota, e va via da solo', () => {
    let big = true;
    let asked = 0;
    const f = makeField({ tooBig: () => { asked += 1; return big; } });
    f.api.load('');
    assertEqual([f.big.textContent, asked], ['', 0], 'senza nota non si chiede nemmeno');
    f.button.click();
    f.write('私'.repeat(1000));
    assertEqual(f.big.textContent, UI.TOO_BIG);
    big = false; // per esempio si è tolto un passo
    f.api.check();
    assertEqual(f.big.textContent, '');
    big = true;
    f.api.check();
    assertEqual(f.big.textContent, UI.TOO_BIG);
    f.write('');
    assertEqual(f.big.textContent, '');
    f.done();
  });

  test('Nota nella pagina: dove il browser non lo fa da solo, l\'altezza del campo segue il testo', () => {
    const f = makeField({ grows: false });
    f.api.load('una riga');
    f.api.fit();
    const low = f.input.offsetHeight;
    f.root.scrollTop = 40;
    f.write(Array.from({ length: 12 }, (_, i) => 'riga ' + i).join('\n'));
    assert(f.input.offsetHeight >= low + 9 * 20, low + ' → ' + f.input.offsetHeight);
    assert(f.input.scrollHeight <= f.input.clientHeight, 'il testo ci sta tutto');
    f.write('una riga');
    assertEqual(f.input.offsetHeight, low, 'e si riabbassa');
    f.done();
    // Dove lo fa il CSS (field-sizing) l'altezza non si tocca
    const g = makeField({ grows: true });
    g.api.load('uno\ndue\ntre\nquattro');
    g.api.fit();
    assertEqual(g.input.style.height, '');
    g.done();
  });
})();
