/*
 * Aura Tasks — fogli «Cosa faccio adesso?» e Focus a tutto schermo.
 * Tocca la pagina come app.js, che con init() gli passa quello che serve: stato, commit, fogli, avvisi, preferenze.
 * La logica sta in js/suggest.js e js/focus.js; il focus in corso si salva con Aura.storage (aura-tasks:focus),
 * così ricaricando la pagina riprende. A ogni cambio lo dice all'app (ctx.onFocusChange): con i promemoria attivi il
 * server riceve subito l'ora in cui finisce (fase 2b). L'audio (AudioContext) nasce qui, per il suono di fine; lo usano anche i suoni del
 * focus (js/ui-sound.js), che sanno da qui quando il focus conta il tempo (ctx.onRunning).
 */
(function (Aura) {
  'use strict';

  const { utils, lists: L, tasks: T, steps: ST, suggest: SG, focus: F, challenges: C, storage, motion: M } = Aura;

  const byId = id => document.getElementById(id);
  const PAUSE = 'Una pausa ☕?'; // niente da proporre
  const TICK_MS = 250;           // aggiornamento del tempo, solo a pagina visibile (il tempo vero viene da Date.now())
  const RING = 2 * Math.PI * 54; // lunghezza dell'anello: r = 54 nel viewBox (vedi .focus__arc in style.css)
  const LATE_CHIME_MS = 5000;    // se la fine è passata da più di così (pagina nascosta), niente suono al ritorno
  // Suono di fine: tre note brevi, generate con Web Audio (nessun file). [frequenza in Hz, partenza in secondi]
  const CHIME = { notes: [[660, 0], [880, 0.18], [1320, 0.36]], volume: 0.22, attack: 0.02, length: 0.6 };
  const BREAK_CHIME = { ...CHIME, notes: CHIME.notes.slice(0, 2) }; // fine della pausa: le prime due, più corto
  const VIBRATION = [180, 90, 180]; // solo Android: su iPhone navigator.vibrate non esiste
  // Aurora dello sfondo (la classe si chiama ancora is-breathing): dopo l'apertura si guardano 24 fotogrammi; se più della
  // metà dura oltre 45 ms (meno di circa 22 al secondo), su questo dispositivo l'aurora pesa troppo e resta ferma.
  const BREATH = { warmupMs: 600, frames: 24, slowMs: 45 };

  let ctx = null;
  const els = {};

  /* ---------- «Cosa faccio adesso?» ---------- */

  let excluded = []; // id già proposti mentre il foglio è aperto («Un'altra proposta»)
  let first = null;  // attività da proporre per prima: quella scritta nella striscia, un'alternativa toccata, quella dell'IA
  let firstReason = null; // il suo motivo, se viene dalla striscia o dall'IA (altrimenti quello delle regole)
  let forced = null; // la più breve, proposta a mano quando non c'è niente di adatto
  let saidChoice = null; // tempo ed energia detti all'assistente ({ minutes, energy }): valgono finché il foglio è aperto
  let asked = false; // tempo o energia scelti adesso, in questo foglio: allora valgono anche per un'attività al suo momento
  let everywhere = false; // con una lista scelta (P-013, passo 13.2), le proposte da tutte le liste finché il foglio è aperto
  let shownProposal = null; // attività della proposta principale mostrata adesso
  let ruleReason = false;   // il motivo mostrato è quello delle regole, e non quello della striscia o dell'IA
  let noneAction = null;    // cosa fa il pulsante del messaggio «niente da proporre»

  /** La scelta che vale adesso: quella detta all'assistente in questo foglio, altrimenti l'ultima salvata. */
  const currentChoice = () => saidChoice || ctx.getPrefs().suggest;
  /** La lista da cui vengono le proposte: quella scelta in Focus e nell'Agenda; null, tutte. */
  const proposalList = () => (everywhere ? null : ctx.proposalList());

  /**
   * Apre il foglio. Opzioni (dalla striscia): taskId e reason fissano la proposta su quella già scritta nella striscia,
   * così il foglio mostra la stessa attività con lo stesso motivo; `focus` è l'elemento che riceve il focus.
   */
  function openSuggest({ taskId = null, reason = null, focus = null } = {}) {
    excluded = [];
    first = taskId;
    firstReason = reason;
    forced = null;
    saidChoice = null;
    asked = false;
    everywhere = false;
    syncChoice();
    updateSuggestion();
    if (ctx.onSuggestOpening) ctx.onSuggestOpening(); // l'assistente azzera la sua parte del foglio (js/ui-assistant.js)
    ctx.setAutofocus(els.suggestSheet, focus || els.suggestHeading);
    ctx.openSheet(els.suggestSheet);
  }

  /** Chip del tempo e livello di energia secondo la scelta che vale adesso. Minuti detti senza chip: nessun chip premuto. */
  function syncChoice() {
    const { minutes, energy } = currentChoice();
    const pressed = minutes === null ? 'open' : String(minutes);
    els.suggestMinutes.querySelectorAll('[data-minutes]').forEach(chip => {
      chip.setAttribute('aria-pressed', String(chip.dataset.minutes === pressed));
    });
    const said = saidChoice && minutes !== null && !SG.SUGGEST.minutes.includes(minutes);
    els.suggestSaid.hidden = !said;
    els.suggestSaid.textContent = said ? '· hai detto ' + SG.minutesLabel(minutes) : '';
    const radio = els.suggestSheet.querySelector('input[name="suggest-energy"][value="' + energy + '"]');
    if (radio) radio.checked = true;
  }

  function saveChoice(change) {
    ctx.setPrefs({ suggest: { ...currentChoice(), ...change } });
    saidChoice = null; // un chip toccato vale più di ciò che era stato detto
    asked = true;
    syncChoice();
    first = null;
    firstReason = null;
    forced = null;
    updateSuggestion();
  }

  /** «Solo «Lavoro»», quando in Focus e nell'Agenda è scelta una lista: premuta, le proposte vengono da lei. */
  function syncOnly() {
    const list = ctx.proposalList();
    els.suggestOnly.hidden = !list;
    if (!list) return;
    els.suggestOnlyButton.textContent = 'Solo «' + list.name + '»';
    els.suggestOnlyButton.dataset.color = L.colorOf(list);
    els.suggestOnlyButton.setAttribute('aria-pressed', String(!everywhere));
  }

  /** Le proposte da tutte le liste (`all`), o di nuovo solo da quella scelta: si ricomincia da capo. */
  function lookEverywhere(all) {
    everywhere = all;
    excluded = [];
    first = null;
    firstReason = null;
    forced = null;
    updateSuggestion();
  }

  /** Ricalcola la proposta (logica in js/suggest.js) e la mostra; senza proposte, un messaggio gentile. */
  function updateSuggestion() {
    const state = ctx.getState();
    const now = Date.now();
    const today = utils.todayISO(now);
    const { minutes, energy } = currentChoice();
    const list = proposalList();
    let result = SG.suggest(state.tasks, { minutes, energy, today, now, strict: asked, exclude: excluded, first, list });

    const forcedTask = forced && state.tasks.find(task => task.id === forced && !task.done);
    ruleReason = false;
    if (forcedTask) {
      result = { best: { task: forcedTask, reason: 'È la più breve da fare adesso' }, alternatives: [], fallback: null };
    } else if (first && firstReason && result.best && result.best.task.id === first) {
      result = { ...result, best: { ...result.best, reason: firstReason } }; // il motivo scritto nella striscia o detto dall'IA
    } else ruleReason = true;

    els.suggestResult.hidden = !result.best;
    els.suggestNone.hidden = Boolean(result.best);
    shownProposal = result.best ? result.best.task : null;
    showAhead(now, today);
    syncOnly();
    if (result.best) showProposal(result.best, result.alternatives, today, list);
    else showNoProposal(result.fallback, list, SG.countNow(state.tasks, today, now) > 0);
  }

  /** «Alle 11:00 hai «Riunione con Luca»», sotto il tempo: la prossima attività con un orario, se comincia entro 2 ore. */
  function showAhead(now, today) {
    const text = SG.aheadText(ctx.getState().tasks, today, now);
    els.suggestAhead.hidden = !text;
    if (text !== els.suggestAheadText.textContent) els.suggestAheadText.textContent = text || '';
  }

  /**
   * Il tempo passa a foglio aperto (ogni minuto, e tornando nell'app): la proposta resta quella e le sue parole restano
   * vere. «Comincia tra 10 minuti» diventa «tra 9», e quando la riunione è cominciata la riga sotto il tempo se ne va.
   */
  function tickSuggestion() {
    if (!els.suggestSheet.open) return;
    const now = Date.now();
    const today = utils.todayISO(now);
    showAhead(now, today);
    if (!shownProposal || !ruleReason) return;
    const { minutes } = currentChoice();
    const limit = SG.limitFor(ctx.getState().tasks, { minutes, today, now });
    const reason = SG.reasonFor(shownProposal, { minutes, today, now, limit });
    if (reason !== els.suggestReason.textContent) els.suggestReason.textContent = reason;
  }

  /** La proposta, con due alternative. La lista dell'attività si dice se ne ha una, e se non è già quella scelta (`list`). */
  function showProposal(best, alternatives, today, list) {
    const { task } = best;
    els.suggestReason.textContent = best.reason;
    els.suggestTitle.textContent = task.title;
    els.suggestDuration.textContent = utils.formatDuration(task.duration);
    els.suggestEnergy.className = 'pill pill--' + task.energy;
    els.suggestEnergy.querySelector('.energy-bars').setAttribute('data-level', T.ENERGY[task.energy].order);
    els.suggestEnergyText.textContent = T.ENERGY[task.energy].label;
    // Il giorno si dice solo se conta: in ritardo, oppure oggi a un'ora precisa.
    const late = task.date && task.date < today;
    els.suggestWhen.hidden = !late && !(task.date === today && task.time);
    els.suggestWhen.classList.toggle('meta--overdue', Boolean(late) || T.isTimePassed(task, Date.now())); // rossa anche l'ora già passata
    const label = late ? utils.formatDateLabel(task.date, today) : '';
    els.suggestWhenText.textContent = late ? 'In ritardo · ' + label.charAt(0).toLowerCase() + label.slice(1) : 'Oggi alle ' + task.time;
    const its = L.ofTask(ctx.getState().lists, task);
    els.suggestList.hidden = !its || its === list;
    if (!els.suggestList.hidden) {
      els.suggestList.dataset.color = L.colorOf(its);
      els.suggestListText.textContent = its.name;
    }

    els.suggestAltsBox.hidden = alternatives.length === 0;
    els.suggestAlts.replaceChildren(...alternatives.map(item => {
      const li = document.createElement('li');
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'alt';
      button.dataset.id = item.task.id;
      button.setAttribute('aria-label', 'Proponi invece: ' + item.task.title + ', ' + utils.formatDuration(item.task.duration));
      const title = document.createElement('span');
      title.className = 'alt__title';
      title.textContent = item.task.title;
      const time = document.createElement('span');
      time.className = 'alt__time';
      time.textContent = utils.formatDuration(item.task.duration);
      button.append(title, time);
      li.appendChild(button);
      return li;
    }));
  }

  /**
   * Niente da proporre: { title, text, action }, cioè perché, e che cosa fare al posto della proposta (vedi fallback in
   * js/suggest.js). `list` è la lista da cui vengono le proposte, o null; `others` dice se da fare adesso, in tutte le
   * liste, c'è qualcosa.
   */
  function noneWords(fallback, list, others) {
    const kind = fallback ? fallback.kind : 'rest';
    let title = PAUSE;
    let text = 'Per adesso non c\'è niente da fare: goditi una pausa.';
    let action = null;
    if (kind === 'exhausted') {
      title = 'Le hai viste tutte';
      text = 'Non ci sono altre proposte ' + (list ? 'in «' + list.name + '» ' : '') + 'con questo tempo e questa energia.';
      action = { label: 'Ricomincia', run: () => { excluded = []; updateSuggestion(); } };
    } else if (kind === 'more-time') {
      const minutes = fallback.minutes;
      const label = minutes === null ? '120 minuti o più' : SG.minutesLabel(minutes);
      title = 'Hai più tempo?';
      text = 'Con ' + label + ' c\'è «' + fallback.task.title + '» (' + utils.formatDuration(fallback.task.duration) + ').';
      action = { label: 'Ho ' + label, run: () => saveChoice({ minutes }) };
    } else if (fallback && fallback.task) {
      text = 'Con questa energia non c\'è niente di adatto. La più breve è «' + fallback.task.title + '» (' +
        utils.formatDuration(fallback.task.duration) + ', energia ' + T.ENERGY[fallback.task.energy].label.toLowerCase() + ').';
      const id = fallback.task.id;
      action = { label: 'Proponimela lo stesso', run: () => { forced = id; updateSuggestion(); } };
    } else if (list && others) {
      title = 'In «' + list.name + '» niente, per adesso';
      text = 'Nelle altre liste c\'è qualcosa da fare.';
      action = { label: 'Guarda in tutte le liste', run: () => lookEverywhere(true) };
    }
    return { title, text, action };
  }

  function showNoProposal(fallback, list, others) {
    const { title, text, action } = noneWords(fallback, list, others);
    els.suggestNoneTitle.textContent = title;
    els.suggestNoneText.textContent = text;
    els.suggestNoneAction.hidden = !action;
    els.suggestNoneAction.textContent = action ? action.label : '';
    noneAction = action ? action.run : null;
  }

  function onStartFromSuggestion() {
    const task = shownProposal;
    if (!task) return;
    unlockAudio(); // dentro il tocco: altrimenti iPhone non lascia suonare alla fine
    ctx.closeSheet(els.suggestSheet);
    startFocus(task.id);
  }

  /** «Fatto»: il foglio si chiude e l'attività si completa come con la spunta, con punti e «Annulla». */
  function onDoneFromSuggestion() {
    const task = shownProposal;
    if (!task) return;
    ctx.closeSheet(els.suggestSheet);
    ctx.completeTask(task.id, { delay: M.ms('exit') });
  }

  function onNextSuggestion() {
    if (shownProposal) excluded.push(shownProposal.id);
    first = null;
    firstReason = null;
    forced = null;
    updateSuggestion();
  }

  /* ---------- Per l'assistente (js/ui-assistant.js) ---------- */

  /**
   * La proposta dell'IA (già controllata: è tra le candidate) diventa quella del foglio, con il suo motivo. L'IA guarda
   * tutte le liste: se la sua è fuori da quella scelta, da lì in poi lo fa anche il foglio.
   */
  function showSuggested({ taskId, reason = null }) {
    const task = ctx.getState().tasks.find(item => item.id === taskId);
    if (task && !L.isShown(task, ctx.proposalList())) everywhere = true;
    first = taskId;
    firstReason = reason;
    forced = null;
    updateSuggestion();
  }

  /** Tempo ed energia detti all'assistente: `use` vale per la proposta di adesso, `save` va nelle preferenze. */
  function setSessionChoice(use, save) {
    ctx.setPrefs({ suggest: { ...ctx.getPrefs().suggest, ...save } });
    saidChoice = { minutes: use.minutes, energy: use.energy };
    asked = true;
    first = null;
    firstReason = null;
    forced = null;
    syncChoice();
    updateSuggestion();
  }

  /**
   * La proposta delle regole per la striscia: { title, task, reason }, con l'ultima scelta salvata, dalla lista scelta e senza
   * caso, così è sempre la stessa. Se non ce n'è una `task` è null e il titolo è una pausa; con una lista scelta è quello
   * che poi dice il foglio, perché una lista ha poche attività e le altre possono averne.
   */
  function ruleProposal() {
    const { tasks } = ctx.getState();
    const now = Date.now();
    const today = utils.todayISO(now);
    const list = ctx.proposalList();
    const { minutes, energy } = ctx.getPrefs().suggest;
    const { best, fallback } = SG.suggest(tasks, { minutes, energy, today, now, list, random: () => 0.5 });
    if (best) return { title: best.task.title, task: best.task, reason: best.reason };
    return { title: list ? noneWords(fallback, list, SG.countNow(tasks, today, now) > 0).title : PAUSE, task: null, reason: null };
  }

  /** Dopo una modifica fatta dall'assistente con il foglio aperto: la proposta si ricalcola. */
  function refreshSuggestion() {
    if (els.suggestSheet.open) updateSuggestion();
  }

  const isSuggestOpen = () => els.suggestSheet.open;
  const setSuggestTitle = text => { els.suggestHeading.textContent = text; };

  /* ---------- Focus a tutto schermo ---------- */

  let session = null;   // focus in corso (Aura.focus): { taskId, startedAt, durationMs, pausedAt, pausedTotalMs… }
  let ticker = null;
  let wakeLock = null;
  let wakeRequest = null;
  let audio = null;
  let ended = false;    // la fine del tempo è già stata segnalata (suono, vibrazione)
  let rested = false;   // e così la fine della pausa scelta (P-013, passo 13.4)
  const shown = {};     // testi già scritti nel foglio: si riscrive solo ciò che cambia
  const pauseHint = document.createElement('span'); // dopo «In pausa», per il lettore dello schermo: le durate vengono prima di «Riprendi»

  const taskOf = current => (current ? ctx.getState().tasks.find(task => task.id === current.taskId) || null : null);

  /** «Inizia focus» (nella proposta di «Cosa faccio adesso?» o nel foglio di un'attività): una sessione per volta. Va chiamata dentro il tocco (sblocca l'audio). */
  function startFocus(id) {
    const task = ctx.getState().tasks.find(item => item.id === id);
    if (!task || task.done) return;
    unlockAudio();
    if (session && session.taskId === id) {
      openFocusSheet();
      return;
    }
    // Un'altra attività: la sessione di prima si chiude, e i suoi minuti restano.
    if (session) recordMinutes(endSession());
    session = F.start(task, Date.now());
    ended = false;
    rested = false;
    persist();
    openFocusSheet();
  }

  /**
   * Salva la sessione (o la toglie, a sessione chiusa) e lo dice all'app. Con i promemoria attivi l'elenco va subito al
   * server, senza aspettare: chi inizia un focus spesso blocca il telefono un attimo dopo, e da lì i timer sono fermi.
   */
  function persist() {
    if (session) storage.saveFocus(session);
    else storage.clearFocus();
    ctx.onFocusChange();
  }

  function openFocusSheet() {
    if (!session) return;
    Object.keys(shown).forEach(key => { delete shown[key]; });
    renderFocus();
    ctx.setAutofocus(els.focusSheet, els.focusTitle);
    ctx.openSheet(els.focusSheet);
    syncStatic();
    syncRunning();
    checkEnds(); // finito (il tempo o la pausa) mentre Aura era chiusa: si mostra la fine
  }

  /**
   * Schermata ferma: se titolo, anello e comandi ci stanno tutti, nel foglio non c'è niente da scorrere. Su iPhone,
   * però, il dito che trascinava faceva scorrere la pagina rimasta dietro, e sul bordo si vedeva muoversi la sua barra
   * di scorrimento. Con .is-static il CSS toglie lo scorrimento con il dito (touch-action in style.css).
   * Se il contenuto non ci sta (telefono in orizzontale) la classe non c'è, e i comandi si raggiungono scorrendo.
   */
  function syncStatic() {
    const fits = els.focusSheet.open && F.fitsWithoutScroll(els.focusBox.scrollHeight, els.focusBox.clientHeight);
    els.focusSheet.classList.toggle('is-static', fits);
  }

  /** Scrive un testo solo se è cambiato (il tempo si aggiorna 4 volte al secondo). */
  function write(key, el, text) {
    if (shown[key] === text) return;
    shown[key] = text;
    el.textContent = text;
  }

  function renderFocus() {
    if (!session) return;
    const now = Date.now();
    const task = taskOf(session);
    const phase = F.phase(session, now);
    const finished = phase === 'done';
    const paused = F.isPaused(session);

    write('title', els.focusTitle, task ? task.title : '');
    write('meta', els.focusMeta, task ? utils.formatDuration(task.duration) + ' · energia ' + T.ENERGY[task.energy].label.toLowerCase() : '');
    renderOffer(phase, now);
    renderStep(task);
    renderDial(phase, now);
    write('toggle', els.focusToggleText, paused ? 'Riprendi' : 'Pausa');
    write('complete', els.focusCompleteText, finished ? 'Completata' : 'Completa');
    // Nella pausa scelta «+5 min» allunga la pausa: è lei che il cerchio conta. Lo dice il nome per il lettore dello schermo
    write('extend', els.focusExtendMore, phase === 'break' || phase === 'back' ? ' di pausa' : '');
    if (shown.icon !== String(paused)) {
      shown.icon = String(paused);
      els.focusToggleIcon.setAttribute('href', paused ? '#i-play' : '#i-pause');
    }
    els.focusToggle.hidden = finished;
    els.focusSheet.classList.toggle('is-paused', paused && !finished);
    els.focusSheet.classList.toggle('is-choosing', phase === 'pause');
    els.focusSheet.classList.toggle('is-break', phase === 'break');
    els.focusSheet.classList.toggle('is-finished', finished);
  }

  /**
   * Il cerchio: il tempo e le righe sopra e sotto. Mentre il focus va, e quando è finito, conta il focus. In pausa (P-013,
   * passo 13.4) al posto del tempo ci sono le tre durate, e quello che manca sta nella riga sotto; scelta una durata, il
   * cerchio conta la pausa, di un altro colore. Finita la pausa torna il tempo del focus, fermo finché non si tocca
   * «Riprendi».
   */
  function renderDial(phase, now) {
    const resting = phase === 'break';
    const left = resting ? F.breakLeftMs(session, now) : F.remainingMs(session, now);
    const clock = F.clockLabel(left);
    if (shown.dial !== phase + clock) {
      shown.dial = phase + clock;
      write('clock', els.focusClock, clock);
      els.focusClock.classList.toggle('focus__clock--hours', F.clockHasHours(clock)); // «1:30:00» respira nel cerchio
      // L'anello si accorcia a scatti, una volta al secondo, senza transizioni.
      els.focusArc.style.strokeDashoffset = String(RING * (1 - left / (resting ? session.breakMs : session.durationMs)));
      // L'aurora sale con il tempo del focus: passi di un decimo di punto percentuale, che a occhio non si vedono.
      const rise = F.auroraRise(F.remainingMs(session, now), session.durationMs);
      if (shown.rise !== rise) {
        shown.rise = rise;
        els.auroraRise.style.transform = 'translateY(' + rise + '%)';
      }
    }
    let state = 'Fino alle ' + utils.formatTime(new Date((resting ? F.breakEndsAt(session) : F.endsAt(session)) || now));
    if (phase === 'done') state = 'Tempo finito ✨';
    else if (phase === 'back') state = 'Pausa finita';
    else if (phase === 'pause') state = 'Mancano ' + clock;
    write('state', els.focusState, state);
    if (shown.phase === phase) return;
    const before = shown.phase;
    shown.phase = phase;
    const choosing = phase === 'pause';
    els.focusPaused.textContent = choosing || resting ? 'In pausa' : '';
    if (choosing) els.focusPaused.append(pauseHint);
    els.focusClock.hidden = choosing;
    els.focusBreaks.hidden = !choosing;
    // Le durate e il tempo si danno il cambio con una dissolvenza (niente, con «Riduci movimento»)
    if (before && (choosing || before === 'pause' || before === 'break')) M.slideIn(choosing ? els.focusBreaks : els.focusClock, 0);
  }

  /**
   * La proposta di una pausa (Aura.focus.offerBreak), al posto dei dati sotto il titolo: non ferma niente e non fa rumore,
   * e dopo cinque minuti se ne va da sola.
   */
  function renderOffer(phase, now) {
    const minutes = phase === 'run' ? F.offerBreak(session, now) : 0;
    if (shown.offer === minutes) return;
    const changed = shown.offer !== undefined;
    const hadFocus = document.activeElement === els.focusOffer;
    shown.offer = minutes;
    els.focusMeta.hidden = Boolean(minutes);
    els.focusOffer.hidden = !minutes;
    if (minutes) els.focusOffer.textContent = utils.formatDuration(minutes) + ' di fila: pausa?';
    if (changed) M.slideIn(minutes ? els.focusOffer : els.focusMeta, 0);
    if (hadFocus && !minutes) els.focusToggle.focus({ preventScroll: true });
  }

  /**
   * La riga sotto il titolo (Aura.focus.headRow). Con dei passi (P-009, passo 9.2) è quello da fare, «Passo 2 di 5» e il suo
   * titolo, con il cerchio che lo segna fatto; con tutti i passi fatti resta «Tutti i passi fatti», senza cerchio. Senza
   * passi è la nota (P-010, passo 10.3), «Nota» e la sua prima riga. L'icona della nota c'è ogni volta che l'attività ne ha
   * una. Il testo apre il foglio «Passi», con la nota intera e i passi, dove si toglie una spunta data per sbaglio. Quello
   * che cambia entra con una dissolvenza (niente, con «Riduci movimento»).
   */
  function renderStep(task) {
    const row = F.headRow(task);
    const key = row ? [row.kind, row.step ? row.step.id : '', row.label, row.text].join('|') : '';
    const noted = Boolean(row) && row.note;
    if (shown.step === key && shown.noted === noted) return;
    const changed = Boolean(shown.step) && Boolean(key) && shown.step !== key; // l'icona da sola compare senza muovere il testo
    shown.step = key;
    shown.noted = noted;
    els.focusStep.hidden = !row;
    els.focusStep.classList.toggle('focus__step--note', Boolean(row) && row.kind === 'note');
    els.focusSheet.classList.toggle('has-step', Boolean(row)); // sugli schermi bassi l'anello lascia il posto (style.css)
    if (!row) return;
    els.focusStepCheck.hidden = !row.step;
    if (row.step) els.focusStepCheck.setAttribute('aria-label', 'Segna fatto: ' + row.step.title);
    els.focusStepCount.textContent = row.label;
    els.focusStepTitle.textContent = row.text;
    els.focusStepNote.hidden = !noted;
    els.focusStepNoted.hidden = !noted || row.kind === 'note'; // «con una nota», per il lettore dello schermo
    if (changed) M.slideIn(els.focusStepOpen, 8);
  }

  /** Il cerchio: il passo di adesso è fatto (si salva subito, app.js checkStep). Dopo l'ultimo il fuoco va sul testo. */
  function checkCurrentStep() {
    const task = taskOf(session);
    const current = task ? ST.next(task) : null;
    if (!current) return;
    const hadFocus = document.activeElement === els.focusStepCheck;
    ctx.checkStep(task.id, current.step.id, true, els.focusSheet);
    renderFocus();
    if (hadFocus && els.focusStepCheck.hidden) els.focusStepOpen.focus({ preventScroll: true });
  }

  /**
   * Decide se il tempo va aggiornato, se lo schermo va tenuto acceso, se l'aurora scorre e se i suoni suonano. La pausa scelta
   * conta con lo schermo acceso, altrimenti il suono alla fine non si sentirebbe mai; l'aurora e i suoni invece sono del focus.
   */
  function syncRunning() {
    const visible = els.focusSheet.open && !els.focusSheet.classList.contains('is-closing') && !document.hidden;
    const phase = session && visible ? F.phase(session, Date.now()) : null;
    const running = phase === 'run';
    if (running || phase === 'break') {
      if (!ticker) ticker = setInterval(tick, TICK_MS);
      requestWakeLock();
    } else {
      clearInterval(ticker);
      ticker = null;
      releaseWakeLock();
    }
    const breathe = running && M.canAnimate() && breathFits !== false;
    els.focusSheet.classList.toggle('is-breathing', breathe);
    if (breathe) watchBreath();
    if (ctx.onRunning) ctx.onRunning(running); // i suoni del focus suonano solo mentre conta il tempo
  }

  let breathFits = null; // null = da misurare; false = l'aurora pesa troppo qui, e resta ferma
  let breathTimer = 0;

  /**
   * Misura una volta sola se il dispositivo regge l'aurora che scorre: conta i fotogrammi lenti a regime, dopo
   * l'apertura del foglio. Un fotogramma lungo isolato (pagina tornata dallo sfondo) non conta: serve la maggioranza.
   */
  function watchBreath() {
    if (breathFits !== null || breathTimer) return;
    breathTimer = setTimeout(() => {
      let last = 0;
      let count = 0;
      let slow = 0;
      const tick = now => {
        if (!els.focusSheet.classList.contains('is-breathing')) { // fermato nel frattempo: si misura la prossima volta
          breathTimer = 0;
          return;
        }
        if (last) {
          count++;
          if (now - last > BREATH.slowMs) slow++;
        }
        last = now;
        if (count < BREATH.frames) {
          requestAnimationFrame(tick);
          return;
        }
        breathTimer = 0;
        breathFits = slow <= BREATH.frames / 2;
        if (!breathFits) syncRunning();
      };
      requestAnimationFrame(tick);
    }, BREATH.warmupMs);
  }

  function tick() {
    if (!session) return;
    renderFocus();
    checkEnds();
  }

  /** Se è finito il tempo del focus, o la pausa scelta, lo si segnala. */
  function checkEnds() {
    const phase = F.phase(session, Date.now());
    if (phase === 'done') onTimeUp();
    else if (phase === 'back') onBreakOver();
  }

  /** Fine del tempo: suono e vibrazione (una volta sola), poi «Completata» oppure «+5 min». */
  function onTimeUp() {
    if (!session) return;
    renderFocus();
    if (!ended) {
      ended = true;
      const late = Date.now() - F.endsAt(session);
      if (late < LATE_CHIME_MS && !document.hidden) {
        chime();
        ctx.vibrate(VIBRATION);
        M.flash(els.auroraBloom, 'is-blooming'); // l'aurora si apre in un bagliore, una volta sola
      }
      if (els.focusSheet.open) els.focusComplete.focus({ preventScroll: true });
      // La fine si vede qui: la notifica della fine, se il server non l'ha ancora mandata, non serve più (e se è già
      // arrivata, l'app la toglie)
      ctx.onFocusChange();
    }
    syncRunning();
  }

  /** Fine della pausa scelta: due note e la vibrazione, una volta sola. Il tempo resta fermo: riparte solo con «Riprendi». */
  function onBreakOver() {
    renderFocus();
    if (!rested) {
      rested = true;
      const late = Date.now() - F.breakEndsAt(session);
      if (late < LATE_CHIME_MS && !document.hidden) {
        chime(BREAK_CHIME);
        ctx.vibrate(VIBRATION);
      }
      if (els.focusSheet.open) els.focusToggle.focus({ preventScroll: true });
      ctx.onFocusChange(); // come alla fine del tempo: la notifica non serve più, e se è già arrivata si toglie
    }
    syncRunning();
  }

  function togglePause() {
    if (!session) return;
    const now = Date.now();
    if (F.isFinished(session, now)) return;
    session = F.isPaused(session) ? F.resume(session, now) : F.pause(session, now);
    persist(); // in pausa la notifica della fine si toglie; con «Riprendi» torna, con la fine nuova
    renderFocus();
    syncRunning();
  }

  /** «5 min», in pausa: la pausa conta da adesso, e con i promemoria attivi la sua fine va al server. */
  function chooseBreak(minutes) {
    if (!session || F.phase(session, Date.now()) !== 'pause') return;
    session = F.startBreak(session, Date.now(), minutes);
    rested = false;
    persist();
    renderFocus();
    els.focusToggle.focus({ preventScroll: true }); // le tre durate se ne vanno: il fuoco della tastiera va su «Riprendi»
    syncRunning();
  }

  /** «25 min di fila: pausa?», toccata: come «Pausa», con il fuoco della tastiera sulla prima durata. */
  function acceptOffer() {
    if (!session || F.phase(session, Date.now()) !== 'run') return;
    togglePause();
    els.focusBreaks.querySelector('button').focus({ preventScroll: true });
  }

  /** «+5 min» allunga quello che il cerchio conta: il focus, oppure la pausa scelta (anche finita: altri 5 minuti da adesso). */
  function extendFocus() {
    if (!session) return;
    unlockAudio();
    const now = Date.now();
    session = F.breakEndsAt(session) === null ? F.extend(session, now) : F.extendBreak(session, now);
    ended = false;
    rested = false;
    persist(); // la fine si sposta di 5 minuti, e la notifica con lei
    renderFocus();
    syncRunning();
  }

  /** Chiude la sessione: { minutes, day } da registrare e la sessione di prima (per «Annulla»). */
  function endSession() {
    const previous = session;
    const result = F.sessionResult(previous, Date.now());
    session = null;
    ended = false;
    rested = false;
    persist(); // niente più notifica della fine
    syncRunning();
    return { ...result, previous };
  }

  /**
   * Registra i minuti di una sessione chiusa (un focus nel registro, Aura.focus.addMinutes). Restituisce
   * { applied, entry, challenge }: quanti minuti sono entrati davvero, il focus registrato (per «Annulla», che lo toglie
   * per id; null senza minuti) e il risultato di Aura.challenges.refresh, con la sfida del focus se l'hanno fatta questi
   * minuti (per l'avviso; null senza minuti).
   */
  function recordMinutes(result) {
    const none = { applied: 0, entry: null, challenge: null };
    if (!result.minutes) return none;
    const state = ctx.getState();
    const { stats, entry } = F.addMinutes(state.stats, result.day, result.minutes);
    if (!entry) return none;
    const challenge = C.refresh(stats, state.tasks, Date.now());
    ctx.commit(state.tasks, challenge.stats);
    return { applied: entry.minutes, entry, challenge };
  }

  /** «Esci», Esc o «indietro»: la sessione si chiude e i minuti restano. «Annulla» la riapre com'era. */
  function exitFocus() {
    if (!session) {
      ctx.closeSheet(els.focusSheet);
      return;
    }
    const result = endSession();
    ctx.closeSheet(els.focusSheet);
    const { applied, entry, challenge } = recordMinutes(result);
    // «Focus terminato · 25 min · 🎯 Sfida fatta +10»: la sfida del focus fatta adesso, con i suoi punti
    const gained = C.gainedText(challenge);
    let message = applied ? 'Focus terminato · ' + utils.formatDuration(applied) : 'Focus terminato';
    if (gained) message += ' · ' + gained + ' +' + challenge.points;
    ctx.showToast(message, {
      action: 'Annulla',
      onAction: () => undoExit(result.previous, entry)
    });
  }

  /** «Annulla» dopo «Esci»: il focus registrato (`entry`, oppure null) esce dal registro e la sessione riprende com'era. */
  function undoExit(previous, entry) {
    const task = taskOf(previous);
    if (session || !task || task.done) return; // nel frattempo è cambiato qualcosa: non si torna indietro
    if (entry) {
      const state = ctx.getState();
      ctx.commit(state.tasks, F.removeMinutes(state.stats, entry.id));
    }
    session = previous;
    ended = false;
    rested = false;
    persist();
    openFocusSheet();
  }

  /** «Completa» (o «Completata» a tempo finito): l'attività si completa con i suoi punti e i minuti di focus. */
  function completeFocus() {
    if (!session) return;
    const result = endSession();
    ctx.closeSheet(els.focusSheet);
    const done = ctx.completeTask(result.previous.taskId, { delay: M.ms('exit'), focus: { minutes: result.minutes, day: result.day } });
    if (!done) recordMinutes(result); // già completata altrove: restano i minuti
  }

  /** Dopo ogni modifica dei dati: se l'attività del focus è stata completata o eliminata, la sessione si chiude. */
  function sync() {
    if (!session) return;
    const task = taskOf(session);
    if (task && !task.done) {
      if (els.focusSheet.open) renderFocus();
      return;
    }
    const result = endSession();
    if (els.focusSheet.open) ctx.closeSheet(els.focusSheet);
    recordMinutes(result);
  }

  /** All'avvio: un focus rimasto aperto riprende (anche dopo aver ricaricato la pagina). */
  function resume() {
    session = storage.loadFocus();
    if (!session) return;
    const task = taskOf(session);
    if (!task || task.done) {
      recordMinutes(endSession());
      return;
    }
    openFocusSheet();
  }

  /* ---------- Schermo acceso e suono di fine ---------- */

  function requestWakeLock() {
    if (wakeLock || wakeRequest || !('wakeLock' in navigator) || document.hidden) return;
    wakeRequest = navigator.wakeLock.request('screen').then(lock => {
      wakeRequest = null;
      // Nel frattempo il focus si è fermato: lo schermo non serve più acceso.
      if (!ticker) {
        lock.release().catch(() => {});
        return;
      }
      wakeLock = lock;
      lock.addEventListener('release', () => { if (wakeLock === lock) wakeLock = null; });
    }, () => {
      wakeRequest = null; // non permesso (per esempio a batteria scarica): si continua lo stesso
    });
  }

  function releaseWakeLock() {
    const lock = wakeLock;
    wakeLock = null;
    if (lock) lock.release().catch(() => {});
  }

  /**
   * Crea l'audio appena il dito tocca un pulsante che avvia il focus (pointerdown), prima del tocco vero e proprio.
   * Creare l'AudioContext costa (a freddo anche 200 ms): così il lavoro cade mentre il dito è ancora giù, e l'apertura
   * del focus non perde fotogrammi. Nasce "sospeso": lo sblocca unlockAudio(), dentro il tocco.
   */
  function prepareAudio() {
    const Context = window.AudioContext || window.webkitAudioContext;
    if (!Context || audio) return;
    try {
      audio = new Context();
    } catch (err) {
      audio = null;
    }
  }

  /**
   * Crea (se manca) e sblocca l'audio: va fatto dentro un tocco, altrimenti iPhone non lascia suonare dopo. Prima, i suoni
   * del focus scelgono il tipo di sessione audio (ctx.beforeAudio); dopo, se un suono aspettava, parte (ctx.onAudioUnlocked).
   */
  function unlockAudio() {
    const Context = window.AudioContext || window.webkitAudioContext;
    if (!Context) return;
    if (ctx.beforeAudio) ctx.beforeAudio();
    try {
      if (!audio) audio = new Context();
      resumeAudio();
      const silence = audio.createBufferSource(); // un suono vuoto: su iPhone apre l'uscita audio
      silence.buffer = audio.createBuffer(1, 1, 22050);
      silence.connect(audio.destination);
      silence.start(0);
    } catch (err) {
      audio = null; // niente audio: alla fine resta la scritta «Tempo finito»
      return;
    }
    if (ctx.onAudioUnlocked) ctx.onAudioUnlocked();
  }

  /**
   * Riprende l'audio se non sta suonando. Non basta «suspended»: su iPhone, dopo essere usciti e rientrati,
   * Safari può lasciarlo «interrupted» (WebKit bug 263627 e 273511), e allora resta muto finché non si chiama resume().
   */
  function resumeAudio() {
    if (audio.state !== 'running') audio.resume().catch(() => {});
  }

  /** Il suono di fine (CHIME), o quello di fine pausa (BREAK_CHIME). */
  function chime(sound = CHIME) {
    if (!audio) return;
    try {
      resumeAudio();
      const start = audio.currentTime + 0.05;
      sound.notes.forEach(([frequency, offset]) => {
        const oscillator = audio.createOscillator();
        const gain = audio.createGain();
        const at = start + offset;
        oscillator.type = 'sine';
        oscillator.frequency.value = frequency;
        gain.gain.setValueAtTime(0.0001, at);
        gain.gain.exponentialRampToValueAtTime(sound.volume, at + sound.attack);
        gain.gain.exponentialRampToValueAtTime(0.0001, at + sound.length);
        oscillator.connect(gain);
        gain.connect(audio.destination);
        oscillator.start(at);
        oscillator.stop(at + sound.length + 0.05);
      });
    } catch (err) {
      // Niente suono: resta la scritta nel cerchio, «Tempo finito» o «Pausa finita».
    }
  }

  /* ---------- Avvio ---------- */

  function init(context) {
    ctx = context;
    [
      'suggestSheet:suggest-sheet', 'suggestHeading:suggest-sheet-title', 'suggestMinutes:suggest-minutes', 'suggestSaid:suggest-said',
      'suggestAhead:suggest-ahead', 'suggestAheadText:suggest-ahead-text',
      'suggestOnly:suggest-only', 'suggestOnlyButton:suggest-only-button', 'suggestList:suggest-list', 'suggestListText:suggest-list-text',
      'suggestResult:suggest-result', 'suggestReason:suggest-reason', 'suggestTitle:suggest-title',
      'suggestWhen:suggest-when', 'suggestWhenText:suggest-when-text', 'suggestDuration:suggest-duration',
      'suggestEnergy:suggest-energy', 'suggestEnergyText:suggest-energy-text', 'suggestStart:suggest-start',
      'suggestDone:suggest-done', 'suggestNext:suggest-next', 'suggestAltsBox:suggest-alts-box', 'suggestAlts:suggest-alts',
      'suggestNone:suggest-none', 'suggestNoneTitle:suggest-none-title', 'suggestNoneText:suggest-none-text',
      'suggestNoneAction:suggest-none-action',
      'focusSheet:focus-sheet', 'focusTitle:focus-title', 'focusMeta:focus-meta', 'focusArc:focus-arc',
      'focusClock:focus-clock', 'focusState:focus-state', 'focusToggle:focus-toggle', 'focusToggleIcon:focus-toggle-icon',
      'focusPaused:focus-paused', 'focusBreaks:focus-breaks', 'focusOffer:focus-offer',
      'focusToggleText:focus-toggle-text', 'focusExtend:focus-extend', 'focusExtendMore:focus-extend-more', 'focusComplete:focus-complete',
      'focusCompleteText:focus-complete-text', 'focusExit:focus-exit', 'auroraRise:aurora-rise', 'auroraBloom:aurora-bloom',
      'focusStep:focus-step', 'focusStepCheck:focus-step-check', 'focusStepOpen:focus-step-open',
      'focusStepCount:focus-step-count', 'focusStepTitle:focus-step-title',
      'focusStepNote:focus-step-note', 'focusStepNoted:focus-step-noted'
    ].forEach(pair => {
      const [key, id] = pair.split(':');
      els[key] = byId(id);
    });
    els.focusBox = els.focusSheet.querySelector('.focus'); // il contenitore che scorre quando lo schermo è troppo basso
    pauseHint.className = 'sr-only';
    pauseHint.textContent = '. Se vuoi, scegli quanto dura.';

    ctx.setupSheet(els.suggestSheet);
    // Il focus non si chiude toccando fuori (è a tutto schermo): Esc e «indietro» valgono «Esci». Con il menu «Suono»
    // aperto, invece, chiudono il menu (ctx.onCancel lo chiude e risponde true).
    ctx.setupSheet(els.focusSheet, {
      onCancel: () => {
        if (ctx.onCancel && ctx.onCancel()) return;
        exitFocus();
      },
      backdropClose: false
    });

    els.suggestMinutes.addEventListener('click', event => {
      const chip = event.target.closest('[data-minutes]');
      if (chip) saveChoice({ minutes: chip.dataset.minutes === 'open' ? null : Number(chip.dataset.minutes) });
    });
    els.suggestSheet.addEventListener('change', event => {
      if (event.target.name === 'suggest-energy') saveChoice({ energy: event.target.value });
    });
    els.suggestOnlyButton.addEventListener('click', () => lookEverywhere(!everywhere));
    els.suggestStart.addEventListener('pointerdown', prepareAudio);
    els.suggestStart.addEventListener('click', onStartFromSuggestion);
    els.suggestDone.addEventListener('click', onDoneFromSuggestion);
    els.suggestNext.addEventListener('click', onNextSuggestion);
    els.suggestAlts.addEventListener('click', event => {
      const button = event.target.closest('.alt');
      if (!button) return;
      first = button.dataset.id;
      firstReason = null;
      updateSuggestion();
      els.suggestStart.focus({ preventScroll: true });
    });
    els.suggestNoneAction.addEventListener('click', () => { if (noneAction) noneAction(); });

    els.focusToggle.addEventListener('click', togglePause);
    els.focusBreaks.addEventListener('click', event => {
      const button = event.target.closest('[data-break]');
      if (button) chooseBreak(Number(button.dataset.break));
    });
    els.focusOffer.addEventListener('click', acceptOffer);
    els.focusExtend.addEventListener('click', extendFocus);
    els.focusComplete.addEventListener('click', completeFocus);
    els.focusExit.addEventListener('click', exitFocus);
    els.focusStepCheck.addEventListener('click', checkCurrentStep);
    els.focusStepOpen.addEventListener('click', () => { if (session) ctx.openSteps(session.taskId); });
    // Riaprendo Aura con un focus in corso l'audio non è sbloccato: basta un tocco qualsiasi nel foglio
    // (touchend e click: su iPhone l'inizio del tocco non vale come gesto per l'audio).
    els.focusSheet.addEventListener('touchend', unlockAudio, { passive: true });
    els.focusSheet.addEventListener('click', unlockAudio);
    els.focusSheet.addEventListener('close', syncRunning);
    // Le misure cambiano con lo schermo (rotazione, barre di Safari) e con il contenuto (titolo lungo, pulsanti a tempo
    // finito), e tornano a zero quando il foglio si chiude: ogni volta si ricontrolla se la schermata è ferma.
    if ('ResizeObserver' in window) {
      const sizes = new ResizeObserver(syncStatic);
      [els.focusBox, ...els.focusBox.children].forEach(el => sizes.observe(el));
    } else {
      window.addEventListener('resize', syncStatic);
    }

    // Al ritorno nell'app (o a schermo sbloccato) il tempo si ricalcola dagli istanti: i timer di iPhone erano fermi.
    document.addEventListener('visibilitychange', () => {
      if (!session) return;
      if (!document.hidden) {
        renderFocus();
        checkEnds();
      }
      syncRunning();
    });

    return {
      openSuggest, startFocus, prepareAudio, sync, resume,
      complete: completeFocus, // «Completa» nell'avviso «Tutti i passi fatti» (P-009, passo 9.2): come il «Completa» del focus
      getSession: () => session, // per i promemoria: la fine del focus va al server (Aura.reminders.focusReminder)
      // per i suoni del focus (js/ui-sound.js): l'audio, se c'è già, e il suo sblocco dentro un tocco
      getAudio: () => audio, unlockAudio,
      // per l'assistente
      showSuggested, setSessionChoice, ruleProposal, refreshSuggestion, tickSuggestion, isSuggestOpen, setSuggestTitle,
      currentChoice: () => ({ ...currentChoice(), strict: asked })
    };
  }

  Aura.focusUI = { init };
})(window.Aura = window.Aura || {});
