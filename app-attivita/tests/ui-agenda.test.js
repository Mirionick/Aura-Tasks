/*
 * Test dell'Agenda nella pagina (js/ui-agenda.js e js/ui-drag.js, P-007 passi 7.1 e 7.2, P-012 passo 12.4, P-013 passo
 * 13.2, P-015 passo 15.2; specifica in docs/tre-modalita.md, docs/computer.md, docs/liste.md e docs/pianificale.md): gli spazi
 * liberi, «Prossimi giorni» diviso per giorno, «Da pianificare» e quando c'è «Pianificale»; sul computer «La tua giornata»
 * accanto alla lista di Focus, con le ore di oggi disegnate come nell'Agenda, «Mese | Settimana» e la settimana su sette
 * colonne; trascinare una card con il mouse, su un giorno o su una lista della barra laterale; una lista alla volta. Con una
 * scheda Agenda finta che ha gli stessi id di quella vera e con le card finte al posto di quelle di app.js. La finestra
 * larga è finta anche lei (`isWide`, `wideLayout`): la pagina dei test non è larga 1200 px. Per trascinare la scheda finta
 * sta sullo schermo, con qualche regola di stile sua al posto di css/pc.css, perché il mouse finto trovi le card e i giorni
 * (elementFromPoint).
 */
