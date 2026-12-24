/*
 * Test della sincronizzazione nella pagina (js/ui-sync.js, P-002 passo 5b; specifica in docs/sincronizzazione.md): la
 * riga di stato, «Sincronizza adesso», l'avviso dei dati uniti, l'attesa dopo un errore, il ritorno di internet, la
 * domanda per i dati di un altro account con «Unisci» ed «Esci», un'altra richiesta mentre una è in corso, l'account
 * eliminato. Con un foglio finto che ha gli stessi id di quello vero, un account finto (al posto di js/ui-account.js) e
 * il server finto di tests/sync.test.js: nessuna richiesta vera. Alla fine di ogni test tornano com'erano le richieste,
 * lo stato della sincronizzazione salvato e i tempi.
 */
(function () {
  'use strict';

  const { test, assert, assertEqual } = window.AuraTest;
  const { sync: S, storage, remote: R, utils } = window.Aura;
  const UI = window.Aura.syncUI;

  const SESSION = 'aura.' + 'a'.repeat(40) + '_-1';
  const MINUTE = 60 * 1000;

  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
  async function until(check, what, ms = 2000) {
    const end = performance.now() + ms;
    while (!check()) {
      if (performance.now() > end) throw new Error('non succede: ' + what);
      await wait(5);
    }
  }

  const task = (id, title) => ({
    id, title, duration: 30, energy: 'medium', date: null, time: null, done: false, createdAt: Date.now() - MINUTE,
    completedAt: null, pointsAwarded: null, repeat: null, seriesId: null
  });
  const make = tasks => storage.fromData({ version: 9, tasks, rewards: [], stats: Aura.points.emptyStats() });

  /** Il riquadro della sincronizzazione con gli stessi id di quello vero, dentro un foglio aperto, fuori dallo schermo. */
  function fixture() {
    const old = document.getElementById('sync-finto');
    if (old) old.remove();
    const make = (tag, id, children = [], focusable = false) => {
      const el = document.createElement(tag);
      if (id) el.id = id;
      if (tag === 'button') el.type = 'button';
      if (focusable) el.tabIndex = -1;
      el.append(...children);
      return el;
    };
    const sheet = make('dialog', 'account-sheet', [make('div', 'sync-box', [
      make('p', 'sync-status', [], true),
      make('button', 'sync-now'),
      make('div', 'sync-question', [make('p', 'sync-question-text', [], true), make('button', 'sync-join'), make('button', 'sync-leave')])
    ]), make('button', 'account-sign-out'), make('p', 'account-sign-out-note')]);
    const box = make('div', 'sync-finto', [sheet]);
    box.style.position = 'fixed';
    box.style.left = '-10000px';
    box.style.top = '0';
    document.body.append(box);
    sheet.show();
  }

  /** Al posto di js/ui-account.js: l'accesso, la sessione (con un lucchetto che non serve qui), il 401 e «Esci». */
  function fakeAccount() {
    const account = { session: SESSION, expiredWith: [], signOuts: 0 };
    account.signedIn = () => account.session !== null;
    account.withSession = work => Promise.resolve().then(() => work(account.session));
    account.expired = session => {
      account.expiredWith.push(session);
      if (session === account.session) account.session = null;
    };
    account.signOut = () => {
      account.signOuts++;
      account.session = null;
    };
    account.signIns = 0;
    account.signIn = () => { account.signIns++; };
    return account;
  }

  /**
   * Un test: `server` è il server finto (anche dietro R.api.syncGet e syncPost, che segnano la sessione usata), `account`
   * l'accesso finto, `app` i dati dell'app (getState, setState che può fallire, gli avvisi), `init()` rifà il foglio finto
   * e riavvia ui-sync.js. L'attesa dopo l'ultima modifica è di 20 ms invece di 3 secondi.
   */
  function syncTest(name, body) {
    test('sincronizzazione nella pagina: ' + name, async () => {
      const saved = {
        get: R.api.syncGet, post: R.api.syncPost, sync: localStorage.getItem(S.KEY),
        delay: UI.SYNC_UI.delay, retry: UI.SYNC_UI.retry, pause: UI.SYNC_UI.pause
      };
      const server = window.AuraTest.fakeSyncServer({ tag: 'segno-a' });
      const sessions = [];
      R.api.syncGet = (session, since) => {
        sessions.push(session);
        return server.get(since);
      };
      R.api.syncPost = (session, changes) => {
        sessions.push(session);
        return server.post(changes);
      };
      localStorage.removeItem(S.KEY);
      UI.SYNC_UI.delay = 20;
      const account = fakeAccount();
      const app = { state: make([]), toasts: [], toastOptions: [], saveFails: false };
      const ctx = {
        account,
        getState: () => app.state,
        setState: next => {
          if (app.saveFails) return false;
          app.state = next;
          return true;
        },
        showToast: (text, options = {}) => {
          app.toasts.push(text);
          app.toastOptions.push(options);
        }
      };
      const el = id => document.getElementById(id);
      const init = () => {
        fixture();
        return UI.init(ctx);
      };
      try {
        await body({ init, server, account, app, el, sessions, ctx });
      } finally {
        account.session = null; // niente parte più, nemmeno con gli ascoltatori della finestra
        await wait(30);
        R.api.syncGet = saved.get;
        R.api.syncPost = saved.post;
        if (saved.sync === null) localStorage.removeItem(S.KEY);
        else localStorage.setItem(S.KEY, saved.sync);
        UI.SYNC_UI.delay = saved.delay;
        UI.SYNC_UI.retry = saved.retry;
        UI.SYNC_UI.pause = saved.pause;
        const box = document.getElementById('sync-finto');
        if (box) box.remove();
      }
    });
  }

  const titles = state => state.tasks.map(item => item.title).sort();

  syncTest('prima volta: «Non ancora sincronizzato», poi i dati di qui vanno all\'account e l\'avviso li conta', async ({ init, server, app, el, sessions }) => {
    app.state = make([task('t-1', 'Spesa'), task('t-2', 'Posta')]);
    const ui = init();
    assertEqual(el('sync-status').textContent, UI.TEXTS.never);
    assertEqual(el('sync-status').dataset.tone, 'off');
    assert(!el('sync-now').hidden && el('sync-question').hidden);
    const running = ui.run();
    assertEqual(el('sync-status').textContent, UI.TEXTS.running, 'subito');
    assert(el('sync-now').disabled, 'un tocco solo');
    await running;
    assertEqual(server.body('task:t-1').title, 'Spesa', 'sul server');
    assertEqual(app.toasts, ['Le 2 attività di questo dispositivo ora sono anche nell\'account.'], 'l\'account era vuoto: niente «Dati uniti»');
    assertEqual(UI.TEXTS.joined(1, 0), 'L\'attività di questo dispositivo ora è anche nell\'account.');
    assertEqual(UI.TEXTS.joined(12, 30), 'Dati uniti: 12 attività da questo dispositivo, 30 dall\'account.');
    assertEqual(el('sync-status').textContent, 'Sincronizzato alle ' + utils.formatTime(new Date()) + '.');
    assertEqual(el('sync-status').dataset.tone, 'on');
    assert(!el('sync-now').disabled);
    assert(sessions.length > 0 && sessions.every(session => session === SESSION), 'con la sessione dell\'account');
    assertEqual(S.load().tag, 'segno-a', 'la base con il segno dell\'account');

    // Un altro dispositivo aggiunge un'attività; «Sincronizza adesso» la porta qui, senza avviso
    server.records.set('task:t-3', { rev: ++server.seq, deleted: false, body: task('t-3', 'Dall\'altro'), ops: [] });
    el('sync-now').click();
    await until(() => app.state.tasks.length === 3, 'arriva');
    assertEqual(titles(app.state), ['Dall\'altro', 'Posta', 'Spesa']);
    assertEqual(app.toasts.length, 1, 'l\'avviso solo al primo accesso');
  });

  syncTest('3 secondi dopo l\'ultima modifica (qui 20 ms), una volta sola; riaprendo Aura l\'ora dell\'ultima', async ({ init, server, app }) => {
    const ui = init();
    await ui.run();
    const posts = server.posts; // l'aspetto (look), al primo accesso
    app.state = make([task('t-1', 'Spesa')]);
    ui.changed();
    app.state = make([task('t-1', 'Spesa grande')]);
    ui.changed();
    assertEqual(server.posts, posts, 'non subito');
    assert(!ui.busy() && document.getElementById('sync-status').textContent !== UI.TEXTS.running, 'aspetta: non è partita');
    await until(() => server.body('task:t-1') && server.body('task:t-1').title === 'Spesa grande', 'parte dopo l\'ultima');
    assertEqual(server.posts, posts + 1, 'un invio solo per le due modifiche');

    // Riaprendo (init di nuovo) si legge l'ora dell'ultima sincronizzazione salvata
    const at = S.load().lastAt;
    assert(at > 0);
    init();
    assertEqual(document.getElementById('sync-status').textContent, 'Sincronizzato alle ' + utils.formatTime(new Date(at)) + '.');
  });

  syncTest('senza internet: lo dice, e non riprova da solo prima di un minuto; con internet di nuovo, sì', async ({ init, server, app, el }) => {
    const ui = init();
    server.offline = true;
    await ui.run();
    assertEqual(el('sync-status').textContent, UI.TEXTS.offline);
    assertEqual(el('sync-status').dataset.tone, 'warn');
    server.offline = false;
    app.state = make([task('t-1', 'Spesa')]);
    await ui.run();
    assertEqual(server.posts, 0, 'durante l\'attesa non parte da sola');
    window.dispatchEvent(new Event('online'));
    await until(() => server.body('task:t-1'), 'internet è tornato: parte');
    await until(() => el('sync-status').dataset.tone === 'on', 'finita');

    server.offline = true;
    await ui.run({ manual: true });
    assertEqual(el('sync-status').textContent, UI.TEXTS.offline);
    server.offline = false;
    el('sync-now').click(); // «Sincronizza adesso» parte anche durante l'attesa
    await until(() => el('sync-status').dataset.tone === 'on', 'a mano parte');
  });

  syncTest('dopo uno stop del server si aspetta di più (15 minuti) che dopo un errore (un minuto)', async ({ init, server, app, sessions }) => {
    UI.SYNC_UI.retry = 30;
    UI.SYNC_UI.pause = 60000;
    const ui = init();
    app.state = make([task('t-1', 'Spesa')]);
    server.fail = 503;
    await ui.run({ manual: true });
    server.fail = null;
    await wait(60);
    let before = sessions.length;
    await ui.run();
    assert(sessions.length > before, 'server occupato: passato il minuto (qui 30 ms) riparte da sola');
    for (const status of [413, 429, 404]) {
      server.fail = status;
      await ui.run({ manual: true });
      server.fail = null;
      await wait(60);
      before = sessions.length;
      await ui.run();
      assertEqual(sessions.length, before, status + ': passato un minuto è ancora ferma');
    }
  });

  syncTest('il server che non accetta: troppi dati, troppe modifiche, non ancora pronto, occupato, risposta strana', async ({ init, server, app, el }) => {
    const ui = init();
    app.state = make([task('t-1', 'Spesa')]);
    const cases = [
      [413, 'Testo del server 413.'], // il server dice quale limite: si mostra il suo testo
      [429, 'Testo del server 429.'],
      [404, UI.TEXTS.notReady],
      [503, UI.TEXTS.busy],
      [500, UI.TEXTS.odd]
    ];
    for (const [status, text] of cases) {
      server.fail = status;
      await ui.run({ manual: true });
      assertEqual(el('sync-status').textContent, text, String(status));
      assertEqual(el('sync-status').dataset.tone, 'warn');
      assertEqual(app.state.tasks.length, 1, 'i dati restano');
    }
    server.fail = null;
    await ui.run();
    assertEqual(server.posts, 0, 'dopo un errore non riparte da sola subito');
    await ui.run({ manual: true });
    assertEqual(el('sync-status').dataset.tone, 'on');
    assertEqual(server.body('task:t-1').title, 'Spesa');
  });

  syncTest('memoria piena: lo dice, e i dati restano quelli di prima', async ({ init, server, app, el }) => {
    server.records.set('task:t-9', { rev: ++server.seq, deleted: false, body: task('t-9', 'Dall\'account'), ops: [] });
    app.saveFails = true;
    const ui = init();
    await ui.run();
    assertEqual(el('sync-status').textContent, UI.TEXTS.storage);
    assertEqual(app.state.tasks.length, 0);
    app.saveFails = false;
    await ui.run({ manual: true });
    assertEqual(titles(app.state), ['Dall\'account']);
  });

  syncTest('un 401: l\'accesso non vale più (ui-account.js lo toglie), e la sincronizzazione si ferma', async ({ init, server, account, app, el }) => {
    const ui = init();
    server.fail = 401;
    await ui.run();
    assertEqual(account.expiredWith, [SESSION], 'con la sessione che ha usato');
    assertEqual(el('sync-status').textContent, UI.TEXTS.signedOut, 'il motivo (poi il riquadro si chiude, senza accesso)');
    assertEqual(app.toasts, [], 'con il foglio aperto basta la riga dell\'account');
    server.fail = null;
    await ui.run({ manual: true });
    assertEqual(server.posts, 0, 'senza accesso non parte');
  });

  syncTest('un 401 con il foglio chiuso: un avviso con «Accedi», che riapre l\'accesso', async ({ init, server, account, app, el }) => {
    const ui = init();
    el('account-sheet').close();
    server.fail = 401;
    await ui.run();
    assertEqual(account.expiredWith, [SESSION]);
    assertEqual(app.toasts, [UI.TEXTS.signedOut], 'la sincronizzazione si è fermata: lo dice');
    assertEqual(app.toastOptions[0].action, 'Accedi');
    assertEqual(account.signIns, 0);
    app.toastOptions[0].onAction();
    assertEqual(account.signIns, 1, '«Accedi» fa partire l\'accesso con Google');
  });

  syncTest('un altro account: la domanda; niente parte finché non si risponde; «Unisci» unisce, «Esci» esce', async ({ init, server, account, app, el, sessions }) => {
    // Questo dispositivo ha la base di un altro account (segno diverso)
    S.save({ ...S.emptySync(), tag: 'segno-b', since: 4, base: { 'task:t-1': { rev: 4, body: task('t-1', 'Spesa') } } });
    app.state = make([task('t-1', 'Spesa')]);
    server.records.set('task:t-2', { rev: ++server.seq, deleted: false, body: task('t-2', 'Dell\'account'), ops: [] });
    let ui = init();
    await ui.run();
    assert(el('sync-status').hidden && el('sync-now').hidden, 'al posto della riga, la domanda');
    assert(!el('sync-question').hidden);
    assert(document.activeElement === el('sync-question-text'), 'il focus sulla domanda');
    assert(el('account-sign-out').hidden && el('account-sign-out-note').hidden, 'un «Esci» solo, quello della domanda');
    assertEqual(server.posts, 0, 'niente mandato all\'altro account');
    assertEqual(titles(app.state), ['Spesa'], 'niente unito');
    const asked = sessions.length;
    ui.changed();
    await wait(60);
    await ui.run();
    assertEqual(server.posts, 0, 'finché non si risponde, niente parte da solo');
    assertEqual(sessions.length, asked, 'nemmeno una richiesta al server');

    el('sync-join').click();
    await until(() => el('sync-question').hidden && el('sync-status').dataset.tone === 'on', 'unito');
    assertEqual(titles(app.state), ['Dell\'account', 'Spesa']);
    assertEqual(server.body('task:t-1').title, 'Spesa', 'i dati di qui nell\'account di adesso');
    assertEqual(S.load().tag, 'segno-a');
    assertEqual(app.toasts, ['Dati uniti: 1 attività da questo dispositivo, 1 dall\'account.']);
    assert(!el('account-sign-out').hidden && !el('account-sign-out-note').hidden, 'dopo la risposta torna «Esci» del foglio');

    // «Esci»: l'accesso si toglie (js/ui-account.js) e niente si unisce
    S.save({ ...S.load(), tag: 'segno-b' });
    ui = init();
    await ui.run();
    assert(!el('sync-question').hidden);
    const posts = server.posts;
    el('sync-leave').click();
    assertEqual(account.signOuts, 1);
    ui.signedOut();
    assert(el('sync-question').hidden, 'la domanda si chiude');
    assertEqual(server.posts, posts);
  });

  syncTest('in breve, per il fondo della barra laterale sul computer (P-007, passo 7.1): le stesse fasi in poche parole, e un segnale a ogni cambio', async ({ init, server, app, ctx }) => {
    let signals = 0;
    ctx.onChange = () => { signals++; };
    let ui = init();
    assert(signals > 0, 'subito, per il primo disegno');
    assertEqual(ui.brief(), { text: 'Non ancora sincronizzato', tone: 'off' });
    app.state = make([task('t-1', 'Spesa')]);
    const before = signals;
    const running = ui.run();
    assertEqual(ui.brief(), { text: 'Sincronizzo…', tone: 'busy' });
    assert(signals > before, 'in corso: il fondo lo dice');
    await running;
    assertEqual(ui.brief(), { text: 'Sincronizzato alle ' + utils.formatTime(new Date()), tone: 'on' }, 'senza il punto finale');
    server.offline = true;
    await ui.run({ manual: true });
    assertEqual(ui.brief(), { text: 'Senza internet: riprovo da solo', tone: 'warn' });
    server.offline = false;
    server.fail = 503;
    await ui.run({ manual: true });
    server.fail = null;
    assertEqual(ui.brief(), { text: 'Server occupato: riprovo da solo', tone: 'warn' });
    server.fail = 429; // troppe modifiche oggi: il foglio dice il testo del server, il fondo la frase breve
    await ui.run({ manual: true });
    server.fail = null;
    assertEqual(ui.brief(), { text: 'Ferma fino a domani', tone: 'warn' });
    // Un altro account: c'è una domanda, e il foglio «Account» la mostra
    S.save({ ...S.load(), tag: 'segno-b' });
    ui = init();
    await ui.run();
    assertEqual(ui.brief(), { text: 'C\'è una domanda per te', tone: 'warn' });
    // Ogni frase breve sta in una riga della barra laterale (circa 34 caratteri)
    Object.entries(UI.TEXTS.brief).forEach(([key, text]) => {
      const line = typeof text === 'function' ? text('ieri alle 22:10') : text;
      assert(line.length <= 34, key + ' troppo lunga: ' + line);
    });
  });

  syncTest('una richiesta mentre una è in corso: parte subito dopo, una volta sola', async ({ init, server, app }) => {
    const ui = init();
    let release = null;
    const gate = new Promise(resolve => { release = resolve; });
    const get = server.get;
    let gets = 0;
    server.get = async since => {
      gets++;
      if (gets === 1) await gate;
      return get(since);
    };
    const first = ui.run();
    await wait(10);
    assert(ui.busy());
    app.state = make([task('t-1', 'Spesa')]);
    ui.run();
    ui.run();
    release();
    await first;
    await until(() => !ui.busy() && server.body('task:t-1'), 'la seconda parte dopo la prima');
    await wait(30);
    assertEqual(gets, 2, 'due giri, non tre');
  });

  syncTest('accesso appena fatto: parte subito; uscita: si ferma; account eliminato: la base si dimentica', async ({ init, server, account, app, el }) => {
    app.state = make([task('t-1', 'Spesa')]);
    const ui = init();
    server.offline = true;
    await ui.run();
    server.offline = false;
    ui.signedIn(); // anche durante l'attesa dopo un errore
    await until(() => server.body('task:t-1'), 'il primo giro');
    await until(() => el('sync-status').dataset.tone === 'on', 'finito');
    assert(S.load().tag);

    account.session = null;
    ui.signedOut();
    ui.changed();
    await wait(60);
    assertEqual(server.posts, 1, 'senza accesso niente parte');
    assert(S.load().tag, '«Esci»: la base resta');

    ui.forget();
    assertEqual(S.load().tag, '', 'eliminato: la base e il segno si tolgono');
    assertEqual(el('sync-status').textContent, UI.TEXTS.never);
    assertEqual(app.state.tasks.length, 1, 'i dati restano qui');
  });

  syncTest('un dato troppo grande per il server resta qui, e la riga lo dice', async ({ init, server, app, el }) => {
    app.state = make([task('t-1', 'Spesa'), { ...task('t-2', 'Grande'), altro: 'x'.repeat(5000) }]);
    const ui = init();
    await ui.run();
    assert(server.body('task:t-1'), 'gli altri partono');
    assertEqual(server.body('task:t-2'), undefined);
    assertEqual(el('sync-status').textContent, 'Sincronizzato alle ' + utils.formatTime(new Date()) + '. ' + UI.TEXTS.skipped(1));
    assertEqual(el('sync-status').dataset.tone, 'warn');
  });
})();
