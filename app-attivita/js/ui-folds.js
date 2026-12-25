/*
 * Aura Tasks — le righe che si aprono nel foglio di un'attività (P-012, passo 12.3; specifica in docs/foglio-attivita.md):
 * «Avviso», «Si ripete» e «Passi». Chiusa, una riga dice il suo valore di adesso («Ogni lunedì»); un tocco apre lì sotto le
 * scelte, e un altro le richiude. Che cosa c'è dentro e quale valore dire lo sanno app.js e js/ui-steps.js.
 */
(function (Aura) {
  'use strict';

  /**
   * Una riga che si apre. `root` è un .fold di index.html: dentro ha la testa (.fold__button, con aria-expanded), il valore
   * (.fold__value) e le scelte (.fold__body). Restituisce:
   * - open(), close() e isOpen(). Si apre e si chiude solo con un tocco o da app.js, mai da sola: il foglio non si muove
   *   mentre lo si legge;
   * - show(text, chosen): il valore scritto sulla riga. `chosen`: scelto per questa attività, e non quello di partenza;
   *   allora prende il colore dell'accento, così si nota anche a riga chiusa;
   * - button, per portarci il fuoco.
   */
  function createFold(root) {
    const button = root.querySelector('.fold__button');
    const value = root.querySelector('.fold__value');
    const body = root.querySelector('.fold__body');
    const isOpen = () => button.getAttribute('aria-expanded') === 'true';

    function set(open) {
      button.setAttribute('aria-expanded', String(open));
      body.hidden = !open;
    }

    function show(text, chosen = false) {
      if (value.textContent !== text) value.textContent = text;
      value.classList.toggle('is-set', chosen);
    }

    button.addEventListener('click', () => {
      set(!isOpen());
      // Aperta in fondo al foglio, le scelte resterebbero sotto il bordo: scorre quanto basta per vederle
      if (isOpen()) root.scrollIntoView({ block: 'nearest', behavior: Aura.motion.reduced() ? 'auto' : 'smooth' });
    });

    set(false);
    return { open: () => set(true), close: () => set(false), isOpen, show, button };
  }

  Aura.foldsUI = { createFold };
})(window.Aura = window.Aura || {});
