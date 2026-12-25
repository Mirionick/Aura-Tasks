/*
 * Test del foglio «Aura» nella pagina (js/ui-assistant.js): le frasi che aprono «Organizza la giornata» (P-008, passo
 * 8.2; specifica in docs/organizza-giornata.md, «Dirlo ad Aura»), i passi proposti, nel foglio «Aura» e per il
 * pulsante «Dividi in passi» (P-009, passo 9.4; docs/passi.md), e gli avvisi di un'attività che c'è già (P-011, passo
 * 11.3; docs/assistente.md). Con un foglio finto che ha gli stessi id di quello vero, fuori dallo schermo, con il
 * server, il microfono e il resto dell'app finti: ogni richiesta al server passa da Aura.remote.api.chat, che qui conta
 * le chiamate. Alla fine di ogni test tutto torna com'era, anche la memoria dell'assistente nel localStorage.
 */
(function () {
  'use strict';

  const { test, assert, assertEqual } = window.AuraTest;
  const { utils } = window.Aura;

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
   * volte il foglio ha rifatto il microfono; `app.heard(text)` è un testo capito dalla voce. `app.tasks` sono i dati
   * (`app.commits` i salvataggi); con `app.answer(payload)` il server risponde, altrimenti non risponde. `app.toasts` sono
   * gli avvisi in basso, `app.reminders` i promemoria, accesi.
   */
  function assistantTest(name, body) {
    test('Foglio «Aura» (pagina): ' + name, async () => {
      const box = fixture();
      const keep = {
        availability: Aura.remote.availability, chat: Aura.remote.api.chat, voice: Aura.voiceUI.init,
        store: localStorage.getItem(Aura.storage.ASSISTANT_KEY)
      };
      localStorage.removeItem(Aura.storage.ASSISTANT_KEY); // niente memoria breve dei test di prima
      const app = { organized: [], closed: [], chats: [], payloads: [], answer: null, heard: null, opened: [], syncs: 0, tasks: [], list: null, commits: 0, toasts: [], reminders: { enabled: true, lead: 10 } };
      Aura.remote.availability = () => 'ok';
      Aura.remote.api.chat = async (code, payload) => {
        app.chats.push('chat');
        app.payloads.push(payload);
        return app.answer ? { ok: true, status: 200, data: app.answer(payload) } : { ok: false, status: 0, data: null };
      };
      Aura.voiceUI.init = voiceCtx => {
        app.heard = voiceCtx.heard;
        return {
          sync() { app.syncs += 1; }, reply() {}, pause() {}, stop() {}, refreshNote() {}, canRecord: () => false, canSpeak: () => false,
          tookAvatarTap: () => false
        };
      };
      const prefs = {
        assistant: { enabled: true, autoAdd: false, autoEdit: false, voice: false },
        suggest: { minutes: 30, energy: 'medium' },
        avatar: { evening: true }
      };
      try {
        const ui = Aura.assistantUI.init({
          focusCtl: {
            setSuggestTitle() {}, currentChoice: () => prefs.suggest, isSuggestOpen: () => false, refreshSuggestion() {},
            showSuggested() {}, setSessionChoice() {}, openSuggest() {}
          },
          getState: () => ({ tasks: app.tasks }),
          shownList: () => app.list, // la lista scelta in Focus e nell'Agenda (P-013): di solito nessuna
          commit: tasks => {
            app.tasks = tasks;
            app.commits += 1;
            return true;
          },
          completeTask() {},
          onDelete() {},
          openAddSheet: text => app.opened.push(text),
          showToast: (text, options) => app.toasts.push({ text, ...options }),
          showTask() {},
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
          openOrganize: date => app.organized.push(date)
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
  const listed = li => Array.from(li.querySelectorAll('.ask__steps li')).map(item => item.textContent);

  assistantTest('«dividi in passi»: i passi aspettano «Aggiungi i passi», anche con tutti i permessi; «Annulla» li toglie', async ({ app, prefs, el }) => {
    Object.assign(prefs.assistant, { autoAdd: true, autoEdit: true });
    app.tasks = [presentation()];
    app.answer = stepsAnswer();
    await send(el, 'dividi la presentazione in passi');
    assertEqual(app.commits, 0, 'niente si salva prima del tocco');
    const [li] = asks(el);
    assertEqual(asks(el).length, 1);
    assertEqual(li.querySelector('.ask__text').textContent, 'Ecco i passi per «Preparare la presentazione»:');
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
    assertEqual(li.querySelector('.ask__text').textContent, 'Ecco i passi per «Preparare la presentazione», dopo quelli che ha già:');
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
    assertEqual([li.querySelector('.ask__text').textContent, labels(li)], ['Cambiata: Dentista · avviso un\'ora prima', ['Annulla']]);
    await send(el, 'anzi, avvisami mezz\'ora prima');
    assertEqual([app.chats, lead(app)], [[], 30], 'senza nome: quella di prima');
    assertEqual(asks(el)[0].querySelector('.ask__text').textContent, 'Cambiata: Dentista · avviso 30 minuti prima');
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
    assertEqual([app.commits, li.querySelector('.ask__text').textContent, labels(li)], [0, 'Cambio «Dentista»: avviso 19 ore prima?', ['Cambia', 'No']]);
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
    const plain = asks(el)[0].querySelector('.ask__text').textContent;
    assert(!plain.includes('fuori'), plain);
    app.list = LAVORO;
    await again();
    assertEqual(asks(el)[0].querySelector('.ask__text').textContent, plain + ', fuori da «Lavoro»');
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
    assertEqual(asks(el)[0].querySelector('.ask__text').textContent, 'Cambiata: Dentista · avviso un\'ora prima');
  });

  assistantTest('i nomi delle liste non vanno al server', async ({ app, el }) => {
    app.list = LAVORO;
    app.tasks = [{ ...presentation(), list: 'lavoro' }];
    app.answer = milk;
    await send(el, 'comprare il latte');
    assert(!/lavoro/i.test(JSON.stringify(app.payloads)), JSON.stringify(app.payloads));
  });
})();
