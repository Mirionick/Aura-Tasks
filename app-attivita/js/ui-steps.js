/*
 * Aura Tasks — i passi nella pagina (P-009, passi 9.1, 9.2 e 9.4; specifica in docs/passi.md): il gruppo «Passi» del
 * foglio «Nuova attività» e «Modifica attività», con «Dividi in passi», «2/5» sulla card e il foglio «Passi». I testi
 * passano solo da textContent.
 */
(function (Aura) {
  'use strict';

  const { steps: ST, assistant: A } = Aura;

  const LIMIT_NOTE = 'Al massimo ' + ST.LIMITS.sheetMax + ' passi.';
  // «Dividi in passi» (passo 9.4): le note sotto il gruppo. Senza risposta: A.TEXTS.split, «Adesso non riesco…».
  const SPLIT = {
    thinking: 'Ci penso…',
    same: 'Hai già scritto i passi che avrei proposto.',
    full: 'Non ci stanno altri passi.'
  };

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
   * nota sotto), template (il modello di una riga), onChange (facoltativo: dopo ogni riga aggiunta o tolta) }.
   * Restituisce { load, read, count, filled, room, propose }:
   * - load(steps, { checks }): le righe dei passi; `checks` mostra le spunte (in «Modifica attività», per un'attività da
   *   fare). Senza spunte un passo resta com'era, fatto o da fare (la spunta nascosta tiene il suo stato);
   * - read(): le righe, nell'ordine: [{ id, title, done }] (una riga nuova non ha id; Aura.steps.fromSheet glielo dà);
   * - filled(): quante righe hanno un testo;
   * - room(): quanti passi proposti ci stanno: 10 meno le righe che restano, cioè quelle con un testo e quella vuota con
   *   il fuoco, dove qualcuno sta scrivendo;
   * - propose(titles): i passi di «Dividi in passi» (passo 9.4), dopo quelli scritti e al posto delle righe vuote (non
   *   quella con il fuoco), fino a 10 e senza quelli che ci sono già (Aura.steps.addable). Sono righe come le altre,
   *   segnate «Proposto»: si cambiano, si tolgono e si salvano con il foglio. Restituisce le righe aggiunte; senza
   *   nessuna le righe restano com'erano.
   *
   * Invio in un passo aggiunge quello dopo, senza salvare il foglio; Backspace in un passo vuoto lo toglie e torna al
   * precedente. Al decimo passo «Aggiungi un passo» si spegne, con la nota «Al massimo 10 passi.».
   */
  function createEditor(els) {
    let checks = false;

    const rows = () => Array.from(els.list.children);
    const inputOf = row => row.querySelector('.step-row__input');
    const full = () => rows().length >= ST.LIMITS.sheetMax;
    const blank = row => !ST.cleanTitle(inputOf(row).value);
    const kept = () => rows().filter(row => !blank(row) || row.contains(document.activeElement));

    /** Nomi per il lettore dello schermo («Passo 2», «Passo 3, proposto», «Togli il passo 2»), il pulsante e la nota. */
    function refresh() {
      rows().forEach((row, index) => {
        const n = index + 1;
        const proposed = row.classList.contains('step-row--proposed');
        inputOf(row).setAttribute('aria-label', 'Passo ' + n + (proposed ? ', proposto' : ''));
        row.querySelector('.step-row__remove').setAttribute('aria-label', 'Togli il passo ' + n);
        row.querySelector('.check__input').setAttribute('aria-label', 'Passo ' + n + ' fatto');
      });
      const atLimit = full();
      if (atLimit) els.add.setAttribute('aria-disabled', 'true');
      else els.add.removeAttribute('aria-disabled');
      els.note.textContent = atLimit ? LIMIT_NOTE : '';
      els.note.hidden = !atLimit;
      if (els.onChange) els.onChange();
    }

    function makeRow(step, { proposed = false } = {}) {
      const row = els.template.content.firstElementChild.cloneNode(true);
      if (step.id) row.dataset.id = step.id;
      inputOf(row).value = step.title || ''; // fino a 80 caratteri: maxlength del modello, come Aura.steps.LIMITS
      const check = row.querySelector('.check');
      check.hidden = !checks;
      row.querySelector('.check__input').checked = Boolean(step.done);
      if (proposed) {
        // «Proposto» sta sul bordo in alto del campo, così non toglie spazio al testo; il lettore di schermo lo sente nel
        // nome del campo («Passo 3, proposto»)
        row.classList.add('step-row--proposed');
        const input = inputOf(row);
        const field = document.createElement('span');
        field.className = 'step-row__field';
        input.before(field);
        const tag = document.createElement('span');
        tag.className = 'step-row__tag';
        tag.setAttribute('aria-hidden', 'true');
        tag.textContent = 'Proposto';
        field.append(input, tag);
      }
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

    function propose(titles) {
      const stay = kept();
      const fresh = ST.addable(stay.map(row => inputOf(row).value), titles);
      if (!fresh.length) return [];
      rows().filter(row => !stay.includes(row)).forEach(row => row.remove());
      const added = fresh.map(title => makeRow({ title, done: false }, { proposed: true }));
      els.list.append(...added);
      refresh();
      return added;
    }

    return {
      load,
      read,
      count: () => rows().length,
      filled: () => rows().filter(row => !blank(row)).length,
      room: () => ST.LIMITS.sheetMax - kept().length,
      propose
    };
  }

  /**
   * «Dividi in passi» (P-009, passo 9.4) nel gruppo «Passi», accanto a «Aggiungi un passo». `els`: { button, note (la
   * sua nota, sotto il gruppo), editor (quello di createEditor), canUse() (l'assistente acceso e il gruppo in vista),
   * fields() (titolo, durata ed energia scritti nel foglio), request(fields) (una promessa di { ok: true, steps } o di
   * { ok: false }), reveal(row) (facoltativo: porta in vista la prima riga proposta) }. Restituisce { sync, reset }:
   * - sync(): il pulsante c'è solo con canUse() e un titolo scritto; è spento mentre Aura pensa e con 10 passi scritti.
   *   Se mentre Aura pensa cambiano il titolo, la durata o l'energia, la risposta non conta più: era per quelli di prima;
   * - reset(): a ogni apertura del foglio. Una risposta chiesta prima non tocca più niente.
   * I passi arrivati diventano righe «Proposto» (editor.propose): si salvano solo con il foglio. Senza risposta la nota
   * dice «Adesso non riesco: scrivi tu i passi.» (Aura.assistant.TEXTS.split), e le righe restano com'erano. Il pulsante
   * non salva e non chiude niente: è un aiuto per scrivere i passi.
   */
  function createSplit(els) {
    let round = 0;       // cresce a ogni richiesta e a ogni reset(): la risposta di un giro passato si ignora
    let pending = false;
    let asked = '';      // titolo, durata ed energia della richiesta in corso
    const snapshot = fields => JSON.stringify([fields.title, fields.duration, fields.energy]);

    function say(text) {
      els.note.textContent = text || '';
      els.note.hidden = !text;
    }

    /** La risposta che Aura sta preparando non conta più. */
    function drop() {
      round += 1;
      pending = false;
      say(null);
    }

    function sync() {
      if (pending && snapshot(els.fields()) !== asked) drop(); // i passi sarebbero per l'attività com'era prima
      els.button.hidden = !(els.canUse() && els.fields().title.trim());
      const off = pending || els.editor.filled() >= ST.LIMITS.sheetMax;
      if (off) els.button.setAttribute('aria-disabled', 'true');
      else els.button.removeAttribute('aria-disabled');
      if (pending) els.button.setAttribute('aria-busy', 'true');
      else els.button.removeAttribute('aria-busy');
    }

    function reset() {
      drop();
      sync();
    }

    async function onClick() {
      // Le condizioni di sync(), lette adesso: l'assistente può essersi spento dopo l'ultimo sync()
      if (pending || els.editor.filled() >= ST.LIMITS.sheetMax || !els.canUse()) return;
      const fields = els.fields();
      if (!fields.title.trim()) return;
      const mine = ++round;
      asked = snapshot(fields);
      pending = true;
      say(SPLIT.thinking);
      sync();
      let result = null;
      try {
        result = await els.request(fields);
      } catch (err) {
        result = null; // come una risposta che non c'è
      }
      if (mine !== round) return; // il foglio si è riaperto intanto
      pending = false;
      if (result && result.ok) {
        const added = els.editor.propose(result.steps);
        if (added.length) {
          say(added.length === 1 ? 'Ecco un passo proposto: puoi cambiarlo o toglierlo. Si salva con il foglio.'
            : 'Ecco ' + added.length + ' passi proposti: puoi cambiarli o toglierli. Si salvano con il foglio.');
          if (els.reveal) els.reveal(added[0]);
        } else {
          say(els.editor.room() > 0 ? SPLIT.same : SPLIT.full);
        }
      } else {
        say(A.TEXTS.split);
      }
      sync();
    }

    els.button.addEventListener('click', onClick);
    return { sync, reset };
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

  Aura.stepsUI = { fillChip, progressText, createEditor, createSplit, createSheet, LIMIT_NOTE, SPLIT };
})(window.Aura = window.Aura || {});
