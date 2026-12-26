/*
 * Test delle liste da spuntare nella pagina (js/ui-checklist.js, P-016 passo 16.1; specifica in docs/da-spuntare.md): le
 * righe, spuntare senza che niente si sposti sotto il dito, scrivere e incollare, le due azioni sulle spuntate, le card di
 * «Tutte», la domanda di Aura e il foglio di una cosa; la spesa divisa per reparto (passo 16.2, docs/reparti.md) e gli
 * ordini detti a parole (passo 16.3, docs/a-parole.md); le solite cose (passo 16.4, js/ui-usual.js, docs/le-solite.md). Con elementi finti che hanno gli stessi id di quelli veri; la logica è
 * in checklist.test.js, aisles.test.js e spoken.test.js.
 */
(function () {
  'use strict';

  const { test, assert, assertEqual } = window.AuraTest;
  const { checklistUI: UI, checklist: CK, spoken: SP, lists: L, awake } = window.Aura;

  const SPESA = { id: 'spesa', name: 'Spesa', color: 'green', createdAt: 1, tick: true, aisles: false }; // un elenco solo
  const MARKET = { ...SPESA, aisles: true }; // in ordine di reparto
  const VALIGIA = { id: 'valigia', name: 'Valigia', color: 'blue', createdAt: 2, tick: true };
  const CASA = { id: 'casa', name: 'Casa', color: 'orange', createdAt: 3 };
  const item = (id, title, extra) => ({ id, list: 'spesa', title, got: null, createdAt: 100, ...extra });
  const task = (id, title, extra) => ({
    id, title, duration: 30, energy: 'medium', date: null, time: null, done: false, createdAt: 50, completedAt: null, pointsAwarded: null, repeat: null, seriesId: null, ...extra
  });
  // Latte e Pane da prendere, in quest'ordine, e Sale già spuntato
  const some = () => [item('latte', 'Latte', { createdAt: 102 }), item('pane', 'Pane', { createdAt: 101, note: '\nintegrale\naltro' }), item('sale', 'Sale', { got: 90 })];
  const later = ms => new Promise(resolve => setTimeout(resolve, ms));

  /** Un elemento da «tag#id.classe» (la classe facoltativa), con attributi, testo e figli. */
  function node(what, attrs = {}, ...children) {
    const [, tag, id, cls] = what.match(/^([a-z0-9]+)(?:#([a-z0-9-]+))?(?:\.(.+))?$/);
    const el = document.createElement(tag);
    if (id) el.id = id;
    if (cls) el.className = cls.replace(/\./g, ' ');
    Object.keys(attrs).forEach(name => el.setAttribute(name, attrs[name]));
    children.forEach(child => el.append(child));
    return el;
  }

  const button = (what, text = '') => node(what, { type: 'button' }, text);
  const template = (id, content) => {
    const holder = node('template#' + id);
    holder.content.appendChild(content);
    return holder;
  };

  /** Focus e il foglio di una cosa, e un ctx come quello di app.js: lo stato in `page.state`, la lista scelta in `page.chosen`. */
  function start({ lists = [SPESA, VALIGIA, CASA], tasks = [], items = some(), chosen = 'spesa' } = {}) {
    const main = node('main', { tabindex: '-1' },
      node('div#tick-offer', {}, node('h2#tick-offer-title'), node('p#tick-offer-text'), button('button#tick-offer-yes', 'Sì'), button('button#tick-offer-no', 'No')),
      node('section#tick', {}, node('h2#tick-title'),
        node('form#tick-form', {}, node('input#tick-field', { type: 'text' }), node('button#tick-add', { type: 'submit' })),
        node('p#tick-note'), node('p#tick-live'), node('div#usual', { 'data-flip': 'usual' }, node('span#usual-title'), node('div#usual-row')), node('ul#tick-open'), node('div#tick-aisles'),
        node('div#tick-empty', {}, node('p#tick-empty-title'), node('p#tick-empty-text'))),
      node('section#tick-lists', {}, node('ul#tick-cards')),
      node('details#ticked', { open: '' }, node('summary', { 'data-flip': 'ticked' }, node('span#ticked-count')), node('ul#tick-got'),
        button('button#tick-reset', 'Rimettile tutte'), button('button#tick-clear', 'Togli le spuntate')));
    const sheet = node('dialog#tick-sheet', {}, node('form#tick-edit', {},
      node('h2#tick-sheet-title', { tabindex: '-1' }), node('input#tick-name', { type: 'text' }), node('p#err-tick-name'),
      node('div#tick-aisle', {}, node('div#tick-aisle-fold', {}, node('button.fold__button', { type: 'button', 'aria-expanded': 'false' }, node('span.fold__value')),
        node('div.fold__body', { hidden: '' }, node('div#tick-aisle-chips')))),
      node('div#tick-habit', {}, node('span#tick-habit-hint'), node('input#tick-usual', { type: 'checkbox' })), node('textarea#tick-memo'), node('ul#tick-links'),
      node('fieldset#tick-where', {}, node('div#tick-where-chips'), node('p#tick-where-hint')), button('button#tick-delete', 'Elimina'), node('button', { type: 'submit' }, 'Salva')));
    const row = node('li.tick-row', {}, node('label', {}, node('input.check__input', { type: 'checkbox' }),
      node('span', {}, node('span.tick-row__title'), ' ', node('span.tick-row__note'))), button('button.tick-row__more'));
    const card = node('li', {}, node('button.tick-card', { type: 'button' }, node('span.tick-card__name'), ' ', node('span.tick-card__count'), node('span.tick-card__preview')));
    const icon = id => {
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.appendChild(document.createElementNS('http://www.w3.org/2000/svg', 'use')).id = id;
      return svg;
    };
    sheet.querySelector('.fold__button').prepend(icon('tick-aisle-icon'));
    const aisle = node('div.aisle', {}, node('h3.aisle__title', {}, icon(''), node('span.aisle__name')), node('ul.tick-list'), node('p.aisle__hint', { hidden: '' }));
    const usual = node('button.usual__chip', { type: 'button', 'aria-pressed': 'false' }, icon(''), node('span.usual__name'));
    const box = node('div', {}, main, sheet, template('usual-chip-template', usual), template('tick-row-template', row), template('tick-card-template', card), template('tick-aisle-template', aisle));
    document.body.appendChild(box);
    const el = id => document.getElementById(id);
    const page = { state: { lists, tasks, items }, chosen, toasts: [], saves: 0, buzz: 0, kept: 0, asked: [], box, main, sheet, el, full: false };
    page.ui = UI.init({
      getState: () => page.state,
      commitState: change => {
        page.state = CK.settle({ ...page.state, ...change }); // come in app.js: anche non salvata, la modifica si vede
        page.saves++;
        page.ui.render();
        return !page.full;
      },
      shown: () => L.find(page.state.lists, page.chosen),
      choose: id => {
        page.asked.push(id);
        page.chosen = id;
        page.ui.render();
      },
      root: main,
      requestPersistence: () => { page.kept++; },
      showToast: (message, options = {}) => page.toasts.push({ message, ...options }),
      vibrate: () => { page.buzz++; },
      openSheet: dialog => { if (!dialog.open) dialog.show(); },
      // «close» il browser lo manda con un fotogramma, che nella pagina dei test può non arrivare: qui subito
      closeSheet: dialog => {
        dialog.close();
        dialog.dispatchEvent(new Event('close'));
      },
      setupSheet: () => {},
      setAutofocus: () => {},
      showPart: () => {}
    });
    page.ui.render();
    page.rows = id => Array.from(el(id).querySelectorAll('.tick-row'), li => li.querySelector('.tick-row__title').textContent);
    page.both = () => [page.rows('tick-open').concat(page.rows('tick-aisles')), page.rows('tick-got')];
    page.aisles = () => Array.from(el('tick-aisles').children, part => [part.querySelector('.aisle__name').textContent].concat(Array.from(part.querySelectorAll('.tick-row__title'), title => title.textContent)));
    page.row = title => Array.from(main.querySelectorAll('.tick-row')).find(li => li.querySelector('.tick-row__title').textContent === title);
    page.tap = title => page.row(title).querySelector('input').click();
    page.titles = () => page.state.items.map(entry => (entry.got === null ? '' : '✓ ') + entry.title);
    page.write = text => {
      el('tick-field').value = text;
      el('tick-form').dispatchEvent(new Event('submit', { cancelable: true }));
    };
    page.paste = text => {
      const data = new DataTransfer();
      data.setData('text/plain', text);
      const event = new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true });
      el('tick-field').dispatchEvent(event);
      return event.defaultPrevented;
    };
    page.last = () => page.toasts[page.toasts.length - 1];
    page.chips = () => (el('usual').hidden ? null : Array.from(el('usual-row').children, chip => (chip.getAttribute('aria-pressed') === 'true' ? '✓ ' : '') + chip.textContent));
    page.chip = name => Array.from(el('usual-row').children).find(chip => chip.textContent === name);
    page.edit = title => page.row(title).querySelector('.tick-row__more').click();
    page.save = () => el('tick-edit').dispatchEvent(new Event('submit', { cancelable: true }));
    page.pick = name => Array.from(el('tick-where-chips').children).find(chip => chip.textContent === name).click();
    page.aisle = name => Array.from(el('tick-aisle-chips').children).find(chip => chip.textContent === name).click();
    page.fold = () => {
      const value = sheet.querySelector('.fold__value');
      const pressed = Array.from(el('tick-aisle-chips').children).filter(chip => chip.getAttribute('aria-pressed') === 'true').map(chip => chip.textContent);
      return [el('tick-aisle').hidden, value.textContent, value.classList.contains('is-set'), pressed];
    };
    page.rename = text => {
      el('tick-name').value = text;
      el('tick-name').dispatchEvent(new Event('input'));
    };
    return page;
  }

  /** Un test con la pagina finta, che alla fine sparisce anche se qualcosa non va. */
  function pageTest(name, options, run) {
    test('da spuntare (pagina): ' + name, async () => {
      const page = start(options);
      try {
        await run(page);
      } finally {
        page.box.remove();
      }
    });
  }

  /* ---------- Le righe ---------- */

  pageTest('la lista scelta: il campo, le cose da prendere e le spuntate', {}, page => {
    const { el } = page;
    assertEqual([el('tick').hidden, el('ticked').hidden, el('tick-lists').hidden, el('tick-offer').hidden, el('tick-empty').hidden], [false, false, true, true, true]);
    assertEqual([page.both(), el('ticked-count').textContent], [[['Latte', 'Pane'], ['Sale']], '1']);
    assertEqual([el('tick-title').textContent, el('tick-field').placeholder, el('tick-field').getAttribute('aria-label'), el('tick').dataset.color, el('ticked').dataset.color],
      ['Spesa, da spuntare', 'Aggiungi: latte, pane, uova', 'Aggiungi a Spesa', 'green', 'green']);
    const [latte, pane, sale] = ['Latte', 'Pane', 'Sale'].map(page.row);
    assertEqual([latte, pane].map(row => [row.querySelector('.tick-row__note').hidden, row.querySelector('.tick-row__note').textContent]), [[true, ''], [false, 'integrale']], 'della nota, la prima riga scritta');
    assertEqual([latte.querySelector('input').checked, sale.querySelector('input').checked, latte.className, sale.className], [false, true, 'tick-row', 'tick-row is-got']);
    assertEqual(latte.querySelector('.tick-row__more').getAttribute('aria-label'), 'Modifica Latte');
  });

  pageTest('una lista vuota, e una con tutto spuntato', { chosen: 'valigia' }, page => {
    const { el } = page;
    assertEqual([el('tick-empty').hidden, el('tick-empty-title').textContent, el('ticked').hidden, el('tick-field').placeholder], [false, 'Niente da spuntare', true, 'Aggiungi: calzini, caricatore']);
    page.state = { ...page.state, items: [item('latte', 'Latte', { got: 5 })] };
    page.chosen = 'spesa';
    page.ui.render();
    assertEqual([el('tick-empty').hidden, el('tick-empty-title').textContent, el('ticked').hidden], [false, 'Hai spuntato tutto 🎉', false]);
  });

  pageTest('con una lista di attività, o senza, non c\'è niente di nuovo', { chosen: 'casa' }, page => {
    const { el } = page;
    const hidden = () => ['tick', 'ticked', 'tick-lists', 'tick-offer'].map(id => el(id).hidden);
    assertEqual(hidden(), [true, true, true, true]);
    page.state = { lists: [CASA], tasks: [], items: [] };
    page.chosen = null;
    page.ui.render();
    assertEqual(hidden(), [true, true, true, true]);
  });

  /* ---------- Spuntare ---------- */

  pageTest('spuntando la riga resta dov\'è, e poi passano tutte insieme', {}, async page => {
    const latte = page.row('Latte');
    page.tap('Latte');
    assertEqual([page.titles(), page.saves, page.buzz], [['✓ Latte', 'Pane', '✓ Sale'], 1, 1], 'salvata subito');
    assertEqual([page.both(), latte.classList.contains('is-got'), page.el('ticked-count').textContent], [[['Latte', 'Pane'], ['Sale']], true, '1'], 'barrata, ma non si è mossa');
    page.tap('Sale'); // una già spuntata si rimette: anche lei resta dov'è
    assertEqual([page.titles(), page.both(), page.buzz], [['✓ Latte', 'Pane', 'Sale'], [['Latte', 'Pane'], ['Sale']], 1]);
    await later(900);
    page.tap('Pane');
    await later(1100); // due secondi dal primo tocco, uno dall'ultimo: si può ancora correggere senza rincorrere le righe
    assertEqual(page.both(), [['Latte', 'Pane'], ['Sale']]);
    await later(900);
    assertEqual([page.both(), page.el('ticked-count').textContent], [[['Sale'], ['Pane', 'Latte']], '2'], 'l\'ultima spuntata sta in cima');
    assert(page.row('Latte') === latte, 'è la stessa riga di prima');
  });

  pageTest('un tocco sbagliato si corregge con un altro tocco', {}, async page => {
    page.tap('Pane');
    page.tap('Pane');
    assertEqual([page.titles(), page.both()], [['Latte', 'Pane', '✓ Sale'], [['Latte', 'Pane'], ['Sale']]]);
    await later(1750);
    assertEqual(page.both(), [['Latte', 'Pane'], ['Sale']], 'e resta al suo posto');
    page.tap('Latte');
    page.tap('Pane');
    await later(80);
    assertEqual(page.el('tick-live').textContent, 'Hai spuntato tutto', 'lo dice il lettore di schermo');
    page.chosen = 'valigia'; // cambiando lista non si aspetta
    page.ui.render();
    page.chosen = 'spesa';
    page.ui.render();
    assertEqual(page.both()[0], []);
  });

  /* ---------- Aggiungere ---------- */

  pageTest('una riga di nomi: entrano in cima, il campo si svuota', { items: [] }, async page => {
    page.write('latte, pane e uova');
    assertEqual([page.both()[0], page.el('tick-field').value, page.saves, page.kept], [['Latte', 'Pane', 'Uova'], '', 1, 1], 'la prima volta Aura chiede di conservare i dati');
    assertEqual(document.activeElement && document.activeElement.id, 'tick-field', 'e si continua a scrivere');
    page.write('  ');
    assertEqual(page.saves, 1, 'niente di scritto: non succede niente');
    page.write('burro');
    assertEqual([page.both()[0], page.kept, page.toasts], [['Burro', 'Latte', 'Pane', 'Uova'], 1, []], 'si vede: nessun avviso');
    assert(page.row('Burro').classList.contains('is-new') && page.el('tick-note').hidden);
    await later(80);
    assertEqual(page.el('tick-live').textContent, 'Aggiunto: Burro');
  });

  pageTest('quello che c\'è già non raddoppia, e lo spuntato torna in cima', {}, page => {
    page.write('sale, latte, 2 pane');
    assertEqual([page.titles().sort(), page.both()], [['2 pane', 'Latte', 'Sale'], [['Sale', 'Latte', '2 pane'], []]]);
    assertEqual([page.el('tick-note').hidden, page.el('tick-note').textContent], [false, 'Già in lista: Latte, 2 pane.']);
    assert(['Sale', 'Latte', '2 pane'].every(title => page.row(title).classList.contains('is-new')), 'si illuminano tutte');
    page.tap('Latte');
    page.write('latte'); // spuntata da un momento, e ancora al suo posto: torna da prendere
    assertEqual([page.both(), page.titles().includes('Latte')], [[['Latte', 'Sale', '2 pane'], []], true]);
    page.chosen = 'valigia';
    page.ui.render();
    assert(page.el('tick-note').hidden, 'in un\'altra lista la riga non c\'entra più');
  });

  pageTest('un elenco incollato entra tutto, con «Annulla»', {}, page => {
    assert(!page.paste('latte e burro'), 'una riga sola la incolla il browser');
    assertEqual(page.saves, 0);
    assert(page.paste('Spesa:\n- burro\n- sale\n- latte\n\nGià spuntate:\n- vino'));
    assertEqual([page.both(), page.last().message], [[['Burro', 'Sale', 'Latte', 'Pane'], []], '2 cose aggiunte']);
    page.last().onAction();
    assertEqual([page.both(), page.titles()], [[['Latte', 'Pane'], ['Sale']], ['Latte', 'Pane', '✓ Sale']]);
    assert(page.paste('Già spuntate:\n- vino'), 'niente da aggiungere: nemmeno il testo nel campo');
    assertEqual([page.saves, page.toasts.length], [2, 1]);
  });

  /* ---------- Le spuntate ---------- */

  pageTest('«Rimettile tutte» e «Togli le spuntate», con «Annulla»', { items: some().map(entry => (entry.id === 'pane' ? { ...entry, got: 95 } : entry)) }, page => {
    page.el('tick-reset').click();
    assertEqual([page.both(), page.last().message, page.el('ticked').hidden], [[['Latte', 'Pane', 'Sale'], []], '2 cose rimesse in lista', true]);
    page.last().onAction();
    assertEqual(page.both(), [['Latte'], ['Pane', 'Sale']]);
    page.tap('Latte'); // sta ancora dov'era, ma è spuntata: se ne va con le altre
    page.el('tick-clear').click();
    assertEqual([page.both(), CK.visible(page.state.items), page.last().message], [[[], []], [], 'Tolte 3 cose spuntate']);
    page.last().onAction();
    assertEqual(page.titles().sort(), ['✓ Latte', '✓ Pane', '✓ Sale']);
  });

  /* ---------- Le solite cose (passo 16.4) ---------- */

  const DAY = 24 * 60 * 60 * 1000;
  const ago = (...days) => days.map(day => Date.now() - day * DAY);
  /** Una cosa tolta, spuntata tanti giorni fa. */
  const gone = (id, title, ...days) => item(id, title, { got: Date.now() - days[days.length - 1] * DAY, past: ago(...days), away: true });
  const habits = () => [item('sale', 'Sale'), gone('latte', 'Latte', 22, 15, 8), gone('pane', 'Pane', 15, 8), gone('riso', 'Riso', 40, 1), gone('torta', 'Torta', 9)];

  pageTest('le solite: un tocco le mette in lista, un altro le ritoglie, e intanto la riga non si muove', { items: habits() }, async page => {
    const before = page.state.items;
    assertEqual([page.chips(), page.both()], [['Latte', 'Pane', 'Riso'], [['Sale'], []]], 'non la torta, presa una volta sola');
    const [latte, pane, riso] = ['Latte', 'Pane', 'Riso'].map(page.chip);
    latte.click();
    pane.click();
    assertEqual([page.chips(), page.both()[0], page.saves, page.toasts], [['✓ Latte', '✓ Pane', 'Riso'], ['Pane', 'Latte', 'Sale'], 2, []]);
    assert(page.row('Pane').classList.contains('is-new'), 'si vede dove è finita');
    await later(80);
    assertEqual(page.el('tick-live').textContent, 'Aggiunto: Pane');
    pane.click();
    assertEqual([page.chips(), page.both()[0]], [['✓ Latte', 'Pane', 'Riso'], ['Latte', 'Sale']]);
    assert(CK.find(page.state.items, 'pane') === before[2], 'torna com\'era, con le sue volte');
    await later(1100);
    page.ui.render();
    assertEqual(page.chips(), ['✓ Latte', 'Pane', 'Riso'], 'finché si sceglie restano tutte dove sono');
    await later(700);
    assertEqual(page.chips(), ['Pane', 'Riso'], 'poi quella messa in lista lascia il posto');
    assert(page.chip('Riso') === riso, 'le altre sono gli stessi pulsanti di prima');
  });

  pageTest('le solite: senza niente da prendere, e in un\'altra lista', { items: habits().slice(1) }, page => {
    assertEqual(page.el('tick-empty-text').textContent, 'Scrivi qui sopra quello che serve, o tocca le solite.');
    page.chip('Latte').click();
    page.chosen = 'valigia';
    page.ui.render();
    assertEqual(page.chips(), null, 'in valigia non c\'è niente di solito');
    page.chosen = 'spesa';
    page.ui.render();
    assertEqual(page.chips(), ['Pane', 'Riso'], 'tornando non si aspetta');
    page.tap('Latte');
    assertEqual(page.chips(), ['Pane', 'Riso'], 'spuntata adesso, non si propone');
    page.chosen = 'casa';
    page.ui.render();
    assertEqual(page.chips(), null);
  });

  pageTest('le solite: dal foglio si può togliere una cosa dalle solite, e rimetterla', { items: habits().concat(item('uova', 'Uova', { past: ago(21, 14, 7) })) }, page => {
    const { el } = page;
    const flip = () => { el('tick-usual').checked = !el('tick-usual').checked; el('tick-usual').dispatchEvent(new Event('change')); };
    page.edit('Sale');
    assert(el('tick-habit').hidden, 'il sale non è mai tornato: non c\'è niente da scegliere');
    page.save();
    assertEqual(page.saves, 0);
    page.edit('Uova');
    assertEqual([el('tick-habit').hidden, el('tick-usual').checked, el('tick-habit-hint').textContent], [false, true, 'Di solito torna ogni settimana: quando manca, la trovi sotto il campo.']);
    flip();
    assertEqual(el('tick-habit-hint').textContent, 'Aura non te la propone più.');
    page.save();
    assertEqual([CK.find(page.state.items, 'uova').usual, page.last().message], [false, 'Modifiche salvate']);
    page.edit('Uova');
    assertEqual([el('tick-habit').hidden, el('tick-usual').checked], [false, false]);
    flip();
    page.save();
    assert(!('usual' in CK.find(page.state.items, 'uova')));
  });

  pageTest('mentre si spunta lo schermo resta acceso, fino a un\'altra lista', {}, page => {
    const { keep, drop } = awake;
    const calls = [];
    Object.assign(awake, { keep: reason => calls.push('+' + reason), drop: reason => calls.push('-' + reason) });
    try {
      page.write('burro');
      assertEqual(calls, [], 'scrivere non basta');
      page.tap('Latte');
      page.tap('Pane');
      page.tap('Pane');
      assertEqual(calls, ['+spunta', '+spunta'], 'togliere una spunta non conta');
      page.chosen = 'valigia';
      page.ui.render();
      assertEqual(calls.slice(2), ['-spunta']);
    } finally {
      Object.assign(awake, { keep, drop });
    }
  });

  /* ---------- In «Tutte» ---------- */

  pageTest('in «Tutte» una card per ogni lista con qualcosa da prendere', { chosen: null, items: some().concat(item('calze', 'Calze', { list: 'valigia', got: 3 }), item('x', 'Altrove', { list: 'mai-vista' })) }, page => {
    const { el } = page;
    const cards = () => Array.from(el('tick-cards').children, li => li.textContent);
    assertEqual([el('tick').hidden, el('ticked').hidden, el('tick-lists').hidden, cards()], [true, true, false, ['Spesa 2 coseLatte, Pane']]);
    const [first] = el('tick-cards').children;
    page.ui.render();
    assert(el('tick-cards').firstChild === first, 'se non cambia niente resta la stessa');
    first.firstElementChild.click();
    assertEqual([page.asked, el('tick').hidden, page.both()[0]], [['spesa'], false, ['Latte', 'Pane']]);
    page.chosen = null;
    page.state = { ...page.state, items: some().slice(2) };
    page.ui.render();
    assertEqual([el('tick-lists').hidden, cards()], [true, []], 'finita la spesa, la card se ne va');
  });

  /* ---------- La domanda di Aura ---------- */

  const old = { id: 'spesa', name: 'Spesa', color: 'green', createdAt: 1 }; // nata prima delle liste da spuntare
  const groceries = () => [task('a', 'Latte', { list: 'spesa' }), task('b', 'Fare la spesa', { list: 'spesa', date: '2026-12-17' })];

  pageTest('una «Spesa» nata prima: Aura lo chiede, e «Sì» si annulla', { lists: [old, CASA], tasks: groceries(), items: [] }, page => {
    const { el } = page;
    assertEqual([el('tick-offer').hidden, el('tick').hidden, el('tick-offer-title').textContent], [false, true, 'Una lista da spuntare?']);
    assert(el('tick-offer-text').textContent.endsWith('La sua attività senza un giorno diventa una cosa da spuntare.'));
    el('tick-offer-yes').click();
    assertEqual([page.state.lists[0].tick, page.titles(), page.state.tasks.map(entry => entry.id), el('tick-offer').hidden, page.both()[0]], [true, ['Latte'], ['b'], true, ['Latte']]);
    assertEqual(page.last().message, 'Adesso «Spesa» è da spuntare');
    page.last().onAction();
    assertEqual([page.state.lists[0], page.state.tasks.map(entry => entry.title).sort(), page.state.items, el('tick-offer').hidden], [old, ['Fare la spesa', 'Latte'], [], false]);
  });

  pageTest('«No, grazie» non lo chiede più', { lists: [old, CASA], tasks: groceries(), items: [] }, page => {
    page.el('tick-offer-no').click();
    assertEqual([page.state.lists[0].tick, page.state.tasks.length, page.el('tick-offer').hidden, page.last().action], [false, 2, true, undefined]);
    page.chosen = 'casa';
    page.ui.render();
    assert(page.el('tick-offer').hidden, 'e di «Casa» non lo chiede mai');
  });

  /* ---------- Il foglio di una cosa ---------- */

  pageTest('il foglio: nome e nota, con «Annulla»', {}, page => {
    const { el } = page;
    page.edit('Pane');
    assertEqual([page.sheet.open, el('tick-name').value, el('tick-memo').value, el('tick-links').hidden, el('tick-where').hidden], [true, 'Pane', '\nintegrale\naltro', true, false]);
    el('tick-name').value = '   ';
    page.save();
    assertEqual([page.sheet.open, el('err-tick-name').textContent, el('tick-name').getAttribute('aria-invalid'), page.saves], [true, 'Scrivi un nome.', 'true', 0]);
    el('tick-name').value = 'Pane nero';
    el('tick-name').dispatchEvent(new Event('input'));
    el('tick-memo').value = 'https://example.com/pane';
    el('tick-memo').dispatchEvent(new Event('input'));
    assertEqual([el('err-tick-name').hidden, el('tick-name').hasAttribute('aria-invalid'), el('tick-links').hidden], [true, false, false]);
    page.save();
    assertEqual([page.sheet.open, page.both()[0], page.state.items[1].note, page.last().message], [false, ['Latte', 'Pane nero'], 'https://example.com/pane', 'Modifiche salvate']);
    page.last().onAction();
    assertEqual([page.both()[0], page.state.items[1].note], [['Latte', 'Pane'], '\nintegrale\naltro']);
    page.edit('Latte');
    page.save();
    assertEqual([page.sheet.open, page.saves, page.toasts.length], [false, 2, 1], 'senza modifiche si chiude e basta');
  });

  pageTest('il foglio: in un\'altra lista, anche di attività', {}, page => {
    const { el } = page;
    page.edit('Latte');
    assertEqual(Array.from(el('tick-where-chips').children, chip => chip.textContent + (chip.getAttribute('aria-pressed') === 'true' ? '*' : '')), ['Spesa*', 'Valigia', 'Casa']);
    page.pick('Valigia');
    assertEqual(el('tick-where-hint').textContent, '');
    page.save();
    assertEqual([page.both()[0], page.state.items.find(entry => entry.id === 'latte').list, page.last().message], [['Pane'], 'valigia', 'Messa in «Valigia»']);
    page.last().onAction();
    assertEqual(page.both()[0], ['Latte', 'Pane']);
    page.edit('Pane');
    page.pick('Casa');
    assertEqual(el('tick-where-hint').textContent, 'In «Casa» diventa un\'attività, senza un giorno.');
    page.save();
    assertEqual([page.titles(), page.state.tasks.map(entry => [entry.id, entry.title, entry.list, entry.date])], [['Latte', '✓ Sale'], [['pane', 'Pane', 'casa', null]]]);
    page.last().onAction();
    assertEqual([page.state.tasks, page.both()], [[], [['Latte', 'Pane'], ['Sale']]]);
  });

  pageTest('il foglio: «Elimina», e il fuoco sulla riga accanto', {}, page => {
    page.edit('Latte');
    page.el('tick-delete').click();
    assertEqual([page.sheet.open, page.both()[0], page.last().message], [false, ['Pane'], 'Eliminato: Latte']);
    assert(document.activeElement === page.row('Pane').querySelector('input'));
    page.last().onAction();
    assertEqual(page.both()[0], ['Latte', 'Pane']);
    page.edit('Pane');
    page.state = { ...page.state, items: some().slice(0, 1) }; // intanto tolta su un altro dispositivo
    page.save();
    assertEqual([page.sheet.open, page.last().message], [false, 'Questa cosa non c\'è più']);
  });

  /* ---------- Il fuoco ---------- */

  pageTest('se il pulsante premuto sparisce, il fuoco resta nella pagina', { items: some().filter(entry => entry.id !== 'pane') }, page => {
    const press = id => {
      page.el(id).focus();
      page.el(id).click();
      return document.activeElement === page.main;
    };
    assertEqual([press('tick-clear'), page.el('ticked').hidden], [true, true], 'non c\'è più niente di spuntato');
    page.last().onAction();
    assertEqual([press('tick-reset'), page.el('ticked').hidden], [true, true]);
    page.last().onAction();
    page.edit('Latte');
    page.el('tick-delete').focus();
    page.el('tick-delete').click();
    assertEqual([page.both()[0], document.activeElement === page.main], [[], true], 'era l\'unica: non c\'è una riga accanto');
  });

  /* ---------- In ordine di reparto ---------- */

  const market = () => [item('latte', 'Latte', { createdAt: 104 }), item('regalo', 'Regalo', { createdAt: 103 }), item('mele', 'Mele', { createdAt: 102 }), item('uova', 'Uova', { createdAt: 101 }), item('sale', 'Sale', { got: 90 })];

  pageTest('in ordine di reparto: ogni cosa sotto il nome del suo', { lists: [MARKET, CASA], items: market() }, page => {
    const { el } = page;
    assertEqual([page.aisles(), page.rows('tick-open'), page.rows('tick-got')], [[['Frutta e verdura', 'Mele'], ['Latte, uova e frigo', 'Latte', 'Uova'], ['Altro', 'Regalo']], [], ['Sale']]);
    const [first, , other] = el('tick-aisles').children;
    const title = first.querySelector('.aisle__title');
    assertEqual([first.querySelector('ul').getAttribute('aria-labelledby') === title.id, title.id !== '', title.querySelector('use').getAttribute('href')], [true, true, '#i-aisle-produce']);
    const hint = part => part.querySelector('.aisle__hint');
    assertEqual([hint(first).hidden, hint(other).hidden, hint(other).textContent.startsWith('Con i tre puntini')], [true, false, true], 'come si sposta, solo sotto «Altro»');
    page.state = { ...page.state, items: market().concat(item('v', 'Colla', { list: 'valigia', aisle: 'other' })) };
    page.ui.render();
    assert(hint(other).hidden, 'chi l\'ha già fatto, anche in un\'altra lista, lo sa');
  });

  pageTest('in ordine di reparto: se è tutto in «Altro» l\'elenco è uno solo', { lists: [MARKET, CASA], items: [item('a', 'Regalo', { createdAt: 102 }), item('b', 'Biglietto')] }, page => {
    assertEqual([page.aisles(), page.rows('tick-open')], [[], ['Regalo', 'Biglietto']]);
    const row = page.row('Regalo');
    page.write('pane');
    assertEqual([page.aisles(), page.rows('tick-open'), page.row('Regalo') === row], [[['Pane', 'Pane'], ['Altro', 'Regalo', 'Biglietto']], [], true]);
  });

  pageTest('in ordine di reparto: spuntando la riga resta dov\'è, poi un reparto vuoto se ne va', { lists: [MARKET, CASA], items: market() }, async page => {
    const [first, second] = page.el('tick-aisles').children;
    page.tap('Mele');
    page.tap('Latte');
    assertEqual(page.aisles().map(part => part.length), [2, 3, 2], 'non si è mosso niente');
    await later(1750);
    assertEqual([page.aisles(), page.rows('tick-got')], [[['Latte, uova e frigo', 'Uova'], ['Altro', 'Regalo']], ['Latte', 'Mele', 'Sale']]);
    assert(page.el('tick-aisles').firstElementChild === second, 'gli altri sono quelli di prima');
    page.tap('Mele');
    await later(1750);
    assertEqual(page.aisles()[0], ['Frutta e verdura', 'Mele']);
    assert(page.el('tick-aisles').firstElementChild !== first, 'tornato, è nuovo: quello di prima è servito per uscire');
  });

  pageTest('in ordine di reparto: sotto il campo si legge dove è finita', { lists: [MARKET, CASA], items: market() }, async page => {
    const note = () => page.el('tick-note').textContent;
    page.write('focaccia');
    assertEqual([note(), page.aisles()[1]], ['In «Pane»: Focaccia.', ['Pane', 'Focaccia']]);
    assert(page.row('Focaccia').classList.contains('is-new'));
    await later(80);
    assertEqual(page.el('tick-live').textContent, 'In «Pane»: Focaccia.', 'e lo dice il lettore di schermo');
    page.write('sale, latte');
    assertEqual(note(), 'In «Dispensa»: Sale. Già in lista: Latte.');
    page.write('pere, shampoo, vino');
    assertEqual(note(), '3 cose aggiunte, ognuna nel suo reparto.');
    page.write('latte');
    assertEqual(note(), 'Già in lista: Latte.');
  });

  pageTest('in ordine di reparto: dal foglio si sceglie un altro reparto, e la volta dopo ci torna da sola', { lists: [MARKET, VALIGIA, CASA], items: market() }, page => {
    page.edit('Regalo');
    assertEqual(page.fold(), [false, 'Altro', false, ['Altro']]);
    page.rename('Mele rosse');
    assertEqual([page.fold(), page.el('tick-aisle-icon').getAttribute('href')], [[false, 'Frutta e verdura', false, ['Frutta e verdura']], '#i-aisle-produce'], 'segue il nome');
    page.rename('Regalo');
    page.aisle('Casa e pulizie');
    assertEqual(page.fold(), [false, 'Casa e pulizie', true, ['Casa e pulizie']]);
    page.rename('Regalo per Luca');
    assertEqual(page.fold()[1], 'Casa e pulizie', 'scelto a mano, il nome non lo cambia più');
    page.save();
    assertEqual([page.aisles()[2], page.last().message, page.state.items.find(entry => entry.id === 'regalo').aisle], [['Casa e pulizie', 'Regalo per Luca'], 'Adesso è in «Casa e pulizie»', 'home']);
    page.last().onAction();
    assertEqual([page.aisles()[2], 'aisle' in page.state.items.find(entry => entry.id === 'regalo')], [['Altro', 'Regalo'], false]);
    page.edit('Regalo');
    page.aisle('Casa e pulizie');
    page.save();
    page.edit('Regalo');
    page.el('tick-delete').click();
    assertEqual([page.aisles().length, page.last().message, page.state.items.find(entry => entry.id === 'regalo').away], [2, 'Eliminato: Regalo', true]);
    page.write('regalo');
    assertEqual([page.aisles()[2], page.el('tick-note').textContent], [['Casa e pulizie', 'Regalo'], 'In «Casa e pulizie»: Regalo.']);
    page.edit('Regalo');
    page.aisle('Altro');
    assertEqual(page.fold(), [false, 'Altro', false, ['Altro']], 'quello di Aura: non è più una scelta');
    page.save();
    assertEqual([page.aisles()[2], 'aisle' in page.state.items.find(entry => entry.id === 'regalo')], [['Altro', 'Regalo'], false]);
  });

  pageTest('in ordine di reparto: la riga «Reparto» c\'è solo se la lista è così', { lists: [MARKET, VALIGIA, CASA], items: market() }, page => {
    page.edit('Latte');
    assertEqual(page.fold()[0], false);
    page.pick('Valigia');
    assertEqual(page.fold()[0], true);
    page.pick('Spesa');
    page.save();
    assertEqual([page.saves, page.toasts.length], [0, 0], 'guardare e basta non cambia niente');
    page.edit('Latte');
    page.rename('Latte per il corpo');
    page.save();
    assertEqual(page.last().message, 'Adesso è in «Igiene e salute»', 'anche se a spostarla è il nome');
  });

  pageTest('in ordine di reparto: «Elimina» porta il fuoco sulla riga accanto, anche di un altro reparto', { lists: [MARKET, CASA], items: market() }, page => {
    page.edit('Mele');
    page.el('tick-delete').click();
    assertEqual(page.aisles()[0], ['Latte, uova e frigo', 'Latte', 'Uova']);
    assert(document.activeElement === page.row('Latte').querySelector('input'));
  });

  pageTest('in ordine di reparto: anche nella card di «Tutte»', { lists: [MARKET, CASA], items: market(), chosen: null }, page => {
    assertEqual(page.el('tick-cards').textContent, 'Spesa 4 coseMele, Latte, Uova, Regalo');
  });

  /* ---------- Da «Cerca» ---------- */

  pageTest('una cosa cercata si porta in vista e si illumina, anche tra le spuntate', {}, page => {
    page.el('ticked').open = false;
    assertEqual([page.ui.reveal('sale'), page.el('ticked').open, page.row('Sale').classList.contains('is-new')], [true, true, true]);
    assertEqual([page.ui.reveal('mai-vista'), page.ui.reveal('latte')], [false, true]);
    page.ui.focusItem('latte');
    assert(document.activeElement === page.row('Latte').querySelector('input'));
    page.chosen = null;
    page.ui.render();
    assert(!page.ui.reveal('latte'), 'in «Tutte» le righe non ci sono');
  });

  /* ---------- Dette a parole (passo 16.3, js/spoken.js) ---------- */

  pageTest('nel campo le virgole non servono: «mele pane integrale e due litri di acqua»', { items: [] }, page => {
    page.write('mele pane integrale e due litri di acqua');
    assertEqual([page.both()[0], page.saves], [['Mele', 'Pane integrale', 'Due litri di acqua'], 1]);
    page.chosen = 'valigia';
    page.ui.render();
    page.write('calzini mutande e caricatore');
    assertEqual(page.both()[0], ['Calzini', 'Mutande', 'Caricatore']);
  });

  pageTest('un ordine detto a parole: si salva una volta, si illumina quello che cambia, e si annulla', {}, page => {
    const order = text => page.ui.obey(SP.read(text, { ...page.state, now: new Date() }));
    page.tap('Latte'); // spuntato da un momento, e ancora al suo posto
    const got = order('ho preso il pane');
    assertEqual([page.both(), got.saved, got.did.names, page.saves], [[['Latte'], ['Pane', 'Sale']], true, ['Pane'], 2], 'il pane passa subito tra le spuntate');
    assert(page.row('Pane').classList.contains('is-new') && !page.row('Sale').classList.contains('is-new'));
    got.undo();
    assertEqual([page.titles(), page.saves], [['✓ Latte', 'Pane', '✓ Sale'], 3], 'torna solo il pane');
    const same = order('pane nella spesa');
    assertEqual([same.did.same, same.undo, page.saves], [['Pane'], null, 3], 'c\'era già: niente da salvare e niente da annullare');
    const has = order('c\'è il pane?');
    assertEqual([has.did.names, has.undo, page.saves], [['Pane'], null, 3]);
    page.full = true;
    const lost = order('burro nella spesa');
    assertEqual([lost.saved, lost.undo], [false, null], 'non salvata: l\'avviso lo dà app.js');
  });

  pageTest('più frasi insieme, da Siri: un salvataggio solo, e «Annulla» per tutte', {}, page => {
    const say = (id, text) => ({ id, text, at: Date.now() });
    const { done, left, saved, undo } = page.ui.follow([say('a', 'burro nella spesa'), say('b', 'dentista domani alle 10'), say('c', 'ho preso il burro e il latte'), say('d', 'svuota la spesa')],
      order => !SP.needsYes(order));
    assertEqual([done.map(({ id }) => id), left.map(({ id }) => id), saved, page.saves], [['a', 'c'], ['d'], true, 1]);
    assertEqual(page.titles().sort(), ['Pane', '✓ Burro', '✓ Latte', '✓ Sale'].sort());
    undo();
    assertEqual(page.titles().sort(), ['Latte', 'Pane', '✓ Sale']);
  });
})();
