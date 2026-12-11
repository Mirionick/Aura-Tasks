/*
 * Test di Aura sul computer, la logica (js/computer.js, P-007 passo 7.1; specifica in docs/computer.md): la misura della
 * disposizione larga, che cosa dice il fondo della barra laterale (account e sincronizzazione) e l'installazione dal
 * browser, per la riga «Aura sul computer» e il suo foglio.
 */
(function () {
  'use strict';

  const { test, assertEqual } = window.AuraTest;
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
})();
