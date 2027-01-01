/*
 * Aura Tasks — scheda Agenda a calendario (P-003, passo 3.2; vedi docs/tre-modalita.md, «Agenda a calendario»).
 * Il calendario del mese (o della settimana del giorno scelto) con i puntini; sotto, il giorno scelto con «In giornata» e
 * «Con orario» (spazi liberi con il «+», linea dell'ora, sovrapposizioni) e le attività che si ripetono e tornano quel
 * giorno («Torna: …», P-005 passo 5.3), «Prossimi giorni» diviso per giorno (P-012, passo 12.4) e «Da pianificare» con
 * «Metti a…» e, da due attività in su, «Pianificale» (P-015, passo 15.2): il foglio sta in js/ui-catchup.js.
 * Sul computer, con la finestra larga (P-007, passo 7.1), anche «La tua giornata» accanto alla lista di Focus: le ore di
 * oggi, disegnate allo stesso modo (vedi docs/computer.md). Lì l'Agenda ha anche «Mese | Settimana»: con «Mese», «Da
 * pianificare» sta sotto il calendario; con «Settimana» i sette giorni stanno uno accanto all'altro. Con il mouse le card
 * si portano su un altro giorno o su «Da pianificare» (passo 7.2; il gesto sta in js/ui-drag.js), e su una lista della barra
 * laterale (P-013, passo 13.2). Con la tastiera, ← e → vanno al giorno (o alla settimana) prima e dopo e T a oggi (passo
 * 7.3: `step()` e `goToday()`, che chiama js/ui-computer.js).
 * Con una lista scelta (`ctx.shownList()`, passo 13.2) la scheda mostra solo le sue attività, e in fondo al giorno si dice
 * quante restano fuori; «La tua giornata» e «Organizza» restano con tutte: una giornata è una sola.
 * Tocca la pagina come app.js, che con init() gli passa quello che serve: stato, commit, card, avvisi, foglio «Nuova attività»,
 * preferenze. La logica sta in js/agenda.js; qui solo disegno, gesti e movimenti (Aura.motion, solo transform e opacity).
 */
