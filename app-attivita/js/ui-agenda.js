/*
 * Aura Tasks — scheda Agenda a calendario (P-003, passo 3.2; vedi docs/tre-modalita.md, «Agenda a calendario»).
 * Il calendario del mese (o della settimana del giorno scelto) con i puntini; sotto, il giorno scelto con «In giornata» e
 * «Con orario» (spazi liberi con il «+», linea dell'ora, sovrapposizioni) e le attività che si ripetono e tornano quel
 * giorno («Torna: …», P-005 passo 5.3), «Prossimi giorni» e «Da pianificare» con «Metti a…».
 * Sul computer, con la finestra larga (P-007, passo 7.1), anche «La tua giornata» accanto alla lista di Focus: il giorno di
 * oggi disegnato allo stesso modo (vedi docs/computer.md). Lì l'Agenda ha anche «Mese | Settimana»: con «Settimana» i sette
 * giorni stanno uno accanto all'altro, e con il mouse le card si portano su un altro giorno o su «Da pianificare» (passo
 * 7.2; il gesto sta in js/ui-drag.js). Con la tastiera, ← e → vanno al giorno (o alla settimana) prima e dopo e T a oggi
 * (passo 7.3: `step()` e `goToday()`, che chiama js/ui-computer.js).
 * Tocca la pagina come app.js, che con init() gli passa quello che serve: stato, commit, card, avvisi, foglio «Nuova attività»,
 * preferenze. La logica sta in js/agenda.js; qui solo disegno, gesti e movimenti (Aura.motion, solo transform e opacity).
 */
