/*
 * Aura Tasks — il foglio «Che cosa sa fare Aura» (P-017, passo 17.1; specifica in docs/guida.md): gli argomenti, che si
 * aprono con un tocco, e in cima un campo che cerca tra tutte le voci. «Prova» apre un esempio già scritto; «Mostrami» porta
 * dove sta la cosa e la segna per un momento, e da lì un avviso riporta alla guida, com'era. Da sola la guida non salva e non
 * cambia niente. I testi e la ricerca sono in js/guide.js; dove porta ogni pulsante lo dice app.js. I testi passano solo da
 * textContent.
 */
(function (Aura) {
  'use strict';

  const { guide: G, motion: M, foldsUI: FoldsUI, searchUI: SearchUI } = Aura;

  const SPEAK_MS = 700; // come in «Cerca»: il lettore dello schermo sente quante voci ci sono quando si smette di scrivere
  const FOUND_MAX = 12; // le voci trovate che si vedono: di più non aiutano a scegliere
  const MARK_MS = 2600; // quanto resta il bordo intorno a quello che si cercava (.is-shown in css/style.css)
  const BACK_MS = 8000; // quanto resta l'avviso con «Torna alla guida»
  const CLOSE_MS = 700; // al massimo: una pagina nascosta non finisce le animazioni con cui i fogli si chiudono
  const TEXTS = {
    here: 'È qui',
    back: 'Torna alla guida',
    source: 'Un esempio della guida: cambialo, aggiungilo o chiudi'
  };

  let marked = null; // quello che si sta segnando: { target, timer, fade }

  /** Toglie il bordo, anche se il suo tempo non è finito. */
  function unmark() {
    if (!marked) return;
    clearTimeout(marked.timer);
    if (marked.fade) marked.fade.cancel();
    marked.target.classList.remove('is-shown');
    marked = null;
  }

  /** Alla fine il bordo sfuma. Da qui e non da css/style.css: un'animazione della classe farebbe ripartire quella dell'elemento. */
  function fade() {
    marked.fade = marked.target.animate([{ outlineColor: 'transparent' }], { duration: M.ms('move'), fill: 'forwards' });
    marked.timer = setTimeout(unmark, M.ms('move'));
  }

  /** Quando questi fogli, che si stanno chiudendo, si sono chiusi: solo allora il fuoco può andare su quello che c'è sotto. */
  function whenClosed(sheets) {
    const each = sheets.filter(sheet => sheet.open)
      .map(sheet => new Promise(resolve => { sheet.addEventListener('close', resolve, { once: true }); }));
    return Promise.race([Promise.all(each), new Promise(resolve => { setTimeout(resolve, CLOSE_MS); })]);
  }

  /**
   * Porta in vista `target` e lo segna con un bordo, per un momento. Il fuoco va lì, o su `focus`: ci arrivano così anche la
   * tastiera e il lettore dello schermo. Una sezione, che da sola il fuoco non lo prende, lo prende finché ce l'ha.
   */
  function mark(target, focus = target) {
    unmark();
    target.classList.add('is-shown');
    marked = { target, timer: setTimeout(M.canAnimate() ? fade : unmark, MARK_MS), fade: null };
    if (focus.tabIndex < 0 && !focus.hasAttribute('tabindex')) {
      focus.setAttribute('tabindex', '-1');
      focus.addEventListener('blur', () => focus.removeAttribute('tabindex'), { once: true });
    }
    focus.focus({ preventScroll: true });
    const tall = target.offsetHeight > window.innerHeight * 0.6; // più alta dello schermo: si parte dal suo inizio
    target.scrollIntoView({ block: tall ? 'start' : 'center', behavior: M.reduced() ? 'auto' : 'smooth' });
  }

  /**
   * `ctx` viene da app.js:
   * - here(): che cosa c'è su questo dispositivo (Aura.guide.topicsFor);
   * - place(go): dove porta «Mostrami» adesso, o null se lì non c'è niente da mostrare. Un foglio da aprire sopra la guida,
   *   { open, target }, con la cosa da segnare, se è dentro; oppure un punto della pagina, { enter, target, focus, show }, o
   *   di un foglio che sta sotto, con `host`: enter() ci va, target() è quello da segnare, focus() chi prende il fuoco e
   *   show(), se c'è, fa vedere il gesto;
   * - attempt(say): «Prova», l'esempio in «Nuova attività»;
   * - hasScreenKeyboard(), showToast, openSheet, closeSheet, closeAllSheets, setupSheet e setAutofocus.
   * Restituisce:
   * - open(): il foglio dall'inizio, con gli argomenti chiusi;
   * - host(): il foglio, se è aperto, per gli avvisi di quello che gli si apre sopra; altrimenti null;
   * - refresh(): quello che si può mostrare può essere cambiato, per esempio tornando da un altro foglio.
   */
  function init(ctx) {
    const byId = id => document.getElementById(id);
    const sheet = byId('guide-sheet');
    const heading = byId('guide-sheet-title');
    const input = byId('guide-input');
    const clear = byId('guide-clear');
    const body = byId('guide-body');
    const status = byId('guide-status');
    const none = byId('guide-none');
    const noneTitle = byId('guide-none-title');
    const results = byId('guide-results');
    const found = byId('guide-found');
    const list = byId('guide-topics');
    const topicTemplate = byId('guide-topic-template');
    const entryTemplate = byId('guide-entry-template');
    let topics = [];
    let lines = []; // le voci nel foglio, tra gli argomenti e tra quelle trovate: { entry, when, show }
    let left = null; // da dove si è usciti con «Mostrami»: { top, button }
    let timer = null;

    /* ---------- Disegno ---------- */

    /** Una voce. `topic`: il nome del suo argomento, che si scrive solo tra quelle trovate. */
    function buildEntry(entry, topic = '') {
      const node = entryTemplate.content.firstElementChild.cloneNode(true);
      const part = name => node.querySelector('.guide-entry__' + name);
      const [where, say, when, show] = ['topic', 'say', 'when', 'show'].map(part);
      where.textContent = topic;
      where.hidden = !topic;
      part('title').textContent = entry.title;
      part('text').textContent = entry.text;
      say.hidden = !entry.say;
      say.querySelector('.guide-entry__words').textContent = entry.say ? '«' + entry.say + '»' : '';
      say.addEventListener('click', () => ctx.attempt(entry.say));
      when.textContent = entry.when || '';
      show.querySelector('.sr-only').textContent = ': ' + entry.title; // «Mostrami» da solo, tra tanti uguali, non dice che cosa
      show.addEventListener('click', () => go(entry, show));
      lines.push({ entry, when, show });
      return node;
    }

    function buildTopic(topic) {
      const node = topicTemplate.content.firstElementChild.cloneNode(true);
      const entries = node.querySelector('.fold__body');
      node.querySelector('use').setAttribute('href', '#i-' + topic.icon);
      node.querySelector('.fold__name').textContent = topic.title;
      entries.id = 'guide-topic-' + topic.id;
      entries.append(...topic.entries.map(entry => buildEntry(entry)));
      FoldsUI.createFold(node).show(topic.hint);
      node.querySelector('.fold__button').setAttribute('aria-controls', entries.id);
      return node;
    }

    /** «Mostrami» c'è se adesso c'è qualcosa da mostrare; altrimenti la voce dice quando compare. */
    function refresh() {
      lines.forEach(({ entry, when, show }) => {
        const can = Boolean(entry.go && ctx.place(entry.go));
        show.hidden = !can;
        when.hidden = can || !entry.when;
      });
    }

    /* ---------- La ricerca ---------- */

    /** Un testo svuotato e riscritto si sente anche quando il numero è quello di prima. */
    function speak(text) {
      clearTimeout(timer);
      status.textContent = '';
      if (text) timer = setTimeout(() => { status.textContent = text; }, SPEAK_MS);
    }

    /** Le voci trovate al posto degli argomenti, che tornano svuotando il campo o quando non si trova niente. */
    function search() {
      const query = input.value.replace(/\s+/g, ' ').trim();
      const hits = G.find(query, topics).slice(0, FOUND_MAX);
      const missing = !hits.length && query.length > 2; // con una o due lettere si sta ancora cominciando
      lines = lines.filter(({ show }) => !found.contains(show));
      found.replaceChildren(...hits.map(({ topic, entry }) => buildEntry(entry, topic.title)));
      results.hidden = !hits.length;
      list.hidden = hits.length > 0;
      none.hidden = !missing;
      noneTitle.textContent = missing ? 'Niente con «' + query + '»' : '';
      clear.hidden = !input.value;
      body.scrollTop = 0;
      refresh();
      speak(hits.length || missing ? G.countText(hits.length) : '');
    }

    /* ---------- «Mostrami» ---------- */

    function go(entry, button) {
      const place = ctx.place(entry.go);
      if (!place) { // cambiata intanto, da un altro dispositivo o da Siri
        refresh();
        heading.focus({ preventScroll: true });
        return;
      }
      if (place.open) {
        place.open();
        if (place.target) mark(place.target());
        return;
      }
      left = { top: body.scrollTop, button };
      const under = place.host ? [sheet] : Array.from(document.querySelectorAll('dialog.sheet[open]'));
      place.enter();
      if (place.host) ctx.closeSheet(sheet);
      else ctx.closeAllSheets();
      whenClosed(under).then(() => arrive(place, entry));
    }

    function arrive(place, entry) {
      const target = place.target();
      const there = Boolean(target) && target.getClientRects().length > 0;
      if (there) {
        mark(target, place.focus ? place.focus() : target);
        if (place.show) place.show();
      }
      ctx.showToast(there ? entry.at || TEXTS.here : entry.when, { host: place.host, action: TEXTS.back, duration: BACK_MS, onAction: back });
    }

    /* ---------- Il foglio ---------- */

    const fit = SearchUI.followKeyboard(sheet);

    function show(focus) {
      ctx.setAutofocus(sheet, focus);
      ctx.openSheet(sheet);
      fit();
    }

    function open() {
      topics = G.topicsFor(ctx.here());
      lines = [];
      left = null;
      input.value = '';
      list.replaceChildren(...topics.map(buildTopic));
      search();
      show(heading);
      body.scrollTop = 0;
    }

    /** «Torna alla guida»: com'era, con il fuoco sul «Mostrami» da cui si era partiti. */
    function back() {
      refresh();
      show(left.button.hidden ? heading : left.button);
      body.scrollTop = left.top;
    }

    ctx.setupSheet(sheet);
    input.addEventListener('input', search);
    clear.addEventListener('click', () => {
      input.value = '';
      search();
      input.focus({ preventScroll: true });
    });
    // Invio: la prima voce trovata; sul telefono («cerca») si chiude la tastiera, che ne copriva metà
    byId('guide-form').addEventListener('submit', event => {
      event.preventDefault();
      const first = found.querySelector('button:not([hidden])');
      if (ctx.hasScreenKeyboard()) input.blur();
      else if (first) first.focus();
    });
    sheet.addEventListener('close', () => { if (!sheet.open) speak(''); });

    return { open, refresh, host: () => (sheet.open ? sheet : null) };
  }

  Aura.guideUI = { init, mark, TEXTS, MARK_MS };
})(window.Aura = window.Aura || {});
