/*
 * Aura Tasks — l'ordine che si vuole (P-020, passo 20.3; specifica in docs/ordine.md). Le attività senza ora dello stesso giorno, e
 * quelle senza data, stanno nell'ordine scelto trascinandole, con la tastiera o con «In cima». Qui: che posto prende una card
 * lasciata tra altre due, dove può stare, come si torna indietro, e le frasi. Il gesto sta in js/ui-drag.js.
 * Il posto è un numero, `order`, della stessa specie di `createdAt` (ms): chi non ce l'ha sta dov'è nata (Aura.tasks.placeOf), e una
 * attività nuova va in fondo. Di solito cambia solo quella spostata, così due dispositivi che ne spostano due diverse vanno d'accordo.
 * In fondo, i conti di js/ui-order.js: tra quali card può andare, e di quanto si spostano le altre per farle posto.
 * Solo funzioni pure: `now` (ms) è sempre un parametro. Niente DOM.
 */
(function (Aura) {
  'use strict';

  const { utils, deadline: DL, tasks: T, agenda: A, catchUp: CU } = Aura;

  const STEP = 1000; // tra una e l'altra, quando i numeri si danno da capo

  const find = (tasks, id) => tasks.find(task => task.id === id) || null;
  const dayOf = task => task.date || null;
  const isLoose = task => Boolean(task) && !task.done && !task.time;
  /** Il suo posto lo dà la scadenza: è senza data, e in Focus sta sotto «In scadenza», dalla più vicina (P-021, passo 21.1). */
  const byDeadline = (task, today) => dayOf(task) === null && DL.isNear(task, today);
  /** Può andare in cima: né un'ora né una scadenza vicina le danno già un posto. */
  const canTop = (task, today) => isLoose(task) && !byDeadline(task, today);

  /** L'attività con quel posto; `order` undefined la rimette dov'è nata, senza il campo. */
  function withOrder(task, order) {
    const { order: old, ...rest } = task;
    return order === undefined ? rest : { ...rest, order };
  }

  /** Quelle senza ora dello stesso giorno (o senza data, con null), nell'ordine in cui si vedono. */
  const groupOf = (tasks, date) => tasks.filter(task => isLoose(task) && dayOf(task) === date).sort(T.compareByPlace);

  /** Che cosa è cambiato da `tasks` a `next`, che hanno le stesse attività allo stesso indice: i `changes` di uno `step`. */
  const changesOf = (tasks, next) => tasks
    .map((before, i) => ({ id: before.id, before, after: next[i] }))
    .filter(({ before, after }) => before !== after);

  /** I posti di `orders` (Map id → numero), scritti nelle loro attività. */
  const write = (tasks, orders) => tasks.map(task => (orders.has(task.id) && orders.get(task.id) !== task.order ? withOrder(task, orders.get(task.id)) : task));

  /**
   * `id` tra `after` e `before`, le vicine che si vedono (null: nessuna da quel lato): subito dopo la prima o, in cima, subito prima
   * della seconda; quelle che la lista scelta nasconde restano dove sono. Prende la metà tra i due posti; se in mezzo non c'è più
   * niente, i posti del giorno si danno da capo, nello stesso ordine. Se sta già lì, `tasks` è lo stesso elenco.
   */
  function put(tasks, id, { after = null, before = null }, now) {
    const task = find(tasks, id);
    if (!isLoose(task)) return tasks;
    const group = groupOf(tasks, dayOf(task)).filter(other => other !== task);
    const [first, second] = [after, before].map(other => group.findIndex(item => item.id === other)); // -1: non c'è
    if (first < 0 && second < 0) return tasks;
    const between = (place, low, high) => (!low || T.placeOf(low) < place) && (!high || place < T.placeOf(high));
    if (between(T.placeOf(task), group[first], group[second])) return tasks;
    const at = first < 0 ? second : first + 1;
    const [low, high] = [group[at - 1], group[at]];
    const place = !low ? T.placeOf(high) - STEP : !high ? T.placeOf(low) + 1 : (T.placeOf(low) + T.placeOf(high)) / 2;
    if (between(place, low, high)) return write(tasks, new Map([[id, place]]));
    group.splice(at, 0, task);
    const start = Math.min(T.placeOf(group[0]), now - group.length * STEP); // tutti nel passato: una nuova va ancora in fondo
    return write(tasks, new Map(group.map((other, i) => [other.id, start + i * STEP])));
  }

  /**
   * Una card lasciata nel giorno `date` (null: senza data) tra due vicine: cambia il giorno, se è un altro (con le regole di «Sposta»,
   * js/catchup.js), e il posto, se non ha un'ora. Restituisce { tasks, step }: `step` è null se non cambia niente, e altrimenti serve a
   * revert(); `step.moved` dice se ha cambiato giorno, `step.timeless` se spostandola a oggi ha perso un'ora già passata.
   */
  function drop(tasks, id, { date, after = null, before = null }, now) {
    const task = find(tasks, id);
    if (!task || task.done) return { tasks, step: null };
    const moved = dayOf(task) !== date;
    const there = moved ? CU.move(tasks, id, date, now) : { tasks, step: null };
    if (moved && !there.step) return { tasks, step: null };
    const next = put(there.tasks, id, { after, before }, now);
    const changes = changesOf(tasks, next);
    return changes.length ? { tasks: next, step: { kind: 'order', date, moved, timeless: Boolean(there.step && there.step.timeless), changes } } : { tasks, step: null };
  }

  /** Quelle di `tasks` che «In cima» lascia dove sono: { left: quante, timed: true se è per la loro ora }. */
  function stillOf(tasks, today) {
    const still = tasks.filter(task => !canTop(task, today));
    return { left: still.length, timed: still.every(task => Boolean(task) && Boolean(task.time)) };
  }

  /**
   * «In cima»: ognuna diventa la prima del suo giorno; più d'una, nell'ordine di `ids`, quello in cui sono state scelte. Quelle con
   * un'ora e quelle in scadenza restano dove sono (`step.left`: quante; `step.timed`: hanno tutte un'ora).
   */
  function top(tasks, ids, now) {
    const today = utils.todayISO(now);
    const all = ids.map(id => find(tasks, id));
    const chosen = all.filter(task => canTop(task, today));
    const days = Array.from(new Set(chosen.map(dayOf)));
    const next = days.reduce((list, date) => {
      const mine = chosen.filter(task => dayOf(task) === date);
      const group = groupOf(tasks, date);
      if (mine.every((task, i) => task === group[i])) return list; // sono già lì, in quest'ordine
      const others = group.filter(task => !mine.includes(task));
      const end = others.length ? T.placeOf(others[0]) : now;
      return write(list, new Map(mine.map((task, i) => [task.id, end - (mine.length - i) * STEP])));
    }, tasks);
    const changes = changesOf(tasks, next);
    return { tasks: next, step: changes.length ? { kind: 'top', changes, total: chosen.length, ...stillOf(all, today) } : null };
  }

  /** «Annulla»: ogni attività torna com'era; se intanto è cambiata, solo il giorno e il posto, e solo se sono ancora quelli dati qui. */
  function revert(tasks, step) {
    const given = new Map(step.changes.map(change => [change.id, change]));
    return CU.revert(tasks, step).tasks.map(task => {
      const change = given.get(task.id);
      return change && task.order === change.after.order && task.order !== change.before.order ? withOrder(task, change.before.order) : task;
    });
  }

  /* ---------- Dove può stare una card, mentre la si trascina ---------- */

  /** L'attività come sarebbe nel giorno `date`; null se lì non ci può stare (una che si ripete ha sempre un giorno; mai nel passato). */
  function landing(tasks, id, date, now) {
    const task = find(tasks, id);
    if (!task || task.done) return null;
    if (dayOf(task) === date) return task;
    if (date !== null && date < utils.todayISO(now)) return null;
    const { tasks: next, step } = CU.move(tasks, id, date, now);
    return step ? find(next, id) : null;
  }

  /**
   * Tra quali posti si può scegliere: `rest` sono le altre card del gruppo, nell'ordine in cui si vedono, e il posto è quante ne ha
   * prima. Una senza ora sta dove si vuole, dopo quelle con un'ora (o dal suo giorno in poi, in «In ritardo»); una con un'ora ha un
   * posto solo, il suo. { from, to }.
   */
  function slots(task, rest) {
    const compare = T.compareByDate;
    if (task.time) {
      const at = rest.filter(other => compare(other, task) <= 0).length;
      return { from: at, to: at };
    }
    const same = other => dayOf(other) === dayOf(task) && !other.time;
    const from = rest.filter(other => !same(other) && (dayOf(other) || '') <= (dayOf(task) || '')).length;
    return { from, to: from + rest.filter(same).length };
  }

  /** Le vicine del posto `at` tra le card `rest`: { after, before }, per drop(). Contano solo quelle senza ora dello stesso giorno. */
  function neighbours(task, rest, at) {
    const id = other => (other && !other.time && dayOf(other) === dayOf(task) ? other.id : null);
    return { after: id(rest[at - 1]), before: id(rest[at]) };
  }

  /* ---------- Il posto che si apre, mentre la si trascina (js/ui-order.js) ---------- */

  // Vicino ai bordi la pagina scorre: da quanti px, a quanti px al secondo, e quanto il dito si deve muovere prima (chi prende una
  // card già in fondo allo schermo non la vede scappare)
  const EDGE = { zone: 72, speed: 900, calm: 24 };

  /** Due blocchi stanno uno sotto l'altro, e non fianco a fianco. */
  const stacked = (a, b) => a.left < b.left + b.width && b.left < a.left + a.width;

  /**
   * Di quanto si sposta ogni blocco, rispetto a quello che lo contiene, se in `parent` lo spazio cambia di `amount` px da `index` in poi:
   * quelli dopo, e quelli sotto i contenitori più grandi. `blocks`: i blocchi della scheda nell'ordine della pagina, ognuno dopo quello
   * che lo contiene: { top, left, width, height, parent } (`parent` è un indice, o -1).
   */
  function push(blocks, parent, index, amount) {
    const moves = blocks.map(() => 0);
    let [inside, from, box] = [parent, index, null];
    for (;;) {
      blocks.forEach((block, i) => {
        if (i >= from && block.parent === inside && (!box || stacked(block, box))) moves[i] = amount;
      });
      if (inside < 0) return moves;
      box = blocks[inside];
      from = inside + 1;
      inside = box.parent;
    }
  }

  /** Lo spazio che lascia la card (`card`: { index, height, gap }; index -1: in questa scheda non c'è), blocco per blocco. */
  const lifted = (blocks, { index, height, gap }) => (index < 0 ? blocks.map(() => 0) : push(blocks, blocks[index].parent, index + 1, -(height + gap)));

  // Un elenco dove la card non ha un posto: { from, to } di slots()
  const NOWHERE = { from: 0, to: -1 };

  /**
   * Gli elenchi della scheda, con i posti in cui la card può andare. `groups`: { list (l'indice dell'elenco), cards (gli indici delle
   * altre card), from, to (vedi slots(), o NOWHERE), … }; quello da cui la card viene, se non c'è, si aggiunge da sé. Restituisce per
   * ognuno { group, top, bottom, left, width, home, spots }:
   * - da `top` a `bottom` c'è il bordo alto della card, dal primo posto dell'elenco all'ultimo, anche se lì non può stare;
   * - `home` è dov'è adesso, se viene da lì (altrimenti null): non è tra gli `spots`, ci torna e basta;
   * - `spots`: { group, at, index (il primo blocco che le fa posto), top, left, width }.
   */
  function zones(blocks, card, groups) {
    const up = lifted(blocks, card);
    const total = [];
    blocks.forEach((block, i) => { total[i] = up[i] + (block.parent < 0 ? 0 : total[block.parent]); });
    const topOf = i => blocks[i].top + total[i];
    const from = card.index < 0 ? null : blocks[card.index];
    const known = !from || groups.some(group => group.list === from.parent);
    const siblings = known ? [] : blocks.map((block, i) => i).filter(i => i !== card.index && blocks[i].parent === from.parent);
    return (known ? groups : groups.concat({ list: from.parent, cards: siblings, ...NOWHERE })).map(group => {
      const { cards, list } = group;
      const mine = Boolean(from) && from.parent === list;
      const last = cards[cards.length - 1];
      if (last === undefined && !mine) return null; // un elenco vuoto non ha misure: vale la parte intera (js/ui-agenda.js)
      const tops = cards.map(topOf).concat(last === undefined ? from.top : topOf(last) + blocks[last].height + card.gap);
      const home = mine ? cards.filter(i => i < card.index).length : -1;
      const { left, width } = last === undefined ? from : blocks[last];
      const spots = tops.map((top, at) => ({ group, at, index: at < cards.length ? cards[at] : last + 1, top, left, width }))
        .filter(({ at }) => at >= group.from && at <= group.to && at !== home);
      return { group, top: tops[0], bottom: tops[cards.length], left, width, home: mine ? from.top : null, spots };
    }).filter(Boolean);
  }

  /** Di quanto si sposta ogni blocco, rispetto a quello che lo contiene, con la card in `spot`. */
  function shifts(blocks, card, spot) {
    const down = push(blocks, spot.group.list, spot.index, card.height + card.gap);
    return lifted(blocks, card).map((up, i) => up + down[i]);
  }

  /**
   * Il posto più vicino con il centro della card a `y`: prima l'elenco (quello dove la card è già, o il più vicino, fino a `reach` px),
   * poi il posto in quell'elenco. Null se lì non ne ha, o se è più vicino quello da cui viene. Con `x`, solo tra gli elenchi sopra e
   * sotto il puntatore.
   */
  function nearest(all, { height, y, x = null, reach = Infinity }) {
    const top = y - height / 2;
    let near = null;
    let far = reach;
    all.forEach(zone => {
      const away = Math.max(zone.top - top, top - zone.bottom, 0);
      if ((near ? away >= far : away > far) || (x !== null && (x < zone.left || x > zone.left + zone.width))) return;
      near = zone;
      far = away;
    });
    if (!near) return null;
    const off = spot => Math.abs(spot.top - top);
    const stay = near.home === null ? Infinity : Math.abs(near.home - top);
    return near.spots.reduce((best, spot) => (off(spot) < (best ? off(best) : stay) ? spot : best), null);
  }

  /** A quanti px al secondo scorre la pagina con il dito (o il mouse) a `y`, partito da `start`, tra i bordi `top` e `bottom`; su, negativo. */
  function pull(y, start, top, bottom, zone = EDGE.zone) {
    const up = Math.min(top + zone, start - EDGE.calm);
    const down = Math.max(bottom - zone, start + EDGE.calm);
    if (y < up) return -EDGE.speed * Math.min(1, (up - y) / zone);
    if (y > down) return EDGE.speed * Math.min(1, (y - down) / zone);
    return 0;
  }

  /* ---------- Le frasi ---------- */

  const TEXTS = {
    ends: { up: 'È già la prima', down: 'È già l\'ultima' },
    belowTimed: 'Sopra ci sono quelle con un\'ora',
    byDay: 'Qui l\'ordine lo dà il giorno'
  };

  /** Per il lettore di schermo, dopo Alt e una freccia: "2ª di 5". */
  const placeText = (at, total) => at + 'ª di ' + total;

  /**
   * L'avviso di una lasciata in un altro giorno: `before` è com'era. Portata a oggi con un'ora già passata non ce l'ha più, e lo dice;
   * e così se il giorno nuovo viene dopo la scadenza (Aura.deadline.moveNote).
   */
  const movedText = (step, before, today) =>
    A.moveText(before.date, step.date, today, before.repeat) + (step.timeless ? ', senza ora' : '') + DL.moveNote(before, step.date, today);

  /** Una card con un'ora lasciata nel suo giorno: perché torna dov'era. */
  const timedText = task => 'Ha un\'ora: resta alle ' + task.time;

  /** Una sotto «In scadenza» lasciata tra quelle senza data: perché torna dov'era. */
  const dueText = (task, today) => DL.aloneText(task, today) + ': resta sotto «In scadenza»';

  /**
   * Sotto «In cima», nel foglio delle attività scelte: prima di quali andrebbero, e quante restano dove sono perché hanno un'ora, o una
   * scadenza vicina. Vuoto se restano tutte.
   */
  function topNote(tasks, today) {
    const chosen = tasks.filter(task => canTop(task, today));
    if (!chosen.length) return '';
    const days = new Set(chosen.map(dayOf));
    const [day] = days;
    const where = days.size > 1 || (day !== null && day !== today) ? (chosen.length === 1 ? 'del suo giorno' : 'del loro giorno') : day === null ? 'senza data' : 'di oggi';
    const { left, timed } = stillOf(tasks, today);
    const still = timed ? (left === 1 ? '1 ha un\'ora e resta' : left + ' hanno un\'ora e restano') : left === 1 ? '1 resta dov\'è' : left + ' restano dove sono';
    return 'prima delle altre ' + where + (left ? '\u00a0· ' + still : '');
  }

  /** L'avviso di «In cima»: "3 attività in cima", e quelle rimaste dov'erano. */
  function topText({ total, left, timed }) {
    const moved = total === 1 ? 'In cima' : total + ' attività in cima';
    const still = left === 1 ? '1 resta ' + (timed ? 'alla sua ora' : 'dov\'è') : left + ' restano ' + (timed ? 'alla loro ora' : 'dove sono');
    return left ? A.joinTight([moved, still]) : moved;
  }

  Aura.order = { STEP, TEXTS, put, drop, top, revert, landing, slots, neighbours, NOWHERE, zones, shifts, nearest, pull, placeText, movedText, timedText, dueText, topNote, topText };
})(window.Aura = window.Aura || {});
