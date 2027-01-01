/*
 * Aura Tasks — «Cerca» (P-010, passo 10.2; specifica in docs/cerca.md).
 * Solo funzioni pure, niente DOM: quali attività hanno le parole scritte (nel titolo, nella nota, in un passo o nel nome
 * della loro lista), in che ordine stanno, quando sono, che cosa mettere in evidenza e quale pezzo di nota, quale passo o
 * quale lista mostrare. E così le cose delle liste da spuntare (P-016). Cerca in quello che l'app ha già in memoria: niente
 * rete, e la ricerca non si salva.
 */
(function (Aura) {
  'use strict';

  const { utils, tasks: T, note: N, steps: ST, lists: L, deadline: DL, checklist: CK } = Aura;

  /**
   * - query: caratteri che si scrivono nel campo;
   * - page: risultati per gruppo, prima di «Mostra altre» e a ogni suo tocco; anche le altre volte di una completata;
   * - pieces: pezzi (nota, passi o lista) sotto il titolo di un risultato;
   * - before, after: caratteri della nota prima e dopo la parola trovata.
   */
  const LIMITS = { query: 100, page: 20, pieces: 3, before: 30, after: 60 };

  const TEXTS = {
    noneOne: 'Prova con meno lettere, o con un\'altra parola.',
    noneMany: 'Cerco le attività che hanno tutte le parole: prova con una sola.',
    // Dove si cerca, per chi ha delle liste (P-013, passo 13.2). Per gli altri valgono i testi di index.html
    withLists: {
      hint: 'Titolo, nota, passo o lista',
      label: 'Cerca: titolo, nota, passo o lista',
      intro: 'Cerca nel titolo, nella nota, nei passi e nel nome della lista, tra le attività da fare e quelle completate.',
      introTick: 'Cerca nel titolo, nella nota, nei passi e nel nome della lista, tra le attività da fare, le cose da spuntare e quelle già fatte.'
    },
    // Nel gruppo «Nella guida» (P-017, passo 17.2), a chi chiede che cosa si può fare: la riga che apre la guida dall'inizio
    guide: { title: 'Che cosa sa fare Aura', text: 'Tutte le funzioni, con esempi da provare.' }
  };

  /* ---------- Il testo da confrontare ---------- */

  // Gli apostrofi, tutti uguali: quello della tastiera, quelli delle tastiere dei telefoni, gli accenti usati al suo posto
  const APOSTROPHES = /[‘’ʼ′´`]/g;
  // Quello che NFD stacca da una lettera accentata, e il segno che sceglie il disegno di un'emoji
  const ACCENTS = /[\u0300-\u036f\ufe0e\ufe0f]/g;

  /** Un testo per il confronto: minuscolo, senza accenti e con un apostrofo solo. «Perché l’Aia» → «perche l'aia». */
  function fold(text) {
    return String(text).toLowerCase().normalize('NFD').replace(ACCENTS, '').replace(APOSTROPHES, '\'');
  }

  /** Le parole di quello che si è scritto, pronte per il confronto, ognuna una volta. */
  function wordsOf(query) {
    return Array.from(new Set(fold(String(query).slice(0, LIMITS.query)).split(/\s+/).filter(Boolean)));
  }

  // I testi pronti di ogni attività: si preparano una volta. Un'attività modificata è un oggetto nuovo, quindi si rifanno
  const prepared = new WeakMap();

  /** `title`: il titolo; `all`: titolo, nota e passi, uno per riga (una parola non ha a capo, quindi non ne unisce due). */
  function textsOf(task) {
    let texts = prepared.get(task);
    if (!texts) {
      const title = fold(task.title);
      const rest = [N.of(task)].concat(ST.of(task).map(step => step.title)).filter(Boolean);
      texts = { title, all: rest.length ? title + '\n' + fold(rest.join('\n')) : title };
      prepared.set(task, texts);
    }
    return texts;
  }

  /* ---------- I risultati ---------- */

  /** Per giorno e ora, come nelle liste; poi quelle con una scadenza, e in fondo le altre senza giorno, nell'ordine in cui si vedono. */
  function byDay(a, b) {
    if (a.date && b.date) return T.compareByDate(a, b);
    if (a.date || b.date) return a.date ? -1 : 1;
    return DL.byDeadline(T.compareByPlace)(a, b);
  }

  /**
   * Le attività che hanno tutte le parole di `query`, ognuna nel titolo, nella nota, in un passo o nel nome della loro
   * lista, tra quelle in `lists` (P-013, passo 13.2). Restituisce { words, open, done }: `open` sono quelle da fare, prima
   * quelle con tutte le parole nel titolo e poi le altre, per giorno e ora; `done` le completate, dalla più recente. Senza
   * parole non trova niente. `things` sono le cose delle liste da spuntare (tra tutte, in `items`): prima quelle da
   * prendere, e tra queste quelle con le parole nel nome.
   */
  function find(tasks, query, lists = [], items = []) {
    const words = wordsOf(query);
    const names = new Map(lists.map(list => [list.id, fold(list.name)])); // non in `prepared`: il nome cambia senza l'attività
    const inTitle = [];
    const elsewhere = [];
    const done = [];
    const matches = task => words.length > 0 && words.every(word => textsOf(task).all.includes(word) || (names.get(L.idOf(task)) || '').includes(word));
    const titled = task => words.every(word => textsOf(task).title.includes(word));
    tasks.filter(matches).forEach(task => (task.done ? done : titled(task) ? inTitle : elsewhere).push(task));
    const rank = item => (item.got === null ? 0 : 2) + (titled(item) ? 0 : 1);
    return {
      words,
      open: inTitle.sort(byDay).concat(elsewhere.sort(byDay)),
      things: CK.visible(items).filter(item => names.has(item.list) && matches(item)).sort((a, b) => rank(a) - rank(b) || b.createdAt - a.createdAt),
      done: done.sort((a, b) => (b.completedAt || 0) - (a.completedAt || 0))
    };
  }

  /**
   * Le completate, una riga per attività: chi si ripete ogni giorno, dopo un anno, ne riempirebbe trecento. Restituisce
   * [{ key, task, others }], nell'ordine di `done`: `task` è l'ultima volta, `others` quelle prima, `key` riconosce la riga.
   * Sono la stessa attività se hanno lo stesso titolo; se una parola non è nel titolo, anche la stessa nota e gli stessi
   * passi, perché la riga ne mostra il pezzo. Così vale anche per chi riscrive «Spesa» ogni settimana senza ripeterla.
   */
  function grouped(done, words) {
    const rows = new Map();
    done.forEach(task => {
      const { title, all } = textsOf(task);
      const key = words.every(word => title.includes(word)) ? title : all;
      const row = rows.get(key);
      if (row) row.others.push(task);
      else rows.set(key, { key, task, others: [] });
    });
    return Array.from(rows.values());
  }

  /* ---------- L'evidenza ---------- */

  // Un carattere come si vede: una bandiera (due segni), oppure un segno con i suoi accenti, il colore della pelle e gli
  // altri segni uniti (👩‍💻). L'evidenza lo prende intero, e un pezzo di nota non lo taglia a metà
  const VISIBLE = /[\u{1F1E6}-\u{1F1FF}]{2}|\P{M}(?:\p{M}|[\u{1F3FB}-\u{1F3FF}]|\u200d\P{M})*|\p{M}+/gu;

  // Lettere latine, anche accentate, e segni della scrittura: ognuno si vede da solo e nel confronto resta uno
  const PLAIN = /^[\u0000-\u024f\u2010-\u2027\u20ac]*$/;

  /** Dove stanno le parole in un testo: [{ start, end }], in ordine e senza sovrapposizioni. */
  function ranges(text, words) {
    let folded = '';
    let startOf = at => at; // da un carattere di `folded` a dove comincia, nel testo, quello da cui viene…
    let endOf = at => at + 1; // …e a dove finisce
    if (PLAIN.test(text)) folded = fold(text); // quasi sempre: i posti sono gli stessi, e si fa molto prima
    else {
      const starts = [];
      const ends = [];
      for (const { 0: shown, index } of text.matchAll(VISIBLE)) {
        const part = fold(shown);
        for (let i = 0; i < part.length; i++) {
          starts.push(index);
          ends.push(index + shown.length);
        }
        folded += part;
      }
      startOf = at => starts[at];
      endOf = at => ends[at];
    }
    const found = [];
    words.forEach(word => {
      for (let at = folded.indexOf(word); at >= 0; at = folded.indexOf(word, at + word.length)) {
        found.push({ start: startOf(at), end: endOf(at + word.length - 1) });
      }
    });
    return joined(found, 0);
  }

  /** Gli intervalli in ordine; quelli che si toccano, o distano al massimo `gap` caratteri, diventano uno. */
  function joined(list, gap) {
    const result = [];
    list.slice().sort((a, b) => a.start - b.start || a.end - b.end).forEach(item => {
      const last = result[result.length - 1];
      if (last && item.start <= last.end + gap) last.end = Math.max(last.end, item.end);
      else result.push({ start: item.start, end: item.end });
    });
    return result;
  }

  /** Il testo da `from` a `to`, diviso tra quello da mettere in evidenza e il resto: [{ text, hit }]. */
  function parts(text, words, from = 0, to = text.length) {
    const result = [];
    let at = from;
    ranges(text, words).forEach(({ start, end }) => {
      if (start < from || end > to) return;
      if (start > at) result.push({ text: text.slice(at, start), hit: false });
      result.push({ text: text.slice(start, end), hit: true });
      at = end;
    });
    if (at < to) result.push({ text: text.slice(at, to), hit: false });
    return result;
  }

  /* ---------- Il pezzo di nota, il passo, o la lista ---------- */

  /** La nota su una riga: un a capo diventa uno spazio dopo la punteggiatura, altrimenti « · », con il puntino attaccato alla parola prima. */
  function flat(note) {
    return note.replace(/\s*\n\s*/g, (line, at) => (/[.,;:!?…]/.test(note.charAt(at - 1)) ? ' ' : '\u00a0· '));
  }

  /** L'inizio del carattere che si vede in cui cade `index`: un taglio lì non ne divide nessuno. */
  function wholeAt(text, index) {
    for (const { 0: shown, index: at } of text.matchAll(VISIBLE)) {
      if (at + shown.length > index) return at;
    }
    return text.length;
  }

  /** Il pezzo di testo intorno a una parola trovata, tagliato tra due parole (o dove capita, in un indirizzo lungo). */
  function around(text, range) {
    let start = Math.max(0, range.start - LIMITS.before);
    if (start > 0) {
      const word = text.slice(start - 1, range.start + 1).search(/\s\S/); // lo spazio prima della prima parola intera
      start = word >= 0 ? start + word : wholeAt(text, start);
    }
    let end = Math.min(text.length, range.end + LIMITS.after);
    if (end < text.length) {
      const space = text.slice(range.end, end + 1).search(/\s\S*$/); // l'ultimo spazio
      end = space >= 0 ? range.end + space : wholeAt(text, end);
    }
    return { start, end };
  }

  /** Il pezzo della nota (o i pezzi, con «…» in mezzo) dove stanno le parole `wanted`, con `words` in evidenza. */
  function excerpt(note, words, wanted) {
    const text = flat(note);
    const windows = [];
    wanted.forEach(word => {
      const places = ranges(text, [word]);
      const seen = places.some(place => windows.some(item => place.start >= item.start && place.end <= item.end));
      if (places.length && !seen) windows.push(around(text, places[0]));
    });
    const spans = joined(windows, 3);
    const result = [];
    spans.forEach((span, index) => {
      if (index > 0 || span.start > 0) result.push({ text: (index > 0 ? ' ' : '') + '…\u00a0', hit: false });
      result.push(...parts(text, words, span.start, span.end));
    });
    // Spazi che non vanno a capo: «…» resta accanto alla sua parola, mai da solo su una riga
    if (spans.length && spans[spans.length - 1].end < text.length) result.push({ text: '\u00a0…', hit: false });
    return result;
  }

  /**
   * Dove stanno le parole che nel titolo non ci sono: al massimo 3 pezzi { kind: 'note' | 'step' | 'list', parts }, con il
   * colore della lista in `color`. Prima il posto che ne ha di più; a pari parole la nota, poi i passi in ordine, poi la
   * lista (`list`, o null). Un elenco vuoto se le parole sono tutte nel titolo.
   */
  function pieces(task, words, list = null) {
    const { title } = textsOf(task);
    let missing = words.filter(word => !title.includes(word));
    if (!missing.length) return [];
    const note = N.of(task);
    const places = (note ? [{ kind: 'note', text: note }] : [])
      .concat(ST.of(task).map(step => ({ kind: 'step', text: step.title })))
      .concat(list ? [{ kind: 'list', text: list.name }] : [])
      .map(place => {
        const folded = fold(place.text);
        return { ...place, has: word => folded.includes(word) };
      });
    const count = place => missing.filter(place.has).length;
    const result = [];
    while (result.length < LIMITS.pieces) {
      const best = places.reduce((top, place) => (count(place) > (top ? count(top) : 0) ? place : top), null);
      if (!best) break; // le parole ci sono tutte
      const wanted = missing.filter(best.has);
      const piece = { kind: best.kind, parts: best.kind === 'note' ? excerpt(best.text, words, wanted) : parts(best.text, words) };
      if (best.kind === 'list') piece.color = L.colorOf(list);
      result.push(piece);
      missing = missing.filter(word => !wanted.includes(word));
    }
    return result;
  }

  /* ---------- Le parole della pagina ---------- */

  const lowerFirst = text => text.charAt(0).toLowerCase() + text.slice(1);

  /**
   * Quando è un'attività, adesso `now` (Date): { text, late }. «Oggi · 10:00», «mar 3 nov», «Entro venerdì», «Senza data»,
   * «Completata ieri»; `late` se il giorno o l'ora sono già passati, come sulle card.
   */
  function when(task, now) {
    const today = utils.toISODate(now);
    if (task.done) {
      const day = Number.isFinite(task.completedAt) ? utils.todayISO(task.completedAt) : null;
      return { text: 'Completata' + (day ? ' ' + lowerFirst(utils.formatDateLabel(day, today)) : ''), late: false };
    }
    if (!task.date) return { text: DL.of(task) ? utils.capitalize(DL.dayText(DL.of(task), today)) : 'Senza data', late: false };
    return {
      text: utils.formatDateLabel(task.date, today) + (task.time ? ' · ' + task.time : ''),
      late: task.date < today || T.isTimePassed(task, now)
    };
  }

  const WHERE = { note: 'Nella nota: ', step: 'Nel passo: ', list: 'Nella lista: ' };
  /** Il pezzo com'è letto: senza «…» e senza il punto in fondo. */
  const plainOf = piece => piece.parts.map(part => part.text).join('').replace(/\s*…\s*/g, ' ').replace(/[\s.,;:]+$/, '').trim();

  /**
   * Un risultato, pronto da disegnare: { id, done, title, when, late, pieces, label }. `title` e i `parts` dei pezzi sono
   * [{ text, hit }]; `label` è quello che dice il lettore dello schermo. `times`: quante volte è stata completata (grouped);
   * `list`: la sua lista, se ne ha una.
   */
  function describe(task, words, now, times = 1, list = null) {
    const { text, late } = when(task, now);
    const found = pieces(task, words, list);
    // «Visita, in ritardo, ieri alle 10:00. Nella nota: Portare gli esami»
    const spoken = found.map(piece => '. ' + WHERE[piece.kind] + plainOf(piece));
    // «Oggi · 10:00» → «oggi alle 10:00»; «Completata ieri», più volte → «completata 12 volte, l'ultima ieri»
    const said = times > 1 ? text.replace(/^Completata/, 'completata ' + times + ' volte, l\'ultima') : lowerFirst(text.replace(' · ', ' alle '));
    const label = task.title + ', ' + (late ? 'in ritardo, ' : '') + said + spoken.join('');
    return { id: task.id, done: task.done, title: parts(task.title, words), when: text, late, pieces: found, label };
  }

  /** Una cosa da spuntare, come describe(): al posto del giorno c'è la sua lista, e se è già spuntata. */
  function describeThing(item, words, list) {
    const got = item.got !== null;
    const found = pieces(item, words);
    const label = item.title + ', in ' + list.name + (got ? ', già spuntata' : '') +
      found.map(piece => '. ' + WHERE[piece.kind] + plainOf(piece)).join('');
    return { id: item.id, done: got, title: parts(item.title, words), when: 'In «' + list.name + '»' + (got ? ' · già spuntata' : ''), late: false, pieces: found, label };
  }

  /** Il pulsante di una riga completata più volte: { text, label }. «12 volte», e per il lettore dello schermo che cosa fa. */
  function timesText(count, title) {
    const others = count === 2 ? 'mostra l\'altra' : 'mostra le altre ' + (count - 1);
    return { text: count + ' volte', label: count + ' volte, ' + others + ' di «' + title + '»' };
  }

  /** Quanti risultati, uno per riga, per il lettore dello schermo: «3 da fare, 2 da spuntare, 1 completata»; «Nessun risultato». */
  function countText(open, done, things = 0, guide = 0, deleted = 0) {
    if (!open && !done && !things && !guide && !deleted) return 'Nessun risultato';
    const list = [];
    if (open) list.push(open + ' da fare');
    if (things) list.push(things + ' da spuntare');
    if (done) list.push(done + (done === 1 ? ' completata' : ' completate'));
    if (deleted) list.push(deleted + (deleted === 1 ? ' eliminata' : ' eliminate') + ' di recente');
    if (guide) list.push(guide + ' nella guida');
    return list.join(', ');
  }

  /** Senza risultati: { title, hint }. */
  function noneText(query, words) {
    return {
      title: 'Nessuna attività con «' + String(query).replace(/\s+/g, ' ').trim() + '»',
      hint: words.length > 1 ? TEXTS.noneMany : TEXTS.noneOne
    };
  }

  Aura.search = { LIMITS, TEXTS, fold, wordsOf, find, grouped, ranges, parts, pieces, when, describe, describeThing, timesText, countText, noneText };
})(window.Aura = window.Aura || {});
