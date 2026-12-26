/*
 * Aura Tasks — riprendere quello che si stava scrivendo, nella pagina (P-015, passo 15.1; specifica in docs/bozze.md): mette
 * da parte quello che c'è nel foglio mentre si scrive; l'avviso con «Riprendi» quando si chiude senza salvare; la riga in cima
 * al foglio la volta dopo; il foglio che si riapre da solo se il telefono aveva chiuso Aura. Che cosa si tiene lo dice
 * js/draft.js; il foglio lo leggono e lo riscrivono le funzioni di app.js. I testi passano solo da textContent.
 */
(function (Aura) {
  'use strict';

  const { draft: D } = Aura;

  const WAIT = 400; // ms: si mette da parte quando le dita si fermano, non a ogni lettera
  const NOTICE = 7000; // ms: quanto resta l'avviso con «Riprendi»
  const LOCK = 'aura-tasks:draft'; // il lucchetto (Web Locks) della finestra in cui si sta scrivendo

  /**
   * `els`: { sheet (il foglio), row (la riga in cima), resume (il suo pulsante), text (che cosa dice), drop (la ×) }.
   * `ctx` viene da app.js: read(at), quello che c'è nel foglio adesso (Aura.draft.clean), null se niente da tenere;
   * write(bozza, { blank }), che la riscrive nel foglio già aperto (`blank`: era vuoto); reopen({ sheet, many, back }), che
   * riapre il foglio, con dentro la bozza `sheet` e, con `many`, «Più attività» sopra (`back`: da solo, riaprendo Aura), e
   * dice se si è potuto; moving(modifica), che la fa spostando morbido il resto del foglio; focusHeading(); many, { read(),
   * load(elenco) } di js/ui-many.js; showToast; locks, i lucchetti del browser. Restituisce:
   * - opened({ propose, task }): il foglio si è aperto; `propose` se la riga può dire quella che aspetta, `task` in modifica;
   * - touched(): si è scritto o scelto qualcosa; manyChanged(): lo stesso in «Più attività»;
   * - done({ titles, id, saved }): il foglio si chiude avendo salvato (Aura.draft.settled): non c'è niente da riprendere;
   * - closed(): il foglio si è chiuso; se niente l'aveva salvato, l'avviso con «Riprendi»;
   * - rest(): quello che c'era nel foglio aspetta nella riga, senza riaprirsi da solo;
   * - start(then): Aura si è appena aperta; `then` quando si sa se il foglio si riapre.
   */
  function create(els, ctx) {
    let record = D.load(Date.now());
    let stored = true;       // l'ultimo salvataggio è riuscito: quello che c'è nel browser vale, anche se l'ha scritto un'altra finestra
    let writing = false;     // il foglio è aperto
    let manyTouched = false; // in «Più attività» si è scritto da quando il foglio è aperto
    let manyHere = false;    // l'elenco a metà è (anche) in questa finestra
    let offered = null;      // la bozza che dice la riga
    let timer = null;
    let release = null;      // lascia il lucchetto

    function change(next) {
      if (stored) record = D.load(Date.now());
      record = { ...record, ...next(record) };
      stored = D.save(record);
    }

    /** L'elenco di «Più attività», dentro change(): la sua giornata riparte solo quando ci si scrive. Quello di un'altra finestra resta. */
    function manyNow(now) {
      const list = ctx.many.read();
      const wasHere = manyHere;
      manyHere = Boolean(list);
      if (!list) return wasHere ? null : record.many;
      return { ...list, at: list.open || manyTouched || !record.many ? now : record.many.at };
    }

    function save() {
      clearTimeout(timer);
      timer = null;
      const now = Date.now();
      change(() => ({ many: manyNow(now), ...(writing ? { sheet: ctx.read(now) } : {}) }));
    }

    function touched() {
      clearTimeout(timer);
      timer = setTimeout(save, WAIT);
    }

    /* ---------- Una finestra alla volta ---------- */

    const canLock = () => Boolean(ctx.locks) && typeof ctx.locks.request === 'function';

    /** Finché il foglio è aperto la finestra tiene il lucchetto: un'altra, aperta intanto, non lo riapre anche lei. */
    function hold() {
      if (release || !canLock()) return;
      ctx.locks.request(LOCK, { ifAvailable: true }, lock => (lock && writing ? new Promise(resolve => { release = resolve; }) : null)).catch(() => {});
    }

    function letGo() {
      if (release) release();
      release = null;
    }

    /** true se nessun'altra finestra sta scrivendo. Senza Web Locks (browser di prima del 2022) non si può sapere: true. */
    const alone = () => (canLock() ? ctx.locks.request(LOCK, { ifAvailable: true }, Boolean).catch(() => true) : Promise.resolve(true));

    /* ---------- La riga in cima al foglio ---------- */

    function draw(draft) {
      offered = draft;
      els.row.hidden = !draft;
      els.text.textContent = draft ? D.rowText(draft) : ''; // è anche nella descrizione del foglio, che si legge pure nascosta
      if (draft) els.drop.setAttribute('aria-label', D.dropLabel(draft));
    }

    // Quello che si era già scritto in «Nuova attività» prende il posto nella riga: non si perde niente
    els.resume.addEventListener('click', () => {
      const draft = offered;
      const here = draft.id ? null : ctx.read(Date.now());
      const aside = here && !D.alike(here, draft) ? here : null;
      change(({ drafts }) => ({ drafts: aside ? D.keep(D.without(drafts, draft), aside) : D.without(drafts, draft) }));
      ctx.write(draft, { blank: !here });
      draw(aside);
      save();
    });

    els.drop.addEventListener('click', () => {
      const draft = offered;
      change(({ drafts }) => ({ drafts: D.without(drafts, draft) }));
      ctx.moving(() => draw(null));
      ctx.focusHeading();
      ctx.showToast(D.TEXTS.dropped[draft.id ? 'edit' : 'task'], {
        host: els.sheet,
        action: 'Annulla',
        onAction: () => {
          change(({ drafts }) => ({ drafts: D.keep(drafts, draft) }));
          if (!writing || !els.sheet.open) return;
          ctx.moving(() => draw(draft));
          els.resume.focus({ preventScroll: true });
        }
      });
    });

    /* ---------- Il foglio si apre e si chiude ---------- */

    function opened({ propose = true, task = null } = {}) {
      if (stored) record = D.load(Date.now());
      writing = true;
      manyTouched = false;
      draw(propose ? D.latest(record.drafts, task) : null);
      hold();
      touched();
    }

    function stop() {
      writing = false;
      clearTimeout(timer);
      timer = null;
      letGo();
    }

    function done(settled) {
      if (!writing) return;
      stop();
      change(({ drafts }) => ({ sheet: null, many: manyNow(Date.now()), drafts: D.settled(drafts, settled) }));
    }

    function closed() {
      if (!writing || els.sheet.open) return;
      stop();
      const now = Date.now();
      const sheet = ctx.read(now);
      change(({ drafts }) => ({ sheet: null, many: manyNow(now), drafts: sheet ? D.keep(drafts, sheet) : drafts }));
      const inMany = manyHere && manyTouched; // è lì che si stava scrivendo
      if (!sheet && !inMany) return;
      ctx.showToast(D.TEXTS.left[inMany ? 'many' : sheet.id ? 'edit' : 'task'], {
        action: D.TEXTS.resume,
        duration: NOTICE,
        onAction: () => {
          if (ctx.reopen({ sheet, many: inMany }) && sheet) change(({ drafts }) => ({ drafts: D.without(drafts, sheet) }));
        }
      });
    }

    function rest() {
      if (record.sheet || (record.many && record.many.open)) change(D.rested);
    }

    const busy = () => Boolean(document.querySelector('dialog[open]'));

    function start(then) {
      change(() => ({})); // quello che è scaduto se ne va anche dal browser
      if (record.many) {
        ctx.many.load(record.many);
        manyHere = true;
      }
      const again = D.again(record, Date.now());
      if (!again || busy()) {
        rest();
        then();
        return;
      }
      alone().then(free => {
        // Un'altra finestra sta scrivendo: quello che c'è in `sheet` è suo
        if (free && (busy() || !ctx.reopen({ ...again, back: true }))) rest();
      }).finally(then);
    }

    // Il telefono può chiudere Aura appena la si lascia: quello che c'è nel foglio si salva subito
    const leave = () => { if (writing || timer) save(); };
    document.addEventListener('visibilitychange', () => { if (document.visibilityState !== 'visible') leave(); });
    window.addEventListener('pagehide', () => {
      leave();
      letGo();
    });

    return {
      opened, touched, done, closed, rest, start,
      manyChanged: () => {
        manyTouched = true;
        touched();
      }
    };
  }

  Aura.draftUI = { create, WAIT, LOCK };
})(window.Aura = window.Aura || {});
