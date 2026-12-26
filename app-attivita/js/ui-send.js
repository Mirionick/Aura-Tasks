/*
 * Aura Tasks — «Invia», nella pagina (P-015, passo 15.3; specifica in docs/invia.md): il foglio con il testo di un'attività, di
 * una lista o di un giorno, che si può correggere prima di mandarlo. Sul telefono apre la condivisione del telefono, sul computer
 * copia. Che cosa c'è scritto lo decide js/send.js. Aura non manda niente da sola, e le attività restano come sono.
 */
(function (Aura) {
  'use strict';

  const { send: SD } = Aura;

  const byId = id => document.getElementById(id);
  const withMouse = window.matchMedia('(hover: hover) and (pointer: fine)');

  const TEXTS = {
    copied: 'Copiato. Adesso incollalo dove vuoi.',
    empty: 'Non c\'è niente da mandare: scrivi qualcosa.',
    noCopy: 'Non sono riuscito a copiarlo: ho selezionato il testo, copialo da lì.',
    noShare: 'Qui non riesco ad aprire la condivisione: tocca «Copia» e incollalo dove vuoi.'
  };
  // La riga che prende il posto dell'aiuto sotto il campo, con il suo pulsante. Un avviso in fondo coprirebbe «Copia» e «Invia»
  const ROWS = {
    rewritten: ['Riscritto senza le tue correzioni.', 'Annulla'],
    again: ['Con le tue correzioni di prima.', 'Ricomincia']
  };

  /**
   * `ctx` viene da app.js: share(data), la condivisione del sistema, o null dove non c'è; copyText(text, host), che copia e dice
   * se ci è riuscita; notice(text), un avviso a foglio chiuso; openSheet, closeSheet, setupSheet e setAutofocus.
   * Restituisce:
   * - open({ key, heading, make, single }): apre il foglio. `make({ notes, done })` scrive il testo (js/send.js); `single` se è
   *   un'attività sola, che di suo ha la nota: in una lista o in un giorno le note si mettono con un tocco, perché possono
   *   essere solo per sé. `key` dice di che cosa è il testo: uno corretto si ritrova, finché Aura resta aperta e quello che
   *   scriverebbe lei non cambia;
   * - sheetClosed(dialog): un foglio si è chiuso.
   */
  function init(ctx) {
    const els = {
      sheet: byId('send-sheet'),
      heading: byId('send-title'),
      body: byId('send-body'),
      count: byId('send-count'),
      text: byId('send-text'),
      error: byId('send-error'),
      hint: byId('send-hint'),
      row: byId('send-again'),
      live: byId('send-live'),
      extras: byId('send-extras'),
      notes: byId('send-notes'),
      done: byId('send-done'),
      actions: byId('send-actions'),
      copy: byId('send-copy'),
      share: byId('send-share')
    };
    const grows = Boolean(window.CSS && CSS.supports && CSS.supports('field-sizing', 'content')); // il campo segue il testo da solo

    let source = null;                         // che cosa si manda, da open()
    let first = '';                            // il testo di Aura all'apertura
    let options = { notes: false, done: false }; // che cosa c'è in più
    let made = null;                           // quello che ha scritto Aura, con `options`
    let row = null;                            // la riga che si vede: { kind, back }, e con il suo pulsante si torna a `back`
    let kept = null;                           // un testo corretto, a foglio chiuso: { key, first, options, text, row }

    /* ---------- Il testo ---------- */

    /** L'altezza del campo segue il testo, dove il browser non lo fa da solo: i limiti sono nel CSS. */
    function fit() {
      if (grows) return;
      const top = els.body.scrollTop;
      els.text.style.height = 'auto';
      els.text.style.height = els.text.scrollHeight + els.text.offsetHeight - els.text.clientHeight + 'px';
      els.body.scrollTop = top;
    }

    /** Per il lettore di schermo, quando il fuoco resta dov'è. */
    function speak(text) {
      if (els.live.textContent !== text) els.live.textContent = text;
    }

    /** Un problema, sotto il campo finché non si fa altro. `empty`: è il testo che manca. */
    function setError(message, empty = false) {
      els.error.textContent = message;
      els.error.hidden = !message;
      if (empty) els.text.setAttribute('aria-invalid', 'true');
      else els.text.removeAttribute('aria-invalid');
      speak(message);
      if (message) els.error.scrollIntoView({ block: 'nearest' }); // sullo schermo piccolo può stare sopra quello che si vede
    }

    /** Una riga di ROWS al posto dell'aiuto, o null. `back`, con le sue `options`, è il testo a cui si torna con il pulsante. */
    function setRow(next) {
      row = next;
      els.row.hidden = !row;
      els.hint.hidden = Boolean(row);
      if (!row) return;
      const [text, button] = ROWS[row.kind];
      els.row.firstElementChild.textContent = text;
      els.row.lastElementChild.textContent = button;
      speak(text);
    }

    /** Il testo di Aura con `next`, o quello scritto a mano (`text`), e i pulsanti di quello che c'è da aggiungere. */
    function write(next, text = null) {
      options = next;
      made = source.make(options);
      els.text.value = text === null ? made.text : text;
      els.count.textContent = source.single ? '' : '· ' + SD.countText(made);
      els.notes.hidden = made.notes === 0;
      els.notes.textContent = SD.notesText(made.notes);
      els.notes.setAttribute('aria-pressed', String(options.notes));
      els.done.hidden = made.done === 0 || made.open === 0; // senza niente da fare le già fatte ci sono comunque
      els.done.textContent = SD.doneText(made.done, made.tick);
      els.done.setAttribute('aria-pressed', String(options.done));
      els.extras.hidden = els.notes.hidden && els.done.hidden;
      setError('');
      fit();
    }

    /** Se nel campo c'è qualcosa di scritto a mano. */
    const byHand = () => els.text.value.trim() !== '' && els.text.value !== made.text;

    /** Un pulsante di quelli: Aura riscrive il testo. Se era stato corretto lo dice, e «Annulla» lo rimette com'era. */
    function toggle(name) {
      const back = byHand() ? { options, text: els.text.value } : null;
      const top = () => els[name].getBoundingClientRect().top;
      const before = top();
      write({ ...options, [name]: !options[name] });
      if (back) setRow({ kind: 'rewritten', back });
      els.body.scrollTop += top() - before; // se il foglio scorre, il pulsante resta sotto il dito
    }

    /** «Annulla» o «Ricomincia»: la riga se ne va, e il fuoco passa ai pulsanti lì sotto o al titolo, senza aprire la tastiera. */
    function goBack() {
      const { back } = row;
      setRow(null);
      write(back.options, back.text);
      const next = [els.notes, els.done].find(chip => !chip.closest('[hidden]')) || els.heading;
      next.focus({ preventScroll: true });
    }

    /** Il testo da mandare, senza righe vuote in cima e in fondo. '' se non c'è, e allora lo dice. */
    function ready() {
      const text = els.text.value.replace(/^\s*\n/, '').trimEnd();
      if (text) return text;
      setError(TEXTS.empty, true);
      els.text.focus();
      return '';
    }

    /* ---------- Mandarlo ---------- */

    async function copy() {
      const text = ready();
      if (!text) return;
      if (!await ctx.copyText(text, els.sheet)) {
        setError(TEXTS.noCopy);
        els.text.focus();
        els.text.select();
        return;
      }
      ctx.closeSheet(els.sheet);
      ctx.notice(TEXTS.copied);
    }

    async function share() {
      const text = ready();
      const sent = source;
      if (!text) return;
      try {
        await ctx.share({ text }); // subito, senza attese prima: Safari apre la condivisione solo dentro il tocco
      } catch (err) {
        // Chiusa senza scegliere niente, o già aperta: non è un errore, e il foglio resta
        if (source === sent && !(err && (err.name === 'AbortError' || err.name === 'InvalidStateError'))) setError(TEXTS.noShare);
        return;
      }
      if (source === sent) ctx.closeSheet(els.sheet); // può essere già chiuso, o aperto su un'altra cosa
    }

    /** Il pulsante principale, a destra: con il mouse «Copia», sul telefono «Invia». Senza condivisione c'è solo «Copia». */
    function place() {
      const main = ctx.share && !withMouse.matches ? els.share : els.copy;
      const other = main === els.share ? els.copy : els.share;
      els.share.hidden = !ctx.share;
      els.actions.append(other, main);
      els.actions.classList.toggle('is-single', !ctx.share);
      [main, other].forEach(button => {
        button.classList.toggle('btn--primary', button === main);
        button.classList.toggle('btn--soft', button !== main);
      });
      return main;
    }

    /* ---------- Il foglio ---------- */

    function open(next) {
      if (els.sheet.open) return;
      source = next;
      const start = { notes: Boolean(next.single), done: false };
      first = next.make(start).text;
      const again = kept && kept.key === next.key && kept.first === first ? kept : null;
      els.heading.textContent = next.heading;
      els.live.textContent = '';
      write(again ? again.options : start, again && again.text);
      setRow(again && (again.row || { kind: 'again', back: { options: start, text: null } }));
      const main = place();
      ctx.setAutofocus(els.sheet, withMouse.matches ? main : els.heading);
      ctx.openSheet(els.sheet);
      fit(); // l'altezza si misura con il foglio aperto
      els.body.scrollTop = 0;
      els.text.scrollTop = 0;
    }

    function sheetClosed(dialog) {
      if (dialog !== els.sheet || !source) return;
      const rewritten = row && row.kind === 'rewritten' ? row : null; // con «Annulla» ancora lì: si ritrova anche quello
      if (byHand() || rewritten) kept = { key: source.key, first, options, text: els.text.value, row: rewritten };
      else if (kept && kept.key === source.key) kept = null;
      source = null;
    }

    ctx.setupSheet(els.sheet);
    els.text.addEventListener('input', () => {
      setError('');
      if (row) setRow(null); // si va avanti da quello che c'è
      fit();
    });
    els.text.addEventListener('keydown', event => {
      if (event.key !== 'Enter' || !(event.ctrlKey || event.metaKey) || event.isComposing) return;
      event.preventDefault();
      els.actions.lastElementChild.click(); // come in «Più attività»: Ctrl e Invio, il pulsante principale
    });
    els.notes.addEventListener('click', () => toggle('notes'));
    els.done.addEventListener('click', () => toggle('done'));
    els.row.lastElementChild.addEventListener('click', goBack);
    els.copy.addEventListener('click', copy);
    els.share.addEventListener('click', share);
    return { open, sheetClosed };
  }

  Aura.sendUI = { init };
})(window.Aura = window.Aura || {});
