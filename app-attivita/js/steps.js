/*
 * Aura Tasks — i passi di un'attività (P-009, passo 9.1; specifica in docs/passi.md).
 * Solo funzioni pure, niente DOM. Un passo è { id, title, done }. Il campo `steps` c'è solo nelle attività che hanno
 * avuto dei passi, quindi le altre restano come prima e i dati restano alla versione 9 dello schema. Togliendo tutti i
 * passi il campo resta, vuoto: così recover() non li rimette.
 */
(function (Aura) {
  'use strict';

  const { utils } = Aura;

  /**
   * - titleMax: caratteri di un passo;
   * - sheetMax: passi che si aggiungono nel foglio dell'attività;
   * - dataMax: passi che i dati tengono, così l'unione di due dispositivi che ne aggiungono 10 a testa senza internet
   *   non ne perde nessuno (vedi merge()).
   */
  const LIMITS = { titleMax: 80, sheetMax: 10, dataMax: 20 };
  const ID = /^[A-Za-z0-9]{8}$/;
  const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  const has = (map, key) => Object.prototype.hasOwnProperty.call(map, key);

  /**
   * Il titolo di un passo: spazi ripuliti come nel titolo dell'attività, al massimo 80 caratteri (senza lasciare a metà
   * una coppia di caratteri, come un'emoji). Un valore che non è un testo vale ''.
   */
  function cleanTitle(value) {
    if (typeof value !== 'string') return '';
    let title = value.replace(/\s+/g, ' ').trim();
    if (title.length > LIMITS.titleMax) {
      title = title.slice(0, LIMITS.titleMax);
      if (/[\uD800-\uDBFF]$/.test(title)) title = title.slice(0, -1);
      title = title.trim();
    }
    return title;
  }

  /**
   * Un id nuovo, a caso: 8 lettere o cifre, diverso da quelli in `taken` (un Set). I byte da 248 in su (248 = 4 × 62) si
   * scartano: così il resto della divisione per 62 dà ogni carattere con la stessa probabilità.
   */
  function newId(taken) {
    const limit = 256 - 256 % ALPHABET.length;
    for (;;) {
      let id = '';
      while (id.length < 8) {
        for (const value of window.crypto.getRandomValues(new Uint8Array(16))) {
          if (value < limit && id.length < 8) id += ALPHABET[value % ALPHABET.length];
        }
      }
      if (!taken || !taken.has(id)) return id;
    }
  }

  /**
   * L'id che prende un passo arrivato senza un id valido, o con quello di un altro passo: si ricava dal passo (Aura.utils.
   * fingerprint), così ogni lettura degli stessi dati dà lo stesso id e la sincronizzazione non vede una modifica.
   */
  function derivedId(seed, taken) {
    for (let n = 0; ; n++) {
      const id = utils.fingerprint(seed + '|' + n).slice(0, 8);
      if (!taken.has(id)) return id;
    }
  }

  /**
   * I passi letti dai dati, ripuliti: solo { id, title, done }; un passo senza titolo sparisce, un titolo troppo lungo si
   * accorcia, un id non valido o doppio se ne prende un altro (derivedId); oltre il ventesimo i passi spariscono.
   * Restituisce sempre un elenco, vuoto se non ci sono passi.
   */
  function sanitize(raw) {
    if (!Array.isArray(raw)) return [];
    const taken = new Set();
    const list = [];
    raw.forEach((item, index) => {
      if (list.length >= LIMITS.dataMax || !item || typeof item !== 'object') return;
      const title = cleanTitle(item.title);
      if (!title) return;
      const valid = typeof item.id === 'string' && ID.test(item.id) && !taken.has(item.id);
      const id = valid ? item.id : derivedId(JSON.stringify([index, typeof item.id === 'string' ? item.id : '', title]), taken);
      taken.add(id);
      list.push({ id, title, done: item.done === true });
    });
    return list;
  }

  /**
   * I passi scritti nel foglio: [{ id?, title, done? }], nell'ordine delle righe. Le righe vuote non si salvano; una riga
   * senza id (nuova) ne prende uno a caso. Restituisce l'elenco ripulito, come sanitize().
   */
  function fromSheet(rows) {
    if (!Array.isArray(rows)) return [];
    const taken = new Set(rows.map(row => (row && typeof row.id === 'string' && ID.test(row.id) ? row.id : null)).filter(Boolean));
    const seen = new Set();
    const list = [];
    rows.forEach(row => {
      if (!row || typeof row !== 'object') return;
      const title = cleanTitle(row.title);
      if (!title) return;
      let id = typeof row.id === 'string' && ID.test(row.id) && !seen.has(row.id) ? row.id : null;
      if (!id) {
        id = newId(taken);
        taken.add(id);
      }
      seen.add(id);
      list.push({ id, title, done: row.done === true });
    });
    return sanitize(list);
  }

  /** I passi di un'attività, ripuliti (un elenco vuoto se non ne ha). */
  function of(task) {
    return task && Array.isArray(task.steps) ? sanitize(task.steps) : [];
  }

  /** true se l'attività ha il campo `steps`, anche vuoto: i passi li ha scritti questa versione dell'app (vedi recover). */
  function hasField(task) {
    return Boolean(task) && typeof task === 'object' && has(task, 'steps');
  }

  /**
   * L'attività con questi passi. Senza passi: se aveva il campo, resta vuoto (i passi tolti a mano non tornano con
   * recover()); se non l'aveva, l'attività resta com'è. Con `steps` null il campo sparisce («Annulla» di una modifica
   * che li aveva aggiunti a un'attività senza il campo). Non cambia l'originale.
   */
  function withSteps(task, steps) {
    if (steps === null) {
      if (!hasField(task)) return task;
      const next = { ...task };
      delete next.steps;
      return next;
    }
    const list = sanitize(steps);
    if (!list.length && !hasField(task)) return task;
    return { ...task, steps: list };
  }

  /**
   * I passi proposti da «Dividi in passi» (P-009, passo 9.4) che si aggiungono dopo `current`, i titoli dei passi che
   * restano: ognuno tiene il suo posto, anche vuoto (nel foglio, la riga che si sta scrivendo). I proposti sono ripuliti
   * come gli altri, senza i vuoti e senza quelli che ci sono già (maiuscole e spazi a parte), finché in tutto non sono
   * 10. Restituisce i titoli, nell'ordine proposto; un elenco vuoto se non ne resta nessuno.
   */
  function addable(current, titles) {
    const key = title => title.toLocaleLowerCase('it-IT');
    const known = (Array.isArray(current) ? current : []).map(cleanTitle);
    const seen = new Set(known.map(key));
    const room = LIMITS.sheetMax - known.length;
    const list = [];
    (Array.isArray(titles) ? titles : []).forEach(value => {
      const title = cleanTitle(value);
      if (!title || seen.has(key(title)) || list.length >= room) return;
      seen.add(key(title));
      list.push(title);
    });
    return list;
  }

  /** true se due elenchi di passi sono uguali (stessi passi, nello stesso ordine); null o assente vale un elenco vuoto. */
  function same(a, b) {
    const x = Array.isArray(a) ? a : [];
    const y = Array.isArray(b) ? b : [];
    return x.length === y.length && x.every((step, i) => Boolean(step) && Boolean(y[i]) &&
      step.id === y[i].id && step.title === y[i].title && (step.done === true) === (y[i].done === true));
  }

  /** Quanti passi sono fatti su quanti: { done, total }; null per un'attività senza passi. */
  function progress(task) {
    const list = of(task);
    if (!list.length) return null;
    return { done: list.filter(step => step.done).length, total: list.length };
  }

  /** Gli stessi passi, tutti da fare (la volta dopo di una ripetizione, «Salta questa volta»). */
  function reset(steps) {
    return sanitize(steps).map(step => (step.done ? { ...step, done: false } : step));
  }

  /**
   * Una spunta del foglio «Passi» o del focus (P-009, passo 9.2): l'attività con il passo `stepId` fatto (`done`) o da
   * fare. Restituisce la stessa attività se è completata, se il passo non c'è o se è già così.
   */
  function check(task, stepId, done) {
    if (!task || task.done) return task;
    const list = of(task);
    const index = list.findIndex(step => step.id === stepId);
    if (index === -1 || list[index].done === Boolean(done)) return task;
    return { ...task, steps: list.map((step, i) => (i === index ? { ...step, done: Boolean(done) } : step)) };
  }

  /** Il passo da fare adesso, per il focus: il primo non fatto, con la sua posizione ({ step, index, total }). null se non ce n'è. */
  function next(task) {
    const list = of(task);
    const index = list.findIndex(step => !step.done);
    return index === -1 ? null : { step: list[index], index, total: list.length };
  }

  /** Mappa id → passo (una Map, perché un id è un testo che arriva da fuori). */
  function byId(list) {
    const map = new Map();
    list.forEach(step => map.set(step.id, step));
    return map;
  }

  /**
   * L'unione dei passi cambiati qui (`local`) e su un altro dispositivo (`remote`) rispetto alla base (docs/
   * sincronizzazione.md, «Conflitti»; P-009, passo 9.1):
   * - se una parte è come la base, vale l'altra;
   * - un passo che c'è dappertutto: titolo e spunta si uniscono ognuno come un campo (vale quello di qui se qui è cambiato
   *   rispetto alla base, altrimenti quello dell'altro);
   * - un passo nuovo, di qui o dell'altro, resta (nuovo da tutte e due le parti, con lo stesso id: vale quello di qui);
   * - un passo tolto da una parte sparisce, anche se l'altra l'ha cambiato: vince la cancellazione, come per le attività;
   * - l'ordine: i passi della base, poi quelli nuovi di qui, poi quelli nuovi dell'altro; restano i primi 20.
   */
  function merge(base, local, remote) {
    const b = sanitize(base);
    const l = sanitize(local);
    const r = sanitize(remote);
    if (same(l, b)) return r;
    if (same(r, b)) return l;
    const baseIds = byId(b);
    const localIds = byId(l);
    const remoteIds = byId(r);
    const result = [];
    b.forEach(step => {
      const mine = localIds.get(step.id);
      const theirs = remoteIds.get(step.id);
      if (!mine || !theirs) return; // tolto da una parte
      result.push({
        id: step.id,
        title: mine.title !== step.title ? mine.title : theirs.title,
        done: mine.done !== step.done ? mine.done : theirs.done
      });
    });
    l.forEach(step => { if (!baseIds.has(step.id)) result.push(step); });
    r.forEach(step => { if (!baseIds.has(step.id) && !localIds.has(step.id)) result.push(step); });
    return sanitize(result);
  }

  /**
   * Un'attività senza base, qui e nell'account (la volta dopo di una ripetizione nata qui e altrove senza internet, o il
   * primo accesso): valgono i passi dell'account, ma un passo spuntato qui e da fare lì resta spuntato, come il
   * completamento. La volta dopo nasce con gli stessi passi da tutte e due le parti (stessi id, tutti da fare), quindi
   * quella spunta è una modifica di qui. Restituisce i passi da tenere.
   */
  function adopt(local, remote) {
    const r = sanitize(remote);
    const doneHere = new Set(sanitize(local).filter(step => step.done).map(step => step.id));
    return r.map(step => (!step.done && doneHere.has(step.id) ? { ...step, done: true } : step));
  }

  /**
   * La volta dopo creata da una versione dell'app di prima (P-009 v2, «Ripetizioni»): quella versione non conosce i passi,
   * e la volta dopo di una ripetizione completata lì nasce senza il campo `steps`. Una volta da fare senza il campo riprende
   * i passi della volta da cui è nata, tutti da fare: la volta completata della stessa serie con `completedAt` uguale al
   * suo `createdAt` (Aura.tasks.toggleDone le dà lo stesso istante). Se anche quella è senza il campo, risale la serie;
   * una con il campo vuoto (passi tolti a mano) ferma tutto. Restituisce lo stesso elenco se non cambia niente.
   */
  function recover(tasks) {
    if (!Array.isArray(tasks)) return tasks;
    const born = new Map(); // serie e istante del completamento → la volta completata
    tasks.forEach(task => {
      if (task && task.done === true && typeof task.seriesId === 'string' && task.seriesId && Number.isFinite(task.completedAt)) {
        born.set(task.seriesId + '|' + task.completedAt, task);
      }
    });
    if (!born.size) return tasks;
    let changed = false;
    const result = tasks.map(task => {
      if (!task || task.done === true || typeof task.seriesId !== 'string' || !task.seriesId || hasField(task)) return task;
      const seen = new Set([task]);
      let current = task;
      for (;;) {
        const parent = born.get(task.seriesId + '|' + current.createdAt);
        if (!parent || seen.has(parent)) return task;
        if (hasField(parent)) {
          const steps = reset(parent.steps);
          if (!steps.length) return task;
          changed = true;
          return { ...task, steps };
        }
        seen.add(parent);
        current = parent;
      }
    });
    return changed ? result : tasks;
  }

  Aura.steps = {
    LIMITS,
    cleanTitle,
    newId,
    sanitize,
    fromSheet,
    of,
    hasField,
    withSteps,
    addable,
    same,
    progress,
    reset,
    check,
    next,
    merge,
    adopt,
    recover
  };
})(window.Aura = window.Aura || {});