(function (Aura) {
  'use strict';

  const { utils, tasks: T, agenda: A, motion: M, repeat: R, dragUI: D } = Aura;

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
    const today = utils.toISODate(now);
    if (view.today !== today) {
      // Primo disegno, oppure è cambiato il giorno (mezzanotte, ritorno nell'app): chi guardava oggi resta su oggi.
      if (!view.selected || view.selected === view.today) {
        view.selected = today;
        view.month = A.monthOf(today);
      }
      view.today = today;
    }
    const tasks = ctx.getState().tasks;
    const returns = A.returnsByDay(tasks, today);
    const week = weekOn();
    renderBar(today, week);
    // Con la settimana il calendario, il giorno scelto e «Prossimi giorni» non si vedono e non si disegnano
    els.tab.classList.toggle('is-week', week);
    els.cal.hidden = week;
    els.day.hidden = week;
    els.week.hidden = !week;
    if (week) {
      renderWeek(tasks, now, today, returns);
      els.upcoming.hidden = true;
      if (els.upcomingList.firstChild) els.upcomingList.replaceChildren();
      renderWeekUnplanned(tasks, now);
    } else {
      if (els.week.firstChild) els.week.replaceChildren();
      renderCalendar(tasks, today, returns);
      renderDay(tasks, now, today, returns);
      const plan = A.planDate(view.selected, today);
      renderList(els.upcoming, els.upcomingInfo, els.upcomingList, A.upcoming(tasks, today, view.selected), now, { showDate: true });
      renderList(els.unplanned, els.unplannedInfo, els.unplannedList, A.unplanned(tasks), now, { plan, today });
    }
    renderSide(tasks, now, today, returns);
    landedId = null;
    if (dragCtl) dragCtl.refresh();
  }

  function renderCalendar(tasks, today, returns) {
    const cal = A.calendar(tasks, { ...view, mode: calMode() }, today, returns);
    const title = A.monthTitle(cal.month);
    if (els.month.textContent !== title) els.month.textContent = title; // annunciato (aria-live) solo quando cambia
    const focused = els.grid.contains(document.activeElement) ? document.activeElement.dataset.date : null;
    const fragment = document.createDocumentFragment();
    cal.rows.forEach(row => row.forEach(cell => fragment.appendChild(cell ? dayButton(cell, today) : blankCell())));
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

  function dayButton(cell, today) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'cal__day' + (cell.isToday ? ' is-today' : '') + (cell.isSelected ? ' is-selected' : '') + (cell.isPast ? ' is-past' : '');
    button.dataset.date = cell.date;
    button.tabIndex = -1;
    button.setAttribute('aria-pressed', String(cell.isSelected));
    button.setAttribute('aria-label', A.cellLabel(cell, today));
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
    if (cell.returns) {
      // Un'attività che si ripete torna quel giorno: un cerchietto vuoto, uno solo, dopo i puntini delle attività vere
      const ring = document.createElement('span');
      ring.className = 'cal__dot cal__dot--repeat';
      dots.appendChild(ring);
    }
    button.append(number, dots);
    return button;
  }

  /** Un giorno di un altro mese, nella griglia del mese: resta vuoto. */
  function blankCell() {
    const blank = document.createElement('span');
    blank.className = 'cal__blank';
    blank.setAttribute('aria-hidden', 'true');
    return blank;
  }

  /**
   * I blocchi di un giorno: «In giornata» e «Con orario», oppure la frase del giorno libero; sotto, le attività che si
   * ripetono e tornano quel giorno (`returns`, da A.returnsByDay()). Li usano il giorno scelto dell'Agenda e «La tua
   * giornata»; `prefix` va davanti alle loro chiavi data-flip. Restituisce { info, blocks, rows }.
   */
  function dayBlocks(tasks, day, now, today, returns, prefix = '') {
    const info = A.dayTasks(tasks, day, today);
    const blocks = [];
    let rows = [];
    // «Organizza» (P-008, passo 8.1): solo oggi o in un giorno che viene, e se c'è qualcosa da mettere in fila. Sta accanto
    // a «In giornata»; oggi, quando da mettere in fila ci sono solo attività in ritardo, accanto a «Con orario» o, nel
    // giorno libero, sopra la sua frase, con il titolo «In giornata»
    let action = day >= today ? ctx.organizeButton(day, now) : null;
    if (!info.untimed.length && !info.timed.length) {
      const empty = document.createElement('p');
      empty.className = 'day__empty';
      empty.dataset.flip = 'day:empty';
      empty.textContent = A.emptyText(day, today);
      blocks.push(action ? group('In giornata', 'untimed', empty, action) : empty);
    }
    if (info.untimed.length) {
      const list = document.createElement('ul');
      list.className = 'task-list';
      info.untimed.forEach(task => list.appendChild(ctx.buildTask(task, now)));
      blocks.push(group('In giornata', 'untimed', list, action));
      action = null;
    }
    if (info.timed.length) {
      rows = A.schedule(info.timed, day, now);
      const list = document.createElement('ol');
      list.className = 'sched';
      rows.forEach(row => list.appendChild(scheduleRow(row, now)));
      blocks.push(group('Con orario', 'timed', list, action));
    }
    const back = returns[day] || [];
    if (back.length) blocks.push(returnBlock(back));
    if (prefix) {
      blocks.forEach(block => [block].concat(Array.from(block.querySelectorAll('[data-flip]'))).forEach(el => {
        if (el.dataset.flip) el.dataset.flip = prefix + el.dataset.flip;
      }));
    }
    return { info, blocks, rows };
  }

  /** Il giorno scelto: titolo, numeri e i blocchi del giorno (dayBlocks). */
  function renderDay(tasks, now, today, returns) {
    const spot = focusSpot(els.dayBody);
    const day = view.selected;
    const { info, blocks, rows } = dayBlocks(tasks, day, now, today, returns);
    els.dayTitle.textContent = A.dayTitle(day, today);
    els.dayInfo.textContent = A.dayInfo(info);
    els.dayBody.replaceChildren(...blocks);
    shownSchedule = scheduleKey(rows);
    restoreFocus(els.dayBody, spot);
  }

  /**
   * «La tua giornata» (P-007, passo 7.1): sul computer, accanto alla lista di Focus, il giorno di oggi con gli stessi
   * blocchi del giorno dell'Agenda, qualunque giorno sia scelto nel calendario. Si disegna solo con la disposizione larga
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
    const { info, blocks, rows } = dayBlocks(tasks, today, now, today, returns, SIDE);
    els.sideInfo.textContent = A.dayInfo(info);
    els.sideBody.replaceChildren(...blocks);
    shownSide = scheduleKey(rows);
    sideDay = today;
    restoreFocus(els.sideBody, spot);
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
  function renderBar(today, week) {
    els.viewMonth.setAttribute('aria-pressed', String(view.wide !== 'week'));
    els.viewWeek.setAttribute('aria-pressed', String(view.wide === 'week'));
    els.wkTitle.hidden = !week;
    els.wkNav.hidden = !week;
    els.monthHint.hidden = week;
    if (!week) return;
    const title = A.weekTitle(view.selected, today);
    if (els.wkTitle.textContent !== title) els.wkTitle.textContent = title;
    els.wkToday.hidden = A.mondayOf(view.selected) === A.mondayOf(today);
  }

  /** I sette giorni della settimana del giorno scelto, uno accanto all'altro. */
  function renderWeek(tasks, now, today, returns) {
    const spot = focusSpot(els.week);
    els.week.replaceChildren(...A.weekColumns(tasks, view.selected, today, returns).map(column => weekColumn(column, now, today)));
    restoreFocus(els.week, spot);
  }

  /**
   * Una colonna: il giorno («Gio 10», per il lettore di schermo «Giovedì 10 dicembre, oggi»), i suoi numeri, le card delle
   * attività, le righe «Torna: …» e, da oggi in poi, «Aggiungi». Ci si lascia una card trascinata (data-drop-day).
   */
  function weekColumn(column, now, today) {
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
    info.textContent = A.columnInfo(column.info, column.date, today);
    col.append(head, info);
    if (column.tasks.length || column.returns.length) {
      const list = document.createElement('ul');
      list.className = 'wk-list';
      column.tasks.forEach(task => list.appendChild(weekItem(task, now)));
      column.returns.forEach(task => list.appendChild(weekReturn(task, column.date)));
      col.appendChild(list);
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
   * ripete. `tag` 'button' per la settimana, 'div' per la card che segue il mouse (js/ui-drag.js).
   */
  function weekCard(task, now, tag) {
    const info = A.weekCard(task, now);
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
    return card;
  }

  /** Una riga «Torna: …» nella settimana (P-005, passo 5.3): apre la modifica della volta da fare; non si trascina. */
  function weekReturn(task, day) {
    const li = document.createElement('li');
    li.dataset.flip = WEEK + 'returns:' + day + ':' + task.id;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'wk-card wk-card--return';
    button.dataset.openTask = task.id;
    button.setAttribute('aria-label', A.returnSpoken(task));
    const title = document.createElement('span');
    title.className = 'wk-card__title';
    title.textContent = A.returnText(task);
    const rule = document.createElement('span');
    rule.className = 'wk-card__meta';
    rule.textContent = R.label(task.repeat);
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
    els.unplanned.hidden = false;
    els.wkHint.hidden = false;
    els.unplannedInfo.textContent = list.length ? list.length + ' attività · ' + utils.formatDuration(T.totalMinutes(list)) : '';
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
  function returnBlock(list) {
    const block = document.createElement('ul');
    block.className = 'day__block returns';
    block.dataset.flip = 'day:returns';
    block.setAttribute('aria-label', 'Attività che si ripetono e tornano in questo giorno');
    list.forEach(task => {
      const li = document.createElement('li');
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'returns__row';
      button.dataset.openTask = task.id;
      button.setAttribute('aria-label', A.returnSpoken(task));
      const text = document.createElement('span');
      text.className = 'returns__text';
      const title = document.createElement('span');
      title.className = 'returns__title';
      title.textContent = A.returnText(task);
      const rule = document.createElement('span');
      rule.className = 'returns__rule';
      rule.textContent = R.label(task.repeat);
      text.append(title, rule);
      button.append(icon('i-repeat'), text);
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
  function scheduleRow(row, now) {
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
      const text = document.createElement('span');
      text.className = 'sched__free-text';
      text.textContent = A.freeLabel(row.from, row.to);
      const add = document.createElement('button');
      add.type = 'button';
      add.className = 'icon-btn sched__add';
      add.dataset.addTime = from;
      add.setAttribute('aria-label', 'Aggiungi un\'attività alle ' + from);
      add.appendChild(icon('i-plus'));
      box.append(text, add);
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
    list.className = 'task-list sched__card';
    const card = ctx.buildTask(task, now, { showTime: false });
    delete card.dataset.flip;
    if (row.overlap) {
      const note = document.createElement('span');
      note.className = 'task__note';
      note.textContent = 'Si sovrappone a «' + row.overlap + '»';
      card.querySelector('.task__body').appendChild(note);
    }
    list.appendChild(card);
    li.append(time, list);
    return li;
  }

  /** «Prossimi giorni» e «Da pianificare»: nascoste se vuote. `plan`: il giorno di «Metti a…» (null: niente pulsante). */
  function renderList(section, info, list, tasks, now, { showDate = false, plan = null, today = null } = {}) {
    if (section === els.unplanned) {
      section.classList.remove('is-week');
      els.wkHint.hidden = true;
    }
    section.hidden = tasks.length === 0;
    info.textContent = tasks.length ? tasks.length + ' attività · ' + utils.formatDuration(T.totalMinutes(tasks)) : '';
    list.replaceChildren(...tasks.map(task => {
      const card = ctx.buildTask(task, now, { showDate });
      if (plan) card.querySelector('.task__meta').appendChild(planButton(task, plan, today));
      return card;
    }));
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
    const tasks = ctx.getState().tasks;
    const info = A.dayTasks(tasks, today, today);
    const rows = info.timed.length ? A.schedule(info.timed, today, now) : [];
    const key = scheduleKey(rows);
    let returns = null;
    const back = () => returns || (returns = A.returnsByDay(tasks, today));
    if (day) {
      if (key !== shownSchedule) renderDay(tasks, now, today, back());
      else moveLine(els.dayBody, rows);
    }
    if (side) {
      if (key !== shownSide) renderSide(tasks, now, today, back());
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
    (weekOn() ? [els.week, els.unplanned] : [els.cal, els.day]).forEach(el => { if (!el.hidden) M.slideIn(el, 0); });
  }

  /**
   * Una card trascinata con il mouse e lasciata su un giorno (`date`) o su «Da pianificare» (null): cambia solo il giorno
   * (Aura.agenda.moveTask), con l'avviso e «Annulla». Restituisce true se l'ha spostata.
   */
  function dropTask(id, date) {
    const today = utils.todayISO();
    const result = A.moveTask(ctx.getState().tasks, id, date, today);
    if (!result.changed) return false;
    ctx.setEdited(id); // nel mese la card arriva con il bagliore della modifica
    landedId = id;     // nella settimana anche
    if (!ctx.commit(result.tasks)) return false;
    ctx.showToast(A.moveText(result.previous.date, date, today), {
      action: 'Annulla',
      onAction: () => {
        const undo = T.updateTask(ctx.getState().tasks, id, T.editableFields(result.previous));
        if (undo.changed) ctx.commit(undo.tasks);
      }
    });
    return true;
  }

  /** Lasciata dove non resta: su «Da pianificare» un'attività che si ripete, e l'avviso spiega perché. */
  function refuseDrop(id, date, refusal) {
    if (refusal === 'repeat') ctx.showToast(A.REPEAT_NEEDS_DAY, { duration: 6000 });
  }

  /** La card da cui parte un trascinamento: una da fare, nella settimana o nell'Agenda del mese; mai «Torna: …». */
  function dragSource(el) {
    const node = el.closest('[data-drag], .task');
    if (!node || !els.tab.contains(node) || node.closest('.motion-ghosts')) return null;
    const id = node.dataset.drag || node.dataset.id;
    const task = ctx.getState().tasks.find(item => item.id === id);
    return task && !task.done ? { id, node } : null;
  }

  /** Dove si può lasciare: una colonna della settimana, un giorno del calendario, «Da pianificare». */
  function dropZone(el) {
    const day = el.closest('[data-drop-day], .cal__day');
    if (day && els.tab.contains(day)) return { date: day.dataset.dropDay || day.dataset.date, el: day };
    const plan = el.closest('[data-drop-unplanned]');
    return plan && els.tab.contains(plan) ? { date: null, el: plan } : null;
  }

  /** La card di un'attività nell'Agenda, per il trascinamento (gli id sono confrontati come testo, senza selettori). */
  function findCard(id) {
    return Array.from(els.tab.querySelectorAll('[data-drag], .task')).find(node => (node.dataset.drag || node.dataset.id) === id) || null;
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
    ctx.showToast('Pianificata per ' + A.dayShort(date, today), {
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
      tab: byId('tab-agenda'),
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
      upcoming: byId('agenda-upcoming'),
      upcomingInfo: byId('agenda-upcoming-info'),
      upcomingList: byId('agenda-upcoming-list'),
      unplanned: byId('agenda-unplanned'),
      unplannedInfo: byId('agenda-unplanned-info'),
      unplannedList: byId('agenda-unplanned-list'),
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
    // Trascinare con il mouse, sul computer: una card su un altro giorno o su «Da pianificare»
    dragCtl = D.init({
      root: els.tab,
      enabled: () => ctx.wideLayout(),
      source: dragSource,
      zone: dropZone,
      check: (id, date) => A.dropRefusal(ctx.getState().tasks.find(item => item.id === id), date, utils.todayISO()),
      drop: dropTask,
      refuse: refuseDrop,
      chip: id => {
        const task = ctx.getState().tasks.find(item => item.id === id);
        return task ? weekCard(task, new Date(), 'div') : null;
      },
      find: findCard,
      compact: node => node.classList.contains('wk-card')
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
    return { render, tick, isVisible, addPreset, refreshSide, isDragging: () => dragCtl.active(), step, goToday, weekCardOf, aimAt };
  }

  Aura.agendaUI = { init };
})(window.Aura = window.Aura || {});
