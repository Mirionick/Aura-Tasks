/*
 * Aura Tasks — il foglio «Cerca» (P-010, passo 10.2; specifica in docs/cerca.md): la lente nell'intestazione, il campo e i
 * risultati, che cambiano a ogni lettera. Un tocco su un risultato chiude il foglio e porta alla card (app.js, showTask);
 * un'attività completata più volte ha una riga sola, e «12 volte» apre le altre lì sotto. In fondo, se quello che si scrive
 * parla dell'app («tema», «come rimando un'attività?»), le voci della guida che rispondono (P-017, passo 17.2).
 * Che cosa si trova, in che ordine e con quali parole in evidenza lo decide js/search.js; qui solo la pagina, sempre con
 * textContent. app.js passa ciò che serve con Aura.searchUI.init().
 */
(function (Aura) {
  'use strict';

  const { search: S, lists: L, bin: B } = Aura;
  const SVG = 'http://www.w3.org/2000/svg';
  // Il lettore dello schermo sente quanti risultati ci sono quando si smette di scrivere, non a ogni lettera
  const SPEAK_MS = 700;
  const GUIDE_MAX = 3; // le voci della guida: di più nasconderebbero i risultati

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

  /** Il pulsante di `line` con la classe `cls`: quello che c'è già, che può avere il fuoco, oppure uno nuovo in fondo. */
  function buttonIn(line, cls) {
    let button = line.querySelector('.' + cls);
    if (!button) {
      button = document.createElement('button');
      button.type = 'button';
      button.className = cls;
      line.appendChild(button);
    }
    return button;
  }

  /**
   * Un risultato: il titolo, quando è e, se una parola non è nel titolo, il pezzo della nota, il passo o la lista dove sta.
   * `again`: un'altra volta della riga sopra, che il titolo l'ha già; resta solo quando. `go`: la freccia in fondo.
   */
  function fillHit(line, hit, { again = false, go = true } = {}) {
    const button = buttonIn(line, 'hit');
    button.classList.toggle('hit--again', again);
    button.dataset.hit = hit.id;
    button.setAttribute('aria-label', hit.label);
    const text = document.createElement('span');
    text.className = 'hit__text';
    if (!again) text.append(span('hit__title', hit.title));
    text.append(span('hit__when' + (hit.late ? ' is-late' : ''), hit.when));
    (again ? [] : hit.pieces).forEach(piece => {
      const row = document.createElement('span');
      row.className = 'hit__piece';
      if (piece.kind === 'list') {
        row.classList.add('hit__piece--list', 'list-mark'); // il puntino con il colore della lista, al posto dell'icona
        row.dataset.color = piece.color;
      } else {
        row.append(icon(piece.kind === 'note' ? 'i-note' : 'i-steps'));
      }
      row.append(span('hit__words', piece.parts));
      text.appendChild(row);
    });
    button.replaceChildren(text, ...(go ? [icon('i-arrow-right', 'hit__go')] : []));
  }

  /** Un'attività eliminata: il titolo e quando è stata eliminata. */
  function fillDeleted(line, entry, task, words, now) {
    const day = B.dayText(entry.at, now.getTime());
    fillHit(line, { ...S.describe(task, words, now), when: 'Eliminata ' + day, late: false, label: task.title + ', eliminata ' + day });
    const button = line.querySelector('.hit');
    delete button.dataset.hit;
    button.dataset.bin = entry.id;
    button.dataset.task = task.id;
    button.setAttribute('aria-haspopup', 'dialog');
  }

  /** Una voce della guida: il titolo e la risposta, che si legge già qui. Un tocco la apre nella guida. */
  function fillEntry(line, { id, title, text }) {
    const button = buttonIn(line, 'hit');
    const words = document.createElement('span');
    words.className = 'hit__text';
    words.append(span('hit__title', title), ' ', span('hit__answer', text));
    button.dataset.entry = id;
    button.setAttribute('aria-haspopup', 'dialog');
    button.replaceChildren(words, icon('i-arrow-right', 'hit__go'));
  }

  /** «12 volte», accanto a un'attività completata più volte: apre e chiude le altre. `count` 1: il pulsante non c'è. */
  function fillTimes(line, { key, count, title, open }) {
    if (count === 1) {
      const old = line.querySelector('.hit-times');
      if (old) old.remove();
      return;
    }
    const button = buttonIn(line, 'hit-times');
    const { text, label } = S.timesText(count, title);
    button.dataset.key = key;
    button.setAttribute('aria-expanded', String(open));
    button.setAttribute('aria-label', label);
    button.replaceChildren(document.createTextNode(text), icon('i-chevron'));
  }

  /**
   * Quanto la tastiera del telefono copre un foglio con il campo in alto (`--covered`, in css/style.css): l'ultimo risultato
   * si scorre fin sopra di lei. Su iPhone la pagina resta alta uguale, sotto la tastiera; su Android si accorcia, quindi qui
   * viene 0. Si misura a ogni cambio, e appena aperto il foglio con la funzione che restituisce. Serve anche a js/ui-guide.js.
   */
  function followKeyboard(sheet) {
    const view = window.visualViewport;
    function fit() {
      if (!view || !sheet.open) return;
      const covered = sheet.offsetTop + sheet.offsetHeight - view.offsetTop - view.height;
      sheet.style.setProperty('--covered', Math.max(0, Math.round(covered)) + 'px');
    }
    if (view) ['resize', 'scroll'].forEach(type => view.addEventListener(type, fit));
    return fit;
  }

  /**
   * `ctx` viene da app.js: getTasks(), getLists() e getItems(), le attività, le liste e le cose da spuntare di adesso;
   * showTask(id), che porta alla card nella sua scheda, o alla cosa nella sua lista; focusCard(id), il fuoco della tastiera
   * lì sopra, a foglio chiuso; guide(), la guida (js/ui-guide.js); bin(), quelle eliminate di recente (js/ui-bin.js);
   * hasScreenKeyboard(), se si scrive con la tastiera del telefono; openSheet, closeSheet, setupSheet e setAutofocus. Restituisce:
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
    const tip = byId('search-tip'); // si può anche chiedere come si fa una cosa: risponde la guida
    const none = byId('search-none');
    const groups = ['open', 'things', 'done', 'bin'].map(key => ({
      key,
      root: byId('search-' + key),
      count: byId('search-' + key + '-count'),
      list: byId('search-' + key + '-list'),
      more: byId('search-' + key + '-more'),
      shown: S.LIMITS.page
    }));
    const guide = byId('search-guide');
    const guideList = byId('search-guide-list');
    const opened = new Map(); // le righe aperte con «12 volte»: la loro `key` e quante altre volte si vedono
    const plain = { hint: input.placeholder, label: input.getAttribute('aria-label'), intro: intro.textContent };
    let timer = null;
    let chosen = null; // l'attività toccata: a foglio chiuso il fuoco va sulla sua card

    /** Il campo e la riga sotto dicono dove si cerca: anche nel nome della lista, per chi ne ha. */
    function sayWhere() {
      const lists = ctx.getLists();
      const where = lists.length ? S.TEXTS.withLists : plain;
      input.placeholder = where.hint;
      input.setAttribute('aria-label', where.label);
      intro.textContent = lists.some(L.isTick) ? where.introTick : where.intro;
    }

    /**
     * Le righe di un gruppo, nell'ordine in cui si vedono: { id, fill }. Una per attività e, se è aperta, una per ognuna
     * delle altre volte, 20 alla volta, con «Mostra altre» in fondo. `thing`: è una cosa da spuntare; `entry`: è stata
     * eliminata, e un tocco apre «Eliminate di recente» sulla sua riga.
     */
    function linesOf({ key, task, others = [], thing = false, entry = null }, words, now) {
      if (entry) return [{ id: key, fill: line => fillDeleted(line, entry, task, words, now) }];
      const count = others.length + 1;
      const list = L.ofTask(ctx.getLists(), task);
      const shown = opened.get(key) || 0;
      const lines = [{
        id: task.id,
        fill: line => {
          const hit = thing ? S.describeThing(task, words, list) : S.describe(task, words, now, count, list);
          fillHit(line, hit, { go: count === 1 }); // al posto della freccia c'è «12 volte»
          fillTimes(line, { key, count, title: task.title, open: shown > 0 });
        }
      }];
      others.slice(0, shown).forEach(other => lines.push({
        id: other.id,
        fill: line => {
          fillHit(line, S.describe(other, words, now), { again: true });
          fillTimes(line, { count: 1 });
        }
      }));
      if (shown && others.length > shown) {
        lines.push({
          id: 'more ' + key,
          fill: line => {
            const button = buttonIn(line, 'hit-more');
            button.dataset.key = key;
            button.textContent = 'Mostra altre volte';
          }
        });
      }
      return lines;
    }

    /** Le righe restano le stesse da un disegno all'altro (una per attività), così il fuoco della tastiera non si perde. */
    function drawLines(list, lines) {
      const old = new Map(Array.from(list.children, line => [line.dataset.line, line]));
      lines.forEach(({ id, fill }, index) => {
        let line = old.get(id);
        old.delete(id);
        if (!line) {
          line = document.createElement('li');
          line.dataset.line = id;
        }
        fill(line);
        if (list.children[index] !== line) list.insertBefore(line, list.children[index] || null);
      });
      old.forEach(line => line.remove());
    }

    function drawGroup(group, rows, words, now) {
      group.root.hidden = rows.length === 0;
      group.count.textContent = rows.length;
      group.more.hidden = rows.length <= group.shown;
      drawLines(group.list, rows.slice(0, group.shown).flatMap(row => linesOf(row, words, now)));
    }

    /** Quello che risponde la guida, o niente. Restituisce quante righe sono. */
    function drawGuide(asked) {
      const entries = !asked ? [] : asked.all ? [{ id: '', ...S.TEXTS.guide }] : asked.hits.slice(0, GUIDE_MAX).map(({ entry }) => entry);
      guide.hidden = !entries.length;
      drawLines(guideList, entries.map(entry => ({ id: entry.id, fill: line => fillEntry(line, entry) })));
      return entries.length;
    }

    /** I risultati di quello che c'è scritto adesso. Restituisce quanti sono, detto per il lettore dello schermo. */
    function draw() {
      const result = S.find(ctx.getTasks(), input.value, ctx.getLists(), ctx.getItems());
      const { words } = result;
      const rows = {
        open: result.open.map(task => ({ key: task.id, task })),
        things: result.things.map(item => ({ key: item.id, task: item, thing: true })),
        done: S.grouped(result.done, words),
        bin: ctx.bin().find(input.value).map(({ entry, task }) => ({ key: entry.id + ':' + task.id, task, entry }))
      };
      const now = new Date();
      const found = rows.open.length + rows.things.length + rows.done.length + rows.bin.length;
      const asked = words.length ? ctx.guide().sure(input.value) : null;
      const answers = drawGuide(asked);
      clear.hidden = !input.value;
      intro.hidden = tip.hidden = words.length > 0;
      none.hidden = !words.length || found > 0 || Boolean(asked && asked.question); // a una domanda risponde solo la guida
      if (!none.hidden) {
        const text = S.noneText(input.value, words);
        none.firstElementChild.textContent = text.title;
        none.lastElementChild.textContent = text.hint;
        none.lastElementChild.hidden = answers > 0;
      }
      groups.forEach(group => drawGroup(group, rows[group.key], words, now));
      return words.length ? S.countText(rows.open.length, rows.done.length, rows.things.length, answers, rows.bin.length) : '';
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
      opened.clear();
      body.scrollTop = 0;
      speak(draw());
    }

    const fitKeyboard = followKeyboard(sheet);

    function open() {
      sayWhere();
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

    /** Il fuoco sulla riga al posto `index` di un gruppo. */
    function focusLine(group, index) {
      const line = group.list.children[index];
      if (line) line.firstElementChild.focus({ preventScroll: true });
    }

    /** «Mostra altre»: altre 20 del gruppo; il fuoco va alla prima di loro, che prende il posto del pulsante. */
    function showMore(group) {
      const first = group.list.children.length;
      group.shown += S.LIMITS.page;
      draw();
      focusLine(group, first);
    }

    /** «12 volte»: apre le altre volte sotto la riga, dalla più recente, oppure le chiude. Il fuoco resta sul pulsante. */
    function toggleTimes(key) {
      if (!opened.delete(key)) opened.set(key, S.LIMITS.page);
      draw();
    }

    /** «Mostra altre volte»: altre 20 della riga aperta; il fuoco va alla prima, che prende il posto del pulsante. */
    function showMoreTimes(button) {
      const { key } = button.dataset;
      const group = groups.find(item => item.list.contains(button));
      const first = Array.from(group.list.children).indexOf(button.parentElement);
      opened.set(key, opened.get(key) + S.LIMITS.page);
      draw();
      focusLine(group, first);
    }

    /** Freccia giù e su: dal campo al primo risultato e da uno all'altro, compresi i «Mostra altre». A «12 volte» va Tab. */
    function onKeydown(event) {
      const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
      if (!step || event.isComposing || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
      const stops = [input, ...body.querySelectorAll('.hit, .hit-more, .search__more:not([hidden])')];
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
      const entry = event.target.closest('[data-entry]');
      if (entry) ctx.guide().open({ entry: entry.dataset.entry });
      const hit = event.target.closest('[data-hit]');
      if (hit) go(hit.dataset.hit);
      const deleted = event.target.closest('[data-bin]');
      if (deleted) ctx.bin().open({ entry: deleted.dataset.bin, task: deleted.dataset.task });
      const times = event.target.closest('.hit-times');
      if (times) toggleTimes(times.dataset.key);
      const moreTimes = event.target.closest('.hit-more');
      if (moreTimes) showMoreTimes(moreTimes);
      const more = groups.find(group => group.more.contains(event.target));
      if (more) showMore(more);
    });
    sheet.addEventListener('close', () => {
      if (sheet.open) return; // riaperto prima che arrivasse l'evento: vale l'apertura nuova
      speak('');
      if (chosen) ctx.focusCard(chosen);
      chosen = null;
    });

    return { open, sync };
  }

  Aura.searchUI = { init, followKeyboard };
})(window.Aura = window.Aura || {});
