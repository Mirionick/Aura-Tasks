/*
 * Aura Tasks — più attività insieme (P-020, passo 20.2; specifica in docs/scegliere.md): la parte che tocca la pagina. Si comincia
 * da «Scegli più attività», in fondo a Focus e al giorno dell'Agenda (con la settimana, sul computer, nella riga in alto), oppure
 * con Ctrl (⌘ sul Mac) e un clic su una card.
 * Da lì un tocco su una card la sceglie, invece di aprirla, e una barra in basso dice quante sono e le completa, le sposta, le
 * mette in una lista o le elimina tutte insieme; poi si smette di scegliere, e l'avviso ha «Annulla».
 * Le card sono quelle di sempre, disegnate da app.js e da js/ui-agenda.js: dopo ogni disegno render() dà a quelle da fare
 * l'aspetto e il ruolo di una casella. La logica sta in js/pick.js, i giorni e il calendario del foglio in js/ui-days.js; con
 * init(), app.js passa lo stato, il salvataggio, la festa dei punti e i fogli.
 */
(function (Aura) {
  'use strict';

  const { utils, lists: LS, pick: PK, planner: PL, order: OR, daysUI: DU, motion: M } = Aura;

  const byId = id => document.getElementById(id);
  const MIN = 2; // da quante attività in su si propone di sceglierne più d'una, e di prenderle tutte
  const BAR_IN = 28; // px da cui sale la barra
  // Dove stanno le card di ogni scheda, nell'ordine in cui si vedono. Restano fuori le completate e «La tua giornata» (els.rest)
  const PLACES = {
    focus: ['sections'],
    agenda: ['wk', 'agenda-day-body', 'agenda-upcoming-list', 'agenda-unplanned-list']
  };
  const CARD = '.task[data-id]:not(.is-done), .wk-card[data-drag]'; // nella settimana del computer la card è tutta un pulsante
  const OTHERS = '.check, .task__later, .task__delete, .list-link, .plan-btn, [data-action="steps"]'; // intanto non rispondono

  let ctx = null;
  const els = {};
  let cal = null;       // il calendario di «Altro giorno», nel foglio (Aura.daysUI.calendar)
  let ids = null;       // gli id scelti, nell'ordine dei tocchi; null quando non si sta scegliendo
  let last = null;      // l'ultima toccata: da lì parte «Maiuscole» e un clic
  let opener = null;    // il pulsante da cui si è cominciato
  let unfolded = false; // com'era «Mostra le altre 5» di «In ritardo»: intanto si vedono tutte
  let heads = [];       // «Tutte» accanto ai titoli: [{ button, group, title }], con gli id della sezione
  let part = 'days';    // che cosa chiede il foglio: 'days' il giorno, 'lists' la lista

  const today = () => utils.todayISO();
  const idOf = card => card.dataset.id || card.dataset.drag;
  const faceOf = card => card.querySelector('.task__edit') || card; // quello che si tocca: copre tutta la card
  const active = () => ids !== null;
  const picked = () => {
    const { tasks } = ctx.getState();
    return ids.map(id => tasks.find(task => task.id === id)).filter(Boolean);
  };

  /** Le card che si possono scegliere nella scheda aperta. Durante il disegno di un'altra scheda sono quelle di questa. */
  function cards() {
    return (PLACES[ctx.activeTab()] || [])
      .flatMap(id => Array.from(byId(id).querySelectorAll(CARD)))
      .filter(card => ctx.canPick(idOf(card)) && !card.closest('[hidden]'));
  }

  /** La card toccata, se si può scegliere. */
  function cardFrom(target) {
    const card = target.closest(CARD);
    return card && cards().includes(card) ? card : null;
  }

  /* ---------- Disegno ---------- */

  /** Dopo ogni disegno delle card (js/ui-agenda.js, che viene per ultima): il modo di scegliere, o le righe da cui si comincia. */
  function render() {
    const all = cards();
    if (active()) {
      ids = PK.keep(ids, ctx.getState().tasks, all.map(idOf));
      if (!all.length) end(); // completate o eliminate altrove: non c'è più niente da scegliere
    }
    const on = active();
    document.body.classList.toggle('is-picking', on);
    heads.forEach(({ button }) => {
      button.parentElement.classList.remove('has-pick-all');
      button.remove();
    });
    heads = on ? drawHeads(all) : [];
    if (on) all.forEach(dress);
    els.rest.forEach(node => node.toggleAttribute('inert', on)); // non si scelgono: intanto non rispondono
    const offer = !on && all.length >= MIN;
    els.focusEntry.hidden = !offer || ctx.activeTab() !== 'focus';
    els.agendaEntry.hidden = !offer || ctx.activeTab() !== 'agenda';
    els.wideEntry.hidden = els.agendaEntry.hidden || els.week.hidden; // con la settimana il giorno, con la sua riga, non si vede
    ctx.cover(on && !ctx.isWide()); // sul telefono la barra sta al posto delle schede e di «Nuova attività»
    drawBar();
    if (els.sheet.open) {
      if (on && ids.length) drawSheet();
      else ctx.closeSheet(els.sheet);
    }
  }

  /** Una card come una casella: si sceglie toccandola ovunque, e il resto non risponde. */
  function dress(card) {
    const face = faceOf(card);
    face.setAttribute('role', 'checkbox');
    if (face !== card) {
      face.setAttribute('aria-label', PK.cardLabel(ctx.getState().tasks.find(task => task.id === idOf(card))));
      card.querySelectorAll(OTHERS).forEach(node => node.setAttribute('inert', ''));
    } else if (!card.querySelector('.pick-mark')) { // la card della settimana: il suo nome dice già tutto, e non ha una spunta
      card.setAttribute('aria-label', PK.weekLabel(card.getAttribute('aria-label')));
      card.append(els.markTemplate.content.firstElementChild.cloneNode(true));
    }
    mark(card);
  }

  function mark(card) {
    const on = ids.includes(idOf(card));
    card.classList.toggle('is-picked', on);
    faceOf(card).setAttribute('aria-checked', String(on));
  }

  /** «Tutte» accanto al titolo delle sezioni con almeno due attività da scegliere. */
  function drawHeads(all) {
    const groups = new Map();
    all.forEach(card => {
      const section = card.closest('.section');
      if (section) groups.set(section, (groups.get(section) || []).concat(idOf(card)));
    });
    return Array.from(groups).filter(([, group]) => group.length >= MIN).map(([section, group]) => {
      const header = section.querySelector('.section__header');
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'catchup-btn pick-all';
      button.addEventListener('click', () => change(PK.toggleAll(ids, group)));
      header.classList.add('has-pick-all');
      header.append(button);
      return { button, group, title: header.querySelector('.section__title').textContent };
    });
  }

  function drawBar() {
    const on = active();
    els.bar.setAttribute('aria-hidden', String(!on));
    if (!on) return;
    const chosen = picked();
    const text = PK.barText(chosen);
    if (els.count.textContent !== text) els.count.textContent = text; // annunciato solo quando cambia
    [els.done, els.move, els.list, els.remove].forEach(button => { button.disabled = !chosen.length; });
    els.list.hidden = !ctx.getState().lists.length;
    heads.forEach(({ button, group, title }) => {
      const words = PK.allText(ids, group);
      button.textContent = words;
      button.setAttribute('aria-label', words + ', ' + title);
    });
  }

  /** Cambia le scelte senza ridisegnare le liste. */
  function change(next, from = null) {
    ids = next;
    if (from) last = from;
    cards().forEach(mark);
    drawBar();
  }

  /* ---------- Cominciare e smettere ---------- */

  /** Si comincia: con una card già scelta (`id`), oppure con nessuna e da un pulsante (`button`). */
  function enter(id = null, button = null) {
    ids = id ? [id] : [];
    last = id;
    opener = button;
    unfolded = ctx.unfold(true);
    ctx.redraw();
    if (M.canAnimate()) M.shiftIn(els.inner, BAR_IN);
    // Il fuoco va su una card che si vede: da lì con Tab si raggiungono le altre, e il lettore di schermo ha già letto la barra
    const all = cards();
    const seen = card => {
      const { top, bottom } = card.getBoundingClientRect();
      return top >= 0 && bottom <= els.bar.getBoundingClientRect().top;
    };
    const card = all.find(item => idOf(item) === id) || all.find(seen) || all[0];
    if (card) faceOf(card).focus({ preventScroll: true });
  }

  function end() {
    ids = null;
    last = null;
    ctx.unfold(unfolded);
  }

  /**
   * Si smette senza fare niente: la ×, Esc, un'altra scheda. Se il fuoco era su una card ci resta, se era nella barra torna al
   * pulsante da cui si è cominciato; se era altrove, per esempio su una scheda, non si muove.
   */
  function leave() {
    if (!active()) return;
    const held = document.activeElement;
    const inside = ctx.root.contains(held) || els.bar.contains(held);
    const card = held && held.closest(CARD);
    const id = card && idOf(card);
    const button = opener;
    end();
    ctx.redraw();
    if (!inside) return;
    const again = id && cards().find(item => idOf(item) === id);
    if (again) faceOf(again).focus({ preventScroll: true });
    else if (button && button.getClientRects().length) button.focus({ preventScroll: true });
    else ctx.root.focus({ preventScroll: true });
  }

  /* ---------- Le azioni ---------- */

  /**
   * Salva quello che un'azione ha cambiato, smette di scegliere e lo dice, con «Annulla». Le card cambiate si illuminano dove
   * sono adesso. `delay` (ms): il tempo in cui il foglio si chiude, così si vedono andare al loro posto.
   */
  function finish({ tasks, step }, delay = 0) {
    if (!step) {
      ctx.showToast(PK.TEXTS.same); // sono già tutte lì: si continua a scegliere
      return;
    }
    const removed = step.kind === 'remove';
    end();
    if (!removed) ctx.highlight(changed(step));
    if (!ctx.commit(tasks, undefined, { delay })) return; // commit() l'ha già detto
    if (removed) ctx.toBin(step.changes.map(({ before, index }) => ({ task: before, index })));
    offerUndo(step, PK.doneText(step, { today: today(), lists: ctx.getState().lists }));
  }

  const changed = step => (step.kind === 'done' ? step.done : step.changes).map(({ id }) => id);

  function offerUndo(step, words, duration) {
    ctx.showToast(words.join(' · '), {
      action: 'Annulla',
      duration,
      onAction: () => {
        const back = PK.revert(ctx.stateWith(changed(step)), step, Date.now());
        ctx.highlight(changed(step));
        ctx.commit(back.tasks, back.stats);
      }
    });
  }

  /** «Fatte»: punti, festa e avviso come la spunta (app.js), una volta sola per tutte. */
  function onDone() {
    const chosen = ids;
    const from = els.done.getBoundingClientRect();
    end();
    const result = ctx.complete(chosen, from);
    if (!result) ctx.redraw();
    else offerUndo(result.step, PK.doneText(result.step, result), result.duration);
  }

  const onRemove = () => finish(PK.remove(ctx.getState().tasks, ids));

  /** Dal foglio: si chiude, e le card si muovono quando la pagina si vede di nuovo. */
  function fromSheet(result) {
    ctx.closeSheet(els.sheet);
    finish(result, M.ms('exit'));
  }
  const moveTo = date => fromSheet(PK.move(ctx.getState().tasks, ids, date, Date.now()));
  const putIn = list => fromSheet(PK.setList(ctx.getState().tasks, ids, list));
  /** «In cima»: nell'ordine in cui sono state scelte. */
  const putFirst = () => fromSheet(OR.top(ctx.getState().tasks, ids, Date.now()));

  /* ---------- Il foglio: in che giorno, o in quale lista ---------- */

  function openSheet(which) {
    part = which;
    cal.close();
    drawSheet();
    ctx.setAutofocus(els.sheet, els.title);
    ctx.openSheet(els.sheet);
    els.body.scrollTop = 0;
  }

  function drawSheet() {
    els.title.textContent = PK.sheetTitle(part, ids.length);
    els.days.hidden = part !== 'days';
    els.lists.hidden = part !== 'lists';
    els.foot.hidden = !cal.isOpen();
    if (part === 'days') drawDays();
    else drawLists();
  }

  function drawDays() {
    els.answers.hidden = cal.isOpen();
    els.cal.hidden = !cal.isOpen();
    if (cal.isOpen()) {
      cal.draw();
      return;
    }
    const first = OR.topNote(picked(), today());
    els.top.hidden = !first;
    els.top.querySelector('.catchup-answer__note').textContent = first;
    const choices = PL.dayChoices(ctx.getState().tasks, today());
    els.dayButtons.forEach((button, i) => DU.fillDay(button, choices[i], today(), choices[i] && choices[i].spoken));
    const { text, note } = PK.noDay(picked());
    els.none.hidden = !text;
    DU.write(els.none, text, note);
  }

  /** Una riga per lista, con quello che ha da fare, e in fondo «Nessuna lista». Dove sono già tutte c'è la spunta. */
  function drawLists() {
    const { lists, tasks, items } = ctx.getState();
    const counts = LS.openCounts(lists, tasks, items);
    const chosen = picked();
    const focused = els.lists.contains(document.activeElement) ? document.activeElement.dataset.list : null;
    els.lists.replaceChildren(...lists.concat(null).map(list => {
      const row = els.rowTemplate.content.firstElementChild.cloneNode(true);
      const button = row.firstElementChild;
      const id = list ? list.id : null;
      const here = chosen.every(task => (LS.ofTask(lists, task) || { id: null }).id === id);
      button.dataset.list = id || '';
      if (list) button.dataset.color = LS.colorOf(list);
      row.querySelector('.setting__name').textContent = list ? list.name : 'Nessuna lista';
      row.querySelector('.setting__state').textContent = list ? LS.countText(counts.get(list.id), LS.isTick(list)) : '';
      row.querySelector('.pick-list__here').hidden = !here;
      return row;
    }));
    if (focused !== null) {
      const again = Array.from(els.lists.querySelectorAll('button')).find(button => button.dataset.list === focused);
      if (again) again.focus({ preventScroll: true });
    }
  }

  function openCalendar() {
    cal.open();
    drawSheet();
    cal.focusDay({ preventScroll: true });
  }

  function closeCalendar() {
    cal.close();
    drawSheet();
    els.other.focus({ preventScroll: true });
  }

  /* ---------- Tocchi e tasti ---------- */

  /**
   * Un tocco su una card la sceglie, prima che la card risponda come al solito. Sul computer Ctrl (⌘) e un clic cominciano con
   * quella; poi con le Maiuscole si prendono anche tutte quelle in mezzo.
   */
  function onClick(event) {
    const starts = event.ctrlKey || event.metaKey;
    if (!active() && !starts) return;
    const card = cardFrom(event.target);
    if (!card) return;
    event.preventDefault();
    event.stopPropagation();
    const id = idOf(card);
    if (!active()) enter(id);
    else if (event.shiftKey && last) change(PK.range(ids, cards().map(idOf), last, id), id);
    else change(PK.toggle(ids, id), id);
  }

  /** Con le Maiuscole un clic del mouse selezionerebbe il testo in mezzo. */
  function onMouseDown(event) {
    if (active() && event.shiftKey && cardFrom(event.target)) event.preventDefault();
  }

  /** Esc smette; Ctrl+A (⌘A) le prende tutte. Con un foglio aperto, o scrivendo in un campo, i tasti restano i loro. */
  function onKey(event) {
    if (!active() || event.defaultPrevented || document.querySelector('dialog[open]')) return;
    if (event.target.closest && event.target.closest('input, textarea, select')) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      leave();
    } else if ((event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey && event.key.toLowerCase() === 'a') {
      event.preventDefault();
      change(PK.toggleAll(ids, cards().map(idOf)));
    }
  }

  /* ---------- Avvio ---------- */

  /**
   * `context`: { root (#main), getState, stateWith, activeTab, isWide, canPick(id), unfold(si) → com'era (le altre di «In
   * ritardo»), cover(si) (le schede e «Nuova attività» stanno sotto la barra), redraw() (ridisegna con il movimento), commit,
   * complete(ids, da) → { step, praise, duration } o null, highlight(ids), toBin(eliminate), showToast, openSheet, closeSheet,
   * setupSheet, setAutofocus }.
   */
  function init(context) {
    ctx = context;
    [
      'focusEntry:focus-pick', 'agendaEntry:agenda-pick', 'wideEntry:wide-pick', 'week:wk', 'markTemplate:pick-mark-template',
      'bar:pick-bar', 'inner:pick-inner', 'count:pick-count', 'close:pick-close', 'done:pick-done', 'move:pick-move', 'list:pick-list',
      'remove:pick-remove', 'sheet:pick-sheet', 'title:pick-title', 'body:pick-body', 'days:pick-days', 'answers:pick-answers',
      'top:pick-top', 'other:pick-other', 'none:pick-none', 'cal:pick-cal', 'month:pick-month', 'prev:pick-prev', 'next:pick-next',
      'grid:pick-grid', 'lists:pick-lists', 'rowTemplate:pick-list-template', 'foot:pick-foot', 'back:pick-back'
    ].forEach(pair => {
      const [key, id] = pair.split(':');
      els[key] = byId(id);
    });
    els.rest = [byId('completed'), byId('day-side')];
    // I sette giorni: nella pagina ce n'è uno
    const day = els.answers.querySelector('[data-day]');
    els.dayButtons = [day].concat(Array.from({ length: 6 }, () => day.cloneNode(true)));
    day.after(...els.dayButtons.slice(1));
    cal = DU.calendar({ month: els.month, prev: els.prev, next: els.next, grid: els.grid }, { getState: ctx.getState, today, pick: moveTo });

    [els.focusEntry, els.agendaEntry, els.wideEntry].forEach(entry => {
      const button = entry.matches('button') ? entry : entry.querySelector('button');
      button.addEventListener('click', () => enter(null, button));
    });
    ctx.root.addEventListener('click', onClick, true);
    ctx.root.addEventListener('mousedown', onMouseDown, true);
    window.addEventListener('keydown', onKey);
    els.close.addEventListener('click', leave);
    els.done.addEventListener('click', onDone);
    els.remove.addEventListener('click', onRemove);
    els.move.addEventListener('click', () => openSheet('days'));
    els.list.addEventListener('click', () => openSheet('lists'));

    ctx.setupSheet(els.sheet, { onCancel: () => (cal.isOpen() ? closeCalendar() : ctx.closeSheet(els.sheet)) });
    // Fatta la scelta la barra non c'è più, e il fuoco non può tornare al suo pulsante: resta nella pagina
    els.sheet.addEventListener('close', () => {
      if (!active() && document.activeElement === document.body) ctx.root.focus({ preventScroll: true });
    });
    els.dayButtons.forEach(button => button.addEventListener('click', () => moveTo(button.dataset.date)));
    els.top.addEventListener('click', putFirst);
    els.none.addEventListener('click', () => moveTo(null));
    els.other.addEventListener('click', openCalendar);
    els.back.addEventListener('click', closeCalendar);
    els.lists.addEventListener('click', event => {
      const button = event.target.closest('button');
      if (button) putIn(button.dataset.list || null);
    });
    return { active, render, leave };
  }

  Aura.pickUI = { init };
})(window.Aura = window.Aura || {});
