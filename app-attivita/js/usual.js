/*
 * Aura Tasks — le solite cose (P-016, passo 16.4; specifica in docs/le-solite.md): quello che in una lista da spuntare torna
 * più volte, pronto da rimettere con un tocco. Aura lo sa dalle volte in cui una cosa è stata spuntata
 * (Aura.checklist.timesOf): niente internet e niente intelligenza artificiale, e i nomi restano dove sono le altre cose.
 * Solo funzioni pure: niente DOM, niente localStorage. L'interfaccia sta in js/ui-usual.js.
 */
(function (Aura) {
  'use strict';

  const { checklist: CK } = Aura;

  const HOUR = 60 * 60 * 1000;
  const DAY = 24 * HOUR;

  /**
   * - times: da quante volte una cosa è solita, e da quante si può dire ogni quanto torna (`rhythm`);
   * - shown: quante se ne propongono insieme;
   * - rest: per quanto, spuntata, non si propone: l'hai appena presa;
   * - due: dopo quanti dei suoi intervalli di solito manca di nuovo. Quella di ogni settimana, dopo cinque giorni;
   * - late, turns e stale: saltata per tanti intervalli va in fondo, e dopo un altro po', se è mezzo anno, non si propone più.
   */
  const LIMITS = { times: 2, rhythm: 3, shown: 10, rest: 12 * HOUR, due: 0.7, late: 3, turns: 4, stale: 180 * DAY };

  /** Ogni quanto torna una cosa, in millisecondi, dalle volte in cui è stata spuntata: almeno un giorno. */
  const every = times => Math.max(DAY, (times[times.length - 1] - times[0]) / Math.max(1, times.length - 1));

  /** Torna più volte, anche se si è detto di non proporla. */
  const isKnown = item => item.usual === false || CK.timesOf(item).length >= LIMITS.times;

  /**
   * Le solite cose di una lista che adesso non sono da prendere, in ordine: { item, place }. Davanti (0) quelle che di solito
   * a quest'ora mancano, e tra loro le più spuntate; poi (1) quelle prese da poco; in fondo (2) quelle saltate da un po'.
   * Saltata vuol dire che intanto si è spuntato altro: dopo tre settimane di vacanza mancano ancora tutte, come prima.
   */
  function sorted(items, listId, now) {
    const mine = items.filter(item => item.list === listId).map(item => ({ item, times: CK.timesOf(item) }));
    const taken = new Set(mine.filter(({ item }) => item.got === null).map(({ item }) => CK.keyOf(item.title)));
    // L'ultima volta che si è spuntato qualcosa, senza contare adesso: così mentre si spunta la riga non cambia
    const latest = Math.max(0, ...mine.map(({ times }) => Math.max(0, ...times.filter(time => now - time >= LIMITS.rest))));
    return mine.filter(({ item, times }) => item.got !== null && item.usual !== false && times.length >= LIMITS.times)
      .map(({ item, times }) => {
        const last = times[times.length - 1];
        const turns = (now - last) / every(times);
        const skipped = latest - last;
        const place = turns < LIMITS.due ? 1 : skipped / every(times) > LIMITS.late ? 2 : 0;
        return { item, count: times.length, last, turns, place, isOver: skipped > LIMITS.stale && skipped / every(times) > LIMITS.turns };
      })
      .filter(({ last, isOver }) => now - last >= LIMITS.rest && !isOver)
      .sort((a, b) => a.place - b.place || (a.place === 0 && b.count - a.count) || (a.place === 2 ? b.last - a.last : b.turns - a.turns))
      .filter(({ item }) => {
        const key = CK.keyOf(item.title);
        if (taken.has(key)) return false;
        taken.add(key);
        return true;
      });
  }

  /** Quelle da proporre nella riga: le prime. */
  const of = (items, listId, now) => sorted(items, listId, now).slice(0, LIMITS.shown).map(({ item }) => item);

  /**
   * Quelle che si aggiungono dicendo «le solite cose». Nella spesa solo quelle che di solito a quest'ora mancano: il latte di
   * ieri c'è ancora. Nelle altre liste, come la valigia, tutte: si rifà da capo, e non importa quando è stata l'ultima.
   */
  function wanted(items, list, now) {
    const last = CK.looksMarket(list.name) ? 0 : 1;
    return sorted(items, list.id, now).filter(({ place }) => place <= last).map(({ item }) => item);
  }

  /* ---------- Le frasi ---------- */

  const STEPS = [[1.5, 'ogni giorno'], [5.5, '% giorni', 1], [10.5, 'ogni settimana'], [17.5, 'ogni due settimane'], [25, 'ogni tre settimane'], [45, 'ogni mese'], [330, '% mesi', 30.4]];

  /** Ogni quanto torna, a parole: «ogni settimana», «ogni 3 giorni», «ogni 2 mesi». '' finché le volte sono poche per dirlo. */
  function rhythmText(times) {
    if (times.length < LIMITS.rhythm) return '';
    const days = every(times) / DAY;
    const step = STEPS.find(([max]) => days < max);
    if (!step) return 'ogni anno';
    return step[2] ? 'ogni ' + step[1].replace(/%/g, Math.round(days / step[2])) : step[1];
  }

  /** Nel foglio di una cosa, sotto l'interruttore «Tra le solite cose». */
  function hintText(item, on) {
    if (!on) return 'Aura non te la propone più.';
    const times = CK.timesOf(item);
    const rhythm = rhythmText(times);
    const known = rhythm ? 'Di solito torna ' + rhythm + ': q' : times.length > 1 ? 'L\'hai spuntata ' + times.length + ' volte: q' : 'Q';
    return known + 'uando manca, la trovi sotto il campo.';
  }

  /** Alla richiesta «aggiungi le solite cose», quando non ce n'è una da aggiungere. `known`: qualcuna Aura la conosce. */
  function noneText(name, known) {
    const which = 'solite cose' + (name ? ' di «' + name + '»' : '');
    return known ? 'Delle ' + which + ' adesso non manca niente.' : 'Non so ancora quali sono le ' + which + ': le imparo da quelle che spunti più volte.';
  }

  Aura.usual = { LIMITS, isKnown, of, wanted, rhythmText, hintText, noneText };
})(window.Aura = window.Aura || {});
