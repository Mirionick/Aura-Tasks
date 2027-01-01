/*
 * Test di «Conta da quando la fai» e «Finisce» nella riga «Si ripete» del foglio (js/ui-repeat-end.js, P-021 passo 21.2; specifica
 * in docs/ripetizioni.md). Con elementi finti che hanno le stesse classi e gli stessi attributi di quelli veri. I giorni partono da
 * oggi, perché il foglio legge l'orologio vero.
 */
(function () {
  'use strict';

  const { test, assert, assertEqual } = window.AuraTest;
  const { utils, repeat: RP, repeatEndUI: UI } = window.Aura;

  const make = (tag, parent, dataset = {}) => {
    const el = document.createElement(tag);
    if (tag === 'button') el.type = 'button';
    Object.assign(el.dataset, dataset);
    parent.appendChild(el);
    return el;
  };
  const inDays = n => utils.addDays(utils.todayISO(), n);
  const DAY = { every: 'day' };
  const weekly = () => ({ every: 'week', days: [RP.weekdayOf(utils.todayISO())] });

  /** Il foglio come in index.html: la regola la tiene `page.rule`, come app.js. */
  function open(rule, date = utils.todayISO()) {
    const root = make('div', document.body);
    const since = make('label', root);
    const sinceInput = make('input', since);
    sinceInput.type = 'checkbox';
    const box = make('div', root);
    const chips = make('div', box);
    ['never', 'day', 'times'].forEach(end => make('button', chips, { end }));
    const picker = make('div', box);
    const label = make('span', picker);
    const input = make('input', picker);
    input.type = 'date';
    const stepper = make('div', box);
    const less = make('button', stepper, { times: '-1' });
    const count = make('span', stepper);
    const more = make('button', stepper, { times: '1' });
    const page = { rule, changes: 0, since, sinceInput, box, picker, label, input, stepper, less, more, count };
    page.field = UI.createField({ since, sinceInput, box, chips, picker, label, input, stepper, count }, {
      onChange: next => {
        page.rule = next;
        page.changes += 1;
        page.field.draw(next, date);
      }
    });
    page.chip = end => chips.querySelector('[data-end="' + end + '"]');
    page.pressed = () => Array.from(chips.children).filter(chip => chip.getAttribute('aria-pressed') === 'true').map(chip => chip.dataset.end);
    page.write = (day, type = 'input') => { input.value = day; input.dispatchEvent(new Event(type)); };
    page.seen = () => [since, box, picker, stepper].map(el => !el.hidden);
    page.done = () => root.remove();
    page.field.draw(rule, date);
    return page;
  }

  test('fine della ripetizione nel foglio: senza una ripetizione non c\'è niente', () => {
    const page = open(null);
    try {
      assertEqual(page.seen().slice(0, 2), [false, false]);
      page.chip('times').click();
      page.more.click();
      page.write(inDays(3));
      assertEqual(page.changes, 0);
      page.field.draw(DAY, utils.todayISO());
      assertEqual([page.seen(), page.pressed()], [[false, true, false, false], ['never']], 'ogni giorno: niente «da quando la fai»');
    } finally {
      page.done();
    }
  });

  test('fine della ripetizione nel foglio: dopo 10 volte, e quante si vuole', () => {
    const page = open(DAY);
    try {
      assertEqual(page.chip('times').textContent, 'Dopo 10 volte');
      page.chip('times').click();
      assertEqual([page.rule, page.pressed(), page.seen().slice(1), page.count.textContent], [{ ...DAY, times: 10 }, ['times'], [true, false, true], '10 volte']);
      page.less.click();
      page.less.click();
      page.less.click();
      assertEqual([page.rule.times, page.count.textContent, page.chip('times').textContent], [7, '7 volte', 'Dopo 7 volte']);
      page.chip('never').click();
      assertEqual([page.rule, page.pressed(), page.chip('times').textContent], [DAY, ['never'], 'Dopo 7 volte'], 'chi ci ripensa le ritrova');
      page.chip('times').click();
      assertEqual(page.rule.times, 7);
      page.chip('times').click();
      assertEqual(page.changes, 6, 'quella già accesa non fa niente');
      page.field.reset();
      page.field.draw(DAY, utils.todayISO());
      assertEqual(page.chip('times').textContent, 'Dopo 10 volte', 'un\'altra attività riparte da 10');
    } finally {
      page.done();
    }
  });

  test('fine della ripetizione nel foglio: almeno due volte, e al più un anno di giorni', () => {
    const page = open({ ...DAY, times: 3 });
    try {
      page.less.click();
      assertEqual([page.rule.times, page.less.getAttribute('aria-disabled'), page.more.getAttribute('aria-disabled')], [2, 'true', 'false']);
      page.less.click();
      assertEqual([page.rule.times, page.changes], [2, 1], 'una volta sola non si ripete');
      page.field.draw({ ...DAY, times: RP.TIMES_MAX }, utils.todayISO());
      page.more.click();
      assertEqual([page.more.getAttribute('aria-disabled'), page.changes], ['true', 1]);
    } finally {
      page.done();
    }
  });

  test('fine della ripetizione nel foglio: alla terza di dieci, quelle già cominciate non si tolgono', () => {
    const page = open({ ...weekly(), times: 4, nth: 3 });
    try {
      page.less.click();
      assertEqual([page.rule, page.less.getAttribute('aria-disabled')], [{ ...weekly(), times: 3, nth: 3 }, 'true']);
      page.more.click();
      assertEqual(page.rule, { ...weekly(), times: 4, nth: 3 }, 'è sempre la terza');
      page.chip('day').click();
      assertEqual(page.rule, { ...weekly(), until: inDays(7) }, 'il giorno in cui cadrebbe l\'ultima');
      page.chip('times').click();
      assertEqual(page.rule, { ...weekly(), times: 4, nth: 3 });
    } finally {
      page.done();
    }
  });

  test('fine della ripetizione nel foglio: un giorno, scelto nel calendario o scritto con la tastiera', () => {
    const page = open(weekly());
    try {
      page.chip('day').click();
      assertEqual([page.rule, page.pressed(), page.seen().slice(1)], [{ ...weekly(), until: inDays(63) }, ['day'], [true, true, false]], 'comincia dalla decima volta');
      assertEqual([page.input.value, page.input.min, page.label.textContent], [inDays(63), utils.todayISO(), utils.formatShortDate(inDays(63), utils.todayISO())]);
      page.write(inDays(30));
      page.write(inDays(30), 'change');
      assertEqual([page.rule.until, page.changes], [inDays(30), 2], 'lo stesso giorno una volta sola');
      page.write('');
      assertEqual([page.rule.until, page.pressed()], [inDays(30), ['day']], 'a metà di una data non cambia niente');
      page.input.dispatchEvent(new Event('blur'));
      assertEqual(page.input.value, inDays(30), 'uscendo torna quella che vale');
      page.field.draw({ ...weekly(), until: inDays(-3) }, utils.todayISO());
      assertEqual(page.input.min, inDays(-3), 'una già passata si vede com\'è');
    } finally {
      page.done();
    }
  });

  test('fine della ripetizione nel foglio: contare da quando la si fa, dove si può', () => {
    const page = open(weekly());
    try {
      assertEqual([page.seen()[0], page.sinceInput.checked], [true, false]);
      page.sinceInput.checked = true;
      page.sinceInput.dispatchEvent(new Event('change'));
      assertEqual(page.rule, { ...weekly(), from: 'done' });
      page.chip('times').click();
      assertEqual(page.rule, { ...weekly(), from: 'done', times: 10 }, 'insieme alla fine');
      page.sinceInput.checked = false;
      page.sinceInput.dispatchEvent(new Event('change'));
      assertEqual(page.rule, { ...weekly(), times: 10 });
      const shown = rule => {
        page.field.draw(rule, utils.todayISO());
        return page.seen()[0];
      };
      assertEqual([{ every: 'week', days: [1, 4] }, { every: 'week', days: [1, 2, 3, 4, 5] }, { ...DAY, step: 2 }, { every: 'month', day: 3 }].map(shown), [false, false, true, true]);
    } finally {
      page.done();
    }
  });

  test('fine della ripetizione nel foglio: tenendo premuto + il numero corre', async () => {
    const page = open({ ...DAY, times: 10 });
    try {
      page.more.dispatchEvent(Object.assign(new Event('pointerdown', { bubbles: true }), { button: 0 }));
      await new Promise(resolve => setTimeout(resolve, Aura.hold.WAIT + Aura.hold.EVERY * 3.5));
      page.more.dispatchEvent(new Event('pointerup', { bubbles: true }));
      assert(page.rule.times >= 12, 'dopo quasi un secondo: ' + page.rule.times);
    } finally {
      page.done();
    }
  });
})();
