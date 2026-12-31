/*
 * Aura Tasks — «Cosa faccio adesso?»: logica pura.
 * suggest() sceglie, tra le attività da fare adesso, quella che conviene col tempo e l'energia che hai,
 * e dice il perché in italiano. Guarda anche l'ora: un'attività al suo momento viene prima di tutte, e quella con un
 * orario che sta per arrivare non si scavalca. Scelte e pesi stanno in SUGGEST (vedi docs/tre-modalita.md).
 * Niente DOM, niente localStorage; il caso è un parametro (random), così i test sono ripetibili.
 */
(function (Aura) {
  'use strict';

  const { utils, lists: LS, deadline: DL, tasks: T } = Aura;

  const SUGGEST = {
    minutes: [10, 15, 30, 45, 60, 90, null], // scelte di «Quanto tempo hai?», in ordine; null = «120+», senza limite
    openEnded: 120,                          // «120+» conta come 120 minuti nello sfruttamento del tempo
    aheadMinutes: 120,                       // nel foglio, la prossima attività con un orario se comincia entro 2 ore
    defaults: { minutes: 30, energy: 'medium' },
    alternatives: 2,                         // proposte in più, sotto la migliore
    soonMinutes: 15,                         // un'attività di oggi con l'orario si propone solo da 15 minuti prima…
    runningMinutes: 120,                     // …e resta «al suo momento» finché dura, al massimo per 2 ore («Lavoro», 9-17)
    weights: {
      passed: 130,       // di oggi, con l'ora già passata: più di qualunque altra
      overdue: 50,       // in ritardo…
      overduePerDay: 5,  // …più 5 per ogni giorno di ritardo…
      overdueMax: 30,    // …fino a +30
      today: 30,
      dueToday: 45,      // oggi è l'ultimo giorno
      due: 22,           // con una scadenza vicina, diviso i giorni che mancano: domani 32, più di una di oggi; tra una settimana 13
      someday: 10,       // senza data
      timeUse: 20,       // × durata / minuti a disposizione
      energyMatch: 10,   // energia uguale a quella che hai
      ageEveryDays: 2,   // +1 ogni 2 giorni dalla creazione…
      ageMax: 10,        // …fino a +10
      random: 5          // ± un pizzico di caso, per variare
    }
  };

  const minuteOfDay = time => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));

  /** Quanti minuti mancano all'ora di un'attività di oggi: 0 se è adesso, meno di 0 se è passata; null se oggi non ha un'ora. */
  function minutesLeft(task, today, now) {
    if (task.date !== today || !task.time) return null;
    const moment = new Date(now);
    return minuteOfDay(task.time) - (moment.getHours() * 60 + moment.getMinutes());
  }

  /**
   * Da fare adesso: non completata, senza data oppure di oggi o in ritardo, o in scadenza (Aura.deadline.isNear).
   * Se è di oggi e ha l'orario, solo quando l'ora è passata o manca poco (SUGGEST.soonMinutes):
   * di mattina «Dentista» delle 16:30 non si propone. `now` è un istante in millisecondi.
   */
  function isNow(task, today, now) {
    if (task.done || (task.date && task.date > today && !DL.isNear(task, today))) return false;
    const left = minutesLeft(task, today, now);
    return left === null || left <= SUGGEST.soonMinutes;
  }

  /** È il suo momento: di oggi, con l'ora, da 15 minuti prima fino a quando finisce (o per le prime 2 ore, se è lunga). */
  function isOnTime(task, today, now) {
    const left = task.done ? null : minutesLeft(task, today, now);
    return left !== null && left <= SUGGEST.soonMinutes && left > -Math.min(task.duration, SUGGEST.runningMinutes);
  }

  /** La prossima attività di oggi con un orario, ancora da cominciare: { task, minutes }, con i minuti che mancano; null se non c'è. */
  function nextTimed(tasks, today, now) {
    return tasks.reduce((next, task) => {
      const left = task.done ? null : minutesLeft(task, today, now);
      return left > 0 && (!next || left < next.minutes) ? { task, minutes: left } : next;
    }, null);
  }

  /** «Alle 11:00 hai «Riunione con Luca»», per il foglio, se comincia entro 2 ore; altrimenti null. */
  function aheadText(tasks, today, now) {
    const next = nextTimed(tasks, today, now);
    return next && next.minutes <= SUGGEST.aheadMinutes ? 'Alle ' + next.task.time + ' hai «' + next.task.title + '»' : null;
  }

  const fitsTime = (task, minutes) => minutes === null || task.duration <= minutes;
  const fitsEnergy = (task, energy) => T.ENERGY[task.energy].order <= T.ENERGY[energy].order;
  const ageDays = (task, today) => Math.max(0, utils.daysBetween(utils.todayISO(task.createdAt), today));

  /**
   * La prossima attività con un orario (nextTimed), se comincia prima che finisca il tempo a disposizione: allora il tempo
   * vero è quello che manca. Con «120+» (null) conta sempre: anche un'attività di tre ore non deve scavalcarla.
   */
  function limitFor(tasks, { minutes, today, now }) {
    const next = nextTimed(tasks, today, now);
    return next && (minutes === null || next.minutes < minutes) ? next : null;
  }

  /**
   * Punteggio: urgenza, sfruttamento del tempo, energia, anzianità e un pizzico di caso. `limit` (limitFor) è la prossima
   * attività con un orario, se accorcia il tempo che hai.
   */
  function score(task, { minutes, energy, today, now = Date.now(), limit = null, random }) {
    const w = SUGGEST.weights;
    let urgency = w.someday;
    if (task.date && task.date < today) {
      urgency = w.overdue + Math.min(w.overdueMax, w.overduePerDay * utils.daysBetween(task.date, today));
    } else if (task.date === today) {
      urgency = T.isTimePassed(task, now) ? w.passed : w.today;
    }
    const left = DL.daysLeft(task, today);
    if (left !== null && left <= DL.DEADLINE.near) urgency = Math.max(urgency, left > 0 ? w.someday + w.due / left : w.dueToday);
    const cap = Math.min(minutes === null ? SUGGEST.openEnded : minutes, limit ? limit.minutes : Infinity);
    const timeUse = w.timeUse * Math.min(task.duration, cap) / cap;
    const energyMatch = task.energy === energy ? w.energyMatch : 0;
    const age = Math.min(w.ageMax, Math.floor(ageDays(task, today) / w.ageEveryDays));
    const chance = (random() - 0.5) * 2 * w.random;
    return urgency + timeUse + energyMatch + age + chance;
  }

  /** 1 → "1 minuto", 30 → "30 minuti", 90 → "1 h 30 min". */
  function minutesLabel(minutes) {
    if (minutes === 1) return '1 minuto';
    return minutes < 60 ? minutes + ' minuti' : utils.formatDuration(minutes);
  }

  /** Il tempo che hai, detto bene: "nei tuoi 30 minuti", "nella tua ora e mezza" (inside) oppure "i tuoi 30 minuti", "la tua ora". */
  function yourTime(minutes, inside) {
    if (minutes === 60) return inside ? 'nella tua ora' : 'la tua ora';
    if (minutes === 90) return inside ? 'nella tua ora e mezza' : 'la tua ora e mezza';
    return (inside ? 'nei tuoi ' : 'i tuoi ') + minutesLabel(minutes);
  }

  /** Quando finisce un'attività con l'ora: "12:00". */
  function endTime(task) {
    const end = utils.parseISODate(task.date);
    end.setMinutes(minuteOfDay(task.time) + task.duration);
    return utils.formatTime(end);
  }

  /**
   * Il motivo della proposta: "È in ritardo da 2 giorni e ci sta nei tuoi 30 minuti", "Era alle 08:00 e ci sta prima delle
   * 11:00" (`limit`, da limitFor: alle 11:00 comincia la prossima attività con un orario, prima che finisca il tempo scelto).
   * Con l'ora che sta per arrivare, o in corso: "Comincia tra 10 minuti e dura 1 h", "È adesso, dalle 10:00 alle 11:00".
   */
  function reasonFor(task, { minutes, today, now = Date.now(), limit = null }) {
    const left = minutesLeft(task, today, now);
    if (left !== null && left > -task.duration) {
      if (left < 0) return 'È adesso, dalle ' + task.time + ' alle ' + endTime(task);
      return (left === 0 ? 'Comincia adesso' : 'Comincia tra ' + minutesLabel(left)) + ' e dura ' + minutesLabel(task.duration);
    }
    const due = DL.of(task);
    let why;
    if (task.date && task.date < today) {
      const late = utils.daysBetween(task.date, today);
      why = due === task.date ? (late === 1 ? 'È scaduta ieri' : 'È scaduta da ' + late + ' giorni')
        : late === 1 ? 'È in ritardo da ieri' : 'È in ritardo da ' + late + ' giorni';
    } else if (task.date === today) {
      why = task.time ? 'Era alle ' + task.time : due === today ? 'Scade oggi' : 'È per oggi';
    } else if (due) {
      why = DL.aloneText(task, today);
    } else {
      const age = ageDays(task, today);
      why = age >= 7 ? 'Aspetta da ' + age + ' giorni' : 'Non ha una data';
    }
    let fit;
    if (limit && limit.minutes <= SUGGEST.aheadMinutes && task.duration <= limit.minutes) fit = 'ci sta prima delle ' + limit.task.time;
    else if (minutes === null) fit = 'dura ' + minutesLabel(task.duration);
    else if (task.duration === minutes) fit = 'occupa giusto ' + yourTime(minutes, false);
    else fit = 'ci sta ' + yourTime(minutes, true);
    return why + ' e ' + fit;
  }

  const byScore = (a, b) => b.score - a.score || T.compareByPlace(a.task, b.task) || (a.task.id < b.task.id ? -1 : a.task.id > b.task.id ? 1 : 0);

  /**
   * L'ordine delle proposte: prima quelle al loro momento, dalla più vicina alla sua ora; poi quelle che finiscono prima
   * della prossima con un orario; poi il punteggio.
   */
  function byRank(a, b) {
    if (a.away !== b.away) return a.away - b.away;
    return Number(b.inTime) - Number(a.inTime) || byScore(a, b);
  }

  const shortest = list => list.slice().sort((a, b) => a.duration - b.duration || T.compareByPlace(a, b))[0] || null;

  /** Quando non c'è niente da proporre: perché, e che cosa suggerire al posto della proposta. */
  function fallbackFor(open, fitting, energy) {
    if (fitting.length) return { kind: 'exhausted' }; // c'erano, ma sono già state proposte tutte
    const energyOk = open.filter(task => fitsEnergy(task, energy));
    if (energyOk.length) {
      const task = shortest(energyOk);
      return { kind: 'more-time', task, minutes: SUGGEST.minutes.find(choice => choice === null || choice >= task.duration) };
    }
    return { kind: 'rest', task: shortest(open) };
  }

  /**
   * Tutte le candidate, senza caso: da fare adesso, che stanno nel tempo e nell'energia (stesse regole di suggest()).
   * Un'attività al suo momento c'è anche se dura di più o chiede più energia: un appuntamento non aspetta. Con `strict`,
   * quando tempo ed energia sono stati appena scelti, valgono anche per lei.
   * Serve anche a controllare una proposta dell'IA: va accettata solo se è qui dentro, qualunque sia il suo punteggio.
   * `minutes` può essere anche un numero detto dall'utente (40) e non solo una delle scelte; null = senza limite.
   * Con una lista scelta (`list`; P-013, passo 13.2) solo le sue, vedi inList.
   */
  function candidates(tasks, { minutes = SUGGEST.defaults.minutes, energy = SUGGEST.defaults.energy, today, now = Date.now(), strict = false, list = null }) {
    return tasks.filter(task => isNow(task, today, now) && inList(task, list, today, now) &&
      ((fitsTime(task, minutes) && fitsEnergy(task, energy)) || (!strict && isOnTime(task, today, now))));
  }

  /** Con una lista scelta, un'attività sua; ma una al suo momento vale sempre: un impegno non aspetta, di qualunque lista sia. */
  function inList(task, list, today, now) {
    return LS.isShown(task, list) || isOnTime(task, today, now);
  }

  /**
   * L'attività di una proposta fatta prima (quella dell'IA nella striscia può essere di tre ore fa), se vale ancora: è tra
   * le candidate (con una lista scelta, le sue), e intanto non è arrivato il momento di un'altra con l'ora. Altrimenti
   * null: vale la proposta delle regole.
   */
  function stillGood(tasks, id, { minutes, energy, today, now = Date.now(), list = null }) {
    const fitting = candidates(tasks, { minutes, energy, today, now, list });
    const task = fitting.find(item => item.id === id) || null;
    if (!task || isOnTime(task, today, now)) return task;
    return fitting.some(item => isOnTime(item, today, now)) ? null : task;
  }

  /**
   * La proposta per adesso. Opzioni:
   * - minutes: una delle scelte di SUGGEST.minutes (null = «120+»), oppure i minuti detti all'assistente;
   * - energy: 'low' | 'medium' | 'high';
   * - today: 'YYYY-MM-DD';
   * - now: l'istante attuale in millisecondi (per gli orari di oggi; di solito Date.now());
   * - strict: tempo ed energia valgono anche per un'attività al suo momento (vedi candidates);
   * - exclude: id già proposti in questa sessione;
   * - first: id di un'attività da proporre per prima (quella già scritta nella striscia, o un'alternativa toccata),
   *   se è tra le candidate e non è esclusa; le alternative sono le migliori delle altre;
   * - list: la lista scelta (P-013, passo 13.2): si propongono le sue attività, e quelle al loro momento di qualunque lista.
   *   La prossima con un orario, che accorcia il tempo, è di tutte;
   * - random: funzione come Math.random (nei test, () => 0.5 toglie il caso).
   * Restituisce { best, alternatives, fallback }: best e alternatives sono { task, score, reason }.
   * Se non c'è niente da proporre, best è null e fallback è uno di questi:
   * - { kind: 'exhausted' }: le adatte sono già state proposte tutte;
   * - { kind: 'more-time', task, minutes }: con più tempo ci sarebbe `task`; `minutes` è la scelta che basta;
   * - { kind: 'rest', task }: con questa energia non c'è niente; `task` è la più breve da fare adesso, oppure null.
   */
  function suggest(tasks, { minutes = SUGGEST.defaults.minutes, energy = SUGGEST.defaults.energy, today, now = Date.now(), strict = false, exclude = [], first = null, list = null, random = Math.random }) {
    const limit = limitFor(tasks, { minutes, today, now });
    const options = { minutes, energy, today, now, limit, random };
    const excluded = new Set(exclude);
    const open = tasks.filter(task => isNow(task, today, now) && inList(task, list, today, now));
    const fitting = candidates(tasks, { minutes, energy, today, now, strict, list });
    let ranked = fitting
      .filter(task => !excluded.has(task.id))
      .map(task => ({
        task,
        score: score(task, options),
        away: isOnTime(task, today, now) ? Math.abs(minutesLeft(task, today, now)) : Infinity,
        inTime: !limit || task.duration <= limit.minutes
      }))
      .sort(byRank);
    const fixed = first ? ranked.find(item => item.task.id === first) : null;
    if (fixed) ranked = [fixed].concat(ranked.filter(item => item !== fixed));
    ranked = ranked.map(item => ({ task: item.task, score: item.score, reason: reasonFor(item.task, options) }));
    if (ranked.length) return { best: ranked[0], alternatives: ranked.slice(1, 1 + SUGGEST.alternatives), fallback: null };
    return { best: null, alternatives: [], fallback: fallbackFor(open, fitting, energy) };
  }

  /** Quante attività si possono fare adesso (per mostrare o nascondere il pulsante). */
  function countNow(tasks, today, now = Date.now()) {
    return tasks.filter(task => isNow(task, today, now)).length;
  }

  /** C'è un'attività al suo momento adesso? Allora la striscia dice quella, e non altro. */
  function hasOnTime(tasks, today, now) {
    return tasks.some(task => isOnTime(task, today, now));
  }

  Aura.suggest = { SUGGEST, suggest, candidates, inList, hasOnTime, stillGood, score, limitFor, reasonFor, aheadText, minutesLabel, countNow };
})(window.Aura = window.Aura || {});
