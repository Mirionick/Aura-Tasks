/*
 * Aura Tasks — Aura si ricorda, nel foglio «Nuova attività» (P-014, passo 14.3; specifica in docs/si-ricorda.md): sotto il
 * titolo la riga «Come l'ultima volta: …», il pulsante che aggiunge anche la nota e i passi di allora, e i titoli già usati
 * mentre si scrive. Che cosa riportare lo dice js/recall.js; i campi li scrive app.js. I testi passano solo da textContent.
 */
(function (Aura) {
  'use strict';

  const { utils, recall: R } = Aura;

  const WAIT = 200; // ms: si guarda quando le dita si fermano, così «spesa domani» non accende e spegne la riga a ogni lettera
  const FIELDS = ['duration', 'energy', 'list'];
  const finePointer = window.matchMedia('(pointer: fine)');

  /**
   * `els`: { line (la riga) e text (il suo testo), more (il pulsante della nota e dei passi) e moreText, used (i titoli
   * già usati), template (il modello di uno di loro), live (per il lettore dello schermo), inputs (i campi in cui si scrive
   * un titolo) }.
   * `ctx` viene da app.js: getState(); title(), il titolo scritto adesso; fields, per durata, energia e lista, ognuno con
   * read() (com'è adesso) e write(valore), che prende un valore di Aura.recall.details() o quello di una read() di prima;
   * room(), { note, steps }: true se nel foglio non ce ne sono ancora; useTitle(titolo), che lo scrive nella frase o nel suo
   * campo; addExtras({ note, steps }); focusTitle(). Restituisce:
   * - reset(active): a ogni apertura del foglio; `active` solo in «Nuova attività»;
   * - own(field): un valore scelto a mano, o già proposto dal foglio: da qui in poi il ricordo non lo tocca;
   * - typed(): il titolo è cambiato, si guarda tra un attimo; look(): si guarda subito, senza proporre titoli;
   * - settle(): prima di salvare, quello che aspettava;
   * - lift() e back(said): prima e dopo che la frase riscriva i campi. Tra le due i campi sono come senza il ricordo;
   *   `said` ({ duration, energy, list }) sono quelli che dice la frase, e valgono loro;
   * - without(field): com'è un campo senza il ricordo, che vale solo per quel titolo (come lo dà la sua read());
   * - picked(): { own, said }, i campi scelti a mano e quelli detti dalla frase ({ duration, energy, list }, a true).
   */
  function create(els, ctx) {
    let active = false;
    let own = {};      // scelti a mano
    let said = {};     // detti dalla frase
    let given = {};    // messi dal ricordo
    let under = {};    // che cosa c'era al posto di quelli
    let source = null; // l'attività da cui vengono
    let taken = null;  // quella di cui la nota e i passi ci sono già
    let timer = null;

    function put(field, value) {
      under[field] = ctx.fields[field].read();
      given[field] = value;
      ctx.fields[field].write(value);
    }

    function lift() {
      FIELDS.forEach(field => { if (field in given) ctx.fields[field].write(under[field]); });
    }

    function back(words = {}) {
      said = words;
      const values = given;
      given = {};
      under = {};
      FIELDS.forEach(field => { if (field in values && !own[field] && !said[field]) put(field, values[field]); });
    }

    /* ---------- Quello che si vede ---------- */

    /** La nota e i passi di allora che nel foglio non ci sono: { note, steps }, vuoti se non c'è niente da aggiungere. */
    function extras() {
      const room = source && source !== taken ? ctx.room() : { note: false, steps: false };
      const { note, steps } = room.note || room.steps ? R.again(source, []) : { note: '', steps: [] };
      return { note: room.note ? note : '', steps: room.steps ? steps : [] };
    }

    function drawUsed(tasks) {
      const shown = Array.from(els.used.children, button => button.dataset.task);
      els.used.hidden = !tasks.length;
      if (shown.length === tasks.length && tasks.every((task, i) => task.id === shown[i])) return;
      els.used.replaceChildren(...tasks.map(task => {
        const button = els.template.content.firstElementChild.cloneNode(true);
        button.dataset.task = task.id;
        button.querySelector('.used__title').textContent = task.title;
        return button;
      }));
    }

    /** La riga e il pulsante della nota e dei passi. */
    function drawLine() {
      const { lists } = ctx.getState();
      const plain = { duration: Number(under.duration), energy: under.energy, list: under.list ? under.list.chosen : null };
      const line = source ? R.line(source, given, plain, { lists, today: utils.todayISO() }) : '';
      els.line.hidden = !line;
      els.text.textContent = line;
      const more = R.extraText(extras());
      els.more.hidden = !more;
      els.moreText.textContent = more;
    }

    /** Solo se cambia: è una regione «live», e riscriverla uguale la ripeterebbe. */
    function say(text) {
      if (els.live.textContent !== text) els.live.textContent = text;
    }

    /* ---------- Quando si guarda ---------- */

    function update(suggesting) {
      clearTimeout(timer);
      timer = null;
      if (!active) return;
      const { tasks, lists } = ctx.getState();
      const title = ctx.title();
      lift();
      given = {};
      under = {};
      source = R.find(tasks, title);
      if (source) {
        const values = R.details(source, lists, { duration: own.duration || said.duration, energy: own.energy || said.energy, list: own.list || said.list });
        FIELDS.forEach(field => { if (field in values) put(field, values[field]); });
      }
      drawLine();
      const used = suggesting ? R.suggest(tasks, title) : [];
      drawUsed(used);
      say(!els.line.hidden ? R.spoken(els.text.textContent) : used.length ? 'Già usate: ' + used.map(task => task.title).join(', ') : '');
    }

    function typed() {
      if (!active) return;
      clearTimeout(timer);
      timer = setTimeout(update, WAIT, true);
    }

    function reset(on) {
      clearTimeout(timer);
      timer = null;
      active = on;
      own = {};
      said = {};
      given = {};
      under = {};
      source = null;
      taken = null;
      drawLine();
      drawUsed([]);
      say('');
    }

    function setOwn(field) {
      if (!active) return;
      own[field] = true;
      if (!(field in given)) return;
      delete given[field];
      delete under[field];
      drawLine(); // i titoli proposti restano finché non cambia quello scritto: il foglio non si muove sotto il dito
    }

    /* ---------- I tocchi ---------- */

    /** Un titolo già usato: il foglio è compilato. I pulsanti se ne vanno, e il fuoco non deve perdersi con loro. */
    function choose(id) {
      const task = ctx.getState().tasks.find(item => item.id === id);
      if (!task) {
        update(true);
        return;
      }
      ctx.useTitle(task.title);
      update(false);
      // Sul computer si può continuare a scrivere; sul telefono la tastiera si chiude, e si vede il foglio
      if (finePointer.matches || els.line.hidden) ctx.focusTitle(finePointer.matches);
      else els.line.focus({ preventScroll: true });
    }

    els.used.addEventListener('click', event => {
      const button = event.target.closest('[data-task]');
      if (button) choose(button.dataset.task);
    });

    els.more.addEventListener('click', () => {
      const added = extras();
      const text = R.extraText(added);
      taken = source;
      if (text) ctx.addExtras(added);
      drawLine();
      if (text) say('Fatto: ' + text.replace('Aggiungi anche ', ''));
      if (els.line.hidden) ctx.focusTitle(false);
      else els.line.focus({ preventScroll: true });
    });

    // Con la tastiera: giù dal campo al primo titolo, le frecce tra loro, su dal primo per tornare a scrivere
    let from = null;
    els.inputs.forEach(input => input.addEventListener('keydown', event => {
      if (event.key !== 'ArrowDown' || els.used.hidden) return;
      event.preventDefault();
      from = input;
      els.used.firstElementChild.focus();
    }));
    els.used.addEventListener('keydown', event => {
      const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[event.key];
      if (!step) return;
      event.preventDefault();
      const buttons = Array.from(els.used.children);
      const next = buttons[buttons.indexOf(event.target.closest('[data-task]')) + step];
      if (next) next.focus();
      else if (step < 0) (from || els.inputs[els.inputs.length - 1]).focus();
    });

    const without = field => (field in given ? under[field] : ctx.fields[field].read());

    return { reset, own: setOwn, typed, look: () => update(false), settle: () => { if (timer) update(false); }, lift, back, without, picked: () => ({ own: { ...own }, said: { ...said } }) };
  }

  Aura.recallUI = { create, WAIT };
})(window.Aura = window.Aura || {});
