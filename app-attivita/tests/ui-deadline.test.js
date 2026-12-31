/*
 * Test della scadenza nella pagina (js/ui-deadline.js, P-021 passo 21.1; specifica in docs/scadenze.md): la bandierina delle card
 * e la riga «Scadenza» del foglio. Con elementi finti che hanno le stesse classi e gli stessi attributi di quelli veri. I giorni
 * partono da oggi, perché la riga legge l'orologio vero.
 */
(function () {
  'use strict';

  const { test, assert, assertEqual } = window.AuraTest;
  const { utils, deadline: DL, deadlineUI: UI } = window.Aura;

  const make = (tag, className = '', parent = null) => {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (parent) parent.appendChild(el);
    return el;
  };

  /** La riga del foglio come in index.html; `picks` sono le scelte arrivate a onPick. */
  function makeField() {
    const root = make('div', 'fold', document.body);
    make('button', 'fold__button', root).type = 'button';
    make('span', 'fold__value', root.firstChild);
    const body = make('div', 'fold__body', root);
    const chips = make('div', 'chips', body);
    ['none', 'tomorrow', 'week', 'month'].forEach(key => { make('button', 'chip', chips).dataset.due = key; });
    const picker = make('div', 'date-picker', body);
    const label = make('span', 'date-picker__label', picker);
    const input = make('input', 'date-picker__input', picker);
    input.type = 'date';
    const hint = make('p', 'field__hint', body);
    const picks = [];
    const field = UI.createField({ fold: root, chips, picker, label, input, hint }, { onPick: (day, before) => picks.push([day, before]) });
    const chip = key => chips.querySelector('[data-due="' + key + '"]');
    const pressed = () => Array.from(chips.children).filter(item => item.getAttribute('aria-pressed') === 'true').map(item => item.dataset.due);
    const value = () => root.querySelector('.fold__value');
    const pick = (day, type = 'change') => { input.value = day; input.dispatchEvent(new Event(type)); };
    return { root, chips, chip, pressed, value, picker, label, input, hint, picks, field, pick, done: () => root.remove() };
  }

  const card = (fields, withTime) => {
    const host = make('div');
    const meta = make('span', 'meta meta--due', host);
    make('span', 'meta__due', meta);
    const today = utils.todayISO();
    UI.fillCard(meta, { title: 'Bollo', done: false, date: null, time: null, ...fields }, today, withTime);
    return host.firstChild ? [host.textContent.replace(/\u00a0/g, ' '), host.firstChild.className] : null;
  };
  const inDays = n => utils.addDays(utils.todayISO(), n);

  test('scadenza sulla card: la bandierina con il suo colore, o niente', () => {
    assertEqual(card({ deadline: inDays(1) }), ['Entro domani', 'meta meta--due meta--soon']);
    assertEqual(card({ deadline: inDays(0), date: inDays(0) }), ['Scade oggi', 'meta meta--due meta--soon']);
    assertEqual(card({ deadline: inDays(-1), date: inDays(-1) }), ['Scaduta ieri', 'meta meta--due meta--late']);
    assertEqual(card({ deadline: inDays(5) })[1], 'meta meta--due', 'lontana: senza colore');
    const timed = { deadline: inDays(1), date: inDays(1), time: '12:00' };
    assertEqual([card(timed, true)[0], card(timed, false)[0]], ['Entro domani alle 12:00', 'Entro domani'], 'l\'ora solo dove si vedono le ore');
    assertEqual([card({}), card({ deadline: inDays(3), done: true }), card({ deadline: inDays(3), repeat: { every: 'day' } })], [null, null, null], 'senza scadenza non resta niente');
  });

  test('scadenza sulla card: a capo solo prima del giorno o dell\'ora', () => {
    assertEqual(UI.solid('entro ven 15 gen alle 12:00'), 'Entro ven\u00a015\u00a0gen alle\u00a012:00');
    assertEqual(UI.solid('entro gio 13 gen 2028'), 'Entro gio\u00a013\u00a0gen\u00a02028');
    assertEqual([UI.solid('scade prima, venerdì'), UI.solid('scaduta da 3 giorni')], ['Scade prima, venerdì', 'Scaduta da\u00a03\u00a0giorni']);
  });

  test('scadenza nel foglio: i giorni pronti si scelgono e si tolgono con un tocco', () => {
    const { chip, pressed, value, label, picker, input, picks, field, done } = makeField();
    try {
      const days = Object.fromEntries(DL.presets(utils.todayISO()).map(({ key, day }) => [key, day]));
      field.write('');
      assertEqual([field.day(), pressed(), value().textContent, value().classList.contains('is-set'), label.textContent], ['', ['none'], 'Nessuna', false, 'Altro giorno']);
      chip('week').click();
      assertEqual([field.day(), input.value, value().classList.contains('is-set')], [days.week, days.week, true]);
      assert(pressed().includes('week'), 'accesa');
      assertEqual(value().textContent, DL.label(days.week, utils.todayISO()));
      assertEqual(label.textContent, utils.formatShortDate(days.week, utils.todayISO()));
      assertEqual(picker.classList.contains('is-custom'), false, 'è già tra i giorni pronti');
      chip('tomorrow').click();
      chip('tomorrow').click();
      chip('none').click();
      assertEqual(picks, [[days.week, ''], [days.tomorrow, days.week], ['', days.tomorrow]], 'dice il giorno nuovo e quello di prima, e una scelta uguale non conta');
      assertEqual([field.day(), pressed(), value().textContent], ['', ['none'], 'Nessuna']);
      const month = new Intl.DateTimeFormat('it-IT', { month: 'long' }).format(utils.parseISODate(days.month));
      assertEqual(chip('month').textContent, 'Fine ' + month, 'di quale mese');
    } finally {
      done();
    }
  });

  test('scadenza nel foglio: un altro giorno dal calendario, e le date già passate', () => {
    const { pressed, value, label, picker, input, picks, field, pick, done } = makeField();
    try {
      field.write('');
      assertEqual(input.min, utils.todayISO(), 'una nuova non può essere già scaduta');
      pick(inDays(40), 'input');
      assertEqual([field.day(), pressed(), picker.classList.contains('is-custom')], [inDays(40), [], true]);
      assertEqual([label.textContent, value().textContent], [utils.formatShortDate(inDays(40), utils.todayISO()), DL.label(inDays(40), utils.todayISO())]);
      pick(inDays(40));
      assertEqual(picks.length, 1, 'il «change» dopo l\'«input» non la ripete');
      pick('');
      assertEqual([field.day(), pressed(), picks.length], ['', ['none'], 2], 'svuotato, non c\'è più');
      // Scritta dal foglio che si apre: non è una scelta
      field.write(inDays(-3));
      assertEqual([field.day(), input.min, input.value, picks.length], [inDays(-3), inDays(-3), inDays(-3), 2], 'una già passata resta com\'è');
      field.write('2027-13-40');
      assertEqual([field.day(), input.min], ['', utils.todayISO()]);
      field.write(null);
      assertEqual(field.day(), '');
    } finally {
      done();
    }
  });

  test('scadenza nel foglio: la riga sotto si riscrive solo se cambia', () => {
    const { hint, field, done } = makeField();
    try {
      field.hint('L\'ultimo giorno utile.');
      const text = hint.firstChild;
      field.hint('L\'ultimo giorno utile.');
      assert(hint.firstChild === text, 'uguale: il lettore di schermo non la ripete');
      field.hint('Un\'altra.');
      assertEqual(hint.textContent, 'Un\'altra.');
    } finally {
      done();
    }
  });
})();
