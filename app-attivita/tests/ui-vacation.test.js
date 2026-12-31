/*
 * Test del foglio «In vacanza» e delle sue righe nella pagina (js/ui-vacation.js, P-018 passi 18.3 e 18.4; specifica in
 * docs/vacanza.md): che cosa propone, i giorni che si cambiano, le attività che si fermano, «Sono qui», gli avvisi con
 * «Annulla», le altre vacanze e le frasi dette ad Aura. Con un foglio finto che ha gli stessi id di quello vero, e uno stato che si comporta come quello di app.js.
 */
(function () {
  'use strict';

  const { test, assert, assertEqual } = window.AuraTest;
  const { utils, vacation: V, points: P, vacationUI: UI } = window.Aura;

  const TODAY = '2026-12-31'; // giovedì
  const NOW = utils.parseISODate(TODAY).getTime() + 9 * 60 * 60 * 1000;
  const PARTS = [
    ['div', 'vacation-bar'], ['button', 'vacation-bar-open', 'vacation-bar'], ['span', 'vacation-bar-title', 'vacation-bar-open'], ['button', 'vacation-bar-back', 'vacation-bar'],
    ['button', 'vacation-open'], ['span', 'vacation-open-note', 'vacation-open'],
    ['dialog', 'vacation-sheet'], ['h2', 'vacation-title', 'vacation-sheet'], ['div', 'vacation-body', 'vacation-sheet'],
    ['p', 'vacation-intro', 'vacation-body'], ['div', 'vacation-asked', 'vacation-body'], ['span', 'vacation-asked-icon', 'vacation-asked'], ['span', 'vacation-asked-text', 'vacation-asked'], ['button', 'vacation-asked-add', 'vacation-asked'],
    ['span', 'vacation-from-label', 'vacation-sheet'], ['input', 'vacation-from', 'vacation-sheet'],
    ['span', 'vacation-to-label', 'vacation-sheet'], ['input', 'vacation-to', 'vacation-sheet'],
    ['p', 'vacation-error', 'vacation-sheet'], ['p', 'vacation-range', 'vacation-sheet'],
    ['section', 'vacation-stop', 'vacation-sheet'], ['ul', 'vacation-list', 'vacation-stop'],
    ['p', 'vacation-none', 'vacation-sheet'], ['p', 'vacation-fixed', 'vacation-sheet'],
    ['section', 'vacation-more', 'vacation-body'], ['ul', 'vacation-others', 'vacation-more'], ['button', 'vacation-another', 'vacation-body'],
    ['button', 'vacation-end', 'vacation-sheet'], ['button', 'vacation-save', 'vacation-sheet'],
    ['template', 'vacation-row-template'], ['template', 'vacation-other-template']
  ];

  const task = (id, date, more = {}) => ({
    id, title: id, duration: 30, energy: 'low', date, time: null, done: false, createdAt: 1, completedAt: null, pointsAwarded: null,
    repeat: { every: 'day' }, seriesId: id, ...more
  });
  const trip = (more = {}) => ({ id: 'v1', from: '2026-12-28', to: '2027-01-06', stop: ['Palestra'], createdAt: 1, ...more });

  const GYM = task('Palestra', '2026-12-31', { repeat: { every: 'week', days: [1, 4] }, time: '18:00' });
  const PILL = task('Pastiglia', '2026-12-31');
  const PLANTS = task('Annaffiare', '2026-12-31');
  const FLIGHT = task('Volo', '2027-01-02', { repeat: null, seriesId: undefined });

  function row() {
    const item = document.createElement('li');
    const label = item.appendChild(document.createElement('label'));
    label.appendChild(document.createElement('input')).type = 'checkbox';
    ['vacation-row__title', 'vacation-row__rule'].forEach(name => { label.appendChild(document.createElement('span')).className = name; });
    return item;
  }

  function otherRow() {
    const item = document.createElement('li');
    const button = item.appendChild(document.createElement('button'));
    ['vacation-other__when', 'vacation-other__days'].forEach(name => { button.appendChild(document.createElement('span')).className = name; });
    return item;
  }

  function start({ tasks = [GYM, PILL, PLANTS, FLIGHT], vacations = [], days = [] } = {}) {
    const box = document.body.appendChild(document.createElement('div'));
    const page = { box, toasts: [], commits: 0 };
    PARTS.forEach(([tag, id, parent]) => {
      const node = document.createElement(tag);
      node.id = id;
      (parent ? page[parent] : box).appendChild(node);
      page[id] = node;
    });
    ['from', 'to'].forEach(name => { page['vacation-' + name].type = 'date'; });
    page['vacation-title'].tabIndex = -1;
    page['vacation-row-template'].content.appendChild(row());
    page['vacation-other-template'].content.appendChild(otherRow());
    const stats = P.emptyStats();
    days.forEach(day => { stats.days[day] = { done: 1, points: 10 }; });
    page.state = { tasks: V.settle(tasks, vacations, TODAY), stats: P.withVacations(stats, vacations) };
    page.ui = UI.init({
      now: () => NOW,
      getState: () => page.state,
      commitState: change => {
        const next = { ...page.state, ...change };
        page.commits++;
        page.state = { ...next, tasks: V.settle(next.tasks, V.listOf(next.stats), TODAY) };
        page.ui.render(new Date(NOW));
        return true;
      },
      showToast: (text, options) => page.toasts.push({ text, ...options }),
      setupSheet: () => {},
      setAutofocus: (dialog, target) => { page.focused = target; },
      focusPage: () => { page.inPage = true; },
      openSheet: dialog => { dialog.open = true; },
      closeSheet: dialog => { dialog.open = false; }
    });
    page.ui.render(new Date(NOW));
    page.text = name => (page['vacation-' + name].hidden ? null : page['vacation-' + name].textContent);
    page.click = name => page['vacation-' + name].click();
    page.write = (name, value) => {
      page['vacation-' + name].value = value;
      page['vacation-' + name].dispatchEvent(new Event('input', { bubbles: true }));
    };
    page.range = () => [page['vacation-from'].value, page['vacation-to'].value];
    page.rows = () => (page['vacation-stop'].hidden ? [] : Array.from(page['vacation-list'].children,
      item => (item.querySelector('input').checked ? '✓ ' : '') + item.querySelector('.vacation-row__title').textContent));
    page.pick = title => Array.from(page['vacation-list'].children).find(item => item.dataset.series === title).querySelector('input').click();
    page.dates = () => page.state.tasks.map(({ date }) => date);
    page.others = () => (page['vacation-more'].hidden ? [] : Array.from(page['vacation-others'].children,
      item => Array.from(item.querySelectorAll('span'), node => node.textContent).join(', ')));
    page.say = (text, from = {}) => page.ui.hear(text, NOW, { text, ...from });
    page.saved = () => V.listOf(page.state.stats).map(({ from, to, stop }) => [from, to, stop.slice().sort()]);
    return page;
  }

  function vacationTest(name, options, body) {
    test('vacanza (pagina): ' + name, () => {
      const page = start(options);
      try {
        body(page);
      } finally {
        page.box.remove();
      }
    });
  }

  vacationTest('senza vacanze c\'è solo la riga in Motivazione; quella in cima a Focus compare in vacanza', {}, page => {
    assertEqual([page['vacation-bar'].hidden, page.text('open-note'), page['vacation-open'].classList.contains('is-on')],
      [true, 'La serie ti aspetta e le ripetizioni si fermano', false]);
    page.state = { ...page.state, stats: P.withVacations(page.state.stats, [trip()]) };
    page.ui.render(new Date(NOW));
    assertEqual([page['vacation-bar'].hidden, page.text('bar-title'), page.text('open-note'), page['vacation-open'].classList.contains('is-on')],
      [false, 'Fino a mercoledì 6 gennaio', 'Fino a mer 6 gen', true]);
    page.ui.render(utils.parseISODate('2027-01-07'));
    assert(page['vacation-bar'].hidden, 'il giorno del ritorno la riga non c\'è più');
  });

  vacationTest('propone una settimana da oggi, con quello che si ferma; «Vado in vacanza» la segna, «Annulla» rimette tutto', { days: ['2026-12-29', '2026-12-30'] }, page => {
    const before = page.state;
    page.click('open');
    assert(page['vacation-sheet'].open && page.focused === page['vacation-title']);
    assertEqual([page.range(), page.text('from-label'), page.text('to-label')], [['2026-12-31', '2027-01-06'], 'Oggi', 'Mer 6 gen']);
    assertEqual([page.text('range'), page.text('error'), page.text('none'), page.text('fixed')],
      ['7 giorni. Torni giovedì 7 gennaio.', null, null, 'Un\'attività ha un giorno preciso: resta dov\'è.']);
    assertEqual(page.rows(), ['✓ Annaffiare', 'Pastiglia', '✓ Palestra'], 'le medicine no');
    assertEqual([page.text('save'), page.text('end')], ['Vado in vacanza', null]);
    page.click('save');
    assertEqual([page['vacation-sheet'].open, page.saved()], [false, [['2026-12-31', '2027-01-06', ['Annaffiare', 'Palestra']]]]);
    assertEqual(page.dates(), ['2027-01-07', '2026-12-31', '2027-01-07', '2027-01-02']);
    assertEqual([page.toasts.length, page.toasts[0].text, page.toasts[0].action], [1, 'Buona vacanza! Torni giovedì 7 gennaio', 'Annulla']);
    assertEqual(P.streakOf(page.state.stats, '2027-01-07'), 2, 'la serie aspetta');
    page.toasts[0].onAction();
    assertEqual([page.state.tasks, page.state.stats, page['vacation-bar'].hidden], [before.tasks, before.stats, true]);
  });

  vacationTest('cambiando il primo giorno la vacanza si sposta, lunga uguale; l\'ultimo giorno scelto a mano resta', {}, page => {
    page.ui.open();
    page.write('from', '2027-01-04');
    assertEqual([page.range(), page.text('from-label'), page.text('to-label'), page['vacation-to'].min], [['2027-01-04', '2027-01-10'], 'Lun 4 gen', 'Dom 10 gen', '2027-01-04']);
    page.write('to', '2027-01-15');
    page.write('from', '2027-01-02');
    assertEqual(page.range(), ['2027-01-02', '2027-01-15']);
    page.write('from', '2027-01-20');
    assertEqual(page.range(), ['2027-01-20', '2027-01-31'], 'dopo l\'ultimo: si sposta tutta, lunga come prima');
    page.write('from', '');
    assertEqual([page.text('from-label'), page.text('error'), page.text('range'), page.rows()], ['Scegli', 'Scegli il primo giorno.', null, []]);
  });

  vacationTest('con i giorni sbagliati non salva: lo dice e porta al campo da correggere', {}, page => {
    page.ui.open();
    page.write('to', '2026-12-30');
    assertEqual([page.text('error'), page['vacation-to'].getAttribute('aria-invalid'), page['vacation-from'].hasAttribute('aria-invalid'), page.text('range'), page.text('none')],
      ['Viene prima del primo giorno.', 'true', false, null, null]);
    page.click('save');
    assertEqual([page.commits, page['vacation-sheet'].open, page.toasts], [0, true, []]);
    page.write('to', '2026-12-31');
    assertEqual([page.text('error'), page['vacation-to'].hasAttribute('aria-invalid'), page.text('range')], [null, false, '1 giorno. Torni domani.']);
  });

  vacationTest('le spunte tolte e messe restano mentre si cambiano i giorni', { tasks: [GYM, PILL, PLANTS] }, page => {
    page.ui.open();
    page.pick('Annaffiare');
    page.pick('Pastiglia');
    assertEqual(page.rows(), ['Annaffiare', '✓ Pastiglia', '✓ Palestra']);
    const [first] = page['vacation-list'].children;
    page.write('to', '2026-12-31');
    page.write('to', '2027-01-03');
    assertEqual(page.rows(), ['Annaffiare', '✓ Pastiglia', '✓ Palestra']);
    assert(first === page['vacation-list'].children[0], 'la riga è la stessa: il fuoco non si perde');
    page.click('save');
    assertEqual([page.saved()[0][2], page.dates()], [['Palestra', 'Pastiglia'], ['2027-01-04', '2027-01-04', '2026-12-31']]);
  });

  vacationTest('senza niente che si ripete lo dice, e la vacanza si segna lo stesso', { tasks: [FLIGHT] }, page => {
    page.ui.open();
    assertEqual([page.rows(), page.text('none')], [[], UI.TEXTS.nothing]);
    page.click('save');
    assertEqual(page.saved(), [['2026-12-31', '2027-01-06', []]]);
  });

  vacationTest('segnata al ritorno: la serie torna quella di prima, e lo dice', { tasks: [task('Palestra', '2026-12-28', { repeat: { every: 'week', days: [1, 4] } })], days: ['2026-12-24', '2026-12-25', '2026-12-26', '2026-12-31'] }, page => {
    assertEqual(P.streakOf(page.state.stats, TODAY), 1);
    page.ui.open();
    page.write('from', '2026-12-27');
    page.write('to', '2026-12-30');
    assertEqual([page.text('save'), page.text('range')], ['Segna questi giorni', '4 giorni, già passati: ritrovi la serie di 4 giorni.']);
    page.click('save');
    assertEqual([page.toasts[0].text, page.dates(), page['vacation-bar'].hidden], ['Fatto: la tua serie è di 4 giorni', ['2026-12-31'], true]);
  });

  vacationTest('in vacanza: «Sono qui» dalla riga la finisce, e si riparte da oggi; «Annulla» la rimette', { vacations: [trip()] }, page => {
    const before = page.state;
    assertEqual(page.dates()[0], '2027-01-07');
    page.click('bar-back');
    assertEqual([page.saved(), page.dates()[0], page.toasts[0].text, page['vacation-bar'].hidden],
      [[['2026-12-28', '2026-12-30', ['Palestra']]], '2026-12-31', 'Bello rivederti! La vacanza è finita', true]);
    page.toasts[0].onAction();
    assertEqual([page.state.tasks, page.saved(), page['vacation-bar'].hidden], [before.tasks, [['2026-12-28', '2027-01-06', ['Palestra']]], false]);
  });

  vacationTest('quando la riga sparisce il fuoco va all\'inizio della pagina, invece di perdersi', { vacations: [trip()] }, page => {
    page['vacation-bar-back'].focus();
    page.click('bar-back');
    assertEqual([page['vacation-bar'].hidden, page.inPage], [true, true], '«Sono qui» dalla riga');
    page.toasts[0].onAction();
    page.inPage = false;
    page.click('bar-open');
    page.click('end');
    page['vacation-sheet'].dispatchEvent(new Event('close'));
    assertEqual([page['vacation-bar'].hidden, page.inPage], [true, true], '«Sono qui» dal foglio, aperto dalla riga');
    page.inPage = false;
    page.ui.open();
    page['vacation-sheet'].dispatchEvent(new Event('close'));
    assertEqual(page.inPage, false, 'aperto da un\'altra parte: il fuoco torna lì da solo');
  });

  vacationTest('in vacanza il foglio cambia quella che c\'è: «Salva», «Sono qui», e senza modifiche non salva niente', { vacations: [trip()] }, page => {
    page.click('bar-open');
    assertEqual([page.range(), page.text('save'), page.text('end')], [['2026-12-28', '2027-01-06'], 'Salva', 'Sono qui']);
    assertEqual(page.rows(), ['Annaffiare', 'Pastiglia', '✓ Palestra'], 'le scelte di prima');
    page.click('save');
    assertEqual([page.commits, page['vacation-sheet'].open, page.toasts], [0, false, []]);
    page.ui.open();
    page.write('to', '2027-01-09');
    page.click('save');
    assertEqual([page.saved(), page.dates()[0]], [[['2026-12-28', '2027-01-09', ['Palestra']]], '2027-01-11']);
    page.toasts[0].onAction();
    assertEqual([page.saved(), page.dates()[0]], [[['2026-12-28', '2027-01-06', ['Palestra']]], '2027-01-07']);
    page.ui.open();
    page.click('end');
    assertEqual([page.saved()[0][1], page['vacation-sheet'].open], ['2026-12-30', false]);
  });

  vacationTest('una non ancora cominciata si toglie con «Non vado più»; le altre restano', { vacations: [trip({ from: '2027-01-04', to: '2027-01-10' }), trip({ id: 'old', from: '2026-08-01', to: '2026-08-14' })] }, page => {
    assertEqual([page['vacation-bar'].hidden, page.text('open-note')], [true, 'Da lun 4 gen a dom 10 gen']);
    page.ui.open();
    assertEqual([page.text('save'), page.text('end')], ['Salva', 'Non vado più']);
    page.click('end');
    assertEqual([page.saved(), page.toasts[0].text], [[['2026-08-01', '2026-08-14', ['Palestra']]], 'Vacanza tolta']);
    page.toasts[0].onAction();
    assertEqual(page.saved().length, 2);
  });

  vacationTest('un\'attività che in questi giorni non cade resta scelta, e torna se la vacanza si allunga', { tasks: [GYM, PLANTS], vacations: [trip({ stop: ['Palestra', 'Annaffiare'] })] }, page => {
    page.ui.open();
    page.write('from', '2027-01-01');
    page.write('to', '2027-01-02');
    assertEqual(page.rows(), ['✓ Annaffiare'], 'venerdì e sabato la palestra non c\'è');
    page.click('save');
    assertEqual(page.saved(), [['2027-01-01', '2027-01-02', ['Annaffiare', 'Palestra']]]);
  });

  /* ---------- Una frase, i giorni vuoti, le altre vacanze (passo 18.4) ---------- */

  vacationTest('«sono in vacanza fino al 10 gennaio» apre il foglio con i giorni e la frase; lì si conferma', {}, page => {
    assertEqual([page.ui.understands('sono in vacanza fino al 10 gennaio', NOW), page.ui.understands('comprare il latte', NOW)], [true, false]);
    assertEqual([page.say('sono in vacanza fino al 10 gennaio'), page['vacation-sheet'].open, page.commits], [true, true, 0], 'niente si salva da solo');
    assertEqual([page.range(), page.text('asked'), page.text('save'), page.text('end')],
      [['2026-12-31', '2027-01-10'], '«sono in vacanza fino al 10 gennaio»', 'Vado in vacanza', null]);
    page.write('from', '2027-01-02');
    assertEqual(page.range(), ['2027-01-02', '2027-01-10'], 'l\'ultimo giorno è stato detto: resta');
    page.click('save');
    assertEqual([page.saved(), page.toasts[0].text], [[['2027-01-02', '2027-01-10', ['Annaffiare', 'Palestra']]], 'Segnata: in vacanza da sabato 2 gennaio']);
    page.ui.open();
    assertEqual(page.text('asked'), null, 'aperto da un pulsante non c\'è nessuna frase');
  });

  vacationTest('se non dice quando si torna propone una settimana, che si sposta con il primo giorno', {}, page => {
    page.say('vado in vacanza da domani');
    assertEqual(page.range(), ['2027-01-01', '2027-01-07']);
    page.write('from', '2027-01-04');
    assertEqual(page.range(), ['2027-01-04', '2027-01-10']);
  });

  vacationTest('da Siri dice da dove viene la frase, e «Aggiungila alle attività» la porta lì', {}, page => {
    let added = 0;
    page.say('vado in ferie', { label: 'Da Siri', add: () => { added += 1; } });
    assertEqual(page.text('asked-text'), 'Da Siri: «vado in ferie»');
    page.click('asked-add');
    assertEqual([page['vacation-sheet'].open, added, page.commits], [false, 1, 0]);
  });

  vacationTest('«sono tornato» finisce la vacanza senza aprire niente, con «Annulla»', { vacations: [trip()] }, page => {
    assertEqual([page.say('sono tornato'), page['vacation-sheet'].open], [false, false]);
    assertEqual([page.saved(), page.toasts[0].text, page.toasts[0].action], [[['2026-12-28', '2026-12-30', ['Palestra']]], UI.TEXTS.welcome, 'Annulla']);
    page.toasts[0].onAction();
    assertEqual(page.saved(), [['2026-12-28', '2027-01-06', ['Palestra']]]);
    page.say('torno il 9');
    assertEqual([page.range(), page.text('save'), page.text('end')], [['2026-12-28', '2027-01-08'], 'Salva', 'Sono qui'], '«torno il…» cambia quella che c\'è');
  });

  vacationTest('«sono tornato» senza una vacanza: con dei giorni vuoti li propone, senza non è affar suo', { days: ['2026-12-26', '2026-12-27', '2026-12-28'] }, page => {
    page.say('sono tornato');
    assertEqual([page.range(), page.text('range'), page.text('save')],
      [['2026-12-29', '2026-12-30'], '2 giorni, già passati: ritrovi la serie di 3 giorni.', 'Segna questi giorni']);
    page.click('save');
    assertEqual([page.toasts[0].text, P.streakOf(page.state.stats, TODAY)], ['Fatto: la tua serie è di 3 giorni', 3]);
    assertEqual([page.ui.understands('sono tornato', NOW), page.say('sono tornato')], [false, false], 'adesso non c\'è più niente da segnare');
  });

  vacationTest('dopo dei giorni vuoti la riga lo dice, e il foglio li ha già', { days: ['2026-12-22', '2026-12-23', '2026-12-24', '2026-12-25', '2026-12-31'] }, page => {
    assertEqual([page.text('open-note'), page.ui.state()], ['Eri via? Ritrovi la serie di 5 giorni', { text: 'Eri via? Ritrovi la serie di 5 giorni', on: false }]);
    page.click('open');
    assertEqual([page.range(), page.text('range')], [['2026-12-26', '2026-12-30'], '5 giorni, già passati: ritrovi la serie di 5 giorni.']);
    assertEqual([page.text('intro'), page.text('none'), page.text('fixed')], [UI.TEXTS.introPast, null, null], 'delle attività non c\'è niente da dire');
    page.write('to', '2026-12-29');
    assertEqual(page.text('range'), '4 giorni, già passati: la serie li salta.', 'ne resta fuori uno: la serie non torna, e non la promette');
    page.write('to', '2026-12-31');
    assertEqual([page.text('range'), page.text('save'), page.text('intro')], ['6 giorni. Torni domani.', 'Vado in vacanza', UI.TEXTS.intro]);
  });

  vacationTest('«Eri in vacanza?» propone i giorni vuoti anche con una vacanza già segnata', { days: ['2026-12-22', '2026-12-23', '2026-12-24'], vacations: [trip({ from: '2027-08-10', to: '2027-08-24' })] }, page => {
    page.ui.openPast();
    assertEqual([page.range(), page.text('save'), page.others()], [['2026-12-25', '2026-12-30'], 'Segna questi giorni', ['Da mar 10 ago a mar 24 ago, 15 giorni']]);
    page.click('save');
    assertEqual([page.saved().map(([from]) => from).sort(), page.toasts[0].text], [['2026-12-25', '2027-08-10'], 'Fatto: la tua serie è di 3 giorni']);
    page.ui.openPast();
    assertEqual(page.range(), ['2027-08-10', '2027-08-24'], 'segnati: apre quella che c\'è');
  });

  vacationTest('sotto la frase di «Nuova attività» propone di segnarla, di cambiarla o di finirla', { vacations: [trip()] }, page => {
    const offer = text => (page.ui.offer(text, NOW) || {}).action;
    assertEqual(['ferie dal 10 al 24 agosto', 'in vacanza fino al 10 gennaio', 'sono tornato', 'comprare il latte', ''].map(offer),
      ['Segna la vacanza', 'Cambia la vacanza', 'Finisci la vacanza', undefined, undefined]);
    assertEqual([page.commits, page['vacation-sheet'].open], [0, false], 'propone soltanto');
  });

  vacationTest('più vacanze: si segna un\'altra, si passa dall\'una all\'altra, e non stanno negli stessi giorni', { vacations: [trip()] }, page => {
    page.ui.open();
    assertEqual([page.others(), page['vacation-another'].hidden], [[], false]);
    page.click('another');
    assertEqual([page.range(), page.text('save'), page.text('end'), page.others(), page['vacation-another'].hidden],
      [['2027-01-07', '2027-01-13'], 'Vado in vacanza', null, ['Fino a mer 6 gen, 10 giorni'], true], 'subito dopo quella di adesso');
    page.write('from', '2027-01-06');
    assertEqual([page.text('error'), page['vacation-to'].getAttribute('aria-invalid')], ['In quei giorni c\'è già un\'altra vacanza.', 'true']);
    page.click('save');
    assertEqual([page.commits, page['vacation-sheet'].open], [0, true]);
    page.write('from', '2027-08-10');
    page.write('to', '2027-08-24');
    page.click('save');
    assertEqual([page.saved().length, page.toasts[0].text, page['vacation-bar'].hidden], [2, 'Segnata: in vacanza da martedì 10 agosto', false]);
    page.ui.open();
    assertEqual([page.range(), page.others()], [['2026-12-28', '2027-01-06'], ['Da mar 10 ago a mar 24 ago, 15 giorni']]);
    page['vacation-others'].querySelector('button').click();
    assertEqual([page.range(), page.text('end'), page.others(), page['vacation-title'] === document.activeElement],
      [['2027-08-10', '2027-08-24'], 'Non vado più', ['Fino a mer 6 gen, 10 giorni'], true]);
    page.click('end');
    assertEqual(page.saved().map(([from]) => from), ['2026-12-28']);
  });

  vacationTest('una frase per l\'estate non tocca la vacanza di adesso; «non vado più» toglie quella giusta', { vacations: [trip()] }, page => {
    page.say('ad agosto vado in vacanza dal 10 al 24');
    assertEqual([page.range(), page.text('save'), page.others()], [['2027-08-10', '2027-08-24'], 'Vado in vacanza', ['Fino a mer 6 gen, 10 giorni']]);
    page.click('save');
    assertEqual(page.saved().length, 2);
    page.say('ad agosto non vado più in vacanza');
    assertEqual([page.saved().map(([from]) => from), page.toasts[1].text], [['2026-12-28'], UI.TEXTS.dropped]);
  });
})();
