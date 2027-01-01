/*
 * Aura Tasks — attività che si ripetono (P-005, passo 5.1).
 * Solo funzioni pure: le regole, il giorno della prossima volta, i testi della regola e la pulizia dei dati letti.
 * Le regole lavorano su date 'AAAA-MM-GG', non su ore: il cambio dell'ora non sposta niente.
 * Una regola è { every: 'day' }, { every: 'week', days: [1, 4] } (1 = lunedì … 7 = domenica, in ordine e senza doppi)
 * oppure { every: 'month', day: 31 } (nei mesi più corti vale l'ultimo giorno). Dal passo 11.2 di P-011 può avere `step`:
 * ogni quanti giorni, settimane o mesi (da 2 a STEP_MAX; senza, ogni uno). «Ogni anno il 12 marzo» è
 * { every: 'month', day: 12, step: 12, month: 3 }: una versione dell'app di prima, che non conosce `step` e `month`, la
 * tiene (un `every` sconosciuto invece lo toglierebbe).
 * Dal passo 21.2 di P-021 può anche finire, o contare da quando la si fa, con altri campi che le versioni di prima tengono e
 * ignorano: `until`, l'ultimo giorno buono ('AAAA-MM-GG'); oppure `times`, quante volte in tutto, con `nth`, che numero ha
 * questa (senza, è la prima); e `from: 'done'`, la prossima si conta dal giorno in cui la si completa. Niente DOM, niente
 * localStorage.
 */
