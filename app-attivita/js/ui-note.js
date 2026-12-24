/*
 * Aura Tasks — la nota nella pagina (P-010, passo 10.1; specifica in docs/note.md): il campo «Nota» del foglio «Nuova
 * attività» e «Modifica attività», i suoi link e la riga sulla card. Nel campo scrivono anche la frase e quello che arriva da
 * un'altra app (passo 10.4; docs/condividi.md). I testi passano solo da textContent.
 */
(function (Aura) {
  'use strict';

  const { note: NT } = Aura;

  const SVG = 'http://www.w3.org/2000/svg';
  const TOO_BIG = 'Così questa attività è troppo grande per l\'account: resta solo su questo dispositivo finché non accorci la nota.';

  /**
   * La nota sulla card: `el` è la riga `.task__memo` del modello, che prende la prima riga della nota (Aura.note.firstLine);
   * senza nota la riga sparisce, e la card resta quella di prima.
   */
  function fillLine(el, task) {
    const line = NT.firstLine(task.note);
    if (line) el.querySelector('.task__memo-text').textContent = line;
    else el.remove();
  }

  /** Il pulsante di un link: il nome del sito e la freccia che esce. Si apre in un'altra scheda, senza dire da dove si arriva. */
  function linkButton({ href, name }) {
    const link = document.createElement('a');
    link.className = 'note-link';
    link.href = href;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.setAttribute('aria-label', 'Apri ' + name + ' in un\'altra scheda');
    const text = document.createElement('span');
    text.className = 'note-link__name';
    text.textContent = name;
    const svg = document.createElementNS(SVG, 'svg');
    svg.setAttribute('class', 'icon');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');
    const use = document.createElementNS(SVG, 'use');
    use.setAttribute('href', '#i-external');
    svg.appendChild(use);
    link.append(text, svg);
    return link;
  }

  /**
   * I link di una nota (Aura.note.links) nell'elenco `list`, un pulsante ciascuno; senza link l'elenco non si vede. Finché
   * i link sono gli stessi i pulsanti restano quelli, così scrivendo il fuoco e il tocco non si perdono.
   */
  function fillLinks(list, note) {
    const links = NT.links(note);
    const shown = Array.from(list.querySelectorAll('.note-link'));
    const same = shown.length === links.length &&
      links.every((link, i) => shown[i].href === link.href && shown[i].textContent === link.name);
    list.hidden = !links.length;
    if (same) return;
    list.replaceChildren(...links.map(link => {
      const item = document.createElement('li');
      item.appendChild(linkButton(link));
      return item;
    }));
  }

  /**
   * Il campo «Nota» del foglio. `els`: { button («Nota», accanto a «Cosa devi fare?»), field (il blocco sotto il titolo),
   * input (il campo di più righe), optional («· facoltativa»), left e live (quanti caratteri restano: a vista, e per il
   * lettore dello schermo), links (l'elenco dei link), big (la riga che dice che l'attività è troppo grande per l'account)
   * e tooBig() (se lo è, con quello che c'è scritto nel foglio) }. Restituisce { load, read, write, text, left, fit, check }:
   * - load(note, { locked }): a ogni apertura del foglio. Senza nota il campo è chiuso, e al suo posto c'è il pulsante, che
   *   lo apre e ci porta il fuoco. `locked` (un'attività completata): la nota si legge e i link si aprono, ma non si cambia,
   *   e senza nota non c'è nemmeno il pulsante;
   * - read(): il testo scritto; undefined con `locked` e se è ancora quello di load(), così la nota resta com'è
   *   (Aura.tasks.updateTask), anche se intanto è cambiata da un altro dispositivo;
   * - write(text, left): il testo che arriva dalla frase o da un'altra app (P-010, passo 10.4; Aura.phrase). Per il foglio è
   *   scritto adesso, quindi read() lo dà. `left` è che cosa non ci sta («Il testo è più lungo di una nota…»): prende il
   *   posto dei caratteri che restano finché la nota non si cambia a mano. Senza testo il campo si richiude, se non l'ha
   *   aperto chi scrive;
   * - text() e left(): quello che c'è adesso nel campo, e la frase di write();
   * - fit(): l'altezza del campo segue il testo, dove il browser non lo fa da solo (`field-sizing` nel CSS). Va chiamata
   *   con il foglio aperto: chiuso, il campo non ha un'altezza da misurare;
   * - check(): la riga `big`, da rileggere anche quando cambia un altro campo del foglio.
   */
  function createField(els) {
    const grows = Boolean(window.CSS && CSS.supports && CSS.supports('field-sizing', 'content'));
    let locked = false;
    let loaded = ''; // la nota com'era all'apertura del foglio
    let byHand = false; // chi scrive ha aperto il campo con «Nota», o ci ha scritto: resta aperto anche vuoto
    let partial = ''; // che cosa non ci sta del testo di write()

    function show(open) {
      els.field.hidden = !open;
      els.button.hidden = open || locked;
    }

    function fit() {
      if (grows || els.field.hidden) return;
      // Per misurare il testo il campo torna un attimo basso: il foglio, che intanto può accorciarsi, resta dov'era
      const body = els.input.closest('.sheet__body');
      const top = body ? body.scrollTop : 0;
      els.input.style.height = 'auto';
      const border = els.input.offsetHeight - els.input.clientHeight;
      els.input.style.height = els.input.scrollHeight + border + 'px'; // al massimo 8 righe: max-height nel CSS
      if (body) body.scrollTop = top;
    }

    function sync() {
      const length = locked ? 0 : els.input.value.length;
      const left = partial || NT.leftText(length);
      els.left.textContent = left;
      els.left.hidden = !left;
      const spoken = partial || NT.leftSpoken(length);
      // Solo se cambia: è una regione «live», e riscriverla uguale la ripeterebbe
      if (els.live.textContent !== spoken) els.live.textContent = spoken;
      fillLinks(els.links, els.input.value);
      check();
      fit();
    }

    /** Solo con una nota scritta: è lei che può portare l'attività oltre i 4 KB di un record del server (Aura.sync.fits). */
    function check() {
      const text = !locked && !els.field.hidden && els.input.value && els.tooBig() ? TOO_BIG : '';
      if (els.big.textContent !== text) els.big.textContent = text;
    }

    function load(note, options = {}) {
      locked = options.locked === true;
      byHand = false;
      partial = '';
      els.input.value = NT.clean(note);
      loaded = els.input.value;
      els.input.readOnly = locked;
      els.optional.hidden = locked;
      show(Boolean(els.input.value));
      sync();
    }

    function write(text, left = '') {
      partial = left;
      if (els.input.value !== text) els.input.value = text;
      show(byHand || Boolean(text || left));
      sync();
    }

    els.button.addEventListener('click', () => {
      byHand = true;
      show(true);
      fit();
      els.input.focus();
    });
    els.input.addEventListener('input', () => {
      byHand = true;
      partial = '';
      sync();
    });
    if (!grows) window.addEventListener('resize', fit);

    const read = () => (locked || els.input.value === loaded ? undefined : els.input.value);

    return { load, read, write, text: () => els.input.value, left: () => partial, fit, check };
  }

  Aura.noteUI = { fillLine, fillLinks, createField, TOO_BIG };
})(window.Aura = window.Aura || {});
