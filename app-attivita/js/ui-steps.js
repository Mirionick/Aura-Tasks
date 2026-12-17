/*
 * Aura Tasks — i passi nella pagina (P-009, passi 9.1 e 9.2; specifica in docs/passi.md): il gruppo «Passi» del foglio
 * «Nuova attività» e «Modifica attività», «2/5» sulla card e il foglio «Passi». I testi passano solo da textContent.
 */
(function (Aura) {
  'use strict';

  const { steps: ST } = Aura;

  const LIMIT_NOTE = 'Al massimo ' + ST.LIMITS.sheetMax + ' passi.';

  /** «2 fatti su 5» («1 fatto su 5»), da { done, total } di Aura.steps.progress. */
  function progressText(progress) {
    return progress.done + (progress.done === 1 ? ' fatto' : ' fatti') + ' su ' + progress.total;
  }

  /**
   * «2/5» sulla card: `el` è la riga `.meta--steps` del modello della card, `progress` è { done, total }
   * (Aura.steps.progress). Con tutti i passi fatti il numero prende il colore della spunta. Il lettore di schermo legge
   * «Passi: 2 fatti su 5». Con `title` (un'attività da fare, passo 9.2) la riga diventa un pulsante che apre il foglio
   * «Passi» (data-action="steps": lo gestisce app.js, come «Modifica» e il cestino), letto «Passi, 2 fatti su 5:
   * <titolo>». Restituisce l'elemento che sta sulla card.
   */
  function fillChip(el, progress, title = null) {
    el.querySelector('.meta__steps').textContent = progress.done + '/' + progress.total;
    el.querySelector('.sr-only').textContent = 'Passi: ' + progressText(progress);
    el.classList.toggle('meta--steps-done', progress.done === progress.total);
    if (title === null) return el;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = el.className + ' steps-chip';
    button.dataset.action = 'steps';
    button.setAttribute('aria-haspopup', 'dialog');
    button.setAttribute('aria-label', 'Passi, ' + progressText(progress) + ': ' + title);
    button.append(...el.childNodes);
    el.replaceWith(button);
    return button;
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

  /**
   * Il foglio «Passi» (passo 9.2): il titolo dell'attività, «2 fatti su 5» e i passi con la spunta. `ctx` viene da app.js:
   * getTask(id); checkStep(id, stepId, done, host), che salva subito, senza avviso, e con l'ultimo passo fatto mostra
   * «Tutti i passi fatti» con «Completa»; openEdit(id), «Modifica attività» sul gruppo «Passi»; focusCard(id), il fuoco
   * della tastiera di nuovo sulla card; openSheet, closeSheet, setupSheet e setAutofocus. Restituisce:
   * - open(id, { from }): `from` è 'card' (con «Modifica passi», e chiudendo il fuoco torna sulla card) o 'focus' (senza
   *   «Modifica passi»: dal focus si spunta e basta). Solo per un'attività da fare con dei passi; restituisce se si è aperto;
   * - sync(): dopo ogni modifica dei dati, anche da un altro dispositivo. Completata, eliminata o senza passi, il foglio
   *   si chiude;
   * - close(): chiude il foglio; restituisce se era aperto.
   */
  function createSheet(ctx) {
    const byId = id => document.getElementById(id);
    const sheet = byId('steps-sheet');
    const heading = byId('steps-sheet-title');
    const count = byId('steps-sheet-count');
    const list = byId('steps-sheet-list');
    const footer = byId('steps-sheet-footer');
    const edit = byId('steps-sheet-edit');
    const template = byId('steps-check-template');
    let taskId = null;
    let from = null;

    /** Le righe restano le stesse da un disegno all'altro (una per id di passo), così il fuoco della tastiera non si perde. */
    function render(task) {
      heading.textContent = task.title;
      count.textContent = progressText(ST.progress(task));
      const rows = new Map(Array.from(list.children, row => [row.dataset.step, row]));
      ST.of(task).forEach((step, index) => {
        const row = rows.get(step.id) || template.content.firstElementChild.cloneNode(true);
        rows.delete(step.id);
        row.dataset.step = step.id;
        row.querySelector('.check__input').checked = step.done;
        row.querySelector('.steps-check__text').textContent = step.title;
        row.classList.toggle('is-done', step.done);
        if (list.children[index] !== row) list.insertBefore(row, list.children[index] || null);
      });
      rows.forEach(row => row.remove());
    }

    function open(id, options = {}) {
      const task = ctx.getTask(id);
      if (!task || task.done || !ST.progress(task)) return false;
      taskId = id;
      from = options.from === 'focus' ? 'focus' : 'card';
      list.replaceChildren();
      render(task);
      footer.hidden = from === 'focus';
      ctx.setAutofocus(sheet, heading);
      ctx.openSheet(sheet);
      return true;
    }

    function sync() {
      if (!taskId || !sheet.open) return;
      const task = ctx.getTask(taskId);
      if (task && !task.done && ST.progress(task)) render(task);
      else close();
    }

    function close() {
      if (!sheet.open) return false;
      ctx.closeSheet(sheet);
      return true;
    }

    ctx.setupSheet(sheet);
    list.addEventListener('change', event => {
      const row = event.target.closest('[data-step]');
      if (!row || !taskId) return;
      ctx.checkStep(taskId, row.dataset.step, event.target.checked, sheet);
      sync(); // anche se il salvataggio non è avvenuto (attività in animazione), le spunte tornano come sono nei dati
    });
    edit.addEventListener('click', () => {
      const id = taskId;
      from = null; // il fuoco va nel foglio di modifica, non sulla card
      close();
      ctx.openEdit(id);
    });
    sheet.addEventListener('close', () => {
      if (sheet.open) return; // riaperto prima che arrivasse l'evento: vale l'apertura nuova
      if (from === 'card') ctx.focusCard(taskId);
      taskId = null;
      from = null;
    });

    return { open, sync, close };
  }

  Aura.stepsUI = { fillChip, progressText, createEditor, createSheet, LIMIT_NOTE };
})(window.Aura = window.Aura || {});
