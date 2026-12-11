/*
 * Test dell'accesso con Google nella pagina (js/ui-account.js, P-002 passo 5a): «Accedi con Google», il ritorno con il
 * codice dopo il «#», lo stato chiesto all'apertura del foglio, il rinnovo dopo 7 giorni, «Esci», «Elimina l'account e i
 * dati dal server», l'accesso fatto in un'altra finestra e ciò che serve alla sincronizzazione (passo 5b). Con un foglio finto che ha gli stessi id di
 * quello vero e con il server finto (le funzioni di Aura.remote.api): nessuna richiesta vera, nessuna pagina lasciata.
 * Alla fine di ogni test tornano com'erano il server, il localStorage e l'indirizzo della pagina.
 */
(function () {
  'use strict';

  const { test, assert, assertEqual } = window.AuraTest;
  const A = Aura.account;
  const R = Aura.remote;

  const MINUTE = 60 * 1000;
  const DAY = 24 * 60 * MINUTE;
  const SESSION = 'aura.' + 'a'.repeat(40) + '_-1';
  const NEXT = 'aura.' + 'b'.repeat(40) + '_-2';
  const CODE = 'c'.repeat(40) + '_-3';
  const VERIFIER = 'dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk';
  const API = ['accountConfig', 'accountSession', 'accountStatus', 'accountRefresh', 'accountSignOut', 'accountDelete'];
  const TEXTS = {
    in: 'Hai fatto l\'accesso con Google.',
    out: 'Non hai fatto l\'accesso: Aura funziona come sempre, senza account.',
    expired: 'L\'accesso non vale più: accedi di nuovo con Google.'
  };

  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
  async function until(check, what, ms = 2000) {
    const end = performance.now() + ms;
    while (!check()) {
      if (performance.now() > end) throw new Error('non succede: ' + what);
      await wait(5);
    }
  }
  const reply = (status, data = null) => ({ ok: status >= 200 && status < 300, status, data });
  const fresh = () => ({ session: SESSION, expiresAt: Date.now() + 90 * DAY, since: Date.now() - DAY, obtainedAt: Date.now() });

  /* ---------- Il foglio finto e il contesto che app.js dà a ui-account.js ---------- */

  /** Il foglio con gli stessi id di quello vero, fuori dallo schermo ma visibile: così il focus si può controllare. */
  function fixture() {
    const old = document.getElementById('account-finto');
    if (old) old.remove();
    const make = (tag, id, children = [], focusable = false) => {
      const el = document.createElement(tag);
      if (id) el.id = id;
      if (tag === 'button') el.type = 'button';
      if (focusable) el.tabIndex = -1;
      el.append(...children);
      return el;
    };
    const confirm = make('div', 'account-confirm', [
      make('p', 'account-confirm-text', [], true), make('button', 'account-confirm-ok'), make('button', 'account-confirm-cancel')
    ]);
    const box = make('div', 'account-finto', [make('div', 'account-sheet', [
      make('h2', 'account-sheet-title', [], true),
      make('p', 'account-status'),
      make('section', 'account-out', [make('h3', 'account-out-title', [], true), make('button', 'account-sign-in')]),
      make('section', 'account-in', [make('p', 'account-since'), make('button', 'account-sign-out'), make('button', 'account-delete'), confirm])
    ])]);
    box.style.position = 'fixed';
    box.style.left = '-10000px';
    box.style.top = '0';
    document.body.append(box);
  }

  /**
   * Un lucchetto finto con le regole di Web Locks che servono qui (uno alla volta per nome, nell'ordine delle richieste),
   * senza passare dal browser: nella CI Chrome gira con un tempo virtuale, e la risposta del lucchetto vero arriva dopo
   * secondi di quel tempo. Il lucchetto vero tra due finestre si prova nel browser (vedi accesso-google.md, «Prove»).
   */
  function fakeLocks() {
    const tails = new Map();
    return {
      request(name, callback) {
        const run = (tails.get(name) || Promise.resolve()).then(() => callback({ name, mode: 'exclusive' }));
        tails.set(name, run.then(() => {}, () => {}));
        return run;
      }
    };
  }

  function makeCtx() {
    const log = { opened: 0, changes: 0, navigated: [], told: [] };
    return {
      log,
      locks: fakeLocks(),
      openSheet: () => { log.opened++; },
      setupSheet: () => {},
      setAutofocus: () => {},
      showPart: () => {},
      navigate: url => { log.navigated.push(url); },
      onChange: () => { log.changes++; },
      // Gli avvisi per la sincronizzazione (js/ui-sync.js, attraverso app.js)
      onSignedIn: () => { log.told.push('in'); },
      onSignedOut: () => { log.told.push('out'); },
      onDeleted: () => { log.told.push('deleted'); }
    };
  }

  /**
   * Un test dell'accesso nella pagina: il server finto risponde con `replies` (si possono cambiare durante il test) e
   * segna le richieste in `calls`; `init()` rifà il foglio finto e riavvia ui-account.js.
   */
  function accountTest(name, body) {
    test('account nella pagina: ' + name, async () => {
      const saved = {
        api: API.map(key => [key, R.api[key]]),
        storage: [A.KEY, A.PENDING_KEY].map(key => [key, localStorage.getItem(key)]),
        url: location.href
      };
      const calls = [];
      const replies = {
        accountConfig: reply(200, { google: true }),
        accountSession: reply(201, { session: SESSION, expiresAt: Date.now() + 90 * DAY, since: Date.now() }),
        accountStatus: reply(200, { since: Date.now() - DAY, expiresAt: Date.now() + 80 * DAY, refreshAt: Date.now() + DAY }),
        accountRefresh: reply(200, { session: NEXT, expiresAt: Date.now() + 90 * DAY, since: Date.now() - DAY }),
        accountSignOut: reply(200, { ok: true }),
        accountDelete: reply(200, { ok: true })
      };
      API.forEach(key => {
        R.api[key] = (...args) => {
          calls.push({ name: key, args });
          return Promise.resolve(replies[key]);
        };
      });
      localStorage.removeItem(A.KEY);
      localStorage.removeItem(A.PENDING_KEY);
      const ctx = makeCtx();
      const el = id => document.getElementById(id);
      const count = key => calls.filter(call => call.name === key).length;
      const init = () => {
        fixture();
        return Aura.accountUI.init(ctx);
      };
      try {
        await body({ init, ctx, log: ctx.log, el, calls, replies, count });
        await wait(10); // niente di questo test arriva in quello dopo
      } finally {
        saved.api.forEach(([key, fn]) => { R.api[key] = fn; });
        saved.storage.forEach(([key, value]) => {
          if (value === null) localStorage.removeItem(key);
          else localStorage.setItem(key, value);
        });
        history.replaceState(history.state, '', saved.url);
        const box = document.getElementById('account-finto');
        if (box) box.remove();
      }
    });
  }

  const setHash = hash => history.replaceState(history.state, '', location.pathname + location.search + hash);

  /* ---------- Accedi ---------- */

  accountTest('«Accedi con Google» chiede se Google è attivo, salva il verificatore e va al server con la sua challenge', async ({ init, log, el, calls, count }) => {
    const ui = init();
    assertEqual(ui.state(), { signedIn: false });
    assertEqual(el('account-status').textContent, TEXTS.out);
    assert(!el('account-out').hidden && el('account-in').hidden);
    el('account-sign-in').click();
    assertEqual(el('account-status').textContent, 'Ti porto da Google…');
    assert(el('account-sign-in').disabled, 'un tocco solo');
    await until(() => log.navigated.length === 1, 'va al server');
    const pending = A.loadPending(Date.now());
    assert(pending, 'il verificatore è salvato, per il ritorno');
    const url = new URL(log.navigated[0]);
    assertEqual(url.origin + url.pathname, R.serverUrl() + '/auth/google');
    assertEqual(url.searchParams.get('challenge'), await A.challengeFor(pending.verifier), 'la challenge S256 del verificatore');
    assertEqual(calls.map(call => call.name), ['accountConfig']);
    assert(el('account-sign-in').disabled, 'resta occupato finché la pagina cambia');
    // Tornando indietro da Google, la pagina può riapparire com'era: si può riprovare
    window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
    assert(!el('account-sign-in').disabled);
    el('account-sign-in').click();
    await until(() => log.navigated.length === 2, 'secondo tentativo');
    assertEqual(count('accountConfig'), 1, 'il server ha già detto che Google è attivo');
    assert(A.loadPending(Date.now()).verifier !== pending.verifier, 'verificatore nuovo a ogni tentativo');
  });

  accountTest('server senza Google, server di prima o senza internet: non si parte, e si dice perché', async ({ init, log, el, replies }) => {
    replies.accountConfig = reply(200, { google: false });
    init().open();
    await until(() => el('account-status').textContent === A.errorText('config'), 'Google non attivo, all\'apertura');
    assert(el('account-sign-in').disabled, 'con Google spento sul server il pulsante non serve');

    replies.accountConfig = reply(404, { error: 'Indirizzo sconosciuto' });
    init();
    el('account-sign-in').click();
    await until(() => el('account-status').textContent === 'Il server di Aura non è ancora pronto per l\'accesso: va aggiornato.', '404');
    assert(!el('account-sign-in').disabled, 'si può riprovare');

    replies.accountConfig = reply(0);
    init();
    el('account-sign-in').click();
    await until(() => el('account-status').textContent === R.troubleMessage(reply(0), navigator.onLine), 'senza rete');
    assertEqual(log.navigated.length, 0, 'il telefono non lascia Aura');
    assertEqual(localStorage.getItem(A.PENDING_KEY), null, 'nessun verificatore salvato');
  });

  /* ---------- Il ritorno da Google ---------- */

  accountTest('il ritorno con il codice: sparisce subito dall\'indirizzo e, con il verificatore, diventa la sessione', async ({ init, log, el, calls, count }) => {
    A.savePending({ verifier: VERIFIER, startedAt: Date.now() - MINUTE });
    setHash('#accesso=' + CODE);
    const ui = init();
    const finishing = ui.resume();
    assertEqual(location.hash, '', 'il codice non resta nell\'indirizzo né nella cronologia');
    assertEqual(localStorage.getItem(A.PENDING_KEY), null, 'il verificatore si usa una volta sola');
    assertEqual(el('account-status').textContent, 'Completo l\'accesso…');
    assertEqual(log.opened, 1, 'il foglio «Account» si apre');
    await finishing;
    assertEqual(calls.map(call => [call.name, call.args]), [['accountSession', [CODE, VERIFIER]]], 'mentre finisce non si chiede altro');
    const saved = A.loadSession();
    assertEqual(saved.session, SESSION);
    assert(Math.abs(saved.obtainedAt - Date.now()) < 5000, 'ricevuta adesso');
    assertEqual(ui.state(), { signedIn: true });
    assertEqual(el('account-status').textContent, 'Accesso fatto: Google ti ha riportato in Aura.');
    assert(el('account-out').hidden && !el('account-in').hidden);
    assertEqual(el('account-since').textContent, A.sinceLine(saved));
    assert(log.changes > 0, 'le righe delle Impostazioni si aggiornano');
    assertEqual(count('accountStatus'), 0);
  });

  accountTest('il ritorno senza verificatore, con un errore o con un codice rifiutato: nessuna sessione, e si dice perché', async ({ init, log, el, replies, count }) => {
    // Nessun accesso partito da qui (un altro browser, o i dati cancellati)
    setHash('#accesso=' + CODE);
    let ui = init();
    await ui.resume();
    assertEqual(location.hash, '');
    assertEqual(count('accountSession'), 0, 'senza verificatore il codice non va al server');
    assertEqual(el('account-status').textContent, A.errorText('scaduto'));
    assertEqual(ui.state(), { signedIn: false });

    // Partito più di 10 minuti fa
    A.savePending({ verifier: VERIFIER, startedAt: Date.now() - 11 * MINUTE });
    setHash('#accesso=' + CODE);
    ui = init();
    await ui.resume();
    assertEqual(count('accountSession'), 0);
    assertEqual(el('account-status').textContent, A.errorText('scaduto'));
    assertEqual(localStorage.getItem(A.PENDING_KEY), null);

    // Annullato su Google; il resto dell'indirizzo resta
    A.savePending({ verifier: VERIFIER, startedAt: Date.now() });
    setHash('#altro=1&accesso-errore=annullato');
    ui = init();
    await ui.resume();
    assertEqual(location.hash, '#altro=1');
    assertEqual(el('account-status').textContent, A.errorText('annullato'));
    assertEqual(localStorage.getItem(A.PENDING_KEY), null, 'il verificatore non serve più');

    // Il server rifiuta il codice (scaduto, o già usato): il suo motivo
    A.savePending({ verifier: VERIFIER, startedAt: Date.now() });
    replies.accountSession = reply(400, { error: 'L\'accesso è scaduto o non è partito da qui: riprova.' });
    setHash('#accesso=' + CODE);
    ui = init();
    await ui.resume();
    assertEqual(count('accountSession'), 1);
    assertEqual(el('account-status').textContent, 'L\'accesso è scaduto o non è partito da qui: riprova.');
    assertEqual(A.loadSession(), null);
    assertEqual(ui.state(), { signedIn: false });

    // Senza niente dopo il «#» non succede niente
    const opened = log.opened;
    ui = init();
    await ui.resume();
    assertEqual(log.opened, opened);
  });

  /* ---------- Con l'accesso fatto ---------- */

  accountTest('aprendo il foglio si chiede se l\'accesso vale ancora; se non vale, si esce con il motivo', async ({ init, el, calls, replies, count }) => {
    A.saveSession(fresh());
    const ui = init();
    assertEqual(ui.state(), { signedIn: true });
    ui.open();
    await until(() => count('accountStatus') === 1 && el('account-status').textContent === TEXTS.in, 'stato chiesto');
    assertEqual(calls.find(call => call.name === 'accountStatus').args, [SESSION], 'con la sessione, non con il codice del dispositivo');
    assertEqual(count('accountRefresh'), 0, 'token recente: niente rinnovo');

    replies.accountStatus = reply(401, { error: TEXTS.expired });
    ui.open();
    await until(() => A.loadSession() === null, 'sessione tolta');
    assertEqual(el('account-status').textContent, TEXTS.expired);
    assertEqual(ui.state(), { signedIn: false });
    assert(!el('account-out').hidden && el('account-in').hidden);

    // Senza accesso, aprire il foglio chiede solo se Google è attivo
    calls.length = 0;
    ui.open();
    await until(() => calls.length === 1, 'una domanda');
    assertEqual(calls[0].name, 'accountConfig');
  });

  accountTest('dopo 7 giorni un token nuovo; se il server non risponde resta quello di prima; se non vale, si esce', async ({ init, el, calls, replies, count }) => {
    const old = { ...fresh(), obtainedAt: Date.now() - 8 * DAY };
    A.saveSession(old);
    let ui = init();
    ui.open();
    await until(() => A.loadSession().session === NEXT, 'token nuovo salvato');
    assertEqual(calls.find(call => call.name === 'accountRefresh').args, [SESSION]);
    assert(Date.now() - A.loadSession().obtainedAt < 5000);
    assertEqual(ui.state(), { signedIn: true });

    A.saveSession(old);
    replies.accountRefresh = reply(0);
    ui = init();
    ui.open();
    await until(() => count('accountRefresh') === 2, 'secondo rinnovo');
    await wait(20);
    assertEqual(A.loadSession().session, SESSION, 'resta il token di prima: si riprova la prossima volta');
    assertEqual(ui.state(), { signedIn: true });

    replies.accountRefresh = reply(401, { error: TEXTS.expired });
    ui = init();
    ui.open();
    await until(() => A.loadSession() === null, 'fuori');
    assertEqual(el('account-status').textContent, TEXTS.expired);
  });

  accountTest('«Esci» toglie l\'accesso da questo dispositivo anche se il server non risponde', async ({ init, el, calls, replies }) => {
    A.saveSession(fresh());
    let ui = init();
    ui.open();
    await until(() => el('account-status').textContent === TEXTS.in, 'accesso controllato');
    el('account-sign-out').click();
    assertEqual(el('account-status').textContent, 'Esco…');
    assert(el('account-sign-out').disabled);
    await until(() => A.loadSession() === null, 'uscito');
    assertEqual(calls.find(call => call.name === 'accountSignOut').args, [SESSION]);
    assertEqual(el('account-status').textContent, 'Sei uscito: su questo dispositivo non c\'è più l\'accesso.');
    assertEqual(ui.state(), { signedIn: false });
    assert(document.activeElement === el('account-out-title'), 'il focus va dove si accede di nuovo');

    for (const [answer, text] of [
      [reply(0), 'Sei uscito da questo dispositivo. Il server di Aura non ha risposto: lì l\'accesso scade da solo.'],
      [reply(401, { error: TEXTS.expired }), 'Sei uscito: su questo dispositivo non c\'è più l\'accesso.']
    ]) {
      A.saveSession(fresh());
      replies.accountSignOut = answer;
      ui = init();
      el('account-sign-out').click();
      await until(() => A.loadSession() === null, 'uscito, risposta ' + answer.status);
      assertEqual(el('account-status').textContent, text);
    }
  });

  accountTest('«Elimina l\'account e i dati dal server»: conferma nel foglio; senza risposta non cambia niente; poi si elimina', async ({ init, el, calls, replies, count }) => {
    A.saveSession(fresh());
    let ui = init();
    ui.open();
    await until(() => el('account-status').textContent === TEXTS.in, 'accesso controllato');
    el('account-delete').click();
    assert(el('account-delete').hidden && !el('account-confirm').hidden, 'la conferma prende il posto del pulsante');
    assert(document.activeElement === el('account-confirm-text'), 'focus su account-confirm-text');
    el('account-confirm-cancel').click();
    assert(!el('account-delete').hidden && el('account-confirm').hidden);
    assert(document.activeElement === el('account-delete'), 'focus su account-delete');
    assertEqual(count('accountDelete'), 0);

    replies.accountDelete = reply(0);
    el('account-delete').click();
    el('account-confirm-ok').click();
    assertEqual(el('account-status').textContent, 'Elimino l\'account…');
    assert(el('account-confirm-ok').disabled && el('account-confirm-cancel').disabled);
    await until(() => el('account-status').textContent === R.troubleMessage(reply(0), navigator.onLine), 'motivo');
    assertEqual(A.loadSession().session, SESSION, 'senza il server l\'account resta, e l\'accesso anche');
    assertEqual(ui.state(), { signedIn: true });
    assert(document.activeElement === el('account-delete'), 'focus su account-delete');

    replies.accountDelete = reply(200, { ok: true });
    el('account-delete').click();
    el('account-confirm-ok').click();
    await until(() => A.loadSession() === null, 'eliminato');
    assertEqual(calls.filter(call => call.name === 'accountDelete').map(call => call.args), [[SESSION], [SESSION]]);
    assertEqual(el('account-status').textContent, 'Account eliminato: sul server di Aura non resta niente di tuo. I dati su questo dispositivo restano.');
    assert(document.activeElement === el('account-out-title'), 'focus su account-out-title');

    // L'accesso non valeva più: l'account non si può eliminare da qui, e lo si dice
    A.saveSession(fresh());
    replies.accountDelete = reply(401, { error: TEXTS.expired });
    ui = init();
    el('account-delete').click();
    el('account-confirm-ok').click();
    await until(() => A.loadSession() === null, 'fuori');
    assertEqual(el('account-status').textContent,
      'L\'accesso non vale più, quindi l\'account non si può eliminare da qui: accedi di nuovo con Google e poi tocca «Elimina l\'account e i dati dal server».');
  });

  accountTest('una risposta arrivata dopo un cambio fatto in un\'altra finestra non tocca la sessione salvata', async ({ init, el, calls, count }) => {
    // Mentre questa finestra aspetta il server, un'altra salva una sessione nuova (o esce), e l'evento `storage` non è
    // ancora arrivato: lo fa `elsewhere`, dentro la richiesta finta.
    const meanwhile = (name, answer, elsewhere) => (...args) => {
      calls.push({ name, args });
      elsewhere();
      return Promise.resolve(answer);
    };
    const renewed = () => A.saveSession({ ...fresh(), session: NEXT });
    const expired = reply(401, { error: TEXTS.expired });

    // Il rinnovo dopo 7 giorni: il server rifiuta il token di prima, perché l'altra finestra l'ha appena cambiato
    A.saveSession({ ...fresh(), obtainedAt: Date.now() - 8 * DAY });
    R.api.accountRefresh = meanwhile('accountRefresh', expired, renewed);
    let ui = init();
    ui.open();
    await until(() => count('accountRefresh') === 1, 'rinnovo chiesto');
    await wait(20);
    assertEqual(A.loadSession() && A.loadSession().session, NEXT, 'resta il token nuovo dell\'altra finestra');
    assertEqual(ui.state(), { signedIn: true });
    assertEqual(el('account-status').textContent, TEXTS.in);

    // Il controllo dello stato, rifiutato per lo stesso motivo
    A.saveSession(fresh());
    R.api.accountStatus = meanwhile('accountStatus', expired, renewed);
    ui = init();
    ui.open();
    await until(() => count('accountStatus') === 2, 'stato chiesto');
    await wait(20);
    assertEqual(A.loadSession() && A.loadSession().session, NEXT, 'il 401 non cancella la sessione nuova');
    assertEqual(ui.state(), { signedIn: true });

    // Il controllo dello stato riuscito, ma intanto l'altra finestra ha cambiato token: non si riscrive quello di prima
    const old = { ...fresh(), obtainedAt: Date.now() - 8 * DAY };
    A.saveSession(old);
    R.api.accountStatus = meanwhile('accountStatus',
      reply(200, { since: Date.now() - DAY, expiresAt: Date.now() + 80 * DAY, refreshAt: Date.now() + DAY }), renewed);
    ui = init();
    ui.open();
    await until(() => count('accountStatus') === 3, 'stato chiesto');
    await wait(20);
    assertEqual(A.loadSession() && A.loadSession().session, NEXT, 'il token nuovo non torna quello di prima');
    assertEqual(count('accountRefresh'), 1, 'niente rinnovo con il token di prima');
    assertEqual(ui.state(), { signedIn: true });

    // ... e se l'altra finestra è uscita, si esce anche qui
    A.saveSession(fresh());
    R.api.accountStatus = meanwhile('accountStatus',
      reply(200, { since: Date.now() - DAY, expiresAt: Date.now() + 80 * DAY, refreshAt: Date.now() + DAY }), () => A.clearSession());
    ui = init();
    ui.open();
    await until(() => count('accountStatus') === 4, 'stato chiesto');
    await wait(20);
    assertEqual(A.loadSession(), null, '«Esci» dell\'altra finestra resta');
    assertEqual(ui.state(), { signedIn: false });

    // «Elimina l'account e i dati dal server» con il token appena cambiato altrove: l'account resta, e si chiede di nuovo
    A.saveSession(fresh());
    R.api.accountDelete = meanwhile('accountDelete', expired, renewed);
    ui = init();
    el('account-delete').click();
    el('account-confirm-ok').click();
    await until(() => count('accountDelete') === 1, 'eliminazione chiesta');
    await wait(20);
    assertEqual(el('account-status').textContent,
      'L\'accesso è appena cambiato in un\'altra finestra: tocca di nuovo «Elimina l\'account e i dati dal server».');
    assertEqual(A.loadSession() && A.loadSession().session, NEXT, 'l\'accesso resta, con il token nuovo');
    assertEqual(ui.state(), { signedIn: true });
    assert(!el('account-delete').hidden && el('account-confirm').hidden, 'di nuovo il pulsante, senza la conferma');
    assert(document.activeElement === el('account-delete'), 'focus su account-delete');
  });

  accountTest('mentre un\'altra finestra rinnova il token, questa aspetta il suo turno e usa la sessione salvata dopo', async ({ init, ctx, el, calls, count }) => {
    // L'altra finestra tiene il lucchetto dell'account, come durante un rinnovo con la risposta ancora in viaggio, e
    // prima di lasciarlo salva il token nuovo (o esce). Questa finestra non chiede niente al server con il token di prima.
    const renewedText = 'L\'accesso è appena cambiato in un\'altra finestra: tocca di nuovo «Elimina l\'account e i dati dal server».';
    let release = null;
    const hold = async () => {
      let held = false;
      const done = ctx.locks.request('aura-tasks:account', () => new Promise(resolve => {
        held = true;
        release = () => {
          release = null;
          resolve();
          return done;
        };
      }));
      await until(() => held, 'lucchetto preso dall\'altra finestra');
    };
    const renewed = () => A.saveSession({ ...fresh(), session: NEXT });
    try {
      // Aprendo il foglio con un token di 8 giorni: lo stato si chiede dopo, con il token nuovo, e il rinnovo non serve più
      A.saveSession({ ...fresh(), obtainedAt: Date.now() - 8 * DAY });
      let ui = init();
      await hold();
      ui.open();
      await wait(30);
      assertEqual(calls.length, 0, 'niente al server finché l\'altra finestra non ha finito');
      renewed();
      await release();
      await until(() => count('accountStatus') === 1, 'stato chiesto');
      assertEqual(calls.find(call => call.name === 'accountStatus').args, [NEXT], 'con il token nuovo');
      await wait(20);
      assertEqual(count('accountRefresh'), 0, 'niente secondo rinnovo con il token di prima');
      assertEqual(A.loadSession() && A.loadSession().session, NEXT);
      assertEqual(ui.state(), { signedIn: true });
      assertEqual(el('account-status').textContent, TEXTS.in);

      // «Esci»: al server va il token nuovo, poi l'accesso si toglie
      A.saveSession(fresh());
      ui = init();
      await hold();
      el('account-sign-out').click();
      assertEqual(el('account-status').textContent, 'Esco…');
      await wait(30);
      assertEqual(count('accountSignOut'), 0, '«Esci» aspetta l\'altra finestra');
      renewed();
      await release();
      await until(() => A.loadSession() === null, 'uscito');
      assertEqual(calls.filter(call => call.name === 'accountSignOut').map(call => call.args), [[NEXT]], 'con il token nuovo');
      assertEqual(ui.state(), { signedIn: false });

      // ... e se intanto l'altra finestra è uscita, non c'è niente da chiedere al server
      A.saveSession(fresh());
      ui = init();
      await hold();
      el('account-sign-out').click();
      A.clearSession();
      await release();
      await until(() => el('account-status').textContent === 'Sei uscito: su questo dispositivo non c\'è più l\'accesso.', 'uscito');
      assertEqual(count('accountSignOut'), 1, 'nessuna richiesta in più');
      assertEqual(ui.state(), { signedIn: false });

      // «Elimina»: la conferma era per l'accesso di prima, quindi con il token cambiato si chiede di toccare di nuovo
      A.saveSession(fresh());
      ui = init();
      await hold();
      el('account-delete').click();
      el('account-confirm-ok').click();
      assertEqual(el('account-status').textContent, 'Elimino l\'account…');
      renewed();
      await release();
      await until(() => el('account-status').textContent === renewedText, 'si chiede di nuovo');
      assertEqual(count('accountDelete'), 0, 'niente eliminato con il token di prima');
      assertEqual(A.loadSession() && A.loadSession().session, NEXT);
      assertEqual(ui.state(), { signedIn: true });
      assert(!el('account-delete').hidden && el('account-confirm').hidden, 'di nuovo il pulsante, senza la conferma');
      assert(document.activeElement === el('account-delete'), 'focus su account-delete');
      el('account-delete').click();
      el('account-confirm-ok').click();
      await until(() => A.loadSession() === null, 'eliminato');
      assertEqual(calls.filter(call => call.name === 'accountDelete').map(call => call.args), [[NEXT]], 'con il token nuovo');

      // ... e se intanto l'altra finestra è uscita (e l'evento `storage` è già arrivato), il foglio mostra l'uscita
      // senza chiedere niente
      A.saveSession(fresh());
      ui = init();
      await hold();
      el('account-delete').click();
      el('account-confirm-ok').click();
      A.clearSession();
      window.dispatchEvent(new StorageEvent('storage', { key: A.KEY }));
      assertEqual(el('account-status').textContent, 'Elimino l\'account…', 'finché aspetta, resta la frase di prima');
      await release();
      await until(() => el('account-status').textContent === TEXTS.out, 'il foglio mostra l\'uscita');
      assertEqual(count('accountDelete'), 1, 'nessuna richiesta in più');
      assert(document.activeElement === el('account-out-title'), 'focus su account-out-title');

      // Il ritorno da Google: il codice diventa la sessione solo quando l'altra finestra ha finito
      A.savePending({ verifier: VERIFIER, startedAt: Date.now() - MINUTE });
      setHash('#accesso=' + CODE);
      ui = init();
      await hold();
      const finishing = ui.resume();
      await wait(30);
      assertEqual(count('accountSession'), 0, 'il codice aspetta l\'altra finestra');
      renewed();
      await release();
      await finishing;
      assertEqual(calls.filter(call => call.name === 'accountSession').map(call => call.args), [[CODE, VERIFIER]]);
      assertEqual(A.loadSession() && A.loadSession().session, SESSION, 'l\'accesso appena fatto prende il posto di quello di prima');
      assertEqual(ui.state(), { signedIn: true });
    } finally {
      if (release) await release();
    }
  });

  accountTest('l\'accesso fatto o tolto in un\'altra finestra si vede tornando su Aura', async ({ init, log, el }) => {
    const ui = init();
    assertEqual(ui.state(), { signedIn: false });
    let changes = log.changes;
    localStorage.setItem(A.KEY, JSON.stringify(fresh()));
    window.dispatchEvent(new StorageEvent('storage', { key: A.KEY }));
    assertEqual(ui.state(), { signedIn: true });
    assert(log.changes > changes, 'le Impostazioni si aggiornano');
    assert(!el('account-in').hidden);

    localStorage.removeItem(A.KEY);
    window.dispatchEvent(new Event('focus'));
    assertEqual(ui.state(), { signedIn: false }, 'tornando su Aura si rilegge');

    changes = log.changes;
    window.dispatchEvent(new StorageEvent('storage', { key: 'aura-tasks' }));
    window.dispatchEvent(new Event('focus'));
    assertEqual(log.changes, changes, 'senza cambi, niente da rifare');
  });

  /* ---------- Per la sincronizzazione (passo 5b) ---------- */

  accountTest('per la sincronizzazione: avvisi di accesso, uscita, scadenza ed eliminazione', async ({ init, log, el, replies }) => {
    A.savePending({ verifier: VERIFIER, startedAt: Date.now() - MINUTE });
    setHash('#accesso=' + CODE);
    let ui = init();
    await ui.resume();
    assertEqual(log.told, ['in'], 'accesso fatto: la sincronizzazione parte');
    assert(ui.signedIn());
    el('account-sign-out').click();
    await until(() => !ui.signedIn(), 'uscito');
    assertEqual(log.told, ['in', 'out'], '«Esci»: la sincronizzazione si ferma');

    A.saveSession(fresh());
    replies.accountStatus = reply(401, { error: TEXTS.expired });
    ui = init();
    ui.open();
    await until(() => !ui.signedIn(), 'accesso scaduto');
    assertEqual(log.told, ['in', 'out', 'out'], 'accesso scaduto: come un\'uscita');

    A.saveSession(fresh());
    ui = init();
    el('account-delete').click();
    el('account-confirm-ok').click();
    await until(() => !ui.signedIn(), 'eliminato');
    assertEqual(log.told, ['in', 'out', 'out', 'deleted'], 'eliminato: la sincronizzazione dimentica la base');
  });

  accountTest('per la sincronizzazione: la sessione salvata adesso, con il lucchetto, e un 401 che la toglie solo se è ancora quella', async ({ init, log, el }) => {
    let ui = init();
    assertEqual(await ui.withSession(async session => session), null, 'senza accesso');
    A.saveSession(fresh());
    assertEqual(await ui.withSession(async session => session), SESSION, 'la sessione salvata, anche se il foglio non lo sapeva');
    assert(ui.signedIn());

    // Uno alla volta: «Esci» aspetta che la sincronizzazione finisca, e lei finisce con la sessione che aveva
    let release = null;
    const held = new Promise(resolve => { release = resolve; });
    const syncing = ui.withSession(async session => {
      await held;
      return session;
    });
    el('account-sign-out').click();
    await wait(20);
    assert(ui.signedIn(), '«Esci» aspetta il lucchetto');
    release();
    assertEqual(await syncing, SESSION);
    await until(() => !ui.signedIn(), 'poi esce');

    // Un 401 per una sessione che un'altra finestra ha già cambiato non tocca quella nuova
    A.saveSession({ ...fresh(), session: NEXT });
    ui = init();
    ui.expired(SESSION);
    assertEqual(A.loadSession().session, NEXT);
    assert(ui.signedIn());
    assertEqual(log.told.filter(name => name === 'out').length, 1, 'solo «Esci» di prima');
    ui.expired(NEXT);
    assertEqual(A.loadSession(), null, 'la sessione di adesso non vale più');
    assert(!ui.signedIn());
    assertEqual(el('account-status').textContent, TEXTS.expired);
    assertEqual(log.told.filter(name => name === 'out').length, 2);
  });
  accountTest('«Accedi con Google» dal tour: il foglio si apre e l\'accesso parte subito, con una domanda sola al server', async ({ init, log, el, count }) => {
    const ui = init();
    ui.signIn();
    assertEqual(log.opened, 1, 'il foglio «Account» si apre');
    assertEqual(el('account-status').textContent, 'Ti porto da Google…');
    await until(() => log.navigated.length === 1, 'va al server');
    assertEqual(count('accountConfig'), 1, 'Google attivo, chiesto una volta');
    assertEqual(count('accountStatus'), 0);

    // Con l'accesso già fatto (in un'altra finestra), solo il foglio
    A.saveSession(fresh());
    init().signIn();
    assertEqual(log.opened, 2);
    await until(() => count('accountStatus') === 1, 'stato chiesto, come all\'apertura');
    assertEqual(log.navigated.length, 1, 'non riparte verso Google');
  });
})();