(function (Aura) {
  'use strict';

  const { utils, vacation: V, deadline: DL, tasks: T, lists: L, agenda: A, planner: PL, order: OR, motion: M, repeat: R, dragUI: D } = Aura;

  const byId = id => document.getElementById(id);
  const SVG = 'http://www.w3.org/2000/svg';
  // Scorrimento di lato sul calendario: almeno 40 px, e 1,3 volte più in orizzontale che in verticale. Il tocco che arriva
  // subito dopo (lo stesso dito) non sceglie un giorno: si ignora per 400 ms.
  const SWIPE = { min: 40, ratio: 1.3, clickMs: 400 };
  const SLIDE = 40; // px: il mese (o la settimana) nuovo entra dalla parte verso cui si va
  const KEY_STEPS = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }; // frecce della tastiera tra i giorni

  let ctx = null;
  const els = {};
  // Stato della scheda: vista del telefono (prefs.agendaView), vista del computer (`wide`, prefs.agendaWideView: «Mese» o
  // «Settimana»), mese mostrato, giorno scelto e il giorno di oggi all'ultimo disegno. Con la settimana sul computer il giorno
  // scelto dice solo quale settimana si vede.
  const view = { mode: 'month', wide: 'month', month: null, selected: null, today: null };
  let shownSchedule = ''; // impronta delle righe di «Con orario» disegnate: ogni minuto si ridisegnano solo se cambiano
  let shownSide = '';     // la stessa impronta per «La tua giornata» (sul computer)
  let sideDay = null;     // il giorno di «La tua giornata»: oggi, all'ultimo disegno
  // Davanti alle chiavi data-flip di «La tua giornata»: la stessa attività sta anche nella lista di Focus, e due chiavi
  // uguali farebbero scivolare la card sbagliata (js/motion.js le cerca per chiave)
  const SIDE = 'side:';
  let swipe = null;       // dove si è appoggiato il dito sul calendario: { x, y }
  let swipedAt = 0;       // quando è finito l'ultimo scorrimento di lato
  let dragCtl = null;     // trascinare con il mouse (js/ui-drag.js)
  let landedId = null;    // attività appena lasciata su un altro giorno, o cercata: nella settimana la sua card ha il bagliore
  // Davanti alle chiavi data-flip della settimana: la stessa attività ha una card anche nel giorno scelto (nascosto) e in Focus
  const WEEK = 'wk:';

  /** La vista del calendario: sul computer «Mese» ha sempre tutto il mese (la maniglia non c'è); sul telefono la scelta. */
  const calMode = () => (ctx.wideLayout() ? 'month' : view.mode);
  /** true se si vede la settimana su sette colonne: sul computer, con «Settimana». */
  const weekOn = () => view.wide === 'week' && ctx.wideLayout();

  /* ---------- Disegno ---------- */

  /** Tutta la scheda, adesso `now` (Date). La chiama render() di app.js, dentro commit() (così le card scivolano). */
  function render(now) {
    draw(now);
    redrawn();
  }

  /**
   * Dopo ogni disegno delle card, anche quando l'Agenda aspetta il suo (renderAgenda() di app.js): quella che si sta spostando
   * ritrova il suo posto, e si rivede chi si può scegliere.
   */
  function redrawn() {
    if (dragCtl) dragCtl.refresh();
    ctx.drawn();
  }

  /** Il disegno e basta. */
  function draw(now) {
    const today = utils.toISODate(now);
    if (view.today !== today) {
      // Primo disegno, oppure è cambiato il giorno (mezzanotte, ritorno nell'app): chi guardava oggi resta su oggi.
      if (!view.selected || view.selected === view.today) {
        view.selected = today;
        view.month = A.monthOf(today);
      }
      view.today = today;
    }
    const { lists, tasks } = ctx.getState();
    const list = ctx.shownList();
    const mine = L.only(tasks, list);
    const allReturns = A.returnsByDay(tasks, today);
    const returns = list ? A.returnsByDay(mine, today) : allReturns;
    const week = weekOn();
    renderBar(today, week, lists.length > 0);
    // Con la settimana il calendario, il giorno scelto e «Prossimi giorni» non si vedono e non si disegnano
    els.tab.classList.toggle('is-week', week);
    els.cal.hidden = week;
    els.day.hidden = week;
    els.week.hidden = !week;
    placeUnplanned(ctx.wideLayout() && !week);
    if (week) {
      renderWeek(mine, now, today, returns, list);
      els.upcoming.hidden = true;
      if (els.upcomingList.firstChild) els.upcomingList.replaceChildren();
      renderWeekUnplanned(mine, now);
    } else {
      if (els.week.firstChild) els.week.replaceChildren();
      renderCalendar(mine, today, returns, list);
      renderDay(tasks, now, today, returns, list);
      renderUpcoming(mine, now, today);
      renderUnplanned(mine, now, today);
    }
    renderRest(tasks, today, week, list);
    renderSide(tasks, now, today, allReturns);
    landedId = null;
  }

  /** In fondo al giorno, o alla settimana: quante delle sue attività non sono nella lista scelta. */
  function renderRest(tasks, today, week, list) {
    const days = week ? A.weekOf(view.selected) : [view.selected];
    const when = week ? 'di questa settimana' : view.selected === today ? 'di oggi' : 'di questo giorno';
    ctx.showRest(L.restText(A.outside(tasks, days, today, list), list, when));
  }

  /** I giorni di vacanza (P-018, passo 18.3), per la striscia nel calendario e le righe dei giorni. */
  const restDays = () => V.restDays(V.listOf(ctx.getState().stats));

  function renderCalendar(tasks, today, returns, list) {
    const cal = A.calendar(tasks, { ...view, mode: calMode() }, today, returns, restDays());
    const title = A.monthTitle(cal.month);
    if (els.month.textContent !== title) els.month.textContent = title; // annunciato (aria-live) solo quando cambia
    const focused = els.grid.contains(document.activeElement) ? document.activeElement.dataset.date : null;
    const fragment = document.createDocumentFragment();
    cal.rows.forEach(row => row.forEach(cell => fragment.appendChild(cell ? dayButton(cell, today, list) : blankCell())));
    els.grid.replaceChildren(fragment);
    // Con Tab si raggiunge un giorno solo (quello scelto); con le frecce si va agli altri.
    const buttons = Array.from(els.grid.querySelectorAll('.cal__day'));
    const current = buttons.find(button => button.dataset.date === view.selected) || buttons[0];
    if (current) current.tabIndex = 0;
    const again = focused && buttons.find(button => button.dataset.date === focused);
    if (again) {
      buttons.forEach(button => { button.tabIndex = button === again ? 0 : -1; });
      again.focus({ preventScroll: true }); // il giorno toccato è stato ridisegnato: il fuoco resta lì
    }

    const week = calMode() === 'week';
    els.cal.classList.toggle('is-week', week);
    els.today.hidden = view.selected === today && view.month === A.monthOf(today);
    els.handle.setAttribute('aria-expanded', String(!week));
    els.handleText.textContent = week ? 'Tutto il mese' : 'Solo la settimana';
    els.prev.setAttribute('aria-label', week ? 'Settimana prima' : 'Mese prima');
    els.next.setAttribute('aria-label', week ? 'Settimana dopo' : 'Mese dopo');
  }

  /** Un giorno del calendario, con i suoi puntini; serve anche al calendario di «Altro giorno» (js/ui-catchup.js). */
  function dayButton(cell, today, list) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'cal__day' + (cell.isToday ? ' is-today' : '') + (cell.isSelected ? ' is-selected' : '') + (cell.isPast ? ' is-past' : '');
    if (cell.rest) button.className += ' is-rest' + (cell.rest.first ? ' is-first' : '') + (cell.rest.last ? ' is-last' : '');
    button.dataset.date = cell.date;
    button.tabIndex = -1;
    button.setAttribute('aria-pressed', String(cell.isSelected));
    button.setAttribute('aria-label', A.cellLabel(cell, today, list));
    const number = document.createElement('span');
    number.className = 'cal__num';
    number.textContent = cell.day;
    const dots = document.createElement('span');
    dots.className = 'cal__dots';
    cell.dots.forEach(kind => {
      const dot = document.createElement('span');
      dot.className = 'cal__dot cal__dot--' + kind;
      dots.appendChild(dot);
    });
    if (cell.due) {
      // Scade qualcosa che si fa in un altro giorno: un rombo, uno solo
      const mark = document.createElement('span');
      mark.className = 'cal__dot cal__dot--due';
      dots.appendChild(mark);
    }
    if (cell.returns) {
      // Un'attività che si ripete torna quel giorno: un cerchietto vuoto, uno solo, dopo i puntini delle attività vere
      const ring = document.createElement('span');
      ring.className = 'cal__dot cal__dot--repeat';
      dots.appendChild(ring);
    }
    button.append(number, dots);
    return button;
  }

  /** La card di un'attività: con una lista scelta senza il suo nome, perché sono tutte sue. */
  const card = (task, now, options = {}) => ctx.buildTask(task, now, { showList: !ctx.shownList(), ...options });

  /** Un giorno di un altro mese, nella griglia del mese: resta vuoto. */
  function blankCell() {
    const blank = document.createElement('span');
    blank.className = 'cal__blank';
    blank.setAttribute('aria-hidden', 'true');
    return blank;
  }

  /**
   * I blocchi di un giorno: «In giornata» e «Con orario», oppure la frase del giorno libero; sotto, quelle che scadono quel
   * giorno e quelle che si ripetono e ci tornano (`returns`, da A.returnsByDay()). Con una lista scelta (`list`) solo le sue, ma le
   * sovrapposizioni si guardano su tutte. Restituisce { info, blocks, rows }.
   */
  function dayBlocks(tasks, day, now, today, returns, list) {
    const whole = A.dayTasks(tasks, day, today);
    const info = list ? A.dayTasks(L.only(tasks, list), day, today) : whole;
    const isEmpty = !info.untimed.length && !info.timed.length;
    const blocks = [];
    let rows = [];
    // «Organizza» (P-008, passo 8.1): solo oggi o in un giorno che viene, e se c'è qualcosa da mettere in fila. Sta accanto
    // a «In giornata»; oggi, quando da mettere in fila ci sono solo attività in ritardo, accanto a «Con orario» o, nel
    // giorno libero, sopra la sua frase, con il titolo «In giornata». Mette in fila tutte le attività del giorno, anche con
    // una lista scelta; se di quella lista non ce n'è nessuna, il pulsante non c'è
    let action = day >= today && !(list && isEmpty) ? ctx.organizeButton(day, now) : null;
    if (isEmpty) {
      const empty = document.createElement('p');
      empty.className = 'day__empty';
      empty.dataset.flip = 'day:empty';
      empty.textContent = A.emptyText(day, today, list);
      blocks.push(action ? group('In giornata', 'untimed', empty, action) : empty);
    }
    if (info.untimed.length) {
      const items = document.createElement('ul');
      items.setAttribute('role', 'list');
      items.className = 'task-list';
      items.dataset.order = day; // qui l'ordine si sceglie (P-020, passo 20.3)
      items.dataset.loose = '';
      info.untimed.forEach(task => items.appendChild(card(task, now)));
      blocks.push(group('In giornata', 'untimed', items, action));
      action = null;
    }
    if (info.timed.length) {
      rows = A.schedule(whole.timed, day, now, list);
      blocks.push(group('Con orario', 'timed', scheduleList(rows, now), action));
    }
    const due = A.dueOn(list ? L.only(tasks, list) : tasks, day);
    if (due.length) blocks.push(dueBlock(due, today));
    const back = returns[day] || [];
    if (back.length) blocks.push(returnBlock(back, today));
    return { info, blocks, rows };
  }

  /** Le righe di A.schedule(), in un elenco. `options` sono quelle delle card (ctx.buildTask). */
  function scheduleList(rows, now, options) {
    const list = document.createElement('ol');
    list.setAttribute('role', 'list');
    list.className = 'sched';
    rows.forEach(row => list.appendChild(scheduleRow(row, now, options)));
    return list;
  }

  /** Il giorno scelto: titolo, numeri e i blocchi del giorno (dayBlocks). */
  function renderDay(tasks, now, today, returns, list) {
    const spot = focusSpot(els.dayBody);
    const day = view.selected;
    const { info, blocks, rows } = dayBlocks(tasks, day, now, today, returns, list);
    els.day.dataset.dropDay = day; // una card si può lasciare qui, anche se il giorno è libero
    els.dayTitle.textContent = A.dayTitle(day, today);
    els.dayInfo.textContent = A.joinTight(A.dayInfo(info, restDays().has(day)).split(' · ')); // con il testo grande può andare a capo
    els.dayBody.replaceChildren(...blocks);
    els.send.hidden = !els.dayBody.querySelector('.task, .returns__row'); // «Invia la giornata», se c'è qualcosa
    shownSchedule = scheduleKey(rows);
    restoreFocus(els.dayBody, spot);
  }

  /**
   * «La tua giornata» (P-007, passo 7.1): sul computer, accanto alla lista di Focus, le ore di oggi, qualunque giorno sia
   * scelto nel calendario e qualunque lista si veda (P-013, passo 13.2). Si disegna solo con la disposizione larga
   * (`ctx.isWide()`); altrimenti resta nascosta e vuota, e non costa niente.
   */
  function renderSide(tasks, now, today, returns) {
    const on = ctx.isWide();
    els.side.hidden = !on;
    if (!on) {
      if (els.sideBody.firstChild) els.sideBody.replaceChildren();
      shownSide = '';
      sideDay = null;
      return;
    }
    const spot = focusSpot(els.sideBody);
    const { info, blocks, rows } = sideBlocks(tasks, now, today, returns);
    els.sideInfo.textContent = A.timedInfo(info);
    els.sideBody.replaceChildren(...blocks);
    shownSide = scheduleKey(rows);
    sideDay = today;
    restoreFocus(els.sideBody, spot);
  }

  /**
   * I blocchi di «La tua giornata» (P-012, passo 12.4). Le attività di oggi senza ora sono già nella lista accanto: qui
   * stanno in una riga sola, con «Organizza», così le ore cominciano subito sotto. Poi le righe di «Con orario» (o una
   * frase, se niente ha un'ora) e le attività che si ripetono e tornano oggi.
   */
  function sideBlocks(tasks, now, today, returns) {
    const info = A.dayTasks(tasks, today, today);
    const blocks = [];
    let rows = [];
    const action = ctx.organizeButton(today, now, { inHeader: false });
    const loose = A.looseText(info, Boolean(action), ctx.shownList());
    if (loose) blocks.push(looseRow(loose, action));
    if (info.timed.length) {
      rows = A.schedule(info.timed, today, now);
      const list = scheduleList(rows, now, { showList: true }); // qui le liste ci sono sempre tutte
      list.classList.add('day__block');
      list.dataset.flip = 'day:timed';
      list.setAttribute('aria-label', 'Con orario');
      blocks.push(list);
    } else {
      const empty = document.createElement('p');
      empty.className = 'day__block day__empty';
      empty.dataset.flip = 'day:empty';
      empty.textContent = A.noHoursText(info.untimed.length > 0, Boolean(action), today);
      blocks.push(empty);
    }
    const back = returns[today] || [];
    if (back.length) blocks.push(returnBlock(back, today));
    blocks.forEach(block => [block].concat(Array.from(block.querySelectorAll('[data-flip]'))).forEach(el => {
      if (el.dataset.flip) el.dataset.flip = SIDE + el.dataset.flip;
    }));
    return { info, blocks, rows };
  }

  /** La riga delle attività senza ora: quante sono, quanto durano, dove stanno e, se può metterle in fila, «Organizza». */
  function looseRow({ title, text }, action) {
    const row = document.createElement('div');
    row.className = 'day__block day__loose';
    row.dataset.flip = 'day:loose';
    const words = document.createElement('p');
    words.className = 'day__loose-words';
    const name = document.createElement('span');
    name.className = 'day__loose-title';
    name.textContent = title;
    const more = document.createElement('span');
    more.className = 'day__loose-text';
    more.textContent = text;
    words.append(name, ' ', more);
    row.appendChild(words);
    if (action) row.appendChild(action);
    return row;
  }

  /**
   * Solo «La tua giornata», adesso: quando la finestra si allarga o si stringe, e subito dopo il primo disegno della pagina
   * (app.js la disegna lì, non prima: all'apertura la lista arriva sullo schermo senza aspettarla).
   */
  function refreshSide() {
    const now = new Date();
    const today = utils.toISODate(now);
    const tasks = ctx.getState().tasks;
    // Con la finestra stretta renderSide() la lascia vuota: le ripetizioni che tornano si contano solo se serve
    renderSide(tasks, now, today, ctx.isWide() ? A.returnsByDay(tasks, today) : {});
  }

  /* ---------- La settimana sul computer (P-007, passo 7.2) ---------- */

  /**
   * La barra in cima all'Agenda, sul computer: «Mese | Settimana»; con la settimana anche il suo titolo («7 – 13 dicembre»,
   * annunciato quando cambia), «Oggi» (se la settimana non è questa) e le frecce.
   */
  function renderBar(today, week, hasLists) {
    els.viewMonth.setAttribute('aria-pressed', String(view.wide !== 'week'));
    els.viewWeek.setAttribute('aria-pressed', String(view.wide === 'week'));
    els.wkTitle.hidden = !week;
    els.wkNav.hidden = !week;
    els.monthHint.hidden = week;
    els.monthHint.textContent = 'Trascina un\'attività su un giorno' + (hasLists ? ' o su una lista.' : ' del calendario.');
    if (!week) return;
    const title = A.weekTitle(view.selected, today);
    if (els.wkTitle.textContent !== title) els.wkTitle.textContent = title;
    els.wkToday.hidden = A.mondayOf(view.selected) === A.mondayOf(today);
  }

  /** I sette giorni della settimana del giorno scelto, uno accanto all'altro. */
  function renderWeek(tasks, now, today, returns, list) {
    const spot = focusSpot(els.week);
    const resting = restDays();
    const column = day => weekColumn(day, now, today, list, resting.has(day.date));
    els.week.replaceChildren(...A.weekColumns(tasks, view.selected, today, returns).map(column));
    restoreFocus(els.week, spot);
  }

  /**
   * Una colonna: il giorno («Gio 10», per il lettore di schermo «Giovedì 10 dicembre, oggi»), i suoi numeri, le card delle
   * attività, le righe «Scade: …» e «Torna: …» e, da oggi in poi, «Aggiungi». Ci si lascia una card trascinata (data-drop-day).
   */
  function weekColumn(column, now, today, list, resting) {
    const col = document.createElement('section');
    col.className = 'wk-col' + (column.isToday ? ' is-today' : '') + (column.isPast ? ' is-past' : '');
    col.dataset.dropDay = column.date;
    const head = document.createElement('h3');
    head.className = 'wk-col__head';
    const seen = document.createElement('span');
    seen.className = 'wk-col__day';
    seen.setAttribute('aria-hidden', 'true');
    const name = document.createElement('span');
    name.className = 'wk-col__name';
    name.textContent = A.weekdayName(column.date);
    const number = document.createElement('span');
    number.className = 'wk-col__num';
    number.textContent = Number(column.date.slice(8));
    seen.append(name, number);
    const spoken = document.createElement('span');
    spoken.className = 'sr-only';
    spoken.textContent = A.columnLabel(column.date, today);
    head.append(seen, spoken);
    const info = document.createElement('p');
    info.className = 'wk-col__info';
    info.textContent = A.columnInfo(column.info, column.date, today, list, resting);
    col.append(head, info);
    if (column.tasks.length || column.due.length || column.returns.length) {
      const items = document.createElement('ul');
      items.setAttribute('role', 'list');
      items.className = 'wk-list';
      column.tasks.forEach(task => items.appendChild(weekItem(task, now)));
      column.due.forEach(task => items.appendChild(weekDue(task, column.date, today)));
      column.returns.forEach(task => items.appendChild(weekReturn(task, column.date, today)));
      col.appendChild(items);
    }
    if (!column.isPast) {
      // La chiave sta sul contenitore: il fuoco sul pulsante si ritrova dopo un ridisegno (focusSpot), e scivola con le card
      const foot = document.createElement('div');
      foot.className = 'wk-col__foot';
      foot.dataset.flip = WEEK + 'add:' + column.date;
      const add = document.createElement('button');
      add.type = 'button';
      add.className = 'wk-add';
      add.dataset.addDay = column.date;
      add.setAttribute('aria-label', A.addLabel(column.date, today));
      const text = document.createElement('span');
      text.textContent = 'Aggiungi';
      add.append(icon('i-plus'), text);
      foot.appendChild(add);
      col.appendChild(foot);
    }
    return col;
  }

  /** La card di un'attività nella settimana: un pulsante che apre la modifica; se è da fare, si trascina con il mouse. */
  function weekItem(task, now) {
    const li = document.createElement('li');
    li.dataset.flip = WEEK + 'task:' + task.id;
    const card = weekCard(task, now, 'button');
    card.dataset.openTask = task.id;
    if (!task.done) card.dataset.drag = task.id;
    if (task.id === landedId) card.classList.add('is-landed');
    li.appendChild(card);
    return li;
  }

  /**
   * L'interno della card: l'ora (rossa se è passata o se il giorno è passato), il titolo e «1 h 30 min · Alta», con ↻ se si
   * ripete; sotto, la lista (P-013), con il suo colore, se non è quella scelta: allora la hanno tutte. `tag` 'button' per la
   * settimana, 'div' per la card che segue il mouse (js/ui-drag.js).
   */
  function weekCard(task, now, tag) {
    const its = L.ofTask(ctx.getState().lists, task);
    const list = its === ctx.shownList() ? null : its;
    const info = A.weekCard(task, now, list ? list.name : '');
    const card = document.createElement(tag);
    if (tag === 'button') {
      card.type = 'button';
      card.setAttribute('aria-label', info.label);
    }
    card.className = 'wk-card' + (task.done ? ' is-done' : '') + (info.late ? ' is-late' : '') + (info.overdue ? ' is-overdue' : '');
    if (info.time) {
      const time = document.createElement('span');
      time.className = 'wk-card__time';
      time.textContent = info.time;
      card.appendChild(time);
    }
    const title = document.createElement('span');
    title.className = 'wk-card__title';
    title.textContent = task.title;
    const meta = document.createElement('span');
    meta.className = 'wk-card__meta';
    meta.textContent = info.meta;
    if (info.repeat) meta.appendChild(icon('i-repeat'));
    card.append(title, meta);
    if (info.due) {
      const due = document.createElement('span');
      due.className = 'wk-card__due' + (info.due.tone ? ' meta--' + info.due.tone : '');
      due.append(icon('i-flag'), Aura.deadlineUI.solid(info.due.text));
      card.appendChild(due);
    }
    if (list) {
      const mark = document.createElement('span');
      mark.className = 'wk-card__list list-mark';
      mark.dataset.color = L.colorOf(list);
      mark.textContent = list.name;
      card.appendChild(mark);
    }
    return card;
  }

  /** Una riga «Torna: …» nella settimana (P-005, passo 5.3): apre la modifica della volta da fare; non si trascina. */
  const weekReturn = (task, day, today) =>
    weekRow(task, 'returns:' + day, A.returnText(task), R.label(task.repeat, today), A.returnSpoken(task, today));

  /** Una riga «Scade: …» (P-021, passo 21.1): l'attività si fa in un altro giorno, e un tocco la apre. */
  function weekDue(task, day, today) {
    const { title, note } = DL.dayRow(task, today);
    return weekRow(task, 'due:' + day, title, note, title + '. ' + note);
  }

  function weekRow(task, key, text, note, spoken) {
    const li = document.createElement('li');
    li.dataset.flip = WEEK + key + ':' + task.id;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'wk-card wk-card--return';
    button.dataset.openTask = task.id;
    button.setAttribute('aria-label', spoken);
    const title = document.createElement('span');
    title.className = 'wk-card__title';
    title.textContent = text;
    const rule = document.createElement('span');
    rule.className = 'wk-card__meta';
    rule.textContent = note;
    button.append(title, rule);
    li.appendChild(button);
    return li;
  }

  /**
   * «Da pianificare» con la settimana: le card piccole come nelle colonne, da trascinare su un giorno; si vede anche vuota,
   * perché ci si può lasciare una card per toglierle il giorno.
   */
  function renderWeekUnplanned(tasks, now) {
    const list = A.unplanned(tasks);
    els.unplanned.classList.add('is-week');
    delete els.unplannedList.dataset.order; // qui le card stanno fianco a fianco: si trascinano solo sui giorni
    els.unplanned.hidden = false;
    els.wkHint.hidden = false;
    els.unplannedInfo.textContent = countText(list);
    drawPlan(list.length);
    const spot = focusSpot(els.unplannedList);
    if (list.length) els.unplannedList.replaceChildren(...list.map(task => weekItem(task, now)));
    else {
      const empty = document.createElement('li');
      empty.className = 'wk-empty';
      empty.dataset.flip = WEEK + 'unplanned:empty';
      empty.textContent = 'Nessuna attività senza giorno.';
      els.unplannedList.replaceChildren(empty);
    }
    restoreFocus(els.unplannedList, spot);
  }

  // Se il fuoco era dentro un giorno (per esempio sul «+» di uno spazio libero), dopo il ridisegno torna allo stesso
  // pulsante della stessa riga (stessa chiave data-flip), se c'è ancora: il minuto che passa non lo fa perdere.
  const FOCUSABLE = 'button, [href], input, select, textarea';
  function focusSpot(body) {
    const el = document.activeElement;
    const row = el && el !== body && body.contains(el) ? el.closest('[data-flip]') : null;
    return row ? { key: row.dataset.flip, index: Array.from(row.querySelectorAll(FOCUSABLE)).indexOf(el) } : null;
  }
  function restoreFocus(body, spot) {
    if (!spot || body.contains(document.activeElement)) return;
    const row = Array.from(body.querySelectorAll('[data-flip]')).find(el => el.dataset.flip === spot.key);
    const target = row && spot.index >= 0 ? row.querySelectorAll(FOCUSABLE)[spot.index] : null;
    if (target) target.focus({ preventScroll: true });
  }

  /**
   * Le attività che si ripetono e tornano nel giorno scelto (P-005, passo 5.3): una riga per serie, «Torna: Palestra · 18:00»
   * con la regola sotto. Sono anteprime, non attività: niente spunta né promemoria; un tocco apre la modifica di quella da fare.
   */
  const returnBlock = (list, today) => rowBlock('returns', 'Attività che si ripetono e tornano in questo giorno', list.map(task => (
    { task, symbol: 'i-repeat', title: A.returnText(task), note: R.label(task.repeat, today), spoken: A.returnSpoken(task, today) })));

  /** Le attività che scadono nel giorno scelto e si fanno in un altro, o non ne hanno ancora uno (P-021, passo 21.1): un tocco le apre. */
  const dueBlock = (list, today) => rowBlock('due', 'Attività che scadono in questo giorno', list.map(task => {
    const { title, note } = DL.dayRow(task, today);
    return { task, symbol: 'i-flag', title, note, spoken: title + '. ' + note };
  }));

  /** Righe che non sono card: un segno, il titolo e una nota sotto. `rows`: [{ task, symbol, title, note, spoken }]. */
  function rowBlock(key, label, rows) {
    const block = document.createElement('ul');
    block.setAttribute('role', 'list');
    block.className = 'day__block returns';
    block.dataset.flip = 'day:' + key;
    block.setAttribute('aria-label', label);
    rows.forEach(({ task, symbol, title, note, spoken }) => {
      const li = document.createElement('li');
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'returns__row';
      button.dataset.openTask = task.id;
      button.setAttribute('aria-label', spoken);
      const text = document.createElement('span');
      text.className = 'returns__text';
      const name = document.createElement('span');
      name.className = 'returns__title';
      name.textContent = title;
      const more = document.createElement('span');
      more.className = 'returns__rule';
      more.textContent = note;
      text.append(name, more);
      button.append(icon(symbol), text);
      li.appendChild(button);
      block.appendChild(li);
    });
    return block;
  }

  /**
   * Un gruppo del giorno scelto: titolo piccolo e lista, che scivolano insieme (data-flip). `action`, se c'è, sta accanto
   * al titolo, fuori dal titolo stesso: «Organizza» accanto a «In giornata».
   */
  function group(title, key, list, action = null) {
    const block = document.createElement('div');
    block.className = 'day__block';
    block.dataset.flip = 'day:' + key;
    const heading = document.createElement('h3');
    heading.className = 'day__group';
    heading.textContent = title;
    if (action) {
      const head = document.createElement('div');
      head.className = 'day__head';
      head.append(heading, action);
      block.append(head, list);
    } else {
      block.append(heading, list);
    }
    return block;
  }

  /** Una riga di «Con orario»: un'attività con l'ora a sinistra, uno spazio libero con il «+», oppure la linea dell'ora. */
  function scheduleRow(row, now, options) {
    const li = document.createElement('li');
    if (row.kind === 'now') {
      li.className = 'sched__now';
      li.dataset.flip = 'now';
      const time = document.createElement('span');
      const label = document.createElement('span');
      label.className = 'sr-only';
      label.textContent = 'Adesso, ';
      const value = document.createElement('span');
      value.className = 'sched__now-value';
      value.textContent = A.formatMinutes(row.at);
      time.append(label, value);
      const line = document.createElement('span');
      line.className = 'sched__line';
      line.setAttribute('aria-hidden', 'true');
      li.append(time, line);
      return li;
    }

    li.className = 'sched__row';
    const time = document.createElement('span');
    time.className = 'sched__time';
    if (row.kind === 'free') {
      const from = A.formatMinutes(row.from);
      li.dataset.flip = 'free:' + row.to; // la fine resta uguale mentre passa il tempo: fuoco e movimento ritrovano la riga
      const box = document.createElement('div');
      box.className = 'sched__free';
      // Il lettore di schermo legge la frase intera; si vedono «Libero 12:00–18:30» e la durata, che vanno a capo solo tra
      // l'uno e l'altra (e dopo «Libero», su uno schermo stretto con il testo grande)
      const spoken = document.createElement('span');
      spoken.className = 'sr-only';
      spoken.textContent = A.freeLabel(row.from, row.to);
      const parts = A.freeParts(row.from, row.to);
      const text = document.createElement('span');
      text.className = 'sched__free-text';
      text.setAttribute('aria-hidden', 'true');
      const hours = document.createElement('span');
      const range = document.createElement('span');
      range.className = 'sched__free-hours';
      range.textContent = parts.hours;
      hours.append('Libero ', range);
      const length = document.createElement('span');
      length.className = 'sched__free-length';
      length.textContent = parts.length;
      text.append(hours, length);
      const add = document.createElement('button');
      add.type = 'button';
      add.className = 'icon-btn sched__add';
      add.dataset.addTime = from;
      add.setAttribute('aria-label', 'Aggiungi un\'attività alle ' + from);
      add.appendChild(icon('i-plus'));
      box.append(spoken, text, add);
      li.append(time, box);
      return li;
    }

    const task = row.task;
    li.dataset.flip = 'task:' + task.id; // scivola la riga intera, con l'ora: la card dentro non ha una chiave sua
    if (T.isTimePassed(task, now)) {
      // Oggi, con l'ora già passata: rossa come nella card di Focus, e detta anche al lettore di schermo.
      time.classList.add('is-late');
      const late = document.createElement('span');
      late.className = 'sr-only';
      late.textContent = 'In ritardo, era alle ';
      time.appendChild(late);
    }
    time.appendChild(document.createTextNode(task.time));
    const list = document.createElement('ul');
    list.setAttribute('role', 'list');
    list.className = 'task-list sched__card';
    const node = card(task, now, { showTime: false, ...options });
    delete node.dataset.flip;
    if (row.overlap) {
      const note = document.createElement('span');
      note.className = 'task__note';
      note.textContent = 'Si sovrappone a «' + row.overlap + '»';
      node.querySelector('.task__body').appendChild(note);
    }
    list.appendChild(node);
    li.append(time, list);
    return li;
  }

  /** I numeri accanto al titolo di un elenco: "5 attività · 2 h 20 min"; di un elenco vuoto, niente. */
  const countText = list => (list.length ? list.length + ' attività · ' + utils.formatDuration(T.totalMinutes(list)) : '');

  /** «Prossimi giorni»: un blocco per giorno, con il giorno a sinistra e le sue card a destra. Nascosta se vuota. */
  function renderUpcoming(tasks, now, today) {
    const list = A.upcoming(tasks, today, view.selected);
    els.upcoming.hidden = !list.length;
    els.upcomingInfo.textContent = countText(list);
    els.upcomingList.replaceChildren(...A.upcomingDays(list, today).map(day => nextDay(day, now, today)));
  }

  /**
   * Un giorno di «Prossimi giorni» (P-012, passo 12.4), come una riga di «Con orario» con il giorno al posto dell'ora:
   * «Sab» e «19» a sinistra, le card a destra, che non ripetono la data. Sopra, se lì comincia un altro mese, il suo nome.
   * Il lettore di schermo sente un titolo con il giorno intero, mese compreso: «Sabato 19 dicembre».
   */
  function nextDay({ date, tasks, month }, now, today) {
    const block = document.createElement('div');
    block.className = 'next';
    block.dataset.flip = 'next:' + date;
    if (month) {
      const name = document.createElement('p');
      name.className = 'next__month';
      name.setAttribute('aria-hidden', 'true');
      name.textContent = A.monthTitle(month);
      block.appendChild(name);
    }
    const head = document.createElement('h3');
    head.className = 'next__day';
    const spoken = document.createElement('span');
    spoken.className = 'sr-only';
    spoken.textContent = A.dayTitle(date, today);
    const name = document.createElement('span');
    name.className = 'next__name';
    name.setAttribute('aria-hidden', 'true');
    name.textContent = A.nextName(date, today);
    const number = document.createElement('span');
    number.className = 'next__num';
    number.setAttribute('aria-hidden', 'true');
    number.textContent = Number(date.slice(8));
    head.append(spoken, name, number);
    const list = document.createElement('ul');
    list.setAttribute('role', 'list');
    list.className = 'task-list';
    list.dataset.order = date;
    tasks.forEach(task => list.appendChild(card(task, now)));
    block.append(head, list);
    return block;
  }

  /**
   * «Da pianificare» sta in fondo alla scheda; sul computer con il mese (`under`) sta sotto il calendario, dove lo spazio
   * era vuoto (P-012, passo 12.4): da lì una card si porta su un giorno in un attimo. Si sposta l'elemento, non solo il suo
   * aspetto: così Tab e il lettore di schermo seguono l'ordine che si vede.
   */
  function placeUnplanned(under) {
    const home = under ? els.left : els.tab;
    if (els.unplanned.parentElement !== home) home.appendChild(els.unplanned);
  }

  /**
   * «Da pianificare», con «Metti a…» se il giorno scelto non è passato. Nascosta se vuota; ma sul computer si vede sempre,
   * come con la settimana, perché ci si può lasciare una card per toglierle il giorno.
   */
  function renderUnplanned(tasks, now, today) {
    const list = A.unplanned(tasks);
    const plan = A.planDate(view.selected, today);
    els.unplanned.classList.remove('is-week');
    els.unplannedList.dataset.order = '';
    els.wkHint.hidden = true;
    els.unplanned.hidden = !list.length && !ctx.wideLayout();
    els.unplannedInfo.textContent = countText(list);
    drawPlan(list.length);
    if (!list.length) {
      els.unplannedList.replaceChildren(...(els.unplanned.hidden ? [] : [unplannedEmpty()]));
      return;
    }
    els.unplannedList.replaceChildren(...list.map(task => {
      const node = card(task, now);
      if (plan) {
        const meta = node.querySelector('.task__meta');
        meta.classList.add('task__meta--plan');
        meta.appendChild(planButton(task, plan, today));
      }
      return node;
    }));
  }

  /** «Pianificale» (P-015, passo 15.2), accanto a «Da pianificare» quando lì ci sono almeno due attività (`count`). */
  function drawPlan(count) {
    const hidden = count < PL.PLAN.min;
    els.plan.hidden = hidden;
    els.plan.parentElement.classList.toggle('has-catchup', !hidden);
    els.plan.setAttribute('aria-label', 'Pianificale: ' + count + ' attività senza data, una alla volta');
  }

  /** «Da pianificare» vuota, sul computer con il mese: lo dice e, dove c'è un mouse (css/pc.css), dice che cosa ci si fa. */
  function unplannedEmpty() {
    const empty = document.createElement('li');
    empty.className = 'day__empty unplanned-empty';
    empty.dataset.flip = 'unplanned:empty';
    const text = document.createElement('span');
    text.textContent = 'Nessuna attività senza giorno.';
    const tip = document.createElement('span');
    tip.className = 'unplanned-empty__tip';
    tip.textContent = 'Trascinane una qui per toglierle il giorno.';
    empty.append(text, ' ', tip);
    return empty;
  }

  function planButton(task, date, today) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'plan-btn';
    button.dataset.plan = task.id;
    button.textContent = 'Metti a ' + A.dayShort(date, today);
    button.setAttribute('aria-label', 'Metti a ' + A.dayWords(date, today) + ': ' + task.title);
    return button;
  }

  function icon(name) {
    const svg = document.createElementNS(SVG, 'svg');
    svg.setAttribute('class', 'icon');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');
    const use = document.createElementNS(SVG, 'use');
    use.setAttribute('href', '#' + name);
    svg.appendChild(use);
    return svg;
  }

  // Impronta delle righe di «Con orario»: ordine, attività e spazi liberi (l'ora della linea si aggiorna da sola).
  const scheduleKey = rows => rows.map(row => (row.kind === 'task' ? row.task.id : row.kind === 'free' ? row.from + '-' + row.to : 'now')).join('|');

  /**
   * Ogni minuto (da app.js): se il giorno scelto è oggi, e in «La tua giornata» sul computer, la linea dell'ora segna l'ora
   * nuova. Le righe si ridisegnano solo se cambiano (la linea passa un'attività, uno spazio libero si accorcia), così un
   * pulsante con il fuoco di solito resta. Il giorno nuovo, a mezzanotte, lo disegna render().
   */
  function tick(now) {
    const today = utils.toISODate(now);
    if (view.today !== today) return;
    const day = view.selected === today && !weekOn(); // con la settimana il giorno scelto non si vede
    const side = ctx.isWide() && sideDay === today;
    if (!day && !side) return;
    const { tasks } = ctx.getState();
    const list = ctx.shownList();
    const { timed } = A.dayTasks(tasks, today, today);
    if (day) {
      const rows = timed.some(task => L.isShown(task, list)) ? A.schedule(timed, today, now, list) : [];
      if (scheduleKey(rows) !== shownSchedule) {
        renderDay(tasks, now, today, A.returnsByDay(L.only(tasks, list), today), list);
        ctx.drawn();
      } else moveLine(els.dayBody, rows);
    }
    if (side) {
      const rows = timed.length ? A.schedule(timed, today, now) : []; // «La tua giornata» ha sempre tutte le liste
      if (scheduleKey(rows) !== shownSide) renderSide(tasks, now, today, A.returnsByDay(tasks, today));
      else moveLine(els.sideBody, rows);
    }
  }

  /** La linea dell'ora di un giorno già disegnato segna l'ora nuova. */
  function moveLine(body, rows) {
    const line = rows.find(row => row.kind === 'now');
    const value = body.querySelector('.sched__now-value');
    if (line && value) value.textContent = A.formatMinutes(line.at);
  }

  /* ---------- Gesti ---------- */

  /**
   * Ridisegna la scheda dopo un gesto sul calendario, con un movimento: il calendario nuovo entra di lato (`slide`: -1, 1)
   * o sfuma (0); il giorno scelto sfuma; «Prossimi giorni» e «Da pianificare» scivolano al posto nuovo se l'altezza cambia.
   */
  function redraw({ slide = null } = {}) {
    const below = [els.upcoming, els.unplanned];
    const tops = below.map(el => (el.hidden ? null : el.getBoundingClientRect().top));
    render(new Date());
    if (!ctx.isActive() || !M.canAnimate()) return;
    if (weekOn()) {
      // La settimana nuova entra dalla parte verso cui si va; «Da pianificare» scivola se l'altezza cambia
      M.slideIn(els.week, (slide || 0) * SLIDE);
      if (tops[1] !== null && !els.unplanned.hidden) M.shiftIn(els.unplanned, tops[1] - els.unplanned.getBoundingClientRect().top);
      return;
    }
    if (slide !== null) M.slideIn(els.grid, slide * SLIDE);
    M.slideIn(els.day, 0);
    below.forEach((el, i) => {
      if (tops[i] !== null && !el.hidden) M.shiftIn(el, tops[i] - el.getBoundingClientRect().top);
    });
  }

  function selectDay(date) {
    if (date === view.selected) return;
    view.selected = date;
    view.month = A.monthOf(date); // anche in settimana, che può stare a cavallo di due mesi: «Oggi» lo guarda
    redraw();
  }

  /** La vista che si vede, per le frecce e per «Oggi»: con la settimana sul computer si va di sette giorni in sette. */
  const shownMode = () => (weekOn() ? 'week' : calMode());

  /** Frecce e scorrimento di lato: il mese o la settimana prima (-1) o dopo (+1). */
  function go(step) {
    Object.assign(view, A.navigate({ ...view, mode: shownMode() }, step, utils.todayISO()));
    redraw({ slide: step });
  }

  /** «Oggi», anche con il tasto T sul computer (passo 7.3): torna a oggi, dal mese o dalla settimana in cui si è. */
  function goToday() {
    // Arrivati a oggi «Oggi» si nasconde: se aveva il fuoco, il fuoco passa alla freccia accanto invece di perdersi
    const button = [els.today, els.wkToday].find(el => document.activeElement === el) || null;
    const today = utils.todayISO();
    const step = Math.sign(utils.daysBetween(view.selected, today));
    const sameView = shownMode() === 'week' ? A.mondayOf(today) === A.mondayOf(view.selected) : A.monthOf(today) === view.month;
    view.selected = today;
    view.month = A.monthOf(today);
    redraw({ slide: sameView ? null : step });
    if (button && button.hidden) (button === els.wkToday ? els.wkPrev : els.prev).focus();
  }

  /**
   * ← e → della tastiera, sul computer (passo 7.3; quando valgono lo decide Aura.computer.shortcut): con «Mese» il giorno
   * prima o dopo, e il calendario entra di lato se si passa al mese accanto; con «Settimana» la settimana, come le frecce.
   */
  function step(delta) {
    if (weekOn()) {
      go(delta);
      return;
    }
    const date = utils.addDays(view.selected || utils.todayISO(), delta);
    const month = A.monthOf(date);
    const slide = month === view.month ? null : delta;
    view.selected = date;
    view.month = month;
    redraw({ slide });
  }

  /**
   * Maniglia: «Solo la settimana» riduce il calendario alla settimana del giorno scelto, «Tutto il mese» lo riapre.
   * La scelta si ricorda (prefs.agendaView). Le sezioni sotto scivolano al posto nuovo (FLIP, Aura.motion); il calendario,
   * che sta sopra di loro, cambia altezza subito e i suoi giorni sfumano.
   */
  function toggleView() {
    const before = ctx.isActive() ? M.snapshot(els.main) : null;
    view.mode = view.mode === 'week' ? 'month' : 'week';
    view.month = A.monthOf(view.selected);
    ctx.setPrefs({ agendaView: view.mode });
    render(new Date());
    if (!before) return;
    M.play(els.main, before);
    M.slideIn(els.grid, 0);
  }

  /**
   * «Mese | Settimana», sul computer: la scelta si ricorda (prefs.agendaWideView), a parte da quella del telefono. La
   * settimana è quella del giorno scelto; tornando al mese, il mese del giorno scelto. Quello che compare sfuma.
   */
  function setWide(mode) {
    if (view.wide === mode) return;
    view.wide = mode;
    view.month = A.monthOf(view.selected || utils.todayISO());
    ctx.setPrefs({ agendaWideView: mode });
    render(new Date());
    if (!ctx.isActive() || !M.canAnimate()) return;
    (weekOn() ? [els.week, els.unplanned] : [els.cal, els.day, els.unplanned]).forEach(el => { if (!el.hidden) M.slideIn(el, 0); });
  }

  /* ---------- Trascinare, con il mouse e con il dito (il gesto sta in js/ui-drag.js) ---------- */

  /**
   * Una card trascinata e lasciata su un giorno (`date`), su «Da pianificare» (null) o su una lista della barra laterale: cambia
   * solo il giorno (Aura.agenda.moveTask) o solo la lista, con l'avviso e «Annulla». Restituisce true se l'ha spostata.
   */
  function dropTask(id, { date, list }) {
    if (list) return dropOnList(id, list);
    const today = utils.todayISO();
    const result = A.moveTask(ctx.getState().tasks, id, date, today);
    if (!result.changed) return false;
    ctx.setEdited(id); // nel mese la card arriva con il bagliore della modifica
    landedId = id;     // nella settimana anche
    if (!ctx.commit(result.tasks)) return false;
    ctx.showToast(A.moveText(result.previous.date, date, today, result.previous.repeat) + DL.moveNote(result.previous, date, today), {
      action: 'Annulla',
      onAction: () => {
        const undo = T.updateTask(ctx.stateWith([id]).tasks, id, T.editableFields(result.previous));
        if (undo.changed) ctx.commit(V.withPauseOf(undo.tasks, result.previous));
      }
    });
    return true;
  }

  /**
   * Lasciata tra due card (P-020, passo 20.3), nel giorno `date`: prende quel posto e, se veniva da un altro giorno, cambia anche
   * quello, e allora c'è l'avviso con «Annulla». Nello stesso giorno no: per tornare indietro basta rispostarla.
   */
  function placeTask(id, { date, after, before }) {
    const { tasks, step } = OR.drop(ctx.getState().tasks, id, { date, after, before }, Date.now());
    if (!step) return false;
    if (step.moved) ctx.setEdited(id);
    if (!ctx.commit(tasks)) return false;
    if (!step.moved) return true;
    const { before: previous } = step.changes.find(change => change.id === id);
    ctx.showToast(OR.movedText(step, previous, utils.todayISO()), {
      action: 'Annulla',
      onAction: () => {
        const back = ctx.stateWith(step.changes.map(change => change.id));
        ctx.commit(V.withPauseOf(OR.revert(back.tasks, step), previous));
      }
    });
    return true;
  }

  /** Su una lista della barra laterale (P-013, passo 13.2). «Annulla» rimette quella di prima, se nel frattempo non è cambiata. */
  function dropOnList(id, listId) {
    const { lists, tasks } = ctx.getState();
    const list = L.find(lists, listId);
    const result = L.moveTask(tasks, id, listId);
    if (!list || !result.changed) return false;
    ctx.setEdited(id);
    landedId = id;
    if (!ctx.commit(result.tasks)) return false;
    ctx.showToast('Messa in «' + list.name + '»', {
      action: 'Annulla',
      onAction: () => {
        const now = ctx.stateWith([id]).tasks;
        const task = now.find(item => item.id === id);
        if (task && task.list === listId) ctx.commit(L.moveTask(now, id, result.previous.list).tasks);
      }
    });
    return true;
  }

  /** Lasciata dove non resta: su «Da pianificare» un'attività che si ripete, e l'avviso spiega perché. */
  function refuseDrop(id, zone, refusal) {
    if (refusal === 'repeat') ctx.showToast(A.REPEAT_NEEDS_DAY, { duration: 6000 });
  }

  /**
   * Lasciata nell'elenco del giorno `date`, dove non può scegliere il posto: una con un'ora, una che si ripete tra quelle senza data, o
   * una che scade nei prossimi giorni. Quella, se aveva un giorno, lo perde lo stesso, e va sotto «In scadenza».
   */
  function explainStay(id, date) {
    const task = ctx.getState().tasks.find(item => item.id === id);
    if (!task) return;
    const today = utils.todayISO();
    if (task.time && (task.date || null) === date) ctx.showToast(OR.timedText(task));
    else if (date === null && !task.date) ctx.showToast(OR.dueText(task, today));
    else if (date === null && DL.of(task)) dropTask(id, { date });
    else refuseDrop(id, null, A.dropRefusal(task, date, utils.todayISO()));
  }

  /**
   * La card da cui parte un trascinamento: una da fare, nella settimana, nell'Agenda o in Focus; mai «Torna: …», né una appena
   * spuntata. `home` è la parte della pagina in cui sta: in Focus la stessa attività può avere due card, una nella lista e una in
   * «La tua giornata». `root` è la sua scheda.
   */
  function dragSource(el) {
    const node = el.closest('[data-drag], .task');
    if (!node || node.closest('.motion-ghosts, .task--pending, .task--completing')) return null;
    const home = [els.tab, els.sections, els.side].find(part => part.contains(node));
    const id = node.dataset.drag || node.dataset.id;
    const task = ctx.getState().tasks.find(item => item.id === id);
    if (!home || !task || task.done) return null;
    return { id, node, home, root: home === els.tab ? els.tab : els.sections.closest('.tab') };
  }

  /**
   * Dove si può lasciare: una lista della barra laterale ({ el, list }) o, nell'Agenda, una colonna della settimana, un
   * giorno del calendario, il giorno scelto o «Da pianificare» ({ el, date }, senza giorno con null). `wide`: gli ultimi due, che sono
   * una parte intera della pagina: dove hanno un elenco con un ordine, vale il posto tra le card.
   */
  function dropZone(el) {
    const list = el.closest('[data-drop-list]');
    if (list) return { el: list, list: list.dataset.dropList };
    const day = el.closest('[data-drop-day], .cal__day');
    if (day && els.tab.contains(day)) return { el: day, date: day.dataset.dropDay || day.dataset.date, wide: day === els.day };
    const plan = el.closest('[data-drop-unplanned]');
    return plan && els.tab.contains(plan) ? { el: plan, date: null, wide: true } : null;
  }

  /** Fin dove la pagina si vede: la barra delle schede, quando sta in basso. */
  function pageBottom() {
    const bar = document.querySelector('.tabbar');
    const top = bar ? bar.getBoundingClientRect().top : 0;
    return top > window.innerHeight / 2 ? top : window.innerHeight;
  }

  /** Perché un'attività non resta in quel posto, o null (Aura.agenda.dropRefusal, Aura.lists.dropRefusal). */
  function checkDrop(id, { date, list }) {
    const task = ctx.getState().tasks.find(item => item.id === id);
    return list ? L.dropRefusal(task, list) : A.dropRefusal(task, date, utils.todayISO());
  }

  /** La card di un'attività in quella parte della pagina (gli id sono confrontati come testo, senza selettori). */
  function findCard(id, home) {
    return Array.from(home.querySelectorAll('[data-drag], .task')).find(node => (node.dataset.drag || node.dataset.id) === id) || null;
  }

  /** La card piccola di un'attività nella settimana sul computer (mai «Torna: …»); null con il mese, o se lì non c'è. */
  function weekCardOf(id) {
    if (!weekOn()) return null;
    return Array.from(els.tab.querySelectorAll('.wk-card:not(.wk-card--return)')).find(node => node.dataset.openTask === id) || null;
  }

  /**
   * Prima di un disegno, quando si arriva a un'attività da «Cerca», da «Mostra» o da una notifica: con la settimana sul
   * computer, la settimana del suo giorno, e la card con il bagliore. Con il mese non serve: da domani in poi le attività
   * stanno tutte in «Prossimi giorni», e il bagliore lo mette app.js.
   */
  function aimAt(task) {
    if (!weekOn()) return;
    if (!isVisible(task, utils.todayISO())) {
      view.selected = task.date;
      view.month = A.monthOf(task.date);
    }
    landedId = task.id;
  }

  /** «Metti a…»: dà a un'attività senza giorno il giorno scelto. L'avviso ha «Annulla». */
  function planTask(id) {
    const today = utils.todayISO();
    const date = A.planDate(view.selected, today);
    const tasks = ctx.getState().tasks;
    const task = tasks.find(item => item.id === id);
    if (!date || !task || task.done || task.date) return;
    const result = T.updateTask(tasks, id, { ...T.editableFields(task), date });
    if (!result.changed) return;
    ctx.setEdited(id); // la card arriva nel giorno scelto (o in «Prossimi giorni») con il bagliore della modifica
    if (!ctx.commit(result.tasks)) return;
    ctx.showToast('Pianificata per ' + A.dayShort(date, today) + DL.moveNote(task, date, today), {
      action: 'Annulla',
      onAction: () => {
        const undo = T.updateTask(ctx.getState().tasks, id, T.editableFields(result.previous));
        if (undo.changed) ctx.commit(undo.tasks);
      }
    });
  }

  function onGridClick(event) {
    const button = event.target.closest('.cal__day');
    if (!button) return;
    if (Date.now() - swipedAt < SWIPE.clickMs) return; // il tocco che chiude uno scorrimento
    selectDay(button.dataset.date);
  }

  /**
   * Frecce della tastiera: il fuoco va al giorno accanto (±1) o alla stessa colonna della settimana accanto (±7); Invio
   * o Spazio lo sceglie. Se quel giorno non è nella griglia (il mese o la settimana accanto) si va lì, come con le
   * frecce in alto, e il fuoco lo segue.
   */
  function onGridKey(event) {
    const step = KEY_STEPS[event.key];
    const from = event.target.closest('.cal__day');
    if (!step || !from) return;
    event.preventDefault();
    const date = utils.addDays(from.dataset.date, step);
    const dayOf = () => els.grid.querySelector('.cal__day[data-date="' + date + '"]');
    if (!dayOf()) go(Math.sign(step));
    const target = dayOf();
    if (!target) return;
    els.grid.querySelectorAll('.cal__day').forEach(button => { button.tabIndex = button === target ? 0 : -1; });
    target.focus();
  }

  function onPointerDown(event) {
    swipe = event.isPrimary ? { x: event.clientX, y: event.clientY } : null;
  }

  function onPointerUp(event) {
    if (!swipe) return;
    const dx = event.clientX - swipe.x;
    const dy = event.clientY - swipe.y;
    swipe = null;
    if (Math.abs(dx) < SWIPE.min || Math.abs(dx) < Math.abs(dy) * SWIPE.ratio) return;
    swipedAt = Date.now();
    go(dx < 0 ? 1 : -1);
  }

  /* ---------- Per app.js ---------- */

  /** true se l'attività si vede adesso nell'Agenda (dipende anche dal giorno scelto, o dalla settimana sul computer). */
  function isVisible(task, today) {
    if (weekOn()) return A.isInWeek(task, today, view.selected || today);
    return A.isInAgenda(task, today, view.selected || today);
  }

  /**
   * I campi che «Nuova attività» propone dall'Agenda: il giorno scelto, mai uno passato (allora nessuno). Con la settimana
   * sul computer, dove nessun giorno è scelto, oggi o il lunedì di una settimana che deve venire (Aura.agenda.weekPreset).
   */
  function addPreset() {
    const today = utils.todayISO();
    const date = weekOn() ? A.weekPreset(view.selected || today, today) : A.planDate(view.selected || today, today);
    return date ? { date } : null;
  }

  function init(context) {
    ctx = context;
    Object.assign(els, {
      main: byId('main'),
      sections: byId('sections'),
      tab: byId('tab-agenda'),
      left: byId('agenda-left'),
      cal: byId('cal'),
      month: byId('cal-month'),
      today: byId('cal-today'),
      prev: byId('cal-prev'),
      next: byId('cal-next'),
      grid: byId('cal-grid'),
      handle: byId('cal-handle'),
      handleText: byId('cal-handle-text'),
      day: byId('agenda-day'),
      dayTitle: byId('agenda-day-title'),
      dayInfo: byId('agenda-day-info'),
      dayBody: byId('agenda-day-body'),
      send: byId('agenda-send'),
      upcoming: byId('agenda-upcoming'),
      upcomingInfo: byId('agenda-upcoming-info'),
      upcomingList: byId('agenda-upcoming-list'),
      unplanned: byId('agenda-unplanned'),
      unplannedInfo: byId('agenda-unplanned-info'),
      unplannedList: byId('agenda-unplanned-list'),
      plan: byId('agenda-plan'),
      side: byId('day-side'),
      sideInfo: byId('day-side-info'),
      sideBody: byId('day-side-body'),
      viewMonth: byId('view-month'),
      viewWeek: byId('view-week'),
      wkTitle: byId('wk-title'),
      wkNav: byId('wk-nav'),
      wkToday: byId('wk-today'),
      wkPrev: byId('wk-prev'),
      wkNext: byId('wk-next'),
      week: byId('wk'),
      wkHint: byId('wk-hint'),
      monthHint: byId('month-hint')
    });
    // Il primo disegno sceglie oggi (render())
    Object.assign(view, { mode: ctx.getPrefs().agendaView, wide: ctx.getPrefs().agendaWideView, month: null, selected: null, today: null });

    els.prev.addEventListener('click', () => go(-1));
    els.next.addEventListener('click', () => go(1));
    els.today.addEventListener('click', goToday);
    els.handle.addEventListener('click', toggleView);
    els.send.firstElementChild.addEventListener('click', () => ctx.send(view.selected));
    els.grid.addEventListener('click', onGridClick);
    els.grid.addEventListener('keydown', onGridKey);
    els.grid.addEventListener('pointerdown', onPointerDown);
    els.grid.addEventListener('pointerup', onPointerUp);
    els.grid.addEventListener('pointercancel', () => { swipe = null; });
    // Sul computer: «Mese | Settimana» e le frecce della settimana
    els.viewMonth.addEventListener('click', () => setWide('month'));
    els.viewWeek.addEventListener('click', () => setWide('week'));
    els.wkPrev.addEventListener('click', () => go(-1));
    els.wkNext.addEventListener('click', () => go(1));
    els.wkToday.addEventListener('click', goToday);
    els.plan.addEventListener('click', () => ctx.openPlan(ctx.shownList()));
    // Trascinare una card: tra le altre, nell'ordine che si vuole, su un altro giorno, su «Da pianificare» o su una lista
    dragCtl = D.init({
      root: els.main,
      enabled: () => ctx.canDrag(),
      wide: ctx.wideLayout,
      getTasks: () => ctx.getState().tasks,
      source: dragSource,
      zone: dropZone,
      check: checkDrop,
      drop: dropTask,
      place: placeTask,
      refuse: refuseDrop,
      stays: explainStay,
      dayName: ({ date }) => utils.capitalize(A.dayShort(date, utils.todayISO())),
      bottom: pageBottom,
      lifted: ctx.releaseSwipe,
      vibrate: ctx.vibrate,
      chip: id => {
        const task = ctx.getState().tasks.find(item => item.id === id);
        return task ? weekCard(task, new Date(), 'div') : null;
      },
      find: findCard,
      compact: (node, zone) => !zone.list && node.classList.contains('wk-card')
    });
    // «Metti a…» e il «+» degli spazi liberi (spunta, modifica e cestino delle card li gestisce app.js, su tutta la lista).
    els.tab.addEventListener('click', event => {
      const plan = event.target.closest('[data-plan]');
      if (plan) {
        planTask(plan.dataset.plan);
        return;
      }
      const add = event.target.closest('[data-add-time]');
      if (add) {
        ctx.openAddSheet(null, null, { date: view.selected, time: add.dataset.addTime });
        return;
      }
      // «Aggiungi» in fondo a una colonna della settimana: «Nuova attività» per quel giorno
      const addDay = event.target.closest('[data-add-day]');
      if (addDay) {
        ctx.openAddSheet(null, null, { date: addDay.dataset.addDay });
        return;
      }
      // «Torna: …» (P-005, passo 5.3) e le card della settimana: la modifica (di una serie, la volta da fare)
      const back = event.target.closest('[data-open-task]');
      if (back) ctx.openEdit(back.dataset.openTask);
    });
    // «La tua giornata», sul computer: il «+» degli spazi liberi aggiunge per oggi, «Torna: …» come nell'Agenda.
    // Spunta, modifica e cestino delle card li gestisce app.js, come nella lista.
    els.side.addEventListener('click', event => {
      const add = event.target.closest('[data-add-time]');
      if (add) {
        ctx.openAddSheet(null, null, { date: sideDay || utils.todayISO(), time: add.dataset.addTime });
        return;
      }
      const back = event.target.closest('[data-open-task]');
      if (back) ctx.openEdit(back.dataset.openTask);
    });

    // step e goToday: ←, → e T della tastiera sul computer (js/ui-computer.js, passo 7.3)
    // weekCardOf e aimAt: arrivare a un'attività (showTask in app.js) con la settimana sul computer
    // draw e redrawn: le due parti di render(), per quando l'Agenda non si vede (renderAgenda in app.js)
    return { render, draw, redrawn, tick, isVisible, addPreset, refreshSide, isDragging: () => dragCtl.active(), cancelDrag: () => dragCtl.cancel(), step, goToday, weekCardOf, aimAt };
  }

  Aura.agendaUI = { init, dayButton, blankCell };
})(window.Aura = window.Aura || {});
