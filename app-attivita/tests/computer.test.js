/*
 * Test di Aura sul computer, la logica (js/computer.js, P-007 passi 7.1 e 7.3; specifica in docs/computer.md): la misura
 * della disposizione larga, che cosa dice il fondo della barra laterale (account e sincronizzazione), l'installazione dal
 * browser, per la riga «Aura sul computer» e il suo foglio, e le scorciatoie da tastiera: quale tasto fa che cosa e quando.
 */
(function () {
  'use strict';

  const { test, assert, assertEqual } = window.AuraTest;
  const C = window.Aura.computer;

  const OUT = { state: 'Facoltativo · i dati su tutti i tuoi dispositivi', tone: 'off', disabled: false };
  const IN = { state: 'Accesso fatto con Google', tone: 'on', disabled: false };
  const NO_SERVER = { state: 'Solo nell\'app pubblicata', tone: 'off', disabled: true };

  test('computer: la disposizione larga vale da 1200 px (la stessa misura del <link> di css/pc.css)', () => {
    assertEqual(C.WIDE, '(min-width: 1200px)');
  });

  test('computer: senza l\'accesso il fondo della barra laterale invita ad accedere, e apre il foglio «Account»', () => {
    assertEqual(C.footer({ account: OUT, signedIn: false, sync: null }), { text: 'Accedi per sincronizzare', tone: 'off', disabled: false });
    // Lo stato della sincronizzazione senza l'accesso non conta (è quello rimasto dall'ultima volta)
    assertEqual(C.footer({ account: OUT, signedIn: false, sync: { text: 'Sincronizzato alle 8:58', tone: 'on' } }).text, 'Accedi per sincronizzare');
  });

  test('computer: con l\'accesso il fondo dice la sincronizzazione in breve, con il suo colore', () => {
    assertEqual(C.footer({ account: IN, signedIn: true, sync: { text: 'Sincronizzato alle 8:58', tone: 'on' } }),
      { text: 'Sincronizzato alle 8:58', tone: 'on', disabled: false });
    assertEqual(C.footer({ account: IN, signedIn: true, sync: { text: 'Senza internet: riprovo da solo', tone: 'warn' } }),
      { text: 'Senza internet: riprovo da solo', tone: 'warn', disabled: false });
    assertEqual(C.footer({ account: IN, signedIn: true, sync: { text: 'Sincronizzo…', tone: 'busy' } }).tone, 'busy');
  });

  test('computer: senza il server il fondo dice perché, come la riga «Account», e non si apre', () => {
    assertEqual(C.footer({ account: NO_SERVER, signedIn: false, sync: null }), { text: 'Solo nell\'app pubblicata', tone: 'off', disabled: true });
    assertEqual(C.footer({ account: NO_SERVER, signedIn: true, sync: { text: 'Sincronizzato alle 8:58', tone: 'on' } }),
      { text: 'Solo nell\'app pubblicata', tone: 'off', disabled: true }, 'anche con una sessione rimasta');
  });

  test('computer: installare Aura, nei quattro casi (installata e aperta, appena installata, con un clic, dal menu)', () => {
    assertEqual(C.install({ standalone: true, installed: false, canPrompt: false }), {
      kind: 'standalone', row: 'Installata: la stai usando',
      status: 'Stai usando Aura installata: si apre dalla sua icona, come un programma.', tone: 'on', button: false, steps: false
    });
    assertEqual(C.install({ standalone: false, installed: true, canPrompt: false }), {
      kind: 'installed', row: 'Installata su questo computer',
      status: 'Aura è installata: la trovi tra le app del computer, con la sua icona.', tone: 'on', button: false, steps: false
    });
    assertEqual(C.install({ standalone: false, installed: false, canPrompt: true }), {
      kind: 'prompt', row: 'Si installa con un clic',
      status: 'Questo browser installa Aura con un clic.', tone: 'off', button: true, steps: true
    });
    assertEqual(C.install({ standalone: false, installed: false, canPrompt: false }), {
      kind: 'manual', row: 'Si installa dal browser',
      status: 'Si installa dal menu del browser: i passi sono qui sotto.', tone: 'off', button: false, steps: true
    });
  });

  test('computer: installata vince sull\'offerta del browser; senza dati, i passi dal menu', () => {
    assertEqual(C.install({ standalone: true, installed: true, canPrompt: true }).kind, 'standalone');
    assertEqual(C.install({ standalone: false, installed: true, canPrompt: true }).kind, 'installed');
    assertEqual(C.install({ standalone: false, installed: true, canPrompt: true }).button, false, 'niente «Installa Aura» se è già installata');
    assertEqual(C.install().kind, 'manual');
    assertEqual(C.install({}).kind, 'manual');
  });

  /* ---------- Scorciatoie da tastiera (passo 7.3) ---------- */

  // Lo stato in cui le scorciatoie valgono: accese, finestra larga, niente campo, foglio o trascinamento
  const READY = { on: true, wide: true, typing: false, sheet: false, busy: false, arrows: false, tab: 'focus', undo: false, mac: false };
  const key = (name, extra = {}) => ({ key: name, ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, repeat: false, isComposing: false, defaultPrevented: false, ...extra });
  const run = (press, state = {}) => C.shortcut(press, { ...READY, ...state });

  test('computer: le scorciatoie di ogni scheda: N, C, 1, 2, 3, / e ?, con le lettere maiuscole o minuscole', () => {
    assertEqual(['n', 'N', 'c', 'C', '1', '2', '3', '/', '?'].map(name => run(key(name))),
      ['add', 'add', 'search', 'search', 'tab:focus', 'tab:agenda', 'tab:motivation', 'write', 'help']);
    // Con Maiuscolo: «?» lo vuole sempre, «/» sulla tastiera italiana (Maiuscolo+7), N con il blocco delle maiuscole
    assertEqual([run(key('?', { shiftKey: true })), run(key('/', { shiftKey: true })), run(key('N', { shiftKey: true }))], ['help', 'write', 'add']);
    assertEqual(['motivation', 'agenda'].map(tab => run(key('n'), { tab })), ['add', 'add'], 'in ogni scheda');
    // Gli altri tasti fanno quello di sempre
    ['a', 'z', '4', '0', 'Enter', ' ', 'Escape', 'Tab', 'F1', 'Dead', 'Unidentified', 'ArrowUp', 'ArrowDown', 'Home', 'PageDown', '!', '§']
      .forEach(name => assertEqual(run(key(name), { tab: 'agenda' }), null, JSON.stringify(name)));
    // Solo i tasti dell'elenco, non i nomi che ogni oggetto ha (come in sync.js con gli id)
    ['constructor', '__proto__', 'toString', 'hasOwnProperty'].forEach(name => assertEqual(run(key(name), { tab: 'agenda' }), null, name));
  });

  test('computer: in Agenda anche ← e → (il giorno o la settimana) e T (oggi); nelle altre schede no', () => {
    const agenda = { tab: 'agenda' };
    assertEqual([run(key('ArrowLeft'), agenda), run(key('ArrowRight'), agenda), run(key('t'), agenda), run(key('T'), agenda)], ['prev', 'next', 'today', 'today']);
    assertEqual([run(key('ArrowLeft')), run(key('ArrowRight')), run(key('t'))], [null, null, null], 'in Focus');
    assertEqual(run(key('t'), { tab: 'motivation' }), null);
    // Tenute premute le frecce continuano; le altre scorciatoie valgono una volta sola
    assertEqual(run(key('ArrowRight', { repeat: true }), agenda), 'next');
    assertEqual([run(key('n', { repeat: true })), run(key('2', { repeat: true })), run(key('t', { repeat: true }), agenda)], [null, null, null]);
    // Maiuscolo con le frecce allarga una selezione: resta così; sugli elementi che usano già le frecce, restano loro
    assertEqual(run(key('ArrowLeft', { shiftKey: true }), agenda), null);
    assertEqual(run(key('ArrowLeft'), { tab: 'agenda', arrows: true }), null);
    assertEqual(run(key('t'), { tab: 'agenda', arrows: true }), 'today', 'gli altri tasti valgono anche lì');
  });

  test('computer: Ctrl+Z (⌘Z sul Mac) è «Annulla» solo mentre si vede l\'avviso, e da solo', () => {
    const ctrl = extra => key('z', { ctrlKey: true, ...extra });
    assertEqual(run(ctrl(), { undo: true }), 'undo');
    assertEqual(run(key('Z', { ctrlKey: true }), { undo: true }), 'undo', 'con il blocco delle maiuscole');
    assertEqual(run(ctrl(), { undo: false }), null, 'senza l\'avviso fa quello di sempre');
    assertEqual(run(ctrl(), { undo: true, tab: 'agenda' }), 'undo', 'in ogni scheda');
    [ctrl({ shiftKey: true }), ctrl({ altKey: true }), ctrl({ metaKey: true }), ctrl({ repeat: true }), key('z', { metaKey: true }), key('z', { altKey: true })]
      .forEach(press => assertEqual(run(press, { undo: true }), null, JSON.stringify(press)));
    // Sul Mac è ⌘Z; Ctrl+Z no
    assertEqual(run(key('z', { metaKey: true }), { undo: true, mac: true }), 'undo');
    assertEqual(run(ctrl(), { undo: true, mac: true }), null);
    // Con Ctrl, ⌘ o Alt (anche AltGr, che è Ctrl+Alt) gli altri tasti restano del browser e del sistema
    [key('n', { ctrlKey: true }), key('c', { ctrlKey: true }), key('c', { metaKey: true }), key('1', { ctrlKey: true }), key('t', { ctrlKey: true }), key('n', { metaKey: true }), key('n', { altKey: true }),
      key('/', { ctrlKey: true, altKey: true }), key('ArrowLeft', { altKey: true }), key('ArrowLeft', { ctrlKey: true }), key('ArrowLeft', { metaKey: true })]
      .forEach(press => {
        assertEqual(run(press, { tab: 'agenda', undo: true }), null, JSON.stringify(press));
        assertEqual(run(press, { tab: 'agenda', undo: true, mac: true }), null, 'Mac: ' + JSON.stringify(press));
      });
  });

  test('computer: mai mentre scrivi, con un foglio aperto, trascinando, con l\'interruttore spento o con la finestra stretta', () => {
    const presses = [[key('n'), {}], [key('c'), {}], [key('2'), {}], [key('/'), {}], [key('?'), {}], [key('ArrowLeft'), { tab: 'agenda' }],
      [key('t'), { tab: 'agenda' }], [key('z', { ctrlKey: true }), { undo: true }]];
    // Prima la prova che, senza nessuno dei cinque motivi, valgono tutte
    presses.forEach(([press, state]) => assert(run(press, state) !== null, JSON.stringify(press)));
    [{ typing: true }, { sheet: true }, { busy: true }, { on: false }, { wide: false }].forEach(off => {
      presses.forEach(([press, state]) => assertEqual(run(press, { ...state, ...off }), null, JSON.stringify(off) + ' ' + press.key));
    });
    // Un tasto già usato da un altro elemento (le frecce tra i giorni del calendario), o mentre si compone un carattere
    assertEqual(run(key('ArrowRight', { defaultPrevented: true }), { tab: 'agenda' }), null);
    assertEqual(run(key('n', { isComposing: true })), null);
    assertEqual([run(null), run({}), run({ key: 5 })], [null, null, null]);
  });

  test('computer: l\'elenco del foglio ha ogni scorciatoia, e ogni scorciatoia dell\'elenco funziona', () => {
    assertEqual(C.SHORTCUTS.map(group => group.title), ['Ovunque', 'In Agenda', 'Con il fuoco su un\'attività', 'Scegliere più attività', 'Avvisi e fogli']);
    const ARROW = { '←': 'ArrowLeft', '→': 'ArrowRight' };
    const actions = [];
    C.SHORTCUTS.forEach(group => group.rows.forEach(row => row.keys.forEach(combo => {
      if (combo[0] === 'Esc' || combo[1] === 'Invio') return; // Esc chiude i fogli da sé; Ctrl+Invio lo sente «Più attività» (js/ui-many.js)
      if (group.title === 'Scegliere più attività') return; // sono clic e tasti di js/ui-pick.js: tests/ui-pick.test.js
      if (group.title === 'Con il fuoco su un\'attività') return; // li sente js/ui-order.js: tests/ui-order.test.js
      const press = combo[0] === 'mod' ? key(combo[1].toLowerCase(), { ctrlKey: true }) : key(ARROW[combo[0]] || combo[0]);
      const action = run(press, { tab: group.title === 'In Agenda' ? 'agenda' : 'focus', undo: true });
      assert(action !== null, combo.join('+') + ' non fa niente');
      actions.push(action);
    })));
    assertEqual(actions, ['add', 'search', 'tab:focus', 'tab:agenda', 'tab:motivation', 'write', 'help', 'prev', 'next', 'today', 'undo']);
  });

  test('computer: i tasti dell\'elenco, come si vedono e come si leggono; Ctrl o ⌘; le frasi dell\'interruttore', () => {
    assertEqual(C.keyLabel('N'), { shown: 'N', spoken: null });
    assertEqual(C.keyLabel('mod'), { shown: 'Ctrl', spoken: null });
    assertEqual(C.keyLabel('mod', true), { shown: '⌘', spoken: 'Comando' });
    assertEqual([C.keyLabel('Alt'), C.keyLabel('Alt', true)], [{ shown: 'Alt', spoken: null }, { shown: '⌥', spoken: 'Opzione' }]);
    assertEqual(['←', '→', '↑', '↓', '/', '?'].map(name => C.keyLabel(name).spoken), ['freccia sinistra', 'freccia destra', 'freccia su', 'freccia giù', 'barra', 'punto interrogativo']);
    assertEqual([C.keyLabel('Esc').spoken, C.keyLabel('constructor').spoken], [null, null]);
    assertEqual(C.TEXTS.keys, { on: 'Accese · premi ? per l\'elenco', off: 'Spente' });
  });
})();
