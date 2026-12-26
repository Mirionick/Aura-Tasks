/*
 * Aura Tasks — una lista da spuntare nella pagina (P-016, passo 16.1; specifica in docs/da-spuntare.md). In Focus, con una
 * lista da spuntare scelta: il campo, le cose da prendere e le spuntate; in «Tutte» una card per ogni lista che ne ha; la
 * domanda di Aura per una «Spesa» nata prima; il foglio di una cosa. La spesa si vede divisa per reparto (passo 16.2,
 * js/aisles.js, specifica in docs/reparti.md).
 * La logica sta in js/checklist.js, e ogni modifica passa da commitState() di app.js, che mette d'accordo attività e cose.
 * Spuntando, la riga resta dov'è, barrata: le altre non si spostano sotto il dito, e si va avanti a spuntare. Passano tra le
 * spuntate tutte insieme, un momento dopo l'ultimo tocco.
 */
(function (Aura) {
  'use strict';

  const { checklist: CK, aisles: AI, spoken: SP, usual: US, lists: L, note: NT, motion: M, awake, noteUI: NoteUI, usualUI: UsualUI } = Aura;

  const byId = id => document.getElementById(id);
  const finePointer = window.matchMedia('(pointer: fine)');
  const STAY_MS = 1600; // dopo l'ultimo tocco, per quanto le righe spuntate restano al loro posto
  const AWAKE_MS = 5 * 60 * 1000; // e per quanto lo schermo resta acceso: tra una corsia e l'altra non si sblocca il telefono

  let ctx = null;
  let fold = null;           // la riga «Reparto» del foglio di una cosa
  let usualCtl = null;       // «Le solite», sotto il campo (passo 16.4)
  const els = {};
  const rows = new Map();    // id → la sua riga: resta la stessa da un disegno all'altro, con il suo fuoco e il suo movimento
  const staying = new Map(); // id → il `got` di prima del tocco: la riga sta ancora dov'era
  const aisles = new Map();  // chiave → il reparto disegnato, { el, ul, hint }: resta lo stesso finché ha qualcosa
  let stayTimer = null;
  let awakeTimer = null;
  let sayTimer = null;
  let noteText = '';         // sotto il campo: quello che c'era già, e quello che non ci sta
  let shownId = null;        // la lista da spuntare che si vede in Focus
  let shownCards = '';       // le card di «Tutte» disegnate: si ridisegnano solo quando cambiano

  // Il foglio di una cosa
  let editingId = null;
  let where = null;          // la lista scelta nel foglio
  let aisle = null;          // il reparto scelto a mano; null = quello di Aura, che segue il nome
  let aisleChosen = false;   // l'ha scelto adesso chi usa il foglio: altrimenti salvando resta com'è
  let focusNext = null;      // chiuso il foglio dopo «Elimina», il fuoco va su questa riga ('' se era l'unica); null negli altri casi

  /* ---------- Le righe ---------- */

  function newRow(id) {
    const row = els.template.content.firstElementChild.cloneNode(true);
    row.dataset.item = id;
    row.dataset.flip = 'item:' + id;
    const parts = {
      row,
      box: row.querySelector('.check__input'),
      title: row.querySelector('.tick-row__title'),
      note: row.querySelector('.tick-row__note'),
      more: row.querySelector('.tick-row__more'),
      item: null
    };
    rows.set(id, parts);
    return parts;
  }

  /** Quello che dice la riga. Si riscrive solo se la cosa è cambiata: ogni modifica fa un oggetto nuovo. */
  function fill(parts, item) {
    if (parts.item === item) return;
    parts.item = item;
    const note = NT.firstLine(item.note);
    parts.box.checked = item.got !== null;
    parts.row.classList.toggle('is-got', item.got !== null);
    parts.title.textContent = item.title;
    parts.note.textContent = note;
    parts.note.hidden = !note;
    parts.more.setAttribute('aria-label', 'Modifica ' + item.title);
  }

  /** Le righe di un elenco, in ordine: se ne sposta solo chi ha cambiato posto. */
  function order(ul, items) {
    items.forEach((item, index) => {
      const { row } = rows.get(item.id);
      if (ul.children[index] !== row) ul.insertBefore(row, ul.children[index] || null);
    });
  }

  /** L'icona di un reparto (i «symbol» in testa a index.html). */
  const iconOf = key => '#i-aisle-' + key;

  /** Il reparto con questa chiave: il nome e il suo elenco. */
  function aisleOf({ key, name }) {
    if (!aisles.has(key)) {
      const el = els.aisleTemplate.content.firstElementChild.cloneNode(true);
      const title = el.querySelector('.aisle__title');
      const ul = el.querySelector('.tick-list');
      el.dataset.flip = 'aisle:' + key;
      title.id = 'aisle-' + key;
      title.querySelector('.aisle__name').textContent = name;
      title.querySelector('use').setAttribute('href', iconOf(key));
      ul.setAttribute('aria-labelledby', title.id);
      aisles.set(key, { el, ul, hint: el.querySelector('.aisle__hint') });
    }
    return aisles.get(key);
  }

  /** Gli elenchi delle cose da prendere, [elenco, cose]: uno solo, o uno per reparto, nell'ordine in cui si gira. */
  function openParts(list, open) {
    const groups = CK.byAisle(list) ? AI.group(open) : [];
    const plain = groups.every(({ key }) => key === AI.OTHER); // tutto in «Altro»: i reparti non direbbero niente
    // Prima esce chi è rimasto vuoto: così gli altri non cambiano posto, e il fuoco che hanno dentro resta. Se torna è nuovo:
    // questo diventa la sua uscita (js/motion.js)
    aisles.forEach(({ el }, key) => {
      if (!plain && groups.some(group => group.key === key)) return;
      el.remove();
      aisles.delete(key);
    });
    const shown = plain ? [] : groups.map(group => ({ ...aisleOf(group), items: group.items }));
    const here = els.aisles.children;
    shown.forEach(({ el }, index) => { if (here[index] !== el) els.aisles.insertBefore(el, here[index] || null); });
    if (aisles.has(AI.OTHER)) {
      const { hint } = aisles.get(AI.OTHER);
      hint.textContent = AI.otherHint(ctx.getState().items);
      hint.hidden = !hint.textContent;
    }
    return [[els.open, plain ? open : []]].concat(shown.map(({ ul, items }) => [ul, items]));
  }

  /** Le righe di ogni parte. Prima esce chi non è più in una parte, così le altre restano ferme (con il loro fuoco). */
  function drawRows(parts) {
    const place = new Map(parts.flatMap(([ul, items]) => items.map(item => [item.id, ul])));
    rows.forEach(({ row }, id) => {
      const ul = place.get(id);
      if (!ul) {
        row.remove();
        rows.delete(id);
      } else if (row.parentNode !== ul) {
        ul.appendChild(row);
      }
    });
    parts.forEach(([ul, items]) => {
      items.forEach(item => fill(rows.get(item.id) || newRow(item.id), item));
      order(ul, items);
    });
  }

  /* ---------- La lista scelta ---------- */

  function drawList(list, hasUsual) {
    const { items } = ctx.getState();
    // Chi è stato appena toccato si vede ancora dov'era
    const { open, got } = CK.ofList(items.map(item => (staying.has(item.id) ? { ...item, got: staying.get(item.id) } : item)), list.id);
    const real = item => CK.find(items, item.id);
    drawRows(openParts(list, open.map(real)).concat([[els.got, got.map(real)]]));
    // Anche su ogni reparto: uscendo si stacca dalla pagina, e la sua icona perderebbe il colore
    [els.root, els.ticked].concat(Array.from(aisles.values(), ({ el }) => el)).forEach(el => { el.dataset.color = L.colorOf(list); });
    els.title.textContent = list.name + ', da spuntare';
    els.field.setAttribute('aria-label', 'Aggiungi a ' + list.name);
    els.field.placeholder = CK.placeholder(list.name);
    els.note.textContent = noteText;
    els.note.hidden = !noteText;
    els.ticked.hidden = !got.length;
    els.count.textContent = got.length;
    els.empty.hidden = open.length > 0;
    if (!open.length) {
      const { title, text } = CK.emptyText(list.name, got.length, hasUsual);
      els.emptyTitle.textContent = title;
      els.emptyText.textContent = text;
    }
  }

  /** Con i dati di adesso (render() di app.js): la lista scelta, oppure le card di «Tutte» e la domanda. */
  function render() {
    const { lists } = ctx.getState();
    const list = ctx.shown();
    const ticking = L.isTick(list) ? list : null;
    const id = ticking ? ticking.id : null;
    if (id !== shownId) { // un'altra lista: si riparte da capo, tranne quello che si sta scrivendo nel campo
      shownId = id;
      staying.clear();
      clearTimeout(stayTimer);
      stayTimer = null;
      noteText = '';
      els.ticked.open = true;
      sleep();
    }
    els.root.hidden = !ticking;
    const hasUsual = usualCtl.draw(ticking);
    if (ticking) drawList(ticking, hasUsual);
    else els.ticked.hidden = true; // le righe restano lì: è quello che si vede uscire (js/motion.js)
    drawCards(list ? [] : lists.filter(L.isTick));
    drawOffer(list);
  }

  /* ---------- Spuntare ---------- */

  /** Mentre si spunta lo schermo resta acceso (js/awake.js), fino a un po' dopo l'ultima, o a un'altra lista. */
  function stayAwake() {
    clearTimeout(awakeTimer);
    awakeTimer = setTimeout(sleep, AWAKE_MS);
    awake.keep('spunta');
  }

  function sleep() {
    clearTimeout(awakeTimer);
    awake.drop('spunta');
  }

  function onTick(event) {
    const row = event.target.closest('.tick-row');
    if (!row || event.target.type !== 'checkbox') return;
    const id = row.dataset.item;
    const { items } = ctx.getState();
    const item = CK.find(items, id);
    if (!item) return;
    const got = event.target.checked;
    if (!staying.has(id)) staying.set(id, item.got);
    wait();
    if (got) {
      stayAwake();
      ctx.vibrate(12);
      M.flash(row, 'is-ticking');
    }
    ctx.commitState({ items: CK.setGot(items, id, got, Date.now()) });
    if (got && !CK.openCount(ctx.getState().items, shownId)) say('Hai spuntato tutto');
  }

  function wait() {
    clearTimeout(stayTimer);
    stayTimer = setTimeout(move, STAY_MS);
  }

  /** La riga su cui è fermo il fuoco della tastiera: finché non va avanti non si sposta, perché il fuoco si perderebbe. */
  function heldId() {
    const active = document.activeElement;
    const row = active && active.closest('.tick-row');
    return row && active.matches(':focus-visible') ? row.dataset.item : null;
  }

  /** Passato il momento, le righe toccate vanno tra le spuntate, o tornano da prendere, tutte insieme. */
  function move() {
    stayTimer = null;
    const held = heldId();
    const moving = Array.from(staying.keys()).filter(id => id !== held);
    if (!moving.length) return; // la riprende onFocusOut
    const hadFocus = ctx.root.contains(document.activeElement);
    const before = M.snapshot(ctx.root);
    moving.forEach(id => staying.delete(id));
    noteText = ''; // ha già detto quello che doveva; andandosene prima, le righe si sposterebbero sotto il dito
    render();
    const plan = M.play(ctx.root, before);
    if (plan && plan.exits.some(exit => exit.to === 'ticked')) setTimeout(() => M.flash(els.count, 'is-bumping'), M.ms('move'));
    if (hadFocus && !ctx.root.contains(document.activeElement)) ctx.root.focus({ preventScroll: true });
  }

  function onFocusOut() {
    if (staying.size && !stayTimer) wait();
  }

  /* ---------- Aggiungere ---------- */

  /** Lo dice il lettore di schermo: chi guarda lo vede già. Svuotata e riscritta, la riga si sente anche se è uguale a prima. */
  function say(text) {
    clearTimeout(sayTimer);
    els.live.textContent = '';
    if (text) sayTimer = setTimeout(() => { els.live.textContent = text; }, 60);
  }

  /**
   * Aggiunge dei nomi alla lista scelta; quelle nuove, quelle rimesse e quelle che c'erano già si illuminano. In ordine di
   * reparto una cosa può finire più in basso di quello che si vede: allora la riga sotto il campo dice dove. Restituisce
   * quello che dice Aura.checklist.add(), o null se non si salvano.
   */
  function addNames(names) {
    const state = ctx.getState();
    const result = CK.add(state, shownId, names, Date.now());
    result.back.forEach(id => staying.delete(id)); // tornano in cima, anche se erano spuntate da un momento
    const placed = CK.byAisle(ctx.shown()) ? AI.placedText(result.added.concat(result.back).map(id => CK.find(result.items, id))) : '';
    const rest = CK.addedText(result.items, result);
    noteText = [placed, rest].filter(Boolean).join(' ');
    const saved = ctx.commitState({ items: result.items });
    if (saved && !state.tasks.length && !state.items.length) ctx.requestPersistence(); // la prima cosa scritta in Aura
    say(placed ? noteText : [CK.addedSpoken(result.items, result), rest].filter(Boolean).join('. '));
    result.added.concat(result.back, result.same).forEach(id => {
      if (rows.has(id)) M.flash(rows.get(id).row, 'is-new');
    });
    return saved ? result : null;
  }

  function onAdd(event) {
    event.preventDefault();
    const names = SP.names(els.field.value, ctx.shown());
    els.field.value = '';
    if (names.length) addNames(names);
    els.field.focus({ preventScroll: true });
  }

  /** Un elenco incollato, una cosa per riga, entra subito, con «Annulla». Una riga sola la incolla il browser. */
  function onPaste(event) {
    const pasted = event.clipboardData ? event.clipboardData.getData('text/plain') : '';
    if (pasted.split(/[\r\n]+/).filter(line => line.trim()).length < 2) return;
    const names = CK.split(pasted);
    event.preventDefault();
    if (!names.length) return;
    const before = ctx.getState().items;
    const result = addNames(names);
    if (!result) return;
    if (!finePointer.matches) els.field.blur(); // la tastiera del telefono coprirebbe quello che è arrivato, e l'avviso
    const message = CK.addedSpoken(result.items, result);
    if (message) undoable(before, message);
  }

  /** L'avviso di una modifica delle cose, con «Annulla»; `before` è l'elenco di prima, e quello di adesso è già salvato. */
  function undoable(before, message) {
    const after = ctx.getState().items;
    ctx.showToast(message, {
      action: 'Annulla',
      onAction: () => ctx.commitState({ items: CK.undo(ctx.getState().items, before, after) })
    });
  }

  /** Una delle solite rimessa in lista con un tocco: si vede dove è finita, e il lettore di schermo la dice. */
  function putUsual(items, id) {
    staying.delete(id);
    ctx.commitState({ items });
    if (rows.has(id)) M.flash(rows.get(id).row, 'is-new');
    say('Aggiunto: ' + CK.find(items, id).title);
  }

  function takeUsual(items, item) {
    ctx.commitState({ items });
    say('Tolto: ' + item.title);
  }

  /** Il pulsante premuto non c'è più: il fuoco resta nella pagina, così la tastiera non riparte dall'inizio. */
  function keepFocus() {
    const active = document.activeElement;
    if (active === document.body || active.closest('[hidden]')) ctx.root.focus({ preventScroll: true });
  }

  /** «Rimettile tutte» e «Togli le spuntate». */
  function change(next, message) {
    const before = ctx.getState().items;
    if (next === before) return;
    staying.clear();
    const saved = ctx.commitState({ items: next });
    keepFocus();
    if (saved) undoable(before, message);
  }

  function onReset() {
    const { items } = ctx.getState();
    change(CK.reset(items, shownId), CK.resetText(CK.ofList(items, shownId).got.length));
  }

  function onClear() {
    const { items } = ctx.getState();
    const { got } = CK.ofList(items, shownId);
    change(CK.remove(items, got.map(item => item.id)), CK.clearedText(got.length));
  }

  /* ---------- In «Tutte» ---------- */

  function card({ id, name, color, count, preview }) {
    const li = els.cardTemplate.content.firstElementChild.cloneNode(true);
    li.dataset.flip = 'tick-list:' + id;
    const button = li.firstElementChild;
    button.dataset.list = id;
    button.dataset.color = color;
    li.querySelector('.tick-card__name').textContent = name;
    li.querySelector('.tick-card__count').textContent = CK.countText(count);
    li.querySelector('.tick-card__preview').textContent = preview;
    return li;
  }

  function drawCards(lists) {
    const { items } = ctx.getState();
    const cards = lists.map(list => ({ list, open: CK.ofList(items, list.id).open })).filter(({ open }) => open.length)
      .map(({ list, open }) => ({ id: list.id, name: list.name, color: L.colorOf(list), count: open.length, preview: CK.preview(AI.inOrder(list, open)) }));
    els.lists.hidden = !cards.length;
    const signature = JSON.stringify(cards);
    if (signature === shownCards) return;
    shownCards = signature;
    els.cards.replaceChildren(...cards.map(card));
  }

  /* ---------- La domanda di Aura ---------- */

  /** Una lista nata prima, con un nome che di solito si spunta («Spesa»): la domanda, finché non si risponde. */
  function drawOffer(list) {
    const on = Boolean(list) && list.tick === undefined && CK.looksTick(list.name);
    els.offer.hidden = !on;
    if (!on) return;
    const { title, text } = CK.offerText(list.name, CK.switchEffect(ctx.getState(), list.id, true));
    els.offerTitle.textContent = title;
    els.offerText.textContent = text;
  }

  function answer(tick) {
    const list = ctx.shown();
    if (!list) return;
    const set = value => {
      const { name, color } = L.find(ctx.getState().lists, list.id) || list;
      return ctx.commitState({ lists: L.updateList(ctx.getState().lists, list.id, { name, color, tick: value }).lists });
    };
    const saved = set(tick);
    keepFocus();
    if (!saved) return;
    if (tick) ctx.showToast('Adesso «' + list.name + '» è da spuntare', { action: 'Annulla', onAction: () => set(undefined) });
    else ctx.showToast('Va bene. Se cambi idea, è nel foglio della lista', { duration: 4500 });
  }

  /* ---------- Il foglio di una cosa ---------- */

  function openItem(id) {
    const { items } = ctx.getState();
    const item = CK.find(items, id);
    if (!item) return;
    editingId = id;
    focusNext = null;
    els.name.value = item.title;
    els.memo.value = item.note || '';
    NoteUI.fillLinks(els.links, els.memo.value);
    setError('');
    aisle = AI.isKnown(item.aisle) ? item.aisle : null;
    aisleChosen = false;
    fold.close();
    els.habit.hidden = !US.isKnown(item);
    els.usual.checked = item.usual !== false;
    showHabit();
    pickList(item.list);
    ctx.setAutofocus(els.sheet, finePointer.matches ? els.name : els.heading);
    ctx.openSheet(els.sheet);
    ctx.showPart(els.sheet, null);
  }

  function setError(message) {
    els.error.textContent = message;
    els.error.hidden = !message;
    if (message) els.name.setAttribute('aria-invalid', 'true');
    else els.name.removeAttribute('aria-invalid');
  }

  /** Le liste in cui può stare; con una sola non c'è niente da scegliere. In una che non si spunta torna un'attività. */
  function pickList(id) {
    where = id;
    const { lists } = ctx.getState();
    if (!els.chips.childElementCount || els.chips.dataset.lists !== lists.map(list => list.id).join(' ')) {
      els.chips.dataset.lists = lists.map(list => list.id).join(' ');
      els.chips.replaceChildren(...lists.map(list => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'chip list-mark';
        button.dataset.pick = list.id;
        return button;
      }));
    }
    lists.forEach((list, i) => {
      const button = els.chips.children[i];
      button.textContent = list.name;
      button.dataset.color = L.colorOf(list);
      button.setAttribute('aria-pressed', String(list.id === id));
    });
    els.where.hidden = lists.length < 2;
    const list = L.find(lists, id);
    els.whereHint.textContent = list && !L.isTick(list) ? 'In «' + list.name + '» diventa un\'attività, senza un giorno.' : '';
    els.aisle.hidden = !(list && CK.byAisle(list));
    showAisle();
  }

  /** Il reparto della cosa nel foglio: quello scelto, o quello che dice Aura per il nome che c'è scritto. */
  const aisleNow = () => aisle || AI.guess(els.name.value);

  /** La riga «Reparto», con la sua icona, e la scelta premuta. */
  function showAisle() {
    const key = aisleNow();
    fold.show(AI.nameOf(key), aisle !== null);
    els.aisleIcon.setAttribute('href', iconOf(key));
    Array.from(els.aisleChips.children).forEach(button => button.setAttribute('aria-pressed', String(button.dataset.aisle === key)));
  }

  /** Sotto «Tra le solite cose»: ogni quanto torna, e che cosa cambia. */
  function showHabit() {
    const item = CK.find(ctx.getState().items, editingId);
    if (item) els.habitHint.textContent = US.hintText(item, els.usual.checked);
  }

  function onSave(event) {
    event.preventDefault();
    const id = editingId;
    if (!CK.cleanTitle(els.name.value)) {
      setError('Scrivi un nome.');
      els.name.focus();
      return;
    }
    const { items: before, lists } = ctx.getState();
    const item = CK.find(before, id);
    const next = CK.update(before, id, { title: els.name.value, note: els.memo.value, list: where, aisle: aisleChosen ? aisle : undefined, usual: els.usual.checked });
    const moved = Boolean(item) && item.list !== where;
    if (moved) staying.delete(id);
    const saved = next !== before && ctx.commitState({ items: next });
    ctx.closeSheet(els.sheet);
    if (!item) ctx.showToast('Questa cosa non c\'è più'); // tolta su un altro dispositivo
    if (!saved) return;
    const list = L.find(lists, where);
    const now = AI.of(CK.find(next, id));
    const text = moved ? 'Messa in «' + list.name + '»' : CK.byAisle(list) && now !== AI.of(item) ? AI.movedText(now) : 'Modifiche salvate';
    ctx.showToast(text, {
      action: 'Annulla',
      // In una lista che non si spunta è diventata un'attività, con lo stesso id: se ne va, e torna la cosa
      onAction: () => ctx.commitState({
        tasks: ctx.getState().tasks.filter(task => task.id !== id),
        items: CK.undo(ctx.getState().items, before, next)
      })
    });
  }

  function onDelete() {
    const { items } = ctx.getState();
    const item = CK.find(items, editingId);
    if (item) {
      const { row } = rows.get(item.id) || {};
      const all = Array.from((els.got.contains(row) ? els.got : els.root).querySelectorAll('.tick-row')); // anche di un altro reparto
      const at = all.indexOf(row);
      const near = at < 0 ? null : all[at + 1] || all[at - 1];
      focusNext = near ? near.dataset.item : '';
      staying.delete(item.id);
      change(CK.remove(items, [item.id]), 'Eliminato: ' + item.title);
    }
    ctx.closeSheet(els.sheet);
  }

  /** Dopo «Elimina» il pulsante che aveva aperto il foglio non c'è più: con la tastiera si riparte dalla riga accanto. */
  function onSheetClose() {
    const next = focusNext;
    focusNext = null;
    if (next === null) return;
    if (rows.has(next)) rows.get(next).box.focus({ preventScroll: true });
    else keepFocus();
  }

  /* ---------- Dette a parole (passo 16.3; js/spoken.js) ---------- */

  /**
   * Salva quello che hanno fatto uno o più ordini detti a parole. Quello che si vede si illumina, e quello spuntato passa
   * subito tra le spuntate. Restituisce { saved, undo }, con `undo` per tornare indietro (null se non c'è niente da annullare).
   */
  function keep(before, { items, lists }) {
    if (items === before.items && lists === before.lists) return { saved: true, undo: null };
    const old = new Set(before.items);
    const changed = items.filter(item => !old.has(item)).map(item => item.id);
    changed.forEach(id => staying.delete(id));
    noteText = '';
    const saved = ctx.commitState({ items, lists });
    if (saved && !before.tasks.length && !before.items.length) ctx.requestPersistence();
    changed.forEach(id => { if (rows.has(id)) M.flash(rows.get(id).row, 'is-new'); });
    const after = ctx.getState();
    return { saved, undo: saved ? () => ctx.commitState(SP.takeBack(ctx.getState(), before, after)) : null };
  }

  /** Fa un ordine (Aura.spoken.read). Restituisce { did, saved, undo }. */
  function obey(order) {
    const before = ctx.getState();
    const { did, ...next } = SP.apply(before, order, Date.now());
    return { did, ...keep(before, next) };
  }

  /**
   * Le frasi della casella, { id, text, at }: fa quelle che parlano di cose da spuntare, tutte con un salvataggio solo
   * (Aura.spoken.follow). Restituisce { done, left, saved, undo }.
   */
  function follow(phrases, takes) {
    const before = ctx.getState();
    const { state, done, left } = SP.follow(phrases, before, { now: Date.now(), takes });
    return { done, left, ...keep(before, state) };
  }

  /* ---------- Per app.js ---------- */

  /** Il campo, pronto per scrivere: dal pulsante «Aggiungi» del telefono. */
  function focusField() {
    els.field.focus();
  }

  /** Porta in vista una cosa della lista scelta, anche tra le spuntate (da «Cerca» o da «Mostra»). true se c'è. */
  function reveal(id) {
    const parts = rows.get(id);
    if (!shownId || !parts || !parts.row.isConnected) return false;
    if (els.got.contains(parts.row)) els.ticked.open = true;
    parts.row.scrollIntoView({ block: 'center' });
    M.flash(parts.row, 'is-new');
    return true;
  }

  /** Il fuoco della tastiera su una cosa. */
  function focusItem(id) {
    if (rows.has(id)) rows.get(id).box.focus({ preventScroll: true });
  }

  /**
   * `context`: getState, commitState, shown() (la lista scelta in Focus, o null), choose(id), root (la pagina, per le
   * animazioni), requestPersistence, showToast, vibrate, openSheet, closeSheet, setupSheet, setAutofocus e showPart.
   */
  function init(context) {
    ctx = context;
    rows.clear();
    staying.clear();
    aisles.clear();
    shownId = null;
    shownCards = '';
    Object.assign(els, {
      root: byId('tick'),
      title: byId('tick-title'),
      form: byId('tick-form'),
      field: byId('tick-field'),
      add: byId('tick-add'),
      note: byId('tick-note'),
      live: byId('tick-live'),
      open: byId('tick-open'),
      aisles: byId('tick-aisles'),
      aisleTemplate: byId('tick-aisle-template'),
      empty: byId('tick-empty'),
      emptyTitle: byId('tick-empty-title'),
      emptyText: byId('tick-empty-text'),
      ticked: byId('ticked'),
      count: byId('ticked-count'),
      got: byId('tick-got'),
      template: byId('tick-row-template'),
      lists: byId('tick-lists'),
      cards: byId('tick-cards'),
      cardTemplate: byId('tick-card-template'),
      offer: byId('tick-offer'),
      offerTitle: byId('tick-offer-title'),
      offerText: byId('tick-offer-text'),
      sheet: byId('tick-sheet'),
      form2: byId('tick-edit'),
      heading: byId('tick-sheet-title'),
      name: byId('tick-name'),
      error: byId('err-tick-name'),
      memo: byId('tick-memo'),
      links: byId('tick-links'),
      aisle: byId('tick-aisle'),
      aisleIcon: byId('tick-aisle-icon'),
      aisleChips: byId('tick-aisle-chips'),
      habit: byId('tick-habit'),
      usual: byId('tick-usual'),
      habitHint: byId('tick-habit-hint'),
      where: byId('tick-where'),
      chips: byId('tick-where-chips'),
      whereHint: byId('tick-where-hint')
    });
    els.form.addEventListener('submit', onAdd);
    els.field.addEventListener('paste', onPaste);
    els.add.addEventListener('mousedown', event => event.preventDefault()); // il fuoco, e la tastiera, restano nel campo
    [els.open, els.aisles, els.got].forEach(part => {
      part.addEventListener('change', onTick);
      part.addEventListener('focusout', onFocusOut);
      part.addEventListener('click', event => {
        const more = event.target.closest('.tick-row__more');
        if (more) openItem(more.closest('.tick-row').dataset.item);
      });
    });
    els.ticked.querySelector('summary').addEventListener('click', event => {
      event.preventDefault();
      els.got.dataset.flip = 'tick-got'; // si apre e si chiude tutto insieme; poi si muove ogni riga
      const before = M.snapshot(ctx.root);
      els.ticked.open = !els.ticked.open;
      M.play(ctx.root, before, { enterFrom: 'above', exit: 'up', toCollapsed: false });
      delete els.got.dataset.flip;
    });
    byId('tick-reset').addEventListener('click', onReset);
    byId('tick-clear').addEventListener('click', onClear);
    els.cards.addEventListener('click', event => {
      const button = event.target.closest('[data-list]');
      if (!button) return;
      ctx.choose(button.dataset.list);
      if (finePointer.matches) els.field.focus({ preventScroll: true }); // sul telefono la tastiera coprirebbe la lista
    });
    byId('tick-offer-yes').addEventListener('click', () => answer(true));
    byId('tick-offer-no').addEventListener('click', () => answer(false));
    els.form2.addEventListener('submit', onSave);
    els.name.addEventListener('input', () => {
      setError('');
      showAisle();
    });
    els.memo.addEventListener('input', () => NoteUI.fillLinks(els.links, els.memo.value));
    els.chips.addEventListener('click', event => {
      const button = event.target.closest('[data-pick]');
      if (button) pickList(button.dataset.pick);
    });
    fold = Aura.foldsUI.createFold(byId('tick-aisle-fold'));
    els.aisleChips.replaceChildren(...AI.AISLES.map(({ key, name }) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'chip';
      button.dataset.aisle = key;
      button.textContent = name;
      return button;
    }));
    els.aisleChips.addEventListener('click', event => {
      const button = event.target.closest('[data-aisle]');
      if (!button) return;
      aisle = AI.chosen(els.name.value, button.dataset.aisle);
      aisleChosen = true;
      showAisle();
    });
    els.usual.addEventListener('change', showHabit);
    byId('tick-delete').addEventListener('click', onDelete);
    ctx.setupSheet(els.sheet);
    els.sheet.addEventListener('close', onSheetClose);
    usualCtl = UsualUI.init({ getState: ctx.getState, shown: () => (L.isTick(ctx.shown()) ? ctx.shown() : null), root: ctx.root, put: putUsual, take: takeUsual });
    return { render, focusField, reveal, focusItem, obey, follow };
  }

  Aura.checklistUI = { init };
})(window.Aura = window.Aura || {});
