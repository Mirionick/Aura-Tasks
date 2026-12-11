/*
 * Aura Tasks — Aura sul computer (P-007, passo 7.1; specifica in docs/computer.md): la parte che tocca la pagina.
 * Con la finestra larga almeno 1200 px vale css/pc.css: la barra delle schede diventa la barra laterale. Qui:
 * - se la disposizione larga è attiva (`isWide()`, con matchMedia) e quando cambia (`ctx.onWide`): la usa js/ui-agenda.js
 *   per «La tua giornata»;
 * - il fondo della barra laterale: l'account con la sincronizzazione, che apre il foglio «Account»;
 * - il foglio «Aura sul computer», dalla riga delle Impostazioni: come installarla dal browser e, dove il browser lo
 *   offre (evento `beforeinstallprompt`, Edge e Chrome), il pulsante «Installa Aura».
 * Le frasi le decide js/computer.js. app.js passa ciò che serve con Aura.computerUI.init().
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

  /* ---------- Avvio ---------- */

  function init(context) {
    ctx = context;
    [
      'foot:side-foot', 'footButton:side-account', 'footDot:side-account-dot', 'footState:side-account-state',
      'sheet:computer-sheet', 'heading:computer-sheet-title', 'status:computer-status', 'install:computer-install',
      'steps:computer-steps', 'account:computer-account'
    ].forEach(pair => {
      const [key, id] = pair.split(':');
      els[key] = byId(id);
    });
    ctx.setupSheet(els.sheet);
    els.footButton.addEventListener('click', () => ctx.openAccount());
    els.install.addEventListener('click', onInstall);
    els.account.addEventListener('click', () => ctx.openAccount());
    wide = window.matchMedia(C.WIDE);
    const onWide = () => ctx.onWide(isWide()); // finestra allargata o stretta
    if (wide.addEventListener) wide.addEventListener('change', onWide);
    else if (wide.addListener) wide.addListener(onWide); // Safari meno recenti, come in js/theme.js
    changed = render;
    render();
    return { isWide, installInfo, open, render, renderFooter };
  }

  Aura.computerUI = { init };
})(window.Aura = window.Aura || {});
