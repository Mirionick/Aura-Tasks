/*
 * Aura Tasks — impostazioni: logica pura (specifica in docs/impostazioni.md).
 * Dai dati di adesso ricava che cosa dice ogni riga del foglio «Impostazioni» e la frase su dove stanno i dati.
 * Niente DOM, niente localStorage, niente rete: tutto arriva come parametro, così i test sono ripetibili.
 */
(function (Aura) {
  'use strict';

  const { reminders: RM, computer: CO, news: NW, bin: B } = Aura;

  // I tre temi: nome e, in poche parole, che cosa fa.
  const THEMES = {
    auto: { label: 'Automatico', hint: 'segue le impostazioni del telefono' },
    light: { label: 'Chiaro', hint: 'luminoso, ideale di giorno' },
    dark: { label: 'Scuro', hint: 'riposante per gli occhi, perfetto la sera' }
  };
  // La frase di quando al server non arriva niente (in verde).
  const ALONE = 'I dati restano solo su questo dispositivo';
  // Con l'accesso fatto (sincronizzazione): la frase della specifica, «Privacy»
  const SYNCED = 'I dati restano su questo dispositivo e, con l\'accesso, una copia sta sul server di Aura per tenerli uguali sui tuoi dispositivi';
  // Senza il server (file aperto dal computer, o server non configurato) promemoria, Siri, Claude, assistente e accesso non partono.
  const UNAVAILABLE = { file: 'Solo nell\'app pubblicata', unconfigured: 'Server non configurato' };
  // Perché i promemoria non si possono attivare qui (i motivi di Aura.remote.pushSupport).
  const PUSH_TROUBLE = {
    'ios-install': 'Spenti · serve Aura sulla schermata Home',
    unsupported: 'Non supportati da questo browser',
    denied: 'Spenti · notifiche bloccate'
  };

  /** «Acceso · aggiunge da solo», con i permessi di adesso. */
  function assistantState({ autoAdd, autoEdit }) {
    if (autoAdd && autoEdit) return 'Acceso · aggiunge e cambia da solo';
    if (autoAdd) return 'Acceso · aggiunge da solo';
    if (autoEdit) return 'Acceso · cambia da solo';
    return 'Acceso · chiede sempre';
  }

  /** Quante righe ha l'elenco «Cosa ha fatto l'assistente» (resta 30 giorni). */
  function logState(count) {
    if (!count) return 'Ancora niente';
    return count === 1 ? '1 azione negli ultimi 30 giorni' : count + ' azioni negli ultimi 30 giorni';
  }

  /**
   * Che cosa dice ogni riga di «Impostazioni». `info`:
   * - availability: 'ok', 'file' oppure 'unconfigured' (Aura.remote.availability);
   * - theme: 'auto', 'light' o 'dark';
   * - assistant: { enabled, autoAdd, autoEdit }; logCount: righe dell'elenco dell'assistente;
   * - reminders: { enabled, lead, end }; push: null se le notifiche si possono attivare, altrimenti il motivo;
   * - connected: il dispositivo ha un codice sul server; dataLabel: «12 attività · 340 punti»;
   * - listsLabel: «Casa, Lavoro e altre 2» (Aura.lists.summary); vacation: { text, on } (Aura.vacation.stateOf); bin: quante sono le eliminate di recente;
   * - claude: { links, checking } — quanti collegamenti di Claude ci sono (null finché non si sa) e se lo si sta
   *   chiedendo al server adesso. Lo stato sta solo in memoria (js/ui-claude.js);
   * - account: { signedIn } — c'è l'accesso con Google su questo dispositivo (js/ui-account.js);
   * - computer: { standalone, installed, canPrompt } — Aura installata dal browser, per la riga «Aura sul computer»,
   *   che c'è solo con la finestra larga (P-007, passo 7.1; vedi Aura.computer.install).
   * Restituisce, per ogni riga, `state` (il testo) e dove serve `tone` ('on' = in uso), `disabled` e `hidden`.
   */
  function describe(info) {
    const available = info.availability === 'ok';
    const missing = UNAVAILABLE[info.availability] || UNAVAILABLE.unconfigured;
    const theme = THEMES[info.theme] || THEMES.auto;
    const assistantOn = available && info.assistant.enabled === true;

    let reminders = { state: 'Spenti', tone: 'off' };
    if (info.reminders.enabled) reminders = { state: 'Attivi · ' + RM.noticesLabel(info.reminders), tone: 'on' };
    else if (!available) reminders = { state: missing, tone: 'off' };
    else if (info.push) reminders = { state: PUSH_TROUBLE[info.push] || 'Spenti', tone: 'off' };

    let siri = { state: 'Da configurare', tone: 'off' };
    if (info.connected) siri = { state: 'Codice creato', tone: 'on' };
    else if (!available) siri = { state: missing, tone: 'off' };

    const claudeOn = claudeLinked(info);
    const claudeSending = claudeSends(info);
    let claude = { state: 'Da collegare', tone: 'off', disabled: false };
    // Senza il server il foglio «Claude» non si apre, come quello dell'assistente: non si potrebbe fare niente.
    if (!available) claude = { state: missing, tone: 'off', disabled: true };
    else if (claudeOn) claude = { state: 'Collegato', tone: 'on', disabled: false };
    else if (info.connected && claudeLinks(info) === null) {
      const checking = Boolean(info.claude && info.claude.checking);
      claude = { state: checking ? 'Controllo…' : 'Stato non disponibile', tone: 'off', disabled: false };
    }

    // Accesso con Google: senza il server il foglio non si apre, come quello di Claude. Con l'accesso fatto il server
    // tiene l'account (senza email né nome) e una copia dei dati, e la frase della privacy lo dice.
    const signedIn = Boolean(info.account && info.account.signedIn);
    let account = { state: 'Facoltativo · i dati su tutti i tuoi dispositivi', tone: 'off', disabled: false };
    if (!available) account = { state: missing, tone: 'off', disabled: true };
    else if (signedIn) account = { state: 'Accesso fatto con Google', tone: 'on', disabled: false };
    const install = CO.install(info.computer);

    return {
      // Senza server il foglio «Assistente» non si apre, come l'ingranaggio del foglio «Aura».
      assistant: available
        ? { state: assistantOn ? assistantState(info.assistant) : 'Spento', tone: assistantOn ? 'on' : 'off', disabled: false }
        : { state: missing, tone: 'off', disabled: true },
      log: available ? { state: logState(info.logCount), disabled: false } : { state: missing, disabled: true },
      reminders,
      siri,
      claude,
      account,
      computer: { state: install.row, tone: install.tone },
      // `news`: quante novità sono ancora da vedere nella guida (P-017, passo 17.3)
      guide: info.news ? { state: 'Novità: ' + NW.countText(info.news), tone: 'new' } : { state: 'Tutte le funzioni, con esempi da provare' },
      theme: { state: theme.label + ': ' + theme.hint },
      lists: { state: info.listsLabel },
      vacation: { state: info.vacation.text, tone: info.vacation.on ? 'on' : 'off' },
      bin: { state: B.countText(info.bin), hidden: !info.bin }, // «Eliminate di recente»: la riga c'è solo se ce n'è almeno una
      backup: { state: info.dataLabel },
      // `line` è la frase intera in cima al foglio «Privacy»; verde ('on') solo quando al server non arriva niente,
      // nemmeno l'account dell'accesso con Google.
      privacy: {
        state: privacyShort({ connected: info.connected, assistantOn, claudeOn: claudeSending, account: signedIn }),
        line: privacyLine({ connected: info.connected, assistantOn, claudeOn: claudeSending, account: signedIn }),
        tone: info.connected || assistantOn || signedIn ? 'off' : 'on'
      },
      // `claude`: sotto «Scollega questo dispositivo» compare la nota che scollega anche Claude
      device: { connected: Boolean(info.connected), claude: claudeOn }
    };
  }

  /** Quanti collegamenti di Claude ci sono: null finché non si sa (senza dispositivo non ce n'è nessuno). */
  function claudeLinks(info) {
    if (!info.connected) return 0;
    const links = info.claude ? info.claude.links : null;
    return Number.isInteger(links) && links >= 0 ? links : null;
  }

  /** Claude è collegato: il dispositivo ha almeno un collegamento, e il server c'è. */
  function claudeLinked(info) {
    return info.availability === 'ok' && claudeLinks(info) > 0;
  }

  /**
   * Per le frasi della privacy: le frasi di Claude possono arrivare al server? true con Claude collegato, false senza,
   * null finché non si sa (la domanda al server non è finita o non è andata). «Non si sa» non vale come «non collegato».
   * Stessi dati di `describe()`: { availability, connected, claude: { links } }.
   */
  function claudeSends(info) {
    if (info.availability !== 'ok') return false;
    const links = claudeLinks(info);
    return links === null ? null : links > 0;
  }

  /**
   * Che cosa arriva al server di Aura oltre all'account, in parole: promemoria, frasi di Siri e di Claude, messaggi
   * all'assistente. null se niente. `claudeOn` come in privacyLine().
   */
  function serverParts({ connected, assistantOn, claudeOn }) {
    const claude = connected ? claudeOn : false;
    if (assistantOn && claude) return 'promemoria, frasi di Siri e di Claude, e messaggi all\'assistente';
    if (assistantOn && claude === null) return 'promemoria, frasi di Siri e, se è collegato, di Claude, e messaggi all\'assistente';
    if (assistantOn) return 'promemoria, frasi di Siri e messaggi all\'assistente';
    if (claude) return 'promemoria e frasi di Siri e di Claude';
    if (claude === null) return 'promemoria e frasi di Siri e, se è collegato, di Claude';
    if (connected) return 'promemoria e frasi di Siri';
    return null;
  }

  /**
   * Dove stanno i dati, in una frase intera: sta in fondo a Motivazione e in cima al foglio «Privacy».
   * `claudeOn` (come `claudeSends()`) vale solo con il dispositivo collegato, perché le frasi di Claude arrivano nella
   * sua casella. Con null, finché non si sa se Claude è collegato, la frase lo nomina con un «se».
   * `account`: l'accesso con Google è fatto, quindi il server tiene una copia dei dati per la sincronizzazione (P-002,
   * passo 5b; docs/sincronizzazione.md, «Privacy»): la frase comincia da lì.
   */
  function privacyLine({ connected, assistantOn, claudeOn = false, account = false }) {
    const parts = serverParts({ connected, assistantOn, claudeOn });
    if (account) return SYNCED + (parts ? '; al server arrivano anche ' + parts : '') + '.';
    return parts ? 'I dati restano su questo dispositivo: al server di Aura arrivano solo ' + parts + '.' : ALONE + '.';
  }

  /** La stessa cosa in breve, per la riga «Privacy». «(se collegato)» non si spezza a fine riga (spazio unificatore). */
  function privacyShort({ connected, assistantOn, claudeOn = false, account = false }) {
    const short = privacyShortWithoutAccount({ connected, assistantOn, claudeOn });
    if (!account) return short;
    return short === ALONE ? 'Al server: una copia dei dati, per i tuoi dispositivi' : short.replace(/^Al server: (solo )?/, 'Al server: copia dei dati, ');
  }

  function privacyShortWithoutAccount({ connected, assistantOn, claudeOn }) {
    const claude = connected ? claudeOn : false;
    if (assistantOn && claude) return 'Al server: promemoria, Siri, Claude e messaggi all\'assistente';
    if (assistantOn && claude === null) return 'Al server: promemoria, Siri, Claude (se\u00a0collegato) e messaggi all\'assistente';
    if (assistantOn) return 'Al server: promemoria, Siri e messaggi all\'assistente';
    if (claude) return 'Al server: solo promemoria e frasi di Siri e di Claude';
    if (claude === null) return 'Al server: solo promemoria e frasi di Siri e di Claude (se\u00a0collegato)';
    if (connected) return 'Al server: solo promemoria e frasi di Siri';
    return ALONE;
  }

  Aura.settings = { THEMES, describe, claudeSends, privacyLine, privacyShort };
})(window.Aura = window.Aura || {});
