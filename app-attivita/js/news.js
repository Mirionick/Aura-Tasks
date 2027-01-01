/*
 * Aura Tasks — le novità (P-017, passo 17.3; specifica in docs/guida.md, «Le novità»). Solo funzioni pure, niente DOM: quale
 * versione ha portato che cosa, quali novità su questo dispositivo non si sono ancora dette o viste, e che cosa dice l'avviso.
 * Che cosa sono lo raccontano già le voci della guida (js/guide.js): qui c'è solo il loro nome.
 */
(function (Aura) {
  'use strict';

  /**
   * Che cosa hanno portato le versioni, dalla più recente: [versione, id della voce nella guida]. Chi aggiunge una funzione
   * aggiunge qui la sua riga. Una versione che non ha niente da raccontare non c'è, e allora l'avviso non compare.
   */
  const NEWS = [
    [97, 'duplica'],
    [96, 'finisce'],
    [95, 'scadenza'],
    [94, 'ordine'],
    [93, 'insieme'],
    [91, 'eliminate'],
    [88, 'vacanza'],
    [87, 'anno-immagine'],
    [86, 'anno'],
    [83, 'domande'],
    [81, 'solite'],
    [80, 'spesa-parole'],
    [79, 'spesa'],
    [76, 'inviare'],
    [75, 'senza-data'],
    [74, 'riprendere'],
    [73, 'piu'],
    [71, 'pari']
  ];
  const BEFORE = 77; // chi usava già Aura prima di questo passo: per lui le novità cominciano dalla spesa
  const SHOWN = 8;   // quante se ne ritrovano nella guida; quelle ancora da vedere ci sono tutte

  const isVersion = value => Number.isInteger(value) && value > 0;

  /** Quello che si è salvato (`prefs.news`), o null se non c'è ancora. */
  function sanitize(raw) {
    const { from, told, seen } = raw || {};
    return [from, told, seen].every(isVersion) ? { from, told, seen } : null;
  }

  /**
   * Da dove si comincia, la prima volta: `from`, la versione che c'era, perché per chi arriva oggi niente è una novità;
   * `told`, l'ultima di cui l'avviso ha detto le novità; `seen`, l'ultima di cui si sono viste nella guida. `known`: qui
   * Aura si usava già.
   */
  function start(known, current) {
    const from = known ? Math.min(BEFORE, current) : current;
    return { from, told: from, seen: from };
  }

  /**
   * Le novità arrivate da quando si usa Aura, dalla più recente: [{ topic, entry, version, fresh }]. `topics` sono gli
   * argomenti della guida che valgono qui: di quello che su questo dispositivo non c'è non si parla. `fresh`: ancora da vedere.
   */
  function list({ from, seen }, topics) {
    return NEWS.filter(([version]) => version > from)
      .flatMap(([version, id]) => topics.flatMap(topic => topic.entries.filter(entry => entry.id === id)
        .map(entry => ({ topic, entry, version, fresh: version > seen }))))
      .filter(({ fresh }, index) => fresh || index < SHOWN);
  }

  const fresh = news => news.filter(item => item.fresh);

  /** Quelle che l'avviso deve ancora dire: mai dette, e nemmeno già viste aprendo la guida. */
  const untold = (state, topics) => fresh(list(state, topics)).filter(({ version }) => version > state.told);

  /** Che cosa dice l'avviso: di una sola il nome, di più quante sono. */
  function notice(news) {
    const { title } = news[0].entry;
    return news.length > 1 ? 'Ci sono ' + news.length + ' novità in Aura' : 'Novità: ' + title.charAt(0).toLowerCase() + title.slice(1);
  }

  /** Quante sono ancora da vedere: nella riga delle Impostazioni e accanto a «Novità», nella guida. */
  const countText = count => count + ' da vedere';

  Aura.news = { NEWS, sanitize, start, list, fresh, untold, notice, countText };
})(window.Aura = window.Aura || {});