(function (Aura) {
  'use strict';

  const { utils } = Aura;

  const KINDS = ['day', 'week', 'month'];
  /** I giorni della settimana, dal lunedì (1) alla domenica (7): l'indice è il giorno meno uno. */
  const DAY_NAMES = ['lunedì', 'martedì', 'mercoledì', 'giovedì', 'venerdì', 'sabato', 'domenica'];
  const DAY_LETTERS = ['L', 'M', 'M', 'G', 'V', 'S', 'D'];
  const WORKDAYS = '1,2,3,4,5';
  const SERIES_ID_MAX = 100;
  const STEP_MAX = 120; // dieci anni, in mesi: il passaporto, la carta d'identità
  /** Ogni quanti, al più, nel foglio e in una frase. */
  const COUNT_MAX = { day: 99, week: 99, month: 99, year: STEP_MAX / 12 };
  /** «Dopo 10 volte»: al più un anno di giorni. */
  const TIMES_MAX = 365;
  /** Come si dice ogni unità: una, tante, e con l'articolo per i pulsanti − e +. */
  const UNITS = {
    day: ['giorno', 'giorni', 'un giorno'],
    week: ['settimana', 'settimane', 'una settimana'],
    month: ['mese', 'mesi', 'un mese'],
    year: ['anno', 'anni', 'un anno']
  };

  const monthName = new Intl.DateTimeFormat('it-IT', { month: 'long' });
  const dayMonth = new Intl.DateTimeFormat('it-IT', { day: 'numeric', month: 'long' });
  const dayMonthYear = new Intl.DateTimeFormat('it-IT', { day: 'numeric', month: 'long', year: 'numeric' });
  const monthYear = new Intl.DateTimeFormat('it-IT', { month: 'long', year: 'numeric' });

  const DOT = '\u00a0· '; // il puntino non comincia mai una riga

  const pad2 = n => String(n).padStart(2, '0');
  const isoOf = (y, m, d) => y + '-' + pad2(m) + '-' + pad2(d);
  /** Quanti giorni ha un mese (`month` da 1 a 12). */
  const daysInMonth = (year, month) => new Date(year, month, 0).getDate();

  /** Giorno della settimana di una data: 1 = lunedì … 7 = domenica. */
  function weekdayOf(iso) {
    const day = utils.parseISODate(iso).getDay();
    return day === 0 ? 7 : day;
  }

  /**
   * Una regola letta (dall'archivio, da un backup o dal foglio) → regola valida, oppure null se non è valida.
   * I giorni della settimana si mettono in ordine e senza doppi. I campi sconosciuti restano, come nelle attività. Uno
   * `step` non valido si toglie, e la regola vale come senza; un `month` vale solo con un numero intero di anni. Così anche la
   * fine: vale o il giorno o quante volte, e `nth` solo con `times`.
   */
  function clean(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw) || !KINDS.includes(raw.every)) return null;
    const rule = { ...raw };
    if (!(Number.isInteger(raw.step) && raw.step >= 2 && raw.step <= STEP_MAX)) delete rule.step;
    if (!(raw.every === 'month' && rule.step % 12 === 0 && Number.isInteger(raw.month) && raw.month >= 1 && raw.month <= 12)) delete rule.month;
    if (raw.every === 'week') {
      const days = Array.isArray(raw.days) ? raw.days.filter(day => Number.isInteger(day) && day >= 1 && day <= 7) : [];
      if (!days.length) return null;
      rule.days = Array.from(new Set(days)).sort((a, b) => a - b);
    }
    if (raw.every === 'month') {
      if (!(Number.isInteger(raw.day) && raw.day >= 1 && raw.day <= 31)) return null;
      if (rule.month) rule.day = Math.min(raw.day, daysInMonth(2028, rule.month)); // «30 febbraio»: un anno bisestile lascia il 29
    }
    if (!utils.isISODate(raw.until)) delete rule.until;
    if (rule.until || !(Number.isInteger(raw.times) && raw.times >= 1 && raw.times <= TIMES_MAX)) delete rule.times;
    if (!(rule.times && Number.isInteger(raw.nth) && raw.nth >= 2)) delete rule.nth;
    else rule.nth = Math.min(raw.nth, rule.times);
    if (raw.from !== 'done' || !canCountFromDone(rule)) delete rule.from;
    return rule;
  }

  /** Lo stesso ritmo (anche null)? Contano tipo, giorni della settimana, giorno del mese, mese e ogni quanti; non la fine. */
  function samePace(a, b) {
    if (!a || !b) return !a && !b;
    if (a.every !== b.every || (a.step || 1) !== (b.step || 1) || Boolean(a.from) !== Boolean(b.from)) return false;
    if (a.from) return Boolean(a.month) === Boolean(b.month); // il giorno è quello in cui la si fa
    if (a.every === 'week') return a.days.join() === b.days.join();
    if (a.every === 'month') return a.day === b.day && (a.month || 0) === (b.month || 0);
    return true;
  }

  /** Due regole uguali (anche null)? Lo stesso ritmo e la stessa fine, alla stessa volta. */
  function same(a, b) {
    return samePace(a, b) && (!a || END_FIELDS.every(field => (a[field] || null) === (b[field] || null)));
  }

  // Le medicine: si prendono ogni giorno, e di solito non vanno in vacanza
  const CARE = new RegExp('(?:^|[^a-zà-ù])(?:' + [
    'pastigli', 'pillol', 'pasticc[ah]', 'medicin', 'medicazion', 'farmac', 'antibiotic', 'compress', 'terapi', 'insulin', 'gocce', 'goccia', 'vitamin',
    'integrator', 'iniezion', 'puntur', 'cerott', 'aerosol', 'inalator', 'colliri', 'pomat', 'sciropp', 'fermenti', 'glicemi', 'misura(?:re)? la pressione'
  ].join('|') + ')', 'i');

  /** Parla di una medicina? «Antibiotico», «prendere le gocce»: per una vacanza (js/vacation.js) e per «antibiotico per 7 giorni» (js/nlp.js). */
  const isCare = text => CARE.test(text);

  /** La scelta del foglio che corrisponde a una regola: 'none', 'day', 'workdays', 'week', 'month' o 'year'. */
  function kindOf(rule) {
    if (!rule) return 'none';
    if (rule.month) return 'year';
    return rule.every === 'week' && !rule.step && rule.days.join() === WORKDAYS ? 'workdays' : rule.every;
  }

  /** Ogni quanti giorni, settimane, mesi o anni. */
  const countOf = rule => (rule.step || 1) / (rule.month ? 12 : 1);
  const unitOf = rule => (rule.month ? 'year' : rule.every);
  const countMax = rule => COUNT_MAX[unitOf(rule)];

  /** La stessa regola, ogni `count` volte la sua unità: da 1 a countMax(). */
  function withCount(rule, count) {
    const step = Math.min(countMax(rule), Math.max(1, count)) * (rule.month ? 12 : 1);
    const next = { ...rule, step };
    if (step === 1) delete next.step;
    return next;
  }

  /* ---------- La fine, e da quando si conta (P-021, passo 21.2) ---------- */

  const END_FIELDS = ['until', 'times', 'nth'];
  /** Che numero ha questa volta: 1 la prima. */
  const turnOf = rule => rule.nth || 1;

  /** La stessa regola, che finisce il giorno `until`, oppure dopo `times` volte (questa è la numero `nth`); senza, non finisce. */
  function withEnd(rule, { until = null, times = null, nth = 1 } = {}) {
    const next = { ...rule };
    END_FIELDS.forEach(field => delete next[field]);
    if (until) next.until = until;
    else if (times) {
      next.times = Math.min(TIMES_MAX, Math.max(1, times));
      if (nth > 1) next.nth = Math.min(nth, next.times);
    }
    return next;
  }

  /**
   * Può contare da quando la si fa? «Ogni giorno» no, sarebbe lo stesso; e nemmeno con più giorni della settimana scelti, che
   * dicono già quando.
   */
  const canCountFromDone = rule => (rule.every === 'day' ? Boolean(rule.step) : rule.every !== 'week' || rule.days.length === 1);

  /** La regola con `from`, se può contare da quando la si fa, o senza. */
  function withFromDone(rule, on) {
    const next = { ...rule };
    if (on && canCountFromDone(rule)) next.from = 'done';
    else delete next.from;
    return next;
  }

  /** La stessa regola sul giorno di `date`, che dà il giorno della settimana, del mese o dell'anno. La fine e il resto restano. */
  const moved = (rule, date) => ({ ...rule, ...fromKind(kindOf(rule), date, countOf(rule)) });

  /** La regola con il giorno di `date`: chi conta da quando la fa non ne ha uno suo, e le versioni di prima leggono questo. */
  const anchored = (rule, date) => (rule.from ? moved(rule, date) : rule);

  /** La regola della volta dopo, che cade il giorno `date`: con «Dopo 10 volte» sale di uno. */
  function turned(rule, date) {
    return rule.times ? { ...anchored(rule, date), nth: Math.min(turnOf(rule) + 1, rule.times) } : anchored(rule, date);
  }

  /**
   * La regola che le chip del foglio accendono per prima: il giorno della settimana, del mese o dell'anno viene dalla data.
   * `count`: ogni quanti, per spostare su un'altra data una regola che la segue.
   */
  function fromKind(kind, date, count = 1) {
    const day = Number(date.slice(8, 10));
    const rule = {
      day: { every: 'day' },
      workdays: { every: 'week', days: [1, 2, 3, 4, 5] },
      week: { every: 'week', days: [weekdayOf(date)] },
      month: { every: 'month', day },
      year: { every: 'month', day, step: 12, month: Number(date.slice(5, 7)) }
    }[kind];
    return rule ? withCount(rule, count) : null;
  }

  /** Un'altra scelta del foglio al posto di `rule` (anche null): restano la fine e, se si può, da quando si conta. */
  function withKind(rule, kind, date) {
    const next = fromKind(kind, date);
    return rule ? withFromDone(withEnd(next, rule), Boolean(rule.from)) : next;
  }

  /** Il giorno di una regola «ogni mese» in un mese: nei mesi più corti è l'ultimo. `month` può uscire da 1–12 (13 è gennaio). */
  function dayInMonth(rule, year, month) {
    const first = new Date(year, month - 1, 1);
    const [y, m] = [first.getFullYear(), first.getMonth() + 1];
    return isoOf(y, m, Math.min(rule.day, daysInMonth(y, m)));
  }

  /** Il giorno della regola più vicino a `iso` da una parte: `side` 1 da `iso` in poi, −1 fino a `iso`; `iso` compreso. */
  function nearest(rule, iso, side) {
    if (rule.every === 'day') return iso;
    if (rule.every === 'week') {
      let day = iso;
      while (!rule.days.includes(weekdayOf(day))) day = utils.addDays(day, side);
      return day;
    }
    const [year, month] = iso.split('-').map(Number);
    const here = dayInMonth(rule, year, rule.month || month);
    return (here < iso ? -1 : 1) === side || here === iso ? here : dayInMonth(rule, year, (rule.month || month) + side * (rule.month ? 12 : 1));
  }

  /** Il primo giorno della regola da `iso` in poi (`iso` compreso), senza contare ogni quanti: da lì può cominciare. */
  function onOrAfter(rule, iso) {
    return nearest(rule, iso, 1);
  }

  /**
   * Il giorno della regola a cui appartiene una volta da fare. Una volta spostata a mano («domenica» rimandata al lunedì) è
   * ancora quella del giorno più vicino, così i giri restano quelli; un giorno che deve venire conta il doppio, perché
   * un'attività si rimanda più spesso di quanto si anticipi.
   */
  function ownDay(rule, date) {
    const before = nearest(rule, date, -1);
    const after = nearest(rule, date, 1);
    return utils.daysBetween(before, date) <= 2 * utils.daysBetween(date, after) ? before : after;
  }

  /**
   * Il primo giorno della regola DOPO `after` (escluso), per una volta da fare il giorno `date`. Con «ogni 2», «ogni 3»… i
   * giri si contano da quella volta: «ogni 3 giorni» dal 1° è il 4, il 7, il 10. Le settimane vanno da lunedì a domenica.
   */
  function following(rule, date, after) {
    const { step } = rule;
    if (!step) return onOrAfter(rule, utils.addDays(after, 1));
    const own = ownDay(rule, date);
    const limit = own > after ? own : after;
    if (rule.every === 'day') return utils.addDays(own, (Math.floor(utils.daysBetween(own, limit) / step) + 1) * step);
    if (rule.every === 'week') {
      const monday = utils.addDays(own, 1 - weekdayOf(own));
      let week = Math.floor(utils.daysBetween(monday, limit) / 7 / step) * step;
      for (;; week += step) {
        const start = utils.addDays(monday, week * 7);
        const day = rule.days.map(n => utils.addDays(start, n - 1)).find(iso => iso > limit);
        if (day) return day;
      }
    }
    const [year, month] = own.split('-').map(Number);
    const [limitYear, limitMonth] = limit.split('-').map(Number);
    const months = Math.floor(((limitYear - year) * 12 + limitMonth - month) / step) * step;
    const day = dayInMonth(rule, year, month + months);
    return day > limit ? day : dayInMonth(rule, year, month + months + step);
  }

  /** Il giorno, se la regola non è già finita; altrimenti null. */
  const inTime = (rule, day) => (rule.until && day > rule.until ? null : day);

  /** Un giro dopo `iso`, per chi conta da quando la fa: tre giorni, due settimane, un mese (dal 31 all'ultimo giorno). */
  function oneTurnFrom(rule, iso) {
    const step = rule.step || 1;
    if (rule.every !== 'month') return utils.addDays(iso, rule.every === 'week' ? 7 * step : step);
    const [year, month, day] = iso.split('-').map(Number);
    return dayInMonth({ day }, year, month + step);
  }

  /** La volta dopo quella del giorno `iso`, o null se la regola finisce prima. Quante ne restano lo guarda comingDays(). */
  function nextAfter(rule, iso) {
    return inTime(rule, rule.from ? oneTurnFrom(rule, iso) : following(rule, iso, iso));
  }

  /**
   * Completata: la prossima va al primo giorno della regola dopo il più tardi tra il giorno di questa e oggi.
   * In anticipo (quella di lunedì, il sabato prima) non cade lo stesso lunedì; in ritardo non va nel passato. Chi conta da
   * quando la fa parte sempre da oggi. null se questa era l'ultima.
   */
  function afterDone(rule, date, today) {
    if (rule.times && turnOf(rule) >= rule.times) return null;
    return inTime(rule, rule.from ? oneTurnFrom(rule, today) : following(rule, date || today, date && date > today ? date : today));
  }

  /**
   * «Salta questa volta»: al primo giorno della regola dopo il suo, ma non prima di oggi. Oggi è compreso, a differenza
   * di afterDone(): la volta saltata non è stata fatta, quindi quella di oggi resta da fare. Chi conta da quando la fa aspetta
   * un altro giro. Con «Dopo 10 volte» una saltata non conta, e dopo c'è sempre; null se la regola finisce prima di un giorno.
   */
  function afterSkip(rule, date, today) {
    if (!date) return inTime(rule, onOrAfter(rule, today));
    if (rule.from) return inTime(rule, oneTurnFrom(rule, date > today ? date : today));
    const yesterday = utils.addDays(today, -1);
    return inTime(rule, following(rule, date, date > yesterday ? date : yesterday));
  }

  /**
   * Dopo una pausa (una vacanza): il primo giorno della regola da `day` in poi, compreso, per una volta che era del giorno
   * `date`. Per chi conta da quando la fa va bene `day`; e anche quando la regola è già finita: l'ultima volta non si perde.
   */
  function resume(rule, date, day) {
    return (!rule.from && afterSkip(rule, date, day)) || day;
  }

  /**
   * I giorni in cui torna, dopo la volta da fare del giorno `date`, se la si completasse adesso: il primo è quello di afterDone(),
   * poi uno dopo l'altro fino a `horizon` compreso. Con «Dopo 10 volte» al più quelle che restano.
   */
  function comingDays(rule, date, today, horizon) {
    const days = [];
    const left = rule.times ? rule.times - turnOf(rule) : Infinity;
    for (let day = afterDone(rule, date, today); day && day <= horizon && days.length < left; day = nextAfter(rule, day)) days.push(day);
    return days;
  }

  /** Con «Dopo 10 volte», il giorno dell'ultima, facendole tutte a tempo: è questa del giorno `date` quando non ne restano. */
  function lastDay(rule, date, today) {
    let day = date;
    for (let left = rule.times - turnOf(rule); left > 0; left--) day = day === date ? afterDone(rule, date, today) : nextAfter(rule, day);
    return day;
  }

  /** [a] → "a"; [a, b] → "a e b"; [a, b, c] → "a, b e c". */
  function joinList(items) {
    return items.length < 2 ? items.join('') : items.slice(0, -1).join(', ') + ' e ' + items[items.length - 1];
  }

  /** Ogni quanto, senza i giorni: "Ogni settimana", "Ogni 2 settimane", "Ogni anno". */
  function paceLabel(rule) {
    const count = countOf(rule);
    const [one, many] = UNITS[unitOf(rule)];
    return 'Ogni ' + (count === 1 ? one : count + ' ' + many);
  }

  /** Per i pulsanti − e + del foglio: "un giorno", "una settimana", "un mese", "un anno". */
  const unitLabel = rule => UNITS[unitOf(rule)][2];

  /** Un giorno dell'anno con l'articolo: "il 12 marzo", "l'8 marzo", "il 1° maggio", "il 29 febbraio (o il 28)". */
  function yearDay({ day, month }) {
    const name = monthName.format(new Date(2028, month - 1, 1));
    return (day === 8 || day === 11 ? 'l\'' : 'il ') + (day === 1 ? '1°' : day) + ' ' + name + (day === 29 && month === 2 ? ' (o il 28)' : '');
  }

  /** "fino al 30 giugno", "fino all'8 marzo", "fino al 1° maggio"; con l'anno quando manca quasi un anno a `today`, o di più. */
  function untilText(iso, today = null) {
    const day = Number(iso.slice(8, 10));
    const format = today && iso > utils.addDays(today, 330) ? monthYear : monthName;
    return 'fino al' + (day === 8 || day === 11 ? 'l\'' : ' ') + (day === 1 ? '1°' : day) + ' ' + format.format(utils.parseISODate(iso));
  }

  /** "8 volte", "1 volta": quante, in tutto. */
  const timesText = times => times + (times === 1 ? ' volta' : ' volte');

  /** Sulla card e nelle abitudini, che numero ha questa volta: "3ª di 10"; '' se la regola non le conta. */
  const turnText = rule => (rule && rule.times ? turnOf(rule) + 'ª di ' + rule.times : '');

  /**
   * Il testo della regola: "Ogni giorno", "Ogni lunedì e giovedì", "Dal lunedì al venerdì", "Ogni mese, il giorno 15",
   * "Ogni mese, il giorno 30 (a febbraio l'ultimo)" e "Ogni mese, l'ultimo giorno" (il 31). Con `step`: "Ogni 3 giorni",
   * "Ogni 2 settimane, il lunedì e il giovedì", "Ogni 3 mesi, il giorno 15"; e "Ogni anno, il 12 marzo". Poi da quando si conta
   * e la fine: "Ogni 3 giorni da quando la fai", "Ogni lunedì, per 8 volte", "Ogni giorno, fino al 17 gennaio". `today` serve
   * all'anno di quella data. Con «per», perché «ogni giorno, 3 volte» vorrebbe dire tre volte al giorno.
   */
  function label(rule, today = null) {
    const end = rule.until ? untilText(rule.until, today) : rule.times ? 'per ' + timesText(rule.times) : '';
    return (rule.from ? paceLabel(rule) + ' da quando la fai' : ruleText(rule)) + (end ? ', ' + end : '');
  }

  const lowerFirst = text => text.charAt(0).toLowerCase() + text.slice(1);

  /** La regola senza la fine. */
  function ruleText(rule) {
    const pace = paceLabel(rule);
    if (rule.every === 'day') return pace;
    if (rule.every === 'week') {
      const every = rule.days.length === 7;
      const workdays = rule.days.join() === WORKDAYS;
      if (rule.step) {
        const days = rule.days.map(day => (day === 7 ? 'la ' : 'il ') + DAY_NAMES[day - 1]);
        return pace + ', ' + (every ? 'tutti i giorni' : workdays ? 'dal lunedì al venerdì' : joinList(days));
      }
      if (every) return 'Ogni giorno';
      return workdays ? 'Dal lunedì al venerdì' : 'Ogni ' + joinList(rule.days.map(day => DAY_NAMES[day - 1]));
    }
    if (rule.month) return pace + ', ' + yearDay(rule);
    return pace + ', ' + (rule.day === 31 ? 'l\'ultimo giorno' : 'il giorno ' + rule.day + (rule.day > 28 ? ' (a febbraio l\'ultimo)' : ''));
  }

  /** È l'ultima volta, quella del giorno `date`? Se la si completa, non torna più. */
  const isLast = (rule, date, today) => !afterDone(rule, date, today);

  /** Sulla card, accanto all'icona: "3ª di 10", "ultima volta"; '' per una regola che non finisce, o che finisce più avanti. */
  const cardText = (rule, date, today) => turnText(rule) || (isLast(rule, date, today) ? 'ultima volta' : '');

  /**
   * Per il lettore di schermo, sull'icona della card: "Si ripete ogni lunedì e giovedì", "Si ripete ogni lunedì, per 8 volte: questa
   * è la 3ª", "Si ripete ogni giorno, fino al 17 gennaio: questa è l'ultima volta". Senza `date` non dice che volta è.
   */
  function spokenLabel(rule, today = null, date = null) {
    const text = 'Si ripete ' + lowerFirst(label(rule, today));
    if (!date || !today) return text;
    return text + (isLast(rule, date, today) ? ': questa è l\'ultima volta' : rule.times ? ': questa è la ' + turnOf(rule) + 'ª' : '');
  }

  /** Completata l'ultima, per l'avviso: "fatte tutte e 10!", "era l'ultima volta". */
  const endedText = rule => (rule && rule.times > 1 ? 'fatte tutte e ' + rule.times + '!' : 'era l\'ultima volta');

  /**
   * La riga sotto le scelte, nel foglio, per una volta del giorno `date`: "Ogni venerdì · dopo questa, venerdì 15 gennaio". Con «Dopo 10
   * volte» dice che numero ha questa, dalla seconda in poi, e quando sarà l'ultima. Chi conta da quando la fa vede la prossima
   * facendola quel giorno, o oggi se è già passato. `coming(day)`: il giorno vero, se una vacanza ferma la serie.
   */
  function hintText(rule, date, today, coming = day => day) {
    const on = rule.from && date > today ? date : today;
    const next = afterDone(rule, date, on);
    const turn = rule.times && turnOf(rule) > 1 ? 'questa è la ' + turnOf(rule) + 'ª' : '';
    const parts = [label(rule, today)];
    if (!next) return parts.concat('questa è l\'ultima volta').join(DOT);
    const day = dayLabel(coming(next), today);
    const finishes = rule.times ? turnOf(rule) + 1 === rule.times : !nextAfter(rule, next);
    if (rule.from) parts.push(turn, 'facendola ' + dayLabel(on, today) + ', torna ' + day);
    else parts.push((turn ? turn + ', poi ' : 'dopo questa, ') + day);
    if (finishes) parts[parts.length - 1] += ', che è l\'ultima';
    else if (rule.times && !rule.from) parts.push('l\'ultima, ' + dayLabel(lastDay(rule, date, today), today));
    return parts.filter(Boolean).join(DOT);
  }

  /** Un giorno per gli avvisi: "oggi", "domani", "giovedì 26 novembre" (con l'anno, se è un altro). */
  function dayLabel(iso, today) {
    const diff = utils.daysBetween(today, iso);
    if (diff === 0) return 'oggi';
    if (diff === 1) return 'domani';
    const format = iso.slice(0, 4) === today.slice(0, 4) ? dayMonth : dayMonthYear;
    return DAY_NAMES[weekdayOf(iso) - 1] + ' ' + format.format(utils.parseISODate(iso));
  }

  /** Quando torna, per l'avviso del completamento: "domani", "giovedì" (entro una settimana), poi come dayLabel(). */
  function returnLabel(iso, today) {
    const diff = utils.daysBetween(today, iso);
    return diff > 1 && diff < 7 ? DAY_NAMES[weekdayOf(iso) - 1] : dayLabel(iso, today);
  }

  /**
   * I due campi delle ripetizioni di un'attività letta: `repeat` (una regola valida, solo con un giorno, altrimenti null)
   * e `seriesId` (lo stesso in tutte le volte di una serie). Un `seriesId` non valido diventa l'id dell'attività; senza
   * regola e senza serie resta null.
   */
  function sanitize(task) {
    const repeat = task.date ? clean(task.repeat) : null;
    const raw = task.seriesId;
    const valid = typeof raw === 'string' && raw.length > 0 && raw.length <= SERIES_ID_MAX;
    const present = raw !== undefined && raw !== null;
    const seriesId = valid ? raw : (repeat || present ? task.id : null);
    return { repeat, seriesId };
  }

  /**
   * Un campo che una versione dell'app di prima non conosce (i passi, P-009; la nota, P-010; quanto prima avvisare, P-011):
   * completando lì una volta, la volta dopo nasce senza. Una volta da fare senza il campo lo riprende dalla volta da cui è
   * nata: la volta completata della stessa serie con `completedAt` uguale al suo `createdAt` (Aura.tasks.toggleDone le dà
   * lo stesso istante). Se anche quella è senza il campo, risale la serie; una con il campo vuoto (tolto a mano) ferma
   * tutto. `give(value, task)` dà il valore da scrivere in `task`, oppure undefined se non c'è niente da riprendere.
   * Restituisce lo stesso elenco se non cambia niente.
   */
  function inheritField(tasks, field, give) {
    if (!Array.isArray(tasks)) return tasks;
    const has = task => Object.prototype.hasOwnProperty.call(task, field);
    const born = new Map(); // serie e istante del completamento → la volta completata
    tasks.forEach(task => {
      if (task && task.done === true && typeof task.seriesId === 'string' && task.seriesId && Number.isFinite(task.completedAt)) {
        born.set(task.seriesId + '|' + task.completedAt, task);
      }
    });
    if (!born.size) return tasks;
    let changed = false;
    const result = tasks.map(task => {
      if (!task || task.done === true || typeof task.seriesId !== 'string' || !task.seriesId || has(task)) return task;
      const seen = new Set([task]);
      let current = task;
      for (;;) {
        const parent = born.get(task.seriesId + '|' + current.createdAt);
        if (!parent || seen.has(parent)) return task;
        if (has(parent)) {
          const value = give(parent[field], task);
          if (value === undefined) return task;
          changed = true;
          return { ...task, [field]: value };
        }
        seen.add(parent);
        current = parent;
      }
    });
    return changed ? result : tasks;
  }

  Aura.repeat = {
    KINDS,
    COUNT_MAX,
    TIMES_MAX,
    DAY_NAMES,
    DAY_LETTERS,
    weekdayOf,
    clean,
    same,
    samePace,
    isCare,
    turnOf,
    withEnd,
    canCountFromDone,
    withFromDone,
    withKind,
    moved,
    anchored,
    turned,
    kindOf,
    countOf,
    countMax,
    withCount,
    fromKind,
    nextAfter,
    onOrAfter,
    afterDone,
    afterSkip,
    resume,
    comingDays,
    lastDay,
    paceLabel,
    unitLabel,
    untilText,
    timesText,
    turnText,
    isLast,
    cardText,
    endedText,
    hintText,
    label,
    spokenLabel,
    dayLabel,
    returnLabel,
    sanitize,
    inheritField
  };
})(window.Aura = window.Aura || {});
