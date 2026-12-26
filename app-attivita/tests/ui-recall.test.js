/*
 * Test di «Aura si ricorda» nel foglio (js/ui-recall.js, P-014 passo 14.3; specifica in docs/si-ricorda.md): che cosa
 * riporta un titolo già usato e che cosa resta com'è, i titoli proposti, la nota e i passi di allora, la tastiera. Con
 * elementi finti che hanno le stesse classi di quelli veri; i campi del foglio sono qui sotto, in `values`.
 */
(function () {
  'use strict';

  const { test, assert, assertEqual } = window.AuraTest;
  const { utils, recallUI: UI } = window.Aura;

  const DAY = 86400000;
  const DOT = '\u00a0· ';
  const SPESA = { id: 'l-spesa', name: 'Spesa', color: 'green', createdAt: 1 };
  const CASA = { id: 'l-casa', name: 'Casa', color: 'orange', createdAt: 2 };

  const step = (id, title) => ({ id, title, done: true });
  let made = 0;
  const make = (title, overrides) => ({
    id: 'r' + ++made, title, duration: 30, energy: 'medium', date: null, time: null, done: false, createdAt: made,
    completedAt: null, pointsAwarded: null, repeat: null, seriesId: null, ...overrides
  });
  const done = (title, daysAgo, overrides) => make(title, { done: true, completedAt: Date.now() - daysAgo * DAY, pointsAwarded: 12, ...overrides });

  const mercato = () => done('Spesa al mercato', 2, { duration: 45, energy: 'low', list: SPESA.id });
  const valigia = () => done('Valigia', 3, { duration: 20, note: 'Sul frigo', steps: [step('abcdefg1', 'Documenti'), step('abcdefg2', 'Scarpe')] });

  function node(tag, { cls = null, text = null, attrs = {} } = {}, children = []) {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text !== null) el.textContent = text;
    Object.keys(attrs).forEach(name => el.setAttribute(name, attrs[name]));
    children.forEach(child => el.appendChild(child));
    return el;
  }

  /** Il foglio finto, aperto su «Nuova attività» con 30 min, energia media e nessuna lista. */
  function open(tasks, { lists = [SPESA, CASA], active = true } = {}) {
    const values = { duration: '30', energy: 'medium', list: null };
    const calls = { extras: [], focus: 0, titles: [] };
    const template = document.createElement('template');
    template.content.appendChild(node('button', { cls: 'used', attrs: { type: 'button' } }, [node('span', { cls: 'used__title' })]));
    const input = node('input', { attrs: { type: 'text' } });
    const els = {
      line: node('p', { cls: 'recall', attrs: { hidden: '', tabindex: '-1' } }, [node('span')]),
      more: node('button', { attrs: { type: 'button', hidden: '' } }, [node('span')]),
      used: node('div', { cls: 'used-titles', attrs: { hidden: '' } }),
      live: node('p'),
      template,
      inputs: [input]
    };
    els.text = els.line.firstElementChild;
    els.moreText = els.more.firstElementChild;
    const root = node('div', {}, [input, els.line, els.more, els.used, els.live]);
    document.body.appendChild(root);
    const state = { tasks, lists };
    const room = { note: true, steps: true };
    const plain = field => ({ read: () => values[field], write: value => { values[field] = field === 'duration' ? String(value) : value; } });
    const ui = UI.create(els, {
      getState: () => state,
      title: () => input.value,
      fields: {
        duration: plain('duration'),
        energy: plain('energy'),
        list: { read: () => ({ chosen: values.list }), write: value => { values.list = value && typeof value === 'object' ? value.chosen : value; } }
      },
      room: () => room,
      useTitle: title => { calls.titles.push(title); input.value = title; },
      addExtras: extras => { calls.extras.push(extras); room.note = !extras.note; room.steps = !extras.steps.length; },
      focusTitle: () => { calls.focus++; }
    });
    ui.reset(active);
    return {
      ...els, input, root, ui, state, values, room, calls,
      write: title => { input.value = title; ui.typed(); },
      /** Scrive un titolo e non aspetta che le dita si fermino. */
      now: title => { input.value = title; ui.typed(); ui.settle(); },
      sheet: () => [values.duration, values.energy, values.list],
      says: () => (els.line.hidden ? '' : els.text.textContent),
      proposed: () => (els.used.hidden ? [] : Array.from(els.used.children, button => button.textContent)),
      done: () => root.remove()
    };
  }

  const START = ['30', 'medium', null];
  const USED = ['45', 'low', SPESA.id];
  const LINE = 'Come l\'ultima volta: 45 min' + DOT + 'energia bassa' + DOT + 'lista «Spesa»';
  const later = ms => new Promise(resolve => setTimeout(resolve, ms));
  const press = (el, key) => el.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));

  /** Una prova con un foglio aperto, che si toglie comunque alla fine. */
  const withSheet = (name, tasks, run, options) => test('Aura si ricorda: ' + name, () => {
    const sheet = open(tasks(), options);
    const end = () => sheet.done();
    try {
      const result = run(sheet);
      if (result && result.then) return result.then(end, error => { end(); throw error; });
    } catch (error) {
      end();
      throw error;
    }
    end();
    return undefined;
  });

  /* ---------- Quello che riporta ---------- */

  withSheet('un titolo già usato compila durata, energia e lista, e lo dice', () => [mercato()], sheet => {
    sheet.now('spesa al mercato');
    assertEqual([sheet.sheet(), sheet.says()], [USED, LINE]);
    assertEqual(sheet.live.textContent, 'Come l\'ultima volta: 45 min, energia bassa, lista «Spesa»', 'per il lettore dello schermo, senza i punti');
    sheet.now('Spesa al mercato di sabato');
    assertEqual([sheet.sheet(), sheet.says(), sheet.live.textContent], [START, '', ''], 'un altro titolo: tutto com\'era');
  });

  withSheet('niente da dire quando il foglio è già così', () => [done('Correre', 1)], sheet => {
    sheet.now('Correre');
    assertEqual([sheet.sheet(), sheet.says()], [START, '']);
  });

  withSheet('un valore scelto a mano resta quello, prima e dopo il titolo', () => [mercato()], sheet => {
    sheet.values.energy = 'high';
    sheet.ui.own('energy');
    sheet.now('Spesa al mercato');
    assertEqual([sheet.sheet(), sheet.says()], [['45', 'high', SPESA.id], 'Come l\'ultima volta: 45 min' + DOT + 'lista «Spesa»']);
    sheet.values.duration = '10';
    sheet.ui.own('duration');
    assertEqual(sheet.says(), 'Come l\'ultima volta: lista «Spesa»', 'la riga non dice più la durata');
    sheet.now('Spesa');
    assertEqual(sheet.sheet(), ['10', 'high', null], 'torna solo la lista, che era del ricordo');
    sheet.now('Spesa al mercato');
    assertEqual(sheet.sheet(), ['10', 'high', SPESA.id]);
  });

  withSheet('com\'è un campo senza il ricordo: serve a «Più attività», dove ogni riga ha il suo', () => [mercato()], sheet => {
    sheet.now('Spesa al mercato');
    assertEqual([sheet.sheet(), sheet.ui.without('duration'), sheet.ui.without('list')], [USED, '30', { chosen: null }]);
    sheet.values.list = CASA.id;
    sheet.ui.own('list');
    assertEqual(sheet.ui.without('list'), { chosen: CASA.id }, 'la lista scelta a mano resta');
  });

  withSheet('la frase vince sul ricordo, e quando non lo dice più il ricordo torna', () => [mercato()], sheet => {
    const phrase = (title, said, change = () => {}) => {
      sheet.ui.lift();
      change();
      sheet.input.value = title;
      sheet.ui.back(said);
      sheet.ui.typed();
      sheet.ui.settle();
    };
    phrase('Spesa al mercato', {});
    assertEqual(sheet.sheet(), USED);
    phrase('Spesa al mercato', { duration: true }, () => { sheet.values.duration = '90'; });
    assertEqual([sheet.sheet(), sheet.says()], [['90', 'low', SPESA.id], 'Come l\'ultima volta: energia bassa' + DOT + 'lista «Spesa»']);
    phrase('Spesa al mercato', {}, () => { sheet.values.duration = '30'; });
    assertEqual(sheet.sheet(), USED);
  });

  withSheet('mentre la frase riscrive i campi, sono come senza il ricordo', () => [mercato()], sheet => {
    sheet.now('Spesa al mercato');
    sheet.ui.lift();
    assertEqual(sheet.sheet(), START);
    sheet.ui.back({ energy: true });
    assertEqual(sheet.sheet(), ['45', 'medium', SPESA.id], 'e poi tornano quelli che la frase non dice');
  });

  withSheet('da una ancora da fare lo dice con altre parole', () => [make('Dentista', { duration: 60, date: utils.addDays(utils.todayISO(), 1) })], sheet => {
    sheet.now('dentista');
    assertEqual([sheet.sheet(), sheet.says()], [['60', 'medium', null], 'Come quella per domani: 1 h' + DOT + 'energia media']);
  });

  withSheet('fuori da «Nuova attività» non fa niente', () => [mercato()], sheet => {
    sheet.now('Spesa al mercato');
    sheet.ui.look();
    sheet.ui.own('energy');
    assertEqual([sheet.sheet(), sheet.says(), sheet.proposed()], [START, '', []]);
  }, { active: false });

  withSheet('riaprendo il foglio non resta niente di prima', () => [mercato(), valigia()], sheet => {
    sheet.now('Spesa al mercato');
    sheet.ui.own('energy');
    Object.assign(sheet.values, { duration: '30', energy: 'medium', list: null });
    sheet.ui.reset(true);
    assertEqual([sheet.says(), sheet.proposed(), sheet.more.hidden, sheet.live.textContent], ['', [], true, '']);
    sheet.now('Spesa al mercato');
    assertEqual(sheet.sheet(), USED, 'e un valore scelto a mano prima non conta più');
  });

  /* ---------- Quando si guarda ---------- */

  withSheet('si guarda quando le dita si fermano, una volta sola', () => [mercato()], async sheet => {
    sheet.write('Spesa al mercat');
    sheet.write('Spesa al mercato');
    assertEqual(sheet.sheet(), START, 'non ancora');
    await later(UI.WAIT + 80);
    assertEqual(sheet.sheet(), USED);
    sheet.write('altro');
    sheet.ui.reset(false);
    await later(UI.WAIT + 80);
    assertEqual(sheet.says(), '', 'chiuso il foglio, non scrive più');
  });

  /* ---------- I titoli già usati ---------- */

  const three = () => [mercato(), done('Spesa online', 5), done('Spedire il pacco', 9), done('Spegnere il gas', 20), make('Spesa grande')];

  withSheet('scrivendo propone fino a tre titoli, e un tocco compila il foglio', three, async sheet => {
    sheet.write('sp');
    await later(UI.WAIT + 80);
    assertEqual(sheet.proposed(), ['Spesa al mercato', 'Spesa online', 'Spedire il pacco']);
    assertEqual(sheet.live.textContent, 'Già usate: Spesa al mercato, Spesa online, Spedire il pacco');
    sheet.used.children[0].click();
    assertEqual([sheet.calls.titles, sheet.sheet(), sheet.says(), sheet.proposed()], [['Spesa al mercato'], USED, LINE, []]);
    assert(document.activeElement === sheet.line || sheet.calls.focus === 1, 'il fuoco non si perde con il pulsante');
  });

  withSheet('un\'attività sparita nel frattempo non si sceglie', three, async sheet => {
    sheet.write('spesa a');
    await later(UI.WAIT + 80);
    sheet.state.tasks = sheet.state.tasks.slice(1);
    sheet.used.children[0].click();
    assertEqual([sheet.calls.titles, sheet.sheet(), sheet.proposed()], [[], START, []]);
  });

  withSheet('scegliere un valore a mano non sposta il foglio: i titoli restano', three, async sheet => {
    sheet.write('sp');
    await later(UI.WAIT + 80);
    const first = sheet.used.children[0];
    sheet.ui.own('energy');
    assert(sheet.used.children[0] === first && !sheet.used.hidden, 'gli stessi pulsanti');
    sheet.write('spe');
    await later(UI.WAIT + 80);
    assert(sheet.used.children[0] === first, 'nemmeno riscritti, se sono gli stessi');
  });

  withSheet('con la tastiera: giù dal campo, le frecce tra i titoli, su per tornare a scrivere', three, async sheet => {
    press(sheet.input, 'ArrowDown');
    assert(document.activeElement !== sheet.used, 'niente titoli, niente da fare');
    sheet.write('sp');
    await later(UI.WAIT + 80);
    const on = () => (document.activeElement === sheet.input ? 'campo' : document.activeElement.textContent);
    sheet.input.focus();
    const seen = [];
    ['ArrowDown', 'ArrowRight', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowUp', 'ArrowUp'].forEach(key => { press(document.activeElement, key); seen.push(on()); });
    assertEqual(seen, ['Spesa al mercato', 'Spesa online', 'Spedire il pacco', 'Spedire il pacco', 'Spesa online', 'Spesa al mercato', 'campo']);
  });

  withSheet('dice che cosa si è scelto a mano e che cosa ha detto la frase', () => [mercato()], sheet => {
    const picked = () => Object.values(sheet.ui.picked()).map(part => Object.keys(part).filter(field => part[field]));
    assertEqual(picked(), [[], []]);
    sheet.ui.own('energy');
    sheet.ui.lift();
    sheet.ui.back({ duration: true, energy: false, list: false });
    assertEqual(picked(), [['energy'], ['duration']], 'prima quelli scelti a mano');
    sheet.ui.picked().own.list = true;
    assertEqual(picked()[0], ['energy'], 'è una copia');
    sheet.ui.reset(true);
    assertEqual(picked(), [[], []], 'a ogni foglio si ricomincia');
  });

  /* ---------- La nota e i passi ---------- */

  withSheet('la nota e i passi di allora si aggiungono con un tocco, da fare', () => [valigia()], sheet => {
    sheet.now('valigia');
    assertEqual([sheet.more.hidden, sheet.moreText.textContent], [false, 'Aggiungi anche la nota e i 2 passi']);
    sheet.more.click();
    assertEqual(sheet.calls.extras.map(({ note, steps }) => [note, steps.map(item => [item.title, item.done])]), [['Sul frigo', [['Documenti', false], ['Scarpe', false]]]]);
    assertEqual([sheet.more.hidden, sheet.live.textContent], [true, 'Fatto: la nota e i 2 passi']);
    sheet.room.note = sheet.room.steps = true; // tolti a mano: non si ripropongono
    sheet.now('Valigia ');
    assertEqual(sheet.more.hidden, true);
  });

  withSheet('dove c\'è già qualcosa di scritto non propone di aggiungere', () => [valigia()], sheet => {
    sheet.room.note = false;
    sheet.now('valigia');
    assertEqual(sheet.moreText.textContent, 'Aggiungi anche i 2 passi');
    sheet.room.steps = false;
    sheet.now('valigia!');
    assertEqual(sheet.more.hidden, true);
  });

  withSheet('un titolo o una lista con dei segni di HTML restano testo', () => [done('<b>Torta</b> & co', 1, { list: 'l-x' })], async sheet => {
    sheet.state.lists = [{ ...CASA, id: 'l-x', name: '<i>Dolci</i>' }];
    sheet.write('<b>tor');
    await later(UI.WAIT + 80);
    assertEqual([sheet.proposed(), sheet.used.querySelector('b')], [['<b>Torta</b> & co'], null]);
    sheet.used.children[0].click();
    assertEqual([sheet.says(), sheet.line.querySelector('i')], ['Come l\'ultima volta: 30 min' + DOT + 'energia media' + DOT + 'lista «<i>Dolci</i>»', null]);
  });
})();
