/*
 * Aura Tasks — interfaccia.
 * Disegna le tre schede (Focus, Agenda, Motivazione) partendo da `state` e trasforma i gesti dell'utente in chiamate
 * ad Aura.tasks, Aura.points e Aura.storage. Ogni modifica passa da commit(); solo l'importazione di un backup
 * (e il suo ripristino) sostituisce tutto lo stato, con applyState().
 * I fogli «Cosa faccio adesso?» e Focus stanno in js/ui-focus.js, che riceve da qui quello che gli serve.
 * L'assistente (striscia, campo nel foglio «Aura», foglio «Assistente») sta in js/ui-assistant.js, avviato allo stesso modo.
 * La rotella con i fogli «Impostazioni» e «Privacy» sta in js/ui-settings.js, avviato allo stesso modo.
 * L'Agenda a calendario (calendario, giorno scelto, «Prossimi giorni», «Da pianificare») sta in js/ui-agenda.js, avviato
 * allo stesso modo: render() la ridisegna insieme alle altre schede. Così anche Motivazione (livello, «La tua settimana»,
 * «I tuoi numeri»), in js/ui-motivation.js, i suoi premi («I tuoi premi» e il foglio del premio), in js/ui-rewards.js, le
 * sfide («Sfide di oggi»), in js/ui-challenges.js, e il negozio (la card e il foglio «Negozio»), in js/ui-shop.js;
 * «Completate», serie e punti restano qui. Le sfide di oggi (js/challenges.js) nascono e cambiano qui, all'apertura e a
 * ogni modifica (withChallenges), e i loro punti entrano nel totale e negli avvisi. Quello che è in uso
 * dal negozio (colori dell'aurora, forma dei coriandoli) si applica qui: data-aurora su <html> e i coriandoli. Il suono in
 * uso lo suona js/ui-sound.js («Suono» nel focus a tutto schermo e l'ascolto di prova nel negozio).
 * Promemoria, casella di Siri e assistente (facoltativi) passano da Aura.remote, che parla con il server di Aura.
 * Tornando nell'app si guarda anche se è uscita una versione nuova (le regole in js/update.js): l'avviso propone «Aggiorna».
 * E una versione nuova dice, una volta, che cosa ha portato (offerNews; js/news.js).
 */
