/*
 * Test delle righe che si aprono nel foglio di un'attività (js/ui-folds.js, P-012 passo 12.3; specifica in
 * docs/foglio-attivita.md): «Avviso», «Si ripete» e «Passi». Con elementi finti che hanno le stesse classi di quelli veri.
 */
(function () {
  'use strict';

  const { test, assert, assertEqual } = window.AuraTest;
  const { foldsUI: UI } = window.Aura;

  /** Una riga come in index.html, dentro un foglio che scorre: 200 px di altezza, con 180 px di altre cose prima. */
  function makeRow() {
    const sheet = document.createElement('form');
    sheet.setAttribute('style', 'position:fixed;left:0;top:0;width:300px;height:200px;overflow:auto');
    const above = sheet.appendChild(document.createElement('div'));
    above.setAttribute('style', 'height:180px');
    const root = sheet.appendChild(document.createElement('div'));
    root.className = 'fold';
    const button = root.appendChild(document.createElement('button'));
    button.className = 'fold__button';
    button.type = 'button';
    button.setAttribute('aria-expanded', 'true'); // qualunque cosa ci sia nella pagina, la riga nasce chiusa
    button.setAttribute('style', 'display:block;height:50px');
    const value = button.appendChild(document.createElement('span'));
    value.className = 'fold__value';
    const body = root.appendChild(document.createElement('div'));
    body.className = 'fold__body';
    body.appendChild(document.createElement('div')).setAttribute('style', 'height:100px');
    document.body.appendChild(sheet);
    return { sheet, root, button, value, body, fold: UI.createFold(root), done: () => sheet.remove() };
  }

  test('righe del foglio: nasce chiusa, un tocco la apre e un altro la richiude', () => {
    const { button, body, fold, done } = makeRow();
    try {
      const seen = () => [fold.isOpen(), button.getAttribute('aria-expanded'), body.hidden];
      assertEqual(seen(), [false, 'false', true]);
      button.click();
      assertEqual(seen(), [true, 'true', false]);
      button.click();
      assertEqual(seen(), [false, 'false', true]);
      fold.open();
      assertEqual(seen(), [true, 'true', false], 'da app.js: «Modifica passi»');
      fold.open();
      assertEqual(seen(), [true, 'true', false], 'già aperta: resta aperta');
      fold.close();
      assertEqual(seen(), [false, 'false', true], 'a ogni apertura del foglio');
      assert(fold.button === button, 'per portarci il fuoco');
    } finally {
      done();
    }
  });

  test('righe del foglio: il valore si legge anche da chiusa, e scelto prende il colore dell\'accento', () => {
    const { value, fold, done } = makeRow();
    try {
      fold.show('Mai');
      assertEqual([value.textContent, value.classList.contains('is-set')], ['Mai', false]);
      fold.show('Ogni lunedì', true);
      assertEqual([value.textContent, value.classList.contains('is-set')], ['Ogni lunedì', true]);
      const text = value.firstChild;
      fold.show('Ogni lunedì', true);
      assert(value.firstChild === text, 'uguale: non si riscrive');
      fold.show('<b>Mai</b>', false);
      assertEqual([value.textContent, value.childElementCount, value.classList.contains('is-set')], ['<b>Mai</b>', 0, false], 'solo testo');
      assert(!fold.isOpen(), 'cambiare il valore non apre la riga');
    } finally {
      done();
    }
  });

  test('righe del foglio: aperta in fondo, il foglio scorre quanto basta per vedere le scelte', () => {
    const { sheet, button, body, fold, done } = makeRow();
    const real = Aura.motion.reduced;
    Aura.motion.reduced = () => true; // senza lo scorrimento morbido, che nel tempo finto della CI non arriva
    try {
      const inView = () => body.getBoundingClientRect().bottom <= sheet.getBoundingClientRect().bottom + 1;
      button.click();
      assert(inView(), 'le scelte si vedono intere');
      const top = sheet.scrollTop;
      assert(top > 0, 'il foglio è sceso');
      button.click();
      sheet.scrollTop = 0;
      fold.open();
      assertEqual(sheet.scrollTop, 0, 'aperta da app.js: il foglio resta dov\'è');
    } finally {
      Aura.motion.reduced = real;
      done();
    }
  });
})();
