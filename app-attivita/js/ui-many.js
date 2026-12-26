/*
 * Aura Tasks — più attività insieme, nella pagina (P-014, passo 14.4; specifica in docs/piu-attivita.md): il foglio «Più
 * attività», sopra «Nuova attività». Si scrive o si incolla un'attività per riga; sotto il campo, o accanto sul computer, si
 * vede come Aura le ha capite, e il pulsante dice quante sono. Che cosa dice ogni riga lo decide js/many.js; le attività le
 * salva app.js. I testi passano solo da textContent.
 */
(function (Aura) {
  'use strict';

  const { utils, lists: LS, tasks: T, many: MN, motion: M } = Aura;

  const byId = id => document.getElementById(id);
  const finePointer = window.matchMedia('(pointer: fine)');

  const TEXT_MAX = 20000; // come maxlength del campo: vale anche per quello che ci mette il codice
  const MEMORY_MAX = 2000; // frasi lette da tenere: scrivendo ne nasce una a ogni lettera
  const ROOM = 220; // px: lo spazio per il campo e il suo aiuto, perché il pulsante salga sopra la tastiera del telefono
  const TEXTS = {
    open: 'Più di una',
    resume: 'Riprendi l\'elenco',
    rest: 'Scrivile come le diresti, o incolla un elenco.',
    empty: 'Scrivi almeno un\'attività.',
    removed: 'Riga tolta'
  };

  /**
   * `ctx` viene da app.js: getTasks() e getLists(), le attività e le liste, con in più quella pronta («Casa») scelta in «Nuova
   * attività» che ancora non c'è; add(tasks, text), che le salva e chiude «Nuova attività»; alertNote(), che cosa dire se una
   * riga chiede un avviso e i promemoria sono spenti ('' se arrivano); onChange(), quando cambia quello che dà read();
   * showToast, openSheet, closeSheet, setupSheet e setAutofocus. Restituisce:
   * - open({ day, list, seed, pasted, onBack }): apre il foglio. `day` e `list` (l'id) sono quelli scelti in «Nuova attività», per
   *   le righe che non li dicono, e `seed` è quello che c'è già scritto lì: valgono se non c'è già un elenco a metà. `pasted` è un
   *   elenco incollato, che va in fondo; onBack() quando lo si chiude senza averlo toccato né aggiunto;
   * - reset(): a ogni apertura di «Nuova attività». Un elenco scritto resta, e il pulsante dice «Riprendi l'elenco»;
   * - keep(text): dopo «Annulla», l'elenco appena aggiunto torna lì;
   * - refresh(): dopo ogni modifica dei dati; a foglio aperto rilegge le righe;
   * - read() e load(elenco): l'elenco a metà, { text, day, list, open }, null se non c'è: Aura lo tiene anche se il telefono la
   *   chiude (P-015, passo 15.1; js/draft.js).
   */
  function init(ctx) {
    const els = {
      openText: byId('many-open-text'),
      sheet: byId('many-sheet'),
      form: byId('many-form'),
      heading: byId('many-title'),
      body: byId('many-body'),
      text: byId('many-text'),
      error: byId('many-error'),
      hint: byId('many-hint'),
      legend: byId('many-legend'),
      days: byId('many-days'),
      day: byId('many-day'),
      dayLabel: byId('many-day-label'),
      date: byId('many-date'),
      lists: byId('many-lists'),
      read: byId('many-read'),
      found: byId('many-found'),
      list: byId('many-list'),
      last: byId('many-last'),
      ticked: byId('many-ticked'),
      alerts: byId('many-alerts'),
      tips: byId('many-tips'),
      listTip: byId('many-tip-list'),
      submitText: byId('many-submit-text'),
      rowTemplate: byId('many-row-template')
    };
    const header = els.form.firstElementChild;
    const footer = els.form.lastElementChild;

    let day = '';           // il giorno per le righe che non lo dicono; '' = «Senza data»
    let list = null;        // la loro lista (l'id); null = «Nessuna lista»
    let typed = false;      // il testo l'ha cambiato chi scrive: chiudendo resta, per riprenderlo
    let fromPaste = false;  // il foglio si è aperto con un elenco incollato
    let onBack = null;
    let done = false;       // aggiunte: il foglio si sta chiudendo, e il testo si svuota quando è chiuso
    let result = null;      // l'elenco letto, da Aura.many.read()
    let memory = new Map(); // le frasi già lette con le liste di adesso
    let memoryLists = '';
    let shownLists = '';    // le liste disegnate: si ridisegnano solo quando cambiano
    let rows = [];          // le righe disegnate, nell'ordine: { node, key, row }
    let column = 'main';    // con le frecce: sulla riga, o sulla sua ×
    let flips = 0;

    const words = () => ({ today: utils.todayISO(), lists: ctx.getLists() });

    /* ---------- Come sono state capite ---------- */

    /** Quello che si vede di una riga: se è uguale a prima, la riga resta com'è. */
    function lookOf(row) {
      const missing = row.kind === 'lost' ? MN.hint(result, row.lines[0], words()) : '';
      if (row.kind !== 'task') return { kind: row.kind, title: utils.capitalize(row.text), how: '', list: null, missing };
      const { when, more, list: own, missing: wants } = MN.details(row, words());
      return { kind: 'task', title: row.value.title, how: [when].concat(more).join('\u00a0· '), list: own && { name: own.name, color: LS.colorOf(own) }, missing: wants };
    }

    function fill(node, look) {
      const [main, remove] = node.children;
      node.classList.toggle('many-row--title', look.kind === 'title');
      node.classList.toggle('many-row--lost', look.kind === 'lost');
      main.querySelector('.many-row__title').textContent = look.title;
      main.querySelector('.many-row__meta').hidden = look.kind === 'title';
      main.querySelector('.many-row__how').textContent = look.how;
      main.querySelector('.many-row__missing').textContent = look.missing;
      const mark = main.querySelector('.many-row__list');
      mark.hidden = !look.list;
      mark.querySelector('.many-row__name').textContent = look.list ? look.list.name : '';
      if (look.list) mark.dataset.color = look.list.color;
      remove.hidden = look.kind === 'title';
      remove.setAttribute('aria-label', 'Togli «' + look.title + '»');
    }

    /**
     * Si ridisegnano solo le righe cambiate, che stanno insieme: quelle uguali in cima e in fondo restano dove sono. Scrivendo
     * ne cambia una, e il fuoco e il tocco sulle altre non si perdono.
     */
    function drawRows() {
      const next = result.rows.map(row => {
        const look = lookOf(row);
        return { row, look, key: JSON.stringify(look) };
      });
      const shorter = Math.min(rows.length, next.length);
      let top = 0;
      while (top < shorter && rows[top].key === next[top].key) top++;
      let bottom = 0;
      while (bottom < shorter - top && rows[rows.length - 1 - bottom].key === next[next.length - 1 - bottom].key) bottom++;
      const spare = rows.slice(top, rows.length - bottom);
      const after = bottom ? rows[rows.length - bottom].node : null;
      const changed = next.slice(top, next.length - bottom).map(({ look }) => {
        const reused = spare.shift();
        const node = reused ? reused.node : els.rowTemplate.content.firstElementChild.cloneNode(true);
        fill(node, look);
        if (reused) return node;
        node.dataset.flip = 'many:' + flips++;
        els.list.insertBefore(node, after);
        return node;
      });
      spare.forEach(({ node }) => node.remove());
      const nodes = rows.slice(0, top).map(item => item.node).concat(changed, rows.slice(rows.length - bottom).map(item => item.node));
      rows = next.map(({ row, key }, i) => ({ node: nodes[i], key, row }));
      if (!els.list.querySelector('[tabindex="0"]:not([hidden])') && rows.length) setStop(rows[0].node.firstElementChild);
    }

    function setText(node, text) {
      if (node.textContent !== text) node.textContent = text;
    }

    function drawNotes() {
      const alerts = result.rows.some(({ kind, value }) => kind === 'task' && value.lead !== T.NO_ALERT && (value.alerts > 1 || Number.isInteger(value.lead)));
      [[els.last, MN.lastText(result.last)], [els.ticked, MN.tickedText(result.ticked)], [els.alerts, alerts ? ctx.alertNote() : '']].forEach(([node, text]) => {
        node.hidden = !text;
        setText(node, text);
      });
    }

    /** Sotto il campo: che cosa ha capito della riga in cui si scrive; se è vuota, quante sono fin qui. */
    function drawHint() {
      if (!result) return;
      const { value, selectionStart } = els.text;
      setText(els.hint, value.trim() ? MN.hint(result, MN.lineAt(value, selectionStart), words()) || MN.countText(result.count) : TEXTS.rest);
    }

    function setError(message) {
      els.error.textContent = message;
      els.error.hidden = !message;
      if (message) els.text.setAttribute('aria-invalid', 'true');
      else els.text.removeAttribute('aria-invalid');
    }

    /** Rilegge il testo e disegna quello che è cambiato. */
    function draw() {
      const lists = ctx.getLists();
      const names = JSON.stringify(lists.map(item => [item.id, item.name]));
      if (names !== memoryLists || memory.size > MEMORY_MAX) memory = new Map();
      memoryLists = names;
      result = MN.read(els.text.value, { now: new Date(), day: day || null, list, lists, tasks: ctx.getTasks() }, memory);
      const empty = !result.rows.length && !result.ticked;
      const first = !empty && els.found.hidden;
      els.found.hidden = empty;
      els.tips.hidden = !empty;
      drawRows();
      drawNotes();
      drawHint();
      setError(result.over ? MN.overText(result.over) : '');
      setText(els.submitText, MN.submitText(result.count));
      if (first && els.sheet.open) M.slideIn(els.found, 0);
    }

    /* ---------- Il giorno e la lista di chi non li scrive ---------- */

    function drawDay() {
      const today = utils.todayISO();
      const preset = !day ? 'none' : day === today ? 'today' : day === utils.addDays(today, 1) ? 'tomorrow' : null;
      els.days.querySelectorAll('[data-day]').forEach(chip => chip.setAttribute('aria-pressed', String(chip.dataset.day === preset)));
      els.day.classList.toggle('is-custom', preset === null);
      els.dayLabel.textContent = preset === null ? utils.formatShortDate(day, today) : '';
      els.date.min = today;
      if (els.date.value !== day) els.date.value = day;
    }

    function pickDay(value) {
      day = value;
      drawDay();
      draw();
      ctx.onChange();
    }

    function listChip(text, id, item) {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'chip';
      chip.dataset.list = id;
      chip.textContent = text;
      if (item) {
        chip.classList.add('list-mark');
        chip.dataset.color = LS.colorOf(item);
      }
      return chip;
    }

    function drawLists() {
      const lists = ctx.getLists();
      if (list && !LS.find(lists, list)) list = null; // eliminata altrove
      const signature = JSON.stringify(lists.map(item => [item.id, item.name, LS.colorOf(item)]));
      if (signature !== shownLists) {
        shownLists = signature;
        els.legend.textContent = lists.length ? 'Giorno e lista, se non li scrivi' : 'Giorno, se non lo scrivi';
        els.lists.hidden = !lists.length;
        els.lists.replaceChildren(listChip('Nessuna lista', '', null), ...lists.map(item => listChip(item.name, item.id, item)));
        els.listTip.hidden = !lists.length;
        if (lists.length) els.listTip.lastElementChild.textContent = '«' + lists[0].name + ':», da solo su una riga, le mette nella lista «' + lists[0].name + '».';
      }
      Array.from(els.lists.children).forEach(chip => chip.setAttribute('aria-pressed', String(chip.dataset.list === (list || ''))));
    }

    /* ---------- Il campo e l'elenco ---------- */

    /** Il cursore in fondo a questa riga, in vista: per correggerla da come è stata capita. */
    function goTo(line) {
      const { value } = els.text;
      const { end } = MN.bounds(value, line);
      els.body.scrollTop = 0;
      els.text.focus({ preventScroll: true });
      els.text.setSelectionRange(end, end);
      // Il campo mostra al massimo otto righe: la sua, più o meno, in mezzo
      const height = els.text.scrollHeight / value.split('\n').length;
      const top = line * height;
      if (top < els.text.scrollTop || top + height > els.text.scrollTop + els.text.clientHeight) els.text.scrollTop = top - (els.text.clientHeight - height) / 2;
      drawHint();
    }

    /** Il testo cambiato da un pulsante: le righe che restano scivolano al loro posto. */
    function change(text, slide) {
      const before = M.snapshot(els.read);
      els.text.value = text;
      typed = true;
      draw();
      ctx.onChange();
      M.play(els.read, before, { slide });
    }

    function remove(at) {
      const { row, node } = rows[at];
      const hadFocus = node.contains(document.activeElement);
      const { text, gone } = MN.without(els.text.value, row.lines);
      change(text, node.dataset.flip);
      if (hadFocus && !focusRow(at, 'remove')) (finePointer.matches ? els.text : els.heading).focus({ preventScroll: true });
      ctx.showToast(TEXTS.removed, { host: els.sheet, action: 'Annulla', onAction: () => change(MN.back(els.text.value, gone)) });
    }

    /** Un solo punto per Tab in tutto l'elenco: l'ultimo che ha avuto il fuoco. */
    function setStop(button) {
      els.list.querySelectorAll('[tabindex="0"]').forEach(other => { other.tabIndex = -1; });
      button.tabIndex = 0;
    }

    /** Il fuoco sulla riga al posto `at`, o sull'ultima; `part` è 'main' o 'remove'. false se non ce ne sono. */
    function focusRow(at, part) {
      if (!rows.length) return false;
      const [main, remover] = rows[Math.max(0, Math.min(at, rows.length - 1))].node.children;
      (part === 'remove' && !remover.hidden ? remover : main).focus();
      return true;
    }

    /** Frecce su e giù tra le righe, destra sulla × e sinistra per tornare; Canc toglie la riga. */
    function onListKey(event) {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      const at = rows.findIndex(({ node }) => node.contains(event.target));
      if (at === -1) return;
      const to = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: rows.length - 1 }[event.key];
      if (to !== undefined) focusRow(to, column);
      else if (event.key === 'ArrowRight') focusRow(at, 'remove');
      else if (event.key === 'ArrowLeft') focusRow(at, 'main');
      else if (event.key === 'Delete' && rows[at].row.kind !== 'title') remove(at);
      else return;
      event.preventDefault();
    }

    /**
     * Quanto la tastiera del telefono copre il foglio. Se resta posto per il campo, «Aggiungi 3 attività» le sale sopra: così si
     * vede quante sono mentre si scrive. Altrimenti il foglio scorre fin sopra di lei. Con la pagina ingrandita non si tocca.
     */
    function fitKeyboard() {
      const view = window.visualViewport;
      if (!view || !els.sheet.open) return;
      const covered = view.scale > 1.01 ? 0 : Math.max(0, Math.round(els.sheet.offsetTop + els.sheet.offsetHeight - view.offsetTop - view.height));
      const lift = covered > 0 && els.sheet.offsetHeight - covered - header.offsetHeight - footer.offsetHeight >= ROOM;
      els.sheet.classList.toggle('is-lifted', lift);
      els.sheet.style.setProperty('--covered', covered + 'px');
      els.sheet.style.setProperty('--covered-body', (lift ? 0 : Math.max(0, covered - footer.offsetHeight)) + 'px');
    }

    /* ---------- Aprire, chiudere, aggiungere ---------- */

    function syncOpen() {
      els.openText.textContent = els.text.value.trim() ? TEXTS.resume : TEXTS.open;
    }

    function open({ day: startDay = '', list: startList = null, seed = '', pasted = '', onBack: back = null } = {}) {
      const today = utils.todayISO();
      const kept = els.text.value.trim() !== '';
      if (!kept) {
        typed = false;
        day = startDay;
        list = startList;
        els.text.value = seed.trim() ? MN.tidy(seed).trim() + '\n' : '';
      }
      if (day < today) day = ''; // un giorno già passato, scelto prima o detto a Siri
      if (pasted) els.text.value = [els.text.value.trimEnd(), MN.tidy(pasted).trim()].filter(Boolean).join('\n');
      els.text.value = els.text.value.slice(0, TEXT_MAX);
      fromPaste = Boolean(pasted);
      onBack = back;
      done = false;
      drawDay();
      drawLists();
      draw();
      // Per scrivere si va subito nel campo, e il telefono apre la tastiera; un elenco incollato prima si guarda
      const write = !pasted || finePointer.matches;
      ctx.setAutofocus(els.sheet, write ? els.text : els.heading);
      ctx.openSheet(els.sheet);
      els.body.scrollTop = 0;
      els.read.scrollTop = 0;
      const chosen = els.lists.querySelector('[aria-pressed="true"]');
      els.lists.scrollLeft = chosen ? chosen.offsetLeft - els.lists.offsetLeft - 40 : 0;
      const end = els.text.value.length;
      els.text.setSelectionRange(end, end);
      els.text.scrollTop = els.text.scrollHeight;
      if (write) els.text.focus({ preventScroll: true }); // dentro il tocco: così il telefono apre la tastiera
      drawHint();
      fitKeyboard();
      ctx.onChange();
    }

    function submit() {
      if (done) return; // un altro tocco mentre il foglio si chiude
      draw();
      if (!result.count || result.over) {
        if (!result.over) setError(TEXTS.empty);
        els.body.scrollTop = 0;
        els.text.focus({ preventScroll: true });
        return;
      }
      done = true;
      ctx.add(MN.create(result, Date.now()), els.text.value);
      ctx.closeSheet(els.sheet);
    }

    function onClose() {
      if (els.sheet.open) return; // riaperto prima che arrivasse l'evento
      const back = !done && !typed ? onBack : null;
      onBack = null;
      if (done || (!typed && !fromPaste)) els.text.value = '';
      if (done) typed = false;
      done = false;
      syncOpen();
      ctx.onChange();
      if (back) back();
    }

    function reset() {
      if (!typed) els.text.value = '';
      syncOpen();
    }

    function keep(text) {
      els.text.value = text;
      typed = true;
      done = false;
      syncOpen();
      ctx.onChange();
    }

    function read() {
      const { open: isOpen } = els.sheet;
      return done || !els.text.value.trim() || !(typed || isOpen) ? null : { text: els.text.value, day, list, open: isOpen };
    }

    function load(kept) {
      ({ day, list } = kept);
      els.text.value = kept.text;
      typed = true;
      syncOpen();
    }

    function refresh() {
      if (!els.sheet.open || done) return;
      drawDay(); // dopo mezzanotte «Oggi» è un altro giorno
      drawLists();
      draw();
    }

    ctx.setupSheet(els.sheet);
    els.form.addEventListener('submit', event => {
      event.preventDefault();
      submit();
    });
    // Invio va a capo: per aggiungerle c'è Ctrl+Invio (⌘+Invio)
    els.sheet.addEventListener('keydown', event => {
      if (event.key !== 'Enter' || !(event.ctrlKey || event.metaKey) || event.isComposing) return;
      event.preventDefault();
      submit();
    });
    els.text.addEventListener('input', () => {
      typed = els.text.value.trim() !== '';
      draw();
      ctx.onChange();
    });
    ['keyup', 'click', 'select'].forEach(type => els.text.addEventListener(type, drawHint)); // il cursore è su un'altra riga
    els.days.addEventListener('click', event => {
      const chip = event.target.closest('[data-day]');
      if (!chip) return;
      const today = utils.todayISO();
      pickDay({ none: '', today, tomorrow: utils.addDays(today, 1) }[chip.dataset.day]);
    });
    ['input', 'change'].forEach(type => els.date.addEventListener(type, () => pickDay(utils.isISODate(els.date.value) ? els.date.value : '')));
    els.lists.addEventListener('click', event => {
      const chip = event.target.closest('[data-list]');
      if (!chip) return;
      list = chip.dataset.list || null;
      drawLists();
      draw();
      ctx.onChange();
    });
    els.list.addEventListener('click', event => {
      const at = rows.findIndex(({ node }) => node.contains(event.target));
      if (at === -1) return;
      if (event.target.closest('.many-row__remove')) remove(at);
      else goTo(rows[at].row.lines[0]);
    });
    els.list.addEventListener('focusin', event => {
      const button = event.target.closest('button');
      setStop(button);
      if (!button.parentElement.lastElementChild.hidden) column = button.matches('.many-row__remove') ? 'remove' : 'main';
    });
    els.list.addEventListener('keydown', onListKey);
    els.sheet.addEventListener('close', onClose);
    if (window.visualViewport) ['resize', 'scroll'].forEach(type => window.visualViewport.addEventListener(type, fitKeyboard));

    return { open, reset, keep, refresh, read, load };
  }

  Aura.manyUI = { init, TEXTS };
})(window.Aura = window.Aura || {});
