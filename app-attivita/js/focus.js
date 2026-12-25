/*
 * Aura Tasks — modalità focus: logica pura.
 * Sessione: { taskId, startedAt, durationMs, pausedAt, pausedTotalMs }. Il tempo si calcola sempre dagli istanti
 * (millisecondi), mai contando i "tick" di un timer: su iPhone i timer si fermano in background e a schermo bloccato.
 * Campi facoltativi (P-013, passo 13.4): `breakAt` e `breakMs`, la pausa scelta (quando comincia e quanto dura), e
 * `resumedAt`, l'ultimo «Riprendi», da cui si conta il focus di fila.
 * I minuti di focus finiti stanno nel registro: stats.focus = { 'YYYY-MM-DD': minuti } (schema v4). Dalla versione 9 dei
 * dati ogni focus finito è un evento { id, day, minutes } in stats.focusLog, e stats.focus si ricava dagli eventi
 * (Aura.points.deriveFocus): così due dispositivi possono unire i loro minuti senza contarli due volte.
 * Anche la riga sotto il titolo, con il passo da fare o la nota (headRow).
 * Niente DOM, niente localStorage: `now` è sempre un parametro, così i test non dipendono dall'orologio.
 */
(function (Aura) {
  'use strict';

  const { utils, points: P, steps: ST, note: NT } = Aura;

  const MINUTE_MS = 60 * 1000;

  const FOCUS = {
    extendMinutes: 5,             // "+5 min"
    minRecordMs: MINUTE_MS,       // sotto un minuto di focus non si registra nulla
    maxDayMinutes: 24 * 60,       // minuti di focus al massimo in un giorno
    maxDurationMinutes: 24 * 60   // durata massima di una sessione, "+5 min" compresi
  };

  /** La pausa che finisce (P-013, passo 13.4), e la riga che la propone a chi lavora da un pezzo. */
  const BREAK = {
    minutes: [5, 10, 15],         // le durate da scegliere in pausa
    everyMinutes: 25,             // «Una pausa?» ogni 25 minuti di focus di fila…
    offerMinutes: 5,              // …per 5 minuti: poi la riga se ne va da sola
    leftMinutes: 15               // solo se in quel momento mancano ancora almeno 15 minuti
  };

  /** Sessione nuova per un'attività: dura quanto la sua durata stimata. */
  function start(task, now) {
    return { taskId: task.id, startedAt: now, durationMs: task.duration * MINUTE_MS, pausedAt: null, pausedTotalMs: 0 };
  }

  const isPaused = session => session.pausedAt !== null;

  /** Tempo di focus passato, pause escluse: in pausa resta fermo. */
  function elapsedMs(session, now) {
    const until = isPaused(session) ? session.pausedAt : now;
    return Math.max(0, until - session.startedAt - session.pausedTotalMs);
  }

  /** Tempo che manca, mai negativo. */
  function remainingMs(session, now) {
    return Math.max(0, session.durationMs - elapsedMs(session, now));
  }

  function isFinished(session, now) {
    return elapsedMs(session, now) >= session.durationMs;
  }

  /** Istante in cui finisce il tempo, oppure null in pausa. */
  function endsAt(session) {
    return isPaused(session) ? null : session.startedAt + session.pausedTotalMs + session.durationMs;
  }

  /** Pausa, se il tempo scorre ancora. */
  function pause(session, now) {
    if (isPaused(session) || isFinished(session, now)) return session;
    return { ...session, pausedAt: now };
  }

  /** Riprende dopo una pausa: il tempo passato in pausa non conta, e la pausa scelta è finita. */
  function resume(session, now) {
    if (!isPaused(session)) return session;
    const next = { ...session, pausedAt: null, pausedTotalMs: session.pausedTotalMs + Math.max(0, now - session.pausedAt), resumedAt: now };
    delete next.breakAt;
    delete next.breakMs;
    return next;
  }

  /**
   * "+5 min": allunga la sessione. Se il tempo era già finito, i minuti in più partono da adesso:
   * il tempo passato dopo la fine non conta, come una pausa.
   */
  function extend(session, now, minutes = FOCUS.extendMinutes) {
    const overtime = isPaused(session) ? 0 : Math.max(0, elapsedMs(session, now) - session.durationMs);
    const durationMs = Math.min(session.durationMs + minutes * MINUTE_MS, FOCUS.maxDurationMinutes * MINUTE_MS);
    const next = { ...session, durationMs, pausedTotalMs: session.pausedTotalMs + overtime };
    if (overtime) next.resumedAt = now;
    return next;
  }

  /* ---------- La pausa che finisce (P-013, passo 13.4) ---------- */

  /** In pausa, la durata scelta: comincia a contare adesso. Quando finisce il focus resta fermo: riparte solo con resume(). */
  function startBreak(session, now, minutes) {
    if (!isPaused(session)) return session;
    return { ...session, breakAt: now, breakMs: minutes * MINUTE_MS };
  }

  /** Istante in cui finisce la pausa scelta; null senza pausa, o in una pausa senza durata. */
  function breakEndsAt(session) {
    return isPaused(session) && session.breakMs ? session.breakAt + session.breakMs : null;
  }

  /** Quanto manca alla fine della pausa scelta: 0 se è finita, o se non c'è. */
  function breakLeftMs(session, now) {
    const end = breakEndsAt(session);
    return end === null ? 0 : Math.min(Math.max(0, end - now), session.breakMs);
  }

  function isBreakOver(session, now) {
    return breakEndsAt(session) !== null && breakLeftMs(session, now) === 0;
  }

  /** "+5 min" nella pausa scelta: la allunga. A pausa finita sono altri 5 minuti, da adesso. */
  function extendBreak(session, now, minutes = FOCUS.extendMinutes) {
    if (breakEndsAt(session) === null) return session;
    if (isBreakOver(session, now)) return startBreak(session, now, minutes);
    return { ...session, breakMs: Math.min(session.breakMs + minutes * MINUTE_MS, FOCUS.maxDurationMinutes * MINUTE_MS) };
  }

  /**
   * A che punto è il focus: 'run' (il tempo conta), 'pause' (fermo, senza una durata), 'break' (la pausa scelta conta),
   * 'back' (la pausa scelta è finita: si aspetta «Riprendi») o 'done' (tempo finito).
   */
  function phase(session, now) {
    if (isFinished(session, now)) return 'done';
    if (!isPaused(session)) return 'run';
    if (breakEndsAt(session) === null) return 'pause';
    return isBreakOver(session, now) ? 'back' : 'break';
  }

  /** Quando il focus può finire: adesso, più la pausa scelta che manca, più il tempo che resta. */
  function expectedEnd(session, now) {
    return now + breakLeftMs(session, now) + remainingMs(session, now);
  }

  /**
   * Da quanto il focus conta di fila: dall'inizio o dall'ultimo «Riprendi». 0 in pausa, e per una sessione salvata prima
   * della v68 che ha già avuto una pausa: quando è ripresa non si sa.
   */
  function stretchMs(session, now) {
    if (isPaused(session)) return 0;
    const from = session.resumedAt || (session.pausedTotalMs ? now : session.startedAt);
    return Math.min(Math.max(0, now - from), elapsedMs(session, now));
  }

  /**
   * La riga che propone una pausa: i minuti di fila da scrivere (25, 50, 75…), oppure 0, niente riga. Compare ogni
   * BREAK.everyMinutes e resta BREAK.offerMinutes, se quando compare mancano almeno BREAK.leftMinutes alla fine: chi ha
   * quasi finito finisce.
   */
  function offerBreak(session, now) {
    const stretch = stretchMs(session, now);
    const every = BREAK.everyMinutes * MINUTE_MS;
    const since = stretch % every;
    if (stretch < every || since >= BREAK.offerMinutes * MINUTE_MS) return 0;
    if (remainingMs(session, now) + since < BREAK.leftMinutes * MINUTE_MS) return 0;
    return (stretch - since) / MINUTE_MS;
  }

  /**
   * Fine di una sessione (Completa, Esci, un'altra attività): { minutes, day } da registrare.
   * Contano i minuti effettivi, pause escluse e al massimo la durata impostata; sotto un minuto, 0.
   * Il giorno è quello locale in cui il focus si è fermato: la pausa, la fine del tempo, oppure adesso.
   */
  function sessionResult(session, now) {
    const effective = Math.min(elapsedMs(session, now), session.durationMs);
    const minutes = effective < FOCUS.minRecordMs ? 0 : Math.round(effective / MINUTE_MS);
    const stoppedAt = isPaused(session) ? session.pausedAt : Math.min(now, endsAt(session));
    return { minutes, day: utils.todayISO(stoppedAt) };
  }

  /** Minuti di focus di un giorno. */
  function minutesOn(stats, day) {
    return (stats.focus && stats.focus[day]) || 0;
  }

  /** Minuti di focus in tutto. */
  function totalMinutes(stats) {
    const focus = stats.focus || {};
    return Object.keys(focus).reduce((sum, day) => sum + focus[day], 0);
  }

  /** Il registro con un elenco di focus nuovo e i minuti per giorno ricavati di nuovo; il resto del registro non cambia. */
  function withLog(stats, focusLog) {
    return { ...stats, focusLog, focus: P.deriveFocus(focusLog, P.legacyOf(stats)) };
  }

  /**
   * Registra un focus finito (`minutes` interi, nel giorno `day`): un evento { id, day, minutes } in stats.focusLog.
   * Entrano al massimo i minuti che mancano a un giorno intero. Restituisce { stats, entry }: `entry` è l'evento, per
   * «Annulla» (removeMinutes), oppure null se non entra niente, e allora `stats` è lo stesso oggetto.
   */
  function addMinutes(stats, day, minutes, id = utils.uid()) {
    if (!utils.isISODate(day) || !Number.isInteger(minutes) || minutes <= 0) return { stats, entry: null };
    const applied = Math.min(minutes, FOCUS.maxDayMinutes - minutesOn(stats, day));
    if (applied <= 0) return { stats, entry: null };
    const entry = { id, day, minutes: applied };
    return { stats: withLog(stats, P.logOf(stats).concat(entry)), entry };
  }

  /** «Annulla»: toglie il focus `id` dal registro. Se non c'è più, il registro resta lo stesso. */
  function removeMinutes(stats, id) {
    const log = P.logOf(stats);
    if (!log.some(entry => entry.id === id)) return stats;
    return withLog(stats, log.filter(entry => entry.id !== id));
  }

  /**
   * stats.focusLog letto (dall'archivio o da un backup), ripulito: eventi con un id, un giorno valido e minuti interi tra 1
   * e un giorno intero. Un id ripetuto è lo stesso focus (gli id servono a non contarlo due volte): resta il primo.
   * I campi sconosciuti restano. Non un elenco → [].
   */
  function sanitizeLog(raw) {
    if (!Array.isArray(raw)) return [];
    const seen = new Set();
    return raw.filter(entry => {
      if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return false;
      if (typeof entry.id !== 'string' || !entry.id || seen.has(entry.id) || !utils.isISODate(entry.day)) return false;
      if (!Number.isInteger(entry.minutes) || entry.minutes < 1 || entry.minutes > FOCUS.maxDayMinutes) return false;
      seen.add(entry.id);
      return true;
    });
  }

  /** La mappa dei minuti letta dall'archivio, ripulita: solo giorni validi, con minuti interi tra 1 e il massimo di un giorno. */
  function sanitizeMinutes(raw) {
    const focus = {};
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return focus;
    Object.keys(raw).forEach(day => {
      const minutes = raw[day];
      if (utils.isISODate(day) && Number.isInteger(minutes) && minutes >= 1 && minutes <= FOCUS.maxDayMinutes) focus[day] = minutes;
    });
    return focus;
  }

  /** Una durata in millisecondi che vale per un focus o per una pausa: da un minuto a un giorno. */
  const isLength = ms => Number.isInteger(ms) && ms >= MINUTE_MS && ms <= FOCUS.maxDurationMinutes * MINUTE_MS;

  /** La sessione letta dall'archivio, ripulita; null se è illeggibile. I campi facoltativi restano solo se valgono. */
  function sanitizeSession(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const { taskId, startedAt, durationMs } = raw;
    if (typeof taskId !== 'string' || !taskId || !Number.isFinite(startedAt) || !isLength(durationMs)) return null;
    const pausedTotalMs = Number.isFinite(raw.pausedTotalMs) && raw.pausedTotalMs >= 0 ? raw.pausedTotalMs : 0;
    const pausedAt = Number.isFinite(raw.pausedAt) && raw.pausedAt >= startedAt ? raw.pausedAt : null;
    const session = { taskId, startedAt, durationMs, pausedAt, pausedTotalMs };
    if (Number.isFinite(raw.resumedAt) && raw.resumedAt >= startedAt) session.resumedAt = raw.resumedAt;
    if (pausedAt !== null && Number.isFinite(raw.breakAt) && raw.breakAt >= pausedAt && isLength(raw.breakMs)) {
      session.breakAt = raw.breakAt;
      session.breakMs = raw.breakMs;
    }
    return session;
  }

  /** Tempo da mostrare: "24:59", "1:05:00". Arrotonda per eccesso, così "00:00" compare solo alla fine. */
  function clockLabel(ms) {
    const total = Math.ceil(Math.max(0, ms) / 1000);
    const pad = n => String(n).padStart(2, '0');
    const hours = Math.floor(total / 3600);
    const minutes = Math.floor((total % 3600) / 60);
    const seconds = total % 60;
    return (hours ? hours + ':' + pad(minutes) : pad(minutes)) + ':' + pad(seconds);
  }

  /** Il tempo ha le ore («1:05:00» e non «24:59»)? Allora è più largo, e il focus lo scrive più piccolo nel cerchio. */
  function clockHasHours(label) {
    return String(label).split(':').length > 2;
  }

  const FIT_SLACK_PX = 1; // scrollHeight e clientHeight sono arrotondati: un pixel di differenza non è contenuto da scorrere

  /**
   * La schermata del focus sta ferma quando il contenuto ci sta tutto: allora non c'è niente da scorrere, e un dito che
   * trascina non deve muovere niente (js/ui-focus.js). Misure in pixel: altezza del contenuto e altezza che si vede.
   * A foglio chiuso le misure sono zero, e la risposta è no.
   */
  function fitsWithoutScroll(contentHeight, visibleHeight) {
    return visibleHeight > 0 && contentHeight <= visibleHeight + FIT_SLACK_PX;
  }

  /** Quanto sta in basso l'aurora all'inizio del focus, in percentuale dell'altezza dello schermo (P-003, passo 3.1). */
  const AURORA_RISE_PERCENT = 16;

  /**
   * L'aurora sale con il tempo: all'inizio sta in basso di AURORA_RISE_PERCENT, alla fine a zero. Percentuale con un
   * decimale, così la pagina si aggiorna solo quando il valore cambia davvero. Con «+5 min» la durata cresce e l'aurora
   * scende un poco. Durata non valida: aurora già su.
   */
  function auroraRise(remaining, duration) {
    if (!(duration > 0)) return 0;
    const left = Math.min(Math.max(remaining / duration, 0), 1);
    return Math.round(left * AURORA_RISE_PERCENT * 10) / 10;
  }

  /**
   * La riga sotto il titolo nel focus a tutto schermo: il passo da fare (P-009, passo 9.2) o la nota (P-010, passo 10.3).
   * null per un'attività senza passi e senza nota; altrimenti { kind, label, text, step, note }:
   * - 'step': «Passo 2 di 5» e il titolo del passo; `step` è il passo che il cerchio segna fatto;
   * - 'done': tutti i passi sono fatti;
   * - 'note': senza passi, «Nota» e la prima riga della nota.
   * `note` è true quando l'attività ha una nota: la riga ne mostra l'icona, anche accanto al passo.
   */
  function headRow(task) {
    if (!task) return null;
    const line = NT.firstLine(task.note);
    const note = Boolean(line);
    if (!ST.progress(task)) return note ? { kind: 'note', label: 'Nota', text: line, step: null, note } : null;
    const current = ST.next(task);
    if (!current) return { kind: 'done', label: '', text: 'Tutti i passi fatti', step: null, note };
    return { kind: 'step', label: 'Passo ' + (current.index + 1) + ' di ' + current.total, text: current.step.title, step: current.step, note };
  }

  Aura.focus = {
    FOCUS,
    BREAK,
    AURORA_RISE_PERCENT,
    MINUTE_MS,
    start,
    isPaused,
    elapsedMs,
    remainingMs,
    isFinished,
    endsAt,
    pause,
    resume,
    extend,
    startBreak,
    breakEndsAt,
    breakLeftMs,
    isBreakOver,
    extendBreak,
    phase,
    expectedEnd,
    stretchMs,
    offerBreak,
    sessionResult,
    minutesOn,
    totalMinutes,
    addMinutes,
    removeMinutes,
    sanitizeMinutes,
    sanitizeLog,
    sanitizeSession,
    clockLabel,
    clockHasHours,
    fitsWithoutScroll,
    auroraRise,
    headRow
  };
})(window.Aura = window.Aura || {});
