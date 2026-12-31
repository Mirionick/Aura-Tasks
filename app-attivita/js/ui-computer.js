/*
 * Aura Tasks — Aura sul computer (P-007, passi 7.1 e 7.3; specifica in docs/computer.md): la parte che tocca la pagina.
 * Con la finestra larga almeno 1200 px vale css/pc.css: la barra delle schede diventa la barra laterale. Qui:
 * - se la disposizione larga è attiva (`isWide()`, con matchMedia) e quando cambia (`ctx.onWide`): la usa js/ui-agenda.js
 *   per «La tua giornata»;
 * - il fondo della barra laterale: l'account con la sincronizzazione, che apre il foglio «Account», e «Scorciatoie», che
 *   apre il foglio «Scorciatoie da tastiera»;
 * - il foglio «Aura sul computer», dalla riga delle Impostazioni: come installarla dal browser e, dove il browser lo
 *   offre (evento `beforeinstallprompt`, Edge e Chrome), il pulsante «Installa Aura»;
 * - le scorciatoie da tastiera (passo 7.3): il tasto premuto, il foglio con l'elenco e l'interruttore per spegnerle, che
 *   c'è anche nelle Impostazioni (prefs.shortcuts). Che cosa fa ogni scorciatoia lo fa app.js (`ctx.runShortcut`).
 * Le frasi, e quale tasto vale quando, le decide js/computer.js. app.js passa ciò che serve con Aura.computerUI.init().
 */
