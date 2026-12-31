/*
 * Test del foglio «Il tuo anno» nella pagina (js/ui-year.js, P-018 passi 18.1 e 18.2; specifica in docs/anno.md): che cosa
 * mostra, le parti che senza niente da dire non si vedono, le frecce e i tasti con più di un anno, «Fanne un'immagine», le idee
 * per l'anno nuovo, e quando si ridisegna o si chiude. Con un foglio finto che ha gli stessi id di quello vero.
 */
(function () {
  'use strict';

  const { test, assert, assertEqual } = window.AuraTest;
  const { yearUI: UI, points: P, utils } = window.Aura;

  const NOW = new Date(2026, 11, 29, 9, 40); // martedì 29/12/2026
  const SVG = 'http://www.w3.org/2000/svg';
  const PARTS = [
    ['h2', 'year-sheet-title'], ['div', 'year-nav'], ['button', 'year-prev', 'year-nav'], ['button', 'year-next', 'year-nav'], ['p', 'year-live'], ['div', 'year-body'],
    ['div', 'year', 'year-body'], ['strong', 'year-done', 'year'], ['span', 'year-done-label', 'year'], ['p', 'year-days', 'year'], ['div', 'year-sky', 'year'],
    ['g', 'year-sky-layer', 'year-sky'], ['p', 'year-months', 'year'], ['p', 'year-note', 'year'], ['button', 'year-picture', 'year'], ['ul', 'year-tiles', 'year'], ['section', 'year-moments', 'year'],
    ['ul', 'year-moments-list', 'year-moments'], ['div', 'year-when', 'year'], ['section', 'year-habits', 'year'], ['ul', 'year-habits-list', 'year-habits'],
    ['section', 'year-lists', 'year'], ['ul', 'year-lists-list', 'year-lists'], ['section', 'year-ideas', 'year'], ['h3', 'year-ideas-title', 'year-ideas'],
    ['ul', 'year-ideas-list', 'year-ideas'], ['section', 'year-end', 'year'], ['h3', 'year-end-title', 'year-end'], ['p', 'year-end-text', 'year-end']
  ];
  const HOME = { id: 'casa', name: 'Casa <b>', color: 'orange', createdAt: 1 };
  const PILL = {
    id: 'pastiglia_20261229', title: 'Pastiglia <i>', duration: 5, energy: 'low', date: '2026-12-29', time: null, done: false, createdAt: 1, completedAt: null, pointsAwarded: null,
    repeat: { every: 'day' }, seriesId: 'pastiglia'
  };

  /** Uno stato con questi completamenti, [giorno, quanti, ora, lista], e questi minuti di focus, [giorno, minuti]. */
  function state(done, focus = [], fields = {}) {
    const events = {};
    done.forEach(([day, count, hour, list], group) => {
      for (let i = 0; i < count; i++) {
        events['a' + group + '-' + i] = { day, points: 10, at: utils.parseISODate(day).getTime() + hour * 60 * 60 * 1000, ...(list ? { list } : {}) };
      }
    });
    const stats = P.derive({ ...P.emptyStats(), done: { ...events, ...fields.events }, focusLog: focus.map(([day, minutes], i) => ({ id: 'f' + i, day, minutes })) });
    return { tasks: fields.tasks || [], stats, lists: fields.lists || [] };
  }

  /** Un anno con un po' di tutto: 25 attività in tre mesi, 250 minuti di focus, un'abitudine e una lista. */
  function life() {
    const turn = date => ({ day: '2026-12-' + date, points: 10, at: new Date(2026, 11, date, 8).getTime(), due: '2026-12-' + date });
    return state([['2026-03-03', 3, 9, 'casa'], ['2026-03-04', 2, 9, 'casa'], ['2026-03-05', 1, 9], ['2026-06-10', 1, 20], ['2026-12-21', 8, 9], ['2026-12-22', 6, 15]],
      [['2026-03-03', 150], ['2026-12-21', 100]],
      { tasks: [PILL], lists: [HOME], events: { pastiglia: turn(24), pastiglia_20261225: turn(25), pastiglia_20261226: turn(26), pastiglia_20261227: turn(27) } });
  }

  const twoYears = () => state([['2025-12-30', 12, 9], ['2026-05-05', 7, 9], ['2026-11-30', 5, 9]]);

  function start(data) {
    const sheet = document.createElement('dialog');
    sheet.id = 'year-sheet';
    document.body.appendChild(sheet);
    const page = { sheet, state: data, pictures: [], tried: [] };
    PARTS.forEach(([tag, id, parent]) => {
      const node = tag === 'g' ? document.createElementNS(SVG, tag) : document.createElement(tag);
      node.id = id;
      (parent ? page[parent] : sheet).appendChild(node);
      page[id] = node;
    });
    page.ui = UI.init({
      getState: () => page.state,
      openPicture: card => page.pictures.push(card),
      tryIdea: (phrase, year) => page.tried.push([phrase, year]),
      setupSheet: dialog => { page.ready = dialog; },
      setAutofocus: (dialog, target) => { page.focused = target; },
      openSheet: dialog => { dialog.open = true; },
      closeSheet: dialog => { dialog.open = false; }
    });
    page.text = id => page[id].textContent.replace(/\u00a0/g, ' ');
    page.texts = id => Array.from(page[id].children, child => child.textContent.replace(/\u00a0/g, ' '));
    page.shown = () => ['year-nav', 'year-tiles', 'year-moments', 'year-when', 'year-habits', 'year-lists', 'year-ideas', 'year-end'].filter(id => !page[id].hidden);
    page.ends = () => [page['year-prev'], page['year-next']].map(button => button.getAttribute('aria-disabled')).join();
    page.key = (key, modifiers = {}) => {
      const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...modifiers });
      page['year-body'].dispatchEvent(event);
      return event.defaultPrevented;
    };
    return page;
  }

  function yearTest(name, data, body) {
    test('anno (pagina): ' + name, () => {
      const page = start(data());
      try {
        page.ui.open(NOW);
        body(page);
      } finally {
        page.sheet.remove();
      }
    });
  }

  yearTest('in alto il cielo e quante, poi i riquadri, i momenti, quando, le abitudini, le liste e il saluto', life, page => {
    assert(page.sheet.open && page.ready === page.sheet && page.focused === page['year-sheet-title']);
    assertEqual([page.text('year-sheet-title'), page.text('year-done'), page.text('year-done-label')], ['Il tuo 2026', '25', 'attività completate']);
    assertEqual(page.text('year-days'), 'In 10 giorni diversi, da martedì 3 marzo.');
    assertEqual(page.shown(), ['year-tiles', 'year-moments', 'year-when', 'year-habits', 'year-lists', 'year-ideas', 'year-end'], 'un anno solo: niente frecce');
    assertEqual(page.texts('year-tiles'), ['4 h 10 min di focus Il tempo di 2 film', '4 giorni di fila 24 – 27 dicembre', '250 punti guadagnati Il tuo livello: Fiamma']);
    assertEqual(page.texts('year-moments-list'), ['Il giorno lunedì 21 dicembre 8 attività', 'La settimana 21 – 27 dicembre 18 attività', 'Il mese dicembre 18 attività']);
    assert(page.text('year-when').endsWith('Il tuo giorno è stato il martedì. Hai completato di più la mattina, 72 volte su 100.'), page.text('year-when'));
    assertEqual(page['year-when'].querySelectorAll('.week-col').length, 7);
    assertEqual(page.texts('year-habits-list'), ['Pastiglia <i> 4 volte'], 'il titolo è testo, non HTML');
    assertEqual(page.texts('year-lists-list'), ['Casa <b> 5', 'Senza lista 20']);
    assertEqual([page.text('year-end-title'), page.text('year-end-text')], ['Buon 2027!', 'Grazie di aver passato il 2026 con me.']);
  });

  yearTest('il cielo: una stella per attività in tre luci, una per mese con la linea, e il più pieno con le punte', life, page => {
    const sky = page['year-sky'];
    const stars = Array.from(sky.querySelectorAll('.year-stars'), path => [path.dataset.light, (path.getAttribute('d').match(/M/g) || []).length]);
    assertEqual(stars.map(([light]) => light), ['1', '2', '3']);
    assertEqual(stars.reduce((all, [, count]) => all + count, 0), 25);
    assertEqual([sky.querySelectorAll('.year-line').length, sky.querySelectorAll('.year-halo').length, sky.querySelectorAll('circle.sky-dot').length, sky.querySelectorAll('path.sky-dot').length],
      [1, 3, 3, 1]);
    assertEqual(sky.getAttribute('aria-label'),
      'Il cielo del tuo 2026: 25 attività. Marzo 6, aprile 0, maggio 0, giugno 1, luglio 0, agosto 0, settembre 0, ottobre 0, novembre 0, dicembre 18.');
    assertEqual([page.texts('year-months').join(' '), page.text('year-note').startsWith('Ogni attività completata è una stella. Quelle grandi sono i mesi')], ['M A M G L A S O N D', true]);
  });

  yearTest('con poco si vede solo quello che c\'è: niente frecce, grafico, abitudini, liste', () => state([['2026-12-28', 9, 9], ['2026-12-29', 1, 9]]), page => {
    assertEqual([page.text('year-done'), page.shown()], ['10', ['year-tiles', 'year-moments', 'year-ideas', 'year-end']]);
    assertEqual(page.texts('year-tiles'), ['100 punti guadagnati Il tuo livello: Scintilla'], 'né focus né una serie di tre giorni');
    assertEqual(page['year-sky'].querySelectorAll('.year-halo, .year-line').length, 0, 'un mese solo non ha con che cosa confrontarsi');
    assertEqual([page.text('year-note'), page.texts('year-months')], ['Ogni attività completata è una stella.', ['Dic']]);
  });

  yearTest('le frecce e i tasti vanno agli altri anni, e ai due capi si fermano', twoYears, page => {
    assertEqual([page.text('year-sheet-title'), page.shown()[0], page.ends()], ['Il tuo 2026', 'year-nav', 'false,true']);
    page['year-prev'].click();
    assertEqual([page.text('year-sheet-title'), page.text('year-done'), page.ends(), page.text('year-live')], ['Il tuo 2025', '12', 'true,false', 'Il tuo 2025: 12 attività.']);
    assert(page['year-end'].hidden, 'il saluto è dell\'anno che finisce');
    page['year-prev'].click();
    assertEqual(page.text('year-sheet-title'), 'Il tuo 2025', 'prima non c\'è niente');
    assert(!page['year-prev'].disabled, 'resta toccabile: il fuoco della tastiera non si perde');
    assertEqual([page.key('ArrowRight'), page.text('year-sheet-title')], [true, 'Il tuo 2026']);
    assertEqual([page.key('ArrowLeft', { altKey: true }), page.key('ArrowDown'), page.text('year-sheet-title')], [false, false, 'Il tuo 2026'], 'gli altri tasti no');
    assertEqual([page.key('ArrowLeft'), page.text('year-sheet-title')], [true, 'Il tuo 2025']);
  });

  yearTest('«Fanne un\'immagine» la chiede per l\'anno che si guarda', twoYears, page => {
    page['year-picture'].click();
    page['year-prev'].click();
    page['year-picture'].click();
    assertEqual(page.pictures.map(({ title, done }) => title + ' ' + done), ['Il mio 2026 12', 'Il mio 2025 12']);
    assertEqual([page.ui.host() === page.sheet, page.tried], [true, []]);
  });

  yearTest('«E nel 2027?»: un\'idea si apre già scritta; aggiunta, resta al suo posto e non si apre più', life, page => {
    const buttons = () => Array.from(page['year-ideas-list'].querySelectorAll('button'));
    const look = () => buttons().map(button => button.lastChild.textContent + (button.getAttribute('aria-disabled') === 'true' ? ' spenta' : '')).join();
    assertEqual([page.text('year-ideas-title'), buttons().length, look()], ['E nel 2027?', 4, 'Prova,Prova,Prova,Prova']);
    const second = buttons()[1];
    second.click();
    assertEqual(page.tried, [['Leggere 20 minuti ogni sera alle 22 dal 1 gennaio', 2027]]);
    page.state = { ...page.state, tasks: page.state.tasks.concat({ ...PILL, id: 'leggere', seriesId: 'leggere', title: 'Leggere' }) };
    page.ui.render(NOW);
    assert(buttons()[1] === second, 'è lo stesso pulsante: chiuso «Nuova attività», il fuoco torna lì');
    assertEqual([look(), second.classList.contains('is-own')], ['Prova,Aggiunta spenta,Prova,Prova', true]);
    second.click();
    assertEqual(page.tried.length, 1);
    page.ui.open(NOW);
    assertEqual([buttons().length, page.texts('year-ideas-list').some(text => text.startsWith('Leggere'))], [4, false], 'riaprendo, al suo posto ce n\'è un\'altra');
  });

  yearTest('le idee sono dell\'anno che finisce', twoYears, page => {
    page['year-prev'].click();
    assertEqual([page.shown().includes('year-ideas'), page.text('year-ideas-title')], [false, '']);
    page['year-next'].click();
    assertEqual(page.shown().includes('year-ideas'), true);
  });

  yearTest('con un anno solo le frecce della tastiera fanno scorrere e basta', life, page => {
    assertEqual([page.key('ArrowLeft'), page.key('ArrowRight'), page.text('year-sheet-title')], [false, false, 'Il tuo 2026']);
  });

  yearTest('a foglio aperto segue i dati, si ridisegna solo se è cambiato qualcosa, e senza niente da raccontare si chiude', twoYears, page => {
    const [first] = page['year-moments-list'].children;
    page.ui.render(NOW);
    assert(page['year-moments-list'].firstElementChild === first, 'niente di nuovo: resta tutto com\'è');
    page['year-prev'].click();
    page.state = state([['2026-05-05', 12, 9]]);
    page.ui.render(NOW);
    assertEqual([page.text('year-sheet-title'), page.text('year-done')], ['Il tuo 2026', '12'], 'con un altro backup il 2025 non c\'è più');
    page.state = state([['2026-05-05', 3, 9]]);
    page.ui.render(NOW);
    assertEqual([page.sheet.open, page.text('year-done')], [false, '12']);
    page.state = twoYears();
    page.ui.render(NOW);
    assertEqual(page.text('year-sheet-title'), 'Il tuo 2026');
    assertEqual(page.text('year-done'), '12', 'chiuso, non fa niente');
  });

  yearTest('senza abbastanza da raccontare non si apre', () => state([['2026-05-05', 9, 9]]), page => {
    assertEqual([page.sheet.open, page.text('year-sheet-title')], [false, '']);
  });
})();
