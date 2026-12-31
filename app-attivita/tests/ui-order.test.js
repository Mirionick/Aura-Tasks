/*
 * Test dell'ordine che si vuole, nella pagina (js/ui-order.js; P-020, passo 20.3; docs/ordine.md): il posto che si apre mentre si
 * trascina una card, e la tastiera. Con una scheda finta: «In ritardo», che va per giorno, «Oggi» e «Senza data», dove l'ordine si
 * sceglie. Le card sono alte 40 px, a 10 px l'una dall'altra. Il gesto (js/ui-drag.js) si prova in ui-agenda.test.js.
 */
(function () {
  'use strict';

  const { test, assert, assertEqual } = window.AuraTest;
  const { orderUI: UI, tasks: T, utils } = window.Aura;

  const TODAY = utils.todayISO();
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
  const task = (id, date, more = {}) => ({
    id, title: 'Attività ' + id, duration: 30, energy: 'medium', date, time: null, done: false, createdAt: 1000 * (id.charCodeAt(1) - 48),
    completedAt: null, pointsAwarded: null, repeat: null, seriesId: null, ...more
  });
  /** Una in ritardo; oggi una con l'ora, tre senza e una che si ripete; due senza giorno. */
  const some = () => [
    task('r1', utils.addDays(TODAY, -1)), task('o1', TODAY, { time: '15:00' }), task('o2', TODAY), task('o3', TODAY), task('o4', TODAY),
    task('o5', TODAY, { repeat: { every: 'day' }, seriesId: 'o5' }), task('s1', null), task('s2', null)
  ];

  const make = (tag, parent, className) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (parent) parent.append(node);
    return node;
  };

  /** La scheda finta. `page.commits` conta i salvataggi, che la ridisegnano da capo come fa commit() di app.js. */
  function start(tasks = some()) {
    const box = make('div', document.body);
    box.style.cssText = 'position:fixed;top:0;left:0;width:300px;background:#fff;z-index:9999;font:12px sans-serif;';
    const root = make('section', box, 'tab');
    make('p', box).id = 'order-live';
    const page = { tasks, commits: 0, allowed: true, root, box, hidden: [] };
    page.draw = () => root.replaceChildren(...T.groupTasks(page.tasks, TODAY).sections.map(section => {
      const part = make('section', null, 'section--' + section.key);
      make('h3', part).style.cssText = 'margin:0;height:30px;';
      const list = make('ul', part);
      list.style.cssText = 'display:flex;flex-direction:column;gap:10px;margin:0;padding:0;list-style:none;';
      if (section.key === 'today') list.dataset.order = TODAY;
      if (section.key === 'someday') list.dataset.order = '';
      section.tasks.filter(item => !page.hidden.includes(item.id)).forEach(item => {
        const card = make('li', list, 'task');
        card.dataset.id = item.id;
        card.style.cssText = 'height:40px;margin:0;';
        make('input', card).type = 'checkbox';
        make('button', card).type = 'button';
      });
      return part;
    }));
    page.draw();
    UI.init({
      root,
      getState: () => ({ tasks: page.tasks }),
      commit: next => { page.tasks = next; page.commits += 1; page.draw(); if (page.slide) page.slide(); },
      canOrder: () => page.allowed,
      homeOf: () => root
    });
    page.card = id => root.querySelector('.task[data-id="' + id + '"]');
    page.ids = key => Array.from(root.querySelectorAll('.section--' + key + ' .task'), card => card.dataset.id).join(' ');
    /** Alt e una freccia sulla card `id`, con il fuoco sul pulsante (o su `what`); poi la frase del lettore di schermo. */
    page.press = async (id, key, { what = 'button', ...keys } = {}) => {
      page.card(id).querySelector(what).focus();
      const event = new KeyboardEvent('keydown', { key, altKey: true, bubbles: true, cancelable: true, ...keys });
      document.activeElement.dispatchEvent(event);
      await wait(90);
      return [document.getElementById('order-live').textContent, event.defaultPrevented];
    };
    /** Come fa js/ui-drag.js: il posto che si apre per la card `id`. */
    page.open = id => UI.open({ root, node: page.card(id), block: page.card(id), id, getTasks: () => page.tasks });
    page.middle = id => { const rect = page.card(id).getBoundingClientRect(); return rect.top + rect.height / 2 + window.scrollY; };
    page.shift = id => page.card(id).style.transform;
    return page;
  }

  function orderTest(name, body, tasks) {
    test('L\'ordine che si vuole: ' + name, async () => {
      const page = start(tasks);
      try {
        await body(page);
      } finally {
        page.box.remove();
        document.querySelectorAll('.drag-hole').forEach(hole => hole.remove());
      }
    });
  }

  /* ---------- La tastiera ---------- */

  orderTest('Alt con ↑ e ↓ sposta la card di un posto, il fuoco resta su di lei e si sente dov\'è', async page => {
    assertEqual([page.ids('today'), page.ids('someday')], ['o1 o2 o3 o4 o5', 's1 s2']);
    assertEqual(await page.press('o4', 'ArrowUp'), ['3ª di 5', true]);
    assertEqual([page.ids('today'), page.commits, document.activeElement.closest('.task').dataset.id, document.activeElement.tagName], ['o1 o2 o4 o3 o5', 1, 'o4', 'BUTTON']);
    assertEqual([(await page.press('o4', 'ArrowDown'))[0], (await page.press('o4', 'ArrowDown'))[0], page.ids('today')], ['4ª di 5', '5ª di 5', 'o1 o2 o3 o5 o4']);
    assertEqual([(await page.press('s2', 'ArrowUp', { what: 'input' }))[0], page.ids('someday'), document.activeElement.type], ['1ª di 2', 's2 s1', 'checkbox'], 'dalla spunta il fuoco resta sulla spunta');
  });

  orderTest('dove non si può, si sente perché e non cambia niente', async page => {
    const said = async (id, key) => (await page.press(id, key))[0];
    assertEqual([await said('o2', 'ArrowUp'), await said('o5', 'ArrowDown'), await said('s1', 'ArrowUp')], ['Sopra ci sono quelle con un\'ora', 'È già l\'ultima', 'È già la prima']);
    assertEqual([await said('o1', 'ArrowDown'), await said('r1', 'ArrowDown')], ['Ha un\'ora: resta alle 15:00', 'Qui l\'ordine lo dà il giorno']);
    assertEqual([page.commits, page.ids('today')], [0, 'o1 o2 o3 o4 o5']);
    // Lo stesso testo di seguito si sente di nuovo: intanto il posto si svuota
    page.card('o5').querySelector('button').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', altKey: true, bubbles: true }));
    assertEqual(document.getElementById('order-live').textContent, '');
  });

  orderTest('le frecce da sole, con altri tasti o mentre se ne scelgono più d\'una restano del browser', async page => {
    assertEqual([(await page.press('o4', 'ArrowUp', { altKey: false }))[1], (await page.press('o4', 'ArrowUp', { shiftKey: true }))[1], (await page.press('o4', 'ArrowUp', { ctrlKey: true }))[1], (await page.press('o4', 'Home'))[1]],
      [false, false, false, false]);
    page.allowed = false;
    assertEqual([(await page.press('o4', 'ArrowUp'))[1], page.commits], [false, 0]);
  });

  orderTest('con una lista sola si sposta tra quelle che si vedono, e le nascoste restano al loro posto', async page => {
    page.hidden = ['o3'];
    page.draw();
    assertEqual([(await page.press('o4', 'ArrowUp'))[0], page.ids('today')], ['2ª di 4', 'o1 o4 o2 o5']);
    page.hidden = [];
    page.draw();
    assertEqual(page.ids('today'), 'o1 o4 o2 o3 o5');
  });

  orderTest('mentre scivola la pagina la segue dove sta arrivando, e il movimento va avanti', async page => {
    page.box.style.height = '120px';
    page.box.style.overflow = 'auto';
    let slide = null;
    page.slide = () => { slide = page.card('o4').animate([{ transform: 'translateY(50px)' }, { transform: 'none' }], 5000); }; // da dov'era, 50 px più giù
    page.card('o4').querySelector('button').focus();
    for (const step of [1, 2]) {
      await page.press('o4', 'ArrowUp');
      const [top, seen] = [page.card('o4').offsetTop, page.box.scrollTop];
      assert(top >= seen && top + 40 <= seen + 120, step + ': ' + [top, seen]);
      assert(slide.playState === 'running' && slide.currentTime < 4000, 'scivola ancora: ' + [slide.playState, slide.currentTime]);
    }
    assertEqual(page.ids('today'), 'o1 o4 o2 o3 o5');
  });

  /* ---------- Il posto che si apre ---------- */

  orderTest('le altre card scivolano per farle posto, e il riquadro dice dove starebbe', async page => {
    const room = page.open('o4');
    const hole = document.querySelector('.drag-hole');
    assertEqual([room.at(page.middle('o4')), hole.getAttribute('aria-hidden')], [null, 'true'], 'dov\'è non si apre niente');
    const second = page.middle('o2');
    const spot = room.at(second);
    const wanted = page.card('o2').getBoundingClientRect();
    assertEqual([room.show(spot), room.show(spot)], [true, false], 'solo quando cambia');
    assertEqual(['o1', 'o2', 'o3', 'o4', 'o5', 's1'].map(page.shift), ['', 'translateY(50px)', 'translateY(50px)', '', '', '']);
    assertEqual([room.box(spot).top, room.box(spot).left, hole.style.height, hole.style.width, hole.classList.contains('is-ready')], [wanted.top, wanted.left, '40px', '300px', true]);
    assert(page.card('o4').classList.contains('is-away'), 'il suo posto di prima si libera');
    assertEqual(room.between(spot), { date: TODAY, after: null, before: 'o2' }, 'tra quelle con un\'ora e le altre');
    assertEqual([room.show(null), page.shift('o2'), page.card('o4').classList.contains('is-away'), hole.classList.contains('is-ready')], [true, '', false, false], 'e torna tutto com\'era');
    room.show(spot);
    room.close();
    assert(!document.querySelector('.drag-hole, .is-away, .makes-room') && !page.shift('o2'), 'alla fine non resta niente');
  });

  orderTest('in un altro giorno: «Senza data» le fa posto, e chi si ripete lì non ne trova', async page => {
    const room = page.open('o3');
    const spot = room.at(page.middle('s1'));
    room.show(spot);
    assertEqual([room.between(spot), page.shift('s1'), page.shift('s2')], [{ date: null, after: 's1', before: 's2' }, '', 'translateY(50px)'], 'le card sotto erano salite nel vuoto che lascia');
    assertEqual([room.has(page.root), room.has(page.root.querySelector('.section--someday')), room.has(page.root.querySelector('.section--overdue'))], [true, true, false]);
    assertEqual([room.dayAt(page.middle('s2')).date, room.dayAt(page.middle('o2')).date, room.dayAt(page.middle('r1')), room.dayAt(page.middle('s2'), 500)], [null, TODAY, null, null]);
    room.close();
    const repeating = page.open('o5');
    assertEqual([repeating.at(page.middle('s1')), repeating.has(page.root.querySelector('.section--someday'))], [null, false]);
    repeating.close();
  });

  orderTest('una con un\'ora resta al suo posto; da «In ritardo» si va in «Oggi», e lì l\'ordine non si sceglie', async page => {
    const timed = page.open('o1');
    assertEqual([timed.at(page.middle('o3')), timed.between(timed.at(page.middle('s2')))], [null, { date: null, after: 's2', before: null }], 'ma tra quelle senza giorno sì: l\'ora va via');
    timed.close();
    const late = page.open('r1');
    assertEqual([late.at(page.middle('r1')), late.between(late.at(page.middle('o2')))], [null, { date: TODAY, after: 'o2', before: 'o3' }]);
    late.close();
    const back = page.open('o4');
    assertEqual(back.between(back.at(page.middle('r1'))), { date: TODAY, after: null, before: 'o2' }, 'e una di oggi, sopra «In ritardo», va in cima alle sue');
    back.close();
  });

  orderTest('dopo un ridisegno le misure sono quelle nuove', async page => {
    const room = page.open('o4');
    room.show(room.at(page.middle('o2')));
    page.tasks = page.tasks.filter(item => item.id !== 'o3');
    page.draw();
    room.again(page.card('o4'), page.card('o4'));
    assertEqual([page.shift('o2'), room.at(page.middle('o4'))], ['', null]);
    const spot = room.at(page.middle('o2'));
    room.show(spot);
    assertEqual([page.shift('o2'), page.shift('o5'), room.between(spot)], ['translateY(50px)', '', { date: TODAY, after: null, before: 'o2' }]);
    room.close();
  });
})();
