/*
 * Aura Tasks — i passi nella pagina (P-009, passo 9.1; specifica in docs/passi.md): il gruppo «Passi» del foglio
 * «Nuova attività» e «Modifica attività», e «2/5» sulla card. I testi passano solo da textContent.
 */
(function (Aura) {
  'use strict';

  const { steps: ST } = Aura;

  const LIMIT_NOTE = 'Al massimo ' + ST.LIMITS.sheetMax + ' passi.';

  /**
   * «2/5» sulla card: `el` è la riga `.meta--steps` del modello della card, `progress` è { done, total }
   * (Aura.steps.progress). Il lettore di schermo legge «Passi: 2 fatti su 5»; con tutti i passi fatti il numero prende il
   * colore della spunta.
   */
  function fillChip(el, progress) {
    el.querySelector('.meta__steps').textContent = progress.done + '/' + progress.total;
    el.querySelector('.sr-only').textContent = 'Passi: ' + progress.done + (progress.done === 1 ? ' fatto' : ' fatti') + ' su ' + progress.total;
    el.classList.toggle('meta--steps-done', progress.done === progress.total);
  }

  /**
   * Il gruppo «Passi» del foglio. `els`: { list (l'elenco delle righe), add (il pulsante «Aggiungi un passo»), note (la
   * nota sotto), template (il modello di una riga) }. Restituisce { load, read, count }:
   * - load(steps, { checks }): le righe dei passi; `checks` mostra le spunte (in «Modifica attività», per un'attività da
   *   fare). Senza spunte un passo resta com'era, fatto o da fare (la spunta nascosta tiene il suo stato);
   * - read(): le righe, nell'ordine: [{ id, title, done }] (una riga nuova non ha id; Aura.steps.fromSheet glielo dà).
   *
   * Invio in un passo aggiunge quello dopo, senza salvare il foglio; Backspace in un passo vuoto lo toglie e torna al
   * precedente. Al decimo passo «Aggiungi un passo» si spegne, con la nota «Al massimo 10 passi.».
   */
  function createEditor(els) {
    let checks = false;

    const rows = () => Array.from(els.list.children);
    const inputOf = row => row.querySelector('.step-row__input');
    const full = () => rows().length >= ST.LIMITS.sheetMax;

    /** Nomi per il lettore dello schermo («Passo 2», «Togli il passo 2»), il pulsante e la nota. */
    function refresh() {
      rows().forEach((row, index) => {
        const n = index + 1;
        inputOf(row).setAttribute('aria-label', 'Passo ' + n);
        row.querySelector('.step-row__remove').setAttribute('aria-label', 'Togli il passo ' + n);
        row.querySelector('.check__input').setAttribute('aria-label', 'Passo ' + n + ' fatto');
      });
      const atLimit = full();
      if (atLimit) els.add.setAttribute('aria-disabled', 'true');
      else els.add.removeAttribute('aria-disabled');
      els.note.textContent = atLimit ? LIMIT_NOTE : '';
      els.note.hidden = !atLimit;
    }

    function makeRow(step) {
      const row = els.template.content.firstElementChild.cloneNode(true);
      if (step.id) row.dataset.id = step.id;
      inputOf(row).value = step.title || ''; // fino a 80 caratteri: maxlength del modello, come Aura.steps.LIMITS
      const check = row.querySelector('.check');
      check.hidden = !checks;
      row.querySelector('.check__input').checked = Boolean(step.done);
      return row;
    }

    /** Aggiunge una riga vuota dopo `after` (in fondo se manca) e ci porta il fuoco. false al decimo passo. */
    function addRow(after) {
      if (full()) {
        refresh();
        return false;
      }
      const row = makeRow({ title: '', done: false });
      if (after && after.parentNode === els.list) after.after(row);
      else els.list.appendChild(row);
      refresh();
      inputOf(row).focus();
      return true;
    }

    /**
     * Toglie una riga. Il fuoco va su `focusTo` ('previous': il passo prima, con il cursore in fondo; 'next': quello dopo),
     * e se non c'è sull'altro, o su «Aggiungi un passo».
     */
    function removeRow(row, focusTo) {
      const previous = row.previousElementSibling;
      const next = row.nextElementSibling;
      row.remove();
      refresh();
      const order = focusTo === 'previous' ? [previous, next] : [next, previous];
      const target = order.find(Boolean);
      if (!target) {
        els.add.focus();
        return;
      }
      const input = inputOf(target);
      input.focus();
      if (focusTo === 'previous' && target === previous) {
        const end = input.value.length;
        try {
          input.setSelectionRange(end, end);
        } catch (err) {
          // Alcuni tipi di campo non hanno la selezione: il fuoco basta.
        }
      }
    }

    els.add.addEventListener('click', () => addRow(null)); // al decimo passo addRow() non aggiunge

    els.list.addEventListener('click', event => {
      const button = event.target.closest('.step-row__remove');
      if (button && els.list.contains(button)) removeRow(button.closest('.step-row'), 'next');
    });

    els.list.addEventListener('keydown', event => {
      const input = event.target.closest('.step-row__input');
      if (!input || event.isComposing || event.keyCode === 229) return;
      const row = input.closest('.step-row');
      if (event.key === 'Enter') {
        event.preventDefault(); // Invio non salva il foglio
        if (input.value.trim()) addRow(row);
        return;
      }
      if (event.key === 'Backspace' && input.value === '') {
        event.preventDefault(); // non cancella un carattere del passo prima
        removeRow(row, 'previous');
      }
    });

    function load(steps, options = {}) {
      checks = options.checks === true;
      els.list.replaceChildren(...ST.sanitize(steps).map(makeRow));
      refresh();
    }

    function read() {
      return rows().map(row => {
        const step = { title: inputOf(row).value, done: row.querySelector('.check__input').checked };
        if (row.dataset.id) step.id = row.dataset.id;
        return step;
      });
    }

    return { load, read, count: () => rows().length };
  }

  Aura.stepsUI = { fillChip, createEditor, LIMIT_NOTE };
})(window.Aura = window.Aura || {});
