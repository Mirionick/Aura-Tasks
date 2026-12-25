/*
 * Aura Tasks — un pulsante tenuto premuto ripete il suo tocco (P-011, passo 11.2): i pulsanti − e + di «Si ripete», per
 * arrivare a «Ogni 45 giorni» senza 44 tocchi. Un tocco breve, la tastiera e il lettore di schermo passano dal clic di sempre.
 */
(function (Aura) {
  'use strict';

  const WAIT = 450; // ms prima che il numero cominci a correre: più di un tocco normale
  const EVERY = 90; // ms tra un passo e l'altro

  /** Nei pulsanti `selector` dentro `root` un clic chiama `run(button)`; tenendo premuto, `run` si ripete. */
  function repeatOnHold(root, selector, run) {
    let timer = 0;
    let held = false; // ha già corso: il clic che arriva alzando il dito non conta
    const stop = () => clearTimeout(timer);

    root.addEventListener('pointerdown', event => {
      const button = event.target.closest(selector);
      stop();
      held = false;
      if (!button || event.button !== 0) return;
      const again = () => {
        if (!button.getClientRects().length) return; // il foglio si è chiuso con il dito ancora giù
        held = true;
        run(button);
        timer = setTimeout(again, EVERY);
      };
      timer = setTimeout(again, WAIT);
    });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(type => root.addEventListener(type, stop));
    root.addEventListener('contextmenu', event => {
      if (held) event.preventDefault(); // il tocco lungo su Android e su Windows
    });
    root.addEventListener('click', event => {
      const button = event.target.closest(selector);
      // Con Invio, Spazio e il lettore di schermo `detail` è 0: non sono mai la fine di un tocco lungo
      if (button && !(held && event.detail)) run(button);
    });
  }

  Aura.hold = { WAIT, EVERY, repeatOnHold };
})(window.Aura = window.Aura || {});
