/*
 * Aura Tasks — «Il tuo anno» (P-018, passi 18.1 e 18.2; specifica in docs/anno.md): che cosa c'è stato in un anno. Solo
 * funzioni pure: quali anni si possono raccontare, il cielo, i numeri, i momenti più pieni, quando si completa di più, le
 * abitudini, le liste, le frasi, che cosa va nell'immagine e qualche idea per l'anno nuovo. Niente DOM, niente localStorage:
 * l'interfaccia sta in js/ui-year.js, l'immagine la disegna js/picture.js.
 * Nessun numero si tiene a parte: tutto viene dal registro (stats) e dalle abitudini (js/habits.js), quindi «Svuota» non
 * toglie niente. Si dice solo quello che c'è stato: niente confronti con altri anni, niente traguardi mancati.
 */
(function (Aura) {
  'use strict';

  const { utils, points: P, agenda: AG, search: S, motivation: Mo, weeks: W } = Aura;

  /**
   * Le scelte:
   * - enough: un anno si racconta da tante attività completate in su. Prima non c'è, e nemmeno la riga che lo apre;
   * - offer: Aura lo propone nella striscia di Focus dal 27 dicembre al 15 gennaio, a chi ha fatto almeno `done` attività in
   *   almeno `days` giorni diversi: di pochi giorni non c'è ancora niente da rivedere;
   * - after: per tutto gennaio la riga resta sull'anno appena finito;
   * - run: la serie più lunga si dice da tre giorni in su; when: quando si completa di più, da venti attività in su;
   * - part: una parte del giorno vince se ha almeno due attività su cinque, altrimenti sono «a tutte le ore»;
   * - habits: quante abitudini, con almeno `times` volte; film: i minuti di un film;
   * - sky: il cielo, in unità del viewBox dell'SVG. Tra `edge` e `height - edge` le stelle delle attività; i mesi tra
   *   `top` (il più pieno) e `low`; `perDay` è il numero di stelle disegnate al massimo in un giorno, come nella settimana;
   *   da `many` in su le stelle si fanno più piccole;
   * - ideas: quante idee per l'anno nuovo si vedono insieme.
   */
  const YEAR = {
    enough: 10,
    offer: { from: '12-27', until: '01-15', done: 30, days: 14 },
    after: '01-31',
    run: 3,
    when: 20,
    part: 0.4,
    habits: { shown: 5, times: 3 },
    film: 120,
    sky: { width: 336, height: 190, side: 6, edge: 8, top: 28, low: 158, perDay: 30, many: 1500 },
    ideas: 4
  };

  const LETTERS = ['L', 'M', 'M', 'G', 'V', 'S', 'D'];
  const PARTS = [
    { from: 5, text: 'la mattina' },
    { from: 12, text: 'il pomeriggio' },
    { from: 18, text: 'la sera' },
    { from: 23, text: 'la notte' }
  ];
  // Le idee per l'anno nuovo: la frase che apre «Nuova attività», e le parole che dicono che quell'abitudine c'è già
  const IDEAS = [
    { say: 'Camminare mezz\'ora ogni giorno alle 18', words: ['cammin', 'passeggi', 'corsa', 'correre'] },
    { say: 'Leggere 20 minuti ogni sera alle 22', words: ['legg', 'lettura', 'libro'] },
    { say: 'Bere un bicchiere d\'acqua ogni mattina alle 8', words: ['acqua'] },
    { say: 'Chiamare una persona cara ogni domenica alle 18', words: ['chiam', 'telefon'] },
    { say: 'Stretching 10 minuti ogni mattina alle 7:30', words: ['stretching', 'yoga', 'ginnastica', 'allenament'] },
    { say: 'Mettere in ordine un cassetto ogni sabato alle 11', words: ['ordin'] },
    { say: 'Scrivere una cosa bella della giornata ogni sera alle 21', words: ['diario', 'scrivere'] }
  ];
  const monthLong = new Intl.DateTimeFormat('it-IT', { month: 'long' });

  const yearOf = day => Number(day.slice(0, 4));
  const round1 = value => Math.round(value * 10) / 10;
  const round2 = value => Math.round(value * 100) / 100;
  const tasksText = count => utils.formatNumber(count) + ' attività';
  /** Un testo che non si divide a fine riga: «48 h 20 min». */
  const whole = text => text.replace(/ /g, '\u00a0');
  const monthName = day => monthLong.format(utils.parseISODate(day));
  /** «martedì 15 settembre»: con il nome del giorno davanti non serve l'articolo («l'8», «il 9»). */
  const dayText = day => Mo.dayName(day) + ' ' + Number(day.slice(8)) + '\u00a0' + monthName(day);

  /* ---------- Quali anni ---------- */

  /** Gli anni da raccontare, dal primo: con almeno YEAR.enough attività completate. Un giorno nel futuro non conta. */
  function yearsOf(stats, today) {
    const totals = new Map();
    const days = stats.days || {};
    Object.keys(days).filter(day => day <= today).forEach(day => {
      totals.set(yearOf(day), (totals.get(yearOf(day)) || 0) + days[day].done);
    });
    return Array.from(totals.keys()).filter(year => totals.get(year) >= YEAR.enough).sort((a, b) => a - b);
  }

  /** L'anno con cui si apre: a gennaio quello appena finito, poi l'ultimo che ha qualcosa da raccontare. null se non ce n'è. */
  function startYear(stats, today) {
    const years = yearsOf(stats, today);
    const last = yearOf(today) - 1;
    if (today.slice(5) <= YEAR.after && years.includes(last)) return last;
    return years.length ? years[years.length - 1] : null;
  }

  /** L'anno a cui porta una freccia (`step` -1 o 1), tra quelli da raccontare; ai due capi resta lo stesso. */
  function move(stats, year, step, today) {
    const years = yearsOf(stats, today);
    const next = step > 0 ? years.find(value => value > year) : years.reverse().find(value => value < year);
    return next || year;
  }

  const title = year => 'Il tuo ' + year;

  /** La riga in fondo a «I tuoi numeri», che apre il foglio: { year, tag, text }. null finché non c'è niente da raccontare. */
  function entry(stats, today) {
    const year = startYear(stats, today);
    if (year === null) return null;
    const { done, focus } = gather(stats, year, today);
    return { year, tag: title(year), text: tasksText(done) + (focus ? '\u00a0· ' + whole(utils.formatDuration(focus)) + ' di focus' : '') };
  }

  /** L'anno che Aura può proporre oggi: dal 27 dicembre quello che finisce, fino al 15 gennaio quello appena finito. */
  function offered(today) {
    const date = today.slice(5);
    if (date >= YEAR.offer.from) return yearOf(today);
    return date <= YEAR.offer.until ? yearOf(today) - 1 : null;
  }

  /**
   * Aura propone l'anno? Una volta sola, e solo se c'è abbastanza da rivedere. `shownOn` è il giorno in cui ha proposto un
   * anno l'ultima volta (prefs.avatar.yearOn), oppure null.
   */
  function isDue(stats, shownOn, today) {
    const year = offered(today);
    if (year === null || (shownOn && shownOn >= year + '-' + YEAR.offer.from)) return false;
    const { done, activeDays } = gather(stats, year, today);
    return done >= YEAR.offer.done && activeDays >= YEAR.offer.days;
  }

  /** Che cosa dice la striscia mentre lo propone: «Il tuo 2026», «Rivediamolo». */
  const stripText = today => ({ kicker: title(offered(today)), title: 'Rivediamolo' });

  /* ---------- Che cosa c'è stato ---------- */

  const sum = (list, field) => list.reduce((total, item) => total + item[field], 0);

  /**
   * I giorni dell'anno `year` in cui è successo qualcosa, fino a oggi, e le somme: { year, isCurrent, days, done, focus,
   * points, activeDays }. Ogni giorno: { day, done, points, focus }, con i punti dei completamenti e delle sfide.
   */
  function gather(stats, year, today) {
    const from = year + '-01-01';
    const until = year === yearOf(today) ? today : year + '-12-31';
    const known = new Set(Object.keys(stats.days || {}).concat(Object.keys(stats.focus || {})));
    const days = Array.from(known).filter(day => day >= from && day <= until).sort()
      .map(day => ({ day, done: P.dayTotals(stats, day).done, points: P.pointsOn(stats, day), focus: (stats.focus && stats.focus[day]) || 0 }))
      .filter(entry => entry.done > 0 || entry.focus > 0);
    return {
      year,
      isCurrent: year === yearOf(today),
      days,
      done: sum(days, 'done'),
      focus: sum(days, 'focus'),
      points: sum(days, 'points'),
      activeDays: days.filter(entry => entry.done > 0).length
    };
  }

  /** I mesi, dal primo con qualcosa all'ultimo dell'anno (o a questo): [{ key, name, length, done }], con i giorni in `length`. */
  function monthsOf(data, today) {
    const first = Number(data.days[0].day.slice(5, 7));
    const last = data.isCurrent ? Number(today.slice(5, 7)) : 12;
    const months = [];
    for (let number = first; number <= last; number++) {
      const key = data.year + '-' + String(number).padStart(2, '0');
      months.push({
        key,
        name: monthName(key + '-01'),
        length: new Date(data.year, number, 0).getDate(),
        done: sum(data.days.filter(entry => entry.day.startsWith(key)), 'done')
      });
    }
    return months;
  }

  /** L'elemento con più attività completate (a parità il primo). null se ce n'è uno solo, o se ne ha una sola: non è «il più pieno». */
  function fullest(items) {
    const some = items.filter(item => item.done > 0);
    if (some.length < 2) return null;
    const top = some.reduce((best, item) => (item.done > best.done ? item : best));
    return top.done > 1 ? top : null;
  }

  /** Le settimane con almeno un'attività completata, dal lunedì: [{ day, done }]. A cavallo dell'anno contano solo i giorni di qui. */
  function weeksOf(data) {
    const totals = new Map();
    data.days.forEach(({ day, done }) => {
      const monday = AG.mondayOf(day);
      totals.set(monday, (totals.get(monday) || 0) + done);
    });
    return Array.from(totals, ([day, done]) => ({ day, done }));
  }

  /**
   * La serie più lunga dentro l'anno, giorni riparati compresi: { length, from, to }. Attraversa le vacanze senza contarle
   * (`resting`). null se non c'è neanche un giorno.
   */
  function longestRun(data, repaired, resting) {
    const own = Array.from(repaired).filter(day => yearOf(day) === data.year);
    const days = Array.from(new Set(data.days.filter(entry => entry.done > 0).map(entry => entry.day).concat(own))).sort();
    let best = null;
    let run = null;
    days.forEach((day, i) => {
      const goesOn = i > 0 && P.joined(days[i - 1], day, resting);
      run = goesOn ? { ...run, length: run.length + 1, to: day } : { length: 1, from: day, to: day };
      if (!best || run.length > best.length) best = run;
    });
    return best;
  }

  const runOf = (stats, data) => longestRun(data, P.repairedDays(stats), P.restingDays(stats));

  /* ---------- Il cielo ---------- */

  /**
   * Il cielo dell'anno: { layers, months, line }.
   * - layers: le stelle, una per attività completata, in tre gruppi dalla più tenue: ognuna { x, y, r }, nel posto del suo
   *   giorno (Aura.motivation.scatter), dentro la colonna del suo mese. Con un mese solo si va dal primo giorno all'ultimo
   *   con qualcosa di completato, e il cielo non resta mezzo vuoto. Con poche stelle sono più grandi, con tantissime più
   *   piccole: quelle dei mesi si vedono sempre;
   * - months: una stella grande per ogni mese con qualcosa, { x, y, isBest }: più in alto, più attività. Con un mese solo
   *   non c'è: non avrebbe con che cosa confrontarsi, e sembrerebbe un'attività;
   * - line: la linea che le unisce, per l'attributo `d`.
   */
  function sky(data, months) {
    const { width, height, side, edge, top, low, perDay, many } = YEAR.sky;
    const column = (width - 2 * side) / months.length;
    const slots = new Map(months.map((month, slot) => [month.key, slot]));
    const dates = data.days.filter(entry => entry.done > 0).map(({ day }) => Number(day.slice(8)) - 1);
    const [start, alone] = months.length > 1 ? [0, 0] : [dates[0], dates[dates.length - 1] - dates[0] + 1];
    const grow = data.done < 60 ? 1.9 : data.done < 250 ? 1.45 : 1.1 * Math.min(1, Math.sqrt(many / data.done));
    const layers = [[], [], []];
    data.days.forEach(({ day, done }) => {
      const slot = slots.get(day.slice(0, 7));
      const date = Number(day.slice(8)) - 1;
      for (let order = 0; order < Math.min(done, perDay); order++) {
        const { across, down, size } = Mo.scatter(day, order);
        layers[Math.floor(size * layers.length)].push({
          x: round1(side + (slot + (date - start + across) / (alone || months[slot].length)) * column),
          y: round1(edge + down * (height - 2 * edge)),
          r: round2((0.5 + size * 0.8) * grow)
        });
      }
    });
    const best = fullest(months);
    const most = Math.max(...months.map(month => month.done));
    const stars = months.map((month, slot) => ({
      x: round1(side + (slot + 0.5) * column),
      y: round1(low - month.done / most * (low - top)),
      isBest: month === best,
      done: month.done
    })).filter(star => star.done > 0).map(({ x, y, isBest }) => ({ x, y, isBest }));
    if (stars.length < 2) return { layers, months: [], line: '' };
    return { layers, months: stars, line: 'M' + stars.map(star => star.x + ' ' + star.y).join('L') };
  }

  /** Le stelle di un gruppo in un tracciato solo, per l'attributo `d`: una pagina con mille cerchi sarebbe più lenta. */
  function pathOf(stars) {
    return stars.map(({ x, y, r }) => 'M' + round2(x - r) + ' ' + y + 'a' + r + ' ' + r + ' 0 1 0 ' + round2(2 * r) + ' 0a' + r + ' ' + r + ' 0 1 0 ' + round2(-2 * r) + ' 0').join('');
  }

  /** Il cielo per il lettore di schermo: "Il cielo del tuo 2026: 312 attività. Novembre 120, dicembre 192." */
  function skyLabel(data, months) {
    return 'Il cielo del tuo ' + data.year + ': ' + tasksText(data.done) + '. ' + utils.capitalize(months.map(month => month.name + ' ' + month.done).join(', ')) + '.';
  }

  /** I nomi sotto il cielo: con pochi mesi le prime tre lettere, altrimenti una. */
  const monthNames = months => months.map(({ name }) => (months.length > 6 ? name.charAt(0).toUpperCase() : utils.capitalize(name.slice(0, 3))));

  /** Come si legge il cielo. */
  function skyNote(months) {
    return months.filter(month => month.done > 0).length > 1
      ? 'Ogni attività completata è una stella. Quelle grandi sono i mesi: più in alto, più attività.'
      : 'Ogni attività completata è una stella.';
  }

  /* ---------- I numeri e i momenti ---------- */

  const daysCount = data => (data.activeDays === 1 ? 'in un giorno solo' : 'in ' + utils.formatNumber(data.activeDays) + ' giorni diversi');

  /** L'anno è finito, o quasi: dal 27 dicembre non è più «finora». */
  const isOver = (data, today) => !data.isCurrent || today.slice(5) >= YEAR.offer.from;

  /**
   * In quanti giorni: «In 187 giorni diversi.» Chi ha cominciato dopo gennaio (`since`, il primo giorno di tutto il
   * registro) legge da quando: «In 48 giorni diversi, da lunedì 9 novembre.» Un anno non finito (`over`), «Finora in…».
   */
  function daysText(data, since, over) {
    const began = yearOf(since) === data.year && since.slice(5) > YEAR.after ? ', da ' + dayText(since) : '';
    return (over ? utils.capitalize(daysCount(data)) : 'Finora ' + daysCount(data)) + began + '.';
  }

  /** «3 – 25 ottobre», «28 settembre – 20 ottobre». */
  function rangeText(from, to) {
    const end = Number(to.slice(8)) + '\u00a0' + monthName(to);
    return Number(from.slice(8)) + (from.slice(0, 7) === to.slice(0, 7) ? '' : '\u00a0' + monthName(from)) + ' – ' + end;
  }

  /**
   * I riquadri, solo per quello che c'è stato: [{ key, value, label, note }]. Il focus (con quanti film ci starebbero), la
   * serie più lunga, i punti, con il livello di adesso (`level`, vuoto riguardando un anno di prima).
   */
  function tiles(data, run, level) {
    const films = Math.round(data.focus / YEAR.film);
    return [
      data.focus > 0 && { key: 'focus', value: whole(utils.formatDuration(data.focus)), label: 'di focus', note: films > 1 ? 'Il tempo di ' + utils.formatNumber(films) + ' film' : '' },
      run && run.length >= YEAR.run && { key: 'run', value: utils.formatNumber(run.length) + '\u00a0giorni', label: 'di fila', note: rangeText(run.from, run.to) },
      data.points > 0 && { key: 'points', value: utils.formatNumber(data.points), label: 'punti guadagnati', note: level ? 'Il tuo livello: ' + whole(level) : '' }
    ].filter(Boolean);
  }

  /** «I momenti più pieni»: il giorno, la settimana e il mese con più attività, [{ key, label, value, count }]. */
  function moments(data, months) {
    const day = fullest(data.days);
    const week = fullest(weeksOf(data));
    const month = fullest(months);
    return [
      day && { key: 'day', label: 'Il giorno', value: dayText(day.day), count: tasksText(day.done) },
      week && { key: 'week', label: 'La settimana', value: AG.weekTitle(week.day, data.year + '-12-31'), count: tasksText(week.done) },
      month && { key: 'month', label: 'Il mese', value: month.name, count: tasksText(month.done) }
    ].filter(Boolean);
  }

  /** In quale parte del giorno sono state completate: quante per ognuna di PARTS. Dagli eventi del registro, che sanno l'ora. */
  function partsOf(stats, year) {
    const events = P.doneOf(stats);
    const counts = PARTS.map(() => 0);
    Object.keys(events).forEach(id => {
      const { day, at } = events[id];
      if (yearOf(day) !== year || !(at > 0)) return;
      const hour = new Date(at).getHours();
      const part = PARTS.reduce((found, { from }, i) => (hour >= from ? i : found), PARTS.length - 1); // dopo mezzanotte è ancora la notte
      counts[part] += 1;
    });
    return counts;
  }

  /** «Hai completato di più la mattina, 48 volte su 100.», «Hai completato un po' a tutte le ore.», '' se è presto per dirlo. */
  function partText(counts) {
    const total = counts.reduce((all, count) => all + count, 0);
    if (total < YEAR.when) return '';
    const top = Math.max(...counts);
    const share = top / total;
    if (share < YEAR.part) return 'Hai completato un po\' a tutte le ore.';
    return 'Hai completato di più ' + PARTS[counts.indexOf(top)].text + ', ' + (share === 1 ? 'sempre.' : Math.round(share * 100) + ' volte su 100.');
  }

  /**
   * Quando si completa di più: { title, label, bars, text }. Una colonna per giorno della settimana, come nei grafici di «Le
   * tue settimane»; `text` dice il giorno, se uno batte tutti, e la parte del giorno. null se le attività sono poche.
   */
  function whenChart(data, parts) {
    if (data.done < YEAR.when) return null;
    const counts = LETTERS.map(() => 0);
    data.days.forEach(({ day, done }) => { counts[(utils.parseISODate(day).getDay() + 6) % 7] += done; });
    const top = Math.max(...counts);
    const best = counts.filter(count => count === top).length === 1 ? counts.indexOf(top) : -1;
    const names = counts.map((count, i) => Mo.dayName(utils.addDays('2026-01-05', i))); // il 5 gennaio 2026 era un lunedì
    const article = best === 6 ? 'la ' : 'il ';
    return {
      title: 'Quando completi di più',
      label: 'Attività completate per giorno della settimana: ' + counts.map((count, i) => names[i] + ' ' + count).join(', ') + '.',
      bars: counts.map((count, i) => ({ letter: LETTERS[i], value: String(count), share: count / top, isToday: false, isBest: i === best })),
      text: [best === -1 ? '' : 'Il tuo giorno è stato ' + article + names[best] + '.', partText(parts)].filter(Boolean).join(' ')
    };
  }

  /** Le abitudini fatte più volte nell'anno: [{ series, title, count }]. `histories` da Aura.habits.histories() con tutta la storia. */
  function habitRows(histories, year) {
    return histories.map(({ habit, series, history }) => ({
      series,
      title: habit.title,
      times: history.filter(turn => turn.state === 'done' && yearOf(turn.day) === year).length
    })).filter(row => row.times >= YEAR.habits.times)
      .sort((a, b) => b.times - a.times)
      .slice(0, YEAR.habits.shown)
      .map(({ series, title, times }) => ({ series, title, count: utils.formatNumber(times) + ' volte' }));
  }

  /** In fondo, quando un anno finisce e per tutto gennaio: { title, text }. Negli altri mesi null: non c'è niente da salutare. */
  function closing(year, today) {
    const now = yearOf(today);
    if (year === now && today.slice(5) >= YEAR.offer.from) return { title: 'Buon ' + (now + 1) + '!', text: 'Grazie di aver passato il ' + now + ' con me.' };
    if (year === now - 1 && today.slice(5) <= YEAR.after) return { title: 'Buon ' + now + '!', text: 'Il ' + year + ' resta qui, quando vuoi riguardarlo.' };
    return null;
  }

  /* ---------- L'immagine e l'anno nuovo ---------- */

  /**
   * Che cosa c'è nell'immagine da tenere o da mandare (la disegna js/picture.js): { year, title, done, doneLabel, days,
   * numbers, sky, months, label }. `numbers` sono al massimo tre, [{ value, label }]: il focus, la serie più lunga e il mese
   * più pieno; `label` dice tutto a parole. Solo numeri: mai i titoli delle attività né i nomi delle liste.
   */
  function picture(stats, year, today) {
    const data = gather(stats, year, today);
    const months = monthsOf(data, today);
    const run = runOf(stats, data);
    const month = fullest(months);
    const numbers = [
      data.focus > 0 && { value: whole(utils.formatDuration(data.focus)), label: 'di focus' },
      run && run.length >= YEAR.run && { value: utils.formatNumber(run.length) + '\u00a0giorni', label: 'di fila' },
      month && { value: month.name, label: 'il mese più pieno' }
    ].filter(Boolean);
    const card = {
      year,
      title: 'Il mio ' + year + (isOver(data, today) ? '' : ', finora'),
      done: utils.formatNumber(data.done),
      doneLabel: 'attività completate',
      days: daysCount(data),
      numbers,
      sky: sky(data, months),
      months: monthNames(months)
    };
    const words = numbers.map(({ value, label }) => value + (value === (month && month.name) ? ', ' : ' ') + label);
    card.label = card.title + ': ' + [card.done + ' ' + card.doneLabel + ' ' + card.days, ...words].join('; ') + '.';
    return card;
  }

  /**
   * Le idee per un'abitudine nuova, quando un anno finisce o è appena cominciato: { title, items: [{ say, phrase, isOwn }] }.
   * `say` si legge nella pagina, `phrase` è quella che apre «Nuova attività»: a dicembre comincia dal primo gennaio. Sono
   * le prime YEAR.ideas tra quelle che non ci sono già in `tasks`, tra le attività che si ripetono. Quelle che la pagina
   * mostra già (`shown`, i loro `say`) restano lì anche dopo averle aggiunte, con `isOwn`. null negli altri mesi, o se non
   * ne resta nessuna.
   */
  function ideas(tasks, year, today, shown = []) {
    if (!closing(year, today)) return null;
    const own = tasks.filter(task => task.repeat && !task.done).map(task => S.fold(task.title));
    const isOwn = ({ words }) => own.some(title => words.some(word => title.includes(word)));
    const start = yearOf(today) === year ? ' dal 1 gennaio' : '';
    const items = IDEAS.filter(idea => (shown.length ? shown.includes(idea.say) : !isOwn(idea))).slice(0, YEAR.ideas)
      .map(idea => ({ say: idea.say, phrase: idea.say + start, isOwn: isOwn(idea) }));
    return items.length ? { title: 'E nel ' + (year + 1) + '?', items } : null;
  }

  /* ---------- Tutto insieme ---------- */

  /**
   * L'anno `year`, pronto da disegnare. `histories` è la storia delle abitudini (vedi habitRows).
   * - title: «Il tuo 2026»; hasBefore, hasAfter: se le frecce portano da qualche parte;
   * - done, doneLabel, days: il numero grande e le sue parole;
   * - sky, skyLabel, skyNote, months: il cielo, che cosa dice, come si legge, i nomi sotto;
   * - tiles, moments, when, habits, lists, closing: le parti, vuote o null se non c'è niente da dire;
   * - say: quello che il lettore di schermo dice arrivandoci con una freccia.
   */
  function describe({ stats, lists }, year, today, histories) {
    const data = gather(stats, year, today);
    const months = monthsOf(data, today);
    const years = yearsOf(stats, today);
    const first = Object.keys(stats.days).filter(day => stats.days[day].done > 0).sort()[0];
    const numbers = tiles(data, runOf(stats, data), closing(year, today) || data.isCurrent ? Mo.levelOf(stats.totalPoints).name : '');
    return {
      title: title(year),
      hasBefore: years[0] < year,
      hasAfter: years[years.length - 1] > year,
      done: utils.formatNumber(data.done),
      doneLabel: 'attività completate',
      days: daysText(data, first, isOver(data, today)),
      sky: sky(data, months),
      skyLabel: skyLabel(data, months),
      skyNote: skyNote(months),
      months: monthNames(months),
      tiles: numbers,
      moments: moments(data, months),
      when: whenChart(data, partsOf(stats, year)),
      habits: habitRows(histories, year),
      lists: W.listRows(stats, lists, { start: year + '-01-01', end: year + '-12-31', done: data.done }),
      closing: closing(year, today),
      say: title(year) + ': ' + tasksText(data.done) + (data.focus ? ' e ' + utils.formatDuration(data.focus) + ' di focus' : '') + '.'
    };
  }

  Aura.year = {
    YEAR, yearsOf, startYear, move, entry, isDue, stripText, gather, monthsOf, longestRun, sky, pathOf, monthNames, daysText, rangeText, tiles, moments, partsOf, partText,
    whenChart, habitRows, closing, picture, IDEAS, ideas, describe
  };
})(window.Aura = window.Aura || {});
