/*
 * Aura Tasks — logica dell'Agenda a calendario (P-003, passo 3.2; vedi docs/tre-modalita.md, «Agenda a calendario»).
 * Solo funzioni pure: griglia del mese e settimana del giorno scelto, con i puntini; il giorno scelto diviso tra
 * «In giornata» e «Con orario», con spazi liberi, linea dell'ora e sovrapposizioni; le volte in cui torneranno le attività
 * che si ripetono (P-005, passo 5.3); «Prossimi giorni», «Da pianificare» e le frasi. Sul computer (P-007, passo 7.2) la
 * settimana su sette colonne e le regole per trascinare un'attività con il mouse (vedi docs/computer.md). Niente DOM,
 * niente localStorage: l'interfaccia sta in js/ui-agenda.js e js/ui-drag.js.
 * Date 'YYYY-MM-DD' e mesi 'YYYY-MM', sempre in ora locale (vedi utils.js); orari in minuti dalla mezzanotte.
 */
(function (Aura) {
  'use strict';

  const { utils, tasks: T, lists: L, repeat: R, deadline: DL, vacation: V } = Aura;

  /**
   * Scelte e soglie dell'Agenda. `views`: viste del calendario, salvate in prefs.agendaView (la prima è quella di partenza);
   * sul computer le stesse due, «Mese» e «Settimana», in prefs.agendaWideView (P-007, passo 7.2).
   */
  const AGENDA = {
    views: ['month', 'week'],
    maxDots: 3,  // puntini sotto un giorno, al massimo
    minFree: 30, // minuti: uno spazio libero più corto non si mostra
    nowStep: 5,  // oggi gli spazi liberi partono da adesso, arrotondato ai 5 minuti dopo
    returnWeeks: 8, // le volte in cui tornano le attività che si ripetono: al massimo fino a 8 settimane da oggi
    dragStart: 6   // px: con il tasto premuto, il mouse che si sposta di meno fa ancora un clic; da qui si trascina
  };
  const DAY_MINUTES = 24 * 60;

  const monthName = new Intl.DateTimeFormat('it-IT', { month: 'long', year: 'numeric' });
  const longDay = new Intl.DateTimeFormat('it-IT', { weekday: 'long', day: 'numeric', month: 'long' });
  const longDayWithYear = new Intl.DateTimeFormat('it-IT', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const shortDay = new Intl.DateTimeFormat('it-IT', { weekday: 'short', day: 'numeric' });
  const shortDayWithMonth = new Intl.DateTimeFormat('it-IT', { weekday: 'short', day: 'numeric', month: 'short' });
  const weekdayShort = new Intl.DateTimeFormat('it-IT', { weekday: 'short' });
  const monthLong = new Intl.DateTimeFormat('it-IT', { month: 'long' });

  const pad2 = n => String(n).padStart(2, '0');

  /* ---------- Mesi e settimane ---------- */

  /** 'YYYY-MM-DD' → 'YYYY-MM'. */
  function monthOf(iso) {
    return iso.slice(0, 7);
  }

  /** true se `value` è un mese 'YYYY-MM' valido. */
  function isMonth(value) {
    return typeof value === 'string' && /^\d{4}-\d{2}$/.test(value) && utils.isISODate(value + '-01');
  }

  /** Il mese `step` mesi dopo `month` (prima, se negativo). */
  function addMonths(month, step) {
    const [year, number] = month.split('-').map(Number);
    const date = new Date(year, number - 1 + step, 1);
    return date.getFullYear() + '-' + pad2(date.getMonth() + 1);
  }

  /** Il lunedì della settimana di `iso`: le settimane partono da lunedì. */
  function mondayOf(iso) {
    return utils.addDays(iso, -((utils.parseISODate(iso).getDay() + 6) % 7));
  }

  /** I sette giorni della settimana di `iso`, da lunedì a domenica. */
  function weekOf(iso) {
    const monday = mondayOf(iso);
    return Array.from({ length: 7 }, (_, i) => utils.addDays(monday, i));
  }

  /**
   * Le settimane del mese, da lunedì, con null al posto dei giorni degli altri mesi (restano vuoti).
   * Da 4 righe (un febbraio di 28 giorni che comincia di lunedì) a 6 (un mese di 30 giorni che comincia di domenica).
   */
  function monthWeeks(month) {
    const last = utils.addDays(addMonths(month, 1) + '-01', -1);
    const weeks = [];
    for (let monday = mondayOf(month + '-01'); monday <= last; monday = utils.addDays(monday, 7)) {
      weeks.push(weekOf(monday).map(day => (monthOf(day) === month ? day : null)));
    }
    return weeks;
  }

  /* ---------- Calendario ---------- */

  /** Le attività da fare con un giorno, divise per giorno: { 'YYYY-MM-DD': [attività in ordine d'ora] }. */
  function openByDay(tasks) {
    const days = Object.create(null);
    tasks.forEach(task => {
      if (task.done || !task.date) return;
      if (!days[task.date]) days[task.date] = [];
      days[task.date].push(task);
    });
    Object.keys(days).forEach(day => days[day].sort(T.compareByTime));
    return days;
  }

  /**
   * Le volte in cui torneranno le attività che si ripetono (P-005, passo 5.3): anteprime calcolate dalla regola, non
   * attività. Per ogni serie, dalla sua volta da fare, i giorni della regola come se la si completasse adesso: il primo è
   * quello che darebbe Aura.repeat.afterDone() (dopo il più tardi tra il suo giorno e oggi), poi uno dopo l'altro, fino a
   * 8 settimane da oggi, o fino al giorno `horizon` se lo si passa (il piano di «Organizza» chiede fino al suo giorno, anche
   * più avanti: P-008). Restituisce { 'YYYY-MM-DD': [la volta da fare di ogni serie che torna quel giorno, in ordine d'ora] }.
   * Con due volte da fare nella stessa serie (può succedere dopo una sincronizzazione) si parte dalla più avanti, e nessuna
   * anteprima cade nel giorno di un'attività da fare della stessa serie, né in una vacanza che la ferma (P-018, passo 18.3).
   * Una regola che finisce si ferma alla sua ultima volta (P-021, passo 21.2; Aura.repeat.comingDays).
   */
  function returnsByDay(tasks, today, horizon = utils.addDays(today, 7 * AGENDA.returnWeeks)) {
    const series = new Map(); // serie → { task: la volta da fare più avanti, taken: giorni con un'attività da fare della serie }
    const entry = key => {
      if (!series.has(key)) series.set(key, { task: null, taken: new Set() });
      return series.get(key);
    };
    tasks.forEach(task => {
      if (task.done || !task.date || !(task.seriesId || task.repeat)) return;
      const item = entry(task.seriesId || task.id);
      item.taken.add(task.date);
      if (task.repeat && (!item.task || task.date > item.task.date)) item.task = task;
    });
    const days = Object.create(null);
    series.forEach(({ task, taken }) => {
      if (!task) return;
      R.comingDays(task.repeat, task.date, today, horizon).forEach(day => {
        if (taken.has(day) || V.rests(task, day)) return;
        if (!days[day]) days[day] = [];
        days[day].push(task);
      });
    });
    Object.keys(days).forEach(day => days[day].sort(T.compareByTime));
    return days;
  }

  /**
   * I puntini di un giorno: fino a tre, uno per attività da fare (`list`, in ordine d'ora), del colore della sua energia
   * ('low', 'medium', 'high'); in un giorno passato sono tutti 'late' (rossi: in ritardo).
   */
  function dots(list, past) {
    return list.slice(0, AGENDA.maxDots).map(task => (past ? 'late' : task.energy));
  }

  /**
   * Il calendario da disegnare. `view`: { mode: 'month' | 'week', month: 'YYYY-MM', selected: giorno scelto }.
   * Restituisce { month, rows }: `month` è il mese del titolo; `rows` sono le settimane, ognuna di sette caselle:
   * null (un giorno di un altro mese, vuoto) oppure { date, day, isToday, isSelected, isPast, count, dots, due, returns, rest }.
   * `due`: quante attività scadono quel giorno, e si fanno in un altro o non ne hanno uno (Aura.deadline.byDay).
   * `returns`: quante attività che si ripetono tornano quel giorno (da returnsByDay(), che si può passare già fatto).
   * `rest`: null, oppure { first, last } in un giorno di vacanza (dal Set `resting`, V.restDays()), che nella sua riga può
   * essere il primo o l'ultimo di una striscia.
   * Nella vista settimana c'è una riga sola, la settimana del giorno scelto, con tutti e sette i giorni.
   */
  function calendar(tasks, view, today, returns = returnsByDay(tasks, today), resting = new Set()) {
    const byDay = openByDay(tasks);
    const due = DL.byDay(tasks);
    const week = view.mode === 'week';
    const cell = (date, index, row) => {
      if (!date) return null;
      const list = byDay[date] || [];
      const isPast = date < today;
      return {
        date,
        day: Number(date.slice(8)),
        isToday: date === today,
        isSelected: date === view.selected,
        isPast,
        count: list.length,
        dots: dots(list, isPast),
        due: (due[date] || []).length,
        returns: (returns[date] || []).length,
        rest: resting.has(date) ? { first: !resting.has(row[index - 1]), last: !resting.has(row[index + 1]) } : null
      };
    };
    const rows = week ? [weekOf(view.selected)] : monthWeeks(view.month);
    return { month: week ? monthOf(view.selected) : view.month, rows: rows.map(row => row.map(cell)) };
  }

  /**
   * Frecce e scorrimento di lato: il mese o la settimana prima (step -1) o dopo (+1). Restituisce { month, selected }.
   * Nel mese si sceglie il primo giorno, oppure oggi se è il mese di oggi; nella settimana lo stesso giorno, 7 giorni prima o dopo.
   */
  function navigate(view, step, today) {
    if (view.mode === 'week') {
      const selected = utils.addDays(view.selected, 7 * step);
      return { month: monthOf(selected), selected };
    }
    const month = addMonths(view.month, step);
    return { month, selected: month === monthOf(today) ? today : month + '-01' };
  }

  /* ---------- Il giorno scelto ---------- */

  /** Il giorno di un'attività completata nel calendario: il suo giorno, oppure quello in cui è stata completata, se non ne aveva. */
  function doneDay(task) {
    if (task.date) return task.date;
    return Number.isFinite(task.completedAt) ? utils.todayISO(task.completedAt) : null;
  }

  /**
   * Il giorno scelto: le attività da fare di quel giorno e, se è un giorno passato, anche le completate (barrate).
   * Restituisce { untimed, timed, openCount, openMinutes, doneCount }: `untimed` («In giornata») ha prima quelle da fare,
   * al posto che hanno (Aura.tasks.placeOf); `timed` («Con orario») è in ordine d'ora.
   */
  function dayTasks(tasks, day, today) {
    const past = day < today;
    const list = tasks.filter(task => (task.done ? past && doneDay(task) === day : task.date === day));
    const open = list.filter(task => !task.done);
    const untimed = list
      .filter(task => !task.time)
      .sort((a, b) => (a.done === b.done ? T.compareByPlace(a, b) : a.done ? 1 : -1));
    const timed = list.filter(task => task.time).sort(T.compareByTime);
    return { untimed, timed, openCount: open.length, openMinutes: T.totalMinutes(open), doneCount: list.length - open.length };
  }

  /** Le attività che scadono il giorno `day` e che si fanno in un altro, o non ne hanno ancora uno (P-021, passo 21.1). */
  const dueOn = (tasks, day) => (DL.byDay(tasks)[day] || []).sort(T.compareByPlace);

  /** 'HH:MM' → minuti dalla mezzanotte. */
  function toMinutes(time) {
    return Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
  }

  /** Minuti dalla mezzanotte → 'HH:MM'. Oltre la mezzanotte si riparte da 00:00. */
  function formatMinutes(minutes) {
    const value = ((Math.round(minutes) % DAY_MINUTES) + DAY_MINUTES) % DAY_MINUTES;
    return pad2(Math.floor(value / 60)) + ':' + pad2(value % 60);
  }

  /**
   * Le righe di «Con orario» per il giorno `day`, adesso `now` (Date). `timed`: le attività con orario, in ordine d'ora.
   * - { kind: 'task', task, start, end, overlap }: `overlap` è il titolo dell'attività a cui si sovrappone (quella, tra le
   *   precedenti, che finisce più tardi), oppure null;
   * - { kind: 'free', from, to }: tra due attività, se c'è almeno mezz'ora libera;
   * - { kind: 'now', at }: solo oggi, al suo posto nell'ordine (prima della prima attività che comincia dopo adesso).
   * Orari in minuti dalla mezzanotte: un'attività può finire dopo la mezzanotte (end oltre 1440) e allora dopo di lei non
   * c'è spazio libero. Oggi gli spazi liberi contano da adesso, arrotondato ai 5 minuti dopo.
   * Un giorno passato ha solo le attività: niente spazi liberi, linea dell'ora o sovrapposizioni.
   * Con una lista scelta (`list`; P-013, passo 13.2) `timed` ha sempre tutte le attività del giorno, ma le righe sono solo
   * le sue, senza spazi liberi: un'ora occupata da un'altra lista non è libera. Una sovrapposizione con un'attività che non
   * si vede si dice sempre, anche su quella delle due che comincia prima.
   */
  function schedule(timed, day, now, list = null) {
    const today = utils.toISODate(now);
    const past = day < today;
    const isToday = day === today;
    const nowAt = now.getHours() * 60 + now.getMinutes();
    const freeFrom = Math.ceil(nowAt / AGENDA.nowStep) * AGENDA.nowStep;
    const rows = [];
    let nowPlaced = !isToday;
    let latest = null; // tra le attività già viste, quella che finisce più tardi: { end, title }
    timed.forEach((task, index) => {
      const start = toMinutes(task.time);
      const end = start + task.duration;
      const shown = L.isShown(task, list);
      if (past) {
        if (shown) rows.push({ kind: 'task', task, start, end, overlap: null });
        return;
      }
      if (!nowPlaced && start > nowAt) {
        rows.push({ kind: 'now', at: nowAt });
        nowPlaced = true;
      }
      if (latest && !list) {
        const from = isToday ? Math.max(latest.end, freeFrom) : latest.end;
        if (start - from >= AGENDA.minFree) rows.push({ kind: 'free', from, to: start });
      }
      if (shown) {
        const before = latest && start < latest.end ? latest.title : null;
        const hidden = before ? null : timed.slice(index + 1).find(other => !L.isShown(other, list) && toMinutes(other.time) < end);
        rows.push({ kind: 'task', task, start, end, overlap: before || (hidden ? hidden.title : null) });
      }
      if (!latest || end > latest.end) latest = { end, title: task.title };
    });
    if (!nowPlaced) rows.push({ kind: 'now', at: nowAt });
    return rows;
  }

  /* ---------- Sotto il giorno scelto ---------- */

  /** «Prossimi giorni»: le attività da fare da domani in poi, in ordine di data e ora, tranne quelle del giorno scelto. */
  function upcoming(tasks, today, selected) {
    return tasks.filter(task => !task.done && task.date && task.date > today && task.date !== selected).sort(T.compareByDate);
  }

  /**
   * «Prossimi giorni» diviso per giorno (P-012, passo 12.4), da upcoming(), che è già in ordine: [{ date, tasks, month }].
   * `month` ('YYYY-MM') è il mese da scrivere sopra il giorno, quando lì ne comincia uno che non è quello di oggi: dentro lo
   * stesso mese bastano il nome e il numero del giorno. Negli altri giorni è null.
   */
  function upcomingDays(list, today) {
    const days = [];
    let month = monthOf(today);
    list.forEach(task => {
      const last = days[days.length - 1];
      if (last && last.date === task.date) {
        last.tasks.push(task);
        return;
      }
      const its = monthOf(task.date);
      days.push({ date: task.date, tasks: [task], month: its === month ? null : its });
      month = its;
    });
    return days;
  }

  /** «Da pianificare»: le attività da fare senza giorno, al posto che hanno (Aura.tasks.placeOf). */
  function unplanned(tasks) {
    return tasks.filter(task => !task.done && !task.date).sort(T.compareByPlace);
  }

  /** Il giorno che «Metti a…» e «Nuova attività» propongono: il giorno scelto, mai uno passato (allora null). */
  function planDate(selected, today) {
    return selected >= today ? selected : null;
  }

  /**
   * true se l'attività si vede nell'Agenda con questo giorno scelto: da fare senza giorno («Da pianificare») o da domani in
   * poi («Prossimi giorni»), da fare nel giorno scelto (anche oggi o un giorno passato), completata in un giorno passato scelto.
   */
  function isInAgenda(task, today, selected) {
    if (task.done) return selected < today && doneDay(task) === selected;
    return !task.date || task.date > today || task.date === selected;
  }

  /* ---------- La settimana sul computer (P-007, passo 7.2) ---------- */

  /**
   * Le sette colonne della settimana di `day`, da lunedì: la vista «Settimana» sul computer. Per ogni giorno
   * { date, isToday, isPast, info, tasks, due, returns }: `info` è dayTasks() (i numeri del giorno); `tasks` le sue attività
   * nell'ordine del giorno scelto, prima quelle di «In giornata» e poi quelle di «Con orario», in ordine d'ora (in un giorno
   * passato anche le completate); `due` quelle che scadono (dueOn()); `returns` le attività che si ripetono e tornano quel giorno
   * (da returnsByDay(), che si può passare già fatto).
   */
  function weekColumns(tasks, day, today, returns = returnsByDay(tasks, today)) {
    return weekOf(day).map(date => {
      const info = dayTasks(tasks, date, today);
      return { date, isToday: date === today, isPast: date < today, info, tasks: info.untimed.concat(info.timed), due: dueOn(tasks, date), returns: returns[date] || [] };
    });
  }

  /**
   * Il giorno che «Nuova attività» propone con la settimana, dove nessun giorno è scelto: oggi, se è nella settimana di
   * `day`; il lunedì di una settimana che deve ancora venire; nessuno (null) in una settimana passata.
   */
  function weekPreset(day, today) {
    const monday = mondayOf(day);
    if (monday > today) return monday;
    return utils.addDays(monday, 6) >= today ? today : null;
  }

  /**
   * true se l'attività si vede con la settimana di `day` sul computer: da fare senza giorno («Da pianificare») o in un
   * giorno della settimana (anche in ritardo), completata in un giorno passato della settimana.
   */
  function isInWeek(task, today, day) {
    const monday = mondayOf(day);
    const inside = date => Boolean(date) && date >= monday && date <= utils.addDays(monday, 6);
    if (task.done) {
      const done = doneDay(task);
      return inside(done) && done < today;
    }
    return !task.date || inside(task.date);
  }

  /* ---------- Trascinare con il mouse (P-007, passo 7.2) ---------- */

  /**
   * true se il tasto premuto può far partire un trascinamento: solo il mouse o il trackpad, con il tasto principale. Con il
   * dito e con la penna si scorre la pagina e si scorrono le card, come sempre (P-005, passo 5.2).
   */
  function dragAccepts(pointer) {
    return Boolean(pointer) && pointer.pointerType === 'mouse' && pointer.button === 0 && pointer.isPrimary !== false;
  }

  /** true quando il mouse, con il tasto premuto, si è spostato di almeno 6 px dal punto di partenza: allora si trascina. */
  function dragStarted(dx, dy) {
    return Math.hypot(dx, dy) >= AGENDA.dragStart;
  }

  /**
   * Perché un'attività trascinata non si lascia su `date`, un giorno 'YYYY-MM-DD' oppure null («Da pianificare»); null se
   * si può. I motivi: 'gone' (non c'è più), 'done' (completata: non si trascina), 'invalid' (non è un giorno), 'same' (è
   * già lì), 'past' (un giorno passato: quelle in ritardo vanno su oggi o dopo), 'repeat' (si ripete: ha sempre un giorno,
   * e senza smetterebbe di ripetersi, P-005 passo 5.1).
   */
  function dropRefusal(task, date, today) {
    if (!task) return 'gone';
    if (task.done) return 'done';
    if (date === null) {
      if (!task.date) return 'same';
      return task.repeat ? 'repeat' : null;
    }
    if (typeof date !== 'string' || !utils.isISODate(date)) return 'invalid';
    if (date === task.date) return 'same';
    return date < today ? 'past' : null;
  }

  /**
   * Sposta un'attività trascinata su `date` (null: «Da pianificare»). Cambia solo il giorno, come «Metti a…»: ora, durata,
   * energia, promemoria e regola restano; di un'attività che si ripete si sposta solo quella volta, come cambiandone il
   * giorno nel foglio di modifica. Senza giorno se ne va anche l'ora, che da sola non c'è (anche nel foglio di modifica), e una
   * scadenza di oggi o già passata, che la rimetterebbe subito lì (Aura.deadline.keptAt).
   * Restituisce { tasks, previous, changed, refusal }: con un motivo di dropRefusal() `tasks` è lo stesso elenco ricevuto.
   */
  function moveTask(tasks, id, date, today) {
    const task = tasks.find(item => item.id === id) || null;
    const refusal = dropRefusal(task, date, today);
    if (refusal) return { tasks, previous: task, changed: false, refusal };
    return { ...T.updateTask(tasks, id, { ...T.editableFields(task), date, deadline: DL.keptAt(task, date, today) }), refusal: null };
  }

  /* ---------- Frasi ---------- */

  /** "giovedì 19 novembre", con l'anno se non è quello di oggi: mai "oggi" o "domani" (come dayWords()). */
  const dayLong = (day, today) =>
    (day.slice(0, 4) === today.slice(0, 4) ? longDay : longDayWithYear).format(utils.parseISODate(day));

  /** "Novembre 2026". */
  function monthTitle(month) {
    return utils.capitalize(monthName.format(utils.parseISODate(month + '-01')));
  }

  /** Titolo del giorno scelto: "Oggi · giovedì 19 novembre", "Domani · …", "Ieri · …", altrimenti "Sabato 21 novembre". */
  function dayTitle(day, today) {
    const diff = utils.daysBetween(today, day);
    const label = dayLong(day, today);
    if (diff === 0) return 'Oggi · ' + label;
    if (diff === 1) return 'Domani · ' + label;
    if (diff === -1) return 'Ieri · ' + label;
    return utils.capitalize(label);
  }

  /** "oggi", "domani", "gio 19" (nel mese di oggi) oppure "gio 3 dic": per «Metti a…» e per il suo avviso. */
  function dayShort(day, today) {
    const diff = utils.daysBetween(today, day);
    if (diff === 0) return 'oggi';
    if (diff === 1) return 'domani';
    return (monthOf(day) === monthOf(today) ? shortDay : shortDayWithMonth).format(utils.parseISODate(day));
  }

  /**
   * Riga accanto al titolo del giorno, da dayTasks(): "5 attività · 3 h 30 min" e, in un giorno passato, "2 completate". In un
   * giorno di vacanza (`resting`) comincia da lì: "In vacanza · 1 attività · 30 min".
   */
  function dayInfo(day, resting = false) {
    const parts = resting ? ['In vacanza'] : [];
    if (day.openCount) parts.push(day.openCount + ' attività · ' + utils.formatDuration(day.openMinutes));
    if (day.doneCount) parts.push(day.doneCount === 1 ? '1 completata' : day.doneCount + ' completate');
    return parts.join(' · ');
  }

  /** "oggi", "domani" oppure "giovedì 26 novembre": il giorno per esteso, nelle frasi e per il lettore di schermo. */
  function dayWords(day, today) {
    const diff = utils.daysBetween(today, day);
    return diff === 0 ? 'oggi' : diff === 1 ? 'domani' : dayLong(day, today);
  }

  /**
   * Un giorno vuoto: libero, con l'invito ad aggiungere qualcosa; un giorno passato non ha inviti. Con una lista scelta è
   * vuota la lista, e il giorno può non essere libero: "Niente in «Lavoro» per domani."
   */
  function emptyText(day, today, list = null) {
    if (list) return 'Niente in «' + list.name + '» ' + (day < today ? 'in questo giorno' : 'per ' + dayWords(day, today)) + '.';
    if (day < today) return 'Nessuna attività in questo giorno.';
    return 'Giornata libera. Con «Nuova\u00a0attività» aggiungi qualcosa per ' + dayWords(day, today) + '.'; // il nome del pulsante non va a capo
  }

  /**
   * Quello che il lettore di schermo dice di un giorno del calendario: "Giovedì 19 novembre, oggi, 3 attività", e
   * "…, libero, torna un'attività che si ripete" nei giorni in cui ne torna qualcuna, o "…, scade un'attività" in quelli in cui
   * ne scade una. Con una lista scelta (`list`) un giorno senza le sue attività non si dice libero. Un giorno di vacanza lo dice
   * prima del resto.
   */
  function cellLabel(cell, today, list = null) {
    const parts = [utils.capitalize(dayLong(cell.date, today))];
    if (cell.isToday) parts.push('oggi');
    if (cell.rest) parts.push('in vacanza');
    if (cell.count) parts.push(cell.count + ' attività' + (cell.isPast ? ' in ritardo' : ''));
    else parts.push(cell.isPast || list ? 'nessuna attività' : 'libero');
    if (cell.due) parts.push(DL.cellText(cell.due, cell.isPast));
    if (cell.returns) parts.push(cell.returns === 1 ? 'torna un\'attività che si ripete' : 'tornano ' + cell.returns + ' attività che si ripetono');
    return parts.join(', ');
  }

  /** La riga di una volta che tornerà: "Torna: Palestra · 18:00" (senza ora, "Torna: Palestra"). Il «·» non comincia una riga. */
  function returnText(task) {
    return 'Torna: ' + task.title + (task.time ? '\u00a0· ' + task.time : '');
  }

  /** La stessa riga per il lettore di schermo, con la regola e che cosa fa: "Torna: Palestra alle 18:00, ogni giovedì. Apri quella da fare". */
  function returnSpoken(task, today = null) {
    const rule = R.label(task.repeat, today);
    return 'Torna: ' + task.title + (task.time ? ' alle ' + task.time : '') + ', ' + rule.charAt(0).toLowerCase() + rule.slice(1) +
      '. Apri quella da fare';
  }

  /** Uno spazio libero, per il lettore di schermo: "Libero dalle 09:30 alle 11:30 · 2 h". */
  function freeLabel(from, to) {
    return 'Libero dalle ' + formatMinutes(from) + ' alle ' + formatMinutes(to) + ' · ' + utils.formatDuration(to - from);
  }

  /** Lo stesso, da vedere: due pezzi corti, "09:30–11:30" (dopo «Libero») e "2 h", che stanno su una riga anche sul telefono. */
  function freeParts(from, to) {
    return { hours: formatMinutes(from) + '–' + formatMinutes(to), length: utils.formatDuration(to - from) };
  }

  /** Accanto a «La tua giornata», da dayTasks(): "4 con l'ora · 2 h 35 min"; senza attività con l'ora, niente. */
  function timedInfo(day) {
    const open = day.timed.filter(task => !task.done);
    return open.length ? open.length + ' con l\'ora · ' + utils.formatDuration(T.totalMinutes(open)) : '';
  }

  /**
   * Le attività di oggi senza ora, in cima a «La tua giornata» (P-012, passo 12.4): lì sono una riga sola, perché le card
   * sono già nella lista accanto. { title: "5 attività senza ora", text: "3 h 40 min · qui accanto" }. Con una lista scelta
   * (`list`; P-013, passo 13.2) accanto ci sono solo le sue, e «qui accanto» non si dice. Senza nessuna, ma con attività in
   * ritardo che «Organizza» può mettere in fila oggi (`late`), dice quello; altrimenti null.
   */
  function looseText(day, late = false, list = null) {
    const open = day.untimed.filter(task => !task.done);
    if (open.length) {
      return { title: open.length + ' attività senza ora', text: utils.formatDuration(T.totalMinutes(open)) + (list ? '' : ' · qui accanto') };
    }
    return late ? { title: 'Qualcosa è in ritardo', text: 'Con «Organizza» trova posto oggi' } : null;
  }

  /**
   * Al posto delle ore, in «La tua giornata», quando niente di oggi ne ha una: `loose` dice se ci sono attività senza ora,
   * `canOrganize` se «Organizza» può metterne in fila qualcuna. Senza attività, la frase della giornata libera.
   */
  function noHoursText(loose, canOrganize, today) {
    if (!loose) return emptyText(today, today);
    return canOrganize
      ? 'Niente ha ancora un\'ora. Con «Organizza» Aura mette le attività in fila negli orari liberi.'
      : 'Oggi niente ha un\'ora precisa: decidi tu quando.';
  }

  /**
   * Il titolo della settimana di `day`: "7 – 13 dicembre", "30 novembre – 6 dicembre"; con l'anno se non è quello di oggi,
   * "4 – 10 gennaio 2027", e a cavallo di due anni su tutti e due, "28 dicembre 2026 – 3 gennaio 2027".
   */
  function weekTitle(day, today) {
    const monday = mondayOf(day);
    const sunday = utils.addDays(monday, 6);
    const month = iso => ' ' + monthLong.format(utils.parseISODate(iso));
    const first = Number(monday.slice(8));
    const last = Number(sunday.slice(8)) + month(sunday);
    if (monday.slice(0, 4) !== sunday.slice(0, 4)) return first + month(monday) + ' ' + monday.slice(0, 4) + ' – ' + last + ' ' + sunday.slice(0, 4);
    const year = sunday.slice(0, 4) === today.slice(0, 4) ? '' : ' ' + sunday.slice(0, 4);
    return (monthOf(monday) === monthOf(sunday) ? first : first + month(monday)) + ' – ' + last + year;
  }

  /** Il nome breve del giorno, in cima alla sua colonna: "Gio". */
  function weekdayName(day) {
    return utils.capitalize(weekdayShort.format(utils.parseISODate(day)).replace('.', ''));
  }

  /** Il nome sopra il numero, accanto alle attività di «Prossimi giorni»: "Domani", poi "Sab", "Dom"… */
  function nextName(day, today) {
    return utils.daysBetween(today, day) === 1 ? 'Domani' : weekdayName(day);
  }

  /** Il giorno di una colonna per il lettore di schermo: "Giovedì 10 dicembre, oggi" (", domani", ", ieri"). */
  function columnLabel(day, today) {
    const diff = utils.daysBetween(today, day);
    const label = utils.capitalize(dayLong(day, today));
    return label + (diff === 0 ? ', oggi' : diff === 1 ? ', domani' : diff === -1 ? ', ieri' : '');
  }

  /**
   * Le parti di una riga corta, unite da « · », che dove c'è poco posto vanno a capo solo dopo un «·»: mai un «·» a
   * inizio riga, mai «3 h» staccato da «25 min» (spazi unificatori, U+00A0, dentro le parti e prima di ogni «·»).
   */
  const joinTight = parts => parts.map(part => part.replace(/ /g, '\u00a0')).join('\u00a0· ');

  /**
   * La riga sotto il nome del giorno: i numeri del giorno (dayInfo()), oppure "Libero" ("Nessuna attività" se è passato, o se
   * con una lista scelta sono solo le sue a mancare). In un giorno di vacanza (`resting`), "In vacanza".
   */
  function columnInfo(info, day, today, list = null, resting = false) {
    const text = dayInfo(info, resting);
    return text ? joinTight(text.split(' · ')) : day < today || list ? 'Nessuna attività' : 'Libero';
  }

  /** Quante attività di questi giorni non si vedono, con una lista scelta: quelle di dayTasks() fuori da lei. */
  function outside(tasks, days, today, list) {
    if (!list) return 0;
    const others = tasks.filter(task => !L.isShown(task, list));
    return days.reduce((sum, day) => {
      const { untimed, timed } = dayTasks(others, day, today);
      return sum + untimed.length + timed.length;
    }, 0);
  }

  /** «Aggiungi» in fondo a una colonna, per il lettore di schermo: "Aggiungi un'attività per venerdì 11 dicembre". */
  function addLabel(day, today) {
    return 'Aggiungi un\'attività per ' + dayWords(day, today);
  }

  /**
   * La card di un'attività nella settimana (e in «Da pianificare» con la settimana): { time, late, overdue, meta, due, repeat,
   * label }. `late`: da fare in un giorno passato (`overdue`, la card è rossa), oppure di oggi con l'ora già passata (l'ora
   * diventa rossa). `meta`: "1 h 30 min ·
   * Alta", con "in ritardo" in un giorno passato; di una completata solo la durata. `due`: la scadenza (Aura.deadline.chip), o
   * null. `repeat`: il simbolo ↻. `label`: quello
   * che dice il lettore di schermo, che apre la modifica: "Modifica: Palestra, alle 18:00, 1 h, energia alta, si ripete
   * ogni lunedì e giovedì", e in fondo la lista (P-013) se ne ha una: `list` è il suo nome.
   */
  function weekCard(task, now, list = '') {
    const today = utils.toISODate(now);
    const overdue = !task.done && Boolean(task.date) && task.date < today;
    const passed = T.isTimePassed(task, now);
    const energy = T.ENERGY[task.energy].label;
    const duration = utils.formatDuration(task.duration);
    const meta = task.done ? [duration] : [duration, energy].concat(overdue ? ['in ritardo'] : []);
    const spoken = ['Modifica: ' + task.title];
    if (task.time) spoken.push((passed ? 'in ritardo, era alle ' : 'alle ') + task.time);
    spoken.push(duration);
    if (!task.done) spoken.push('energia ' + energy.toLowerCase());
    const repeat = !task.done && Boolean(task.repeat);
    if (repeat) {
      const rule = R.spokenLabel(task.repeat, today);
      spoken.push(rule.charAt(0).toLowerCase() + rule.slice(1));
    }
    const due = DL.chip(task, today);
    if (due) spoken.push(due.text);
    if (overdue) spoken.push('in ritardo');
    if (task.done) spoken.push('completata');
    if (list) spoken.push('lista ' + list);
    return { time: task.time || '', late: overdue || passed, overdue, meta: joinTight(meta), due, repeat, label: spoken.join(', ') };
  }

  /**
   * L'avviso dopo uno spostamento: "Spostata a ven 11", "Pianificata per oggi" (da «Da pianificare»), "Ora è in «Da
   * pianificare»". Per un'attività che si ripete dice che non cambia la regola: "Spostata a domani, solo questa volta".
   */
  function moveText(from, to, today, repeat = null) {
    if (!to) return 'Ora è in «Da pianificare»';
    return (from ? 'Spostata a ' : 'Pianificata per ') + dayShort(to, today) + (repeat ? ', solo questa volta' : '');
  }

  /** L'avviso quando un'attività che si ripete arriva su «Da pianificare»: lì non resta (dropRefusal(), 'repeat'). */
  const REPEAT_NEEDS_DAY = 'Si ripete, quindi ha sempre un giorno. Per smettere, aprila e in «Si ripete» scegli «Mai».';

  Aura.agenda = {
    AGENDA,
    monthOf,
    isMonth,
    addMonths,
    mondayOf,
    weekOf,
    monthWeeks,
    openByDay,
    returnsByDay,
    dueOn,
    dots,
    calendar,
    navigate,
    doneDay,
    dayTasks,
    toMinutes,
    formatMinutes,
    schedule,
    upcoming,
    upcomingDays,
    unplanned,
    planDate,
    isInAgenda,
    monthTitle,
    dayTitle,
    dayShort,
    dayLong,
    dayWords,
    dayInfo,
    emptyText,
    cellLabel,
    returnText,
    returnSpoken,
    freeLabel,
    freeParts,
    timedInfo,
    looseText,
    noHoursText,
    weekColumns,
    weekPreset,
    isInWeek,
    dragAccepts,
    dragStarted,
    dropRefusal,
    moveTask,
    weekTitle,
    weekdayName,
    nextName,
    columnLabel,
    joinTight,
    columnInfo,
    outside,
    addLabel,
    weekCard,
    moveText,
    REPEAT_NEEDS_DAY
  };
})(window.Aura = window.Aura || {});
