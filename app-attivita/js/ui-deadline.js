/*
 * Aura Tasks — la scadenza, nella pagina (P-021, passo 21.1; specifica in docs/scadenze.md): la bandierina sulle card e la riga
 * «Scadenza» nel foglio di un'attività, con i giorni pronti e il calendario. I conti e le frasi stanno in js/deadline.js.
 */
(function (Aura) {
  'use strict';

  const { utils, deadline: DL, foldsUI: FoldsUI } = Aura;

  const monthName = new Intl.DateTimeFormat('it-IT', { month: 'long' });

  /** «Entro ven 15 gen alle 12:00» va a capo solo prima del giorno o dell'ora, mai in mezzo. */
  const solid = text => utils.capitalize(text).replace(/ (?=\d)/g, '\u00a0').replace(/(\d) (?=[a-z])/g, '$1\u00a0');

  /**
   * La bandierina di una card (.meta--due): «Entro venerdì», ambra negli ultimi due giorni, rossa se è passata. Senza, sparisce.
   * `withTime`: con l'ora, quando è della scadenza.
   */
  function fillCard(meta, task, today, withTime) {
    const chip = DL.chip(task, today, withTime);
    if (!chip) {
      meta.remove();
      return;
    }
    meta.querySelector('.meta__due').textContent = solid(chip.text);
    if (chip.tone) meta.classList.add('meta--' + chip.tone);
  }

  /**
   * La riga «Scadenza» del foglio. `els`: { fold (la riga), chips, picker, label, input, hint }. `onPick(day, before)` dopo una scelta
   * fatta a mano: il giorno nuovo e quello di prima, '' per nessuno. Restituisce:
   * - day(): il giorno scelto, o '';
   * - write(day): lo scrive, all'apertura del foglio o da una frase;
   * - hint(text): la riga sotto le scelte;
   * - fold: la riga che si apre (js/ui-folds.js).
   */
  function createField(els, { onPick }) {
    const fold = FoldsUI.createFold(els.fold);
    const chips = Array.from(els.chips.querySelectorAll('[data-due]'));
    let chosen = '';

    const daysNow = today => ({ none: '', ...Object.fromEntries(DL.presets(today).map(({ key, day }) => [key, day])) });

    function draw() {
      const today = utils.todayISO();
      const days = daysNow(today);
      chips.forEach(chip => {
        chip.setAttribute('aria-pressed', String(days[chip.dataset.due] === chosen));
        // Negli ultimi due giorni del mese è la fine del prossimo: il nome lo dice sempre
        if (chip.dataset.due === 'month') chip.textContent = 'Fine ' + monthName.format(utils.parseISODate(days.month));
      });
      if (els.input.value !== chosen) els.input.value = chosen;
      els.input.min = chosen && chosen < today ? chosen : today; // una già passata resta com'è, finché non si cambia
      els.picker.classList.toggle('is-custom', !Object.values(days).includes(chosen));
      els.label.textContent = chosen ? utils.formatShortDate(chosen, today) : 'Altro giorno';
      fold.show(DL.label(chosen, today), Boolean(chosen));
    }

    function write(day) {
      chosen = utils.isISODate(day) ? day : '';
      draw();
    }

    function pick(day) {
      const before = chosen;
      write(day);
      if (chosen !== before) onPick(chosen, before);
    }

    els.chips.addEventListener('click', event => {
      const chip = event.target.closest('[data-due]');
      if (chip) pick(daysNow(utils.todayISO())[chip.dataset.due]);
    });
    ['input', 'change'].forEach(type => els.input.addEventListener(type, () => pick(els.input.value)));

    return {
      day: () => chosen,
      write,
      hint: text => { if (els.hint.textContent !== text) els.hint.textContent = text; }, // è una regione «live»: solo se cambia
      fold
    };
  }

  Aura.deadlineUI = { solid, fillCard, createField };
})(window.Aura = window.Aura || {});
