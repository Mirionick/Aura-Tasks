/*
 * Test di «La tua giornata» nella pagina (js/ui-agenda.js, P-007 passo 7.1; specifica in docs/computer.md): sul computer,
 * accanto alla lista di Focus, il giorno di oggi disegnato come il giorno dell'Agenda. Con una scheda Agenda finta che ha
 * gli stessi id di quella vera, fuori dallo schermo, e con le card finte al posto di quelle di app.js. La finestra larga
 * è finta anche lei (`isWide`): la pagina dei test non è larga 1200 px.
 */
(function () {
  'use strict';

  const { test, assert, assertEqual } = window.AuraTest;
  const { agendaUI: UI, utils } = window.Aura;

  const IDS = [
    'cal-month', 'cal-today', 'cal-prev', 'cal-next', 'cal-grid', 'cal-handle', 'cal-handle-text',
    'agenda-day-title', 'agenda-day-info', 'agenda-day-body', 'agenda-upcoming-info', 'agenda-upcoming-list',
    'agenda-unplanned-info', 'agenda-unplanned-list', 'day-side-info', 'day-side-body'
  ];

  const task = (id, title, fields = {}) => ({
    id, title, duration: 30, energy: 'medium', date: null, time: null, done: false, createdAt: Date.now() - 60000,
    completedAt: null, pointsAwarded: null, repeat: null, seriesId: null, ...fields
  });

  /** La scheda Agenda e «La tua giornata» con gli stessi id di quelle vere, dentro un «main» finto fuori dallo schermo. */
  function fixture() {
    const old = document.getElementById('agenda-finta');
    if (old) old.remove();
    const box = document.createElement('div');
    box.id = 'agenda-finta';
    box.style.position = 'fixed';
    box.style.left = '-10000px';
    box.style.top = '0';
    box.style.width = '400px';
    const main = document.createElement('main');
    main.id = 'main';
    const focus = document.createElement('section');
    const side = document.createElement('section');
    side.id = 'day-side';
    side.hidden = true;
    const tab = document.createElement('section');
    tab.id = 'tab-agenda';
    const cal = document.createElement('div');
    cal.id = 'cal';
    const day = document.createElement('section');
    day.id = 'agenda-day';
    const upcoming = document.createElement('section');
    upcoming.id = 'agenda-upcoming';
    const unplanned = document.createElement('section');
    unplanned.id = 'agenda-unplanned';
    IDS.forEach(id => {
      const el = document.createElement(id.endsWith('-list') ? 'ul' : id === 'cal-grid' || id.endsWith('-body') ? 'div' : id === 'cal-today' || id === 'cal-prev' || id === 'cal-next' || id === 'cal-handle' ? 'button' : 'span');
      el.id = id;
      const home = id.startsWith('cal-') ? cal : id.startsWith('agenda-day') ? day : id.startsWith('agenda-upcoming') ? upcoming
        : id.startsWith('agenda-unplanned') ? unplanned : side;
      home.appendChild(el);
    });
    focus.appendChild(side);
    tab.append(cal, day, upcoming, unplanned);
    main.append(focus, tab);
    box.appendChild(main);
    document.body.appendChild(box);
    return { box, side };
  }

  /** Al posto di buildTask di app.js: una card con le stesse classi che ui-agenda.js cerca dentro. */
  function buildTask(item) {
    const li = document.createElement('li');
    li.className = 'task';
    li.dataset.id = item.id;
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

  /** Un test: `ui` è ui-agenda.js avviato sulla scheda finta; `app.wide` dice se la finestra è larga. */
  function sideTest(name, body) {
    test('«La tua giornata» (sul computer): ' + name, async () => {
      const { box, side } = fixture();
      const app = { tasks: [], wide: true, added: [], edited: [], prefs: { agendaView: 'month' } };
      const ui = UI.init({
        getState: () => ({ tasks: app.tasks }),
        commit: next => { app.tasks = next; return true; },
        buildTask,
        showToast: () => {},
        openAddSheet: (a, b, preset) => app.added.push(preset),
        openEdit: id => app.edited.push(id),
        getPrefs: () => app.prefs,
        setPrefs: change => { app.prefs = { ...app.prefs, ...change }; },
        setEdited: () => {},
        isActive: () => false, // niente movimenti
        isWide: () => app.wide
      });
      try {
        await body({ ui, app, side, el: id => document.getElementById(id) });
      } finally {
        box.remove();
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

  sideTest('con la finestra larga è il giorno di oggi dell\'Agenda, uguale, con le chiavi data-flip sue', async ({ ui, app, side, el }) => {
    const now = todayAt(10);
    app.tasks = dayTasks(utils.toISODate(now));
    ui.render(now);
    assert(!side.hidden, 'si vede');
    const day = shape(el('agenda-day-body'));
    assert(day.length > 10, 'il giorno dell\'Agenda ha In giornata e Con orario');
    assertEqual(shape(el('day-side-body'), 'side:'), day, 'stessi blocchi, righe, card e testi');
    assertEqual(el('day-side-info').textContent, el('agenda-day-info').textContent);
    assertEqual(el('day-side-info').textContent, '4 attività · 3 h');
    // Ogni chiave di «La tua giornata» comincia con «side:»: la stessa attività è anche nella lista di Focus
    const keys = Array.from(el('day-side-body').querySelectorAll('[data-flip]'), node => node.dataset.flip);
    assert(keys.length > 5 && keys.every(key => key.startsWith('side:')), keys.join(', '));
    assert(keys.includes('side:task:b') && keys.includes('side:now') && keys.includes('side:day:timed'), keys.join(', '));
    const agendaKeys = new Set(Array.from(el('agenda-day-body').querySelectorAll('[data-flip]'), node => node.dataset.flip));
    assert(keys.every(key => !agendaKeys.has(key)), 'nessuna chiave in comune con il giorno dell\'Agenda');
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
    assertEqual(el('day-side-info').textContent, '4 attività · 3 h', 'oggi');
    assert(el('agenda-day-body').firstElementChild === day, 'il giorno dell\'Agenda non si rifà');
    app.wide = false;
    ui.refreshSide();
    assert(side.hidden && el('day-side-body').children.length === 0, 'svuotata');
  });

  sideTest('una giornata libera dice la frase dell\'Agenda, senza numeri', async ({ ui, app, el }) => {
    const now = todayAt(10);
    app.tasks = [task('e', 'Senza giorno')];
    ui.render(now);
    assertEqual(el('day-side-body').textContent, 'Giornata libera. Con «Nuova attività» aggiungi qualcosa per oggi.');
    assertEqual(el('day-side-info').textContent, '');
    assertEqual(el('day-side-body').firstElementChild.dataset.flip, 'side:day:empty');
  });
})();
