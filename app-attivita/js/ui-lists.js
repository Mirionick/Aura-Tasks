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

  const { lists: L, checklist: CK, spoken: SP, motion: M } = Aura;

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
  let tickChosen = false;   // e così «Da spuntare» (P-016, passo 16.1)
  let aislesChosen = false; // e «In ordine di reparto» (passo 16.2)
  let focusAfterClose = null; // chiuso il foglio, il fuoco va sulla lista con questo id, o su «Nuova lista» ('add')

  /** Il colore di una lista su un elemento con il puntino (.list-mark), o nessun colore. */
  function paint(node, list) {
    if (list) node.dataset.color = L.colorOf(list);
    else delete node.dataset.color;
  }

  /** Tutto quello che può stare in una lista: le attività e le cose da spuntare. */
  const inside = ({ tasks, items }) => tasks.concat(items);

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
    const name = meta.querySelector('.meta__list');
    name.textContent = list.name;
    const count = L.isTick(list) && !task.done ? CK.openCount(ctx.getState().items, list.id) : 0;
    if (!count) return;
    // «Fare la spesa», ancora da fare, in una lista da spuntare: quante cose aspettano, e un tocco le apre (data-action, in app.js)
    name.textContent = list.name + '\u00a0· ' + CK.countText(count);
    const button = document.createElement('button');
    button.type = 'button';
    button.className = meta.className + ' list-link';
    button.dataset.action = 'list';
    button.setAttribute('aria-label', 'Apri la lista ' + name.textContent);
    paint(button, list);
    button.append(name);
    meta.replaceWith(button);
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
      const { list } = L.addList(state.lists, ready, Date.now(), inside(state));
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

  /** Una riga per lista: puntino, nome e quante ne ha da fare, o da spuntare; un tocco apre il suo foglio. */
  function renderRows() {
    const { lists, tasks, items } = ctx.getState();
    const counts = L.openCounts(lists, tasks, items);
    const active = document.activeElement;
    const focused = active && els.rows.contains(active) ? active.dataset.list : null;
    els.rows.replaceChildren(...lists.map(list => {
      const row = els.rowTemplate.content.firstElementChild.cloneNode(true);
      const button = row.querySelector('.setting');
      button.dataset.list = list.id;
      paint(button, list);
      row.querySelector('.setting__name').textContent = list.name;
      row.querySelector('.setting__state').textContent = L.countText(counts.get(list.id), L.isTick(list));
      return row;
    }));
    els.rows.hidden = !lists.length;
    els.drag.hidden = !lists.length;
    els.say.hidden = !lists.length;
    if (lists.length) els.say.textContent = SP.listsText(lists);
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
    tickChosen = Boolean(list);
    aislesChosen = Boolean(list) && typeof list.aisles === 'boolean';
    els.form.reset();
    setError(null);
    els.heading.textContent = list ? 'Modifica lista' : 'Nuova lista';
    els.submitText.textContent = list ? 'Salva modifiche' : 'Crea lista';
    els.submitIcon.setAttribute('href', list ? '#i-check' : '#i-plus');
    els.remove.hidden = !list;
    els.kept.hidden = !list;
    if (list) els.kept.textContent = CK.keptText(ctx.getState(), list);
    els.name.value = list ? list.name : '';
    setColor(list ? L.colorOf(list) : L.nextColor(lists));
    setTick(L.isTick(list));
    if (aislesChosen) els.aisles.checked = list.aisles;
    else followName();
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

  /** «Da spuntare». Di una lista che c'è già, la riga sotto dice che cosa succede salvando, se cambia. */
  function setTick(on) {
    els.tick.checked = on;
    const state = ctx.getState();
    const list = editingId ? L.find(state.lists, editingId) : null;
    const text = list && L.isTick(list) !== on ? CK.effectText(CK.switchEffect(state, list.id, on), on) : '';
    if (els.tickEffect.textContent !== text) els.tickEffect.textContent = text;
    els.aislesField.hidden = !on;
  }

  /** «In ordine di reparto», finché non si sceglie: acceso per la spesa, dal nome. */
  function followName() {
    els.aisles.checked = CK.looksMarket(els.name.value);
  }

  function setError(message) {
    els.error.textContent = message || '';
    els.error.hidden = !message;
    if (message) els.name.setAttribute('aria-invalid', 'true');
    else els.name.removeAttribute('aria-invalid');
  }

  /**
   * Scrivendo il nome di una lista pronta («Lavoro») il colore è il suo, e con uno che di solito si spunta («Spesa»,
   * «Valigia») si accende «Da spuntare»: finché non si sceglie a mano.
   */
  function onNameInput() {
    setError(null);
    els.names.querySelectorAll('[data-name]').forEach(button => {
      button.setAttribute('aria-pressed', String(L.fold(button.dataset.name) === L.fold(els.name.value)));
    });
    if (!colorChosen) setColor(L.colorFor(els.name.value, ctx.getState().lists));
    if (!tickChosen) setTick(CK.looksTick(els.name.value));
    if (!aislesChosen) followName();
  }

  /**
   * «Da spuntare» come va salvato: vero o falso se l'ha cambiato chi usa il foglio; altrimenti niente, e la lista resta
   * com'è. Falso anche in una «Spesa» nuova che non si vuole da spuntare: Aura poi non lo propone.
   */
  function readTick(list) {
    const on = els.tick.checked;
    if (list) return L.isTick(list) === on ? undefined : on;
    return on || CK.looksTick(els.name.value) ? on : undefined;
  }

  /** «Crea lista» o «Salva modifiche», con «Annulla» nel foglio qui sotto. */
  function onSubmit(event) {
    event.preventDefault();
    const state = ctx.getState();
    const input = { name: els.name.value, color: els.form.elements.color.value, tick: readTick(L.find(state.lists, editingId)) };
    if (aislesChosen && els.tick.checked) input.aisles = els.aisles.checked; // altrimenti lo dice il nome (Aura.checklist.byAisle)
    const { value, errors } = L.validateInput(input, state.lists, editingId);
    setError(errors.name);
    if (errors.name) {
      els.name.focus();
      return;
    }
    if (editingId) {
      const id = editingId;
      const result = L.updateList(state.lists, id, value);
      // Non più da spuntare: le spuntate se ne vanno, e con loro il ricordo di quelle tolte
      const gone = value.tick === false ? state.items.filter(item => item.list === id && item.got !== null) : [];
      focusAfterClose = id;
      const saved = result.changed && ctx.commitState({ lists: result.lists });
      ctx.closeSheet(els.sheet);
      if (!result.previous) ctx.showToast('Questa lista non c\'è più', { host: els.listsSheet }); // eliminata in un'altra scheda
      if (!saved) return;
      const { name, color, tick, aisles } = result.previous;
      ctx.showToast('Modifiche salvate', {
        host: els.listsSheet,
        action: 'Annulla',
        onAction: () => {
          const { lists, items } = ctx.getState();
          const undo = L.updateList(lists, id, { name, color, tick, aisles });
          if (undo.changed) ctx.commitState({ lists: undo.lists, items: CK.restore(items, gone) });
        }
      });
      return;
    }
    const added = L.addList(state.lists, value, Date.now(), inside(state));
    if (added.list) {
      if (added.lists !== state.lists) ctx.commitState({ lists: added.lists });
      focusAfterClose = added.list.id;
      if (forTask) choose(added.list.id);
    }
    ctx.closeSheet(els.sheet);
  }

  /**
   * «Elimina lista»: le sue attività restano, senza lista; le cose di una da spuntare se ne vanno con lei. «Annulla» la
   * rimette, e con lei la lista delle sue attività e le sue cose.
   */
  function onRemove() {
    const { lists: before, items } = ctx.getState();
    const { lists, removed, index } = L.removeList(before, editingId);
    const kept = items.filter(item => item.list !== editingId);
    focusAfterClose = 'add';
    const saved = removed && ctx.commitState({ lists, items: kept });
    ctx.closeSheet(els.sheet);
    if (!saved) return;
    ctx.showToast('Lista «' + removed.name + '» eliminata', {
      host: els.listsSheet,
      action: 'Annulla',
      onAction: () => {
        const now = ctx.getState();
        ctx.commitState({ lists: L.restoreList(now.lists, removed, index), items: CK.undo(now.items, items, kept) });
      }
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

  /** Con i dati di adesso (render() di app.js): la riga del foglio, «Le tue liste» e il foglio di una lista, se sono aperti. */
  function render() {
    renderPicker();
    if (els.sheet.open) setTick(els.tick.checked);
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
      tick: byId('list-tick'),
      tickEffect: byId('list-tick-effect'),
      aislesField: byId('list-aisles-field'),
      aisles: byId('list-aisles'),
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
    els.tick.addEventListener('change', () => {
      tickChosen = true;
      setTick(els.tick.checked);
    });
    els.aisles.addEventListener('change', () => { aislesChosen = true; });
    els.remove.addEventListener('click', onRemove);
    ctx.setupSheet(els.listsSheet);
    ctx.setupSheet(els.sheet);
    els.sheet.addEventListener('close', onSheetClose);
    return { render, open, openList, fillCard, picker: { load, read, withNew, current, say } };
  }

  Aura.listsUI = { init };
})(window.Aura = window.Aura || {});
