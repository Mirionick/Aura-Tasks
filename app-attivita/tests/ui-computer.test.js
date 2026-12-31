/*
 * Test di Aura sul computer nella pagina (js/ui-computer.js, P-007 passi 7.1 e 7.3; specifica in docs/computer.md): il
 * fondo della barra laterale, il foglio «Aura sul computer» e le scorciatoie da tastiera, con elementi finti che hanno gli
 * stessi id di quelli veri, fuori dallo schermo. L'offerta del browser di installare Aura (l'evento beforeinstallprompt)
 * è un evento finto. Lo stato del modulo va solo avanti (un'offerta si usa una volta, «installata» resta), quindi
 * l'ordine dei test conta. Per le scorciatoie la finestra larga è finta (matchMedia), così i test non dipendono dalla
 * finestra in cui girano (quella della CI è larga 780 px).
 */
(function () {
  'use strict';

  const { test, assert, assertEqual } = window.AuraTest;
  const { computerUI: UI, computer: C } = window.Aura;

  const OUT = { state: 'Facoltativo · i dati su tutti i tuoi dispositivi', tone: 'off', disabled: false };
  const IN = { state: 'Accesso fatto con Google', tone: 'on', disabled: false };
  const NO_SERVER = { state: 'Solo nell\'app pubblicata', tone: 'off', disabled: true };
  const STATUS = kind => C.TEXTS.install[kind].status;

  /** Il fondo della barra laterale e il foglio, con gli stessi id di quelli veri, fuori dallo schermo. */
  function fixture() {
    const old = document.getElementById('computer-finto');
    if (old) old.remove();
    const box = document.createElement('div');
    box.id = 'computer-finto';
    box.style.position = 'fixed';
    box.style.left = '-10000px';
    box.style.top = '0';
    const make = (tag, id, parent) => {
      const el = document.createElement(tag);
      el.id = id;
      parent.appendChild(el);
      return el;
    };
    const foot = make('div', 'side-foot', box);
    const button = make('button', 'side-account', foot);
    make('span', 'side-account-dot', button);
    make('span', 'side-account-state', button);
    const sheet = make('div', 'computer-sheet', box);
    make('h2', 'computer-sheet-title', sheet);
    make('p', 'computer-status', sheet).tabIndex = -1;
    make('button', 'computer-install', sheet).hidden = true;
    make('ul', 'computer-steps', sheet);
    make('button', 'computer-account', sheet);
    // Le scorciatoie (passo 7.3): il contenuto, il fondo della barra laterale, il foglio e la riga delle Impostazioni
    make('main', 'main', box).tabIndex = -1;
    const keys = make('button', 'side-keys', foot);
    make('kbd', 'side-keys-hint', keys);
    make('span', 'side-keys-off', keys).hidden = true;
    const keysSheet = make('div', 'keys-sheet', box);
    make('h2', 'keys-sheet-title', keysSheet);
    make('input', 'keys-on', keysSheet).type = 'checkbox';
    make('div', 'keys-list', keysSheet);
    make('input', 'setting-keys', box).type = 'checkbox';
    make('span', 'setting-keys-state', box);
    document.body.appendChild(box);
    return box;
  }

  /** La finestra larga (o stretta), finta: ui-computer.js la legge una volta, in init(). */
  function withWide(matches, run) {
    const real = window.matchMedia;
    window.matchMedia = query => (query === C.WIDE ? { matches, media: query, addEventListener() {}, removeEventListener() {} } : real.call(window, query));
    try {
      return run();
    } finally {
      window.matchMedia = real;
    }
  }

  /**
   * Un test: `ui` è ui-computer.js avviato sugli elementi finti; `app.info` è ciò che dice footerInfo(). Per le
   * scorciatoie: `app.prefs`, la scheda aperta (`app.tab`), l'avviso con «Annulla» (`app.undo`), il trascinamento
   * (`app.dragging`) e in `app.ran` le scorciatoie fatte; `wide` (true o false) finge la finestra larga o stretta.
   */
  function computerTest(name, body, { wide = null } = {}) {
    test('Aura sul computer (pagina): ' + name, async () => {
      const box = fixture();
      const app = {
        info: { account: OUT, signedIn: false, sync: null }, opened: [], accounts: 0, rows: 0,
        prefs: { shortcuts: true }, tab: 'focus', undo: false, dragging: false, ran: [], onRun: null
      };
      const context = {
        openSheet: sheet => app.opened.push(sheet.id),
        setupSheet: () => {},
        setAutofocus: () => {},
        showPart: () => {},
        openAccount: () => { app.accounts++; },
        footerInfo: () => app.info,
        onInstallChange: () => { app.rows++; },
        onWide: () => {},
        getPrefs: () => app.prefs,
        setPrefs: change => { app.prefs = { ...app.prefs, ...change }; },
        activeTab: () => app.tab,
        canUndo: () => app.undo,
        isDragging: () => app.dragging,
        runShortcut: action => {
          app.ran.push(action);
          if (app.onRun) app.onRun(action);
        }
      };
      const ui = wide === null ? UI.init(context) : withWide(wide, () => UI.init(context));
      try {
        await body({ ui, app, el: id => document.getElementById(id) });
      } finally {
        box.remove();
      }
    });
  }

  /** Un tasto premuto su `target` (di solito la pagina, senza fuoco): restituisce l'evento, per vedere se è stato fermato. */
  function press(key, options = {}, target = document.body) {
    const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...options });
    target.dispatchEvent(event);
    return event;
  }

  /** Un'offerta finta del browser (beforeinstallprompt): `outcome` è la scelta della persona, oppure 'error'. */
  function offer(outcome) {
    const event = new Event('beforeinstallprompt');
    event.prompted = 0;
    event.prompt = () => {
      event.prompted++;
      return outcome === 'error' ? Promise.reject(new Error('la finestra non si è aperta')) : Promise.resolve();
    };
    event.userChoice = Promise.resolve({ outcome: outcome === 'error' ? 'dismissed' : outcome, platform: 'web' });
    return event;
  }

  const settle = () => new Promise(resolve => setTimeout(resolve, 0));

  computerTest('il fondo della barra laterale dice account e sincronizzazione, e apre il foglio «Account»', async ({ ui, app, el }) => {
    assertEqual(el('side-account-state').textContent, 'Accedi per sincronizzare');
    assertEqual(el('side-account-dot').dataset.tone, 'off');
    assert(!el('side-account').disabled);
    assertEqual(app.rows, 1, 'all\'avvio aggiorna anche la riga delle Impostazioni');
    el('side-account').click();
    assertEqual(app.accounts, 1);
    app.info = { account: IN, signedIn: true, sync: { text: 'Sincronizzato alle 8:58', tone: 'on' } };
    ui.renderFooter();
    assertEqual(el('side-account-state').textContent, 'Sincronizzato alle 8:58');
    assertEqual(el('side-account-dot').dataset.tone, 'on');
    app.info = { account: IN, signedIn: true, sync: { text: 'Senza internet: riprovo da solo', tone: 'warn' } };
    ui.renderFooter();
    assertEqual(el('side-account-dot').dataset.tone, 'warn');
    app.info = { account: NO_SERVER, signedIn: false, sync: null };
    ui.renderFooter();
    assertEqual(el('side-account-state').textContent, 'Solo nell\'app pubblicata');
    assert(el('side-account').disabled, 'senza il server non si apre');
  });

  computerTest('il foglio, senza l\'offerta del browser: i passi dal menu, niente «Installa Aura»', async ({ ui, app, el }) => {
    assertEqual(ui.installInfo(), { standalone: false, installed: false, canPrompt: false });
    ui.open();
    assertEqual(app.opened, ['computer-sheet']);
    assertEqual(el('computer-status').textContent, STATUS('manual'));
    assertEqual(el('computer-status').dataset.tone, 'off');
    assert(el('computer-install').hidden, 'niente pulsante');
    assert(!el('computer-steps').hidden, 'i passi per Edge, Chrome e Safari');
    el('computer-account').click();
    assertEqual(app.accounts, 1, '«Account» apre il suo foglio');
    app.info = { account: NO_SERVER, signedIn: false, sync: null };
    ui.open();
    assert(el('computer-account').disabled, 'senza il server «Account» non si apre');
  });

  computerTest('con l\'offerta del browser compare «Installa Aura»; se si rifiuta, restano i passi dal menu', async ({ ui, app, el }) => {
    const rows = app.rows;
    const first = offer('dismissed');
    window.dispatchEvent(first);
    assertEqual(ui.installInfo().canPrompt, true);
    assertEqual(el('computer-status').textContent, STATUS('prompt'));
    assert(!el('computer-install').hidden && !el('computer-steps').hidden, 'il pulsante e, sotto, i passi');
    assertEqual(app.rows, rows + 1, 'la riga delle Impostazioni si aggiorna da sola');
    el('computer-install').click();
    await settle();
    assertEqual(first.prompted, 1, 'la finestra del browser');
    assertEqual(el('computer-status').textContent, STATUS('manual'), 'rifiutata: i passi dal menu');
    assert(el('computer-install').hidden);
    assert(document.activeElement === el('computer-status'), 'il fuoco sulla riga che dice com\'è finita');
    el('computer-install').click();
    await settle();
    assertEqual(first.prompted, 1, 'un\'offerta si usa una volta sola');
    // Il browser offre di nuovo, ma la sua finestra non si apre: restano i passi, senza errori nella pagina
    const second = offer('error');
    window.dispatchEvent(second);
    el('computer-install').click();
    await settle();
    assertEqual(second.prompted, 1);
    assertEqual(el('computer-status').textContent, STATUS('manual'));
    assertEqual(ui.installInfo().installed, false);
  });

  computerTest('installata con un clic: lo dice, senza pulsante né passi, e resta così', async ({ ui, el }) => {
    const accepted = offer('accepted');
    window.dispatchEvent(accepted);
    el('computer-install').click();
    await settle();
    assertEqual(accepted.prompted, 1);
    assertEqual(ui.installInfo(), { standalone: false, installed: true, canPrompt: false });
    assertEqual(el('computer-status').textContent, STATUS('installed'));
    assertEqual(el('computer-status').dataset.tone, 'on');
    assert(el('computer-install').hidden && el('computer-steps').hidden);
    // Un'altra offerta del browser non torna a dire «Si installa con un clic»; appinstalled conferma
    window.dispatchEvent(offer('accepted'));
    assertEqual(el('computer-status').textContent, STATUS('installed'));
    assert(el('computer-install').hidden);
    window.dispatchEvent(new Event('appinstalled'));
    assertEqual(ui.installInfo(), { standalone: false, installed: true, canPrompt: false });
  });

  /* ---------- Scorciatoie da tastiera (passo 7.3) ---------- */

  computerTest('scorciatoie: ogni tasto fa la sua cosa, al posto di quello che farebbe; gli altri tasti restano come sono', async ({ app, el }) => {
    const n = press('n');
    assertEqual(app.ran, ['add']);
    assert(n.defaultPrevented, 'il tasto non fa anche quello che farebbe');
    ['c', '1', '2', '3', '/'].forEach(key => press(key));
    press('/', { shiftKey: true }); // sulla tastiera italiana «/» è Maiuscolo+7
    assertEqual(app.ran, ['add', 'search', 'tab:focus', 'tab:agenda', 'tab:motivation', 'write', 'write']);
    const other = press('a');
    const enter = press('Enter');
    const escape = press('Escape');
    assert(!other.defaultPrevented && !enter.defaultPrevented && !escape.defaultPrevented, 'gli altri tasti fanno quello di sempre');
    assertEqual(app.ran.length, 7);
    // Frecce e T solo in Agenda
    press('ArrowRight');
    press('t');
    assertEqual(app.ran.length, 7, 'fuori dall\'Agenda niente');
    app.tab = 'agenda';
    press('ArrowRight');
    press('ArrowLeft', { repeat: true });
    press('T');
    assertEqual(app.ran.slice(7), ['next', 'prev', 'today']);
    assertEqual(app.opened, [], 'nessun foglio');
  }, { wide: true });

  computerTest('scorciatoie: «?» e il fondo della barra laterale aprono il foglio con l\'elenco a gruppi', async ({ app, el }) => {
    const help = press('?', { shiftKey: true });
    assert(help.defaultPrevented);
    assertEqual(app.opened, ['keys-sheet']);
    assertEqual(app.ran, [], 'il foglio lo apre ui-computer.js');
    el('side-keys').click();
    assertEqual(app.opened, ['keys-sheet', 'keys-sheet']);
    const titles = Array.from(el('keys-list').querySelectorAll('.keys__title')).map(title => title.textContent);
    assertEqual(titles, ['Ovunque', 'In Agenda', 'Con il fuoco su un\'attività', 'Scegliere più attività', 'Avvisi e fogli']);
    const rows = Array.from(el('keys-list').querySelectorAll('.keys__row'));
    assertEqual(rows.length, 15);
    assertEqual(rows.map(row => row.querySelector('.keys__what').textContent), C.SHORTCUTS.flatMap(group => group.rows.map(row => row.text)));
    // Ogni lista ha il nome del suo gruppo
    el('keys-list').querySelectorAll('.keys').forEach(list => assertEqual(document.getElementById(list.getAttribute('aria-labelledby')).className, 'keys__title'));
    // «1 2 3»: tre tasti; «Ctrl + Z» (o «⌘ + Z» sul Mac): due tasti con il «+» in mezzo
    assertEqual(rows[2].querySelectorAll('kbd').length, 3);
    const undo = rows.find(row => row.textContent.includes('«Annulla»'));
    assertEqual(undo.querySelectorAll('kbd').length, 2);
    assertEqual(undo.querySelector('.keys__plus').textContent, '+');
    assert(['Ctrl', '⌘'].includes(undo.querySelector('kbd').textContent.replace('Comando', '')), 'Ctrl, o ⌘ sul Mac');
    // Un segno si vede, e il lettore dello schermo legge la sua parola
    const question = rows[4].querySelector('kbd');
    assertEqual(question.querySelector('[aria-hidden="true"]').textContent, '?');
    assertEqual(question.querySelector('.sr-only').textContent, 'punto interrogativo');
    assertEqual(rows[0].querySelector('kbd').textContent, 'N');
    assertEqual(rows[0].querySelector('kbd').children.length, 0, 'una lettera si legge da sé');
  }, { wide: true });

  computerTest('scorciatoie: l\'interruttore, nelle Impostazioni e nel foglio, le spegne e le riaccende', async ({ app, el }) => {
    assert(el('setting-keys').checked && el('keys-on').checked);
    assertEqual(el('setting-keys-state').textContent, C.TEXTS.keys.on);
    assertEqual(el('setting-keys-state').dataset.tone, 'on');
    assert(!el('side-keys-hint').hidden && el('side-keys-off').hidden, 'il «?» accanto a «Scorciatoie»');
    el('setting-keys').click();
    assertEqual(app.prefs.shortcuts, false);
    assert(!el('keys-on').checked, 'anche l\'interruttore del foglio');
    assertEqual(el('setting-keys-state').textContent, C.TEXTS.keys.off);
    assertEqual(el('setting-keys-state').dataset.tone, 'off');
    assert(el('side-keys-hint').hidden, 'il «?» sparisce');
    assert(!el('side-keys-off').hidden && el('side-keys-off').textContent === 'Spente', 'al suo posto «Spente»');
    // Spente: nessun tasto fa niente, nemmeno «?» e Ctrl+Z; il fondo della barra laterale apre ancora il foglio
    app.tab = 'agenda';
    app.undo = true;
    const presses = [press('n'), press('2'), press('?', { shiftKey: true }), press('ArrowLeft'), press('t'), press('z', { ctrlKey: true }), press('z', { metaKey: true })];
    assertEqual(app.ran, []);
    assertEqual(app.opened, []);
    assert(presses.every(event => !event.defaultPrevented), 'i tasti fanno quello di sempre');
    el('side-keys').click();
    assertEqual(app.opened, ['keys-sheet']);
    el('keys-on').click();
    assertEqual(app.prefs.shortcuts, true);
    assert(el('setting-keys').checked && !el('side-keys-hint').hidden && el('side-keys-off').hidden);
    press('n');
    assertEqual(app.ran, ['add']);
  }, { wide: true });

  computerTest('scorciatoie: mai mentre scrivi in un campo, con un foglio aperto o mentre trascini una card', async ({ app, el }) => {
    const box = document.getElementById('computer-finto');
    const field = (tag, type) => {
      const item = document.createElement(tag);
      if (type) item.type = type;
      box.appendChild(item);
      return item;
    };
    app.undo = true; // in un campo Ctrl+Z annulla quello che si è scritto, anche con l'avviso in vista
    const fields = [field('input', 'text'), field('input', 'search'), field('input', 'time'), field('input', 'number'), field('textarea'), field('select')];
    const editable = field('div');
    editable.contentEditable = 'true';
    fields.push(editable);
    fields.forEach(item => {
      item.focus();
      const event = press('n', {}, item);
      assert(!event.defaultPrevented, 'in ' + item.tagName + ' ' + (item.type || '') + ' il tasto scrive');
      press('z', { ctrlKey: true }, item);
    });
    assertEqual(app.ran, []);
    // Una casella da spuntare non è un campo dove si scrive; un pulsante di opzione tiene le sue frecce
    const check = field('input', 'checkbox');
    press('n', {}, check);
    assertEqual(app.ran, ['add']);
    app.tab = 'agenda';
    const radio = field('input', 'radio');
    const arrow = press('ArrowRight', {}, radio);
    assert(!arrow.defaultPrevented, 'la freccia sceglie l\'opzione accanto');
    press('t', {}, radio);
    assertEqual(app.ran, ['add', 'today']);
    // Con un foglio aperto vale solo Esc, che lo chiude da sé
    const sheet = field('dialog');
    sheet.setAttribute('open', '');
    press('n');
    press('?', { shiftKey: true });
    assertEqual(app.ran.length, 2);
    assertEqual(app.opened, []);
    sheet.removeAttribute('open');
    // Mentre una card si trascina con il mouse
    app.dragging = true;
    press('n');
    assertEqual(app.ran.length, 2);
    app.dragging = false;
    // Già usato da un altro (come le frecce tra i giorni del calendario), oppure mentre si compone un carattere
    const grid = field('div');
    grid.addEventListener('keydown', event => event.preventDefault());
    press('ArrowRight', {}, grid);
    press('n', { isComposing: true });
    assertEqual(app.ran.length, 2);
    press('n');
    assertEqual(app.ran, ['add', 'today', 'add']);
  }, { wide: true });

  computerTest('scorciatoie: con la finestra stretta (il telefono, l\'iPad in verticale) non valgono', async ({ app }) => {
    const events = [press('n'), press('2'), press('?', { shiftKey: true })];
    assertEqual(app.ran, []);
    assertEqual(app.opened, []);
    assert(events.every(event => !event.defaultPrevented));
  }, { wide: false });

  computerTest('scorciatoie: Ctrl+Z (⌘Z sul Mac) preme «Annulla» solo finché si vede l\'avviso', async ({ app, el }) => {
    // Il tasto giusto per questo computer: l'elenco del foglio dice Ctrl, o ⌘ sul Mac
    const mac = el('keys-list').textContent.includes('⌘');
    const undo = (options = {}) => press('z', { [mac ? 'metaKey' : 'ctrlKey']: true, ...options });
    const nothing = undo();
    assert(!nothing.defaultPrevented, 'senza l\'avviso Ctrl+Z fa quello di sempre');
    app.undo = true;
    const done = undo();
    assert(done.defaultPrevented);
    assertEqual(app.ran, ['undo']);
    undo({ shiftKey: true });          // «Ripeti»
    undo({ altKey: true });            // AltGr
    undo({ repeat: true });            // tenuto premuto
    press('z', { [mac ? 'ctrlKey' : 'metaKey']: true }); // l'altro tasto
    press('n', { [mac ? 'metaKey' : 'ctrlKey']: true }); // Ctrl+N resta del browser
    press('ArrowLeft', { altKey: true }); // Alt+← è «Indietro» del browser
    assertEqual(app.ran, ['undo']);
  }, { wide: true });

  computerTest('scorciatoie: se il fuoco era nel contenuto e il suo elemento sparisce, va al contenuto invece di perdersi', async ({ app, el }) => {
    const section = document.createElement('section');
    const button = document.createElement('button');
    button.textContent = 'Una card';
    section.appendChild(button);
    el('main').appendChild(section);
    // La scheda cambia: la sezione con il fuoco si nasconde
    app.onRun = () => { section.hidden = true; };
    button.focus();
    press('2', {}, button);
    assertEqual(app.ran, ['tab:agenda']);
    assert(document.activeElement === el('main'), 'la scheda cambiata: il fuoco passa al contenuto');
    // Il giorno ridisegnato: l'elemento con il fuoco non c'è più
    section.hidden = false;
    button.focus();
    app.tab = 'agenda';
    app.onRun = () => { button.remove(); };
    press('ArrowRight', {}, button);
    assert(document.activeElement === el('main'), 'il giorno ridisegnato: il fuoco passa al contenuto');
    // Il fuoco fuori dal contenuto (sulla pagina) resta dov'è; e un foglio che si apre lo prende lui
    el('main').blur();
    app.onRun = null;
    press('ArrowLeft');
    assert(document.activeElement === document.body, 'il fuoco resta sulla pagina');
    const other = document.createElement('button');
    el('keys-sheet').appendChild(other);
    const inside = document.createElement('button');
    el('main').appendChild(inside);
    inside.focus();
    app.onRun = () => other.focus();
    press('n', {}, inside);
    assert(document.activeElement === other, 'il fuoco nel foglio che si è aperto');
  }, { wide: true });
})();
