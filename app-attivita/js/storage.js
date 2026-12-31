/*
 * Aura Tasks — salvataggio nel localStorage e file di backup.
 * Le funzioni pure (parse, migrate, sanitizeTask, sanitizeStats, sanitizePrefs, serialize, backupFile, readBackup) sono
 * separate da quelle che toccano l'archivio del browser (load, save, la copia di prima di un'importazione, preferenze e
 * focus in corso), così si possono testare senza localStorage. Le funzioni della copia, delle preferenze e del focus
 * ricevono l'archivio come parametro: nei test è uno finto.
 */
(function (Aura) {
  'use strict';

  const { utils, repeat: RP, steps: ST, note: NT, lists: LS, deadline: DL, vacation: VC, tasks: T, checklist: CK, points: P, focus: F, challenges: CH, suggest: S, assistant: A, avatar: AV, agenda: AG, organize: OR, motivation: MO, rewards: RW, shop: SH, music: MU, news: NW } = Aura;

  const KEY = 'aura-tasks:data';
  const BACKUP_PREFIX = 'aura-tasks:backup-';
  // Dati di prima dell'ultima importazione di un backup, per poterli ripristinare: una sola copia, sovrascritta ogni volta.
  const BEFORE_IMPORT_KEY = 'aura-tasks:before-import';
  // Preferenze (ultima scheda, scelte di «Cosa faccio adesso?», assistente, musica) e focus in corso: senza versione e fuori dal backup.
  const PREFS_KEY = 'aura-tasks:prefs';
  const FOCUS_KEY = 'aura-tasks:focus';
  // Assistente: elenco «Cosa ha fatto l'assistente», memoria breve, copia della proposta all'apertura. Fuori dal backup.
  const ASSISTANT_KEY = 'aura-tasks:assistant';
  const BACKUP_FORMAT = 'aura-tasks-backup';
  const BACKUP_ERRORS = {
    unreadable: 'Questo file non si può leggere: scegli un backup di Aura (un file .json).',
    notBackup: 'Questo file non è un backup di Aura.',
    damaged: 'Il backup è danneggiato: mancano le attività.'
  };
  // Per cambiare lo schema: aumenta questo numero e aggiungi un passo in migrate() (vedi CLAUDE.md).
  const SCHEMA_VERSION = 9;

  const isCount = value => Number.isInteger(value) && value >= 0;

  function emptyState() {
    return { version: SCHEMA_VERSION, tasks: [], lists: [], items: [], rewards: [], stats: P.emptyStats(), look: SH.defaultLook() };
  }

  /** Porta i dati salvati da versioni precedenti a quella attuale, un passo alla volta. */
  function migrate(data) {
    const state = { ...data };
    if (!(state.version >= 1)) state.version = 1; // dati senza versione: trattati come v1
    if (state.version === 1) {
      // v2: punti e serie. Il registro si ricostruisce in parse(), dalle attività completate già ripulite.
      state.stats = null;
      state.version = 2;
    }
    if (state.version === 2) {
      // v3: orario facoltativo. Le attività lo ricevono (null) da sanitizeTask(); punti e registro restano intatti.
      state.version = 3;
    }
    if (state.version === 3) {
      // v4: minuti di focus nel registro (stats.focus). Li aggiunge vuoti sanitizeStats(); il resto resta intatto.
      state.version = 4;
    }
    if (state.version === 4) {
      // v5: premi (rewards) e riscatti nel registro (stats.spent). Due elenchi vuoti, aggiunti da fromData() e da
      // sanitizeStats(); il resto resta intatto.
      state.version = 5;
    }
    if (state.version === 5) {
      // v6: negozio (P-004, passo 4.1): acquisti nel registro (stats.shop) e quello che è in uso (look, con i valori di
      // partenza). Li aggiungono sanitizeStats() e fromData(); il resto resta intatto.
      state.version = 6;
    }
    if (state.version === 6) {
      // v7: attività che si ripetono (P-005, passo 5.1): `repeat` e `seriesId` nelle attività. Li aggiunge sanitizeTask()
      // (null, quindi le attività che c'erano non si ripetono); il resto resta intatto.
      state.version = 7;
    }
    if (state.version === 7) {
      // v8: «Sfide di oggi» (P-003, passo 3.5): le sfide di ogni giorno nel registro (stats.challenges). Le aggiunge vuote
      // sanitizeStats(); quelle di oggi nascono alla prima apertura (Aura.challenges.refresh). Il resto resta intatto.
      state.version = 8;
    }
    if (state.version === 8) {
      // v9: eventi nel registro (passo 5b di P-002, docs/sincronizzazione.md): i completamenti (stats.done), i focus finiti
      // (stats.focusLog) e i numeri di prima che non vengono da un evento (stats.legacy). Li aggiunge vuoti sanitizeStats()
      // e li riempie Aura.points.settle() in fromData(), con le attività: giorni, minuti, totale e record restano identici.
      state.version = 9;
    }
    return state;
  }

  /**
   * Ripulisce un'attività letta dall'archivio. I campi non validi tornano ai valori predefiniti;
   * senza titolo l'attività è irrecuperabile (null). I campi sconosciuti vengono conservati.
   */
  function sanitizeTask(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const title = typeof raw.title === 'string' ? raw.title.trim().slice(0, T.LIMITS.titleMax) : '';
    if (!title) return null;

    const validDuration = Number.isInteger(raw.duration) &&
      raw.duration >= T.LIMITS.durationMin && raw.duration <= T.LIMITS.durationMax;
    const duration = validDuration ? raw.duration : T.DEFAULTS.duration;
    const energy = T.ENERGY_KEYS.includes(raw.energy) ? raw.energy : T.DEFAULTS.energy;
    const createdAt = Number.isFinite(raw.createdAt) ? raw.createdAt : Date.now();
    const done = raw.done === true;
    // Completata senza punti (dati della v1): si calcolano con la formula attuale.
    const pointsAwarded = !done ? null : isCount(raw.pointsAwarded) ? raw.pointsAwarded : P.pointsFor({ duration, energy });

    const date = utils.isISODate(raw.date) ? raw.date : null;
    const id = typeof raw.id === 'string' && raw.id ? raw.id : utils.uid();
    // Ripetizione (v7): regola valida solo con un giorno; serie non valida → l'id dell'attività (vedi Aura.repeat.sanitize).
    const { repeat, seriesId } = RP.sanitize({ id, date, repeat: raw.repeat, seriesId: raw.seriesId });

    const task = {
      ...raw,
      id,
      title,
      duration,
      energy,
      date,
      time: date && utils.isTime(raw.time) ? raw.time : null, // l'orario ha senso solo con un giorno
      done,
      createdAt,
      completedAt: done ? (Number.isFinite(raw.completedAt) ? raw.completedAt : createdAt) : null,
      pointsAwarded,
      repeat,
      seriesId
    };
    // Quante volte avvisare (P-002, passo 4): resta solo 2 o 3, con un'ora; altrimenti il campo sparisce e vale 1.
    // È facoltativo, quindi non cambia la versione dello schema.
    if ('alerts' in task && T.alertsOf(task) === 1) delete task.alerts;
    // Quanto prima avvisare (P-011, passo 11.3): minuti, con un'ora. Un numero che non va, o senza un'ora, resta vuoto
    // (null, «Come sempre»: vedi Aura.tasks.withLead); un valore che non è un numero sparisce. Anche questo è facoltativo.
    if (Object.prototype.hasOwnProperty.call(task, 'lead') && T.leadOf(task) === null) {
      if (task.lead === null || typeof task.lead === 'number') task.lead = null;
      else delete task.lead;
    }
    // I passi (P-009, passo 9.1): ripuliti da Aura.steps.sanitize. Un elenco vuoto resta (passi tolti a mano: vedi
    // Aura.steps.recover); un valore che non è un elenco sparisce. Sono facoltativi, quindi la versione dello schema resta 9.
    if (Object.prototype.hasOwnProperty.call(task, 'steps')) {
      if (Array.isArray(task.steps)) task.steps = ST.sanitize(task.steps);
      else delete task.steps;
    }
    // La nota (P-010, passo 10.1): ripulita da Aura.note.clean, con le stesse regole. Vuota resta (cancellata a mano: vedi
    // Aura.note.recover); un valore che non è un testo sparisce.
    if (NT.hasField(task)) {
      if (typeof task.note === 'string') task.note = NT.clean(task.note);
      else delete task.note;
    }
    // La lista (P-013, passo 13.1): il suo id, o null (tolta a mano: vedi Aura.lists.recover); un valore che non è un id
    // sparisce. L'id di una lista che non c'è resta: può ancora arrivare da un altro dispositivo, o tornare con «Annulla».
    if (LS.hasField(task) && LS.cleanField(task.list) === undefined) delete task.list;
    // Il posto scelto trascinandola (P-020, passo 20.3): un numero; se non va sparisce, e l'attività torna in ordine di creazione.
    if ('order' in task && !T.hasOrder(task)) delete task.order;
    // La scadenza (P-021, passo 21.1): un giorno, solo se l'attività non si ripete; altrimenti il campo sparisce.
    if ('deadline' in task && DL.of(task) === null) delete task.deadline;
    // Ferma per una vacanza (P-018, passo 18.3): il campo ripulito; se non va sparisce, e l'attività resta nel suo giorno.
    if ('pause' in task) {
      task.pause = VC.cleanPause(task.pause);
      if (!task.pause) delete task.pause;
    }
    return task;
  }

  /**
   * Ripulisce il registro di punti e serie. I giorni non validi vengono scartati; totale e record
   * non validi si ricalcolano dai giorni (e dai giorni riparati; il totale anche dalle sfide). I punti delle sfide fatte
   * che la pulizia toglie escono anche da un totale valido. I minuti di focus (v4)
   * passano da Aura.focus.sanitizeMinutes, i riscatti dei premi (v5) da Aura.rewards.sanitizeSpent, gli acquisti del
   * negozio (v6) da Aura.shop.sanitizeShop, le sfide (v8) da Aura.challenges.sanitize; i completamenti (v9) da
   * Aura.points.sanitizeDone, i focus finiti da Aura.focus.sanitizeLog e i dati di prima da Aura.points.sanitizeLegacy; le
   * vacanze (P-018, facoltative come i passi, quindi la versione dello schema resta 9) da Aura.vacation.sanitize.
   * Giorni, minuti, totale e record letti qui servono solo a non perdere niente: fromData() li ricava di nuovo dagli eventi
   * (Aura.points.settle). I campi sconosciuti vengono conservati.
   */
  function sanitizeStats(raw) {
    const rawDays = raw.days && typeof raw.days === 'object' ? raw.days : {};
    const days = {};
    Object.keys(rawDays).forEach(day => {
      const entry = rawDays[day];
      if (!utils.isISODate(day) || !entry || typeof entry !== 'object' || !isCount(entry.done) || entry.done === 0) return;
      days[day] = { ...entry, points: isCount(entry.points) ? entry.points : 0 };
    });
    const sum = Object.keys(days).reduce((total, day) => total + days[day].points, 0);
    const milestones = Array.isArray(raw.milestones)
      ? Array.from(new Set(raw.milestones.filter(m => Number.isInteger(m) && m > 0))).sort((a, b) => a - b)
      : [];
    const shop = SH.sanitizeShop(raw.shop);
    const vacations = VC.sanitize(raw.vacations);
    const challenges = CH.sanitize(raw.challenges);
    // Le sfide che il registro letto dava per fatte e che la pulizia ha tolto (un `done` o un giorno non validi) escono
    // anche dal totale: altrimenti refresh() ridarebbe i loro punti una seconda volta, o un giorno passato lascerebbe
    // punti senza sfida.
    const lost = Math.max(0, P.challengeTotal(raw.challenges) - P.challengeTotal(challenges));
    const stats = {
      ...raw,
      totalPoints: isCount(raw.totalPoints) ? Math.max(0, raw.totalPoints - lost) : sum + P.challengeTotal(challenges),
      bestStreak: isCount(raw.bestStreak) ? raw.bestStreak : P.recordOf({ days, shop, vacations }),
      milestones,
      days,
      focus: F.sanitizeMinutes(raw.focus),
      spent: RW.sanitizeSpent(raw.spent),
      shop,
      challenges,
      done: P.sanitizeDone(raw.done),
      focusLog: F.sanitizeLog(raw.focusLog),
      legacy: P.sanitizeLegacy(raw.legacy)
    };
    if (vacations.length) stats.vacations = vacations;
    else delete stats.vacations; // chi non va in vacanza ha i dati di sempre
    return stats;
  }

  /** Testo salvato → stato valido. Lancia un errore se il testo non è leggibile. */
  function parse(raw) {
    if (raw === null || raw === undefined || raw === '') return emptyState();
    return fromData(JSON.parse(raw));
  }

  /**
   * Dati letti (dall'archivio o da un file di backup) → stato valido: migrazioni e pulizia.
   * Non modifica `data`. Lancia un errore se il formato non è riconosciuto.
   */
  function fromData(data) {
    if (!data || typeof data !== 'object' || !Array.isArray(data.tasks)) {
      throw new Error('Formato dei dati non riconosciuto');
    }
    const state = migrate(data);
    const seen = new Set();
    const tasks = state.tasks.map(sanitizeTask).filter(Boolean).map(task => {
      const unique = seen.has(task.id) ? { ...task, id: utils.uid() } : task;
      seen.add(unique.id);
      return unique;
    });
    // La volta dopo creata da una versione di prima riprende i suoi passi (P-009), la sua nota (P-010), quanto prima
    // avvisare (P-011) e la sua lista (P-013)
    state.tasks = LS.recover(T.recoverLead(NT.recover(ST.recover(tasks))));
    // Le liste (P-013, passo 13.1): elenco ripulito, vuoto se manca (dati di prima) o se è illeggibile. È un elenco
    // facoltativo in più, quindi la versione dello schema resta 9.
    state.lists = LS.sanitizeLists(state.lists);
    // Le cose delle liste da spuntare (P-016, passo 16.1): anche questo è un elenco facoltativo in più. Poi quello che in
    // una di quelle liste è solo una cosa esce dalle attività, e viceversa (Aura.checklist.settle).
    const settled = CK.settle({ tasks: state.tasks, lists: state.lists, items: CK.sanitizeItems(state.items) });
    state.tasks = settled.tasks;
    state.items = settled.items;
    // Premi (v5): elenco ripulito, vuoto se manca (dati di prima della v5) o se è illeggibile.
    state.rewards = RW.sanitizeRewards(state.rewards);
    // Registro mancante (dati appena portati dalla v1) o illeggibile: si ricostruisce dalle attività completate.
    const hasStats = state.stats && typeof state.stats === 'object' && !Array.isArray(state.stats);
    // Poi attività e completamenti si mettono d'accordo, e i numeri si ricavano dagli eventi (v9; con i dati della v8 è
    // la migrazione).
    state.stats = P.settle(hasStats ? sanitizeStats(state.stats) : P.rebuildStats(state.tasks), state.tasks);
    // Quello che è in uso nel negozio (v6): solo cose comprate, altrimenti i valori di partenza.
    state.look = SH.sanitizeLook(state.look, state.stats.shop);
    // Mai abbassare la versione: i dati scritti da una versione più nuova dell'app restano intatti.
    state.version = Math.max(state.version, SCHEMA_VERSION);
    return state;
  }

  function serialize(state) {
    return JSON.stringify(state);
  }

  /* ---------- File di backup ---------- */

  /**
   * Contenuto di un backup: tutto lo stato (attività, premi, registro di punti, serie, riscatti e acquisti del negozio,
   * quello che è in uso, campi sconosciuti) e quando è stato fatto.
   * Il collegamento al server, con il codice segreto del dispositivo, sta in un'altra chiave (aura-tasks:remote):
   * il backup non la legge mai.
   */
  function backupData(state, now) {
    return { format: BACKUP_FORMAT, exportedAt: new Date(now).getTime(), data: state };
  }

  /** File di backup da salvare: nome con il giorno locale e testo JSON leggibile. */
  function backupFile(state, now) {
    return {
      name: 'aura-tasks-backup-' + utils.todayISO(now) + '.json',
      text: JSON.stringify(backupData(state, now), null, 2)
    };
  }

  /**
   * Testo di un file di backup → { state, exportedAt, error }. I dati passano dagli stessi controlli di quelli
   * salvati (fromData: migrazioni e pulizia). Del file si usa solo `data`: il resto viene ignorato.
   * Se il file non va, `state` è null ed `error` è il messaggio per l'utente.
   */
  function readBackup(text) {
    const failure = error => ({ state: null, exportedAt: null, error });
    let file;
    try {
      file = JSON.parse(String(text).replace(/^﻿/, '')); // un editor di testo può aggiungere il BOM
    } catch (err) {
      return failure(BACKUP_ERRORS.unreadable);
    }
    if (!file || typeof file !== 'object' || file.format !== BACKUP_FORMAT) return failure(BACKUP_ERRORS.notBackup);
    try {
      return { state: fromData(file.data), exportedAt: Number.isFinite(file.exportedAt) ? file.exportedAt : null, error: null };
    } catch (err) {
      return failure(BACKUP_ERRORS.damaged);
    }
  }

  /* ---------- Importazione e copia dei dati di prima ---------- */

  /**
   * Sostituisce i dati con quelli di un backup. Prima salva una copia dei dati di adesso (BEFORE_IMPORT_KEY, nello
   * stesso formato del backup): senza spazio per la copia non importa nulla. Restituisce:
   * - 'ok';
   * - 'no-copy': la copia non si può salvare, quindi i dati non cambiano;
   * - 'no-space': i dati nuovi non ci stanno; la copia precedente torna com'era e i dati restano quelli di adesso.
   * `area` è l'archivio: il localStorage, oppure uno finto nei test.
   */
  function replaceData(current, next, now, area) {
    let store;
    let previousCopy;
    try {
      store = area || window.localStorage;
      previousCopy = store.getItem(BEFORE_IMPORT_KEY);
      store.setItem(BEFORE_IMPORT_KEY, JSON.stringify(backupData(current, now)));
    } catch (err) {
      return 'no-copy';
    }
    try {
      store.setItem(KEY, serialize(next));
      return 'ok';
    } catch (err) {
      try {
        if (previousCopy === null) store.removeItem(BEFORE_IMPORT_KEY);
        else store.setItem(BEFORE_IMPORT_KEY, previousCopy);
      } catch (ignored) {
        // I dati di adesso sono comunque intatti.
      }
      return 'no-space';
    }
  }

  /** La copia dei dati di prima dell'ultima importazione, con gli stessi controlli di un backup: { state, savedAt } oppure null. */
  function loadBeforeImport(area) {
    let raw;
    try {
      raw = (area || window.localStorage).getItem(BEFORE_IMPORT_KEY);
    } catch (err) {
      return null;
    }
    if (raw === null) return null;
    const copy = readBackup(raw);
    return copy.error ? null : { state: copy.state, savedAt: copy.exportedAt };
  }

  /** Rimette i dati di prima dell'importazione e cancella la copia. Restituisce false, lasciando la copia, se non riesce a salvarli. */
  function restoreBeforeImport(copyState, area) {
    let store;
    try {
      store = area || window.localStorage;
      store.setItem(KEY, serialize(copyState));
    } catch (err) {
      return false;
    }
    try {
      store.removeItem(BEFORE_IMPORT_KEY);
    } catch (err) {
      // I dati sono già quelli di prima: la copia resta, al massimo.
    }
    return true;
  }

  /* ---------- Preferenze e focus in corso ---------- */

  /**
   * Preferenze ripulite: ultima scheda usata e quando (lastTab, lastTabAt), scelte di «Cosa faccio adesso?» (suggest),
   * interruttori e permessi dell'assistente (assistant, vedi Aura.assistant.sanitizePrefs), vista del calendario
   * dell'Agenda (agendaView: 'month' o 'week', vedi Aura.agenda) e, sul computer, «Mese» o «Settimana» (agendaWideView,
   * stessi valori; P-007, passo 7.2), la lista scelta in Focus e nell'Agenda (onlyList: il suo id, o null per «Tutte»; se
   * la lista non c'è più lo sistema app.js; P-013, passo 13.2), obiettivo della settimana in Motivazione (weeklyGoal:
   * 5, 10, 15, 20, 30 o 50; null = nessun obiettivo, vedi Aura.motivation), musica nel focus (music: servizio scelto,
   * rimando dell'avviso, ultimo umore, carosello ridotto; vedi Aura.music), volto di Aura (avatar: presentazione, saluto
   * e domanda della sera; vedi Aura.avatar), «Continua senza account» scelto alla fine del tour (withoutAccount: l'invito
   * ad accedere non torna più su questo dispositivo; docs/sincronizzazione.md), le scorciatoie da tastiera sul computer
   * (shortcuts: accese, se non sono state spente; P-007, passo 7.3), «la tua giornata» di «Organizza la giornata»
   * (organize: { from, to }, dalle 9 alle 20 se non è stata cambiata; P-008, passo 8.1). Le preferenze non vanno nel backup.
   * I valori non validi tornano a quelli di partenza; i campi sconosciuti vengono conservati.
   */
  function sanitizePrefs(raw) {
    const base = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
    const suggest = base.suggest && typeof base.suggest === 'object' && !Array.isArray(base.suggest) ? base.suggest : {};
    const defaults = S.SUGGEST.defaults;
    return {
      ...base,
      lastTab: T.TABS.includes(base.lastTab) ? base.lastTab : T.TABS[0],
      lastTabAt: Number.isFinite(base.lastTabAt) && base.lastTabAt > 0 ? base.lastTabAt : 0,
      suggest: {
        ...suggest,
        minutes: S.SUGGEST.minutes.includes(suggest.minutes) ? suggest.minutes : defaults.minutes,
        energy: T.ENERGY_KEYS.includes(suggest.energy) ? suggest.energy : defaults.energy
      },
      assistant: A.sanitizePrefs(base.assistant),
      agendaView: AG.AGENDA.views.includes(base.agendaView) ? base.agendaView : AG.AGENDA.views[0],
      agendaWideView: AG.AGENDA.views.includes(base.agendaWideView) ? base.agendaWideView : AG.AGENDA.views[0],
      onlyList: LS.cleanField(base.onlyList) || null,
      weeklyGoal: MO.sanitizeGoal(base.weeklyGoal),
      music: MU.sanitize(base.music),
      avatar: AV.sanitize(base.avatar),
      withoutAccount: base.withoutAccount === true,
      shortcuts: base.shortcuts !== false,
      organize: OR.cleanDay(base.organize),
      news: NW.sanitize(base.news)
    };
  }

  /** I dati dell'assistente (aura-tasks:assistant), ripuliti da Aura.assistant.sanitizeStore; vuoti se mancano. */
  function loadAssistant(area) {
    try {
      return A.sanitizeStore(JSON.parse((area || window.localStorage).getItem(ASSISTANT_KEY)));
    } catch (err) {
      return A.sanitizeStore(null);
    }
  }

  /** Salva i dati dell'assistente. Restituisce false se non riesce: si continua lo stesso (sono solo comodità). */
  function saveAssistant(data, area) {
    try {
      (area || window.localStorage).setItem(ASSISTANT_KEY, JSON.stringify(A.sanitizeStore(data)));
      return true;
    } catch (err) {
      return false;
    }
  }

  /** Le preferenze salvate, ripulite; quelle di partenza se mancano o sono illeggibili. */
  function loadPrefs(area) {
    try {
      return sanitizePrefs(JSON.parse((area || window.localStorage).getItem(PREFS_KEY)));
    } catch (err) {
      return sanitizePrefs(null);
    }
  }

  /** Salva le preferenze. Restituisce false se il browser non lo permette: non sono dati importanti, si continua lo stesso. */
  function savePrefs(prefs, area) {
    try {
      (area || window.localStorage).setItem(PREFS_KEY, JSON.stringify(sanitizePrefs(prefs)));
      return true;
    } catch (err) {
      return false;
    }
  }

  /** Il focus in corso, ripulito da Aura.focus.sanitizeSession; null se non c'è o è illeggibile. */
  function loadFocus(area) {
    try {
      const raw = (area || window.localStorage).getItem(FOCUS_KEY);
      return raw === null ? null : F.sanitizeSession(JSON.parse(raw));
    } catch (err) {
      return null;
    }
  }

  /** Salva il focus in corso: ricaricando la pagina riprende da qui. Restituisce false se non riesce. */
  function saveFocus(session, area) {
    try {
      (area || window.localStorage).setItem(FOCUS_KEY, JSON.stringify(session));
      return true;
    } catch (err) {
      return false;
    }
  }

  function clearFocus(area) {
    try {
      (area || window.localStorage).removeItem(FOCUS_KEY);
    } catch (err) {
      // Archivio non disponibile: non c'è niente da cancellare.
    }
  }

  /**
   * Legge i dati salvati. Restituisce { state, warning }: `warning` è un messaggio per l'utente
   * quando qualcosa non va (archivio non disponibile o dati illeggibili), altrimenti null.
   */
  function load() {
    let raw;
    try {
      raw = window.localStorage.getItem(KEY);
    } catch (err) {
      return {
        state: emptyState(),
        warning: 'Questo browser non permette di salvare i dati: le attività andranno perse alla chiusura.'
      };
    }
    try {
      return { state: parse(raw), warning: null };
    } catch (err) {
      backup(raw);
      return {
        state: emptyState(),
        warning: 'I dati salvati erano illeggibili: ne è stata conservata una copia e l\'elenco riparte da zero.'
      };
    }
  }

  /** Conserva una copia dei dati illeggibili, per non perderli del tutto. */
  function backup(raw) {
    try {
      window.localStorage.setItem(BACKUP_PREFIX + Date.now(), raw);
    } catch (err) {
      // Spazio esaurito: non c'è altro da fare.
    }
  }

  /** Salva lo stato. Restituisce false se il browser non lo permette (spazio pieno, archiviazione disattivata). */
  function save(state) {
    try {
      window.localStorage.setItem(KEY, serialize(state));
      return true;
    } catch (err) {
      return false;
    }
  }

  /** Chiede al browser di non cancellare i dati in automatico (utile soprattutto su Safari). */
  function requestPersistence() {
    const manager = navigator.storage;
    if (!manager || typeof manager.persist !== 'function') return;
    Promise.resolve(typeof manager.persisted === 'function' ? manager.persisted() : false)
      .then(already => already || manager.persist())
      .catch(() => {});
  }

  Aura.storage = {
    KEY,
    BEFORE_IMPORT_KEY,
    PREFS_KEY,
    FOCUS_KEY,
    SCHEMA_VERSION,
    BACKUP_FORMAT,
    emptyState,
    migrate,
    sanitizeTask,
    sanitizeStats,
    parse,
    fromData,
    serialize,
    backupData,
    backupFile,
    readBackup,
    load,
    save,
    requestPersistence,
    replaceData,
    loadBeforeImport,
    restoreBeforeImport,
    sanitizePrefs,
    loadPrefs,
    savePrefs,
    ASSISTANT_KEY,
    loadAssistant,
    saveAssistant,
    loadFocus,
    saveFocus,
    clearFocus
  };
})(window.Aura = window.Aura || {});
