/*
 * Aura Tasks — come arriva una versione nuova (specifica in docs/apertura.md).
 * Aura si apre dalla copia sul dispositivo, che può essere di prima dell'ultimo aggiornamento, e su iPhone, tornando in
 * un'app installata, la pagina non si ricarica: resta quella di quando è stata aperta, anche ore dopo. Per questo js/app.js
 * all'apertura e tornando nell'app chiede al browser se sw.js è cambiato. Se sì, il service worker nuovo scarica i file e
 * prende il posto del vecchio (skipWaiting e clients.claim in sw.js). Se nessuno la sta usando, appena aperta o da mezz'ora,
 * Aura si ricarica da sola (canReload); altrimenti un avviso propone «Aggiorna» (canOffer).
 * La pagina sa di che versione è (data-version su <html>): se il service worker che comanda ha i file di una versione più
 * nuova, la pagina è vecchia. Se lo è già quando finisce di caricarsi può avere pezzi di due versioni, e si riapre subito.
 * Solo funzioni pure: quando chiedere, se la pagina è vecchia, quando ricaricarsi e quando mostrare l'avviso. Tempi in
 * millisecondi. Niente DOM.
 */
(function (Aura) {
  'use strict';

  // La versione di questi file, uguale a CACHE_VERSION in sw.js e a data-version in index.html: le scrive
  // .github/scripts/versione.mjs, e le controlla la CI
  const VERSION = 'aura-tasks-v90';

  const LIMITS = Object.freeze({
    check: 60 * 1000,       // al massimo un controllo al minuto, anche passando spesso da un'app all'altra
    hourly: 60 * 60 * 1000, // e uno ogni ora se resta aperta, senza mai uscirne
    remind: 15 * 60 * 1000, // l'avviso passato senza «Aggiorna» torna dopo 15 minuti, a un altro ritorno nell'app
    fresh: 10 * 1000,       // appena aperta, per quanto Aura può ricaricarsi da sola
    idle: 30 * 60 * 1000,   // e poi solo se nessuno la tocca da mezz'ora, anche tornandoci
    again: 60 * 1000        // mai due volte nello stesso minuto: così non può ricaricarsi in tondo
  });

  /** true se è ora di chiedere al browser: mai chiesto prima, oppure l'ultima volta è di almeno un minuto fa. */
  function shouldCheck(now, checkedAt, limits = LIMITS) {
    return !checkedAt || now - checkedAt >= limits.check;
  }

  /** Il numero di una versione di Aura: 26 per 'aura-tasks-v26'. null per un altro nome. */
  function versionNumber(name) {
    const match = /^aura-tasks-v(\d+)$/.exec(String(name));
    return match ? Number(match[1]) : null;
  }

  /**
   * true se la pagina (versione `version`, quella di index.html, che è il suo primo pezzo) è più vecchia dei file del service
   * worker che comanda. `cacheNames` sono i nomi delle cache (caches.keys()): ognuna ha il nome della sua versione, e il
   * service worker nuovo, quando prende il posto del vecchio, cancella le altre.
   * - La cache della pagina c'è ancora: la pagina è quella giusta, oppure il nuovo si sta ancora installando (si aspetta
   *   che comandi, così «Aggiorna» carica i file nuovi).
   * - Una pagina più nuova della cache non conta: è arrivata dalla rete prima che il browser trovasse il nuovo sw.js.
   */
  function isStale(version, cacheNames) {
    const page = versionNumber(version);
    if (page === null || !Array.isArray(cacheNames) || cacheNames.includes(version)) return false;
    return cacheNames.some(name => versionNumber(name) > page);
  }

  /**
   * true se Aura può passare da sola alla versione nuova, che è pronta, senza che nessuno se ne accorga: è appena stata
   * aperta (`openedAt`) e non si è toccato niente, oppure nessuno la tocca da mezz'ora (`touchedAt`, 0 se mai). Mai se c'è
   * qualcosa in corso (`busy`: un foglio, un campo scritto) o un avviso.
   */
  function canReload({ openedAt, touchedAt, now, busy, toastShown }, limits = LIMITS) {
    if (busy || toastShown || now < openedAt) return false;
    const fresh = !touchedAt && now - openedAt < limits.fresh;
    return fresh || now - Math.max(openedAt, touchedAt) >= limits.idle;
  }

  /** true se è passato abbastanza dall'ultima volta che si è ricaricata da sola (`reloadedAt`, 0 se mai). */
  function canReopen(now, reloadedAt, limits = LIMITS) {
    return !reloadedAt || now - reloadedAt >= limits.again;
  }

  /**
   * true se l'avviso «C'è una versione nuova di Aura» si può mostrare adesso: la versione nuova è pronta, l'app si
   * vede, non c'è un foglio aperto (né il focus a tutto schermo), non c'è un altro avviso (il suo «Annulla» non si
   * copre) e l'avviso non è già comparso negli ultimi 15 minuti.
   */
  function canOffer({ ready, visible, sheetOpen, toastShown, now, offeredAt }, limits = LIMITS) {
    if (!ready || !visible || sheetOpen || toastShown) return false;
    return !offeredAt || now - offeredAt >= limits.remind;
  }

  Aura.update = { VERSION, LIMITS, shouldCheck, versionNumber, isStale, canReload, canReopen, canOffer };
})(window.Aura = window.Aura || {});
