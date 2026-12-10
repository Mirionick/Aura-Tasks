/*
 * Test della voce nella pagina (js/ui-voice.js, P-002 passo 3): il gesto del microfono, il volto tenuto premuto, la
 * registrazione, la trascrizione e i loro intrecci (il permesso che arriva tardi, «Annulla», il foglio che si chiude,
 * Aura in secondo piano), con microfono, registratore, server e voce del telefono finti, e con un foglio finto che ha
 * gli stessi id di quello vero. Ogni test restituisce una promessa: la pagina dei test aspetta che finisca. I tempi
 * della voce sono accorciati, e alla fine di ogni test tutto torna com'era.
 * Nei test non c'è niente che aspetti il disco o il sistema: anche la lettura del file e la domanda sul permesso sono
 * finte. Nella CI Chrome fa scorrere un tempo virtuale (vedi .github/scripts/run-frontend-tests.py) che non aspetta
 * il lavoro vero: così i test vanno uguali lì e qui, senza dipendere dalla velocità della macchina.
 */
(function () {
  'use strict';

  const { test, assert, assertEqual } = window.AuraTest;
  const V = Aura.voice;
  const R = Aura.remote;

  // Tempi brevi: tenere premuto da 60 ms, tocco valido da 30 ms, volto tenuto premuto da 40 ms.
  const FAST = { minMs: 30, holdMs: 60, longPressMs: 40, clickMs: 60, stopWaitMs: 300, warnMs: 25000, maxMs: 30000 };
  const HEARD = 'domani devo chiamare il medico';

  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
  async function until(check, what, ms = 2000) {
    const end = performance.now() + ms;
    while (!check()) {
      if (performance.now() > end) throw new Error('non succede: ' + what);
      await wait(5);
    }
  }
  function deferred() {
    let resolve;
    let reject;
    const promise = new Promise((ok, no) => { resolve = ok; reject = no; });
    return { promise, resolve, reject };
  }

  /* ---------- Microfono, registratore e voce del telefono finti ---------- */

  const fake = {};

  function newStream() {
    const track = { readyState: 'live', stop() { this.readyState = 'ended'; } };
    const stream = { track, getTracks: () => [track] };
    fake.streams.push(stream);
    return stream;
  }

  function FakeRecorder(stream, options) {
    this.stream = stream;
    this.options = options || null;
    this.mimeType = options && options.mimeType ? options.mimeType : 'audio/webm';
    this.state = 'inactive';
    this.handlers = {};
    fake.recorders.push(this);
  }
  FakeRecorder.isTypeSupported = type => fake.supported.includes(type);
  FakeRecorder.prototype.addEventListener = function (type, fn) {
    (this.handlers[type] = this.handlers[type] || []).push(fn);
  };
  FakeRecorder.prototype.emit = function (type, event) {
    (this.handlers[type] || []).forEach(fn => fn(event));
  };
  FakeRecorder.prototype.start = function () {
    this.state = 'recording';
  };
  // Come il registratore vero: l'ultimo pezzo del file e poi «stop» arrivano dopo.
  FakeRecorder.prototype.stop = function () {
    if (this.state === 'inactive') throw new Error('già fermo');
    this.state = 'inactive';
    setTimeout(() => {
      this.emit('dataavailable', { data: new Blob([new Uint8Array(fake.bytes)], { type: this.mimeType }) });
      this.emit('stop', {});
    }, 5);
  };

  // Il registratore finto registra silenzio (byte a zero): il lettore finto lo restituisce in base64 senza leggere il
  // file, un attimo dopo, come quello vero. Con fake.readError la lettura non riesce.
  function FakeReader() {
    this.result = null;
    this.error = null;
    this.onload = null;
    this.onerror = null;
  }
  FakeReader.prototype.readAsDataURL = function (blob) {
    setTimeout(() => {
      if (fake.readError) {
        this.error = new DOMException('lettura finta non riuscita', 'NotReadableError');
        if (this.onerror) this.onerror();
        return;
      }
      this.result = 'data:' + blob.type + ';base64,' + btoa('\0'.repeat(blob.size));
      if (this.onload) this.onload();
    }, 1);
  };

  const synth = {
    speaking: false,
    pending: false,
    speak: utterance => fake.spoken.push(utterance.text),
    cancel: () => {},
    getVoices: () => []
  };

  /* ---------- Il foglio finto e il contesto che ui-assistant.js dà a ui-voice.js ---------- */

  function fixture() {
    const old = document.getElementById('voce-finta');
    if (old) old.remove();
    const make = (tag, id, type) => {
      const el = document.createElement(tag);
      el.id = id;
      if (type) el.type = type;
      return el;
    };
    const box = make('div', 'voce-finta');
    box.hidden = true;
    const rec = make('div', 'assist-rec');
    rec.append(make('span', 'assist-rec-time'), make('span', 'assist-rec-hint'));
    const form = make('form', 'assist-form');
    form.append(make('input', 'assist-input', 'text'), rec, make('button', 'assist-rec-cancel', 'button'),
      make('button', 'assist-send', 'button'), make('button', 'assist-mic', 'button'));
    box.append(form, make('p', 'assist-rec-live'), make('button', 'assist-listen', 'button'), make('button', 'aura-avatar', 'button'),
      make('p', 'assistant-mic'), make('p', 'assistant-mic-last'));
    document.body.append(box);
  }

  function makeCtx() {
    const log = { status: [], heard: [], consent: 0, opened: 0 };
    const ctx = {
      log,
      active: true,
      open: true,
      voicePref: true,
      available: () => true,
      isActive: () => ctx.active,
      busy: () => false,
      showConsent: () => { log.consent++; },
      setStatus: text => { log.status.push(text); },
      failure: () => 'Errore di prova',
      face: () => {},
      prefs: () => ({ voice: ctx.voicePref }),
      getRemote: () => ({ code: 'CODICE' }),
      ensureDevice: () => Promise.resolve(),
      withDevice: fn => fn('CODICE'),
      sheetOpen: () => ctx.open,
      heard: (text, options) => {
        const entry = { text, stopped: Boolean(options && options.stopped) };
        if (options && options.keep) entry.keep = true; // solo quando c'è: i confronti degli altri test restano com'erano
        log.heard.push(entry);
      },
      openForVoice: () => { log.opened++; }
    };
    return ctx;
  }

  function pointer(type, target, id, x = 20, y = 20) {
    target.dispatchEvent(new PointerEvent(type, {
      pointerId: id, pointerType: 'touch', isPrimary: true, button: 0, clientX: x, clientY: y, bubbles: true, cancelable: true
    }));
  }
  const recording = () => fake.recorders.length > 0 && fake.recorders[fake.recorders.length - 1].state === 'recording';
  const lastStatus = log => log.status[log.status.length - 1];

  /**
   * Un test della voce nella pagina: mette i finti al posto dei veri, avvia ui-voice.js sul foglio finto, poi rimette
   * tutto com'era (anche se il test fallisce) e lascia il microfono chiuso.
   */
  function voiceTest(name, body) {
    test('voce nella pagina: ' + name, async () => {
      const saved = {
        voice: Object.assign({}, V.VOICE),
        recorder: window.MediaRecorder,
        transcribe: R.api.transcribe,
        speech: Object.getOwnPropertyDescriptor(window, 'speechSynthesis'),
        reader: window.FileReader,
        permissions: Object.getOwnPropertyDescriptor(navigator, 'permissions'),
        devices: Boolean(navigator.mediaDevices)
      };
      Object.assign(V.VOICE, FAST);
      Object.assign(fake, {
        supported: ['audio/webm;codecs=opus', 'audio/webm'], bytes: 2400, recorders: [], streams: [], spoken: [], calls: [],
        gum: null, constraints: null, readError: false, reply: { ok: true, status: 200, data: { text: HEARD, seconds: 2 } }
      });
      if (!saved.devices) Object.defineProperty(navigator, 'mediaDevices', { value: {}, configurable: true });
      navigator.mediaDevices.getUserMedia = constraints => {
        fake.constraints = constraints;
        return fake.gum ? fake.gum() : Promise.resolve(newStream());
      };
      window.MediaRecorder = FakeRecorder;
      window.FileReader = FakeReader;
      Object.defineProperty(navigator, 'permissions', { value: { query: () => Promise.resolve({ state: 'granted' }) }, configurable: true });
      R.api.transcribe = (code, audio, type) => {
        fake.calls.push({ code, chars: audio.length, type });
        return Promise.resolve(fake.reply);
      };
      Object.defineProperty(window, 'speechSynthesis', { value: synth, configurable: true });
      fixture();
      const ctx = makeCtx();
      const ui = Aura.voiceUI.init(ctx);
      const el = id => document.getElementById(id);
      try {
        await wait(V.VOICE.clickMs + 10); // il primo clic non cade a ridosso di un rilascio del test prima
        await body({ ui, ctx, log: ctx.log, el, mic: el('assist-mic') });
      } finally {
        ui.stop();
        // Una registrazione lasciata a metà (da un test fallito) finisce qui, con i finti ancora al loro posto: niente va
        // mai al server vero.
        await until(() => !ui.recording(), 'la fine della registrazione', 3000).catch(() => {});
        await wait(30);
        Object.assign(V.VOICE, saved.voice);
        window.MediaRecorder = saved.recorder;
        window.FileReader = saved.reader;
        if (saved.permissions) Object.defineProperty(navigator, 'permissions', saved.permissions);
        else delete navigator.permissions;
        if (!ui.recording()) R.api.transcribe = saved.transcribe; // altrimenti resta il finto
        if (saved.speech) Object.defineProperty(window, 'speechSynthesis', saved.speech);
        else delete window.speechSynthesis;
        delete navigator.mediaDevices.getUserMedia;
        if (!saved.devices) delete navigator.mediaDevices;
        el('voce-finta').remove();
      }
    });
  }

  /* ---------- I test ---------- */

  voiceTest('un tocco per cominciare e uno per inviare: una sola registrazione, nel formato del server; il microfono si chiude', async ({ log, el, mic }) => {
    assert(!mic.hidden && el('assist-send').hidden, 'a campo vuoto il microfono sta al posto di «Invia»');
    el('assist-input').value = 'compra il latte';
    el('assist-input').dispatchEvent(new Event('input'));
    assert(mic.hidden && !el('assist-send').hidden, 'con del testo torna «Invia»');
    el('assist-input').value = '';
    el('assist-input').dispatchEvent(new Event('input'));
    mic.click();
    await until(recording, 'la registrazione');
    assert(!el('assist-rec').hidden && el('assist-input').hidden && !el('assist-rec-cancel').hidden, 'la barra e «Annulla» al posto del campo');
    assertEqual(mic.dataset.state, 'tap');
    assertEqual(mic.getAttribute('aria-label'), 'Invia ad Aura');
    assertEqual(el('assist-rec-hint').textContent, V.TEXTS.tapHint);
    assertEqual(fake.constraints, { audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true } });
    assertEqual(fake.recorders[0].options, { mimeType: 'audio/webm;codecs=opus', audioBitsPerSecond: V.VOICE.bitrate });
    mic.click(); // subito: un doppio tocco per sbaglio
    assert(recording(), 'il secondo tocco ravvicinato non invia');
    await wait(V.VOICE.minMs + 10);
    mic.click();
    assertEqual(mic.dataset.state, 'sending');
    assert(mic.disabled && el('assist-rec-cancel').hidden, 'mentre trascrive il microfono è fermo e «Annulla» non c\'è');
    await until(() => log.heard.length === 1, 'il testo capito');
    assertEqual(fake.calls.length, 1, 'una sola registrazione al server');
    assertEqual(fake.calls[0].type, 'audio/webm', 'il formato senza il codec');
    assertEqual(fake.calls[0].code, 'CODICE');
    assertEqual(fake.calls[0].chars, 3200, 'la registrazione in base64 (2400 byte)');
    assertEqual(log.heard[0], { text: HEARD, stopped: false });
    assertEqual(fake.streams.map(stream => stream.track.readyState), ['ended'], 'il microfono è chiuso');
    assert(el('assist-rec').hidden && !el('assist-input').hidden && !mic.hidden && !mic.disabled, 'tornano il campo e il microfono');
  });

  voiceTest('tenendo premuto si invia al rilascio, una volta sola', async ({ log, el, mic }) => {
    pointer('pointerdown', mic, 7);
    await until(recording, 'la registrazione');
    assertEqual(mic.dataset.state, 'hold');
    assertEqual(mic.getAttribute('aria-label'), V.TEXTS.holdHint);
    assertEqual(el('assist-rec-hint').textContent, V.TEXTS.holdHint);
    await wait(V.VOICE.holdMs + 10);
    pointer('pointerup', document.body, 7);
    mic.click(); // il clic che il browser manda dopo il rilascio
    await until(() => log.heard.length === 1, 'il testo capito');
    assertEqual(fake.calls.length, 1);
    assertEqual(fake.recorders.length, 1, 'nessuna registrazione in più');
  });

  voiceTest('un tocco breve: Aura continua ad ascoltare, e il clic di quel tocco non invia; il tocco dopo sì', async ({ log, mic }) => {
    pointer('pointerdown', mic, 8);
    await until(recording, 'la registrazione');
    await wait(V.VOICE.minMs + 5); // abbastanza per un tocco valido, non per «tenere premuto»
    pointer('pointerup', document.body, 8);
    mic.click(); // senza la guardia del rilascio, questo clic invierebbe
    assert(recording(), 'il clic che segue il tocco non invia');
    assertEqual(mic.dataset.state, 'tap');
    await wait(V.VOICE.clickMs + 10);
    mic.click();
    await until(() => log.heard.length === 1, 'il testo capito');
    assertEqual(fake.calls.length, 1);
  });

  voiceTest('tenendo premuto e scivolando via si annulla: niente al server, il microfono si chiude', async ({ log, el, mic }) => {
    pointer('pointerdown', mic, 9, 20, 20);
    await until(recording, 'la registrazione');
    pointer('pointermove', document.body, 9, 20, 20 + V.VOICE.awayPx + 20);
    assertEqual(el('assist-rec-hint').textContent, V.TEXTS.awayHint);
    assertEqual(el('assist-rec').dataset.away, 'true');
    pointer('pointermove', document.body, 9, 22, 30); // torna vicino: si può ancora inviare
    assertEqual(el('assist-rec-hint').textContent, V.TEXTS.holdHint);
    pointer('pointermove', document.body, 9, 20, 20 + V.VOICE.awayPx + 20);
    pointer('pointerup', document.body, 9, 20, 20 + V.VOICE.awayPx + 20);
    await until(() => fake.streams[0].track.readyState === 'ended', 'il microfono chiuso');
    await wait(30);
    assertEqual(fake.calls.length, 0, 'niente al server');
    assertEqual(log.heard.length, 0);
    assertEqual(lastStatus(log), V.TEXTS.cancelled);
    assert(el('assist-rec').hidden && !el('assist-input').hidden, 'torna il campo');
  });

  voiceTest('il dito si alza mentre il microfono si apre (la finestra del permesso): Aura ascolta lo stesso, si invia con un tocco', async ({ log, el, mic }) => {
    const gate = deferred();
    fake.gum = () => gate.promise;
    pointer('pointerdown', mic, 10);
    await wait(5);
    assertEqual(mic.dataset.state, 'opening');
    assertEqual(el('assist-rec-time').textContent, V.TEXTS.opening);
    pointer('pointerup', document.body, 10);
    await wait(5);
    gate.resolve(newStream());
    await until(recording, 'Aura ascolta lo stesso');
    assertEqual(mic.dataset.state, 'tap', 'si invia con un tocco');
    assertEqual(el('assist-rec-hint').textContent, V.TEXTS.tapHint);
    await wait(Math.max(V.VOICE.minMs, V.VOICE.clickMs) + 10);
    mic.click();
    await until(() => log.heard.length === 1, 'il testo capito');
    assertEqual(fake.calls.length, 1);
  });

  voiceTest('un tocco interrotto dal sistema (pointercancel) non perde niente: si invia con un tocco', async ({ log, mic }) => {
    pointer('pointerdown', mic, 11);
    await until(recording, 'la registrazione');
    await wait(V.VOICE.holdMs + 10);
    pointer('pointercancel', document.body, 11);
    assert(recording(), 'continua ad ascoltare');
    assertEqual(mic.dataset.state, 'tap');
    await wait(V.VOICE.clickMs + 10);
    mic.click();
    await until(() => log.heard.length === 1, 'il testo capito');
  });

  voiceTest('«Annulla» mentre il microfono si apre: il microfono che arriva dopo si chiude subito, niente parte', async ({ log, el, mic }) => {
    const gate = deferred();
    fake.gum = () => gate.promise;
    mic.click();
    await wait(5);
    assert(!el('assist-rec-cancel').hidden, '«Annulla» c\'è anche mentre il microfono si apre');
    el('assist-rec-cancel').click();
    assert(el('assist-rec').hidden && !el('assist-input').hidden, 'torna subito il campo');
    assertEqual(lastStatus(log), V.TEXTS.cancelled);
    const stream = newStream();
    gate.resolve(stream);
    await wait(20);
    assertEqual(stream.track.readyState, 'ended', 'il microfono arrivato dopo si chiude');
    assertEqual(fake.recorders.length, 0, 'nessuna registrazione');
    assertEqual(fake.calls.length, 0);
  });

  voiceTest('permesso negato, assistente spento, senza internet: il microfono non si apre e lo si dice', async ({ ctx, log, el, mic }) => {
    fake.gum = () => Promise.reject(new DOMException('no', 'NotAllowedError'));
    mic.click();
    await until(() => log.status.includes(V.TEXTS.denied), 'la frase del permesso negato');
    assert(el('assist-rec').hidden && !el('assist-input').hidden, 'torna il campo');
    assertEqual(fake.recorders.length, 0);
    fake.gum = null;
    ctx.active = false;
    await wait(V.VOICE.clickMs + 10);
    mic.click();
    assertEqual(log.consent, 1, 'prima del consenso compare il consenso');
    assertEqual(fake.constraints, { audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true } }, 'il microfono non è stato chiesto di nuovo');
    fake.constraints = null;
    ctx.active = true;
    Object.defineProperty(navigator, 'onLine', { value: false, configurable: true });
    try {
      mic.click();
    } finally {
      delete navigator.onLine;
    }
    assertEqual(lastStatus(log), V.TEXTS.offline);
    assertEqual(fake.constraints, null, 'senza internet il microfono non si apre');
  });

  voiceTest('gli ultimi secondi annunciati una volta, poi si ferma da sola e lo dice (tempi accorciati)', async ({ log, el, mic }) => {
    Object.assign(V.VOICE, { warnMs: 300, maxMs: 700 });
    mic.click();
    await until(recording, 'la registrazione');
    await until(() => /ancora/.test(el('assist-rec-time').textContent), 'l\'avviso degli ultimi secondi', 1500);
    assertEqual(el('assist-rec-time').textContent, 'Ti ascolto… ancora 1 secondo');
    await until(() => el('assist-rec-live').textContent === 'ancora 1 secondo', 'l\'annuncio per i lettori di schermo');
    await until(() => log.heard.length === 1, 'lo stop da sola', 2000);
    assertEqual(log.heard[0].stopped, true, 'dice che si è fermata a 30 secondi');
    assertEqual(fake.calls.length, 1);
    assertEqual(fake.streams[0].track.readyState, 'ended');
  });

  voiceTest('il server rifiuta o non capisce: la frase giusta e nessun messaggio; il peso dell\'ultima registrazione resta', async ({ ui, log, el, mic }) => {
    const send = async () => {
      mic.click();
      await until(recording, 'la registrazione');
      await wait(V.VOICE.minMs + 10);
      mic.click();
      await until(() => !ui.recording(), 'la fine della trascrizione');
    };
    const minutes = 'Per oggi hai finito i minuti di voce: scrivi, oppure riprova domani';
    fake.bytes = 5000; // un peso diverso da quello dei test prima: la riga deve dire questa registrazione
    fake.reply = { ok: false, status: 429, data: { error: minutes, reason: 'device-audio' } };
    await send();
    assertEqual(lastStatus(log), minutes);
    await ui.refreshNote();
    assert(!el('assistant-mic-last').hidden && /^L'ultima registrazione inviata: 1 secondo, 4,9 kB\.$/.test(el('assistant-mic-last').textContent),
      'anche una registrazione rifiutata dal server conta: ' + el('assistant-mic-last').textContent);
    fake.reply = { ok: true, status: 200, data: { text: '   ', seconds: 1 } };
    await wait(V.VOICE.clickMs + 10);
    await send();
    assertEqual(lastStatus(log), V.TEXTS.nothing);
    fake.reply = { ok: false, status: 0, data: null };
    await wait(V.VOICE.clickMs + 10);
    await send();
    assertEqual(lastStatus(log), 'Errore di prova', 'senza rete la frase di sempre dell\'assistente');
    assertEqual(log.heard.length, 0, 'nessun messaggio');
    assertEqual(fake.calls.length, 3);
  });

  voiceTest('una registrazione troppo breve, vuota o che non si riesce a leggere non va al server', async ({ log, el, mic }) => {
    const tapAndSend = async () => {
      await wait(V.VOICE.clickMs + 10);
      mic.click();
      await until(recording, 'la registrazione');
      await wait(V.VOICE.minMs + 10);
      mic.click();
    };
    // Troppo breve: con i tempi veri i gesti non ci arrivano (si invia solo dopo almeno mezzo secondo di ascolto). Per
    // provare la protezione, il tempo minimo diventa più lungo di quello per tenere premuto.
    V.VOICE.minMs = V.VOICE.holdMs * 3;
    pointer('pointerdown', mic, 15);
    await until(recording, 'la registrazione');
    await wait(V.VOICE.holdMs + 10);
    pointer('pointerup', document.body, 15);
    await until(() => log.status.includes(V.TEXTS.short), 'la frase della registrazione troppo breve');
    V.VOICE.minMs = FAST.minMs;
    fake.bytes = 0;
    await tapAndSend();
    await until(() => log.status.includes(V.TEXTS.empty), 'la frase della registrazione vuota');
    fake.bytes = 2400;
    fake.readError = true;
    await tapAndSend();
    await until(() => lastStatus(log) === 'Errore di prova', 'la frase di sempre dell\'assistente');
    assertEqual(fake.calls.length, 0, 'niente al server');
    assertEqual(log.heard.length, 0);
    assertEqual(fake.streams.map(stream => stream.track.readyState), ['ended', 'ended', 'ended'], 'il microfono è chiuso');
    assert(el('assist-rec').hidden && !el('assist-input').hidden, 'torna il campo');
  });

  voiceTest('il foglio si chiude mentre trascrive: il testo capito non parte', async ({ ui, log, mic }) => {
    const gate = deferred();
    R.api.transcribe = (code, audio, type) => {
      fake.calls.push({ type });
      return gate.promise;
    };
    mic.click();
    await until(recording, 'la registrazione');
    await wait(V.VOICE.minMs + 10);
    mic.click();
    await until(() => fake.calls.length === 1, 'la registrazione al server');
    ui.stop(); // il foglio «Aura» si chiude
    gate.resolve({ ok: true, status: 200, data: { text: HEARD, seconds: 2 } });
    await until(() => !ui.recording(), 'la fine della trascrizione');
    await wait(10);
    assertEqual(log.heard.length, 0, 'il testo non parte');
  });

  voiceTest('un foglio si apre sopra mentre trascrive: il testo capito resta nel campo e non parte', async ({ ui, log, mic }) => {
    const gate = deferred();
    R.api.transcribe = (code, audio, type) => {
      fake.calls.push({ type });
      return gate.promise;
    };
    mic.click();
    await until(recording, 'la registrazione');
    await wait(V.VOICE.minMs + 10);
    mic.click();
    await until(() => fake.calls.length === 1, 'la registrazione al server');
    ui.pause(); // l'ingranaggio apre il foglio «Assistente» sopra il foglio «Aura»
    gate.resolve({ ok: true, status: 200, data: { text: HEARD, seconds: 2 } });
    await until(() => log.heard.length === 1, 'il testo capito');
    assertEqual(log.heard[0], { text: HEARD, stopped: false, keep: true }, 'il testo va nel campo, senza partire');
    assert(!ui.recording(), 'la registrazione è finita');
    assertEqual(fake.spoken.filter(text => text.trim() !== '').length, 0, 'nessuna voce (solo le frasi vuote che la sbloccano)');
  });

  voiceTest('Aura in secondo piano mentre ascolta: si annulla e niente parte', async ({ log, mic }) => {
    mic.click();
    await until(recording, 'la registrazione');
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
    try {
      document.dispatchEvent(new Event('visibilitychange'));
    } finally {
      delete document.visibilityState;
    }
    await until(() => fake.streams[0].track.readyState === 'ended', 'il microfono chiuso');
    await wait(30);
    assertEqual(lastStatus(log), V.TEXTS.hidden);
    assertEqual(fake.calls.length, 0);
  });

  voiceTest('tenendo premuto il volto si apre il foglio e Aura ascolta; il clic che segue non lo apre di nuovo; un tocco breve no', async ({ ui, log, el, mic }) => {
    const avatar = el('aura-avatar');
    pointer('pointerdown', avatar, 12);
    pointer('pointerup', avatar, 12); // un tocco breve
    await wait(V.VOICE.longPressMs + 20);
    assertEqual(log.opened, 0, 'un tocco breve non fa ascoltare');
    assertEqual(ui.tookAvatarTap(), false, 'e il suo clic apre il foglio come sempre');
    pointer('pointerdown', avatar, 13);
    pointer('pointermove', avatar, 13, 20 + V.VOICE.slopPx + 5, 20); // sta scorrendo la pagina
    await wait(V.VOICE.longPressMs + 20);
    assertEqual(log.opened, 0, 'scorrendo non ascolta');
    pointer('pointerup', avatar, 13);
    await wait(V.VOICE.clickMs + 10);
    pointer('pointerdown', avatar, 14);
    await until(() => log.opened === 1, 'il foglio si apre', 1000);
    await until(recording, 'Aura ascolta');
    assertEqual(mic.dataset.state, 'hold');
    await wait(V.VOICE.holdMs + 10);
    pointer('pointerup', document.body, 14);
    assertEqual(ui.tookAvatarTap(), true, 'il clic che segue il rilascio è già gestito');
    assertEqual(ui.tookAvatarTap(), false, 'una volta sola');
    await until(() => log.heard.length === 1, 'il testo capito');
  });

  voiceTest('il dito alzato appena Aura comincia ad ascoltare non manda una registrazione troppo breve: Aura continua ad ascoltare, sul microfono e sul volto', async ({ ui, log, el, mic }) => {
    // Sul microfono: il dito resta giù mentre il microfono si apre (piano), e si alza appena Aura ascolta.
    let gate = deferred();
    fake.gum = () => gate.promise;
    pointer('pointerdown', mic, 17);
    await wait(V.VOICE.holdMs + 20); // più del tempo per tenere premuto, ma Aura non ascolta ancora
    gate.resolve(newStream());
    await until(recording, 'la registrazione');
    pointer('pointerup', document.body, 17);
    assert(recording(), 'il microfono: continua ad ascoltare');
    assertEqual(mic.dataset.state, 'tap', 'il microfono: si invia con un tocco');
    await wait(V.VOICE.clickMs + 10);
    mic.click();
    await until(() => log.heard.length === 1, 'il testo capito');
    // Sul volto: Aura comincia ad ascoltare dopo la pressione lunga e il microfono che si apre; il dito si alza subito.
    gate = deferred();
    await wait(V.VOICE.clickMs + 10);
    pointer('pointerdown', el('aura-avatar'), 18);
    await until(() => log.opened === 1, 'il foglio si apre', 1000);
    await wait(V.VOICE.holdMs + 20);
    gate.resolve(newStream());
    await until(recording, 'Aura ascolta');
    pointer('pointerup', document.body, 18);
    assert(recording(), 'il volto: continua ad ascoltare');
    assertEqual(mic.dataset.state, 'tap', 'il volto: si invia con un tocco');
    assertEqual(ui.tookAvatarTap(), true, 'il clic che segue il rilascio non riapre il foglio');
    await wait(V.VOICE.clickMs + 10);
    mic.click();
    await until(() => log.heard.length === 2, 'il secondo testo capito');
    assertEqual(fake.calls.length, 2);
    assert(!log.status.includes(V.TEXTS.short), 'mai «Troppo breve»');
  });

  voiceTest('la risposta a voce: solo dopo un messaggio a voce, a foglio aperto e con le risposte a voce accese; «Ascolta» la ripete', async ({ ui, ctx, el }) => {
    const said = () => fake.spoken.filter(text => text.trim() !== '');
    ui.reply('Ho aggiunto «Chiamare il medico» per domani alle 16:00.', { spoken: true });
    assertEqual(said(), ['Ho aggiunto Chiamare il medico per domani alle 16:00.']);
    assert(!el('assist-listen').hidden, '«Ascolta» c\'è');
    el('assist-listen').click();
    assertEqual(said().length, 2, '«Ascolta» la ripete');
    ui.reply('Fatto.', { spoken: false });
    assertEqual(said().length, 2, 'dopo un messaggio scritto non parla da sola');
    ctx.voicePref = false;
    ui.reply('Fatto.', { spoken: true });
    assertEqual(said().length, 2, 'con «Risposte a voce» spento non parla');
    ctx.voicePref = true;
    ctx.open = false;
    ui.reply('Fatto.', { spoken: true });
    assertEqual(said().length, 2, 'a foglio chiuso non parla');
    ui.reply('');
    assert(el('assist-listen').hidden, 'senza risposta «Ascolta» sparisce');
  });
})();
