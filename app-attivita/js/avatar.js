/*
 * Aura Tasks — il volto di Aura: logica pura (specifica in docs/aura-volto.md).
 * Quando Aura si presenta, saluta, chiede com'è andata la sera e se si era in vacanza, propone l'anno che finisce, la settimana
 * scorsa e di rimettersi in pari; le schermate del tour; le risposte fisse della sera; quanto dura ogni stato del volto e quale può
 * prendere il posto di un altro.
 * Niente DOM, niente localStorage, niente rete: tutto arriva come parametro, così i test sono ripetibili.
 */
(function (Aura) {
  'use strict';

  const { utils } = Aura;

  const AVATAR = {
    eveningHour: 18, // la domanda della sera: dalle 18 a mezzanotte
    offerMinutes: 10, // le proposte (OFFERS): quanto restano nella striscia, poi torna che cosa fare adesso
    // Quanto dura ogni stato, in multipli dei token di css/style.css. Devono restare uguali alle ripetizioni delle
    // animazioni del volto («Aura con un volto» nel CSS): il timer spegne lo stato quando il CSS ha finito.
    beats: { greet: 2, think: 10, listen: 20 }, // × --dur-aura (un gesto o un mezzo respiro)
    syllables: { min: 4, max: 10, chars: 6 },   // parla: una sillaba (--dur-mouth) ogni 6 caratteri, da 4 a 10
    states: ['greet', 'think', 'listen', 'talk']
  };

  // Che cosa dice la striscia mentre Aura si presenta, la sera, a inizio settimana e con delle attività in ritardo (riga
  // piccola e riga grande; `late` dice anche quante sono, Aura.catchUp.stripText, e l'anno che finisce Aura.year.stripText)
  const STRIP = {
    intro: { kicker: 'Ciao, sono Aura!', title: 'Ti mostro come funziono?' },
    evening: { kicker: 'Buonasera!', title: 'Com\'è andata oggi?' },
    away: { kicker: 'Bello rivederti!', title: 'Eri in vacanza?' },
    week: { kicker: 'La settimana scorsa', title: 'Vuoi rivederla?' },
    late: { kicker: 'In ritardo', title: 'Le sistemiamo?' }
  };

  const OFFERS = ['away', 'year', 'week', 'late']; // le proposte: vengono dopo un'attività al suo momento, e se ne vanno da sole

  const TEXTS = {
    remind: 'Cosa devo ricordarti?',
    evening: 'Com\'è andata oggi?',
    tomorrow: 'Se vuoi, dimmi cosa fare domani.'
  };

  const MOODS = [
    { id: 'good', label: 'Bene' },
    { id: 'meh', label: 'Così così' },
    { id: 'hard', label: 'Faticosa' }
  ];

  // Le risposte della sera: fisse, scritte dall'app e mai dal modello, gentili e senza accenni a ciò che non è stato fatto.
  const REPLIES = {
    good: [
      'Che bello! Goditi la serata.',
      'Mi fa piacere! Adesso riposati un po\'.',
      'Bene così! Una serata tranquilla è quello che ci vuole.'
    ],
    meh: [
      'Capita. Grazie di avermelo detto.',
      'Ci sono giorni così. Stasera pensa a riposarti.',
      'Va bene anche così. Fai qualcosa che ti piace, stasera.'
    ],
    hard: [
      'Hai tenuto duro. Adesso riposati.',
      'Grazie di avermelo detto. Stasera prenditi cura di te.',
      'Le giornate pesanti passano. Adesso pensa a te.'
    ]
  };

  // Le schermate del tour, solo su ciò che esiste: al massimo 4 (P-002, passo 2). Il consenso è una schermata a parte.
  const TOUR = ['focus', 'agenda', 'motivation', 'me'];

  /**
   * Le preferenze del volto (campo `avatar` di aura-tasks:prefs). Un valore che manca o non va vale quello di partenza:
   * introAt (quando Aura si è presentata, ms) e i giorni dell'ultimo saluto, dell'ultima domanda della sera e dell'ultima
   * volta che ha chiesto se si era in vacanza, e proposto un anno, la settimana scorsa e di rimettersi in pari ('AAAA-MM-GG') a
   * null; l'interruttore della sera acceso.
   */
  function sanitize(raw) {
    const base = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
    return {
      introAt: Number.isFinite(base.introAt) && base.introAt > 0 ? base.introAt : null,
      greetOn: utils.isISODate(base.greetOn) ? base.greetOn : null,
      eveningOn: utils.isISODate(base.eveningOn) ? base.eveningOn : null,
      awayOn: utils.isISODate(base.awayOn) ? base.awayOn : null,
      yearOn: utils.isISODate(base.yearOn) ? base.yearOn : null,
      weekOn: utils.isISODate(base.weekOn) ? base.weekOn : null,
      lateOn: utils.isISODate(base.lateOn) ? base.lateOn : null,
      evening: base.evening !== false
    };
  }

  /** La domanda della sera: dalle 18, una volta al giorno, solo con l'assistente acceso e l'interruttore della sera acceso. */
  function eveningDue({ avatar, active, now }) {
    return Boolean(active && avatar.evening
      && new Date(now).getHours() >= AVATAR.eveningHour
      && avatar.eveningOn !== utils.todayISO(now));
  }

  /**
   * Che cosa fa Aura a un'apertura: si presenta ('intro', una volta sola), chiede com'è andata ('evening') e, a chi torna dopo
   * qualche giorno vuoto, se era in vacanza ('away'); propone l'anno che finisce ('year'), la settimana scorsa ('week') o di
   * rimettersi in pari ('late'); saluta e basta ('greet', una volta al giorno), oppure niente (null), in questo ordine. `away`,
   * `year`, `week` e `late` dicono se sono da proporre adesso (js/ui-avatar.js): dopo la sera, perché quella vale solo oggi,
   * mentre loro possono aspettare un'altra apertura.
   */
  function moment({ avatar, active, now, away = false, year = false, week = false, late = false }) {
    if (!avatar.introAt) return 'intro';
    if (eveningDue({ avatar, active, now })) return 'evening';
    if (away) return 'away';
    if (year) return 'year';
    if (week) return 'week';
    if (late) return 'late';
    if (avatar.greetOn !== utils.todayISO(now)) return 'greet';
    return null;
  }

  /** Le preferenze dopo che il momento si è visto: il saluto vale per oggi, e così la presentazione, la domanda o la proposta. */
  function markShown(avatar, kind, now) {
    const next = { ...avatar, greetOn: utils.todayISO(now) };
    if (kind === 'intro' && !avatar.introAt) next.introAt = now;
    if (kind === 'evening') next.eveningOn = utils.todayISO(now);
    if (kind === 'away') next.awayOn = utils.todayISO(now);
    if (kind === 'year') next.yearOn = utils.todayISO(now);
    if (kind === 'week') next.weekOn = utils.todayISO(now);
    if (kind === 'late') next.lateOn = utils.todayISO(now);
    return next;
  }

  /**
   * Se la frase di Aura nella striscia è scaduta e torna la proposta. Valgono tutte solo il giorno in cui sono comparse
   * (`since`, 'AAAA-MM-GG'): dopo mezzanotte, con l'app rimasta aperta, non più. Le proposte (OFFERS), da quando si sono viste
   * (`seenAt`, ms, o null), restano solo offerMinutes minuti, e lasciano subito il posto a un'attività al suo momento (`busy`):
   * la striscia serve a dire che cosa fare adesso. Due se ne vanno anche quando non hanno più senso (`gone`): le attività in
   * ritardo non sono più abbastanza, i giorni vuoti sono già segnati. La presentazione resta finché non la tocchi.
   */
  function overrideStale({ kind, since, seenAt, now, busy = false, gone = false }) {
    if (kind !== 'evening' && !OFFERS.includes(kind)) return false;
    if (since !== utils.todayISO(now) || (gone && (kind === 'late' || kind === 'away'))) return true;
    return OFFERS.includes(kind) && (busy || (seenAt !== null && now - seenAt >= AVATAR.offerMinutes * 60 * 1000));
  }

  /**
   * Le schermate del tour, in ordine. In fondo, solo se servono: il consenso (c'è il server e l'assistente è spento) e
   * l'invito ad accedere (c'è il server, non c'è l'accesso e qui non si è scelto «Continua senza account»; passo 5b).
   * L'invito è l'ultima: «Accedi con Google» porta fuori da Aura.
   */
  function tourSteps({ consent, account = false }) {
    return TOUR.concat(consent ? ['consent'] : [], account ? ['account'] : []);
  }

  /** La risposta fissa della sera: una delle tre del suo umore, scelta dal giorno (lo stesso giorno, la stessa risposta). */
  function eveningReply(mood, today) {
    const list = REPLIES[mood] || REPLIES.good;
    const day = utils.daysBetween('2026-01-01', today);
    return list[((day % list.length) + list.length) % list.length];
  }

  /** Quante sillabe dice il volto per una frase: una ogni 6 caratteri, da 4 a 10, in numero pari (finisce a bocca chiusa). */
  function syllables(text) {
    const { min, max, chars } = AVATAR.syllables;
    const count = Math.ceil(String(text || '').trim().length / chars);
    const even = count + (count % 2);
    return Math.min(max, Math.max(min, even));
  }

  /** Quanto dura uno stato, in ms, con le durate dei token di adesso ({ aura, mouth }); 0 per uno stato che non c'è. */
  function duration(state, text, tokens) {
    if (state === 'talk') return syllables(text) * tokens.mouth;
    return (AVATAR.beats[state] || 0) * tokens.aura;
  }

  /**
   * Se lo stato `next` può prendere il posto di `current` (null = fermo). Il saluto non si interrompe; parlare prende il
   * posto di pensare e ascoltare, e una frase nuova di quella di prima; pensare e ascoltare non interrompono saluto e parole.
   */
  function canReplace(current, next) {
    if (!AVATAR.states.includes(next)) return false;
    if (!current) return true;
    if (current === 'greet') return false;
    if (current === 'talk') return next === 'talk' || next === 'greet';
    return true;
  }

  Aura.avatar = {
    AVATAR, STRIP, TEXTS, MOODS, REPLIES,
    sanitize, eveningDue, moment, markShown, overrideStale, tourSteps, eveningReply, syllables, duration, canReplace
  };
})(window.Aura = window.Aura || {});
