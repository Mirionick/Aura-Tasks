/*
 * Aura Tasks — punti e serie di giorni.
 * Solo funzioni pure: ricevono dati e restituiscono NUOVI dati. Niente DOM, niente localStorage.
 * Tutte le regole stanno in POINTS (vedi docs/punti-e-serie.md).
 * Dalla versione 9 dei dati (passo 5b di P-002; docs/sincronizzazione.md, «Statistiche») ogni cosa che dà punti o minuti
 * è un evento con un id stabile: i completamenti (stats.done), i minuti di focus (stats.focusLog, vedi js/focus.js) e le
 * sfide (stats.challenges, vedi js/challenges.js). I numeri di prima che non si possono ricondurre a un evento stanno in
 * stats.legacy. Giorni, minuti per giorno, totale e record si ricavano sempre da lì (derive), mai sommati a mano.
 */
(function (Aura) {
  'use strict';

  const { utils, vacation: V, tasks: T, lists: LS } = Aura;

  const POINTS = {
    base: 10,            // punti per ogni attività completata…
    minutesPerPoint: 5,  // …più 1 punto ogni 5 minuti di durata…
    maxMinutes: 120,     // …contando al massimo 2 ore
    multiplier: { low: 1, medium: 1.5, high: 2 },
    milestones: [3, 7, 14, 30, 100], // giorni di fila da festeggiare (una volta sola)
    challenge: 10,       // per ogni sfida di oggi fatta (P-003, passo 3.5; vedi js/challenges.js)…
    allChallenges: 20    // …e in più quando sono fatte tutte e tre: al massimo 50 punti al giorno
  };

  /** Punti per un'attività: (10 + minuti / 5, al massimo 120 minuti) × moltiplicatore dell'energia. */
  function pointsFor(task) {
    const minutes = Math.min(task.duration, POINTS.maxMinutes);
    const multiplier = POINTS.multiplier[task.energy] || POINTS.multiplier.medium;
    return Math.round((POINTS.base + minutes / POINTS.minutesPerPoint) * multiplier);
  }

  /** Minuti di focus al massimo in un giorno: gli stessi di Aura.focus.FOCUS.maxDayMinutes (js/focus.js viene dopo). */
  const FOCUS_DAY_MAX = 24 * 60;

  const isCount = value => Number.isInteger(value) && value >= 0;
  const isPlainObject = value => Boolean(value) && typeof value === 'object' && !Array.isArray(value);

  /** I dati di prima della versione 9, vuoti: giorni, minuti di focus per giorno e punti. */
  function emptyLegacy() {
    return { days: {}, focus: {}, points: 0 };
  }

  /**
   * Registro vuoto. `focus` sono i minuti di focus per giorno (schema v4, vedi js/focus.js): non toccano punti e serie.
   * `spent` sono i riscatti dei premi (schema v5, vedi js/rewards.js) e `shop` gli acquisti del negozio (schema v6, vedi
   * js/shop.js): nessuno dei due toglie niente a totalPoints. `challenges` sono le sfide di ogni giorno (schema v8, vedi
   * js/challenges.js): i loro punti stanno già in totalPoints. `done`, `focusLog` e `legacy` sono gli eventi e i dati di
   * prima (schema v9): da loro si ricavano days, focus, totalPoints e bestStreak (derive). Con almeno una vacanza c'è anche
   * `vacations` (P-018, passo 18.3, vedi js/vacation.js): in quei giorni la serie aspetta.
   */
  function emptyStats() {
    return {
      totalPoints: 0, bestStreak: 0, milestones: [], days: {}, focus: {}, spent: [], shop: [], challenges: {},
      done: {}, focusLog: [], legacy: emptyLegacy()
    };
  }

  // Le parti del registro della versione 9; vuote se mancano (un registro di prima, mai passato da parse()).
  const doneOf = stats => (stats && isPlainObject(stats.done) ? stats.done : {});
  // I completamenti sono per id dell'attività, e un id può essere un testo qualsiasi, anche «__proto__» (da un backup
  // scritto a mano): si leggono e si scrivono solo come proprietà proprie, mai con l'assegnazione semplice, che con
  // «__proto__» cambierebbe il prototipo dell'oggetto invece di aggiungere il completamento (nota di Codex sulla PR 36).
  const own = (map, key) => (Object.prototype.hasOwnProperty.call(map, key) ? map[key] : undefined);
  const put = (map, key, value) => {
    Object.defineProperty(map, key, { value, enumerable: true, writable: true, configurable: true });
    return map;
  };
  const logOf = stats => (stats && Array.isArray(stats.focusLog) ? stats.focusLog : []);
  const legacyOf = stats => (stats && isPlainObject(stats.legacy) ? stats.legacy : emptyLegacy());

  /** Completamenti e punti dei completamenti di un giorno (zero se il giorno non è nel registro). Senza le sfide. */
  function dayTotals(stats, day) {
    const entry = stats.days[day];
    return entry ? { done: entry.done, points: entry.points } : { done: 0, points: 0 };
  }

  /**
   * Punti delle sfide di un giorno (`entry` = stats.challenges[giorno], anche undefined): 10 per ogni sfida fatta, più
   * 20 quando sono fatte tutte e tre.
   */
  function challengePoints(entry) {
    if (!entry || !Array.isArray(entry.items) || entry.items.length === 0) return 0;
    const done = entry.items.filter(item => item && item.done).length;
    return done * POINTS.challenge + (done === entry.items.length ? POINTS.allChallenges : 0);
  }

  /** Punti delle sfide di tutti i giorni conservati (stats.challenges). */
  function challengeTotal(challenges) {
    const all = challenges && typeof challenges === 'object' ? challenges : {};
    return Object.keys(all).reduce((sum, day) => sum + challengePoints(all[day]), 0);
  }

  /** Punti guadagnati in un giorno, completamenti e sfide: per «+N oggi» e per i punti degli ultimi 7 giorni. */
  function pointsOn(stats, day) {
    return dayTotals(stats, day).points + challengePoints(stats.challenges && stats.challenges[day]);
  }

  /**
   * I giorni riparati con «Ripara la serie» (P-004, passo 4.1): un Set di giorni `AAAA-MM-GG`, dagli acquisti del negozio
   * nel registro (stats.shop, con `item` 'repair'). Per la serie contano come un giorno con un completamento.
   */
  function repairedDays(stats) {
    const shop = stats && Array.isArray(stats.shop) ? stats.shop : [];
    return new Set(shop.filter(entry => entry && entry.item === 'repair' && utils.isISODate(entry.day)).map(entry => entry.day));
  }

  /** I giorni di vacanza (P-018, passo 18.3): un Set. Senza niente di completato non rompono la serie e non la allungano. */
  const restingDays = stats => V.restDays(V.listOf(stats));

  const hasDone = (days, day) => Boolean(days[day] && days[day].done > 0);
  /** Un giorno conta per la serie se ha almeno un completamento, oppure se è tra i giorni riparati (`repaired`, facoltativo). */
  const isActive = (days, day, repaired) => hasDone(days, day) || Boolean(repaired && repaired.has(day));

  /**
   * Serie in corso: giorni consecutivi con almeno un completamento (o riparati), contati all'indietro da oggi.
   * Se oggi non c'è ancora niente si parte da ieri: la serie resta viva fino a mezzanotte. I giorni di vacanza senza niente
   * (`resting`, facoltativo) si saltano: non contano, e la serie va avanti da quelli prima.
   */
  function currentStreak(days, today, repaired, resting) {
    let day = isActive(days, today, repaired) ? today : utils.addDays(today, -1);
    let streak = 0;
    for (;; day = utils.addDays(day, -1)) {
      if (isActive(days, day, repaired)) streak++;
      else if (!(resting && resting.has(day))) return streak;
    }
  }

  /** Tra questi due giorni della serie non ne manca nessuno: sono di fila, o in mezzo c'è solo la vacanza. */
  function joined(before, after, resting) {
    let day = utils.addDays(before, 1);
    while (day < after && resting && resting.has(day)) day = utils.addDays(day, 1);
    return day === after;
  }

  /** La serie più lunga di tutto il registro, giorni riparati compresi (`repaired` e `resting`, facoltativi): è il record. */
  function longestStreak(days, repaired, resting) {
    const done = Object.keys(days).filter(day => hasDone(days, day));
    const active = Array.from(new Set(repaired ? done.concat(Array.from(repaired)) : done)).sort();
    let best = 0;
    let run = 0;
    active.forEach((day, i) => {
      run = i > 0 && joined(active[i - 1], day, resting) ? run + 1 : 1;
      best = Math.max(best, run);
    });
    return best;
  }

  /** La serie in corso di un registro intero, con i giorni riparati e quelli di vacanza. */
  const streakOf = (stats, today) => currentStreak(stats.days, today, repairedDays(stats), restingDays(stats));
  /** Il suo record. */
  const recordOf = stats => longestStreak(stats.days, repairedDays(stats), restingDays(stats));

  // «Eri in vacanza?»: da tre giorni vuoti in su (per uno o due c'è «Ripara la serie»), finiti da poco, dopo una serie vera
  const GAP = { days: 3, back: 3, streak: 3 };

  /**
   * I giorni vuoti di fila che hanno fermato la serie da poco: { from, to, streak }, con `streak` la serie che si ritrova se
   * erano di vacanza (P-018, passo 18.4). null se non ce ne sono. Oggi, ancora senza niente, non è un giorno vuoto. Con
   * `least` 1 bastano un giorno e una serie di un giorno: chi dice «sono tornato» lo sa da sé.
   */
  function gapOf(stats, today, least = GAP.days) {
    const repaired = repairedDays(stats);
    const resting = restingDays(stats);
    const counts = day => isActive(stats.days, day, repaired) || resting.has(day);
    let day = counts(today) ? today : utils.addDays(today, -1);
    for (let after = 0; counts(day); after += 1) {
      if (after === GAP.back) return null;
      day = utils.addDays(day, -1);
    }
    const to = day;
    const first = V.firstDay(today);
    const empty = new Set(resting);
    for (; !counts(day); day = utils.addDays(day, -1)) {
      if (day < first) return null;
      empty.add(day);
    }
    const from = utils.addDays(day, 1);
    if (utils.daysBetween(from, to) + 1 < least || currentStreak(stats.days, day, repaired, resting) < Math.min(least, GAP.streak)) return null;
    return { from, to, streak: currentStreak(stats.days, today, repaired, empty) };
  }

  /** Il registro con queste vacanze: il record le attraversa. Senza nessuna il campo non c'è, come per chi non le usa. */
  function withVacations(stats, vacations) {
    const next = { ...stats, vacations };
    if (!vacations.length) delete next.vacations;
    return { ...next, bestStreak: recordOf(next) };
  }

  /**
   * L'evento di un'attività completata il giorno `day`: { day, points, at }. Per una volta di una ripetizione c'è anche
   * `due`, il giorno per cui era, quando non si capirebbe dal suo id né da `day`: la prima volta fatta in ritardo o in
   * anticipo, una volta saltata o spostata. Lo leggono le abitudini (js/habits.js), anche dopo «Svuota». Un'attività in una
   * lista lascia anche l'id della lista, `list` (P-013, passo 13.5): lo leggono «Le tue settimane» (js/weeks.js), perché
   * dopo «Svuota» l'attività non c'è più. Una versione di prima dell'app tiene i due campi come sono, e senza `due` la
   * storia si ricava dal resto.
   */
  function eventOf(task, day, points, at) {
    const event = { day, points, at };
    if (task.seriesId && task.date) {
      const parts = T.partsOfId(task.id);
      const plain = parts && parts.seriesId === task.seriesId ? parts.date : day;
      if (task.date !== plain) event.due = task.date;
    }
    const list = LS.idOf(task);
    if (list) event.list = list;
    return event;
  }

  /**
   * Il registro con la lista di ogni attività completata scritta anche nel suo completamento: la lista si può cambiare
   * dopo, e una versione di prima dell'app non la scrive. Lo stesso registro se sono già d'accordo.
   */
  function keepLists(stats, tasks) {
    const events = doneOf(stats);
    let done = null;
    tasks.forEach(task => {
      const event = task.done ? own(events, task.id) : null;
      const list = LS.idOf(task);
      if (!event || (event.list || null) === list) return;
      const next = { ...event };
      if (list) next.list = list;
      else delete next.list;
      done = put(done || { ...events }, task.id, next);
    });
    return done ? { ...stats, done } : stats;
  }

  /* ---------- Numeri ricavati dagli eventi (dati v9) ---------- */

  /**
   * I giorni del registro (stats.days) ricavati: per ogni giorno, i completamenti e i punti degli eventi `done` (`done`
   * è stats.done) più quelli dei dati di prima (`legacy.days`). Solo i giorni con almeno un completamento, in ordine.
   * `previous` (facoltativo) sono i giorni di prima: i loro campi sconosciuti restano.
   */
  function deriveDays(done, legacy, previous) {
    const sums = {};
    const add = (day, count, points) => {
      const entry = sums[day] || (sums[day] = { done: 0, points: 0 });
      entry.done += count;
      entry.points += points;
    };
    Object.keys(done).forEach(id => add(done[id].day, 1, done[id].points));
    Object.keys(legacy.days).forEach(day => add(day, legacy.days[day].done, legacy.days[day].points));
    const days = {};
    Object.keys(sums).sort().forEach(day => {
      if (sums[day].done > 0) days[day] = previous && previous[day] ? { ...previous[day], ...sums[day] } : sums[day];
    });
    return days;
  }

  /** I minuti di focus per giorno (stats.focus) ricavati: gli eventi di `focusLog` più `legacy.focus`, al massimo un giorno intero. */
  function deriveFocus(focusLog, legacy) {
    const sums = {};
    focusLog.forEach(entry => { sums[entry.day] = (sums[entry.day] || 0) + entry.minutes; });
    Object.keys(legacy.focus).forEach(day => { sums[day] = (sums[day] || 0) + legacy.focus[day]; });
    const focus = {};
    Object.keys(sums).sort().forEach(day => {
      if (sums[day] > 0) focus[day] = Math.min(FOCUS_DAY_MAX, sums[day]);
    });
    return focus;
  }

  /** Il totale dei punti (stats.totalPoints) ricavato: completamenti, giorni e punti di prima, sfide fatte. */
  function deriveTotal(stats) {
    const done = doneOf(stats);
    const legacy = legacyOf(stats);
    let total = legacy.points + challengeTotal(stats.challenges);
    Object.keys(done).forEach(id => { total += done[id].points; });
    Object.keys(legacy.days).forEach(day => { total += legacy.days[day].points; });
    return total;
  }

  /**
   * Il registro con i numeri ricavati dagli eventi: giorni, minuti di focus per giorno, totale e record (con i giorni
   * riparati e le vacanze), sempre da qui. I traguardi restano quelli già festeggiati. Le versioni di prima dell'app leggono questi
   * numeri come sempre.
   */
  function derive(stats) {
    const legacy = legacyOf(stats);
    const days = deriveDays(doneOf(stats), legacy, stats.days);
    return {
      ...stats,
      days,
      focus: deriveFocus(logOf(stats), legacy),
      totalPoints: deriveTotal(stats),
      bestStreak: recordOf({ ...stats, days })
    };
  }

  /**
   * Il registro letto messo d'accordo con le attività (dati v9; docs/sincronizzazione.md, «Statistiche»). parse() lo
   * chiama a ogni lettura, quindi fa anche la migrazione dalla versione 8:
   * 1. attività e completamenti stanno insieme: un'attività da fare non ha il suo `done`; una completata ce l'ha, con i
   *    suoi punti e con `at` uguale a `completedAt`. Un `done` che manca nasce nel giorno locale di `completedAt`; se quel
   *    giorno nei giorni salvati non ha un completamento che niente spiega, nel giorno prima o dopo che ce l'ha
   *    (completata in un altro fuso orario), cominciando dalle attività completate più lontano dalla mezzanotte. Il
   *    `done` di un'attività eliminata resta: è la storia;
   * 2. quello che i giorni, i minuti di focus e il totale salvati hanno in più di quanto si ricava entra nei dati di prima
   *    (`legacy`), con il massimo: i numeri di prima della versione 9, o scritti da una versione di prima dell'app, non si
   *    perdono;
   * 3. giorni, minuti, totale e record si ricavano (derive), e ogni completamento ha la lista della sua attività (keepLists).
   * Con dati già d'accordo non cambia niente. `stats` è già ripulito (storage.sanitizeStats), come le attività.
   */
  const DAY_MINUTES = 24 * 60;
  /** Minuti dalla mezzanotte locale dell'istante `at`, e quanto è lontano dalla mezzanotte più vicina. */
  const minuteOfDay = at => {
    const date = new Date(at);
    return date.getHours() * 60 + date.getMinutes();
  };
  const fromMidnight = minute => Math.min(minute, DAY_MINUTES - minute);

  function settle(stats, tasks) {
    const done = { ...doneOf(stats) };
    const legacy = legacyOf(stats);
    const missing = [];
    tasks.forEach(task => {
      const event = own(done, task.id);
      if (!task.done) {
        delete done[task.id];
        return;
      }
      if (event && event.at === task.completedAt) {
        if (event.points !== task.pointsAwarded) put(done, task.id, { ...event, points: task.pointsAwarded });
        return;
      }
      delete done[task.id];
      missing.push({ task, day: utils.todayISO(task.completedAt) });
    });

    // I completamenti salvati che gli eventi e i dati di prima non spiegano, per giorno: lì vanno i `done` che mancano.
    const saved = stats.days;
    const explained = deriveDays(done, legacy);
    const spare = {};
    Object.keys(saved).forEach(day => {
      const extra = saved[day].done - (explained[day] ? explained[day].done : 0);
      if (extra > 0) spare[day] = extra;
    });
    // Prima le attività completate più lontano dalla mezzanotte: solo un cambio di fuso grande le sposta di giorno, quindi
    // sono quasi sempre contate nel loro giorno locale. Quelle vicine alla mezzanotte, dopo il loro giorno, provano il
    // giorno vicino più probabile: prima di mezzogiorno quello prima, dopo mezzogiorno quello dopo.
    const placed = new Map();
    missing
      .map(item => ({ ...item, minute: minuteOfDay(item.task.completedAt) }))
      .sort((a, b) => fromMidnight(b.minute) - fromMidnight(a.minute) || a.task.completedAt - b.task.completedAt)
      .forEach(({ task, day, minute }) => {
        const before = utils.addDays(day, -1);
        const after = utils.addDays(day, 1);
        const found = (minute < DAY_MINUTES / 2 ? [day, before, after] : [day, after, before]).find(candidate => spare[candidate] > 0);
        if (found) spare[found]--;
        placed.set(task.id, found || day);
      });
    // Gli eventi nuovi entrano in ordine di giorno e d'ora, come le attività completate.
    missing
      .sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : a.task.completedAt - b.task.completedAt))
      .forEach(({ task }) => {
        put(done, task.id, eventOf(task, placed.get(task.id), task.pointsAwarded, task.completedAt));
      });

    // Quello che i numeri salvati hanno in più degli eventi entra nei dati di prima, con il massimo.
    const counted = deriveDays(done, emptyLegacy());
    const days = { ...legacy.days };
    Object.keys(saved).forEach(day => {
      const events = counted[day] || { done: 0, points: 0 };
      const was = days[day] || { done: 0, points: 0 };
      const count = Math.max(was.done, saved[day].done - events.done);
      const points = Math.max(was.points, saved[day].points - events.points);
      if (count !== was.done || points !== was.points) days[day] = { ...was, done: count, points };
    });
    const logged = {};
    logOf(stats).forEach(entry => { logged[entry.day] = (logged[entry.day] || 0) + entry.minutes; });
    const focus = { ...legacy.focus };
    Object.keys(stats.focus || {}).forEach(day => {
      const extra = stats.focus[day] - (logged[day] || 0);
      if (extra > (focus[day] || 0)) focus[day] = extra;
    });
    const next = { ...stats, done, legacy: { ...legacy, days, focus } };
    const total = deriveTotal(next);
    const points = stats.totalPoints > total ? legacy.points + stats.totalPoints - total : legacy.points;
    return keepLists(derive({ ...next, legacy: { ...next.legacy, points } }), tasks);
  }

  /* ---------- Pulizia dei dati letti (v9) ---------- */

  /**
   * stats.done letto (dall'archivio o da un backup), ripulito: per ogni id di attività un evento { day, points, at } con
   * un giorno valido e punti interi da 0 in su; `at` è l'istante del completamento, oppure null se non si sa. Non è un
   * oggetto → {}. I campi sconosciuti restano.
   */
  function sanitizeDone(raw) {
    const done = {};
    if (!isPlainObject(raw)) return done;
    Object.keys(raw).forEach(id => {
      const entry = raw[id];
      if (!id || !isPlainObject(entry) || !utils.isISODate(entry.day) || !isCount(entry.points)) return;
      put(done, id, { ...entry, at: Number.isFinite(entry.at) ? entry.at : null });
    });
    return done;
  }

  /**
   * stats.legacy letto, ripulito: giorni validi con completamenti e punti interi da 0 in su (un giorno tutto a zero
   * sparisce), minuti di focus interi tra 1 e un giorno intero, punti interi da 0 in su. Non è un oggetto → vuoti.
   * I campi sconosciuti restano.
   */
  function sanitizeLegacy(raw) {
    const base = isPlainObject(raw) ? raw : {};
    const days = {};
    const rawDays = isPlainObject(base.days) ? base.days : {};
    Object.keys(rawDays).forEach(day => {
      const entry = rawDays[day];
      if (!utils.isISODate(day) || !isPlainObject(entry)) return;
      const done = isCount(entry.done) ? entry.done : 0;
      const points = isCount(entry.points) ? entry.points : 0;
      if (done || points) days[day] = { ...entry, done, points };
    });
    const focus = {};
    const rawFocus = isPlainObject(base.focus) ? base.focus : {};
    Object.keys(rawFocus).forEach(day => {
      const minutes = rawFocus[day];
      if (utils.isISODate(day) && Number.isInteger(minutes) && minutes >= 1 && minutes <= FOCUS_DAY_MAX) focus[day] = minutes;
    });
    return { ...base, days, focus, points: isCount(base.points) ? base.points : 0 };
  }

  /** Il prossimo traguardo oltre `streak` giorni, oppure null se sono stati superati tutti. */
  function nextMilestone(streak) {
    return POINTS.milestones.find(milestone => milestone > streak) || null;
  }

  /**
   * Completa (done = true) o rimette da fare (done = false) un'attività, aggiornando punti e registro: completare crea il
   * suo evento in stats.done (eventOf), rimetterla da fare lo toglie; poi i numeri si ricavano (derive).
   * Restituisce { tasks, stats, points, streak, reached, next, ended }:
   * - points: i punti dati, o tolti, in questo passaggio;
   * - streak: la serie in corso dopo la modifica;
   * - reached: i traguardi raggiunti adesso per la prima volta (da festeggiare);
   * - next: completando una ripetizione, la sua prossima volta (Aura.tasks.toggleDone, P-005), altrimenti null;
   * - ended: era l'ultima volta di una ripetizione che finisce (P-021, passo 21.2).
   * Se non c'è niente da cambiare, `tasks` e `stats` sono gli stessi oggetti ricevuti.
   */
  function setDone(state, id, done, now) {
    const today = utils.todayISO(now);
    const task = state.tasks.find(t => t.id === id);
    if (!task || task.done === done) {
      return { tasks: state.tasks, stats: state.stats, points: 0, streak: streakOf(state.stats, today), reached: [], next: null, ended: false };
    }
    // Annullando esce il suo evento: esattamente quanto era stato dato, dal giorno in cui era stato dato.
    const points = done ? pointsFor(task) : task.pointsAwarded || 0;
    const events = { ...doneOf(state.stats) };
    const { tasks, next, ended } = T.toggleDone(state.tasks, id, done, now, done ? points : null, events);
    if (done) put(events, id, eventOf(task, today, points, now));
    else delete events[id];

    const changed = derive({ ...state.stats, done: events });
    const streak = streakOf(changed, today);
    const reached = done ? POINTS.milestones.filter(m => streak >= m && !changed.milestones.includes(m)) : [];
    const stats = { ...changed, milestones: changed.milestones.concat(reached) };
    return { tasks, stats, points, streak, reached, next, ended };
  }

  /**
   * Completa più attività insieme (P-020, passo 20.2): come setDone() su ognuna, nell'ordine di `ids`, ma i numeri si ricavano
   * una volta sola. Quelle già completate, o che non ci sono più, si saltano. Restituisce { tasks, stats, points, streak,
   * reached, done }: `done` è [{ id, next }], per uncomplete().
   */
  function completeAll(state, ids, now) {
    const today = utils.todayISO(now);
    const events = { ...doneOf(state.stats) };
    const done = [];
    let { tasks } = state;
    let points = 0;
    ids.forEach(id => {
      const task = tasks.find(t => t.id === id);
      if (!task || task.done) return;
      const given = pointsFor(task);
      const result = T.toggleDone(tasks, id, true, now, given, events);
      put(events, id, eventOf(task, today, given, now));
      tasks = result.tasks;
      points += given;
      done.push({ id, next: result.next });
    });
    const changed = done.length ? derive({ ...state.stats, done: events }) : state.stats;
    const streak = streakOf(changed, today);
    const reached = done.length ? POINTS.milestones.filter(m => streak >= m && !changed.milestones.includes(m)) : [];
    const stats = reached.length ? { ...changed, milestones: changed.milestones.concat(reached) } : changed;
    return { tasks, stats, points, streak, reached, done };
  }

  /**
   * «Annulla» di uno o più completamenti: `done` è [{ id, next }], nell'ordine in cui sono stati fatti; si torna indietro
   * dall'ultimo. Per ognuno prima esce la prossima volta (`next`), se è ancora quella creata completandola (da fare, né modificata
   * né saltata): così l'attività torna da fare con la sua regola. Se nel frattempo è cambiata resta, con le modifiche, e l'attività
   * torna da fare senza ripetersi (Aura.tasks.toggleDone): la serie ha sempre una sola volta da fare. Restituisce { tasks, stats }.
   */
  function uncomplete(state, done, now) {
    const events = { ...doneOf(state.stats) };
    let count = 0;
    const tasks = done.slice().reverse().reduce((list, { id, next }) => {
      const task = list.find(t => t.id === id);
      if (!task || !task.done) return list;
      count += 1;
      const again = next && list.find(t => t.id === next.id && !t.done && T.sameFields(t, next));
      const before = again ? T.removeTask(list, again.id).tasks : list;
      const result = T.toggleDone(before, id, false, now, null, events).tasks;
      delete events[id];
      return result;
    }, state.tasks);
    return { tasks, stats: count ? derive({ ...state.stats, done: events }) : state.stats };
  }

  /**
   * Registro ricostruito dalle attività completate (migrazione alla v2, o registro illeggibile): un evento `done` per
   * ognuna, poi i numeri ricavati (derive). I traguardi già superati si segnano come raggiunti, senza festa. Da
   * `previous`, il registro di prima (facoltativo), conserva i riscatti dei premi (`spent`, P-003, passo 3.4), gli acquisti
   * del negozio (`shop`, con i giorni riparati; P-004, passo 4.1), le sfide (`challenges`, P-003, passo 3.5, con i loro
   * punti nel totale) e le vacanze (`vacations`): dalle attività non si possono ricostruire.
   */
  function rebuildStats(tasks, previous) {
    const done = {};
    tasks.filter(task => task.done && Number.isFinite(task.completedAt)).forEach(task => {
      const points = Number.isInteger(task.pointsAwarded) ? task.pointsAwarded : pointsFor(task);
      put(done, task.id, eventOf(task, utils.todayISO(task.completedAt), points, task.completedAt));
    });
    const empty = emptyStats();
    const spent = previous && Array.isArray(previous.spent) ? previous.spent : empty.spent;
    const shop = previous && Array.isArray(previous.shop) ? previous.shop : empty.shop;
    const kept = previous && previous.challenges;
    const challenges = isPlainObject(kept) ? kept : empty.challenges;
    const vacations = V.listOf(previous);
    const stats = derive({ ...empty, spent, shop, challenges, ...(vacations.length ? { vacations } : {}), done });
    return { ...stats, milestones: POINTS.milestones.filter(m => m <= stats.bestStreak) };
  }

  Aura.points = {
    POINTS,
    FOCUS_DAY_MAX,
    pointsFor,
    emptyStats,
    emptyLegacy,
    doneOf,
    logOf,
    legacyOf,
    deriveDays,
    deriveFocus,
    deriveTotal,
    derive,
    keepLists,
    settle,
    sanitizeDone,
    sanitizeLegacy,
    dayTotals,
    challengePoints,
    challengeTotal,
    pointsOn,
    repairedDays,
    restingDays,
    currentStreak,
    joined,
    longestStreak,
    streakOf,
    gapOf,
    recordOf,
    withVacations,
    nextMilestone,
    setDone,
    completeAll,
    uncomplete,
    rebuildStats
  };
})(window.Aura = window.Aura || {});