(function (Aura) {
  'use strict';

  const { computer: C } = Aura;
  const byId = id => document.getElementById(id);

  // L'offerta del browser di installare Aura arriva quando vuole lui, anche prima di init(): si ascolta da subito.
  // Senza preventDefault(): dove il browser mostra da sé il suo invito (Chrome sui telefoni Android) continua a farlo.
  let offer = null;       // l'evento beforeinstallprompt messo da parte: si usa una volta sola
  let installed = false;  // il browser ha appena installato Aura (appinstalled), ma siamo ancora nella sua scheda
  let changed = null;     // dopo init(): ridisegna la riga e il foglio
  window.addEventListener('beforeinstallprompt', event => {
    offer = event;
    if (changed) changed();
  });
  window.addEventListener('appinstalled', () => {
    installed = true;
    offer = null;
    if (changed) changed();
  });

  const els = {};
  let ctx = null;
  let wide = null; // MediaQueryList della disposizione larga
  let listening = false; // il tasto premuto si ascolta una volta sola, anche se init() torna (i test della pagina)

  // Sul Mac, e sull'iPad con la tastiera, «Annulla» è ⌘Z; altrove Ctrl+Z
  const MAC = /mac|iphone|ipad|ipod/i.test((navigator.userAgentData && navigator.userAgentData.platform) || navigator.platform || '');
  // I campi dove si scrive: lì i tasti scrivono, e Ctrl+Z annulla quello che si è scritto
  const TEXT_TYPES = ['text', 'search', 'email', 'url', 'tel', 'password', 'number', 'date', 'time', 'datetime-local', 'month', 'week'];
  // Gli elementi che usano già le frecce: lì ← e → restano loro
  const ARROW_ROLES = ['slider', 'spinbutton', 'radio', 'radiogroup', 'tab', 'tablist', 'listbox', 'option', 'menu', 'menubar',
    'menuitem', 'grid', 'gridcell', 'tree', 'treeitem', 'combobox'];

  function isWide() {
    return Boolean(wide && wide.matches);
  }

  function standalone() {
    return navigator.standalone === true || window.matchMedia('(display-mode: standalone)').matches;
  }

  /** Lo stato dell'installazione, per la riga delle Impostazioni (Aura.settings.describe) e per il foglio. */
  function installInfo() {
    return { standalone: standalone(), installed, canPrompt: Boolean(offer) };
  }

  /* ---------- Fondo della barra laterale ---------- */

  /** Account e sincronizzazione di adesso (`ctx.footerInfo()`: { account, signedIn, sync }, vedi Aura.computer.footer). */
  function renderFooter() {
    const foot = C.footer(ctx.footerInfo());
    els.footState.textContent = foot.text;
    els.footDot.dataset.tone = foot.tone;
    els.footButton.disabled = foot.disabled;
  }

  /* ---------- Foglio «Aura sul computer» ---------- */

  function renderSheet() {
    const now = C.install(installInfo());
    els.status.textContent = now.status;
    els.status.dataset.tone = now.tone;
    els.install.hidden = !now.button;
    els.steps.hidden = !now.steps;
    els.account.disabled = Boolean(ctx.footerInfo().account.disabled); // senza il server il foglio «Account» non si apre
  }

  function render() {
    renderFooter();
    renderSheet();
    ctx.onInstallChange(); // la riga «Aura sul computer» delle Impostazioni
  }

  function open() {
    renderSheet();
    ctx.setAutofocus(els.sheet, els.heading);
    ctx.openSheet(els.sheet);
    ctx.showPart(els.sheet, null);
  }

  /**
   * «Installa Aura»: la finestra del browser per installarla. L'offerta si usa una volta sola: se si rifiuta, restano i
   * passi per installarla dal menu. Il fuoco va alla riga di stato, che dice com'è finita.
   */
  async function onInstall() {
    const event = offer;
    if (!event || typeof event.prompt !== 'function') return;
    offer = null;
    try {
      await event.prompt();
      const choice = await event.userChoice;
      if (choice && choice.outcome === 'accepted') installed = true; // arriva anche appinstalled, quando ha finito
    } catch (err) {
      // Il browser non ha aperto la sua finestra: restano i passi dal menu.
    }
    render();
    els.status.focus({ preventScroll: true });
  }

  /* ---------- Scorciatoie da tastiera (passo 7.3) ---------- */

  /** L'interruttore «Scorciatoie da tastiera»: acceso se non è stato spento (prefs.shortcuts). */
  const keysOn = () => ctx.getPrefs().shortcuts !== false;

  /** Il fuoco è in un campo dove si scrive: un campo di testo, una scelta a tendina, un testo modificabile. */
  function typing(el) {
    if (!el || el.nodeType !== 1) return false;
    if (el.isContentEditable || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT') return true;
    return el.tagName === 'INPUT' && TEXT_TYPES.includes(el.type);
  }

  /** Il fuoco è su un elemento che con ← e → fa già qualcosa di suo. */
  function ownArrows(el) {
    if (!el || el.nodeType !== 1) return false;
    if (el.tagName === 'INPUT' && (el.type === 'radio' || el.type === 'range')) return true;
    const role = el.closest('[role]');
    return Boolean(role) && ARROW_ROLES.includes(role.getAttribute('role'));
  }

  /**
   * Dopo una scorciatoia: se il fuoco era nel contenuto e il suo elemento non c'è più o non si vede (la scheda cambiata,
   * il giorno ridisegnato), passa al contenuto (`#main`), come fa app.js dopo un ridisegno, invece di perdersi.
   */
  function keepFocus(run) {
    const before = document.activeElement;
    const had = Boolean(els.main) && Boolean(before) && before !== els.main && els.main.contains(before);
    run();
    const now = document.activeElement;
    const lost = !now || now === document.body || !now.isConnected || Boolean(now.closest('[hidden]'));
    if (had && lost) els.main.focus({ preventScroll: true });
  }

  /** Il tasto premuto: se è una scorciatoia, adesso (Aura.computer.shortcut), la fa al posto di quello che farebbe. */
  function onKey(event) {
    if (!ctx) return;
    const action = C.shortcut(event, {
      on: keysOn(),
      wide: isWide(),
      typing: typing(event.target),
      sheet: Boolean(document.querySelector('dialog[open]')),
      busy: ctx.isDragging(),
      arrows: ownArrows(event.target),
      tab: ctx.activeTab(),
      undo: ctx.canUndo(),
      mac: MAC
    });
    if (!action) return;
    event.preventDefault(); // per esempio «/», che in Firefox aprirebbe la ricerca veloce nella pagina
    if (action === 'help') openKeys();
    else keepFocus(() => ctx.runShortcut(action));
  }

  /** Un tasto dell'elenco, come quello vero; un segno ha la sua parola per il lettore dello schermo (Aura.computer.keyLabel). */
  function keyCap(key) {
    const label = C.keyLabel(key, MAC);
    const kbd = document.createElement('kbd');
    kbd.className = 'key';
    if (!label.spoken) {
      kbd.textContent = label.shown;
      return kbd;
    }
    const shown = document.createElement('span');
    shown.setAttribute('aria-hidden', 'true');
    shown.textContent = label.shown;
    const spoken = document.createElement('span');
    spoken.className = 'sr-only';
    spoken.textContent = label.spoken;
    kbd.append(shown, spoken);
    return kbd;
  }

  /** L'elenco del foglio, dai gruppi di Aura.computer.SHORTCUTS: in ogni riga i tasti e che cosa fanno. */
  function buildKeys() {
    const parts = [];
    C.SHORTCUTS.forEach((group, index) => {
      const title = document.createElement('h3');
      title.className = 'keys__title';
      title.id = 'keys-group-' + index;
      title.textContent = group.title;
      const list = document.createElement('ul');
      list.setAttribute('role', 'list');
      list.className = 'keys';
      list.setAttribute('aria-labelledby', title.id);
      group.rows.forEach(row => {
        const caps = document.createElement('span');
        caps.className = 'keys__caps';
        row.keys.forEach((combo, i) => {
          if (i > 0) caps.append(' ');
          combo.forEach((key, j) => {
            if (j > 0) {
              const plus = document.createElement('span');
              plus.className = 'keys__plus';
              plus.textContent = '+';
              caps.append(plus);
            }
            caps.append(keyCap(key));
          });
        });
        const what = document.createElement('span');
        what.className = 'keys__what';
        what.textContent = row.text;
        const item = document.createElement('li');
        item.className = 'keys__row';
        item.append(caps, what);
        list.append(item);
      });
      parts.push(title, list);
    });
    els.keysList.replaceChildren(...parts);
  }

  /** I due interruttori (Impostazioni e foglio), la riga delle Impostazioni e «Scorciatoie» in fondo alla barra laterale. */
  function renderKeys() {
    const active = keysOn();
    els.keysSwitch.checked = active;
    els.settingKeys.checked = active;
    els.settingKeysState.textContent = active ? C.TEXTS.keys.on : C.TEXTS.keys.off;
    els.settingKeysState.dataset.tone = active ? 'on' : 'off';
    // In fondo alla barra laterale: il tasto che apre l'elenco quando le scorciatoie valgono, altrimenti «Spente»
    els.footKeysHint.hidden = !active;
    els.footKeysOff.hidden = active;
    els.footKeysOff.textContent = C.TEXTS.keys.off;
  }

  function setKeys(active) {
    ctx.setPrefs({ shortcuts: active });
    renderKeys();
  }

  /** Il foglio «Scorciatoie da tastiera»: con «?», dal fondo della barra laterale. */
  function openKeys() {
    renderKeys();
    ctx.setAutofocus(els.keysSheet, els.keysHeading);
    ctx.openSheet(els.keysSheet);
    ctx.showPart(els.keysSheet, null);
  }

  /* ---------- Avvio ---------- */

  function init(context) {
    ctx = context;
    [
      'main:main',
      'foot:side-foot', 'footButton:side-account', 'footDot:side-account-dot', 'footState:side-account-state',
      'sheet:computer-sheet', 'heading:computer-sheet-title', 'status:computer-status', 'install:computer-install',
      'steps:computer-steps', 'account:computer-account',
      'footKeys:side-keys', 'footKeysHint:side-keys-hint', 'footKeysOff:side-keys-off', 'keysSheet:keys-sheet', 'keysHeading:keys-sheet-title',
      'keysSwitch:keys-on', 'keysList:keys-list', 'settingKeys:setting-keys', 'settingKeysState:setting-keys-state'
    ].forEach(pair => {
      const [key, id] = pair.split(':');
      els[key] = byId(id);
    });
    ctx.setupSheet(els.sheet);
    ctx.setupSheet(els.keysSheet);
    els.footButton.addEventListener('click', () => ctx.openAccount());
    els.install.addEventListener('click', onInstall);
    els.account.addEventListener('click', () => ctx.openAccount());
    els.footKeys.addEventListener('click', openKeys);
    els.keysSwitch.addEventListener('change', () => setKeys(els.keysSwitch.checked));
    els.settingKeys.addEventListener('change', () => setKeys(els.settingKeys.checked));
    buildKeys();
    renderKeys();
    if (!listening) {
      window.addEventListener('keydown', onKey);
      listening = true;
    }
    wide = window.matchMedia(C.WIDE);
    const onWide = () => ctx.onWide(isWide()); // finestra allargata o stretta
    if (wide.addEventListener) wide.addEventListener('change', onWide);
    else if (wide.addListener) wide.addListener(onWide); // Safari meno recenti, come in js/theme.js
    changed = render;
    render();
    return { isWide, installInfo, open, render, renderFooter, openKeys };
  }

  Aura.computerUI = { init };
})(window.Aura = window.Aura || {});
