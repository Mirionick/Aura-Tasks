/*
 * Aura Tasks — «Organizza la giornata» (P-008, passo 8.1): l'interfaccia. Specifica in docs/organizza-giornata.md.
 * Il pulsante «Organizza» (lo mettono app.js in Focus e ui-agenda.js accanto a «In giornata», con button()), il foglio con
 * il piano del giorno, da guardare e da cambiare con le spunte e con «la tua giornata» (prefs.organize), e il tocco su
 * «Organizza (N)», che dà l'ora alle attività e mostra l'avviso con «Annulla». Le regole sono di Aura.organize (js/organize.js).
 */
(function (Aura) {
  'use strict';

  const { utils, organize: O, agenda: A, tasks: T } = Aura;

  let ctx = null;
  let els = null;
  let day = null;        // il giorno del foglio aperto, 'YYYY-MM-DD'
  let excluded = new Set(); // gli id tolti dal piano con la spunta, finché il foglio resta aperto
  let shown = null;      // il piano che si vede nel foglio (render()): «Organizza (N)» applica solo questo
  let fitter = null;     // il ResizeObserver sulle altre parti delle righe con il pulsante (fit())
  let watched = [];      // le parti che fitter guarda
  let placed = [];       // i pulsanti nelle righe, da rifare quando la finestra cambia larghezza

  const byId = id => document.getElementById(id);
  // Adesso, in millisecondi: l'orologio di ctx.now() se c'è (i test), altrimenti quello vero
  const clock = () => (ctx.now ? ctx.now() : Date.now());

  /** «La tua giornata» salvata sul dispositivo (prefs.organize), sempre valida. */
  const range = () => O.cleanDay(ctx.getPrefs().organize);

  /** Il piano di adesso, per il giorno del foglio, con le spunte tolte e il focus in corso. */
  function current(now = clock()) {
    return O.plan(ctx.getState().tasks, { day, now, range: range(), exclude: Array.from(excluded), focus: ctx.focusSession() });
  }

  /**
   * Il pulsante «Organizza» del giorno `date`, oppure null se quel giorno non c'è niente da mettere in fila (o è passato).
   * Al lettore di schermo dice anche il giorno: «Organizza la giornata di oggi». `inHeader: false`: non sta nella riga di
   * un titolo ma in una riga sua, che va a capo da sola («La tua giornata»), e fit() non serve.
   */
  function button(date, now = new Date(clock()), { inHeader = true } = {}) {
    const today = utils.toISODate(now);
    const session = ctx.focusSession();
    if (!O.candidates(ctx.getState().tasks, date, today, session ? session.taskId : null).length) return null;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'organize-btn';
    btn.dataset.organizeDay = date;
    btn.setAttribute('aria-haspopup', 'dialog');
    btn.setAttribute('aria-label', 'Organizza la giornata di ' + A.dayWords(date, today));
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'icon');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');
    const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
    use.setAttribute('href', '#i-sparkle');
    svg.appendChild(use);
    const text = document.createElement('span');
    text.className = 'organize-btn__text';
    text.textContent = 'Organizza';
    btn.append(svg, text);
    if (inHeader) watch(btn);
    return btn;
  }

  /* ---------- Il pulsante nella riga del titolo ---------- */

  /**
   * «Organizza» nella riga del titolo, senza allungarla quando c'è posto (P-008). fit() sceglie, con le larghezze naturali
   * delle parti, le stesse in ogni modo (quindi la scelta non va avanti e indietro):
   * - la pillola intera, se ci sta nell'ultima riga accanto alle altre parti;
   * - altrimenti la sola stellina (.organize-btn--compact, con il nome per il lettore di schermo), se ci sta lei;
   * - altrimenti (testo grande, numeri lunghi) sopra il titolo e il pulsante, sotto il resto, come le intestazioni che
   *   col testo grande vanno a capo da sole (.is-organize-stacked sulla riga); la pillola intera se ci sta accanto al
   *   titolo. Solo in questo modo la riga si allunga.
   * Una riga che non va a capo (flex-wrap: nowrap) ha solo i primi due modi.
   * fit() gira da un ResizeObserver sulle altre parti della riga (titolo e numeri), che fit() non cambia di misura: così
   * la scelta arriva dopo il layout e prima che la pagina si disegni, senza letture forzate mentre l'app disegna e senza
   * il giro a vuoto dell'osservatore (la segnalazione «ResizeObserver loop»). Le parti si guardano appena il pulsante è
   * nella riga (alla fine del disegno, in un microtask) e così arriva anche il primo giro; quando si vedono (una scheda
   * nascosta che si apre) cambiano misura, e fit() rigira. La larghezza della riga la segue l'evento resize della
   * finestra (il telefono girato). Le righe ridisegnate escono dall'osservazione. Senza ResizeObserver fit() gira subito.
   */
  function watch(btn) {
    queueMicrotask(() => {
      const row = btn.parentElement;
      if (!row || !btn.isConnected) return;
      placed = placed.filter(el => el.isConnected).concat(btn);
      if (!fitter) {
        fit(btn);
        return;
      }
      watched = watched.filter(el => {
        if (el.isConnected) return true;
        fitter.unobserve(el);
        return false;
      });
      Array.from(row.children).forEach(el => {
        if (el === btn) return;
        fitter.observe(el);
        watched.push(el);
      });
    });
  }

  function onResize(entries) {
    const done = new Set();
    entries.forEach(({ target }) => {
      const btn = target.parentElement && target.parentElement.querySelector(':scope > .organize-btn');
      if (!btn || done.has(btn)) return;
      done.add(btn);
      fit(btn);
    });
  }

  function onWindowResize() {
    placed = placed.filter(el => el.isConnected);
    placed.forEach(fit);
  }

  /**
   * Le righe di `row` senza il pulsante, con le parti alla loro larghezza naturale: in fila e, se la riga va a capo
   * (flex-wrap), a capo dove ci andrebbero senza di lui. { width, gap, wrap, lines: [larghezza di ogni riga], first }:
   * `first` è la larghezza della prima parte (il titolo).
   */
  function measure(row, btn) {
    const cs = getComputedStyle(row);
    const gap = parseFloat(cs.columnGap) || 0;
    const width = row.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    const wrap = cs.flexWrap !== 'nowrap';
    const lines = [];
    let first = 0;
    Array.from(row.children).forEach(el => {
      if (el === btn) return;
      const size = el.scrollWidth + 1; // scrollWidth è arrotondato: un pixel di margine
      const last = lines.length - 1;
      if (last < 0) first = size;
      if (last >= 0 && (!wrap || lines[last] + gap + size <= width)) lines[last] += gap + size;
      else lines.push(size);
    });
    return { width, gap, wrap, lines, first };
  }

  /**
   * Sceglie il modo del pulsante (vedi sopra). Le larghezze del pulsante, intero e stellina, si misurano ogni volta: il
   * testo può cambiare misura con la pagina aperta («Dimensione testo» dell'iPhone, la spaziatura del testo), e allora
   * cambiano anche le parti della riga e fit() rigira. Le ultime misure restano in data-full e data-small.
   */
  function fit(btn) {
    const row = btn.parentElement;
    if (!row || !row.clientWidth) return; // nascosto: si misura quando si vede
    const was = btn.classList.contains('organize-btn--compact');
    const size = () => Math.ceil(btn.getBoundingClientRect().width);
    btn.classList.remove('organize-btn--compact');
    const full = size();
    btn.classList.add('organize-btn--compact');
    const small = size();
    btn.classList.toggle('organize-btn--compact', was);
    btn.dataset.full = String(full);
    btn.dataset.small = String(small);
    const { width, gap, wrap, lines, first } = measure(row, btn);
    const free = width - (lines.length ? lines[lines.length - 1] + gap : 0);
    const stacked = wrap && small > free;
    const compact = stacked ? first + gap + full > width : full > free;
    btn.classList.toggle('organize-btn--compact', compact);
    row.classList.toggle('is-organize-stacked', stacked);
  }

  /** Apre il foglio sul giorno `date`, con tutte le spunte. */
  function open(date) {
    day = date;
    excluded = new Set();
    render();
    ctx.setAutofocus(els.sheet, els.heading);
    ctx.openSheet(els.sheet);
    ctx.showPart(els.sheet, null);
  }

  const isOpen = () => Boolean(els) && els.sheet.open;

  /** Dopo ogni disegno dell'app: con il foglio aperto il piano si rifà con le attività di adesso. */
  function refresh() {
    if (isOpen()) render();
  }

  /**
   * Ogni minuto, dall'orologio di app.js: con il foglio aperto, se con l'ora che passa la giornata comincia più tardi (oggi
   * si parte sempre dopo adesso, o dopo la fine del focus), il piano si rifà. Altrimenti niente cambia, e le righe restano.
   */
  function tick() {
    if (isOpen() && current().begin !== shown.begin) render();
  }

  /* ---------- Il foglio ---------- */

  function render() {
    const now = clock();
    const today = utils.todayISO(now);
    if (day < today) day = today; // a mezzanotte, con il foglio aperto, il giorno passato diventa oggi
    const spot = focusedId();
    const result = current(now);
    shown = result;
    const window = range();
    els.day.textContent = A.dayTitle(day, today);
    syncPicker(els.from, els.fromLabel, 'Dalle ', window.from);
    syncPicker(els.to, els.toLabel, 'Alle ', window.to);
    // L'errore segue gli orari nei campi: riaprendo il foglio ci sono di nuovo quelli salvati, e un errore di prima sparisce
    checkRange();

    els.list.replaceChildren(...rows(result, today));
    els.list.hidden = !els.list.firstChild;
    els.offList.replaceChildren(...result.off.map(task => planRow(task, null, today, false)));
    els.off.hidden = !result.off.length;
    els.leftList.replaceChildren(...result.left.map(task => leftRow(task)));
    els.left.hidden = !result.left.length;

    const count = result.items.length;
    const late = result.items.some(item => item.late);
    els.why.hidden = !count;
    els.why.textContent = (late ? 'Prima quelle in ritardo, poi le più impegnative' : 'Le più impegnative') +
      ' appena c\'è posto, con ' + O.ORGANIZE.pause + ' minuti di pausa tra una cosa e l\'altra.';
    els.remind.hidden = !count || !ctx.remindersOn();
    els.repeats.textContent = O.repeatsText(result.repeats);
    els.repeats.hidden = !els.repeats.textContent;
    els.status.textContent = statusText(result, today, window);
    els.count.textContent = count ? 'Nel piano: ' + count + ' attività.' : '';
    // Oggi senza più posto: al posto di «Organizza» c'è «Organizza domani»
    els.tomorrow.hidden = !(day === today && !count && result.left.length);
    els.apply.hidden = !els.tomorrow.hidden;
    els.applyText.textContent = count ? O.applyLabel(count) : 'Organizza';
    els.apply.disabled = !count;
    restoreFocus(spot);
  }

  /** «Dalle 09:00» sul selettore, e l'orario dentro il campo (se non è quello che si sta scrivendo). */
  function syncPicker(input, label, prefix, value) {
    label.textContent = prefix + value;
    if (document.activeElement !== input) input.value = value;
  }

  /** La frase sopra il piano quando non c'è niente da applicare, altrimenti ''. */
  function statusText(result, today, window) {
    if (result.items.length) return '';
    // Solo oggi la giornata può essere finita: un altro giorno comincia all'inizio della giornata, 30 minuti prima della fine
    if (result.begin >= result.end) return 'Oggi la tua giornata è finita: andava fino alle ' + window.to + '.';
    if (result.left.length) return day === today ? 'Oggi non c\'è più posto nella tua giornata.' : 'Non c\'è posto nella tua giornata.';
    if (result.off.length) return 'Hai tolto tutto dal piano: rimetti una spunta per organizzare.';
    return 'Non c\'è niente da mettere in fila.';
  }

  /** Le righe del piano: le attività con la loro ora e, tra loro, gli impegni in grigio; in ordine d'ora. */
  function rows(result, today) {
    const list = result.items.map(item => ({ at: item.start, tie: 1, el: planRow(item.task, item, today, true) }))
      .concat(result.busy.map(block => ({ at: block.start, tie: 0, el: busyRow(block) })));
    return list.sort((a, b) => a.at - b.at || a.tie - b.tie).map(row => row.el);
  }

  /** Una riga con la spunta: `item` è la sua ora nel piano ({ start, late }), oppure null se è tolta dal piano. */
  function planRow(task, item, today, checked) {
    const node = els.template.content.firstElementChild.cloneNode(true);
    const time = item ? A.formatMinutes(item.start) : '';
    node.querySelector('.organize-row__time').textContent = time;
    const input = node.querySelector('.organize-item__input');
    input.checked = checked;
    input.dataset.id = task.id;
    const title = node.querySelector('.organize-item__title');
    title.textContent = task.title;
    if (time) {
      const spoken = document.createElement('span');
      spoken.className = 'sr-only';
      spoken.textContent = ', alle ' + time;
      title.appendChild(spoken);
    }
    node.querySelector('.organize-item__duration').textContent = utils.formatDuration(task.duration);
    const pill = node.querySelector('.pill');
    pill.classList.add('pill--' + task.energy);
    pill.querySelector('.energy-bars').setAttribute('data-level', (T.ENERGY[task.energy] || T.ENERGY.medium).order);
    pill.querySelector('.pill__text').textContent = (T.ENERGY[task.energy] || T.ENERGY.medium).label;
    const late = node.querySelector('.organize-item__late');
    if (task.date < today) {
      late.hidden = false;
      late.textContent = O.lateText(task, today);
    }
    if (!checked) node.classList.add('is-off');
    return node;
  }

  /** Un impegno del giorno, in grigio e senza spunta: c'è già, il piano gli gira intorno. */
  function busyRow(block) {
    const li = document.createElement('li');
    li.className = 'organize-row organize-row--busy';
    const time = document.createElement('span');
    time.className = 'organize-row__time';
    time.textContent = A.formatMinutes(block.start);
    const body = document.createElement('span');
    body.className = 'organize-busy';
    const title = document.createElement('span');
    title.className = 'organize-busy__title';
    const spoken = document.createElement('span');
    spoken.className = 'sr-only';
    spoken.textContent = 'Impegno alle ' + A.formatMinutes(block.start) + ': ';
    title.append(spoken, document.createTextNode(block.task.title));
    const meta = document.createElement('span');
    meta.className = 'organize-busy__meta';
    meta.textContent = utils.formatDuration(block.task.duration) + (block.back ? ' · torna, si ripete' : ' · impegno');
    body.append(title, meta);
    li.append(time, body);
    return li;
  }

  /** Un'attività che non ci sta: resta senza ora. */
  function leftRow(task) {
    const li = document.createElement('li');
    li.className = 'organize-row organize-row--left';
    const body = document.createElement('span');
    body.className = 'organize-busy';
    const title = document.createElement('span');
    title.className = 'organize-busy__title';
    title.textContent = task.title;
    const meta = document.createElement('span');
    meta.className = 'organize-busy__meta';
    meta.textContent = utils.formatDuration(task.duration) + ' · resta senza ora';
    body.append(title, meta);
    li.append(document.createElement('span'), body);
    return li;
  }

  /** La spunta che aveva il fuoco, per ritrovarla dopo che il piano si è rifatto (le righe cambiano posto). */
  function focusedId() {
    const active = document.activeElement;
    return active && active.classList && active.classList.contains('organize-item__input') && els.sheet.contains(active) ? active.dataset.id : null;
  }

  function restoreFocus(id) {
    if (!id) return;
    const input = els.sheet.querySelector('.organize-item__input[data-id="' + CSS.escape(id) + '"]');
    if (input) input.focus({ preventScroll: false });
  }

  /* ---------- Gesti ---------- */

  function onToggle(event) {
    const input = event.target;
    if (!input.classList || !input.classList.contains('organize-item__input')) return;
    if (input.checked) excluded.delete(input.dataset.id);
    else excluded.add(input.dataset.id);
    render();
  }

  /**
   * L'errore sotto i due orari, secondo quelli che ci sono adesso nei campi: vero se la giornata dura almeno
   * ORGANIZE.minDay minuti. A metà scrittura (un orario non ancora intero) l'errore resta com'era, e restituisce false.
   */
  function checkRange() {
    const from = els.from.value;
    const to = els.to.value;
    if (!utils.isTime(from) || !utils.isTime(to)) return false; // a metà scrittura: si aspetta
    const ok = A.toMinutes(to) - A.toMinutes(from) >= O.ORGANIZE.minDay;
    els.rangeError.hidden = ok;
    els.rangeError.textContent = ok ? '' : 'La giornata finisce almeno ' + O.ORGANIZE.minDay + ' minuti dopo l\'inizio.';
    els.from.setAttribute('aria-invalid', String(!ok));
    els.to.setAttribute('aria-invalid', String(!ok));
    return ok;
  }

  /** Un orario della giornata cambiato: si salva solo se la giornata resta valida. */
  function onRange() {
    if (!checkRange()) return;
    ctx.setPrefs({ organize: { from: els.from.value, to: els.to.value } });
    render();
  }

  function onTomorrow() {
    day = utils.addDays(utils.todayISO(clock()), 1);
    excluded = new Set();
    render();
    els.heading.focus();
  }

  /** «Organizza (N)»: il piano che si vede prende le sue ore; l'avviso con «Annulla» rimette tutto com'era. */
  /** Le stesse attività alle stesse ore. */
  const samePlan = (a, b) => a.items.length === b.items.length &&
    a.items.every((item, i) => item.task.id === b.items[i].task.id && item.start === b.items[i].start);

  function onApply() {
    const result = current();
    // Intanto il piano è cambiato (oggi l'ora è andata avanti, o sono cambiate le attività): prima si mostra quello nuovo,
    // e con un altro tocco si applica. Così si applica sempre il piano che si vede.
    if (!samePlan(result, shown)) {
      render();
      if (result.items.length) els.status.textContent = 'Il piano è cambiato: ecco quello di adesso.';
      return;
    }
    const done = O.apply(ctx.getState().tasks, result.items, day);
    if (!done.count) {
      render();
      return;
    }
    if (!ctx.commit(done.tasks)) return;
    ctx.closeSheet(els.sheet);
    ctx.showToast(O.doneText(done.count), {
      action: 'Annulla',
      onAction: () => {
        const back = O.undo(ctx.getState().tasks, done.changes);
        if (back.count) ctx.commit(back.tasks);
      }
    });
  }

  /**
   * Chiuso il foglio, il fuoco torna su «Organizza», come per ogni foglio. Se intanto quel pulsante è stato ridisegnato
   * (dopo «Organizza (N)», o per una sincronizzazione), il fuoco andrebbe perso: va su quello nuovo dello stesso giorno, se
   * si vede, altrimenti sulla pagina (#main), come fa app.js dopo la modifica di un'attività. All'evento «close» il fuoco
   * perso può essere ancora dentro il foglio chiuso (il browser lo toglie dopo): vale come perso.
   */
  function onClosed() {
    const current = document.activeElement;
    if (current && current !== document.body && !els.sheet.contains(current)) return;
    const btn = Array.from(document.querySelectorAll('.organize-btn')).find(el => el.dataset.organizeDay === day && el.getClientRects().length);
    const target = btn || byId('main');
    if (target) target.focus({ preventScroll: true });
  }

  /** Un tocco su «Organizza», dovunque sia (Focus, Agenda, «La tua giornata»): un solo ascoltatore sul documento. */
  function onDocumentClick(event) {
    const btn = event.target.closest && event.target.closest('.organize-btn');
    if (btn) open(btn.dataset.organizeDay);
  }

  function init(context) {
    ctx = context;
    els = {
      sheet: byId('organize-sheet'),
      heading: byId('organize-sheet-title'),
      day: byId('organize-day'),
      from: byId('organize-from'),
      fromLabel: byId('organize-from-label'),
      to: byId('organize-to'),
      toLabel: byId('organize-to-label'),
      rangeError: byId('organize-range-error'),
      status: byId('organize-status'),
      count: byId('organize-count'),
      list: byId('organize-list'),
      off: byId('organize-off'),
      offList: byId('organize-off-list'),
      left: byId('organize-left'),
      leftList: byId('organize-left-list'),
      why: byId('organize-why'),
      remind: byId('organize-remind'),
      repeats: byId('organize-repeats'),
      tomorrow: byId('organize-tomorrow'),
      apply: byId('organize-apply'),
      applyText: byId('organize-apply-text'),
      template: byId('organize-row-template')
    };
    ctx.setupSheet(els.sheet);
    els.sheet.addEventListener('change', onToggle);
    els.sheet.addEventListener('close', onClosed);
    els.from.addEventListener('input', onRange);
    els.to.addEventListener('input', onRange);
    els.from.addEventListener('change', onRange);
    els.to.addEventListener('change', onRange);
    els.tomorrow.addEventListener('click', onTomorrow);
    els.apply.addEventListener('click', onApply);
    document.addEventListener('click', onDocumentClick);
    if (fitter) fitter.disconnect();
    watched = [];
    placed = [];
    fitter = typeof ResizeObserver === 'function' ? new ResizeObserver(onResize) : null;
    window.addEventListener('resize', onWindowResize); // una volta sola anche se init() gira di nuovo (la stessa funzione)
    return { button, open, refresh, tick, isOpen, fit };
  }

  Aura.organizeUI = { init };
})(window.Aura = window.Aura || {});
