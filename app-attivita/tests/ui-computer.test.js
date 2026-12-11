/*
 * Test di Aura sul computer nella pagina (js/ui-computer.js, P-007 passo 7.1; specifica in docs/computer.md): il fondo
 * della barra laterale e il foglio «Aura sul computer», con elementi finti che hanno gli stessi id di quelli veri, fuori
 * dallo schermo. L'offerta del browser di installare Aura (l'evento beforeinstallprompt) è un evento finto. Lo stato del
 * modulo va solo avanti (un'offerta si usa una volta, «installata» resta), quindi l'ordine dei test conta.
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
    document.body.appendChild(box);
    return box;
  }

  /** Un test: `ui` è ui-computer.js avviato sugli elementi finti; `app.info` è ciò che dice footerInfo(). */
  function computerTest(name, body) {
    test('Aura sul computer (pagina): ' + name, async () => {
      const box = fixture();
      const app = { info: { account: OUT, signedIn: false, sync: null }, opened: [], accounts: 0, rows: 0 };
      const ui = UI.init({
        openSheet: sheet => app.opened.push(sheet.id),
        setupSheet: () => {},
        setAutofocus: () => {},
        showPart: () => {},
        openAccount: () => { app.accounts++; },
        footerInfo: () => app.info,
        onInstallChange: () => { app.rows++; },
        onWide: () => {}
      });
      try {
        await body({ ui, app, el: id => document.getElementById(id) });
      } finally {
        box.remove();
      }
    });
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
})();
