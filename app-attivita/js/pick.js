/*
 * Aura Tasks — più attività insieme (P-020, passo 20.2; specifica in docs/scegliere.md). Si scelgono, e con un tocco si
 * completano, si spostano, si mettono in una lista o si eliminano. Qui: quali sono scelte, che cosa cambia ogni azione, come si
 * torna indietro, e le frasi. Le azioni sono quelle di sempre, una dopo l'altra: gli stessi punti, la volta dopo di quelle che si
 * ripetono, le stesse regole sui giorni (js/points.js, js/catchup.js). La scelta sulle card e la barra stanno in js/ui-pick.js.
 * Solo funzioni pure: `now` (ms) è sempre un parametro. Niente DOM.
 */
(function (Aura) {
  'use strict';

  const { utils, tasks: T, lists: LS, deadline: DL, points: P, agenda: A, catchUp: CU, order: OR } = Aura;

  const find = (tasks, id) => tasks.find(task => task.id === id) || null;
  const isOpen = task => Boolean(task) && !task.done;

  /* ---------- Che cosa è scelto: `ids` è l'elenco degli id, nell'ordine in cui sono stati toccati ---------- */

  const toggle = (ids, id) => (ids.includes(id) ? ids.filter(other => other !== id) : ids.concat(id));

  /** «Tutte» di una sezione: aggiunge quelle che mancano; se ci sono già tutte, le toglie. */
  function toggleAll(ids, group) {
    const missing = group.filter(id => !ids.includes(id));
    return missing.length ? ids.concat(missing) : ids.filter(id => !group.includes(id));
  }

  /** Maiuscole e un clic: da `from`, l'ultima toccata, fino a `to`, nell'ordine in cui si vedono (`order`). */
  function range(ids, order, from, to) {
    const [a, b] = [order.indexOf(from), order.indexOf(to)];
    if (b < 0) return ids;
    const between = a < 0 ? [to] : order.slice(Math.min(a, b), Math.max(a, b) + 1);
    return ids.concat(between.filter(id => !ids.includes(id)));
  }

  /** Solo quelle che si possono ancora scegliere: da fare, e ancora sullo schermo (`shown`). Se non cambia niente è lo stesso elenco. */
  function keep(ids, tasks, shown) {
    const kept = ids.filter(id => shown.includes(id) && isOpen(find(tasks, id)));
    return kept.length === ids.length ? ids : kept;
  }

  /* ---------- Le azioni: ognuna restituisce { tasks, step }, e `step` serve a «Annulla» e alle frasi ---------- */

  /**
   * «Fatte»: come toccando la spunta di ognuna. Restituisce anche `stats`, i punti dati in tutto, la serie e i traguardi toccati
   * adesso (Aura.points.completeAll).
   */
  function complete(state, ids, now) {
    const { done, ...result } = P.completeAll(state, ids, now);
    return { ...result, step: done.length ? { kind: 'done', done } : null };
  }

  /** Le stesse mosse di js/catchup.js su ognuna, in un passo solo; `step.left`: quante sono rimaste dov'erano. */
  function each(tasks, ids, kind, act) {
    const changes = [];
    const next = ids.reduce((list, id) => {
      const result = act(list, id);
      if (result.step) changes.push(...result.step.changes);
      return result.step ? result.tasks : list;
    }, tasks);
    return { tasks: next, step: changes.length ? { ...kind, changes, left: ids.length - changes.length } : null };
  }

  /**
   * «Sposta» nel giorno `date`, o senza data (null). Restano dove sono quelle che ci sono già e, senza data, quelle che si
   * ripetono: hanno sempre un giorno.
   */
  const move = (tasks, ids, date, now) => each(tasks, ids, { kind: 'move', date }, (list, id) => CU.move(list, id, date, now));

  /** «Lista»: `list` è l'id di una lista, o null per nessuna. Cambia solo quella. */
  const setList = (tasks, ids, list) => each(tasks, ids, { kind: 'list', list }, (all, id) => {
    const before = find(all, id);
    if (!isOpen(before) || LS.idOf(before) === list) return { step: null };
    const after = LS.withList(before, list);
    return { tasks: all.map(task => (task === before ? after : task)), step: { changes: [{ id, before, after }] } };
  });

  /** «Elimina»: restano trenta giorni in «Eliminate di recente» (js/bin.js). */
  const remove = (tasks, ids) => each(tasks, ids, { kind: 'remove' }, (list, id) => CU.remove(list, id));

  /**
   * «Annulla»: rimette le attività com'erano. Una cambiata nel frattempo riprende solo quello che l'azione aveva cambiato, se è
   * ancora così; se è stata completata, eliminata o spostata ancora, resta com'è (Aura.catchUp.revert, Aura.points.uncomplete).
   * `state` è { tasks, stats }, e così il risultato.
   */
  function revert(state, step, now) {
    if (step.kind === 'done') return P.uncomplete(state, step.done, now);
    if (step.kind === 'top') return { tasks: OR.revert(state.tasks, step), stats: state.stats };
    if (step.kind !== 'list') return { tasks: CU.revert(state.tasks, step).tasks, stats: state.stats };
    const before = new Map(step.changes.map(change => [change.id, change.before]));
    const tasks = state.tasks.map(task => {
      const old = before.get(task.id);
      return old && LS.idOf(task) === step.list ? LS.withList(task, LS.hasField(old) ? old.list : undefined) : task;
    });
    return { tasks, stats: state.stats };
  }

  /* ---------- Le frasi ---------- */

  const count = (n, one, many) => (n === 1 ? '1 ' + one : utils.formatNumber(n) + ' ' + many);

  /** Nella barra: "Tocca quelle che vuoi", "3 scelte · 1 h 20 min". */
  function barText(tasks) {
    if (!tasks.length) return 'Tocca quelle che vuoi';
    return A.joinTight([count(tasks.length, 'scelta', 'scelte'), utils.formatDuration(T.totalMinutes(tasks))]);
  }

  /** Una card mentre si sceglie, per il lettore di schermo: "Dentista, alle 15:00". Dice già da sé se è scelta. */
  const cardLabel = task => task.title + (task.time ? ', alle ' + task.time : '');

  /** Una card della settimana, sul computer: il suo nome di sempre (Aura.agenda), senza dire che un tocco la modifica. */
  const weekLabel = label => label.replace(/^Modifica: /, '');

  /** Accanto al titolo di una sezione (`group`, i suoi id): "Tutte" o, quando ci sono già tutte, "Nessuna". */
  const allText = (ids, group) => (group.every(id => ids.includes(id)) ? 'Nessuna' : 'Tutte');

  /** Il titolo del foglio: `part` 'days', in che giorno; 'lists', in quale lista. */
  const sheetTitle = (part, total) => (part === 'days' ? 'Sposta ' + total + ' attività' : 'Metti ' + total + ' attività in…');

  /**
   * «Senza data» nel foglio dei giorni: { text, note }. Quelle che si ripetono hanno sempre un giorno, e restano dove sono; se si
   * ripetono tutte, il pulsante non c'è (`text` vuoto).
   */
  function noDay(tasks) {
    const still = tasks.filter(task => task.repeat).length;
    if (still === tasks.length) return { text: '', note: '' };
    return { text: 'Senza data', note: still ? count(still, 'si ripete e resta', 'si ripetono e restano') : '' };
  }

  const TEXTS = { same: 'Sono già lì' };

  /**
   * L'avviso dopo un'azione, a pezzi: "3 attività a domani", "5 attività in «Casa»", "Eliminate 4 attività". `praise`, dopo
   * «Fatte»: la festa con i punti ("🔥 3 giorni di fila · +42 punti", app.js). In più, quello che non ci si aspetta: un'ora già
   * passata che non c'è più, spostando a oggi, un giorno dopo la scadenza, e una ripetizione eliminata, che non torna.
   */
  function doneText(step, { today, lists = [], praise = '' } = {}) {
    const total = step.kind === 'done' ? step.done.length : step.changes.length;
    const tasks = count(total, 'attività', 'attività');
    if (step.kind === 'done') return [(total === 1 ? 'Completata ' : 'Completate ') + tasks, praise].filter(Boolean);
    if (step.kind === 'remove') {
      const ended = step.changes.filter(({ before }) => before.repeat).length;
      return [(total === 1 ? 'Eliminata ' : 'Eliminate ') + tasks, ended ? count(ended, 'non si ripete più', 'non si ripetono più') : ''].filter(Boolean);
    }
    if (step.kind === 'top') return [OR.topText(step)];
    if (step.kind === 'list') {
      const list = LS.find(lists, step.list);
      return [tasks + (list ? ' in «' + list.name + '»' : ' senza lista')];
    }
    const timeless = step.date === null ? 0 : step.changes.filter(({ before, after }) => before.time && !after.time).length;
    return [tasks + (step.date === null ? ' senza data' : ' a ' + A.dayShort(step.date, today)),
      timeless ? count(timeless, 'senza l\'ora, già passata', 'senza l\'ora, già passata') : '',
      DL.manyNote(step.changes.map(change => change.before), step.date, today)].filter(Boolean);
  }

  Aura.pick = {
    TEXTS, toggle, toggleAll, range, keep, complete, move, setList, remove, revert, barText, cardLabel, weekLabel, allText, sheetTitle, noDay, doneText
  };
})(window.Aura = window.Aura || {});
