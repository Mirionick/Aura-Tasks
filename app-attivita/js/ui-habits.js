/*
 * Aura Tasks — «Le tue abitudini» nella scheda Motivazione (P-011, passo 11.5; vedi docs/abitudini.md).
 * La card: una riga per abitudine, con il titolo, ogni quanto, quante di fila e le ultime volte in pallini (piena se fatta,
 * vuota se mancata, tratteggiata se da fare). Un tocco apre la volta da fare; oltre le prime quattro, «Mostra tutte».
 * Tocca la pagina come app.js, che con init() gli passa quello che serve: lo stato, la scheda attiva e il foglio di
 * modifica. La logica sta in js/habits.js; qui solo il disegno.
 */
(function (Aura) {
  'use strict';

  const { utils, habits: H } = Aura;

  const byId = id => document.getElementById(id);
  const SVG = 'http://www.w3.org/2000/svg';
  const DOT = { size: 12, step: 18, radius: { done: 5.5, missed: 4.5, open: 4.6 } }; // unità del disegno, vicine ai pixel
  const WIDTH = DOT.step * (H.HABITS.dots - 1) + DOT.size; // sempre lo spazio di tutti i pallini: anche pochi, uguali a tanti

  let ctx = null;
  const els = {};
  const rows = new Map(); // serie → la sua riga { node, open, title, streak, rule, dots, text, key }
  let habits = [];
  let drawn = {};         // attività, completamenti e giorno del disegno: se non cambiano, non si rifà
  let expanded = false;   // «Mostra tutte», finché Aura resta aperta

  const span = className => {
    const node = document.createElement('span');
    node.className = className;
    return node;
  };

  /** Riscrive un testo solo se cambia. */
  function setText(node, text) {
    if (node.textContent !== text) node.textContent = text;
  }

  /* ---------- Disegno ---------- */

  /**
   * Le abitudini, adesso `now` (Date). La chiama render() di app.js, dentro commit(), e showTab() quando la scheda si apre:
   * con un'altra scheda aperta non fa niente, perché rileggere anni di completamenti a ogni spunta non serve a nessuno.
   */
  function render(now) {
    if (!ctx.isActive()) return;
    const { tasks, stats } = ctx.getState();
    const today = utils.toISODate(now);
    if (drawn.tasks === tasks && drawn.done === stats.done && drawn.today === today) return;
    drawn = { tasks, done: stats.done, today };
    habits = H.list(tasks, stats, today);
    draw();
  }

  function draw() {
    els.card.hidden = !habits.length;
    // Una sola in più si mostra e basta: «Mostra tutte» prenderebbe il suo posto
    const few = habits.length <= H.HABITS.shown + 1;
    const shown = few || expanded ? habits : habits.slice(0, H.HABITS.shown);
    const alive = new Set(habits.map(habit => habit.series));
    Array.from(rows.keys()).forEach(series => { if (!alive.has(series)) rows.delete(series); });

    const nodes = shown.map(habit => {
      if (!rows.has(habit.series)) rows.set(habit.series, buildRow(habit.series));
      const row = rows.get(habit.series);
      updateRow(row, habit);
      return row.node;
    });
    // Le righe restano le stesse, così chi torna dal foglio ritrova il fuoco sulla sua: si toccano solo se cambia l'ordine
    const same = nodes.length === els.list.children.length && nodes.every((node, i) => els.list.children[i] === node);
    if (!same) els.list.replaceChildren(...nodes);

    els.more.hidden = few;
    els.more.setAttribute('aria-expanded', String(expanded));
    setText(els.more, expanded ? 'Mostra meno' : 'Mostra tutte (' + habits.length + ')');
  }

  /** Una riga vuota: un pulsante con titolo e «N di fila», ogni quanto, i pallini e quello che dicono. */
  function buildRow(series) {
    const node = document.createElement('li');
    const open = document.createElement('button');
    open.type = 'button';
    open.className = 'habit';
    open.setAttribute('aria-haspopup', 'dialog');
    open.addEventListener('click', () => {
      const habit = habits.find(item => item.series === series);
      if (habit) ctx.openEdit(habit.id);
    });
    const head = span('habit__head');
    const title = span('habit__title');
    const streak = span('habit__streak');
    head.append(title, streak);
    const rule = span('habit__rule');
    const dots = document.createElementNS(SVG, 'svg');
    dots.setAttribute('class', 'habit__dots');
    dots.setAttribute('viewBox', '0 0 ' + WIDTH + ' ' + DOT.size);
    dots.setAttribute('aria-hidden', 'true');
    dots.setAttribute('focusable', 'false');
    const text = span('');
    open.append(head, rule, dots, text);
    node.appendChild(open);
    return { node, open, title, streak, rule, dots, text, key: null };
  }

  /** Testi e pallini di una riga. Un'abitudine che deve ancora cominciare non ha pallini: dice quando. */
  function updateRow(row, habit) {
    setText(row.title, habit.title);
    setText(row.streak, habit.streakText);
    row.streak.hidden = !habit.streakText;
    setText(row.rule, habit.rule);
    setText(row.text, habit.text);
    row.text.className = habit.dots.length ? 'sr-only' : 'habit__start';
    row.dots.toggleAttribute('hidden', !habit.dots.length);
    const key = habit.dots.map(dot => dot.state).join();
    if (row.key === key) return;
    row.key = key;
    row.dots.replaceChildren(...habit.dots.map(({ state }, i) => {
      const dot = document.createElementNS(SVG, 'circle');
      dot.setAttribute('class', 'habit__dot is-' + state);
      dot.setAttribute('cx', String(i * DOT.step + DOT.size / 2));
      dot.setAttribute('cy', String(DOT.size / 2));
      dot.setAttribute('r', String(DOT.radius[state]));
      return dot;
    }));
  }

  /** Il pulsante della riga che apre l'attività `id`, se si vede: lì torna il fuoco chiudendo il foglio. */
  function rowOf(id) {
    const habit = habits.find(item => item.id === id);
    const row = habit && rows.get(habit.series);
    return row && row.node.isConnected ? row.open : null;
  }

  /* ---------- Avvio ---------- */

  function init(context) {
    ctx = context;
    Object.assign(els, { card: byId('habits'), list: byId('habits-list'), more: byId('habits-more') });
    els.more.addEventListener('click', () => {
      expanded = !expanded;
      draw();
    });
    return { render, rowOf };
  }

  Aura.habitsUI = { init };
})(window.Aura = window.Aura || {});
