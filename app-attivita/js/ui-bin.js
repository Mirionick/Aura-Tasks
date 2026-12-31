/*
 * Aura Tasks — il foglio «Eliminate di recente» (P-019, passo 19.3; specifica in docs/eliminate.md): le attività eliminate negli
 * ultimi trenta giorni, ognuna con «Ripristina», e in fondo «Svuota». Si apre dalle Impostazioni, che hanno la riga solo se ce
 * n'è almeno una, e da «Cerca». Quali restano e che cosa dicono le righe lo decide js/bin.js; app.js passa quello che serve con
 * Aura.binUI.init() e chiama add() quando si elimina qualcosa.
 */
(function (Aura) {
  'use strict';

  const { bin: B, motion: M, utils } = Aura;

  const PAGE = 50; // le attività di uno «Svuota», quando si vuole vedere quali sono: 50 alla volta

  /**
   * `ctx` viene da app.js: getTasks(), getAll() (anche le cose da spuntare) e getLists(); commit(tasks), che salva;
   * showTask(id), che porta alla card; changed(), quando cambia quante ce ne sono; openSheet, closeAllSheets, setupSheet e
   * setAutofocus. Restituisce:
   * - add(removed): sono state eliminate queste ([{ task, index }]);
   * - sync(): le attività sono cambiate; se una eliminata c'è di nuovo, da qui se ne va;
   * - open({ entry, task }): apre il foglio, sulla riga `entry` e, se è di uno «Svuota», sulla sua attività `task`;
   * - count(), quante sono, e find(query), quelle che trova «Cerca»;
   * - clear(): le toglie tutte. true se ce n'erano.
   */
  function init(ctx) {
    const byId = id => document.getElementById(id);
    const sheet = byId('bin-sheet');
    const els = {
      title: byId('bin-title'), body: byId('bin-body'), intro: byId('bin-intro'), empty: byId('bin-empty'), list: byId('bin-list'),
      done: byId('bin-done'), doneText: byId('bin-done-text'), show: byId('bin-show'), footer: byId('bin-footer'), clear: byId('bin-clear'),
      ask: byId('bin-confirm'), askText: byId('bin-confirm-text'), askOk: byId('bin-confirm-ok'), askCancel: byId('bin-confirm-cancel'),
      template: byId('bin-row-template')
    };
    const store = B.open();
    let opened = null; // la riga di uno «Svuota» aperta con «Vedi quali»: { id, shown }
    let drawn = null;  // l'elenco disegnato: si ridisegna solo se è un altro

    const entries = () => store.read(ctx.getAll());

    /* ---------- Le righe ---------- */

    /** Una riga: il titolo, che cosa c'è da sapere e «Ripristina». `task`: è un'attività di uno «Svuota», sotto la sua riga. */
    function rowOf({ key, title, detail, entry, task = null, label }) {
      const row = els.template.content.firstElementChild.cloneNode(true);
      row.dataset.flip = 'bin:' + key;
      row.dataset.key = key;
      row.querySelector('.bin-row__title').textContent = title;
      row.querySelector('.bin-row__detail').textContent = Aura.agenda.joinTight(detail);
      const back = row.querySelector('[data-restore]');
      back.dataset.restore = entry.id;
      if (task) back.dataset.task = task.id;
      back.setAttribute('aria-label', label);
      return row;
    }

    /** «Vedi quali», e sotto le attività di uno «Svuota», 50 alla volta. */
    function groupOf(entry, now) {
      const shown = opened && opened.id === entry.id ? opened.shown : 0;
      const more = document.createElement('button');
      more.type = 'button';
      more.className = 'bin-more';
      more.dataset.more = entry.id;
      more.setAttribute('aria-expanded', String(shown > 0));
      more.textContent = shown ? 'Nascondi' : 'Vedi quali';
      if (!shown) return [more];
      const list = document.createElement('ul');
      list.className = 'bin-group';
      list.setAttribute('role', 'list');
      list.append(...entry.tasks.slice(0, shown).map(({ task }) => rowOf({
        key: entry.id + ':' + task.id, title: task.title, detail: [utils.capitalize(B.wasText(task, now))], entry, task, label: 'Ripristina ' + task.title
      })));
      if (entry.tasks.length <= shown) return [more, list];
      const next = document.createElement('button');
      next.type = 'button';
      next.className = 'btn btn--soft btn--small bin-next';
      next.dataset.next = entry.id;
      next.textContent = 'Mostra altre';
      return [more, list, next];
    }

    function draw() {
      const now = Date.now();
      const list = entries();
      drawn = list;
      if (opened && !list.some(({ id }) => id === opened.id)) opened = null;
      els.list.replaceChildren(...list.map(entry => {
        const one = entry.tasks.length === 1;
        const title = B.titleOf(entry);
        const row = rowOf({ key: entry.id, title, detail: B.detailOf(entry, now), entry, label: 'Ripristina ' + (one ? title : 'tutte: ' + title) });
        if (!one) row.append(...groupOf(entry, now));
        return row;
      }));
      els.list.hidden = els.intro.hidden = els.footer.hidden = !list.length;
      els.empty.hidden = list.length > 0;
      if (!list.length) ask(false);
    }

    /* ---------- «Ripristina» ---------- */

    /** Che cosa è successo, in cima; con `task`, «Mostrala» porta alla sua card. */
    function say(text, task = null) {
      els.done.hidden = !text;
      els.doneText.textContent = text;
      els.show.hidden = !task;
      if (task) els.show.dataset.show = task.id;
    }

    /** Il fuoco sul pulsante della riga al posto `index`, o su quella prima; se non ce ne sono più, sul titolo. */
    function focusRow(index) {
      const buttons = els.list.querySelectorAll('[data-restore]');
      (buttons[Math.min(index, buttons.length - 1)] || els.title).focus({ preventScroll: true });
    }

    function onRestore(button) {
      const index = Array.from(els.list.querySelectorAll('[data-restore]')).indexOf(button);
      const back = B.restore(entries(), button.dataset.restore, ctx.getTasks(), button.dataset.task || null);
      if (back && !ctx.commit(back.tasks)) return; // non si è potuto salvare: lo dice app.js, e qui resta tutto com'è
      if (back) {
        const [one] = back.restored;
        // Senza «Mostrala» se la sua lista intanto è diventata da spuntare: lì è una cosa, non una card
        say(B.restoredText(back.restored), back.restored.length === 1 && ctx.getTasks().some(({ id }) => id === one.id) ? one : null);
      }
      sync();
      focusRow(index);
    }

    /* ---------- «Svuota» ---------- */

    function ask(asking) {
      els.ask.hidden = !asking;
      els.clear.hidden = asking;
    }

    /** Senza chiedere: dopo la conferma, oppure per fare posto alle attività (app.js). */
    function clear() {
      if (!entries().length) return false;
      store.write([]);
      sync();
      ctx.changed();
      return true;
    }

    /* ---------- Il foglio ---------- */

    function open({ entry = null, task = null } = {}) {
      const list = entries();
      const wanted = list.find(({ id }) => id === entry);
      const at = wanted && wanted.tasks.length > 1 ? wanted.tasks.findIndex(one => one.task.id === task) : -1;
      opened = at >= 0 ? { id: entry, shown: PAGE * Math.ceil((at + 1) / PAGE) } : null;
      say('');
      ask(false);
      draw();
      ctx.setAutofocus(sheet, els.title);
      ctx.openSheet(sheet);
      els.body.scrollTop = 0;
      if (!wanted) return;
      const key = at >= 0 ? entry + ':' + task : entry;
      const row = Array.from(els.list.querySelectorAll('.bin-row')).find(one => one.dataset.key === key);
      row.classList.add('is-shown');
      row.scrollIntoView({ block: 'nearest' });
      row.querySelector('[data-restore]').focus({ preventScroll: true });
    }

    function sync() {
      const list = entries();
      if (list === drawn || !sheet.open) {
        if (list !== drawn) ctx.changed();
        drawn = list;
        return;
      }
      const before = M.snapshot(els.body);
      draw();
      M.play(els.body, before);
      ctx.changed();
    }

    function add(removed) {
      store.write(B.add(entries(), removed, Date.now()));
      sync();
    }

    ctx.setupSheet(sheet);
    els.list.addEventListener('click', event => {
      const button = event.target.closest('button');
      if (!button) return;
      const { restore, more, next } = button.dataset;
      if (restore) onRestore(button);
      else if (more) {
        opened = opened && opened.id === more ? null : { id: more, shown: PAGE };
        draw();
        Array.from(els.list.querySelectorAll('[data-more]')).find(one => one.dataset.more === more).focus({ preventScroll: true });
      } else if (next) {
        const first = opened.shown;
        opened.shown += PAGE;
        draw();
        els.list.querySelector('.bin-group').children[first].querySelector('[data-restore]').focus({ preventScroll: true });
      }
    });
    els.show.addEventListener('click', () => {
      ctx.closeAllSheets();
      ctx.showTask(els.show.dataset.show);
    });
    els.clear.addEventListener('click', () => {
      ask(true);
      els.askText.focus();
    });
    els.askCancel.addEventListener('click', () => {
      ask(false);
      els.clear.focus();
    });
    els.askOk.addEventListener('click', () => {
      say('');
      clear();
      els.title.focus();
    });

    return { add, sync, open, clear, count: () => B.count(entries()), find: query => B.find(entries(), query, ctx.getLists()) };
  }

  Aura.binUI = { init };
})(window.Aura = window.Aura || {});
