/*
 * Test di «Organizza la giornata» nella pagina (js/ui-organize.js, P-008 passo 8.1; specifica in docs/organizza-giornata.md):
 * il pulsante «Organizza», il foglio con il piano, le spunte, «la tua giornata», «Organizza domani», «Organizza (N)» e
 * «Annulla». Con un foglio finto che ha gli stessi id e lo stesso modello di riga di quello vero, fuori dallo schermo, e
 * con l'orologio finto di ctx.now(): «adesso» è il 17 dicembre 2026 alle 9:40, ora locale, se il test non dice altro.
 */
(function () {
  'use strict';

  const { test, assert, assertEqual } = window.AuraTest;
  const { organizeUI: UI, agenda: A, utils } = window.Aura;

  const TODAY = '2026-12-17'; // giovedì
  const TOMORROW = '2026-12-18';
  /** Il 17 dicembre 2026 (o il giorno `day` di dicembre) alle `hour`:`minute`, ora locale, in millisecondi. */
  const at = (hour, minute = 0, day = 17) => new Date(2026, 11, day, hour, minute).getTime();
  let seq = 0;

  const task = (id, title, fields = {}) => {
    seq += 1;
    return {
      id, title, duration: 30, energy: 'medium', date: null, time: null, done: false, createdAt: seq,
      completedAt: null, pointsAwarded: null, repeat: null, seriesId: null, ...fields
    };
  };

  /** La giornata di esempio della proposta: due impegni, quattro attività di oggi, una di ieri, una che si ripete. */
  function sample() {
    return [
      task('riunione', 'Riunione con Luca', { duration: 60, date: TODAY, time: '11:00' }),
      task('palestra', 'Palestra', { duration: 60, energy: 'high', date: TODAY, time: '18:00', repeat: { every: 'week', days: [2, 4] }, seriesId: 'palestra' }),
      task('presentazione', 'Preparare la presentazione', { duration: 90, energy: 'high', date: TODAY }),
      task('spesa', 'Fare la spesa', { duration: 45, date: TODAY }),
      task('email', 'Rispondere alle email', { duration: 30, energy: 'low', date: TODAY }),
      task('bollette', 'Pagare le bollette', { duration: 20, date: TODAY }),
      task('banca', 'Chiamare la banca', { duration: 15, energy: 'low', date: '2026-12-16' }),
      task('meditare', 'Meditare', { duration: 10, energy: 'low', date: TODAY, repeat: { every: 'day' }, seriesId: 'meditare' }),
      task('leggere', 'Leggere un capitolo', { duration: 25, energy: 'low' })
    ];
  }

  /** Un elemento con classe, attributi e figli; `text` è il suo testo. */
  function node(tag, { id = null, cls = null, text = null, attrs = {} } = {}, children = []) {
    const el = document.createElement(tag);
    if (id) el.id = id;
    if (cls) el.className = cls;
    if (text !== null) el.textContent = text;
    Object.keys(attrs).forEach(name => el.setAttribute(name, attrs[name]));
    children.forEach(child => el.appendChild(child));
    return el;
  }

  /** Un'icona SVG, come quelle della pagina vera. */
  function icon(cls) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', cls);
    svg.setAttribute('aria-hidden', 'true');
    return svg;
  }

  /** Il foglio e il modello di riga, con gli stessi id e le stesse classi di index.html, fuori dallo schermo. */
  function fixture() {
    const old = document.getElementById('organizza-finto');
    if (old) old.remove();
    const box = node('div', { id: 'organizza-finto' });
    box.style.position = 'fixed';
    box.style.left = '-10000px';
    box.style.top = '0';
    box.style.width = '400px';
    const picker = (which, label) => node('div', { cls: 'date-picker organize-range__picker' }, [
      node('span', { id: 'organize-' + which + '-label', cls: 'date-picker__label', text: label }),
      node('input', { id: 'organize-' + which, cls: 'date-picker__input', attrs: { type: 'time', step: '300', required: '' } })
    ]);
    const sheet = node('dialog', { id: 'organize-sheet', cls: 'sheet sheet--small organize-sheet' }, [
      node('div', { cls: 'sheet__panel' }, [
        node('header', { cls: 'sheet__header' }, [
          node('h2', { id: 'organize-sheet-title', cls: 'sheet__title', text: 'Organizza la giornata', attrs: { tabindex: '-1' } }),
          node('button', { cls: 'icon-btn', attrs: { type: 'button', 'data-close': '', 'aria-label': 'Chiudi' } })
        ]),
        node('div', { cls: 'sheet__body' }, [
          node('p', { id: 'organize-day', cls: 'organize-day' }),
          node('fieldset', { cls: 'organize-range' }, [picker('from', 'Dalle 09:00'), picker('to', 'Alle 20:00')]),
          node('p', { id: 'organize-range-error', cls: 'field__error', attrs: { hidden: '' } }),
          node('p', { id: 'organize-status', cls: 'organize-status', attrs: { role: 'status' } }),
          node('p', { id: 'organize-count', cls: 'sr-only', attrs: { role: 'status' } }),
          node('ol', { id: 'organize-list', cls: 'organize-list' }),
          node('section', { id: 'organize-off', cls: 'organize-group', attrs: { hidden: '' } }, [
            node('h3', { text: 'Tolte dal piano' }), node('ul', { id: 'organize-off-list', cls: 'organize-list' })
          ]),
          node('section', { id: 'organize-left', cls: 'organize-group', attrs: { hidden: '' } }, [
            node('h3', { text: 'Non ci stanno' }), node('ul', { id: 'organize-left-list', cls: 'organize-list' })
          ]),
          node('p', { id: 'organize-why', cls: 'organize-note', attrs: { hidden: '' } }),
          node('p', { id: 'organize-remind', cls: 'organize-note', text: 'Ti avviso prima di ognuna, come per ogni attività con l\'ora.', attrs: { hidden: '' } }),
          node('p', { id: 'organize-repeats', cls: 'organize-note', attrs: { hidden: '' } })
        ]),
        node('footer', { cls: 'sheet__footer' }, [
          node('button', { id: 'organize-tomorrow', text: 'Organizza domani', attrs: { type: 'button', hidden: '' } }),
          node('button', { id: 'organize-apply', attrs: { type: 'button' } }, [node('span', { id: 'organize-apply-text', text: 'Organizza' })])
        ])
      ])
    ]);
    const template = node('template', { id: 'organize-row-template' });
    const pill = node('span', { cls: 'pill' }, [icon('energy-bars'), node('span', { cls: 'sr-only', text: 'Energia' }), node('span', { cls: 'pill__text' })]);
    template.content.appendChild(node('li', { cls: 'organize-row' }, [
      node('span', { cls: 'organize-row__time', attrs: { 'aria-hidden': 'true' } }),
      node('label', { cls: 'organize-item' }, [
        node('input', { cls: 'organize-item__input', attrs: { type: 'checkbox' } }),
        node('span', { cls: 'organize-item__box', attrs: { 'aria-hidden': 'true' } }),
        node('span', { cls: 'organize-item__text' }, [
          node('span', { cls: 'organize-item__title' }),
          node('span', { cls: 'organize-item__meta' }, [
            node('span', { cls: 'organize-item__duration' }),
            pill,
            node('span', { cls: 'organize-item__late', attrs: { hidden: '' } })
          ])
        ])
      ])
    ]));
    box.append(sheet, template);
    document.body.appendChild(box);
    return box;
  }

  /**
   * Un test: `ui` è ui-organize.js avviato sul foglio finto. `app.tasks` sono le attività; commit() le salva (o no, con
   * `app.saved` false) e conta in `app.commits`; `app.toasts` raccoglie gli avvisi, con «Annulla» (`onAction`);
   * `app.now` è l'orologio, `app.focus` la sessione del focus, `app.reminders` i promemoria accesi.
   */
  function organizeTest(name, body) {
    test('Organizza la giornata (pagina): ' + name, async () => {
      const box = fixture();
      const app = {
        tasks: [], prefs: {}, commits: 0, saved: true, toasts: [], opened: [], closed: [], autofocus: [],
        now: at(9, 40), focus: null, reminders: false
      };
      const ui = UI.init({
        getState: () => ({ tasks: app.tasks }),
        commit: next => {
          if (!app.saved) return false;
          app.tasks = next;
          app.commits += 1;
          return true;
        },
        showToast: (message, options = {}) => app.toasts.push({ message, ...options }),
        openSheet: sheet => {
          app.opened.push(sheet.id);
          sheet.setAttribute('open', '');
        },
        closeSheet: sheet => {
          app.closed.push(sheet.id);
          sheet.removeAttribute('open');
        },
        setupSheet: () => {},
        setAutofocus: (sheet, target) => app.autofocus.push(target.id),
        showPart: () => {},
        getPrefs: () => app.prefs,
        setPrefs: change => { app.prefs = { ...app.prefs, ...change }; },
        focusSession: () => app.focus,
        remindersOn: () => app.reminders,
        now: () => app.now
      });
      try {
        await body({ ui, app, box, el: id => document.getElementById(id) });
      } finally {
        box.remove();
      }
    });
  }

  /** Le righe del piano: [ora, titolo senza il testo per il lettore di schermo, 'impegno' o la spunta (true/false)]. */
  function planRows(list) {
    return Array.from(list.children, row => {
      const title = row.querySelector('.organize-item__title, .organize-busy__title');
      const own = Array.from(title.childNodes).filter(child => !(child.classList && child.classList.contains('sr-only')))
        .map(child => child.textContent).join('');
      const input = row.querySelector('.organize-item__input');
      return [row.querySelector('.organize-row__time').textContent, own, input ? input.checked : 'impegno'];
    });
  }

  /** La spunta dell'attività `id` nel foglio. */
  const checkbox = (box, id) => box.querySelector('.organize-item__input[data-id="' + id + '"]');

  /** Toglie o rimette la spunta, come un tocco: cambia e avvisa con l'evento change. */
  function toggle(input, checked) {
    input.checked = checked;
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }

  /** Scrive un orario della giornata, come la tastiera o la rotella del telefono. */
  function type(input, value) {
    input.value = value;
    input.dispatchEvent(new Event('input', { bubbles: true }));
  }

  /** Le regole di css/style.css che contano per la riga del titolo e il pulsante: la pagina dei test non carica style.css. */
  const ROW_CSS = [
    '.section__header, .day__head, .organize-btn { box-sizing: border-box; }',
    '.section__header { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 2px 12px; padding: 0 4px; font: 13px/1.2 sans-serif; }',
    '.day__head { display: flex; align-items: center; justify-content: space-between; gap: 8px; font: 13px/1.2 sans-serif; }',
    '.organize-btn { position: relative; display: inline-flex; flex: none; align-self: center; align-items: center; gap: 5px; min-height: 30px; margin: -8px 0; padding: 0 11px 0 9px; border: 0; font: 700 13px/1.2 sans-serif; white-space: nowrap; }',
    '.organize-btn .icon { width: 15px; height: 15px; }',
    '.organize-btn--compact { justify-content: center; width: 30px; padding: 0; }',
    '.organize-btn--compact .organize-btn__text { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }',
    '.section__header.has-organize .section__info { margin-left: auto; }',
    '.section__header.is-organize-stacked .organize-btn { order: 1; margin: 0; }',
    '.section__header.is-organize-stacked .section__info { order: 2; margin-left: 0; }'
  ].join('\n');

  /** Mette in `box` le regole di ROW_CSS. */
  function rowStyle(box) {
    const style = document.createElement('style');
    style.textContent = ROW_CSS;
    box.appendChild(style);
  }

  /**
   * Un'intestazione come quella di «Oggi», larga `width` px, in `box`: il titolo e i numeri, di larghezza fissa (`title`,
   * 130) e che non si stringono, come i testi veri su una riga sola; poi `button`. Con `cls` 'day__head' una riga che non
   * va a capo, come «In giornata».
   */
  function header(box, width, button, { title = 40, cls = 'section__header has-organize' } = {}) {
    const head = node('div', { cls });
    head.style.width = width + 'px';
    const part = (partCls, size) => {
      const el = node('span', { cls: partCls, text: 'x' });
      el.style.cssText = 'display:inline-block;flex:none;width:' + size + 'px';
      return el;
    };
    head.append(part('section__title', title), part('section__info', 130), button);
    box.appendChild(head);
    return head;
  }

  /** Il modo del pulsante: [titolo e pulsante sopra e i numeri sotto, la sola stellina]. */
  const mode = button => [button.parentElement.classList.contains('is-organize-stacked'), button.classList.contains('organize-btn--compact')];

  /* ---------- Il pulsante ---------- */

  organizeTest('«Organizza» c\'è solo se nel giorno c\'è qualcosa da mettere in fila, e dice il giorno al lettore di schermo', async ({ ui, app }) => {
    app.tasks = [
      task('a', 'Spesa', { date: TODAY }),
      task('b', 'Medico', { date: TOMORROW, time: '10:00' }),
      task('c', 'Meditare', { date: '2026-12-19', repeat: { every: 'day' }, seriesId: 'c' }),
      task('d', 'Fatta', { date: '2026-12-20', done: true, completedAt: at(8) }),
      task('e', 'Ieri', { date: '2026-12-16' }),
      task('f', 'Lunedì', { date: '2026-12-21' })
    ];
    const button = ui.button(TODAY);
    assert(button && button.tagName === 'BUTTON', 'oggi sì');
    assertEqual([button.type, button.className, button.dataset.organizeDay, button.textContent], ['button', 'organize-btn', TODAY, 'Organizza']);
    assertEqual([button.getAttribute('aria-label'), button.getAttribute('aria-haspopup')], ['Organizza la giornata di oggi', 'dialog']);
    assertEqual(button.querySelector('use').getAttribute('href'), '#i-sparkle');
    assertEqual(button.querySelector('svg').getAttribute('aria-hidden'), 'true');
    assertEqual(ui.button(TOMORROW), null, 'domani solo un impegno con l\'ora');
    assertEqual(ui.button('2026-12-19'), null, 'solo una che si ripete');
    assertEqual(ui.button('2026-12-20'), null, 'solo una completata');
    assertEqual(ui.button('2026-12-16'), null, 'un giorno passato: la sua attività è in ritardo, e si mette in fila oggi');
    assertEqual(ui.button('2026-12-21').getAttribute('aria-label'), 'Organizza la giornata di ' + A.dayWords('2026-12-21', TODAY));
    app.tasks = [task('a', 'Spesa', { date: TOMORROW })];
    assertEqual(ui.button(TOMORROW, new Date(at(10))).getAttribute('aria-label'), 'Organizza la giornata di domani');
    app.tasks = [task('a', 'Studiare', { date: TODAY })];
    app.focus = { taskId: 'a', startedAt: at(9, 30), durationMs: 30 * 60000, pausedAt: null, pausedTotalMs: 0 };
    assertEqual(ui.button(TODAY), null, 'l\'unica da fare è nel focus');
  });

  organizeTest('un tocco su «Organizza», dovunque sia, apre il foglio su quel giorno', async ({ ui, app, box, el }) => {
    app.tasks = [task('a', 'Spesa', { date: TOMORROW })];
    const button = ui.button(TOMORROW);
    box.appendChild(button);
    assert(!ui.isOpen());
    box.appendChild(node('button', { cls: 'altro', attrs: { type: 'button' } })).click();
    assertEqual(app.opened, [], 'un altro pulsante non lo apre');
    button.querySelector('span').click();
    assertEqual(app.opened, ['organize-sheet'], 'anche il tocco sulla scritta');
    assert(ui.isOpen());
    assertEqual(el('organize-day').textContent, A.dayTitle(TOMORROW, TODAY));
    assert(el('organize-day').textContent.startsWith('Domani · '), el('organize-day').textContent);
    assertEqual(app.autofocus, ['organize-sheet-title'], 'il fuoco va sul titolo del foglio');
    assertEqual(planRows(el('organize-list')), [['09:00', 'Spesa', true]]);
  });

  organizeTest('nella riga del titolo: la pillola intera se ci sta, poi la sola stellina; se non c\'è posto nemmeno per lei, titolo e pulsante sopra e i numeri sotto', async ({ ui, app, box }) => {
    app.tasks = [task('a', 'Spesa', { date: TODAY })];
    rowStyle(box);
    const row = (width, options) => {
      const button = ui.button(TODAY);
      header(box, width, button, options);
      ui.fit(button);
      return button;
    };
    const rect = el => el.getBoundingClientRect();
    const probe = row(1000);
    const full = Number(probe.dataset.full);
    const small = Number(probe.dataset.small);
    assert(full > small + 40 && small === 30, 'misura la pillola intera (' + full + ') e la stellina (' + small + ')');
    assertEqual(mode(probe), [false, false]);
    // In fila: margine interno 4, titolo 41 e numeri 131 (scrollWidth più un pixel), gli spazi di 12, il pulsante, 4
    const line = 4 + 41 + 12 + 131 + 12;
    const wide = row(line + full + 4);
    assertEqual(mode(wide), [false, false], 'la pillola intera ci sta, al pixel');
    assert(rect(wide).bottom <= rect(wide.parentElement).bottom + 8 && rect(wide).top >= rect(wide.parentElement).top - 8, 'nella riga del titolo, senza andare a capo');
    assertEqual(mode(row(line + full + 3)), [false, true], 'un pixel in meno: la sola stellina');
    const just = row(line + small + 4);
    assertEqual(mode(just), [false, true], 'la stellina ci sta, al pixel');
    assert(rect(just).top < rect(just.previousElementSibling).bottom, 'accanto ai numeri');
    const band = row(line + small + 3);
    assertEqual(mode(band), [true, false], 'nemmeno la stellina: sopra il titolo e la pillola intera, sotto i numeri');
    const title = band.parentElement.firstElementChild;
    const info = title.nextElementSibling;
    assert(rect(band).bottom <= rect(info).top + 0.5 && rect(title).bottom <= rect(info).top + 0.5, 'i numeri sotto, e il pulsante non ci sporge sopra');
    assert(rect(band).right <= rect(band.parentElement).right && rect(band).left >= rect(title).right, 'il pulsante accanto al titolo, dentro la riga');
    assert(Math.abs(rect(info).left - rect(title).left) < 1, 'i numeri a sinistra, sotto il titolo');
    band.parentElement.style.width = (line + full + 4) + 'px';
    ui.fit(band);
    assertEqual(mode(band), [false, false], 'la riga si allarga (il telefono girato): torna in fila, con la pillola intera');
    // I numeri vanno già sotto il titolo da soli: la stellina accanto ai numeri, se ci sta; se no titolo e pulsante sopra
    assertEqual(mode(row(4 + 131 + 12 + small + 4)), [false, true], 'i numeri sotto il titolo e la stellina accanto a loro');
    assertEqual(mode(row(4 + 131 + 12 + small + 3)), [true, false], 'nemmeno lì: titolo e pillola intera sopra, numeri sotto');
    const long = row(4 + 131 + 12 + small + 3, { title: 100 });
    assertEqual(mode(long), [true, true], 'con un titolo lungo accanto al titolo ci sta solo la stellina');
    assert(rect(long).top < rect(long.parentElement.firstElementChild).bottom && rect(long).right <= rect(long.parentElement).right, 'nella riga del titolo');
    // Una riga che non va a capo: mai sopra e sotto, al più la stellina, anche quando non ci sta nemmeno lei
    assertEqual(mode(row(41 + 8 + 131 + 8 + small, { cls: 'day__head' })), [false, true]);
    assertEqual(mode(row(41 + 8 + 131 + 8 + small - 10, { cls: 'day__head' })), [false, true]);
  });

  organizeTest('entrato nella riga, il pulsante sceglie il modo da solo prima che la pagina si disegni, e l\'osservatore delle misure non gira a vuoto', async ({ ui, app, box }) => {
    app.tasks = [task('a', 'Spesa', { date: TODAY })];
    rowStyle(box);
    // Margine interno 4, titolo 41, numeri 131 e gli spazi di 12: accanto ai numeri restano 50 px, per la sola stellina
    const button = ui.button(TODAY);
    header(box, 4 + 41 + 12 + 131 + 12 + 50 + 4, button);
    assert(!button.dataset.full, 'ancora da misurare');
    // Due giri di disegno, o un attimo se la pagina non disegna: l'osservatore guarda titolo e numeri e chiama fit(). Se
    // guardasse anche il pulsante, che fit() cambia di misura, girerebbe a vuoto: «ResizeObserver loop…» è un errore
    // della pagina, e fa fallire il test.
    await new Promise(resolve => {
      requestAnimationFrame(() => requestAnimationFrame(resolve));
      setTimeout(resolve, 500);
    });
    if (button.dataset.full) assertEqual(mode(button), [false, true], 'la sola stellina, scelta dall\'osservatore');
  });

  organizeTest('il pulsante si rifà quando la finestra cambia larghezza (il telefono girato), dopo essere entrato nella riga', async ({ ui, app, box }) => {
    app.tasks = [task('a', 'Spesa', { date: TODAY })];
    rowStyle(box);
    const button = ui.button(TODAY);
    const head = header(box, 600, button);
    await Promise.resolve(); // il pulsante si guarda alla fine del disegno
    head.style.width = (4 + 41 + 12 + 131 + 12 + 50 + 4) + 'px'; // accanto ai numeri 50 px: per la sola stellina
    window.dispatchEvent(new Event('resize'));
    assert(button.classList.contains('organize-btn--compact'), 'stretta: la stellina');
    head.style.width = '600px';
    window.dispatchEvent(new Event('resize'));
    assert(!button.classList.contains('organize-btn--compact'), 'larga: la pillola intera');
    head.remove();
    window.dispatchEvent(new Event('resize'));
    assert(!button.classList.contains('organize-btn--compact'), 'fuori dalla pagina non si tocca più');
  });

  organizeTest('se il testo cambia misura con la pagina aperta (la spaziatura, «Dimensione testo»), il pulsante si rimisura', async ({ ui, app, box }) => {
    app.tasks = [task('a', 'Spesa', { date: TODAY })];
    rowStyle(box);
    const button = ui.button(TODAY);
    const head = header(box, 1000, button);
    ui.fit(button);
    const full = Number(button.dataset.full);
    head.style.width = (4 + 41 + 12 + 131 + 12 + full + 4) + 'px';
    ui.fit(button);
    assertEqual(mode(button), [false, false], 'la pillola intera ci sta, al pixel');
    // La spaziatura del testo (WCAG 1.4.12) allarga la scritta: la pillola non ci sta più
    const spaced = document.createElement('style');
    spaced.textContent = '.organize-btn { letter-spacing: .12em; }';
    box.appendChild(spaced);
    ui.fit(button);
    assert(Number(button.dataset.full) > full, 'rimisurata: ' + button.dataset.full + ' dopo ' + full);
    assertEqual(mode(button), [false, true], 'la sola stellina');
    spaced.remove();
    ui.fit(button);
    assertEqual(mode(button), [false, false], 'tolta la spaziatura, di nuovo la pillola intera');
  });

  organizeTest('chiuso il foglio, il fuoco va sul pulsante nuovo dello stesso giorno se quello di prima è stato ridisegnato, o sulla pagina', async ({ ui, app, box }) => {
    app.tasks = [task('a', 'Spesa', { date: TODAY })];
    const main = node('main', { id: 'main', attrs: { tabindex: '-1' } });
    box.appendChild(main);
    const first = ui.button(TODAY);
    main.appendChild(first);
    first.focus();
    first.click();
    assert(ui.isOpen(), 'il foglio è aperto');
    // Il disegno dell'app rifà il pulsante mentre il foglio è aperto: quello di prima non c'è più
    const again = ui.button(TODAY);
    first.replaceWith(again);
    document.activeElement.blur();
    document.getElementById('organize-sheet').dispatchEvent(new Event('close'));
    assert(document.activeElement === again, 'sul pulsante nuovo dello stesso giorno');
    // Senza più niente da mettere in fila il pulsante sparisce: il fuoco va sulla pagina
    again.remove();
    document.activeElement.blur();
    document.getElementById('organize-sheet').dispatchEvent(new Event('close'));
    assert(document.activeElement === main, 'sulla pagina');
    // Il fuoco ancora dentro il foglio chiuso (su «Organizza (N)») vale come perso
    const fresh = ui.button(TODAY);
    main.appendChild(fresh);
    document.getElementById('organize-apply').focus();
    document.getElementById('organize-sheet').dispatchEvent(new Event('close'));
    assert(document.activeElement === fresh, 'dal foglio chiuso al pulsante');
    // Se il fuoco è già su qualcosa fuori dal foglio, resta lì
    const other = node('button', { text: 'altro' });
    main.appendChild(other);
    other.focus();
    document.getElementById('organize-sheet').dispatchEvent(new Event('close'));
    assert(document.activeElement === other, 'resta dov\'è');
  });

  /* ---------- Il foglio ---------- */

  organizeTest('il foglio mostra il piano in ordine d\'ora, con gli impegni in mezzo, e le note', async ({ ui, app, box, el }) => {
    app.tasks = sample();
    ui.open(TODAY);
    assertEqual(el('organize-day').textContent, A.dayTitle(TODAY, TODAY));
    assertEqual(planRows(el('organize-list')), [
      ['09:45', 'Chiamare la banca', true],
      ['10:10', 'Pagare le bollette', true],
      ['11:00', 'Riunione con Luca', 'impegno'],
      ['12:10', 'Preparare la presentazione', true],
      ['13:50', 'Fare la spesa', true],
      ['14:45', 'Rispondere alle email', true],
      ['18:00', 'Palestra', 'impegno']
    ]);
    const banca = checkbox(box, 'banca').closest('.organize-row');
    assertEqual(banca.querySelector('.organize-item__title').textContent, 'Chiamare la banca, alle 09:45', 'l\'ora anche per il lettore di schermo');
    assertEqual(banca.querySelector('.organize-item__duration').textContent, utils.formatDuration(15));
    assertEqual([banca.querySelector('.pill').className, banca.querySelector('.pill__text').textContent], ['pill pill--low', 'Bassa']);
    assertEqual(banca.querySelector('.energy-bars').getAttribute('data-level'), '1');
    const late = banca.querySelector('.organize-item__late');
    assertEqual([late.hidden, late.textContent], [false, 'Era per ieri']);
    assert(checkbox(box, 'spesa').closest('.organize-row').querySelector('.organize-item__late').hidden, 'solo quella in ritardo');
    const meeting = el('organize-list').querySelector('.organize-row--busy');
    assertEqual(meeting.querySelector('.organize-busy__title').textContent, 'Impegno alle 11:00: Riunione con Luca');
    assertEqual(meeting.querySelector('.organize-busy__meta').textContent, utils.formatDuration(60) + ' · impegno');
    assertEqual([el('organize-count').textContent, el('organize-apply-text').textContent], ['Nel piano: 5 attività.', 'Organizza (5)']);
    assert(!el('organize-apply').disabled && !el('organize-apply').hidden && el('organize-tomorrow').hidden);
    assertEqual(el('organize-status').textContent, '');
    assert(!el('organize-why').hidden);
    assertEqual(el('organize-why').textContent, 'Prima quelle in ritardo, poi le più impegnative appena c\'è posto, con 10 minuti di pausa tra una cosa e l\'altra.');
    assert(!el('organize-repeats').hidden);
    assertEqual(el('organize-repeats').textContent, '«Meditare» si ripete: resta senza ora.');
    assert(el('organize-remind').hidden, 'i promemoria sono spenti');
    assert(el('organize-off').hidden && el('organize-left').hidden);
    assertEqual([el('organize-from-label').textContent, el('organize-to-label').textContent], ['Dalle 09:00', 'Alle 20:00']);
    assertEqual([el('organize-from').value, el('organize-to').value], ['09:00', '20:00']);
    app.reminders = true;
    ui.refresh();
    assert(!el('organize-remind').hidden, 'con i promemoria accesi lo dice');
  });

  organizeTest('togliere la spunta sposta l\'attività in «Tolte dal piano» e rifà il piano; il fuoco resta sulla sua spunta', async ({ ui, app, box, el }) => {
    app.tasks = sample();
    ui.open(TODAY);
    const banca = checkbox(box, 'banca');
    banca.focus();
    toggle(banca, false);
    assert(!el('organize-off').hidden);
    assertEqual(planRows(el('organize-off-list')), [['', 'Chiamare la banca', false]]);
    assert(el('organize-off-list').firstElementChild.classList.contains('is-off'));
    assertEqual(planRows(el('organize-list')).filter(row => row[2] !== 'impegno'), [
      ['09:45', 'Fare la spesa', true],
      ['12:10', 'Preparare la presentazione', true],
      ['13:50', 'Pagare le bollette', true],
      ['14:20', 'Rispondere alle email', true]
    ]);
    assertEqual([el('organize-count').textContent, el('organize-apply-text').textContent], ['Nel piano: 4 attività.', 'Organizza (4)']);
    assertEqual(el('organize-why').textContent, 'Le più impegnative appena c\'è posto, con 10 minuti di pausa tra una cosa e l\'altra.');
    const active = document.activeElement;
    assert(active !== banca && active.dataset.id === 'banca' && el('organize-off-list').contains(active), 'il fuoco segue la spunta nella riga nuova');
    toggle(checkbox(box, 'banca'), true);
    assert(el('organize-off').hidden);
    assertEqual(planRows(el('organize-list'))[0], ['09:45', 'Chiamare la banca', true], 'rimessa, torna al suo posto');
    ['banca', 'bollette', 'presentazione', 'spesa', 'email'].forEach(id => toggle(checkbox(box, id), false));
    assertEqual(el('organize-status').textContent, 'Hai tolto tutto dal piano: rimetti una spunta per organizzare.');
    assert(el('organize-apply').disabled && el('organize-why').hidden);
    assertEqual([el('organize-apply-text').textContent, el('organize-count').textContent], ['Organizza', '']);
    assertEqual(planRows(el('organize-list')).map(row => row[1]), ['Riunione con Luca', 'Palestra'], 'restano gli impegni');
    ui.open(TODAY);
    assert(el('organize-off').hidden, 'riaperto, il foglio riparte con tutte le spunte');
  });

  organizeTest('«la tua giornata»: un orario valido si salva e rifà il piano; uno troppo corto mostra l\'errore e non si salva', async ({ ui, app, el }) => {
    app.tasks = [task('x', 'Prima', { date: TOMORROW }), task('y', 'Seconda', { date: TOMORROW })];
    ui.open(TOMORROW);
    type(el('organize-from'), '10:00');
    assertEqual(app.prefs.organize, { from: '10:00', to: '20:00' });
    assertEqual(el('organize-from-label').textContent, 'Dalle 10:00');
    assertEqual(planRows(el('organize-list')), [['10:00', 'Prima', true], ['10:40', 'Seconda', true]]);
    type(el('organize-to'), '10:20');
    assert(!el('organize-range-error').hidden);
    assertEqual(el('organize-range-error').textContent, 'La giornata finisce almeno 30 minuti dopo l\'inizio.');
    assertEqual([el('organize-from').getAttribute('aria-invalid'), el('organize-to').getAttribute('aria-invalid')], ['true', 'true']);
    assertEqual(app.prefs.organize, { from: '10:00', to: '20:00' }, 'non si salva');
    type(el('organize-to'), '');
    assertEqual(app.prefs.organize, { from: '10:00', to: '20:00' }, 'a metà scrittura si aspetta');
    type(el('organize-to'), '11:00');
    assert(el('organize-range-error').hidden);
    assertEqual(el('organize-to').getAttribute('aria-invalid'), 'false');
    assertEqual(app.prefs.organize, { from: '10:00', to: '11:00' });
    type(el('organize-from'), '');
    assert(el('organize-range-error').hidden, 'a metà scrittura niente errore');
    assertEqual(app.prefs.organize, { from: '10:00', to: '11:00' });
    el('organize-from').value = '10:00';
    assertEqual(planRows(el('organize-list')), [['10:00', 'Prima', true]]);
    assert(!el('organize-left').hidden, 'la seconda non ci sta più');
    assertEqual(el('organize-left-list').textContent, 'Seconda' + utils.formatDuration(30) + ' · resta senza ora');
    assert(!checkbox(el('organize-left-list'), 'y'), 'chi non ci sta non ha la spunta');
    el('organize-from').dispatchEvent(new Event('change', { bubbles: true }));
    assertEqual(el('organize-off').hidden, true, 'il change degli orari non tocca le spunte');
    // Mentre si scrive un orario il piano può rifarsi (la sincronizzazione): il campo con il fuoco non si tocca
    el('organize-to').focus();
    type(el('organize-to'), '10:10');
    ui.refresh();
    assertEqual([el('organize-to').value, el('organize-to-label').textContent], ['10:10', 'Alle 11:00']);
    assert(!el('organize-range-error').hidden, 'e l\'errore resta, perché nel campo c\'è ancora l\'orario troppo corto');
    // Chiuso e riaperto, nei campi tornano gli orari salvati e l'errore di prima non resta (revisione di Codex)
    el('organize-to').blur();
    document.getElementById('organize-sheet').dispatchEvent(new Event('close'));
    ui.open(TOMORROW);
    assertEqual([el('organize-from').value, el('organize-to').value], ['10:00', '11:00']);
    assert(el('organize-range-error').hidden, 'riaperto, niente errore');
    assertEqual(el('organize-range-error').textContent, '');
    assertEqual([el('organize-from').getAttribute('aria-invalid'), el('organize-to').getAttribute('aria-invalid')], ['false', 'false']);
  });

  organizeTest('oggi a giornata finita lo dice, e «Organizza domani» porta il piano a domani', async ({ ui, app, el }) => {
    app.now = at(20, 30);
    app.tasks = [task('a', 'Oggi', { date: TODAY }), task('b', 'Domani', { date: TOMORROW })];
    ui.open(TODAY);
    assertEqual(el('organize-status').textContent, 'Oggi la tua giornata è finita: andava fino alle 20:00.');
    assertEqual(planRows(el('organize-list')), []);
    assert(el('organize-list').hidden, 'il piano vuoto non lascia spazio');
    assertEqual(el('organize-left-list').textContent, 'Oggi' + utils.formatDuration(30) + ' · resta senza ora');
    assert(!el('organize-tomorrow').hidden && el('organize-apply').hidden, 'al posto di «Organizza» c\'è «Organizza domani»');
    el('organize-tomorrow').click();
    assert(el('organize-day').textContent.startsWith('Domani · '), el('organize-day').textContent);
    assertEqual(planRows(el('organize-list')), [['09:00', 'Domani', true]]);
    assert(el('organize-tomorrow').hidden && !el('organize-apply').hidden);
    assertEqual(el('organize-apply-text').textContent, 'Organizza (1)');
    assert(document.activeElement === el('organize-sheet-title'), 'il fuoco va sul titolo, al posto del pulsante sparito');
    // Al limite: alle 19:57 si partirebbe alle 20:00, cioè alla fine della giornata
    app.now = at(19, 57);
    ui.open(TODAY);
    assertEqual(el('organize-status').textContent, 'Oggi la tua giornata è finita: andava fino alle 20:00.');
    app.now = at(19, 54);
    ui.open(TODAY);
    assert(el('organize-status').textContent !== 'Oggi la tua giornata è finita: andava fino alle 20:00.', 'alle 19:54 restano 5 minuti');
  });

  organizeTest('senza posto: oggi «Organizza domani», un altro giorno solo la frase', async ({ ui, app, el }) => {
    app.prefs = { organize: { from: '09:00', to: '10:00' } };
    app.tasks = [task('a', 'Lunga', { date: TODAY, duration: 60 }), task('b', 'Lunga domani', { date: TOMORROW, duration: 90 })];
    ui.open(TODAY);
    assertEqual(el('organize-status').textContent, 'Oggi non c\'è più posto nella tua giornata.');
    assert(!el('organize-tomorrow').hidden);
    ui.open(TOMORROW);
    assertEqual(el('organize-status').textContent, 'Non c\'è posto nella tua giornata.');
    assert(el('organize-tomorrow').hidden && !el('organize-apply').hidden && el('organize-apply').disabled);
    assertEqual([el('organize-from').value, el('organize-to').value], ['09:00', '10:00'], 'la giornata salvata');
  });

  /* ---------- Applicare e annullare ---------- */

  organizeTest('«Organizza (N)» dà le ore, chiude il foglio, e «Annulla» nell\'avviso rimette tutto', async ({ ui, app, el }) => {
    const before = sample();
    app.tasks = before;
    ui.open(TODAY);
    el('organize-apply').click();
    assertEqual(app.commits, 1);
    const by = id => app.tasks.find(item => item.id === id);
    assertEqual([by('banca').date, by('banca').time, by('presentazione').time, by('email').time], [TODAY, '09:45', '12:10', '14:45']);
    assertEqual([by('meditare').time, by('leggere').date], [null, null], 'le altre non cambiano');
    assertEqual(app.closed, ['organize-sheet']);
    assert(!ui.isOpen());
    assertEqual(app.toasts.length, 1);
    assertEqual([app.toasts[0].message, app.toasts[0].action], ['Giornata organizzata: 5 attività', 'Annulla']);
    app.toasts[0].onAction();
    assertEqual(app.commits, 2);
    assertEqual(app.tasks, before, 'tutto com\'era');
  });

  organizeTest('se intanto l\'ora va avanti, «Organizza (N)» mostra prima il piano di adesso e lo applica con un altro tocco', async ({ ui, app, el }) => {
    app.tasks = sample();
    ui.open(TODAY);
    const first = () => planRows(el('organize-list'))[0][0];
    assertEqual(first(), '09:45', 'alle 9:40 si parte dalle 9:45');
    app.now = at(9, 46); // nessun disegno nel frattempo
    el('organize-apply').click();
    assertEqual(app.commits, 0, 'il piano che si vedeva non c\'è più: niente si salva');
    assert(ui.isOpen(), 'il foglio resta aperto');
    assertEqual(first(), '09:50', 'con il piano di adesso');
    assertEqual(el('organize-status').textContent, 'Il piano è cambiato: ecco quello di adesso.');
    el('organize-apply').click();
    assertEqual(app.commits, 1, 'con un altro tocco si applica quello che si vede');
    assertEqual(app.tasks.find(item => item.id === 'banca').time, '09:50');
  });

  organizeTest('anche se intanto un\'attività del piano prende un\'ora altrove, «Organizza (N)» mostra prima il piano nuovo', async ({ ui, app, el }) => {
    app.tasks = [task('a', 'Prima', { date: TOMORROW }), task('b', 'Seconda', { date: TOMORROW })];
    ui.open(TOMORROW);
    app.tasks = app.tasks.map(item => (item.id === 'b' ? { ...item, time: '17:00' } : item)); // senza un disegno nel frattempo
    el('organize-apply').click();
    assertEqual(app.commits, 0, 'nel piano nuovo c\'è un\'attività in meno: niente si salva');
    assertEqual(el('organize-status').textContent, 'Il piano è cambiato: ecco quello di adesso.');
    el('organize-apply').click();
    assertEqual(app.commits, 1);
    assertEqual(app.tasks.map(item => [item.id, item.time]), [['a', '09:00'], ['b', '17:00']]);
  });

  organizeTest('ogni minuto, a foglio aperto, il piano di oggi si rifà solo se la giornata comincia più tardi', async ({ ui, app, el }) => {
    app.tasks = sample();
    ui.tick();
    assert(!ui.isOpen() && el('organize-list').children.length === 0, 'a foglio chiuso niente');
    ui.open(TODAY);
    const row = el('organize-list').firstElementChild;
    app.now = at(9, 44);
    ui.tick();
    assert(el('organize-list').firstElementChild === row, 'alle 9:44 si parte ancora dalle 9:45: le righe restano');
    app.now = at(9, 45);
    ui.tick();
    assertEqual(planRows(el('organize-list'))[0][0], '09:50', 'alle 9:45 si parte dalle 9:50');
    assertEqual(el('organize-status').textContent, '', 'senza frase: il piano si è solo spostato');
  });

  organizeTest('«Annulla» lascia com\'è un\'attività cambiata intanto, per esempio da un altro dispositivo', async ({ ui, app, el }) => {
    app.tasks = [task('a', 'Prima', { date: TOMORROW }), task('b', 'Seconda', { date: TOMORROW })];
    ui.open(TOMORROW);
    el('organize-apply').click();
    app.tasks = app.tasks.map(item => (item.id === 'a' ? { ...item, time: '17:00' } : item)); // arriva con la sincronizzazione
    app.toasts[0].onAction();
    assertEqual(app.tasks.map(item => [item.id, item.date, item.time]), [['a', TOMORROW, '17:00'], ['b', TOMORROW, null]]);
    app.toasts[0].onAction();
    assertEqual(app.commits, 2, 'un secondo tocco non salva niente');
  });

  organizeTest('se il salvataggio non riesce il foglio resta aperto; se intanto è cambiato tutto, il piano si rifà senza salvare', async ({ ui, app, el }) => {
    app.tasks = [task('a', 'Una', { date: TOMORROW })];
    ui.open(TOMORROW);
    app.saved = false;
    el('organize-apply').click();
    assert(ui.isOpen() && app.toasts.length === 0 && app.closed.length === 0, 'resta aperto, senza avviso');
    app.saved = true;
    app.tasks = [{ ...app.tasks[0], time: '15:00' }]; // intanto ha preso un'ora da un'altra parte
    el('organize-apply').click();
    assertEqual([app.commits, app.toasts.length], [0, 0]);
    assertEqual(el('organize-status').textContent, 'Non c\'è niente da mettere in fila.');
    assertEqual(planRows(el('organize-list')), [['15:00', 'Una', 'impegno']], 'ora è un impegno');
  });

  /* ---------- Il foglio aperto segue l'app ---------- */

  organizeTest('con il foglio aperto il piano segue le attività di adesso e il focus in corso; chiuso non si rifà', async ({ ui, app, el }) => {
    app.tasks = [task('a', 'Studiare', { date: TODAY }), task('b', 'Dopo', { date: TODAY })];
    app.focus = { taskId: 'a', startedAt: at(9, 30), durationMs: 30 * 60000, pausedAt: null, pausedTotalMs: 0 };
    ui.open(TODAY);
    assertEqual(planRows(el('organize-list')), [['10:05', 'Dopo', true]], 'dopo la fine del focus (10:00), senza la sua attività');
    app.focus = null;
    app.tasks = app.tasks.concat(task('c', 'Nuova', { date: TODAY, energy: 'high' }));
    ui.refresh();
    assertEqual(planRows(el('organize-list')).map(row => row.slice(0, 2)), [['09:45', 'Nuova'], ['10:25', 'Studiare'], ['11:05', 'Dopo']]);
    el('organize-sheet').removeAttribute('open'); // chiuso, come fa la ×
    app.tasks = [];
    ui.refresh();
    assertEqual(planRows(el('organize-list')).length, 3, 'chiuso, il piano non si rifà');
  });

  organizeTest('a mezzanotte, con il foglio aperto, il giorno passato diventa oggi', async ({ ui, app, el }) => {
    app.now = at(23, 50);
    app.tasks = [task('a', 'Domani', { date: TOMORROW })];
    ui.open(TODAY);
    assert(el('organize-day').textContent.startsWith('Oggi · '));
    app.now = at(0, 10, 18);
    ui.refresh();
    assertEqual(el('organize-day').textContent, A.dayTitle(TOMORROW, TOMORROW));
    assertEqual(planRows(el('organize-list')), [['09:00', 'Domani', true]]);
  });
})();
