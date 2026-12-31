/*
 * Aura Tasks — «In vacanza», nella pagina (P-018, passo 18.3; specifica in docs/vacanza.md): la riga in cima a Focus per tutta la
 * vacanza, con «Sono qui» che la finisce, la riga in fondo a «I tuoi numeri» e il foglio, dove si scelgono i due giorni e le
 * attività che si ripetono e si fermano. Che cosa succede alla serie e alle attività lo decide js/vacation.js; le modifiche
 * passano da commitState() di app.js, e gli avvisi hanno «Annulla».
 */
(function (Aura) {
  'use strict';

  const { utils, vacation: V, points: P, motion: M } = Aura;

  const byId = id => document.getElementById(id);
  const WEEK = 7; // quanto dura la vacanza proposta

  const TEXTS = {
    go: 'Vado in vacanza',
    past: 'Segna questi giorni',
    save: 'Salva',
    back: 'Sono qui',
    drop: 'Non vado più',
    welcome: 'Bello rivederti! La vacanza è finita',
    dropped: 'Vacanza tolta',
    nothing: 'In quei giorni non c\'è niente che si ripete: aspetta solo la serie.'
  };

  let ctx = null;
  const els = {};
  let editing = null;      // la vacanza che si sta cambiando, null se è nuova
  let picks = new Map();   // le spunte toccate nel foglio: serie → si ferma?
  let last = { to: '', days: WEEK }; // l'ultimo giorno scelto a mano ('' se è quello proposto), e quanto dura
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
    const { text, on } = V.stateOf(vacationsOf(), today);
    els.rowNote.textContent = text;
    els.row.classList.toggle('is-on', on);
    if (els.sheet.open) draw();
  }

  /* ---------- Il foglio ---------- */

  function open() {
    const today = todayOf();
    editing = V.openOne(vacationsOf(), today);
    fromBar = false;
    picks = new Map();
    els.from.min = V.firstDay(today, editing);
    els.from.max = utils.addDays(today, V.LIMITS.ahead);
    els.from.value = editing ? editing.from : today;
    els.to.value = editing ? editing.to : utils.addDays(today, WEEK - 1);
    last = editing ? { to: editing.to, days: V.lengthOf(editing) } : { to: '', days: WEEK };
    draw();
    ctx.setAutofocus(els.sheet, els.heading);
    ctx.openSheet(els.sheet);
  }

  /** I due giorni scritti adesso, con gli errori: { from, to, errors }. */
  function readRange() {
    const range = { from: els.from.value, to: els.to.value };
    return { ...range, errors: V.errorsOf(range, todayOf(), editing) };
  }

  /** Le righe del foglio per quei giorni, con le spunte toccate. */
  function rowsFor(range) {
    return V.rowsOf(ctx.getState().tasks, range, editing).map(row => (picks.has(row.series) ? { ...row, stops: picks.get(row.series) } : row));
  }

  function draw() {
    const today = todayOf();
    const { from, to, errors } = readRange();
    const problem = errors.from || errors.to || '';
    els.fromLabel.textContent = dayText(from, today);
    els.toLabel.textContent = dayText(to, today);
    els.to.min = utils.isISODate(from) ? from : '';
    [[els.from, errors.from], [els.to, errors.to]].forEach(([input, error]) => {
      if (error) input.setAttribute('aria-invalid', 'true');
      else input.removeAttribute('aria-invalid');
    });
    say(els.error, problem);
    say(els.range, problem ? '' : V.rangeText({ from, to }, today));

    const rows = problem ? [] : rowsFor({ from, to });
    drawRows(rows);
    els.stop.hidden = !rows.length;
    say(els.none, problem || rows.length ? '' : TEXTS.nothing);
    say(els.fixed, problem ? '' : V.fixedText(V.fixedCount(ctx.getState().tasks, { from, to })));

    els.save.textContent = editing ? TEXTS.save : !problem && to < today ? TEXTS.past : TEXTS.go;
    els.end.hidden = !editing;
    if (editing) els.end.textContent = editing.from <= today ? TEXTS.back : TEXTS.drop;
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

  /* ---------- Avvio ---------- */

  /**
   * `ctx` viene da app.js: getState(), commitState(change, motion), showToast, openSheet, closeSheet, setupSheet, setAutofocus e
   * focusPage(), che porta il fuoco all'inizio della pagina quando il pulsante toccato non c'è più.
   * Restituisce open(), che apre il foglio, e render(now), chiamata a ogni disegno.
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
    els.row.addEventListener('click', open);
    els.from.addEventListener('input', onFrom);
    els.to.addEventListener('input', onTo);
    els.list.addEventListener('change', onPick);
    els.save.addEventListener('click', onSave);
    els.end.addEventListener('click', onEnd);
    return { open, render };
  }

  Aura.vacationUI = { init, TEXTS };
})(window.Aura = window.Aura || {});
