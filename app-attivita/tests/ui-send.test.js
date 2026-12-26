/*
 * Test del foglio «Invia» nella pagina (js/ui-send.js, P-015 passo 15.3; specifica in docs/invia.md): il messaggio, quello che si
 * aggiunge con un tocco, copiare e condividere, il testo corretto che si ritrova. Con un foglio finto che ha gli stessi id di
 * quello vero, e una condivisione e una copia finte. Che cosa c'è scritto nel messaggio è in send.test.js.
 */
(function () {
  'use strict';

  const { test, assert, assertEqual } = window.AuraTest;
  const { sendUI: UI, send: S } = window.Aura;

  const TODAY = '2026-12-17';
  const SPESA = { id: 'l-spesa', name: 'Spesa <b>', color: 'green', createdAt: 1 };
  const mouse = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  const PARTS = [
    ['h2', 'send-title'], ['button', 'chiudi'], ['div', 'send-body'], ['span', 'send-count', 'send-body'], ['textarea', 'send-text', 'send-body'], ['p', 'send-error', 'send-body'],
    ['p', 'send-hint', 'send-body'], ['p', 'send-again', 'send-body'], ['span', 'riga', 'send-again'], ['button', 'indietro', 'send-again'], ['p', 'send-live', 'send-body'],
    ['div', 'send-extras', 'send-body'], ['button', 'send-notes', 'send-extras'], ['button', 'send-done', 'send-extras'], ['footer', 'send-actions'],
    ['button', 'send-copy', 'send-actions'], ['button', 'send-share', 'send-actions']
  ];

  let made = 0;
  const task = (title, fields = {}) => ({
    id: 'u' + (made += 1), title, duration: 30, energy: 'medium', date: null, time: null, done: false, createdAt: made, completedAt: null, pointsAwarded: null, repeat: null, seriesId: null, list: SPESA.id, ...fields
  });
  const some = () => [task('Latte'), task('Detersivo', { note: 'quello <i>blu' }), task('Pane', { done: true, completedAt: new Date(2026, 11, 16, 12).getTime(), pointsAwarded: 10 })];
  const PLAIN = 'Spesa <b>:\n- Latte\n- Detersivo';
  const NOTED = PLAIN + '\n  Nota: quello <i>blu';

  /** Il foglio finto e quello che app.js farebbe. `share`: come va la condivisione, un errore o niente; null dove non c'è. */
  function start({ share = 'bene', copies = true } = {}) {
    const root = document.createElement('div');
    const sheet = document.createElement('dialog');
    sheet.id = 'send-sheet';
    const page = { root, sheet, tasks: some(), shared: [], copied: [], notices: [], share, copies, focus: null };
    PARTS.forEach(([tag, id, parent]) => {
      const node = document.createElement(tag);
      node.id = id;
      if (tag === 'button') node.type = 'button';
      if (tag === 'h2') node.tabIndex = -1;
      (parent ? page[parent] : sheet).appendChild(node);
      page[id] = node;
    });
    root.appendChild(sheet);
    document.body.appendChild(root);
    page.close = () => {
      if (!sheet.open) return;
      sheet.close();
      page.ui.sheetClosed(sheet);
    };
    page.ui = UI.init({
      share: share === null ? null : data => {
        page.shared.push(data);
        return page.share === 'bene' ? Promise.resolve() : Promise.reject(new DOMException('no', page.share));
      },
      copyText: (text, host) => {
        page.copied.push([text, host === sheet]);
        return Promise.resolve(page.copies);
      },
      notice: text => page.notices.push(text),
      openSheet: dialog => dialog.showModal(),
      closeSheet: () => page.close(),
      setupSheet: () => {},
      setAutofocus: (dialog, target) => { page.focus = target.id; }
    });
    page.list = () => page.ui.open({ key: 'list:' + SPESA.id, heading: 'Invia la lista', make: options => S.ofList(SPESA, page.tasks, TODAY, options) });
    page.one = item => page.ui.open({ key: 'task:' + item.id, heading: 'Invia l\'attività', single: true, make: options => S.ofTask(item, TODAY, options) });
    page.write = text => {
      page['send-text'].value = text;
      page['send-text'].dispatchEvent(new Event('input', { bubbles: true }));
    };
    page.text = () => page['send-text'].value;
    /** I pulsanti di quello che si aggiunge, con lo stato: «Con la nota ✓». */
    page.extras = () => (page['send-extras'].hidden ? [] : [page['send-notes'], page['send-done']].filter(node => !node.hidden)
      .map(node => node.textContent.replace(/\u00a0/g, ' ') + (node.getAttribute('aria-pressed') === 'true' ? ' ✓' : '')));
    /** La riga al posto dell'aiuto: ["Riscritto senza le tue correzioni.", "Annulla"], o null. Non si vedono mai insieme. */
    page.row = () => {
      assertEqual(page['send-hint'].hidden, !page['send-again'].hidden);
      return page['send-again'].hidden ? null : [page.riga.textContent, page.indietro.textContent];
    };
    page.error = () => (page['send-error'].hidden ? null : page['send-error'].textContent);
    page.end = () => root.remove();
    return page;
  }

  /** Un turno dell'event loop: le promesse di copia e condivisione sono finite. */
  const turn = () => new Promise(resolve => { setTimeout(resolve, 0); });

  test('sendUI: una lista, com\'è e con quello che si aggiunge', () => {
    const page = start();
    page.list();
    assertEqual([page.sheet.open, page['send-title'].textContent, page['send-count'].textContent], [true, 'Invia la lista', '· 2 attività']);
    assertEqual([page.text(), page.extras()], [PLAIN, ['Con la nota', 'Con quella già fatta']], 'le note e le già fatte solo se si chiedono');
    page['send-notes'].click();
    assertEqual([page.text(), page.extras()], [NOTED, ['Con la nota ✓', 'Con quella già fatta']]);
    page['send-done'].click();
    assertEqual(page.text(), NOTED + '\n\nGià fatte:\n- Pane');
    page['send-notes'].click();
    page['send-done'].click();
    assertEqual([page.text(), page.row()], [PLAIN, null], 'senza correzioni a mano non c\'è niente da dire');
    page.end();
  });

  test('sendUI: che cosa si può aggiungere dipende da quello che c\'è', () => {
    const page = start();
    page.tasks = [task('Latte')];
    page.list();
    assertEqual([page.extras(), page['send-count'].textContent], [[], '· 1 attività']);
    page.close();
    page.tasks = [task('Pane', { done: true, completedAt: new Date(2026, 11, 16, 12).getTime() })];
    page.list();
    assertEqual([page.text(), page.extras(), page['send-count'].textContent], ['Spesa <b>, già fatte:\n- Pane', [], '· 1 già fatta'], 'solo già fatte: ci sono e basta');
    page.close();
    page.one(task('Dentista', { note: 'via Roma 3' }));
    assertEqual([page.text(), page.extras(), page['send-count'].textContent], ['Dentista\nNota: via Roma 3', ['Con la nota ✓'], ''], 'un\'attività sola ha la sua nota');
    page['send-notes'].click();
    assertEqual(page.text(), 'Dentista');
    page.end();
  });

  test('sendUI: il pulsante principale è copiare con il mouse, condividere con il dito', () => {
    const page = start();
    page.list();
    const [other, main] = page['send-actions'].children;
    assertEqual([other.id, main.id], mouse ? ['send-share', 'send-copy'] : ['send-copy', 'send-share']);
    assert(main.classList.contains('btn--primary') && !main.classList.contains('btn--soft') && other.classList.contains('btn--soft') && !other.classList.contains('btn--primary'));
    assertEqual(page.focus, mouse ? 'send-copy' : 'send-title', 'sul telefono la tastiera non si apre da sola');
    page.end();
    const alone = start({ share: null });
    alone.list();
    assertEqual([alone['send-share'].hidden, alone['send-actions'].classList.contains('is-single'), alone['send-actions'].lastElementChild.id], [true, true, 'send-copy'], 'senza condivisione c\'è solo «Copia»');
    assert(alone['send-copy'].classList.contains('btn--primary'));
    alone.end();
  });

  test('sendUI: copiare chiude il foglio e lo dice', async () => {
    const page = start();
    page.list();
    page.write('\n\n' + PLAIN + '\n- Burro  \n\n');
    page['send-copy'].click();
    await turn();
    assertEqual([page.copied, page.sheet.open, page.notices, page.shared], [[[PLAIN + '\n- Burro', true]], false, ['Copiato. Adesso incollalo dove vuoi.'], []]);
    page.copies = false;
    page.list();
    page['send-copy'].click();
    await turn();
    const { activeElement: field } = document;
    assertEqual([page.sheet.open, page.notices.length, field.id, field.selectionStart, field.selectionEnd], [true, 1, 'send-text', 0, page.text().length], 'se non riesce il foglio resta, con il testo selezionato');
    assert(page.error().startsWith('Non sono riuscito a copiarlo') && page['send-live'].textContent === page.error() && !page['send-text'].hasAttribute('aria-invalid'));
    page.end();
  });

  test('sendUI: condividere, cambiare idea, e quando non si apre', async () => {
    const page = start();
    page.list();
    page['send-share'].click();
    await turn();
    assertEqual([page.shared, page.sheet.open, page.notices], [[{ text: PLAIN }], false, []], 'solo il testo');
    page.list();
    for (const name of ['AbortError', 'InvalidStateError']) {
      page.share = name;
      page['send-share'].click();
      await turn();
      assertEqual([page.sheet.open, page.error()], [true, null], name + ': il foglio resta, senza errori');
    }
    page.share = 'NotAllowedError';
    page['send-share'].click();
    await turn();
    assert(page.sheet.open && page.error().includes('«Copia»') && page['send-live'].textContent === page.error());
    page['send-notes'].click();
    assertEqual(page.error(), null, 'facendo altro se ne va');
    page.end();
  });

  test('sendUI: una condivisione che finisce tardi non chiude un altro foglio', async () => {
    const page = start();
    page.list();
    page['send-share'].click();
    page.close();
    page.one(task('Altro'));
    await turn();
    assertEqual([page.sheet.open, page.text(), page.error()], [true, 'Altro', null]);
    page.share = 'NotAllowedError';
    page['send-share'].click();
    page.close();
    page.list();
    await turn();
    assertEqual([page.sheet.open, page.error()], [true, null]);
    page.end();
  });

  test('sendUI: un messaggio vuoto non si manda', async () => {
    const page = start();
    page.list();
    page.write('  \n ');
    page['send-copy'].click();
    page['send-share'].click();
    await turn();
    assertEqual([page.copied, page.shared, page['send-error'].hidden, page['send-text'].getAttribute('aria-invalid')], [[], [], false, 'true']);
    page.write('Latte');
    assertEqual([page['send-error'].hidden, page['send-text'].hasAttribute('aria-invalid')], [true, false], 'scrivendo l\'errore se ne va');
    page.end();
  });

  test('sendUI: aggiungere qualcosa a un testo corretto si può annullare', () => {
    const page = start();
    page.list();
    assertEqual(page.row(), null);
    page.write('Ciao! ' + PLAIN);
    page['send-notes'].click();
    assertEqual([page.text(), page.row(), page['send-live'].textContent], [NOTED, ['Riscritto senza le tue correzioni.', 'Annulla'], 'Riscritto senza le tue correzioni.']);
    page['send-notes'].click();
    assertEqual([page.text(), page.row()[1]], [PLAIN, 'Annulla'], 'anche dopo un altro tocco');
    page.indietro.click();
    assertEqual([page.text(), page.extras(), page.row(), document.activeElement.id], ['Ciao! ' + PLAIN, ['Con la nota', 'Con quella già fatta'], null, 'send-notes']);
    page['send-done'].click();
    page.write(page.text() + '\nFine');
    assertEqual(page.row(), null, 'scrivendo si va avanti da quello che c\'è');
    page.write(' ');
    page['send-notes'].click();
    assertEqual(page.row(), null, 'un testo vuoto non si riprende');
    page.end();
  });

  test('sendUI: un testo corretto e chiuso si ritrova, finché l\'elenco non cambia', () => {
    const page = start();
    page.list();
    page['send-notes'].click();
    page.write(NOTED + '\nGrazie!');
    page.close();
    page.one(task('Altro'));
    assertEqual([page.text(), page.row()], ['Altro', null], 'è di quella lista, non di un\'altra cosa');
    page.close();
    page.list();
    assertEqual([page.text(), page.extras(), page.row()], [NOTED + '\nGrazie!', ['Con la nota ✓', 'Con quella già fatta'], ['Con le tue correzioni di prima.', 'Ricomincia']]);
    page.indietro.click();
    assertEqual([page.text(), page.extras()[0], page.row()], [PLAIN, 'Con la nota', null]);
    page.close();
    page.list();
    assertEqual([page.text(), page.row()], [PLAIN, null], 'ricominciato, non si ritrova più');
    page.write('Mia');
    page.close();
    page.tasks = page.tasks.concat(task('Uova'));
    page.list();
    assertEqual([page.text(), page.row()], [PLAIN + '\n- Uova', null], 'l\'elenco è cambiato: si riparte da quello');
    page.write('');
    page.close();
    page.list();
    assertEqual(page.text(), PLAIN + '\n- Uova', 'uno svuotato non si tiene');
    page.end();
  });

  test('sendUI: chiudendo con «Annulla» ancora lì, si ritrova tutto', () => {
    const page = start();
    page.list();
    page.write('Mia');
    page['send-done'].click();
    page.close();
    page.list();
    assertEqual([page.text(), page.extras()[1], page.row()], [PLAIN + '\n\nGià fatte:\n- Pane', 'Con quella già fatta ✓', ['Riscritto senza le tue correzioni.', 'Annulla']]);
    page.indietro.click();
    assertEqual([page.text(), page.extras()[1]], ['Mia', 'Con quella già fatta']);
    page.end();
  });

  test('sendUI: Ctrl e Invio, il pulsante principale', async () => {
    const page = start();
    page.list();
    const press = init => page['send-text'].dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true, ...init }));
    assert(press({}), 'Invio da solo va a capo');
    assert(!press({ ctrlKey: true }));
    await turn();
    assertEqual([page.copied.length, page.shared.length], mouse ? [1, 0] : [0, 1]);
    page.end();
  });
})();
