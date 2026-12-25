/*
 * Test di js/hold.js (P-011, passo 11.2): un pulsante tenuto premuto ripete il suo tocco. Gli eventi sono quelli che manda il
 * browser: `pointerdown`, `pointerup` e poi `click` con `detail` 1; con la tastiera solo `click`, con `detail` 0.
 */
(function () {
  'use strict';

  const { test, assert, assertEqual } = window.AuraTest;
  const { hold } = window.Aura;

  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
  const RUNNING = hold.WAIT + hold.EVERY * 4; // dopo questo tempo il numero corre da un po'

  /** Due pulsanti e una scritta nella pagina; `ran` raccoglie i pulsanti che hanno fatto il loro passo. */
  function fixture() {
    const root = document.createElement('div');
    const [less, text, more] = ['button', 'span', 'button'].map(tag => root.appendChild(document.createElement(tag)));
    less.dataset.go = 'less';
    more.dataset.go = 'more';
    [less, text, more].forEach(element => { element.textContent = element.dataset.go || '2'; });
    document.body.appendChild(root);
    const ran = [];
    hold.repeatOnHold(root, '[data-go]', button => ran.push(button.dataset.go));
    const send = (element, type, init) => element.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, button: 0, ...init }));
    const click = (element, detail) => element.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail }));
    return { root, less, text, more, ran, send, click };
  }

  test('hold: un tocco breve vale un passo, e così Invio, Spazio e il lettore di schermo', () => {
    const { root, less, text, more, ran, send, click } = fixture();
    try {
      send(more, 'pointerdown');
      assertEqual(ran, [], 'premendo non succede ancora niente');
      send(more, 'pointerup');
      click(more, 1);
      assertEqual(ran, ['more']);
      click(less, 0);
      assertEqual(ran, ['more', 'less'], 'dalla tastiera');
      send(text, 'pointerdown');
      send(text, 'pointerup');
      click(text, 1);
      assertEqual(ran, ['more', 'less'], 'il numero nel mezzo non è un pulsante');
    } finally {
      root.remove();
    }
  });

  test('hold: tenendo premuto i passi si ripetono, e alzando il dito si fermano senza contarne uno in più', async () => {
    const { root, less, more, ran, send, click } = fixture();
    try {
      send(more, 'pointerdown');
      await wait(RUNNING);
      const steps = ran.length;
      assert(steps > 1 && ran.every(name => name === 'more'), 'il numero corre: ' + steps + ' passi');
      send(more, 'pointerup');
      click(more, 1);
      await wait(hold.EVERY * 3);
      assertEqual(ran.length, steps, 'il clic di quando si alza il dito non conta');
      click(more, 0);
      assertEqual(ran.length, steps + 1, 'la tastiera conta sempre, anche dopo un tocco lungo');
      send(less, 'pointerdown');
      send(less, 'pointerup');
      click(less, 1);
      assertEqual(ran.length, steps + 2, 'e il tocco breve dopo vale un passo');
    } finally {
      root.remove();
    }
  });

  test('hold: scorrendo il foglio, uscendo dai pulsanti o con il tasto destro il numero non corre', async () => {
    const { root, text, more, ran, send } = fixture();
    try {
      send(more, 'pointerdown');
      send(more, 'pointercancel'); // il dito fa scorrere il foglio
      await wait(RUNNING);
      assertEqual(ran, [], 'scorrendo');
      send(more, 'pointerdown');
      root.dispatchEvent(new PointerEvent('pointerleave'));
      send(more, 'pointerdown', { button: 2 });
      send(text, 'pointerdown');
      await wait(RUNNING);
      assertEqual(ran, [], 'uscendo, con il tasto destro o sul numero');
    } finally {
      root.remove();
    }
  });

  test('hold: se il pulsante sparisce con il dito ancora giù (il foglio si chiude) il numero si ferma', async () => {
    const { root, more, ran, send } = fixture();
    try {
      send(more, 'pointerdown');
      root.style.display = 'none';
      await wait(RUNNING);
      assertEqual(ran, []);
    } finally {
      root.remove();
    }
  });
})();
