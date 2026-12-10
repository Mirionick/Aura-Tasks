/*
 * Aura Tasks — parlare ad Aura: logica pura (specifica in docs/assistente.md, «Scrivere o parlare»; P-002, passo 3).
 * Il formato della registrazione, i tempi (avviso a 25 secondi, stop a 30), il gesto del microfono (decisione 4 di
 * P-002: un tocco per cominciare e uno per inviare; tenendo premuto, si invia al rilascio), le frasi che si vedono
 * («Ti ascolto… 0:03», «Hai detto: …»), la voce italiana del telefono e la frase da pronunciare.
 * Niente DOM, niente rete: tutto arriva come parametro, così i test sono ripetibili. La pagina la tocca js/ui-voice.js.
 */
(function (Aura) {
  'use strict';

  const VOICE = {
    maxMs: 30000,         // la registrazione si ferma da sola a 30 secondi
    warnMs: 25000,        // da qui «ancora 5 secondi»: c'è il tempo di chiudere la frase
    minMs: 500,           // una registrazione più corta è un tocco per sbaglio: non si manda
    holdMs: 600,          // un rilascio dopo almeno tanto da quando Aura ascolta è «tenere premuto»: si invia
    longPressMs: 450,     // sul volto di Aura: tenendolo premuto così a lungo, si comincia a parlare
    slopPx: 12,           // sul volto: spostandosi di più prima del tempo, è uno scorrimento, non una pressione
    awayPx: 80,           // tenendo premuto: allontanandosi di tanto dal punto di partenza, il rilascio annulla
    clickMs: 700,         // un clic che arriva entro tanto dal rilascio è lo stesso tocco, già gestito
    stopWaitMs: 1500,     // dopo stop(), si aspetta l'ultimo pezzo del file al massimo per tanto
    bitrate: 32000,       // per la voce bastano 32 kbit/s, dove il browser ascolta la richiesta
    speakChars: 400       // la risposta a voce non legge più di tanto
  };

  // Formati da provare, in ordine: l'iPhone registra in mp4 (AAC); Chrome, Edge e Firefox in webm o ogg (Opus).
  const TYPES = ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/ogg'];
  // I formati che il server accetta (server/src/assistant.js, AUDIO_TYPES): devono restare uguali.
  const SERVER_TYPES = ['audio/mp4', 'audio/webm', 'audio/ogg'];
  // Le voci italiane più naturali, in ordine; poi quella di base del telefono.
  const PREFERRED_VOICES = ['alice', 'federica', 'emma', 'luca', 'paola', 'elsa', 'isabella', 'diego'];

  const TEXTS = {
    opening: 'Apro il microfono…',
    holdHint: 'Rilascia per inviare',
    tapHint: 'Quando hai finito, tocca Invia',
    awayHint: 'Rilascia per annullare',
    sending: 'Trascrivo…',
    cancelled: 'Annullato: non ho mandato niente.',
    short: 'Troppo breve: tocca il microfono, parla e poi tocca Invia.',
    empty: 'La registrazione è vuota: riprova.',
    nothing: 'Non ho sentito niente: riprova, oppure scrivimi.',
    stopped: 'Mi sono fermata a 30 secondi.',
    hidden: 'Interrotto: Aura è andata in secondo piano.',
    denied: 'Il microfono non è consentito. Puoi scrivermi, o usare il microfono della tastiera.',
    noMic: 'Qui non riesco a usare il microfono. Puoi scrivermi, o usare il microfono della tastiera.',
    offline: 'Serve internet per parlare ad Aura. Il microfono della tastiera funziona anche senza.'
  };

  /** Il primo formato di TYPES che il browser sa registrare; '' se nessuno (si registra con quello del browser). */
  function pickType(isSupported) {
    for (const type of TYPES) {
      try {
        if (isSupported(type)) return type;
      } catch (err) {
        // Un browser che non sa rispondere vale come «no».
      }
    }
    return '';
  }

  /** "audio/mp4;codecs=mp4a.40.2" → "audio/mp4"; null se il server non lo accetta. */
  function serverType(mime) {
    const type = String(mime || '').split(';')[0].trim().toLowerCase();
    return SERVER_TYPES.includes(type) ? type : null;
  }

  /** "0:03": i secondi passati, interi. */
  function clock(ms) {
    const seconds = Math.max(0, Math.min(Math.floor(ms / 1000), Math.floor(VOICE.maxMs / 1000)));
    return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
  }

  /**
   * Che cosa dice la barra mentre Aura ascolta: «Ti ascolto… 0:03»; dagli ultimi 5 secondi «Ti ascolto… ancora 5
   * secondi», fino a «ancora 1 secondo». `warn` dice se si è nell'avviso (si annuncia una volta, ai lettori di schermo).
   */
  function listenText(ms) {
    if (ms < VOICE.warnMs) return { text: 'Ti ascolto… ' + clock(ms), warn: false };
    const left = Math.max(1, Math.ceil((VOICE.maxMs - ms) / 1000));
    return { text: 'Ti ascolto… ancora ' + left + (left === 1 ? ' secondo' : ' secondi'), warn: true };
  }

  /**
   * Il dito si è alzato (o il sistema ha interrotto il tocco: `cancelled`). `heldMs`: da quanto Aura ascolta (non da
   * quando il dito si è appoggiato: vedi released in js/ui-voice.js). Restituisce:
   * - 'cancel': tenendo premuto ci si è allontanati dal punto di partenza;
   * - 'tap': il microfono non era ancora pronto (di solito per la finestra del permesso di iOS), oppure è stato un tocco
   *   breve: si continua ad ascoltare, e si invia con un tocco;
   * - 'send': si è tenuto premuto: si invia.
   */
  function release({ ready, heldMs, away = false, cancelled = false }) {
    if (away && !cancelled) return 'cancel';
    if (cancelled || !ready) return 'tap';
    return heldMs >= VOICE.holdMs ? 'send' : 'tap';
  }

  /**
   * Un tocco mentre Aura ascolta (dopo un primo tocco): 'send', oppure 'ignore' se il microfono non è ancora pronto o se
   * è passato troppo poco dall'inizio (due tocchi ravvicinati sono un doppio tocco per sbaglio).
   */
  function tap({ ready, sinceStartMs }) {
    if (!ready) return 'ignore';
    return sinceStartMs < VOICE.minMs ? 'ignore' : 'send';
  }

  /** Che cosa fare della registrazione finita: 'empty' (niente dati), 'short' (troppo breve) oppure 'ok'. */
  function outcome({ durationMs, bytes }) {
    if (!bytes) return 'empty';
    return durationMs < VOICE.minMs ? 'short' : 'ok';
  }

  /** La riga che fa controllare il testo capito: «Hai detto: domani dentista alle 4». */
  function heardText(text) {
    const said = String(text || '').replace(/\s+/g, ' ').trim();
    return said ? 'Hai detto: ' + said : '';
  }

  /**
   * La frase da pronunciare: senza virgolette né puntini di separazione, che la voce leggerebbe male, e non più lunga
   * di VOICE.speakChars (taglia a fine frase, se può).
   */
  function speakable(text) {
    let said = String(text || '')
      .replace(/[«»“”"]/g, '')
      .replace(/\s*·\s*/g, ', ')
      .replace(/\s+/g, ' ')
      .trim();
    if (said.length <= VOICE.speakChars) return said;
    said = said.slice(0, VOICE.speakChars);
    const end = Math.max(said.lastIndexOf('. '), said.lastIndexOf('? '), said.lastIndexOf('! '));
    return end > 0 ? said.slice(0, end + 1) : said.replace(/\s+\S*$/, '') + '…';
  }

  /** La voce italiana più naturale tra quelle del telefono (`{ name, lang, default }`); null se non ce n'è. */
  function pickVoice(voices) {
    const italian = (voices || []).filter(voice => voice && /^it([-_]|$)/i.test(String(voice.lang || '')));
    if (!italian.length) return null;
    const rank = voice => {
      const name = String(voice.name || '').toLowerCase();
      const index = PREFERRED_VOICES.findIndex(preferred => name.indexOf(preferred) !== -1);
      return (index === -1 ? PREFERRED_VOICES.length : index) + (voice.default ? -0.5 : 0);
    };
    return italian.slice().sort((a, b) => rank(a) - rank(b))[0];
  }

  /**
   * Se qui si può parlare ad Aura: serve una pagina sicura (https), il microfono e la registrazione del browser.
   * `env`: { secure, microphone, recorder }.
   */
  const canRecord = env => Boolean(env && env.secure && env.microphone && env.recorder);

  /**
   * La riga sul microfono, in fondo al foglio «Assistente». `env`: { secure, microphone, recorder, ios, installed },
   * `permission`: 'granted', 'denied', 'prompt' o null (il browser non lo dice).
   */
  function micNote(env, permission) {
    if (!canRecord(env)) return 'Questo browser non può registrare: puoi scrivere ad Aura, o usare il microfono della tastiera.';
    if (permission === 'denied') return 'Il microfono è bloccato nelle impostazioni del browser: puoi scrivere ad Aura, o usare il microfono della tastiera.';
    if (env.ios && env.installed) {
      return 'Il microfono si apre solo mentre parli. Con Aura installata, iOS può chiederti di nuovo il permesso quando riapri Aura: è un limite di iOS. Il microfono della tastiera non lo chiede.';
    }
    return 'Il microfono si apre solo mentre parli.';
  }

  /** «12 kB», «1,5 kB». */
  function kilobytes(bytes) {
    const kb = Math.max(0, Number(bytes) || 0) / 1024;
    return (kb < 10 ? kb.toFixed(1).replace('.', ',') : String(Math.round(kb))) + ' kB';
  }

  /** «L'ultima registrazione inviata: 12 secondi, 96 kB.» Serve anche a misurare quanto pesano 30 secondi. */
  function lastSent({ ms, bytes }) {
    const seconds = Math.max(1, Math.round(ms / 1000));
    return 'L\'ultima registrazione inviata: ' + seconds + (seconds === 1 ? ' secondo' : ' secondi') + ', ' + kilobytes(bytes) + '.';
  }

  /**
   * Perché la trascrizione non è riuscita, quando lo dice il server con una frase sua (minuti di voce finiti,
   * registrazione troppo lunga o non leggibile, formato non ammesso); null per gli altri casi (rete, quota, errori),
   * che dice la frase di sempre dell'assistente.
   */
  function transcribeTrouble(result) {
    const data = (result && result.data) || {};
    const own = typeof data.error === 'string' && data.error.trim() ? data.error.trim() : null;
    if (!own) return null;
    if (result.status === 429 && data.reason === 'device-audio') return own;
    if (result.status === 413 || result.status === 415) return own;
    if (result.status === 502 && data.reason === 'bad-audio') return own;
    return null;
  }

  Aura.voice = {
    VOICE, TYPES, SERVER_TYPES, TEXTS,
    pickType, serverType, clock, listenText, release, tap, outcome, heardText, speakable, pickVoice, canRecord,
    micNote, kilobytes, lastSent, transcribeTrouble
  };
})(window.Aura = window.Aura || {});
