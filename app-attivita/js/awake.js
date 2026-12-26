/*
 * Aura Tasks — lo schermo che resta acceso (Wake Lock): mentre conta il tempo del focus (js/ui-focus.js) e mentre si spunta
 * una lista (js/ui-checklist.js), quando il telefono è in mano ma non si tocca di continuo. Chi ne ha bisogno lo dice con
 * keep(), con un nome suo, e finito lo lascia con drop(). Se la pagina si nasconde ci pensa il sistema, e quando torna si
 * richiede. Dove il browser non lo permette, o con la batteria scarica, non succede niente.
 */
(function (Aura) {
  'use strict';

  /** `source` ha request(), che dà la promessa di un blocco dello schermo, e isHidden(): quelli veri, o finti nei test. */
  function create({ request, isHidden }) {
    const reasons = new Set();
    let lock = null;
    let isAsking = false;

    function sync() {
      const needed = reasons.size > 0 && !isHidden();
      if (needed && !lock && !isAsking) {
        isAsking = true;
        request().then(given => {
          isAsking = false;
          lock = given;
          given.addEventListener('release', () => { if (lock === given) lock = null; });
          sync(); // intanto può non servire più
        }, () => { isAsking = false; });
      } else if (!needed && lock) {
        const old = lock;
        lock = null;
        old.release().catch(() => {});
      }
    }

    return {
      keep(reason) { reasons.add(reason); sync(); },
      drop(reason) { reasons.delete(reason); sync(); },
      sync
    };
  }

  const screen = create({
    request: () => ('wakeLock' in navigator ? navigator.wakeLock.request('screen') : Promise.reject(new Error('non c\'è'))),
    isHidden: () => document.hidden
  });
  document.addEventListener('visibilitychange', screen.sync);

  Aura.awake = { create, keep: screen.keep, drop: screen.drop };
})(window.Aura = window.Aura || {});
