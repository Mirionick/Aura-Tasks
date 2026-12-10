/*
 * Test di «parlare ad Aura» (js/voice.js; P-002, passo 3): formato della registrazione, tempi, gesto del microfono
 * (decisione 4: tocchi ravvicinati, annullamento, interruzione del sistema, invio), frasi, voce del telefono, riga del
 * microfono e frasi del server. La parte che tocca la pagina (js/ui-voice.js) si prova nel browser.
 */
(function () {
  'use strict';

  const { test, assert, assertEqual } = window.AuraTest;
  const { voice: V, assistant: A } = window.Aura;

  test('voce: il formato della registrazione, nell\'ordine (prima l\'mp4 dell\'iPhone); il server li accetta tutti', () => {
    assertEqual(V.pickType(() => true), 'audio/mp4', 'l\'iPhone registra in mp4 (AAC)');
    assertEqual(V.pickType(type => type.startsWith('audio/webm')), 'audio/webm;codecs=opus', 'Chrome ed Edge: webm con Opus');
    assertEqual(V.pickType(type => type === 'audio/ogg'), 'audio/ogg', 'Firefox: ogg');
    assertEqual(V.pickType(() => false), '', 'nessuno dichiarato: si registra con quello del browser');
    assertEqual(V.pickType(() => { throw new Error('rotto'); }), '', 'un browser che non sa rispondere vale come «no»');
    assert(V.TYPES.every(type => V.serverType(type) !== null), 'ogni formato provato è tra quelli del server');
  });

  test('voce: il formato per il server, senza i codec; quelli che il server non accetta più restano fuori', () => {
    assertEqual(V.SERVER_TYPES, ['audio/mp4', 'audio/webm', 'audio/ogg']);
    assertEqual(V.serverType('audio/mp4;codecs=mp4a.40.2'), 'audio/mp4');
    assertEqual(V.serverType(' AUDIO/WEBM; codecs=opus'), 'audio/webm');
    assertEqual(V.serverType('audio/ogg;codecs=opus'), 'audio/ogg');
    assertEqual(['audio/wav', 'audio/mpeg', 'audio/aac', 'audio/x-m4a', 'video/mp4', '', null, undefined].map(V.serverType),
      [null, null, null, null, null, null, null, null]);
  });

  test('voce: «Ti ascolto… 0:03», dai 25 secondi «ancora 5 secondi», fino a «ancora 1 secondo»', () => {
    assertEqual([V.VOICE.warnMs, V.VOICE.maxMs], [25000, 30000]);
    assertEqual(V.listenText(0), { text: 'Ti ascolto… 0:00', warn: false });
    assertEqual(V.listenText(3400), { text: 'Ti ascolto… 0:03', warn: false });
    assertEqual(V.listenText(24999), { text: 'Ti ascolto… 0:24', warn: false });
    assertEqual(V.listenText(25000), { text: 'Ti ascolto… ancora 5 secondi', warn: true });
    assertEqual(V.listenText(28500).text, 'Ti ascolto… ancora 2 secondi');
    assertEqual(V.listenText(29200).text, 'Ti ascolto… ancora 1 secondo', 'al singolare');
    assertEqual(V.listenText(30500).text, 'Ti ascolto… ancora 1 secondo', 'mai «ancora 0 secondi»');
    assertEqual([V.clock(-5), V.clock(59999), V.clock(90000)], ['0:00', '0:30', '0:30'], 'mai oltre i 30 secondi');
  });

  test('voce: il gesto (decisione 4): tenendo premuto si invia al rilascio, un tocco breve continua ad ascoltare', () => {
    assertEqual(V.release({ ready: true, heldMs: 2000 }), 'send', 'tenuto premuto mentre parlava');
    assertEqual(V.release({ ready: true, heldMs: V.VOICE.holdMs }), 'send', 'dal limite in su');
    assertEqual(V.release({ ready: true, heldMs: V.VOICE.holdMs - 1 }), 'tap', 'un tocco: si invia con un altro tocco');
    assertEqual(V.release({ ready: false, heldMs: 4000 }), 'tap', 'microfono non ancora pronto (permesso di iOS): si ascolta lo stesso');
  });

  test('voce: tenendo premuto, allontanarsi annulla; un tocco interrotto dal sistema continua ad ascoltare', () => {
    assertEqual(V.release({ ready: true, heldMs: 3000, away: true }), 'cancel');
    assertEqual(V.release({ ready: false, heldMs: 3000, away: true }), 'cancel', 'anche prima che il microfono sia pronto');
    assertEqual(V.release({ ready: true, heldMs: 3000, cancelled: true }), 'tap', 'pointercancel: niente si perde, si invia con un tocco');
    assertEqual(V.release({ ready: true, heldMs: 3000, away: true, cancelled: true }), 'tap', 'l\'interruzione del sistema non è un annullamento');
  });

  test('voce: tocchi ravvicinati e registrazioni troppo brevi non partono', () => {
    assertEqual(V.tap({ ready: false, sinceStartMs: 0 }), 'ignore', 'microfono non ancora pronto');
    assertEqual(V.tap({ ready: true, sinceStartMs: 200 }), 'ignore', 'doppio tocco per sbaglio');
    assertEqual(V.tap({ ready: true, sinceStartMs: V.VOICE.minMs - 1 }), 'ignore');
    assertEqual(V.tap({ ready: true, sinceStartMs: V.VOICE.minMs }), 'send');
    assertEqual(V.tap({ ready: true, sinceStartMs: 12000 }), 'send');
    assertEqual(V.outcome({ durationMs: 3000, bytes: 0 }), 'empty');
    assertEqual(V.outcome({ durationMs: V.VOICE.minMs - 1, bytes: 900 }), 'short');
    assertEqual(V.outcome({ durationMs: 3000, bytes: 24000 }), 'ok');
  });

  test('voce: «Hai detto: …», e la frase da pronunciare senza virgolette né puntini', () => {
    assertEqual(V.heardText('  domani   dentista alle 4 '), 'Hai detto: domani dentista alle 4');
    assertEqual([V.heardText(''), V.heardText('   '), V.heardText(null)], ['', '', '']);
    assertEqual(V.speakable('Ho aggiunto «Chiamare il medico» per domani alle 17:00.'), 'Ho aggiunto Chiamare il medico per domani alle 17:00.');
    assertEqual(V.speakable('Aggiunta: Palestra · Domani'), 'Aggiunta: Palestra, Domani');
    assertEqual(V.speakable(null), '');
  });

  test('voce: una risposta lunga si legge fino a una fine di frase, entro il limite', () => {
    const long = V.speakable('Questa è una frase. '.repeat(40));
    assert(long.length <= V.VOICE.speakChars, 'entro ' + V.VOICE.speakChars + ' caratteri: ' + long.length);
    assert(/frase\.$/.test(long), 'finisce con una frase intera');
    const words = V.speakable('parola '.repeat(100));
    assert(words.length <= V.VOICE.speakChars + 1 && /parola…$/.test(words), 'senza fine di frase: a fine parola, con i puntini');
  });

  test('voce: la voce italiana più naturale del telefono, altrimenti nessuna (decide il telefono)', () => {
    const alice = { name: 'Alice', lang: 'it-IT' };
    assertEqual(V.pickVoice([{ name: 'Samantha', lang: 'en-US', default: true }, { name: 'Luca', lang: 'it-IT' }, alice]), alice);
    const google = { name: 'Google italiano', lang: 'it_IT' };
    assertEqual(V.pickVoice([google, { name: 'Daniel', lang: 'en-GB' }]), google);
    const base = { name: 'Y', lang: 'it-IT', default: true };
    assertEqual(V.pickVoice([{ name: 'X', lang: 'it-IT' }, base]), base, 'tra quelle sconosciute, quella di base');
    assertEqual([V.pickVoice([]), V.pickVoice(null), V.pickVoice([{ name: 'A', lang: 'en' }, { name: 'B', lang: 'ita' }])], [null, null, null]);
  });

  test('voce: la riga del microfono nel foglio «Assistente» e il peso dell\'ultima registrazione inviata', () => {
    const ok = { secure: true, microphone: true, recorder: true, ios: false, installed: false };
    assertEqual([V.canRecord(ok), V.canRecord({ ...ok, secure: false }), V.canRecord({ ...ok, recorder: false }), V.canRecord(null)],
      [true, false, false, false]);
    assert(/non può registrare/.test(V.micNote({ ...ok, microphone: false }, null)));
    assert(/bloccato/.test(V.micNote(ok, 'denied')));
    assert(/di nuovo il permesso quando riapri Aura/.test(V.micNote({ ...ok, ios: true, installed: true }, 'prompt')), 'iPhone, Aura installata');
    assertEqual(V.micNote({ ...ok, ios: true }, 'granted'), 'Il microfono si apre solo mentre parli.', 'iPhone, in Safari');
    assertEqual(V.lastSent({ ms: 12400, bytes: 98304 }), 'L\'ultima registrazione inviata: 12 secondi, 96 kB.');
    assertEqual(V.lastSent({ ms: 600, bytes: 2048 }), 'L\'ultima registrazione inviata: 1 secondo, 2,0 kB.');
    assertEqual([V.kilobytes(1536), V.kilobytes(10240), V.kilobytes(-3)], ['1,5 kB', '10 kB', '0,0 kB']);
  });

  test('voce: la frase del server quando la trascrizione non riesce, solo per i casi suoi', () => {
    const minutes = 'Per oggi hai finito i minuti di voce: scrivi, oppure riprova domani';
    assertEqual(V.transcribeTrouble({ status: 429, data: { error: minutes, reason: 'device-audio' } }), minutes);
    assertEqual(V.transcribeTrouble({ status: 413, data: { error: 'Registrazione troppo lunga: al massimo 30 secondi' } }), 'Registrazione troppo lunga: al massimo 30 secondi');
    assertEqual(V.transcribeTrouble({ status: 415, data: { error: 'Formato della registrazione non ammesso' } }), 'Formato della registrazione non ammesso');
    assertEqual(V.transcribeTrouble({ status: 502, data: { error: 'Non riesco a leggere la registrazione', reason: 'bad-audio' } }), 'Non riesco a leggere la registrazione');
    // Rete, quota di tutti, altri errori: la frase di sempre dell'assistente.
    assertEqual([
      V.transcribeTrouble({ status: 0, data: null }),
      V.transcribeTrouble({ status: 503, data: { error: 'Finito', reason: 'daily-cap' } }),
      V.transcribeTrouble({ status: 429, data: { error: 'Troppe richieste', reason: 'rate' } }),
      V.transcribeTrouble({ status: 502, data: { error: 'Risposta non valida', reason: 'bad-reply' } }),
      V.transcribeTrouble({ status: 413, data: {} })
    ], [null, null, null, null, null]);
  });

  test('voce: «Risposte a voce» è accesa all\'inizio e resta come l\'ha lasciata l\'utente', () => {
    assertEqual(A.sanitizePrefs(null).voice, true);
    assertEqual(A.sanitizePrefs({ voice: false }).voice, false);
    assertEqual(A.sanitizePrefs({ voice: 'no' }).voice, true, 'un valore non valido torna a quello di partenza');
  });
})();
