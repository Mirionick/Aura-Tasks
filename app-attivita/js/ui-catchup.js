/*
 * Aura Tasks — il foglio «Rimettiamoci in pari» (P-014, passo 14.2; specifica in docs/in-pari.md): le attività in ritardo, una
 * alla volta, ognuna con un tocco. Si apre da «Sistemale», accanto a «In ritardo» (il pulsante lo fa button(), lo mette app.js),
 * e dalla striscia di Focus, quando Aura lo propone (js/ui-avatar.js).
 * Ogni risposta si salva subito: chiudendo il foglio a metà, quelle già date restano. La logica sta in js/catchup.js e il
 * calendario di «Altro giorno» è quello dell'Agenda; con init(), app.js passa lo stato, il salvataggio, «Già fatta» (che dà i
 * punti, come la spunta) e i fogli.
 */
(function (Aura) {
  'use strict';

  const { utils, repeat: RP, lists: LS, note: NT, agenda: A, organize: O, catchUp: C, agendaUI: AgendaUI, motion: M } = Aura;

  const byId = id => document.getElementById(id);
  const SLIDE = 24;  // px da cui entra l'attività che segue
  const PAUSE = 350; // ms: il secondo tocco di un doppio tocco non risponde all'attività dopo
  const SWIPE = { min: 40, ratio: 1.3, clickMs: 400 }; // di lato si cambia mese, come nel calendario dell'Agenda
  const KEY_STEPS = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }; // e così le frecce tra i giorni
  const TEXTS = {
    title: 'Rimettiamoci in pari',
    end: 'Sei in pari',
    stop: 'Puoi fermarti quando vuoi.',
    when: 'Quando la fai?',
    day: 'Quale giorno?',
    kept: 'è cambiata nel frattempo e resta com\'è'
  };

  let ctx = null;
  const els = {};
  let only = null;    // l'id della lista scelta quando si è aperto il foglio, o null: le attività di tutte
  let queue = [];     // gli id delle attività, nell'ordine in cui si chiedono
  let answers = [];   // le risposte date, in ordine: [{ step, title }]
  let shownId = null; // l'attività che si vede; null alla fine
  let ended = false;  // «Sei in pari»: resta così finché non si torna indietro
  let month = null;   // il mese del calendario di «Altro giorno», 'AAAA-MM'; null quando non si vede
  let saving = false; // un salvataggio partito da qui: app.js ridisegna tutto, ma il foglio va avanti da solo
  let readyAt = 0;    // da quando vale il prossimo tocco (ms)
  let swipe = null;   // dove si è appoggiato il dito sul calendario: { x, y }
  let swipedAt = 0;   // quando è finito l'ultimo scorrimento: il clic che lo segue non sceglie un giorno

  // Adesso, in millisecondi: l'orologio di ctx.now() se c'è (i test), altrimenti quello vero
  const clock = () => (ctx.now ? ctx.now() : Date.now());
  const today = () => utils.todayISO(clock());
  const list = () => LS.find(ctx.getState().lists, only);
  const steps = () => answers.map(answer => answer.step);
  const isDisabled = button => button.getAttribute('aria-disabled') === 'true';
  // «·» non comincia mai una riga: resta attaccato alla parola di prima
  const glued = text => text.replace(/ · /g, '\u00a0· ');

  /* ---------- Il pulsante «Sistemale» ---------- */

  /** «Sistemale», accanto a «In ritardo», quando lì ci sono almeno due attività (`count`); altrimenti null. */
  function button(count) {
    if (count < C.CATCHUP.min) return null;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'catchup-btn';
    btn.textContent = 'Sistemale';
    btn.setAttribute('aria-haspopup', 'dialog');
    btn.setAttribute('aria-label', 'Sistemale: ' + count + ' attività in ritardo, una alla volta');
    return btn;
  }

  /* ---------- Disegno ---------- */

  /**
   * Le attività che aspettano una risposta, nell'ordine del foglio: la prima è quella che si vede. Quelle arrivate intanto,
   * per esempio da un altro dispositivo, vanno in fondo.
   */
  function waiting() {
    const late = C.overdue(ctx.getState().tasks, today(), list());
    late.forEach(task => { if (!queue.includes(task.id)) queue.push(task.id); });
    return queue.map(id => late.find(task => task.id === id)).filter(Boolean);
  }

  function draw() {
    const left = ended ? [] : waiting();
    const [task = null] = left;
    if (!task || task.id !== shownId) month = null; // il calendario era per un'altra attività
    ended = !task;
    shownId = task && task.id;
    els.title.textContent = ended ? TEXTS.end : TEXTS.title;
    els.ask.hidden = ended;
    els.end.hidden = !ended;
    if (task) drawTask(task, left.length);
    else drawEnd();
    drawFooter(left.length);
  }

  function drawTask(task, left) {
    const day = today();
    const { tasks, lists } = ctx.getState();
    const { position, total } = progress(left);
    els.count.textContent = position + ' di ' + total;
    els.fill.style.transform = 'scaleX(' + ((position - 1) / total).toFixed(4) + ')';

    els.task.textContent = task.title;
    const note = NT.firstLine(task.note);
    els.memo.hidden = !note;
    els.memoText.textContent = note;
    els.when.textContent = glued(C.whenText(task, day));
    els.duration.textContent = utils.formatDuration(task.duration);
    els.repeat.hidden = !task.repeat;
    els.repeatText.textContent = task.repeat ? RP.label(task.repeat) : '';
    const mine = LS.ofTask(lists, task);
    els.list.hidden = !mine;
    els.listName.textContent = mine ? mine.name : '';
    if (mine) els.list.dataset.color = mine.color;

    els.question.textContent = month ? TEXTS.day : TEXTS.when;
    els.answers.hidden = Boolean(month);
    els.cal.hidden = !month;
    if (month) {
      drawCalendar(tasks, day);
      return;
    }
    C.dayChoices(tasks, day).forEach(({ date, label, text }, i) => {
      els.days[i].dataset.date = date;
      els.days[i].setAttribute('aria-label', utils.capitalize(A.dayWords(date, day)) + ', ' + text); // "Sabato 19 dicembre, libero"
      write(els.days[i], label, text);
    });
    if (task.repeat) write(els.none, 'Salta questa volta', C.skipText(task, day));
    else write(els.none, 'Senza data', '');
  }

  /** Le due righe di un pulsante: che cosa fa e, sotto, un dettaglio. */
  function write(btn, label, note) {
    btn.querySelector('.catchup-answer__label').textContent = label;
    btn.querySelector('.catchup-answer__note').textContent = note;
  }

  /** A che punto si è, con le risposte date e le attività che aspettano: { position, total }. */
  function progress(left) {
    const given = C.answered(steps());
    return { position: given + 1, total: given + left };
  }

  /** Un mese da oggi in poi: gli stessi giorni dell'Agenda, con i puntini di quello che c'è già; quelli passati non si scelgono. */
  function drawCalendar(tasks, day) {
    const title = A.monthTitle(month);
    if (els.month.textContent !== title) els.month.textContent = title; // annunciato (aria-live) solo quando cambia
    els.prev.setAttribute('aria-disabled', String(month <= A.monthOf(day)));
    const focused = els.grid.contains(document.activeElement) ? document.activeElement.dataset.date : null;
    const cells = A.calendar(tasks, { mode: 'month', month, selected: null }, day).rows.flat();
    els.grid.replaceChildren(...cells.map(cell => {
      if (!cell) return AgendaUI.blankCell();
      const node = AgendaUI.dayButton(cell, day);
      node.removeAttribute('aria-pressed'); // qui un tocco sceglie il giorno e basta
      if (cell.isPast) node.setAttribute('aria-disabled', 'true');
      return node;
    }));
    // Con Tab si raggiunge un giorno solo, con le frecce gli altri; se il giorno con il fuoco è stato ridisegnato, resta lì
    const open = daysOf().filter(node => !isDisabled(node));
    const again = open.find(node => node.dataset.date === focused);
    if (open.length) (again || open[0]).tabIndex = 0;
    if (again) again.focus({ preventScroll: true });
  }

  const daysOf = () => Array.from(els.grid.querySelectorAll('.cal__day'));

  /** «Sei in pari»: come sono finite, quanto c'è da fare oggi e, se c'è qualcosa da mettere in fila, «Organizza la giornata». */
  function drawEnd() {
    const day = today();
    const { tasks } = ctx.getState();
    const praise = answers.map(({ step }) => step.praise).filter(Boolean).pop() || '';
    show(els.praise, glued(praise));
    show(els.sum, C.summaryText(steps(), day));
    show(els.today, C.todayText(tasks, day));
    show(els.elsewhere, list() ? C.elsewhereText(C.overdue(tasks, day).length, list()) : '');
  }

  function show(el, text) {
    el.textContent = text;
    el.hidden = !text;
  }

  function drawFooter(left) {
    const day = today();
    els.organize.hidden = !ended || !O.candidates(ctx.getState().tasks, day, day, ctx.focusTaskId()).length;
    els.back.hidden = ended && !answers.length; // finite tutte da un'altra parte: qui non c'è niente da annullare
    els.back.setAttribute('aria-disabled', String(!answers.length && !month)); // resta toccabile: il fuoco non si perde
    els.all.hidden = ended || Boolean(month) || left < C.CATCHUP.min;
    els.all.textContent = 'Tutte a oggi\u00a0(' + left + ')';
    els.done.hidden = !ended;
  }

  /** La riga sotto la barra: "Per domani · Comprare il latte", oppure, all'inizio, che ci si può fermare. Il titolo sta in fondo: se non ci sta tutta, si accorcia lui. */
  function drawLast({ title, text }) {
    els.last.textContent = utils.capitalize(text) + (title ? ' · ' + title : '');
  }

  /** L'ultima risposta in parole: { title, text }; la festa di «Già fatta» (un traguardo, un livello…) dice già tutto da sola. */
  function wordsOf({ step, title }) {
    if (step.praise) return { title: '', text: step.praise };
    return { title: step.kind === 'all' ? '' : title, text: C.answerText(step, today()) };
  }

  /* ---------- Le risposte ---------- */

  /** L'attività che si vede, se aspetta ancora; null se nel frattempo è cambiata. */
  const current = () => (ended ? null : waiting().find(task => task.id === shownId) || null);

  /** Salva da qui: app.js ridisegna tutto e chiama refresh(), che intanto aspetta. */
  function save(act) {
    saving = true;
    try {
      return act();
    } finally {
      saving = false;
    }
  }

  /** Una risposta all'attività che si vede. `act(tasks, id)` è una di quelle di js/catchup.js: { tasks, step }. */
  function give(act) {
    const task = current();
    if (!task) return;
    const { tasks, step } = act(ctx.getState().tasks, task.id);
    if (!step) return;
    save(() => ctx.commit(tasks));
    went(step, task.title);
  }

  /** «Già fatta»: completa come la spunta, con i punti (ctx.complete); `from` è il pulsante, da cui salgono i punti. */
  function giveDone(from) {
    const task = current();
    const done = task && save(() => ctx.complete(task.id, from.getBoundingClientRect()));
    if (done) went({ kind: 'done', changes: [], ...done }, task.title);
  }

  /** Dopo una risposta: l'attività che segue entra da destra, oppure è finita. */
  function went(step, title) {
    answers.push({ step, title });
    const fromCalendar = Boolean(month);
    month = null;
    move(1, wordsOf(answers[answers.length - 1]), step.kind === 'all'); // alla fine il conto c'è già
    if (!ended && fromCalendar) els.other.focus({ preventScroll: true }); // il giorno toccato non c'è più
  }

  /** «Indietro»: dal calendario torna alle risposte; altrimenti annulla l'ultima, e la sua attività torna a chiedere quando. */
  function onBack() {
    if (month) {
      closeCalendar();
      return;
    }
    if (!answers.length) return;
    const { step, title } = answers.pop();
    const state = ctx.getState();
    const back = undo(state, step);
    const kept = back.tasks === state.tasks; // intanto è stata completata, spostata o eliminata: resta com'è
    if (!kept) save(() => ctx.commit(back.tasks, back.stats));
    ended = false;
    const last = answers[answers.length - 1];
    move(-1, kept ? { title, text: TEXTS.kept } : last ? wordsOf(last) : { title: '', text: TEXTS.stop }, !kept);
  }

  /** `state` ({ tasks, stats }) senza la risposta `step`. */
  function undo(state, step) {
    if (step.kind === 'done') return ctx.uncomplete(state, step);
    return { tasks: C.revert(state.tasks, step).tasks, stats: state.stats };
  }

  /**
   * Va a quella dopo (`side` 1) o torna a quella di prima (-1), con le parole di che cosa è successo: nella riga sotto la barra
   * e, con quello che si vede adesso, al lettore di schermo. `quiet`: a voce solo quello che si vede.
   */
  function move(side, words, quiet = false) {
    const wasEnded = ended;
    readyAt = clock() + PAUSE;
    draw();
    drawLast(words);
    els.body.scrollTop = 0;
    say(quiet ? '' : (words.title ? words.title + ': ' : '') + words.text);
    M.slideIn(ended ? els.end : els.card, side * SLIDE);
    if (!ended || wasEnded) return;
    els.title.focus({ preventScroll: true }); // il pulsante toccato non c'è più
    ctx.greet();
  }

  /** Che cosa è successo (`before`) e che cosa si vede adesso, per il lettore di schermo. */
  function say(before) {
    const day = today();
    const left = ended ? [] : waiting();
    const now = left.length
      ? C.sayText(left[0], { ...progress(left.length), today: day, list: LS.ofTask(ctx.getState().lists, left[0]) })
      : [els.sum, els.today, els.elsewhere].map(el => el.textContent).filter(Boolean).join(' ');
    els.live.textContent = (before ? before + '. ' : '') + now;
  }

  function onAnswer(event) {
    const btn = event.target.closest('[data-answer]');
    if (!btn) return;
    const { answer, date } = btn.dataset;
    if (answer === 'day') give((tasks, id) => C.move(tasks, id, date, clock()));
    else if (answer === 'other') openCalendar();
    else if (answer === 'none') give((tasks, id) => (tasks.find(task => task.id === id).repeat ? C.skip(tasks, id, clock()) : C.move(tasks, id, null, clock())));
    else if (answer === 'remove') give((tasks, id) => C.remove(tasks, id));
    else giveDone(btn);
  }

  /** «Tutte a oggi»: quelle che aspettano ancora, tutte insieme. */
  function onAll() {
    const { tasks, step } = C.moveAll(ctx.getState().tasks, waiting().map(task => task.id), clock());
    if (!step) return;
    save(() => ctx.commit(tasks));
    went(step, '');
  }

  /* ---------- «Altro giorno» ---------- */

  function openCalendar() {
    if (!current()) return;
    month = A.monthOf(today());
    readyAt = clock() + PAUSE;
    draw();
    const first = els.grid.querySelector('.cal__day[tabindex="0"]');
    if (first) first.focus({ preventScroll: true });
    els.body.scrollTop = els.question.offsetTop; // su uno schermo basso il calendario starebbe più giù: si scorre quanto serve
    M.slideIn(els.cal, SLIDE);
  }

  function closeCalendar() {
    month = null;
    readyAt = clock() + PAUSE;
    draw();
    els.other.focus();
    M.slideIn(els.answers, -SLIDE);
  }

  /** Il mese prima (-1) o dopo (1); prima di questo non si va. */
  function goMonth(side) {
    const day = today();
    const target = A.navigate({ mode: 'month', month }, side, day).month;
    if (target < A.monthOf(day)) return;
    month = target;
    drawCalendar(ctx.getState().tasks, day);
    M.slideIn(els.grid, side * SLIDE);
  }

  function onDay(event) {
    const node = event.target.closest('.cal__day');
    if (!node || isDisabled(node) || Date.now() - swipedAt < SWIPE.clickMs) return;
    give((tasks, id) => C.move(tasks, id, node.dataset.date, clock()));
  }

  /** Le frecce della tastiera nel calendario: il giorno accanto o la settimana accanto, da oggi in poi, anche nel mese dopo. */
  function onDayKey(event) {
    const step = KEY_STEPS[event.key];
    const from = event.target.closest('.cal__day');
    if (!step || !from || event.altKey || event.ctrlKey || event.metaKey) return;
    event.preventDefault();
    const date = utils.addDays(from.dataset.date, step);
    if (date < today()) return;
    if (A.monthOf(date) !== month) goMonth(Math.sign(step));
    daysOf().forEach(node => { node.tabIndex = node.dataset.date === date ? 0 : -1; });
    els.grid.querySelector('.cal__day[tabindex="0"]').focus();
  }

  function onPointerDown(event) {
    swipe = event.isPrimary && event.pointerType !== 'mouse' ? { x: event.clientX, y: event.clientY } : null;
  }

  function onPointerUp(event) {
    if (!swipe) return;
    const dx = event.clientX - swipe.x;
    const dy = event.clientY - swipe.y;
    swipe = null;
    if (Math.abs(dx) < SWIPE.min || Math.abs(dx) < Math.abs(dy) * SWIPE.ratio) return;
    swipedAt = Date.now();
    goMonth(dx < 0 ? 1 : -1);
  }

  /* ---------- Il foglio ---------- */

  /** Apre il foglio sulle attività in ritardo; `chosen` è la lista scelta, se si apre da lì (o null: tutte). */
  function open(chosen = null) {
    if (els.sheet.open) return;
    only = chosen ? chosen.id : null;
    queue = [];
    answers = [];
    ended = false;
    month = null;
    shownId = null;
    if (!waiting().length) return;
    readyAt = clock() + PAUSE;
    draw();
    drawLast({ title: '', text: TEXTS.stop });
    els.live.textContent = '';
    ctx.setAutofocus(els.sheet, els.title);
    ctx.openSheet(els.sheet);
    els.body.scrollTop = 0;
  }

  /**
   * Dopo ogni disegno dell'app: con il foglio aperto, quello che è cambiato altrove (un altro dispositivo, un'altra scheda, la
   * mezzanotte). Se l'attività che si vede non aspetta più, si va a quella dopo.
   */
  function refresh() {
    if (!els.sheet.open || saving) return;
    const before = shownId;
    draw();
    if (shownId === before) return;
    say('');
    M.slideIn(ended ? els.end : els.card, SLIDE);
    const active = document.activeElement;
    if (!els.sheet.contains(active) || active.closest('[hidden]')) els.title.focus({ preventScroll: true }); // quello che aveva il fuoco non c'è più
  }

  /**
   * Chiuso a metà: quelle sistemate restano, e l'avviso lo dice, con «Annulla» per rimetterle tutte com'erano. Il fuoco torna su
   * «Sistemale» o sulla striscia; se intanto quel pulsante è stato ridisegnato o non serve più, alla pagina (come «Organizza»).
   */
  function onClosed() {
    els.fill.style.transform = 'scaleX(0)'; // la prossima volta la barra parte vuota
    const given = steps();
    if (given.length && !ended) {
      ctx.showToast(C.closedText(given, waiting().length), { action: 'Annulla', onAction: () => undoAll(given) });
    }
    if (document.querySelector('dialog[open]')) return; // «Organizza la giornata» si è già aperto
    const active = document.activeElement;
    if (active && active !== document.body && !els.sheet.contains(active)) return;
    const btn = Array.from(document.querySelectorAll('.catchup-btn')).find(el => el.getClientRects().length);
    const target = btn || byId('main');
    if (target) target.focus({ preventScroll: true });
  }

  function undoAll(given) {
    const state = ctx.getState();
    const back = given.slice().reverse().reduce((from, step) => ({ ...from, ...undo(from, step) }), state);
    if (back.tasks !== state.tasks) ctx.commit(back.tasks, back.stats);
  }

  function onOrganize() {
    ctx.closeSheet(els.sheet);
    ctx.openOrganize();
  }

  /**
   * Il secondo tocco di un doppio tocco non vale: arriverebbe su quello che ha preso il posto del pulsante toccato (la stessa
   * risposta per l'attività dopo, un giorno del calendario, «Chiudi») o, sul computer, fuori dal foglio diventato più piccolo.
   */
  function onEarly(event) {
    if (clock() < readyAt) event.stopImmediatePropagation();
  }

  /** Invio tenuto premuto ripete il clic: vale solo il primo, altrimenti risponderebbe a tutte. */
  function onKey(event) {
    if (event.repeat && event.key === 'Enter') event.preventDefault();
  }

  function init(context) {
    ctx = context;
    [
      'sheet:catchup-sheet', 'title:catchup-title', 'live:catchup-live', 'ask:catchup-ask', 'count:catchup-count', 'fill:catchup-fill',
      'last:catchup-last', 'card:catchup-card', 'task:catchup-task', 'memo:catchup-memo', 'memoText:catchup-memo-text',
      'when:catchup-when', 'duration:catchup-duration', 'repeat:catchup-repeat',
      'repeatText:catchup-repeat-text', 'list:catchup-list', 'listName:catchup-list-name', 'question:catchup-question',
      'answers:catchup-answers', 'other:catchup-other', 'none:catchup-none', 'cal:catchup-cal', 'month:catchup-month',
      'prev:catchup-prev', 'next:catchup-next', 'grid:catchup-grid', 'end:catchup-end', 'praise:catchup-praise', 'sum:catchup-sum',
      'today:catchup-today', 'elsewhere:catchup-elsewhere', 'organize:catchup-organize', 'back:catchup-back', 'all:catchup-all',
      'done:catchup-done'
    ].forEach(pair => {
      const [key, id] = pair.split(':');
      els[key] = byId(id);
    });
    els.body = els.sheet.querySelector('.sheet__body');
    els.days = Array.from(els.answers.querySelectorAll('[data-answer="day"]'));
    els.sheet.addEventListener('click', onEarly, true); // per primo, anche prima della chiusura con un tocco fuori
    // Esc e il gesto «indietro» di Android: dal calendario tornano alle risposte, altrimenti chiudono
    ctx.setupSheet(els.sheet, { onCancel: () => (month ? closeCalendar() : ctx.closeSheet(els.sheet)) });
    els.sheet.addEventListener('close', onClosed);
    els.sheet.addEventListener('keydown', onKey);
    els.answers.addEventListener('click', onAnswer);
    els.back.addEventListener('click', onBack);
    els.all.addEventListener('click', onAll);
    els.organize.addEventListener('click', onOrganize);
    els.prev.addEventListener('click', () => goMonth(-1));
    els.next.addEventListener('click', () => goMonth(1));
    els.grid.addEventListener('click', onDay);
    els.grid.addEventListener('keydown', onDayKey);
    els.grid.addEventListener('pointerdown', onPointerDown);
    els.grid.addEventListener('pointerup', onPointerUp);
    els.grid.addEventListener('pointercancel', () => { swipe = null; });
    return { open, refresh, button };
  }

  Aura.catchUpUI = { init };
})(window.Aura = window.Aura || {});
