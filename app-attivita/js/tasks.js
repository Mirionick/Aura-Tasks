/*
 * Aura Tasks — logica delle attività.
 * Solo funzioni pure: ricevono dati e restituiscono NUOVI dati (niente modifiche in place),
 * così sono facili da testare e da annullare. Niente DOM, niente localStorage.
 */
(function (Aura) {
  'use strict';

  const { utils, repeat: RP, steps: ST, note: NT, lists: LS, deadline: DL } = Aura;

  /** Livelli di energia. La chiave è quella salvata nei dati; `order` permette i confronti (bassa < media < alta). */
  const ENERGY = {
    low: { label: 'Bassa', order: 1, hint: 'Va bene anche nei momenti di stanchezza.' },
    medium: { label: 'Media', order: 2, hint: 'Richiede un po\' di attenzione.' },
    high: { label: 'Alta', order: 3, hint: 'Serve concentrazione ed energia piena.' }
  };
  const ENERGY_KEYS = Object.keys(ENERGY);

  const LIMITS = { titleMax: 120, durationMin: 1, durationMax: 600 };
  const DEFAULTS = { duration: 30, energy: 'medium' };

  /**
   * Quante volte avvisare prima di un'attività con giorno e ora (P-002, passo 4): 1, 2 o 3. Il campo `alerts` si salva
   * solo quando vale 2 o 3, e solo con l'ora: senza vale 1, come prima. Così i dati di prima restano uguali.
   */
  const ALERTS = [1, 2, 3];
  /** Il valore di `lead` per un'attività che non avvisa («Nessuno», P-015, passo 15.4): vedi leadOf. */
  const NO_ALERT = -1;

  /** Quante volte avvisare per questa attività: 2 o 3 se li ha scelti (con un'ora, e un avviso), altrimenti 1. */
  function alertsOf(task) {
    return task && task.time && task.lead !== NO_ALERT && (task.alerts === 2 || task.alerts === 3) ? task.alerts : 1;
  }

  /**
   * Quanto prima avvisare per una sola attività (P-011, passo 11.3): il campo `lead`, minuti interi da 0 («All'ora») a un
   * giorno, il massimo che il server accetta, oppure NO_ALERT («Nessuno», P-015, passo 15.4). C'è solo con l'ora; senza vale
   * l'anticipo scelto in «Promemoria e Siri» («Come sempre»), come prima. Una versione dell'app che non conosce NO_ALERT lo
   * legge come «Come sempre», e avvisa.
   */
  const LEAD_MAX = 24 * 60;
  const hasLead = task => Object.prototype.hasOwnProperty.call(task, 'lead');

  /** Quanto prima avvisare per questa attività, in minuti; NO_ALERT è mai, null «Come sempre». */
  function leadOf(task) {
    return task && task.time && Number.isInteger(task.lead) && task.lead >= NO_ALERT && task.lead <= LEAD_MAX ? task.lead : null;
  }

  /** Sezioni della lista, nell'ordine in cui compaiono. */
  const SECTIONS = [
    { key: 'overdue', title: 'In ritardo' },
    { key: 'today', title: 'Oggi' },
    { key: 'due', title: 'In scadenza' }, // senza un giorno, e da fare entro la prossima settimana (P-021, passo 21.1)
    { key: 'tomorrow', title: 'Domani' },
    { key: 'upcoming', title: 'Prossimi giorni' },
    { key: 'someday', title: 'Senza data' }
  ];

  /** Le schede dell'app, nell'ordine della barra, e le sezioni della lista che mostrano (le completate vanno a parte). */
  const TABS = ['focus', 'agenda', 'motivation'];
  const TAB_SECTIONS = { focus: ['overdue', 'today', 'due', 'someday'], agenda: ['tomorrow', 'upcoming'] };

  /**
   * Controlla i dati del modulo "Nuova attività".
   * Restituisce { value, errors }: `value` è normalizzato, `errors` ha un messaggio per ogni campo sbagliato.
   */
  function validateInput(input) {
    const errors = {};

    const title = String(input.title == null ? '' : input.title).trim().replace(/\s+/g, ' ');
    if (!title) errors.title = 'Scrivi cosa devi fare.';
    else if (title.length > LIMITS.titleMax) errors.title = 'Al massimo ' + LIMITS.titleMax + ' caratteri.';

    const rawDuration = String(input.duration == null ? '' : input.duration).trim();
    const duration = rawDuration === '' ? NaN : Math.round(Number(rawDuration));
    if (!Number.isFinite(duration) || duration < LIMITS.durationMin || duration > LIMITS.durationMax) {
      errors.duration = 'Indica una durata tra ' + LIMITS.durationMin + ' e ' + LIMITS.durationMax + ' minuti.';
    }

    const energy = ENERGY_KEYS.includes(input.energy) ? input.energy : null;
    if (!energy) errors.energy = 'Scegli il livello di energia.';

    const date = input.date ? String(input.date) : null;
    if (date && !utils.isISODate(date)) errors.date = 'La data non è valida.';

    const time = input.time ? String(input.time) : null;
    if (time && !utils.isTime(time)) errors.time = 'L\'orario non è valido.';
    else if (time && !date) errors.time = 'Per l\'orario scegli anche il giorno.';

    // «Si ripete» (P-005, passo 5.1): una regola di Aura.repeat, che ha bisogno di un giorno, come l'ora.
    const repeat = input.repeat ? RP.clean(input.repeat) : null;
    if (input.repeat && !repeat) errors.repeat = 'La ripetizione non è valida.';
    else if (repeat && !date) errors.repeat = 'Per ripeterla scegli anche il giorno.';

    const value = { title, duration, energy, date, time, repeat };
    // Quante volte avvisare: c'è solo con 2 o 3 e con un'ora valida (alertsOf); un valore diverso vale 1, senza errori.
    const alerts = alertsOf({ time: time && !errors.time ? time : null, alerts: Number(input.alerts), lead: input.lead });
    if (alerts > 1) value.alerts = alerts;
    // Quanto prima avvisare (P-011, passo 11.3), solo quando lo manda chi chiama: null è «Come sempre», e anche un valore
    // che non va o senza un'ora valida, senza errori.
    if (hasLead(input)) value.lead = leadOf({ time: time && !errors.time ? time : null, lead: input.lead });
    // I passi (P-009, passo 9.1), solo quando li manda il foglio: le righe vuote non contano, le nuove prendono un id.
    if (Array.isArray(input.steps)) value.steps = ST.fromSheet(input.steps);
    // La nota (P-010, passo 10.1), solo quando la manda il foglio: ripulita, anche vuota (cancellata a mano).
    if (typeof input.note === 'string') value.note = NT.clean(input.note);
    // La lista (P-013, passo 13.1), solo quando la manda il foglio: il suo id, o null («Nessuna»).
    const list = LS.cleanField(input.list);
    if (list !== undefined) value.list = list;
    // La scadenza (P-021, passo 21.1): c'è solo se è un giorno e l'attività non si ripete; un valore che non va, senza errori.
    const deadline = DL.of({ repeat, deadline: input.deadline });
    if (deadline) value.deadline = deadline;
    return { value, errors };
  }

  /**
   * Nuova attività da dati già controllati con validateInput(). Se si ripete, è la prima volta della sua serie:
   * `seriesId` è il suo id (P-005, passo 5.1).
   */
  function createTask(value, now) {
    const id = utils.uid();
    const repeat = value.date && value.repeat ? value.repeat : null;
    const task = {
      id,
      title: value.title,
      duration: value.duration,
      energy: value.energy,
      date: value.date || null,
      time: value.date && value.time ? value.time : null,
      done: false,
      createdAt: now,
      completedAt: null,
      pointsAwarded: null,
      repeat,
      seriesId: repeat ? id : null
    };
    const full = NT.withNote(ST.withSteps(withLead(withAlerts(task, value.alerts), value.lead), value.steps), value.note);
    return DL.withDeadline(LS.withList(full, value.list), value.deadline);
  }

  /** L'attività con `alerts` solo se vale 2 o 3 e ha un'ora (alertsOf); altrimenti senza il campo. Non cambia l'originale. */
  function withAlerts(task, alerts) {
    const count = alertsOf({ time: task.time, alerts });
    if (count === 1 && !('alerts' in task)) return task;
    const next = { ...task };
    if (count > 1) next.alerts = count;
    else delete next.alerts;
    return next;
  }

  /**
   * L'attività con quanto prima avvisare (P-011, passo 11.3). Non cambia l'originale.
   * - `lead` in minuti, con un'ora: il campo `lead`.
   * - null («Come sempre» scelto a mano, o l'ora tolta): il campo resta vuoto (null) se c'era, e così la volta dopo di una
   *   ripetizione non riprende quello di prima (recoverLead); se non c'era, l'attività resta com'è.
   * - undefined: senza il campo, per l'«Annulla» di una modifica a un'attività che non l'aveva.
   */
  function withLead(task, lead) {
    const minutes = leadOf({ time: task.time, lead });
    if (minutes === null && !hasLead(task)) return task;
    const next = { ...task, lead: minutes };
    if (lead === undefined) delete next.lead;
    return next;
  }

  /**
   * La volta dopo creata da una versione dell'app di prima, che non conosce `lead`: riprende quello della volta da cui è
   * nata (Aura.repeat.inheritField, la regola dei passi e della nota), se ha un'ora. Restituisce lo stesso elenco se non
   * cambia niente.
   */
  function recoverLead(tasks) {
    return RP.inheritField(tasks, 'lead', (lead, task) => {
      const minutes = leadOf({ time: task.time, lead });
      return minutes === null ? undefined : minutes;
    });
  }

  /**
   * Campi che il foglio "Modifica attività" può cambiare. Tutto il resto (completamento e punti compresi) resta com'è.
   * I passi (P-009), la nota (P-010) e la lista (P-013) li cambia anche il foglio, ma non sono qui: updateTask() li tocca
   * solo quando `value.steps`, `value.note` o `value.list` ci sono, così le modifiche dell'assistente, di «Organizza» e
   * dell'Agenda, e i loro «Annulla», li lasciano come sono.
   */
  const EDITABLE_FIELDS = ['title', 'duration', 'energy', 'date', 'time', 'repeat', 'alerts', 'lead', 'deadline'];

  /**
   * I campi modificabili di un'attività, nella stessa forma di validateInput().value. L'ora e la ripetizione ci sono solo
   * con un giorno; quante volte avvisare (`alerts`) solo con un'ora, e solo quando vale 2 o 3; quanto prima (`lead`) quando
   * l'attività ha il campo, null se è «Come sempre» (withLead); la scadenza (`deadline`) solo quando c'è.
   */
  function editableFields(task) {
    const date = task.date || null;
    const fields = {
      title: task.title,
      duration: task.duration,
      energy: task.energy,
      date,
      time: date && task.time ? task.time : null,
      repeat: date && task.repeat ? task.repeat : null
    };
    const alerts = alertsOf({ time: fields.time, alerts: task.alerts, lead: task.lead });
    if (alerts > 1) fields.alerts = alerts;
    if (hasLead(task)) fields.lead = leadOf({ time: fields.time, lead: task.lead });
    const deadline = DL.of({ repeat: fields.repeat, deadline: task.deadline });
    if (deadline) fields.deadline = deadline;
    return fields;
  }

  /**
   * true se due insiemi di campi modificabili sono uguali: un campo assente vale null, e le regole delle ripetizioni si
   * confrontano con Aura.repeat.same() (sono oggetti); `alerts` assente vale 1, `lead` assente «Come sempre». Lo usano
   * anche l'assistente e il suo «Annulla».
   */
  function sameFields(a, b) {
    return Boolean(a && b) && EDITABLE_FIELDS.every(field => {
      if (field === 'alerts') return alertsOf(a) === alertsOf(b);
      if (field === 'lead') return leadOf(a) === leadOf(b);
      if (field === 'deadline') return DL.of(a) === DL.of(b);
      const x = a[field] == null ? null : a[field];
      const y = b[field] == null ? null : b[field];
      return field === 'repeat' ? RP.same(x, y) : x === y;
    });
  }

  /**
   * Modifica un'attività con dati già controllati da validateInput(). Cambiano solo titolo, durata, energia, giorno, ora,
   * ripetizione, avvisi e scadenza, e i passi, la nota e la lista se `value.steps`, `value.note` e `value.list` ci sono (il
   * foglio): id, creazione, completamento, punti già assegnati e campi sconosciuti restano com'erano. `list` c'è anche
   * quando vale undefined: l'attività resta senza il campo (Aura.lists.withList).
   * Una ripetizione nuova ha bisogno di una serie: la sua, se non ce n'è un'altra da fare nella stessa serie, altrimenti
   * una nuova (ce n'è sempre una sola da fare per serie).
   * Restituisce { tasks, previous, changed }: `previous` è l'attività prima della modifica (null se non c'è).
   * Se non cambia niente, `tasks` è lo stesso elenco ricevuto.
   */
  function updateTask(tasks, id, value) {
    const index = tasks.findIndex(task => task.id === id);
    if (index === -1) return { tasks, previous: null, changed: false };
    const previous = tasks[index];
    const fields = editableFields(value);
    const { lead, deadline } = fields;
    delete fields.lead; // lo scrive withLead(), che guarda se l'attività aveva già il campo
    let next = DL.withDeadline(withLead(withAlerts({ ...previous, ...fields }, fields.alerts), lead), deadline);
    if (Array.isArray(value.steps) || value.steps === null) next = ST.withSteps(next, value.steps);
    if (typeof value.note === 'string' || value.note === null) next = NT.withNote(next, value.note);
    if (LS.hasField(value)) next = LS.withList(next, value.list);
    if (sameFields(next, previous) && ST.same(ST.of(next), ST.of(previous)) && NT.of(next) === NT.of(previous) &&
      LS.idOf(next) === LS.idOf(previous)) {
      return { tasks, previous, changed: false };
    }
    if (next.repeat && !next.done && (!next.seriesId || openInSeries(tasks, next.seriesId, id))) {
      next.seriesId = openInSeries(tasks, id, id) ? utils.uid() : id; // il suo id, se non lo usa già un'altra serie
    }
    return { tasks: tasks.map((task, i) => (i === index ? next : task)), previous, changed: true };
  }

  /**
   * Segna un'attività come completata (done = true) o di nuovo da fare (done = false).
   * `pointsAwarded` sono i punti dati al completamento (li calcola points.js).
   */
  function setDone(tasks, id, done, now, pointsAwarded = null) {
    return tasks.map(task => {
      if (task.id !== id || task.done === done) return task;
      return { ...task, done, completedAt: done ? now : null, pointsAwarded: done ? pointsAwarded : null };
    });
  }

  /** La ripetizione da fare di una serie, se c'è (ce n'è al massimo una), tranne `exceptId`. */
  function openInSeries(tasks, seriesId, exceptId) {
    return tasks.find(task => !task.done && task.repeat && task.seriesId === seriesId && task.id !== exceptId) || null;
  }

  /** Gli id che i promemoria mandano al server così come sono (vedi Aura.reminders.reminderId). */
  const PLAIN_ID = /^[A-Za-z0-9_-]{1,64}$/;

  /** Il testo da cui si ricava l'id della volta del giorno `date` di una serie: la serie, «_» e il giorno senza trattini. */
  const plainId = (seriesId, date) => seriesId + '_' + String(date || '').replace(/-/g, '');

  /** L'id di quella volta quando plainId() c'è già: dipende anche dalla volta completata da cui nasce (`completedId`). */
  const secondId = (seriesId, date, completedId) => 'r-' + utils.fingerprint(plainId(seriesId, date) + '|' + completedId);

  /**
   * Il contrario di plainId(): la serie e il giorno scritti in un id, `{ seriesId, date }`, oppure null se l'id non è di
   * quella forma. Serve alla storia delle abitudini (js/habits.js), che dopo «Svuota» ha solo gli id.
   */
  function partsOfId(id) {
    const match = /^(.+)_(\d{4})(\d{2})(\d{2})$/.exec(id);
    const date = match ? match.slice(2).join('-') : null;
    return utils.isISODate(date) ? { seriesId: match[1], date } : null;
  }

  /**
   * L'id della volta dopo di una ripetizione (passo 5b di P-002; vedi docs/sincronizzazione.md, «Ripetizioni»). Si ricava,
   * così due dispositivi che completano la stessa volta senza internet creano la stessa attività: la serie, «_» e il giorno
   * senza trattini (`3f2c…_20261211`), oppure, se così non è un id valido per i promemoria, «r-» e l'impronta di quel testo
   * (Aura.utils.fingerprint). Se l'id c'è già nell'elenco `tasks` (una volta spostata a mano sul giorno di quella dopo), «r-»
   * e l'impronta di quel testo con l'id della volta completata; se c'è anche questo, un id nuovo. Vale come se ci fosse
   * anche l'id di un completamento (`events`, cioè stats.done): dopo «Svuota» l'attività non è più in elenco, ma il suo
   * evento sì, e due volte con lo stesso id ne terrebbero uno solo, con i punti di una.
   */
  function nextId(seriesId, date, completedId, tasks, events = {}) {
    const plain = plainId(seriesId, date);
    const first = PLAIN_ID.test(plain) ? plain : 'r-' + utils.fingerprint(plain);
    const taken = id => tasks.some(task => task.id === id) || Object.prototype.hasOwnProperty.call(events, id);
    if (!taken(first)) return first;
    const second = secondId(seriesId, date, completedId);
    return taken(second) ? utils.uid() : second;
  }

  /**
   * La prossima volta di una ripetizione completata adesso (P-005, passo 5.1): stesso titolo, durata, energia, ora,
   * regola e numero di avvisi, la stessa serie, il giorno di Aura.repeat.afterDone() e l'id che si ricava da serie e
   * giorno (nextId). `tasks` è l'elenco in cui arriva e `events` i completamenti (stats.done), per non ripetere un id che
   * c'è già. I passi (P-009) sono gli stessi, con gli stessi id, tutti da fare: così due dispositivi che creano la stessa
   * volta dopo hanno gli stessi passi.
   * Anche la nota (P-010), quanto prima avvisare (P-011), la lista (P-013) e il posto (P-020) sono gli stessi. Con «Dopo 10
   * volte» la regola sale di una (Aura.repeat.turned). null se questa era l'ultima (P-021, passo 21.2).
   */
  function nextOccurrence(task, now, tasks = [], events = {}) {
    const seriesId = task.seriesId || task.id;
    const date = RP.afterDone(task.repeat, task.date, utils.todayISO(now));
    if (!date) return null;
    let next = withAlerts({
      id: nextId(seriesId, date, task.id, tasks, events),
      title: task.title,
      duration: task.duration,
      energy: task.energy,
      date,
      time: task.time || null,
      done: false,
      createdAt: now,
      completedAt: null,
      pointsAwarded: null,
      repeat: RP.turned(task.repeat, date),
      seriesId
    }, alertsOf(task));
    if (hasLead(task)) next = { ...next, lead: leadOf(task) };
    if (LS.hasField(task)) next = { ...next, list: LS.idOf(task) };
    if (hasOrder(task)) next = { ...next, order: task.order };
    if (ST.hasField(task)) next = { ...next, steps: ST.reset(task.steps) };
    return NT.hasField(task) ? { ...next, note: NT.of(task) } : next;
  }

  /**
   * setDone() con le ripetizioni (P-005, passo 5.1). Restituisce { tasks, next, ended }.
   * - Completando una ripetizione da fare, in fondo all'elenco arriva la prossima volta (`next`). Se nella serie ce n'è
   *   già una da fare, non se ne crea un'altra: ce n'è sempre una sola da fare per volta. `ended`: era l'ultima (P-021,
   *   passo 21.2), e la serie finisce qui.
   * - Togliendo la spunta a una volta completata con la sua regola: se la serie ha già la sua prossima da fare, questa
   *   torna da fare come attività normale, senza regola; altrimenti torna con la regola e la serie riparte da lei.
   *   «Annulla» subito dopo un completamento toglie prima la prossima (vedi js/app.js), così torna tutto com'era.
   * `events` sono i completamenti di prima (stats.done), per l'id della prossima volta (nextId).
   */
  function toggleDone(tasks, id, done, now, pointsAwarded = null, events = {}) {
    const task = tasks.find(t => t.id === id);
    if (!task || task.done === done) return { tasks, next: null, ended: false };
    const list = setDone(tasks, id, done, now, pointsAwarded);
    if (!task.repeat || !task.date) return { tasks: list, next: null, ended: false };
    const seriesId = task.seriesId || task.id;
    const other = openInSeries(list, seriesId, id);
    if (done) {
      if (other) return { tasks: countedToo(list, other), next: null, ended: false };
      const next = nextOccurrence({ ...task, seriesId }, now, list, events);
      return { tasks: next ? list.concat(next) : list, next, ended: !next };
    }
    return { tasks: other ? list.map(t => (t.id === id ? { ...t, repeat: null } : t)) : list, next: null, ended: false };
  }

  /**
   * Due volte da fare nella stessa serie, nate su due dispositivi (P-021, passo 21.2): completandone una, con «Dopo 10 volte»
   * l'altra (`other`) sale di uno, perché il suo numero non la contava. Se era già l'ultima, di volte ce ne sono abbastanza: esce.
   */
  function countedToo(tasks, other) {
    if (!other.repeat.times) return tasks;
    if (RP.turnOf(other.repeat) >= other.repeat.times) return tasks.filter(task => task.id !== other.id);
    return tasks.map(task => (task.id === other.id ? { ...task, repeat: RP.turned(task.repeat, task.date) } : task));
  }

  /**
   * «Salta questa volta» (P-005, passo 5.1): la ripetizione da fare passa al giorno di Aura.repeat.afterSkip(), senza
   * punti, con i passi tutti da fare (P-009) e la stessa nota (P-010). Restituisce { tasks, previous, date }: `previous` è
   * l'attività di prima (per «Annulla»), `date` il giorno nuovo. Se la regola finisce prima di un altro giorno, era l'ultima
   * volta (P-021, passo 21.2): l'attività esce, `date` è null e c'è anche `index`, il posto in cui era. Se l'attività non è una
   * ripetizione da fare, non cambia niente (`previous` e `date` null).
   */
  function skipOccurrence(tasks, id, today) {
    const task = tasks.find(t => t.id === id);
    if (!task || task.done || !task.repeat || !task.date) return { tasks, previous: null, date: null };
    const date = RP.afterSkip(task.repeat, task.date, today);
    if (!date) {
      const { tasks: left, index } = removeTask(tasks, id);
      return { tasks: left, previous: task, date: null, index };
    }
    // I passi ripartono da capo, tutti da fare (P-009, passo 9.1), e una vacanza la guarda di nuovo (Aura.vacation.settle): quel
    // giorno viene dalla regola, non l'ha scelto chi usa Aura
    const next = ST.withSteps({ ...task, date, repeat: RP.anchored(task.repeat, date) }, ST.reset(task.steps));
    delete next.pause;
    return { tasks: tasks.map(t => (t.id === id ? next : t)), previous: task, date };
  }

  /** Toglie un'attività. Restituisce anche l'attività tolta e la sua posizione, per poterla ripristinare. */
  function removeTask(tasks, id) {
    const index = tasks.findIndex(task => task.id === id);
    if (index === -1) return { tasks, removed: null, index: -1 };
    return { tasks: tasks.filter((_, i) => i !== index), removed: tasks[index], index };
  }

  /** Rimette un'attività tolta nella posizione di prima (o in fondo, se nel frattempo l'elenco si è accorciato). */
  function restoreTask(tasks, task, index) {
    if (tasks.some(t => t.id === task.id)) return tasks;
    const next = tasks.slice();
    next.splice(Math.min(Math.max(index, 0), next.length), 0, task);
    return next;
  }

  /** Toglie tutte le attività completate. `removed` ({ task, index }) serve per "Annulla". */
  function removeCompleted(tasks) {
    const removed = [];
    const kept = [];
    tasks.forEach((task, index) => {
      if (task.done) removed.push({ task, index });
      else kept.push(task);
    });
    return { tasks: kept, removed };
  }

  /** Ripristina più attività tolte (per esempio dopo "Svuota"), ognuna nella sua posizione. */
  function restoreMany(tasks, removed) {
    return removed
      .slice()
      .sort((a, b) => a.index - b.index)
      .reduce((list, item) => restoreTask(list, item.task, item.index), tasks);
  }

  /** In quale sezione va un'attività da fare, rispetto a oggi. */
  function sectionOf(task, today) {
    if (DL.isNear(task, today)) return 'due';
    if (!task.date) return 'someday';
    const diff = utils.daysBetween(today, task.date);
    if (diff < 0) return 'overdue';
    if (diff === 0) return 'today';
    if (diff === 1) return 'tomorrow';
    return 'upcoming';
  }

  /** In quale scheda si vede un'attività: completata → Motivazione (storico); da fare → Focus o Agenda, secondo la sezione. */
  function tabOf(task, today) {
    if (task.done) return 'motivation';
    return TAB_SECTIONS.focus.includes(sectionOf(task, today)) ? 'focus' : 'agenda';
  }

  /** true se l'attività si vede nella scheda. Focus mostra anche le completate di oggi («Completate oggi»). */
  function isInTab(task, tab, today) {
    if (task.done) return tab === 'motivation' || (tab === 'focus' && utils.todayISO(task.completedAt) === today);
    return tabOf(task, today) === tab;
  }

  /** true se l'attività è da fare, è di oggi e la sua ora è già passata: la card mostra l'ora in rosso, come «Ieri». */
  function isTimePassed(task, now) {
    const moment = new Date(now);
    return !task.done && Boolean(task.time) && task.date === utils.toISODate(moment) && task.time < utils.formatTime(moment);
  }

  /** Quante attività di oggi hanno l'ora già passata: se cambia, la lista va ridisegnata. */
  function passedCount(tasks, now) {
    return tasks.filter(task => isTimePassed(task, now)).length;
  }

  /** Le completate in un giorno (quello locale di completedAt), dalla più recente. */
  function completedOn(tasks, day) {
    return tasks
      .filter(task => task.done && Number.isFinite(task.completedAt) && utils.todayISO(task.completedAt) === day)
      .sort((a, b) => b.completedAt - a.completedAt);
  }

  function totalMinutes(tasks) {
    return tasks.reduce((sum, task) => sum + task.duration, 0);
  }

  const hasOrder = task => Number.isFinite(task.order);

  /**
   * Il posto di un'attività senza ora tra quelle del suo giorno: il numero scelto trascinandola (`order`, facoltativo; P-020, passo
   * 20.3, js/order.js) o, se non c'è, quando è nata. Così chi non sposta niente vede l'ordine di sempre, e una nuova va in fondo.
   */
  const placeOf = task => (hasOrder(task) ? task.order : task.createdAt);

  // Ordini delle liste, esportati anche per l'Agenda (js/agenda.js) come compareByCreation, compareByPlace, compareByTime e compareByDate.
  const byCreation = (a, b) => a.createdAt - b.createdAt;
  const byPlace = (a, b) => placeOf(a) - placeOf(b) || byCreation(a, b);
  // Nello stesso giorno: prima quelle con orario, in ordine d'ora; quelle senza orario al posto che hanno (byPlace).
  const byTime = (a, b) => {
    if (a.time && b.time && a.time !== b.time) return a.time < b.time ? -1 : 1;
    if (Boolean(a.time) !== Boolean(b.time)) return a.time ? -1 : 1;
    return byPlace(a, b);
  };
  const byDate = (a, b) => (a.date === b.date ? byTime(a, b) : a.date < b.date ? -1 : 1);

  /**
   * Divide le attività per la lista. Restituisce:
   * - `sections`: solo le sezioni non vuote, ognuna con { key, title, tasks, minutes };
   * - `completed`: le completate, dalla più recente.
   */
  function groupTasks(tasks, today) {
    const buckets = {};
    SECTIONS.forEach(section => { buckets[section.key] = []; });
    const completed = [];

    tasks.forEach(task => {
      if (task.done) completed.push(task);
      else buckets[sectionOf(task, today)].push(task);
    });

    buckets.overdue.sort(byDate);
    buckets.upcoming.sort(byDate);
    buckets.today.sort(byTime);
    buckets.tomorrow.sort(byTime);
    buckets.due.sort(DL.byDeadline(byTime));
    buckets.someday.sort(byPlace);
    completed.sort((a, b) => b.completedAt - a.completedAt);

    const sections = SECTIONS
      .filter(section => buckets[section.key].length > 0)
      .map(section => ({ ...section, tasks: buckets[section.key], minutes: totalMinutes(buckets[section.key]) }));

    return { sections, completed };
  }

  // «In ritardo» in Focus (P-020, passo 20.1): da quante attività se ne vedono solo le prime, e quante. Con due, sullo
  // schermo di un telefono sta anche l'inizio di «Oggi»
  const PEEK = { from: 4, show: 2 };

  /** Quante attività di «In ritardo» si vedono aprendo Focus: tutte se sono poche, o se sotto (`below`) non c'è altro da vedere. */
  function overduePeek(count, below) {
    return below && count >= PEEK.from ? PEEK.show : count;
  }

  /**
   * «Per oggi» e «Tempo» in cima a Focus: le attività da fare di oggi e quelle in ritardo, con la loro durata totale.
   * Quelle dei prossimi giorni e quelle senza giorno non sono per oggi. Le fatte oggi vengono dal registro (points.js).
   */
  function summarize(tasks, today) {
    const open = tasks.filter(task => !task.done && task.date && task.date <= today);
    return { openCount: open.length, openMinutes: totalMinutes(open) };
  }

  Aura.tasks = {
    ENERGY,
    ENERGY_KEYS,
    LIMITS,
    DEFAULTS,
    SECTIONS,
    TABS,
    TAB_SECTIONS,
    EDITABLE_FIELDS,
    ALERTS,
    NO_ALERT,
    alertsOf,
    LEAD_MAX,
    leadOf,
    recoverLead,
    validateInput,
    createTask,
    editableFields,
    sameFields,
    updateTask,
    setDone,
    openInSeries,
    nextId,
    secondId,
    partsOfId,
    nextOccurrence,
    toggleDone,
    skipOccurrence,
    removeTask,
    restoreTask,
    removeCompleted,
    restoreMany,
    sectionOf,
    tabOf,
    isInTab,
    isTimePassed,
    passedCount,
    completedOn,
    groupTasks,
    overduePeek,
    totalMinutes,
    summarize,
    compareByTime: byTime,
    compareByDate: byDate,
    compareByCreation: byCreation,
    compareByPlace: byPlace,
    placeOf,
    hasOrder
  };
})(window.Aura = window.Aura || {});
