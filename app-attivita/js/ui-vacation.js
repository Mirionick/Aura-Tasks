/*
 * Aura Tasks — «In vacanza», nella pagina (P-018, passi 18.3 e 18.4; specifica in docs/vacanza.md): la riga in cima a Focus per
 * tutta la vacanza, con «Sono qui» che la finisce, la riga in fondo a «I tuoi numeri» e il foglio, dove si scelgono i due giorni
 * e le attività che si ripetono e si fermano. Lo apre anche una frase detta ad Aura o a Siri (hear), con i giorni già scelti.
 * Che cosa succede alla serie e alle attività lo decide js/vacation.js, che cosa dice una frase js/away.js; le modifiche passano
 * da commitState() di app.js, e gli avvisi hanno «Annulla».
 */
(function (Aura) {
  'use strict';

  const { utils, vacation: V, away: AW, points: P, motion: M } = Aura;

  const byId = id => document.getElementById(id);

  const TEXTS = {
    intro: 'La serie ti aspetta e le attività che si ripetono si fermano. Quando torni riparte tutto da solo.',
    introPast: 'Se eri via, quei giorni non contano: la serie riparte da dov\'era.',
    go: 'Vado in vacanza',
    past: 'Segna questi giorni',
    save: 'Salva',
    back: 'Sono qui',
    drop: 'Non vado più',
    welcome: 'Bello rivederti! La vacanza è finita',
    dropped: 'Vacanza tolta',
    nothing: 'In quei giorni non c\'è niente che si ripete: aspetta solo la serie.'
  };

  /** Sotto la frase di «Nuova attività»: che cosa si chiede, e il pulsante. */
  const OFFERS = {
    mark: { ask: 'È una vacanza? La serie può aspettarti.', action: 'Segna la vacanza' },
    change: { ask: 'Cambia la tua vacanza?', action: 'Cambia la vacanza' },
    end: { ask: 'La vacanza è finita?', action: 'Finisci la vacanza' }
  };

  let ctx = null;
  const els = {};
  let editing = null;      // la vacanza che si sta cambiando, null se è nuova
  let picks = new Map();   // le spunte toccate nel foglio: serie → si ferma?
  let last = { to: '', days: V.WEEK }; // l'ultimo giorno scelto ('' se è quello proposto), e quanto dura
  let asked = null;        // la frase da cui viene il foglio, { text, label, add }, o null
  let fromBar = false;     // il foglio è stato aperto dalla riga in cima a Focus

  const todayOf = () => utils.todayISO(ctx.now ? ctx.now() : Date.now());
  const vacationsOf = () => V.listOf(ctx.getState().stats);

  /* ---------- Nella pagina ---------- */

  /** Le due righe della pagina, e il foglio se è aperto. La chiama render() di app.js. */
  function render(now) {
    const today = utils.toISODate(now);
    const vacation = V.current(vacationsOf(), today);
    const lost = !vacation && els.bar.contains(document.activeElement); // «Sono qui» sparisce con la sua riga
    els.bar.hidden = !vacation;
    if (lost) ctx.focusPage();
    if (vacation) els.barTitle.textContent = V.barText(vacation, today);
    const { text, on } = state();
    els.rowNote.textContent = text;
    els.row.classList.toggle('is-on', on);
    if (els.sheet.open) draw();
  }

  /** Che cosa dicono la riga di Motivazione e quella di «Impostazioni»: { text, on }. */
  function state() {
    const { stats } = ctx.getState();
    return V.stateOf(V.listOf(stats), todayOf(), P.gapOf(stats, todayOf()));
  }

  /* ---------- Il foglio ---------- */

  /**
   * Apre il foglio con la vacanza di adesso, o la prossima; se non ce n'è, con una nuova: dei giorni vuoti che hanno appena
   * fermato la serie, oppure di una settimana da oggi. Con una frase, `plan` dice i giorni (V.follow) e `from` da dove viene.
   */
  function open(plan = null, from = null) {
    const { stats } = ctx.getState();
    const today = todayOf();
    const gap = V.openOne(V.listOf(stats), today) ? null : P.gapOf(stats, today);
    fromBar = false;
    asked = from;
    els.asked.hidden = !asked;
    if (asked) els.askedIcon.setAttribute('href', asked.label ? '#i-mic' : '#i-sparkle'); // detta a Siri, o scritta
    els.askedText.textContent = asked ? (asked.label ? asked.label + ': ' : '') + '«' + asked.text + '»' : '';
    load(plan || (gap ? { old: null, from: gap.from, to: gap.to } : V.follow(V.listOf(stats), { kind: 'go' }, today)), Boolean(plan && plan.ends));
    ctx.setAutofocus(els.sheet, els.heading);
    ctx.openSheet(els.sheet);
  }

  /** «Eri in vacanza?», dalla striscia di Focus: i giorni vuoti che hanno appena fermato la serie, anche con una vacanza già segnata. */
  function openPast() {
    const gap = P.gapOf(ctx.getState().stats, todayOf());
    open(gap && { old: null, from: gap.from, to: gap.to, ends: true });
  }

  /** Mette nel foglio una vacanza: `old` è quella che si cambia, null se è nuova. `ends`: l'ultimo giorno è stato detto. */
  function load({ old, from, to }, ends = false) {
    const today = todayOf();
    editing = old;
    picks = new Map();
    els.from.min = V.firstDay(today, editing);
    els.from.max = utils.addDays(today, V.LIMITS.ahead);
    els.from.value = from;
    els.to.value = to;
    last = { to: editing || ends ? to : '', days: V.lengthOf({ from, to }) };
    draw();
  }

  /** Le altre vacanze non ancora finite, oltre a quella nel foglio. */
  const others = () => V.openOnes(vacationsOf(), todayOf()).filter(({ id }) => !editing || id !== editing.id);

  /** I due giorni scritti adesso, con gli errori: { from, to, errors }. */
  function readRange() {
    const range = { from: els.from.value, to: els.to.value };
    return { ...range, errors: V.errorsOf(range, todayOf(), editing, others()) };
  }

  /** La serie che si ritrova se quei giorni, già passati, erano di vacanza; 0 se non cambia. */
  function streakWith({ from, to }, today) {
    if (to >= today) return 0;
    const { stats } = ctx.getState();
    const { vacations } = V.save(V.listOf(stats), { id: editing && editing.id, from, to, stop: [] }, 0);
    const streak = P.streakOf(P.withVacations(stats, vacations), today);
    return streak > P.streakOf(stats, today) ? streak : 0;
  }

  /** Le righe del foglio per quei giorni, con le spunte toccate. */
  function rowsFor(range) {
    return V.rowsOf(ctx.getState().tasks, range, editing).map(row => (picks.has(row.series) ? { ...row, stops: picks.get(row.series) } : row));
  }

  function draw() {
    const today = todayOf();
    const { from, to, errors } = readRange();
    const problem = errors.from || errors.to || '';
    const past = !problem && to < today; // già tornati: conta solo la serie
    els.intro.textContent = past ? TEXTS.introPast : TEXTS.intro;
    els.fromLabel.textContent = dayText(from, today);
    els.toLabel.textContent = dayText(to, today);
    els.to.min = utils.isISODate(from) ? from : '';
    [[els.from, errors.from], [els.to, errors.to]].forEach(([input, error]) => {
      if (error) input.setAttribute('aria-invalid', 'true');
      else input.removeAttribute('aria-invalid');
    });
    say(els.error, problem);
    say(els.range, problem ? '' : V.rangeText({ from, to }, today, streakWith({ from, to }, today)));

    const rows = problem ? [] : rowsFor({ from, to });
    drawRows(rows);
    els.stop.hidden = !rows.length;
    say(els.none, problem || past || rows.length ? '' : TEXTS.nothing);
    say(els.fixed, problem || past ? '' : V.fixedText(V.fixedCount(ctx.getState().tasks, { from, to })));

    els.save.textContent = editing ? TEXTS.save : past ? TEXTS.past : TEXTS.go;
    els.end.hidden = !editing;
    if (editing) els.end.textContent = editing.from <= today ? TEXTS.back : TEXTS.drop;
    drawOthers(today);
  }

  /** «Altre vacanze»: si tocca quella che si vuole cambiare. Con una già nel foglio c'è anche «Segna un'altra vacanza». */
  function drawOthers(today) {
    const rows = others();
    els.others.replaceChildren(...rows.map(vacation => {
      const node = els.otherTemplate.content.firstElementChild.cloneNode(true);
      node.querySelector('.vacation-other__when').textContent = V.spanText(vacation, today);
      node.querySelector('.vacation-other__days').textContent = V.daysText(V.lengthOf(vacation));
      node.querySelector('button').dataset.vacation = vacation.id;
      return node;
    }));
    els.othersBlock.hidden = !rows.length;
    els.another.hidden = !editing;
  }

  /** Un'altra vacanza nello stesso foglio: il fuoco torna all'inizio, perché la riga toccata non c'è più. */
  function swap(plan) {
    load(plan);
    els.body.scrollTop = 0;
    els.heading.focus({ preventScroll: true });
    M.shiftIn(els.body, 8);
  }

  function onOther(event) {
    const button = event.target.closest('[data-vacation]');
    const vacation = button && vacationsOf().find(({ id }) => id === button.dataset.vacation);
    if (vacation) swap({ old: vacation, from: vacation.from, to: vacation.to });
  }

  /** Una nuova, di una settimana dopo l'ultima già segnata. */
  function onAnother() {
    const from = V.returnDay(V.openOnes(vacationsOf(), todayOf()).pop());
    swap({ old: null, from, to: utils.addDays(from, V.WEEK - 1) });
  }

  /** Il giorno nella sua casella, sotto «Da» e «Fino a»: "Oggi", "Mer 6 gen"; svuotata, "Scegli". */
  const dayText = (day, today) => (utils.isISODate(day) ? utils.capitalize(V.dayName(day, today)) : 'Scegli');

  /** Un testo che c'è solo quando dice qualcosa; uguale a prima non si riscrive, o il lettore di schermo lo ripeterebbe. */
  function say(node, text) {
    if (node.textContent !== text) node.textContent = text;
    node.hidden = !text;
  }

  /** Le righe con la spunta, dal modello: quelle che ci sono già restano, così il fuoco della tastiera non si perde. */
  function drawRows(rows) {
    const known = new Map(Array.from(els.list.children, node => [node.dataset.series, node]));
    const nodes = rows.map(row => {
      const node = known.get(row.series) || els.template.content.firstElementChild.cloneNode(true);
      node.dataset.series = row.series;
      node.querySelector('.vacation-row__title').textContent = row.title;
      node.querySelector('.vacation-row__rule').textContent = row.rule;
      node.querySelector('input').checked = row.stops;
      return node;
    });
    const same = nodes.length === els.list.children.length && nodes.every((node, i) => node === els.list.children[i]);
    if (!same) els.list.replaceChildren(...nodes);
  }

  function onPick(event) {
    const row = event.target.closest('[data-series]');
    if (row) picks.set(row.dataset.series, event.target.checked);
  }

  /** Il primo giorno è cambiato: l'ultimo scelto a mano resta, se viene dopo; altrimenti la vacanza si sposta tutta, lunga uguale. */
  function onFrom() {
    const from = els.from.value;
    if (utils.isISODate(from)) els.to.value = from <= last.to ? last.to : utils.addDays(from, last.days - 1);
    draw();
  }

  function onTo() {
    const { from, to, errors } = readRange();
    if (utils.isISODate(to)) last = { to, days: errors.from || errors.to ? last.days : V.lengthOf({ from, to }) };
    draw();
  }

  /* ---------- Salvare, finire, annullare ---------- */

  function onSave() {
    const { from, to, errors } = readRange();
    if (errors.from || errors.to) {
      draw();
      (errors.from ? els.from : els.to).focus();
      return;
    }
    const rows = rowsFor({ from, to });
    // Una serie scelta prima, che in questi giorni non cade, resta scelta: allungando di nuovo la vacanza non si dimentica
    const others = editing ? editing.stop.filter(series => !rows.some(row => row.series === series)) : [];
    const stop = rows.filter(row => row.stops).map(row => row.series).concat(others);
    const today = todayOf();
    const { tasks, stats } = ctx.getState();
    const { vacations, vacation } = V.save(V.listOf(stats), { id: editing && editing.id, from, to, stop }, Date.now());
    const same = editing && editing.from === from && editing.to === to && editing.stop.slice().sort().join() === vacation.stop.slice().sort().join();
    if (same) {
      ctx.closeSheet(els.sheet);
      return;
    }
    // Le attività si spostano già qui: una vacanza segnata al ritorno, che è già finita, vale solo adesso (`fresh`)
    apply(vacations, V.settle(tasks, vacations, today, vacation.id), vacation.id, () => V.savedText(vacation, today, P.streakOf(ctx.getState().stats, today)));
  }

  /** «Sono qui», dalla riga in cima a Focus o dal foglio: da oggi si riparte. Una vacanza non ancora cominciata non c'è più. */
  function finish(vacation) {
    const today = todayOf();
    const { tasks, stats } = ctx.getState();
    const text = vacation.from <= today ? TEXTS.welcome : TEXTS.dropped;
    apply(V.end(V.listOf(stats), vacation.id, today), tasks, vacation.id, () => text);
  }

  /** Salva le vacanze e le attività, chiude il foglio e lo dice; «Annulla» rimette questa vacanza, e le attività, com'erano. */
  function apply(vacations, tasks, id, words) {
    const before = ctx.getState();
    const old = V.listOf(before.stats).find(one => one.id === id) || null;
    const wasOpen = els.sheet.open;
    const saved = ctx.commitState({ tasks, stats: P.withVacations(before.stats, vacations) }, wasOpen ? { delay: M.ms('exit') } : {});
    if (wasOpen) ctx.closeSheet(els.sheet);
    if (!saved) return;
    const after = ctx.getState().tasks;
    ctx.showToast(words(), {
      action: 'Annulla',
      duration: 7000,
      onAction: () => {
        const now = ctx.getState();
        ctx.commitState({
          tasks: V.revert(now.tasks, before.tasks, after),
          stats: P.withVacations(now.stats, V.put(V.listOf(now.stats), id, old))
        });
      }
    });
  }

  function onBack() {
    const vacation = V.current(vacationsOf(), todayOf());
    if (vacation) finish(vacation);
  }

  function onEnd() {
    const vacation = editing && vacationsOf().find(one => one.id === editing.id);
    if (vacation) finish(vacation);
    else ctx.closeSheet(els.sheet); // finita su un altro dispositivo
  }

  /* ---------- Una frase ---------- */

  /** Che cosa fare della frase `text`, detta all'istante `at`: come V.follow(), con `ends` se dice l'ultimo giorno. null se niente. */
  function planOf(text, at) {
    const said = AW.read(text, at);
    const { stats } = ctx.getState();
    const plan = said && V.follow(V.listOf(stats), said, todayOf(), P.gapOf(stats, todayOf(), 1));
    return plan ? { ...plan, ends: Boolean(said.to) } : null;
  }

  /** La frase parla di una vacanza? Lo chiedono la chat e la casella di Siri, prima di farla seguire. */
  const understands = (text, at) => planOf(text, at) !== null;

  /** Lo stesso, per una frase scritta in «Nuova attività»: { ask, action }, o null. Lì si può volere davvero un'attività. */
  function offer(text, at) {
    const plan = planOf(text, at);
    return plan && OFFERS[plan.end ? 'end' : plan.old ? 'change' : 'mark'];
  }

  /**
   * Segue una frase della vacanza: «sono tornato» la finisce, le altre aprono il foglio con i giorni già scelti, e lì si
   * conferma. `from`, { text, label, add }, è la frase: se era un'attività, `add` la porta in «Nuova attività». Restituisce true
   * se il foglio si è aperto.
   */
  function hear(text, at, from) {
    const plan = planOf(text, at);
    if (!plan) return false;
    if (!plan.end) {
      open(plan, from);
      return true;
    }
    finish(plan.end);
    return false;
  }

  /** «Aggiungila alle attività»: la frase non parlava di una vacanza. */
  function onAdd() {
    const { add } = asked;
    ctx.closeSheet(els.sheet);
    add();
  }

  /* ---------- Avvio ---------- */

  /**
   * `ctx` viene da app.js: getState(), commitState(change, motion), showToast, openSheet, closeSheet, setupSheet, setAutofocus e
   * focusPage(), che porta il fuoco all'inizio della pagina quando il pulsante toccato non c'è più.
   * Restituisce open() e openPast(), che aprono il foglio, isOpen(), render(now), chiamata a ogni disegno, state(), che cosa dice
   * la riga di «Impostazioni», understands(text, at), offer(text, at) e hear(text, at, from), per le frasi dette ad Aura e a
   * Siri o scritte in «Nuova attività».
   */
  function init(context) {
    ctx = context;
    Object.assign(els, {
      bar: byId('vacation-bar'),
      barTitle: byId('vacation-bar-title'),
      row: byId('vacation-open'),
      rowNote: byId('vacation-open-note'),
      sheet: byId('vacation-sheet'),
      heading: byId('vacation-title'),
      body: byId('vacation-body'),
      intro: byId('vacation-intro'),
      asked: byId('vacation-asked'),
      askedIcon: byId('vacation-asked-icon'),
      askedText: byId('vacation-asked-text'),
      from: byId('vacation-from'),
      fromLabel: byId('vacation-from-label'),
      to: byId('vacation-to'),
      toLabel: byId('vacation-to-label'),
      error: byId('vacation-error'),
      range: byId('vacation-range'),
      stop: byId('vacation-stop'),
      list: byId('vacation-list'),
      none: byId('vacation-none'),
      fixed: byId('vacation-fixed'),
      othersBlock: byId('vacation-more'),
      others: byId('vacation-others'),
      otherTemplate: byId('vacation-other-template'),
      another: byId('vacation-another'),
      save: byId('vacation-save'),
      end: byId('vacation-end'),
      template: byId('vacation-row-template')
    });
    ctx.setupSheet(els.sheet);
    els.sheet.addEventListener('close', () => {
      if (fromBar && els.bar.hidden) ctx.focusPage(); // finita dal foglio: la riga a cui tornerebbe il fuoco non c'è più
    });
    byId('vacation-bar-open').addEventListener('click', () => {
      open();
      fromBar = true;
    });
    byId('vacation-bar-back').addEventListener('click', onBack);
    els.row.addEventListener('click', () => open());
    els.from.addEventListener('input', onFrom);
    els.to.addEventListener('input', onTo);
    els.list.addEventListener('change', onPick);
    els.save.addEventListener('click', onSave);
    els.end.addEventListener('click', onEnd);
    els.others.addEventListener('click', onOther);
    els.another.addEventListener('click', onAnother);
    byId('vacation-asked-add').addEventListener('click', onAdd);
    return { open: () => open(), openPast, isOpen: () => els.sheet.open, render, state, understands, offer, hear };
  }

  Aura.vacationUI = { init, TEXTS };
})(window.Aura = window.Aura || {});
