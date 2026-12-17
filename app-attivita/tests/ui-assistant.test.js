/*
 * Test del foglio «Aura» nella pagina (js/ui-assistant.js): per ora le frasi che aprono «Organizza la giornata» (P-008,
 * passo 8.2; specifica in docs/organizza-giornata.md, «Dirlo ad Aura»). Con un foglio finto che ha gli stessi id di
 * quello vero, fuori dallo schermo, con il server, il microfono e il resto dell'app finti: ogni richiesta al server
 * passa da Aura.remote.api.chat, che qui conta le chiamate. Alla fine di ogni test tutto torna com'era.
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
   * `app.closed` i fogli chiusi, `app.chats` le richieste al server, `app.syncs` quante volte il foglio ha rifatto il
   * microfono; `app.heard(text)` è un testo capito dalla voce.
   */
  function assistantTest(name, body) {
    test('Foglio «Aura» (pagina): ' + name, async () => {
      const box = fixture();
      const keep = { availability: Aura.remote.availability, chat: Aura.remote.api.chat, voice: Aura.voiceUI.init };
      const app = { organized: [], closed: [], chats: [], heard: null, opened: [], syncs: 0 };
      Aura.remote.availability = () => 'ok';
      Aura.remote.api.chat = async () => {
        app.chats.push('chat');
        return { ok: false, status: 0, data: null };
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
          focusCtl: { setSuggestTitle() {}, currentChoice: () => prefs.suggest, isSuggestOpen: () => false },
          getState: () => ({ tasks: [] }),
          commit: () => true,
          completeTask() {},
          onDelete() {},
          openAddSheet: text => app.opened.push(text),
          showToast() {},
          showTask() {},
          openSheet() {},
          closeSheet: sheet => app.closed.push(sheet.id),
          setupSheet() {},
          setAutofocus() {},
          showPart() {},
          closeAllSheets() {},
          getPrefs: () => prefs,
          setPrefs: change => Object.assign(prefs, change),
          getRemote: () => ({ code: 'codice-finto' }),
          ensureDevice: async () => {},
          withDevice: fn => fn('codice-finto'),
          disconnect() {},
          openOrganize: date => app.organized.push(date)
        });
        await body({ ui, app, el: id => document.getElementById(id) });
      } finally {
        Aura.remote.availability = keep.availability;
        Aura.remote.api.chat = keep.chat;
        Aura.voiceUI.init = keep.voice;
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
})();