(function () {
  'use strict';

  const { test, assert, assertEqual } = window.AuraTest;
  const { agendaUI: UI, agenda: A, lists: L, utils } = window.Aura;

  const CASA = { id: 'casa', name: 'Casa', color: 'orange', createdAt: 1 };
  const LAVORO = { id: 'lavoro', name: 'Lavoro', color: 'blue', createdAt: 2 };

  const IDS = [
    'cal-month', 'cal-today', 'cal-prev', 'cal-next', 'cal-grid', 'cal-handle', 'cal-handle-text',
    'agenda-day-title', 'agenda-day-info', 'agenda-day-body', 'agenda-send', 'agenda-upcoming-info', 'agenda-upcoming-list',
    'agenda-unplanned-info', 'wk-hint', 'agenda-plan', 'agenda-unplanned-list', 'day-side-info', 'day-side-body',
    'wk-title', 'month-hint', 'view-month', 'view-week', 'wk-today', 'wk-prev', 'wk-next'
  ];
  const BUTTONS = ['cal-today', 'cal-prev', 'cal-next', 'cal-handle', 'agenda-plan', 'view-month', 'view-week', 'wk-today', 'wk-prev', 'wk-next'];
  // Al posto di css/pc.css, per trascinare: la settimana in sette colonne, il calendario in sette, la card che segue il mouse
  // sopra tutto e senza mouse (come in pc.css), e [hidden] che vince sulle regole qui sotto. Tutto piccolo: il punto dove si
  // lascia la card deve stare nella finestra, e quella di Chrome senza testa della CI è di 780 × 380 px.
  const STYLE = '#agenda-finta [hidden] { display: none !important; }' +
    '#agenda-finta h2, #agenda-finta h3, #agenda-finta p, #agenda-finta ul { margin: 0; padding: 0; font-size: 12px; }' +
    '#agenda-finta svg { width: 12px; height: 12px; }' +
    '#agenda-finta .sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }' +
    '#agenda-finta .wk { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 4px; }' +
    '#agenda-finta .cal__grid { display: grid; grid-template-columns: repeat(7, 40px); }' +
    '#agenda-finta .wk-card, #agenda-finta .task { display: block; width: 100%; min-height: 40px; }' +
    '#agenda-finta .task-list { display: flex; flex-direction: column; gap: 4px; list-style: none; }' +
    '.drag-chip { position: fixed; top: 0; left: 0; z-index: 99999; pointer-events: none; }';

  const task = (id, title, fields = {}) => ({
    id, title, duration: 30, energy: 'medium', date: null, time: null, done: false, createdAt: Date.now() - 60000,
    completedAt: null, pointsAwarded: null, repeat: null, seriesId: null, ...fields
  });

  /** La riga dei numeri del giorno. Se serve va a capo, ma solo dopo un «·»: gli altri spazi tengono insieme le parole. */
  function dayInfo() {
    const text = document.getElementById('agenda-day-info').textContent;
    assert(!/[^·] /.test(text), 'a capo solo dopo un «·»: ' + text);
    return text.replace(/\u00a0/g, ' ');
  }

  /**
   * La scheda Agenda e «La tua giornata» con gli stessi id di quelle vere, dentro un «main» finto: fuori dallo schermo,
   * oppure (`visible`) sopra la pagina dei test, larga 760 px, per trascinare con il mouse finto.
   */
  function fixture(visible = false) {
    const old = document.getElementById('agenda-finta');
    if (old) old.remove();
    const box = document.createElement('div');
    box.id = 'agenda-finta';
    box.style.position = 'fixed';
    box.style.left = visible ? '0' : '-10000px';
    box.style.top = '0';
    box.style.width = visible ? '760px' : '400px';
    if (visible) {
      box.style.zIndex = '9999';
      box.style.background = '#fff';
      box.style.font = '12px sans-serif';
    }
    const style = document.createElement('style');
    style.textContent = STYLE;
    box.appendChild(style);
    const main = document.createElement('main');
    main.id = 'main';
    const focus = document.createElement('section');
    focus.className = 'tab';
    const sections = document.createElement('div'); // la lista di Focus
    sections.id = 'sections';
    focus.appendChild(sections);
    const side = document.createElement('section');
    side.id = 'day-side';
    side.hidden = true;
    const tab = document.createElement('section');
    tab.id = 'tab-agenda';
    tab.className = 'tab';
    const left = document.createElement('div');
    left.id = 'agenda-left';
    const cal = document.createElement('div');
    cal.id = 'cal';
    left.appendChild(cal);
    const day = document.createElement('section');
    day.id = 'agenda-day';
    const upcoming = document.createElement('section');
    upcoming.id = 'agenda-upcoming';
    const unplanned = document.createElement('section');
    unplanned.id = 'agenda-unplanned';
    unplanned.dataset.dropUnplanned = '';
    unplanned.hidden = true;
    const unplannedHead = document.createElement('div');
    unplannedHead.className = 'section__header';
    unplanned.appendChild(unplannedHead);
    const bar = document.createElement('div');
    bar.id = 'agenda-bar';
    const nav = document.createElement('div');
    nav.id = 'wk-nav';
    const week = document.createElement('div');
    week.id = 'wk';
    week.className = 'wk';
    week.hidden = true;
    IDS.forEach(id => {
      const el = document.createElement(id === 'agenda-unplanned-list' ? 'ul' : id === 'cal-grid' || id.endsWith('-list') || id.endsWith('-body') ? 'div' : BUTTONS.includes(id) ? 'button' : 'span');
      el.id = id;
      if (id === 'cal-grid') el.className = 'cal__grid';
      if (BUTTONS.includes(id)) el.type = 'button';
      if (id === 'wk-hint' || id === 'wk-title' || id === 'wk-today') el.hidden = true;
      const home = id.startsWith('cal-') ? cal : id.startsWith('agenda-day') || id === 'agenda-send' ? day : id.startsWith('agenda-upcoming') ? upcoming
        : id === 'agenda-unplanned-list' ? unplanned : id === 'agenda-unplanned-info' || id === 'wk-hint' || id === 'agenda-plan' ? unplannedHead
          : id === 'wk-today' || id === 'wk-prev' || id === 'wk-next' ? nav
          : id === 'wk-title' || id === 'month-hint' || id.startsWith('view-') ? bar : side;
      home.appendChild(el);
      if (id === 'agenda-send') el.appendChild(document.createElement('button')).type = 'button'; // «Invia la giornata»
    });
    bar.appendChild(nav);
    focus.appendChild(side);
    if (visible) focus.style.display = 'none'; // per trascinare basta l'Agenda, tutta sullo schermo
    tab.append(bar, week, left, day, upcoming, unplanned);
    main.append(focus, tab);
    // Le liste della barra laterale, fuori da «main» come quelle vere: una riga per lista (js/ui-list-filter.js)
    const lists = document.createElement('div');
    lists.id = 'liste-finte';
    box.append(main, lists);
    document.body.appendChild(box);
    return { box, side };
  }

  /**
   * Al posto di buildTask di app.js: una card con le stesse classi che ui-agenda.js cerca dentro. `data-named` dice se il
   * nome della lista si vedrebbe.
   */
  function buildTask(item, now, { showList = true } = {}) {
    const li = document.createElement('li');
    li.className = 'task';
    li.dataset.id = item.id;
    li.dataset.named = String(showList);
    li.dataset.flip = 'task:' + item.id;
    const body = document.createElement('div');
    body.className = 'task__body';
    const title = document.createElement('span');
    title.className = 'task__title';
    title.textContent = item.title;
    const meta = document.createElement('div');
    meta.className = 'task__meta';
    body.append(title, meta);
    li.appendChild(body);
    return li;
  }

  /**
   * ui-agenda.js avviato sulla scheda finta. `app.wide` dice se la finestra è larga; `app.commits` conta i salvataggi,
   * che ridisegnano la scheda come commit() di app.js; `app.toasts` raccoglie gli avvisi, con «Annulla» (`onAction`).
   */
  function start({ visible = false, prefs = {} } = {}) {
    const { box, side } = fixture(visible);
    const app = { tasks: [], lists: [], list: null, rest: null, wide: true, added: [], edited: [], planned: [], sent: [], toasts: [], commits: 0, drawn: 0, lifted: 0, picking: false, saved: true, prefs: { agendaView: 'month', agendaWideView: 'month', ...prefs } };
    const ui = UI.init({
      getState: () => ({ tasks: app.tasks, lists: app.lists }),
      stateWith: () => ({ tasks: app.tasks.concat(app.things || []), lists: app.lists }), // anche quelle diventate cose da spuntare (P-016)
      shownList: () => app.list,                  // la lista scelta (P-013, passo 13.2)
      showRest: text => { app.rest = text; },     // la riga che dice quante attività restano fuori
      commit: next => {
        if (!app.saved) return false;
        app.tasks = next;
        app.commits += 1;
        ui.render(app.now || new Date());
        return true;
      },
      buildTask,
      drawn: () => { app.drawn += 1; }, // le card sono nuove (più attività insieme, P-020)
      canDrag: () => !app.picking,
      releaseSwipe: () => { app.lifted += 1; }, // la card presa con il dito non scorre più di lato (P-020, passo 20.3)
      vibrate: () => {},
      showToast: (message, options = {}) => app.toasts.push({ message, ...options }),
      openAddSheet: (a, b, preset) => app.added.push(preset),
      openEdit: id => app.edited.push(id),
      getPrefs: () => app.prefs,
      setPrefs: change => { app.prefs = { ...app.prefs, ...change }; },
      setEdited: () => {},
      isActive: () => false, // niente movimenti
      isWide: () => app.wide,
      wideLayout: () => app.wide,
      organizeButton: (day, now, options) => (app.organize ? app.organize(day, now, options) : null), // «Organizza» (P-008): di solito nessuno
      openPlan: list => app.planned.push(list && list.id), // «Pianificale» (P-015, passo 15.2)
      send: day => app.sent.push(day)                      // «Invia la giornata» (P-015, passo 15.3)
    });
    return { ui, app, box, side, el: id => document.getElementById(id) };
  }

  /** Un test di «La tua giornata». */
  function sideTest(name, body) {
    test('«La tua giornata» (sul computer): ' + name, async () => {
      const page = start();
      try {
        await body(page);
      } finally {
        page.box.remove();
      }
    });
  }

  /** Oggi alle `hour`:`minute`, ora locale. */
  function todayAt(hour, minute = 0) {
    const now = new Date();
    now.setHours(hour, minute, 0, 0);
    return now;
  }

  /** La forma di un giorno disegnato: per ogni elemento, tag, classi, chiave data-flip (senza `prefix`) e testo delle foglie. */
  function shape(root, prefix = '') {
    return Array.from(root.querySelectorAll('*')).map(el => [
      el.tagName,
      el.getAttribute('class'),
      el.dataset.flip === undefined ? null : el.dataset.flip.slice(el.dataset.flip.startsWith(prefix) ? prefix.length : 0),
      el.children.length ? null : el.textContent
    ]);
  }

  function dayTasks(today) {
    return [
      task('a', 'Riunione', { date: today, time: '09:00', duration: 60 }),
      task('b', 'Chiamare il medico', { date: today, time: '11:30', duration: 15 }),
      task('c', 'Spesa', { date: today, duration: 45 }),
      task('d', 'Palestra', { date: today, time: '18:00', duration: 60, repeat: { every: 'week', days: [1, 4] }, seriesId: 'd' }),
      task('e', 'Senza giorno'),
      task('f', 'Domani', { date: utils.addDays(today, 1), time: '10:00' })
    ];
  }

  sideTest('sotto i 1200 px resta nascosta e vuota, e non costa niente', async ({ ui, app, side, el }) => {
    const now = todayAt(10);
    app.tasks = dayTasks(utils.toISODate(now));
    app.wide = false;
    ui.render(now);
    assert(side.hidden, 'nascosta');
    assertEqual(el('day-side-body').children.length, 0, 'vuota');
    assert(el('agenda-day-body').children.length > 0, 'l\'Agenda c\'è come sempre');
  });

  sideTest('con la finestra larga ha le ore di oggi, uguali a quelle dell\'Agenda, con le chiavi data-flip sue', async ({ ui, app, side, el }) => {
    const now = todayAt(10);
    app.tasks = dayTasks(utils.toISODate(now));
    ui.render(now);
    assert(!side.hidden, 'si vede');
    const hours = shape(el('agenda-day-body').querySelector('.sched'));
    assert(hours.length > 10, 'il giorno dell\'Agenda ha «Con orario»');
    assertEqual(shape(el('day-side-body').querySelector('.sched'), 'side:'), hours, 'stesse righe, card e testi');
    assertEqual([dayInfo(), el('day-side-info').textContent], ['4 attività · 3 h', '3 con l\'ora · 2 h 15 min']);
    // Ogni chiave di «La tua giornata» comincia con «side:»: la stessa attività è anche nella lista di Focus
    const keys = Array.from(el('day-side-body').querySelectorAll('[data-flip]'), node => node.dataset.flip);
    assert(keys.length > 5 && keys.every(key => key.startsWith('side:')), keys.join(', '));
    assert(keys.includes('side:task:b') && keys.includes('side:now') && keys.includes('side:day:timed'), keys.join(', '));
    const agendaKeys = new Set(Array.from(el('agenda-day-body').querySelectorAll('[data-flip]'), node => node.dataset.flip));
    assert(keys.every(key => !agendaKeys.has(key)), 'nessuna chiave in comune con il giorno dell\'Agenda');
  });

  sideTest('le attività senza ora, che stanno già nella lista accanto, sono una riga sola prima delle ore (P-012)', async ({ ui, app, el }) => {
    const now = todayAt(10);
    const today = utils.toISODate(now);
    const words = () => Array.from(el('day-side-body').children, node => [node.dataset.flip, node.querySelector('.day__loose-words') ? node.querySelector('.day__loose-words').textContent : node.tagName]);
    app.tasks = dayTasks(today).concat(task('g', 'Email', { date: today, duration: 20 }));
    ui.render(now);
    assertEqual(words(), [['side:day:loose', '2 attività senza ora 1 h 5 min · qui accanto'], ['side:day:timed', 'OL']]);
    const cards = () => Array.from(el('day-side-body').querySelectorAll('.task'), card => card.dataset.id);
    assertEqual(cards(), ['a', 'b', 'd'], 'solo le card con l\'ora, in ordine d\'ora');
    assertEqual(Array.from(el('agenda-day-body').querySelectorAll('.task'), card => card.dataset.id), ['c', 'g', 'a', 'b', 'd'], 'nell\'Agenda ci sono tutte');
    // Tutte con l'ora: la riga non c'è
    app.tasks = app.tasks.filter(item => item.time || item.date !== today);
    ui.render(now);
    assertEqual(words(), [['side:day:timed', 'OL']]);
    // Niente con l'ora: al posto delle ore una frase, che nomina «Organizza» solo se c'è
    app.tasks = [task('c', 'Spesa', { date: today, duration: 45 })];
    ui.render(now);
    assertEqual([words(), el('day-side-info').textContent], [[['side:day:loose', '1 attività senza ora 45 min · qui accanto'], ['side:day:empty', 'P']], '']);
    assertEqual(el('day-side-body').querySelector('.day__empty').textContent, A.noHoursText(true, false, today));
    app.organize = day => Object.assign(document.createElement('button'), { className: 'organize-btn', type: 'button', value: day });
    ui.render(now);
    assertEqual(el('day-side-body').querySelector('.day__empty').textContent, A.noHoursText(true, true, today));
  });

  sideTest('«Organizza» (P-008) sta accanto a «In giornata», oggi e nei giorni che vengono, mai in un giorno passato', async ({ ui, app, el }) => {
    const now = todayAt(10);
    const today = utils.toISODate(now);
    const asked = [];
    const inHeader = [];
    app.organize = (day, at, options) => {
      asked.push(day);
      inHeader.push(!options || options.inHeader !== false);
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'organize-btn';
      button.dataset.organizeDay = day;
      return button;
    };
    app.tasks = dayTasks(today).concat(
      task('g', 'Ieri senza ora', { date: utils.addDays(today, -1) }),
      task('h', 'Domani senza ora', { date: utils.addDays(today, 1) })
    );
    ui.render(now);
    const head = el('agenda-day-body').querySelector('.day__head');
    assert(head, 'titolo e pulsante insieme');
    assertEqual(Array.from(head.children, child => [child.tagName, child.className]), [['H3', 'day__group'], ['BUTTON', 'organize-btn']]);
    assertEqual([head.firstElementChild.textContent, head.lastElementChild.dataset.organizeDay], ['In giornata', today]);
    assert(el('day-side-body').querySelector('.day__loose > .organize-btn'), 'anche in «La tua giornata», sul computer, nella riga di quelle senza ora');
    assert(asked.length && asked.every(day => day === today), asked.join(', '));
    assertEqual(inHeader, [true, false], 'accanto al titolo si misura (fit()), nella riga di «La tua giornata» no');
    asked.length = 0;
    ui.step(-1);
    assert(el('agenda-day-body').textContent.includes('Ieri senza ora'), 'ieri, con la sua attività in giornata');
    assertEqual(el('agenda-day-body').querySelectorAll('.day__head').length, 0, 'in un giorno passato niente «Organizza»');
    assert(asked.every(day => day >= today), 'e non lo chiede neanche: ' + asked.join(', '));
    ui.step(2);
    assertEqual(el('agenda-day-body').querySelector('.day__head .organize-btn').dataset.organizeDay, utils.addDays(today, 1), 'domani sì');
    // Niente da mettere in fila: ui-organize.js non dà il pulsante, e resta il titolo da solo come prima
    app.organize = () => null;
    ui.render(now);
    assertEqual(el('agenda-day-body').querySelectorAll('.day__head').length, 0);
    assert(el('agenda-day-body').querySelector('.day__block > h3.day__group'), 'il titolo resta');
  });

  sideTest('«Organizza» (P-008) oggi con solo attività in ritardo da mettere in fila: accanto a «Con orario», o sopra il giorno libero', async ({ ui, app, el }) => {
    const now = todayAt(10);
    const today = utils.toISODate(now);
    app.organize = day => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'organize-btn';
      button.dataset.organizeDay = day;
      return day === today ? button : null; // come ui-organize.js: solo oggi c'è qualcosa (quelle in ritardo)
    };
    const heads = id => Array.from(el(id).querySelectorAll('.day__head'), head => [head.firstElementChild.textContent, head.lastElementChild.className]);
    app.tasks = [task('r', 'Ieri senza ora', { date: utils.addDays(today, -1) }), task('m', 'Medico', { date: today, time: '15:00' })];
    ui.render(now);
    assertEqual(heads('agenda-day-body'), [['Con orario', 'organize-btn']], 'senza «In giornata», accanto a «Con orario»');
    const late = () => Array.from(el('day-side-body').querySelectorAll('.day__loose'), row => [row.firstElementChild.textContent, row.lastElementChild.className]);
    assertEqual(late(), [['Qualcosa è in ritardo Con «Organizza» trova posto oggi', 'organize-btn']], 'in «La tua giornata» una riga che lo dice');
    app.tasks = [task('r', 'Ieri senza ora', { date: utils.addDays(today, -1) })];
    ui.render(now);
    assertEqual(heads('agenda-day-body'), [['In giornata', 'organize-btn']], 'nel giorno libero, con il titolo «In giornata»');
    const block = el('agenda-day-body').querySelector('.day__head').parentElement;
    assert(block.querySelector('.day__empty'), 'e sotto la frase del giorno libero');
    assertEqual([late().length, el('day-side-body').querySelector('.day__empty').textContent], [1, A.emptyText(today, today)], 'e in «La tua giornata» tutte e due');
    ui.step(1);
    assertEqual(heads('agenda-day-body'), [], 'domani niente da mettere in fila: la frase da sola, come prima');
    assert(el('agenda-day-body').firstElementChild.classList.contains('day__empty'));
  });

  sideTest('resta su oggi quando nel calendario si sceglie un altro giorno', async ({ ui, app, el }) => {
    const today = utils.todayISO();
    app.tasks = dayTasks(today);
    ui.render(new Date());
    const before = el('day-side-body').textContent;
    const tomorrow = el('cal-grid').querySelector('.cal__day[data-date="' + utils.addDays(today, 1) + '"]');
    if (!tomorrow) return; // l'ultimo giorno del mese: domani è nel mese dopo, e il tocco va provato su un altro giorno
    tomorrow.click();
    assert(el('agenda-day-title').textContent.startsWith('Domani'), 'l\'Agenda mostra domani');
    assert(el('agenda-day-body').textContent.includes('Domani'), 'con l\'attività di domani');
    assertEqual(el('day-side-body').textContent, before, '«La tua giornata» è ancora oggi');
    assert(!el('day-side-body').textContent.includes('Domani'));
  });

  sideTest('il «+» di uno spazio libero apre «Nuova attività» per oggi, a quell\'ora, qualunque giorno sia scelto', async ({ ui, app, el }) => {
    const now = todayAt(10);
    const today = utils.toISODate(now);
    app.tasks = dayTasks(today);
    ui.render(now);
    const add = el('day-side-body').querySelector('[data-add-time]');
    assert(add, 'uno spazio libero con il «+»');
    add.click();
    assertEqual(app.added, [{ date: today, time: add.dataset.addTime }]);
    assert(/^[0-9]{2}:[0-9]{2}$/.test(add.dataset.addTime));
  });

  sideTest('ogni minuto la linea dell\'ora avanza anche qui; le righe si rifanno quando la linea passa un\'attività', async ({ ui, app, el }) => {
    const today = utils.todayISO();
    app.tasks = dayTasks(today);
    // Alle 10:02 e alle 10:03 lo spazio libero comincia alle 10:05 per tutte e due (si arrotonda ai 5 minuti dopo)
    ui.render(todayAt(10, 2));
    const line = () => el('day-side-body').querySelector('.sched__now-value').textContent;
    assertEqual(line(), '10:02');
    const card = el('day-side-body').querySelector('[data-flip="side:task:b"]');
    ui.tick(todayAt(10, 3));
    assertEqual(line(), '10:03', 'la linea segna l\'ora nuova');
    assert(el('day-side-body').querySelector('[data-flip="side:task:b"]') === card, 'senza rifare le righe');
    ui.tick(todayAt(11, 40)); // la linea passa «Chiamare il medico» (11:30)
    assertEqual(line(), '11:40');
    assert(el('day-side-body').querySelector('[data-flip="side:task:b"]') !== card, 'le righe rifatte');
    const order = Array.from(el('day-side-body').querySelectorAll('.sched > li'), li => li.dataset.flip);
    assert(order.indexOf('side:now') > order.indexOf('side:task:b'), 'la linea dopo l\'attività delle 11:30: ' + order.join(', '));
  });

  sideTest('compare e sparisce con la finestra: allargandola si disegna, stringendola si svuota', async ({ ui, app, side, el }) => {
    const now = todayAt(10);
    app.tasks = dayTasks(utils.toISODate(now));
    app.wide = false;
    ui.render(now);
    assert(side.hidden);
    ui.tick(todayAt(10, 1));
    assertEqual(el('day-side-body').children.length, 0, 'il minuto che passa non la disegna con la finestra stretta');
    app.wide = true;
    ui.render(now);
    assert(!side.hidden && el('day-side-body').children.length > 0);
    app.wide = false;
    ui.render(now);
    assert(side.hidden && el('day-side-body').children.length === 0);
    // refreshSide(): solo «La tua giornata» (app.js la chiama quando cambia la finestra e dopo il primo disegno)
    const day = el('agenda-day-body').firstElementChild;
    app.wide = true;
    ui.refreshSide();
    assert(!side.hidden && el('day-side-body').children.length > 0, 'disegnata');
    assertEqual(el('day-side-info').textContent, '3 con l\'ora · 2 h 15 min', 'oggi');
    assert(el('agenda-day-body').firstElementChild === day, 'il giorno dell\'Agenda non si rifà');
    app.wide = false;
    ui.refreshSide();
    assert(side.hidden && el('day-side-body').children.length === 0, 'svuotata');
  });

  sideTest('una giornata libera dice la frase dell\'Agenda, senza numeri', async ({ ui, app, el }) => {
    const now = todayAt(10);
    app.tasks = [task('e', 'Senza giorno')];
    ui.render(now);
    assertEqual(el('day-side-body').textContent, 'Giornata libera. Con «Nuova\u00a0attività» aggiungi qualcosa per oggi.');
    assertEqual(el('day-side-info').textContent, '');
    assertEqual(el('day-side-body').firstElementChild.dataset.flip, 'side:day:empty');
  });

  /* ---------- Sotto il giorno scelto (P-012, passo 12.4) ---------- */

  /** Un test dell'Agenda con il mese: sul telefono, o sul computer con `wide`. */
  function monthTest(name, wide, body) {
    test('Agenda' + (wide ? ' sul computer' : '') + ': ' + name, async () => {
      const page = start();
      page.app.wide = wide;
      try {
        await body(page);
      } finally {
        page.box.remove();
      }
    });
  }

  monthTest('uno spazio libero si vede in due pezzi corti, e il lettore di schermo legge la frase intera', false, async ({ ui, app, el }) => {
    const now = todayAt(10);
    app.tasks = dayTasks(utils.toISODate(now));
    ui.render(now);
    const free = Array.from(el('agenda-day-body').querySelectorAll('.sched__free'));
    assertEqual(free.map(box => box.querySelector('.sr-only').textContent), ['Libero dalle 10:00 alle 11:30 · 1 h 30 min', 'Libero dalle 11:45 alle 18:00 · 6 h 15 min']);
    const seen = free.map(box => box.querySelector('.sched__free-text'));
    assertEqual(seen.map(text => Array.from(text.children, part => part.textContent)), [['Libero 10:00–11:30', '1 h 30 min'], ['Libero 11:45–18:00', '6 h 15 min']]);
    assert(seen.every(text => text.getAttribute('aria-hidden') === 'true'), 'non si sente due volte');
    assertEqual(free.map(box => box.querySelector('.sched__add').getAttribute('aria-label')), ['Aggiungi un\'attività alle 10:00', 'Aggiungi un\'attività alle 11:45']);
  });

  monthTest('«Prossimi giorni»: un blocco per giorno, con il giorno a sinistra e il mese dove ne comincia un altro', false, async ({ ui, app, el }) => {
    const now = todayAt(10);
    const today = utils.toISODate(now);
    const plus = days => utils.addDays(today, days);
    app.tasks = [
      task('b', 'Pacco', { date: plus(1) }),
      task('a', 'Consegna', { date: plus(1), time: '09:00' }),
      task('c', 'Dentista', { date: plus(3), time: '10:00', duration: 45 }),
      task('d', 'Compleanno', { date: plus(400) })
    ];
    ui.render(now);
    const blocks = Array.from(el('agenda-upcoming-list').children);
    assertEqual(blocks.map(block => block.dataset.flip), ['next:' + plus(1), 'next:' + plus(3), 'next:' + plus(400)]);
    assertEqual(blocks.map(block => Array.from(block.querySelectorAll('.task'), card => card.dataset.id)), [['a', 'b'], ['c'], ['d']], 'nel giorno, in ordine d\'ora');
    assertEqual(blocks.map(block => block.querySelector('.sr-only').textContent), [plus(1), plus(3), plus(400)].map(day => A.dayTitle(day, today)), 'il titolo per il lettore di schermo');
    assertEqual(blocks.map(block => [block.querySelector('.next__name').textContent, block.querySelector('.next__num').textContent]),
      [['Domani', String(Number(plus(1).slice(8)))], [A.weekdayName(plus(3)), String(Number(plus(3).slice(8)))], [A.weekdayName(plus(400)), String(Number(plus(400).slice(8)))]]);
    assert(blocks.every(block => block.querySelector('h3 .next__name').getAttribute('aria-hidden') === 'true' && block.querySelector('h3 .next__num').getAttribute('aria-hidden') === 'true'));
    const month = blocks[2].querySelector('.next__month');
    assertEqual([month.textContent, month.getAttribute('aria-hidden')], [A.monthTitle(A.monthOf(plus(400))), 'true']);
    assertEqual(blocks.slice(0, 2).map(block => Boolean(block.querySelector('.next__month'))), A.upcomingDays(A.upcoming(app.tasks, today, today), today).slice(0, 2).map(day => Boolean(day.month)));
    assertEqual(el('agenda-upcoming-info').textContent, '4 attività · 2 h 15 min');
    // Il giorno scelto nel calendario sta già sopra, e qui non c'è; senza più niente la sezione sparisce
    ui.step(1);
    assertEqual(Array.from(el('agenda-upcoming-list').children, block => block.dataset.flip), ['next:' + plus(3), 'next:' + plus(400)]);
    app.tasks = [task('b', 'Pacco', { date: plus(1) })];
    ui.render(now);
    assert(el('agenda-upcoming').hidden && !el('agenda-upcoming-list').children.length);
  });

  monthTest('«Da pianificare» resta in fondo sul telefono, nascosta se vuota, con «Metti a…» nella riga della card', false, async ({ ui, app, el }) => {
    const now = todayAt(10);
    app.tasks = [task('e', 'Senza giorno')];
    ui.render(now);
    assert(el('agenda-unplanned').parentElement === el('tab-agenda') && el('tab-agenda').lastElementChild === el('agenda-unplanned'));
    const meta = el('agenda-unplanned-list').querySelector('.task__meta');
    assert(meta.classList.contains('task__meta--plan') && meta.lastElementChild.classList.contains('plan-btn'));
    assertEqual([meta.lastElementChild.textContent, el('agenda-unplanned-info').textContent], ['Metti a oggi', '1 attività · 30 min']);
    app.tasks = [];
    ui.render(now);
    assert(el('agenda-unplanned').hidden && !el('agenda-unplanned-list').children.length);
  });

  monthTest('«Pianificale» (P-015) accanto a «Da pianificare» quando sono almeno due, anche con la settimana; con una lista scelta conta le sue', true, async ({ ui, app, el }) => {
    const now = todayAt(10);
    const button = el('agenda-plan');
    const shown = () => [!button.hidden, button.parentElement.classList.contains('has-catchup'), button.getAttribute('aria-label')];
    app.lists = [CASA, LAVORO];
    app.tasks = [task('e', 'Senza giorno', { list: CASA.id }), task('o', 'Di oggi', { date: utils.toISODate(now) })];
    ui.render(now);
    assertEqual(shown().slice(0, 2), [false, false], 'per una sola basta «Metti a…»');
    app.tasks = app.tasks.concat(task('f', 'Un\'altra', { list: CASA.id }), task('g', 'E un\'altra', { list: LAVORO.id }));
    ui.render(now);
    assertEqual(shown(), [true, true, 'Pianificale: 3 attività senza data, una alla volta']);
    button.click();
    app.list = CASA;
    ui.render(now);
    assertEqual(shown(), [true, true, 'Pianificale: 2 attività senza data, una alla volta']);
    button.click();
    assertEqual(app.planned, [null, CASA.id]);
    app.list = LAVORO;
    ui.render(now);
    assertEqual(shown().slice(0, 2), [false, false], 'di «Lavoro» ce n\'è una');
    el('view-week').click();
    assert(button.hidden);
    app.list = null;
    ui.render(now);
    assertEqual(shown(), [true, true, 'Pianificale: 3 attività senza data, una alla volta'], 'con la settimana');
    app.tasks = [];
    ui.render(now);
    assertEqual(shown().slice(0, 2), [false, false], 'vuota, ma in vista: il pulsante no');
  });

  monthTest('«Invia la giornata» (P-015) in fondo al giorno scelto, se c\'è qualcosa: da fare, o che si ripete e torna lì', false, async ({ ui, app, el }) => {
    const now = todayAt(10);
    const today = utils.toISODate(now);
    const row = el('agenda-send');
    app.lists = [CASA, LAVORO];
    ui.render(now);
    assert(row.hidden && row.parentElement === el('agenda-day') && el('agenda-day').lastElementChild === row);
    app.tasks = [task('e', 'Senza giorno'), task('o', 'Di oggi', { date: today, list: CASA.id })];
    ui.render(now);
    assert(!row.hidden);
    row.firstElementChild.click();
    assertEqual(app.sent, [today]);
    app.list = LAVORO;
    ui.render(now);
    assert(row.hidden, 'con una lista scelta contano le sue');
    app.list = null;
    app.tasks = [task('r', 'Pastiglia', { date: today, repeat: { every: 'day' }, seriesId: 'r' })];
    ui.render(now);
    const next = utils.addDays(today, 1);
    if (next.slice(0, 7) !== today.slice(0, 7)) el('cal-next').click(); // domani è nel mese dopo
    el('cal-grid').querySelector('.cal__day[data-date="' + next + '"]').click();
    assert(!row.hidden && el('agenda-day-body').textContent.includes('Pastiglia'), 'torna lì');
    row.firstElementChild.click();
    assertEqual(app.sent, [today, next]);
  });

  monthTest('«Invia la giornata» in un giorno passato, anche se è tutta già fatta', false, async ({ ui, app, el }) => {
    const now = todayAt(10);
    const today = utils.toISODate(now);
    const before = utils.addDays(today, -1);
    app.tasks = [task('f', 'Fatta', { date: before, done: true, completedAt: now.getTime() - 86400000 })];
    ui.render(now);
    assert(el('agenda-send').hidden, 'oggi non c\'è niente');
    if (before.slice(0, 7) !== today.slice(0, 7)) el('cal-prev').click();
    el('cal-grid').querySelector('.cal__day[data-date="' + before + '"]').click();
    assert(!el('agenda-send').hidden);
    el('agenda-send').firstElementChild.click();
    assertEqual(app.sent, [before]);
  });

  monthTest('con il mese «Da pianificare» sta sotto il calendario, anche vuota; con la settimana e con la finestra stretta torna in fondo', true, async ({ ui, app, el }) => {
    const now = todayAt(10);
    app.tasks = [task('e', 'Senza giorno')];
    const place = () => [el('agenda-unplanned').parentElement.id, el('agenda-unplanned') === el('agenda-unplanned').parentElement.lastElementChild, el('agenda-unplanned').hidden];
    ui.render(now);
    assertEqual(place(), ['agenda-left', true, false]);
    assert(el('agenda-left').firstElementChild === el('cal'), 'sotto il calendario, anche per Tab e per il lettore di schermo');
    app.tasks = [];
    ui.render(now);
    assertEqual([place(), el('agenda-unplanned-list').textContent, el('agenda-unplanned-info').textContent],
      [['agenda-left', true, false], 'Nessuna attività senza giorno. Trascinane una qui per toglierle il giorno.', '']);
    el('view-week').click();
    assertEqual([place(), el('agenda-unplanned').classList.contains('is-week')], [['tab-agenda', true, false], true]);
    el('view-month').click();
    assertEqual([place(), el('agenda-unplanned').classList.contains('is-week')], [['agenda-left', true, false], false]);
    app.wide = false;
    ui.render(now);
    assertEqual(place(), ['tab-agenda', true, true], 'sul telefono, vuota, nascosta');
  });

  /* ---------- La settimana sul computer (P-007, passo 7.2) ---------- */

  /** Un test della settimana o del trascinamento; `options` per start() (di partenza «Settimana», fuori dallo schermo). */
  function weekTest(name, body, options = {}) {
    test('Agenda sul computer: ' + name, async () => {
      const page = start({ ...options, prefs: { agendaWideView: 'week', ...(options.prefs || {}) } });
      try {
        await body(page);
      } finally {
        page.box.remove();
      }
    });
  }

  const columnOf = (el, date) => Array.from(el('wk').querySelectorAll('.wk-col')).find(col => col.dataset.dropDay === date) || null;
  const cardOf = (root, id) => Array.from(root.querySelectorAll('[data-open-task]')).find(node => node.dataset.openTask === id && !node.classList.contains('wk-card--return')) || null;
  const titlesIn = node => Array.from(node.querySelectorAll('.wk-card:not(.wk-card--return) .wk-card__title'), title => title.textContent);

  weekTest('sette colonne da lunedì, con le card, i numeri, «Torna: …» e «Aggiungi» da oggi in poi', async ({ ui, app, el }) => {
    const now = todayAt(10);
    const today = utils.toISODate(now);
    app.tasks = [
      task('a', 'Riunione', { date: today, time: '11:00', duration: 60, energy: 'high' }),
      task('c', 'Spesa', { date: today, duration: 45 }),
      task('d', 'Palestra', { date: today, time: '18:00', duration: 60, repeat: { every: 'day' }, seriesId: 'd' }),
      task('e', 'Senza giorno')
    ];
    ui.render(now);
    assert(!el('wk').hidden && el('cal').hidden && el('agenda-day').hidden && el('agenda-upcoming').hidden, 'la settimana al posto del mese');
    const days = A.weekOf(today);
    const columns = Array.from(el('wk').querySelectorAll('.wk-col'));
    assertEqual(columns.map(col => col.dataset.dropDay), days);
    const mine = columnOf(el, today);
    assert(mine.classList.contains('is-today') && !mine.classList.contains('is-past'));
    assertEqual(titlesIn(mine), ['Spesa', 'Riunione', 'Palestra'], 'prima «In giornata», poi in ordine d\'ora');
    assertEqual(mine.querySelector('.wk-col__info').textContent, '3\u00a0attività\u00a0· 2\u00a0h\u00a045\u00a0min');
    assertEqual(mine.querySelector('.wk-col__head').textContent, A.weekdayName(today) + Number(today.slice(8)) + A.columnLabel(today, today));
    assertEqual(mine.querySelector('.wk-card__time').textContent, '11:00', 'l\'ora sopra il titolo');
    assertEqual(cardOf(mine, 'a').getAttribute('aria-label'), 'Modifica: Riunione, alle 11:00, 1 h, energia alta');
    assert(cardOf(mine, 'd').querySelector('.wk-card__meta .icon'), '↻ sulla ripetizione');
    days.forEach(day => {
      const col = columnOf(el, day);
      const returns = Array.from(col.querySelectorAll('.wk-card--return'), node => node.textContent);
      assertEqual(returns, day > today ? ['Torna: Palestra\u00a0· 18:00Ogni giorno'] : [], 'le volte in cui torna: ' + day);
      assertEqual(Boolean(col.querySelector('[data-add-day]')), day >= today, '«Aggiungi» da oggi in poi: ' + day);
      assertEqual(col.classList.contains('is-past'), day < today);
      if (day !== today) assertEqual(col.querySelector('.wk-col__info').textContent, day < today ? 'Nessuna attività' : 'Libero');
    });
    // La barra: il titolo della settimana, «Settimana» premuto, le frecce; «Oggi» no (è questa settimana)
    assertEqual(el('wk-title').textContent, A.weekTitle(today, today));
    assert(!el('wk-title').hidden && !el('wk-nav').hidden && el('wk-today').hidden && el('month-hint').hidden);
    assertEqual([el('view-month').getAttribute('aria-pressed'), el('view-week').getAttribute('aria-pressed')], ['false', 'true']);
    // «Da pianificare»: le card piccole, da trascinare, e l'invito
    assert(!el('agenda-unplanned').hidden && el('agenda-unplanned').classList.contains('is-week') && !el('wk-hint').hidden);
    assertEqual(titlesIn(el('agenda-unplanned-list')), ['Senza giorno']);
    assertEqual(cardOf(el('agenda-unplanned-list'), 'e').dataset.drag, 'e');
    assertEqual(el('agenda-unplanned-info').textContent, '1 attività · 30 min');
    // Le chiavi data-flip della settimana sono sue: la stessa attività ha una card anche in Focus
    const keys = Array.from(el('tab-agenda').querySelectorAll('.wk [data-flip], #agenda-unplanned-list [data-flip]'), node => node.dataset.flip);
    assert(keys.length >= 5 && keys.every(key => key.startsWith('wk:')), keys.join(', '));
    assertEqual(el('agenda-day-body').children.length, 0, 'il giorno scelto non si disegna');
  });

  weekTest('sotto i 1200 px niente settimana: l\'Agenda del telefono, anche con «Settimana» scelta', async ({ ui, app, el }) => {
    const now = todayAt(10);
    app.tasks = dayTasks(utils.toISODate(now));
    ui.render(now);
    assert(!el('wk').hidden);
    app.wide = false;
    ui.render(now);
    assert(el('wk').hidden && el('wk').children.length === 0, 'vuota');
    assert(!el('cal').hidden && !el('agenda-day').hidden && el('agenda-day-body').children.length > 0, 'il mese e il giorno scelto');
    assert(!el('agenda-unplanned').classList.contains('is-week') && el('wk-hint').hidden, '«Da pianificare» come sul telefono');
    assertEqual(el('agenda-unplanned-list').querySelectorAll('.wk-card').length, 0);
    assertEqual(app.prefs.agendaWideView, 'week', 'la scelta resta per quando la finestra torna larga');
  });

  weekTest('«Mese | Settimana»: la scelta si ricorda, a parte da quella del telefono; con il mese tutto il calendario', async ({ ui, app, el }) => {
    const today = utils.todayISO();
    app.tasks = dayTasks(today);
    ui.render(new Date());
    assert(el('wk').hidden, 'il mese di partenza');
    assertEqual([el('view-month').getAttribute('aria-pressed'), el('view-week').getAttribute('aria-pressed')], ['true', 'false']);
    assert(el('wk-title').hidden && el('wk-nav').hidden && !el('month-hint').hidden, 'con il mese l\'invito a trascinare sui giorni');
    // Sul computer il calendario ha tutto il mese anche con «Solo la settimana» scelto sul telefono
    assert(el('cal-grid').querySelectorAll('.cal__day').length >= 28, 'tutto il mese');
    el('view-week').click();
    assertEqual([app.prefs.agendaWideView, app.prefs.agendaView], ['week', 'week']);
    assert(!el('wk').hidden && el('cal').hidden);
    assertEqual(el('wk').querySelectorAll('.wk-col').length, 7);
    el('view-month').click();
    assertEqual([app.prefs.agendaWideView, app.prefs.agendaView], ['month', 'week']);
    assert(el('wk').hidden && !el('cal').hidden && el('wk').children.length === 0);
  }, { prefs: { agendaWideView: 'month', agendaView: 'week' } });

  weekTest('le frecce vanno di settimana in settimana; «Oggi» torna a questa; «Nuova attività» propone il giorno giusto', async ({ ui, app, el }) => {
    const today = utils.todayISO();
    const monday = A.mondayOf(today);
    app.tasks = [];
    ui.render(new Date());
    assertEqual(ui.addPreset(), { date: today }, 'nella settimana di oggi: oggi');
    el('wk-next').click();
    assertEqual(el('wk-title').textContent, A.weekTitle(utils.addDays(monday, 7), today));
    assertEqual(el('wk').querySelector('.wk-col').dataset.dropDay, utils.addDays(monday, 7));
    assert(!el('wk-today').hidden, '«Oggi» da un\'altra settimana');
    assertEqual(ui.addPreset(), { date: utils.addDays(monday, 7) }, 'una settimana che viene: il suo lunedì');
    el('wk-today').focus();
    el('wk-today').click();
    assertEqual(el('wk').querySelector('.wk-col').dataset.dropDay, monday);
    assert(el('wk-today').hidden);
    assert(document.activeElement === el('wk-prev'), '«Oggi» sparisce: il fuoco passa alla freccia accanto');
    el('wk-prev').click();
    assertEqual(el('wk').querySelector('.wk-col').dataset.dropDay, utils.addDays(monday, -7));
    assertEqual(el('wk').querySelectorAll('[data-add-day]').length, 0, 'una settimana passata: niente «Aggiungi»');
    assertEqual(ui.addPreset(), null, 'e niente giorno per «Nuova attività»');
    // Lo stesso con il mese. Nei primi giorni del mese la settimana passata è in quello prima: di freccia ne servono due
    el('view-month').click();
    el('cal-next').click();
    if (el('cal-today').hidden) el('cal-next').click();
    el('cal-today').focus();
    el('cal-today').click();
    assert(el('cal-today').hidden);
    assert(document.activeElement === el('cal-prev'), 'con il mese: alla freccia «Mese prima»');
  });

  weekTest('con la tastiera (passo 7.3): ← e → il giorno con il mese e la settimana con «Settimana»; T torna a oggi', async ({ ui, app, el }) => {
    const today = utils.todayISO();
    const monday = A.mondayOf(today);
    const firstColumn = () => el('wk').querySelector('.wk-col').dataset.dropDay;
    const selected = () => el('cal-grid').querySelector('.cal__day.is-selected').dataset.date;
    app.tasks = [];
    ui.render(new Date());
    // «Settimana»: di sette giorni in sette, come le frecce in alto
    ui.step(1);
    assertEqual(firstColumn(), utils.addDays(monday, 7));
    ui.step(-1);
    ui.step(-1);
    assertEqual(firstColumn(), utils.addDays(monday, -7));
    ui.goToday();
    assertEqual(firstColumn(), monday);
    assert(el('wk-today').hidden);
    // «Mese»: il giorno prima e quello dopo
    el('view-month').click();
    assertEqual(selected(), today);
    ui.step(1);
    assertEqual(selected(), utils.addDays(today, 1));
    assertEqual(el('agenda-day-title').textContent, A.dayTitle(utils.addDays(today, 1), today), 'il giorno scelto sotto il calendario');
    ui.step(-1);
    ui.step(-1);
    assertEqual(selected(), utils.addDays(today, -1));
    // Dal primo del mese un passo indietro: il calendario passa al mese prima, con il giorno scelto
    ui.goToday();
    const days = Number(today.slice(8));
    for (let i = 0; i < days; i++) ui.step(-1);
    const lastOfBefore = utils.addDays(today, -days);
    assertEqual(selected(), lastOfBefore);
    assertEqual(lastOfBefore.slice(0, 7) < today.slice(0, 7), true, 'un giorno del mese prima');
    assert(!el('cal-today').hidden, '«Oggi» da un altro mese');
    // T con il fuoco su «Oggi»: «Oggi» sparisce e il fuoco passa alla freccia accanto, come con il clic
    el('cal-today').focus();
    ui.goToday();
    assertEqual(selected(), today);
    assert(el('cal-today').hidden);
    assert(document.activeElement === el('cal-prev'), 'il fuoco passa a «Mese prima»');
  });

  weekTest('«Aggiungi» apre «Nuova attività» per quel giorno; una card apre la modifica, «Torna: …» la volta da fare', async ({ ui, app, el }) => {
    const today = utils.todayISO();
    app.tasks = [task('d', 'Palestra', { date: today, time: '18:00', repeat: { every: 'day' }, seriesId: 'd' }), task('e', 'Senza giorno')];
    ui.render(new Date());
    el('wk-next').click(); // tutti giorni che vengono
    const day = utils.addDays(A.mondayOf(today), 9); // mercoledì della settimana dopo
    columnOf(el, day).querySelector('[data-add-day]').click();
    assertEqual(app.added, [{ date: day }]);
    columnOf(el, day).querySelector('.wk-card--return').click();
    cardOf(el('agenda-unplanned-list'), 'e').click();
    assertEqual(app.edited, ['d', 'e']);
    // Che cosa si vede con la settimana (per l'avviso «ora in …» di app.js)
    const shown = A.weekOf(day);
    assert(ui.isVisible(task('x', 'Mercoledì', { date: day }), today) && ui.isVisible(task('y', 'Senza giorno'), today));
    assert(!ui.isVisible(task('z', 'Oggi', { date: today }), today) || shown.includes(today), 'oggi è in un\'altra settimana');
  });

  weekTest('da «Cerca», da «Mostra» o da una notifica: la settimana del giorno dell\'attività, e la sua card illuminata', async ({ ui, app, el }) => {
    const now = todayAt(10);
    const today = utils.toISODate(now);
    const far = utils.addDays(A.mondayOf(today), 23); // mercoledì, tra tre settimane
    app.tasks = [task('g', 'Palestra', { date: far, repeat: { every: 'week', days: [3] }, seriesId: 'g' }), task('e', 'Senza giorno'), task('o', 'Oggi', { date: today })];
    const firstColumn = () => el('wk').querySelector('.wk-col').dataset.dropDay;
    const lit = () => Array.from(el('tab-agenda').querySelectorAll('.is-landed'), node => node.dataset.openTask);
    const go = id => {
      ui.aimAt(app.tasks.find(item => item.id === id));
      ui.render(now);
    };
    ui.render(now);
    assertEqual(ui.weekCardOf('g'), null, 'in un\'altra settimana la card non c\'è');
    go('g');
    assertEqual(firstColumn(), A.mondayOf(far));
    assertEqual(lit(), ['g']);
    assert(ui.weekCardOf('g') === cardOf(columnOf(el, far), 'g'), 'la card nella colonna del suo giorno');
    ui.render(now);
    assertEqual(lit(), [], 'il bagliore una volta sola');
    ui.step(1);
    assert(cardOf(el('wk'), 'g') === null && el('wk').querySelector('.wk-card--return'), 'la settimana dopo ha solo «Torna: Palestra»');
    assertEqual(ui.weekCardOf('g'), null, 'che non è la card dell\'attività');
    // Senza giorno sta in «Da pianificare», in ogni settimana: la settimana resta quella che si guarda
    go('e');
    assertEqual(firstColumn(), utils.addDays(A.mondayOf(far), 7));
    assertEqual(lit(), ['e']);
    go('o');
    assertEqual(firstColumn(), A.mondayOf(today));
    // Con il mese le card sono quelle di app.js, e il giorno scelto non cambia
    el('view-month').click();
    go('g');
    assertEqual(ui.weekCardOf('g'), null);
    assertEqual(el('cal-grid').querySelector('.cal__day.is-selected').dataset.date, today);
  });

  /* ---------- Trascinare con il mouse ---------- */

  const POINTER = { bubbles: true, cancelable: true, pointerId: 1, isPrimary: true, button: 0, buttons: 1 };
  const center = node => {
    const rect = node.getBoundingClientRect();
    return { x: rect.left + rect.width / 2, y: rect.top + Math.min(rect.height / 2, 14) };
  };

  /**
   * Il mouse finto (o il dito, `pointerType`): preme su `from`, si sposta di 3 px (ancora un clic), poi di 12 (si
   * trascina), arriva su `to` e lascia; poi il clic che il browser manda, su `clickOn` (di partenza l'elemento sotto il
   * mouse; con il dito che scorre nessun clic). Con `escape` preme Esc prima di lasciare.
   */
  function dragTo(from, to, { pointerType = 'mouse', escape = false, clickOn = null, during = null } = {}) {
    const a = center(from);
    const b = center(to);
    // Dove si lascia la card si cerca con document.elementFromPoint(), che fuori dalla finestra non trova niente
    assert(b.x >= 0 && b.y >= 0 && b.x < innerWidth && b.y < innerHeight,
      'il punto d\'arrivo (' + Math.round(b.x) + ', ' + Math.round(b.y) + ') sta nella finestra dei test (' + innerWidth + ' × ' + innerHeight + ')');
    from.dispatchEvent(new PointerEvent('pointerdown', { ...POINTER, pointerType, clientX: a.x, clientY: a.y }));
    const move = (x, y) => document.body.dispatchEvent(new PointerEvent('pointermove', { ...POINTER, pointerType, clientX: x, clientY: y }));
    move(a.x + 3, a.y);
    move(a.x + 12, a.y + 4);
    move(b.x, b.y);
    if (during) during();
    if (escape) window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    const under = document.elementFromPoint(b.x, b.y) || document.body;
    under.dispatchEvent(new PointerEvent('pointerup', { ...POINTER, pointerType, buttons: 0, clientX: b.x, clientY: b.y }));
    if (pointerType !== 'mouse') return;
    (clickOn || under).dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, clientX: b.x, clientY: b.y }));
  }

  /** La settimana dopo (tutti giorni che vengono), con un'attività lunedì alle 9 e una senza giorno. */
  function nextWeek({ ui, app, el }) {
    const today = utils.todayISO();
    const monday = utils.addDays(A.mondayOf(today), 7);
    app.tasks = [
      task('a', 'Riunione', { date: monday, time: '09:00', duration: 60, energy: 'high', alerts: 2 }),
      task('p', 'Leggere'),
      task('r', 'Palestra', { date: monday, time: '18:00', repeat: { every: 'week', days: [1] }, seriesId: 'r' })
    ];
    ui.render(new Date());
    el('wk-next').click();
    return { today, monday, day: n => utils.addDays(monday, n) };
  }

  weekTest('trascinare su un altro giorno cambia solo il giorno, con l\'avviso e «Annulla»; il clic finale non apre niente', async page => {
    const { ui, app, el } = page;
    const { today, monday, day } = nextWeek(page);
    const before = app.tasks[0];
    let aside = null;
    const shifted = () => { aside = document.querySelector('.drag-chip > div').style.transform; };
    dragTo(cardOf(columnOf(el, monday), 'a'), columnOf(el, day(2)), { clickOn: el('tab-agenda'), during: shifted });
    assertEqual(aside, '', 'su una colonna la card resta sotto il mouse');
    const moved = app.tasks.find(item => item.id === 'a');
    assertEqual(moved, { ...before, date: day(2) }, 'ora, durata, energia e promemoria restano');
    assertEqual(app.commits, 1);
    assertEqual(titlesIn(columnOf(el, day(2))), ['Riunione'], 'la card nella colonna nuova');
    assertEqual(titlesIn(columnOf(el, monday)), ['Palestra']);
    assertEqual(app.toasts.map(toast => [toast.message, toast.action]), [['Spostata a ' + A.dayShort(day(2), today), 'Annulla']]);
    assertEqual(app.edited, [], 'il clic alla fine del trascinamento non apre la modifica');
    assert(!document.documentElement.classList.contains('is-dragging') && !document.querySelector('.drag-chip'), 'la pagina come prima');
    assert(cardOf(columnOf(el, day(2)), 'a').classList.contains('is-landed'), 'con il bagliore');
    app.toasts[0].onAction();
    assertEqual(app.tasks.find(item => item.id === 'a'), before, '«Annulla» la rimette lunedì');
    ui.render(new Date());
    assert(!cardOf(columnOf(el, monday), 'a').classList.contains('is-landed'), 'il bagliore una volta sola');
  }, { visible: true });

  weekTest('da «Da pianificare» su un giorno, e su «Da pianificare», che toglie giorno e ora', async page => {
    const { app, el } = page;
    const { today, monday, day } = nextWeek(page);
    dragTo(cardOf(el('agenda-unplanned-list'), 'p'), columnOf(el, day(1)));
    assertEqual(app.tasks.find(item => item.id === 'p').date, day(1));
    assertEqual(app.toasts[0].message, 'Pianificata per ' + A.dayShort(day(1), today));
    dragTo(cardOf(columnOf(el, monday), 'a'), el('agenda-unplanned'));
    const away = app.tasks.find(item => item.id === 'a');
    assertEqual([away.date, away.time, 'alerts' in away, away.duration, away.energy], [null, null, false, 60, 'high']);
    assertEqual(app.toasts[1].message, 'Ora è in «Da pianificare»');
    assertEqual(titlesIn(el('agenda-unplanned-list')), ['Riunione']);
    app.toasts[1].onAction();
    const back = app.tasks.find(item => item.id === 'a');
    assertEqual([back.date, back.time, back.alerts], [monday, '09:00', 2], '«Annulla» rimette giorno, ora e promemoria');
  }, { visible: true });

  weekTest('mai su un giorno passato né una ripetizione su «Da pianificare»; le completate e il dito non trascinano', async page => {
    const { app, el } = page;
    const { monday } = nextWeek(page);
    // Una ripetizione su «Da pianificare»: resta dov'è, e l'avviso spiega perché
    dragTo(cardOf(columnOf(el, monday), 'r'), el('agenda-unplanned'));
    assertEqual(app.tasks.find(item => item.id === 'r').date, monday);
    assertEqual(app.toasts.map(toast => toast.message), [A.REPEAT_NEEDS_DAY]);
    assertEqual(app.commits, 0);
    // Con il dito niente trascinamento (si scorre la pagina). La card di prima può star ancora tornando al suo posto.
    const chips = document.querySelectorAll('.drag-chip').length;
    dragTo(cardOf(columnOf(el, monday), 'a'), el('agenda-unplanned'), { pointerType: 'touch' });
    assertEqual(app.tasks.find(item => item.id === 'a').date, monday);
    assert(document.querySelectorAll('.drag-chip').length <= chips, 'nessuna card che segue il dito');
    assert(!document.documentElement.classList.contains('is-dragging'));
    // Una settimana passata: nessun giorno accoglie la card
    el('wk-today').click();
    el('wk-prev').click();
    const past = el('wk').querySelector('.wk-col');
    assert(past.classList.contains('is-past'));
    dragTo(cardOf(el('agenda-unplanned-list'), 'p'), past);
    assertEqual(app.tasks.find(item => item.id === 'p').date, null);
    assertEqual([app.commits, app.toasts.length], [0, 1], 'niente salvato, nessun altro avviso');
    // Una completata in un giorno passato non ha data-drag
    app.tasks = app.tasks.concat(task('f', 'Fatta', { date: past.dataset.dropDay, done: true, completedAt: Date.now() - 86400000 * 8 }));
    page.ui.render(new Date());
    const done = cardOf(el('wk').querySelector('.wk-col'), 'f');
    assert(done && !done.dataset.drag && done.classList.contains('is-done'));
    dragTo(done, el('agenda-unplanned'), { clickOn: el('tab-agenda') }); // il clic va a ciò che contiene tutti e due
    assertEqual(app.tasks.find(item => item.id === 'f').date, past.dataset.dropDay);
    assert(!document.documentElement.classList.contains('is-dragging'), 'una completata non si trascina');
    assertEqual(app.commits, 0);
  }, { visible: true });

  weekTest('scegliendone più d\'una le card non si trascinano (P-020, passo 20.2)', async page => {
    const { app, el } = page;
    const { monday, day } = nextWeek(page);
    app.picking = true;
    dragTo(cardOf(columnOf(el, monday), 'a'), columnOf(el, day(2)), {
      clickOn: el('tab-agenda'),
      during: () => assert(!document.documentElement.classList.contains('is-dragging'), 'nessuna card segue il mouse')
    });
    assertEqual([app.tasks.find(item => item.id === 'a').date, app.commits], [monday, 0]);
    app.picking = false;
    dragTo(cardOf(columnOf(el, monday), 'a'), columnOf(el, day(2)), { clickOn: el('tab-agenda') });
    assertEqual(app.tasks.find(item => item.id === 'a').date, day(2), 'poi si trascina come prima');
  }, { visible: true });

  weekTest('Esc riporta la card al suo posto, e il suo clic non conta; un clic senza spostarsi apre la modifica', async page => {
    const { app, el } = page;
    const { monday, day } = nextWeek(page);
    const card = cardOf(columnOf(el, monday), 'a');
    dragTo(card, columnOf(el, day(3)), { escape: true, clickOn: card });
    assertEqual(app.tasks.find(item => item.id === 'a').date, monday);
    assertEqual([app.commits, app.toasts.length, app.edited.length], [0, 0, 0]);
    assert(!document.documentElement.classList.contains('is-dragging'));
    // Lasciata sul suo giorno: torna al suo posto, e il clic non apre la modifica
    dragTo(card, columnOf(el, monday), { clickOn: card });
    assertEqual([app.commits, app.edited.length], [0, 0]);
    // Un clic (giù e su nello stesso punto): la modifica
    const at = center(card);
    card.dispatchEvent(new PointerEvent('pointerdown', { ...POINTER, pointerType: 'mouse', clientX: at.x, clientY: at.y }));
    card.dispatchEvent(new PointerEvent('pointerup', { ...POINTER, pointerType: 'mouse', buttons: 0, clientX: at.x, clientY: at.y }));
    card.click();
    assertEqual(app.edited, ['a']);
  }, { visible: true });

  weekTest('con il mese: una card del giorno scelto su un giorno del calendario', async page => {
    const { ui, app, el } = page;
    const today = utils.todayISO();
    app.tasks = [task('a', 'Riunione', { date: today, time: '09:00', duration: 60 })];
    ui.render(new Date());
    const target = Array.from(el('cal-grid').querySelectorAll('.cal__day')).find(button => button.dataset.date > today);
    if (!target) return; // l'ultimo giorno del mese: nel calendario non c'è un giorno dopo
    const date = target.dataset.date;
    const card = el('agenda-day-body').querySelector('.task');
    let aside = null;
    let lit = null;
    dragTo(card, target, {
      during: () => {
        aside = document.querySelector('.drag-chip > div').style.transform;
        lit = target.classList.contains('is-drop');
      }
    });
    assert(/^translate\(/.test(aside), 'sopra un giorno del calendario la card va di lato, e il giorno acceso si vede: ' + aside);
    assert(lit, 'il giorno acceso');
    assertEqual(app.tasks[0].date, date);
    assertEqual(app.tasks[0].time, '09:00');
    assertEqual(app.toasts[0].message, 'Spostata a ' + A.dayShort(date, today));
    // Su un giorno passato del calendario no
    const past = Array.from(el('cal-grid').querySelectorAll('.cal__day')).find(button => button.dataset.date < today);
    if (!past) return; // il primo giorno del mese
    app.tasks = [task('b', 'Bucato', { date: today })];
    ui.render(new Date());
    dragTo(el('agenda-day-body').querySelector('.task'), Array.from(el('cal-grid').querySelectorAll('.cal__day')).find(button => button.dataset.date < today));
    assertEqual(app.tasks[0].date, today);
    assertEqual(app.toasts.length, 1);
  }, { visible: true, prefs: { agendaWideView: 'month' } });

  /* ---------- L'ordine che si vuole (P-020, passo 20.3) ---------- */

  const cards = (el, id) => Array.from(el(id).querySelectorAll('.task'), card => card.dataset.id);
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

  /** Oggi tre attività senza ora, e due senza giorno, nell'ordine in cui sono nate. */
  function fiveLoose(page) {
    const today = utils.todayISO();
    page.app.tasks = [['a', today], ['b', today], ['c', today], ['u', null], ['v', null]].map(([id, date], i) => task(id, 'Attività ' + id, { date, createdAt: 1000 * (i + 1) }));
    page.ui.render(new Date());
    return id => page.el('tab-agenda').querySelector('.task[data-id="' + id + '"]');
  }

  const touch = (type, x = 0, y = 0) => Object.assign(new Event(type, { bubbles: true, cancelable: true }), { targetTouches: type === 'touchmove' ? [{ clientX: x, clientY: y }] : [] });

  /** Con il dito: premuto su `from` per `ms`, poi fino a `to`, e alzato (o interrotto: `end` è 'touchcancel'). Dice quali movimenti fermano la pagina. */
  async function holdTo(from, to, { ms = 430, during = null, end = 'touchend' } = {}) {
    const [a, b] = [center(from), center(to)];
    from.dispatchEvent(new PointerEvent('pointerdown', { ...POINTER, pointerType: 'touch', clientX: a.x, clientY: a.y }));
    await wait(ms);
    const stopped = [[a.x, a.y + 8], [b.x, b.y]].map(([x, y]) => {
      from.dispatchEvent(new PointerEvent('pointermove', { ...POINTER, pointerType: 'touch', clientX: x, clientY: y }));
      return !from.dispatchEvent(touch('touchmove', x, y));
    });
    if (during) during();
    from.dispatchEvent(touch(end, b.x, b.y));
    return stopped;
  }

  weekTest('con il mouse una card senza ora si porta tra le altre, e quelle le fanno posto', async page => {
    const { app, el } = page;
    const card = fiveLoose(page);
    assertEqual([cards(el, 'agenda-day-body'), cards(el, 'agenda-unplanned-list')], [['a', 'b', 'c'], ['u', 'v']]);
    let seen = null;
    dragTo(card('c'), card('a'), { during: () => { seen = [document.querySelectorAll('.drag-hole.is-ready').length, /^translateY/.test(card('a').style.transform), el('agenda-day').classList.contains('is-drop')]; } });
    assertEqual(seen, [1, true, false], 'si apre il posto, e la parte intera non si accende');
    assertEqual([cards(el, 'agenda-day-body'), app.commits, app.toasts.length, app.edited], [['c', 'a', 'b'], 1, 0, []], 'nello stesso giorno nessun avviso');
    assert(!document.querySelector('.drag-hole, .is-away, .makes-room') && !card('a').style.transform, 'e la pagina è pulita');
    await wait(300);
    assert(!document.querySelector('.drag-chip'), 'la card che seguiva il mouse è sfumata');
    // Tra quelle senza giorno: cambia anche il giorno, e lo dice l'avviso
    dragTo(card('b'), card('v'));
    assertEqual([cards(el, 'agenda-day-body'), app.tasks.find(item => item.id === 'b').date, app.toasts.map(toast => [toast.message, toast.action])],
      [['c', 'a'], null, [['Ora è in «Da pianificare»', 'Annulla']]]);
    app.toasts[0].onAction();
    assertEqual([cards(el, 'agenda-day-body'), cards(el, 'agenda-unplanned-list')], [['c', 'a', 'b'], ['u', 'v']], '«Annulla» la rimette al suo posto');
  }, { visible: true, prefs: { agendaWideView: 'month' } });

  weekTest('sul telefono la card si prende tenendola premuta, e intanto la pagina non scorre', async page => {
    const { app, el } = page;
    app.wide = false;
    const card = fiveLoose(page);
    let seen = null;
    const stopped = await holdTo(card('c'), card('a'), { during: () => { seen = [document.querySelectorAll('.drag-chip').length, app.lifted, document.querySelectorAll('.drag-hole.is-ready').length]; } });
    assertEqual([stopped, seen], [[true, true], [1, 1, 1]], 'sollevata, non scorre più di lato, e il posto si apre');
    assertEqual([cards(el, 'agenda-day-body'), app.commits, app.toasts.length], [['c', 'a', 'b'], 1, 0]);
    // Il clic che il telefono manda dopo aver alzato il dito non apre la card
    assert(!card('c').dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true })), 'questo clic non conta');
    assert(card('c').dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true })), 'quello dopo sì');
  }, { visible: true, prefs: { agendaWideView: 'month' } });

  weekTest('con il dito che si muove prima è uno scorrimento; fermo e basta è un tocco; interrotto non cambia niente', async page => {
    const { app, el } = page;
    app.wide = false;
    const card = fiveLoose(page);
    assertEqual([await holdTo(card('c'), card('a'), { ms: 0 }), app.lifted], [[false, false], 0], 'la pagina scorre come sempre');
    await wait(450);
    assertEqual([app.lifted, document.querySelectorAll('.drag-chip').length], [0, 0], 'e la card non si solleva più tardi');
    // Tenuta premuta e lasciata lì
    const at = center(card('b'));
    card('b').dispatchEvent(new PointerEvent('pointerdown', { ...POINTER, pointerType: 'touch', clientX: at.x, clientY: at.y }));
    await wait(430);
    card('b').dispatchEvent(touch('touchend'));
    assertEqual([app.lifted, app.commits], [1, 0]);
    assert(card('b').dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true })), 'il suo clic vale come un tocco');
    // Il telefono interrompe il gesto, per esempio per una chiamata
    await holdTo(card('c'), card('a'), { end: 'touchcancel' });
    assertEqual([cards(el, 'agenda-day-body'), app.commits, document.documentElement.classList.contains('is-dragging')], [['a', 'b', 'c'], 0, false]);
  }, { visible: true, prefs: { agendaWideView: 'month' } });

  weekTest('completata altrove con la card in mano, o cambiando scheda: il gesto finisce, e il clic di quel dito non apre un\'altra card', async page => {
    const { ui, app, el } = page;
    app.wide = false;
    const card = fiveLoose(page);
    const free = () => [document.documentElement.classList.contains('is-dragging'), document.querySelectorAll('.drag-hole, .is-away, .makes-room').length];
    await holdTo(card('c'), card('a'), {
      during: () => {
        app.tasks = app.tasks.filter(item => item.id !== 'c');
        ui.render(new Date());
        assertEqual(free(), [false, 0], 'la card non c\'è più');
      }
    });
    assert(!card('b').dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true })), 'questo clic non conta');
    await holdTo(card('b'), card('a'), { during: () => ui.cancelDrag() });
    await wait(400);
    assertEqual([cards(el, 'agenda-day-body'), app.commits, app.toasts.length, free()], [['a', 'b'], 0, 0, [false, 0]]);
  }, { visible: true, prefs: { agendaWideView: 'month' } });

  weekTest('una con un\'ora resta alla sua ora, e chi si ripete non va tra quelle senza giorno: l\'avviso dice perché', async page => {
    const { app, el } = page;
    const today = utils.todayISO();
    const tomorrow = utils.addDays(today, 1);
    const card = fiveLoose(page);
    app.tasks = app.tasks.concat(task('t', 'Dentista', { date: tomorrow, time: '09:00' }), task('d', 'Dolce', { date: tomorrow }), task('r', 'Camminare', { date: today, repeat: { every: 'day' }, seriesId: 'r' }));
    page.ui.render(new Date());
    const upcoming = () => Array.from(el('agenda-upcoming-list').querySelectorAll('.task'), node => node.dataset.id);
    assertEqual(upcoming().slice(0, 2), ['t', 'd']);
    el('agenda-upcoming').style.cssText = 'position: absolute; top: 0; left: 400px; width: 200px;';
    dragTo(card('t'), card('d'));
    assertEqual([upcoming().slice(0, 2), app.toasts.map(toast => toast.message), app.commits], [['t', 'd'], ['Ha un\'ora: resta alle 09:00'], 0]);
    el('agenda-unplanned').style.cssText = 'position: absolute; top: 0; left: 400px; width: 200px;';
    el('agenda-upcoming').style.cssText = 'display: none;';
    dragTo(card('r'), card('u'));
    assertEqual([app.toasts.map(toast => toast.message).slice(1), app.commits], [[A.REPEAT_NEEDS_DAY], 0]);
  }, { visible: true, prefs: { agendaWideView: 'month' } });

  /* ---------- Una lista alla volta (P-013, passo 13.2) ---------- */

  /** Oggi due attività con l'ora che si sovrappongono, di due liste, e una senza lista; domani e senza giorno, una per lista. */
  function twoLists(today) {
    const tomorrow = utils.addDays(today, 1);
    return [
      task('r', 'Riunione', { date: today, time: '09:00', duration: 90, list: 'lavoro' }),
      task('b', 'Bucato', { date: today, time: '10:00', duration: 30, list: 'casa' }),
      task('p', 'Palestra', { date: today, time: '18:00', duration: 60 }),
      task('s', 'Spesa', { date: today }),
      task('c', 'Cena', { date: tomorrow, list: 'casa' }),
      task('v', 'Viaggio', { date: tomorrow, list: 'lavoro' }),
      task('l', 'Lampadina', { list: 'casa' }),
      task('o', 'Offerta', { list: 'lavoro' })
    ];
  }

  monthTest('con una lista scelta si vedono solo le sue attività, e in fondo al giorno si dice quante restano fuori', false, async ({ ui, app, el }) => {
    const now = todayAt(8);
    const today = utils.toISODate(now);
    const seen = () => ['agenda-day-body', 'agenda-upcoming-list', 'agenda-unplanned-list'].map(id => cards(el, id));
    const dayLabel = () => el('cal-grid').querySelector('.cal__day.is-selected').getAttribute('aria-label');
    app.lists = [CASA, LAVORO];
    app.tasks = twoLists(today);
    ui.render(now);
    assertEqual(seen(), [['s', 'r', 'b', 'p'], ['c', 'v'], ['l', 'o']]);
    assertEqual([app.rest, dayInfo()], ['', '4 attività · 3 h 30 min']);
    assert(el('agenda-day-body').querySelector('.sched__free') && el('agenda-day-body').querySelector('.task').dataset.named === 'true');
    app.list = CASA;
    ui.render(now);
    assertEqual(seen(), [['b'], ['c'], ['l']]);
    assertEqual([app.rest, dayInfo()], ['Altre 3 attività di oggi non sono in «Casa»', '1 attività · 30 min']);
    assert(dayLabel().endsWith('oggi, 1 attività'), dayLabel());
    assert(!el('agenda-day-body').querySelector('.sched__free'), 'un\'ora occupata da un\'altra lista non è libera: nessuno spazio libero');
    assertEqual(el('agenda-day-body').querySelector('.task__note').textContent, 'Si sovrappone a «Riunione»', 'che qui non si vede');
    assert(Array.from(el('tab-agenda').querySelectorAll('.task')).every(card => card.dataset.named === 'false'), 'il nome della lista non si ripete su ogni card');
    // Un giorno senza attività di questa lista: non si dice libero, e «Organizza» non c'è
    app.organize = () => document.createElement('button');
    app.tasks = app.tasks.filter(item => item.id !== 'b');
    ui.render(now);
    assertEqual(el('agenda-day-body').textContent, 'Niente in «Casa» per oggi.');
    assertEqual(el('agenda-day-body').querySelectorAll('button').length, 0);
    el('cal-grid').querySelector('.is-selected').focus();
    ui.step(1);
    assertEqual([cards(el, 'agenda-day-body'), app.rest], [['c'], 'Un\'altra attività di questo giorno non è in «Casa»']);
  });

  monthTest('con una lista scelta «La tua giornata» resta intera, e ogni minuto si aggiornano tutte e due', true, async ({ ui, app, el }) => {
    const now = todayAt(9, 30);
    app.lists = [CASA, LAVORO];
    app.tasks = twoLists(utils.toISODate(now));
    app.list = CASA;
    ui.render(now);
    assertEqual([cards(el, 'agenda-day-body'), cards(el, 'day-side-body')], [['b'], ['r', 'b', 'p']]);
    assert(Array.from(el('day-side-body').querySelectorAll('.task')).every(card => card.dataset.named === 'true'), 'qui le liste ci sono tutte, con il nome');
    const kinds = id => Array.from(el(id).querySelector('.sched').children, row => row.className.replace('sched__', ''));
    const before = [kinds('agenda-day-body'), kinds('day-side-body')];
    const nodes = [el('agenda-day-body').firstElementChild, el('day-side-body').firstElementChild];
    ui.tick(todayAt(9, 31));
    assert(el('agenda-day-body').firstElementChild === nodes[0] && el('day-side-body').firstElementChild === nodes[1], 'un minuto dopo si muove solo la linea dell\'ora');
    ui.tick(todayAt(11));
    assertEqual([before[0], kinds('agenda-day-body')], [['now', 'row'], ['row', 'now']], 'la linea dopo il bucato');
    assertEqual([before[1].indexOf('now'), kinds('day-side-body').indexOf('now')], [1, 2], 'e dopo la riunione e il bucato');
  });

  monthTest('ogni volta che le card sono nuove la scheda lo dice, anche quando le rifà il minuto che passa (P-020, passo 20.2)', true, async ({ ui, app }) => {
    const now = todayAt(9, 30);
    app.tasks = twoLists(utils.toISODate(now));
    ui.render(now);
    assertEqual(app.drawn, 1);
    ui.tick(todayAt(9, 31));
    assertEqual(app.drawn, 1, 'si muove solo la linea dell\'ora: le card sono quelle');
    ui.tick(todayAt(11));
    assertEqual(app.drawn, 2, 'la linea ha passato un\'attività, e le card sono rifatte');
  });

  monthTest('l\'Agenda che non si vede aspetta il suo disegno, ma le card nuove di Focus si dicono subito (P-021, passo 21.3)', true, async ({ ui, app, el }) => {
    const now = todayAt(9, 30);
    app.tasks = twoLists(utils.toISODate(now));
    ui.render(now);
    app.tasks = app.tasks.filter(task => task.id !== 'b');
    ui.redrawn();
    assertEqual([app.drawn, cards(el, 'agenda-day-body').includes('b')], [2, true], 'chi si può scegliere si rivede; l\'Agenda è ancora quella di prima');
    ui.draw(now);
    assertEqual([app.drawn, cards(el, 'agenda-day-body').includes('b')], [2, false], 'poi si disegna, e non lo ridice');
  });

  weekTest('con una lista scelta le colonne hanno solo le sue attività, senza il nome, e un giorno senza non si dice libero', async ({ ui, app, el }) => {
    const now = todayAt(8);
    const today = utils.toISODate(now);
    app.lists = [CASA, LAVORO];
    app.tasks = twoLists(today).filter(item => item.date !== utils.addDays(today, 1));
    const names = () => Array.from(el('tab-agenda').querySelectorAll('.wk-card__list'), node => node.textContent);
    const info = () => Array.from(el('wk').querySelectorAll('.wk-col'), col => col.querySelector('.wk-col__info').textContent);
    ui.render(now);
    assertEqual([titlesIn(columnOf(el, today)), app.rest], [['Spesa', 'Riunione', 'Bucato', 'Palestra'], '']);
    assertEqual(names(), ['Lavoro', 'Casa', 'Casa', 'Lavoro']);
    assert(info().some(text => text === 'Libero') || today === utils.addDays(A.mondayOf(today), 6), info().join(' | '));
    app.list = LAVORO;
    ui.render(now);
    assertEqual([titlesIn(columnOf(el, today)), titlesIn(el('agenda-unplanned')), names()], [['Riunione'], ['Offerta'], []]);
    assert(!info().includes('Libero'), info().join(' | '));
    assertEqual(app.rest, 'Altre 3 attività di questa settimana non sono in «Lavoro»');
  });

  /** Le liste della barra laterale, sotto la scheda finta: un clic non serve, ci si lascia solo una card. */
  function sideLists(el, lists) {
    el('liste-finte').replaceChildren(...lists.map(list => {
      const row = document.createElement('button');
      row.type = 'button';
      row.dataset.dropList = list.id;
      row.textContent = list.name;
      row.style.cssText = 'width: 60px; height: 20px; padding: 0;';
      return row;
    }));
    // In alto a destra, dove la settimana non arriva
    el('liste-finte').style.cssText = 'position: absolute; top: 0; right: 0; width: 60px;';
    el('tab-agenda').style.marginRight = '70px';
    return id => Array.from(el('liste-finte').children).find(row => row.dataset.dropList === id);
  }

  weekTest('una card portata su una lista della barra laterale ci va, e «Annulla» la rimette dov\'era', async page => {
    const { ui, app, el } = page;
    const { monday } = nextWeek(page);
    app.lists = [CASA, LAVORO];
    app.tasks = app.tasks.map(item => (item.id === 'a' ? { ...item, list: 'casa' } : item));
    ui.render(new Date());
    const row = sideLists(el, app.lists);
    const before = app.tasks.find(item => item.id === 'a');
    const read = id => app.tasks.find(item => item.id === id);
    let lit = null;
    let aside = null;
    dragTo(cardOf(columnOf(el, monday), 'a'), row('lavoro'), {
      clickOn: row('lavoro'),
      during: () => {
        lit = row('lavoro').classList.contains('is-drop');
        aside = document.querySelector('.drag-chip > div').style.transform;
      }
    });
    assert(lit && !row('lavoro').classList.contains('is-drop'), 'la lista si accende solo mentre la card è sopra');
    assert(/^translate\(/.test(aside), 'la card va di lato, e il nome della lista si legge: ' + aside);
    assertEqual(read('a'), { ...before, list: 'lavoro' }, 'cambia solo la lista');
    assertEqual([app.commits, app.toasts.map(toast => [toast.message, toast.action])], [1, [['Messa in «Lavoro»', 'Annulla']]]);
    app.toasts[0].onAction();
    assertEqual(read('a'), before);
    // Senza lista, e una che si ripete: anche loro
    dragTo(cardOf(columnOf(el, monday), 'r'), row('casa'));
    dragTo(cardOf(el('agenda-unplanned-list'), 'p'), row('casa'));
    assertEqual([read('r').list, read('p').list], ['casa', 'casa']);
    app.toasts[2].onAction();
    assert(!('list' in read('p')), '«Annulla» toglie il campo, com\'era');
    // In una lista da spuntare, senza un giorno, è diventata una cosa (P-016): «Annulla» la ritrova
    dragTo(cardOf(el('agenda-unplanned-list'), 'p'), row('casa'));
    app.things = [read('p')];
    app.tasks = app.tasks.filter(item => item.id !== 'p');
    app.toasts.pop().onAction();
    assert(read('p') && !('list' in read('p')));
    app.things = [];
    // «Annulla» non tocca una lista cambiata dopo, da un'altra parte
    app.tasks = app.tasks.map(item => (item.id === 'r' ? { ...item, list: 'lavoro' } : item));
    const commits = app.commits;
    app.toasts[1].onAction();
    assertEqual([read('r').list, app.commits], ['lavoro', commits]);
    // Sulla lista che ha già: torna al suo posto, senza un avviso
    dragTo(cardOf(columnOf(el, monday), 'a'), row('casa'));
    assertEqual([app.commits, app.toasts.length], [commits, 3]);
  }, { visible: true });

  weekTest('verso una lista si trascina anche da Focus; senza liste parte lo stesso, per cambiare l\'ordine', async page => {
    const { ui, app, el } = page;
    const now = new Date();
    app.tasks = [task('s', 'Spesa', { date: utils.toISODate(now) })];
    app.lists = [LAVORO];
    ui.render(now);
    const row = sideLists(el, app.lists);
    const focus = el('sections').parentElement;
    focus.style.cssText = 'display: block; width: 300px;';
    el('sections').replaceChildren(buildTask(app.tasks[0], now));
    const card = () => el('sections').querySelector('.task');
    const starts = () => { let found = null; return { during: () => { found = card().classList.contains('is-drag-source'); }, get found() { return found; } }; };
    // Su un giorno della settimana da Focus non si può: quella scheda non si vede. Sulla lista sì
    const first = starts();
    dragTo(card(), row('lavoro'), first);
    assert(first.found, 'parte dalla card di Focus');
    assertEqual([app.tasks[0].list, app.toasts[0].message], ['lavoro', 'Messa in «Lavoro»']);
    row('lavoro').remove(); // senza liste nella barra laterale non c'è una riga
    const second = starts();
    dragTo(card(), el('agenda-bar'), second);
    assertEqual([second.found, app.commits, app.tasks[0].list], [true, 1, 'lavoro'], 'lasciata altrove torna al suo posto');
  }, { visible: true });
})();
