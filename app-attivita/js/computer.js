/*
 * Aura Tasks — Aura sul computer (P-007, passi 7.1 e 7.3; specifica in docs/computer.md): logica pura.
 * Da quale larghezza vale la disposizione per il computer, che cosa dice il fondo della barra laterale (l'account con la
 * sincronizzazione) e che cosa dicono la riga «Aura sul computer» delle Impostazioni e il suo foglio: installata, da
 * installare con un clic, da installare dal menu del browser. Poi le scorciatoie da tastiera (passo 7.3): quale tasto
 * fa che cosa e quando vale, e l'elenco del foglio «Scorciatoie da tastiera».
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
    },
    // L'interruttore «Scorciatoie da tastiera» delle Impostazioni, sotto il nome (passo 7.3)
    keys: { on: 'Accese · premi ? per l\'elenco', off: 'Spente' }
  };

  /* ---------- Scorciatoie da tastiera (passo 7.3) ---------- */

  // L'elenco del foglio «Scorciatoie da tastiera», a gruppi. In ogni riga `keys` sono le alternative (1, 2 e 3), e ognuna
  // è uno o più tasti da premere insieme; 'mod' è Ctrl, o ⌘ sul Mac, e così 'Alt' è ⌥ (vedi keyLabel).
  const SHORTCUTS = [
    {
      title: 'Ovunque',
      rows: [
        { keys: [['N']], text: 'Nuova attività' },
        { keys: [['C']], text: 'Cerca un\'attività' },
        { keys: [['1'], ['2'], ['3']], text: 'Focus, Agenda, Motivazione' },
        { keys: [['/']], text: 'Scrivi ad Aura' },
        { keys: [['?']], text: 'Questo elenco' }
      ]
    },
    {
      title: 'In Agenda',
      rows: [
        { keys: [['←'], ['→']], text: 'Il giorno prima e quello dopo; con «Settimana», la settimana' },
        { keys: [['T']], text: 'Oggi' }
      ]
    },
    {
      title: 'Con il fuoco su un\'attività',
      rows: [
        { keys: [['Alt', '↑'], ['Alt', '↓']], text: 'Più su o più giù, tra quelle senza ora' }
      ]
    },
    {
      title: 'Scegliere più attività',
      rows: [
        { keys: [['mod', 'clic']], text: 'Sceglie una card; poi basta un clic sulle altre' },
        { keys: [['Maiusc', 'clic']], text: 'Anche tutte quelle in mezzo' },
        { keys: [['mod', 'A']], text: 'Tutte quelle che si vedono' },
        { keys: [['Esc']], text: 'Smette di scegliere' }
      ]
    },
    {
      title: 'Avvisi e fogli',
      rows: [
        { keys: [['mod', 'Z']], text: '«Annulla», finché si vede l\'avviso' },
        { keys: [['mod', 'Invio']], text: 'Aggiunge l\'elenco di «Più attività»' },
        { keys: [['Esc']], text: 'Chiude il foglio aperto' }
      ]
    }
  ];
  // I tasti che sono un segno: il segno si vede, la parola la legge il lettore dello schermo
  const SPOKEN = {
    '←': 'freccia sinistra', '→': 'freccia destra', '↑': 'freccia su', '↓': 'freccia giù', '/': 'barra', '?': 'punto interrogativo', '⌘': 'Comando', '⌥': 'Opzione'
  };
  const ON_MAC = { mod: '⌘', Alt: '⌥' }; // gli stessi tasti, sul Mac

  // Che cosa fa ogni tasto (event.key, minuscolo per le lettere): ovunque, solo in Agenda, solo le frecce in Agenda
  const KEYS = { n: 'add', c: 'search', 1: 'tab:focus', 2: 'tab:agenda', 3: 'tab:motivation', '/': 'write', '?': 'help' };
  const AGENDA_KEYS = { t: 'today' };
  const ARROWS = { ArrowLeft: 'prev', ArrowRight: 'next' };
  const own = (map, key) => Object.prototype.hasOwnProperty.call(map, key);

  /**
   * Un tasto dell'elenco come si vede (`shown`) e, se è un segno, come si legge (`spoken`, altrimenti null).
   * `mac`: ⌘ al posto di Ctrl.
   */
  function keyLabel(key, mac = false) {
    const shown = mac && own(ON_MAC, key) ? ON_MAC[key] : key === 'mod' ? 'Ctrl' : key;
    return { shown, spoken: own(SPOKEN, shown) ? SPOKEN[shown] : null };
  }

  /**
   * Quale scorciatoia è il tasto premuto, adesso. `press` ha i campi dell'evento keydown (key, ctrlKey, metaKey, altKey,
   * shiftKey, repeat, isComposing, defaultPrevented). `state`:
   * - on: l'interruttore «Scorciatoie da tastiera» (prefs.shortcuts); wide: la disposizione del computer;
   * - typing: il fuoco è in un campo dove si scrive; sheet: c'è un foglio aperto; busy: si sta trascinando una card;
   * - arrows: il fuoco è su un elemento che usa già le frecce (pulsanti di opzione, cursori): lì ← e → restano sue;
   * - tab: la scheda aperta; undo: si vede un avviso con «Annulla»; mac: ⌘ al posto di Ctrl.
   * Restituisce 'add', 'search', 'tab:focus', 'tab:agenda', 'tab:motivation', 'write', 'help', 'prev', 'next', 'today', 'undo'
   * oppure null: allora il tasto fa quello che fa sempre (Esc chiude i fogli da sé, come oggi).
   */
  function shortcut(press, state) {
    if (!state.on || !state.wide || state.typing || state.sheet || state.busy) return null;
    if (!press || typeof press.key !== 'string' || press.defaultPrevented || press.isComposing) return null;
    const key = press.key.length === 1 ? press.key.toLowerCase() : press.key;
    const mod = state.mac ? press.metaKey : press.ctrlKey;
    const other = state.mac ? press.ctrlKey : press.metaKey;
    if (mod || other || press.altKey) {
      // Solo Ctrl+Z (⌘Z sul Mac) e nient'altro: con Maiuscolo è «Ripeti», con Alt (o AltGr) è un'altra cosa
      const undo = mod && !other && !press.altKey && !press.shiftKey && !press.repeat && key === 'z';
      return undo && state.undo ? 'undo' : null;
    }
    if (own(ARROWS, key)) return state.tab === 'agenda' && !press.shiftKey && !state.arrows ? ARROWS[key] : null;
    if (press.repeat) return null; // tenuto premuto: una volta sola (le frecce invece continuano)
    if (state.tab === 'agenda' && own(AGENDA_KEYS, key)) return AGENDA_KEYS[key];
    return own(KEYS, key) ? KEYS[key] : null;
  }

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

  Aura.computer = { WIDE, TEXTS, SHORTCUTS, footer, install, keyLabel, shortcut };
})(window.Aura = window.Aura || {});