(function (Aura) {
  'use strict';

  const { utils, repeat: RP, steps: ST, note: NT, lists: LS, deadline: DL, vacation: V, bin: BN, tasks: T, nlp, phrase: PH, recall: RC, many: MN, draft: DR, pick: PK, points: P, focus: F, motivation: Mo, rewards: RW, shop: SH, challenges: C, agenda: A, later: Later, send: SD, checklist: CK, usual: US, habits: HB, year: YR, spoken: SP, storage, sync: S, theme,
    reminders: RM, morning: MO, dueNotice: DN, remote: R, motion: M, settings: Settings, focusUI: FocusUI, assistantUI: AssistantUI, avatarUI: AvatarUI, settingsUI: SettingsUI,
    agendaUI: AgendaUI, motivationUI: MotivationUI, habitsUI: HabitsUI, weeksUI: WeeksUI, yearUI: YearUI, pictureUI: PictureUI, vacationUI: VacationUI, binUI: BinUI, historyUI: HistoryUI, listsUI: ListsUI, listFilterUI: ListFilterUI, checklistUI: ChecklistUI, rewardsUI: RewardsUI, challengesUI: ChallengesUI, shopUI: ShopUI,
    musicUI: MusicUI, swipeUI: SwipeUI, soundUI: SoundUI, claudeUI: ClaudeUI, accountUI: AccountUI, syncUI: SyncUI,
    computerUI: ComputerUI, organizeUI: OrganizeUI, catchUpUI: CatchUpUI, orderUI: OrderUI, pickUI: PickUI, stepsUI: StepsUI, foldsUI: FoldsUI, deadlineUI: DeadlineUI, repeatEndUI: RepeatEndUI, noteUI: NoteUI, recallUI: RecallUI, manyUI: ManyUI, draftUI: DraftUI, sendUI: SendUI, searchUI: SearchUI, guideUI: GuideUI, news: NW, update: U } = Aura;

  /*
   * Una versione sola. Se il service worker nuovo prende il comando mentre la pagina si carica, i pezzi che mancano arrivano
   * dalla versione nuova: può venirne un misto, e allora la pagina si riapre subito, con quello che le chiedeva l'indirizzo.
   * Sta prima di tutto perché in un misto il resto potrebbe non partire. `version` è quella di index.html, il primo pezzo:
   * gli altri sono suoi o più nuovi. Fino alla 89 non c'era scritta.
   */
  const page = { version: document.documentElement.dataset.version || 'aura-tasks-v89', query: location.search };
  const REOPENED_KEY = 'aura-tasks:reopened'; // in sessionStorage: quando si è ricaricata da sola
  window.addEventListener('load', () => {
    isOld().then(old => { if (old) reopen(page.query); });
  });

  const byId = id => document.getElementById(id);
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const finePointer = window.matchMedia('(pointer: fine)');

  const els = {
    hero: byId('hero'),
    heroBg: byId('hero-bg'),
    scrim: byId('statusbar-scrim'),
    heroFocus: byId('hero-focus'),
    heroTab: byId('hero-tab'),
    heroTitle: byId('hero-title'),
    heroSubtitle: byId('hero-subtitle'),
    miniRewards: byId('rewards-mini'),
    miniStreak: byId('mini-streak'),
    miniStreakValue: byId('mini-streak-value'),
    miniPoints: byId('mini-points'),
    miniPointsValue: byId('mini-points-value'),
    tabbar: byId('tabbar'),
    tabButtons: Array.from(document.querySelectorAll('.tabbar__tab')),
    tabPill: document.querySelector('.tabbar__pill'),
    tabFocus: byId('tab-focus'),
    tabAgenda: byId('tab-agenda'),
    tabMotivation: byId('tab-motivation'),
    suggestRow: byId('suggest-row'),
    emptyAgendaLink: byId('empty-agenda-link'),
    history: byId('history'),
    greeting: byId('greeting'),
    today: byId('today-label'),
    statsRow: document.querySelector('.stats--inline'),
    statOpen: byId('stat-open'),
    statTime: byId('stat-time'),
    statDone: byId('stat-done'),
    statStreak: byId('stat-streak'),
    streakValue: byId('streak-value'),
    streakRecord: byId('streak-record'),
    streakRecordText: byId('streak-record-text'),
    streakNote: byId('streak-note'),
    streakProgress: byId('streak-progress'),
    level: byId('level'),
    rewards: byId('rewards'),
    statPoints: byId('stat-points'),
    pointsValue: byId('points-value'),
    pointsToday: byId('points-today'),
    main: byId('main'),
    sections: byId('sections'),
    empty: byId('empty-state'),
    emptyTitle: byId('empty-title'),
    emptyText: byId('empty-text'),
    completed: byId('completed'),
    completedCount: byId('completed-count'),
    completedList: byId('completed-list'),
    addButton: byId('add-button'),
    addLabel: byId('add-label'),
    addSheet: byId('add-sheet'),
    addHeading: byId('add-sheet-title'),
    form: byId('add-form'),
    submitIcon: byId('add-submit-icon'),
    submitText: byId('add-submit-text'),
    editActions: byId('edit-actions'),
    editDelete: byId('edit-delete'),
    editAgain: byId('edit-again'),
    editFocus: byId('edit-focus'),
    editSend: byId('edit-send'),
    editCopy: byId('edit-copy'),
    focusSend: byId('focus-send'),
    editNote: byId('edit-note'),
    editNoteText: byId('edit-note-text'),
    phraseField: byId('phrase-field'),
    phrase: byId('task-phrase'),
    phraseSummary: byId('phrase-summary'),
    phraseVacation: byId('phrase-vacation'),
    title: byId('task-title'),
    noteOpen: byId('note-open'),
    noteField: byId('note-field'),
    noteInput: byId('task-note'),
    noteOptional: byId('note-optional'),
    recallLine: byId('recall-line'),
    recallText: byId('recall-text'),
    recallMore: byId('recall-more'),
    recallMoreText: byId('recall-more-text'),
    recallUsed: byId('recall-used'),
    recallTemplate: byId('used-title-template'),
    recallLive: byId('recall-live'),
    noteLeft: byId('note-left'),
    noteLeftLive: byId('note-left-live'),
    noteLinks: byId('note-links'),
    noteBig: byId('note-big'),
    duration: byId('task-duration'),
    durationChips: byId('duration-chips'),
    energyHint: byId('energy-hint'),
    dateChips: byId('date-chips'),
    datePicker: byId('date-picker'),
    dateInput: byId('task-date'),
    dateLabel: byId('date-label'),
    timePicker: byId('time-picker'),
    timeInput: byId('task-time'),
    timeLabel: byId('time-label'),
    timeClear: byId('time-clear'),
    whenHint: byId('when-hint'),
    folds: byId('sheet-folds'),
    tickHint: byId('tick-hint'),
    tickNames: byId('tick-names'),
    deadlineFold: byId('deadline-fold'),
    dueChips: byId('due-chips'),
    duePicker: byId('due-picker'),
    dueLabel: byId('due-label'),
    deadlineInput: byId('task-deadline'),
    dueHint: byId('due-hint'),
    listFold: byId('list-fold'),
    alertsFold: byId('alerts-fold'),
    repeatFold: byId('repeat-fold'),
    stepsFold: byId('steps-fold'),
    repeatChips: byId('repeat-chips'),
    repeatPace: byId('repeat-pace'),
    repeatPaceText: byId('repeat-pace-text'),
    repeatDays: byId('repeat-days'),
    repeatHint: byId('repeat-hint'),
    repeatSince: byId('repeat-since'),
    repeatSinceOn: byId('repeat-since-on'),
    repeatEnd: byId('repeat-end'),
    endChips: byId('end-chips'),
    endPicker: byId('end-picker'),
    endLabel: byId('end-label'),
    endInput: byId('repeat-until'),
    endTimes: byId('end-times'),
    endCount: byId('end-count'),
    skipFold: byId('skip-fold'),
    repeatSkip: byId('repeat-skip'),
    repeatSkipDate: byId('repeat-skip-date'),
    stepRows: byId('step-rows'),
    stepsAdd: byId('steps-add'),
    stepsNote: byId('steps-note'),
    stepsSplit: byId('steps-split'),
    stepsSplitNote: byId('steps-split-note'),
    stepTemplate: byId('step-row-template'),
    alertsChips: byId('alerts-chips'),
    alertsHint: byId('alerts-hint'),
    leadChips: byId('lead-chips'),
    leadOther: byId('lead-other'),
    draftRow: byId('draft-row'),
    draftResume: byId('draft-resume'),
    draftText: byId('draft-text'),
    draftDrop: byId('draft-drop'),
    inboxNote: byId('inbox-note'),
    inboxNoteText: byId('inbox-note-text'),
    inboxNoteIcon: byId('inbox-note-icon'),
    footnoteText: byId('footnote-text'),
    remoteButton: byId('remote-button'),
    remoteSheet: byId('remote-sheet'),
    remoteHeading: byId('remote-sheet-title'),
    remoteNotice: byId('remote-notice'),
    reminderStatus: byId('reminder-status'),
    reminderLeads: byId('reminder-leads'),
    reminderEnd: byId('reminder-end'),
    reminderDue: byId('reminder-due'),
    dueOptions: byId('due-options'),
    dueTime: byId('due-time'),
    dueTimeLabel: byId('due-time-label'),
    dueNotice: byId('due-notice'),
    reminderMorning: byId('reminder-morning'),
    morningOptions: byId('morning-options'),
    morningTime: byId('morning-time'),
    morningTimeLabel: byId('morning-time-label'),
    morningHint: byId('morning-hint'),
    reminderCut: byId('reminder-cut'),
    reminderBadgeNote: byId('reminder-badge-note'),
    reminderOn: byId('reminder-on'),
    reminderTest: byId('reminder-test'),
    reminderOff: byId('reminder-off'),
    siriTitle: byId('siri-title'),
    siriStatus: byId('siri-status'),
    siriText: byId('siri-text'),
    siriThings: byId('siri-things'),
    siriThingsText: byId('siri-things-text'),
    siriAssistantNote: byId('siri-assistant-note'),
    siriSetup: byId('siri-setup'),
    siriDetails: byId('siri-details'),
    siriUrl: byId('siri-url'),
    siriAuth: byId('siri-auth'),
    siriShow: byId('siri-show'),
    remoteDisconnect: byId('remote-disconnect'),
    backupButton: byId('backup-button'),
    backupSheet: byId('backup-sheet'),
    backupHeading: byId('backup-sheet-title'),
    backupStatus: byId('backup-status'),
    backupMain: byId('backup-main'),
    backupExport: byId('backup-export'),
    backupImport: byId('backup-import'),
    backupFile: byId('backup-file'),
    backupIosHint: byId('backup-ios-hint'),
    backupRestore: byId('backup-restore'),
    backupRestoreButton: byId('backup-restore-button'),
    backupRestoreWhen: byId('backup-restore-when'),
    backupConfirm: byId('backup-confirm'),
    backupConfirmTitle: byId('backup-confirm-title'),
    backupConfirmSourceLabel: byId('backup-confirm-source-label'),
    backupConfirmSource: byId('backup-confirm-source'),
    backupConfirmWhen: byId('backup-confirm-when'),
    backupConfirmCurrent: byId('backup-confirm-current'),
    backupConfirmText: byId('backup-confirm-text'),
    backupConfirmOk: byId('backup-confirm-ok'),
    backupConfirmCancel: byId('backup-confirm-cancel'),
    toast: byId('toast'),
    toastText: byId('toast-text'),
    toastAction: byId('toast-action'),
    taskTemplate: byId('task-template'),
    overdueTemplate: byId('overdue-more-template'),
    // Dove va il colore dell'aurora in uso (applyLook): l'aurora del focus a tutto schermo e il bagliore della scheda Focus
    auroraTargets: [document.querySelector('.focus__aura'), document.querySelector('.hero__tint--focus')].filter(Boolean)
  };

  const DATED_SECTIONS = ['overdue', 'upcoming']; // nelle altre sezioni la data è già nel titolo
  const ERROR_FIELDS = ['title', 'duration', 'energy', 'date', 'time', 'repeat'];
  const FIELD_INPUTS = { title: els.title, duration: els.duration, date: els.dateInput, time: els.timeInput };
  // Le schede: nome, titolo nell'intestazione (Agenda e Motivazione, che al posto della frase ha il livello) e la loro <section>.
  const TABS = {
    focus: { name: 'Focus', section: els.tabFocus },
    agenda: { name: 'Agenda', title: 'Agenda', subtitle: 'Pianifica i tuoi giorni', section: els.tabAgenda },
    motivation: { name: 'Motivazione', title: 'Motivazione', subtitle: '', section: els.tabMotivation }
  };
  const LAST_TAB_MS = 30 * 60 * 1000; // riaprendo Aura entro 30 minuti dall'ultimo uso si riparte dall'ultima scheda

  const loaded = storage.load();
  let state = loaded.state;
  let prefs = storage.loadPrefs(); // ultima scheda e scelte di «Cosa faccio adesso?» (aura-tasks:prefs)
  let activeTab = Date.now() - prefs.lastTabAt < LAST_TAB_MS ? prefs.lastTab : 'focus';
  const tabScroll = { focus: 0, agenda: 0, motivation: 0 }; // ogni scheda ricorda dov'era arrivato lo scorrimento
  let focusCtl = null; // fogli «Cosa faccio adesso?» e Focus (js/ui-focus.js), pronti all'avvio
  let assistantCtl = null; // striscia, foglio «Aura» e foglio «Assistente» (js/ui-assistant.js), pronti all'avvio
  let avatarCtl = null;   // volto di Aura, tour e domanda della sera (js/ui-avatar.js), pronti all'avvio
  let settingsCtl = null; // rotella, foglio «Impostazioni» e foglio «Privacy» (js/ui-settings.js), pronti all'avvio
  let claudeCtl = null;   // foglio «Claude» e stato dei collegamenti, solo in memoria (js/ui-claude.js), pronti all'avvio
  let accountCtl = null;  // foglio «Account», accesso con Google (js/ui-account.js), pronto all'avvio
  let syncCtl = null;     // sincronizzazione tra dispositivi, con l'accesso fatto (js/ui-sync.js), pronta all'avvio
  let computerCtl = null; // sul computer: disposizione larga, fondo della barra laterale, «Aura sul computer» (js/ui-computer.js)
  // «La tua giornata» si disegna subito dopo il primo disegno della pagina, non prima: sul computer la lista arriva sullo
  // schermo senza aspettare il giorno disegnato una volta in più (con la CPU lenta, circa 100 ms). Vedi docs/computer.md.
  let sideReady = false;
  let agendaCtl = null;   // scheda Agenda a calendario (js/ui-agenda.js), pronta all'avvio
  let organizeCtl = null; // «Organizza» e il foglio «Organizza la giornata» (js/ui-organize.js, P-008), pronti all'avvio
  let catchUpCtl = null; // «Sistemale», «Rimettiamoci in pari» e «Un giorno per ognuna» (js/ui-catchup.js), pronti all'avvio
  let pickCtl = null; // «Scegli più attività», la barra e il foglio «Sposta» (js/ui-pick.js, P-020 passo 20.2), pronti all'avvio
  let stepsCtl = null; // il foglio «Passi» (js/ui-steps.js, P-009 passo 9.2), pronto all'avvio
  let searchCtl = null; // la lente e il foglio «Cerca» (js/ui-search.js, P-010 passo 10.2), pronti all'avvio
  let manyCtl = null; // il foglio «Più attività» (js/ui-many.js, P-014 passo 14.4), pronto all'avvio
  let draftCtl = null; // quello che si stava scrivendo, da riprendere (js/ui-draft.js, P-015 passo 15.1), pronto all'avvio
  let sendCtl = null; // il foglio «Invia» (js/ui-send.js, P-015 passo 15.3), pronto all'avvio
  let guideCtl = null; // la guida «Che cosa sa fare Aura» (js/ui-guide.js, P-017 passo 17.1), pronta all'avvio
  let stepsToastId = null; // l'attività dell'avviso «Tutti i passi fatti», mentre si vede (vedi syncSteps)
  let motivationCtl = null; // livello, «La tua settimana» e «I tuoi numeri» (js/ui-motivation.js), pronti all'avvio
  let habitsCtl = null;     // «Le tue abitudini», la card in Motivazione (js/ui-habits.js, P-011 passo 11.5), pronta all'avvio
  let weeksCtl = null;      // il foglio «Le tue settimane» (js/ui-weeks.js, P-013 passo 13.5), pronto all'avvio
  let yearCtl = null;       // il foglio «Il tuo anno» (js/ui-year.js, P-018 passo 18.1), pronto all'avvio
  let binCtl = null;        // «Eliminate di recente» (js/ui-bin.js, P-019 passo 19.3), pronte all'avvio
  let vacationCtl = null;   // «In vacanza»: la riga in cima a Focus e il foglio (js/ui-vacation.js, P-018 passo 18.3), pronti all'avvio
  let historyCtl = null;    // «Completate», in fondo a Motivazione (js/ui-history.js, P-012 passo 12.1), pronta all'avvio
  let listsCtl = null;      // le liste: la riga «Lista», «Le tue liste» e il foglio di una lista (js/ui-lists.js), pronte all'avvio
  let filterCtl = null;     // una lista alla volta: i pulsanti in Focus, nell'Agenda e nella barra laterale (js/ui-list-filter.js)
  let checklistCtl = null;  // le liste da spuntare, in Focus (js/ui-checklist.js, P-016 passo 16.1), pronte all'avvio
  let rewardsCtl = null;    // «I tuoi premi» e il foglio del premio (js/ui-rewards.js), pronti all'avvio
  let challengesCtl = null; // «Sfide di oggi», la card in Motivazione (js/ui-challenges.js), pronta all'avvio
  let shopCtl = null;       // «Negozio»: la card e il foglio (js/ui-shop.js), pronti all'avvio
  let musicCtl = null;      // musica nel focus: avviso o carosello, riga «Musica», «🎧» (js/ui-music.js), pronti all'avvio
  let soundCtl = null;      // suoni del focus: «Suono» nel focus e l'ascolto di prova nel negozio (js/ui-sound.js)
  let renderedDay = null;
  let overdueOpen = false; // «Mostra le altre 5» in «In ritardo» (P-020, passo 20.1), toccato: vale finché Aura resta aperta, in quel giorno
  let overdueFold = null; // il pulsante e le card oltre le prime: { button, extra }; null se si vedono tutte
  let renderedPassed = 0; // attività di oggi con l'ora già passata all'ultimo disegno: quando cambia si ridisegna
  let highlighted = new Set(); // attività appena aggiunte, da evidenziare al prossimo disegno
  let editedId = null; // attività appena modificata: solo il bagliore, senza l'entrata
  let agendaLate = null; // l'Agenda che non si vede, ancora da ridisegnare (renderAgenda): { timer, highlighted, editedId }
  const busy = new Set(); // attività in animazione: i doppi tocchi vengono ignorati
  const pendingDone = new Set(); // spuntate, in attesa di essere completate alla fine dell'animazione della spunta
  let remote = R.load(); // collegamento al server: codice del dispositivo, promemoria, frasi di Siri in coda
  const SAVED_CACHE = 'aura-badge';     // quello che il service worker legge ad app chiusa (vedi keepForWorker)
  const BADGE_FILE = 'badge-days.json'; // il numero sull'icona di oggi e dei giorni dopo
  const MORNING_FILE = 'morning.json';  // il testo del buongiorno di ogni giorno
  let badgeKey = null;                  // ultimo numero sull'icona dato, con i suoi giorni: se non cambia non si rifà
  let morningKey = null;                // e gli ultimi testi del buongiorno

  /* ---------- Stato ---------- */

  const SAVE_FAILED = 'Impossibile salvare: la memoria del browser è piena o disattivata.'; // avviso di commitState e checkStep

  /**
   * Applica un nuovo elenco (e il registro dei punti, se cambia): salva e ridisegna, e le card scivolano al loro posto.
   * `motion` sono le opzioni di Aura.motion.play, per esempio il ritardo mentre si chiude un foglio.
   * Restituisce false (e avvisa) se il salvataggio non riesce.
   */
  function commit(nextTasks, nextStats = state.stats, motion = {}) {
    return commitState({ tasks: nextTasks, stats: nextStats }, motion);
  }

  /** commit() da un foglio aperto (`host`), che copre la pagina: se il salvataggio non riesce, l'avviso si ripete nel foglio. */
  function commitUnder(host, nextTasks, nextStats) {
    const saved = commit(nextTasks, nextStats);
    if (!saved && host.open) showToast(SAVE_FAILED, { duration: 6000, host });
    return saved;
  }

  /**
   * Come commit(), ma `change` dice quali parti dello stato cambiano: per esempio { rewards } o { stats } dai premi
   * (js/ui-rewards.js). Le altre restano com'erano. Le sfide di oggi seguono ogni modifica (withChallenges), e così la
   * lista scritta nei completamenti, che si può cambiare anche dopo (Aura.points.keepLists), le cose da spuntare, che
   * stanno a parte dalle attività (Aura.checklist.settle), e i giorni delle attività: vacanze e scadenze (withDays).
   */
  function commitState(change, motion = {}) {
    const before = M.snapshot(els.main);
    const next = withDays(CK.settle({ ...state, ...change }));
    state = withChallenges({ ...next, stats: P.keepLists(next.stats, next.tasks) });
    // Se nella memoria del browser non c'è più posto, prima delle attività se ne vanno quelle eliminate
    const saved = storage.save(state) || (Boolean(binCtl) && binCtl.clear() && storage.save(state));
    render();
    const plan = M.play(els.main, before, motion);
    // Una card finita in «Completate» chiusa vola verso il titolo: quando arriva, il contatore fa un piccolo salto.
    if (plan && plan.exits.some(exit => exit.to === 'completed')) {
      setTimeout(() => M.flash(els.completedCount, 'is-bumping'), M.ms('move'));
    }
    if (!saved) showToast(SAVE_FAILED, { duration: 6000 });
    scheduleReminderSync(); // con i promemoria spenti non fa nulla
    if (focusCtl) focusCtl.sync(); // l'attività del focus completata o eliminata: la sessione si chiude
    syncSteps(); // il foglio «Passi» aperto: le spunte di adesso, o si chiude
    if (binCtl) binCtl.sync(); // un'attività che c'è di nuovo («Annulla») non è più tra le eliminate
    if (syncCtl) syncCtl.changed(); // con l'accesso fatto, la modifica va all'account 3 secondi dopo l'ultima
    return saved;
  }

  /**
   * Lo stato per un «Annulla», che cerca le attività per id: quelle che intanto sono diventate cose da spuntare
   * (Aura.checklist.settle) ci sono di nuovo. Se poi non cambiano, restano cose.
   */
  const stateWith = ids => ({ ...state, ...CK.asTasks(state, ids) });

  /** L'attività com'è adesso: una vacanza può averla già portata più avanti, e la scadenza averle dato un giorno (withDays). */
  const asNow = task => (task && state.tasks.find(t => t.id === task.id)) || task;

  /**
   * Dopo un'importazione o un ripristino: lo stato nuovo è già salvato (storage.replaceData), si ridisegna. Se non ha le
   * sfide di oggi, nascono adesso.
   */
  function applyState(next) {
    state = next;
    keepToday();
    render();
    scheduleReminderSync(); // con i promemoria attivi, il server riceve l'elenco nuovo
    if (focusCtl) focusCtl.sync();
    syncSteps();
    if (binCtl) binCtl.sync();
    if (syncCtl) syncCtl.changed(); // con l'accesso fatto, i dati importati vanno anche agli altri dispositivi
  }

  /**
   * I dati uniti con quelli dell'account (js/ui-sync.js): si salvano e si ridisegnano, con le sfide di oggi, i promemoria,
   * il focus e il numero sull'icona al passo. Non fanno partire un'altra sincronizzazione: le sfide cambiate qui partono
   * con quella in corso. Restituisce false se il salvataggio non riesce, e i dati restano quelli di prima.
   */
  function applySynced(next) {
    const before = state;
    state = withChallenges(withDays(CK.settle(next)));
    if (!storage.save(state)) {
      state = before;
      return false;
    }
    render();
    scheduleReminderSync();
    if (focusCtl) focusCtl.sync();
    syncSteps(); // un passo spuntato, o tolto, su un altro dispositivo
    if (binCtl) binCtl.sync(); // un'attività ripresa su un altro dispositivo
    return true;
  }

  /**
   * Lo stato con le sfide di oggi al passo (js/challenges.js): nascono se mancano, poi diventano fatte o tornano da fare
   * con i completamenti e i minuti di focus, e i loro punti entrano o escono dal totale. Se non cambia niente, è `next`.
   * Chi vuole dire nell'avviso quali sfide ha fatto (un completamento, un focus) chiama prima C.refresh() da sé:
   * qui poi non cambia più niente.
   */
  function withChallenges(next) {
    const result = C.refresh(next.stats, next.tasks, Date.now());
    return result.stats === next.stats ? next : { ...next, stats: result.stats };
  }

  /**
   * Lo stato con le attività che si ripetono d'accordo con le vacanze (P-018, passo 18.3; Aura.vacation.settle): quelle che si
   * fermano passano a dopo il ritorno, e se la vacanza cambia o finisce tornano. E con le scadenze (P-021, passo 21.1;
   * Aura.deadline.settle): una senza data, arrivato l'ultimo giorno, è di quel giorno. Se non cambia niente, è `next`.
   */
  function withDays(next) {
    const today = utils.todayISO();
    const tasks = DL.settle(V.settle(next.tasks, V.listOf(next.stats), today), today);
    return tasks === next.tasks ? next : { ...next, tasks };
  }

  /**
   * I dati al passo con oggi fuori da commitState(): all'apertura, tornando nell'app, a un giorno nuovo, dopo un'importazione e
   * con i dati cambiati in un'altra scheda. Le sfide nate adesso si salvano subito, così riaprendo restano le stesse; e con una
   * vacanza che comincia o che finisce, o una scadenza che è oggi, cambiano le attività, e i loro promemoria.
   */
  function keepToday() {
    const next = withChallenges(withDays(state));
    if (next === state) return;
    const moved = next.tasks !== state.tasks;
    state = next;
    storage.save(state); // se non riesce, lo dice il prossimo salvataggio di commitState()
    if (moved) scheduleReminderSync();
    if (syncCtl) syncCtl.changed();
  }

  /* ---------- Una lista alla volta (P-013, passo 13.2) ---------- */

  /**
   * La lista scelta in Focus e nell'Agenda, che allora mostrano solo le sue attività; null, tutte. La scelta resta su questo
   * dispositivo (prefs.onlyList). Quello che riguarda la giornata intera non cambia: i numeri in alto, «La tua giornata»,
   * «Organizza», gli avvisi, il numero sull'icona, Motivazione.
   */
  const shownList = () => LS.find(state.lists, prefs.onlyList);

  /** Quella da cui propongono «Cosa faccio adesso?» e la striscia: con una da spuntare, che non ha niente da cominciare, tutte. */
  const proposalList = () => (LS.isTick(shownList()) ? null : shownList());

  /**
   * Un tocco su una lista, o su «Tutte» (`id` null): Focus e Agenda la mostrano, e le card scivolano al loro posto. La lista
   * già scelta torna a «Tutte». Da Motivazione, che le mostra sempre tutte, la barra laterale porta a Focus con quella lista.
   */
  function chooseList(id) {
    if (activeTab === 'motivation') {
      showFocus(id);
      return;
    }
    setPrefs({ onlyList: id === prefs.onlyList ? null : id });
    // Sul computer le liste si vedono anche a pagina scorsa: l'elenco nuovo si guarda dall'inizio. Sul telefono il pulsante
    // toccato sta nella pagina, e resta sotto il dito
    if (computerCtl.isWide()) window.scrollTo(0, 0);
    const before = M.snapshot(els.main);
    render();
    M.play(els.main, before);
  }

  /** La scheda Focus dall'inizio, con questa lista, o con tutte (`id` null). */
  function showFocus(id) {
    if (prefs.onlyList !== id) {
      setPrefs({ onlyList: id });
      render(); // Focus e Agenda sono già disegnati, con la scelta di prima
    }
    showTab('focus');
    window.scrollTo(0, 0);
  }

  /** «Mostra tutte», in fondo a Focus e all'Agenda: il pulsante sparisce, e il fuoco va su «Tutte». */
  function showAllLists() {
    chooseList(null);
    filterCtl.focus(null);
  }

  /** Focus e Agenda di nuovo con tutte le liste, se in quella scelta l'attività non c'è: ci si arriva per vederla. */
  function showListOf(task) {
    if (!LS.isShown(task, shownList())) setPrefs({ onlyList: null });
  }

  /* ---------- Schede ---------- */

  /** Barra, intestazione e sezioni secondo la scheda attiva. Quelle non attive hanno `hidden`. */
  function syncTabs() {
    T.TABS.forEach(name => { TABS[name].section.hidden = name !== activeTab; });
    els.tabButtons.forEach(button => {
      if (button.dataset.tab === activeTab) button.setAttribute('aria-current', 'page');
      else button.removeAttribute('aria-current');
    });
    els.tabbar.dataset.active = activeTab; // la pillola scivola sulla scheda (CSS, con transform)
    els.hero.dataset.tab = activeTab;      // il bagliore della scheda nell'intestazione (CSS, con opacity)
    const info = TABS[activeTab];
    els.heroFocus.hidden = activeTab !== 'focus';
    els.heroTab.hidden = activeTab === 'focus';
    els.level.hidden = activeTab !== 'motivation';   // livello e, sotto, serie e punti in grande
    els.rewards.hidden = activeTab !== 'motivation';
    if (info.title) {
      els.heroTitle.textContent = info.title;
      els.heroSubtitle.textContent = info.subtitle;
      els.heroSubtitle.hidden = !info.subtitle;
    }
    syncHeroCta();
  }

  /**
   * In Focus «Cosa faccio adesso?» e in Agenda il calendario stanno a cavallo del bordo dell'intestazione, che gli lascia
   * il posto (.hero--cta). Quando la striscia compare o sparisce l'intestazione cambia altezza: va rimisurata per la fascia
   * della barra di stato.
   */
  function syncHeroCta() {
    const on = (activeTab === 'focus' && !els.suggestRow.hidden) || activeTab === 'agenda';
    // La riga con il volto può essersi appena vista: Aura saluta, si presenta o chiede com'è andata (js/ui-avatar.js)
    if (avatarCtl && activeTab === 'focus') avatarCtl.shown();
    if (els.hero.classList.contains('hero--cta') === on) return;
    els.hero.classList.toggle('hero--cta', on);
    measureHero();
  }

  /** Ricorda la scheda e quando è stata usata: riaprendo Aura entro 30 minuti si riparte da qui. */
  function rememberTab() {
    prefs = { ...prefs, lastTab: activeTab, lastTabAt: Date.now() };
    storage.savePrefs(prefs);
  }

  /**
   * Apre una scheda, con un movimento d'insieme (P-003, passo 3.1):
   * - lo sfondo dell'intestazione scivola dalla vecchia altezza alla nuova e il bagliore cambia colore (CSS);
   * - il contenuto della scheda entra a blocchi, uno dopo l'altro, dalla parte del cambio; quello dell'intestazione sfuma;
   * - la pillola della barra si allunga mentre scivola e si ferma con un rimbalzo; l'icona della scheda fa il suo gesto.
   * Solo transform e opacity; con «Riduci movimento» niente di tutto questo. Ogni scheda ritrova il suo scorrimento.
   */
  function showTab(tab, { animate = true } = {}) {
    if (!TABS[tab]) tab = 'focus';
    const previous = activeTab;
    if (tab === previous) return;
    if (pickCtl) pickCtl.leave(); // si scelgono le attività di una scheda sola
    if (agendaCtl) agendaCtl.cancelDrag(); // e una card che si sta spostando resta nella sua
    const heroBefore = els.hero.offsetHeight;
    tabScroll[previous] = window.scrollY;
    activeTab = tab;
    if (habitsCtl) habitsCtl.render(new Date()); // «Le tue abitudini» si disegna quando la scheda si vede
    if (tab === 'agenda') drawAgenda(); // e l'Agenda, se stava aspettando
    syncTabs();
    if (filterCtl) filterCtl.enter(); // le liste nella barra laterale, e la riga del telefono sulla lista scelta
    if (pickCtl) pickCtl.render(); // «Scegli più attività», se in questa scheda ce ne sono almeno due
    syncAddButton();
    fitStats(); // in Focus la riga dei numeri torna visibile: su due righe se serve, prima di misurare l'intestazione
    measureHero();
    window.scrollTo(0, tabScroll[tab]);
    rememberTab();
    if (!animate) return;
    const direction = T.TABS.indexOf(tab) > T.TABS.indexOf(previous) ? 1 : -1;
    M.shiftIn(els.heroBg, heroBefore - els.hero.offsetHeight);
    M.staggerIn(Array.from(TABS[tab].section.children), direction * 24);
    M.slideIn(activeTab === 'focus' ? els.heroFocus : els.heroTab, 0);
    if (activeTab === 'motivation') {
      M.slideIn(els.level, 0);
      M.slideIn(els.rewards, 0);
      if (motivationCtl) motivationCtl.enter(); // le stelle della settimana si accendono una dopo l'altra
    }
    M.flash(els.tabPill, 'is-moving');
    M.flash(tabIcon(tab), 'is-popping');
  }

  /** L'icona di una scheda nella barra: fa il suo gesto quando la scheda si apre, e quando ci arriva una card (onLater). */
  function tabIcon(tab) {
    const button = els.tabButtons.find(item => item.dataset.tab === tab);
    return button ? button.querySelector('.icon') : null;
  }

  /* ---------- Disegno ---------- */

  function render() {
    const now = new Date();
    const today = utils.toISODate(now);
    const hadFocus = els.main.contains(document.activeElement) && document.activeElement !== els.main;
    const { sections, completed } = T.groupTasks(state.tasks, today);
    const inFocus = list => list.filter(section => T.TAB_SECTIONS.focus.includes(section.key));
    if (prefs.onlyList && !shownList()) setPrefs({ onlyList: null }); // la lista scelta è stata eliminata, qui o altrove
    // Con una lista scelta (P-013, passo 13.2) la lista di Focus ha solo le sue attività
    const list = shownList();
    const mine = LS.only(state.tasks, list);
    const shownSections = list ? T.groupTasks(mine, today).sections : sections;
    const focusSections = inFocus(shownSections);
    // Attività da domani in poi: Focus vuoto le cita, con il link all'Agenda.
    const agendaCount = shownSections
      .filter(section => T.TAB_SECTIONS.agenda.includes(section.key))
      .reduce((sum, section) => sum + section.tasks.length, 0);

    renderHeader(now, today);
    // Focus: la striscia della proposta, In ritardo, Oggi, Senza data e «Completate oggi»
    if (assistantCtl) assistantCtl.renderStrip({ focusCount: inFocus(sections).length });
    else els.suggestRow.hidden = inFocus(sections).length === 0;
    syncHeroCta();
    // Sotto la striscia, l'avviso o il carosello della musica (js/ui-music.js): solo quando la striscia si vede
    if (musicCtl) musicCtl.render(!els.suggestRow.hidden);
    if (filterCtl) filterCtl.render(); // «Tutte» e le liste, sotto la striscia e sotto il calendario, o nella barra laterale
    if (checklistCtl) checklistCtl.render(); // la lista scelta, se è da spuntare; in «Tutte» una card per ognuna
    syncAddButton();
    if (renderedDay !== today) overdueOpen = false;
    renderSections(els.sections, focusSections, now, list);
    foldOverdue(focusSections);
    const catching = addCatchUpButton(focusSections);
    addOrganizeButton(focusSections, now, catching);
    const doneToday = T.completedOn(mine, today);
    renderCompletedToday(doneToday, now, list);
    // Una lista da spuntare vuota lo dice da sé, sotto il suo campo
    renderEmpty(focusSections.length === 0 && !LS.isTick(list), completed.length, agendaCount, today, list && { list, done: doneToday.length });
    if (filterCtl) {
      const others = list ? state.tasks.filter(task => !LS.isShown(task, list)) : [];
      filterCtl.rest('focus', LS.restText(T.summarize(others, today).openCount, list, 'per oggi'));
    }
    // «Invia la lista» (P-015, passo 15.3): c'è con qualcosa da fare o da spuntare
    els.focusSend.hidden = !list || !(mine.some(task => !task.done) || CK.openCount(state.items, list.id));
    // Agenda: calendario, giorno scelto, Prossimi giorni e Da pianificare (js/ui-agenda.js)
    if (agendaCtl) renderAgenda(now);
    // Motivazione: livello, «La tua settimana» e «I tuoi numeri» (js/ui-motivation.js), «Le tue abitudini» (js/ui-habits.js),
    // «I tuoi premi» (js/ui-rewards.js), «Sfide di oggi» (js/ui-challenges.js), «Negozio» (js/ui-shop.js), poi «Completate»
    if (motivationCtl) motivationCtl.render(now);
    if (habitsCtl) habitsCtl.render(now);
    if (weeksCtl) weeksCtl.render(now); // il foglio «Le tue settimane», se è aperto
    if (yearCtl) yearCtl.render(now); // e «Il tuo anno»
    if (vacationCtl) vacationCtl.render(now); // la riga «In vacanza fino a…» in cima a Focus, e quella in Motivazione
    if (rewardsCtl) rewardsCtl.render(now);
    if (challengesCtl) challengesCtl.render(now);
    if (shopCtl) shopCtl.render(now);
    if (soundCtl) soundCtl.render(); // «Suono» nel focus a tutto schermo: il suono in uso e quelli che hai
    applyLook();
    if (historyCtl) historyCtl.render(completed, now);
    if (organizeCtl) organizeCtl.refresh(); // il foglio «Organizza la giornata», se è aperto, rifà il piano con le attività di adesso
    if (catchUpCtl) catchUpCtl.refresh(); // e «Rimettiamoci in pari» va avanti, se l'attività che si vede è cambiata altrove
    if (searchCtl) searchCtl.sync(); // e il foglio «Cerca», se è aperto, i risultati
    if (listsCtl) listsCtl.render(); // e così le liste nel foglio di un'attività e in «Le tue liste»
    if (manyCtl) manyCtl.refresh(); // e «Più attività», se è aperto, le righe capite
    if (focusCtl) focusCtl.tickSuggestion(); // e «Cosa faccio adesso?», se è aperto, il motivo: «Comincia tra 9 minuti»
    if (guideCtl && guideCtl.host()) guideCtl.refresh(); // e la guida, se è aperta, quello che adesso può mostrare
    renderedPassed = T.passedCount(state.tasks, now);

    // Se l'elemento che aveva il focus è stato ridisegnato, il focus resta nella lista (utile da tastiera).
    if (hadFocus && !els.main.contains(document.activeElement)) els.main.focus({ preventScroll: true });
    renderedDay = today;
    highlighted = new Set();
    editedId = null;
    syncBadge();
    syncMorning();
  }

  /**
   * L'Agenda: subito se si vede, e sul computer anche da Focus, dove c'è «La tua giornata». Se no poco dopo, a movimenti
   * finiti, o aprendola: completare un'attività in Focus, o aprire Aura, non aspetta anche lei (P-021, passo 21.3).
   */
  function renderAgenda(now) {
    const late = agendaLate;
    if (late) clearTimeout(late.timer);
    agendaLate = null;
    if (activeTab === 'agenda' || computerCtl.isWide()) {
      agendaCtl.render(now);
      return;
    }
    agendaLate = {
      timer: setTimeout(drawAgenda, M.ms('move') + 80),
      highlighted: new Set([...(late ? late.highlighted : []), ...highlighted]), // il bagliore si vede quando la si apre
      editedId: editedId || (late && late.editedId)
    };
    agendaCtl.redrawn(); // le card di Focus intanto sono nuove
  }

  /** Il disegno dell'Agenda rimasto in attesa. */
  function drawAgenda() {
    if (!agendaLate) return;
    const marks = agendaLate;
    const kept = { highlighted, editedId };
    clearTimeout(marks.timer);
    agendaLate = null;
    ({ highlighted, editedId } = marks);
    agendaCtl.draw(new Date());
    ({ highlighted, editedId } = kept);
  }

  /* ---------- Numero sull'icona (passo 4 di P-002, seconda parte) e testi del buongiorno (P-011, passo 11.4) ---------- */

  /** I promemoria sono accesi e qui le notifiche possono arrivare. */
  const remindersWork = () => remote.reminders.enabled && R.availability() === 'ok' && R.pushSupport().ok;

  /**
   * Lascia un file al service worker, che lo legge ad app chiusa quando arriva una notifica (readSaved in sw.js); con `data`
   * null lo toglie. Sta in Cache Storage, «aura-badge»: non esce dal dispositivo.
   */
  function keepForWorker(file, data) {
    if (R.availability() !== 'ok' || typeof caches === 'undefined') return;
    const url = new URL(file, location.href).href;
    const body = JSON.stringify(data);
    caches.open(SAVED_CACHE)
      .then(cache => (data ? cache.put(url, new Response(body, { headers: { 'Content-Type': 'application/json' } })) : cache.delete(url)))
      .catch(() => {});
  }

  /**
   * I testi del buongiorno, uno per giorno, per il service worker: al server va solo l'ora. Si rifanno a ogni disegno, quando
   * cambiano i promemoria e uscendo dall'app, come il numero sull'icona.
   */
  function syncMorning() {
    const on = MO.isOn(remote.reminders) && remindersWork();
    const saved = on ? { texts: MO.texts(state.tasks, { now: Date.now(), time: remote.reminders.morning, vacations: V.listOf(state.stats) }) } : null;
    const key = JSON.stringify(saved);
    if (key === morningKey) return;
    morningKey = key;
    keepForWorker(MORNING_FILE, saved);
  }

  // Con i promemoria attivi, sull'icona di Aura c'è il numero delle attività di oggi ancora da fare (decisione 5: non
  // quelle in ritardo). Si rifà a ogni disegno, quando cambiano i promemoria e uscendo dall'app. Per il service worker
  // si salvano anche i giorni dopo (Cache Storage, «aura-badge»): quando arriva un avviso rimette il numero del giorno,
  // così dopo mezzanotte, ad app chiusa, si rimette al passo. Dove il numero sull'icona non c'è (navigator.setAppBadge),
  // non succede niente; su iPhone serve il permesso delle notifiche, che i promemoria hanno già.
  function syncBadge() {
    const on = remindersWork();
    const today = utils.todayISO();
    const days = on ? RM.badgeDays(state.tasks, today) : null;
    const key = on ? today + ' ' + JSON.stringify(days) : 'off';
    if (key === badgeKey) return;
    badgeKey = key;
    const count = days ? days[today] || 0 : 0;
    if (typeof navigator.setAppBadge === 'function' && typeof navigator.clearAppBadge === 'function') {
      try {
        Promise.resolve(count > 0 ? navigator.setAppBadge(count) : navigator.clearAppBadge()).catch(() => {});
      } catch (err) { /* non supportato qui */ }
    }
    keepForWorker(BADGE_FILE, days && { days });
  }

  function renderHeader(now, today) {
    const summary = T.summarize(state.tasks, today);
    const todayTotals = P.dayTotals(state.stats, today);
    els.greeting.textContent = utils.greeting(now);
    els.today.textContent = utils.formatLongDate(now);
    els.statOpen.textContent = summary.openCount;
    els.statTime.textContent = utils.formatDuration(summary.openMinutes);
    els.statDone.textContent = todayTotals.done; // dal registro: "Svuota" non lo azzera
    renderRewards(today, todayTotals);
  }

  const daysLabel = count => (count === 1 ? '1 giorno' : count + ' giorni');

  /**
   * Quello che è in uso dal negozio: il colore dell'aurora va, come data-aurora, sui due elementi che lo usano, l'aurora del
   * focus a tutto schermo e il bagliore della scheda Focus (vedi css/style.css). Non su <html>: lì un cambio ricalcolerebbe
   * lo stile di tutta la pagina, proprio mentre partono i coriandoli dell'acquisto. La forma dei coriandoli la legge
   * burstConfetti().
   */
  function applyLook() {
    const aurora = (state.look && state.look.aurora) || SH.defaultLook().aurora;
    els.auroraTargets.forEach(node => {
      if (node.dataset.aurora !== aurora) node.dataset.aurora = aurora;
    });
  }

  /**
   * Serie (accesa se oggi c'è già un completamento) e punti: in piccolo nell'intestazione di Focus,
   * in grande in quella di Motivazione, con record, nota e barra del traguardo. Quando la serie si può riparare nel
   * negozio, o aspetta perché si è in vacanza, la nota lo dice.
   */
  function renderRewards(today, todayTotals) {
    const { stats } = state;
    const streak = P.streakOf(stats, today);
    const lit = todayTotals.done > 0;
    const vacation = V.current(V.listOf(stats), today);
    const next = P.nextMilestone(streak);
    const isRecord = streak >= 3 && streak >= stats.bestStreak;

    els.miniStreak.classList.toggle('is-lit', lit);
    els.miniStreakValue.textContent = daysLabel(streak);
    els.miniRewards.setAttribute('aria-label', 'Serie: ' + daysLabel(streak) + (vacation ? ', in pausa' : '') + '. Punti: ' + utils.formatNumber(stats.totalPoints) + '. Apri Motivazione');

    els.statStreak.classList.toggle('is-lit', lit);
    els.streakValue.textContent = daysLabel(streak);
    els.streakRecord.hidden = !isRecord && !(stats.bestStreak > streak && stats.bestStreak >= 2);
    els.streakRecordText.textContent = isRecord ? 'record!' : 'record ' + stats.bestStreak;
    els.streakProgress.style.transform = 'scaleX(' + (next ? streak / next : 1) + ')';
    if (SH.repairOffer(stats, today)) els.streakNote.textContent = 'Puoi ripararla nel negozio';
    else if (!lit && vacation) els.streakNote.textContent = V.streakNote(vacation, today);
    else if (!lit) els.streakNote.textContent = streak > 0 ? 'Tienila accesa oggi' : 'Accendila oggi';
    else els.streakNote.textContent = next ? 'Traguardo: ' + daysLabel(next) : 'Tutti i traguardi!';

    els.pointsToday.textContent = '+' + utils.formatNumber(P.pointsOn(stats, today)) + ' oggi'; // con i punti delle sfide
    showPoints(stats.totalPoints);
  }

  let shownPoints = null; // valore mostrato nel riquadro dei punti
  let countFrame = 0;
  let countTimer = null;

  /** Aggiorna il totale dei punti contando (--dur-reward), così si vede salire. Cambia il testo, non lo stile. */
  function showPoints(total) {
    const from = shownPoints;
    shownPoints = total;
    cancelAnimationFrame(countFrame);
    clearTimeout(countTimer);
    const show = value => {
      const text = utils.formatNumber(value);
      els.pointsValue.textContent = text;
      els.miniPointsValue.textContent = text;
    };
    const duration = M.ms('reward');
    if (from === null || from === total || !duration || document.hidden) {
      show(total);
      return;
    }
    let start = null;
    const step = now => {
      // Si parte dal primo fotogramma: misurare l'inizio con un altro orologio può dare tempi negativi.
      if (start === null) start = now;
      const progress = Math.min(1, (now - start) / duration);
      show(Math.round(from + (total - from) * (1 - Math.pow(1 - progress, 3))));
      if (progress < 1) countFrame = requestAnimationFrame(step);
    };
    countFrame = requestAnimationFrame(step);
    // Rete di sicurezza: se i fotogrammi si fermano (pagina in background), il valore finale arriva lo stesso.
    countTimer = setTimeout(() => {
      cancelAnimationFrame(countFrame);
      show(total);
    }, duration + M.ms('exit'));
  }

  /** Sezioni della lista di una scheda. `now` (Date) dice qual è oggi e quali ore sono già passate; `only` è la lista scelta. */
  function renderSections(container, sections, now, only) {
    const fragment = document.createDocumentFragment();
    sections.forEach(section => {
      const el = document.createElement('section');
      el.className = 'section section--' + section.key;
      el.setAttribute('aria-labelledby', 'section-' + section.key);
      el.dataset.flip = 'section:' + section.key; // la sezione scivola come un blocco; le card solo per la parte in più

      const header = document.createElement('div');
      header.className = 'section__header';
      const title = document.createElement('h2');
      title.className = 'section__title' + (section.key === 'overdue' ? ' section__title--overdue' : '');
      title.id = 'section-' + section.key;
      title.textContent = section.title;
      const info = document.createElement('span');
      info.className = 'section__info';
      info.textContent = section.tasks.length + ' attività · ' + utils.formatDuration(section.minutes);
      header.append(title, info);

      const list = document.createElement('ul');
      list.setAttribute('role', 'list');
      list.className = 'task-list';
      const showDate = DATED_SECTIONS.includes(section.key);
      if (section.key === 'today' || section.key === 'someday') list.dataset.order = section.tasks[0].date || ''; // qui l'ordine si sceglie (P-020)
      if (section.key === 'someday') list.dataset.far = ''; // una che scade presto sta in «In scadenza» (P-021)
      section.tasks.forEach(task => list.appendChild(buildTask(task, now, { showDate, showList: !only })));

      el.append(header, list);
      fragment.appendChild(el);
    });
    container.replaceChildren(fragment);
  }

  const headerOf = key => els.sections.querySelector('.section--' + key + ' .section__header');

  /**
   * Con tante attività in ritardo se ne vedono le prime due, e sotto «Mostra le altre 5»: così «Oggi» si vede subito (P-020,
   * passo 20.1; Aura.tasks.overduePeek). Le altre card ci sono, nascoste: chi le cerca le trova (cardOf), e revealTask apre
   * l'elenco. Si apre da sé se tra quelle ce n'è una appena aggiunta, cambiata, cercata o rimessa con «Annulla».
   */
  function foldOverdue(sections) {
    overdueFold = null;
    const section = sections.find(item => item.key === 'overdue');
    const shown = section ? T.overduePeek(section.tasks.length, sections.length > 1) : 0;
    if (!section || shown === section.tasks.length) return;
    const el = headerOf('overdue').parentElement;
    const extra = Array.from(el.querySelectorAll('.task')).slice(shown);
    if (extra.some(card => highlighted.has(card.dataset.id) || card.dataset.id === editedId)) overdueOpen = true;
    const button = els.overdueTemplate.content.firstElementChild.cloneNode(true);
    button.addEventListener('click', toggleOverdue);
    el.append(button);
    overdueFold = { button, extra };
    syncOverdue();
  }

  function syncOverdue() {
    const { button, extra } = overdueFold;
    const text = overdueOpen ? 'Mostra meno' : 'Mostra le altre ' + extra.length;
    extra.forEach(card => { card.hidden = !overdueOpen; });
    button.querySelector('.overdue-more__text').textContent = text;
    button.setAttribute('aria-expanded', String(overdueOpen));
    button.setAttribute('aria-label', text + (overdueOpen ? ' attività in ritardo' : ' in ritardo'));
  }

  /** Aprendo, il fuoco va sulla prima card comparsa, che sta al posto del pulsante; chiudendo, il pulsante resta sotto il dito. */
  function toggleOverdue() {
    const { button, extra } = overdueFold;
    const before = M.snapshot(els.main);
    const top = button.getBoundingClientRect().top;
    overdueOpen = !overdueOpen;
    syncOverdue();
    if (overdueOpen) extra[0].querySelector('.task__edit').focus({ preventScroll: true });
    else window.scrollBy(0, button.getBoundingClientRect().top - top);
    M.play(els.main, before);
  }

  /**
   * «Sistemale» (P-014, passo 14.2) nell'intestazione di «In ritardo», quando le attività sono almeno due (lo decide
   * js/ui-catchup.js). Restituisce true se c'è.
   */
  function addCatchUpButton(sections) {
    const section = sections.find(item => item.key === 'overdue');
    const btn = catchUpCtl && section ? catchUpCtl.button(section.tasks.length) : null;
    if (!btn) return false;
    btn.addEventListener('click', () => catchUpCtl.open(shownList()));
    const header = headerOf('overdue');
    header.classList.add('has-catchup');
    header.appendChild(btn);
    return true;
  }

  /**
   * «Organizza» (P-008, passo 8.1) nell'intestazione di «Oggi», o di «In ritardo» quando «Oggi» non c'è: c'è solo se oggi
   * c'è qualcosa da mettere in fila (lo decide js/ui-organize.js). Accanto a «Sistemale» (`catching`) è solo la stellina.
   */
  function addOrganizeButton(sections, now, catching) {
    if (!organizeCtl) return;
    const section = sections.find(item => item.key === 'today') || sections.find(item => item.key === 'overdue');
    const small = Boolean(section) && section.key === 'overdue' && catching;
    const btn = section ? organizeCtl.button(utils.toISODate(now), now, { inHeader: !small }) : null;
    if (!btn) return;
    if (small) btn.classList.add('organize-btn--compact');
    const header = headerOf(section.key);
    header.classList.add('has-organize');
    header.appendChild(btn);
  }

  /** «Completate oggi», in fondo a Focus: chiusa, con le card che ci volano dentro. */
  function renderCompletedToday(completed, now, only) {
    els.completed.hidden = completed.length === 0;
    els.completedCount.textContent = completed.length;
    els.completedList.replaceChildren(...completed.map(task => buildTask(task, now, { showList: !only })));
  }

  /** Focus vuoto. `only`: vuota è la lista scelta ({ list, done: quante delle sue attività completate oggi }), non la giornata. */
  function renderEmpty(isEmpty, completedCount, agendaCount, today, only) {
    els.empty.hidden = !isEmpty;
    if (!isEmpty) return;
    if (only) {
      const words = LS.emptyText(only.list, { done: only.done, later: agendaCount });
      els.emptyTitle.textContent = words.title;
      els.emptyText.textContent = words.text;
      els.emptyAgendaLink.hidden = agendaCount === 0;
      return;
    }
    const allDone = completedCount > 0;
    const streak = P.streakOf(state.stats, today);
    const lit = P.dayTotals(state.stats, today).done > 0;
    const upcoming = agendaCount === 1 ? 'Hai 1 attività nei prossimi giorni.' : 'Hai ' + agendaCount + ' attività nei prossimi giorni.';
    els.emptyAgendaLink.hidden = agendaCount === 0;
    if (!allDone && agendaCount > 0) {
      els.emptyTitle.textContent = 'Niente per oggi ✨';
      els.emptyText.textContent = upcoming;
      return;
    }
    els.emptyTitle.textContent = allDone ? 'Hai fatto tutto! 🎉' : 'Tutto libero ✨';
    // La prima volta, da dove si comincia e che si può scrivere come si parla; poi, a lista vuota, solo un augurio
    if (!Mo.hasStarted(state.stats)) els.emptyText.textContent = 'Apri «Nuova attività» e scrivi come parli: «dentista domani alle 15».';
    else if (V.current(V.listOf(state.stats), today)) els.emptyText.textContent = 'Goditi la vacanza.' + (agendaCount > 0 ? ' ' + upcoming : '');
    else if (lit && streak >= 2) els.emptyText.textContent = 'Serie di ' + daysLabel(streak) + ' 🔥: domani continuala.';
    else if (agendaCount > 0) els.emptyText.textContent = 'Goditi il momento. ' + upcoming;
    else els.emptyText.textContent = 'Goditi il momento, oppure aggiungi una nuova attività.';
  }

  /**
   * Card di un'attività, copiata dal <template> e riempita con textContent. `now` (Date): oggi, e le ore già passate.
   * Opzioni: `showDate` aggiunge il giorno; `showTime: false` toglie l'ora (in «Con orario» dell'Agenda sta a sinistra);
   * `showList: false` toglie il nome della lista, dove le card sono tutte di quella scelta (il colore della spunta resta).
   */
  function buildTask(task, now, { showDate = false, showTime = true, showList = true } = {}) {
    const today = utils.toISODate(now);
    const node = els.taskTemplate.content.firstElementChild.cloneNode(true);
    const energy = T.ENERGY[task.energy];
    const pending = pendingDone.has(task.id); // spuntata da poco: resta spuntata e barrata anche se la lista si ridisegna
    node.dataset.id = task.id;
    node.dataset.flip = 'task:' + task.id;
    node.classList.toggle('is-done', task.done);
    node.classList.toggle('task--pending', pending);
    if (highlighted.has(task.id)) node.classList.add('task--new');
    else if (task.id === editedId) node.classList.add('task--edited');

    const checkbox = node.querySelector('.check__input');
    checkbox.checked = task.done || pending;
    checkbox.setAttribute('aria-label', (task.done ? 'Segna come da fare: ' : 'Segna come completata: ') + task.title);

    node.querySelector('.task__title').textContent = task.title;
    node.querySelector('.task__edit').setAttribute('aria-label', 'Modifica: ' + task.title);
    NoteUI.fillLine(node.querySelector('.task__memo'), task); // la prima riga della nota (P-010), solo se c'è
    const atMeta = node.querySelector('.meta--at');
    if (task.time && showTime && !DL.isTimed(task, today)) { // quella della scadenza la dice la bandierina
      node.querySelector('.meta__at').textContent = task.time;
      // Oggi, con l'ora già passata: rossa come «Ieri», e detta anche al lettore di schermo.
      if (T.isTimePassed(task, now)) {
        atMeta.classList.add('meta--overdue');
        atMeta.querySelector('.sr-only').textContent = 'In ritardo, era alle';
      }
    } else {
      atMeta.remove();
    }
    // ↻ accanto all'ora, solo sulla ripetizione da fare: il lettore di schermo legge la regola (P-005, passo 5.1).
    const repeatMeta = node.querySelector('.meta--repeat');
    if (!task.done && task.repeat) {
      repeatMeta.querySelector('.sr-only').textContent = RP.spokenLabel(task.repeat, today, task.date);
      repeatMeta.querySelector('.meta__turn').textContent = RP.cardText(task.repeat, task.date, today); // «3ª di 10» (P-021), se finisce
    } else {
      repeatMeta.remove();
    }
    DeadlineUI.fillCard(node.querySelector('.meta--due'), task, today, showTime); // «Entro venerdì» (P-021), solo se c'è
    node.querySelector('.meta__time').textContent = utils.formatDuration(task.duration);

    const pill = node.querySelector('.pill');
    pill.classList.add('pill--' + task.energy);
    pill.querySelector('.energy-bars').setAttribute('data-level', energy.order);
    pill.querySelector('.pill__text').textContent = energy.label;

    // «2/5»: i passi fatti su quanti (P-009), solo per un'attività con dei passi.
    const stepsMeta = node.querySelector('.meta--steps');
    const progress = ST.progress(task);
    // Da fare, è un pulsante che apre il foglio «Passi» (passo 9.2); completata, dice solo come sono finiti.
    if (progress) StepsUI.fillChip(stepsMeta, progress, task.done ? null : task.title);
    else stepsMeta.remove();

    const dateMeta = node.querySelector('.meta--date');
    if (showDate && task.date && (task.done || task.date !== DL.of(task))) { // quello della scadenza lo dice già la bandierina
      dateMeta.querySelector('.meta__date').textContent = utils.formatDateLabel(task.date, today);
      dateMeta.classList.toggle('meta--overdue', task.date < today);
    } else {
      dateMeta.remove();
    }

    listsCtl.fillCard(node, task, showList); // il colore e il nome della lista (P-013), solo se c'è

    const laterButton = node.querySelector('.task__later'); // «Domani», o il giorno dopo il suo (P-014): solo con il mouse
    if (task.done || pending) {
      laterButton.remove();
    } else {
      laterButton.querySelector('.task__later-day').textContent = Later.dayLabel(task, today);
      laterButton.setAttribute('aria-label', Later.actionLabel(task, today) + ': ' + task.title);
    }
    node.querySelector('.task__delete').setAttribute('aria-label', 'Elimina: ' + task.title);
    return node;
  }

  /* ---------- Azioni sulla lista ---------- */

  /** Esegue `fn` dopo `ms` millisecondi (il tempo di un'animazione), o subito se il movimento è ridotto. */
  function later(ms, fn) {
    if (reducedMotion.matches || ms <= 0) fn();
    else setTimeout(fn, ms);
  }

  function vibrate(ms) {
    if (typeof navigator.vibrate !== 'function') return; // iPhone: non disponibile
    try {
      navigator.vibrate(ms);
    } catch (err) {
      // Alcuni browser lo bloccano: non è importante.
    }
  }

  function onToggle(id, done, node) {
    if (busy.has(id)) return;
    busy.add(id);
    if (done) {
      vibrate(12);
      pendingDone.add(id);
      node.classList.add('task--completing');
      const task = state.tasks.find(t => t.id === id);
      if (task) floatPoints(P.pointsFor(task), node.querySelector('.check').getBoundingClientRect());
    }
    // Completando, la spunta salta al suo posto; poi la card scivola in «Completate» (Aura.motion, in commit()).
    later(done ? M.ms('move') : 0, () => {
      busy.delete(id);
      pendingDone.delete(id);
      const firstToday = done && P.dayTotals(state.stats, utils.todayISO()).done === 0;
      const result = P.setDone(state, id, done, Date.now());
      if (result.tasks === state.tasks) return; // niente da cambiare
      // Le sfide di oggi fatte con questo completamento, per l'avviso (o perse togliendo la spunta: niente avviso)
      const challenge = C.refresh(result.stats, result.tasks, Date.now());
      if (!commit(result.tasks, challenge.stats) || !done) return;
      celebrate(id, result, firstToday, null, challenge);
    });
  }

  /** Serie e punti che si vedono adesso, per gli effetti: in piccolo in Focus, in grande in Motivazione, nessuno in Agenda. */
  function rewardTargets() {
    if (activeTab === 'focus') return { streak: els.miniStreak, points: els.miniPoints, glow: null }; // il chip ha il suo bagliore
    if (activeTab === 'motivation') return { streak: els.statStreak, points: els.statPoints, glow: els.rewards };
    return null;
  }

  /**
   * Dopo un completamento: avviso con i punti, e festa se la serie si accende o tocca un traguardo (praise).
   * `focus` ({ minutes, day, id }): il focus registrato insieme (Aura.focus.addMinutes), detto nell'avviso e tolto anche da
   * «Annulla», per id, che toglie anche le sfide (commitState() le rivaluta).
   */
  function celebrate(id, result, firstToday, focus, challenge) {
    const { points, text, special } = praise(result, firstToday, challenge);
    let message = text || 'Completata · ' + points;
    if (focus) message += ' · ' + utils.formatDuration(focus.minutes) + ' di focus';
    // Una ripetizione: l'avviso dice quando torna (P-005, passo 5.1), anche dopo una vacanza che la ferma.
    const next = asNow(result.next);
    if (next) message += ' · torna ' + RP.returnLabel(next.date, utils.todayISO()) + (V.isHeld(next) ? ', dopo la vacanza' : '');
    // Se finiva lì (P-021, passo 21.2) lo dice: «fatte tutte e 10!»
    const last = result.ended ? result.tasks.find(task => task.id === id).repeat : null;
    if (last) message += ' · ' + RP.endedText(last);

    showToast(message, {
      action: 'Annulla',
      duration: special || last ? 6500 : undefined,
      onAction: () => {
        const undo = uncomplete(state, { id, next });
        commit(undo.tasks, focus ? F.removeMinutes(undo.stats, focus.id) : undo.stats);
      }
    });
  }

  /**
   * Un'attività completata (`id`) torna da fare, in `from` ({ tasks, stats }): restituisce { tasks, stats }.
   * Prima esce la prossima volta (`next`), se è ancora quella creata completandola (da fare, né modificata né saltata): così
   * questa torna da fare con la sua regola. Se nel frattempo è cambiata resta, con le modifiche, e questa torna da fare senza
   * ripetersi (Aura.tasks.toggleDone): la serie ha sempre una sola volta da fare.
   */
  function uncomplete(from, { id, next }) {
    return P.uncomplete(from, [{ id, next }], Date.now());
  }

  /**
   * La festa di un completamento: la serie che si accende o tocca un traguardo, il livello nuovo («✨ Livello Stella»), le
   * sfide di oggi fatte adesso («🎯 Sfida fatta», con i loro punti nel totale; `challenge` è il risultato di C.refresh, vedi
   * js/challenges.js), la settimana che diventa una costellazione (una volta per settimana, vedi js/ui-motivation.js) e il
   * premio che si può riscattare da adesso (js/ui-rewards.js). `host`: il foglio aperto che copre la pagina, per i coriandoli.
   * Restituisce { points: "+24 punti", text, special }: `text` è la cosa più importante con i punti, '' se non c'è niente da
   * festeggiare; `special` se merita di restare di più.
   */
  function praise(result, firstToday, challenge, host = null) {
    const milestone = result.reached.length ? Math.max(...result.reached) : 0;
    // I punti di adesso: quelli del completamento più quelli delle sfide fatte, sul totale salvato
    const earned = { ...result, stats: state.stats, points: result.points + (challenge ? challenge.points : 0) };
    const gained = C.gainedText(challenge);
    const progress = motivationCtl ? motivationCtl.celebrate(earned) : { level: null, reached: false };
    const ready = rewardsCtl ? rewardsCtl.celebrate(earned) : null;
    const targets = rewardTargets();
    if (firstToday && targets) M.flash(targets.streak, 'is-igniting');
    if (milestone) {
      vibrate([20, 60, 30, 60, 50]);
      if (targets) {
        M.flash(targets.streak, 'is-celebrating');
        if (targets.glow) M.flash(targets.glow, 'is-celebrating'); // riquadro grande: il bagliore sta in un livello della griglia, fuori dal riquadro
      }
      const tile = host ? host.getBoundingClientRect() : targets ? targets.streak.getBoundingClientRect() : null;
      const tileVisible = Boolean(tile) && tile.bottom > 0;
      const height = host ? 0.36 : 0.5; // nel foglio, dall'altezza dell'attività
      burstConfetti(tileVisible ? tile.left + tile.width / 2 : window.innerWidth / 2, tileVisible ? tile.top + tile.height * height : 96, host);
    }

    // Una cosa sola, la più importante: traguardo, livello, tutte e tre le sfide, obiettivo della settimana, una o due
    // sfide, premio pronto, serie accesa oggi
    const points = '+' + earned.points + ' punti';
    let text = '';
    if (milestone) text = '🎉 ' + daysLabel(milestone) + ' di fila! · ' + points;
    else if (progress.level) text = '✨ Livello ' + progress.level.name + ' · ' + points;
    else if (gained && challenge.all) text = gained + ' · ' + points;
    else if (progress.reached) text = '🌌 Obiettivo della settimana raggiunto · ' + points;
    else if (gained) text = gained + ' · ' + points;
    else if (ready) text = RW.readyText(ready) + ' · ' + points;
    else if (firstToday) text = (result.streak === 1 ? '🔥 Serie iniziata · ' : '🔥 ' + daysLabel(result.streak) + ' di fila · ') + points;
    return { points, text, special: Boolean(milestone || progress.level || progress.reached || ready || gained) };
  }

  /**
   * Dopo «Ripara la serie» (js/ui-shop.js): la fiamma si riaccende; se la serie riparata tocca un traguardo, il riquadro
   * fa la festa dei traguardi. Solo dove serie e punti si vedono.
   */
  function celebrateRepair(reached) {
    const targets = rewardTargets();
    if (!targets) return;
    M.flash(targets.streak, reached.length ? 'is-celebrating' : 'is-igniting');
    if (reached.length && targets.glow) M.flash(targets.glow, 'is-celebrating');
  }

  /**
   * Completa un'attività senza la spunta: «Fatto» di «Cosa faccio adesso?» e «Completa» del focus.
   * Stessi punti, stessa festa e stesso «Annulla» della spunta. `focus` ({ minutes, day }) registra il focus
   * nello stesso salvataggio; `delay` è il tempo di chiusura del foglio, così la card si vede scivolare.
   * Restituisce false se l'attività non c'è, è già completata o si sta animando.
   */
  function completeTask(id, { delay = 0, focus = null } = {}) {
    const task = state.tasks.find(t => t.id === id);
    if (!task || task.done || busy.has(id)) return false;
    const firstToday = P.dayTotals(state.stats, utils.todayISO()).done === 0;
    const result = P.setDone(state, id, true, Date.now());
    let stats = result.stats;
    let focusInfo = null;
    if (focus && focus.minutes) {
      const added = F.addMinutes(stats, focus.day, focus.minutes);
      stats = added.stats;
      if (added.entry) focusInfo = { minutes: added.entry.minutes, day: focus.day, id: added.entry.id };
    }
    const challenge = C.refresh(stats, result.tasks, Date.now()); // con i minuti di focus, anche la sfida del focus
    const check = TABS[activeTab].section.querySelector('.task[data-id="' + CSS.escape(id) + '"] .check');
    const from = check ? check.getBoundingClientRect() : null;
    if (!commit(result.tasks, challenge.stats, { delay })) return true;
    if (from) setTimeout(() => floatPoints(result.points, from), delay);
    celebrate(id, result, firstToday, focusInfo, challenge);
    return true;
  }

  /**
   * «Già fatta» nel foglio «Rimettiamoci in pari» (P-014, passo 14.2): completa come la spunta, con gli stessi punti e la stessa
   * festa, ma senza avviso, perché lo dice il foglio e «Indietro» la annulla. `from`: il rettangolo del pulsante, da cui
   * salgono i punti; `host`: il foglio. Restituisce { id, points, next, ended, praise } (js/catchup.js), o null se non si può;
   * `ended` è la regola di una ripetizione che finiva lì, se no null.
   */
  function completeLate(id, from, host) {
    const task = state.tasks.find(t => t.id === id);
    if (!task || task.done || busy.has(id)) return null;
    const firstToday = P.dayTotals(state.stats, utils.todayISO()).done === 0;
    const result = P.setDone(state, id, true, Date.now());
    const challenge = C.refresh(result.stats, result.tasks, Date.now());
    vibrate(12);
    commitUnder(host, result.tasks, challenge.stats);
    floatPoints(result.points, from, host);
    const ended = result.ended ? task.repeat : null;
    return { id, points: result.points, next: asNow(result.next), ended, praise: praise(result, firstToday, challenge, host).text };
  }

  /**
   * «Fatte» su più attività insieme (P-020, passo 20.2; js/ui-pick.js): si completano come con la spunta di ognuna, con gli stessi
   * punti, ma la festa è una sola. `from`: il rettangolo del pulsante, da cui salgono i punti. Restituisce { step, praise,
   * duration } per l'avviso, che lo dà il pulsante (con «Annulla»: Aura.pick.revert), o null se non c'era niente da completare.
   */
  function completeMany(ids, from) {
    const firstToday = P.dayTotals(state.stats, utils.todayISO()).done === 0;
    const result = PK.complete(state, ids, Date.now());
    if (!result.step) return null;
    const challenge = C.refresh(result.stats, result.tasks, Date.now());
    vibrate(12);
    if (!commit(result.tasks, challenge.stats)) return null;
    floatPoints(result.points, from);
    const { points, text, special } = praise(result, firstToday, challenge);
    // Una ripetizione appena nata può essere già stata spostata da una vacanza: «Annulla» la cerca com'è adesso
    const done = result.step.done.map(({ id, next }) => ({ id, next: asNow(next) }));
    return { step: { ...result.step, done }, praise: text || points, duration: special ? 6500 : undefined };
  }

  /**
   * Una spunta del foglio «Passi» o del focus (P-009, passo 9.2): si salva subito, senza avviso. Con l'ultimo passo fatto,
   * l'avviso «Tutti i passi fatti» offre «Completa», che completa l'attività come la sua spunta (punti, festa, «Annulla»);
   * niente si completa da solo. Togliendo una spunta, anche altrove, quell'avviso sparisce (syncSteps). `host`: il foglio
   * aperto che tiene l'avviso.
   * Se il salvataggio non riesce, nel foglio resta l'avviso dell'errore, mai «Tutti i passi fatti» al suo posto.
   * Restituisce l'attività com'è adesso (null se non c'è più).
   */
  function checkStep(id, stepId, done, host) {
    const task = state.tasks.find(t => t.id === id);
    if (!task || task.done || busy.has(id)) return task || null;
    const next = ST.check(task, stepId, done);
    if (next === task) return task;
    // commitState lo dice nella pagina, che il foglio copre: lo si ripete nel foglio (Codex sulla PR 50)
    if (!commitUnder(host, state.tasks.map(t => (t === task ? next : t)))) return next;
    const progress = ST.progress(next);
    if (done && progress.done === progress.total) {
      showToast('Tutti i passi fatti', { action: 'Completa', host, kind: 'steps', onAction: () => completeFromSteps(id) });
      stepsToastId = id;
    }
    return next;
  }

  /**
   * Dopo ogni modifica dei dati, anche da un altro dispositivo o da un'altra scheda: il foglio «Passi» con le spunte di
   * adesso (o chiuso), e l'avviso «Tutti i passi fatti» solo finché è vero. Se un passo della sua attività torna da fare,
   * o l'attività è completata o eliminata, l'avviso sparisce con il suo «Completa» (segnalazione di Codex sulla PR 50).
   */
  function syncSteps() {
    if (stepsCtl) stepsCtl.sync();
    if (toastKind !== 'steps') return;
    const task = state.tasks.find(t => t.id === stepsToastId);
    const progress = task && !task.done ? ST.progress(task) : null;
    if (!progress || progress.done < progress.total) hideToast();
  }

  /**
   * «Completa» nell'avviso «Tutti i passi fatti»: il foglio «Passi» si chiude; con il focus di questa attività in corso
   * si completa come il «Completa» del focus (l'avviso dice i minuti, «Annulla» li toglie), altrimenti come la spunta.
   */
  function completeFromSteps(id) {
    const closing = stepsCtl.close();
    const session = focusCtl ? focusCtl.getSession() : null;
    if (session && session.taskId === id) focusCtl.complete();
    else completeTask(id, { delay: closing ? M.ms('exit') : 0 });
  }

  /** Il fuoco della tastiera torna sulla card, sul suo «2/5» (o sulla card, se i passi non ci sono più). */
  function focusCard(id) {
    const card = id ? cardOf(id) : null;
    const target = card && (card.querySelector('[data-action="steps"]') || card.querySelector('.task__edit'));
    if (target && target.getClientRects().length) target.focus({ preventScroll: true });
  }

  /** Il fuoco della tastiera sulla card trovata con «Cerca»: sul titolo, che apre la modifica. O sulla cosa da spuntare. */
  function focusFound(id) {
    const card = shownCard(id);
    if (!card) checklistCtl.focusItem(id);
    const target = card && (card.querySelector('.task__edit') || card); // nella settimana la card è tutta un pulsante
    if (target && target.getClientRects().length) target.focus({ preventScroll: true });
  }

  /**
   * "+24" che sale dalla spunta (`from` è il suo rettangolo) e, se serie e punti si vedono, vola nel riquadro dei punti. Da un
   * foglio aperto (`host`), che copre la pagina, sale e basta.
   */
  function floatPoints(points, from, host = null) {
    if (!M.canAnimate() || !from) return;
    const targets = host ? null : rewardTargets();
    const target = targets ? targets.points.getBoundingClientRect() : null;
    const toTile = Boolean(target) && target.bottom > 0 && target.top < window.innerHeight;
    const chip = document.createElement('div');
    chip.className = 'points-float';
    chip.setAttribute('aria-hidden', 'true');
    chip.textContent = '+' + points;
    chip.style.left = from.left + from.width / 2 + 'px';
    chip.style.top = from.top + from.height / 2 + 'px';
    (host && host.open ? host : document.body).appendChild(chip);

    // Stessa sequenza di funzioni in ogni fotogramma: l'interpolazione resta lineare anche su Safari.
    const frame = (x, y, scale, opacity, offset) =>
      ({ transform: 'translate(-50%, -50%) translate(' + x + 'px, ' + y + 'px) scale(' + scale + ')', opacity, offset });
    const dx = toTile ? target.left + target.width / 2 - (from.left + from.width / 2) : 0;
    const dy = toTile ? target.top + target.height / 2 - (from.top + from.height / 2) : 0;
    const animation = chip.animate([
      frame(0, 0, 0.5, 0, 0),
      frame(0, -34, 1.12, 1, 0.25),
      frame(0, -46, 1, 1, 0.45),
      toTile ? frame(dx, dy, 0.45, 0.2, 1) : frame(0, -84, 0.9, 0, 1)
    ], { duration: M.ms('celebrate'), easing: M.ease('in-out'), fill: 'forwards' });

    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      chip.remove();
      if (toTile) M.flash(targets.points, 'is-bumping');
    };
    animation.finished.then(finish, finish);
    setTimeout(finish, M.ms('celebrate') + M.ms('move')); // rete di sicurezza
  }

  const CONFETTI_PIECES = 28;

  /**
   * Pioggia di coriandoli per i traguardi: dura poco più di un secondo, poi sparisce. La forma è quella in uso dal negozio
   * (data-shape; «classic» = rettangoli e cerchi). `host` è un foglio aperto, se i coriandoli partono da lì: un foglio
   * copre la pagina, quindi vanno dentro il foglio (restano fissi sullo schermo, come nella pagina).
   */
  function burstConfetti(x, y, host) {
    if (!M.canAnimate()) return;
    const layer = document.createElement('div');
    layer.className = 'confetti';
    layer.setAttribute('aria-hidden', 'true');
    layer.dataset.shape = (state.look && state.look.confetti) || SH.defaultLook().confetti;
    layer.style.left = x + 'px';
    layer.style.top = y + 'px';
    (host && host.open ? host : document.body).appendChild(layer);

    const animations = [];
    for (let i = 0; i < CONFETTI_PIECES; i++) {
      const piece = document.createElement('span');
      piece.className = 'confetti__piece';
      layer.appendChild(piece);
      const angle = (i / CONFETTI_PIECES) * Math.PI * 2 + Math.random() * 0.5;
      const distance = 60 + Math.random() * 80;
      const dx = Math.cos(angle) * distance;
      const dy = Math.sin(angle) * distance * 0.8 - 30;
      const spin = (Math.random() < 0.5 ? -1 : 1) * (240 + Math.random() * 360);
      animations.push(piece.animate([
        { transform: 'translate(0px, 0px) rotate(0deg) scale(.6)', opacity: 1 },
        { transform: 'translate(' + dx + 'px, ' + dy + 'px) rotate(' + spin * 0.6 + 'deg) scale(1)', opacity: 1, offset: 0.55 },
        { transform: 'translate(' + dx * 1.15 + 'px, ' + (dy + 110) + 'px) rotate(' + spin + 'deg) scale(.9)', opacity: 0 }
      ], { duration: M.ms('celebrate') * (1 + Math.random() * 0.27), easing: M.ease('out'), fill: 'forwards' }));
    }

    let removed = false;
    const cleanup = () => {
      if (removed) return;
      removed = true;
      layer.remove();
    };
    Promise.all(animations.map(animation => animation.finished)).then(cleanup, cleanup);
    setTimeout(cleanup, M.ms('celebrate') * 2); // rete di sicurezza
  }

  /**
   * Elimina subito: la card esce scivolando a destra mentre le altre salgono al suo posto (Aura.motion, in commit()).
   * `motion`: { slideX } sono i px dello scivolamento, quando la card è stata fatta scorrere verso sinistra
   * (js/ui-swipe.js), così continua il gesto; { delay } è quanto aspettare, mentre si chiude un foglio. Restituisce true se
   * l'ha eliminata.
   */
  function onDelete(id, motion = {}) {
    if (busy.has(id)) return false; // sta finendo di completarsi
    const { tasks: next, removed, index } = T.removeTask(state.tasks, id);
    if (!removed || !commit(next, undefined, { ...motion, slide: 'task:' + id })) return false;
    binCtl.add([{ task: removed, index }]);
    // La volta da fare porta con sé la ripetizione (docs/ripetizioni.md): chi voleva togliere solo questa può tornare indietro
    showToast(removed.repeat && !removed.done ? 'Eliminata: non si ripete più' : 'Attività eliminata', {
      action: 'Annulla',
      onAction: () => commit(T.restoreTask(state.tasks, removed, index))
    });
    return true;
  }

  /**
   * Rimanda un'attività a domani, o al giorno dopo il suo (P-014, passo 14.1; Aura.later): cambia solo il giorno, e l'avviso ha
   * «Annulla». Da Focus la card vola verso la scheda «Agenda», dov'è adesso; nell'Agenda scivola al suo giorno nuovo, e si
   * illumina. `slideX`: i px di uno scorrimento verso sinistra che restano (js/ui-swipe.js), se da qui non si vede dove va.
   * Restituisce true se l'ha rimandata.
   */
  function onLater(id, slideX) {
    if (busy.has(id) || pendingDone.has(id)) return false;
    const today = utils.todayISO();
    const { tasks: next, previous, changed, date } = Later.postpone(state.tasks, id, today);
    if (!changed) return false;
    const where = nowIn(previous, next.find(task => task.id === id), today);
    const key = 'task:' + id;
    const icon = activeTab === 'focus' && M.canAnimate() ? tabIcon('agenda') : null;
    editedId = id;
    if (!commit(next, undefined, icon ? { fly: { key, rect: icon.getBoundingClientRect() } } : { slide: key, slideX })) return false;
    if (icon) setTimeout(() => M.flash(icon, 'is-popping'), M.ms('move'));
    showToast(A.moveText(previous.date, date, today, previous.repeat) + DL.moveNote(previous, date, today) + where, {
      action: 'Annulla',
      onAction: () => {
        const back = Later.undo(state.tasks, id, previous.date, date);
        if (!back.changed) return;
        editedId = id;
        commit(V.withPauseOf(back.tasks, previous));
      }
    });
    return true;
  }

  /**
   * Il cestino e «Domani» premuti sulla card: fatto, il fuoco passa allo stesso pulsante della card accanto, così con la
   * tastiera si va avanti invece di ricominciare dall'inizio della pagina. Se era sola, resta sulla pagina (render).
   */
  function fromCard(id, selector, act) {
    const next = neighborOf(id);
    const hadFocus = els.main.contains(document.activeElement);
    if (!act(id) || !next || !hadFocus) return;
    const card = cardOf(next);
    const button = card ? card.querySelector(selector) : null;
    if (button && button.getClientRects().length) button.focus({ preventScroll: true });
  }

  function onClearCompleted() {
    const { tasks: next, removed } = T.removeCompleted(state.tasks);
    if (!removed.length || !commit(next)) return;
    binCtl.add(removed);
    const message = removed.length === 1
      ? 'Eliminata 1 attività completata'
      : 'Eliminate ' + utils.formatNumber(removed.length) + ' attività completate';
    showToast(message, {
      action: 'Annulla',
      onAction: () => commit(T.restoreMany(state.tasks, removed))
    });
  }

  /* ---------- Avvisi (toast) ---------- */

  let toastTimer = null;    // chiusura automatica (o pulizia del testo dopo la chiusura)
  let announceTimer = null; // riscrittura del testo per i lettori di schermo
  let toastHandler = null;
  let toastKind = null;     // l'avviso che si vede, se conta quale: 'update' (offerUpdate), 'news' (offerNews), 'steps' (checkStep) o 'guide' (js/ui-guide.js)
  // La versione nuova (vedi «Service worker», più sotto): sta qui perché la usano anche avvisi e fogli
  // Aperta da una notifica, da un link o da una scorciatoia (i parametri) mostra quello che si è chiesto: vale come un tocco
  const updates = { checkedAt: 0, ready: false, offeredAt: 0, retry: null, openedAt: Date.now(), touchedAt: location.search ? Date.now() : 0 };

  /**
   * L'avviso sta nella pagina oppure dentro `host`, un foglio aperto: un foglio copre la pagina e la rende inerte, quindi
   * l'avviso si vede (e il lettore di schermo lo legge) solo se è dentro il foglio. js/ui-shop.js ce lo porta appena apre
   * il suo foglio, così la regione live (role="status") c'è già prima del primo messaggio.
   */
  function hostToast(host) {
    const target = host && host.open ? host : document.body;
    if (els.toast.parentNode !== target) target.appendChild(els.toast);
  }

  /**
   * `options`: `action` e `onAction` (il pulsante, per esempio «Annulla»), `duration` (ms) e `host`, un foglio aperto
   * (vedi hostToast). Quando il foglio comincia a chiudersi, l'avviso torna nella pagina (closeSheet). `kind: 'update'`
   * solo per l'avviso della versione nuova: se un altro lo copre prima del suo tempo, torna dopo (updateCovered).
   */
  function showToast(message, options = {}) {
    // Su due righe la seconda non comincia con il puntino, e «+34 punti» resta tutto insieme
    const text = utils.glueDots(message).replace(/(\d) (?=punt[io])/g, '$1\u00a0');
    if (toastKind === 'update' && options.kind !== 'update' && els.toast.classList.contains('is-visible')) updateCovered();
    toastKind = options.kind || null;
    hostToast(options.host || (yearCtl && yearCtl.host())); // da «Il tuo anno» si aggiunge un'idea, e il foglio resta aperto
    const action = options.action || null;
    const duration = options.duration || (action ? 5000 : 2600);
    clearTimeout(toastTimer);
    clearTimeout(announceTimer);
    toastHandler = options.onAction || null;
    els.toastAction.hidden = !action;
    if (action) els.toastAction.textContent = action;
    if (els.toastText.textContent === text) {
      // Stesso testo di prima: svuota e riscrivi, così il lettore di schermo lo annuncia di nuovo.
      els.toastText.textContent = '';
      announceTimer = setTimeout(() => {
        els.toastText.textContent = text;
        fitToast();
      }, 60);
    } else {
      els.toastText.textContent = text;
    }
    els.toast.classList.add('is-visible');
    fitToast();
    toastTimer = setTimeout(hideToast, duration);
  }

  /** Un avviso lungo, con il testo molto grande, uscirebbe in alto dallo schermo: allora il pulsante va sotto il testo. */
  function fitToast() {
    els.toast.classList.remove('is-tall');
    const room = window.innerHeight - parseFloat(getComputedStyle(els.toast).bottom) - 8;
    els.toast.classList.toggle('is-tall', els.toast.offsetHeight > room);
  }

  function hideToast() {
    clearTimeout(toastTimer);
    clearTimeout(announceTimer);
    if (toastKind === 'news') setNews({ told: VERSION }); // detto: coperto da un altro avviso, invece, torna dopo
    toastHandler = null;
    toastKind = null;
    els.toast.classList.remove('is-visible');
    toastTimer = setTimeout(() => {
      els.toastText.textContent = '';
      // Quello che aspettava il suo turno: un'altra domanda a Siri, o che cosa si è fatto nelle liste da spuntare
      if (remote.inbox.length) showNextInboxItem();
      else tellThings();
      offerNews();
    }, M.ms('move'));
  }

  /* ---------- Fogli (dialog) ---------- */

  const closing = new WeakMap(); // foglio → funzione che completa la chiusura in corso
  let beforeSheets = null;       // che cosa aveva il fuoco nella pagina prima del primo foglio aperto

  function openSheet(dialog) {
    const pending = closing.get(dialog);
    if (pending) pending(false); // riaperto mentre si chiudeva: resta aperto
    if (dialog.open) return;
    // L'avviso della versione nuova resterebbe sotto il foglio, senza che si veda: sparisce e torna a foglio chiuso
    if (toastKind === 'update') {
      hideToast();
      updateCovered();
    }
    document.documentElement.classList.add('is-locked');
    if (!document.querySelector('dialog[open]')) beforeSheets = document.activeElement;
    dialog.showModal();
  }

  /**
   * close(), con il fuoco al posto giusto. Da solo torna all'elemento che aveva aperto il foglio, e quando si passa da un foglio
   * a un altro sbaglia: se il secondo è già aperto glielo toglie, e quando si chiude il secondo quell'elemento non si vede più.
   */
  function shut(dialog) {
    const before = document.activeElement;
    dialog.close();
    const after = document.activeElement;
    if (before && before.closest('dialog[open]')) {
      if (after !== before) before.focus({ preventScroll: true });
      return;
    }
    if (after !== document.body && !after.closest('dialog:not([open])')) return;
    const under = document.querySelector('dialog.sheet[open]'); // ce n'è un altro sotto: il pulsante toccato non c'è più, si riparte dal titolo
    const next = under ? under.querySelector('.sheet__title') : beforeSheets;
    if (next) next.focus({ preventScroll: true });
  }

  /** Sblocca lo scorrimento della pagina quando non resta nessun foglio aperto. */
  function releaseScroll() {
    if (!document.querySelector('dialog[open]')) document.documentElement.classList.remove('is-locked');
  }

  /** Chiude con l'animazione di uscita, poi chiama shut(). */
  function closeSheet(dialog) {
    if (!dialog.open || closing.has(dialog)) return;
    if (reducedMotion.matches) {
      shut(dialog);
      releaseScroll();
      onSheetClosed(dialog);
      return;
    }
    let timer = null;
    const finish = (shouldClose = true) => {
      clearTimeout(timer);
      dialog.removeEventListener('animationend', onEnd);
      closing.delete(dialog);
      dialog.classList.remove('is-closing');
      if (shouldClose && dialog.open) shut(dialog);
      releaseScroll();
      if (shouldClose) onSheetClosed(dialog);
    };
    const onEnd = event => {
      if (event.target === dialog) finish();
    };
    // Un avviso dentro il foglio torna subito nella pagina: resta fermo al suo posto mentre il foglio scende (dentro il
    // foglio scenderebbe con lui e poi ricomparirebbe più in alto)
    if (els.toast.parentNode === dialog) hostToast(null);
    dialog.classList.add('is-closing');
    dialog.addEventListener('animationend', onEnd);
    timer = setTimeout(finish, M.ms('exit') + M.ms('quick')); // rete di sicurezza se animationend non arriva
    closing.set(dialog, finish);
  }

  /**
   * Comportamento comune dei fogli. Opzioni (per il focus a tutto schermo):
   * - onCancel: cosa fanno Esc e il gesto "indietro" al posto della chiusura;
   * - backdropClose: false se un tocco fuori non deve chiudere.
   */
  function setupSheet(dialog, { onCancel = null, backdropClose = true } = {}) {
    // Tasto Esc o gesto "indietro" su Android: chiusura animata.
    dialog.addEventListener('cancel', event => {
      event.preventDefault();
      if (onCancel) onCancel();
      else closeSheet(dialog);
    });
    // Chiusure "native" (per esempio Esc quando il browser non permette di animarla).
    dialog.addEventListener('close', () => {
      releaseScroll();
      onSheetClosed(dialog);
    });
    dialog.querySelectorAll('[data-close]').forEach(button => {
      button.addEventListener('click', () => closeSheet(dialog));
    });
    if (!backdropClose) return;
    // Tocco sullo sfondo scuro: chiude (solo se anche la pressione è iniziata sullo sfondo).
    let pressedBackdrop = false;
    dialog.addEventListener('pointerdown', event => { pressedBackdrop = event.target === dialog; });
    dialog.addEventListener('click', event => {
      if (event.target === dialog && pressedBackdrop) closeSheet(dialog);
      pressedBackdrop = false;
    });
  }

  /** Decide chi riceve il focus all'apertura di un foglio (attributo autofocus letto da showModal). */
  function setAutofocus(dialog, target) {
    dialog.querySelectorAll('[autofocus]').forEach(el => el.removeAttribute('autofocus'));
    target.setAttribute('autofocus', '');
  }

  /**
   * Appena aperto, un foglio riparte dall'inizio; con `heading` (il titolo di un riquadro, o un interruttore) parte da quel
   * riquadro, o dalla riga dell'interruttore. Serve alle righe di «Impostazioni», che aprono un foglio su una sua parte
   * («Comando Rapido di Siri»), e a «Cambia» del buongiorno.
   */
  function showPart(dialog, heading) {
    const body = dialog.querySelector('.sheet__body');
    if (!body) return;
    const panel = heading ? heading.closest('.switch-row, .panel') || heading : null;
    body.scrollTop = panel ? Math.max(0, panel.offsetTop - body.offsetTop) : 0;
  }

  /**
   * Chiude tutti i fogli aperti, uno sopra l'altro (non il focus a tutto schermo). Serve quando l'esito è un avviso
   * in basso, che sta sotto i fogli: «Dispositivo scollegato» con «Annulla», oppure un'attività da mostrare.
   */
  function closeAllSheets() {
    document.querySelectorAll('dialog.sheet[open]:not(.sheet--focus)').forEach(dialog => closeSheet(dialog));
  }

  /* ---------- Foglio "Nuova attività" (e "Modifica attività") ---------- */

  let editingId = null; // attività che si sta modificando; null = nuova attività. Si imposta a ogni apertura.
  let focusAfterEdit = null; // card che riceve il focus quando il foglio si è chiuso dopo una modifica
  let repeatRule = null;    // «Si ripete»: la regola scelta nel foglio, oppure null («Mai»)
  let repeatFollows = true; // true se la regola prende il giorno dalla data: cambiando data, cambia anche lei
  let repeatSpan = null;    // «per 10 giorni», detto nella frase: i giorni dal primo all'ultimo, che si spostano insieme (P-021)
  let repeatKept = false;   // una volta completata: il campo non si vede e la regola resta quella salvata
  let alertsCount = 1;      // «Quante volte avvisarti» (P-002, passo 4): 1, 2 o 3
  let alertsLead = null;    // «Quanto prima avvisarti» (P-011, passo 11.3): minuti; null «Come sempre», T.NO_ALERT «Nessuno»
  let otherLead = null;     // un anticipo che non è tra le chip («la sera prima»): ne ha una sua, finché il foglio è aperto
  let dayFromTime = false;  // il giorno l'ha messo l'ora, scritta senza un giorno (onTimeInput): se cambia lei, cambia anche lui
  // «Lista» (P-013), «Avviso», «Si ripete» e «Passi» (P-012, passo 12.3): righe che dicono il loro valore e si aprono con
  // un tocco
  // «Scadenza» (P-021, passo 21.1; js/ui-deadline.js): l'ultimo giorno utile
  const deadlineField = DeadlineUI.createField({
    fold: els.deadlineFold, chips: els.dueChips, picker: els.duePicker, label: els.dueLabel, input: els.deadlineInput, hint: els.dueHint
  }, { onPick: onDeadline });
  const listFold = FoldsUI.createFold(els.listFold);
  const alertsFold = FoldsUI.createFold(els.alertsFold);
  const repeatFold = FoldsUI.createFold(els.repeatFold);
  // «Conta da quando la fai» e «Finisce» (P-021, passo 21.2; js/ui-repeat-end.js)
  const repeatEnd = RepeatEndUI.createField({
    since: els.repeatSince, sinceInput: els.repeatSinceOn, box: els.repeatEnd, chips: els.endChips, picker: els.endPicker,
    label: els.endLabel, input: els.endInput, stepper: els.endTimes, count: els.endCount
  }, { onChange: onRepeatEnd });
  const stepsFold = FoldsUI.createFold(els.stepsFold);
  // «Nota» (P-010, passo 10.1): il campo sotto il titolo, chiuso finché non serve, con i suoi link (js/ui-note.js)
  const noteField = NoteUI.createField({
    button: els.noteOpen, field: els.noteField, input: els.noteInput, optional: els.noteOptional,
    left: els.noteLeft, live: els.noteLeftLive, links: els.noteLinks, big: els.noteBig, tooBig: () => tooBigForAccount()
  });
  // «Passi» (P-009, passo 9.1): le righe del foglio, con Invio, Backspace e il limite di 10 (js/ui-steps.js)
  let stepsSplit = null; // «Dividi in passi» (passo 9.4), qui sotto: segue le righe e il titolo
  const stepsEditor = StepsUI.createEditor({
    list: els.stepRows, add: els.stepsAdd, note: els.stepsNote, template: els.stepTemplate,
    onChange: () => {
      if (stepsSplit) stepsSplit.sync();
      stepsFold.show(StepsUI.countText(stepsEditor.read()), stepsEditor.filled() > 0);
      noteField.check(); // togliendo un passo l'attività può tornare sotto i 4 KB
    }
  });

  /**
   * Titolo, durata ed energia scritti nel foglio, per «Dividi in passi»: una durata o un'energia che non vanno prendono
   * quelle di partenza (30 minuti, media), come il foglio vuoto.
   */
  function splitFields() {
    const { value, errors } = T.validateInput({ title: els.title.value, duration: els.duration.value, energy: els.form.elements.energy.value });
    return {
      title: value.title,
      duration: errors.duration ? T.DEFAULTS.duration : value.duration,
      energy: errors.energy ? T.DEFAULTS.energy : value.energy
    };
  }

  // Con l'assistente acceso (js/ui-assistant.js): i passi proposti diventano righe «Proposto», da salvare con il foglio
  stepsSplit = StepsUI.createSplit({
    button: els.stepsSplit,
    note: els.stepsSplitNote,
    editor: stepsEditor,
    canUse: () => Boolean(assistantCtl && assistantCtl.isActive()) && !els.stepsFold.hidden,
    fields: splitFields,
    request: fields => assistantCtl.splitSteps(fields),
    // La prima riga proposta in vista, se intanto il foglio è scorso via; non mentre si scrive in un altro campo, che
    // finirebbe fuori vista (sul telefono, con la tastiera aperta)
    reveal: row => {
      const active = document.activeElement;
      if (active && active.matches('input, textarea, select') && !els.stepsFold.contains(active)) return;
      row.scrollIntoView({ block: 'nearest' });
    }
  });

  // Aura si ricorda (P-014, passo 14.3; js/ui-recall.js): un titolo già usato riporta la durata, l'energia e la lista
  // dell'ultima volta, finché non si scelgono a mano o non le dice la frase; mentre si scrive, i titoli già usati
  const recall = RecallUI.create({
    line: els.recallLine, text: els.recallText, more: els.recallMore, moreText: els.recallMoreText,
    used: els.recallUsed, template: els.recallTemplate, live: els.recallLive, inputs: [els.phrase, els.title]
  }, {
    getState: () => state,
    title: () => els.title.value,
    fields: {
      duration: { read: () => els.duration.value, write: value => { els.duration.value = value; syncDuration(); setError('duration', null); } },
      energy: { read: () => els.form.elements.energy.value, write: pickEnergy },
      // Un id, o la riga «Lista» com'era prima (js/ui-lists.js)
      list: { read: () => listsCtl.picker.current(), write: value => (typeof value === 'string' ? listsCtl.picker.say(value) : listsCtl.picker.say(null, value)) }
    },
    room: () => ({ note: !noteField.text(), steps: stepsEditor.filled() === 0 }),
    useTitle,
    addExtras: ({ note, steps }) => {
      if (note) noteField.write(note);
      if (steps.length) stepsEditor.load(steps, { checks: false });
    },
    focusTitle: writing => (writing ? els.title : els.addHeading).focus({ preventScroll: true })
  });

  /**
   * Con l'accesso fatto: l'attività com'è scritta nel foglio passerebbe i 4 KB di un record del server, e resterebbe solo
   * su questo dispositivo (P-010, «Peso»). Senza accesso non c'è niente da dire.
   */
  function tooBigForAccount() {
    if (!accountCtl || !accountCtl.state().signedIn) return false;
    const { value } = T.validateInput(readFields());
    const task = editingId
      ? T.updateTask(state.tasks, editingId, value).tasks.find(t => t.id === editingId)
      : T.createTask(value, Date.now());
    return Boolean(task) && !S.fits(task);
  }

  /** Svuota il foglio. In modifica cambiano titolo e pulsante, e spariscono la frase libera e la riga di Siri. */
  function resetAddSheet(editing) {
    focusAfterEdit = null;
    els.form.reset();
    setErrors({});
    showSource('');
    els.editNote.hidden = true;
    els.editActions.hidden = !editing;
    els.phraseField.hidden = editing;
    els.addHeading.textContent = editing ? 'Modifica attività' : 'Nuova attività';
    els.submitText.textContent = editing ? 'Salva modifiche' : 'Aggiungi attività';
    els.submitIcon.setAttribute('href', editing ? '#i-check' : '#i-plus');
    els.dateInput.min = utils.todayISO();
    phraseBase = null;
    phraseAt = null;
    phraseNote = '';
    phraseTitle = '';
    showPhrase(null);
    els.phrase.placeholder = 'Es. ' + PH.example(phraseExample++, state.lists);
    repeatRule = null;
    repeatFollows = true;
    repeatKept = false;
    repeatEnd.reset();
    els.repeatFold.hidden = false;
    alertsCount = 1;
    alertsLead = null;
    otherLead = null;
    dayFromTime = false;
    noteField.load('');
    els.stepsFold.hidden = false;
    stepsEditor.load([], { checks: false });
    els.listFold.hidden = false;
    listsCtl.picker.load(null);
    deadlineField.write('');
    [deadlineField.fold, listFold, alertsFold, repeatFold, stepsFold].forEach(fold => fold.close()); // quello che è scelto lo dicono le righe, anche chiuse
    stepsSplit.reset(); // niente nota, e una risposta chiesta prima non tocca il foglio nuovo
    els.editAgain.hidden = true;
    els.editSend.hidden = true;
    els.editCopy.hidden = true;
    recall.reset(!editing);
    sharedList = '';
    exampleLook = '';
    manyCtl.reset();
  }

  /** La riga in cima al foglio, che dice da dove viene quello che c'è già scritto; '' la toglie, anche dalla descrizione del foglio. */
  function showSource(text, icon) {
    els.inboxNoteText.textContent = text;
    if (icon) els.inboxNoteIcon.setAttribute('href', icon);
    els.inboxNote.hidden = !text;
  }

  /**
   * Apre il foglio vuoto, oppure già compilato da una frase (dal link ?add= o dalla casella di Siri).
   * `note` è la riga sopra la frase, per esempio "Da Siri · 1 di 2". `preset` ({ date, time }) scrive già giorno e ora:
   * dall'Agenda, il giorno scelto nel calendario e l'inizio di uno spazio libero. `shared` è un testo condiviso da un'altra
   * app che non è una frase sola (Aura.phrase.share): i suoi campi e la sua nota. `saidAt` (ms) è quando la frase è stata
   * detta, se non è adesso: «domani» e «tra un'ora» si contano da lì (P-011, passo 11.1).
   * Da Focus e dall'Agenda, con una lista scelta (P-013, passo 13.2), la propone; non per quello che arriva da fuori.
   */
  function openAddSheet(phrase, note, preset, shared, saidAt) {
    resetAddSheet(false);
    editingId = null;
    if (!phrase && !shared && activeTab !== 'motivation') {
      listsCtl.picker.load(null, shownList());
      if (shownList()) recall.own('list'); // la lista che si sta guardando vale più di quella dell'ultima volta
    }
    if (saidAt) {
      phraseAt = saidAt;
      els.dateInput.min = utils.todayISO(saidAt); // «domani», detto l'altro ieri, è ieri
    }
    if (note) showSource(note, shared ? '#i-share' : '#i-mic');
    if (preset) {
      els.dateInput.value = preset.date || '';
      els.timeInput.value = preset.time || '';
    }
    syncDuration();
    syncEnergyHint();
    syncDate(); // l'ora resta solo con un giorno valido
    if (shared && shared.title) {
      writeFields(PH.over(readFields(), shared));
      if (shared.list) listsCtl.picker.say(shared.list);
      noteField.write(shared.note, shared.left);
      recall.back(saidBy(shared));
    }
    if (phrase) {
      els.phrase.value = phrase;
      applyPhrase();
    }
    recall.look(); // un titolo arrivato da fuori: il foglio si apre già compilato
    syncTickHint();
    // Sul computer si scrive subito; sul telefono prima si vede tutto il modulo (la tastiera ne coprirebbe metà).
    // Con una frase già capita si mostra il risultato, da controllare prima di "Aggiungi".
    setAutofocus(els.addSheet, finePointer.matches && !phrase && !shared ? els.title : els.addHeading);
    openSheet(els.addSheet);
    noteField.fit(); // l'altezza della nota si misura con il foglio aperto
    showPart(els.addSheet, null);
    draftCtl.opened({ propose: !phrase && !shared }); // vuoto: la riga dice quello che si stava scrivendo l'ultima volta
    warmUp();
  }

  let warm = false; // gli schemi delle frasi sono già pronti
  /**
   * Il browser prepara gli schemi di una frase la prima volta che li prova, e su un telefono lento si sente: lo fa appena il
   * foglio si è aperto, a pezzi, e non sotto la prima lettera (P-021, passo 21.3). Due volte: alla seconda li rende più veloci.
   */
  function warmUp() {
    if (warm) return;
    warm = true;
    const read = () => PH.parse('a', new Date(), { lists: state.lists });
    [read, () => vacationCtl.offer('a', Date.now()), read].forEach((step, i) => setTimeout(step, M.ms('move') + 80 * (i + 1)));
  }

  /**
   * Quello che arriva da «Condividi» di un'altra app (share_target nel manifest) o da un link «?add=»: il foglio già
   * compilato, da confermare (P-010, passo 10.4; docs/condividi.md). Non passa mai dall'assistente.
   */
  function openShared(params, note) {
    const shared = PH.share(params, new Date(), { lists: state.lists });
    openAddSheet(shared.phrase, note, null, note || shared.title ? shared : null);
    if (isList(params.text)) sharedList = params.text; // un elenco: «Più di una» parte da lì
  }

  /**
   * «Prova» nella guida (P-017, passo 17.1) o accanto a un'idea per l'anno nuovo (P-018, passo 18.2): il foglio con un esempio
   * già scritto, da guardare, cambiare o aggiungere. `source` è la riga che dice da dove viene.
   */
  function openExample(say, source = GuideUI.TEXTS.source, icon = '#i-guide') {
    openAddSheet(say);
    showSource(source, icon);
    exampleLook = JSON.stringify(lookOfSheet());
  }

  /** Apre il foglio per modificare un'attività, già compilato. Anche le completate: i loro punti non cambiano. */
  function openEditSheet(id, { part = null } = {}) {
    const task = state.tasks.find(t => t.id === id);
    if (!task || busy.has(id)) return; // card in animazione (completamento o eliminazione)
    resetAddSheet(true);
    editingId = id;
    repeatKept = task.done; // prima di writeFields(), che passa da syncDate()
    const fields = T.editableFields(task);
    // Un'attività in ritardo tiene il suo giorno: il calendario non deve escluderlo.
    if (fields.date && fields.date < els.dateInput.min) els.dateInput.min = fields.date;
    writeFields({
      title: fields.title,
      duration: String(fields.duration),
      energy: fields.energy,
      date: fields.date || '',
      time: fields.time || '',
      repeat: fields.repeat,
      deadline: fields.deadline,
      alerts: fields.alerts,
      lead: fields.lead
    });
    // Una volta completata tiene la sua regola, ma la regola vive in quella da fare: qui «Si ripete» non si vede.
    els.repeatFold.hidden = task.done;
    syncRepeat();
    // I passi (P-009) si scrivono e si spuntano nelle attività da fare. Una completata tiene quelli che ha, e la card li
    // mostra; qui la riga non c'è, come «Si ripete»: così una volta completata di una ripetizione non riceve passi nuovi
    // che poi passerebbero alla volta da fare con Aura.steps.recover() (P-009 v3).
    els.stepsFold.hidden = task.done;
    stepsEditor.load(task.done ? [] : ST.of(task), { checks: true });
    // La lista (P-013), per la stessa ragione: una completata tiene la sua, e la card la mostra
    els.listFold.hidden = task.done;
    listsCtl.picker.load(task);
    // La nota (P-010): in una completata si legge e basta, per la stessa ragione dei passi
    noteField.load(NT.of(task), { locked: task.done });
    if (task.done) {
      const points = task.pointsAwarded || 0;
      els.editNoteText.textContent = 'Completata · ' + (points === 1 ? 'il suo punto non cambia' : 'i suoi ' + utils.formatNumber(points) + ' punti non cambiano');
      els.editNote.hidden = false;
    }
    els.editFocus.hidden = task.done; // «Inizia focus» solo per le attività da fare, «Fai di nuovo» solo per le altre
    els.editAgain.hidden = !task.done;
    els.editSend.hidden = task.done;
    els.editCopy.hidden = task.done;
    syncFolds();
    // «Modifica passi» nel foglio «Passi» (P-009, passo 9.2): il foglio si apre su «Passi», già aperta, con il fuoco sulla riga
    const onSteps = part === 'steps' && !task.done;
    if (onSteps) stepsFold.open();
    setAutofocus(els.addSheet, onSteps ? stepsFold.button : finePointer.matches ? els.title : els.addHeading);
    syncTickHint();
    openSheet(els.addSheet);
    noteField.fit(); // l'altezza della nota si misura con il foglio aperto
    showPart(els.addSheet, onSteps ? els.stepsFold : null);
    sheetBefore = lookOfSheet();
    draftCtl.opened({ task });
  }

  /* ---------- Quello che si stava scrivendo (P-015, passo 15.1; js/draft.js, js/ui-draft.js) ---------- */

  let sheetBefore = null; // «Modifica attività» com'era all'apertura: si riprende solo quello che è cambiato
  let exampleLook = ''; // un esempio della guida, o una copia, com'era all'inizio (lookOfSheet): chiuso così, non c'è niente da riprendere

  /** Il foglio com'è scritto adesso. */
  function lookOfSheet() {
    return {
      fields: readFields(),
      note: { text: noteField.text(), left: noteField.left() },
      steps: stepsEditor.read(),
      list: listsCtl.picker.current()
    };
  }

  /** Quello che c'è nel foglio, da riprendere se si chiude senza salvare (Aura.draft.clean); null se niente da tenere. */
  function readDraft(at) {
    const look = lookOfSheet();
    if (editingId) {
      const task = state.tasks.find(t => t.id === editingId);
      return task ? DR.clean({ id: task.id, done: task.done, at, fromTime: dayFromTime, ...DR.changes(sheetBefore, look) }) : null;
    }
    if (exampleLook && exampleLook === JSON.stringify(look)) return null;
    // Se la frase vale ancora si tengono i campi di prima di lei, e riprendendola si rilegge; quello che Aura si ricorda
    // dell'ultima volta non si tiene: torna con il titolo
    const { fields, note, list } = phraseBase || {
      ...look,
      fields: { ...look.fields, duration: recall.without('duration'), energy: recall.without('energy') },
      list: recall.without('list')
    };
    return DR.clean({
      at, fields, note, list,
      name: els.title.value,
      steps: look.steps,
      picked: recall.picked(),
      fromTime: dayFromTime,
      phrase: els.phraseField.hidden ? null : { text: els.phrase.value, at: phraseAt, live: Boolean(phraseBase), title: phraseTitle, note: phraseNote },
      source: els.inboxNote.hidden ? null : { text: els.inboxNoteText.textContent, icon: els.inboxNoteIcon.getAttribute('href') },
      item: inboxShowing === ASSISTANT_BUSY ? null : inboxShowing,
      seed: sharedList
    });
  }

  /**
   * Riscrive una bozza nel foglio, già aperto: una nuova attività com'era, o in «Modifica attività» quello che era cambiato.
   * `blank`: nel foglio non c'era ancora scritto niente. Il giorno e l'ora con cui si è aperto (uno spazio libero dell'Agenda)
   * restano, se la bozza non ha un giorno suo.
   */
  function writeDraft(draft, { blank = false } = {}) {
    const { date, time } = readFields();
    if (!draft.id) resetAddSheet(false);
    const fields = { ...readFields(), ...draft.fields };
    if (blank && !draft.id && !fields.date) Object.assign(fields, { date, time });
    if (fields.date && fields.date < els.dateInput.min) els.dateInput.min = fields.date; // scritta ieri, per ieri: si vede com'è
    writeFields(fields);
    if (draft.fromTime && els.dateInput.value >= utils.todayISO()) {
      dayFromTime = true;
      syncTime();
    }
    if (draft.note) noteField.write(draft.note.text, draft.note.left);
    if (draft.steps) stepsEditor.load(draft.steps, { checks: Boolean(draft.id) });
    if (draft.list) listsCtl.picker.say(null, DR.listNow(draft.list, state.lists));
    if (!draft.id) writeDraftPhrase(draft);
    syncFolds();
    noteField.fit();
    showPart(els.addSheet, null);
  }

  /** La frase di una bozza, e quello che le sta intorno: da dove veniva, che cosa si era scelto a mano, i valori dell'ultima volta. */
  function writeDraftPhrase({ at, phrase, picked, source, seed }) {
    sharedList = seed;
    if (source) showSource(DR.sourceText(source), source.icon);
    els.phraseField.hidden = !phrase;
    if (!phrase) { // «Fai di nuovo»
      recall.reset(false);
      return;
    }
    Object.keys(picked.own).filter(field => picked.own[field]).forEach(recall.own);
    els.phrase.value = phrase.text;
    phraseAt = phrase.at || at; // «domani», scritto ieri sera, è oggi
    if (phrase.live) {
      applyPhrase();
    } else {
      phraseTitle = phrase.title;
      phraseNote = phrase.note;
      showPhrase(PH.parse(phrase.text, new Date(phraseAt), phraseOptions()));
      recall.back(picked.said);
    }
    phraseAt = phrase.at; // cambiandola si conta da adesso, tranne una detta a Siri
    recall.look();
  }

  /** Il fuoco dopo aver ripreso: sul computer si continua a scrivere, sul telefono si vede tutto il foglio (openAddSheet). */
  function focusDraft({ phrase }) {
    const field = phrase && phrase.live ? els.phrase : els.title;
    (finePointer.matches ? field : els.addHeading).focus({ preventScroll: true });
    if (finePointer.matches) field.setSelectionRange(field.value.length, field.value.length);
  }

  /**
   * Riapre il foglio con una bozza (`sheet`) e, con `many`, «Più attività» sopra. `back`: riaprendo Aura, che si era chiusa
   * mentre si scriveva; il foglio dice perché è lì. false se non si può più: l'attività non c'è, o intanto è stata completata.
   */
  function reopenDraft({ sheet, many, back = false }) {
    const id = sheet && sheet.id;
    if (id && !DR.latest([sheet], state.tasks.find(t => t.id === id) || {})) return false;
    const queued = back && sheet && remote.inbox.some(item => item.id === sheet.item); // la frase di Siri è ancora nella casella
    if (queued) inboxShowing = sheet.item;
    if (id) openEditSheet(id);
    else openAddSheet();
    if (!els.addSheet.open) return false;
    if (sheet) writeDraft(sheet);
    draftCtl.opened({ propose: false });
    if (queued && sheet.source) showSource(sheet.source.text, sheet.source.icon);
    else if (sheet && back && els.inboxNote.hidden) showSource(DR.TEXTS.back[id ? 'edit' : 'task'], '#i-restore');
    if (sheet) focusDraft(sheet);
    if (many) manyCtl.open();
    return true;
  }

  /**
   * Il foglio si chiude avendo salvato, o perché l'attività non c'è più: non c'è niente da riprendere. `titles`: quelle
   * aggiunte. Aperto dalla guida, si chiude anche lei: così si vede l'attività nuova, con il suo avviso.
   */
  function closeSaved(titles = []) {
    draftCtl.done(editingId ? { id: editingId, saved: DR.changes(sheetBefore, lookOfSheet()) } : { titles });
    if (guideCtl && guideCtl.host()) closeAllSheets();
    else closeSheet(els.addSheet);
  }

  /* ---------- «Invia» (P-015, passo 15.3; js/send.js, js/ui-send.js) ---------- */

  /** Nel foglio di modifica: l'attività com'è scritta adesso, senza salvarla. */
  function onSendFromEdit() {
    const task = state.tasks.find(t => t.id === editingId);
    if (!task) return;
    const { value, errors } = T.validateInput(readFields());
    if (showErrors(errors)) return;
    const written = { ...task, ...value };
    sendCtl.open({
      key: 'task:' + task.id, heading: 'Invia l\'attività', single: true,
      make: options => SD.ofTask(written, utils.todayISO(), options)
    });
  }

  /** In fondo a Focus, la lista scelta: tutta, anche quello che lì non si vede perché è più avanti. */
  function sendList() {
    const list = shownList();
    if (!list) return;
    sendCtl.open({
      key: 'list:' + list.id, heading: 'Invia la lista',
      make: options => SD.ofList(list, state.tasks, utils.todayISO(), { ...options, items: state.items })
    });
  }

  /** In fondo al giorno scelto nell'Agenda; con una lista scelta, solo le sue attività. */
  function sendDay(day) {
    const list = shownList();
    sendCtl.open({
      key: 'day:' + day + (list ? ':' + list.id : ''), heading: 'Invia la giornata',
      make: options => SD.ofDay(day, state.tasks, utils.todayISO(), { list, ...options })
    });
  }

  /**
   * «Inizia focus» nel foglio di modifica: salva le modifiche fatte (se sono valide) e apre il focus a tutto schermo
   * su questa attività, con la durata appena scritta.
   */
  function onFocusFromEdit() {
    const id = editingId;
    if (!id) return;
    const { value, errors } = T.validateInput(readFields());
    if (showErrors(errors)) return;
    const result = T.updateTask(state.tasks, id, value);
    if (result.changed && CK.willTick(result.tasks.find(t => t.id === id), listsHere())) {
      saveEdit(id, value); // diventa una cosa da spuntare: niente focus, e l'avviso lo dice
      return;
    }
    if (result.changed) {
      editedId = id;
      if (!commitFromSheet(result.tasks, result.tasks.find(t => t.id === id))) return;
    }
    closeSaved();
    focusCtl.startFocus(id); // dentro il tocco: sblocca anche il suono di fine
  }

  /**
   * «Salta questa volta» nel foglio di modifica (P-005, passo 5.1): salva le modifiche fatte (se sono valide), poi la
   * ripetizione passa al giorno di Aura.repeat.afterSkip(), senza punti. «Annulla» la rimette nel suo giorno. Se era l'ultima
   * volta (P-021, passo 21.2) l'attività esce, come con «Elimina».
   */
  function onSkipFromEdit() {
    const id = editingId;
    if (!id) return;
    const { value, errors } = T.validateInput(readFields());
    if (showErrors(errors)) return;
    const today = utils.todayISO();
    const edited = T.updateTask(state.tasks, id, value);
    const skipped = T.skipOccurrence(edited.tasks, id, today);
    if (!skipped.previous) {
      closeSaved();
      return;
    }
    editedId = id;
    const saved = commitFromSheet(skipped.tasks, skipped.previous);
    focusAfterEdit = saved ? id : null;
    closeSaved();
    if (!saved) return;
    const { previous } = skipped;
    if (!skipped.date) {
      const gone = { task: previous, index: skipped.index };
      binCtl.add([gone]);
      showToast('Saltata: era l\'ultima volta', {
        action: 'Annulla',
        onAction: () => commit(T.restoreTask(state.tasks, gone.task, gone.index))
      });
      return;
    }
    const moved = asNow(previous); // con una vacanza che la ferma, dopo il ritorno
    const where = nowIn(previous, moved, today);
    // «Annulla» rimette anche i passi di prima (P-009), se sono ancora tutti da fare come li ha lasciati il salto.
    const stepsBefore = ST.of(previous);
    const resetSteps = ST.reset(stepsBefore);
    showToast('Spostata a ' + RP.dayLabel(moved.date, today) + (V.isHeld(moved) ? ', dopo la vacanza' : '') + where, {
      action: 'Annulla',
      onAction: () => {
        const task = state.tasks.find(t => t.id === id);
        if (!task || task.done || task.date !== moved.date) return;
        const back = ST.same(ST.of(task), resetSteps) ? ST.withSteps(task, stepsBefore) : task;
        commit(V.withPauseOf(state.tasks.map(t => (t.id === id ? { ...back, date: previous.date } : t)), previous));
      }
    });
    revealTask(id);
  }

  /**
   * «Elimina» nel foglio di modifica (P-012, passo 12.3): come il cestino della card, con «Annulla». La card esce quando il
   * foglio se n'è andato, e il fuoco passa a quella accanto.
   */
  function onDeleteFromEdit() {
    const id = editingId;
    if (!id) return;
    const next = neighborOf(id);
    if (onDelete(id, { delay: M.ms('exit') })) focusAfterEdit = next || id; // sola: onSheetClosed() non la trova, e va all'inizio
    else if (!state.tasks.some(task => task.id === id)) showToast('Questa attività non c\'è più'); // eliminata in un'altra scheda
    closeSaved();
  }

  /**
   * «Fai di nuovo» nel foglio di un'attività completata (P-014, passo 14.3): lo stesso foglio diventa «Nuova attività», con
   * il titolo, la durata e l'energia che ci sono scritti adesso, la lista, la nota e i passi, tutti da fare. Si sceglie il
   * giorno e si aggiunge; quella completata resta nella storia com'è, con i suoi punti.
   */
  function onAgainFromEdit() {
    const task = state.tasks.find(t => t.id === editingId);
    if (!task) {
      closeSaved();
      showToast('Questa attività non c\'è più'); // eliminata in un'altra scheda
      return;
    }
    const { title, duration, energy } = readFields();
    const fields = RC.again(task, state.lists);
    startNew({
      fields: { ...fields, title, duration, energy, date: '', time: '', repeat: null },
      list: { chosen: fields.list, fresh: null },
      note: { text: fields.note, left: '' },
      steps: fields.steps
    }, RC.againText(task, utils.todayISO()), '#i-again');
  }

  /**
   * «Duplica», in fondo al foglio di un'attività da fare (P-021, passo 21.3): lo stesso foglio diventa «Nuova attività», con
   * quello che c'è scritto adesso. Si cambia quello che serve e si aggiunge; l'originale resta com'era salvata. Richiudendolo
   * senza aver cambiato niente, né prima né dopo, non c'è niente da riprendere.
   */
  function onCopyFromEdit() {
    const written = readDraft(Date.now());
    const look = lookOfSheet();
    const fields = RC.copy(look.fields, utils.todayISO());
    startNew({ ...look, fields, steps: fields.steps }, RC.COPY, '#i-copy');
    if (!written) exampleLook = JSON.stringify(lookOfSheet());
  }

  /** Il foglio di un'attività diventa «Nuova attività», già scritta. `source` e `icon`: la riga in cima, che dice da dove viene. */
  function startNew({ fields, list, note, steps }, source, icon) {
    resetAddSheet(false);
    recall.reset(false); // c'è già tutto
    editingId = null;
    els.phraseField.hidden = true;
    writeFields(fields);
    listsCtl.picker.say(null, { ...list, touched: Boolean(list.chosen) }); // una nuova non ha una lista di prima: se ce n'è una, è scelta
    noteField.write(note.text, note.left);
    stepsEditor.load(steps, { checks: false });
    showSource(source, icon);
    syncFolds();
    noteField.fit();
    showPart(els.addSheet, null);
    M.slideIn(els.form.querySelector('.sheet__body'), 24);
    els.addHeading.focus({ preventScroll: true }); // il lettore dello schermo dice che adesso è «Nuova attività»
    draftCtl.opened({ propose: false });
  }

  /* ---------- «Più attività» (P-014, passo 14.4) ---------- */

  let sharedList = ''; // un elenco arrivato da «Condividi»

  const isList = text => MN.isList(text, { now: new Date(), lists: state.lists, tasks: state.tasks });

  /** Le liste, con in più quella pronta («Casa») scelta nel foglio e che ancora non c'è: nasce con la prima attività. */
  function listsHere() {
    const { fresh } = listsCtl.picker.current();
    return fresh ? listsCtl.picker.withNew(state.lists, fresh.id) : state.lists;
  }

  /**
   * «Più di una»: il foglio «Più attività», sopra questo (js/ui-many.js). Parte da quello che c'è già scritto, e dal giorno e
   * dalla lista scelti qui; non da quelli che dicono la frase o l'ultima volta, che valgono per la loro riga.
   */
  function openMany(options = {}) {
    const base = phraseBase ? phraseBase.fields.date : els.dateInput.value;
    const { chosen } = phraseBase ? phraseBase.list : recall.without('list');
    manyCtl.open({ day: dayFromTime ? '' : base, list: chosen, seed: sharedList || els.phrase.value || els.title.value, ...options });
  }

  /**
   * Un elenco incollato nella frase o nel titolo di una nuova attività apre «Più attività», già scritto. Chi lo chiude senza
   * toccarlo trova nel campo quello che ci avrebbe messo il browser: lo stesso testo, in una riga.
   */
  function onPasteList(event) {
    const pasted = event.clipboardData ? event.clipboardData.getData('text/plain') : '';
    if (els.phraseField.hidden || !isList(pasted)) return;
    event.preventDefault();
    const input = event.currentTarget;
    const { selectionStart: from, selectionEnd: to } = input;
    openMany({
      seed: '',
      pasted,
      onBack: () => {
        const room = input.maxLength - input.value.length + (to - from);
        input.setRangeText(MN.inline(pasted).slice(0, Math.max(0, room)), from, to, 'end');
        input.dispatchEvent(new Event('input', { bubbles: true }));
      }
    });
  }

  /**
   * Aggiunge le attività di «Più attività», tutte insieme, e chiude «Nuova attività». L'avviso dice quante sono e dove sono
   * finite quelle che da qui non si vedono; «Annulla» le toglie tutte, e il testo torna sotto «Riprendi l'elenco».
   */
  function addMany(added, text) {
    const isFirst = state.tasks.length === 0;
    const listsBefore = state.lists;
    const { fresh } = listsCtl.picker.current();
    const lists = fresh && added.some(task => LS.idOf(task) === fresh.id) ? listsHere() : listsBefore;
    // Quelle che in una lista da spuntare sono solo una cosa entrano lì, senza doppioni (P-016, passo 16.1). Nella spesa e in
    // una valigia «latte, pane e uova» su una riga sono tre (passo 16.3); in un'altra lista una riga resta una cosa sola
    const things = added.filter(task => CK.willTick(task, lists));
    const itemsBefore = state.items;
    const placed = CK.addTasks(state, things.flatMap(task => (CK.looksTick(LS.ofTask(lists, task).name) ? thingsOf(task, lists) : [task])), Date.now());
    const born = added.filter(task => !things.includes(task));
    born.forEach(task => highlighted.add(task.id));
    const saved = commitState({ tasks: state.tasks.concat(born), items: placed.items, lists }, { delay: M.ms('exit') });
    closeSaved(added.map(task => task.title));
    if (!saved) return;
    if (isFirst) storage.requestPersistence();
    const today = utils.todayISO();
    const away = task => (things.includes(task) || isVisibleIn(task, activeTab, today) ? LS.placeText(state.lists, task) : 'in ' + TABS[T.tabOf(task, today)].name);
    const shown = added.filter(task => (things.includes(task) ? isTicking(LS.idOf(task)) : isShownIn(task, activeTab, today)));
    const oneList = !born.length && new Set(things.map(LS.idOf)).size === 1;
    const message = oneList
      ? CK.placedText(placed.items, placed, LS.ofTask(state.lists, things[0]).name)
      : MN.addedText(added.length, added.filter(task => !shown.includes(task)).map(away));
    showToast(message, {
      action: 'Annulla',
      duration: 7000,
      onAction: () => {
        const ids = new Set(born.map(task => task.id));
        const tasks = state.tasks.filter(task => !ids.has(task.id) || task.done); // una già completata resta, con i suoi punti
        const items = CK.undo(state.items, itemsBefore, placed.items);
        manyCtl.keep(text);
        commitState({ tasks, items, lists: LS.dropUnused(state.lists, lists === listsBefore ? null : fresh, tasks.concat(items)) });
      }
    });
    if (shown.length && born.includes(shown[0])) revealTask(shown[0].id);
    else if (shown.length) checklistCtl.reveal(placed.added.concat(placed.back, placed.same)[0]);
  }

  /* ---------- Cose da spuntare (P-016, passo 16.1; js/checklist.js) ---------- */

  /** In Focus si vede questa lista, da spuntare. */
  const isTicking = id => activeTab === 'focus' && id === prefs.onlyList && LS.isTick(shownList());

  /**
   * Un'attività che in una lista da spuntare è solo un nome, con il nome che ha lì: «comprare il latte» → «Latte» (passo 16.3,
   * Aura.spoken.names). «latte, pane e uova» sono tre; con una nota è una sola, perché la nota è di quella.
   */
  function thingsOf(task, lists) {
    const names = SP.names(task.title, LS.ofTask(lists, task));
    return (names.length === 1 || (names.length && !NT.of(task)) ? names : [task.title]).map(title => ({ ...task, title }));
  }

  /**
   * Da «Nuova attività», con una lista da spuntare e niente che ne faccia un'attività: entra tra le sue cose, come scritta
   * nel campo della lista.
   */
  function addThing(task) {
    const list = LS.ofTask(listsHere(), task);
    const isFirst = !state.tasks.length && !state.items.length;
    const placed = CK.addTasks(state, thingsOf(task, listsHere()), Date.now());
    const saved = commitState({ items: placed.items, lists: listsHere() }, { delay: M.ms('exit') });
    closeSaved([task.title]);
    if (!saved) return;
    if (isFirst) storage.requestPersistence();
    const [id] = placed.added.concat(placed.back, placed.same);
    const here = isTicking(list.id);
    showToast(CK.placedText(placed.items, placed, list.name), here || !id ? {} : { action: 'Mostra', onAction: () => showTask(id) });
    if (here && id) checklistCtl.reveal(id);
  }

  /**
   * In fondo al foglio, con una lista da spuntare scelta: senza un giorno è una cosa da spuntare, o più di una, con i loro
   * nomi. Si guarda a ogni modifica del foglio. Un'attività già completata resta com'è.
   */
  function syncTickHint() {
    const list = LS.find(listsHere(), listsCtl.picker.current().chosen);
    const saved = editingId ? state.tasks.find(task => task.id === editingId) : null;
    const thing = LS.isTick(list) && !(saved && saved.done) && !els.dateInput.value && !repeatRule && !deadlineField.day() && !stepsEditor.filled();
    const { text, names } = thing ? SP.hintText(els.title.value, list, { editing: Boolean(editingId), note: Boolean(noteField.text().trim()) }) : { text: '', names: '' };
    if (els.tickHint.textContent !== text) els.tickHint.textContent = text; // si sente quando cambia; i nomi, che cambiano a ogni lettera, no
    els.tickNames.textContent = names;
  }

  /** Sul telefono, in Focus con una lista da spuntare, si scrive nel suo campo e non in un foglio. */
  const addsHere = () => isTicking(prefs.onlyList) && !computerCtl.isWide();

  /** «Nuova attività», che in quel caso è «Aggiungi». */
  function syncAddButton() {
    const here = Boolean(computerCtl) && addsHere();
    els.addLabel.textContent = here ? 'Aggiungi' : 'Nuova attività';
    if (here) els.addButton.setAttribute('aria-label', 'Aggiungi a ' + shownList().name);
    else els.addButton.removeAttribute('aria-label');
    if (here) els.addButton.removeAttribute('aria-haspopup');
    else els.addButton.setAttribute('aria-haspopup', 'dialog');
  }

  /* ---------- Frase libera ---------- */

  /** Che cosa si può dire nella frase; la lista solo se ce n'è una, perché vale solo una lista che c'è già (passo 13.3). */
  const phraseHint = () => 'Giorno, ora, durata' + (state.lists.length ? ', energia e lista' : ' ed energia') + ': i campi sotto si compilano da soli.';
  let phraseBase = null; // valori dei campi prima della frase: la frase li sovrascrive solo dove dice qualcosa
  let phraseAt = null;   // quando è stata detta la frase (ms), per una frase di Siri o di Claude; null se si scrive adesso
  let phraseNote = '';   // quello che la frase ha messo in fondo alla nota: cambiando la frase, cambia anche lui
  let phraseTitle = '';  // il titolo che dice la frase
  let phraseExample = Math.floor(Date.now() / 86400000); // l'esempio nel campo vuoto: un altro ogni giorno, e a ogni apertura

  function readFields() {
    return {
      title: els.title.value,
      duration: els.duration.value,
      energy: els.form.elements.energy.value,
      date: els.dateInput.value,
      time: els.timeInput.value,
      // Una volta completata tiene la regola salvata; senza giorno, però, non si ripete (una regola vuole un giorno).
      repeat: repeatKept && !utils.isISODate(els.dateInput.value) ? null : repeatRule,
      deadline: deadlineField.day(), // con una ripetizione non vale: validateInput la toglie
      alerts: alertsCount, // senza un'ora non vale: validateInput lo toglie
      lead: alertsLead, // e così l'anticipo
      // Le righe vuote non si salvano (Aura.steps.fromSheet); senza «Passi» (un'attività completata) i passi restano
      steps: els.stepsFold.hidden ? undefined : stepsEditor.read(),
      note: noteField.read(), // la ripulisce Aura.note.clean; undefined se non è cambiata, o per una completata: resta com'è
      list: listsCtl.picker.read() // l'id, null per «Nessuna», undefined se non è cambiata (js/ui-lists.js)
    };
  }

  function checkEnergy(energy) {
    const radio = els.form.querySelector('input[name="energy"][value="' + energy + '"]');
    if (radio) radio.checked = true;
  }

  function pickEnergy(energy) {
    checkEnergy(energy);
    syncEnergyHint();
    stepsSplit.sync(); // come la durata
  }

  function writeFields(values) {
    els.title.value = values.title;
    els.duration.value = values.duration;
    checkEnergy(values.energy);
    els.dateInput.value = values.date;
    els.timeInput.value = values.time;
    dayFromTime = false;
    alertsCount = T.ALERTS.includes(values.alerts) ? values.alerts : 1;
    alertsLead = Number.isInteger(values.lead) ? values.lead : null;
    otherLead = alertsLead === null || els.leadChips.querySelector('[data-lead="' + alertsLead + '"]:not(#lead-other)') ? null : alertsLead;
    repeatRule = values.repeat || null;
    repeatFollows = followsDate(repeatRule, values.date);
    repeatSpan = null;
    deadlineField.write(values.deadline);
    syncDuration();
    syncEnergyHint();
    syncDate(); // l'ora resta solo con un giorno; senza giorno «Si ripete» torna «Mai»
    stepsSplit.sync(); // un titolo dalla frase o dall'attività da modificare: «Dividi in passi» può comparire
  }

  /** La nota del foglio senza quello che ci ha messo la frase, se è ancora lì in fondo: la frase lo riscrive. */
  function noteBase() {
    const text = noteField.text();
    if (!phraseNote || !text.endsWith(phraseNote)) return { text, left: noteField.left() };
    return { text: text.slice(0, -phraseNote.length).trimEnd(), left: '' };
  }

  /** I campi, tra quelli che Aura si ricorda, che una frase ha detto: valgono più dell'ultima volta. */
  const saidBy = said => ({ duration: Boolean(said.duration), energy: Boolean(said.energy), list: Boolean(said.list) });

  const phraseOptions = () => ({ note: phraseBase ? phraseBase.note.text : '', today: utils.todayISO(), chosen: phraseBase ? phraseBase.fields.date : null, lists: state.lists });

  function applyPhrase() {
    recall.lift(); // la frase si scrive sui campi come sono senza il ricordo, che torna subito dopo
    if (!phraseBase) phraseBase = { fields: readFields(), note: noteBase(), list: listsCtl.picker.current() };
    const { fields, note, list } = phraseBase;
    const said = PH.parse(els.phrase.value, new Date(phraseAt || Date.now()), phraseOptions());
    writeFields(PH.over(fields, said));
    repeatSpan = said.lasting ? utils.daysBetween(said.date, said.repeat.until) : null;
    listsCtl.picker.say(said.list, list);
    noteField.write(said.note, said.left || note.left);
    phraseNote = said.added;
    phraseTitle = said.title;
    setErrors({});
    showPhrase(said);
    recall.back(saidBy(said));
    recall.typed();
  }

  /**
   * Un titolo già usato, toccato mentre si scrive (P-014, passo 14.3). Scrivendo la frase si completa lì: «spes domani» →
   * «Spesa al mercato domani». Se in una frase non resterebbe uguale, o se si scrive nel campo del titolo, va in quello; una
   * frase che diceva un altro titolo allora si svuota, perché il resto è già nei campi e riscrivendola tornerebbe il suo.
   */
  function useTitle(title) {
    const phrase = phraseBase && phraseTitle ? PH.complete(els.phrase.value, title, new Date(phraseAt || Date.now()), phraseOptions()) : null;
    if (phrase !== null) {
      els.phrase.value = phrase;
      applyPhrase();
      return;
    }
    if (phraseTitle) {
      els.phrase.value = '';
      showPhrase(null);
      phraseTitle = '';
    }
    phraseBase = null;
    els.title.value = title;
    setError('title', null);
    stepsSplit.sync();
  }

  /** La riga sotto la frase: che cosa si può dire o, scrivendo, che cosa ha capito Aura (Aura.phrase.summary). */
  function phraseSummary(said) {
    if (!els.phrase.value.trim()) return phraseHint();
    const untimed = utils.isTime(els.timeInput.value) ? '' : 'per l\'avviso scegli l\'ora';
    return PH.summary(said, { today: utils.todayISO(), lists: state.lists, untimed });
  }

  /**
   * La riga sotto la frase (`said` null: vuota) e, con «ferie dal 10 al 24 agosto», il pulsante che apre il foglio «In vacanza»
   * (P-018, passo 18.4). È solo un'offerta: i campi si compilano come sempre, e «Aggiungi» aggiunge l'attività.
   */
  function showPhrase(said) {
    const offer = said && vacationCtl ? vacationCtl.offer(els.phrase.value, phraseAt || Date.now()) : null;
    const summary = said ? phraseSummary(said) : phraseHint();
    els.phraseSummary.textContent = utils.glueDots(offer ? summary.replace(/\.?$/, '. ') + offer.ask : summary);
    if (offer) els.phraseVacation.textContent = offer.action;
    els.phraseVacation.hidden = !offer;
  }

  function phraseToVacation() {
    const text = els.phrase.value;
    const at = phraseAt;
    closeSaved(); // la frase va nell'altro foglio: non resta una bozza
    vacationCtl.hear(text, at || Date.now(), { text, add: () => openAddSheet(text, '', null, null, at) });
  }

  function syncDuration() {
    const value = Number(els.duration.value);
    els.durationChips.querySelectorAll('[data-minutes]').forEach(chip => {
      chip.setAttribute('aria-pressed', String(Number(chip.dataset.minutes) === value));
    });
    syncAlerts(); // con «All'ora» e con l'avviso alla fine gli orari degli avvisi dipendono dalla durata
    stepsSplit.sync(); // «Dividi in passi» manda la durata: cambiata mentre Aura pensa, la risposta non conta
  }

  /** Pulsanti − e +: passi da 5 minuti, agganciati ai multipli di 5. */
  function stepDuration(direction) {
    const current = Math.round(Number(els.duration.value)) || T.DEFAULTS.duration;
    const next = direction > 0 ? Math.floor(current / 5) * 5 + 5 : Math.ceil(current / 5) * 5 - 5;
    els.duration.value = Math.min(T.LIMITS.durationMax, Math.max(T.LIMITS.durationMin, next));
    onDurationPicked();
  }

  /** Una durata scelta a mano. */
  function onDurationPicked() {
    recall.own('duration');
    syncDuration();
    setError('duration', null);
  }

  function syncEnergyHint() {
    const level = T.ENERGY[els.form.elements.energy.value];
    els.energyHint.textContent = level ? level.hint : '';
  }

  function syncDate() {
    const value = els.dateInput.value;
    const today = utils.todayISO();
    const preset = !value ? 'none' : value === today ? 'today' : value === utils.addDays(today, 1) ? 'tomorrow' : null;
    els.dateChips.querySelectorAll('[data-date]').forEach(chip => {
      chip.setAttribute('aria-pressed', String(chip.dataset.date === preset));
    });
    const valid = utils.isISODate(value);
    els.datePicker.classList.toggle('is-custom', valid && preset === null);
    els.dateLabel.textContent = valid ? utils.formatShortDate(value, today) : 'Altro giorno';
    // L'ora ha senso solo con un giorno: togliendo lui se ne va anche lei. Già vuota non si tocca: può essere a metà
    // scrittura («18:--»), e svuotarla cancellerebbe anche la metà scritta.
    if (!valid && els.timeInput.value) els.timeInput.value = '';
    syncTime();
    // Anche la ripetizione: senza giorno torna «Mai»; cambiando giorno, una regola che lo segue si sposta con lui. Non
    // per una volta completata (repeatKept): la sua regola, che il foglio non mostra, resta quella salvata, così se torna
    // da fare riparte con la regola giusta (vedi readFields()).
    if (repeatKept) {
      // niente da cambiare
    } else if (!valid) {
      repeatRule = null;
    } else if (repeatRule) {
      if (repeatFollows) repeatRule = RP.moved(repeatRule, value);
      // «Per 10 giorni»: spostando il primo si sposta anche l'ultimo (P-021, passo 21.2)
      if (repeatSpan !== null) repeatRule = RP.withEnd(repeatRule, { until: utils.addDays(value, repeatSpan) });
    }
    syncRepeat();
  }

  /* ---------- «Si ripete» (P-005, passo 5.1) ---------- */

  /** true se la regola è quella che la data darebbe da sola (un solo giorno della settimana, o il giorno del mese o dell'anno). */
  const followsDate = (rule, date) => !rule || !utils.isISODate(date) || RP.samePace(rule, RP.moved(rule, date));

  function syncRepeat() {
    const kind = RP.kindOf(repeatRule);
    els.repeatChips.querySelectorAll('[data-repeat]').forEach(chip => {
      chip.setAttribute('aria-pressed', String(chip.dataset.repeat === kind));
    });
    syncPace();
    // Anche con «Lun–ven»: togliendo o aggiungendo un giorno la fila resta sotto il dito, e si accende «Ogni settimana»
    const weekly = Boolean(repeatRule) && repeatRule.every === 'week' && !repeatRule.from; // contando da quando la fai, il giorno viene da lì
    els.repeatDays.hidden = !weekly;
    els.repeatDays.querySelectorAll('[data-day]').forEach(button => {
      button.setAttribute('aria-pressed', String(weekly && repeatRule.days.includes(Number(button.dataset.day))));
    });
    const date = els.dateInput.value;
    const today = utils.todayISO();
    const task = editingId ? state.tasks.find(t => t.id === editingId) : null;
    const coming = day => (task ? V.afterRest(task, day, repeatRule) : day); // se una vacanza la ferma, dopo il ritorno
    repeatEnd.draw(repeatRule, date);
    const hint = repeatRule && utils.isISODate(date) ? RP.hintText(repeatRule, date, today, coming) : '';
    // Solo se cambia: la riga è una regione «live», e riscriverla uguale (a ogni lettera della frase) la ripeterebbe
    if (els.repeatHint.textContent !== hint) els.repeatHint.textContent = hint;
    repeatFold.show(repeatRule ? RP.label(repeatRule, today) : 'Mai', Boolean(repeatRule));
    els.skipFold.hidden = !(task && !task.done && repeatRule);
    if (!els.skipFold.hidden) {
      const skipped = RP.afterSkip(repeatRule, date, today);
      els.repeatSkipDate.textContent = skipped ? 'torna ' + utils.formatDateLabel(coming(skipped), today).toLowerCase() : 'è l\'ultima volta';
    }
    syncDeadline();
  }

  /* ---------- «Scadenza» (P-021, passo 21.1) ---------- */

  /** Non c'è in una che si ripete, che ha già i suoi giorni, né in un'attività completata, che la tiene com'è. */
  function syncDeadline() {
    els.deadlineFold.hidden = Boolean(repeatRule) || repeatKept;
    syncDueHint();
    syncFolds();
  }

  /** Sotto le scelte: che cos'è una scadenza, e quando si è scelto il giorno anche quando arriva il suo avviso (Aura.dueNotice). */
  function syncDueHint() {
    const saved = editingId ? state.tasks.find(task => task.id === editingId) : null;
    const time = utils.isTime(els.timeInput.value) ? els.timeInput.value : null;
    const alert = DN.taskHint({
      date: els.dateInput.value || null,
      time,
      deadline: deadlineField.day(),
      lead: time ? alertsLead : null,
      done: Boolean(saved && saved.done),
      createdAt: saved ? saved.createdAt : Date.now()
    }, { enabled: remote.reminders.enabled, ...dueOptions() });
    deadlineField.hint(alert ? DL.TEXTS.what + ' ' + alert : DL.TEXTS.hint);
  }

  /**
   * Una scadenza scelta a mano. Se «Quando» era l'ultimo giorno di prima, ce l'aveva messo lei: con un'ora («entro venerdì alle 12»)
   * va all'ultimo giorno nuovo, e senza, quando era già arrivato (Aura.deadline.settle), torna «Senza data».
   */
  function onDeadline(day, before) {
    phraseBase = null; // una scelta fatta a mano: la frase non la riporta indietro
    const { value } = els.dateInput;
    const withTime = utils.isTime(els.timeInput.value);
    if (day && before && value === before && (withTime || value <= utils.todayISO())) {
      els.dateInput.value = withTime ? day : '';
      dayFromTime = false;
    }
    syncDate();
  }

  /** La riga − «Ogni 2 settimane» + (P-011, passo 11.2): c'è quando l'attività si ripete. */
  function syncPace() {
    els.repeatPace.hidden = !repeatRule;
    if (!repeatRule) return;
    els.repeatPaceText.textContent = RP.paceLabel(repeatRule);
    const count = RP.countOf(repeatRule);
    els.repeatPace.querySelectorAll('[data-pace]').forEach(button => {
      const more = button.dataset.pace === '1';
      button.setAttribute('aria-label', (more ? 'Aggiungi ' : 'Togli ') + RP.unitLabel(repeatRule));
      button.setAttribute('aria-disabled', String(count === (more ? RP.countMax(repeatRule) : 1)));
    });
  }

  /** − e +: ogni quanti giorni, settimane, mesi o anni. */
  function stepPace(direction) {
    if (!repeatRule) return;
    phraseBase = null;
    repeatRule = RP.clean(RP.withCount(repeatRule, RP.countOf(repeatRule) + direction)); // «ogni giorno» non conta da quando la fai
    syncRepeat();
  }

  /** «Conta da quando la fai» e «Finisce», scelti a mano. */
  function onRepeatEnd(rule) {
    phraseBase = null;
    repeatSpan = null; // l'ultimo giorno adesso è questo, anche spostando il primo
    repeatRule = rule;
    repeatFollows = followsDate(rule, els.dateInput.value);
    syncRepeat();
  }

  /**
   * Una chip di «Si ripete». Senza un giorno, la data diventa il primo giorno giusto da oggi (oggi compreso); con «Lun–ven»
   * e un sabato o una domenica, il lunedì dopo. La fine resta quella scelta.
   */
  function pickRepeat(kind) {
    phraseBase = null; // una scelta fatta a mano: la frase non la riporta indietro
    setError('repeat', null);
    if (kind === 'none') {
      repeatRule = null;
      syncRepeat();
      return;
    }
    if (RP.kindOf(repeatRule) === kind) return;
    const date = els.dateInput.value;
    const from = utils.isISODate(date) ? date : utils.todayISO();
    repeatRule = RP.withKind(repeatRule, kind, from);
    if (from !== date || kind === 'workdays') els.dateInput.value = RP.onOrAfter(repeatRule, from);
    dayFromTime = false; // adesso il giorno è della ripetizione
    repeatFollows = true;
    syncDate();
  }

  /** Un giorno della settimana acceso o spento; almeno uno resta acceso. */
  function toggleRepeatDay(day) {
    if (!repeatRule || repeatRule.every !== 'week') return;
    phraseBase = null;
    const on = repeatRule.days.includes(day);
    if (on && repeatRule.days.length === 1) return;
    const days = on ? repeatRule.days.filter(d => d !== day) : repeatRule.days.concat(day);
    repeatRule = RP.clean({ ...repeatRule, days });
    repeatFollows = followsDate(repeatRule, els.dateInput.value);
    syncRepeat();
  }

  function syncTime() {
    const value = els.timeInput.value;
    const valid = utils.isTime(value);
    els.timePicker.classList.toggle('is-custom', valid);
    els.timeLabel.textContent = valid ? value : 'Ora';
    els.timeClear.hidden = !valid;
    // Il giorno messo dall'ora: «Oggi» si accende qui sopra e basta dirlo a chi non lo vede; «Domani» si spiega a tutti
    const tomorrow = dayFromTime && els.dateInput.value !== utils.todayISO();
    // In quel giorno ce l'ha portata una vacanza (P-018, passo 18.3), finché non se ne sceglie un altro
    const task = editingId ? state.tasks.find(t => t.id === editingId) : null;
    const held = Boolean(task) && V.isHeld(task) && els.dateInput.value === task.date;
    const fromTime = tomorrow ? 'Oggi quest\'ora è già passata: l\'attività è per domani.' : 'L\'attività è per oggi.';
    const late = repeatRule ? '' : DL.lateHint(els.dateInput.value, deadlineField.day(), utils.todayISO());
    const hint = held ? 'Si è fermata per la vacanza: riparte da qui.' : dayFromTime ? fromTime : late;
    if (els.whenHint.textContent !== hint) els.whenHint.textContent = hint;
    els.whenHint.classList.toggle('sr-only', !tomorrow && !held && !late);
    syncAlerts();
  }

  /**
   * L'ora scritta a mano. Senza un giorno se lo mette da sola: oggi, o domani se è già passata (P-012, passo 12.3). Finché
   * il giorno viene da lei la segue, perché la rotella dell'iPhone passa da molte ore prima di fermarsi, e togliendola se
   * ne va con lei.
   */
  function onTimeInput() {
    const valid = utils.isTime(els.timeInput.value);
    if (valid && !utils.isISODate(els.dateInput.value)) dayFromTime = true;
    if (dayFromTime) {
      els.dateInput.value = valid ? utils.dayForTime(els.timeInput.value, Date.now()) : '';
      dayFromTime = valid;
      syncDate();
    } else {
      syncTime();
    }
    setError('time', null);
  }

  /* ---------- Quanto prima e quante volte avvisare (P-011, passo 11.3; P-002, passo 4) ---------- */

  /**
   * «Avviso» c'è solo con un'ora. La riga dice in breve quando arrivano gli avvisi (Aura.reminders.alertsLabel); aperta, lo
   * dice per intero sotto le scelte (alertsHint), con l'anticipo e l'avviso alla fine scelti nei promemoria e la durata
   * scritta nel foglio; con i promemoria spenti, dove accenderli. Con «Nessuno» (P-015, passo 15.4) non avvisa, e delle
   * chip di «Quante volte avvisarti» nessuna è scelta.
   */
  function syncAlerts() {
    const withTime = utils.isISODate(els.dateInput.value) && utils.isTime(els.timeInput.value);
    els.alertsFold.hidden = !withTime;
    syncFolds();
    els.leadOther.hidden = otherLead === null;
    els.leadOther.dataset.lead = String(otherLead);
    els.leadOther.textContent = otherLead === null ? '' : utils.capitalize(RM.leadLabel(otherLead));
    els.leadChips.querySelectorAll('[data-lead]').forEach(chip => {
      chip.setAttribute('aria-pressed', String(chip.dataset.lead === (alertsLead === null ? '' : String(alertsLead))));
    });
    const silent = alertsLead === T.NO_ALERT;
    els.alertsChips.querySelectorAll('[data-alerts]').forEach(chip => {
      chip.setAttribute('aria-pressed', String(!silent && Number(chip.dataset.alerts) === alertsCount));
    });
    let hint = '';
    if (withTime) {
      const { enabled, lead, end } = remote.reminders;
      const saved = editingId ? state.tasks.find(task => task.id === editingId) : null;
      const now = Date.now();
      const task = {
        date: els.dateInput.value,
        time: els.timeInput.value,
        duration: Math.round(Number(els.duration.value)),
        alerts: alertsCount,
        lead: alertsLead,
        createdAt: saved ? saved.createdAt : now
      };
      const options = { lead, end: end === true, now, saved };
      hint = enabled || silent ? RM.alertsHint(task, options) : RM.OFF_HINT;
      alertsFold.show(utils.glueDots(RM.alertsLabel(task, { ...options, enabled })), RM.hasOwnAlerts(task));
    }
    // Solo se cambia: la riga è una regione «live», e riscriverla uguale (a ogni lettera della frase) la ripeterebbe
    if (els.alertsHint.textContent !== hint) els.alertsHint.textContent = hint;
    syncDueHint(); // l'ora e «Nessuno» valgono anche per l'avviso della scadenza
  }

  /** Il riquadro delle righe che si aprono: senza righe (un'attività completata senza ora) non c'è. */
  function syncFolds() {
    els.folds.hidden = [els.deadlineFold, els.listFold, els.alertsFold, els.repeatFold, els.stepsFold].every(fold => fold.hidden);
  }

  function pickAlerts(count) {
    if (!T.ALERTS.includes(count)) return;
    phraseBase = null; // una scelta fatta a mano: la frase non la riporta indietro
    alertsCount = count;
    if (alertsLead === T.NO_ALERT) alertsLead = null; // chi sceglie quante volte un avviso lo vuole: di nuovo «Come sempre»
    syncAlerts();
  }

  /** Una chip di «Quanto prima avvisarti»: i minuti, null per «Come sempre», T.NO_ALERT per «Nessuno». */
  function pickLead(lead) {
    phraseBase = null;
    alertsLead = lead;
    syncAlerts();
  }

  function pickDatePreset(preset) {
    const today = utils.todayISO();
    els.dateInput.value = preset === 'today' ? today : preset === 'tomorrow' ? utils.addDays(today, 1) : '';
    dayFromTime = false;
    syncDate();
    setError('date', null);
  }

  function setError(field, message) {
    const el = byId('err-' + field);
    if (el) {
      el.textContent = message || '';
      el.hidden = !message;
    }
    const input = FIELD_INPUTS[field];
    if (!input) return;
    if (message) input.setAttribute('aria-invalid', 'true');
    else input.removeAttribute('aria-invalid');
  }

  function setErrors(errors) {
    ERROR_FIELDS.forEach(field => setError(field, errors[field]));
  }

  /** Scrive gli errori e porta il fuoco al primo; se sta in una riga chiusa («Si ripete»), la apre. true se ce n'è uno. */
  function showErrors(errors) {
    setErrors(errors);
    const first = ERROR_FIELDS.find(field => errors[field]);
    if (!first) return false;
    if (first === 'repeat') {
      repeatFold.open();
      repeatFold.button.focus();
    } else if (FIELD_INPUTS[first]) {
      FIELD_INPUTS[first].focus();
    }
    return true;
  }

  /**
   * Salva quello che esce dal foglio: le attività e, se `task` sta in una lista pronta appena scelta («Casa»), anche la
   * lista, che nasce adesso (P-013, passo 13.1). Le card si muovono mentre il foglio si chiude.
   */
  function commitFromSheet(tasks, task) {
    return commitState({ tasks, lists: listsCtl.picker.withNew(state.lists, LS.idOf(task)) }, { delay: M.ms('exit') });
  }

  function onSubmit(event) {
    event.preventDefault();
    recall.settle(); // Invio subito dopo il titolo: quello che Aura si ricorda vale lo stesso
    const { value, errors } = T.validateInput(readFields());
    if (showErrors(errors)) return;
    if (editingId) {
      saveEdit(editingId, value);
      return;
    }

    const task = T.createTask(value, Date.now());
    if (CK.willTick(task, listsHere())) {
      addThing(task);
      return;
    }
    const isFirst = state.tasks.length === 0;
    highlighted.add(task.id);
    const saved = commitFromSheet(state.tasks.concat(task), task);
    closeSaved([task.title]);
    if (!saved) return;
    if (isFirst) storage.requestPersistence();
    // Finita dove non si vede (per esempio domani, vista da Focus, o in una lista che non è quella scelta): l'avviso dice
    // dove, e «Mostra» la porta in vista.
    const today = utils.todayISO();
    const tab = T.tabOf(task, today);
    const visible = isShownIn(task, activeTab, today);
    let added = 'Attività aggiunta';
    if (!isVisibleIn(task, activeTab, today)) added += ' in ' + TABS[tab].name + (task.date ? ' · ' + utils.formatDateLabel(task.date, today) : '');
    else if (!visible) added += (LS.ofTask(state.lists, task) ? ' ' : ', ') + LS.placeText(state.lists, task);
    // La prima volta si dice come correggerla; poi, con un'ora e i promemoria spenti, al massimo una volta al giorno
    // l'avviso chiede «Vuoi un avviso?» (passo 4 di P-002), al posto di «Mostra». Se l'avviso l'ha chiesto lei, sempre.
    if ((!isFirst || T.leadOf(task) !== null) && offerReminder(task, added)) {
      if (visible) revealTask(task.id);
      return;
    }
    if (!isFirst && offerMorning(added)) { // una volta sola, con i promemoria già accesi
      if (visible) revealTask(task.id);
      return;
    }
    if (!visible) {
      showToast(added, { action: 'Mostra', onAction: () => showTask(task.id) });
      return;
    }
    showToast(isFirst ? 'Attività aggiunta: toccala per modificarla' : added);
    revealTask(task.id);
  }

  /**
   * «Vuoi un avviso?» dopo aver aggiunto un'attività con giorno e ora (passo 4 di P-002, seconda parte), se i promemoria
   * sono spenti e si possono accendere qui: al massimo una volta al giorno, mai dopo un «Disattiva», ma sempre se
   * l'attività ha un anticipo suo (Aura.reminders.shouldOffer). Con una scadenza chiede dell'avviso del giorno prima
   * (Aura.dueNotice). «Attiva» apre il foglio «Promemoria e Siri» e li accende: il permesso delle notifiche si chiede subito,
   * dentro il tocco, come su «Attiva i promemoria». Restituisce true se l'avviso con la domanda è partito.
   */
  function offerReminder(task, added) {
    const canEnable = R.availability() === 'ok' && R.pushSupport().ok;
    const options = { reminders: remote.reminders, now: Date.now(), canEnable };
    const byDue = T.leadOf(task) === null && DN.shouldOffer(task, options);
    if (!byDue && !RM.shouldOffer(task, options)) return false;
    const question = byDue ? DN.offerQuestion(task, options) : RM.offerQuestion(task, remote.reminders.lead);
    remote.reminders.asked = utils.todayISO();
    saveRemote();
    showToast(added + '. ' + question, {
      action: 'Attiva',
      duration: 7000,
      onAction: () => {
        openRemoteSheet();
        onEnableReminders();
      }
    });
    return true;
  }

  /**
   * «Vuoi un buongiorno alle 8, con le cose del giorno?» dopo aver aggiunto un'attività (P-011, passo 11.4): una volta sola,
   * con i promemoria attivi e qualcosa da fare domani (Aura.morning.shouldAsk). «Attiva» lo accende subito. Restituisce true
   * se l'avviso con la domanda è partito.
   */
  function offerMorning(added) {
    if (!remindersWork() || !MO.shouldAsk(state.tasks, { reminders: remote.reminders, now: Date.now() })) return false;
    remote.reminders.morningAsked = true;
    saveRemote();
    showToast(added + '. ' + MO.QUESTION, {
      action: 'Attiva',
      duration: 7000,
      onAction: () => {
        setMorning(MO.MORNING.time);
        showToast('Buongiorno attivo alle ' + MO.MORNING.time + ', nei giorni con qualcosa da fare', {
          action: 'Cambia',
          onAction: () => openRemoteSheet('morning')
        });
      }
    });
    return true;
  }

  /**
   * Salva una modifica: cambiano solo i campi del modulo, mentre completamento, punti e registro restano com'erano.
   * "Annulla" rimette i campi di prima, anche se nel frattempo l'attività è stata completata.
   */
  function saveEdit(id, value) {
    const result = T.updateTask(state.tasks, id, value);
    if (!result.changed) {
      closeSaved();
      if (!result.previous) showToast('Questa attività non c\'è più'); // eliminata in un'altra scheda
      return;
    }
    editedId = id;
    const listsBefore = state.lists;
    const saved = commitFromSheet(result.tasks, result.tasks.find(t => t.id === id));
    // Il pulsante che aveva aperto il foglio è stato ridisegnato: chiuso il foglio, il focus va sulla card nuova.
    focusAfterEdit = saved ? id : null;
    closeSaved();
    if (!saved) return;
    const edited = state.tasks.find(t => t.id === id);
    if (!edited) { // in una lista da spuntare, senza un giorno: adesso è una cosa, con lo stesso id (Aura.checklist.settle)
      const item = CK.find(state.items, id);
      const made = state.lists === listsBefore ? null : LS.find(state.lists, item.list);
      showToast('Adesso è tra le cose da spuntare di «' + LS.find(state.lists, item.list).name + '»', {
        action: 'Annulla',
        onAction: () => {
          const tasks = state.tasks.filter(t => t.id !== id).concat(result.previous);
          commitState({ tasks, lists: LS.dropUnused(state.lists, made, tasks.concat(CK.drop(state.items, [id]))) });
        }
      });
      if (isTicking(item.list)) checklistCtl.reveal(id);
      return;
    }
    const before = T.editableFields(result.previous);
    // I passi di prima tornano solo se sono ancora come li ha lasciati il foglio (P-009): una spunta data dopo resta.
    // Un'attività che prima non aveva il campo dei passi torna senza (null), non con il campo vuoto.
    const stepsBefore = ST.hasField(result.previous) ? ST.of(result.previous) : null;
    const stepsAfter = ST.of(edited);
    // La nota di prima, con la stessa regola (P-010).
    const noteBefore = NT.hasField(result.previous) ? NT.of(result.previous) : null;
    const noteAfter = NT.of(edited);
    // E la lista di prima (P-013), anche quella che non c'è più; se la modifica ne ha creata una («Casa»), se ne va.
    const listBefore = result.previous.list;
    const listAfter = LS.idOf(edited);
    const created = state.lists === listsBefore ? null : LS.find(state.lists, listAfter);
    showToast('Modifiche salvate' + nowIn(result.previous, edited, utils.todayISO()), {
      action: 'Annulla',
      onAction: () => {
        const current = state.tasks.find(t => t.id === id);
        const value = { ...before };
        if (current && ST.same(ST.of(current), stepsAfter)) value.steps = stepsBefore;
        if (current && NT.of(current) === noteAfter) value.note = noteBefore;
        if (current && LS.idOf(current) === listAfter) value.list = listBefore;
        const undo = T.updateTask(state.tasks, id, value);
        const tasks = V.withPauseOf(undo.tasks, result.previous);
        if (undo.changed) commitState({ tasks, lists: LS.dropUnused(state.lists, created, tasks.concat(state.items)) });
      }
    });
    revealTask(id);
  }

  /**
   * true se il posto dell'attività adesso è nella scheda `tab`. Per l'Agenda dipende anche dal giorno scelto nel calendario:
   * un'attività di oggi, per esempio, ci si vede solo con oggi scelto (vedi Aura.agenda.isInAgenda). La lista scelta la
   * guarda isShownIn().
   */
  function isVisibleIn(task, tab, today) {
    if (tab === 'agenda' && agendaCtl) return agendaCtl.isVisible(task, today);
    return T.isInTab(task, tab, today);
  }

  /** true se l'attività si vede davvero nella scheda `tab`: è lì, e in Focus e nell'Agenda è nella lista scelta. */
  function isShownIn(task, tab, today) {
    return isVisibleIn(task, tab, today) && (tab === 'motivation' || LS.isShown(task, shownList()));
  }

  /**
   * « · ora in Agenda» per l'avviso di un'attività spostata (per esempio a domani, da Focus), quando è finita in un'altra
   * scheda e da qui non si vede; altrimenti niente. Una rimasta nella sua scheda non si è spostata, anche se la modifica
   * parte da un'altra («Le tue abitudini», «Torna: …» in Agenda). Con una lista scelta, « · ora in «Casa»» o « · ora senza
   * lista» se la modifica l'ha tolta da quella.
   */
  function nowIn(previous, task, today) {
    if (!task) return '';
    if (!isVisibleIn(task, activeTab, today)) {
      return T.tabOf(task, today) === T.tabOf(previous, today) ? '' : ' · ora in ' + TABS[T.tabOf(task, today)].name;
    }
    const left = isShownIn(previous, activeTab, today) && !isShownIn(task, activeTab, today);
    return left ? ' · ora ' + LS.placeText(state.lists, task) : '';
  }

  /** La card di un'attività nella scheda attiva (la stessa attività può avere una card anche in un'altra scheda). */
  function cardOf(id) {
    return TABS[activeTab].section.querySelector('.task[data-id="' + CSS.escape(id) + '"]');
  }

  /** L'id dell'attività nella card dopo questa, nella scheda attiva, o in quella prima; null se non c'è. */
  function neighborOf(id) {
    const ids = Array.from(TABS[activeTab].section.querySelectorAll('.task[data-id]'))
      .filter(card => card.getClientRects().length && !card.closest('#day-side')) // non quelle di una sezione chiusa, né le copie di «La tua giornata»
      .map(card => card.dataset.id);
    const index = ids.indexOf(id);
    if (index < 0) return null;
    return ids.slice(index).concat(ids.slice(0, index).reverse()).find(other => other !== id) || null;
  }

  /** La stessa card, oppure, con la settimana dell'Agenda sul computer, quella piccola nella colonna del suo giorno. */
  function shownCard(id) {
    return (activeTab === 'agenda' && agendaCtl ? agendaCtl.weekCardOf(id) : null) || cardOf(id);
  }

  /** Una card che c'è ma non si vede: apre la sua sezione («Completate oggi», «Completate») o l'elenco di «In ritardo». */
  function uncover(card) {
    const closed = card.closest('details:not([open])');
    if (closed) closed.open = true;
    if (!overdueFold || !overdueFold.extra.includes(card)) return;
    overdueOpen = true;
    syncOverdue();
  }

  /**
   * Porta in vista la card appena aggiunta, modificata o cercata, dopo la chiusura del foglio. Se sta in una sezione
   * chiusa, prima la apre.
   */
  function revealTask(id) {
    const node = shownCard(id);
    if (!node) return;
    uncover(node);
    later(M.ms('move'), () => node.scrollIntoView({ block: 'nearest', behavior: reducedMotion.matches ? 'auto' : 'smooth' }));
  }

  /* ---------- Foglio "Backup dei dati" ---------- */

  const BACKUP_MAX_BYTES = 5 * 1024 * 1024; // un backup vero pesa pochi kB; il localStorage ne contiene circa 5 MB
  const CONFIRM_TEXTS = {
    import: {
      title: 'Importare questo backup?',
      source: 'Nel file',
      when: 'Esportato: ',
      text: 'Attività, liste, cose da spuntare, punti, serie, premi e acquisti del negozio di adesso verranno sostituiti. Prima ne salvo una copia su questo dispositivo.',
      synced: 'Con l\'accesso fatto, l\'importazione cambia i dati anche sugli altri dispositivi.',
      ok: 'Sostituisci'
    },
    restore: {
      title: 'Ripristinare i dati di prima dell\'importazione?',
      source: 'Nella copia',
      when: 'Salvata: ',
      text: 'Attività, liste, cose da spuntare, punti, serie, premi e acquisti del negozio di adesso verranno sostituiti da quelli della copia.',
      synced: 'Con l\'accesso fatto, il ripristino cambia i dati anche sugli altri dispositivi.',
      ok: 'Ripristina'
    }
  };

  let backupBusy = false;
  let pendingBackup = null; // dati in attesa di «Sostituisci» o «Ripristina»: { kind: 'import' | 'restore', state, when }

  const tasksLabel = count => count + ' attività';
  const pointsLabel = points => (points === 1 ? '1 punto' : utils.formatNumber(points) + ' punti');
  const prizesLabel = count => (count === 1 ? '1 premio' : count + ' premi');
  const purchasesLabel = count => (count === 1 ? '1 acquisto' : count + ' acquisti');
  const listsLabel = count => (count === 1 ? '1 lista' : count + ' liste');
  // «12 attività · 1240 punti», più « · 2 liste», « · 14 cose da spuntare» (P-016), « · 3 premi» e « · 2 acquisti» (nel
  // negozio) se ce ne sono. Andando a capo il numero resta con la sua parola, e «·» non comincia mai una riga.
  function dataLabel(data) {
    const { shop } = data.stats;
    const things = CK.visible(data.items || []).length;
    return [
      tasksLabel(data.tasks.length),
      pointsLabel(data.stats.totalPoints),
      data.lists && data.lists.length && listsLabel(data.lists.length),
      things && CK.countText(things) + ' da spuntare',
      data.rewards && data.rewards.length && prizesLabel(data.rewards.length),
      shop && shop.length && purchasesLabel(shop.length)
    ].filter(Boolean).map(part => part.replace(/ /, '\u00a0')).join('\u00a0· ');
  }
  const momentLabel = ms => (ms ? utils.formatMoment(ms, utils.todayISO()) : 'data sconosciuta');

  /** Il foglio riparte sempre dallo stato normale: una scelta lasciata a metà si perde (non si conta sull'evento close). */
  function openBackupSheet() {
    pendingBackup = null;
    setBackupMessage(null);
    syncBackupUI();
    setAutofocus(els.backupSheet, els.backupHeading);
    openSheet(els.backupSheet);
  }

  /** Foglio normale (esporta, importa, ripristina) oppure riepilogo prima di sostituire i dati. */
  function syncBackupUI() {
    const confirming = Boolean(pendingBackup);
    els.backupMain.hidden = confirming;
    els.backupConfirm.hidden = !confirming;
    els.backupIosHint.hidden = !R.isIOS();
    // Il ripristino si vede finché esiste la copia dei dati di prima dell'ultima importazione.
    const copy = confirming ? null : storage.loadBeforeImport();
    els.backupRestore.hidden = !copy;
    if (copy) els.backupRestoreWhen.textContent = 'Copia salvata: ' + momentLabel(copy.savedAt);
    els.backupExport.disabled = backupBusy;
    els.backupImport.disabled = backupBusy;
    els.backupSheet.setAttribute('aria-busy', String(backupBusy));
  }

  function setBackupMessage(text, tone) {
    els.backupStatus.hidden = !text;
    if (!text) return;
    els.backupStatus.textContent = text;
    els.backupStatus.dataset.tone = tone || 'warn';
  }

  /** "Esporta il backup": su iPhone e iPad il foglio di condivisione (Salva su File, AirDrop…), altrove un download. */
  async function onExport() {
    if (backupBusy) return;
    const file = storage.backupFile(state, Date.now());
    // Su iPhone, nell'app installata, un download apre una schermata senza via d'uscita: meglio condividere il file.
    const shared = R.isIOS() ? shareableFile({ name: file.name, content: file.text, types: ['application/json', 'text/plain'] }) : null;
    if (!shared) {
      downloadFile({ name: file.name, content: file.text, type: 'application/json' }, els.backupSheet);
      setBackupMessage('Backup scaricato (' + file.name + '): tienilo in un posto tuo.', 'on');
      return;
    }
    // Subito, senza attese prima: Safari apre la condivisione solo dentro il tocco.
    let sharing;
    try {
      sharing = Promise.resolve(navigator.share({ files: [shared] }));
    } catch (err) {
      sharing = Promise.reject(err);
    }
    backupBusy = true;
    syncBackupUI();
    try {
      await sharing;
      setBackupMessage('Backup pronto: tienilo in un posto tuo, per esempio il tuo iCloud Drive.', 'on');
    } catch (err) {
      // Condivisione chiusa senza scegliere niente: non è un errore.
      setBackupMessage(err && err.name === 'AbortError' ? null : 'Non sono riuscito ad aprire la condivisione: riprova.');
    }
    backupBusy = false;
    syncBackupUI();
  }

  /** Il file da condividere, con il primo dei `types` che il browser accetta. null se non si può condividere. */
  function shareableFile({ name, content, types }) {
    if (typeof navigator.share !== 'function' || typeof navigator.canShare !== 'function' || typeof File !== 'function') return null;
    for (const type of types) {
      try {
        const file = new File([content], name, { type });
        if (navigator.canShare({ files: [file] })) return file;
      } catch (err) {
        // Tipo non accettato: si prova il prossimo.
      }
    }
    return null;
  }

  /** Download classico. Il link sta dentro il foglio (`host`): fuori da un <dialog> modale la pagina è inerte. */
  function downloadFile({ name, content, type }, host) {
    const url = URL.createObjectURL(new Blob([content], { type }));
    const link = document.createElement('a');
    link.href = url;
    link.download = name;
    link.hidden = true;
    host.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60 * 1000);
  }

  /** File scelto: si legge e si controlla come i dati salvati; se è un backup di Aura, prima si mostra il riepilogo. */
  async function onImportFile() {
    const file = els.backupFile.files && els.backupFile.files[0];
    els.backupFile.value = ''; // così si può scegliere di nuovo lo stesso file
    if (!file || backupBusy) return;
    if (file.size > BACKUP_MAX_BYTES) {
      setBackupMessage('Il file è troppo grande per essere un backup di Aura.');
      return;
    }
    backupBusy = true;
    syncBackupUI();
    let text = null;
    try {
      text = await readText(file);
    } catch (err) {
      text = null;
    }
    backupBusy = false;
    const result = text === null ? null : storage.readBackup(text);
    if (!result || result.error) {
      setBackupMessage(result ? result.error : 'Non riesco a leggere il file: riprova.');
      syncBackupUI();
      return;
    }
    showConfirm({ kind: 'import', state: result.state, when: result.exportedAt });
  }

  /** Testo di un file scelto dall'utente (con FileReader dove manca file.text()). */
  function readText(file) {
    if (typeof file.text === 'function') return file.text();
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(reader.error);
      reader.readAsText(file);
    });
  }

  function onRestoreClick() {
    const copy = storage.loadBeforeImport();
    if (backupBusy || !copy) {
      syncBackupUI();
      return;
    }
    showConfirm({ kind: 'restore', state: copy.state, when: copy.savedAt });
  }

  /** Riepilogo prima di sostituire tutti i dati: cosa arriva e cosa c'è adesso, con «Sostituisci» (o «Ripristina») e «Annulla». */
  function showConfirm(pending) {
    const texts = CONFIRM_TEXTS[pending.kind];
    pendingBackup = pending;
    setBackupMessage(null);
    els.backupConfirmTitle.textContent = texts.title;
    els.backupConfirmSourceLabel.textContent = texts.source;
    els.backupConfirmSource.textContent = dataLabel(pending.state);
    els.backupConfirmWhen.textContent = texts.when + momentLabel(pending.when);
    els.backupConfirmCurrent.textContent = dataLabel(state);
    // Con l'accesso fatto i dati nuovi vanno all'account: lo si dice prima (docs/sincronizzazione.md).
    const synced = accountCtl && accountCtl.state().signedIn;
    els.backupConfirmText.textContent = synced ? texts.text + ' ' + texts.synced : texts.text;
    els.backupConfirmOk.textContent = texts.ok;
    syncBackupUI();
    els.backupConfirm.closest('.sheet__body').scrollTop = 0;
    els.backupConfirmTitle.focus({ preventScroll: true });
  }

  function onConfirmCancel() {
    const kind = pendingBackup ? pendingBackup.kind : 'import';
    pendingBackup = null;
    syncBackupUI();
    (kind === 'restore' ? els.backupRestoreButton : els.backupImport).focus({ preventScroll: true });
  }

  /** «Sostituisci» o «Ripristina». */
  function onConfirm() {
    const pending = pendingBackup;
    if (!pending) return;
    pendingBackup = null;
    if (pending.kind === 'import') importBackup(pending.state);
    else restoreCopy(pending.state);
    syncBackupUI();
    els.backupHeading.focus({ preventScroll: true });
  }

  /** Sostituisce i dati con quelli del backup. Prima ne salva una copia: senza spazio per la copia non importa nulla. */
  function importBackup(next) {
    const outcome = storage.replaceData(state, next, Date.now());
    if (outcome === 'no-copy') {
      setBackupMessage('Non c\'è spazio per una copia dei dati di adesso: non ho importato nulla.');
      return;
    }
    if (outcome === 'no-space') {
      setBackupMessage('Impossibile salvare: la memoria del browser è piena. I dati sono quelli di prima.');
      return;
    }
    applyState(next);
    setBackupMessage('Backup importato: ' + tasksLabel(next.tasks.length) + ' e ' + pointsLabel(next.stats.totalPoints) + '.', 'on');
    storage.requestPersistence();
  }

  /** Rimette i dati di prima dell'ultima importazione; poi la copia sparisce. */
  function restoreCopy(copyState) {
    if (!storage.restoreBeforeImport(copyState)) {
      setBackupMessage('Impossibile salvare: la memoria del browser è piena. I dati sono quelli di adesso.');
      return;
    }
    applyState(copyState);
    setBackupMessage('Dati di prima dell\'importazione ripristinati.', 'on');
  }

  /* ---------- Foglio "Promemoria e Siri" (server di Aura) ---------- */

  const AVAILABILITY_NOTES = {
    file: 'Promemoria e Siri funzionano nell\'app pubblicata (https), non aprendo il file dal computer.',
    unconfigured: 'Il server di Aura non è ancora configurato.'
  };
  const SUPPORT_NOTES = {
    'ios-install': 'Su iPhone i promemoria funzionano con Aura aggiunta alla schermata Home (Condividi → «Aggiungi alla schermata Home») e aperta dall\'icona, con iOS 16.4 o successivo.',
    unsupported: 'Questo browser non supporta le notifiche push.',
    denied: 'Le notifiche per Aura sono bloccate: riattivale nelle impostazioni (su iPhone: Impostazioni → Notifiche → Aura Tasks).'
  };

  /** Errore con un messaggio già pronto da mostrare nel foglio. */
  class RemoteError extends Error {}

  let remoteBusy = false;
  let codeVisible = false;
  let pushRegistration = null; // service worker pronto: preparato all'apertura del foglio
  let serverKey = null; // chiave pubblica del server (VAPID)
  const messages = { reminders: null, siri: null }; // esito dell'ultima azione, al posto dello stato normale

  function saveRemote() {
    R.save(remote);
  }

  function serverTrouble() {
    return navigator.onLine === false ? 'Serve internet: riprova quando sei online.' : 'Il server di Aura non risponde: riprova tra poco.';
  }

  function syncRemoteUI() {
    const availability = R.availability();
    const available = availability === 'ok';
    const support = R.pushSupport();
    const enabled = remote.reminders.enabled;
    const connected = Boolean(remote.code);

    els.remoteNotice.hidden = available;
    els.remoteNotice.textContent = AVAILABILITY_NOTES[availability] || '';

    let status = { text: 'Spenti', tone: 'off' };
    if (messages.reminders) status = messages.reminders;
    else if (enabled) status = { text: 'Attivi · ' + RM.noticesLabel(remote.reminders), tone: 'on' };
    else if (available && !support.ok) status = { text: SUPPORT_NOTES[support.reason], tone: 'warn' };
    els.reminderStatus.textContent = status.text;
    els.reminderStatus.dataset.tone = status.tone;
    els.reminderLeads.querySelectorAll('[data-lead]').forEach(chip => {
      chip.setAttribute('aria-pressed', String(Number(chip.dataset.lead) === remote.reminders.lead));
    });
    els.reminderEnd.checked = remote.reminders.end === true;
    const dueAt = DN.timeOf(remote.reminders); // l'avviso delle scadenze: l'ora, o null se è spento
    els.reminderDue.checked = dueAt !== null;
    els.dueOptions.hidden = dueAt === null;
    if (dueAt) {
      els.dueTimeLabel.textContent = 'Il giorno prima alle ' + dueAt;
      if (document.activeElement !== els.dueTime) els.dueTime.value = dueAt;
      els.dueNotice.textContent = DN.hint(state.tasks, { enabled, ...dueOptions() });
    }
    const { morning } = remote.reminders; // il buongiorno: l'ora, solo se è acceso
    els.reminderMorning.checked = Boolean(morning);
    els.morningOptions.hidden = !morning;
    if (morning) {
      els.morningTimeLabel.textContent = 'Alle ' + morning;
      if (document.activeElement !== els.morningTime) els.morningTime.value = morning;
      els.morningHint.textContent = MO.hint(state.tasks, { now: Date.now(), time: morning, enabled, vacations: V.listOf(state.stats) });
    }
    els.siriThingsText.textContent = SP.siriText(state.lists); // con una spesa o una valigia da spuntare (P-016, passo 16.3)
    els.siriThings.hidden = !els.siriThingsText.textContent;
    // Il numero sull'icona si dice solo dove c'è (passo 4 di P-002)
    els.reminderBadgeNote.hidden = typeof navigator.setAppBadge !== 'function';
    // Avvisi rimasti fuori per i limiti del server: non si tolgono mai in silenzio
    const cut = enabled ? reminderPlan().cut : 0;
    const cutText = cut === 1 ? 'Per ora il server tiene solo gli avvisi più vicini: un altro lo riceve quando riapri Aura.'
      : cut > 1 ? 'Per ora il server tiene solo gli avvisi più vicini: altri ' + cut + ' li riceve quando riapri Aura.' : '';
    els.reminderCut.hidden = !cutText;
    if (els.reminderCut.textContent !== cutText) els.reminderCut.textContent = cutText;
    els.reminderOn.hidden = enabled;
    els.reminderTest.hidden = !enabled;
    els.reminderOff.hidden = !enabled;
    els.reminderOn.disabled = remoteBusy || !available || !support.ok;
    els.reminderTest.disabled = remoteBusy || !available;
    els.reminderOff.disabled = remoteBusy;

    els.siriStatus.hidden = !messages.siri;
    if (messages.siri) {
      els.siriStatus.textContent = messages.siri.text;
      els.siriStatus.dataset.tone = messages.siri.tone;
    }
    els.siriSetup.hidden = connected;
    els.siriSetup.disabled = remoteBusy || !available;
    els.siriDetails.hidden = !connected;
    if (connected) {
      els.siriUrl.textContent = R.serverUrl() + '/api/inbox';
      els.siriAuth.textContent = 'Bearer ' + (codeVisible ? remote.code : '•'.repeat(12));
      els.siriShow.textContent = codeVisible ? 'Nascondi il codice' : 'Mostra il codice';
      els.siriShow.setAttribute('aria-pressed', String(codeVisible));
    }
    els.remoteDisconnect.hidden = !connected;
    els.remoteDisconnect.disabled = remoteBusy;
    els.remoteSheet.setAttribute('aria-busy', String(remoteBusy));
    syncRemoteBadges();
  }

  /**
   * Puntino sulla campanella, frase in fondo alla pagina, testo di Siri e righe di «Impostazioni»: dicono se il server è
   * in uso, e per cosa. Lo chiama anche js/ui-claude.js, quando cambia lo stato dei collegamenti di Claude.
   */
  function syncRemoteBadges() {
    const assistantOn = Boolean(assistantCtl && assistantCtl.isActive());
    // true, false, o null finché non si sa se Claude è collegato: allora la frase della privacy lo nomina con un «se»
    const claudeOn = Settings.claudeSends({ availability: R.availability(), connected: Boolean(remote.code), claude: claudeCtl ? claudeCtl.state() : null });
    els.remoteButton.classList.toggle('has-dot', remote.reminders.enabled);
    els.remoteButton.setAttribute('aria-label', remote.reminders.enabled ? 'Promemoria e Siri: promemoria attivi' : 'Promemoria e Siri');
    const account = Boolean(accountCtl && accountCtl.state().signedIn); // il server tiene l'account: la frase lo dice
    els.footnoteText.textContent = Settings.privacyLine({ connected: Boolean(remote.code), assistantOn, claudeOn, account });
    els.siriText.textContent = assistantOn
      ? 'Di\' «Ehi Siri, Aura» e detta l\'impegno: quando apri Aura, l\'assistente lo sistema secondo i suoi permessi.'
      : 'Di\' «Ehi Siri, Aura» e detta l\'impegno: quando apri Aura lo trovi già compilato, da confermare.';
    els.siriAssistantNote.hidden = !assistantOn;
    if (settingsCtl) settingsCtl.sync(); // le righe di «Impostazioni» dicono lo stato di adesso
    if (computerCtl) computerCtl.renderFooter(); // sul computer, l'account in fondo alla barra laterale
    syncBadge(); // il numero sull'icona e i testi del buongiorno ci sono solo con i promemoria attivi
    syncMorning();
  }

  function setMessage(area, text, tone) {
    messages[area] = text ? { text, tone: tone || 'warn' } : null;
    syncRemoteUI();
  }

  /**
   * Con `part` = 'siri' (dalla riga di «Impostazioni») il foglio parte dal riquadro del Comando Rapido, con 'morning' (da
   * «Cambia», nell'avviso) dall'interruttore del buongiorno.
   */
  function openRemoteSheet(part) {
    const heading = part === 'siri' ? els.siriTitle : part === 'morning' ? els.reminderMorning : null;
    messages.reminders = null;
    messages.siri = null;
    codeVisible = false;
    syncRemoteUI();
    setAutofocus(els.remoteSheet, heading || els.remoteHeading);
    openSheet(els.remoteSheet);
    showPart(els.remoteSheet, heading);
    preparePush();
  }

  /** Prepara ciò che serve al tocco su "Attiva": su iPhone il permesso va chiesto subito, senza attese di rete prima. */
  async function preparePush() {
    if (R.availability() !== 'ok' || !R.pushSupport().ok) return;
    pushRegistration = await R.registration();
    await fetchServerKey();
  }

  async function fetchServerKey() {
    const result = await R.api.pushKey();
    if (result.ok && result.data && typeof result.data.publicKey === 'string') serverKey = result.data.publicKey;
    return serverKey;
  }

  /** Chiamata al server col codice del dispositivo. Se il server non lo conosce più (401), lo ricollega e riprova una volta. */
  async function withDevice(call) {
    let result = await call(remote.code);
    if (result.status === 401 && remote.code) {
      const again = await R.api.register(remote.code);
      if (again.ok) result = await call(remote.code);
    }
    return result;
  }

  /** Il codice del dispositivo, registrato sul server: la prima volta lo crea. */
  async function ensureDevice() {
    const code = remote.code || R.newDeviceCode();
    const result = await R.api.register(code);
    if (!result.ok) throw new RemoteError(R.troubleMessage(result, navigator.onLine));
    if (remote.code !== code) {
      remote.code = code;
      saveRemote();
    }
  }

  /** Manda al server la sottoscrizione push di questo dispositivo. */
  async function sendSubscription(subscription, key) {
    const result = await withDevice(code => R.api.putSubscription(code, subscription.toJSON()));
    if (!result.ok) {
      throw new RemoteError(result.status === 400 ? 'Il servizio di notifiche di questo browser non è supportato.' : R.troubleMessage(result, navigator.onLine));
    }
    remote.vapidKey = key;
    remote.sent = { endpoint: subscription.endpoint, at: Date.now(), key: null }; // l'elenco va rimandato
    saveRemote();
  }

  async function onEnableReminders() {
    if (remoteBusy) return;
    if (!R.pushSupport().ok) {
      syncRemoteUI();
      return;
    }
    // Su iPhone il permesso va chiesto subito, dentro il tocco: nessuna attesa di rete prima di questa riga.
    let permission;
    try {
      permission = await Notification.requestPermission();
    } catch (err) {
      permission = Notification.permission;
    }
    if (permission !== 'granted') {
      setMessage('reminders', permission === 'denied' ? SUPPORT_NOTES.denied : 'Per i promemoria serve il permesso per le notifiche.');
      return;
    }
    remoteBusy = true;
    setMessage('reminders', 'Attivo i promemoria…', 'busy');
    try {
      const reg = pushRegistration || await R.registration();
      if (!reg) throw new RemoteError('Il service worker non è attivo: ricarica Aura e riprova.');
      const key = serverKey || await fetchServerKey();
      if (!key) throw new RemoteError(serverTrouble());
      const subscription = await R.subscribe(reg, key);
      await ensureDevice();
      await sendSubscription(subscription, key);
      remote.reminders.enabled = true;
      saveRemote();
      await syncReminders(true);
      messages.reminders = null;
    } catch (err) {
      messages.reminders = {
        text: err instanceof RemoteError ? err.message : 'Non sono riuscito ad attivare i promemoria. Riprova tra poco.',
        tone: 'warn'
      };
    }
    remoteBusy = false;
    syncRemoteUI();
  }

  async function onDisableReminders() {
    if (remoteBusy) return;
    remote.reminders.enabled = false;
    remote.reminders.stopped = true; // dopo un «Disattiva» Aura non chiede più «Vuoi un avviso?»
    saveRemote();
    remoteBusy = true;
    setMessage('reminders', 'Spengo i promemoria…', 'busy');
    // Se il server non risponde, ci si riprova da soli (refreshRemote): intanto qui risultano già spenti.
    await forgetServerSubscription();
    messages.reminders = null;
    remoteBusy = false;
    syncRemoteUI();
  }

  /** Toglie dal server sottoscrizione e promemoria; se non ci riesce, resta segnato e ci si riprova. */
  async function forgetServerSubscription() {
    const result = await R.api.deleteSubscription(remote.code);
    if (result.ok || result.status === 401) {
      remote.sent = R.emptySent();
      saveRemote();
    }
  }

  async function onTestPush() {
    if (remoteBusy) return;
    remoteBusy = true;
    setMessage('reminders', 'Invio una notifica di prova…', 'busy');
    let result = await withDevice(code => R.api.testPush(code));
    if ((result.status === 409 || result.status === 410) && await refreshPush({ force: true })) {
      // Il server non aveva (più) la sottoscrizione: rimandata, si riprova.
      result = await R.api.testPush(remote.code);
    }
    messages.reminders = result.ok
      ? { text: 'Notifica inviata: arriva tra pochi secondi.', tone: 'on' }
      : { text: testFailure(result), tone: 'warn' };
    remoteBusy = false;
    syncRemoteUI();
  }

  /** Perché la notifica di prova non è partita, con il codice del servizio push (utile se Apple o Google rifiutano). */
  function testFailure(result) {
    if (result.status === 0) return serverTrouble();
    const data = result.data || {};
    const detail = data.status ? ' (' + data.status + (data.reason ? ': ' + String(data.reason).slice(0, 80) : '') + ')' : '';
    return (data.error || 'Invio non riuscito') + detail + '.';
  }

  async function onSiriSetup() {
    if (remoteBusy) return;
    remoteBusy = true;
    setMessage('siri', 'Creo il codice…', 'busy');
    try {
      await ensureDevice();
      messages.siri = null;
    } catch (err) {
      messages.siri = { text: err instanceof RemoteError ? err.message : serverTrouble(), tone: 'warn' };
    }
    remoteBusy = false;
    syncRemoteUI();
  }

  /**
   * Copia negli appunti; restituisce true se ci è riuscito. `host` è il foglio da cui si copia: il campo d'appoggio
   * del metodo vecchio deve stare lì dentro.
   */
  async function copyText(text, host = els.remoteSheet) {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch (err) {
      // Si prova il metodo vecchio, qui sotto.
    }
    // Il campo d'appoggio sta dentro il foglio: fuori da un <dialog> modale non si può selezionare.
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.className = 'sr-only';
    host.appendChild(area);
    area.select();
    let copied = false;
    try {
      copied = document.execCommand('copy');
    } catch (err) {
      copied = false;
    }
    area.remove();
    return copied;
  }

  async function onCopy(button) {
    const text = button.dataset.copy === 'auth' ? 'Bearer ' + remote.code : R.serverUrl() + '/api/inbox';
    if (!await copyText(text)) {
      // Niente appunti: si mostra tutto, da selezionare a mano.
      codeVisible = true;
      setMessage('siri', 'Non riesco a copiare: tieni premuto sul testo per selezionarlo.');
      return;
    }
    button.dataset.label = button.dataset.label || button.textContent;
    button.textContent = 'Copiato ✓';
    setTimeout(() => { button.textContent = button.dataset.label; }, 1800);
  }

  /**
   * "Scollega": il server dimentica il dispositivo (codice, casella, promemoria, conteggi dell'assistente) e l'assistente
   * si spegne, con la sua memoria breve. Si può annullare. Restituisce { ok, message } (anche al foglio «Assistente»).
   */
  async function disconnectDevice() {
    if (remoteBusy || !remote.code) return { ok: false, message: null };
    remoteBusy = true;
    // Prima si spegne l'assistente, così le frasi di Siri ritirate qui sotto vanno nel foglio di sempre.
    const previousAssistant = prefs.assistant;
    if (assistantCtl) assistantCtl.forget();
    await checkInbox({ force: true }); // prima si ritirano le frasi in attesa: non vanno perse
    // E si chiede se Claude è collegato (true, false o null se non si sa): «Annulla» non lo ricollega, e l'avviso lo dirà
    const hadClaude = claudeCtl ? await claudeCtl.settle() : false;
    const previous = remote;
    const result = await R.api.unregister(previous.code);
    remoteBusy = false;
    if (!result.ok && result.status !== 401) {
      setPrefs({ assistant: previousAssistant });
      syncAfterAssistantChange();
      return { ok: false, message: R.troubleMessage(result, navigator.onLine) };
    }
    remote = Object.assign(R.defaults(), { inbox: previous.inbox, done: previous.done });
    remote.reminders.lead = previous.reminders.lead;
    ['end', 'asked', 'morning', 'morningAsked', 'due'].forEach(name => { // come l'anticipo, queste scelte restano
      if (name in previous.reminders) remote.reminders[name] = previous.reminders[name];
    });
    // Scollegare con i promemoria accesi li spegne come «Disattiva»: «Vuoi un avviso?» non torna. «Annulla» rimette tutto.
    if (previous.reminders.enabled || previous.reminders.stopped === true) remote.reminders.stopped = true;
    saveRemote();
    messages.siri = null;
    if (claudeCtl) claudeCtl.forget(); // il server ha tolto anche i collegamenti di Claude
    syncRemoteUI();
    syncAfterAssistantChange();
    showToast('Dispositivo scollegato', { action: 'Annulla', onAction: () => restoreConnection(previous, previousAssistant, hadClaude) });
    return { ok: true, message: null };
  }

  async function onDisconnect() {
    if (remoteBusy || !remote.code) return;
    setMessage('siri', 'Scollego il dispositivo…', 'busy');
    const result = await disconnectDevice();
    if (!result.ok) {
      setMessage('siri', result.message);
      return;
    }
    closeAllSheets(); // anche «Impostazioni», se il foglio è stato aperto da lì: l'avviso con «Annulla» sta sotto i fogli
  }

  /**
   * "Annulla" dopo "Scollega": torna lo stesso codice, così il Comando Rapido continua a funzionare; e l'assistente
   * com'era. Claude no: i suoi collegamenti il server li ha già tolti, e l'avviso lo dice.
   */
  async function restoreConnection(previous, previousAssistant, hadClaude = false) {
    const result = await R.api.register(previous.code);
    if (!result.ok) {
      showToast('Non sono riuscito a ricollegare il dispositivo. ' + R.troubleMessage(result, navigator.onLine), { duration: 5000 });
      return;
    }
    remote = Object.assign({}, previous, { inbox: remote.inbox, done: remote.done, sent: R.emptySent() });
    saveRemote();
    if (previousAssistant) setPrefs({ assistant: previousAssistant });
    syncRemoteUI();
    syncAfterAssistantChange();
    if (hadClaude) showToast('Dispositivo ricollegato. Claude va ricollegato con un codice nuovo.', { duration: 6000 });
    else if (hadClaude === null) showToast('Dispositivo ricollegato. Se avevi collegato Claude, va ricollegato con un codice nuovo.', { duration: 6000 });
    else showToast('Dispositivo ricollegato');
    if (remote.reminders.enabled) await refreshPush({ force: true });
  }

  /* ---------- Casella del Comando Rapido di Siri (dove arrivano anche le frasi di Claude) ---------- */

  const INBOX_INTERVAL_MS = 15 * 1000;
  const ASSISTANT_BUSY = '(assistente)'; // al posto di un id in inboxShowing: l'assistente sta gestendo la coda
  let inboxCheckedAt = 0;
  let inboxShowing = null; // id della frase mostrata adesso nel foglio "Nuova attività"
  let inboxAsked = null; // id della domanda a cui risponde la guida (P-017, passo 17.2), o della frase nel foglio «In vacanza»
  let inboxShown = 0; // frasi già mostrate in questa serie, per "2 di 3"
  // Frasi che l'assistente non ha gestito (IA che non risponde, quota finita, non capita): vanno nel foglio di sempre,
  // e quando il foglio si chiude escono dalla coda come prima. Non si riprovano con l'IA.
  const inboxForSheet = new Set();
  // Quello che le frasi hanno già fatto nelle liste da spuntare e che manca da dire: { did, from, undo }; null se niente
  let inboxThings = null;
  let inboxAsk = null; // «svuota la spesa»: { order, from }, che aspetta un sì; null se non c'è

  /** Ritira le frasi dal server, le salva nella coda e solo dopo le conferma al server: così nessuna si perde. */
  async function checkInbox({ force = false } = {}) {
    if (!remote.code || R.availability() !== 'ok' || navigator.onLine === false) return;
    if (!force && Date.now() - inboxCheckedAt < INBOX_INTERVAL_MS) return;
    inboxCheckedAt = Date.now();
    const result = await withDevice(code => R.api.inbox(code));
    const items = result.ok && result.data && Array.isArray(result.data.items) ? result.data.items : [];
    if (items.length) {
      remote.inbox = R.mergeInbox(remote.inbox, items, remote.done);
      saveRemote();
      // Si confermano solo le frasi in coda o già viste; quelle in più restano sul server per la prossima volta.
      const kept = new Set(remote.inbox.map(item => item.id).concat(remote.done));
      const ids = items.map(item => item.id).filter(id => kept.has(id));
      if (ids.length) await R.api.ackInbox(remote.code, ids);
    }
    showNextInboxItem();
  }

  /**
   * Una domanda sull'app detta a Siri («come faccio a rimandare un'attività?»; P-017, passo 17.2): risponde la guida, anche con
   * l'assistente spento, e al server non torna niente. Claude non ne fa, e con un link non è una domanda.
   */
  const isQuestion = item => item.source !== 'claude' && !PH.hasLink(item.text) && Boolean(guideCtl.read(item.text));

  /**
   * Una frase della vacanza detta a Siri («sono in vacanza fino al 6 gennaio», «sono tornato»; P-018, passo 18.4): apre il suo
   * foglio, con i giorni già scelti, o la vacanza finisce. Anche questa la capiscono le regole, e al server non torna niente.
   */
  const isVacation = item => item.source !== 'claude' && !inboxForSheet.has(item.id) && !PH.hasLink(item.text)
    && vacationCtl.understands(item.text, R.saidAt(item, Date.now()));

  /** Le frasi che non vanno all'assistente né nelle liste: hanno un foglio loro. */
  const hasOwnSheet = item => isQuestion(item) || isVacation(item);

  /**
   * Le frasi in coda sulle cose da spuntare («latte, pane e uova nella spesa», «ho preso il latte»; P-016, passo 16.3). Le
   * capiscono le regole (Aura.spoken), anche senza internet e con l'assistente spento, e si fanno subito, tutte insieme: lo
   * dice un avviso, con «Annulla». Prima di svuotare una lista l'avviso chiede. A «che cosa manca nella spesa?» risponde
   * l'assistente o, spento, la lista in Focus. Se Aura non può aggiungere da sola, un'aggiunta si apre nel foglio, come
   * un'attività.
   */
  function takeThings() {
    const waiting = remote.inbox.filter(item => !inboxForSheet.has(item.id) && !hasOwnSheet(item));
    if (!waiting.length) return;
    const now = Date.now();
    const answers = !assistantCtl.takesSiri();
    const adds = !assistantCtl.isActive() || prefs.assistant.autoAdd;
    const { done, left, undo } = checklistCtl.follow(
      waiting.map(item => ({ id: item.id, text: item.text, at: R.saidAt(item, now) })),
      order => (order.kind === 'ask' ? answers : SP.isAdding(order) ? adds : !SP.needsYes(order))
    );
    left.filter(({ order }) => order.kind === 'add').forEach(({ id }) => inboxForSheet.add(id));
    const toAsk = left.filter(({ order }) => SP.needsYes(order));
    toAsk.forEach(({ id, order }) => { inboxAsk = { order, from: [waiting.find(item => item.id === id).source] }; });
    if (!done.length && !toAsk.length) return;
    const ids = new Set(done.concat(toAsk).map(({ id }) => id));
    const changes = done.filter(({ did }) => did);
    if (changes.length) {
      const before = inboxThings || { did: [], from: [], undo: [] };
      inboxThings = {
        did: before.did.concat(changes.map(({ did }) => did)),
        from: before.from.concat(waiting.filter(({ id }) => changes.some(entry => entry.id === id)).map(({ source }) => source)),
        undo: undo ? [undo].concat(before.undo) : before.undo // si torna indietro dall'ultima
      };
    }
    markInboxDone(waiting.map(({ id }) => id).filter(id => ids.has(id)));
    const asked = done.find(({ order }) => order.kind === 'ask');
    if (asked) showFocus(asked.order.list);
  }

  /** L'avviso di quello che ha fatto takeThings(), e poi quello che chiede: dopo l'ultima frase in coda, e dopo l'avviso che c'è già. */
  function tellThings() {
    if (!(inboxThings || inboxAsk) || inboxShowing || remote.inbox.length || document.querySelector('dialog[open]') || els.toast.classList.contains('is-visible')) return;
    const says = (from, text) => Aura.assistant.fromPrefix(Aura.assistant.inboxOrigin(from)) + text;
    if (!inboxThings) {
      const { order, from } = inboxAsk;
      inboxAsk = null;
      if (!LS.find(state.lists, order.list)) return;
      const onAction = () => {
        const { did, saved, undo } = checklistCtl.obey(order);
        if (saved) showToast(utils.capitalize(SP.noticeText([did], state.lists)), undo ? { action: 'Annulla', duration: 7000, onAction: undo } : {});
      };
      showToast(says(from, SP.noticeAskText(order, state.lists)), { action: 'Svuota', duration: 10000, onAction });
      return;
    }
    const { did, from, undo } = inboxThings;
    inboxThings = null;
    const text = says(from, SP.noticeText(did, state.lists));
    const unsure = [].concat(...did.map(({ which }) => which))[0]; // «ho preso lo yogurt», e ce ne sono due: si sceglie nella lista
    if (undo.length) showToast(text, { action: 'Annulla', duration: 7000, onAction: () => undo.forEach(back => back()) });
    else if (unsure) showToast(text, { action: 'Mostra', duration: 7000, onAction: () => showTask(unsure.ids[0]) });
    else showToast(text, { duration: 5000 });
  }

  /**
   * Le frasi in coda, se non c'è già un foglio aperto. Quelle sulle cose da spuntare si fanno subito (takeThings). Le altre
   * con l'assistente acceso (e internet) passano prima da lui; quelle che non gestisce, e tutte con l'assistente spento, si
   * aprono una alla volta nel foglio "Nuova attività"; quelle della vacanza nel loro. Per ultime le domande sull'app, nella
   * guida: così «Mostrami» porta a vedere una cosa e nessun foglio la copre. Con più domande la seconda aspetta che se ne vada
   * l'avviso di «Mostrami».
   */
  function showNextInboxItem() {
    if (inboxShowing || inboxAsked || !remote.inbox.length || toastKind === 'guide' || document.querySelector('dialog[open]')) return;
    takeThings();
    if (!remote.inbox.length) {
      tellThings();
      return;
    }
    if (assistantCtl.takesSiri()) {
      // Una frase con «ogni …» si apre nel foglio, dove la ripetizione si capisce: l'assistente non sa ancora crearle
      // (P-005). E così un'attività nuova con «avvisami un'ora prima» (P-011, passo 11.3): se quell'attività c'è già, l'avviso
      // glielo dà lui. E una con un link, che va nella nota (P-010, passo 10.4): l'indirizzo non va all'IA.
      remote.inbox.forEach(item => {
        if (inboxForSheet.has(item.id)) return;
        const said = nlp.parseTaskText(item.text, new Date(), { lists: state.lists });
        const alertForNew = said.alert && said.title && !assistantCtl.knowsAlert(item);
        if (PH.hasLink(item.text) || said.repeat || alertForNew) inboxForSheet.add(item.id);
      });
      const items = remote.inbox.filter(item => !inboxForSheet.has(item.id) && !hasOwnSheet(item));
      if (items.length && document.readyState !== 'complete') {
        // Le richieste all'IA partono dopo il caricamento: il primo disegno resta senza attese.
        window.addEventListener('load', () => setTimeout(showNextInboxItem, 0), { once: true });
        return;
      }
      if (items.length) {
        inboxShowing = ASSISTANT_BUSY;
        assistantCtl.handleSiri(items, inboxThings).then(outcome => {
          inboxShowing = null;
          outcome.fallback.forEach(id => inboxForSheet.add(id));
          markInboxDone(outcome.done);
          if (outcome.told) inboxThings = null; // l'ha già detto insieme al suo
          setTimeout(remote.inbox.length ? showNextInboxItem : tellThings, 250);
        }, () => {
          inboxShowing = null;
          items.forEach(item => inboxForSheet.add(item.id)); // errore imprevisto: il foglio di sempre
          setTimeout(showNextInboxItem, 250);
        });
        return;
      }
    }
    const item = remote.inbox.find(each => !isQuestion(each)) || remote.inbox[0];
    const total = inboxShown + remote.inbox.length;
    const label = R.inboxLabel(item, inboxShown + 1, total, Date.now()); // «Da Siri», «Da Claude · 1 di 3»
    const openInSheet = () => {
      inboxShowing = item.id;
      openAddSheet(item.text, label, null, null, R.saidAt(item, Date.now()));
    };
    if (isVacation(item)) {
      inboxAsked = item.id;
      const add = () => {
        inboxAsked = null;
        openInSheet();
      };
      if (vacationCtl.hear(item.text, R.saidAt(item, Date.now()), { text: item.text, label, add })) return;
      inboxAsked = null;
      inboxSeen(item.id); // «sono tornato»: già fatto, lo dice l'avviso
      setTimeout(remote.inbox.length ? showNextInboxItem : tellThings, 250);
      return;
    }
    if (!isQuestion(item)) {
      openInSheet();
      return;
    }
    inboxAsked = item.id;
    guideCtl.open({ query: guideCtl.read(item.text).all ? '' : item.text, asked: { label, add: openInSheet } });
  }

  /** Una frase della casella si è vista: esce dalla coda. */
  function inboxSeen(id) {
    if (!remote.inbox.some(item => item.id === id)) return;
    inboxShown++;
    inboxForSheet.delete(id);
    markInboxDone([id]);
  }

  /** Frasi gestite: escono dalla coda e restano tra quelle già viste, così il server non le ridà. */
  function markInboxDone(ids) {
    if (!ids.length) return;
    const set = new Set(ids);
    remote.inbox = remote.inbox.filter(item => !set.has(item.id));
    remote.done = ids.concat(remote.done.filter(id => !set.has(id))).slice(0, 100);
    saveRemote();
  }

  /**
   * Dopo la chiusura di un foglio: la frase mostrata è fatta (aggiunta o annullata), poi tocca alla prossima.
   * Dopo una modifica, il focus torna sulla card, o sulla riga dell'abitudine che l'aveva aperta (utile da tastiera e con
   * il lettore di schermo).
   */
  function onSheetClosed(dialog) {
    if (els.toast.parentNode === dialog) document.body.appendChild(els.toast); // l'avviso resta, nella pagina
    if (updates.ready) setTimeout(offerUpdate, 400); // l'avviso della versione nuova, se nel frattempo è pronta
    setTimeout(offerNews, 400);
    if (dialog === els.addSheet && draftCtl) draftCtl.closed(); // chiuso senza salvare: l'avviso con «Riprendi»
    if (sendCtl) sendCtl.sheetClosed(dialog);
    if (assistantCtl) assistantCtl.sheetClosed(dialog);
    if (settingsCtl) settingsCtl.sync(); // tornando a «Impostazioni» da un altro foglio, le righe sono aggiornate
    if (avatarCtl && activeTab === 'focus') avatarCtl.shown(); // senza fogli sopra, la riga con il volto si vede
    if (dialog === els.addSheet && focusAfterEdit) {
      const card = cardOf(focusAfterEdit);
      const button = card ? card.querySelector('.task__edit') : habitsCtl && habitsCtl.rowOf(focusAfterEdit);
      focusAfterEdit = null;
      // Finita in un'altra scheda (per esempio saltata a lunedì, da Focus): il focus resta nella pagina, all'inizio,
      // invece di perdersi; l'avviso dice dove è andata
      if (button && button.getClientRects().length) button.focus({ preventScroll: true });
      else els.main.focus({ preventScroll: true });
    }
    if (dialog === els.addSheet && inboxShowing && inboxShowing !== ASSISTANT_BUSY) {
      const id = inboxShowing;
      inboxShowing = null;
      inboxSeen(id);
    }
    if (inboxAsked && !guideCtl.host() && !vacationCtl.isOpen()) {
      const id = inboxAsked;
      inboxAsked = null;
      inboxSeen(id);
    }
    if (!remote.inbox.length) {
      inboxShown = 0;
      setTimeout(tellThings, 250);
      return;
    }
    // Sempre con un timer (anche con "Riduci movimento"): prima arriva l'evento "close" del foglio appena chiuso.
    setTimeout(showNextInboxItem, 250);
  }

  /* ---------- Promemoria (notifiche push) ---------- */

  let syncTimer = null;
  let syncChain = Promise.resolve();

  /** Dopo ogni modifica: l'elenco va al server dopo 2 secondi (le modifiche vicine si sommano). Spenti: nulla. */
  function scheduleReminderSync() {
    if (!remote.reminders.enabled) return;
    clearTimeout(syncTimer);
    syncTimer = setTimeout(() => syncReminders(false), 2000);
  }

  /** Manda l'elenco dei promemoria se è cambiato da quello già confermato. Un invio alla volta, nell'ordine. */
  function syncReminders(force) {
    syncChain = syncChain.then(() => sendReminders(force)).catch(() => {});
    return syncChain;
  }

  /** Le scelte che servono agli avvisi delle scadenze (Aura.dueNotice; P-021, passo 21.1). */
  const dueOptions = () => ({ time: DN.timeOf(remote.reminders), morning: remote.reminders.morning || null, now: Date.now() });

  /**
   * L'elenco dei promemoria di adesso, e quanti avvisi restano fuori per i limiti del server (Aura.reminders.planReminders).
   * Con il focus in corso c'è anche la sua fine (fase 2b delle tre modalità), con il buongiorno acceso l'ora di ogni mattina
   * con qualcosa da fare (P-011, passo 11.4), e gli avvisi delle scadenze.
   */
  function reminderPlan() {
    const now = Date.now();
    const { lead, end, morning } = remote.reminders;
    const focus = focusCtl ? focusCtl.getSession() : null;
    const mornings = morning ? MO.notices(state.tasks, { now, time: morning, vacations: V.listOf(state.stats) }) : [];
    return RM.planReminders(state.tasks, { lead, now, focus, end: end === true, mornings, dues: DN.notices(state.tasks, dueOptions()) });
  }

  /**
   * Accende il buongiorno a quest'ora ('HH:MM'), o lo spegne (null). Toccato una volta, Aura non chiede più se lo si vuole.
   * Con i promemoria attivi il server riceve subito le nuove ore.
   */
  function setMorning(time) {
    if (time) remote.reminders.morning = time;
    else delete remote.reminders.morning;
    remote.reminders.morningAsked = true;
    saveRemote();
    syncRemoteUI();
    syncReminders(false);
  }

  async function sendReminders(force) {
    if (!remote.reminders.enabled || !remote.code || R.availability() !== 'ok' || navigator.onLine === false) return;
    const { list } = reminderPlan();
    const key = RM.listKey(list);
    if (!force && key === remote.sent.key) return;
    const result = await withDevice(code => R.api.putReminders(code, list));
    if (result.ok) {
      remote.sent.key = key;
      saveRemote();
    }
  }

  /**
   * Il focus è cambiato (js/ui-focus.js): iniziato, in pausa, ripreso, «+5 min», chiuso, oppure il tempo è finito con
   * Aura davanti. L'elenco va subito al server, con la fine nuova o senza; le notifiche della fine già arrivate si tolgono,
   * perché adesso il focus si vede nell'app.
   */
  function onFocusChange() {
    syncReminders(false); // con i promemoria spenti non fa nulla
    closeFocusNotices();
  }

  const FOCUS_TAG = 'aura-' + RM.FOCUS_PREFIX; // il tag che il server dà alla notifica della fine (server/src/index.js)

  async function closeFocusNotices() {
    if (!('serviceWorker' in navigator) || !('Notification' in window) || Notification.permission !== 'granted') return;
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      if (!reg || typeof reg.getNotifications !== 'function') return;
      (await reg.getNotifications()).forEach(notice => {
        if (typeof notice.tag === 'string' && notice.tag.startsWith(FOCUS_TAG)) notice.close();
      });
    } catch (err) {
      // Restano nel Centro Notifiche: si tolgono a mano, come le altre.
    }
  }

  /**
   * Controlla che il server abbia la sottoscrizione giusta e la ripara se serve: browser che l'ha cambiata,
   * chiavi del server cambiate, server che l'ha persa, o un giorno passato dall'ultima conferma.
   * Restituisce true se la sottoscrizione è stata rimandata.
   */
  async function refreshPush({ force = false } = {}) {
    if (!R.pushSupport().ok) return false; // permesso tolto: lo dice il foglio
    const reg = await R.registration();
    if (!reg) return false;
    let subscription = await R.currentSubscription(reg);
    const due = force || !subscription || subscription.endpoint !== remote.sent.endpoint ||
      Date.now() - remote.sent.at > utils.DAY_MS;
    if (!due) {
      await syncReminders(false);
      return false;
    }
    const key = (await fetchServerKey()) || remote.vapidKey;
    if (!key) return false;
    if ((!subscription || key !== remote.vapidKey) && Notification.permission === 'granted') {
      try {
        subscription = await R.subscribe(reg, key);
      } catch (err) {
        subscription = null;
      }
    }
    if (!subscription) return false;
    try {
      await sendSubscription(subscription, key);
    } catch (err) {
      return false;
    }
    await syncReminders(true);
    return true;
  }

  let refreshing = false;

  /**
   * All'avvio, al ritorno nell'app e quando torna internet: casella di Siri e promemoria; all'avvio e quando torna
   * internet anche lo stato di Claude. Senza codice non fa nulla.
   */
  async function refreshRemote({ force = false } = {}) {
    if (refreshing || !remote.code || R.availability() !== 'ok' || navigator.onLine === false) return;
    refreshing = true;
    try {
      await checkInbox({ force });
      if (remote.reminders.enabled) await refreshPush();
      else if (remote.sent.endpoint) await forgetServerSubscription(); // spegnimento che non era arrivato al server
      if (force && claudeCtl) await claudeCtl.refresh(); // all'avvio e quando torna internet: Claude è collegato?
    } catch (err) {
      // Problemi di rete: si riprova alla prossima occasione.
    } finally {
      refreshing = false;
    }
  }

  /**
   * Da «Mostra», da «Cerca» o dalla notifica (con showReminder): apre la scheda in cui l'attività si vede, la evidenzia e
   * la porta in vista. Se si vede già nella scheda aperta resta lì; altrimenti in ritardo, oggi e senza data → Focus;
   * un giorno futuro → Agenda (sul computer, con «Settimana», alla sua settimana); completata → Motivazione. Se è scelta una
   * lista in cui non c'è, Focus e Agenda tornano a «Tutte».
   */
  function showTask(id) {
    if (yearCtl.host()) closeAllSheets();
    const task = id ? state.tasks.find(item => item.id === id) : null;
    if (!task) {
      const thing = id ? CK.find(state.items, id) : null; // una cosa da spuntare: la sua lista in Focus, e la riga in vista
      if (!thing) return;
      showFocus(thing.list);
      checklistCtl.reveal(id);
      return;
    }
    const today = utils.todayISO();
    if (!isVisibleIn(task, activeTab, today)) showTab(T.tabOf(task, today), { animate: false });
    if (activeTab !== 'motivation') showListOf(task);
    if (activeTab === 'agenda' && agendaCtl) agendaCtl.aimAt(task);
    highlighted.add(task.id);
    if (activeTab === 'motivation' && historyCtl) historyCtl.openTo(task.id); // «Completate» si apre sul suo giorno
    render();
    revealTask(task.id);
  }

  /**
   * Dalla notifica di un promemoria (`?task=` o messaggio `open-task`): l'id è quello del promemoria (RM.reminderId),
   * di solito l'id dell'attività, a volte la sua impronta. RM.taskOfReminder ritrova l'attività.
   */
  function showReminder(id) {
    const task = RM.taskOfReminder(state.tasks, id);
    if (task) showTask(task.id);
  }

  /**
   * Dalla notifica del buongiorno (`?open=today` o messaggio `open-day`): la giornata, cioè la scheda Focus dall'inizio, con
   * tutte le liste, perché la notifica le conta tutte.
   */
  const showDay = () => showFocus(null);

  /* ---------- Fascia sotto la barra di stato (iPhone, app installata) ---------- */

  let scrimThreshold = 0;
  let scrimVisible = false;

  function measureHero() {
    scrimThreshold = els.hero.offsetHeight - els.scrim.offsetHeight - 8;
    updateScrim();
  }

  /**
   * Numeri di oggi (Da fare, Tempo, Fatte oggi): in una riga se etichette e valori ci stanno interi, altrimenti su due
   * righe (.is-stacked), mai con l'etichetta accorciata. Conta la larghezza naturale di etichette e valori, la stessa
   * nei due modi, quindi la scelta non va avanti e indietro. Se neanche così ci stanno (schermo stretto, testo molto
   * grande e spaziato), l'ultimo riquadro va sotto (.is-wrapped) invece di uscire dallo schermo. Gira da un
   * ResizeObserver sulla riga e sui valori: dopo il layout e prima che la pagina si disegni, senza letture forzate
   * dentro render().
   */
  function fitStats() {
    const row = els.statsRow;
    if (!row || !row.clientWidth) return; // nascosta: si misura quando si vede
    const items = row.children;
    let need = (items.length - 1) * (parseFloat(getComputedStyle(row).columnGap) || 0);
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      const cs = getComputedStyle(item);
      need += item.querySelector('.stat__label').scrollWidth + item.querySelector('.stat__value').scrollWidth
        + (parseFloat(cs.columnGap) || 0) + parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight)
        + parseFloat(cs.borderLeftWidth) + parseFloat(cs.borderRightWidth)
        + 1; // scrollWidth è arrotondato: un pixel di margine per riquadro
    }
    const stacked = need > row.clientWidth;
    if (!stacked && !row.classList.contains('is-stacked')) return;
    const before = row.className;
    row.classList.toggle('is-stacked', stacked);
    row.classList.remove('is-wrapped');
    row.classList.toggle('is-wrapped', stacked && row.scrollWidth > row.clientWidth);
    if (row.className !== before) measureHero(); // l'intestazione cambia altezza: la fascia della barra di stato va rimisurata
  }

  function watchStats() {
    if (!els.statsRow) return;
    if (typeof ResizeObserver !== 'function') {
      fitStats();
      window.addEventListener('resize', fitStats);
      return;
    }
    fitStats(); // subito, prima che si misuri l'intestazione all'apertura
    const observer = new ResizeObserver(fitStats);
    observer.observe(els.statsRow);
    els.statsRow.querySelectorAll('.stat__value').forEach(value => observer.observe(value)); // i numeri cambiano larghezza
  }

  function updateScrim() {
    const visible = els.scrim.offsetHeight > 0 && window.scrollY > scrimThreshold;
    if (visible === scrimVisible) return;
    scrimVisible = visible;
    els.scrim.classList.toggle('is-visible', visible);
  }

  /* ---------- Quello che arriva con l'indirizzo: link, notifiche, «Condividi», scorciatoie dell'icona ---------- */

  /**
   * ?add=testo apre "Nuova attività" già compilato; ?task=id evidenzia l'attività di una notifica; ?title=, ?text= e ?url=
   * arrivano da «Condividi» di un'altra app, ?open=search e ?open=agenda dalle scorciatoie dell'icona (share_target e
   * shortcuts nel manifest; P-010, passo 10.4). I parametri spariscono dall'indirizzo.
   */
  function takeLink() {
    const given = {};
    try {
      const params = new URLSearchParams(location.search);
      ['add', 'task', 'open', 'title', 'text', 'url'].forEach(name => {
        if (params.has(name)) given[name] = params.get(name);
        params.delete(name);
      });
      if (!Object.keys(given).length) return null;
      const query = params.toString();
      // Così ricaricando la pagina il foglio non si riapre.
      history.replaceState(history.state, '', location.pathname + (query ? '?' + query : '') + location.hash);
    } catch (err) {
      // Da file:// alcuni browser non permettono di cambiare l'indirizzo: il foglio si apre lo stesso.
    }
    return given;
  }

  function openLink({ add, task, open, title, text, url }) {
    if (task) showReminder(task);
    if (open === 'agenda') showTab('agenda');
    if (open === 'today') showDay();
    if (open === 'search') searchCtl.open();
    if (add !== undefined) openShared({ text: add });
    else if ([title, text, url].some(value => value !== undefined)) openShared({ title, text, url }, 'Condiviso da un\'altra app');
  }

  /* ---------- Service worker (uso offline) ---------- */

  function registerServiceWorker() {
    const secure = location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1';
    if (!('serviceWorker' in navigator) || !secure) return; // da file:// non si può: va bene così
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('sw.js').then(checkAtStart).catch(() => {
        // Senza service worker l'app funziona lo stesso, solo non offline.
      });
    });
    navigator.serviceWorker.addEventListener('controllerchange', checkStale);
  }

  /*
   * La versione nuova. La pagina arriva dalla copia sul dispositivo, e su iPhone tornando nell'app non si ricarica: può
   * essere di prima. All'apertura e tornando nell'app, al massimo una volta al minuto, si chiede al browser se sw.js è
   * cambiato. Il service worker nuovo scarica i file e prende il posto del vecchio da solo. Quando comanda e i suoi file
   * sono più nuovi della pagina (isOld), Aura si ricarica da sola se nessuno la sta usando (U.canReload); altrimenti
   * l'avviso propone «Aggiorna». Mai sopra un foglio aperto (si perderebbe quello che c'è scritto) né sopra un altro avviso
   * (il suo «Annulla»). Lo stato sta in `updates`, dichiarato con gli avvisi. Quello che succede se arriva mentre la pagina
   * si carica è all'inizio di questo file («Una versione sola»).
   */

  /**
   * All'apertura si chiede subito al browser se sw.js è cambiato: il browser lo chiederebbe da solo aprendo la pagina,
   * ma non sempre (Chromium non lo fa a ogni apertura). Il prossimo controllo, tornando nell'app, tra almeno un minuto;
   * se resta aperta e non se ne esce mai, tra un'ora.
   */
  function checkAtStart(registration) {
    updates.checkedAt = Date.now();
    remindWaiting(registration);
    if (registration && registration.active) registration.update().catch(() => {});
    checkStale();
  }

  /**
   * Un service worker nuovo, appena installato, prende il comando da solo (skipWaiting in sw.js). Ogni tanto Chromium lo lascia in
   * attesa, e la versione nuova arriverebbe solo all'apertura dopo: allora glielo si ricorda.
   */
  function remindWaiting(registration) {
    const remind = () => {
      if (registration.waiting) registration.waiting.postMessage({ type: 'take-over' });
    };
    remind(); // rimasto lì da un'altra volta
    registration.addEventListener('updatefound', () => {
      const worker = registration.installing;
      if (worker) worker.addEventListener('statechange', () => { if (worker.state === 'installed') setTimeout(remind, 1000); });
    });
  }

  async function checkForUpdate() {
    if (!('serviceWorker' in navigator) || updates.ready) return;
    const now = Date.now();
    if (!U.shouldCheck(now, updates.checkedAt)) return;
    updates.checkedAt = now;
    try {
      const registration = await navigator.serviceWorker.getRegistration();
      if (registration && registration.active) await registration.update(); // senza un attivo: la prima installazione
    } catch (err) {
      // Senza rete, o con il sito che non risponde: si riprova al prossimo ritorno nell'app.
    }
    checkStale(); // anche senza rete: il service worker nuovo può essere arrivato prima
  }

  /** Se i file del service worker che comanda sono più nuovi della pagina, la versione nuova è pronta. */
  async function checkStale() {
    if (updates.ready || !(await isOld()) || updates.ready) return;
    updateReady();
  }

  /** true se il service worker che comanda ha i file di una versione più nuova della pagina. */
  async function isOld() {
    if (!('caches' in window) || !('serviceWorker' in navigator)) return false;
    try {
      await whenActivated();
      return U.isStale(page.version, await caches.keys());
    } catch (err) {
      return false; // senza accesso alle cache, per esempio in navigazione privata
    }
  }

  /**
   * Un service worker nuovo comanda la pagina già mentre si attiva, e le cache vecchie le cancella subito dopo (sw.js,
   * «activate»): prima di guardarle si aspetta che abbia finito.
   */
  function whenActivated() {
    const worker = navigator.serviceWorker.controller;
    if (!worker || worker.state === 'activated') return Promise.resolve();
    return new Promise(resolve => {
      worker.addEventListener('statechange', function onState() {
        if (worker.state !== 'activated' && worker.state !== 'redundant') return;
        worker.removeEventListener('statechange', onState);
        resolve();
      });
    });
  }

  /**
   * Ricarica la pagina, con i parametri `query` nell'indirizzo; la scheda la ricorda rememberTab(), uscendo. Mai due volte in un
   * minuto: allora restituisce false, e resta l'avviso con «Aggiorna».
   */
  function reopen(query = location.search) {
    const now = Date.now();
    try {
      if (!U.canReopen(now, Number(sessionStorage.getItem(REOPENED_KEY)))) return false;
      sessionStorage.setItem(REOPENED_KEY, String(now));
      if (query !== location.search) history.replaceState(history.state, '', location.pathname + query + location.hash);
    } catch (err) {
      return false; // senza sessionStorage non si sa se è già successo
    }
    location.reload();
    return true;
  }

  function updateReady() {
    updates.ready = true;
    if (!updateAlone()) offerUpdate();
  }

  /** Passa da sola alla versione nuova, se è pronta e nessuno sta usando Aura (U.canReload). Restituisce true se lo fa. */
  function updateAlone() {
    if (!updates.ready) return false;
    const alone = U.canReload({
      openedAt: updates.openedAt,
      touchedAt: updates.touchedAt,
      now: Date.now(),
      // Un foglio aperto, una cosa scritta a metà, o un focus in corso, che può avere il suo suono
      busy: Boolean(document.querySelector('dialog[open]') || byId('tick-field').value.trim() || (focusCtl && focusCtl.getSession())),
      toastShown: els.toast.classList.contains('is-visible')
    });
    return alone && reopen();
  }

  /** L'avviso con «Aggiorna», se si può adesso (U.canOffer). Dietro un altro avviso aspetta che sparisca. */
  function offerUpdate() {
    clearTimeout(updates.retry);
    if (toastKind === 'update') return; // si vede già
    const toastShown = els.toast.classList.contains('is-visible');
    const now = Date.now();
    const can = U.canOffer({
      ready: updates.ready,
      visible: document.visibilityState === 'visible',
      sheetOpen: Boolean(document.querySelector('dialog[open]')),
      toastShown,
      now,
      offeredAt: updates.offeredAt
    });
    if (!can) {
      if (toastShown && updates.ready) updates.retry = setTimeout(offerUpdate, 2000);
      return;
    }
    updates.offeredAt = now;
    showToast('C\'è una versione nuova di Aura', { kind: 'update', action: 'Aggiorna', duration: 8000, onAction: () => location.reload() });
  }

  /** Un altro avviso ha coperto quello della versione nuova prima del suo tempo: torna quando l'altro sparisce. */
  function updateCovered() {
    updates.offeredAt = 0;
    clearTimeout(updates.retry);
    updates.retry = setTimeout(offerUpdate, 2000);
  }

  /* ---------- Le novità (P-017, passo 17.3) ---------- */

  const VERSION = U.versionNumber(U.VERSION);
  const NEWS_AFTER_MS = 1500; // aprendo Aura: prima si vede che cosa c'è da fare

  function setNews(change) {
    setPrefs({ news: { ...prefs.news, ...change } });
  }

  /**
   * Che cosa ha portato la versione nuova: un avviso solo, una volta, con «Guarda», che apre «Novità» nella guida. Quando
   * si vede la pagina e non sta succedendo altro: nessun foglio, nessun focus, nessun avviso, nessuna frase di Siri che
   * aspetta. Se no aspetta: lo richiamano un foglio o un avviso che se ne va, e il ritorno nell'app.
   */
  function offerNews() {
    if (toastKind || els.toast.classList.contains('is-visible') || document.visibilityState !== 'visible') return;
    if (document.querySelector('dialog[open]') || remote.inbox.length || updates.ready) return;
    const news = guideCtl.untold();
    if (!news.length) return;
    showToast(NW.notice(news), { kind: 'news', action: 'Guarda', duration: 10000, onAction: () => guideCtl.open({ news: true }) });
  }

  /* ---------- Eventi ---------- */

  els.main.addEventListener('change', event => {
    const checkbox = event.target.closest('.check__input');
    if (!checkbox) return;
    const node = checkbox.closest('.task'); // una cosa da spuntare no: ci pensa js/ui-checklist.js
    if (node) onToggle(node.dataset.id, checkbox.checked, node);
  });

  els.main.addEventListener('click', event => {
    const button = event.target.closest('[data-action]');
    if (!button) return;
    const node = button.closest('.task');
    if (button.dataset.action === 'delete') fromCard(node.dataset.id, '.task__delete', onDelete);
    else if (button.dataset.action === 'later') fromCard(node.dataset.id, '.task__later', onLater);
    else if (button.dataset.action === 'edit') openEditSheet(node.dataset.id);
    else if (button.dataset.action === 'steps') stepsCtl.open(node.dataset.id, { from: 'card' });
    else if (button.dataset.action === 'list') showFocus(LS.idOf(state.tasks.find(task => task.id === node.dataset.id)));
  });
  els.editFocus.addEventListener('pointerdown', () => focusCtl.prepareAudio()); // l'audio si prepara mentre il dito è ancora giù
  els.editFocus.addEventListener('click', onFocusFromEdit);
  els.editDelete.addEventListener('click', onDeleteFromEdit);
  els.editAgain.addEventListener('click', onAgainFromEdit);
  els.editSend.addEventListener('click', onSendFromEdit);
  els.editCopy.firstElementChild.addEventListener('click', onCopyFromEdit);
  els.focusSend.firstElementChild.addEventListener('click', sendList);
  els.repeatSkip.addEventListener('click', onSkipFromEdit);
  els.repeatChips.addEventListener('click', event => {
    const chip = event.target.closest('[data-repeat]');
    if (chip) pickRepeat(chip.dataset.repeat);
  });
  Aura.hold.repeatOnHold(els.repeatPace, '[data-pace]', button => stepPace(Number(button.dataset.pace)));
  els.repeatDays.addEventListener('click', event => {
    const button = event.target.closest('[data-day]');
    if (button) toggleRepeatDay(Number(button.dataset.day));
  });
  els.leadChips.addEventListener('click', event => {
    const chip = event.target.closest('[data-lead]');
    if (chip) pickLead(chip.dataset.lead === '' ? null : Number(chip.dataset.lead));
  });
  els.alertsChips.addEventListener('click', event => {
    const chip = event.target.closest('[data-alerts]');
    if (chip) pickAlerts(Number(chip.dataset.alerts));
  });

  // Barra delle schede: un tocco sulla scheda già aperta torna in cima.
  els.tabbar.addEventListener('click', event => {
    const button = event.target.closest('[data-tab]');
    if (!button) return;
    if (button.dataset.tab !== activeTab) showTab(button.dataset.tab);
    else window.scrollTo({ top: 0, behavior: reducedMotion.matches ? 'auto' : 'smooth' });
  });
  els.miniRewards.addEventListener('click', () => showTab('motivation'));
  els.emptyAgendaLink.addEventListener('click', () => showTab('agenda'));

  // «Completate oggi» (Focus) e «Completate» (Motivazione) si aprono e si chiudono morbide: il contenuto entra (o esce)
  // come un blocco unico e il fondo pagina scivola. Le card di «Completate» si costruiscono adesso, prima di entrare.
  [els.completed, els.history].forEach(details => {
    details.querySelector('summary').addEventListener('click', event => {
      event.preventDefault();
      const before = M.snapshot(els.main);
      details.open = !details.open;
      if (details === els.history && details.open) historyCtl.draw();
      M.play(els.main, before, { enterFrom: 'above', exit: 'up', toCollapsed: false });
    });
  });

  // Dall'Agenda «Nuova attività» propone il giorno scelto nel calendario (mai un giorno passato).
  els.addButton.addEventListener('click', () => {
    if (addsHere()) checklistCtl.focusField();
    else openAddSheet(null, null, activeTab === 'agenda' && agendaCtl ? agendaCtl.addPreset() : null);
  });
  els.form.addEventListener('submit', onSubmit);
  ['input', 'change', 'click'].forEach(type => els.form.addEventListener(type, syncTickHint)); // dopo chi cambia i campi, che sta più dentro

  els.title.addEventListener('input', () => {
    setError('title', null);
    stepsSplit.sync(); // «Dividi in passi» c'è solo con un titolo scritto
    recall.typed();
  });
  els.duration.addEventListener('input', onDurationPicked);
  els.durationChips.addEventListener('click', event => {
    const chip = event.target.closest('[data-minutes]');
    if (!chip) return;
    els.duration.value = chip.dataset.minutes;
    onDurationPicked();
  });
  els.form.querySelectorAll('[data-step]').forEach(button => {
    button.addEventListener('click', () => stepDuration(Number(button.dataset.step)));
  });
  els.form.addEventListener('change', event => {
    if (event.target.name !== 'energy') return;
    recall.own('energy');
    pickEnergy(event.target.value);
  });
  els.dateChips.addEventListener('click', event => {
    const chip = event.target.closest('[data-date]');
    if (chip) pickDatePreset(chip.dataset.date);
  });
  els.dateInput.addEventListener('input', () => {
    dayFromTime = false; // da qui in poi il giorno è quello scelto
    syncDate();
    setError('date', null);
  });
  els.dateInput.addEventListener('change', syncDate);
  els.timeInput.addEventListener('input', onTimeInput);
  els.timeInput.addEventListener('change', onTimeInput);
  els.timeClear.addEventListener('click', event => {
    els.timeInput.value = '';
    onTimeInput();
    // La × sparisce: con la tastiera (detail 0) il fuoco passa all'ora. Con un tocco no: l'iPhone aprirebbe la rotella
    if (event.detail === 0) els.timeInput.focus();
  });

  els.phrase.addEventListener('input', applyPhrase);
  [els.phrase, els.title].forEach(input => input.addEventListener('paste', onPasteList));
  byId('many-open').addEventListener('click', () => openMany());
  els.phraseVacation.addEventListener('click', phraseToVacation);
  // Una modifica fatta a mano diventa la nuova base: la frase non la riporta indietro.
  const forgetPhraseBase = event => {
    if (event.target !== els.phrase) phraseBase = null;
  };
  els.form.addEventListener('input', forgetPhraseBase);
  els.form.addEventListener('change', forgetPhraseBase);
  els.form.addEventListener('click', event => {
    const button = event.target.closest('button');
    // Aprire una riga o «Più attività» per guardarle, chiudere il foglio e riprendere una bozza non sono modifiche, e un titolo
    // già usato completa la frase
    if (button && !button.matches('.fold__button, .used, #many-open, #phrase-vacation, .draft > button, [data-close]')) phraseBase = null;
  });
  // Il titolo, i passi, il giorno, l'ora, la ripetizione e gli avvisi pesano con la nota: l'avviso «troppo grande» li segue
  ['input', 'change', 'click'].forEach(type => els.form.addEventListener(type, event => {
    if (event.target !== els.noteInput) noteField.check();
    draftCtl.touched();
  }));

  els.remoteButton.addEventListener('click', () => openRemoteSheet());
  els.reminderOn.addEventListener('click', onEnableReminders);
  els.reminderOff.addEventListener('click', onDisableReminders);
  els.reminderTest.addEventListener('click', onTestPush);
  els.reminderLeads.addEventListener('click', event => {
    const chip = event.target.closest('[data-lead]');
    if (!chip) return;
    remote.reminders.lead = Number(chip.dataset.lead);
    saveRemote();
    syncRemoteUI();
    syncReminders(false); // con i promemoria attivi il server riceve subito i nuovi orari
  });
  els.reminderEnd.addEventListener('change', () => {
    if (els.reminderEnd.checked) remote.reminders.end = true;
    else delete remote.reminders.end;
    saveRemote();
    syncRemoteUI();
    syncReminders(false); // con i promemoria attivi il server riceve subito gli avvisi alla fine, o li toglie
  });
  let lastDue = DN.DUE.time; // spento e riacceso, torna alla stessa ora, come il buongiorno
  els.reminderDue.addEventListener('change', () => {
    lastDue = DN.timeOf(remote.reminders) || lastDue;
    remote.reminders.due = els.reminderDue.checked ? lastDue : false;
    saveRemote();
    syncRemoteUI();
    syncReminders(false);
  });
  els.dueTime.addEventListener('input', () => {
    const { value } = els.dueTime;
    if (!utils.isTime(value) || value === remote.reminders.due) return; // come per il buongiorno, qui sotto
    remote.reminders.due = value;
    saveRemote();
    syncRemoteUI();
    scheduleReminderSync();
  });
  els.dueTime.addEventListener('blur', () => {
    syncRemoteUI();
    syncReminders(false);
  });
  let lastMorning = MO.MORNING.time; // spento e riacceso, il buongiorno torna alla stessa ora
  els.reminderMorning.addEventListener('change', () => {
    if (remote.reminders.morning) lastMorning = remote.reminders.morning;
    setMorning(els.reminderMorning.checked ? lastMorning : null);
  });
  els.morningTime.addEventListener('input', () => {
    const { value } = els.morningTime;
    if (!utils.isTime(value) || value === remote.reminders.morning) return; // vuoto, o a metà scrittura: resta quella di prima
    remote.reminders.morning = value;
    saveRemote();
    syncRemoteUI();
    scheduleReminderSync(); // la rotella dell'iPhone passa da più orari: al server va l'ultimo
  });
  els.morningTime.addEventListener('blur', () => {
    syncRemoteUI();
    syncReminders(false);
  });
  els.siriSetup.addEventListener('click', onSiriSetup);
  els.siriShow.addEventListener('click', () => {
    codeVisible = !codeVisible;
    syncRemoteUI();
  });
  els.siriDetails.addEventListener('click', event => {
    const button = event.target.closest('[data-copy]');
    if (button) onCopy(button);
  });
  els.remoteDisconnect.addEventListener('click', onDisconnect);

  els.backupButton.addEventListener('click', openBackupSheet);
  els.backupExport.addEventListener('click', onExport);
  els.backupImport.addEventListener('click', () => {
    if (!backupBusy) els.backupFile.click(); // l'input (invisibile) sta dentro il foglio, come il link del download
  });
  els.backupFile.addEventListener('change', onImportFile);
  els.backupRestoreButton.addEventListener('click', onRestoreClick);
  els.backupConfirmOk.addEventListener('click', onConfirm);
  els.backupConfirmCancel.addEventListener('click', onConfirmCancel);

  // Tocco su una notifica con l'app già aperta: il service worker chiede di mostrare l'attività.
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.addEventListener('message', event => {
      const data = event.data || {};
      updates.touchedAt = Date.now(); // vale come un tocco: Aura non si ricarica da sola su quello che si è chiesto
      if (data.type === 'open-task') showReminder(data.id);
      if (data.type === 'open-day') showDay();
    });
  }
  // Tornata la connessione: frasi di Siri e promemoria rimasti in sospeso.
  window.addEventListener('online', () => refreshRemote({ force: true }));

  els.toastAction.addEventListener('click', () => {
    const handler = toastHandler;
    hideToast();
    if (handler) handler();
  });
  // Finché il dito o il mouse sono sull'avviso, non sparisce.
  els.toast.addEventListener('pointerenter', () => clearTimeout(toastTimer));
  els.toast.addEventListener('pointerleave', () => {
    if (!els.toast.classList.contains('is-visible')) return;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(hideToast, 2000);
  });

  [els.addSheet, els.remoteSheet, els.backupSheet].forEach(sheet => setupSheet(sheet)); // gli altri in ui-focus.js, ui-assistant.js e ui-settings.js

  // Tornando nell'app (o dopo mezzanotte) "Oggi" e "In ritardo" devono essere giusti, e il primo giorno nascono le sfide.
  // E si guarda se Siri ha lasciato frasi nella casella (solo con un dispositivo collegato).
  // Uscendo, si ricorda la scheda: riaprendo entro 30 minuti si riparte da lì.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') {
      rememberTab();
      syncBadge(); // il numero sull'icona giusto anche per il giorno di adesso, e i testi del buongiorno
      syncMorning();
      return;
    }
    keepToday();
    render();
    refreshRemote();
    if (updateAlone()) return;
    offerUpdate(); // una versione nuova già pronta, con l'avviso passato da almeno 15 minuti
    setTimeout(offerNews, NEWS_AFTER_MS);
    checkForUpdate();
  });
  window.addEventListener('pagehide', rememberTab);
  // Chi tocca, scorre o scrive la sta usando: la versione nuova si propone, e non si prende da sola
  ['pointerdown', 'wheel', 'keydown'].forEach(type => window.addEventListener(type, () => { updates.touchedAt = Date.now(); }, { capture: true, passive: true }));
  setInterval(() => {
    const now = new Date();
    // Giorno nuovo (con le sue sfide), oppure l'ora di un'attività di oggi è appena passata (diventa rossa): si ridisegna.
    const newDay = utils.toISODate(now) !== renderedDay;
    if (newDay) keepToday();
    if (newDay || T.passedCount(state.tasks, now) !== renderedPassed) render();
    else {
      els.greeting.textContent = utils.greeting(now);
      if (assistantCtl) assistantCtl.renderStrip({ animate: true }); // è arrivato il momento di un'attività con l'ora
      if (focusCtl) focusCtl.tickSuggestion();
      if (agendaCtl) agendaCtl.tick(now); // la linea dell'ora in «Con orario», se il giorno scelto è oggi, e in «La tua giornata»
      if (computerCtl) computerCtl.renderFooter(); // «Sincronizzato alle 18:58» diventa «ieri alle 18:58» dopo mezzanotte
      if (challengesCtl) challengesCtl.tick(now); // «Hai tempo fino alle 18» diventa «Entro le 18»
      if (organizeCtl) organizeCtl.tick(); // a foglio aperto, il piano di oggi parte sempre dopo adesso
      if (avatarCtl && activeTab === 'focus') avatarCtl.shown(); // alle 18 la domanda della sera, anche senza un disegno
    }
    if (!updateAlone() && U.shouldCheck(now.getTime(), updates.checkedAt, { check: U.LIMITS.hourly })) checkForUpdate();
  }, 60 * 1000);

  // Dati modificati in un'altra scheda. Se là le sfide non sono al passo (una versione di prima), le porta al passo questa.
  window.addEventListener('storage', event => {
    if (event.key === BN.KEY && binCtl) binCtl.sync();
    if (event.key !== storage.KEY && event.key !== null) return;
    state = storage.load().state;
    keepToday();
    render();
    if (focusCtl) focusCtl.sync();
    syncSteps();
    if (binCtl) binCtl.sync();
  });

  window.addEventListener('scroll', updateScrim, { passive: true });
  window.addEventListener('resize', measureHero);

  /* ---------- Avvio ---------- */

  function setPrefs(change) {
    prefs = storage.sanitizePrefs({ ...prefs, ...change });
    storage.savePrefs(prefs);
    if (change.assistant) syncRemoteBadges(); // testo in fondo alla pagina e pannello di Siri citano l'assistente
  }

  /** Dopo che l'assistente si è acceso o spento da fuori (Scollega e Annulla): striscia, foglio e testi. */
  function syncAfterAssistantChange() {
    syncRemoteBadges();
    if (!assistantCtl) return;
    assistantCtl.syncSheet();
    render();
  }

  /** Lo stato di adesso per le righe di «Impostazioni» (le frasi le scrive Aura.settings.describe). */
  function settingsInfo() {
    const support = R.pushSupport();
    return {
      availability: R.availability(),
      theme: theme.getMode(),
      assistant: prefs.assistant,
      logCount: assistantCtl ? assistantCtl.logCount() : 0,
      reminders: remote.reminders,
      push: support.ok ? null : support.reason,
      connected: Boolean(remote.code),
      claude: claudeCtl ? claudeCtl.state() : { links: null, checking: false },
      account: accountCtl ? accountCtl.state() : { signedIn: false },
      computer: computerCtl ? computerCtl.installInfo() : {},
      listsLabel: LS.summary(state.lists),
      vacation: vacationCtl ? vacationCtl.state() : { text: '', on: false },
      bin: binCtl ? binCtl.count() : 0,
      dataLabel: dataLabel(state),
      news: guideCtl ? NW.fresh(guideCtl.news()).length : 0
    };
  }

  // Le liste (P-013): prime di tutto, perché ogni card mostra la sua. La riga «Lista» del foglio di un'attività, «Le tue
  // liste» dalle Impostazioni e il foglio di una lista. Passano da commitState().
  listsCtl = ListsUI.init({
    getState: () => state,
    commitState,
    showToast,
    openSheet,
    closeSheet,
    setupSheet,
    setAutofocus,
    showPart,
    fold: listFold,
    onPick: () => {
      recall.own('list');
      syncTickHint(); // anche dopo «Nuova lista», che è un altro foglio
    },
    onMade: id => filterCtl.focus(id) // «Nuova lista» della barra laterale: il fuoco va sulla sua riga
  });
  // Una lista alla volta (P-013, passo 13.2): «Tutte» e le liste sotto la striscia di Focus e sotto il calendario; sul
  // computer nella barra laterale. La lista scelta la leggono anche l'Agenda, «Cosa faccio adesso?» e la striscia.
  filterCtl = ListFilterUI.init({
    getState: () => state,
    shown: shownList,
    filters: () => activeTab !== 'motivation',
    isWide: () => computerCtl.isWide(),
    choose: chooseList,
    showAll: showAllLists,
    newList: () => listsCtl.openList(null),
    openLists: () => listsCtl.open()
  });
  // Le liste da spuntare (P-016, passo 16.1): in Focus il campo e le cose della lista scelta, o una card per ogni lista; il
  // foglio di una cosa. Passano da commitState().
  checklistCtl = ChecklistUI.init({
    getState: () => state,
    commitState,
    shown: shownList,
    choose: chooseList,
    root: els.main,
    requestPersistence: storage.requestPersistence,
    showToast,
    vibrate,
    openSheet,
    closeSheet,
    setupSheet,
    setAutofocus,
    showPart
  });
  // I fogli «Cosa faccio adesso?»/«Aura», Focus e «Assistente» si preparano prima del primo disegno: la striscia la
  // scrive js/ui-assistant.js. Nessuna richiesta di rete qui: la proposta dell'IA parte dopo il caricamento.
  focusCtl = FocusUI.init({
    getState: () => state,
    proposalList,
    commit,
    completeTask,
    openSheet,
    closeSheet,
    setupSheet,
    setAutofocus,
    showToast,
    vibrate,
    getPrefs: () => prefs,
    setPrefs,
    onSuggestOpening: () => { if (assistantCtl) assistantCtl.sheetOpening(); },
    // I suoni del focus (js/ui-sound.js): suonano mentre il focus conta il tempo; scelgono la sessione audio prima dello
    // sblocco e partono appena l'audio è sbloccato; con il menu «Suono» aperto, Esc chiude il menu.
    onRunning: running => { if (soundCtl) soundCtl.sync(running); },
    beforeAudio: () => { if (soundCtl) soundCtl.beforeAudio(); },
    onAudioUnlocked: () => { if (soundCtl) soundCtl.refresh(); },
    onCancel: () => Boolean(soundCtl) && soundCtl.closeMenu(),
    onFocusChange, // con i promemoria attivi, la fine del focus va al server (fase 2b)
    // Il passo da fare (P-009, passo 9.2): il cerchio lo segna fatto, il testo apre il foglio «Passi»
    checkStep,
    openSteps: id => stepsCtl.open(id, { from: 'focus' })
  });
  assistantCtl = AssistantUI.init({
    focusCtl,
    getState: () => state,
    stateWith,
    shownList,
    proposalList,
    commit,
    commitState,
    obey: order => checklistCtl.obey(order), // le cose da spuntare dette a parole (P-016, passo 16.3)
    completeTask,
    onDelete,
    openAddSheet,
    guide: () => guideCtl, // le domande sull'app, a cui risponde la guida (P-017, passo 17.2)
    tryExample: openExample,
    showToast,
    showTask,
    showList: showFocus,
    openSheet,
    closeSheet,
    setupSheet,
    setAutofocus,
    showPart,
    closeAllSheets,
    getPrefs: () => prefs,
    setPrefs,
    getRemote: () => remote,
    ensureDevice,
    withDevice,
    disconnect: disconnectDevice,
    // Il volto di Aura (js/ui-avatar.js, avviato subito dopo): la frase della striscia mentre si presenta e la sera,
    // il tocco su quella frase, gli stati del volto, il ritorno in Aura dopo 30 minuti
    stripOverride: () => (avatarCtl ? avatarCtl.stripOverride() : null),
    onOverrideTap: kind => { if (avatarCtl) avatarCtl.onOverrideTap(kind); },
    face: (where, state, text) => { if (avatarCtl) avatarCtl.face(where, state, text); },
    onOpening: () => { if (avatarCtl) avatarCtl.onOpening(); },
    // «organizza la giornata» detto ad Aura (P-008, passo 8.2): lo stesso foglio di «Organizza», per quel giorno
    openOrganize: date => { if (organizeCtl) organizeCtl.open(date); },
    vacation: () => vacationCtl // «sono in vacanza fino al 6 gennaio» (P-018, passo 18.4): il foglio «In vacanza»
  });
  // Il volto di Aura accanto alla striscia (P-002, passo 2): «Cosa devo ricordarti?», la presentazione con il tour e il
  // consenso, la domanda della sera, l'anno che finisce (P-018, passo 18.1), la settimana scorsa proposta a inizio settimana
  // (P-013, passo 13.5) e le attività in ritardo da sistemare (P-014, passo 14.2). Le preferenze stanno in prefs.avatar, fuori
  // dal backup; al server non va niente.
  avatarCtl = AvatarUI.init({
    assistant: () => assistantCtl,
    getState: () => state,
    getPrefs: () => prefs,
    setPrefs,
    openAddSheet,
    openYear: () => yearCtl.open(),
    openWeeks: () => weeksCtl.open(),
    openCatchUp: () => catchUpCtl.open(), // tutte, anche con una lista scelta: la proposta le conta tutte
    openVacation: () => vacationCtl.openPast(), // «Eri in vacanza?»: i giorni vuoti che hanno fermato la serie
    openSheet,
    closeSheet,
    setupSheet,
    setAutofocus,
    showToast,
    // L'invito ad accedere in fondo al tour (passo 5b): solo senza l'accesso; «Accedi con Google» apre il foglio «Account»
    offerAccount: () => !accountCtl.state().signedIn,
    signIn: () => accountCtl.signIn()
  });
  // Il foglio «Claude» (P-006, passo 6.2): i passi, il codice, i collegamenti. Lo stato sta solo in memoria; quando
  // cambia, si aggiornano le righe di «Impostazioni» e la frase della privacy (syncRemoteBadges).
  claudeCtl = ClaudeUI.init({
    getRemote: () => remote,
    ensureDevice,
    withDevice,
    copyText,
    openSheet,
    setupSheet,
    setAutofocus,
    showPart,
    onChange: syncRemoteBadges
  });
  // Il foglio «Account» (P-002, passi 5a e 5b): accedi con Google, la sincronizzazione, esci, elimina l'account e i dati
  // dal server. La sessione sta in `aura-tasks:account`, fuori dal backup; quando cambia, si aggiornano le righe di
  // «Impostazioni» e la frase della privacy in fondo a Motivazione (syncRemoteBadges). `locks`: il lucchetto del browser
  // (Web Locks), che fa usare la sessione a una finestra alla volta; nei browser senza, undefined.
  accountCtl = AccountUI.init({
    openSheet,
    setupSheet,
    setAutofocus,
    showPart,
    navigate: url => location.assign(url),
    onChange: syncRemoteBadges,
    onSignedIn: () => syncCtl.signedIn(),
    onSignedOut: () => syncCtl.signedOut(),
    onDeleted: () => syncCtl.forget(),
    locks: navigator.locks
  });
  // La sincronizzazione (P-002, passo 5b): con l'accesso fatto, i dati uguali su tutti i dispositivi dell'account. Lo
  // stato e la base stanno in `aura-tasks:sync`, fuori dal backup; i dati uniti arrivano con applySynced().
  syncCtl = SyncUI.init({
    account: accountCtl,
    getState: () => state,
    setState: applySynced,
    showToast,
    onChange: () => { if (computerCtl) computerCtl.renderFooter(); } // sul computer, lo stato in fondo alla barra laterale
  });
  /** Si vede un avviso con «Annulla»: Ctrl+Z (⌘Z sul Mac) lo preme, sul computer (P-007, passo 7.3). */
  function canUndo() {
    return els.toast.classList.contains('is-visible') && !els.toastAction.hidden && toastHandler !== null
      && els.toastAction.textContent === 'Annulla';
  }

  /**
   * Una scorciatoia da tastiera, sul computer (P-007, passo 7.3; quando vale lo decide Aura.computer.shortcut): fa quello
   * che fanno il pulsante o il gesto che c'è già, con lo stesso codice.
   */
  function runShortcut(action) {
    if (action === 'add') els.addButton.click(); // «Nuova attività», con il giorno scelto se si è in Agenda
    else if (action === 'search') searchCtl.open();
    else if (action.startsWith('tab:')) {
      const button = els.tabButtons.find(item => item.dataset.tab === action.slice(4));
      if (button) button.click(); // come un clic sulla scheda: sulla scheda già aperta torna in cima
    } else if (action === 'write') avatarCtl.write(); // come il tocco sul volto: il foglio «Aura», pronto per scrivere
    else if (action === 'prev' || action === 'next') agendaCtl.step(action === 'next' ? 1 : -1);
    else if (action === 'today') agendaCtl.goToday();
    else if (action === 'undo' && canUndo()) els.toastAction.click();
  }

  // Aura sul computer (P-007, passi 7.1 e 7.3): con la finestra larga vale css/pc.css. Qui: se la disposizione larga è
  // attiva (per «La tua giornata» in Focus), l'account in fondo alla barra laterale, il foglio «Aura sul computer» e le
  // scorciatoie da tastiera, con il loro foglio e l'interruttore (prefs.shortcuts).
  computerCtl = ComputerUI.init({
    openSheet,
    setupSheet,
    setAutofocus,
    showPart,
    openAccount: () => accountCtl.open(),
    footerInfo: () => ({
      account: Settings.describe(settingsInfo()).account,
      signedIn: accountCtl.state().signedIn,
      sync: syncCtl.brief()
    }),
    onInstallChange: () => { if (settingsCtl) settingsCtl.sync(); }, // la riga «Aura sul computer»
    // «La tua giornata» compare o sparisce; l'Agenda passa dalla disposizione del telefono a quella del computer (con
    // «Mese | Settimana») e viceversa; le liste, dalla riga del telefono alla barra laterale e viceversa; «Aggiungi»
    // torna «Nuova attività»
    onWide: () => {
      if (agendaCtl) agendaCtl.render(new Date());
      if (filterCtl) filterCtl.render();
      syncAddButton();
    },
    // Le scorciatoie da tastiera
    getPrefs: () => prefs,
    setPrefs,
    activeTab: () => activeTab,
    canUndo,
    isDragging: () => Boolean(agendaCtl) && agendaCtl.isDragging(),
    runShortcut
  });
  // La rotella e i fogli «Impostazioni» e «Privacy»: un indice che apre i fogli qui sopra.
  settingsCtl = SettingsUI.init({
    getInfo: settingsInfo,
    version: VERSION,
    openSheet,
    closeSheet,
    setupSheet,
    setAutofocus,
    showPart,
    closeAllSheets,
    openAssistant: part => assistantCtl.openSheet(part),
    openGuide: () => guideCtl.open(),
    openTour: () => avatarCtl.openTour(),
    openRemote: openRemoteSheet,
    openClaude: () => claudeCtl.open(),
    refreshClaude: () => claudeCtl.refresh(),
    openAccount: () => accountCtl.open(),
    openComputer: () => computerCtl.open(),
    openBackup: openBackupSheet,
    openLists: () => listsCtl.open(),
    openVacation: () => vacationCtl.open(),
    openBin: () => binCtl.open(),
    disconnect: disconnectDevice
  });
  // La musica nel focus, senza account: l'avviso o il carosello in Focus, il foglio «Quando te lo ricordo?», la riga
  // «Musica» nelle Impostazioni e «🎧» nel focus a tutto schermo. Tutto nelle preferenze (prefs.music), fuori dal backup.
  // L'avviso che invita a scegliere un servizio aspetta il primo focus, oppure la prima riapertura dopo la prima attività
  // completata: la prima volta Aura si presenta e basta (P-012, passo 12.5).
  const startedBefore = Mo.hasStarted(state.stats);
  musicCtl = MusicUI.init({
    getPrefs: () => prefs,
    setPrefs,
    canInvite: () => startedBefore || F.totalMinutes(state.stats) > 0,
    openSheet,
    closeSheet,
    setupSheet,
    setAutofocus,
    showToast,
    openSettings: options => settingsCtl.open(options)
  });

  // L'Agenda a calendario: legge la vista salvata (mese o settimana) e scrive la scheda a ogni render().
  // «Organizza la giornata» (P-008, passo 8.1): il pulsante, che mettono qui sopra Focus e l'Agenda, e il foglio del piano.
  organizeCtl = OrganizeUI.init({
    getState: () => state,
    commit,
    showToast,
    openSheet,
    closeSheet,
    setupSheet,
    setAutofocus,
    showPart,
    getPrefs: () => prefs,
    setPrefs,
    focusSession: () => (focusCtl ? focusCtl.getSession() : null),
    remindersOn: () => remote.reminders.enabled
  });

  // Il foglio «Passi» (P-009, passo 9.2): lo aprono «2/5» sulla card e il passo nel focus.
  stepsCtl = StepsUI.createSheet({
    getTask: id => state.tasks.find(task => task.id === id) || null,
    checkStep,
    openEdit: id => openEditSheet(id, { part: 'steps' }),
    focusCard,
    openSheet,
    closeSheet,
    setupSheet,
    setAutofocus
  });

  // «Più attività» (P-014, passo 14.4): il foglio che si apre da «Più di una», in «Nuova attività», o incollandoci un elenco.
  manyCtl = ManyUI.init({
    getTasks: () => state.tasks,
    getLists: listsHere,
    add: addMany,
    alertNote: () => (remote.reminders.enabled ? '' : RM.OFF_HINT),
    onChange: () => { if (draftCtl) draftCtl.manyChanged(); },
    showToast,
    openSheet,
    closeSheet,
    setupSheet,
    setAutofocus
  });
  // «Invia» (P-015, passo 15.3): un'attività, una lista o un giorno come un messaggio, da correggere e mandare con l'app che
  // si sceglie.
  sendCtl = SendUI.init({
    share: typeof navigator.share === 'function' ? data => navigator.share(data) : null,
    copyText,
    notice: text => showToast(text, { host: els.addSheet }), // sopra «Modifica attività», se si è partiti da lì
    openSheet,
    closeSheet,
    setupSheet,
    setAutofocus
  });
  // Quello che si stava scrivendo (P-015, passo 15.1): l'avviso con «Riprendi», la riga in cima al foglio, e il foglio che
  // si riapre se il telefono aveva chiuso Aura.
  draftCtl = DraftUI.create({
    sheet: els.addSheet, row: els.draftRow, resume: els.draftResume, text: els.draftText, drop: els.draftDrop
  }, {
    read: readDraft,
    write: (draft, how) => {
      writeDraft(draft, how);
      M.slideIn(els.form.querySelector('.sheet__body'), 24);
      focusDraft(draft);
    },
    reopen: reopenDraft,
    moving: change => {
      const field = els.title.closest('.field');
      const from = field.getBoundingClientRect().top;
      change();
      const moved = from - field.getBoundingClientRect().top;
      Array.from(field.parentNode.children).forEach(block => M.shiftIn(block, moved));
    },
    focusHeading: () => els.addHeading.focus({ preventScroll: true }),
    many: manyCtl,
    showToast: (text, options) => showToast(text, { host: guideCtl.host(), ...options }), // sopra la guida, se si è partiti da lì
    locks: navigator.locks
  });

  // «Cerca» (P-010, passo 10.2): la lente nell'intestazione, C sul computer. Cerca nello stato in memoria e porta alla
  // card come «Mostra».
  searchCtl = SearchUI.init({
    getTasks: () => state.tasks,
    getLists: () => state.lists,
    getItems: () => state.items,
    showTask,
    focusCard: focusFound,
    guide: () => guideCtl, // le voci «Nella guida» (P-017, passo 17.2)
    bin: () => binCtl, // e quelle eliminate di recente (P-019, passo 19.3)
    hasScreenKeyboard: () => !finePointer.matches,
    openSheet,
    closeSheet,
    setupSheet,
    setAutofocus
  });

  agendaCtl = AgendaUI.init({
    getState: () => state,
    stateWith,
    shownList,
    showRest: text => filterCtl.rest('agenda', text),
    organizeButton: (day, now, options) => organizeCtl.button(day, now, options), // «Organizza» accanto a «In giornata» (P-008, passo 8.1)
    openPlan: list => catchUpCtl.plan(list), // «Pianificale» accanto a «Da pianificare» (P-015, passo 15.2)
    send: sendDay, // «Invia la giornata» in fondo al giorno scelto (P-015, passo 15.3)
    commit,
    buildTask,
    showToast,
    openAddSheet,
    openEdit: openEditSheet, // «Torna: …» apre la volta da fare della serie (P-005, passo 5.3)
    getPrefs: () => prefs,
    setPrefs,
    setEdited: id => { editedId = id; },
    drawn: () => { if (pickCtl) pickCtl.render(); }, // le card sono nuove: chi si può scegliere, e «Scegli più attività»
    canDrag: () => !pickCtl.active(),
    releaseSwipe: () => swipeCtl.release(),
    vibrate,
    isActive: () => activeTab === 'agenda',
    isWide: () => sideReady && computerCtl.isWide(), // sul computer, «La tua giornata» accanto alla lista di Focus
    // Sul computer, subito: con «Settimana» la settimana su sette colonne è l'Agenda, e si disegna già alla prima volta
    wideLayout: () => computerCtl.isWide()
  });

  // Motivazione: livello, «La tua settimana» con l'obiettivo salvato (prefs.weeklyGoal) e «I tuoi numeri», a ogni render().
  motivationCtl = MotivationUI.init({
    getState: () => state,
    getPrefs: () => prefs,
    setPrefs,
    isActive: () => activeTab === 'motivation',
    openWeeks: () => weeksCtl.open(),
    openYear: () => yearCtl.open()
  });
  // «Le tue settimane» (P-013, passo 13.5): il foglio che si apre da lì e dalla striscia di Focus. Si guarda e basta; in fondo,
  // con attività senza data, il pulsante che le pianifica: tutte, anche con una lista scelta, perché il foglio le conta tutte.
  weeksCtl = WeeksUI.init({ getState: () => state, openPlan: () => catchUpCtl.plan(), openSheet, closeSheet, setupSheet, setAutofocus });
  // «Il tuo anno» (P-018, passo 18.1): dalla riga in fondo a «I tuoi numeri» e, quando l'anno finisce, dalla striscia di Focus.
  // Da lì il cielo diventa un'immagine da mandare o da tenere, e un'idea per l'anno nuovo apre «Nuova attività» (passo 18.2)
  const pictureCtl = PictureUI.init({
    canShare: () => Boolean(shareableFile({ name: 'aura.png', content: '', types: ['image/png'] })),
    share: (blob, name) => navigator.share({ files: [shareableFile({ name, content: blob, types: [blob.type] })] }),
    download: (blob, name, host) => downloadFile({ name, content: blob, type: blob.type }, host),
    isPhone: R.isIOS,
    openSheet,
    setupSheet,
    setAutofocus
  });
  yearCtl = YearUI.init({
    getState: () => state,
    openPicture: pictureCtl.open,
    tryIdea: (say, year) => openExample(say, 'Un\'idea per il ' + year + ': cambiala come vuoi.', '#i-sparkle'),
    openSheet,
    closeSheet,
    setupSheet,
    setAutofocus
  });
  // «In vacanza» (P-018, passo 18.3): dalle Impostazioni, da «I tuoi numeri» e, in vacanza, dalla riga in cima a Focus
  vacationCtl = VacationUI.init({
    getState: () => state,
    commitState,
    showToast,
    openSheet,
    closeSheet,
    setupSheet,
    setAutofocus,
    focusPage: () => els.main.focus({ preventScroll: true })
  });
  // «Eliminate di recente» (P-019, passo 19.3): dalle Impostazioni, se ce n'è almeno una, e da «Cerca»
  binCtl = BinUI.init({
    getTasks: () => state.tasks,
    getAll: () => state.tasks.concat(state.items || []),
    getLists: () => state.lists,
    commit: tasks => commitUnder(byId('bin-sheet'), tasks),
    changed: () => {
      settingsCtl.sync();
      if (searchCtl) searchCtl.sync();
    },
    showTask,
    openSheet,
    closeAllSheets,
    setupSheet,
    setAutofocus
  });
  // «Rimettiamoci in pari» (P-014, passo 14.2): «Sistemale» accanto a «In ritardo» e il foglio con un'attività alla volta. Lo
  // stesso foglio dà un giorno a quelle senza data (P-015, passo 15.2).
  const catchUpSheet = byId('catchup-sheet');
  catchUpCtl = CatchUpUI.init({
    getState: () => state,
    stateWith,
    commit: (tasks, stats) => commitUnder(catchUpSheet, tasks, stats),
    complete: (id, from) => completeLate(id, from, catchUpSheet),
    removed: list => binCtl.add(list), // «Elimina»: resta trenta giorni in «Eliminate di recente»
    uncomplete,
    focusTaskId: () => (focusCtl && focusCtl.getSession() ? focusCtl.getSession().taskId : null),
    openOrganize: () => organizeCtl.open(utils.todayISO()),
    greet: () => avatarCtl.face('catchup', 'greet'),
    showToast,
    openSheet,
    closeSheet,
    setupSheet,
    setAutofocus
  });
  // «Le tue abitudini» (P-011, passo 11.5): una riga per attività che si ripete, con le ultime volte; un tocco apre quella
  // da fare.
  habitsCtl = HabitsUI.init({
    getState: () => state,
    isActive: () => activeTab === 'motivation',
    openEdit: openEditSheet
  });
  // «Completate» (P-012, passo 12.1): le card si costruiscono solo a sezione aperta, divise per giorno e un pezzo alla volta.
  historyCtl = HistoryUI.init({
    buildTask,
    now: () => new Date(),
    clear: () => {
      onClearCompleted();
      if (els.history.hidden) els.main.focus({ preventScroll: true }); // il pulsante toccato non c'è più: il fuoco resta nella pagina
    },
    isSynced: () => Boolean(accountCtl && accountCtl.state().signedIn),
    moving: change => {
      const before = M.snapshot(els.main);
      change();
      M.play(els.main, before, { enterFrom: 'above', exit: 'up' });
    }
  });
  // «I tuoi premi»: la card in Motivazione e il foglio del premio. Premi e riscatti passano da commitState().
  rewardsCtl = RewardsUI.init({
    getState: () => state,
    commitState,
    showToast,
    openSheet,
    closeSheet,
    setupSheet,
    setAutofocus,
    burstConfetti,
    vibrate,
    isActive: () => activeTab === 'motivation'
  });
  // «Sfide di oggi»: la card in Motivazione. Le sfide nascono e cambiano qui (keepToday, commitState), la card le disegna.
  challengesCtl = ChallengesUI.init({
    getState: () => state,
    isActive: () => activeTab === 'motivation'
  });
  // «Negozio»: la card in Motivazione e il foglio. Acquisti, riparazioni e oggetti in uso passano da commitState().
  shopCtl = ShopUI.init({
    getState: () => state,
    commitState,
    showToast,
    hostToast,
    openSheet,
    setupSheet,
    setAutofocus,
    burstConfetti,
    vibrate,
    celebrateRepair,
    previewSound: (value, onEnd) => soundCtl.preview(value, onEnd),
    stopSound: () => soundCtl.stopPreview(),
    isActive: () => activeTab === 'motivation'
  });
  // Suoni del focus (P-004, passo 4.4): «Suono» nel focus a tutto schermo e l'audio. Il suono in uso (look.sound) passa da
  // commitState(), come i colori; l'audio è quello del focus.
  soundCtl = SoundUI.init({
    getState: () => state,
    commitState,
    getAudio: () => focusCtl.getAudio(),
    unlockAudio: () => focusCtl.unlockAudio()
  });

  /** Un'attività da fare, che non si sta completando in questo momento: si può scorrere, e scegliere insieme ad altre. */
  function canPick(id) {
    const task = state.tasks.find(t => t.id === id);
    return Boolean(task) && !task.done && !busy.has(id) && !pendingDone.has(id);
  }

  // Più attività insieme (P-020, passo 20.2): «Scegli più attività», la barra e il foglio «Sposta». Si ridisegna dopo le card
  // dell'Agenda (agendaCtl), che vengono per ultime
  pickCtl = PickUI.init({
    root: els.main,
    getState: () => state,
    stateWith,
    activeTab: () => activeTab,
    isWide: () => computerCtl.isWide(),
    canPick,
    unfold: open => {
      const before = overdueOpen;
      overdueOpen = open;
      return before;
    },
    cover: on => [els.tabbar, els.addButton].forEach(el => el.toggleAttribute('inert', on)),
    redraw: () => {
      const before = M.snapshot(els.main);
      render();
      M.play(els.main, before);
    },
    commit,
    complete: completeMany,
    highlight: ids => { highlighted = new Set(ids); },
    toBin: removed => binCtl.add(removed),
    showToast,
    openSheet,
    closeSheet,
    setupSheet,
    setAutofocus
  });

  // L'ordine che si vuole (P-020, passo 20.3): Alt con ↑ o ↓ sposta l'attività che ha il fuoco. Trascinarle è di js/ui-drag.js
  OrderUI.init({
    root: els.main,
    getState: () => state,
    commit,
    canOrder: () => !pickCtl.active(),
    homeOf: node => [els.sections, byId('tab-agenda')].find(part => part.contains(node)) || els.main
  });

  // Scorrimento sulle card da fare (P-005, passo 5.2; P-014, passo 14.1): verso destra come la spunta, verso sinistra a
  // domani e, fino in fondo, come «Elimina».
  const swipeCtl = SwipeUI.init({
    root: els.main,
    canSwipe: id => canPick(id) && !pickCtl.active(), // scegliendone più d'una, la card non si muove
    onDone: (id, node) => {
      const card = node.isConnected ? node : cardOf(id); // la lista può essersi ridisegnata mentre la card tornava
      if (!card) return;
      card.querySelector('.check__input').checked = true;
      onToggle(id, true, card);
    },
    laterLabel: id => {
      const task = state.tasks.find(t => t.id === id);
      return task ? Later.dayLabel(task, utils.todayISO()) : '';
    },
    onLater,
    onDelete: (id, slideX) => onDelete(id, { slideX }),
    vibrate
  });

  /* La guida «Che cosa sa fare Aura» (P-017, passo 17.1): dove porta «Mostrami» di ogni voce (js/guide.js). Ogni funzione dà
     il posto di adesso, come lo vuole js/ui-guide.js, oppure null se lì non c'è niente da mostrare. */

  /** Un punto di una scheda. Vale se, aprendola, si vede: a nasconderlo può essere solo la scheda chiusa. */
  function inTab(tab, find, more = {}) {
    const el = find();
    const hidden = el && el.closest('[hidden]');
    if (!el || (hidden && hidden !== TABS[tab].section)) return null;
    return { enter: () => showTab(tab, { animate: false }), target: find, ...more };
  }

  /**
   * Un punto di Focus o dell'Agenda che dipende dalla lista scelta: se con lei non c'è, si guarda in «Tutte». Se non c'è
   * neanche lì, lo dice l'avviso (js/ui-guide.js).
   */
  function inAnyList(tab, find, more) {
    const place = inTab(tab, find, more);
    if (place || !shownList() || !state.tasks.some(task => !task.done)) return place;
    const enter = () => {
      setPrefs({ onlyList: null });
      render();
      showTab(tab, { animate: false });
    };
    return { enter, target: find, ...more };
  }

  /** Una riga delle Impostazioni, che stanno sotto la guida. */
  const inSettings = target => ({
    host: byId('settings-sheet'),
    enter: () => { if (!byId('settings-sheet').open) settingsCtl.open(); },
    target: () => target
  });

  /** Un foglio, che si apre sopra la guida; `target`, se c'è, è quello da segnare lì dentro. */
  const sheetOf = (open, target) => () => ({ open, target });
  const newTask = target => sheetOf(() => openAddSheet(), target);

  /** `el`, dopo aver aperto la riga che lo contiene (P-020, passo 20.1): lì dentro, da chiusa, non si vede niente da segnare. */
  const unfold = el => {
    el.closest('details').open = true;
    return el;
  };

  const inSections = selector => els.sections.querySelector(selector);

  /** La prima attività di Focus: con il dito fa vedere il gesto (`side`), con il mouse segna il pulsante (`selector`). */
  const onCard = (side, selector) => inAnyList('focus', () => inSections(finePointer.matches ? selector : '.task'), {
    focus: () => inSections(finePointer.matches && side === 'done' ? '.check__input' : finePointer.matches ? selector : '.task__edit'),
    show: finePointer.matches ? null : () => later(M.ms('move'), () => { if (inSections('.task')) swipeCtl.show(inSections('.task'), side); })
  });

  /** La prima senza ora: quelle con un'ora non cambiano posto. */
  const looseCard = () => Array.from(els.sections.querySelectorAll('[data-order] > .task'))
    .find(card => state.tasks.some(task => task.id === card.dataset.id && !task.time && !task.done));

  /** La lista da spuntare che si sta guardando, o la prima che c'è. */
  const tickList = () => (LS.isTick(shownList()) ? shownList() : state.lists.find(LS.isTick));

  const guidePlaces = {
    many: newTask(() => byId('many-open')),
    note: newTask(() => els.noteOpen),
    steps: newTask(() => stepsFold.button),
    suggest: () => inTab('focus', () => byId('suggest-button')),
    chat: () => inTab('focus', () => byId('aura-avatar')),
    done: () => onCard('done', '.check__box'),
    later: () => onCard('later', '.task__later'),
    card: () => inAnyList('focus', () => inSections('.task'), { focus: () => inSections('.task__edit') }),
    catchup: () => inAnyList('focus', () => inSections('.catchup-btn')),
    pick: () => inAnyList('focus', () => byId('focus-pick').firstElementChild),
    order: () => inAnyList('focus', looseCard, {
      focus: () => looseCard().querySelector('.task__edit'),
      show: () => later(M.ms('move'), () => { if (looseCard()) OrderUI.show(looseCard()); })
    }),
    // Sul computer sta in «La tua giornata», accanto all'elenco
    organize: () => inAnyList('focus', () => (computerCtl.isWide() ? byId('day-side').querySelector('.organize-btn') : inSections('.organize-btn'))),
    music: () => inSettings(byId('setting-music')),
    calendar: () => inTab('agenda', () => byId('cal').hidden ? byId('wk') : byId('cal')),
    plan: () => inAnyList('agenda', () => byId('agenda-plan')),
    day: () => inAnyList('agenda', () => byId('agenda-send').firstElementChild),
    week: () => inTab('agenda', () => byId('view-week')),
    reminders: sheetOf(() => openRemoteSheet()),
    morning: sheetOf(() => openRemoteSheet('morning')),
    siri: sheetOf(() => openRemoteSheet('siri')),
    share: sheetOf(() => openRemoteSheet('siri'), () => (byId('siri-details').hidden ? unfold(byId('siri-share')) : byId('siri-share-steps'))),
    lists: sheetOf(() => listsCtl.open()),
    vacation: sheetOf(() => vacationCtl.open()),
    bin: sheetOf(() => binCtl.open()),
    // Senza una lista da spuntare, il foglio di una lista nuova: i nomi pronti ci sono già, e «Spesa» accende «Da spuntare»
    shopping: () => {
      const list = tickList();
      if (list) return { enter: () => showFocus(list.id), target: () => byId('tick-form') };
      return LS.canAdd(state.lists) ? { open: () => listsCtl.openList(null), target: () => byId('list-tick').closest('.switch-row') } : null;
    },
    usual: () => {
      const list = tickList();
      return list && US.of(state.items, list.id, Date.now()).length ? { enter: () => showFocus(list.id), target: () => byId('usual') } : null;
    },
    assistant: sheetOf(() => assistantCtl.openSheet()),
    claude: sheetOf(() => claudeCtl.open()),
    stats: () => ({ enter: () => showTab('motivation', { animate: false }), target: () => els.rewards }),
    challenges: () => inTab('motivation', () => byId('challenges')),
    goal: () => inTab('motivation', () => byId('goal-button')),
    // La card si disegna solo aprendo la scheda (js/ui-habits.js): prima si guarda se c'è almeno un'abitudine
    habits: () => (HB.list(state.tasks, state.stats, utils.todayISO()).length
      ? { enter: () => showTab('motivation', { animate: false }), target: () => byId('habits') } : null),
    weeks: () => inTab('motivation', () => byId('sky-recap')),
    year: () => inTab('motivation', () => byId('year-open')),
    // Con meno di dieci completate non c'è un anno da raccontare, e il foglio non si apre
    picture: () => (YR.entry(state.stats, utils.todayISO()) ? { open: () => yearCtl.open(), target: () => byId('year-picture') } : null),
    shop: () => inTab('motivation', () => byId('shop')),
    prizes: () => inTab('motivation', () => byId('prizes')),
    history: () => inTab('motivation', () => els.history),
    search: () => ({ enter: () => {}, target: () => byId('search-button') }), // la lente c'è in tutte le schede
    news: () => (guideCtl.news().length ? { open: () => guideCtl.open({ news: true }) } : null),
    backup: sheetOf(openBackupSheet),
    privacy: sheetOf(() => settingsCtl.openPrivacy()),
    account: sheetOf(() => accountCtl.open()),
    theme: () => inSettings(document.querySelector('.settings--theme')),
    computer: () => (computerCtl.isWide() ? { open: () => computerCtl.open() } : null), // sul telefono non c'è niente da installare
    keys: sheetOf(() => computerCtl.openKeys())
  };

  guideCtl = GuideUI.init({
    here: () => {
      const server = R.availability() === 'ok';
      const mouse = finePointer.matches;
      return {
        server, mouse,
        voice: server && assistantCtl.voiceCanRecord(),
        wide: computerCtl.isWide(),
        browser: !mouse && !computerCtl.installInfo().standalone
      };
    },
    place: go => guidePlaces[go](),
    attempt: openExample,
    getNews: () => prefs.news,
    sawNews: () => setNews({ seen: VERSION }),
    hasScreenKeyboard: () => !finePointer.matches,
    showToast,
    openSheet,
    closeSheet,
    closeAllSheets,
    setupSheet,
    setAutofocus
  });

  // La prima volta con le novità: chi usa già Aura qui ha lasciato una scheda (rememberTab), o delle attività
  if (!prefs.news) setPrefs({ news: NW.start(prefs.lastTabAt > 0 || state.tasks.length > 0, VERSION) });

  syncTabs(); // Focus, oppure l'ultima scheda se Aura è stata usata negli ultimi 30 minuti
  keepToday(); // la prima apertura del giorno: nascono le sfide di oggi, e una vacanza può cominciare o finire
  render();
  // Dopo il primo disegno (due fotogrammi): «La tua giornata», sul computer
  requestAnimationFrame(() => requestAnimationFrame(() => {
    sideReady = true;
    agendaCtl.refreshSide();
  }));
  watchStats();
  measureHero();
  registerServiceWorker();
  // All'apertura la fiamma accesa fa qualche guizzo, poi si ferma (niente animazioni infinite).
  const targets = rewardTargets();
  if (targets && targets.streak.classList.contains('is-lit')) M.flash(targets.streak, 'is-flickering');
  if (loaded.warning) showToast(loaded.warning, { duration: 8000 });
  focusCtl.resume(); // un focus rimasto aperto riprende, anche dopo aver ricaricato la pagina
  const link = takeLink();
  if (link) {
    draftCtl.rest(); // chi arriva da un link vuole quello: quello che stava scrivendo lo dice la riga del foglio
    openLink(link);
  }
  accountCtl.resume(); // di ritorno da Google: il codice dopo il «#» diventa la sessione dell'account
  syncCtl.run(); // con l'accesso già fatto: quello che è cambiato sugli altri dispositivi
  syncRemoteBadges();
  // Se il telefono aveva chiuso Aura mentre si scriveva, il foglio torna com'era; poi le frasi di Siri già ritirate ma non
  // ancora viste (anche offline)
  draftCtl.start(showNextInboxItem);
  refreshRemote({ force: true });
  setTimeout(offerNews, NEWS_AFTER_MS);
})(window.Aura = window.Aura || {});
