/*
 * Aura Tasks — «Le tue abitudini» (P-011, passo 11.5; vedi docs/abitudini.md): come va ogni attività che si ripete.
 * Solo funzioni pure: le volte fatte, mancate e da fare di una serie, quante di fila, e i testi. Niente DOM, niente
 * localStorage, e nessun numero tenuto a mano: tutto si ricava ogni volta da quello che c'è già.
 *
 * Da dove viene la storia: ogni volta completata è un evento in stats.done sotto il suo id, e l'id dice di che serie è
 * (Aura.tasks.nextId), quindi la storia resta anche dopo «Svuota». Il giorno per cui era una volta è, nell'ordine: `due`
 * nell'evento (Aura.points, eventOf), quello dell'attività se è ancora tra le completate, quello scritto nell'id, il
 * giorno in cui è stata fatta.
 */
(function (Aura) {
  'use strict';

  const { utils, repeat: RP, tasks: T, points: P } = Aura;

  const HABITS = {
    dots: 14,  // le ultime volte che si vedono, un pallino l'una
    shown: 4,  // le abitudini che si vedono prima di «Mostra tutte»
    streak: 2  // «N di fila» si scrive da qui in su
  };
  /** Quanti giorni indietro si contano le volte mancate: anche con «ogni mese» ce ne stanno più di HABITS.dots. */
  const REACH = 480;

  /** Ogni quanti giorni torna una regola, in media. */
  function paceOf(rule) {
    const step = rule.step || 1;
    if (rule.every === 'day') return step;
    return rule.every === 'week' ? 7 * step / rule.days.length : 365 / 12 * step;
  }

  /**
   * È un'abitudine? Una ripetizione da fare che torna almeno una volta al mese. «Ogni anno» o «ogni tre mesi» sono
   * scadenze: stanno in Agenda, e quattordici pallini racconterebbero anni.
   */
  function isHabit(task) {
    return Boolean(task && !task.done && task.repeat && task.date) && paceOf(task.repeat) <= 31;
  }

  /* ---------- Le volte completate ---------- */

  const own = (map, key) => (Object.prototype.hasOwnProperty.call(map, key) ? map[key] : undefined);
  const seriesOf = task => task.seriesId || task.id;

  /**
   * Le volte completate delle abitudini `habits` (le volte da fare, una per serie): Map serie → [{ id, planned, due, day,
   * at }], nell'ordine in cui sono state fatte. `planned` è il giorno con cui è nata (null se non si sa), `due` quello per
   * cui era, `day` quello in cui è stata fatta.
   */
  function timesOf(habits, tasks, stats) {
    const events = P.doneOf(stats);
    const found = new Map(habits.map(habit => [seriesOf(habit), new Map()]));
    const add = (seriesId, id, planned, date) => {
      const event = own(events, id);
      const times = found.get(seriesId);
      if (!event || !times) return;
      const known = times.get(id);
      if (known) known.planned = known.planned || planned;
      else {
        const due = utils.isISODate(event.due) ? event.due : date || event.day;
        times.set(id, { id, planned, due, day: event.day, at: event.at || 0 });
      }
    };

    // Le completate ancora in elenco sanno la loro serie e il loro giorno, anche quando l'id non li dice
    tasks.forEach(task => {
      if (task.done && task.seriesId) add(task.seriesId, task.id, null, task.date);
    });
    let hashed = false;
    Object.keys(events).forEach(id => {
      const parts = T.partsOfId(id);
      if (found.has(id)) add(id, id, null, null); // la prima volta di una serie ne ha l'id
      else if (parts) add(parts.seriesId, id, parts.date, parts.date);
      else if (id.startsWith('r-')) hashed = true;
    });
    // Una volta fatta prima, spostandola a mano, lascia il suo giorno a quella dopo, che ha un id ricavato da lei
    // (Aura.tasks.secondId): si trova partendo da ogni volta. forEach passa anche da quelle aggiunte strada facendo.
    if (hashed) {
      habits.forEach(habit => {
        const seriesId = seriesOf(habit);
        found.get(seriesId).forEach(({ id, due, day }) => {
          const date = RP.afterDone(ruleOf(habit), due, day);
          if (date) add(seriesId, T.secondId(seriesId, date, id), date, null);
        });
      });
    }
    const inOrder = (a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : a.at - b.at);
    return new Map(Array.from(found, ([seriesId, times]) => [seriesId, Array.from(times.values()).sort(inOrder)]));
  }

  /* ---------- La storia ---------- */

  /**
   * La regola che serve alla storia: senza «Dopo 10 volte», che conta quelle fatte e non i giorni passati (P-021, passo 21.2). La
   * data in cui finisce invece resta: dopo quella nessuna volta è mancata.
   */
  const ruleOf = habit => (habit.repeat.times ? RP.withEnd(habit.repeat) : habit.repeat);

  /**
   * I giorni della regola da `from` a `until` compresi, per una volta da fare il giorno `from`: vale l'ultimo, quelli prima
   * sono passati senza che fosse fatta. Si parte al più da REACH giorni prima di `until`. Chi conta da quando la fa ne ha uno
   * solo: finché non è fatta, la volta dopo non comincia.
   */
  function turnsBetween(rule, from, until) {
    if (rule.from) return from <= until ? [from] : [];
    const near = utils.addDays(until, -REACH);
    const turns = [];
    let day = (from < near && RP.afterDone(rule, from, near)) || from;
    while (day && day <= until) {
      turns.push(day);
      day = RP.nextAfter(rule, day);
    }
    return turns;
  }

  /**
   * La storia di un'abitudine: [{ day, state }] dalla volta più vecchia, con `state` 'done', 'missed' oppure 'open' (al più
   * una, l'ultima: da fare, oggi o da prima). `habit` è la volta da fare, `times` quelle completate (timesOf).
   * - Una volta fatta in ritardo vale, finché non arriva quella dopo: da lì è mancata, e vale quella nuova. È la regola con
   *   cui nasce la volta dopo (Aura.repeat.afterDone). Fatta in anticipo vale per il suo giorno.
   * - Una volta saltata o spostata a mano non lascia traccia: lo ha deciso chi la usa.
   * - Le volte mancate si ricavano dalla regola di adesso. Se con questa la volta dopo sarebbe caduta in un altro giorno, la
   *   regola di allora era un'altra: non si inventa niente, e la volta fatta resta un pallino solo.
   * Si ferma quando ci sono HABITS.dots pallini e si sa quante sono di fila; con `whole` la legge tutta («Le tue settimane»).
   */
  function historyOf(habit, times, today, whole = false) {
    const rule = ruleOf(habit);
    const history = []; // dall'ultima alla prima
    let broken = false; // trovata una volta mancata: quelle di prima non sono più di fila
    const missed = (turns, after) => turns.reverse().forEach(day => {
      if (day <= after) return;
      history.push({ day, state: 'missed' });
      broken = true;
    });
    // I giorni di una volta: i mancati e, in fondo, quello per cui vale
    const turnsOf = time => (time.day > time.due ? turnsBetween(rule, time.due, time.day) : [time.due]);
    const ownDay = time => (time ? turnsOf(time).pop() : '');

    if (habit.date <= today) {
      const turns = turnsBetween(rule, habit.date, today);
      history.push({ day: turns.pop(), state: 'open' });
      missed(turns, ownDay(times[times.length - 1]));
    }
    const parts = T.partsOfId(habit.id);
    let next = parts ? parts.date : habit.date; // il giorno con cui è nata la volta dopo di quella che si guarda
    for (let i = times.length - 1; i >= 0 && (whole || !(broken && history.length > HABITS.dots)); i--) {
      const time = times[i];
      const turns = turnsOf(time);
      history.push({ day: turns.pop(), state: 'done' });
      if (turns.length && RP.afterDone(rule, time.due, time.day) === next) missed(turns, ownDay(times[i - 1]));
      next = time.planned;
    }
    return history.reverse();
  }

  /** Quante volte di fila, contando all'indietro dall'ultima: quella ancora da fare non interrompe. */
  function streakOf(history) {
    const past = history.filter(turn => turn.state !== 'open').reverse();
    const missed = past.findIndex(turn => turn.state === 'missed');
    return missed === -1 ? past.length : missed;
  }

  /* ---------- Testi ed elenco ---------- */

  /** "5 di fila", oppure "" finché sono poche. */
  function streakText(streak) {
    return streak >= HABITS.streak ? utils.formatNumber(streak) + ' di fila' : '';
  }

  /** Quello che dicono i pallini, per il lettore di schermo: "Fatta 9 volte su 14. Da fare oggi." */
  function dotsText(dots, today) {
    const past = dots.filter(dot => dot.state !== 'open');
    const done = past.filter(dot => dot.state === 'done').length;
    const open = dots.find(dot => dot.state === 'open');
    const parts = [];
    if (past.length) parts.push('Fatta ' + done + (done === 1 ? ' volta' : ' volte') + ' su ' + past.length + '.');
    if (open) parts.push(open.day === today ? 'Da fare oggi.' : 'Ancora da fare.');
    return parts.join(' ');
  }

  /**
   * Le abitudini con la loro storia, dalla più frequente; a pari ritmo per ora e per titolo, così completarne una non le
   * sposta: [{ habit, series, history }]. `habit` è la volta da fare (cambia a ogni completamento, la serie no). Con
   * `whole` tutta la storia, altrimenti quella che serve ai pallini (historyOf).
   */
  function histories(tasks, stats, today, whole = false) {
    const habits = tasks.filter(isHabit);
    if (!habits.length) return [];
    const times = timesOf(habits, tasks, stats);
    const hour = task => task.time || '99:99'; // senza ora dopo quelle con l'ora
    habits.sort((a, b) => paceOf(a.repeat) - paceOf(b.repeat)
      || (hour(a) < hour(b) ? -1 : hour(a) > hour(b) ? 1 : 0)
      || a.title.localeCompare(b.title, 'it')
      || T.compareByCreation(a, b));
    return habits.map(habit => {
      const series = seriesOf(habit);
      return { habit, series, history: historyOf(habit, times.get(series), today, whole) };
    });
  }

  /**
   * Le abitudini per la card, nell'ordine di histories(): [{ id, series, title, rule, streak, streakText, dots, text }].
   * `id` è la volta da fare, `rule` ogni quanto, a che ora e a che punto è («Ogni lunedì · 18:00 · 3ª di 10»), `dots` le ultime
   * HABITS.dots volte [{ day, state }], `text` quello che dicono; senza ancora niente da mostrare, quando si comincia.
   */
  function list(tasks, stats, today) {
    return histories(tasks, stats, today).map(({ habit, series, history }) => {
      const dots = history.slice(-HABITS.dots);
      const streak = streakOf(history);
      return {
        id: habit.id,
        series,
        title: habit.title,
        rule: [RP.label(ruleOf(habit), today), habit.time, RP.turnText(habit.repeat)].filter(Boolean).join('\u00a0· '), // il puntino non comincia mai una riga
        streak,
        streakText: streakText(streak),
        dots,
        text: dots.length ? dotsText(dots, today) : 'Si comincia ' + RP.returnLabel(habit.date, today) + '.'
      };
    });
  }

  Aura.habits = { HABITS, paceOf, isHabit, timesOf, historyOf, streakOf, streakText, dotsText, histories, list };
})(window.Aura = window.Aura || {});
