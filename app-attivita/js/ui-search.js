/*
 * Aura Tasks — il foglio «Cerca» (P-010, passo 10.2; specifica in docs/cerca.md): la lente nell'intestazione, il campo e i
 * risultati, che cambiano a ogni lettera. Un tocco su un risultato chiude il foglio e porta alla card (app.js, showTask).
 * Che cosa si trova, in che ordine e con quali parole in evidenza lo decide js/search.js; qui solo la pagina, sempre con
 * textContent. app.js passa ciò che serve con Aura.searchUI.init().
 */
(function (Aura) {
  'use strict';

  const { search: S } = Aura;
  const SVG = 'http://www.w3.org/2000/svg';
  // Il lettore dello schermo sente quanti risultati ci sono quando si smette di scrivere, non a ogni lettera
  const SPEAK_MS = 700;

  function icon(name, cls) {
    const svg = document.createElementNS(SVG, 'svg');
    svg.setAttribute('class', 'icon' + (cls ? ' ' + cls : ''));
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');
    const use = document.createElementNS(SVG, 'use');
    use.setAttribute('href', '#' + name);
    svg.appendChild(use);
    return svg;
  }

  /** Un <span> con un testo, oppure con i pezzi di un testo ([{ text, hit }]): quelli trovati stanno in un <mark>. */
  function span(cls, content) {
    const el = document.createElement('span');
    el.className = cls;
    if (typeof content === 'string') el.textContent = content;
    else {
      el.append(...content.map(part => {
        if (!part.hit) return part.text;
        const mark = document.createElement('mark');
        mark.textContent = part.text;
        return mark;
      }));
    }
    return el;
  }

  /** Un risultato: il titolo, quando è e, se una parola non è nel titolo, il pezzo della nota o il passo dove sta. */
  function fillHit(button, hit) {
    button.dataset.hit = hit.id;
    button.setAttribute('aria-label', hit.label);
    const text = document.createElement('span');
    text.className = 'hit__text';
    text.append(span('hit__title', hit.title), span('hit__when' + (hit.late ? ' is-late' : ''), hit.when));
    hit.pieces.forEach(piece => {
      const line = document.createElement('span');
      line.className = 'hit__piece';
      line.append(icon(piece.kind === 'note' ? 'i-note' : 'i-steps'), span('hit__words', piece.parts));
      text.appendChild(line);
    });
    button.replaceChildren(text, icon('i-arrow-right', 'hit__go'));
  }

  /**
   * `ctx` viene da app.js: getTasks(), le attività di adesso; showTask(id), che porta alla card nella sua scheda;
   * focusCard(id), il fuoco della tastiera sulla card, a foglio chiuso; hasScreenKeyboard(), se si scrive con la tastiera
   * del telefono; openSheet, closeSheet, setupSheet e setAutofocus. Restituisce:
   * - open(): apre il foglio, con la ricerca di prima ancora scritta e selezionata;
   * - sync(): dopo ogni modifica dei dati, anche da un altro dispositivo, a foglio aperto rifà i risultati.
   */
  function init(ctx) {
    const byId = id => document.getElementById(id);
    const sheet = byId('search-sheet');
    const heading = byId('search-sheet-title');
    const input = byId('search-input');
    const clear = byId('search-clear');
    const body = byId('search-body');
    const status = byId('search-status');
    const intro = byId('search-intro');
    const none = byId('search-none');
    const groups = ['open', 'done'].map(key => ({
      key,
      root: byId('search-' + key),
      count: byId('search-' + key + '-count'),
      list: byId('search-' + key + '-list'),
      more: byId('search-' + key + '-more'),
      shown: S.LIMITS.page
    }));
    let timer = null;
    let chosen = null; // l'attività toccata: a foglio chiuso il fuoco va sulla sua card

    /** Le righe restano le stesse da un disegno all'altro (una per attività), così il fuoco della tastiera non si perde. */
    function drawGroup(group, tasks, words, now) {
      group.root.hidden = tasks.length === 0;
      group.count.textContent = tasks.length;
      group.more.hidden = tasks.length <= group.shown;
      const rows = new Map(Array.from(group.list.children, row => [row.firstElementChild.dataset.hit, row]));
      tasks.slice(0, group.shown).forEach((task, index) => {
        let row = rows.get(task.id);
        rows.delete(task.id);
        if (!row) {
          row = document.createElement('li');
          const button = document.createElement('button');
          button.type = 'button';
          button.className = 'hit';
          row.appendChild(button);
        }
        fillHit(row.firstElementChild, S.describe(task, words, now));
        if (group.list.children[index] !== row) group.list.insertBefore(row, group.list.children[index] || null);
      });
      rows.forEach(row => row.remove());
    }

    /** I risultati di quello che c'è scritto adesso. Restituisce quanti sono, detto per il lettore dello schermo. */
    function draw() {
      const { words, open: todo, done } = S.find(ctx.getTasks(), input.value);
      const now = new Date();
      const found = todo.length + done.length;
      clear.hidden = !input.value;
      intro.hidden = words.length > 0;
      none.hidden = !words.length || found > 0;
      if (!none.hidden) {
        const text = S.noneText(input.value, words);
        none.firstElementChild.textContent = text.title;
        none.lastElementChild.textContent = text.hint;
      }
      groups.forEach(group => drawGroup(group, group.key === 'open' ? todo : done, words, now));
      return words.length ? S.countText(todo.length, done.length) : '';
    }

    /** Una riga svuotata e riscritta si sente anche quando il numero è quello di prima. */
    function speak(text) {
      clearTimeout(timer);
      status.textContent = '';
      if (text) timer = setTimeout(() => { status.textContent = text; }, SPEAK_MS);
    }

    /** Quello che è scritto è cambiato: risultati nuovi, dall'inizio. */
    function search() {
      groups.forEach(group => { group.shown = S.LIMITS.page; });
      body.scrollTop = 0;
      speak(draw());
    }

    /**
     * Quanto la tastiera del telefono copre il foglio, dal basso: l'ultimo risultato si scorre fin sopra di lei. Su
     * iPhone la pagina resta alta uguale, sotto la tastiera; su Android si accorcia, quindi qui viene 0.
     */
    function fitKeyboard() {
      const view = window.visualViewport;
      if (!view || !sheet.open) return;
      const covered = sheet.offsetTop + sheet.offsetHeight - view.offsetTop - view.height;
      sheet.style.setProperty('--covered', Math.max(0, Math.round(covered)) + 'px');
    }

    function open() {
      speak(draw());
      ctx.setAutofocus(sheet, heading);
      ctx.openSheet(sheet);
      // Subito, dentro il tocco: così il telefono apre la tastiera. Senza spostare la pagina: il campo è già in vista
      input.focus({ preventScroll: true });
      input.select();
      fitKeyboard();
    }

    /** Il fuoco segue la sua riga, anche se cambia posto o gruppo (spostarla glielo toglie); se non c'è più, va sul titolo. */
    function sync() {
      if (!sheet.open) return;
      const focused = body.contains(document.activeElement) ? document.activeElement : null;
      draw();
      if (!focused || (document.activeElement === focused && !focused.closest('[hidden]'))) return;
      const id = focused.dataset.hit;
      const row = id && Array.from(body.querySelectorAll('.hit')).find(hit => hit.dataset.hit === id);
      (row || heading).focus({ preventScroll: true });
    }

    function go(id) {
      chosen = id;
      ctx.closeSheet(sheet);
      ctx.showTask(id);
    }

    /** «Mostra altre»: altre 20 del gruppo; il fuoco va alla prima di loro, che prende il posto del pulsante. */
    function showMore(group) {
      const first = group.list.children.length;
      group.shown += S.LIMITS.page;
      draw();
      const row = group.list.children[first];
      if (row) row.firstElementChild.focus({ preventScroll: true });
    }

    /** Freccia giù e su: dal campo al primo risultato e da uno all'altro, compresi i «Mostra altre». */
    function onKeydown(event) {
      const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
      if (!step || event.isComposing || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
      const stops = [input, ...body.querySelectorAll('.hit, .search__more:not([hidden])')];
      const at = stops.indexOf(document.activeElement);
      const next = at >= 0 ? stops[at + step] : null;
      if (!next) return;
      event.preventDefault();
      next.focus();
    }

    ctx.setupSheet(sheet);
    byId('search-button').addEventListener('click', open);
    input.maxLength = S.LIMITS.query;
    input.addEventListener('input', search);
    clear.addEventListener('click', () => {
      input.value = '';
      search();
      input.focus({ preventScroll: true });
    });
    // Invio (sul telefono «cerca»): al primo risultato, e la tastiera del telefono si chiude anche se non ce ne sono
    byId('search-form').addEventListener('submit', event => {
      event.preventDefault();
      const first = body.querySelector('.hit');
      if (first) first.focus();
      else if (ctx.hasScreenKeyboard()) input.blur();
    });
    sheet.addEventListener('keydown', onKeydown);
    body.addEventListener('click', event => {
      const hit = event.target.closest('.hit');
      if (hit) go(hit.dataset.hit);
      const more = groups.find(group => group.more.contains(event.target));
      if (more) showMore(more);
    });
    sheet.addEventListener('close', () => {
      if (sheet.open) return; // riaperto prima che arrivasse l'evento: vale l'apertura nuova
      speak('');
      if (chosen) ctx.focusCard(chosen);
      chosen = null;
    });
    if (window.visualViewport) {
      ['resize', 'scroll'].forEach(type => window.visualViewport.addEventListener(type, fitKeyboard));
    }

    return { open, sync };
  }

  Aura.searchUI = { init };
})(window.Aura = window.Aura || {});
