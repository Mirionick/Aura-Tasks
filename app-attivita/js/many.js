/*
 * Aura Tasks — più attività insieme (P-014, passo 14.4; specifica in docs/piu-attivita.md): un elenco con un'attività per riga,
 * scritto o incollato. Ogni riga si capisce come una frase (Aura.phrase.parse). Una riga che dice solo il giorno o la lista
 * («Domani», «Casa:») vale per quelle sotto; una che dice solo l'ora o la durata è dell'attività accanto, e una con solo un
 * link di quella sopra. Quello che nessuna dice viene dall'ultima volta (Aura.recall) o dalle scelte del foglio, che sta in
 * js/ui-many.js.
 * Dal passo 15.3 di P-015 rilegge anche quello che scrive «Invia» (js/send.js): la nota e i passi sotto la loro attività, e
 * le righe di «Già fatte:», o «Già spuntate:», che non si aggiungono.
 * Solo funzioni pure, niente DOM.
 */
(function (Aura) {
  'use strict';

  const { utils, repeat: RP, steps: ST, tasks: T, lists: LS, deadline: DL, nlp, phrase: PH, recall: RC } = Aura;

  const MANY = { max: 100 }; // righe alla volta
  const BLANK = { title: '', duration: String(T.DEFAULTS.duration), energy: T.DEFAULTS.energy, date: '', time: '', repeat: null, deadline: '', alerts: 1, lead: null };

  /* ---------- Le righe ---------- */

  // Quello che sta davanti a una riga e non dice niente: la citazione di un'email, chi ha scritto un messaggio («[10:15,
  // 20/12/2026] Luca: »), i pallini, le caselle e le spunte, i numeri e le lettere di un elenco
  const QUOTE = /^(?:>\s*)+/;
  const SENDER = /^\[\d[\d:./, ]{5,22}\]\s*[^:]{1,60}:\s+/;
  const TICKED = /^(?:[-–—*•·]\s*)?\[[xX✓✔]\]\s*/;
  const MARKS = /^(?:(?:[-–—](?!\d)|[*•·◦‣▪▫●○■□▶►▸➤→✓✔✅☑☐]\ufe0f?|\[\s?\])\s*)+/;
  const NUMBER = /^(?:(?:\(?\d{1,2}[.)]\)?|[a-zA-Z]\))\s+(?=\S)|\d{1,2}\s?[-–]\s+(?=\D))/;
  const HASHES = /^#{1,4}\s+/; // «## Casa», un titolo in Markdown; «#casa» è una lista
  const STRONG = /(^|[\s(])(\*{1,2}|_{1,2})([^*_\s](?:[^*_]*[^*_\s])?)\2(?=$|[\s:;,.!?)])/g; // «*Lunedì*», in grassetto in un messaggio
  const COLON = /\s*[:：]\s*$/;
  const BOX = /^(?:[-–—*•·]\s*)?(?:\[[ xX✓✔]?\]|[☐☑☒□]\ufe0f?)/; // una casella; CHECKED, già spuntata
  const CHECKED = /^(?:[-–—*•·]\s*)?(?:\[[xX✓✔]\]|[☑☒])/;
  const NOTE = /^not[ae]\s*[:：]\s*(?=\S)/i; // «Nota: portare gli esami»
  const ALL_DONE = /(?:^|[\s,])gi[aà] (?:fatt|spuntat)[aeio]$/i; // «Già fatte:», «Spesa, già fatte:», «Già spuntate:»

  const hasWords = text => /[\p{L}\p{N}\p{Extended_Pictographic}]/u.test(text);

  /** Un testo incollato con i soli «a capo» di un campo: le righe si contano come lì. */
  const tidy = text => String(text == null ? '' : text).replace(/\r\n?|[\u000b\u000c\u0085\u2028\u2029]/g, '\n');

  /**
   * Le righe con delle parole: { at, text, headed, ticked, … }. `at` è il numero della riga nel testo, da 0; `text` è senza
   * pallini, numeri e i due punti in fondo; `headed` se ha i due punti in fondo o è un titolo in Markdown; `ticked` se nel suo
   * elenco è già spuntata («[x] Latte») o sta nell'elenco sotto «Già fatte:» (`closing`, quel titolo). Per capire di chi è:
   * `indent`, quanto è rientrata; `bare`, senza niente davanti; `box`, 'open' o 'done' se è una casella; `raw`, com'è scritta.
   */
  function lines(text) {
    const found = [];
    let closed = -1; // l'ultima riga di «Già fatte:»
    tidy(text).split('\n').forEach((row, at) => {
      const quoted = row.replace(/^\s*(?:>\s?)+/, '');
      const said = row.replace(/\s+/g, ' ').trim().replace(QUOTE, '').replace(SENDER, '').replace(STRONG, '$1$3');
      const item = said.replace(TICKED, '').replace(MARKS, '').replace(NUMBER, '');
      const words = item.replace(HASHES, '').replace(COLON, '');
      if (!hasWords(words)) return;
      const headed = words !== item;
      const bare = item === said;
      const closing = headed && ALL_DONE.test(words);
      const done = !headed && !bare && closed === at - 1 && closed !== -1;
      if (closing || done) closed = at;
      found.push({
        at, text: words, headed, ticked: done || TICKED.test(said), closing,
        indent: quoted.length - quoted.trimStart().length, bare, box: BOX.test(said) ? (CHECKED.test(said) ? 'done' : 'open') : null, raw: quoted.trim()
      });
    });
    return found;
  }

  /* ---------- Le righe che sono di quella sopra ---------- */

  const saysNote = row => NOTE.test(row.raw.replace(MARKS, ''));

  /**
   * Le righe divise in blocchi, { row, notes, steps, end }: sotto una riga, la sua nota («Nota: …», e le righe rientrate che la
   * continuano) e i suoi passi, le caselle più rientrate di lei. Così le scrive «Invia», e così le copiano altre app. `end` è
   * l'ultima riga del blocco.
   */
  function blocks(rows) {
    const found = [];
    rows.forEach(row => {
      const last = found[found.length - 1];
      const deeper = Boolean(last) && !last.row.headed && row.indent > last.row.indent;
      const next = Boolean(last) && !last.row.headed && row.at === last.end + 1;
      const continues = next && deeper && last.notes.length > 0 && last.notes[last.notes.length - 1].at === last.end;
      if (deeper && row.box) last.steps.push(row);
      else if (continues || (next && saysNote(row) && (row.bare || deeper))) last.notes.push(row);
      else found.push({ row, notes: [], steps: [], end: row.at });
      found[found.length - 1].end = row.at;
    });
    return found;
  }

  /**
   * Quello che sta sotto una riga: { lines, note, steps }, i numeri di quelle righe, le righe della nota e i passi, per
   * Aura.tasks.validateInput. Quello che in un passo non ci sta va nella nota.
   */
  function partsOf({ notes, steps }) {
    const kept = steps.filter((row, i) => i < ST.LIMITS.dataMax);
    const long = kept.filter(row => row.text.length > ST.LIMITS.titleMax).concat(steps.slice(kept.length));
    return {
      lines: notes.concat(steps).map(row => row.at),
      note: notes.map((row, i) => (i ? row.raw : row.raw.replace(MARKS, '').replace(NOTE, ''))).concat(long.map(row => row.text)),
      steps: kept.map(row => ({ title: row.text, done: row.box === 'done' }))
    };
  }

  /* ---------- I titoli: una riga che vale per quelle sotto ---------- */

  /** Le parole di un titolo, senza segni né emoji: «🛒 Spesa:» è «spesa». */
  const plain = text => RC.key(text).replace(/\p{Extended_Pictographic}/gu, ' ').replace(/\s+/g, ' ').trim();
  const LIST_LINE = /^(?:la )?lista (?:(?:di|del|della|dei|delle|dell|per|per la|per il) )?/;
  const TO_DO = /^(?:(?:(?:la )?lista )?(?:(?:le|delle|di) )?(?:cose |attivita |impegni ))?(?:da fare|to ?do)$/;

  /** La lista che si chiama proprio come questo titolo, o null: «Casa:», «🏠 Casa». */
  function listNamed(lists, title) {
    const name = plain(title);
    return (name && lists.find(list => plain(list.name) === name)) || null;
  }

  /** «Lista Casa», «Lista della spesa»: Aura.nlp ne lascia le parole nel titolo, perché da sola è lei la cosa da fare. */
  function saysOnlyList(said, lists) {
    const title = plain(said.title);
    return Boolean(said.list) && LIST_LINE.test(title) && title.replace(LIST_LINE, '') === plain(LS.find(lists, said.list).name);
  }

  /** Quello che un titolo dà alle righe sotto; l'ora solo se la dice («Stasera» è il giorno: non tutte alle 20:00). */
  function given(said, timeSaid, list) {
    const { date, repeat, deadline, duration, energy, alert } = said;
    return { date, time: timeSaid ? said.time : null, repeat, deadline, duration, energy, alert, list: list ? list.id : said.list };
  }

  const kindsOf = gives => {
    const kinds = [(gives.date || gives.repeat || gives.deadline) && 'day', gives.list && 'list'].filter(Boolean);
    return kinds.length ? kinds : ['other'];
  };

  /**
   * I titoli che valgono da qui in giù. Uno dopo l'altro si sommano («Domani», poi «Casa:»). Dopo un'attività (`used`) uno
   * nuovo prende il posto di quello dello stesso tipo e di quelli che gli stavano sotto («Lavoro:» quello di «Casa:», sempre per
   * domani); se non ce n'è uno, ricomincia da capo.
   */
  function nest(stack, title, used) {
    if (!used) return stack.concat(title);
    const at = stack.findIndex(other => other.kinds.some(kind => title.kinds.includes(kind)));
    return (at === -1 ? [] : stack.slice(0, at)).concat(title);
  }

  /** Quello che dicono insieme: il più vicino vale di più, e un giorno nuovo porta via l'ora e la ripetizione di prima. */
  function together(stack) {
    return stack.reduce((all, { gives }) => {
      const next = gives.date ? { ...all, time: null, repeat: null } : { ...all };
      Object.keys(gives).forEach(key => { if (gives[key]) next[key] = gives[key]; });
      return next;
    }, {});
  }

  /* ---------- Che cosa dice una riga ---------- */

  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const SAID = ['duration', 'energy', 'date', 'time', 'repeat', 'deadline', 'alert', 'list'];

  /**
   * Una riga: { kind, said, dated, gives }. `kind` è 'task', 'title' (vale per quelle sotto), 'detail' (dice solo l'ora, la
   * durata, l'energia o l'avviso: è dell'attività accanto) o 'link' (non ha altre parole: è di quella sopra, o un'attività).
   * `dated` se dice lei il giorno, o una ripetizione. `follows` se dopo ce ne sono altre: i due punti in fondo all'ultima, da
   * soli, non bastano a farne un titolo.
   */
  function look(row, follows, { now, today, chosen, lists }) {
    const said = PH.parse(row.text, now, { today, chosen, lists });
    const words = PH.wordsOf(row.text); // in un indirizzo «2026/12/20» non è un giorno
    if (!hasWords(words)) return { kind: 'link', said, dated: false };
    const { timeSaid, dateSaid } = nlp.parseDetails(words, now, { chosen, lists });
    if (!hasWords(said.title)) {
      const day = !timeSaid && Boolean(said.date || said.repeat || said.deadline || said.list);
      return { kind: row.headed || day ? 'title' : 'detail', said, gives: given(said, timeSaid, null) };
    }
    const list = row.headed ? listNamed(lists, said.title) : null;
    const title = list || row.closing || (follows && (row.headed || saysOnlyList(said, lists) || TO_DO.test(plain(said.title))));
    return title ? { kind: 'title', said, gives: given(said, timeSaid, list) } : { kind: 'task', said, dated: dateSaid || Boolean(said.repeat) };
  }

  /**
   * Un'attività con accanto una riga che dice solo l'ora o la durata («Dentista», poi «martedì alle 15»), o solo un link. Le due
   * si leggono insieme, e vanno bene se il titolo resta quello e nessuna delle due perde quello che diceva; altrimenti null.
   */
  function join(first, second, title, context) {
    const text = first.text + ' ' + second.text;
    const said = PH.parse(text, context.now, context);
    const alone = [first, second].map(row => nlp.parseDetails(PH.wordsOf(row.text), context.now, context));
    const kept = alone.every(own => SAID.every(key => !own[key] || (key === 'date' && !own.dateSaid) || same(own[key], said[key])));
    return kept && said.title === title ? { text, said, dated: alone.some(own => own.dateSaid || own.repeat) } : null;
  }

  /* ---------- L'elenco ---------- */

  /**
   * I campi di un'attività, per Aura.tasks.validateInput: quello che dice la sua riga, poi i titoli sopra, l'ultima volta e
   * le scelte del foglio (`day` e `list`); `parts` è quello che c'è sotto di lei (partsOf()). Restituisce { value, last }:
   * `last` se l'ultima volta ha dato qualcosa.
   */
  function fill({ said, dated }, above, parts, { day, list, lists, tasks, today }) {
    let fields = PH.over({ ...BLANK, date: day || '' }, above);
    if (dated) fields = { ...fields, date: '', time: '', repeat: null }; // il quando lo dice lei
    fields = PH.over(fields, said);
    if (fields.repeat && fields.date) fields.date = RP.onOrAfter(fields.repeat, fields.date); // «Ogni giovedì», e le 8 di oggi sono passate
    const chosen = said.list || above.list || list || null;
    const before = RC.find(tasks, said.title);
    const values = before ? RC.details(before, lists, {
      duration: Boolean(said.duration || above.duration), energy: Boolean(said.energy || above.energy), list: Boolean(chosen)
    }) : {};
    const last = Boolean(before) && RC.line(before, values, T.DEFAULTS, { lists, today }) !== '';
    const note = [said.note].concat(parts.note).filter(Boolean).join('\n');
    const steps = parts.steps.length ? parts.steps : undefined;
    const { value } = T.validateInput({ ...fields, list: chosen || undefined, note: note || undefined, steps, ...values });
    return { value, last };
  }

  /**
   * L'elenco capito. `now` (Date), il giorno e la lista scelti nel foglio (`day`, `list`: l'id), le liste e le attività che ci
   * sono. `memory` (Map) tiene le frasi già lette finché non cambiano il giorno di oggi e le liste: scrivendo se ne rilegge una.
   * Restituisce { rows, count, last, ticked, over }:
   * - `rows`: { kind: 'task', lines, value, said, last }, { kind: 'title', lines, text, gives } e { kind: 'lost', lines, text },
   *   una riga che dice solo l'ora e non ha un'attività accanto. `lines` sono i numeri delle righe nel testo;
   * - `count`: quante attività sono; `last`: per quante vale l'ultima volta; `ticked`: quante righe erano già spuntate;
   * - `over`: quante righe ci sono oltre le 100. Allora non si aggiunge niente, e si leggono le prime.
   */
  function read(text, { now, day = null, list = null, lists = [], tasks = [] }, memory = new Map()) {
    const today = utils.todayISO(now);
    const rows = [];
    const base = { day, list, lists, tasks, today };
    let stack = [];
    let used = false; // sotto l'ultimo titolo c'è già un'attività
    let loose = null; // una riga che dice solo l'ora, e che sopra non trova di chi è: è della prossima
    const lose = () => {
      if (loose) rows.push({ kind: 'lost', lines: [loose.at], text: loose.text });
      loose = null;
    };
    const recall = (key, make) => {
      if (!memory.has(key)) memory.set(key, make());
      return memory.get(key);
    };

    let ticked = 0;
    let size = 0; // le righe che contano, con quelle della nota e dei passi
    const queue = blocks(lines(text)).filter(({ row, notes, steps }) => {
      if (row.ticked) ticked += 1;
      else size += 1 + notes.length + steps.length;
      return !row.ticked && size <= MANY.max;
    });

    /** Mette una riga al suo posto. true se è un'attività, e allora ha preso anche quello che c'è sotto (`parts`). */
    const put = (row, parts, follows) => {
      const above = together(stack);
      const context = { now, today, chosen: above.date || day || null, lists };
      const joined = (first, second, title) => recall(JSON.stringify(['+', first.text, second.text, context.chosen]), () => join(first, second, title, context));
      const seen = recall(JSON.stringify([row.text, row.headed, follows, context.chosen]), () => look(row, follows, context));

      if (seen.kind === 'title') {
        lose();
        stack = nest(stack, { gives: seen.gives, kinds: kindsOf(seen.gives) }, used);
        used = false;
        rows.push({ kind: 'title', lines: [row.at], text: utils.capitalize(row.text), gives: seen.gives });
        return false;
      }
      const link = seen.kind === 'link';
      const task = (words, own, from, onlyLink, under) => (
        { kind: 'task', lines: from, text: words, said: own.said, onlyLink, parts: under, ...fill(own, above, under, base) }
      );
      const from = [row.at].concat(parts.lines);
      if (link || seen.kind === 'detail') {
        const other = rows[rows.length - 1];
        const near = !loose && other && other.kind === 'task' && !(link && other.onlyLink); // due link di fila sono due attività
        const both = near ? joined(other, row, other.said.title) : null;
        if (both) {
          const under = { note: other.parts.note.concat(parts.note), steps: other.parts.steps.concat(parts.steps) }; // «Venerdì alle 15», e sotto la nota
          rows[rows.length - 1] = task(both.text, both, other.lines.concat(from), other.onlyLink, under);
          return true;
        }
        if (!link) {
          lose();
          loose = row;
          return false;
        }
      }
      const both = loose ? joined(loose, row, seen.said.title) : null;
      const lead = both ? [loose.at] : [];
      if (both) loose = null;
      lose();
      rows.push(task(both ? both.text : row.text, both || seen, lead.concat(from), link, parts));
      used = true;
      return true;
    };

    while (queue.length) {
      const block = queue.shift();
      const inside = block.notes.concat(block.steps).sort((one, other) => one.at - other.at);
      if (put(block.row, partsOf(block), inside.length + queue.length > 0)) continue;
      // «Domani», con sotto delle caselle: non sono passi di niente, ma attività
      const free = inside.filter(row => !row.ticked);
      ticked += inside.length - free.length;
      queue.unshift(...free.map(row => ({ row, notes: [], steps: [] })));
    }
    lose();

    const found = rows.filter(row => row.kind === 'task');
    return { rows, count: found.length, last: found.filter(row => row.last).length, ticked, over: Math.max(0, size - MANY.max) };
  }

  /** Le attività di un elenco letto, nell'ordine in cui sono scritte: ognuna nasce un millesimo dopo quella sopra. */
  function create({ rows }, now) {
    return rows.filter(row => row.kind === 'task').map((row, i) => T.createTask(row.value, now + i));
  }

  /**
   * true se un testo incollato in un campo di una riga è un elenco. Non lo è una frase, e non lo sono due righe che dicono
   * un'attività sola («Dentista», e sotto «martedì alle 15»); lo è se sotto ci sono la sua nota o i suoi passi, che in una riga
   * finirebbero nel titolo. `options` sono quelle di read().
   */
  function isList(text, options) {
    if (lines(text).length < 2) return false;
    const { rows, ticked } = read(text, options);
    return rows.length + ticked > 1 || rows.some(({ parts }) => Boolean(parts) && parts.note.length + parts.steps.length > 0);
  }

  /* ---------- Il testo del campo ---------- */

  /** Lo stesso testo in una riga, come lo incollerebbe il browser in un campo che ne ha una sola. */
  const inline = text => tidy(text).split('\n').map(row => row.trim()).filter(Boolean).join(' ');

  /** Il numero della riga in cui cade una posizione del testo, da 0. */
  const lineAt = (text, position) => text.slice(0, position).split('\n').length - 1;

  /** Dove comincia e dove finisce una riga: { start, end }. */
  function bounds(text, line) {
    const rows = text.split('\n');
    const start = rows.slice(0, line).reduce((sum, row) => sum + row.length + 1, 0);
    return { start, end: start + (rows[line] || '').length };
  }

  /** Il testo senza queste righe (i loro numeri): { text, gone }, dove `gone` serve a rimetterle con back(). */
  function without(text, numbers) {
    const rows = text.split('\n');
    return { text: rows.filter((row, at) => !numbers.includes(at)).join('\n'), gone: numbers.map(at => ({ at, row: rows[at] })) };
  }

  /** «Annulla»: ogni riga tolta torna al suo posto, anche se intanto il testo è cambiato. */
  function back(text, gone) {
    const rows = text ? text.split('\n') : [];
    gone.forEach(({ at, row }) => rows.splice(Math.min(at, rows.length), 0, row));
    return rows.join('\n');
  }

  /* ---------- Le parole ---------- */

  const NO_TIME = 'per l\'avviso scrivi l\'ora'; // senza, un avviso chiesto si perderebbe

  /**
   * Come sarà un'attività (una riga di read()), sotto il suo titolo: { when, more, list, missing }. "Domani alle 15:00",
   * "Entro venerdì" o "Senza data"; la scadenza, se c'è anche il giorno, la ripetizione, la durata, l'energia se non è media, l'avviso, i passi e la nota; la lista, o null; che cosa
   * manca perché valga tutto quello che dice, o ''.
   */
  function details({ value, said }, { today, lists }) {
    const { date, time, repeat, deadline, duration, energy, lead = null, alerts = 1, note, steps = [] } = value;
    const hour = time ? ' alle ' + time : '';
    const due = deadline ? DL.dayText(deadline, today) : '';
    const onlyDue = Boolean(due) && (!date || (Boolean(time) && date === deadline)); // «entro venerdì», o «entro venerdì alle 12»
    return {
      when: onlyDue ? utils.capitalize(due) + hour : date ? utils.formatDateLabel(date, today) + hour : 'Senza data',
      more: [
        !onlyDue && due,
        repeat && RP.label(repeat, today).toLowerCase(),
        utils.formatDuration(duration),
        energy !== T.DEFAULTS.energy && 'energia ' + T.ENERGY[energy].label.toLowerCase(),
        (lead !== null || alerts > 1) && Aura.reminders.alertText({ lead, alerts }),
        steps.length > 0 && (steps.length === 1 ? 'un passo' : steps.length + ' passi'),
        note && 'con la nota'
      ].filter(Boolean),
      list: value.list ? LS.find(lists, value.list) : null,
      missing: said.alert && said.alert.lead !== T.NO_ALERT && !time ? utils.capitalize(NO_TIME) : ''
    };
  }

  /** Sotto il campo, per la riga che si sta scrivendo (`at`, il suo numero): che cosa ha capito Aura, o '' per una vuota. */
  function hint({ rows }, at, { today, lists }) {
    const row = rows.find(item => item.lines.includes(at));
    if (!row) return '';
    if (row.kind === 'lost') return 'Scrivi anche che cosa devi fare.';
    if (row.kind === 'task') return PH.summary(row.said, { today, lists, untimed: row.value.time ? '' : NO_TIME });
    const gives = PH.summary({ ...row.gives, links: 0 }, { today, lists, untimed: row.gives.time ? '' : 'avviso' });
    return gives.startsWith('Capito: ') ? 'Per le righe sotto: ' + gives.slice(8) : 'È un titolo: non la aggiungo.';
  }

  /** Sotto il campo quando la riga è vuota: "Fin qui 3 attività."; con il telefono, l'elenco capito sta sotto la tastiera. */
  const countText = count => (!count ? '' : 'Fin qui ' + (count === 1 ? 'un\'attività.' : count + ' attività.'));

  /** Il pulsante in fondo: «Aggiungi 5 attività». */
  const submitText = count => (count > 1 ? 'Aggiungi ' + count + ' attività' : 'Aggiungi attività');

  const overText = over => 'Al massimo ' + MANY.max + ' righe alla volta: ' + (over === 1 ? 'togline una.' : 'togline ' + over + '.');

  /** "2 righe sono già fatte: non le aggiungo."; '' se non ce n'è. */
  const tickedText = count => (!count ? '' : count === 1 ? 'Una riga è già fatta: non la aggiungo.' : count + ' righe sono già fatte: non le aggiungo.');

  /** "Durata, energia e lista dell'ultima volta, per 2 titoli già usati."; '' se non ce n'è. */
  const lastText = count => (!count ? '' : 'Durata, energia e lista dell\'ultima volta, per ' + (count === 1 ? 'un titolo già usato.' : count + ' titoli già usati.'));

  /**
   * L'avviso dopo averle aggiunte. `places`: dove è finita ognuna di quelle che da qui non si vedono («in Agenda», «in
   * «Casa»»). "Aggiunte 5 attività", "Aggiunte 5 attività in Agenda", "Aggiunte 5 attività · 3 in Agenda".
   */
  function addedText(count, places) {
    const text = count === 1 ? 'Attività aggiunta' : 'Aggiunte ' + count + ' attività';
    const counts = new Map();
    places.forEach(place => counts.set(place, (counts.get(place) || 0) + 1));
    if (!counts.size) return text;
    if (counts.size === 1 && places.length === count) return text + ' ' + places[0];
    if (counts.size > 2) return text + ' · ' + places.length + ' in altre schede o liste';
    return text + ' · ' + Array.from(counts, ([place, number]) => number + ' ' + place).join(', ');
  }

  Aura.many = {
    MANY, tidy, lines, read, create, isList, inline, lineAt, bounds, without, back,
    details, hint, countText, submitText, overText, tickedText, lastText, addedText
  };
})(window.Aura = window.Aura || {});
