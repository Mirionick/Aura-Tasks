/*
 * Aura Tasks — parlare ad Aura: la parte che tocca la pagina (specifica in docs/assistente.md, «Scrivere o parlare»;
 * P-002, passo 3). Il microfono nel campo del foglio «Aura» e tenendo premuto il volto di Aura; la registrazione
 * (MediaRecorder), l'invio al server per la trascrizione, la voce del telefono (speechSynthesis) e «Ascolta».
 * La logica sta in js/voice.js. Il foglio «Aura» resta di js/ui-assistant.js, che avvia questo modulo e riceve il testo
 * capito (ctx.heard): da lì in poi è un messaggio come quelli scritti, con l'origine «A voce».
 * Il microfono è aperto solo mentre si parla; la registrazione va al server di Aura e non resta da nessuna parte.
 */
(function (Aura) {
  'use strict';

  const { voice: V, remote: R } = Aura;

  let ctx = null;
  const els = {};
  let env = {}; // che cosa sa fare questo browser: lo legge init() (vedi readEnv)
  const canRecord = () => V.canRecord(env);

  /** Microfono, registratore e voce di questo browser; su iPhone, se Aura è installata. */
  function readEnv() {
    return {
      secure: window.isSecureContext === true,
      microphone: Boolean(navigator.mediaDevices && typeof navigator.mediaDevices.getUserMedia === 'function'),
      recorder: typeof window.MediaRecorder === 'function',
      ios: R.isIOS(),
      installed: navigator.standalone === true || (typeof window.matchMedia === 'function' && window.matchMedia('(display-mode: standalone)').matches),
      speech: 'speechSynthesis' in window && typeof window.SpeechSynthesisUtterance === 'function'
    };
  }

  let session = null;       // la registrazione in corso (vedi begin)
  let pressUpAt = 0;        // quando si è alzato il dito di una pressione già gestita: il clic che la segue si ignora
  let press = null;         // il volto è premuto, in attesa di diventare «tenere premuto»: { id, x, y, at, timer }
  let avatarTook = false;   // il volto è stato tenuto premuto: il clic che segue non apre il foglio una seconda volta
  let replyText = '';       // l'ultima risposta di Aura in questo foglio, per «Ascolta»
  let lastSent = null;      // l'ultima registrazione inviata, solo in memoria: { ms, bytes }

  /* ---------- Stato del campo ---------- */

  /**
   * Campo, microfono, invio e barra della registrazione. Il microfono c'è con il campo vuoto, dove si può registrare e
   * c'è il server; con del testo scritto al suo posto c'è «Invia». Mentre Aura ascolta, la barra prende il posto del campo.
   */
  function sync() {
    const recording = Boolean(session);
    const hasText = els.input.value.trim() !== '';
    const mic = canRecord() && ctx.available() && (recording || !hasText);
    els.mic.hidden = !mic;
    els.send.hidden = mic;
    els.input.hidden = recording;
    els.rec.hidden = !recording;
    els.cancel.hidden = !recording || session.sending === true;
    const state = !recording ? 'idle' : session.sending ? 'sending' : !session.ready ? 'opening' : session.mode;
    els.mic.dataset.state = state;
    els.mic.disabled = state === 'sending' || (!recording && ctx.busy());
    let label = 'Parla ad Aura';
    if (state === 'tap') label = 'Invia ad Aura';
    else if (recording && session.mode === 'hold' && !session.released) label = V.TEXTS.holdHint;
    els.mic.setAttribute('aria-label', label);
    if (recording) renderBar();
  }

  /** La barra: il puntino fermo, «Ti ascolto… 0:03» (o «ancora 5 secondi») e che cosa fare per inviare. */
  function renderBar() {
    const s = session;
    if (!s) return;
    if (s.sending) {
      els.recTime.textContent = V.TEXTS.sending;
      els.recHint.textContent = '';
    } else if (!s.ready) {
      els.recTime.textContent = V.TEXTS.opening;
      els.recHint.textContent = s.mode === 'hold' && !s.released ? V.TEXTS.holdHint : '';
    } else {
      const listen = V.listenText(performance.now() - s.startedAt);
      els.recTime.textContent = listen.text;
      els.recHint.textContent = s.mode === 'hold' ? (s.away ? V.TEXTS.awayHint : V.TEXTS.holdHint) : V.TEXTS.tapHint;
      if (listen.warn && !s.warned) {
        s.warned = true;
        announce(listen.text.replace('Ti ascolto… ', ''));
      }
    }
    els.rec.dataset.state = s.sending ? 'sending' : s.ready ? 'listening' : 'opening';
    els.rec.dataset.away = String(Boolean(s.away));
  }

  /** Una frase per i lettori di schermo (la barra non si annuncia a ogni secondo). */
  function announce(text) {
    els.live.textContent = '';
    setTimeout(() => { els.live.textContent = text; }, 30);
  }

  /* ---------- Registrazione ---------- */

  /**
   * Comincia ad ascoltare. `mode`: 'hold' (premendo il microfono o tenendo premuto il volto: `pointer` dice quale dito
   * seguire) oppure 'tap' (un clic: da tastiera, con VoiceOver o un tocco già finito). Prima del consenso compare il
   * consenso, come al primo tocco sul campo; senza internet lo si dice subito, senza aprire il microfono.
   */
  function start(mode, pointer) {
    if (session || !canRecord() || !ctx.available() || ctx.busy()) return false;
    if (!ctx.isActive()) {
      ctx.showConsent();
      return false;
    }
    if (navigator.onLine === false) {
      ctx.setStatus(V.TEXTS.offline, 'warn');
      return false;
    }
    begin(mode, pointer);
    return true;
  }

  async function begin(mode, pointer) {
    stopSpeaking(); // il microfono non deve sentire Aura
    const s = session = { mode, ready: false, released: false, away: false, warned: false, chunks: [] };
    if (pointer) follow(s, pointer);
    ctx.setStatus(null);
    ctx.face('sheet', 'listen');
    sync();
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true } });
    } catch (err) {
      if (session === s && !s.cancelled) {
        end(s);
        ctx.setStatus(err && (err.name === 'NotAllowedError' || err.name === 'SecurityError') ? V.TEXTS.denied : V.TEXTS.noMic, 'warn');
      }
      refreshNote();
      return;
    }
    if (session !== s || s.cancelled) { // annullata mentre il microfono si apriva
      stream.getTracks().forEach(track => track.stop());
      return;
    }
    const type = V.pickType(value => window.MediaRecorder.isTypeSupported(value));
    let recorder;
    try {
      recorder = new window.MediaRecorder(stream, type ? { mimeType: type, audioBitsPerSecond: V.VOICE.bitrate } : { audioBitsPerSecond: V.VOICE.bitrate });
    } catch (err) {
      try {
        recorder = new window.MediaRecorder(stream); // il browser non accetta le opzioni: si registra con le sue
      } catch (err2) {
        stream.getTracks().forEach(track => track.stop());
        end(s);
        ctx.setStatus(V.TEXTS.noMic, 'warn');
        return;
      }
    }
    s.stream = stream;
    s.recorder = recorder;
    recorder.addEventListener('dataavailable', event => {
      if (event.data && event.data.size) s.chunks.push(event.data);
    });
    recorder.addEventListener('stop', () => recorded(s));
    try {
      recorder.start();
    } catch (err) {
      closeStream(s);
      end(s);
      ctx.setStatus(V.TEXTS.noMic, 'warn');
      return;
    }
    s.ready = true;
    s.startedAt = performance.now();
    // Il dito si è alzato mentre il microfono si apriva (di solito per la finestra del permesso di iOS): si ascolta lo
    // stesso, e si invia con un tocco.
    if (s.mode === 'hold' && s.released) s.mode = 'tap';
    s.limit = setTimeout(() => finish(s, { limit: true }), V.VOICE.maxMs);
    s.ticker = setInterval(renderBar, 250);
    announce('Ti ascolto');
    sync();
  }

  /** Segue il dito che tiene premuto (sul microfono o sul volto), anche se esce dal pulsante o se si apre il foglio. */
  function follow(s, pointer) {
    s.pointerId = pointer.id;
    s.x = pointer.x;
    s.y = pointer.y;
    const onMove = event => {
      if (event.pointerId !== s.pointerId) return;
      const away = Math.hypot(event.clientX - s.x, event.clientY - s.y) > V.VOICE.awayPx;
      if (away !== s.away) {
        s.away = away;
        renderBar();
      }
    };
    const onEnd = event => {
      if (event.pointerId !== s.pointerId) return;
      unfollow();
      released(s, event.type === 'pointercancel');
    };
    const unfollow = () => {
      window.removeEventListener('pointermove', onMove, true);
      window.removeEventListener('pointerup', onEnd, true);
      window.removeEventListener('pointercancel', onEnd, true);
      s.unfollow = null;
    };
    window.addEventListener('pointermove', onMove, true);
    window.addEventListener('pointerup', onEnd, true);
    window.addEventListener('pointercancel', onEnd, true);
    s.unfollow = unfollow;
  }

  /**
   * Il dito si è alzato, o il sistema ha interrotto il tocco (`cancelled`): inviare, annullare o continuare ad ascoltare.
   * Il tempo tenuto premuto si conta da quando Aura ascolta, non da quando il dito si è appoggiato: sul volto Aura
   * comincia dopo mezzo secondo, e il microfono può metterci un po' ad aprirsi. Così un dito alzato appena Aura ascolta
   * non manda una registrazione troppo breve: Aura continua ad ascoltare, e si invia con un tocco.
   */
  function released(s, cancelled) {
    pressUpAt = performance.now();
    if (!cancelled) unlockSpeech(); // dentro il tocco: così la risposta, che arriva dopo, potrà parlare
    if (session !== s || s.mode !== 'hold' || s.sending) return;
    const heldMs = s.ready ? performance.now() - s.startedAt : 0;
    const action = V.release({ ready: s.ready, heldMs, away: s.away, cancelled });
    if (action === 'cancel') {
      cancel(s, V.TEXTS.cancelled);
    } else if (action === 'send') {
      finish(s);
    } else if (!s.ready) {
      s.released = true;
      sync();
    } else {
      s.mode = 'tap';
      sync();
    }
  }

  /** Ferma la registrazione e la manda. Il microfono si chiude appena arriva l'ultimo pezzo del file. */
  function finish(s, { limit = false } = {}) {
    if (session !== s || !s.ready || s.sending || s.cancelled) return;
    s.sending = true;
    s.limitHit = limit;
    s.durationMs = performance.now() - s.startedAt;
    clearTimeout(s.limit);
    clearInterval(s.ticker);
    // Il dito che tiene premuto resta seguito fino al rilascio (anche dopo lo stop a 30 secondi): il clic che segue il
    // rilascio non deve far partire una registrazione nuova.
    announce(V.TEXTS.sending);
    sync();
    try {
      s.recorder.stop();
    } catch (err) {
      recorded(s);
      return;
    }
    s.stopWait = setTimeout(() => recorded(s), V.VOICE.stopWaitMs); // se l'evento «stop» non arriva
  }

  /** Annulla senza mandare niente. `text`: la frase da mostrare (null per un annullamento silenzioso). */
  function cancel(s, text) {
    if (!s || session !== s || s.sending) return;
    s.cancelled = true;
    clearTimeout(s.limit);
    clearInterval(s.ticker);
    if (s.unfollow) s.unfollow();
    if (s.recorder) {
      try {
        s.recorder.stop();
      } catch (err) {
        // Già fermo.
      }
    }
    closeStream(s);
    end(s);
    if (text) ctx.setStatus(text, 'off');
  }

  function closeStream(s) {
    if (s.stream) s.stream.getTracks().forEach(track => track.stop());
    s.stream = null;
  }

  /** La registrazione è finita (o annullata): via la barra, torna il campo. */
  function end(s) {
    clearTimeout(s.limit);
    clearInterval(s.ticker);
    if (session === s) session = null;
    ctx.face('sheet', 'rest', 'listen');
    sync();
  }

  function toBase64(blob) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const url = String(reader.result);
        resolve(url.slice(url.indexOf(',') + 1));
      };
      reader.onerror = () => reject(reader.error || new Error('lettura non riuscita'));
      reader.readAsDataURL(blob);
    });
  }

  /** POST /api/assistant/transcribe con il codice del dispositivo; la prima volta lo registra. Non lancia mai. */
  async function transcribeCall(audio, type) {
    if (navigator.onLine === false) return { ok: false, status: 0, data: null };
    try {
      if (!ctx.getRemote().code) await ctx.ensureDevice();
    } catch (err) {
      return { ok: false, status: 0, data: { error: err && err.message } };
    }
    return ctx.withDevice(code => R.api.transcribe(code, audio, type));
  }

  /** L'ultimo pezzo del file è arrivato: si chiude il microfono, si controlla la registrazione e la si trascrive. */
  async function recorded(s) {
    if (s.done) return;
    s.done = true;
    clearTimeout(s.stopWait);
    closeStream(s);
    if (s.cancelled) return;
    const type = String((s.recorder && s.recorder.mimeType) || (s.chunks[0] && s.chunks[0].type) || '');
    const blob = new Blob(s.chunks, type ? { type } : {});
    const verdict = V.outcome({ durationMs: s.durationMs || 0, bytes: blob.size });
    const serverType = V.serverType(type);
    if (verdict !== 'ok' || !serverType) {
      end(s);
      ctx.setStatus(verdict === 'short' ? V.TEXTS.short : verdict === 'empty' ? V.TEXTS.empty : V.TEXTS.noMic, 'warn');
      return;
    }
    ctx.setStatus(V.TEXTS.sending, 'busy');
    ctx.face('sheet', 'think');
    let result;
    try {
      result = await transcribeCall(await toBase64(blob), serverType);
    } catch (err) {
      result = { ok: false, status: 0, data: null };
    }
    end(s);
    ctx.face('sheet', 'rest', 'think');
    // Arrivata al server, anche se l'ha rifiutata (per esempio perché troppo lunga): il peso serve a fissare il limite.
    if (result.ok || result.status > 0) lastSent = { ms: s.durationMs, bytes: blob.size };
    if (s.dropped) { // il foglio si è chiuso mentre trascriveva: il testo non parte
      ctx.setStatus(null);
      return;
    }
    if (!result.ok) {
      ctx.setStatus(V.transcribeTrouble(result) || ctx.failure(result), 'warn');
      return;
    }
    const text = result.data && typeof result.data.text === 'string' ? result.data.text.trim() : '';
    if (!text) {
      ctx.setStatus(V.TEXTS.nothing, 'warn');
      return;
    }
    ctx.setStatus(null);
    // Con un altro foglio aperto sopra mentre trascriveva (pause), il testo resta nel campo e non parte.
    ctx.heard(text, { stopped: s.limitHit === true, keep: s.held === true });
  }

  /* ---------- Gesto del microfono ---------- */

  function onMicPointerDown(event) {
    if (event.button !== 0 || session || !canRecord() || !ctx.available() || !ctx.isActive() || ctx.busy()) return;
    start('hold', { id: event.pointerId, x: event.clientX, y: event.clientY });
  }

  /**
   * Il clic sul microfono. Quello che segue una pressione già gestita si ignora. Altrimenti: senza registrazione,
   * comincia (da tastiera, con VoiceOver); mentre Aura ascolta dopo un tocco, invia (se non è troppo presto).
   */
  function onMicClick() {
    if (performance.now() - pressUpAt < V.VOICE.clickMs) return;
    unlockSpeech();
    if (!session) {
      start('tap');
      return;
    }
    if (session.mode !== 'tap' || session.sending) return;
    if (V.tap({ ready: session.ready, sinceStartMs: session.ready ? performance.now() - session.startedAt : 0 }) === 'send') finish(session);
  }

  /* ---------- Tenendo premuto il volto ---------- */

  /**
   * Il volto si può tenere premuto per parlare solo con l'assistente acceso, il server, internet e un browser che
   * registra. Altrimenti tenerlo premuto vale come un tocco.
   */
  const avatarCanListen = () => canRecord() && ctx.available() && ctx.isActive() && !ctx.busy() && !session && navigator.onLine !== false;

  function onAvatarDown(event) {
    avatarTook = false;
    if (event.button !== 0 || !avatarCanListen()) return;
    clearPress();
    press = { id: event.pointerId, x: event.clientX, y: event.clientY };
    press.timer = setTimeout(onLongPress, V.VOICE.longPressMs);
  }

  function onAvatarMove(event) {
    if (!press || event.pointerId !== press.id) return;
    if (Math.hypot(event.clientX - press.x, event.clientY - press.y) > V.VOICE.slopPx) clearPress(); // sta scorrendo
  }

  function clearPress() {
    if (press) clearTimeout(press.timer);
    press = null;
  }

  /**
   * Tenuto premuto: si apre il foglio «Aura» con «Cosa devo ricordarti?» e Aura comincia ad ascoltare. Il dito resta
   * quello del volto: rilasciandolo si invia (o si continua ad ascoltare, se il microfono non era ancora pronto o se
   * Aura ascoltava da meno di VOICE.holdMs: vedi released).
   */
  function onLongPress() {
    const p = press;
    press = null;
    if (!p || !avatarCanListen()) return;
    avatarTook = true;
    ctx.openForVoice();
    if (!start('hold', p)) watchRelease(p.id);
  }

  /** Segna quando si alza un dito, perché il clic che segue non conti due volte (senza una registrazione da seguire). */
  function watchRelease(pointerId) {
    const onEnd = event => {
      if (event.pointerId !== pointerId) return;
      window.removeEventListener('pointerup', onEnd, true);
      window.removeEventListener('pointercancel', onEnd, true);
      pressUpAt = performance.now();
    };
    window.addEventListener('pointerup', onEnd, true);
    window.addEventListener('pointercancel', onEnd, true);
  }

  /* ---------- Voce del telefono ---------- */

  /** Una frase vuota dentro un tocco: su iPhone sblocca la voce per le risposte, che arrivano dopo, dalla rete. */
  function unlockSpeech() {
    if (!env.speech) return;
    try {
      const silent = new window.SpeechSynthesisUtterance(' ');
      silent.volume = 0;
      silent.lang = 'it-IT';
      window.speechSynthesis.speak(silent);
    } catch (err) {
      // Niente voce: restano le risposte scritte.
    }
  }

  function stopSpeaking() {
    if (!env.speech) return;
    try {
      if (window.speechSynthesis.speaking || window.speechSynthesis.pending) window.speechSynthesis.cancel();
    } catch (err) {
      // Niente da fermare.
    }
  }

  /** Pronuncia una frase con la voce italiana del telefono. Niente va al server. */
  function speak(text) {
    const said = V.speakable(text);
    if (!env.speech || !said) return;
    const say = () => {
      try {
        const utterance = new window.SpeechSynthesisUtterance(said);
        utterance.lang = 'it-IT';
        const voice = V.pickVoice(window.speechSynthesis.getVoices());
        if (voice) utterance.voice = voice;
        window.speechSynthesis.speak(utterance);
      } catch (err) {
        // Niente voce: la risposta resta scritta.
      }
    };
    // Safari a volte perde una frase chiesta subito dopo cancel(): se stava parlando, si aspetta un attimo.
    if (window.speechSynthesis.speaking || window.speechSynthesis.pending) {
      window.speechSynthesis.cancel();
      setTimeout(say, 60);
    } else {
      say();
    }
  }

  /**
   * La risposta di Aura in questo foglio: «Ascolta» la ripete; dopo un messaggio a voce la si dice subito, se le risposte
   * a voce sono accese e il foglio è ancora aperto.
   */
  function reply(text, { spoken = false } = {}) {
    replyText = String(text || '').trim();
    els.listen.hidden = !env.speech || !replyText;
    if (spoken && replyText && ctx.prefs().voice !== false && ctx.sheetOpen()) speak(replyText);
  }

  /* ---------- Foglio «Assistente»: risposte a voce e microfono ---------- */

  /** Lo stato del permesso del microfono, dove il browser lo dice; altrimenti null. */
  async function permission() {
    try {
      if (!navigator.permissions || !navigator.permissions.query) return null;
      return (await navigator.permissions.query({ name: 'microphone' })).state;
    } catch (err) {
      return null;
    }
  }

  /** La riga del microfono e quella dell'ultima registrazione inviata, in fondo al foglio «Assistente». */
  async function refreshNote() {
    if (!els.micNote) return;
    els.micNote.hidden = !ctx.available();
    els.micNote.textContent = V.micNote(env, await permission());
    els.micLast.hidden = !lastSent;
    els.micLast.textContent = lastSent ? V.lastSent(lastSent) : '';
  }

  /* ---------- Avvio ---------- */

  function init(context) {
    ctx = context;
    env = readEnv();
    [
      'form:assist-form', 'input:assist-input', 'send:assist-send', 'mic:assist-mic', 'rec:assist-rec',
      'recTime:assist-rec-time', 'recHint:assist-rec-hint', 'cancel:assist-rec-cancel', 'live:assist-rec-live',
      'listen:assist-listen', 'avatar:aura-avatar', 'micNote:assistant-mic', 'micLast:assistant-mic-last'
    ].forEach(pair => {
      const [key, id] = pair.split(':');
      els[key] = document.getElementById(id);
    });

    els.mic.addEventListener('pointerdown', onMicPointerDown);
    els.mic.addEventListener('click', onMicClick);
    els.mic.addEventListener('contextmenu', event => event.preventDefault()); // niente menu al tocco lungo
    els.cancel.addEventListener('click', () => cancel(session, V.TEXTS.cancelled));
    els.input.addEventListener('input', sync);
    els.listen.addEventListener('click', () => speak(replyText));

    els.avatar.addEventListener('pointerdown', onAvatarDown);
    els.avatar.addEventListener('pointermove', onAvatarMove);
    els.avatar.addEventListener('pointerup', clearPress);
    els.avatar.addEventListener('pointercancel', clearPress);
    els.avatar.addEventListener('pointerleave', clearPress);
    els.avatar.addEventListener('contextmenu', event => {
      if (avatarCanListen() || avatarTook) event.preventDefault();
    });

    // Aura in secondo piano mentre ascolta: si annulla, senza mandare niente.
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState !== 'visible') {
        clearPress();
        if (session && !session.sending) cancel(session, V.TEXTS.hidden);
        stopSpeaking();
      }
    });

    // Su alcuni telefoni le voci arrivano dopo: chiederle subito le prepara per la prima risposta.
    if (env.speech) {
      try {
        window.speechSynthesis.getVoices();
      } catch (err) {
        // Nessuna voce: si usa quella di base.
      }
    }

    sync();
    return {
      sync,
      reply,
      speak,
      refreshNote,
      canRecord,
      canSpeak: () => env.speech,
      /** Il volto è stato tenuto premuto: il clic che segue il rilascio è già stato gestito (lo chiede js/ui-avatar.js). */
      tookAvatarTap() {
        const took = avatarTook && performance.now() - pressUpAt < V.VOICE.clickMs;
        avatarTook = false;
        return took;
      },
      /**
       * Il foglio «Aura» si chiude: si annulla in silenzio la registrazione (una già inviata non diventa un messaggio)
       * e si ferma la voce.
       */
      stop() {
        clearPress();
        if (session && session.sending) session.dropped = true;
        else if (session) cancel(session, null);
        stopSpeaking();
        reply('');
      },
      /**
       * Sopra il foglio «Aura» se ne apre un altro, o le risposte a voce si spengono: niente registrazione né voce. Una
       * registrazione già inviata non diventa un messaggio: il testo capito resta nel campo (recorded).
       */
      pause() {
        if (session && session.sending) session.held = true;
        else if (session) cancel(session, null);
        stopSpeaking();
      },
      /** Aura sta ascoltando o trascrivendo. */
      recording: () => Boolean(session)
    };
  }

  Aura.voiceUI = { init };
})(window.Aura = window.Aura || {});
