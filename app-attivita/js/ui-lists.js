/*
 * Aura Tasks — le liste nella pagina (P-013, passo 13.1; specifica in docs/liste.md): la riga «Lista» nel foglio di
 * un'attività, il colore e il nome sulla card, il foglio «Le tue liste» (dalle Impostazioni e, sul computer, dalla barra
 * laterale) e quello di una lista. «Una lista alla volta» sta in js/ui-list-filter.js.
 * Tocca la pagina come app.js, che con init() gli passa quello che serve: stato, salvataggio (commitState), avvisi e fogli.
 * La logica sta in js/lists.js. Il colore è l'attributo data-color: quale sia lo dice css/style.css, e da solo non dice
 * mai niente, perché accanto c'è sempre il nome.
 */
(function (Aura) {
  'use strict';

  const { lists: L, motion: M } = Aura;

  const byId = id => document.getElementById(id);
  const finePointer = window.matchMedia('(pointer: fine)');

  let ctx = null;
  const els = {};

  // La riga «Lista» del foglio di un'attività
  let chosen = null;        // l'id scelto; null = «Nessuna»
  let touched = false;      // l'ha cambiata chi usa il foglio: altrimenti salvando la lista dell'attività resta com'è
  let fresh = null;         // una lista pronta scelta qui («Casa») che ancora non c'è: nasce salvando l'attività (withNew)
  let shownChips = '';      // le scelte disegnate: si ridisegnano solo quando cambiano

  // Il foglio di una lista
  let editingId = null;     // la lista nel foglio; null = nuova. Si imposta a ogni apertura
  let forTask = false;      // aperto da «Nuova lista» del foglio di un'attività: creata, è anche scelta
  let colorChosen = false;  // il colore l'ha scelto l'utente (o la lista ce l'ha già): il nome non lo cambia più
  let focusAfterClose = null; // chiuso il foglio, il fuoco va sulla lista con questo id, o su «Nuova lista» ('add')

  /** Il colore di una lista su un elemento con il puntino (.list-mark), o nessun colore. */
  function paint(node, list) {
    if (list) node.dataset.color = L.colorOf(list);
    else delete node.dataset.color;
  }

  /* ---------- Sulla card ---------- */

  /**
   * L'anello della spunta nel colore della lista e, in fondo ai dati, il puntino con il nome, se `named`: con una lista
   * scelta (passo 13.2) le card sono tutte sue. Senza lista, la card di sempre.
   */
  function fillCard(card, task, named = true) {
    const list = L.ofTask(ctx.getState().lists, task);
    const meta = card.querySelector('.meta--list');
    if (list) paint(card, list);
    if (!list || !named) {
      meta.remove();
      return;
    }
    paint(meta, list);
    meta.querySelector('.meta__list').textContent = list.name;
  }

  /* ---------- «Lista» nel foglio di un'attività ---------- */

  /** Riparte dall'attività che si modifica; null per una nuova, che può avere già una lista proposta (`preset`). */
  function load(task, preset = null) {
    chosen = preset ? preset.id : L.idOf(task);
    touched = Boolean(preset); // una lista proposta vale come scelta: si vede nella riga, e si salva
    fresh = null;
    renderPicker();
  }

  /** La lista per T.validateInput: un id, null per «Nessuna», undefined se nessuno l'ha cambiata. */
  function read() {
    return touched ? chosen : undefined;
  }

  /** Com'è adesso la riga: serve alla frase del foglio, che cambia la lista solo finché ne dice una (say). */
  const current = () => ({ chosen, touched, fresh });

  /** La lista che dice una frase (il suo id). Con null la riga torna com'era prima della frase: `before`, di current(). */
  function say(id, before) {
    ({ chosen, touched, fresh } = id ? { chosen: id, touched: true, fresh: null } : before);
    renderPicker();
  }

  /** Le liste da salvare insieme all'attività: con in più quella pronta appena scelta, se è la sua e se non c'è già. */
  function withNew(lists, id) {
    return fresh && fresh.id === id && !L.find(lists, id) ? lists.concat(fresh) : lists;
  }

  function choose(id, ready = null) {
    fresh = ready;
    chosen = id;
    touched = true;
    renderPicker();
    if (ctx.onPick) ctx.onPick(); // scelta a mano: vale più di quella dell'ultima volta (js/ui-recall.js)
  }

  function chip(text, { id = '', list = null, pressed = false } = {}) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'chip';
    button.dataset.pick = id;
    button.setAttribute('aria-pressed', String(pressed));
    button.textContent = text;
    if (list) {
      button.classList.add('list-mark');
      paint(button, list);
    }
    return button;
  }

  /**
   * La riga dice la lista scelta, con il suo colore; aperta, «Nessuna», le liste e «Nuova lista». Senza liste ci sono i
   * quattro nomi pronti. Le scelte si ridisegnano solo se cambiano, e il fuoco resta su quella che lo aveva.
   */
  function renderPicker() {
    const { lists } = ctx.getState();
    const list = L.find(lists, chosen) || (fresh && fresh.id === chosen ? fresh : null);
    ctx.fold.show(list ? list.name : 'Nessuna', Boolean(list));
    paint(els.value, list);

    const items = lists.length
      ? withNew(lists, chosen).map(item => ({ id: item.id, list: item }))
      : L.LISTS.ready.map(item => ({ id: 'ready:' + item.name, list: item }));
    const pressed = lists.length ? (list ? list.id : '') : list ? 'ready:' + list.name : '';
    const full = !L.canAdd(lists);
    const signature = JSON.stringify([items, pressed, full]);
    if (signature === shownChips) return;
    shownChips = signature;

    const active = document.activeElement;
    const focused = active && els.chips.contains(active) ? active.dataset.pick : null;
    const chips = [chip('Nessuna', { pressed: !pressed })]
      .concat(items.map(item => chip(item.list.name, { id: item.id, list: item.list, pressed: item.id === pressed })));
    if (!full) chips.push(els.newChip);
    els.chips.replaceChildren(...chips);
    els.full.hidden = !full;
    if (full) els.full.textContent = L.fullText(lists.length) + ' dalle Impostazioni.';
    if (focused !== null) focusPick(focused);
  }

  function focusPick(id) {
    const target = Array.from(els.chips.children).find(button => button.dataset.pick === id);
    if (target) target.focus({ preventScroll: true });
    return Boolean(target);
  }

  function onPick(event) {
    const button = event.target.closest('button');
    if (!button) return;
    if (button === els.newChip) {
      openList(null, { task: true });
      return;
    }
    const id = button.dataset.pick;
    const state = ctx.getState();
    if (id.startsWith('ready:') && !state.lists.length) {
      const ready = L.LISTS.ready.find(item => 'ready:' + item.name === id);
      const { list } = L.addList(state.lists, ready, Date.now(), state.tasks);
      choose(list.id, list);
    } else {
      choose(id || null, fresh && fresh.id === id ? fresh : null);
    }
  }

  /* ---------- «Le tue liste» ---------- */

  function open() {
    renderRows();
    ctx.setAutofocus(els.listsSheet, els.listsHeading);
    ctx.openSheet(els.listsSheet);
    ctx.showPart(els.listsSheet, null);
  }

  /** Una riga per lista: puntino, nome e quante attività ha da fare; un tocco apre il suo foglio. */
  function renderRows() {
    const { lists, tasks } = ctx.getState();
    const counts = L.openCounts(lists, tasks);
    const active = document.activeElement;
    const focused = active && els.rows.contains(active) ? active.dataset.list : null;
    els.rows.replaceChildren(...lists.map(list => {
      const row = els.rowTemplate.content.firstElementChild.cloneNode(true);
      const button = row.querySelector('.setting');
      button.dataset.list = list.id;
      paint(button, list);
      row.querySelector('.setting__name').textContent = list.name;
      row.querySelector('.setting__state').textContent = L.countText(counts.get(list.id));
      return row;
    }));
    els.rows.hidden = !lists.length;
    els.drag.hidden = !lists.length;
    els.say.hidden = !lists.length;
    if (lists.length) els.say.textContent = 'In una frase, anche con Siri, basta dire «nella lista ' + lists[0].name + '».';
    els.empty.hidden = lists.length > 0;
    const full = !L.canAdd(lists);
    els.add.hidden = full;
    els.listsFull.hidden = !full;
    if (full) els.listsFull.textContent = L.fullText(lists.length) + '.';
    if (focused !== null && !focusRow(focused)) els.listsHeading.focus({ preventScroll: true });
  }

  function focusRow(id) {
    const row = Array.from(els.rows.querySelectorAll('[data-list]')).find(button => button.dataset.list === id);
    if (row) row.focus();
    return Boolean(row);
  }

  /* ---------- Il foglio di una lista ---------- */

  /** «Nuova lista» (`id` null) o «Modifica lista». `task`: aperto dal foglio di un'attività. */
  function openList(id, { task = false } = {}) {
    const { lists } = ctx.getState();
    const list = id ? L.find(lists, id) : null;
    if (id && !list) return;
    if (!list && !L.canAdd(lists)) return;
    editingId = list ? list.id : null;
    forTask = task;
    focusAfterClose = null;
    colorChosen = Boolean(list);
    els.form.reset();
    setError(null);
    els.heading.textContent = list ? 'Modifica lista' : 'Nuova lista';
    els.submitText.textContent = list ? 'Salva modifiche' : 'Crea lista';
    els.submitIcon.setAttribute('href', list ? '#i-check' : '#i-plus');
    els.remove.hidden = !list;
    els.kept.hidden = !list;
    els.name.value = list ? list.name : '';
    setColor(list ? L.colorOf(list) : L.nextColor(lists));
    const names = list ? [] : L.readyFor(lists);
    els.names.replaceChildren(...names.map(item => {
      const button = chip(item.name, { list: { ...item, color: L.colorFor(item.name, lists) } });
      button.dataset.name = item.name;
      return button;
    }));
    els.names.hidden = !names.length;
    // Sul computer si scrive subito; sul telefono prima si vede tutto il foglio (la tastiera ne coprirebbe metà)
    ctx.setAutofocus(els.sheet, finePointer.matches ? els.name : els.heading);
    ctx.openSheet(els.sheet);
    ctx.showPart(els.sheet, null);
  }

  function setColor(key) {
    els.colors.querySelectorAll('input').forEach(input => { input.checked = input.value === key; });
  }

  function setError(message) {
    els.error.textContent = message || '';
    els.error.hidden = !message;
    if (message) els.name.setAttribute('aria-invalid', 'true');
    else els.name.removeAttribute('aria-invalid');
  }

  /** Scrivendo il nome di una lista pronta («Lavoro») il colore è il suo, finché non se ne sceglie uno a mano. */
  function onNameInput() {
    setError(null);
    els.names.querySelectorAll('[data-name]').forEach(button => {
      button.setAttribute('aria-pressed', String(L.fold(button.dataset.name) === L.fold(els.name.value)));
    });
    if (!colorChosen) setColor(L.colorFor(els.name.value, ctx.getState().lists));
  }

  /** «Crea lista» o «Salva modifiche», con «Annulla» nel foglio qui sotto. */
  function onSubmit(event) {
    event.preventDefault();
    const state = ctx.getState();
    const { value, errors } = L.validateInput({ name: els.name.value, color: els.form.elements.color.value }, state.lists, editingId);
    setError(errors.name);
    if (errors.name) {
      els.name.focus();
      return;
    }
    if (editingId) {
      const id = editingId;
      const result = L.updateList(state.lists, id, value);
      focusAfterClose = id;
      const saved = result.changed && ctx.commitState({ lists: result.lists });
      ctx.closeSheet(els.sheet);
      if (!result.previous) ctx.showToast('Questa lista non c\'è più', { host: els.listsSheet }); // eliminata in un'altra scheda
      if (!saved) return;
      const { name, color } = result.previous;
      ctx.showToast('Modifiche salvate', {
        host: els.listsSheet,
        action: 'Annulla',
        onAction: () => {
          const undo = L.updateList(ctx.getState().lists, id, { name, color });
          if (undo.changed) ctx.commitState({ lists: undo.lists });
        }
      });
      return;
    }
    const added = L.addList(state.lists, value, Date.now(), state.tasks);
    if (added.list) {
      if (added.lists !== state.lists) ctx.commitState({ lists: added.lists });
      focusAfterClose = added.list.id;
      if (forTask) choose(added.list.id);
    }
    ctx.closeSheet(els.sheet);
  }

  /** «Elimina lista»: le sue attività restano, senza lista. «Annulla» la rimette, e con lei la lista delle sue attività. */
  function onRemove() {
    const { lists, removed, index } = L.removeList(ctx.getState().lists, editingId);
    focusAfterClose = 'add';
    const saved = removed && ctx.commitState({ lists });
    ctx.closeSheet(els.sheet);
    if (!saved) return;
    ctx.showToast('Lista «' + removed.name + '» eliminata', {
      host: els.listsSheet,
      action: 'Annulla',
      onAction: () => ctx.commitState({ lists: L.restoreList(ctx.getState().lists, removed, index) })
    });
  }

  /**
   * Chiuso il foglio, il fuoco va sulla lista appena creata o cambiata: il pulsante che l'aveva aperto è un altro. Senza un
   * foglio sotto, quella creata è nella barra laterale del computer (ctx.onMade).
   */
  function onSheetClose() {
    const target = focusAfterClose;
    focusAfterClose = null;
    if (!target) return;
    if (forTask) focusPick(target);
    else if (!els.listsSheet.open) ctx.onMade(target);
    else if ((target === 'add' || !focusRow(target)) && !els.add.hidden) els.add.focus({ preventScroll: true });
  }

  /* ---------- Avvio ---------- */

  /** Con i dati di adesso (render() di app.js): la riga del foglio e «Le tue liste», se sono aperti. */
  function render() {
    renderPicker();
    if (els.listsSheet.open) renderRows();
  }

  /**
   * `context`: getState, commitState, showToast, openSheet, closeSheet, setupSheet, setAutofocus, showPart, `fold`, la riga
   * «Lista» del foglio di un'attività (Aura.foldsUI.createFold), e onMade(id), dopo «Nuova lista» senza un foglio sotto.
   */
  function init(context) {
    ctx = context;
    Object.assign(els, {
      value: byId('list-value'),
      chips: byId('list-chips'),
      full: byId('list-full'),
      listsSheet: byId('lists-sheet'),
      listsHeading: byId('lists-sheet-title'),
      empty: byId('lists-empty'),
      rows: byId('lists-rows'),
      drag: byId('lists-drag'),
      say: byId('lists-say'),
      rowTemplate: byId('list-row-template'),
      add: byId('lists-add'),
      listsFull: byId('lists-full'),
      sheet: byId('list-sheet'),
      form: byId('list-form'),
      heading: byId('list-sheet-title'),
      name: byId('list-name'),
      names: byId('list-names'),
      error: byId('err-list-name'),
      colors: byId('list-colors'),
      kept: byId('list-kept'),
      remove: byId('list-delete'),
      submitIcon: byId('list-submit-icon'),
      submitText: byId('list-submit-text')
    });
    els.newChip = byId('list-new');
    els.newChip.remove(); // sta in fondo alle scelte: ce la mette renderPicker()

    // Gli otto colori come pulsanti di opzione: il nome lo legge il lettore di schermo
    els.colors.replaceChildren(...L.LISTS.colors.map(color => {
      const label = document.createElement('label');
      label.className = 'swatch';
      label.dataset.color = color.key;
      const input = document.createElement('input');
      input.type = 'radio';
      input.name = 'color';
      input.value = color.key;
      input.setAttribute('aria-label', color.name);
      const face = document.createElement('span');
      face.className = 'swatch__face';
      face.setAttribute('aria-hidden', 'true');
      label.append(input, face);
      return label;
    }));

    els.chips.addEventListener('click', onPick);
    els.rows.addEventListener('click', event => {
      const button = event.target.closest('[data-list]');
      if (button) openList(button.dataset.list);
    });
    els.add.addEventListener('click', () => openList(null));
    els.form.addEventListener('submit', onSubmit);
    els.name.addEventListener('input', onNameInput);
    els.names.addEventListener('click', event => {
      const button = event.target.closest('[data-name]');
      if (!button) return;
      els.name.value = button.dataset.name;
      onNameInput();
    });
    els.colors.addEventListener('change', () => { colorChosen = true; });
    els.remove.addEventListener('click', onRemove);
    ctx.setupSheet(els.listsSheet);
    ctx.setupSheet(els.sheet);
    els.sheet.addEventListener('close', onSheetClose);
    return { render, open, openList, fillCard, picker: { load, read, withNew, current, say } };
  }

  Aura.listsUI = { init };
})(window.Aura = window.Aura || {});
