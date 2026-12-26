/*
 * Test di «Riprendi» nella pagina (js/ui-draft.js, P-015 passo 15.1; specifica in docs/bozze.md): che cosa si mette da parte
 * mentre si scrive, l'avviso quando si chiude senza salvare, la riga in cima al foglio e la sua ×, il foglio che si riapre se
 * il telefono aveva chiuso Aura, due finestre insieme. Con un foglio finto che contiene solo un titolo; che cosa si tiene di
 * uno vero è in draft.test.js.
 */
(function () {
  'use strict';

  const { test, assert, assertEqual } = window.AuraTest;
  const { draft: D, draftUI: UI } = window.Aura;

  const MINUTE = 60000;
  const later = ms => new Promise(resolve => setTimeout(resolve, ms));
  const settled = () => later(UI.WAIT + 60); // le dita si sono fermate

  const el = (tag, ...children) => {
    const node = document.createElement(tag);
    children.forEach(child => node.appendChild(child));
    return node;
  };

  const draft = (title, more = {}) => D.clean({ at: Date.now(), name: title, fields: { title }, ...more });
  const change = (id, title, more = {}) => D.clean({ id, at: Date.now(), fields: { title }, ...more });
  const list = (more = {}) => ({ text: 'latte\npane', day: '', list: null, open: false, ...more });

  /** Che cosa c'è nel browser: nel foglio aperto, le bozze che aspettano, l'elenco. */
  const kept = () => {
    const { sheet, drafts, many } = D.load(Date.now());
    return [sheet && D.nameOf(sheet), drafts.map(item => (item.id ? item.id + ': ' + item.fields.title : D.nameOf(item))), many && many.text];
  };
  const NOTHING = [null, [], null];

  /** Come navigator.locks: un lucchetto alla volta per nome, tra tutte le finestre che lo condividono. */
  function fakeLocks() {
    let held = false;
    return {
      isHeld: () => held,
      async request(name, options, work) {
        if (held) return work(null);
        held = true;
        try {
          return await work({ name });
        } finally {
          held = false;
        }
      }
    };
  }

  const pages = [];

  /**
   * Una finestra di Aura: `page.text` è il titolo scritto nel foglio, `page.task` l'attività se è «Modifica attività»,
   * `page.many` l'elenco di «Più attività». Quello che il modulo chiede ad app.js finisce in `page.asked`.
   */
  function open({ locks } = {}) {
    const text = el('span');
    const resume = el('button', text);
    const drop = el('button');
    const row = el('div', resume, drop);
    row.hidden = true;
    const heading = el('h2');
    heading.tabIndex = -1;
    const sheet = el('dialog', heading, row);
    [resume, drop].forEach(button => { button.type = 'button'; });
    document.body.appendChild(sheet);
    const page = { sheet, row, resume, drop, heading, text: '', task: null, many: null, asked: [], toasts: [], cannot: false };
    page.ui = UI.create({ sheet, row, resume, text, drop }, {
      read: at => (page.task
        ? D.clean({ id: page.task.id, done: page.task.done, at, fields: page.text === page.task.title ? {} : { title: page.text } })
        : D.clean({ at, name: page.text, fields: { title: page.text } })),
      write: (item, { blank }) => {
        page.asked.push('riscrive ' + D.nameOf(item) + (blank ? '' : ' al posto di ' + page.text));
        page.text = item.fields.title;
      },
      reopen: ({ sheet: item, many, back }) => {
        page.asked.push(['riapre', item && item.fields.title, many && 'l\'elenco', back && 'da solo'].filter(Boolean).join(' '));
        if (page.cannot) return false;
        page.open({ propose: false });
        if (item) page.text = item.fields.title;
        return true;
      },
      moving: work => {
        page.asked.push('sposta');
        work();
      },
      focusHeading: () => heading.focus(),
      many: { read: () => page.many, load: item => { page.many = { ...item, open: false }; } },
      showToast: (message, options) => page.toasts.push({ message, ...options }),
      locks
    });
    pages.push(page);
    return Object.assign(page, {
      open(options = {}) {
        page.task = options.task || null;
        page.text = page.task ? page.task.title : '';
        if (!sheet.open) sheet.showModal();
        page.ui.opened(options);
      },
      write(title) {
        page.text = title;
        page.ui.touched();
      },
      close() {
        if (sheet.open) sheet.close();
        page.ui.closed();
      },
      save(how) {
        page.ui.done(how);
        page.close();
      },
      toast: () => (page.toasts.length ? page.toasts[page.toasts.length - 1] : {}),
      says: () => (row.hidden ? '' : text.textContent),
      start: () => new Promise(resolve => page.ui.start(resolve))
    });
  }

  /** Ogni test comincia con il browser vuoto, e lo lascia com'era. */
  function draftTest(name, work) {
    test(name, async () => {
      const before = localStorage.getItem(D.KEY);
      localStorage.removeItem(D.KEY);
      try {
        await work();
      } finally {
        pages.splice(0).forEach(page => { // una finestra rimasta a scrivere salverebbe ancora
          page.ui.done({});
          if (page.sheet.open) page.sheet.close();
          page.sheet.remove();
        });
        if (before === null) localStorage.removeItem(D.KEY);
        else localStorage.setItem(D.KEY, before);
      }
    });
  }

  /* ---------- Chiudere senza salvare ---------- */

  draftTest('riprendi: quello che si scrive si mette da parte quando le dita si fermano', async () => {
    const page = open();
    page.open();
    page.write('Denti');
    page.write('Dentista');
    assertEqual(kept(), NOTHING, 'non a ogni lettera');
    await settled();
    assertEqual(kept(), ['Dentista', [], null]);
    page.write('');
    await settled();
    assertEqual(localStorage.getItem(D.KEY), null, 'cancellato tutto, nel browser non resta niente');
  });

  draftTest('riprendi: chiuso senza salvare, l\'avviso riporta tutto', async () => {
    const page = open();
    page.open();
    page.write('Dentista');
    page.close();
    assertEqual([page.toast().message, page.toast().action], ['Attività non aggiunta', 'Riprendi']);
    assertEqual(kept(), [null, ['Dentista'], null], 'subito, senza aspettare');
    page.toast().onAction();
    assertEqual([page.asked, page.text], [['riapre Dentista'], 'Dentista']);
    assertEqual(kept()[1], [], 'è di nuovo nel foglio, non due volte');
    await settled();
    assertEqual(kept(), ['Dentista', [], null]);
  });

  draftTest('riprendi: senza niente di scritto si chiude e basta', async () => {
    const page = open();
    page.open();
    page.close();
    await settled();
    assertEqual([page.toasts.length, localStorage.getItem(D.KEY)], [0, null]);
  });

  draftTest('riprendi: salvando non resta niente, neanche la bozza con lo stesso nome', async () => {
    const page = open();
    page.open();
    page.write('Dentista');
    page.close();
    page.open();
    page.write('Spesa');
    page.close();
    page.open();
    page.write('dentista');
    page.save({ titles: ['dentista'] });
    assertEqual([page.toasts.length, kept()], [2, [null, ['Spesa'], null]], 'nessun avviso, e «Dentista» non serve più');
    await settled();
    assertEqual(kept(), [null, ['Spesa'], null]);
  });

  draftTest('riprendi: in «Modifica attività» torna quello che era cambiato', () => {
    const page = open();
    const task = { id: 't1', title: 'Spesa', done: false };
    page.open({ task });
    page.close();
    assertEqual(page.toasts.length, 0, 'niente di cambiato');
    page.open({ task });
    page.write('Spesa grande');
    page.close();
    assertEqual([page.toast().message, kept()], ['Modifiche non salvate', [null, ['t1: Spesa grande'], null]]);
    page.open({ task: { id: 't2', title: 'Altro' } });
    assertEqual(page.says(), '', 'non sono di questa');
    page.close();
    page.open({ task });
    assertEqual([page.says(), page.drop.getAttribute('aria-label')], ['Riprendi le modifiche non salvate', 'Togli le modifiche non salvate']);
    page.save({ id: 't1', saved: { fields: { duration: '45' } } });
    assertEqual([page.toasts.length, kept()[1]], [1, ['t1: Spesa grande']], 'salvato altro: il titolo aspetta ancora');
    page.open({ task });
    page.save({ id: 't1', saved: { fields: { title: 'Spesa enorme' } } });
    assertEqual(kept(), NOTHING);
  });

  draftTest('riprendi: se l\'attività intanto non c\'è più, la modifica resta dov\'è', () => {
    const page = open();
    page.open({ task: { id: 't1', title: 'Spesa' } });
    page.write('Spesa grande');
    page.close();
    page.cannot = true;
    page.toast().onAction();
    assertEqual(kept()[1], ['t1: Spesa grande']);
  });

  /* ---------- La riga ---------- */

  draftTest('riprendi: la volta dopo la riga dice quella più recente, e un tocco la riprende', async () => {
    const page = open();
    ['Dentista', 'Spesa'].forEach(title => {
      page.open({ propose: false });
      page.write(title);
      page.close();
    });
    page.open();
    assertEqual([page.says(), page.drop.getAttribute('aria-label')], ['Riprendi «Spesa»', 'Togli la bozza «Spesa»']);
    page.resume.click();
    assertEqual([page.asked, page.text, page.says()], [['riscrive Spesa'], 'Spesa', '']);
    assertEqual(kept(), ['Spesa', ['Dentista'], null]);
    page.save({ titles: ['Spesa'] });
    page.open();
    assertEqual(page.says(), 'Riprendi «Dentista»');
    page.close();
    page.open({ propose: false });
    assertEqual(page.says(), '', 'con una frase già scritta (Siri, un link) la riga non c\'è');
  });

  draftTest('riprendi: quello che si era già scritto prende il posto nella riga', () => {
    const page = open();
    page.open();
    page.write('Dentista');
    page.close();
    page.open();
    page.write('Spesa');
    page.resume.click();
    assertEqual([page.text, page.says(), kept()], ['Dentista', 'Riprendi «Spesa»', ['Dentista', ['Spesa'], null]]);
    assertEqual(page.asked, ['riscrive Dentista al posto di Spesa']);
    page.resume.click();
    assertEqual([page.text, page.says(), kept()], ['Spesa', 'Riprendi «Dentista»', ['Spesa', ['Dentista'], null]], 'e viceversa');
    page.write('dentista!');
    page.resume.click();
    assertEqual([page.text, page.says(), kept()], ['Dentista', '', ['Dentista', [], null]], 'lo stesso nome: è la stessa');
  });

  draftTest('riprendi: la × toglie la bozza, «Annulla» la rimette', () => {
    const page = open();
    page.open();
    page.write('Dentista');
    page.close();
    page.open();
    page.drop.click();
    assertEqual([page.says(), page.asked, document.activeElement === page.heading], ['', ['sposta'], true]);
    assertEqual([page.toast().message, page.toast().action, page.toast().host === page.sheet, kept()], ['Bozza tolta', 'Annulla', true, NOTHING]);
    page.toast().onAction();
    assertEqual([page.says(), kept()[1], document.activeElement === page.resume], ['Riprendi «Dentista»', ['Dentista'], true]);
    page.drop.click();
    page.close();
    page.toast().onAction();
    assertEqual([page.says(), kept()[1]], ['', ['Dentista']], 'a foglio chiuso aspetta la volta dopo');
  });

  draftTest('riprendi: tolta una, in quel foglio non ne spunta un\'altra', () => {
    const page = open();
    ['Dentista', 'Spesa'].forEach(title => {
      page.open({ propose: false });
      page.write(title);
      page.close();
    });
    page.open();
    page.drop.click();
    assertEqual([page.says(), kept()[1]], ['', ['Dentista']]);
    page.close();
    page.open();
    assertEqual(page.says(), 'Riprendi «Dentista»');
  });

  /* ---------- Aura si era chiusa ---------- */

  const store = record => localStorage.setItem(D.KEY, JSON.stringify({ sheet: null, drafts: [], many: null, ...record }));

  draftTest('riprendi: Aura chiusa mentre si scriveva riapre il foglio', async () => {
    store({ sheet: draft('Dentista', { at: Date.now() - 50 * MINUTE }) });
    const page = open({ locks: fakeLocks() });
    await page.start();
    assertEqual([page.asked, page.toasts.length], [['riapre Dentista da solo'], 0]);
  });

  draftTest('riprendi: dopo un\'ora il foglio non si riapre, e lo dice la riga', async () => {
    store({ sheet: draft('Dentista', { at: Date.now() - 61 * MINUTE }) });
    const page = open();
    await page.start();
    assertEqual([page.asked, kept()], [[], [null, ['Dentista'], null]]);
    page.open();
    assertEqual(page.says(), 'Riprendi «Dentista»');
  });

  draftTest('riprendi: con un altro foglio aperto, o se non si può, aspetta nella riga', async () => {
    store({ sheet: draft('Dentista') });
    const other = el('dialog');
    document.body.appendChild(other);
    other.showModal();
    try {
      const page = open();
      await page.start();
      assertEqual([page.asked, kept()], [[], [null, ['Dentista'], null]]);
    } finally {
      other.remove();
    }
    store({ sheet: change('t1', 'Spesa grande') });
    const page = open();
    page.cannot = true;
    await page.start();
    assertEqual([page.asked, kept()], [['riapre Spesa grande da solo'], [null, ['t1: Spesa grande'], null]]);
  });

  draftTest('riprendi: chi arriva da un link trova la riga, non il foglio', async () => {
    store({ sheet: draft('Dentista') });
    const page = open();
    page.ui.rest();
    await page.start();
    assertEqual([page.asked, kept()], [[], [null, ['Dentista'], null]]);
  });

  draftTest('riprendi: quello che è scaduto se ne va anche dal browser', async () => {
    store({ drafts: [draft('Dentista', { at: Date.now() - 25 * 60 * MINUTE })] });
    await open().start();
    assertEqual(localStorage.getItem(D.KEY), null);
  });

  draftTest('riprendi: lasciando Aura si salva subito', () => {
    const page = open();
    page.open();
    page.write('Dentista');
    window.dispatchEvent(new Event('pagehide'));
    assertEqual(kept(), ['Dentista', [], null]);
    page.write('Dentista alle 15');
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
    try {
      document.dispatchEvent(new Event('visibilitychange'));
    } finally {
      delete document.visibilityState;
    }
    assertEqual(kept(), ['Dentista alle 15', [], null]);
  });

  /* ---------- Due finestre ---------- */

  draftTest('riprendi: un\'altra finestra non riapre il foglio in cui si sta scrivendo', async () => {
    const locks = fakeLocks();
    const first = open({ locks });
    first.open();
    first.write('Dentista');
    await settled();
    assert(locks.isHeld(), 'chi scrive tiene il lucchetto');
    first.sheet.close(); // il suo foglio è nell'altra finestra, non in questa pagina
    const second = open({ locks });
    await second.start();
    assertEqual([second.asked, kept()[0]], [[], 'Dentista'], 'e la bozza resta di chi la sta scrivendo');
    first.close();
    await later(0);
    assert(!locks.isHeld(), 'chiuso il foglio, lo lascia');
    second.open();
    assertEqual(second.says(), 'Riprendi «Dentista»', 'la bozza chiusa nell\'altra finestra');
  });

  draftTest('riprendi: due finestre non si tolgono le bozze', () => {
    const [first, second] = [open(), open()];
    [first, second].forEach(page => page.open());
    first.write('Dentista');
    second.write('Spesa');
    first.close();
    second.close();
    assertEqual(kept(), [null, ['Spesa', 'Dentista'], null]);
  });

  draftTest('riprendi: un browser senza lucchetti riapre lo stesso', async () => {
    for (const locks of [undefined, { request: () => Promise.reject(new Error('non si può')) }]) {
      store({ sheet: draft('Dentista') });
      const page = open({ locks });
      await page.start();
      assertEqual(page.asked, ['riapre Dentista da solo']);
      page.save({});
    }
  });

  draftTest('riprendi: senza spazio nel browser vale finché Aura è aperta', () => {
    const real = Storage.prototype.setItem;
    Storage.prototype.setItem = () => { throw new Error('pieno'); };
    try {
      const page = open();
      page.open();
      page.write('Dentista');
      page.close();
      assertEqual([page.toast().message, kept()], ['Attività non aggiunta', NOTHING]);
      page.open();
      assertEqual(page.says(), 'Riprendi «Dentista»');
    } finally {
      Storage.prototype.setItem = real;
    }
  });

  /* ---------- «Più attività» ---------- */

  draftTest('riprendi: l\'elenco di «Più attività» resta, e l\'avviso lo riapre', async () => {
    const page = open();
    page.open();
    page.many = list({ open: true });
    page.ui.manyChanged();
    await settled();
    assertEqual([kept(), D.load(Date.now()).many.open], [[null, [], 'latte\npane'], true]);
    page.many = list();
    page.close();
    assertEqual([page.toast().message, page.toast().action], ['Elenco non aggiunto', 'Riprendi']);
    page.toast().onAction();
    assertEqual(page.asked, ['riapre l\'elenco']);
    page.close();
    assertEqual(page.toasts.length, 1, 'riaperto e non toccato: nessun altro avviso');
  });

  draftTest('riprendi: l\'elenco a metà torna riaprendo Aura, e da solo se è lì che si scriveva', async () => {
    const at = Date.now() - 20 * MINUTE;
    store({ many: { ...list(), at } });
    const quiet = open();
    await quiet.start();
    assertEqual([quiet.asked, quiet.many.text], [[], 'latte\npane'], 'pronto dietro «Riprendi l\'elenco»');
    quiet.open();
    await settled();
    assertEqual(D.load(Date.now()).many.at, at, 'guardarlo non allunga la sua giornata');
    quiet.save({});
    store({ sheet: draft('Spesa'), many: { ...list({ open: true }), at } });
    const page = open();
    await page.start();
    assertEqual(page.asked, ['riapre Spesa l\'elenco da solo']);
  });

  draftTest('riprendi: aggiunto l\'elenco non resta, e quello di un\'altra finestra sì', async () => {
    const [first, second] = [open(), open()];
    first.open();
    first.many = list({ open: true });
    first.ui.manyChanged();
    await settled();
    second.open();
    second.write('Dentista');
    second.save({ titles: ['Dentista'] });
    assertEqual(kept(), [null, [], 'latte\npane'], 'chi non ce l\'ha non lo toglie');
    first.many = null;
    first.save({ titles: ['latte', 'pane'] });
    assertEqual(kept(), NOTHING);
  });
})();
