/*
 * Aura Tasks — entro quando (P-021, passo 21.1; specifica in docs/scadenze.md): logica pura.
 * La scadenza di un'attività (`deadline`, un giorno, facoltativo) non è il giorno in cui la si fa (`date`), che può anche non
 * esserci: «la relazione entro venerdì» si può cominciare adesso. Finché è lontana l'attività sta con quelle senza data;
 * nell'ultima settimana Focus la mostra sotto «In scadenza»; arrivato l'ultimo giorno è una di quelle di oggi (settle()).
 * Una che si ripete non ce l'ha: ogni volta ha già il suo giorno.
 * Niente DOM, niente localStorage.
 */
(function (Aura) {
  'use strict';

  const { utils } = Aura;

  /** `near`: da quanti giorni prima l'attività sta sotto «In scadenza»; `soon`: da quanti la bandierina cambia colore. */
  const DEADLINE = { near: 7, soon: 2 };

  const longWeekday = new Intl.DateTimeFormat('it-IT', { weekday: 'long' });

  /** La scadenza di un'attività, 'YYYY-MM-DD', o null se non ce l'ha. */
  const of = task => (task && !task.repeat && utils.isISODate(task.deadline) ? task.deadline : null);

  /** L'attività con questa scadenza, o senza il campo se `day` è null. Non cambia l'originale. */
  function withDeadline(task, day) {
    const value = of({ repeat: task.repeat, deadline: day });
    if (value === null && !('deadline' in task)) return task;
    const next = { ...task, deadline: value };
    if (value === null) delete next.deadline;
    return next;
  }

  /** Quanti giorni mancano: 0 è oggi, sotto zero è passata; null senza scadenza. */
  function daysLeft(task, today) {
    const day = of(task);
    return day === null ? null : utils.daysBetween(today, day);
  }

  /** true se l'ora è della scadenza, e non un appuntamento: «entro venerdì alle 12», finché venerdì non arriva. */
  const isTimed = (task, today) => Boolean(task.time) && !task.done && of(task) !== null && task.date === task.deadline && task.date > today;

  /** true se va sotto «In scadenza»: scade da domani ai prossimi sette giorni, e non c'è ancora un giorno in cui farla. */
  function isNear(task, today) {
    const left = daysLeft(task, today);
    return left !== null && left > 0 && left <= DEADLINE.near && !task.done && (!task.date || isTimed(task, today));
  }

  /** Dalla scadenza più vicina, e in fondo chi non ce l'ha; a parità vale `then`. */
  const byDeadline = then => (a, b) => {
    const [first, second] = [of(a), of(b)];
    if (first === second) return then(a, b);
    return !second || (first && first < second) ? -1 : 1;
  };

  /** true se il giorno scelto viene dopo la scadenza, che non è ancora passata. */
  const isAfter = (task, today) => Boolean(task.date) && of(task) !== null && of(task) >= today && task.date > of(task);

  /** Il giorno di un'attività nei conti dei giorni che vengono: il suo, o senza un giorno quello della scadenza; null se non c'è. */
  const lastDay = task => task.date || of(task);

  /** true se `day` è il suo ultimo giorno, o se è già passato. */
  const isLast = (task, day) => of(task) !== null && of(task) <= day;

  /**
   * Arrivato l'ultimo giorno, un'attività ancora senza data prende quello della scadenza: così è tra quelle di oggi, e dopo in
   * ritardo, in ogni parte di Aura. Rifarlo non cambia altro; senza niente da cambiare restituisce lo stesso elenco.
   */
  function settle(tasks, today) {
    const isDue = task => !task.done && !task.date && of(task) !== null && of(task) <= today;
    return tasks.some(isDue) ? tasks.map(task => (isDue(task) ? { ...task, date: of(task) } : task)) : tasks;
  }

  /**
   * La scadenza che resta a un'attività spostata su `date`. Senza data quella di oggi, o passata, non ha più senso: settle() la
   * rimetterebbe subito lì.
   */
  function keptAt(task, date, today) {
    const day = of(task);
    return date === null && day !== null && day <= today ? null : day;
  }

  /** Le attività da fare che scadono in un giorno senza essere di quel giorno: { 'YYYY-MM-DD': [attività] }. */
  function byDay(tasks) {
    const days = Object.create(null);
    tasks.forEach(task => {
      const day = task.done ? null : of(task);
      if (day === null || day === task.date) return;
      if (!days[day]) days[day] = [];
      days[day].push(task);
    });
    return days;
  }

  /* ---------- Le frasi ---------- */

  /** "oggi", "domani", "venerdì" nei prossimi sei giorni, poi "ven 15 gen" (con l'anno, se non è quello di oggi). */
  function dayWords(day, today) {
    const left = utils.daysBetween(today, day);
    if (left === 0) return 'oggi';
    if (left === 1) return 'domani';
    return left > 1 && left < 7 ? longWeekday.format(utils.parseISODate(day)) : utils.formatShortDate(day, today);
  }

  /** Da quanto è passata, da due giorni in su: "3 giorni", "2 settimane", "4 mesi", "più di un anno". */
  function sinceText(days) {
    if (days < 14) return days + ' giorni';
    if (days < 60) return Math.floor(days / 7) + ' settimane';
    return days < 365 ? Math.floor(days / 30) + ' mesi' : 'più di un anno';
  }

  /** "entro venerdì", "scade oggi", "scaduta ieri", "scaduta da 3 giorni". */
  function dayText(day, today) {
    const left = utils.daysBetween(today, day);
    if (left > 0) return 'entro ' + dayWords(day, today);
    if (left === 0) return 'scade oggi';
    return left === -1 ? 'scaduta ieri' : 'scaduta da ' + sinceText(-left);
  }

  /** Da sola, quando il giorno scelto non è quello: "Scade venerdì", "Scade oggi", "Scaduta ieri"; '' senza scadenza. */
  function aloneText(task, today) {
    const day = of(task);
    if (day === null) return '';
    return day > today ? 'Scade ' + dayWords(day, today) : utils.capitalize(dayText(day, today));
  }

  /**
   * La bandierina sulla card: { text, tone }, o null. `tone`: 'late' se è passata, o se il giorno scelto viene dopo ("scade prima,
   * domenica"); 'soon' da due giorni prima; '' prima. Le parole dicono sempre la stessa cosa del colore. `withTime`: con l'ora,
   * quando è della scadenza ("entro venerdì alle 12:00").
   */
  function chip(task, today, withTime) {
    const day = of(task);
    if (day === null || task.done) return null;
    const left = daysLeft(task, today);
    const after = isAfter(task, today);
    return {
      text: after && left > 0 ? 'scade prima, ' + dayWords(day, today) : dayText(day, today) + (withTime && isTimed(task, today) ? ' alle ' + task.time : ''),
      tone: left < 0 || after ? 'late' : left <= DEADLINE.soon ? 'soon' : ''
    };
  }

  /** Accanto a un giorno già detto: "entro venerdì", o "dopo la scadenza" se viene dopo; '' senza scadenza. */
  const besideText = (task, today) => (of(task) === null ? '' : isAfter(task, today) ? 'dopo la scadenza' : dayText(of(task), today));

  /** Nel foglio e nelle frasi capite: "Nessuna", "Domani", "Ven 15 gen". */
  const label = (day, today) => (day ? utils.capitalize(utils.formatDateLabel(day, today)) : 'Nessuna');

  /** true se `date` viene dopo la scadenza, o se senza data la perde (keptAt()). Una già passata non conta più. */
  function clashes(task, date, today) {
    const day = of(task);
    if (day === null) return false;
    return date === null ? keptAt(task, date, today) === null : date > day && day >= today;
  }

  /**
   * In fondo all'avviso di uno spostamento su `date`: " · scade venerdì" se quel giorno viene dopo la scadenza, o se resta senza data e
   * la scadenza è vicina; " · senza più scadenza" se la perde. '' se non c'è niente da dire.
   */
  function moveNote(task, date, today) {
    const day = of(task);
    const near = day !== null && date === null && day > today && utils.daysBetween(today, day) <= DEADLINE.near;
    if (!near && !clashes(task, date, today)) return '';
    return near || date !== null ? ' · scade ' + dayWords(day, today) : ' · senza più scadenza';
  }

  /** Lo stesso di più attività spostate insieme: "2 scadono prima", "1 senza più scadenza"; '' se non c'è niente da dire. */
  function manyNote(tasks, date, today) {
    const total = tasks.filter(task => clashes(task, date, today)).length;
    if (!total) return '';
    return total + (date === null ? ' senza più scadenza' : total === 1 ? ' scade prima' : ' scadono prima');
  }

  /**
   * In Agenda, nel giorno in cui scade un'attività che si fa in un altro: { title: "Scade: Bollo auto", note: "In programma per
   * lunedì" }; la nota dice quando la si fa.
   */
  function dayRow(task, today) {
    const day = of(task);
    const planned = task.date && task.date >= today ? 'In programma per ' + dayWords(task.date, today) : '';
    return {
      title: (day < today ? 'Scaduta: ' : 'Scade: ') + task.title,
      note: !task.date ? 'Ancora senza un giorno' : !planned ? 'È in ritardo' : planned + (task.date > day ? ', dopo la scadenza' : '')
    };
  }

  /** Di un giorno del calendario, per il lettore di schermo: "scade un'attività", "scadono 2 attività", "è scaduta un'attività". */
  function cellText(count, past) {
    if (count === 1) return (past ? 'è scaduta' : 'scade') + ' un\'attività';
    return (past ? 'sono scadute ' : 'scadono ') + count + ' attività';
  }

  /* ---------- Il foglio ---------- */

  const TEXTS = { what: 'L\'ultimo giorno utile.', hint: 'L\'ultimo giorno utile. «Quando» è il giorno in cui la fai.' };

  /** Sotto «Quando», se il giorno scelto viene dopo la scadenza; '' se va bene, e se è già passata. */
  const lateHint = (date, day, today) => (day && date > day && day >= today ? 'Viene dopo la scadenza, che è ' + dayWords(day, today) + '.' : '');

  /** I giorni pronti: domani, tra una settimana e la fine del mese, quando non è già domani. [{ key, day }] */
  function presets(today) {
    const [year, month] = today.split('-').map(Number);
    const tomorrow = utils.addDays(today, 1);
    const end = count => utils.toISODate(new Date(year, month + count, 0));
    return [
      { key: 'tomorrow', day: tomorrow },
      { key: 'week', day: utils.addDays(today, 7) },
      { key: 'month', day: end(0) > tomorrow ? end(0) : end(1) }
    ];
  }

  Aura.deadline = {
    DEADLINE, of, withDeadline, daysLeft, isTimed, isNear, byDeadline, isAfter, lastDay, isLast, settle, keptAt, byDay, dayWords, dayText, aloneText, chip, besideText, label, moveNote, manyNote, dayRow, cellText, TEXTS, lateHint, presets
  };
})(window.Aura = window.Aura || {});
