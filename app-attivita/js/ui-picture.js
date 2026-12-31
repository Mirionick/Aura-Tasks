/*
 * Aura Tasks — il foglio «La tua immagine» (P-018, passo 18.2; specifica in docs/anno.md): l'immagine dell'anno, da
 * condividere o da scaricare. Si apre da «Fanne un'immagine», sotto il cielo di «Il tuo anno» (js/ui-year.js).
 * Tocca la pagina come app.js, che con init() gli passa quello che serve: i fogli, la condivisione e il download. Che cosa c'è
 * nell'immagine lo decide Aura.year.picture(), la disegna js/picture.js. Non salva niente e non manda niente da sola.
 */
(function (Aura) {
  'use strict';

  const { picture: PI } = Aura;

  const byId = id => document.getElementById(id);
  const withMouse = window.matchMedia('(hover: hover) and (pointer: fine)');

  const TEXTS = {
    saved: 'Immagine scaricata: ',
    failed: 'Non sono riuscito a preparare l\'immagine: chiudi e riprova.',
    noShare: 'Non sono riuscito ad aprire la condivisione: riprova.'
  };

  /**
   * `ctx` viene da app.js: canShare(), se qui si può condividere un'immagine; share(blob, name), la condivisione del sistema;
   * download(blob, name); isPhone(), se è un iPhone o un iPad, dove un'immagine si tiene dalla condivisione; openSheet,
   * setupSheet e setAutofocus. Restituisce open(card), con quello che dà Aura.year.picture().
   */
  function init(ctx) {
    const els = {
      sheet: byId('picture-sheet'),
      heading: byId('picture-title'),
      body: byId('picture-body'),
      canvas: byId('picture-canvas'),
      keep: byId('picture-keep'),
      status: byId('picture-status'),
      actions: byId('picture-actions'),
      save: byId('picture-save'),
      share: byId('picture-share')
    };
    let name = '';     // il nome del file
    let file = null;   // l'immagine pronta (Blob)
    let turn = 0;      // quale disegno: un file preparato per quello di prima non conta
    let busy = false;  // la condivisione del sistema è aperta

    function setStatus(text, tone = 'warn') {
      els.status.textContent = text;
      els.status.dataset.tone = tone;
      els.status.hidden = !text;
    }

    /** Il file si prepara subito: Safari apre la condivisione solo se la si chiede dentro il tocco, senza attese prima. */
    function prepare() {
      const mine = ++turn;
      setFile(null);
      els.canvas.toBlob(blob => {
        if (mine !== turn) return;
        setFile(blob);
        if (!blob) setStatus(TEXTS.failed);
      }, 'image/png');
    }

    function setFile(blob) {
      file = blob;
      [els.save, els.share].forEach(button => { button.disabled = !blob; });
    }

    /**
     * Il pulsante principale, a destra: con il mouse «Scarica», sul telefono «Condividi». Su iPhone e iPad «Scarica» non c'è:
     * nell'app installata apre una schermata senza via d'uscita, e dalla condivisione l'immagine si salva nelle foto.
     */
    function place() {
      const canShare = ctx.canShare();
      const canSave = !canShare || !ctx.isPhone();
      const main = canShare && !(canSave && withMouse.matches) ? els.share : els.save;
      const other = main === els.share ? els.save : els.share;
      els.share.hidden = !canShare;
      els.save.hidden = !canSave;
      els.keep.hidden = canSave;
      els.actions.append(other, main);
      els.actions.classList.toggle('is-single', !(canShare && canSave));
      [main, other].forEach(button => {
        button.classList.toggle('btn--primary', button === main);
        button.classList.toggle('btn--soft', button !== main);
      });
    }

    async function share() {
      if (busy || !file) return;
      busy = true;
      const mine = turn;
      let text = '';
      try {
        await ctx.share(file, name); // subito, senza attese prima
      } catch (err) {
        if (!(err && (err.name === 'AbortError' || err.name === 'InvalidStateError'))) text = TEXTS.noShare; // chiusa senza scegliere: non è un errore
      }
      busy = false;
      if (mine === turn) setStatus(text);
    }

    function save() {
      if (!file) return;
      ctx.download(file, name, els.sheet);
      setStatus(TEXTS.saved + name, 'on');
    }

    function open(card) {
      if (els.sheet.open) return;
      const style = getComputedStyle(els.sheet);
      name = PI.fileName(card.year);
      els.canvas.width = PI.WIDTH;
      els.canvas.height = PI.HEIGHT;
      els.canvas.setAttribute('aria-label', card.label);
      PI.draw(els.canvas.getContext('2d'), card, { colors: PI.colorsOf(key => style.getPropertyValue(key).trim()), font: style.fontFamily });
      setStatus('');
      place();
      prepare();
      ctx.setAutofocus(els.sheet, els.heading);
      ctx.openSheet(els.sheet);
      els.body.scrollTop = 0;
    }

    ctx.setupSheet(els.sheet);
    els.save.addEventListener('click', save);
    els.share.addEventListener('click', share);
    return { open };
  }

  Aura.pictureUI = { init };
})(window.Aura = window.Aura || {});
