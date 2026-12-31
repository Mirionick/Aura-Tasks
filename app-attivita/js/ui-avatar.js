/*
 * Aura Tasks — il volto di Aura: la parte che tocca la pagina (specifica in docs/aura-volto.md).
 * Il volto accanto alla striscia di Focus («Cosa devo ricordarti?»), la presentazione e il tour «Ti mostro Aura» con il
 * consenso, la domanda della sera, «Eri in vacanza?», l'anno che finisce, la settimana scorsa proposta a inizio settimana, le
 * attività in ritardo da sistemare, e gli stati del volto (saluta, pensa, ascolta, parla) dove c'è: la riga di Focus, il foglio
 * «Aura» accanto alla frase, il tour e la fine di «Rimettiamoci in pari». In fondo a «Il tuo anno» il volto è fermo.
 * La logica sta in js/avatar.js. La striscia e il foglio «Aura» restano di js/ui-assistant.js: questo modulo gli dice
 * che cosa scrivere nella striscia (stripOverride) e riceve da lui i momenti in cui Aura pensa, ascolta e parla (face).
 * Le preferenze (campo avatar) si leggono e si scrivono con ctx.getPrefs e ctx.setPrefs. Al server non va niente.
 */
(function (Aura) {
  'use strict';

  const { utils, vacation: V, points: P, avatar: AV, suggest: SG, weeks: W, year: Y, catchUp: C, remote: R, motion: M } = Aura;

  const byId = id => document.getElementById(id);
  const els = {};
  let ctx = null;

  const LABELS = {
    remind: 'Aura: dimmi cosa devo ricordarti',
    add: 'Aura: aggiungi un\'attività',
    on: 'Assistente acceso',
    next: 'Avanti',
    done: 'Fine'
  };

  /* ---------- Stato ---------- */

  const avatarPrefs = () => ctx.getPrefs().avatar;
  const setAvatar = next => ctx.setPrefs({ avatar: next });
  const available = () => R.availability() === 'ok';
  const assistant = () => ctx.assistant();
  const active = () => assistant().isActive();

  let current = null; // che cosa dice la striscia in questa apertura: 'intro', 'evening', 'away', 'year', 'week', 'late' o null
  let pending = null; // il momento di questa apertura che non si è ancora visto: come `current`, oppure 'greet'
  let quiet = false;  // in questa apertura Aura si è presentata: la sera aspetta la prossima
  let since = null;   // il giorno in cui è cominciata la frase di `current` ('AAAA-MM-GG')
  let seenAt = null;  // quando si è vista (ms), o null

  /* ---------- Il volto: stati a tempo ---------- */

  const faces = {}; // 'strip', 'sheet', 'tour', 'catchup' → { el, state, timer, visible }

  /** La riga di Focus si vede davvero: scheda Focus aperta, riga mostrata e nessun foglio sopra. */
  function stripVisible() {
    return !els.row.hidden && els.row.getClientRects().length > 0 && !document.querySelector('dialog[open]');
  }

  /**
   * Accende uno stato del volto per il tempo che dura (Aura.avatar.duration, dai token di adesso). Mai con «Riduci
   * movimento», mai dove il volto non si vede, mai al posto di uno stato che non si interrompe (Aura.avatar.canReplace).
   * Il CSS ha ripetizioni finite; il timer toglie lo stato quando hanno finito.
   */
  function play(name, state, text) {
    const face = faces[name];
    if (!face || !M.canAnimate() || document.visibilityState !== 'visible' || !face.visible()) return;
    if (!AV.canReplace(face.state, state)) return;
    const ms = AV.duration(state, text, { aura: M.ms('aura'), mouth: M.ms('mouth') });
    if (!ms) return;
    clearTimeout(face.timer);
    if (face.state) {
      // Lo stesso stato, o uno nuovo sopra un altro: le animazioni ripartono dall'inizio.
      delete face.el.dataset.state;
      void face.el.offsetWidth;
    }
    face.state = state;
    face.el.dataset.state = state;
    face.timer = setTimeout(() => rest(name), ms + 50);
  }

  /** Il volto torna fermo; con `only` solo se sta facendo proprio quello (per esempio «pensa», finita l'attesa). */
  function rest(name, only) {
    const face = faces[name];
    if (!face || !face.state || (only && face.state !== only)) return;
    clearTimeout(face.timer);
    face.state = null;
    delete face.el.dataset.state;
  }

  function restAll() {
    Object.keys(faces).forEach(name => rest(name));
  }

  /** Dal foglio «Aura» e dalla striscia (js/ui-assistant.js): 'rest' spegne lo stato passato come terzo argomento. */
  function onFace(where, state, text) {
    if (state === 'rest') rest(where, text);
    else play(where, state, text);
  }

  /** Copia il disegno del volto della riga (alone e viso, senza id) in un altro posto: tour, foglio «Aura», «Sei in pari», «Il tuo anno». */
  function fillFace(target) {
    target.replaceChildren(...Array.from(els.face.children, child => child.cloneNode(true)));
  }

  /* ---------- Aperture: presentazione, sera, «Eri in vacanza?», anno che finisce, settimana scorsa, attività in ritardo, saluto ---------- */

  /** C'è un'attività al suo momento? Viene prima delle proposte: l'anno, la settimana scorsa e le attività in ritardo. */
  const busy = now => SG.hasOnTime(ctx.getState().tasks, utils.todayISO(now), now);

  /** Oggi è un giorno di vacanza (P-018, passo 18.3): di quelle in ritardo non si parla. */
  const isAway = today => V.current(V.listOf(ctx.getState().stats), today) !== null;

  /** Quante attività in ritardo da proporre: tutte, anche con una lista scelta. */
  const lateCount = now => (isAway(utils.todayISO(now)) ? 0 : C.overdue(ctx.getState().tasks, utils.todayISO(now)).length);

  /** Una proposta che non ha più senso: le attività in ritardo sono poche, i giorni vuoti sono già segnati. */
  function isGone(kind, now) {
    if (kind === 'late') return lateCount(now) < C.CATCHUP.propose;
    return kind === 'away' && P.gapOf(ctx.getState().stats, utils.todayISO(now)) === null;
  }

  /** Un'apertura (l'avvio, o il ritorno in Aura dopo 30 minuti): che cosa farà Aura quando la riga si vedrà. */
  function onOpening() {
    const now = Date.now();
    const today = utils.todayISO(now);
    const avatar = avatarPrefs();
    const { tasks, stats } = ctx.getState();
    const free = !busy(now);
    pending = AV.moment({
      avatar,
      active: active(),
      now,
      away: free && V.isDue(V.listOf(stats), P.gapOf(stats, today), avatar.awayOn, today),
      year: free && Y.isDue(stats, avatar.yearOn, today),
      week: free && W.isDue(stats, avatar.weekOn, today),
      late: free && !isAway(today) && C.isDue(tasks, avatar.lateOn, now)
    });
    current = pending === 'greet' ? null : pending;
    quiet = pending === 'intro';
    since = today;
    seenAt = null;
  }

  /**
   * Dopo mezzanotte, con l'app rimasta aperta, la domanda della sera di ieri non vale più (né quella non ancora vista), e
   * nemmeno le proposte, che lasciano il posto già dopo qualche minuto, a un'attività al suo momento, o quando non hanno più
   * senso (isGone). Se non si è ancora vista, torna all'apertura dopo.
   */
  function expire(now) {
    if (!current) return false;
    if (!AV.overrideStale({ kind: current, since, seenAt, now, busy: busy(now), gone: isGone(current, now) })) return false;
    if (pending === current) pending = null;
    current = null;
    return true;
  }

  /**
   * La riga di Focus potrebbe essersi appena vista (app.js la chiama a ogni disegno e alla chiusura di un foglio, questo
   * modulo al ritorno nella pagina, e ogni minuto con Focus aperta: così la sera arriva anche alle 18 a pagina ferma, e le
   * proposte se ne vanno da sole). La prima volta che si vede davvero, il momento dell'apertura si salva e il volto
   * saluta. Più tardi nella stessa apertura può arrivare la sera: la prima volta che la riga si vede dopo le 18.
   */
  function shown() {
    const now = Date.now();
    if (expire(now)) assistant().renderStrip();
    if (!stripVisible()) return;
    if (!pending && !current && !quiet && AV.eveningDue({ avatar: avatarPrefs(), active: active(), now })) {
      pending = 'evening';
      current = 'evening';
      since = utils.todayISO(now);
      assistant().renderStrip();
    }
    if (!pending) return;
    setAvatar(AV.markShown(avatarPrefs(), pending, now));
    pending = null;
    seenAt = now;
    play('strip', 'greet');
  }

  /**
   * Che cosa dice la striscia invece di «Cosa faccio adesso?»: la presentazione, «Eri in vacanza?», l'anno che finisce, la
   * settimana scorsa, le attività in ritardo (quante sono adesso), oppure la sera (se l'assistente e la sera sono accesi).
   */
  function stripOverride() {
    const now = Date.now();
    expire(now);
    if (current === 'intro' || current === 'away' || current === 'week') return { kind: current, ...AV.STRIP[current] };
    if (current === 'year') return { kind: 'year', ...Y.stripText(utils.todayISO(now)) };
    if (current === 'late') return { kind: 'late', ...C.stripText(lateCount(now)) };
    if (current === 'evening' && active() && avatarPrefs().evening) return { kind: 'evening', ...AV.STRIP.evening };
    return null;
  }

  /** Tocco sulla striscia mentre dice una frase di Aura: il tour, il foglio della proposta o la domanda della sera. Poi torna «Cosa faccio adesso?». */
  function onOverrideTap(kind) {
    if (pending) {
      setAvatar(AV.markShown(avatarPrefs(), pending, Date.now()));
      pending = null;
    }
    current = null;
    if (kind === 'intro') openTour();
    else if (kind === 'away') ctx.openVacation();
    else if (kind === 'year') ctx.openYear();
    else if (kind === 'week') ctx.openWeeks();
    else if (kind === 'late') ctx.openCatchUp();
    else openEvening();
    assistant().renderStrip();
  }

  /* ---------- Il tocco sul volto ---------- */

  /**
   * «Cosa devo ricordarti?» nel foglio «Aura», con il campo pronto (o il consenso). Senza il server, «Nuova attività».
   * Dopo che il volto è stato tenuto premuto per parlare (js/ui-voice.js) il foglio è già aperto e Aura ascolta: il clic
   * che segue il rilascio non fa niente.
   */
  function onAvatarTap() {
    if (assistant().voiceTookTap()) return;
    if (!available()) {
      ctx.openAddSheet('');
      return;
    }
    assistant().openWith({ say: AV.TEXTS.remind });
  }

  /* ---------- La sera ---------- */

  /** Il foglio «Aura» con «Com'è andata oggi?» e le tre risposte; sotto, il foglio di sempre. */
  function openEvening() {
    const li = document.createElement('li');
    li.className = 'ask ask--moods';
    const actions = document.createElement('div');
    actions.className = 'ask__actions';
    actions.setAttribute('role', 'group');
    actions.setAttribute('aria-label', AV.TEXTS.evening);
    AV.MOODS.forEach(mood => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'btn btn--small btn--soft';
      button.textContent = mood.label;
      // La risposta è fissa e non si salva; poi ciò che si scrive su domani passa dall'assistente, come ogni messaggio.
      button.addEventListener('click', () => {
        assistant().answer(AV.eveningReply(mood.id, utils.todayISO()) + '\n' + AV.TEXTS.tomorrow);
      });
      actions.appendChild(button);
    });
    li.appendChild(actions);
    assistant().openWith({ say: AV.TEXTS.evening, rows: [li] });
  }

  /* ---------- Tour ---------- */

  let steps = [];
  let index = 0;
  // Le schermate con le loro scelte al posto di «Avanti» (e senza «Salta» né il conto): il consenso e l'invito ad accedere.
  const ACTIONS = ['consent', 'account'];

  const stepSection = name => els.steps.find(section => section.dataset.step === name);

  /** Apre il tour dall'inizio: dalla striscia mentre Aura si presenta, o da «Rivedi il tour» nelle Impostazioni. */
  function openTour() {
    const prefs = avatarPrefs();
    if (!prefs.introAt) setAvatar(AV.markShown(prefs, 'intro', Date.now()));
    if (current === 'intro') {
      current = null;
      assistant().renderStrip();
    }
    const server = available();
    // L'invito ad accedere (passo 5b): con il server, senza l'accesso, se qui non si è scelto «Continua senza account»
    steps = AV.tourSteps({ consent: server && !active(), account: server && !ctx.getPrefs().withoutAccount && ctx.offerAccount() });
    els.tourServer.forEach(el => { el.hidden = !server; });
    els.tourLocal.forEach(el => { el.hidden = server; });
    els.tourVoice.forEach(el => { el.hidden = !(server && assistant().voiceCanRecord()); });
    const perms = ctx.getPrefs().assistant;
    els.autoAdd.checked = perms.autoAdd;
    els.autoEdit.checked = perms.autoEdit;
    showStep(0, 0);
    ctx.setAutofocus(els.tour, stepSection(steps[0]).querySelector('.tour__title'));
    ctx.openSheet(els.tour);
    play('tour', 'greet');
  }

  /** Mostra una schermata. `direction` (1 avanti, -1 indietro, 0 all'apertura) fa entrare il testo di lato. */
  function showStep(at, direction) {
    index = at;
    const name = steps[at];
    const action = ACTIONS.includes(name);
    const screens = steps.filter(step => !ACTIONS.includes(step)).length;
    els.steps.forEach(section => { section.hidden = section.dataset.step !== name; });
    els.count.textContent = action ? '' : (at + 1) + ' di ' + screens;
    els.skip.hidden = action;
    els.nav.hidden = action;
    els.back.hidden = at === 0;
    els.next.textContent = at === steps.length - 1 ? LABELS.done : LABELS.next;
    if (!direction) return;
    const section = stepSection(name);
    M.slideIn(section, direction * 24);
    section.querySelector('.tour__title').focus({ preventScroll: true });
    play('tour', 'talk', section.textContent);
  }

  function onNext() {
    if (index >= steps.length - 1) closeTour();
    else showStep(index + 1, 1);
  }

  function onBack() {
    if (index > 0) showStep(index - 1, -1);
  }

  /** «Salta»: alla prima schermata con una scelta (il consenso, l'invito ad accedere), se c'è; altrimenti il tour si chiude. */
  function onSkip() {
    const at = steps.findIndex((step, i) => i > index && ACTIONS.includes(step));
    if (at !== -1) showStep(at, 1);
    else closeTour();
  }

  function closeTour() {
    ctx.closeSheet(els.tour);
  }

  /** Dopo una scelta: la schermata dopo (l'invito ad accedere dopo il consenso), oppure il tour si chiude. */
  function afterChoice() {
    if (index < steps.length - 1) showStep(index + 1, 1);
    else closeTour();
  }

  /** «Attiva»: come il consenso del foglio «Aura», con i permessi scelti qui; poi la proposta all'apertura. */
  function onConsentOn() {
    assistant().consent({ autoAdd: els.autoAdd.checked, autoEdit: els.autoEdit.checked }, { propose: true });
    ctx.showToast(LABELS.on);
    afterChoice();
  }

  /** «Accedi con Google»: il foglio «Account» si apre e l'accesso parte (js/ui-account.js). */
  function onAccountIn() {
    closeTour();
    ctx.signIn();
  }

  /** «Continua senza account»: l'invito non torna più su questo dispositivo; l'accesso resta nelle Impostazioni. */
  function onAccountOut() {
    ctx.setPrefs({ withoutAccount: true });
    afterChoice();
  }

  /* ---------- Avvio ---------- */

  function init(context) {
    ctx = context;
    [
      'row:suggest-row', 'avatar:aura-avatar', 'face:aura-face', 'sayFace:assist-face', 'tour:tour-sheet',
      'tourFace:tour-face', 'skip:tour-skip', 'count:tour-count', 'nav:tour-nav', 'back:tour-back', 'next:tour-next',
      'consentText:tour-consent-text', 'autoAdd:tour-auto-add', 'autoEdit:tour-auto-edit',
      'consentOn:tour-consent-on', 'consentLater:tour-consent-later', 'sayLine:assist-line',
      'accountIn:tour-account-in', 'accountOut:tour-account-out', 'endFace:catchup-face', 'end:catchup-end', 'yearFace:year-face'
    ].forEach(pair => {
      const [key, id] = pair.split(':');
      els[key] = byId(id);
    });
    els.steps = Array.from(els.tour.querySelectorAll('.tour__step'));
    els.tourServer = Array.from(els.tour.querySelectorAll('[data-tour-server]'));
    els.tourLocal = Array.from(els.tour.querySelectorAll('[data-tour-local]'));
    els.tourVoice = Array.from(els.tour.querySelectorAll('[data-tour-voice]'));

    fillFace(els.sayFace);
    fillFace(els.tourFace);
    fillFace(els.endFace);
    fillFace(els.yearFace);
    faces.strip = { el: els.face, state: null, timer: 0, visible: stripVisible };
    faces.sheet = { el: els.sayFace, state: null, timer: 0, visible: () => assistant().sheetOpen() && !els.sayLine.hidden };
    faces.tour = { el: els.tourFace, state: null, timer: 0, visible: () => els.tour.open };
    faces.catchup = { el: els.endFace, state: null, timer: 0, visible: () => !els.end.hidden };

    // La frase del consenso è una sola: quella del foglio «Aura».
    els.consentText.textContent = assistant().consentText();
    els.avatar.setAttribute('aria-label', available() ? LABELS.remind : LABELS.add);

    ctx.setupSheet(els.tour);
    els.avatar.addEventListener('click', onAvatarTap);
    els.skip.addEventListener('click', onSkip);
    els.next.addEventListener('click', onNext);
    els.back.addEventListener('click', onBack);
    els.consentOn.addEventListener('click', onConsentOn);
    els.consentLater.addEventListener('click', afterChoice);
    els.accountIn.addEventListener('click', onAccountIn);
    els.accountOut.addEventListener('click', onAccountOut);
    els.tour.addEventListener('close', () => rest('tour'));
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') shown();
      else restAll(); // con la pagina nascosta il volto si ferma
    });

    onOpening(); // l'avvio è un'apertura; il ritorno dopo 30 minuti lo dice js/ui-assistant.js (ctx.onOpening)
    // write: «/» sul computer (P-007, passo 7.3), come il tocco sul volto
    return { shown, stripOverride, onOverrideTap, onOpening, openTour, face: onFace, write: onAvatarTap };
  }

  Aura.avatarUI = { init };
})(window.Aura = window.Aura || {});
