/*
 * Test del foglio «Aura» nella pagina (js/ui-assistant.js): le frasi che aprono «Organizza la giornata» (P-008, passo
 * 8.2; specifica in docs/organizza-giornata.md, «Dirlo ad Aura»), i passi proposti, nel foglio «Aura» e per il
 * pulsante «Dividi in passi» (P-009, passo 9.4; docs/passi.md), gli avvisi di un'attività che c'è già (P-011, passo
 * 11.3; docs/assistente.md), le liste (P-013, passo 13.3; docs/liste.md), le cose da spuntare dette a parole (P-016,
 * passo 16.3; docs/a-parole.md) e le domande sull'app (P-017, passo 17.2; docs/guida.md). Con un foglio finto che ha gli stessi id di quello vero, fuori dallo schermo, con il
 * server, il microfono e il resto dell'app finti: ogni richiesta al server passa da Aura.remote.api.chat, che qui conta le
 * chiamate. Alla fine di ogni test tutto torna com'era, anche la memoria dell'assistente nel localStorage.
 */
(function () {
  'use strict';

  const { test, assert, assertEqual } = window.AuraTest;
  const { utils } = window.Aura;

  /** Le parole di un elemento, con gli spazi che non vanno a capo scritti come gli altri. */
  const words = node => node.textContent.replace(/\u00a0/g, ' ');

  /** Gli elementi che js/ui-assistant.js cerca per id, con il tipo che serve; gli altri sono <div>. */
  const IDS = {
    'suggest-button': 'button', 'strip-text': 'span', 'strip-kicker': 'span', 'strip-title': 'span', 'suggest-sheet': 'dialog',
    'assist-settings': 'button', 'assist-top': 'div', 'assist-say': 'p', 'assist-asks': 'div', 'assist-footer': 'div',
    'assist-consent': 'div', 'consent-auto-add': 'checkbox', 'consent-auto-edit': 'checkbox', 'assist-consent-on': 'button',
    'assist-consent-later': 'button', 'assist-status': 'p', 'assist-form': 'form', 'assist-input': 'input', 'assist-send': 'button',
    'assistant-sheet': 'dialog', 'assistant-sheet-title': 'h2', 'assistant-enabled': 'checkbox', 'assistant-state': 'span',
    'assistant-auto-add': 'checkbox', 'assistant-auto-edit': 'checkbox', 'assistant-log': 'ul', 'assistant-log-title': 'h3',
    'assistant-log-empty': 'p', 'assistant-left': 'p', 'assistant-disconnect': 'button', 'assistant-disconnect-note': 'p',
    'assistant-status': 'p', 'suggest-row': 'div', 'assist-line': 'div', 'assistant-evening': 'checkbox', 'assist-heard': 'p',
    'assistant-voice-row': 'div', 'assistant-voice': 'checkbox'
  };

  function fixture() {
    const old = document.getElementById('aura-finto');
    if (old) old.remove();
    const box = document.createElement('div');
    box.id = 'aura-finto';
    box.style.cssText = 'position:fixed;left:-10000px;top:0;width:400px';
    Object.keys(IDS).forEach(id => {
      const kind = IDS[id];
      const el = document.createElement(kind === 'checkbox' ? 'input' : kind);
      if (kind === 'checkbox') el.type = 'checkbox';
      el.id = id;
      if (id === 'assist-consent') {
        const text = document.createElement('p');
        text.className = 'consent__text';
        el.appendChild(text);
      }
      (id === 'assist-input' || id === 'assist-send' ? box.querySelector('#assist-form') || box : box).appendChild(el);
    });
    document.body.appendChild(box);
    return box;
  }

  /**
   * Il foglio «Aura» acceso, con l'app finta: `app.organized` sono i giorni aperti in «Organizza la giornata»,
   * `app.closed` i fogli chiusi, `app.chats` le richieste al server (`app.payloads` che cosa mandano), `app.syncs` quante
   * volte il foglio ha rifatto il microfono; `app.heard(text)` è un testo capito dalla voce. `app.tasks` e `app.items` sono
   * i dati (`app.commits` i salvataggi), `app.lists` le liste e `app.shown` quelle mostrate in Focus; con
   * `app.answer(payload)` il server risponde, altrimenti non risponde. `app.toasts` sono gli avvisi in basso,
   * `app.reminders` i promemoria, accesi, `app.spoken` le risposte date alla voce. `app.guide` è quello che si apre con la
   * guida, `app.places` le voci che «Mostrami» sa mostrare.
   */
  function assistantTest(name, body) {
    test('Foglio «Aura» (pagina): ' + name, async () => {
      const box = fixture();
      const keep = {
        availability: Aura.remote.availability, chat: Aura.remote.api.chat, voice: Aura.voiceUI.init,
        store: localStorage.getItem(Aura.storage.ASSISTANT_KEY)
      };
      localStorage.removeItem(Aura.storage.ASSISTANT_KEY); // niente memoria breve dei test di prima
      const app = { organized: [], away: [], closed: [], chats: [], payloads: [], answer: null, heard: null, opened: [], syncs: 0, tasks: [], items: [], lists: [], list: null, shown: [], commits: 0, toasts: [], spoken: [], guide: [], places: ['rimandare'], reminders: { enabled: true, lead: 10 } };
      Aura.remote.availability = () => 'ok';
      Aura.remote.api.chat = async (code, payload) => {
        // La proposta all'apertura parte da sola 300 ms dopo init(): in un test più lungo non si conta tra le richieste
        if (payload.kind === 'open') return { ok: false, status: 0, data: null };
        app.chats.push('chat');
        app.payloads.push(payload);
        return app.answer ? { ok: true, status: 200, data: app.answer(payload) } : { ok: false, status: 0, data: null };
      };
      Aura.voiceUI.init = voiceCtx => {
        app.heard = voiceCtx.heard;
        return {
          sync() { app.syncs += 1; }, reply: text => app.spoken.push(text), pause() {}, stop() {}, refreshNote() {}, canRecord: () => false, canSpeak: () => false,
          tookAvatarTap: () => false
        };
      };
      const prefs = {
        assistant: { enabled: true, autoAdd: false, autoEdit: false, voice: false },
        suggest: { minutes: 30, energy: 'medium' },
        avatar: { evening: true }
      };
      // Come in app.js: in una lista da spuntare (P-016) un'attività che è solo una cosa sta in `app.items`
      const commitState = change => {
        const { tasks, items, lists } = Aura.checklist.settle({ tasks: app.tasks, items: app.items, lists: app.lists, ...change });
        Object.assign(app, { tasks, items, lists, commits: app.commits + 1 });
        return !app.full;
      };
      // Come in js/ui-checklist.js: un ordine sulle cose da spuntare, e come tornare indietro
      const obey = order => {
        const stateNow = () => ({ ...Aura.storage.emptyState(), tasks: app.tasks, items: app.items, lists: app.lists });
        const before = stateNow();
        const { did, items, lists } = Aura.spoken.apply(before, order, Date.now());
        if (items === before.items && lists === before.lists) return { did, saved: true, undo: null };
        const saved = commitState({ items, lists });
        const after = stateNow();
        return { did, saved, undo: saved ? () => commitState(Aura.spoken.takeBack(stateNow(), before, after)) : null };
      };
      try {
        const ui = Aura.assistantUI.init({
          focusCtl: {
            setSuggestTitle() {}, currentChoice: () => prefs.suggest, isSuggestOpen: () => false, refreshSuggestion() {},
            showSuggested() {}, setSessionChoice() {}, openSuggest() {}
          },
          getState: () => ({ tasks: app.tasks, lists: app.lists, items: app.items }),
          stateWith: ids => ({ lists: app.lists, ...Aura.checklist.asTasks(app, ids) }),
          commitState,
          obey,
          shownList: () => app.list, // la lista scelta in Focus e nell'Agenda (P-013): di solito nessuna
          proposalList: () => app.list,
          commit: tasks => commitState({ tasks }),
          completeTask() {},
          onDelete() {},
          openAddSheet: text => app.opened.push(text),
          showToast: (text, options) => app.toasts.push({ text, ...options }),
          showTask() {},
          showList: id => app.shown.push(id),
          openSheet() {},
          closeSheet: sheet => app.closed.push(sheet.id),
          setupSheet() {},
          setAutofocus() {},
          showPart() {},
          closeAllSheets() {},
          getPrefs: () => prefs,
          setPrefs: change => Object.assign(prefs, change),
          getRemote: () => ({ code: 'codice-finto', reminders: app.reminders }),
          ensureDevice: async () => {},
          withDevice: fn => fn('codice-finto'),
          disconnect() {},
          openOrganize: date => app.organized.push(date),
          vacation: () => ({ understands: (text, at) => Aura.away.read(text, at) !== null, hear: (text, at, from) => app.away.push(from) }),
          tryExample: say => app.guide.push('prova ' + say),
          guide: () => ({
            read: text => Aura.ask.read(text, Aura.guide.topicsFor({ server: true })),
            canShow: entry => app.places.includes(entry.id),
            show: (entry, from) => app.places.includes(entry.id) && Boolean(app.guide.push('mostra ' + entry.id + ' da ' + from.id)),
            open: options => app.guide.push(options)
          })
        });
        await body({ ui, app, prefs, el: id => document.getElementById(id) });
      } finally {
        Aura.remote.availability = keep.availability;
        Aura.remote.api.chat = keep.chat;
        Aura.voiceUI.init = keep.voice;
        if (keep.store === null) localStorage.removeItem(Aura.storage.ASSISTANT_KEY);
        else localStorage.setItem(Aura.storage.ASSISTANT_KEY, keep.store);
        box.remove();
      }
    });
  }

  /** Scrive `text` nel campo e lo invia, come «Invia». */
  async function send(el, text) {
    el('assist-input').value = text;
    el('assist-form').dispatchEvent(new Event('submit', { cancelable: true }));
    await new Promise(resolve => setTimeout(resolve, 0));
  }

  const today = () => utils.todayISO(Date.now());

  assistantTest('«organizza la giornata di domani» apre «Organizza la giornata» per domani, senza chiedere al server', async ({ app, el }) => {
    await send(el, 'organizza la giornata di domani');
    assertEqual(app.organized, [utils.addDays(today(), 1)]);
    assertEqual(app.chats, [], 'nessuna richiesta al server, niente quota');
    assertEqual(app.closed, ['suggest-sheet'], 'al posto del foglio «Aura»');
    assertEqual(el('assist-input').value, '', 'il campo si svuota');
    await send(el, 'metti in fila le cose di oggi');
    assertEqual(app.organized, [utils.addDays(today(), 1), today()]);
    assertEqual(app.chats, []);
  });

  assistantTest('«sono in vacanza fino al 6 gennaio» apre il foglio «In vacanza», anche prima del consenso, e niente va al server', async ({ app, prefs, el }) => {
    const phrase = 'sono in vacanza fino al 6 gennaio';
    await send(el, phrase);
    assertEqual([app.away.map(({ text }) => text), app.closed, el('assist-input').value, app.chats], [[phrase], ['suggest-sheet'], '', []]);
    app.away[0].add();
    assertEqual(app.opened, [phrase], '«Aggiungila alle attività»');
    prefs.assistant.enabled = false;
    el('assist-consent').hidden = false; // compare toccando il campo
    await send(el, 'sono tornato');
    assertEqual([app.away.length, el('assist-consent').hidden, app.chats], [2, true, []]);
    prefs.assistant.enabled = true;
    await send(el, 'devo prenotare le vacanze');
    assertEqual([app.away.length, app.chats], [2, ['chat']], 'questa è un\'attività');
  });

  assistantTest('le altre frasi vanno al modello, anche quando cominciano come un comando', async ({ app, el }) => {
    await send(el, 'organizza la festa di Marco');
    assertEqual(app.organized, []);
    assertEqual(app.chats, ['chat'], 'la frase va al server');
    assertEqual(app.opened, ['organizza la festa di Marco'], 'senza risposta, «Nuova attività» già compilato, come sempre');
  });

  assistantTest('un giorno passato non si organizza: lo dice Aura, e il foglio resta', async ({ app, el }) => {
    const syncs = app.syncs;
    await send(el, 'organizza il 3/12/2025');
    assertEqual(app.organized, []);
    assertEqual(app.chats, []);
    assertEqual(app.closed, []);
    assertEqual(el('assist-say').textContent, 'Posso organizzare oggi o i giorni che vengono.');
    assertEqual(el('assist-input').value, '', 'il campo si svuota');
    assert(app.syncs > syncs, 'con il campo vuoto il foglio rifà il microfono');
  });

  assistantTest('detto a voce funziona allo stesso modo', async ({ app, el }) => {
    assert(typeof app.heard === 'function', 'il foglio passa alla voce dove mandare il testo capito');
    el('assist-input').value = 'bozza';
    app.heard('organizzami domani');
    await new Promise(resolve => setTimeout(resolve, 0));
    assertEqual(app.organized, [utils.addDays(today(), 1)]);
    assertEqual(app.chats, []);
    assertEqual(el('assist-input').value, 'bozza', 'a voce il campo non si tocca');
  });

  /* ---------- I passi proposti (P-009, passo 9.4) ---------- */

  const STEPS = ['Scrivere la scaletta', 'Preparare le slide', 'Provarla a voce'];
  const presentation = () => Aura.tasks.createTask({ title: 'Preparare la presentazione', duration: 90, energy: 'high', date: null, time: null, repeat: null }, Date.now());
  const stepsAnswer = (steps = STEPS) => () => ({ say: 'Ecco i passi.', context: null, actions: [{ type: 'steps', task: 't1', steps }], dropped: 0, left: 41 });
  const asks = el => Array.from(el('assist-asks').children);
  const labels = li => Array.from(li.querySelectorAll('button')).map(button => button.textContent);
  const press = (li, label) => Array.from(li.querySelectorAll('button')).find(button => button.textContent === label).click();
  const listed = li => Array.from(li.querySelectorAll('.ask__steps li')).map(words);

  assistantTest('«dividi in passi»: i passi aspettano «Aggiungi i passi», anche con tutti i permessi; «Annulla» li toglie', async ({ app, prefs, el }) => {
    Object.assign(prefs.assistant, { autoAdd: true, autoEdit: true });
    app.tasks = [presentation()];
    app.answer = stepsAnswer();
    await send(el, 'dividi la presentazione in passi');
    assertEqual(app.commits, 0, 'niente si salva prima del tocco');
    const [li] = asks(el);
    assertEqual(asks(el).length, 1);
    assertEqual(words(li.querySelector('.ask__text')), 'Ecco i passi per «Preparare la presentazione»:');
    assertEqual([listed(li), li.querySelector('.ask__steps').start], [STEPS, 1]);
    assertEqual(labels(li), ['Aggiungi i passi', 'No']);
    press(li, 'Aggiungi i passi');
    assertEqual(app.commits, 1);
    assertEqual(Aura.steps.of(app.tasks[0]).map(step => [step.title, step.done]), STEPS.map(title => [title, false]));
    assertEqual([li.querySelector('.ask__done').textContent, labels(li)], ['Aggiunti.', ['Annulla']]);
    assertEqual(app.closed, [], 'il foglio resta aperto');
    press(li, 'Annulla');
    assertEqual(app.commits, 2);
    assert(!('steps' in app.tasks[0]), 'com\'era, senza il campo dei passi');
    assertEqual(li.querySelector('.ask__done').textContent, 'Annullata.');
  });

  assistantTest('i passi proposti vanno dopo quelli che ci sono, fino a 10; «No» lascia tutto com\'è', async ({ app, el }) => {
    const nine = Array.from({ length: 9 }, (_, i) => ({ id: 'abcdefg' + i, title: 'Passo ' + i, done: false }));
    app.tasks = [{ ...presentation(), steps: nine }];
    app.answer = stepsAnswer();
    await send(el, 'spezza la presentazione in passi');
    const [li] = asks(el);
    assertEqual(words(li.querySelector('.ask__text')), 'Ecco i passi per «Preparare la presentazione», dopo quelli che ha già:');
    assertEqual([listed(li), li.querySelector('.ask__steps').start], [['Scrivere la scaletta'], 10], 'solo quello che ci sta, come decimo');
    press(li, 'No');
    assertEqual([app.commits, li.querySelector('.ask__done').textContent], [0, 'Va bene, lascio com\'è.']);
  });

  assistantTest('«Aggiungi i passi» dopo un cambio: solo quelli nuovi, e «Annulla» solo finché i passi restano quelli', async ({ app, el }) => {
    app.tasks = [presentation()];
    app.answer = stepsAnswer();
    await send(el, 'dividi la presentazione in passi');
    const [li] = asks(el);
    // Intanto, da un altro foglio o dispositivo, uno dei passi proposti c'è già
    app.tasks = [Aura.steps.withSteps(app.tasks[0], [{ id: 'abcdefgh', title: 'Preparare le slide', done: false }])];
    press(li, 'Aggiungi i passi');
    assertEqual(Aura.steps.of(app.tasks[0]).map(step => step.title), ['Preparare le slide', 'Scrivere la scaletta', 'Provarla a voce']);
    assertEqual(li.querySelector('.ask__done').textContent, 'Aggiunti 2 passi su 3.');
    app.tasks = [Aura.steps.check(app.tasks[0], 'abcdefgh', true)];
    press(li, 'Annulla');
    assertEqual([li.querySelector('.ask__done').textContent, app.commits], ['Non si può più annullare: l\'attività è cambiata.', 1]);
    // Passi che ci sono già tutti: lo dice Aura, senza domanda
    await send(el, 'dividi la presentazione in passi');
    assertEqual([asks(el).length, el('assist-say').textContent], [0, '«Preparare la presentazione» ha già questi passi.']);
    // Intanto l'attività ha già tutti i passi proposti: niente da aggiungere, niente salvato
    app.answer = stepsAnswer(['Prenotare la sala', 'Mandare l\'invito']);
    await send(el, 'dividi la presentazione in passi');
    const [same] = asks(el);
    app.tasks = [Aura.steps.withSteps(app.tasks[0], Aura.steps.of(app.tasks[0]).concat([
      { id: 'abcdefg1', title: 'prenotare la sala', done: false }, { id: 'abcdefg2', title: 'Mandare l\'invito', done: true }]))];
    press(same, 'Aggiungi i passi');
    assertEqual([same.querySelector('.ask__done').textContent, app.commits], ['Ha già questi passi.', 1]);
    // Un'attività completata intanto
    app.answer = stepsAnswer(['Stampare le note', 'Provare il proiettore']);
    await send(el, 'dividi la presentazione in passi');
    const [again] = asks(el);
    app.tasks = app.tasks.map(task => ({ ...task, done: true }));
    press(again, 'Aggiungi i passi');
    assertEqual([again.querySelector('.ask__done').textContent, app.commits], ['Questa attività non c\'è più.', 1]);
  });

  assistantTest('nella memoria breve i passi proposti sono «steps t1»: il messaggio dopo sa di quale attività si parla', async ({ app, el }) => {
    app.tasks = [presentation()];
    app.answer = stepsAnswer();
    await send(el, 'dividi la presentazione in passi');
    app.answer = () => ({ say: 'Va bene.', context: null, actions: [], dropped: 0, left: 40 });
    await send(el, 'fanne di meno');
    assertEqual(app.payloads.length, 2);
    assertEqual(app.payloads[1].recent[0].did, ['steps t1']);
    assert(app.payloads[1].recent[0].reply.includes('Scrivere la scaletta; Preparare le slide'), 'con i titoli proposti');
  });

  assistantTest('«Dividi in passi» del foglio dell\'attività: solo titolo, durata ed energia; niente memoria e niente salvato', async ({ ui, app, prefs, el }) => {
    const fields = { title: 'Preparare la presentazione', duration: 90, energy: 'high' };
    app.answer = stepsAnswer();
    assertEqual(await ui.splitSteps(fields), { ok: true, steps: STEPS });
    assertEqual(app.payloads, [{ kind: 'steps', tasks: [{ ref: 't1', title: 'Preparare la presentazione', duration: 90, energy: 'high', date: null, time: null }] }]);
    assertEqual(app.commits, 0);
    assertEqual(Aura.storage.loadAssistant().left.count, 41, 'conta come un messaggio: «Ne restano» segue il server');
    const fail = { ok: false };
    app.answer = () => ({ say: 'Non so.', context: null, actions: [], dropped: 0, left: 40 });
    assertEqual(await ui.splitSteps(fields), fail, 'una risposta senza passi');
    app.answer = null;
    assertEqual(await ui.splitSteps(fields), fail, 'il server non risponde');
    app.answer = () => ({ say: 'Fatto.', context: null, actions: [], dropped: 0, left: 39 });
    await send(el, 'ciao');
    assertEqual(app.payloads[app.payloads.length - 1].recent, [], 'le richieste di «Dividi in passi» non entrano nella memoria breve');
    prefs.assistant.enabled = false;
    const before = app.chats.length;
    assertEqual(await ui.splitSteps(fields), fail);
    assertEqual(app.chats.length, before, 'assistente spento: nessuna richiesta');
  });

  assistantTest('da Siri e da Claude i passi restano fuori: la frase va nel foglio «Nuova attività», come prima', async ({ ui, app, el }) => {
    app.tasks = [presentation()];
    app.answer = stepsAnswer();
    const outcome = await ui.handleSiri([{ id: 's1', text: 'dividi la presentazione in passi', source: 'siri', createdAt: Date.now() }]);
    assertEqual(outcome, { done: [], fallback: ['s1'] });
    assertEqual([app.commits, asks(el).length], [0, 0]);
  });

  /* ---------- Gli avvisi di un'attività che c'è già (P-011, passo 11.3) ---------- */

  const OFF = 'I promemoria sono spenti: li accendi dalla campanella in alto.';
  const dentist = () => Aura.tasks.createTask({ title: 'Dentista', duration: 30, energy: 'low', date: utils.addDays(today(), 1), time: '15:00', repeat: null }, Date.now());
  const lead = app => Aura.tasks.leadOf(app.tasks[0]);
  const siri = (id, text) => ({ id, text, source: 'siri', createdAt: Date.now() });

  assistantTest('«avvisami un\'ora prima del dentista»: la risposta c\'è subito, senza il server; «Annulla» rimette com\'era', async ({ app, prefs, el }) => {
    prefs.assistant.autoEdit = true;
    app.tasks = [dentist()];
    await send(el, 'avvisami un\'ora prima del dentista');
    assertEqual([app.chats, lead(app), el('assist-input').value, el('assist-say').textContent], [[], 60, '', '']);
    const [li] = asks(el);
    assertEqual([words(li.querySelector('.ask__text')), labels(li)], ['Cambiata: Dentista · avviso un\'ora prima', ['Annulla']]);
    await send(el, 'anzi, avvisami mezz\'ora prima');
    assertEqual([app.chats, lead(app)], [[], 30], 'senza nome: quella di prima');
    assertEqual(words(asks(el)[0].querySelector('.ask__text')), 'Cambiata: Dentista · avviso 30 minuti prima');
    press(asks(el)[0], 'Annulla');
    assertEqual(lead(app), 60);
    await send(el, 'avvisami un\'ora prima della palestra');
    assertEqual(app.chats, ['chat'], 'un\'attività che non c\'è: decide il modello');
  });

  assistantTest('senza il permesso di cambiare, l\'avviso aspetta un tocco; con i promemoria spenti Aura lo dice', async ({ app, el }) => {
    app.reminders.enabled = false;
    app.tasks = [dentist()];
    await send(el, 'avvisami la sera prima del dentista');
    const [li] = asks(el);
    assertEqual([app.commits, words(li.querySelector('.ask__text')), labels(li)], [0, 'Cambio «Dentista»: avviso 19 ore prima?', ['Cambia', 'No']]);
    assertEqual(el('assist-say').textContent, OFF);
    press(li, 'Cambia');
    assertEqual([app.commits, lead(app)], [1, 1140]);
    // Un'attività nuova con l'avviso: lo aggiungono le regole a quello che il modello ha capito
    app.answer = () => ({ say: 'Fatto.', context: null, actions: [{ type: 'add', title: 'Volo', duration: 60, energy: 'low', date: utils.addDays(today(), 2), time: '10:00' }], dropped: 0, left: 40 });
    await send(el, 'volo dopodomani alle 10, avvisami un giorno prima');
    assertEqual(el('assist-say').textContent, OFF);
    press(asks(el)[0], 'Aggiungi');
    assertEqual([app.tasks[1].title, app.tasks[1].lead], ['Volo', 1440]);
    app.reminders.enabled = true;
    await send(el, 'volo dopodomani alle 10, avvisami un giorno prima');
    assertEqual(el('assist-say').textContent, '', 'accesi: bastano le righe');
  });

  assistantTest('«togli l\'avviso al dentista»: subito, senza il server, e con i promemoria spenti non c\'è altro da dire (P-015, passo 15.4)', async ({ ui, app, prefs, el }) => {
    prefs.assistant.autoEdit = true;
    app.reminders.enabled = false;
    app.tasks = [{ ...dentist(), lead: 60 }];
    await send(el, 'togli l\'avviso al dentista');
    assertEqual([app.chats, lead(app), el('assist-say').textContent], [[], Aura.tasks.NO_ALERT, '']);
    const [li] = asks(el);
    assertEqual([words(li.querySelector('.ask__text')), labels(li)], ['Cambiata: Dentista · senza avviso', ['Annulla']]);
    press(li, 'Annulla');
    assertEqual(lead(app), 60);
    // Da Siri, e senza il permesso di cambiare da sola
    await ui.handleSiri([siri('s1', 'non avvisarmi per il dentista')]);
    assertEqual([app.toasts[0].text, lead(app)], ['Da Siri: cambiata «Dentista» · senza avviso', Aura.tasks.NO_ALERT]);
    app.toasts[0].onAction();
    prefs.assistant.autoEdit = false;
    await send(el, 'togli l\'avviso al dentista');
    assertEqual([words(asks(el)[0].querySelector('.ask__text')), labels(asks(el)[0]), lead(app)], ['Cambio «Dentista»: senza avviso?', ['Cambia', 'No'], 60]);
    // Un'attività nuova: l'avviso lo toglie quello che si è scritto, e il titolo resta pulito
    app.answer = () => ({ say: 'Fatto.', context: null, actions: [{ type: 'add', title: 'Yoga', duration: 60, energy: 'low', date: utils.addDays(today(), 2), time: '18:00' }], dropped: 0, left: 40 });
    await send(el, 'yoga dopodomani alle 18 senza avviso');
    assertEqual(el('assist-say').textContent, '');
    press(asks(el).find(item => labels(item).includes('Aggiungi')), 'Aggiungi');
    const yoga = app.tasks.find(task => task.title === 'Yoga');
    assertEqual([yoga.time, yoga.lead], ['18:00', Aura.tasks.NO_ALERT]);
  });

  assistantTest('da Siri: l\'avviso di un\'attività che c\'è già non passa dal foglio né dal server', async ({ ui, app, prefs }) => {
    prefs.assistant.autoEdit = true;
    app.tasks = [dentist()];
    const item = siri('s1', 'avvisami due volte per il dentista');
    assertEqual([ui.knowsAlert(item), ui.knowsAlert(siri('s2', 'avvisami due volte per il volo')), ui.knowsAlert(siri('s3', 'dentista domani alle 15'))], [true, false, false]);
    assertEqual(await ui.handleSiri([item]), { done: ['s1'], fallback: [] });
    assertEqual([app.chats, app.tasks[0].alerts, lead(app)], [[], 2, null]);
    assertEqual([app.toasts[0].text, app.toasts[0].action], ['Da Siri: cambiata «Dentista» · 2 avvisi', 'Annulla']);
    app.reminders.enabled = false;
    await ui.handleSiri([siri('s4', 'avvisami un\'ora prima del dentista')]);
    assertEqual(app.toasts[1].text, 'Da Siri: cambiata «Dentista» · avvisi un\'ora prima e all\'ora. ' + OFF);
    app.toasts[1].onAction();
    assertEqual([app.tasks[0].alerts, lead(app)], [2, null], '«Annulla» rimette com\'era');
  });

  /* ---------- Una lista alla volta (P-013, passo 13.2) ---------- */

  const LAVORO = { id: 'lavoro', name: 'Lavoro', color: 'blue', createdAt: 1 };
  const milk = () => ({ say: 'Fatto.', context: null, actions: [{ type: 'add', title: 'Latte', duration: 15, energy: 'low', date: null, time: null }], dropped: 0, left: 40 });

  assistantTest('con una lista scelta, un\'aggiunta che lì non si vede lo dice', async ({ ui, app, prefs, el }) => {
    prefs.assistant.autoAdd = true;
    app.answer = milk;
    const again = () => {
      app.tasks = []; // due volte «Latte», Aura chiederebbe se aggiungerla lo stesso
      return send(el, 'comprare il latte');
    };
    await again();
    const plain = words(asks(el)[0].querySelector('.ask__text'));
    assert(!plain.includes('fuori'), plain);
    app.list = LAVORO;
    await again();
    assertEqual(words(asks(el)[0].querySelector('.ask__text')), plain + ', fuori da «Lavoro»');
    // Con il tocco, e da Siri
    prefs.assistant.autoAdd = false;
    await again();
    press(asks(el)[0], 'Aggiungi');
    assertEqual(asks(el)[0].querySelector('.ask__done').textContent, 'Aggiunta, fuori da «Lavoro».');
    prefs.assistant.autoAdd = true;
    app.tasks = [];
    await ui.handleSiri([siri('s1', 'comprare il latte')]);
    assert(app.toasts[0].text.endsWith(', fuori da «Lavoro»'), app.toasts[0].text);
    // Una modifica non è un'aggiunta
    prefs.assistant.autoEdit = true;
    app.tasks = [dentist()];
    await send(el, 'avvisami un\'ora prima del dentista');
    assertEqual(words(asks(el)[0].querySelector('.ask__text')), 'Cambiata: Dentista · avviso un\'ora prima');
  });

  assistantTest('i nomi delle liste non vanno al server', async ({ app, el }) => {
    app.list = LAVORO;
    app.tasks = [{ ...presentation(), list: 'lavoro' }];
    app.answer = milk;
    await send(el, 'comprare il latte');
    assert(!/lavoro/i.test(JSON.stringify(app.payloads)), JSON.stringify(app.payloads));
  });

  /* ---------- Le liste nelle frasi (P-013, passo 13.3) ---------- */

  const CASA = { id: 'casa', name: 'Casa', color: 'orange', createdAt: 2 };
  const first = el => words(asks(el)[0].querySelector('.ask__text'));
  const texts = el => asks(el).map(li => words(li.querySelector('.ask__text')));
  const todo = (title, list, date = null) => ({ ...Aura.tasks.createTask({ title, duration: 30, energy: 'low', date, time: null, repeat: null }, Date.now()), ...(list ? { list } : {}) });

  assistantTest('«comprare il latte nella lista Lavoro»: la lista la mette l\'app, e al server il nome non arriva mai', async ({ app, prefs, el }) => {
    Object.assign(prefs.assistant, { autoAdd: true, autoEdit: true });
    app.lists = [LAVORO, CASA];
    app.answer = milk;
    await send(el, 'comprare il latte nella lista Lavoro');
    assertEqual([app.payloads[0].message, app.tasks[0].title, app.tasks[0].list], ['comprare il latte', 'Latte', 'lavoro']);
    assertEqual([first(el), app.spoken[0]], ['Aggiunta: Latte · Senza data, in «Lavoro»', 'Ho aggiunto «Latte» in «Lavoro».']);
    // Una correzione che dice solo la lista, e poi un altro messaggio: nella memoria breve il nome non c'è
    await send(el, 'anzi, spostalo nella lista casa');
    assertEqual([app.chats.length, app.tasks[0].list, first(el)], [1, 'casa', 'Corretta: Latte · in «Casa»']);
    await send(el, 'che cosa ho nella lista casa?');
    app.answer = () => ({ say: 'Va bene.', context: null, actions: [], dropped: 0, left: 40 });
    await send(el, 'grazie');
    const sent = JSON.stringify(app.payloads);
    assert(!/lavoro|casa/i.test(sent), sent);
    assertEqual(app.payloads[1].recent.map(item => [item.said, item.reply, item.did]), [
      ['comprare il latte', 'Ho aggiunto «Latte».', ['add t1']], ['anzi, spostalo', 'Ho cambiato «Latte».', ['update t1']],
      ['che cosa ho?', 'Hai 1 attività da fare: Latte.', ['suggest t1']]
    ]);
    // Nell'elenco «Cosa ha fatto l'assistente», che resta qui, la frase è quella detta
    assertEqual(Aura.storage.loadAssistant().log.map(entry => entry.said), ['anzi, spostalo nella lista casa', 'comprare il latte nella lista Lavoro']);
  });

  assistantTest('«che cosa ho nella lista Lavoro?»: le prime cinque, quante altre e «Mostra in Focus», senza il server', async ({ app, el }) => {
    app.lists = [LAVORO, CASA];
    app.tasks = Array.from({ length: 7 }, (_, n) => ({ ...todo('Cosa ' + n, 'lavoro'), createdAt: n })).concat(todo('Lampadina'));
    await send(el, 'che cosa ho nella lista Lavoro?');
    assertEqual([app.chats, app.commits, texts(el), el('assist-say').textContent, el('assist-input').value], [[], 0, ['In «Lavoro» hai 7 attività da fare:'], '', '']);
    const [li] = asks(el);
    assertEqual([listed(li), labels(li)], [[0, 1, 2, 3, 4].map(n => 'Cosa ' + n + ' · Senza data').concat('e altre 2'), ['Mostra in Focus']]);
    assert(app.spoken[0].startsWith('In «Lavoro» hai 7 attività da fare: Cosa 0; Cosa 1;'), app.spoken[0]);
    // Su due righe nessuna comincia con il puntino: lo spazio prima non va a capo
    assertEqual(li.querySelector('.ask__steps li').textContent, 'Cosa 0\u00a0· Senza data');
    press(li, 'Mostra in Focus');
    assertEqual(app.shown, ['lavoro']);
    await send(el, 'mostrami la lista casa');
    assertEqual([texts(el), el('assist-say').textContent, app.spoken[1]], [[], 'In «Casa» non hai niente da fare.', 'In «Casa» non hai niente da fare.']);
  });

  assistantTest('«sposta il dentista nella lista Casa»: con il permesso lo fa, senza chiede, e «Annulla» la rimette com\'era', async ({ app, prefs, el }) => {
    app.lists = [LAVORO, CASA];
    app.tasks = [dentist()];
    await send(el, 'sposta il dentista nella lista casa');
    assertEqual([app.chats, app.commits, first(el), labels(asks(el)[0])], [[], 0, 'Sposto «Dentista» in «Casa»?', ['Sposta', 'No']]);
    press(asks(el)[0], 'Sposta');
    assertEqual([app.tasks[0].list, asks(el)[0].querySelector('.ask__done').textContent, labels(asks(el)[0])], ['casa', 'Fatto.', ['Annulla']]);
    press(asks(el)[0], 'Annulla');
    assert(!('list' in app.tasks[0]), 'com\'era, senza il campo');
    prefs.assistant.autoEdit = true;
    await send(el, 'sposta il dentista nella lista casa');
    assertEqual([app.tasks[0].list, first(el), labels(asks(el)[0])], ['casa', 'Spostata: Dentista · in «Casa»', ['Annulla']]);
    await send(el, 'sposta il dentista nella lista casa');
    assertEqual([asks(el).length, el('assist-say').textContent], [0, '«Dentista» è già in «Casa».']);
    await send(el, 'sposta la palestra nella lista casa');
    assertEqual([el('assist-say').textContent, app.chats], ['Non trovo «la palestra» tra le attività da fare.', []]);
  });

  assistantTest('in una lista da spuntare l\'attività diventa una cosa: «Annulla» la ritrova (P-016, passo 16.1)', async ({ app, prefs, el }) => {
    prefs.assistant.autoEdit = true;
    app.lists = [LAVORO, { ...CASA, tick: true }];
    app.tasks = [{ ...dentist(), date: null, time: null }];
    const [before] = app.tasks;
    await send(el, 'sposta il dentista nella lista casa');
    assertEqual([app.tasks, app.items.map(item => [item.id, item.list])], [[], [[before.id, 'casa']]]);
    press(asks(el)[0], 'Annulla');
    assertEqual([app.tasks.map(Aura.sync.canonical), app.items], [[Aura.sync.canonical(before)], []]); // l'ordine dei campi non conta
  });

  assistantTest('aggiunta da Aura a una lista da spuntare è una cosa, e «Annulla» la toglie', async ({ ui, app, prefs, el }) => {
    const now = () => [app.tasks, app.items.map(item => item.title)];
    app.answer = milk;
    app.lists = [{ ...CASA, tick: true }];
    prefs.assistant.autoAdd = true;
    await send(el, 'aggiungi il latte nella lista casa');
    assertEqual([now(), labels(asks(el)[0])], [[[], ['Latte']], ['Annulla']]);
    press(asks(el)[0], 'Annulla');
    assertEqual(now(), [[], []]);
    // Con il tocco, e da Siri
    prefs.assistant.autoAdd = false;
    await send(el, 'aggiungi il latte nella lista casa');
    press(asks(el)[0], 'Aggiungi');
    assertEqual(now(), [[], ['Latte']]);
    press(asks(el)[0], 'Annulla');
    assertEqual(now(), [[], []]);
    prefs.assistant.autoAdd = true;
    await ui.handleSiri([siri('s9', 'comprare il latte nella lista casa')]);
    assertEqual(now(), [[], ['Latte']]);
    app.toasts[0].onAction();
    assertEqual(now(), [[], []]);
  });

  assistantTest('con la tastiera: il fuoco passa dal pulsante ad «Annulla», e poi alla frase', async ({ app, el }) => {
    app.lists = [CASA];
    app.tasks = [dentist()];
    await send(el, 'sposta il dentista nella lista casa');
    const [li] = asks(el);
    li.querySelector('button').focus();
    press(li, 'Sposta');
    assertEqual(document.activeElement.textContent, 'Annulla');
    press(li, 'Annulla');
    assertEqual(document.activeElement.textContent, 'Annullata.');
    // Con il dito il fuoco non era sul pulsante, e resta dov'è: il campo per scrivere
    await send(el, 'sposta il dentista nella lista casa');
    el('assist-input').focus();
    press(asks(el)[0], 'No');
    assertEqual(document.activeElement.id, 'assist-input');
  });

  assistantTest('se le attività possono essere più di una, una domanda per ognuna', async ({ app, prefs, el }) => {
    Object.assign(prefs.assistant, { autoAdd: true, autoEdit: true });
    app.lists = [LAVORO, CASA];
    app.tasks = [todo('Riunione con Sara', null, today()), todo('Riunione con Luca')];
    await send(el, 'sposta la riunione nella lista lavoro');
    assertEqual([app.commits, texts(el)], [0, ['Sposto «Riunione con Sara» (oggi) in «Lavoro»?', 'Sposto «Riunione con Luca» (senza data) in «Lavoro»?']]);
    press(asks(el)[1], 'Sposta');
    press(asks(el)[0], 'No');
    assertEqual(app.tasks.map(task => task.list), [undefined, 'lavoro']);
  });

  assistantTest('una frase su quello che c\'è in una lista manda solo le sue attività, e non ci mette la lista', async ({ app, el }) => {
    app.lists = [LAVORO, CASA];
    app.tasks = [todo('Latte', 'casa'), todo('Report', 'lavoro')];
    app.answer = () => ({ say: '', context: null, actions: [{ type: 'complete', task: 't1' }], dropped: 0, left: 40 });
    await send(el, 'togli il latte dalla lista casa');
    assertEqual([app.payloads[0].message, app.payloads[0].tasks.map(task => task.title), texts(el)], ['togli il latte', ['Latte'], ['Segno «Latte» come fatta?']]);
    app.tasks = [todo('Report', 'lavoro')];
    await send(el, 'togli il pane dalla lista casa');
    assertEqual([app.chats.length, el('assist-say').textContent], [1, 'In «Casa» non hai niente da fare.'], 'vuota: non serve chiedere');
  });

  assistantTest('senza il server la frase intera, con la sua lista, va nel foglio «Nuova attività»', async ({ app, el }) => {
    app.lists = [LAVORO];
    await send(el, 'chiamare Rossi nella lista lavoro');
    assertEqual(app.opened, ['chiamare Rossi nella lista lavoro']);
  });

  assistantTest('da Siri: la lista detta, una domanda su una lista e quello che non si capisce', async ({ ui, app, prefs, el }) => {
    Object.assign(prefs.assistant, { autoAdd: true, autoEdit: true });
    app.lists = [LAVORO, CASA];
    app.answer = milk;
    assertEqual(await ui.handleSiri([siri('s1', 'latte nella lista casa')]), { done: ['s1'], fallback: [] });
    assertEqual([app.payloads[0].message, app.tasks[0].list, app.toasts[0].text], ['latte', 'casa', 'Da Siri: aggiunta «Latte» · Senza data, in «Casa»']);
    app.toasts[0].onAction();
    assertEqual(app.tasks, [], '«Annulla»');
    // Spostata dalle regole, e una domanda nello stesso giro: la risposta si legge nel foglio «Aura», con quello che è stato fatto
    app.tasks = [dentist(), todo('Report', 'lavoro')];
    const both = await ui.handleSiri([siri('s2', 'sposta il dentista nella lista casa'), siri('s3', 'cosa c\'è nella lista lavoro?'), siri('s4', 'cosa devo fare oggi nella lista casa?')]);
    assertEqual([both, app.chats.length, app.tasks[0].list], [{ done: ['s2', 's3', 's4'], fallback: [] }, 1, 'casa']);
    assertEqual([texts(el), el('assist-say').textContent], [['Da Siri: spostata «Dentista» · in «Casa»', 'In «Lavoro» hai 1 attività da fare:'], 'In «Casa» non hai niente per oggi.']);
    assertEqual(app.toasts.length, 1, 'nessun avviso sotto il foglio');
    // «Lista della spesa» detta a Siri è una cosa da fare; e così quello che le regole non trovano: nel foglio di sempre
    const rest = await ui.handleSiri([siri('s5', 'lista lavoro'), siri('s6', 'sposta la palestra nella lista casa')]);
    assertEqual([rest, app.chats.length], [{ done: [], fallback: ['s5', 's6'] }, 1]);
  });

  assistantTest('con una lista scelta, un\'aggiunta che dice la sua lista non dice anche che è fuori', async ({ app, prefs, el }) => {
    app.lists = [LAVORO, CASA];
    app.list = LAVORO;
    app.answer = milk;
    prefs.assistant.autoAdd = true;
    await send(el, 'latte nella lista casa');
    assertEqual(first(el), 'Aggiunta: Latte · Senza data, in «Casa»');
    app.tasks = [];
    prefs.assistant.autoAdd = false;
    await send(el, 'latte nella lista casa');
    press(asks(el)[0], 'Aggiungi');
    assertEqual([first(el), asks(el)[0].querySelector('.ask__done').textContent], ['Aggiungo «Latte» · Senza data, in «Casa»?', 'Aggiunta.']);
  });

  /* ---------- Le cose da spuntare dette a parole (P-016, passo 16.3) ---------- */

  const SPESA = { id: 'spesa', name: 'Spesa', color: 'green', createdAt: 3, tick: true };
  const thing = (id, title, got = null, list = 'spesa') => ({ id, list, title, got, createdAt: 1 });
  const now = app => window.Aura.checklist.visible(app.items).map(item => (item.got === null ? '' : '✓ ') + item.title);
  const done = el => asks(el)[0].querySelector('.ask__done').textContent;

  assistantTest('«latte, pane e uova nella spesa»: tre cose, subito, senza il server, e «Annulla» le toglie', async ({ app, prefs, el }) => {
    prefs.assistant.autoAdd = true;
    app.lists = [CASA, SPESA];
    await send(el, 'latte, pane e uova nella spesa');
    assertEqual([now(app), app.chats, app.commits, el('assist-input').value], [['Latte', 'Pane', 'Uova'], [], 1, '']);
    assertEqual([texts(el), labels(asks(el)[0]), app.spoken], [['In «Spesa» ho messo Latte, Pane e Uova'], ['Annulla'], ['In «Spesa» ho messo Latte, Pane e Uova.']]);
    press(asks(el)[0], 'Annulla');
    assertEqual([now(app), done(el)], [[], 'Annullata.']);
    // Quello che c'è già si dice, e non è una riga da annullare
    app.items = [thing('l', 'Latte')];
    await send(el, 'comprare il latte');
    assertEqual([now(app), texts(el), el('assist-say').textContent], [['Latte'], [], 'C\'era già Latte in «Spesa».']);
    // Le attività restano attività: queste vanno al server
    app.answer = milk;
    await send(el, 'comprare il latte domani');
    assertEqual(app.payloads.map(({ message }) => message), ['comprare il latte domani']);
  });

  assistantTest('se Aura non può aggiungere da sola, un tocco; la «Spesa» che non c\'è nasce', async ({ app, el }) => {
    app.lists = [CASA];
    await send(el, 'latte e pane nella spesa');
    assertEqual([app.commits, texts(el), labels(asks(el)[0])], [0, ['Creo la lista «Spesa» e ci metto Latte e Pane?'], ['Aggiungi', 'No']]);
    press(asks(el)[0], 'Aggiungi');
    assertEqual([now(app), app.lists.map(list => list.name), done(el)], [['Latte', 'Pane'], ['Casa', 'Spesa'], 'Ho creato la lista «Spesa» e ci ho messo Latte e Pane.']);
    press(asks(el)[0], 'Annulla');
    assertEqual([now(app), app.lists.map(list => list.name)], [[], ['Casa']]);
    await send(el, 'latte e pane nella spesa');
    press(asks(el)[0], 'No');
    assertEqual([app.lists.length, done(el)], [1, 'Va bene, lascio com\'è.']);
    assertEqual(app.chats, []);
  });

  assistantTest('«ho preso il latte», «e anche le uova», «togli il pane», e quale delle due', async ({ app, el }) => {
    app.lists = [SPESA];
    app.items = [thing('l', 'Latte'), thing('p', 'Pane'), thing('u', 'Uova'), thing('b', 'Yogurt bianco'), thing('f', 'Yogurt alla fragola')];
    await send(el, 'ho preso il latte');
    assertEqual([texts(el), now(app).slice(0, 3)], [['In «Spesa» ho spuntato Latte'], ['✓ Latte', 'Pane', 'Uova']], 'anche con i permessi spenti');
    await send(el, 'e anche le uova');
    assertEqual(now(app).slice(0, 3), ['✓ Latte', 'Pane', '✓ Uova']);
    press(asks(el)[0], 'Annulla');
    assertEqual(now(app).slice(0, 3), ['✓ Latte', 'Pane', 'Uova'], 'solo l\'ultimo ordine');
    await send(el, 'togli il pane');
    assertEqual([texts(el), now(app).includes('Pane')], [['Da «Spesa» ho tolto Pane'], false]);
    await send(el, 'ho preso lo yogurt');
    assertEqual([texts(el), labels(asks(el)[0]), app.spoken[3]], [['Quale «Yogurt»?'], ['Yogurt bianco', 'Yogurt alla fragola', 'Nessuno'], 'Quale «Yogurt»?']);
    press(asks(el)[0], 'Yogurt alla fragola');
    assertEqual([done(el), now(app).slice(-2)], ['In «Spesa» ho spuntato Yogurt alla fragola.', ['Yogurt bianco', '✓ Yogurt alla fragola']]);
    // Dopo aver parlato d'altro «e anche» non continua più quell'ordine: decide il server
    app.answer = () => ({ say: 'Va bene.', context: null, actions: [], dropped: 0, left: 40 });
    await send(el, 'buongiorno');
    await send(el, 'e anche la lampada');
    assertEqual(app.payloads.map(({ message }) => message), ['buongiorno', 'e anche la lampada']);
  });

  assistantTest('«svuota la spesa»: prima chiede, e poi si può tornare indietro', async ({ app, prefs, el }) => {
    Object.assign(prefs.assistant, { autoAdd: true, autoEdit: true });
    app.lists = [SPESA];
    app.items = [thing('l', 'Latte'), thing('p', 'Pane', 5)];
    await send(el, 'svuota la spesa');
    assertEqual([app.commits, texts(el), labels(asks(el)[0]), app.spoken[0]], [0, ['Svuoto «Spesa»? Ci sono 2 cose.'], ['Svuota', 'No'], 'Svuoto «Spesa»? Ci sono 2 cose.']);
    press(asks(el)[0], 'Svuota');
    assertEqual([now(app), done(el)], [[], 'Da «Spesa» ho tolto Latte e Pane.']);
    press(asks(el)[0], 'Annulla');
    assertEqual(now(app).sort(), ['Latte', '✓ Pane'], 'l\'ordine in pagina lo danno le date');
  });

  assistantTest('«aggiungi le solite cose»: quelle che mancano; se non manca niente Aura lo dice, senza chiedere', async ({ app, prefs, el }) => {
    const ago = (...days) => days.map(day => Date.now() - day * 24 * 60 * 60 * 1000);
    prefs.assistant.autoAdd = true;
    app.lists = [SPESA];
    app.items = [{ ...thing('l', 'Latte', ago(7)[0]), past: ago(21, 14, 7), away: true }, thing('u', 'Uova')];
    await send(el, 'aggiungi le solite cose');
    assertEqual([now(app).sort(), texts(el), labels(asks(el)[0])], [['Latte', 'Uova'], ['In «Spesa» ho messo Latte'], ['Annulla']]);
    press(asks(el)[0], 'Annulla');
    assertEqual([now(app), done(el)], [['Uova'], 'Annullata.']);
    prefs.assistant.autoAdd = false;
    await send(el, 'aggiungi le solite cose e il burro');
    assertEqual([now(app), texts(el)], [['Uova'], ['Metto Latte e Burro in «Spesa»?']], 'se non può aggiungere da sola, un tocco');
    press(asks(el)[0], 'Aggiungi');
    assertEqual(now(app).sort(), ['Burro', 'Latte', 'Uova']);
    await send(el, 'aggiungi le solite cose');
    assertEqual([asks(el).length, el('assist-say').textContent, app.chats], [0, 'Delle solite cose di «Spesa» adesso non manca niente.', []]);
  });

  assistantTest('le domande sulla spesa: che cosa manca, e se c\'è una cosa', async ({ app, el }) => {
    app.lists = [SPESA];
    app.items = [thing('l', 'Latte'), thing('p', 'Pane', 5)];
    await send(el, 'c\'è il latte?');
    assertEqual([texts(el), labels(asks(el)[0]), app.spoken[0]], [['In «Spesa» c\'è Latte, da prendere'], [], 'In «Spesa» c\'è Latte, da prendere.']);
    await send(el, 'e il pane?');
    assertEqual([asks(el).length, el('assist-say').textContent], [0, 'Pane ha già la spunta.']);
    await send(el, 'cosa devo comprare?');
    assertEqual([listed(asks(el)[0]), app.commits, app.chats], [['Latte'], 0, []]);
    await send(el, 'aggiungi anche il burro');
    assertEqual(texts(el), ['Metto Burro in «Spesa»?'], 'continua dalla lista chiesta');
  });

  assistantTest('i nomi delle cose da spuntare non vanno al server, nemmeno con la frase dopo', async ({ app, prefs, el }) => {
    prefs.assistant.autoAdd = true;
    app.lists = [SPESA];
    await send(el, 'latte e pane nella spesa');
    await send(el, 'ho preso il latte');
    app.answer = () => ({ say: 'Va bene.', context: null, actions: [], dropped: 0, left: 40 });
    await send(el, 'grazie mille');
    const sent = JSON.stringify(app.payloads);
    assert(app.payloads.length === 1 && !/latte|pane|spesa/i.test(sent), sent);
    assertEqual(app.payloads[0].recent.map(({ said, reply }) => [said, reply]), [
      ['Cose da spuntare', 'Ho messo 2 cose in una lista da spuntare.'], ['Cose da spuntare', 'Ho spuntato 1 cosa.']
    ]);
  });

  assistantTest('da Siri: quello che è già fatto nelle liste da spuntare si dice con il resto, e si annulla insieme', async ({ ui, app, prefs, el }) => {
    Object.assign(prefs.assistant, { autoAdd: true, autoEdit: true });
    app.lists = [SPESA, LAVORO];
    const did = { kind: 'add', list: 'spesa', born: false, names: ['Latte'], same: [], left: 0, already: [], missing: [], which: [], every: false };
    const back = [];
    const things = () => ({ did: [did], from: ['siri'], undo: [() => back.push('cose')] });
    app.answer = milk;
    assertEqual(await ui.handleSiri([siri('s1', 'chiamare il lattaio')], things()), { done: ['s1'], fallback: [], told: true });
    assertEqual([app.toasts.length, app.toasts[0].text, app.toasts[0].duration], [1, 'Da Siri: aggiunta «Latte» · Senza data. In «Spesa» ho messo Latte', 7000]);
    app.toasts[0].onAction();
    assertEqual([app.tasks, back], [[], ['cose']]);
    // Con una risposta da leggere, una riga nel foglio «Aura»
    app.tasks = [todo('Report', 'lavoro')];
    assertEqual((await ui.handleSiri([siri('s2', 'cosa c\'è nella lista lavoro?')], things())).told, true);
    assertEqual([texts(el)[0], labels(asks(el)[0])], ['Da Siri: in «Spesa» ho messo Latte', ['Annulla']]);
    press(asks(el)[0], 'Annulla');
    assertEqual(back.length, 2);
    // Se la frase non si capisce, non lo dice qui: lo dirà l'avviso di app.js
    app.answer = null;
    assertEqual((await ui.handleSiri([siri('s3', 'chiamare Rossi')], things())).told, false);
  });

  /* ---------- Le domande sull'app (P-017, passo 17.2) ---------- */

  const HOW = 'come faccio a rimandare un\'attività?';
  const memory = () => (Aura.storage.loadAssistant().memory || []);

  assistantTest('«come faccio a rimandare un\'attività?»: risponde la guida, subito e senza il server', async ({ app, el }) => {
    await send(el, HOW);
    const entry = Aura.guide.TOPICS[1].entries.find(each => each.id === 'rimandare');
    assertEqual([app.chats, el('assist-input').value, el('assist-say').textContent], [[], '', entry.text]);
    assertEqual([texts(el), labels(asks(el)[0])], [['Rimandarla a domani'], ['Mostrami', 'Nella guida', 'Non è questo']]);
    assertEqual(memory(), [], 'nella memoria breve, che va al server con il messaggio dopo, la domanda non c\'è');
    press(asks(el)[0], 'Nella guida');
    press(asks(el)[0], 'Mostrami');
    assertEqual(app.guide, [{ query: HOW }, 'mostra rimandare da suggest-sheet']);
    assertEqual(app.closed, [], 'il foglio lo chiude la guida, se c\'è qualcosa da mostrare');
  });

  assistantTest('se la cosa adesso non c\'è, la risposta dice quando compare; se sparisce intanto, lo dice il tocco', async ({ app, el }) => {
    app.places = [];
    await send(el, HOW);
    assert(/Serve almeno un'attività in Focus\.$/.test(el('assist-say').textContent), el('assist-say').textContent);
    assertEqual(labels(asks(el)[0]), ['Nella guida', 'Non è questo']);
    app.places = ['rimandare'];
    await send(el, HOW);
    app.places = [];
    press(asks(el)[0], 'Mostrami');
    assertEqual([app.guide, asks(el)[0].querySelector('.ask__done').textContent], [[], 'Serve almeno un\'attività in Focus.']);
  });

  assistantTest('un esempio si prova da qui, e «che cosa sai fare?» apre la guida dall\'inizio', async ({ app, el }) => {
    await send(el, 'come aggiungo un\'attività?');
    assertEqual(labels(asks(el)[0]), ['Prova', 'Nella guida', 'Non è questo']);
    press(asks(el)[0], 'Prova');
    assertEqual([app.closed, app.guide], [['suggest-sheet'], ['prova dentista domani alle 15, avvisami un\'ora prima']]);
    await send(el, 'che cosa sai fare?');
    assertEqual([texts(el), labels(asks(el)[0])], [['Che cosa so fare'], ['Apri la guida', 'Non è questo']]);
    press(asks(el)[0], 'Apri la guida');
    assertEqual([app.guide[1], app.chats], [{}, []]);
  });

  assistantTest('«Non è questo»: la frase va dove andava prima, e la guida non risponde un\'altra volta', async ({ app, el }) => {
    app.answer = () => ({ say: 'Prova un poco alla volta.', context: null, actions: [], dropped: 0, left: 40 });
    await send(el, HOW);
    press(asks(el)[0], 'Non è questo');
    await new Promise(resolve => setTimeout(resolve, 0));
    assertEqual([app.chats, app.payloads[0].message], [['chat'], HOW]);
    assertEqual(el('assist-say').textContent, 'Prova un poco alla volta.');
    assertEqual(app.guide, []);
  });

  assistantTest('a voce la risposta si sente con il suo titolo, e il campo non si tocca', async ({ app, el }) => {
    el('assist-input').value = 'bozza';
    app.heard(HOW);
    await new Promise(resolve => setTimeout(resolve, 0));
    assertEqual([app.chats, el('assist-input').value], [[], 'bozza']);
    assert(app.spoken[app.spoken.length - 1].startsWith('Rimandarla a domani. '), app.spoken.join(' | '));
    app.answer = () => ({ say: 'Va bene.', context: null, actions: [], dropped: 0, left: 40 });
    press(asks(el)[0], 'Non è questo');
    await new Promise(resolve => setTimeout(resolve, 0));
    assertEqual([app.chats.length, el('assist-input').value], [1, 'bozza']);
  });

  assistantTest('prima del consenso la guida risponde lo stesso; «Non è questo» lo chiede, e poi manda la frase', async ({ app, prefs, el }) => {
    prefs.assistant.enabled = false;
    el('assist-consent').hidden = false; // compare toccando il campo
    await send(el, HOW);
    assertEqual([app.chats, texts(el), el('assist-consent').hidden], [[], ['Rimandarla a domani'], true], 'la risposta non resta coperta');
    press(asks(el)[0], 'Non è questo');
    assertEqual([el('assist-consent').hidden, app.chats], [false, []], 'senza consenso non parte niente');
    app.answer = () => ({ say: 'Va bene.', context: null, actions: [], dropped: 0, left: 40 });
    el('assist-consent-on').click();
    await new Promise(resolve => setTimeout(resolve, 0));
    assertEqual(app.payloads.map(payload => payload.message), [HOW]);
  });

  assistantTest('prima del consenso una frase qualunque aspetta; se poi si chiede alla guida, non parte più da sola', async ({ app, prefs, el }) => {
    prefs.assistant.enabled = false;
    await send(el, 'dentista domani alle 15');
    assert(!el('assist-consent').hidden);
    await send(el, HOW);
    el('assist-consent-on').click();
    await new Promise(resolve => setTimeout(resolve, 0));
    assertEqual(app.chats, []);
  });

  assistantTest('una domanda non rompe il filo: «e anche le uova» dopo va ancora nella spesa', async ({ app, prefs, el }) => {
    Object.assign(prefs.assistant, { autoAdd: true });
    app.lists = [SPESA];
    await send(el, 'latte nella spesa');
    await send(el, 'come faccio la spesa?');
    assertEqual(texts(el), ['Fare la spesa']);
    await send(el, 'e anche le uova');
    assertEqual([app.items.map(item => item.title), app.chats], [['Latte', 'Uova'], []]);
  });
})();
