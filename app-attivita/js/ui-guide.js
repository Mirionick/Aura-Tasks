/*
 * Aura Tasks — il foglio «Che cosa sa fare Aura» (P-017; specifica in docs/guida.md): gli argomenti, che si aprono con un
 * tocco, e in cima un campo che cerca tra tutte le voci. «Prova» apre un esempio già scritto; «Mostrami» porta dove sta la
 * cosa e la segna per un momento, e da lì un avviso riporta alla guida, com'era. Alle domande fatte ad Aura, a Siri o in
 * «Cerca» (passo 17.2) rispondono le stesse voci, e quelle arrivate da poco stanno anche in cima, in «Novità» (passo 17.3).
 * Da sola la guida non cambia niente. I testi e la ricerca sono in js/guide.js, js/ask.js e js/news.js; dove porta ogni
 * pulsante lo dice app.js. I testi passano solo da textContent.
 */
(function (Aura) {
  'use strict';

  const { guide: G, ask: K, news: N, motion: M, foldsUI: FoldsUI, searchUI: SearchUI } = Aura;

  const SPEAK_MS = 700; // come in «Cerca»: il lettore dello schermo sente quante voci ci sono quando si smette di scrivere
  const FOUND_MAX = 12; // le voci trovate che si vedono: di più non aiutano a scegliere
  const MARK_MS = 2600; // quanto resta il bordo intorno a quello che si cercava (.is-shown in css/style.css)
  const BACK_MS = 8000; // quanto resta l'avviso con «Torna alla guida»
  const CLOSE_MS = 700; // al massimo: una pagina nascosta non finisce le animazioni con cui i fogli si chiudono
  const TEXTS = {
    here: 'È qui',
    back: 'Torna alla guida',
    open: 'Apri la guida',
    source: 'Un esempio della guida: cambialo, aggiungilo o chiudi',
    news: 'Novità',
    latest: 'Le ultime cose arrivate',
    fresh: 'Nuova'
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
   * - getNews() e sawNews(): fin dove si è arrivati con le novità (Aura.news), e «si sono viste»;
   * - hasScreenKeyboard(), showToast, openSheet, closeSheet, closeAllSheets, setupSheet e setAutofocus.
   * Restituisce:
   * - open({ query, entry, asked, news }): il foglio, dall'inizio e con gli argomenti chiusi. Con `query`, una domanda, ha già
   *   le risposte; con `entry`, l'id di una voce, è aperto lì, e con `news` su «Novità». `asked`, { label, add }: la domanda
   *   viene da fuori, e potrebbe non esserlo; `label` dice da dove («Da Siri»), add() la mette tra le attività;
   * - news(): le novità di questo dispositivo, e untold(): quelle che l'avviso deve ancora dire (Aura.news);
   * - read(text): che cosa risponde a una frase detta ad Aura o a Siri, e sure(text): a quello che si scrive in «Cerca»
   *   (Aura.ask), con le voci che valgono qui e adesso;
   * - canShow(entry) e show(entry, from): «Mostrami» da un altro foglio, `from`, che si chiude. Falso se intanto lì non c'è
   *   più niente da mostrare;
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
    const askedRow = byId('guide-asked');
    const askedText = byId('guide-asked-text');
    const topicTemplate = byId('guide-topic-template');
    const entryTemplate = byId('guide-entry-template');
    let topics = [];
    let lines = []; // le voci nel foglio, tra gli argomenti e tra quelle trovate: { entry, node, when, show }
    let left = null; // da dove si è usciti con «Mostrami»: { top, button }; null se non dalla guida
    let addAsked = null; // mette tra le attività la domanda arrivata da fuori
    let timer = null;

    const topicsHere = () => G.topicsFor(ctx.here());
    const canShow = entry => Boolean(entry.go && ctx.place(entry.go));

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
      show.addEventListener('click', () => {
        if (go(entry, sheet, show)) return;
        refresh(); // cambiata intanto, da un altro dispositivo o da Siri
        heading.focus({ preventScroll: true });
      });
      lines.push({ entry, node, when, show });
      return node;
    }

    function buildFold({ id, icon, title }, nodes) {
      const root = topicTemplate.content.firstElementChild.cloneNode(true);
      const entries = root.querySelector('.fold__body');
      root.querySelector('use').setAttribute('href', '#i-' + icon);
      root.querySelector('.fold__name').textContent = title;
      entries.id = 'guide-topic-' + id;
      entries.append(...nodes);
      const fold = FoldsUI.createFold(root);
      fold.button.setAttribute('aria-controls', entries.id);
      return { root, fold };
    }

    function buildTopic(topic) {
      const made = buildFold(topic, topic.entries.map(entry => buildEntry(entry)));
      made.fold.show(topic.hint);
      return made;
    }

    const news = () => N.list(ctx.getNews(), topicsHere());

    /** «Novità», in cima: le voci arrivate da poco, con il loro argomento. Aperta, non sono più da vedere. Null se non ce ne sono. */
    function buildNews() {
      const latest = news();
      if (!latest.length) return null;
      const label = ({ topic, fresh }) => (fresh ? TEXTS.fresh + '\u00a0· ' : '') + topic.title;
      const made = buildFold({ id: 'news', icon: 'sparkle', title: TEXTS.news }, latest.map(one => buildEntry(one.entry, label(one))));
      const count = N.fresh(latest).length;
      made.fold.show(count ? N.countText(count) : TEXTS.latest, count > 0);
      made.fold.button.addEventListener('click', () => { if (made.fold.isOpen()) saw(made.fold); });
      return made;
    }

    function saw(fold) {
      fold.show(TEXTS.latest);
      ctx.sawNews();
    }

    /** «Mostrami» c'è se adesso c'è qualcosa da mostrare; altrimenti la voce dice quando compare. */
    function refresh() {
      lines.forEach(({ entry, when, show }) => {
        const can = canShow(entry);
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

    /** Le voci trovate al posto degli argomenti, che tornano svuotando il campo, quando non si trova niente o a chi chiede di tutto. */
    function search() {
      const query = input.value.replace(/\s+/g, ' ').trim();
      const { all, hits: every } = K.search(query, topics);
      const hits = every.slice(0, FOUND_MAX);
      const missing = !all && !hits.length && query.length > 2; // con una o due lettere si sta ancora cominciando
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

    /**
     * «Mostrami» da un foglio, la guida o un altro. Sopra la guida gli altri fogli si aprono, e chiudendoli si torna lì; un
     * foglio che non è lei si chiude. Falso se adesso non c'è niente da mostrare.
     */
    function go(entry, from, button = null) {
      const place = ctx.place(entry.go);
      if (!place) return false;
      if (place.open) {
        if (from !== sheet) ctx.closeSheet(from);
        place.open();
        if (place.target) mark(place.target());
        return true;
      }
      left = button && { top: body.scrollTop, button };
      const under = place.host ? [from] : Array.from(document.querySelectorAll('dialog.sheet[open]'));
      place.enter();
      if (place.host) ctx.closeSheet(from);
      else ctx.closeAllSheets();
      whenClosed(under).then(() => arrive(place, entry));
      return true;
    }

    function arrive(place, entry) {
      const target = place.target();
      const there = Boolean(target) && target.getClientRects().length > 0;
      if (there) {
        mark(target, place.focus ? place.focus() : target);
        if (place.show) place.show();
      }
      const next = left ? { action: TEXTS.back, onAction: back } : { action: TEXTS.open, onAction: () => open({ entry: entry.id }) };
      ctx.showToast(there ? entry.at || TEXTS.here : entry.when, { kind: 'guide', host: place.host, duration: BACK_MS, ...next });
    }

    /* ---------- Il foglio ---------- */

    const fit = SearchUI.followKeyboard(sheet);

    function show(focus) {
      const already = sheet.open; // «Mostrami» di «Avere l'ultima versione» porta a «Novità», qui in cima
      ctx.setAutofocus(sheet, focus);
      ctx.openSheet(sheet);
      if (already) focus.focus({ preventScroll: true });
      fit();
    }

    /** La domanda viene da fuori: la riga che lo dice, con il pulsante per chi non stava chiedendo niente. */
    function setAsked(asked) {
      askedRow.hidden = !asked;
      askedText.textContent = asked ? asked.label : '';
      addAsked = asked && asked.add;
    }

    function open({ query = '', entry = null, asked = null, news: toNews = false } = {}) {
      topics = topicsHere();
      lines = [];
      left = null;
      input.value = query;
      const latest = buildNews();
      const folds = topics.map(buildTopic);
      list.replaceChildren(...[latest, ...folds].filter(Boolean).map(({ root }) => root));
      setAsked(asked);
      search();
      if (toNews && latest) {
        latest.fold.open();
        saw(latest.fold);
      }
      show(toNews && latest ? latest.fold.button : heading);
      body.scrollTop = 0;
      if (!entry) return;
      const at = topics.findIndex(topic => topic.entries.some(({ id }) => id === entry));
      if (at < 0) return;
      folds[at].fold.open();
      mark(lines.find(line => line.entry.id === entry && folds[at].root.contains(line.node)).node); // non la sua copia in «Novità»
    }

    /** «Torna alla guida»: com'era, con il fuoco sul «Mostrami» da cui si era partiti. */
    function back() {
      refresh();
      show(left.button.hidden ? heading : left.button);
      body.scrollTop = left.top;
    }

    /** Quello che c'è nel campo è cambiato: non è più la domanda arrivata da fuori. */
    function changed() {
      setAsked(null);
      search();
    }

    ctx.setupSheet(sheet);
    input.addEventListener('input', changed);
    byId('guide-asked-add').addEventListener('click', () => addAsked());
    clear.addEventListener('click', () => {
      input.value = '';
      changed();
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

    return {
      open,
      read: text => K.read(text, topicsHere()),
      sure: text => K.sure(text, topicsHere()),
      news,
      untold: () => N.untold(ctx.getNews(), topicsHere()),
      canShow,
      show: (entry, from) => go(entry, from),
      host: () => (sheet.open ? sheet : null),
      refresh
    };
  }

  Aura.guideUI = { init, mark, TEXTS, MARK_MS };
})(window.Aura = window.Aura || {});
