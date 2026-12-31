/*
 * Test del foglio «Impostazioni» (js/settings.js): che cosa dice ogni riga con i dati di adesso,
 * e la frase su dove stanno i dati (la stessa in fondo a Motivazione e in cima al foglio «Privacy»).
 */
(function () {
  'use strict';

  const { test, assert, assertEqual } = window.AuraTest;
  const { settings: S } = window.Aura;

  /** Dispositivo appena installato, nell'app pubblicata: niente acceso, niente collegato. */
  function info(fields) {
    return Object.assign({
      availability: 'ok',
      theme: 'auto',
      assistant: { enabled: false, autoAdd: false, autoEdit: false },
      logCount: 0,
      reminders: { enabled: false, lead: 10 },
      push: null,
      connected: false,
      listsLabel: 'Casa e Lavoro',
      vacation: { text: 'La serie ti aspetta e le ripetizioni si fermano', on: false },
      bin: 0,
      dataLabel: '12 attività · 340 punti'
    }, fields);
  }

  test('impostazioni: la riga «In vacanza» dice fino a quando, anche senza il server', () => {
    assertEqual(S.describe(info()).vacation, { state: 'La serie ti aspetta e le ripetizioni si fermano', tone: 'off' });
    assertEqual(S.describe(info({ availability: 'file', vacation: { text: 'Fino a mer 6 gen', on: true } })).vacation, { state: 'Fino a mer 6 gen', tone: 'on' });
  });

  test('impostazioni: la riga «Eliminate di recente» c\'è solo se ce n\'è almeno una', () => {
    assertEqual(S.describe(info()).bin.hidden, true);
    assertEqual([S.describe(info({ bin: 1 })).bin, S.describe(info({ availability: 'file', bin: 24 })).bin], [{ state: '1 attività', hidden: false }, { state: '24 attività', hidden: false }]);
  });

  test('impostazioni: la riga della guida dice quante novità sono ancora da vedere', () => {
    const plain = { state: 'Tutte le funzioni, con esempi da provare' };
    assertEqual([S.describe(info()).guide, S.describe(info({ news: 0 })).guide], [plain, plain]);
    assertEqual(S.describe(info({ news: 2 })).guide, { state: 'Novità: 2 da vedere', tone: 'new' });
    assertEqual(S.describe(info({ availability: 'file', news: 1 })).guide.state, 'Novità: 1 da vedere', 'la guida c\'è anche senza il server');
  });

  test('impostazioni: la riga «Account» (accesso con Google e sincronizzazione); con l\'accesso la frase sulla privacy dice della copia sul server', () => {
    const off = { state: 'Facoltativo · i dati su tutti i tuoi dispositivi', tone: 'off', disabled: false };
    assertEqual(S.describe(info()).account, off, 'senza dati sull\'accesso');
    assertEqual(S.describe(info({ account: { signedIn: false } })).account, off);
    assertEqual(S.describe(info({ account: { signedIn: true } })).account, { state: 'Accesso fatto con Google', tone: 'on', disabled: false });
    assertEqual(S.describe(info({ availability: 'file', account: { signedIn: true } })).account,
      { state: 'Solo nell\'app pubblicata', tone: 'off', disabled: true });
    assertEqual(S.describe(info({ availability: 'unconfigured' })).account, { state: 'Server non configurato', tone: 'off', disabled: true });
    // Con l'accesso il server tiene una copia dei dati (sincronizzazione): la frase lo dice, e non è più verde
    const synced = 'I dati restano su questo dispositivo e, con l\'accesso, una copia sta sul server di Aura per tenerli uguali sui tuoi dispositivi';
    assertEqual(S.describe(info({ account: { signedIn: true } })).privacy, {
      state: 'Al server: una copia dei dati, per i tuoi dispositivi',
      line: synced + '.',
      tone: 'off'
    });
    assertEqual(S.describe(info({ connected: true, claude: { links: 0, checking: false }, account: { signedIn: true } })).privacy, {
      state: 'Al server: copia dei dati, promemoria e frasi di Siri',
      line: synced + '; al server arrivano anche promemoria e frasi di Siri.',
      tone: 'off'
    });
    assertEqual(S.describe(info({ account: { signedIn: false } })).privacy, S.describe(info()).privacy, 'senza accesso, come prima');
    // In ogni caso, con l'accesso: la copia dei dati, poi quello che arrivava già al server, nella frase intera e in breve
    [false, true].forEach(connected => [false, true].forEach(assistantOn => [false, true, null].forEach(claudeOn => {
      const args = { connected, assistantOn, claudeOn };
      const line = S.privacyLine(args);
      const short = S.privacyShort(args);
      const label = JSON.stringify(args);
      assertEqual(S.privacyLine({ ...args, account: false }), line, label);
      assertEqual(S.privacyShort({ ...args, account: false }), short, label);
      if (line === 'I dati restano solo su questo dispositivo.') {
        assertEqual(S.privacyLine({ ...args, account: true }), synced + '.', label);
        assertEqual(S.privacyShort({ ...args, account: true }), 'Al server: una copia dei dati, per i tuoi dispositivi', label);
      } else {
        const parts = line.slice('I dati restano su questo dispositivo: al server di Aura arrivano solo '.length, -1);
        assertEqual(S.privacyLine({ ...args, account: true }), synced + '; al server arrivano anche ' + parts + '.', label);
        assert(S.privacyShort({ ...args, account: true }).startsWith('Al server: copia dei dati, '), label);
        assert(!S.privacyShort({ ...args, account: true }).includes('solo'), label + ': niente «solo», c\'è anche la copia');
      }
    })));
    assertEqual(S.privacyLine({ connected: true, assistantOn: true, claudeOn: true, account: true }),
      synced + '; al server arrivano anche promemoria, frasi di Siri e di Claude, e messaggi all\'assistente.');
  });

  test('impostazioni: la riga «Aura sul computer» (P-007, passo 7.1) dice se Aura è installata dal browser', () => {
    assertEqual(S.describe(info()).computer, { state: 'Si installa dal browser', tone: 'off' }, 'senza dati sull\'installazione');
    assertEqual(S.describe(info({ computer: { canPrompt: true } })).computer, { state: 'Si installa con un clic', tone: 'off' });
    assertEqual(S.describe(info({ computer: { installed: true, canPrompt: true } })).computer, { state: 'Installata su questo computer', tone: 'on' });
    assertEqual(S.describe(info({ computer: { standalone: true } })).computer, { state: 'Installata: la stai usando', tone: 'on' });
    // La riga non dipende dal server di Aura: l'installazione è del browser
    assertEqual(S.describe(info({ availability: 'file' })).computer, { state: 'Si installa dal browser', tone: 'off' });
  });

  test('impostazioni: appena installata, ogni riga dice lo stato di adesso', () => {
    const rows = S.describe(info());
    assertEqual(rows.assistant, { state: 'Spento', tone: 'off', disabled: false });
    assertEqual(rows.log, { state: 'Ancora niente', disabled: false });
    assertEqual(rows.reminders, { state: 'Spenti', tone: 'off' });
    assertEqual(rows.siri, { state: 'Da configurare', tone: 'off' });
    assertEqual(rows.claude, { state: 'Da collegare', tone: 'off', disabled: false });
    assertEqual(rows.theme, { state: 'Automatico: segue le impostazioni del telefono' });
    assertEqual(rows.backup, { state: '12 attività · 340 punti' });
    assertEqual(rows.privacy, {
      state: 'I dati restano solo su questo dispositivo',
      line: 'I dati restano solo su questo dispositivo.',
      tone: 'on'
    });
    assertEqual(rows.device, { connected: false, claude: false });
  });

  test('impostazioni: la riga «Le tue liste» (P-013) c\'è sempre, anche senza il server', () => {
    ['ok', 'file', 'unconfigured'].forEach(availability => assertEqual(S.describe(info({ availability })).lists, { state: 'Casa e Lavoro' }, availability));
  });

  test('impostazioni: la riga dell\'assistente dice i permessi, solo se è acceso', () => {
    const state = assistant => S.describe(info({ assistant })).assistant;
    assertEqual(state({ enabled: true, autoAdd: false, autoEdit: false }), { state: 'Acceso · chiede sempre', tone: 'on', disabled: false });
    assertEqual(state({ enabled: true, autoAdd: true, autoEdit: false }).state, 'Acceso · aggiunge da solo');
    assertEqual(state({ enabled: true, autoAdd: false, autoEdit: true }).state, 'Acceso · cambia da solo');
    assertEqual(state({ enabled: true, autoAdd: true, autoEdit: true }).state, 'Acceso · aggiunge e cambia da solo');
    // Spento, i permessi scelti restano ma la riga non li dice
    assertEqual(state({ enabled: false, autoAdd: true, autoEdit: true }), { state: 'Spento', tone: 'off', disabled: false });
  });

  test('impostazioni: la riga dell\'elenco conta le azioni degli ultimi 30 giorni', () => {
    const state = logCount => S.describe(info({ logCount })).log.state;
    assertEqual(state(0), 'Ancora niente');
    assertEqual(state(1), '1 azione negli ultimi 30 giorni');
    assertEqual(state(7), '7 azioni negli ultimi 30 giorni');
  });

  test('impostazioni: promemoria attivi con l\'anticipo, oppure il motivo per cui non si possono attivare', () => {
    const state = fields => S.describe(info(fields)).reminders;
    assertEqual(state({ reminders: { enabled: true, lead: 10 } }), { state: 'Attivi · 10 minuti prima', tone: 'on' });
    assertEqual(state({ reminders: { enabled: true, lead: 0 } }).state, 'Attivi · all\'ora esatta');
    assertEqual(state({ reminders: { enabled: true, lead: 60 } }).state, 'Attivi · un\'ora prima');
    assertEqual(state({ push: 'ios-install' }), { state: 'Spenti · serve Aura sulla schermata Home', tone: 'off' });
    assertEqual(state({ push: 'unsupported' }).state, 'Non supportati da questo browser');
    assertEqual(state({ push: 'denied' }).state, 'Spenti · notifiche bloccate');
    assertEqual(state({ push: 'un-motivo-nuovo' }).state, 'Spenti');
    // Come il foglio «Promemoria e Siri»: se sono attivi lo dice, anche se adesso il browser li blocca
    assertEqual(state({ reminders: { enabled: true, lead: 15 }, push: 'denied' }).state, 'Attivi · 15 minuti prima');
  });

  test('impostazioni: con l\'avviso alla fine (P-002, passo 4) la riga lo dice', () => {
    const state = fields => S.describe(info(fields)).reminders;
    assertEqual(state({ reminders: { enabled: true, lead: 10, end: true } }), { state: 'Attivi · 10 minuti prima e alla fine', tone: 'on' });
    assertEqual(state({ reminders: { enabled: true, lead: 0, end: true } }).state, 'Attivi · all\'ora esatta e alla fine');
    assertEqual(state({ reminders: { enabled: false, lead: 10, end: true } }).state, 'Spenti', 'spenti: niente');
  });

  test('impostazioni: la riga di Siri dice se il codice c\'è', () => {
    assertEqual(S.describe(info({ connected: true })).siri, { state: 'Codice creato', tone: 'on' });
    assertEqual(S.describe(info({ connected: false })).siri, { state: 'Da configurare', tone: 'off' });
    assertEqual(S.describe(info({ connected: true })).device, { connected: true, claude: false });
  });

  test('impostazioni: la riga di Claude dice se è collegato, anche mentre lo chiede al server', () => {
    const row = fields => S.describe(info(fields)).claude;
    const claude = (links, checking = false) => ({ connected: true, claude: { links, checking } });
    assertEqual(row(claude(1)), { state: 'Collegato', tone: 'on', disabled: false });
    assertEqual(row(claude(3)), { state: 'Collegato', tone: 'on', disabled: false });
    assertEqual(row(claude(0)), { state: 'Da collegare', tone: 'off', disabled: false });
    // Lo stato sta solo in memoria: finché il server non risponde non si sa
    assertEqual(row(claude(null, true)), { state: 'Controllo…', tone: 'off', disabled: false });
    assertEqual(row(claude(null, false)), { state: 'Stato non disponibile', tone: 'off', disabled: false });
    assertEqual(row(claude('tanti')).state, 'Stato non disponibile');
    // Senza il codice del dispositivo non c'è nessun collegamento: niente da chiedere
    assertEqual(row({ connected: false, claude: { links: null, checking: false } }), { state: 'Da collegare', tone: 'off', disabled: false });
    assertEqual(row({ connected: false, claude: { links: 2, checking: false } }).state, 'Da collegare');
    // Con Claude collegato, sotto «Scollega questo dispositivo» c'è la nota su Claude
    assertEqual(S.describe(info(claude(2))).device, { connected: true, claude: true });
    assertEqual(S.describe(info(claude(null))).device, { connected: true, claude: false });
  });

  test('impostazioni: senza il server le righe dicono perché, e assistente ed elenco non si aprono', () => {
    const file = S.describe(info({ availability: 'file', assistant: { enabled: true, autoAdd: true, autoEdit: true }, logCount: 3 }));
    assertEqual(file.assistant, { state: 'Solo nell\'app pubblicata', tone: 'off', disabled: true });
    assertEqual(file.log, { state: 'Solo nell\'app pubblicata', disabled: true });
    assertEqual(file.reminders, { state: 'Solo nell\'app pubblicata', tone: 'off' });
    assertEqual(file.siri, { state: 'Solo nell\'app pubblicata', tone: 'off' });
    // Il foglio «Claude» non si apre, come quello dell'assistente; e senza server Claude non conta come collegato
    assertEqual(file.claude, { state: 'Solo nell\'app pubblicata', tone: 'off', disabled: true });
    const fileLinked = S.describe(info({ availability: 'file', connected: true, claude: { links: 1, checking: false } }));
    assertEqual([fileLinked.claude.state, fileLinked.device.claude], ['Solo nell\'app pubblicata', false]);
    // L'assistente acceso non parte da qui: al server non arriva niente
    assertEqual(file.privacy.state, 'I dati restano solo su questo dispositivo');
    const unconfigured = S.describe(info({ availability: 'unconfigured' }));
    assertEqual(unconfigured.assistant.state, 'Server non configurato');
    assertEqual(unconfigured.reminders.state, 'Server non configurato');
    assertEqual(S.describe(info({ availability: 'boh' })).siri.state, 'Server non configurato');
    // Il backup e il tema funzionano anche senza server
    assertEqual(file.backup, { state: '12 attività · 340 punti' });
    assertEqual(file.theme.state, 'Automatico: segue le impostazioni del telefono');
  });

  test('impostazioni: la riga del tema dice il nome e che cosa fa', () => {
    assertEqual(S.describe(info({ theme: 'light' })).theme.state, 'Chiaro: luminoso, ideale di giorno');
    assertEqual(S.describe(info({ theme: 'dark' })).theme.state, 'Scuro: riposante per gli occhi, perfetto la sera');
    assertEqual(S.describe(info({ theme: 'sconosciuto' })).theme.state, 'Automatico: segue le impostazioni del telefono');
  });

  test('impostazioni: privacy, la frase intera e quella breve dicono che cosa va al server', () => {
    assertEqual(S.privacyLine({ connected: false, assistantOn: false }), 'I dati restano solo su questo dispositivo.');
    assertEqual(S.privacyLine({ connected: true, assistantOn: false }), 'I dati restano su questo dispositivo: al server di Aura arrivano solo promemoria e frasi di Siri.');
    assertEqual(S.privacyLine({ connected: true, assistantOn: true }), 'I dati restano su questo dispositivo: al server di Aura arrivano solo promemoria, frasi di Siri e messaggi all\'assistente.');
    assertEqual(S.privacyShort({ connected: true, assistantOn: false }), 'Al server: solo promemoria e frasi di Siri');
    assertEqual(S.privacyShort({ connected: false, assistantOn: true }), 'Al server: promemoria, Siri e messaggi all\'assistente');
    const tone = fields => S.describe(info(fields)).privacy.tone;
    assertEqual(tone({}), 'on'); // verde solo quando al server non arriva niente
    assertEqual(tone({ connected: true }), 'off');
    assertEqual(tone({ assistant: { enabled: true, autoAdd: false, autoEdit: false } }), 'off');
    // Con lo stato di Claude già noto (nessun collegamento): con lo stato che manca vedi il test del «se», più sotto
    const on = S.describe(info({ connected: true, assistant: { enabled: true, autoAdd: false, autoEdit: false }, claude: { links: 0, checking: false } })).privacy;
    assertEqual(on.line, S.privacyLine({ connected: true, assistantOn: true }));
  });

  test('impostazioni: privacy, con Claude collegato le frasi nominano anche Claude', () => {
    assertEqual(S.privacyLine({ connected: true, assistantOn: false, claudeOn: true }), 'I dati restano su questo dispositivo: al server di Aura arrivano solo promemoria e frasi di Siri e di Claude.');
    assertEqual(S.privacyLine({ connected: true, assistantOn: true, claudeOn: true }), 'I dati restano su questo dispositivo: al server di Aura arrivano solo promemoria, frasi di Siri e di Claude, e messaggi all\'assistente.');
    assertEqual(S.privacyShort({ connected: true, assistantOn: false, claudeOn: true }), 'Al server: solo promemoria e frasi di Siri e di Claude');
    assertEqual(S.privacyShort({ connected: true, assistantOn: true, claudeOn: true }), 'Al server: promemoria, Siri, Claude e messaggi all\'assistente');
    // Senza il dispositivo collegato Claude non può scrivere da nessuna parte
    assertEqual(S.privacyLine({ connected: false, assistantOn: false, claudeOn: true }), 'I dati restano solo su questo dispositivo.');
    // Le righe delle Impostazioni e la frase in cima al foglio «Privacy» usano lo stato dei collegamenti
    const linked = S.describe(info({ connected: true, claude: { links: 1, checking: false } })).privacy;
    assertEqual(linked, {
      state: 'Al server: solo promemoria e frasi di Siri e di Claude',
      line: 'I dati restano su questo dispositivo: al server di Aura arrivano solo promemoria e frasi di Siri e di Claude.',
      tone: 'off'
    });
    assertEqual(S.describe(info({ connected: true, claude: { links: 0, checking: false } })).privacy.state, 'Al server: solo promemoria e frasi di Siri');
  });

  test('impostazioni: privacy, finché non si sa se Claude è collegato le frasi lo nominano con un «se»', () => {
    assertEqual(S.privacyLine({ connected: true, assistantOn: false, claudeOn: null }), 'I dati restano su questo dispositivo: al server di Aura arrivano solo promemoria e frasi di Siri e, se è collegato, di Claude.');
    assertEqual(S.privacyLine({ connected: true, assistantOn: true, claudeOn: null }), 'I dati restano su questo dispositivo: al server di Aura arrivano solo promemoria, frasi di Siri e, se è collegato, di Claude, e messaggi all\'assistente.');
    assertEqual(S.privacyShort({ connected: true, assistantOn: false, claudeOn: null }), 'Al server: solo promemoria e frasi di Siri e di Claude (se\u00a0collegato)');
    assertEqual(S.privacyShort({ connected: true, assistantOn: true, claudeOn: null }), 'Al server: promemoria, Siri, Claude (se\u00a0collegato) e messaggi all\'assistente');
    // Senza il dispositivo collegato Claude non può scrivere da nessuna parte, anche se non si sa niente
    assertEqual(S.privacyLine({ connected: false, assistantOn: false, claudeOn: null }), 'I dati restano solo su questo dispositivo.');
    assertEqual(S.privacyShort({ connected: false, assistantOn: true, claudeOn: null }), 'Al server: promemoria, Siri e messaggi all\'assistente');
    // La domanda al server non è finita o non è andata: la riga «Privacy» e la frase in cima al foglio lo dicono
    for (const checking of [true, false]) {
      const rows = S.describe(info({ connected: true, claude: { links: null, checking } }));
      assertEqual(rows.privacy, {
        state: 'Al server: solo promemoria e frasi di Siri e di Claude (se\u00a0collegato)',
        line: 'I dati restano su questo dispositivo: al server di Aura arrivano solo promemoria e frasi di Siri e, se è collegato, di Claude.',
        tone: 'off'
      });
      assertEqual(rows.device, { connected: true, claude: false }); // la nota sotto «Scollega» resta per Claude collegato
    }
    // Senza la domanda (nessuno stato da chiedere) vale come prima
    assertEqual(S.describe(info({ connected: true })).privacy.state, 'Al server: solo promemoria e frasi di Siri e di Claude (se\u00a0collegato)');
  });

  test('impostazioni: claudeSends dice se le frasi di Claude possono arrivare al server (null = non si sa)', () => {
    const sends = fields => S.claudeSends(info(fields));
    assertEqual(sends({}), false); // senza dispositivo collegato
    assertEqual(sends({ connected: true, claude: { links: 0, checking: false } }), false);
    assertEqual(sends({ connected: true, claude: { links: 2, checking: false } }), true);
    assertEqual(sends({ connected: true, claude: { links: null, checking: true } }), null);
    assertEqual(sends({ connected: true, claude: null }), null);
    assertEqual(sends({ connected: true, claude: { links: -1 } }), null); // un numero strano non vale come risposta
    // Senza il server (app aperta dal file, server non configurato) non arriva niente
    assertEqual(sends({ availability: 'file', connected: true, claude: { links: 2 } }), false);
    assertEqual(sends({ availability: 'unconfigured', connected: true, claude: { links: null } }), false);
  });
})();
