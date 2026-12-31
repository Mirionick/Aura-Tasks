/*
 * Aura Tasks — «Organizza la giornata» (P-008, passo 8.1): logica pura.
 * plan() mette in fila le attività senza ora di un giorno negli spazi liberi tra gli impegni, dentro «la tua giornata»
 * (dalle… alle…), con le pause, e dice che cosa non ci sta. apply() dà a ognuna l'ora del piano, undo() la toglie.
 * Regole e numeri stanno in ORGANIZE (vedi docs/organizza-giornata.md). Niente DOM, niente localStorage.
 */
(function (Aura) {
  'use strict';

  const { utils, deadline: DL, tasks: T, focus: F, agenda: A } = Aura;

  const ORGANIZE = {
    day: { from: '09:00', to: '20:00' }, // «la tua giornata» all'inizio; si cambia nel foglio e si salva in prefs.organize
    minDay: 30, // minuti: una giornata più corta non vale, e torna quella di partenza
    pause: 10,  // minuti di pausa prima e dopo un impegno, e tra un'attività e l'altra del piano (un multiplo di `step`)
    step: 5,    // le ore del piano sono tonde ai 5 minuti
    tries: 20000 // passi al massimo, in tutto il piano, per cercare tra i modi di dividere le attività tra gli spazi (pack())
  };
  const DAY_MINUTES = 24 * 60;

  const roundUp = minutes => Math.ceil(minutes / ORGANIZE.step) * ORGANIZE.step;
  // Oggi si comincia dopo adesso, alla prima ora tonda ai 5 minuti: alle 9:40 e alle 9:42 si parte dalle 9:45
  const nextStep = minutes => Math.floor(minutes / ORGANIZE.step) * ORGANIZE.step + ORGANIZE.step;
  const minuteOf = date => date.getHours() * 60 + date.getMinutes();
  const energyOrder = task => (T.ENERGY[task.energy] || T.ENERGY.medium).order;

  /** «La tua giornata» salvata: { from, to } in 'HH:MM', lunga almeno ORGANIZE.minDay minuti; altrimenti quella di partenza. */
  function cleanDay(raw) {
    const ok = Boolean(raw) && utils.isTime(raw.from) && utils.isTime(raw.to) &&
      A.toMinutes(raw.to) - A.toMinutes(raw.from) >= ORGANIZE.minDay;
    return ok ? { from: raw.from, to: raw.to } : { ...ORGANIZE.day };
  }

  /**
   * Le attività da mettere in fila nel giorno `day`, nell'ordine dell'urgenza: se `day` è oggi, prima quelle in ritardo
   * senza ora (dal giorno più vecchio), poi quelle del giorno senza ora, nell'ordine di «In giornata».
   * Mai le completate, quelle che si ripetono (l'ora data a una volta passerebbe alle volte dopo, P-005), quella del focus
   * in corso (`focusId`) e quelle che hanno già un'ora. Un giorno passato non ne ha.
   */
  function candidates(tasks, day, today, focusId = null) {
    if (!utils.isISODate(day) || day < today) return [];
    const open = tasks.filter(task => !task.done && !task.repeat && !task.time && task.date && task.id !== focusId);
    const late = day === today
      ? open.filter(task => task.date < today).sort((a, b) => (a.date === b.date ? T.compareByPlace(a, b) : a.date < b.date ? -1 : 1))
      : [];
    const last = task => Number(DL.isLast(task, day));
    return late.concat(open.filter(task => task.date === day).sort((a, b) => last(b) - last(a) || T.compareByPlace(a, b)));
  }

  /**
   * Le attività del giorno `day` senza ora che si ripetono: restano senza ora (candidates()), e il foglio lo dice.
   */
  function repeating(tasks, day, focusId = null) {
    return tasks.filter(task => !task.done && task.repeat && !task.time && task.date === day && task.id !== focusId).sort(T.compareByPlace);
  }

  /**
   * Gli impegni del giorno `day`: le attività da fare con l'ora e le volte che tornano quel giorno con l'ora (le righe
   * «Torna: …» di P-005, passo 5.3: `returns` da A.returnsByDay(), calcolate fino a `day` anche oltre le 8 settimane che
   * mostra l'Agenda, o passate già fatte). Le completate non occupano tempo. [{ start, end, task, back }] in ordine d'ora,
   * in minuti dalla mezzanotte; `back` è true per una volta che torna.
   */
  function commitments(tasks, day, today, returns = A.returnsByDay(tasks, today, day)) {
    const block = (task, back) => {
      const start = A.toMinutes(task.time);
      return { start, end: start + task.duration, task, back };
    };
    return tasks.filter(task => !task.done && task.date === day && task.time).map(task => block(task, false))
      .concat((returns[day] || []).filter(task => task.time).map(task => block(task, true)))
      .sort((a, b) => a.start - b.start || a.end - b.end);
  }

  /** Gli spazi liberi da `begin` a `end` (minuti) intorno agli impegni, ognuno con la sua pausa prima e dopo: [{ from, to }]. */
  function freeSpans(begin, end, blocks) {
    const spans = [];
    let from = begin;
    blocks.forEach(block => {
      const to = Math.min(block.start - ORGANIZE.pause, end);
      if (to > from) spans.push({ from, to });
      from = Math.max(from, block.end + ORGANIZE.pause);
    });
    if (end > from) spans.push({ from, to: end });
    return spans;
  }

  /**
   * Ognuna, nell'ordine dato, nel primo spazio dove ci sta intera, da un'ora tonda; dopo di lei la pausa.
   * { placed, left }.
   */
  function place(order, spans) {
    const free = spans.map(span => ({ ...span }));
    const placed = [];
    const left = [];
    order.forEach(task => {
      const span = free.find(item => roundUp(item.from) + task.duration <= item.to);
      if (!span) {
        left.push(task);
        return;
      }
      const start = roundUp(span.from);
      placed.push({ task, start, end: start + task.duration });
      span.from = start + task.duration + ORGANIZE.pause;
    });
    return { placed, left };
  }

  /**
   * Si possono mettere in fila tutte le attività di `list` negli spazi `spans`, anche spostandole da uno spazio all'altro?
   * Restituisce, per ogni spazio, le attività che ci vanno (nell'ordine di `list`), o null se non c'è modo.
   * In uno spazio ognuna occupa la sua durata tonda ai 5 minuti più la pausa, tranne l'ultima, che occupa solo la sua
   * durata: per ultima conviene quella che arrotondando perde più minuti (`waste`). Dato che ogni spazio comincia a un'ora
   * tonda e la pausa è tonda, quanto serve non dipende dall'ordine delle altre (vedi place()).
   * Prima due prove veloci, dalle più lunghe: ognuna nel primo spazio dove ci sta, poi in quello dove avanza meno posto.
   * Se non bastano, la ricerca tra tutti i modi, che salta quelli uguali (due spazi con lo stesso posto, due attività
   * uguali scambiate, un modo già provato), e quelli dove il posto rimasto non basta più. Ogni passo consuma uno di
   * `budget.tries`, condiviso da tutto il piano così il piano esce subito: finiti i passi, la ricerca dice di no.
   */
  function pack(list, spans, budget) {
    const pause = ORGANIZE.pause;
    const items = list.map((task, index) => {
      const rounded = roundUp(task.duration);
      return { task, index, size: rounded + pause, waste: rounded - task.duration };
    }).sort((a, b) => b.size - a.size || b.waste - a.waste || a.index - b.index);
    const empty = () => spans.map(span => ({ room: span.to - roundUp(span.from), used: 0, waste: 0, items: [] }));
    // `used`: durate tonde e pause di chi c'è già. Ci sta anche `item` se, con l'ultima giusta, si finisce in tempo.
    const fits = (bin, item) => bin.used + item.size - pause - Math.max(bin.waste, item.waste) <= bin.room;
    const put = (bin, item) => {
      bin.used += item.size;
      bin.waste = Math.max(bin.waste, item.waste);
      bin.items.push(item);
    };
    const result = bins => bins.map(bin => bin.items.slice().sort((a, b) => a.index - b.index).map(item => item.task));
    const greedy = tightest => {
      const bins = empty();
      const ok = items.every(item => {
        const options = bins.filter(bin => fits(bin, item));
        if (!options.length) return false;
        put(tightest ? options.reduce((best, bin) => (bin.room - bin.used < best.room - best.used ? bin : best)) : options[0], item);
        return true;
      });
      return ok ? result(bins) : null;
    };
    const quick = greedy(false) || greedy(true);
    if (quick) return quick;

    const bins = empty();
    // Quanto posto può ancora prendere ogni spazio, al massimo: serve per fermarsi presto
    const most = bin => Math.max(0, bin.room - bin.used + pause + ORGANIZE.step - 1);
    const rest = [];
    for (let i = items.length - 1, sum = 0; i >= 0; i -= 1) {
      sum += items[i].size;
      rest[i] = sum;
    }
    const state = bin => (bin.room - bin.used) + '/' + bin.waste;
    const failed = new Set(); // i modi già provati senza riuscita: lo stesso posto negli spazi, dalla stessa attività
    const search = (i, from) => {
      if (i === items.length) return true;
      if (budget.tries <= 0) return false;
      const item = items[i];
      const twin = i > 0 && items[i - 1].size === item.size && items[i - 1].waste === item.waste;
      const start = twin ? from : 0; // due attività uguali di fila: la seconda non va in uno spazio prima della prima
      const key = i + ':' + bins.slice(0, start).map(state).sort().join() + '|' + bins.slice(start).map(state).sort().join();
      if (failed.has(key)) return false;
      budget.tries -= 1;
      if (bins.reduce((sum, bin) => sum + most(bin), 0) >= rest[i]) {
        const tried = new Set();
        for (let j = start; j < bins.length; j += 1) {
          const bin = bins[j];
          if (!fits(bin, item) || tried.has(state(bin))) continue;
          tried.add(state(bin));
          const { used, waste } = bin;
          put(bin, item);
          if (search(i + 1, j)) return true;
          bin.items.pop();
          Object.assign(bin, { used, waste });
        }
      }
      if (budget.tries > 0) failed.add(key);
      return false;
    };
    return search(0, 0) ? result(bins) : null;
  }

  /**
   * Chi entra e dove, nel giorno `day`. Prima si sceglie chi entra, nell'ordine dell'urgenza (`order`, da candidates()):
   * ognuna entra se c'è un modo di mettere in fila lei e quelle già entrate, anche spostandole da uno spazio all'altro
   * (pack()); restano fuori le meno urgenti, e solo se non c'è modo. Poi quelle che entrano si mettono in fila dalla
   * prima ora libera: prima quelle in ritardo, poi le altre, dalle più impegnative (energia Alta, Media, Bassa); a pari
   * merito nell'ordine dell'urgenza. Se così una non trovasse più posto, vale il modo trovato da pack(), e in ogni spazio
   * lo stesso ordine (con per ultima, se serve, quella che arrotondando perde più minuti).
   * { placed: in ordine d'ora, left: nell'ordine dell'urgenza }.
   */
  function arrange(order, spans, day) {
    const budget = { tries: ORGANIZE.tries };
    const late = task => (task.date < day ? 1 : 0);
    const byEnergy = (a, b) => late(b) - late(a) || energyOrder(b) - energyOrder(a);
    const byStart = (a, b) => a.start - b.start;
    let chosen = [];
    let packed = spans.map(() => []);
    const left = [];
    // La più corta rimasta fuori di sicuro: una lunga almeno quanto lei non può entrare dopo, perché quelle entrate
    // possono solo aumentare (la ricerca si salta). Non vale se la ricerca si è fermata per i passi finiti.
    let shortest = Infinity;
    order.forEach(task => {
      const next = task.duration < shortest ? pack(chosen.concat(task), spans, budget) : null;
      if (!next) {
        if (budget.tries > 0) shortest = Math.min(shortest, task.duration);
        left.push(task);
        return;
      }
      chosen = chosen.concat(task);
      packed = next;
    });
    const fine = place(chosen.slice().sort(byEnergy), spans);
    if (!fine.left.length) return { placed: fine.placed.sort(byStart), left };
    const waste = task => roundUp(task.duration) - task.duration;
    const placed = [];
    spans.forEach((span, j) => {
      const list = packed[j].slice().sort(byEnergy);
      let row = place(list, [span]);
      if (row.left.length) {
        const last = list.reduce((most, task) => (waste(task) > waste(most) ? task : most));
        row = place(list.filter(task => task !== last).concat(last), [span]);
      }
      placed.push(...row.placed);
    });
    return { placed: placed.sort(byStart), left };
  }

  /**
   * Il piano del giorno `day` ('YYYY-MM-DD'), adesso `now` (ms). `range`: «la tua giornata», { from, to } (cleanDay());
   * `exclude`: gli id tolti dal piano con la spunta, che restano senza ora; `focus`: la sessione del focus in corso, o null.
   * Restituisce { day, today, begin, end, items, off, left, busy }:
   * - `items`: [{ task, start, end, late }] in ordine d'ora, le attività che prendono un'ora (`late`: in ritardo, era per
   *   un giorno prima);
   * - `off`: quelle tolte con la spunta; `left`: quelle che non ci stanno; tutte e due nell'ordine dell'urgenza;
   * - `busy`: gli impegni che cadono nella giornata (commitments()), da mostrare tra le righe del piano;
   * - `repeats`: le attività del giorno senza ora che si ripetono, che restano fuori (repeating());
   * - `begin` e `end`: la giornata in minuti dalla mezzanotte. Oggi `begin` viene dopo adesso, o dopo la fine del focus in
   *   corso (con la pausa scelta, se c'è), alla prima ora tonda ai 5 minuti: se arriva a `end`, oggi la giornata è finita.
   */
  function plan(tasks, { day, now = Date.now(), range = ORGANIZE.day, exclude = [], focus = null } = {}) {
    const today = utils.todayISO(now);
    const window = cleanDay(range);
    const end = A.toMinutes(window.to);
    let begin = A.toMinutes(window.from);
    if (day === today) {
      let at = minuteOf(new Date(now));
      if (focus) {
        const until = new Date(F.expectedEnd(focus, now)); // anche dopo la pausa scelta, se ce n'è una
        at = Math.max(at, utils.toISODate(until) === today ? minuteOf(until) : DAY_MINUTES);
      }
      begin = Math.max(begin, nextStep(at));
    }
    const skip = new Set(exclude);
    const all = candidates(tasks, day, today, focus ? focus.taskId : null);
    const blocks = commitments(tasks, day, today);
    const { placed, left } = arrange(all.filter(task => !skip.has(task.id)), begin < end ? freeSpans(begin, end, blocks) : [], day);
    return {
      day,
      today,
      begin,
      end,
      items: placed.map(item => ({ ...item, late: item.task.date < day })),
      off: all.filter(task => skip.has(task.id)),
      left,
      repeats: repeating(tasks, day, focus ? focus.taskId : null),
      busy: blocks.filter(block => block.end > begin && block.start < end)
    };
  }

  /**
   * Dopo il tocco su «Organizza»: dà a ogni attività del piano la sua ora, e il giorno del piano a quelle in ritardo.
   * Cambiano solo giorno e ora. Un'attività che nel frattempo è sparita, è stata completata, si ripete o ha già un'ora
   * non si tocca. Restituisce { tasks, changes: [{ id, before: { date, time }, after: { date, time } }], count }:
   * `changes` serve ad «Annulla» (undo()).
   */
  function apply(tasks, items, day) {
    let list = tasks;
    const changes = [];
    items.forEach(({ task, start }) => {
      const current = list.find(item => item.id === task.id);
      if (!current || current.done || current.repeat || current.time) return;
      const after = { date: day, time: A.formatMinutes(start) };
      const result = T.updateTask(list, current.id, { ...T.editableFields(current), ...after });
      if (!result.changed) return;
      changes.push({ id: current.id, before: { date: current.date, time: null }, after });
      list = result.tasks;
    });
    return { tasks: list, changes, count: changes.length };
  }

  /**
   * «Annulla»: rimette giorno e ora di prima alle attività ancora come le ha lasciate il piano: da fare, senza
   * ripetizione, con il giorno e l'ora del piano. Una che nel frattempo è stata completata o ha cambiato giorno o ora,
   * qui o su un altro dispositivo (sincronizzazione), resta com'è: vince la modifica più recente, come per l'«Annulla»
   * dell'assistente. Restituisce { tasks, count }.
   */
  function undo(tasks, changes) {
    let list = tasks;
    let count = 0;
    changes.forEach(({ id, before, after }) => {
      const current = list.find(item => item.id === id);
      if (!current || current.done || current.repeat || current.date !== after.date || current.time !== after.time) return;
      const result = T.updateTask(list, id, { ...T.editableFields(current), ...before });
      if (!result.changed) return;
      list = result.tasks;
      count += 1;
    });
    return { tasks: list, count };
  }

  /* ---------- Frasi ---------- */

  /** "Dalle 09:00 alle 20:00". */
  function rangeText(range) {
    const window = cleanDay(range);
    return 'Dalle ' + window.from + ' alle ' + window.to;
  }

  /** Sotto un'attività in ritardo del piano: "Era per ieri", "Era per lun 14". */
  function lateText(task, today) {
    return (DL.of(task) === task.date ? 'Scadeva ' : 'Era per ') + (utils.daysBetween(task.date, today) === 1 ? 'ieri' : A.dayShort(task.date, today));
  }

  /** Sotto il piano: "Meditare si ripete: resta senza ora.", "Meditare e Leggere si ripetono: restano senza ora." */
  function repeatsText(list) {
    if (!list.length) return '';
    const names = list.map(task => '«' + task.title + '»');
    const joined = names.length === 1 ? names[0] : names.slice(0, -1).join(', ') + ' e ' + names[names.length - 1];
    return joined + (names.length === 1 ? ' si ripete: resta senza ora.' : ' si ripetono: restano senza ora.');
  }

  /** Il pulsante in fondo al foglio: "Organizza (4)". */
  function applyLabel(count) {
    return 'Organizza (' + count + ')';
  }

  /** L'avviso dopo il tocco: "Giornata organizzata: 4 attività". */
  function doneText(count) {
    return 'Giornata organizzata: ' + count + ' attività';
  }

  Aura.organize = { ORGANIZE, cleanDay, candidates, repeating, commitments, freeSpans, pack, arrange, plan, apply, undo, rangeText, lateText, repeatsText, applyLabel, doneText };
})(window.Aura = window.Aura || {});
