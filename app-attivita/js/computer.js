/*
 * Aura Tasks — Aura sul computer (P-007, passo 7.1; specifica in docs/computer.md): logica pura.
 * Da quale larghezza vale la disposizione per il computer, che cosa dice il fondo della barra laterale (l'account con la
 * sincronizzazione) e che cosa dicono la riga «Aura sul computer» delle Impostazioni e il suo foglio: installata, da
 * installare con un clic, da installare dal menu del browser.
 * Niente DOM e niente rete: tutto arriva come parametro, così i test sono ripetibili. La pagina la tocca js/ui-computer.js.
 */
(function (Aura) {
  'use strict';

  // La disposizione per il computer vale da questa larghezza in su: è la stessa del <link> di css/pc.css in index.html.
  const WIDE = '(min-width: 1200px)';

  const TEXTS = {
    // Il fondo della barra laterale, senza l'accesso fatto (con l'accesso dice la sincronizzazione, da js/ui-sync.js)
    signedOut: 'Accedi per sincronizzare',
    // La riga «Aura sul computer» e la riga di stato del suo foglio
    install: {
      standalone: {
        row: 'Installata: la stai usando',
        status: 'Stai usando Aura installata: si apre dalla sua icona, come un programma.',
        tone: 'on'
      },
      installed: {
        row: 'Installata su questo computer',
        status: 'Aura è installata: la trovi tra le app del computer, con la sua icona.',
        tone: 'on'
      },
      prompt: {
        row: 'Si installa con un clic',
        status: 'Questo browser installa Aura con un clic.',
        tone: 'off'
      },
      manual: {
        row: 'Si installa dal browser',
        status: 'Si installa dal menu del browser: i passi sono qui sotto.',
        tone: 'off'
      }
    }
  };

  /**
   * Che cosa dice il fondo della barra laterale. `account`: la riga «Account» delle Impostazioni (Aura.settings.describe),
   * che senza il server dice perché e non si apre; `signedIn`: c'è l'accesso; `sync`: { text, tone } della
   * sincronizzazione, in breve (`brief()` di js/ui-sync.js). Restituisce { text, tone, disabled }.
   */
  function footer({ account, signedIn, sync }) {
    if (account && account.disabled) return { text: account.state, tone: 'off', disabled: true };
    if (signedIn && sync) return { text: sync.text, tone: sync.tone, disabled: false };
    return { text: TEXTS.signedOut, tone: 'off', disabled: false };
  }

  /**
   * Installare Aura sul computer, adesso. `standalone`: Aura è aperta come app installata; `installed`: il browser ha
   * appena detto che l'ha installata (evento `appinstalled`), ma questa è ancora la scheda del browser; `canPrompt`: il
   * browser ha offerto di installarla con un clic (evento `beforeinstallprompt`, Edge e Chrome).
   * Restituisce { kind, row, status, tone, button, steps }: `button` mostra «Installa Aura», `steps` i passi per browser.
   */
  function install({ standalone = false, installed = false, canPrompt = false } = {}) {
    const kind = standalone ? 'standalone' : installed ? 'installed' : canPrompt ? 'prompt' : 'manual';
    const text = TEXTS.install[kind];
    return {
      kind,
      row: text.row,
      status: text.status,
      tone: text.tone,
      button: kind === 'prompt',
      steps: kind === 'prompt' || kind === 'manual'
    };
  }

  Aura.computer = { WIDE, TEXTS, footer, install };
})(window.Aura = window.Aura || {});
