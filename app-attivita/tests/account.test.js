/*
 * Test di js/account.js (P-002, passo 5a, prova tecnica): il verificatore PKCE e la sua challenge (con l'esempio della
 * RFC 7636), il ritorno da Google letto dopo il «#», la sessione e l'accesso in corso salvati su questo dispositivo.
 * "Adesso" è fisso: giovedì 10/12/2026 alle 15:00 (ora locale).
 */
(function () {
  'use strict';

  const { test, assert, assertEqual } = window.AuraTest;
  const { account: A, storage } = window.Aura;

  const NOW = new Date(2026, 11, 10, 15, 0).getTime();
  const MINUTE = 60 * 1000;
  const DAY = 24 * 60 * MINUTE;
  // RFC 7636, appendice B: i 32 byte, il verificatore e la challenge S256
  const RFC_BYTES = [116, 24, 223, 180, 151, 153, 224, 37, 79, 250, 96, 125, 216, 173, 187, 186, 22, 212, 37, 77, 105, 214, 191,
    240, 91, 88, 5, 88, 83, 132, 141, 121];
  const RFC_VERIFIER = 'dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk';
  const RFC_CHALLENGE = 'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM';
  const SESSION = 'aura.' + 'S'.repeat(20) + '_-' + 'x'.repeat(21);
  const CODE = 'C'.repeat(40) + '_-9';

  /** Salva e poi rimette com'erano le chiavi dell'accesso nel localStorage della pagina dei test. */
  function withStorage(fn) {
    const saved = [A.KEY, A.PENDING_KEY].map(key => [key, localStorage.getItem(key)]);
    try {
      fn();
    } finally {
      saved.forEach(([key, value]) => {
        if (value === null) localStorage.removeItem(key);
        else localStorage.setItem(key, value);
      });
    }
  }

  test('accesso: il verificatore e la challenge S256 sono quelli dell\'esempio della RFC 7636', async () => {
    assertEqual(A.makeVerifier(new Uint8Array(RFC_BYTES)), RFC_VERIFIER);
    assertEqual(await A.challengeFor(RFC_VERIFIER), RFC_CHALLENGE);
    const one = A.newVerifier();
    const two = A.newVerifier();
    assert(/^[A-Za-z0-9_-]{43}$/.test(one), 'verificatore di 43 caratteri base64url: ' + one);
    assert(one !== two, 'nuovo a ogni accesso');
    assert(/^[A-Za-z0-9_-]{43}$/.test(await A.challengeFor(one)));
  });

  test('accesso: si comincia dal server di Aura, con la challenge dell\'app', () => {
    assertEqual(A.startUrl('https://aura.example.dev', RFC_CHALLENGE), 'https://aura.example.dev/auth/google?challenge=' + RFC_CHALLENGE);
  });

  test('accesso: il ritorno da Google dopo il «#»: codice, motivi noti, tutto il resto', () => {
    assertEqual(A.readReturn('#accesso=' + CODE), { code: CODE });
    assertEqual(A.readReturn('accesso=' + CODE), { code: CODE }, 'anche senza «#»');
    assertEqual(A.readReturn('#accesso=' + CODE + '&altro=1'), { code: CODE });
    ['config', 'scaduto', 'annullato', 'google', 'pieno', 'troppi'].forEach(reason => {
      assertEqual(A.readReturn('#accesso-errore=' + reason), { error: reason }, reason);
    });
    // Un codice malformato non parte: vale come accesso scaduto
    ['#accesso=', '#accesso=corto', '#accesso=' + CODE + 'x', '#accesso=' + CODE.slice(1) + '+', '#accesso=' + CODE.slice(1) + '%2F']
      .forEach(hash => assertEqual(A.readReturn(hash), { error: 'scaduto' }, hash));
    // Un motivo sconosciuto diventa «google», anche quelli che sembrano proprietà degli oggetti
    ['strano', '', 'toString', '__proto__', 'constructor'].forEach(reason => {
      assertEqual(A.readReturn('#accesso-errore=' + reason), { error: 'google' }, reason);
    });
    [null, undefined, '', '#', '#altro=1', '#add=latte'].forEach(hash => {
      assertEqual(A.readReturn(hash), null, String(hash));
    });
  });

  test('accesso: dall\'indirizzo sparisce solo la parte dell\'accesso', () => {
    assertEqual(A.cleanHash('#accesso=' + CODE), '');
    assertEqual(A.cleanHash('#accesso-errore=annullato'), '');
    assertEqual(A.cleanHash('#accesso=' + CODE + '&altro=1'), '#altro=1');
    assertEqual(A.cleanHash(''), '');
  });

  test('accesso: i testi degli errori, uno per motivo; quelli sconosciuti come «google»', () => {
    assertEqual(A.errorText('config'), 'L\'accesso con Google non è ancora attivo sul server di Aura.');
    assertEqual(A.errorText('scaduto'), 'L\'accesso è scaduto o non è partito da qui: riprova.');
    assertEqual(A.errorText('annullato'), 'Accesso annullato: non è cambiato niente.');
    assertEqual(A.errorText('pieno'), 'Per ora il server di Aura non accetta account nuovi: riprova domani.');
    assertEqual(A.errorText('troppi'), 'Troppi tentativi: riprova tra qualche minuto.');
    ['google', 'strano', 'toString', undefined].forEach(reason => {
      assertEqual(A.errorText(reason), 'Google non ha completato l\'accesso: riprova tra poco.', String(reason));
    });
    Object.keys(A.ERRORS).forEach(reason => assert(/[.!]$/.test(A.errorText(reason)), 'frase intera: ' + reason));
  });

  test('accesso: la sessione salvata si ripulisce; un codice del dispositivo non è una sessione', () => {
    const good = { session: SESSION, expiresAt: NOW + 90 * DAY, since: NOW - DAY, obtainedAt: NOW };
    assertEqual(A.normalizeSession(good), good);
    assertEqual(A.normalizeSession({ ...good, since: 'ieri', obtainedAt: -5, extra: 'via' }),
      { session: SESSION, expiresAt: NOW + 90 * DAY, since: 0, obtainedAt: 0 });
    [
      null, 'testo', {}, { ...good, session: undefined }, { ...good, expiresAt: undefined }, { ...good, expiresAt: '1' },
      { ...good, session: 'codiceDiProvaA_0123456789abcdefXYZ' }, // il codice del dispositivo: 32 caratteri, senza «aura.»
      { ...good, session: SESSION.slice(0, -1) }, { ...good, session: SESSION + 'x' }, { ...good, session: SESSION.replace('_', '+') },
      { ...good, session: 'AURA' + SESSION.slice(4) }, { ...good, session: 42 }
    ].forEach((raw, i) => assertEqual(A.normalizeSession(raw), null, 'caso ' + i));
    assertEqual(A.sessionFromServer({ session: SESSION, expiresAt: NOW + 90 * DAY, since: NOW - DAY }, NOW), good);
    assertEqual(A.sessionFromServer({ session: SESSION, expiresAt: NOW + 90 * DAY }, NOW).since, 0);
    assertEqual(A.sessionFromServer({ session: 'no', expiresAt: 1 }, NOW), null);
    assertEqual(A.sessionFromServer(null, NOW), null);
  });

  test('accesso: un token nuovo dopo 7 giorni, sull\'orologio del telefono', () => {
    const account = { session: SESSION, expiresAt: NOW + 90 * DAY, since: 0, obtainedAt: NOW };
    assertEqual(A.needsRefresh(account, NOW), false);
    assertEqual(A.needsRefresh(account, NOW + 7 * DAY - 1), false);
    assertEqual(A.needsRefresh(account, NOW + 7 * DAY), true);
    assertEqual(A.needsRefresh({ ...account, obtainedAt: 0 }, NOW), true, 'senza data si rinnova');
    assertEqual(A.needsRefresh(account, NOW - MINUTE), true, 'l\'orologio è tornato indietro: si rinnova');
    assertEqual(A.needsRefresh(null, NOW), false);
  });

  test('accesso: l\'accesso in corso vale 10 minuti, con il verificatore giusto', () => {
    const pending = { verifier: RFC_VERIFIER, startedAt: NOW };
    assertEqual(A.normalizePending(pending, NOW), pending);
    assertEqual(A.normalizePending({ ...pending, extra: 1 }, NOW + 10 * MINUTE), pending, 'fino a 10 minuti');
    assertEqual(A.normalizePending(pending, NOW + 10 * MINUTE + 1), null, 'dopo, scaduto');
    assertEqual(A.normalizePending(pending, NOW - MINUTE), pending, 'l\'orologio indietro di un minuto si tollera');
    assertEqual(A.normalizePending(pending, NOW - MINUTE - 1), null);
    [null, {}, { ...pending, verifier: RFC_VERIFIER.slice(1) }, { ...pending, verifier: RFC_VERIFIER + 'x' },
      { ...pending, verifier: RFC_VERIFIER.replace('-', '.') }, { ...pending, startedAt: undefined }, { ...pending, startedAt: 'adesso' }]
      .forEach((raw, i) => assertEqual(A.normalizePending(raw, NOW), null, 'caso ' + i));
  });

  test('accesso: la data dell\'account e la risposta del server sullo stato', () => {
    assertEqual(A.sinceLine({ since: new Date(2026, 11, 10, 9, 0).getTime() }), 'Account creato il 10 dicembre 2026.');
    assertEqual(A.sinceLine({ since: 0 }), 'Account di Aura collegato al tuo account Google.');
    assertEqual(A.sinceLine(null), 'Account di Aura collegato al tuo account Google.');
    assertEqual(A.readStatus({ since: 5, expiresAt: 9, refreshAt: 7 }), { since: 5, expiresAt: 9 });
    assertEqual(A.readStatus({ expiresAt: 9 }), { since: 0, expiresAt: 9 });
    assertEqual(A.readStatus({ since: 5 }), null);
    assertEqual(A.readStatus(null), null);
  });

  test('accesso: salvato su questo dispositivo, si rilegge, si toglie; nel backup non c\'è', () => {
    withStorage(() => {
      const account = { session: SESSION, expiresAt: NOW + 90 * DAY, since: NOW - DAY, obtainedAt: NOW };
      assert(A.saveSession(account));
      assertEqual(A.loadSession(), account);
      assertEqual(JSON.parse(localStorage.getItem('aura-tasks:account')), account, 'nella sua chiave, fuori dai dati dell\'app');
      // Il backup si fa solo dallo stato delle attività: anche con l'accesso salvato, la sessione non c'è
      const state = storage.emptyState();
      assert(!storage.backupFile(state, NOW).text.includes(SESSION), 'la sessione non va nel backup');
      assert(A.clearSession());
      assertEqual(A.loadSession(), null);
      localStorage.setItem('aura-tasks:account', '{non è JSON');
      assertEqual(A.loadSession(), null, 'dati rovinati: nessun accesso');

      assert(A.savePending({ verifier: RFC_VERIFIER, startedAt: NOW }));
      assertEqual(A.loadPending(NOW + MINUTE), { verifier: RFC_VERIFIER, startedAt: NOW });
      assertEqual(A.loadPending(NOW + 11 * MINUTE), null);
      assert(A.clearPending());
      assertEqual(localStorage.getItem('aura-tasks:accesso'), null);
    });
  });
})();
