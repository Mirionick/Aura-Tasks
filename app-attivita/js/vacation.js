/*
 * Aura Tasks — «In vacanza» (P-018, passo 18.3; specifica in docs/vacanza.md): da un giorno a un giorno la serie aspetta, e le
 * attività che si ripetono si fermano, quelle che si scelgono. Solo funzioni pure: `today` è sempre un parametro. Niente DOM,
 * niente localStorage.
 *
 * Una vacanza è { id, from, to, stop, createdAt }: `to` è l'ultimo giorno, `stop` sono le serie che si fermano. Stanno nel
 * registro (stats.vacations), anche quelle passate: senza di loro la serie dei giorni si romperebbe più tardi.
 * Un'attività che si ferma lo sa da sé, nel campo `pause`: { id, from, to, now, was?, free? }.
 * - `from` e `to`: i giorni in cui la sua serie riposa, della vacanza `id`. L'Agenda non ci mette le volte dopo;
 * - `was`: il giorno in cui era, quando questa volta è stata portata dopo la vacanza. Se si torna prima, riparte da lì;
 * - `now`: il giorno in cui l'ha lasciata settle(). Se non è più quello, l'ha spostata chi usa Aura;
 * - `free`: messa a mano in un giorno di vacanza («la palestra la faccio lo stesso, venerdì»): questa volta resta lì.
 * Così una versione di prima dell'app vede solo un'attività rimandata a dopo il ritorno.
 */
