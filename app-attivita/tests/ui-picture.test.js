/*
 * Test del foglio «La tua immagine» (js/ui-picture.js, P-018 passo 18.2; specifica in docs/anno.md): quali pulsanti ci sono su
 * iPhone, su un altro telefono e sul computer, la condivisione e il download con il file già pronto, e che cosa dice se non
 * riesce. Con un foglio finto che ha gli stessi id di quello vero, e un canvas che prepara il file quando lo dice il test.
 */
(function () {
  'use strict';

  const { test, assert, assertEqual } = window.AuraTest;
  const { pictureUI: UI, points: P, year: Y } = window.Aura;

  const mouse = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  const PARTS = [
    ['h2', 'picture-title'], ['div', 'picture-body'], ['canvas', 'picture-canvas', 'picture-body'], ['span', 'picture-keep', 'picture-body'], ['p', 'picture-status', 'picture-body'],
    ['footer', 'picture-actions'], ['button', 'picture-save', 'picture-actions'], ['button', 'picture-share', 'picture-actions']
  ];

  // I colori del cielo, che nell'app vengono da style.css
  const COLORS = { '--sky-top': '#231867', '--sky-bottom': '#3a28a6', '--sky-glow': 'rgba(56, 214, 255, .22)', '--sky-star': '#fff5d6', '--sky-line': 'rgba(255, 245, 214, .4)', '--sky-text': '#fff',
    '--hero-text': '#fff', '--hero-top': '#4b2fd0' };

  function card(year = 2026) {
    const stats = P.emptyStats();
    stats.days[year + '-12-28'] = { done: 12, points: 120 };
    return Y.picture(stats, year, '2026-12-29');
  }

  function start({ canShare = true, isPhone = false } = {}) {
    const sheet = document.createElement('dialog');
    sheet.id = 'picture-sheet';
    Object.keys(COLORS).forEach(name => sheet.style.setProperty(name, COLORS[name]));
    document.body.appendChild(sheet);
    const page = { sheet, shared: [], saved: [], ready: [] };
    PARTS.forEach(([tag, id, parent]) => {
      const node = document.createElement(tag);
      node.id = id;
      (parent ? page[parent] : sheet).appendChild(node);
      page[id] = node;
    });
    page['picture-canvas'].toBlob = (done, type) => page.ready.push(() => done(new Blob(['x'], { type })));
    page.fail = null;
    page.ui = UI.init({
      canShare: () => canShare,
      isPhone: () => isPhone,
      share: (blob, name) => {
        page.shared.push([blob.type, name]);
        return new Promise((resolve, reject) => { page.finish = () => (page.fail ? reject(page.fail) : resolve()); });
      },
      download: (blob, name, host) => page.saved.push([blob.type, name, host === sheet]),
      setupSheet: () => {},
      setAutofocus: (dialog, target) => { page.focused = target; },
      openSheet: dialog => { dialog.open = true; }
    });
    page.buttons = () => Array.from(page['picture-actions'].children).filter(button => !button.hidden)
      .map(button => button.id.slice(8) + (button.classList.contains('btn--primary') ? '!' : '') + (button.disabled ? ' spento' : ''));
    page.status = () => (page['picture-status'].hidden ? '' : page['picture-status'].dataset.tone + ': ' + page['picture-status'].textContent);
    return page;
  }

  function pictureTest(name, options, body) {
    test('immagine (pagina): ' + name, async () => {
      const page = start(options);
      try {
        await body(page);
      } finally {
        page.sheet.remove();
      }
    });
  }

  pictureTest('si apre con il disegno, le sue parole, e i pulsanti spenti finché il file non è pronto', {}, page => {
    page.ui.open(card());
    assert(page.sheet.open && page.focused === page['picture-title']);
    const canvas = page['picture-canvas'];
    assertEqual([canvas.width, canvas.height, canvas.getAttribute('aria-label')], [1080, 1350, 'Il mio 2026: 12 attività completate in un giorno solo.']);
    assertEqual(page.buttons(), mouse ? ['share spento', 'save! spento'] : ['save spento', 'share! spento']);
    page['picture-share'].click();
    page.ready[0]();
    assertEqual([page.shared, page.buttons()], [[], mouse ? ['share', 'save!'] : ['save', 'share!']]);
  });

  pictureTest('su iPhone c\'è solo «Condividi», con come tenerla; senza condivisione solo «Scarica»', { isPhone: true }, page => {
    page.ui.open(card());
    page.ready[0]();
    assertEqual([page.buttons(), page['picture-keep'].hidden, page['picture-actions'].classList.contains('is-single')], [['share!'], false, true]);
    page.sheet.remove();
    const other = start({ canShare: false, isPhone: true });
    try {
      other.ui.open(card());
      other.ready[0]();
      assertEqual([other.buttons(), other['picture-keep'].hidden], [['save!'], true]);
    } finally {
      other.sheet.remove();
    }
  });

  pictureTest('«Condividi» manda il file già pronto, una volta per volta; chiudere senza scegliere non è un errore', {}, async page => {
    page.ui.open(card());
    page.ready[0]();
    page['picture-share'].click();
    page['picture-share'].click();
    assertEqual(page.shared, [['image/png', 'aura-2026.png']], 'subito, dentro il tocco, e senza aprirla due volte');
    page.fail = Object.assign(new Error(), { name: 'AbortError' });
    page.finish();
    await new Promise(resolve => setTimeout(resolve, 0));
    assertEqual(page.status(), '');
    page['picture-share'].click();
    page.fail = Object.assign(new Error(), { name: 'NotAllowedError' });
    page.finish();
    await new Promise(resolve => setTimeout(resolve, 0));
    assertEqual([page.shared.length, page.status()], [2, 'warn: Non sono riuscito ad aprire la condivisione: riprova.']);
    page['picture-share'].click();
    page.fail = null;
    page.finish();
    await new Promise(resolve => setTimeout(resolve, 0));
    assertEqual([page.sheet.open, page.status()], [true, ''], 'mandata: il foglio resta, per tenerla anche');
  });

  pictureTest('«Scarica» la salva con il suo nome, e lo dice', {}, page => {
    page.ui.open(card(2025));
    page.ready[0]();
    page['picture-save'].click();
    assertEqual([page.saved, page.status()], [[['image/png', 'aura-2025.png', true]], 'on: Immagine scaricata: aura-2025.png']);
  });

  pictureTest('se il file non si prepara lo dice; e quello di prima non vale per quello di adesso', {}, page => {
    page['picture-canvas'].toBlob = done => page.ready.push(done);
    page.ui.open(card(2025));
    page.sheet.open = false;
    page.ui.open(card(2026));
    page.ready[0](new Blob(['vecchio']));
    assert(page['picture-save'].disabled, 'è quello del 2025');
    page.ready[1](null);
    assertEqual([page.status(), page['picture-save'].disabled], ['warn: Non sono riuscito a preparare l\'immagine: chiudi e riprova.', true]);
    page.sheet.open = false;
    page.ui.open(card(2026));
    assertEqual(page.status(), '', 'riaprendolo si riparte');
  });
})();