(function (Aura) {
  'use strict';

  const { utils, repeat: RP, steps: ST } = Aura;

  const WEEK = 7; // quanto dura una vacanza, se non si dice
  const LIMITS = {
    days: 366, // quanto dura al massimo
    back: 31,  // da quanti giorni può essere già cominciata, quando la si segna
    ahead: 366, // tra quanti giorni può cominciare
    stop: 90   // quante serie si fermano: una vacanza deve stare in un record della sincronizzazione (4 KB)
  };

  const isObject = value => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
  const seriesOf = task => task.seriesId || task.id;
  const within = (day, { from, to }) => day >= from && day <= to;

  /* ---------- Le vacanze ---------- */

  /** Una vacanza letta (dall'archivio, da un backup, da un altro dispositivo), ripulita; null se non si può usare. */
  function sanitizeVacation(raw) {
    if (!isObject(raw) || typeof raw.id !== 'string' || !raw.id || !utils.isISODate(raw.from) || !utils.isISODate(raw.to)) return null;
    if (raw.to < raw.from || lengthOf(raw) > LIMITS.days) return null;
    const stop = Array.isArray(raw.stop) ? raw.stop.filter(series => typeof series === 'string' && series) : [];
    return { ...raw, stop: Array.from(new Set(stop)).slice(0, LIMITS.stop), createdAt: Number.isFinite(raw.createdAt) ? raw.createdAt : 0 };
  }

  const inOrder = (a, b) => (a.from < b.from ? -1 : a.from > b.from ? 1 : a.createdAt - b.createdAt || (a.id < b.id ? -1 : 1));

  /** L'elenco letto, ripulito e in ordine; vuoto se manca (dati di prima). */
  function sanitize(raw) {
    const seen = new Set();
    return (Array.isArray(raw) ? raw : []).map(sanitizeVacation).filter(one => one && !seen.has(one.id) && seen.add(one.id)).sort(inOrder);
  }

  /** Le vacanze del registro. */
  const listOf = stats => (stats && Array.isArray(stats.vacations) ? stats.vacations : []);

  /** Quanti giorni dura, compresi il primo e l'ultimo. */
  function lengthOf({ from, to }) {
    return utils.daysBetween(from, to) + 1;
  }

  /** Tutti i giorni di vacanza, per la serie: un Set di 'AAAA-MM-GG'. */
  function restDays(vacations) {
    const days = new Set();
    vacations.forEach(({ from, to }) => {
      for (let day = from; day <= to; day = utils.addDays(day, 1)) days.add(day);
    });
    return days;
  }

  /** Quelle non ancora finite: quella di adesso e le prossime, in ordine. */
  const openOnes = (vacations, today) => vacations.filter(({ to }) => to >= today);

  /** La vacanza di adesso o la prossima: quella che si vede. null se non ce n'è. */
  const openOne = (vacations, today) => openOnes(vacations, today)[0] || null;

  const overlap = (a, b) => a.from <= b.to && b.from <= a.to;

  /** La vacanza di oggi, o null. */
  function current(vacations, today) {
    return vacations.find(one => within(today, one)) || null;
  }

  /** Da che giorno può cominciare: da un mese fa, o da quello che ha già. */
  function firstDay(today, old = null) {
    const back = utils.addDays(today, -LIMITS.back);
    return old && old.from < back ? old.from : back;
  }

  /** Il primo giorno dopo la vacanza. */
  const returnDay = ({ to }) => utils.addDays(to, 1);

  /**
   * Che cosa non va nei giorni scelti: { from, to }, un messaggio per campo; vuoto se vanno bene. Può essere già cominciata,
   * e anche già finita: chi torna e trova la serie ferma può dirlo allora. `old` è la vacanza che si sta cambiando: il suo
   * primo giorno va bene anche se è di due mesi fa. `others` sono le altre non finite: due negli stessi giorni si confondono.
   */
  function errorsOf({ from, to }, today, old = null, others = []) {
    const errors = {};
    if (!utils.isISODate(from)) errors.from = 'Scegli il primo giorno.';
    else if (from < firstDay(today, old)) errors.from = 'Al massimo da un mese fa.';
    else if (from > utils.addDays(today, LIMITS.ahead)) errors.from = 'Al massimo tra un anno.';
    if (!utils.isISODate(to)) errors.to = 'Scegli l\'ultimo giorno.';
    else if (utils.isISODate(from) && to < from) errors.to = 'Viene prima del primo giorno.';
    else if (!errors.from && lengthOf({ from, to }) > LIMITS.days) errors.to = 'Al massimo un anno.';
    else if (!errors.from && !(old && old.from === from && old.to === to) && others.some(one => overlap(one, { from, to }))) {
      errors.to = 'In quei giorni c\'è già un\'altra vacanza.';
    }
    return errors;
  }

  /** Aggiunge una vacanza, o cambia quella con lo stesso `id`: { vacations, vacation }. `now` è l'istante (ms). */
  function save(vacations, { id = null, from, to, stop }, now) {
    const old = vacations.find(one => one.id === id);
    const vacation = sanitizeVacation({ ...(old || { id: utils.uid(), createdAt: now }), from, to, stop });
    if (!vacation) return { vacations, vacation: null };
    return { vacations: vacations.filter(one => one !== old).concat(vacation).sort(inOrder), vacation };
  }

  /** «Sono qui»: la vacanza finisce ieri; se cominciava oggi, o più avanti, non c'è stata. */
  function end(vacations, id, today) {
    const yesterday = utils.addDays(today, -1);
    return vacations.filter(one => one.id !== id || one.from <= yesterday).map(one => (one.id === id && one.to > yesterday ? { ...one, to: yesterday } : one));
  }

  /** L'elenco con la vacanza `id` com'era (`old`), o senza se non c'era: «Annulla». */
  const put = (vacations, id, old) => vacations.filter(one => one.id !== id).concat(old || []).sort(inOrder);

  /**
   * Che cosa fare di una frase della vacanza (`said`, da Aura.away.read), con quelle che ci sono già. `gap` sono i giorni vuoti
   * appena passati, { from, to } o null (Aura.points.gapOf): quelli di «sono tornato» detto da chi non l'aveva segnata.
   * - { end }: questa vacanza finisce, o si toglie se non è ancora cominciata;
   * - { old, from, to }: si apre il foglio con questi giorni; `old` è la vacanza che cambia, null se è nuova;
   * - null: la frase non trova la sua vacanza, e va dove andava prima.
   */
  function follow(vacations, { kind, from, to }, today, gap = null) {
    const open = openOnes(vacations, today);
    const now = current(vacations, today);
    const week = day => utils.addDays(day, WEEK - 1);
    if (kind === 'back') return now ? { end: now } : gap && { old: null, from: gap.from, to: gap.to };
    if (kind === 'off') {
      const said = { from: from || today, to: to || from };
      const found = said.to ? open.find(one => overlap(one, said)) : open[0];
      return found ? { end: found } : null;
    }
    if (kind === 'until') {
      if (now && to < today) return { end: now }; // «torno oggi»
      return open.length && to >= open[0].from ? { old: open[0], from: open[0].from, to } : null;
    }
    if (kind === 'been') {
      const last = to || (gap ? gap.to : utils.addDays(today, -1));
      const first = from || (gap && gap.from <= last ? gap.from : utils.addDays(last, 1 - WEEK));
      return { old: null, from: first, to: last };
    }
    if (!from && !to) return open.length ? { old: open[0], from: open[0].from, to: open[0].to } : { old: null, from: today, to: week(today) };
    const range = { from: from || (now ? now.from : today), to: to || week(from) };
    const old = open.find(one => overlap(one, range)) || null;
    if (!old) return { old, ...range };
    // È già segnata: quello che non si è detto resta com'è, e una già cominciata resta cominciata
    return {
      old,
      from: !from || old.from <= today ? (old.from < range.from ? old.from : range.from) : range.from,
      to: to || (old.to > range.to ? old.to : range.to)
    };
  }

  /* ---------- Le attività che si ripetono ---------- */

  /** Solo le attività che si ripetono si possono fermare: quelle con un giorno e basta restano, come il volo delle 9. */
  const repeats = task => !task.done && Boolean(task.repeat && task.date);

  /** Il campo `pause` letto, ripulito; undefined se non va, e allora il campo si toglie. */
  function cleanPause(raw) {
    if (!isObject(raw) || typeof raw.id !== 'string' || !raw.id || ![raw.from, raw.to, raw.now].every(utils.isISODate)) return undefined;
    const pause = { id: raw.id, from: raw.from, to: raw.to, now: raw.now };
    if (utils.isISODate(raw.was)) pause.was = raw.was;
    if (raw.free === true) pause.free = true;
    return pause;
  }

  const FIELDS = ['id', 'from', 'to', 'now', 'was', 'free'];
  const samePause = (a, b) => (!a || !b ? !a && !b : FIELDS.every(field => a[field] === b[field]));

  /** L'attività nel giorno `date` con quel `pause` (null: senza). La stessa, se non cambia niente. */
  function placed(task, date, pause) {
    if (task.date === date && samePause(task.pause, pause) && (pause || !('pause' in task))) return task;
    const next = { ...task, date };
    if (pause) next.pause = pause;
    else delete next.pause;
    return next;
  }

  /** Una volta sola, messa d'accordo con le vacanze (settle). `own` sono quelle che fermano la sua serie, in ordine. */
  function settleOne(task, own, today, fresh) {
    const old = cleanPause(task.pause) || null;
    const byHand = old !== null && (Boolean(old.free) || task.date !== old.now);
    if (byHand) {
      const chosen = own.find(({ id }) => id === old.id);
      if (chosen && within(task.date, chosen)) {
        return placed(task, task.date, { id: chosen.id, from: chosen.from, to: chosen.to, now: task.date, free: true });
      }
    }
    const held = byHand ? null : old;
    // Senza `pause` contano solo le vacanze non ancora finite, e quella appena segnata: una data nel passato può essere voluta
    const counts = ({ id, to }) => to >= today || id === fresh || held !== null;
    const origin = held && held.was ? held.was : task.date;
    let day = origin;
    let last = null;
    for (;;) {
      // Cade in vacanza, oppure era rimasta indietro quando la vacanza è cominciata
      const found = own.find(one => counts(one) && day <= one.to && (day >= one.from || one.from <= today));
      if (!found) break;
      day = RP.afterSkip(task.repeat, day, returnDay(found));
      last = found;
    }
    // La vacanza non c'è più: torna nel suo giorno, o se è passato alla prima volta da oggi in poi
    if (!last && held && held.was && day < today) day = RP.afterSkip(task.repeat, day, today);
    const holding = last !== null && last.to >= today;
    const rest = holding ? last : own.find(({ to }) => to >= today);
    const pause = rest ? { id: rest.id, from: rest.from, to: rest.to, now: day } : null;
    if (holding) pause.was = origin;
    // Al ritorno i passi ripartono da capo, come saltando una volta
    const back = held && held.was && last && !holding && Array.isArray(task.steps);
    return placed(back ? ST.withSteps(task, ST.reset(task.steps)) : task, day, pause);
  }

  /**
   * Mette d'accordo le attività che si ripetono con le vacanze, a ogni modifica, ogni giorno nuovo e dopo una
   * sincronizzazione: quelle che si fermano e cadono in vacanza, o erano rimaste indietro quando è cominciata, passano al
   * primo giorno della loro regola dopo il ritorno. Se la vacanza cambia, finisce prima o non c'è più, si riparte dal giorno in
   * cui erano. `fresh` è l'id di una vacanza segnata adesso: vale anche se è già finita.
   * Rifatto, non cambia più niente: allora restituisce lo stesso elenco.
   */
  function settle(tasks, vacations, today, fresh = null) {
    let changed = false;
    const next = tasks.map(task => {
      const own = repeats(task) ? vacations.filter(({ stop }) => stop.includes(seriesOf(task))) : [];
      if (!own.length && !('pause' in task)) return task;
      const done = repeats(task) ? settleOne(task, own, today, fresh) : task.done ? task : placed(task, task.date, null);
      if (done !== task) changed = true;
      return done;
    });
    return changed ? next : tasks;
  }

  /**
   * «Annulla»: le attività che settle() ha cambiato, da `before` a `after` (gli elenchi interi), tornano com'erano. Una toccata
   * nel frattempo resta com'è, e la rimette d'accordo settle().
   */
  function revert(tasks, before, after) {
    const old = new Map(before.map(task => [task.id, task]));
    const moved = new Map(after.filter(task => old.has(task.id) && old.get(task.id) !== task).map(task => [task.id, old.get(task.id)]));
    const made = new Map(after.map(task => [task.id, task]));
    return moved.size ? tasks.map(task => (moved.has(task.id) && made.get(task.id) === task ? moved.get(task.id) : task)) : tasks;
  }

  /**
   * «Annulla» di uno spostamento: l'attività di `previous`, di nuovo nel suo giorno, riprende anche il suo `pause`. Senza,
   * sembrerebbe messa lì a mano, e con «Sono qui» non tornerebbe al giorno di prima della vacanza.
   */
  function withPauseOf(tasks, previous) {
    return tasks.map(task => (previous.pause && task.id === previous.id && task.date === previous.date ? { ...task, pause: previous.pause } : task));
  }

  /** La serie di `task` riposa il giorno `day`? */
  const rests = (task, day) => isObject(task.pause) && within(day, task.pause);

  /** Questa volta è stata portata a dopo la vacanza, e lì sta: l'app lo dice accanto al giorno. */
  const isHeld = task => isObject(task.pause) && Boolean(task.pause.was) && task.date === task.pause.now;

  /** Il giorno `day` della sua regola oppure, se la serie quel giorno riposa, il primo dopo il ritorno. */
  function afterRest(task, day, rule = task.repeat) {
    return rests(task, day) ? RP.afterSkip(rule, day, returnDay(task.pause)) : day;
  }

  /* ---------- Il foglio ---------- */

  // Quello che di solito non va in vacanza: le medicine
  const CARE = new RegExp('(?:^|[^a-zà-ù])(?:' + [
    'pastigli', 'pillol', 'pasticc[ah]', 'medicin', 'medicazion', 'farmac', 'antibiotic', 'compress', 'terapi', 'insulin', 'gocce', 'goccia', 'vitamin',
    'integrator', 'iniezion', 'puntur', 'cerott', 'aerosol', 'inalator', 'colliri', 'pomat', 'sciropp', 'fermenti', 'glicemi', 'misura(?:re)? la pressione'
  ].join('|') + ')', 'i');

  /**
   * Di solito si ferma? Quelle di ogni giorno e di ogni settimana sì; quelle di ogni mese o di ogni anno no, perché sono quasi
   * sempre scadenze («Affitto»), e nemmeno le medicine.
   */
  const stopsByDefault = task => task.repeat.every !== 'month' && !CARE.test(task.title);

  /** Una volta di `task` cade tra `from` e `to`? Conta il giorno in cui era, se una vacanza l'ha già spostata. */
  function fallsIn(task, from, to) {
    const own = isObject(task.pause) && task.pause.was ? task.pause.was : task.date;
    return within(own, { from, to }) || (own <= to && RP.afterSkip(task.repeat, own, from) <= to);
  }

  const PACE = { day: 0, week: 1, month: 2 };

  /**
   * Le attività che si ripetono e che cadono tra `from` e `to`: [{ series, title, rule, stops }], dalla più frequente. `stops`
   * dice se si ferma: come in `vacation`, la vacanza che si sta cambiando, se ne parla; se no, come di solito.
   */
  function rowsOf(tasks, { from, to }, vacation = null) {
    const seen = new Set();
    const hour = task => task.time || '99:99'; // senza ora dopo quelle con l'ora
    return tasks
      .filter(task => repeats(task) && !seen.has(seriesOf(task)) && seen.add(seriesOf(task)) && fallsIn(task, from, to))
      .sort((a, b) => PACE[a.repeat.every] - PACE[b.repeat.every]
        || (hour(a) < hour(b) ? -1 : hour(a) > hour(b) ? 1 : 0)
        || a.title.localeCompare(b.title, 'it'))
      .map(task => {
        const known = vacation && fallsIn(task, vacation.from, vacation.to);
        return {
          series: seriesOf(task),
          title: task.title,
          rule: RP.label(task.repeat) + (task.time ? '\u00a0· ' + task.time : ''), // il puntino non comincia mai una riga
          stops: known ? vacation.stop.includes(seriesOf(task)) : stopsByDefault(task)
        };
      });
  }

  /** Quante attività con un giorno e basta cadono tra `from` e `to`: restano dove sono, e il foglio lo dice. */
  const fixedCount = (tasks, range) => tasks.filter(task => !task.done && !task.repeat && task.date && within(task.date, range)).length;

  /* ---------- Le frasi ---------- */

  const shortDay = new Intl.DateTimeFormat('it-IT', { weekday: 'short', day: 'numeric', month: 'short' });
  const longDay = new Intl.DateTimeFormat('it-IT', { weekday: 'long', day: 'numeric', month: 'long' });

  /** "oggi", "domani", "ieri", "mer 6 gen"; con `long` "mercoledì 6 gennaio". Mai l'anno: una vacanza è sempre vicina. */
  function dayName(iso, today, long = false) {
    const near = { '-1': 'ieri', 0: 'oggi', 1: 'domani' }[utils.daysBetween(today, iso)];
    return near || (long ? longDay : shortDay).format(utils.parseISODate(iso));
  }

  const daysText = count => (count === 1 ? '1 giorno' : count + ' giorni');

  /** Nel foglio, sotto i due giorni: "10 giorni. Torni giovedì 7 gennaio." `streak`: la serie che i giorni già passati riportano. */
  function rangeText(range, today, streak = 0) {
    const back = returnDay(range);
    if (range.to < today) return daysText(lengthOf(range)) + ', già passati: ' + (streak ? 'ritrovi la serie di ' + daysText(streak) + '.' : 'la serie li salta.');
    return daysText(lengthOf(range)) + '. Torni ' + dayName(back, today, true) + '.';
  }

  /** Nel foglio, sotto le attività che si ripetono: quelle con un giorno preciso. '' se non ce ne sono. */
  function fixedText(count) {
    if (!count) return '';
    return count === 1 ? 'Un\'attività ha un giorno preciso: resta dov\'è.' : count + ' attività hanno un giorno preciso: restano dove sono.';
  }

  /** La riga in cima a Focus, per tutta la vacanza. */
  const barText = ({ to }, today) => (to === today ? 'Ultimo giorno: domani si riparte' : 'Fino a ' + dayName(to, today, true));

  /** Quando: "Fino a mer 6 gen" se è già cominciata, "Da lun 10 ago a mar 24 ago", "Domani" se è un giorno solo. */
  function spanText({ from, to }, today) {
    if (from <= today && to >= today) return 'Fino a ' + dayName(to, today);
    return from === to ? utils.capitalize(dayName(from, today)) : 'Da ' + dayName(from, today) + ' a ' + dayName(to, today);
  }

  /**
   * La riga di «Impostazioni» e quella di Motivazione: { text, on }. `on` quando ce n'è una, adesso o più avanti. Con `gap`,
   * dei giorni vuoti che hanno appena fermato la serie (Aura.points.gapOf), la riga chiede se era una vacanza.
   */
  function stateOf(vacations, today, gap = null) {
    const open = openOne(vacations, today);
    if (open) return { text: spanText(open, today), on: true };
    return { text: gap ? 'Eri via? Ritrovi la serie di ' + daysText(gap.streak) : 'La serie ti aspetta e le ripetizioni si fermano', on: false };
  }

  /**
   * Aura chiede «Eri in vacanza?»: una volta sola per gli stessi giorni vuoti (`gap`), e mai durante una vacanza. `shownOn` è il
   * giorno in cui l'ha chiesto l'ultima volta (prefs.avatar.awayOn), oppure null.
   */
  const isDue = (vacations, gap, shownOn, today) => gap !== null && !current(vacations, today) && !(shownOn && shownOn > gap.to);

  /** La nota sotto la serie, in Motivazione, mentre aspetta. */
  const streakNote = ({ to }, today) => 'In pausa fino a ' + dayName(to, today);

  /** L'avviso dopo averla segnata. `streak` è la serie di adesso: con una vacanza già passata è la notizia. */
  function savedText(vacation, today, streak = 0) {
    if (vacation.to < today) return streak > 0 ? 'Fatto: la tua serie è di ' + daysText(streak) : 'Fatto: in quei giorni la serie aspetta';
    if (vacation.from <= today) return 'Buona vacanza! Torni ' + dayName(returnDay(vacation), today, true);
    return 'Segnata: in vacanza da ' + dayName(vacation.from, today, true);
  }

  Aura.vacation = {
    WEEK, LIMITS, sanitizeVacation, sanitize, listOf, lengthOf, restDays, openOnes, openOne, current, firstDay, returnDay, errorsOf, save, end, put, follow,
    repeats, cleanPause, settle, revert, withPauseOf, rests, isHeld, afterRest, stopsByDefault, fallsIn, rowsOf, fixedCount,
    dayName, daysText, spanText, rangeText, fixedText, barText, stateOf, isDue, streakNote, savedText
  };
})(window.Aura = window.Aura || {});
