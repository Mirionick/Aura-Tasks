/*
 * Aura Tasks — la frase, o il testo condiviso da un'altra app, che riempie il foglio «Nuova attività» (P-010, passo 10.4;
 * specifica in docs/condividi.md). Giorno, ora, durata, energia e lista li capisce Aura.nlp; qui i link e i testi lunghi, che
 * nel titolo non ci stanno, vanno nella nota (Aura.note).
 * Funzioni pure: niente DOM, niente localStorage, niente rete (un link non si visita: il suo titolo lo dà chi condivide).
 */
(function (Aura) {
  'use strict';

  const { utils, note: NT, repeat: RP, tasks: T, lists: LS, deadline: DL, nlp, spoken: SP } = Aura;

  const TITLE_MAX = T.LIMITS.titleMax;
  const TEXT_MAX = 20000; // di un testo condiviso si guarda l'inizio: in una nota ci stanno mille caratteri
  const FIRST_ROWS = 5;   // tra quante righe si cerca quella che fa da titolo
  // Quello che il foglio dice sotto la nota, prima di salvare, quando non ci sta tutto
  const TEXTS = {
    cut: 'Il testo è più lungo di una nota: qui ce n\'è solo l\'inizio.',
    link: 'Il link non ci sta nella nota.',
    links: 'Nella nota non ci stanno tutti i link.'
  };
  // Gli esempi nel campo vuoto, corti quanto il primo: fanno vedere che cosa si può dire (P-011, passo 11.1)
  const EXAMPLES = ['domani alle 10 dentista', 'tra un\'ora lavatrice', 'venerdì sera cinema', 'ogni lunedì palestra',
    'alle 8 e mezza treno', 'bolletta entro venerdì', 'dalle 15 alle 16 corso'];
  // … e, per chi ha una lista pronta, uno con la sua (P-013, passo 13.3); la «Spesa» da spuntare si dice più in breve (P-016)
  const LIST_EXAMPLES = [['Spesa', 'latte'], ['Lavoro', 'email'], ['Studio', 'ripasso'], ['Casa', 'bolletta']];
  const TICK_EXAMPLE = 'latte e pane nella spesa';

  const MARK = '\u0001'; // al posto di un indirizzo tolto: in un testo ripulito (Aura.note.tidy) non c'è mai
  const SIGNS = '[-–—|•·:,;>→]';
  const oneLine = text => text.replace(/\s+/g, ' ').trim();
  const hasWords = text => /[\p{L}\p{N}\p{Extended_Pictographic}]/u.test(text);
  const textsOf = found => NT.distinct(found).map(link => link.text);

  /** Il testo ripulito, al massimo TEXT_MAX caratteri; '' per un valore che non è un testo. */
  function read(value) {
    return typeof value === 'string' ? NT.tidy(NT.cut(value, TEXT_MAX)) : '';
  }

  /**
   * Il testo senza questi indirizzi (di Aura.note.addresses). Vanno via anche le parentesi e le virgolette rimaste vuote e i
   * segni che legavano l'indirizzo alla frase: «Titolo - https://…» → «Titolo», «leggi (https://…), poi scrivi» → «leggi,
   * poi scrivi», «guarda il video su https://…» → «guarda il video».
   */
  function without(text, found) {
    if (!found.length) return text;
    let out = '';
    let from = 0;
    found.forEach(({ start, end }) => {
      out += text.slice(from, start) + MARK;
      from = end;
    });
    out += text.slice(from);
    return out
      .replace(new RegExp('[(\\[<«“"\']\\s*' + MARK + '[\\s' + MARK + ']*[)\\]>»”"\']', 'g'), MARK)
      .replace(new RegExp('(?:^|\\s)' + SIGNS + '+[^\\S\\n]*' + MARK, 'g'), ' ' + MARK) // «Titolo - https://…»
      .replace(new RegExp('[:,;]+[^\\S\\n]*' + MARK, 'g'), MARK) // «vedi qui: https://…»
      .replace(new RegExp('^(\\s*' + MARK + ')+\\s*' + SIGNS + '+(?=\\s)'), '') // «https://… - Titolo»
      .replace(new RegExp('\\ssu\\s+' + MARK + '(?=\\s*$)', 'i'), '')
      .replace(new RegExp(MARK, 'g'), ' ')
      .replace(/[^\S\n]+(?=[,;:.!?)\]»”])/g, '')
      .replace(/[^\S\n]{2,}/g, ' ');
  }

  /** Le parole del testo su una riga sola, senza gli indirizzi. */
  const wordsOf = text => oneLine(without(text, NT.addresses(text)));

  /** Un titolo che ci sta nei 120 caratteri: fino all'ultima parola intera, con «…». */
  const shorten = title => NT.shorten(title, TITLE_MAX);

  /**
   * Un testo che sta in `room` caratteri. Se è più lungo ne resta l'inizio, fino all'ultima parola intera, con «…», e sotto i
   * link che stavano più avanti, uno per riga: si accorcia il testo, mai un link. Un link che da solo non ci sta resta fuori.
   * Restituisce { text, cut }: `cut` è true se manca un pezzo del testo (i link che mancano li conta intoNote).
   */
  function fit(text, room) {
    if (text.length <= room) return { text, cut: false };
    let rest = text;
    let found = NT.addresses(rest);
    if (found.some(link => link.text.length > room)) {
      rest = NT.tidy(without(rest, found.filter(link => link.text.length > room)));
      if (rest.length <= room || !rest) return { text: rest, cut: false };
      found = NT.addresses(rest);
    }
    found = NT.distinct(found);
    const last = found.filter(link => link.end > room); // da qui in poi l'inizio non arriva mai
    const reserved = last.reduce((sum, link) => sum + link.text.length + 1, 0);
    for (let end = Math.max(0, room - reserved); end > 0; end--) {
      if (!/\s/.test(rest.charAt(end))) continue; // in mezzo a una parola, o a un link
      const start = rest.slice(0, end).trimEnd();
      if (!start) break;
      const onLink = found.some(link => link.end === start.length);
      const head = onLink ? start + ' …' : start.replace(/[\s,;:.–—-]+$/, '') + '…';
      const out = [head].concat(found.filter(link => link.end > start.length).map(link => link.text)).join('\n');
      if (out.length <= room) return { text: out, cut: true };
    }
    if (!found.length) return { text: room > 1 ? NT.cut(rest, room - 1) + '…' : '', cut: true };
    // Nemmeno i soli link ci stanno tutti: i primi che ci stanno, interi
    const lines = [];
    found.forEach(link => {
      if (lines.concat(link.text).join('\n').length <= room) lines.push(link.text);
    });
    return { text: lines.join('\n'), cut: hasWords(wordsOf(rest)) };
  }

  /**
   * La nota che c'era già nel foglio (`base`, che non si tocca) con sotto queste righe. `found` sono gli indirizzi del testo
   * arrivato. Restituisce { note, added, links, left }: tutta la nota, la parte aggiunta com'è entrata, quanti di quegli
   * indirizzi ci sono, e la frase da mostrare se non ci sta tutto ('' se ci sta).
   */
  function intoNote(base, lines, found) {
    const before = NT.clean(base);
    const fitted = fit(lines.filter(Boolean).join('\n'), NT.LIMITS.max - (before ? before.length + 1 : 0));
    const note = [before, fitted.text].filter(Boolean).join('\n');
    const there = new Set(NT.addresses(note).map(link => link.href));
    const all = NT.distinct(found);
    const links = all.filter(link => there.has(link.href)).length;
    const missing = links === all.length ? '' : all.length === 1 ? TEXTS.link : TEXTS.links;
    return { note, added: fitted.text, links, left: [fitted.cut && TEXTS.cut, missing].filter(Boolean).join(' ') };
  }

  /** Quelli di `found` che in questo testo non ci sono ancora. */
  function missingFrom(text, found) {
    const there = new Set(NT.addresses(text).map(link => link.href));
    return found.filter(link => !there.has(link.href));
  }

  /** true se nel testo c'è un indirizzo web: una frase di Siri o di Claude così si apre nel foglio, non va all'IA. */
  function hasLink(text) {
    return NT.addresses(read(text)).length > 0;
  }

  /**
   * Una frase, su una riga: quella scritta nel foglio, di Siri, di Claude, di un link «?add=» o condivisa. È capita da
   * Aura.nlp.parseTaskText, con in più:
   * - gli indirizzi web escono dal titolo e vanno nella nota. Se non resta altro, il titolo è «Link di ilpost.it»;
   * - un titolo oltre i 120 caratteri si accorcia, e nella nota va la frase intera (`whole`);
   * - con una lista da spuntare, «latte e pane nella spesa» e «comprare il latte» dicono la lista (Aura.spoken.explicit).
   * `now` è quando la frase è stata detta: una di Siri può essere di ieri (P-011, passo 11.1), e allora `today`, il giorno di
   * adesso, è quello da cui comincia una ripetizione. `note` è la nota che c'è già nel foglio, `chosen` il giorno già scelto,
   * `lists` le liste che ci sono.
   * Restituisce { title, duration, energy, date, time, repeat, deadline, alert, list, whole, note, added, links, left }: le
   * ultime quattro sono quelle di intoNote.
   */
  function parse(text, now, { note = '', today = null, chosen = null, lists = [] } = {}) {
    const said = oneLine(read(text));
    const found = NT.addresses(said);
    const parsed = nlp.parseTaskText(SP.explicit(oneLine(without(said, found)), lists, now), now, { chosen, lists });
    const title = found.length && !hasWords(parsed.title) ? 'Link di ' + found[0].site : parsed.title;
    const date = parsed.repeat && today && parsed.date < today ? RP.onOrAfter(parsed.repeat, today) : parsed.date;
    const whole = title.length > TITLE_MAX;
    const lines = whole ? [said] : textsOf(missingFrom(note, found));
    return { ...parsed, date, title: shorten(title), whole, ...intoNote(note, lines, found) };
  }

  /** I campi del foglio (stringhe, come in Aura.tasks.validateInput) con sopra quello che dice una frase: solo dove dice qualcosa. */
  function over(fields, said) {
    const next = { ...fields };
    if (said.title) next.title = said.title;
    if (said.duration) next.duration = String(said.duration);
    if (said.energy) next.energy = said.energy;
    if (said.date) next.date = said.date;
    if (said.time) next.time = said.time;
    if (said.repeat) next.repeat = said.repeat;
    if (said.deadline) {
      next.deadline = said.deadline;
      if (!said.date && next.date > said.deadline) next.date = ''; // scritta nell'Agenda, su un giorno più avanti
    }
    if (said.alert && said.alert.lead !== null) next.lead = said.alert.lead;
    if (said.alert && said.alert.alerts) next.alerts = said.alert.alerts;
    return next;
  }

  /**
   * "Capito: Domani · alle 10:00 · 30 min · energia alta · lista «Lavoro» · link nella nota": che cosa dice una frase, sotto il
   * suo campo. `untimed` sta al posto dell'avviso quando manca l'ora, che gli serve ('' se c'è); a «senza avviso» no. Più cose
   * da spuntare hanno i loro nomi: "Capito: 3 cose nella lista «Spesa»: Latte, Pane e Uova".
   */
  function summary(said, { today, lists = [], untimed = '' }) {
    const parts = [];
    const timed = Boolean(said.deadline && said.time) && said.date === said.deadline; // «entro venerdì alle 12»: l'ora è della scadenza
    if (said.date && !timed) parts.push(utils.formatDateLabel(said.date, today));
    if (said.repeat) parts.push(RP.label(said.repeat, today).toLowerCase());
    if (said.time && !timed) parts.push('alle ' + said.time);
    if (said.deadline) parts.push(DL.dayText(said.deadline, today) + (timed ? ' alle ' + said.time : ''));
    if (said.duration) parts.push(utils.formatDuration(said.duration));
    if (said.energy) parts.push('energia ' + T.ENERGY[said.energy].label.toLowerCase());
    if (said.alert) parts.push((said.alert.lead !== T.NO_ALERT && untimed) || Aura.reminders.alertText(said.alert));
    if (said.list) parts.push(SP.listText(said, LS.find(lists, said.list)));
    if (said.whole && !said.left) parts.push('tutta la frase nella nota');
    else if (said.links) parts.push(said.links === 1 ? 'link nella nota' : said.links + ' link nella nota');
    return parts.length ? 'Capito: ' + parts.join(' · ') : 'Lo uso come titolo.';
  }

  /** Lo stesso testo, senza badare a maiuscole, segni e spazi: «Guarda: Torta!» e «guarda torta». */
  function same(a, b) {
    const plain = text => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
    return plain(a) === plain(b);
  }

  /**
   * La frase con un titolo già usato al posto di quello che si sta scrivendo (P-014, passo 14.3; Aura.recall.suggest): «spes
   * domani alle 18» con «Spesa al mercato» → «Spesa al mercato domani alle 18». null se quel titolo in una frase non resta
   * uguale («Riunione del lunedì» mette un giorno) o se quello scritto è in più pezzi: allora si scrive nel suo campo.
   */
  function complete(text, title, now, options) {
    const said = oneLine(read(text));
    const before = parse(said, now, options);
    const typed = before.title.toLowerCase();
    const details = ({ duration, energy, date, time, repeat, deadline, alert, list }) => JSON.stringify([duration, energy, date, time, repeat, deadline, alert, list]);
    for (let at = said.length - typed.length; typed && at >= 0; at--) {
      const end = at + typed.length;
      if (said.slice(at, end).toLowerCase() !== typed || /[\p{L}\p{N}]/u.test(said.charAt(at - 1) + said.charAt(end))) continue;
      const phrase = said.slice(0, at) + title + said.slice(end);
      const after = parse(phrase, now, options);
      if (after.title === title && details(after) === details(before)) return phrase;
    }
    return null;
  }

  /**
   * Quello che arriva da «Condividi» di un'altra app, o da un link «?add=»: { title, text, url }, ognuno facoltativo (su
   * Android l'indirizzo di solito arriva in `text`).
   * - Con un titolo, quello è il titolo, com'è scritto: niente giorno, ora né lista, perché il titolo di una pagina («10 cose
   *   da fare domani») non è una frase per Aura. Il testo e il link vanno nella nota.
   * - Senza titolo, un testo di una riga (con i suoi link) è una frase: restituisce { phrase }, da mettere in «Scrivi in una
   *   frase».
   * - Senza titolo e di più righe, la prima si legge come una frase, insieme a quelle accanto che dicono solo il giorno,
   *   l'ora, la durata o la lista («Cena di classe», poi «venerdì alle 20:30»). Le altre vanno nella nota, con i loro a capo.
   * `lists` sono le liste che ci sono. Quando non è una frase restituisce { phrase: '', title, duration, energy, date, time,
   * repeat, deadline, alert, list, note, added, links, left }.
   */
  function share({ title, text, url } = {}, now, { lists = [] } = {}) {
    const heading = oneLine(read(title));
    const body = read(text);
    const inHeading = NT.addresses(heading);
    const inBody = NT.addresses(body);
    const name = oneLine(without(heading, inHeading));
    // Il link a parte, o quello finito nel titolo, solo se il testo non ce l'ha già
    const others = NT.distinct(missingFrom(body, inHeading.concat(NT.addresses(oneLine(read(url))))));
    const all = inBody.concat(others);

    if (hasWords(name)) {
      const long = name.length > TITLE_MAX;
      // Molte app ripetono il titolo nel testo, prima del link
      const lines = same(wordsOf(body), name) ? textsOf(inBody) : [body];
      return {
        phrase: '', title: shorten(name), duration: null, energy: null, date: null, time: null, repeat: null, deadline: null, alert: null, list: null,
        ...intoNote('', [long && name].concat(lines, textsOf(others)), all)
      };
    }

    const rows = body.split('\n');
    const upTo = end => rows.slice(0, end).join(' ');
    let first = null;
    let count = 0;
    while (count < Math.min(rows.length, FIRST_ROWS) && !first) {
      count++;
      if (hasWords(nlp.parseTaskText(wordsOf(upTo(count)), now, { lists }).title)) first = parse(upTo(count), now, { lists });
    }
    // Le righe dopo, finché dicono solo quando, o la lista: «venerdì», «alle 20:30», «lista Lavoro»
    for (let i = 0; i < FIRST_ROWS && first && !first.whole; i++) {
      const next = rows.findIndex((row, at) => at >= count && hasWords(wordsOf(row))) + 1;
      const more = next && parse(upTo(next), now, { lists });
      if (!more || more.title !== first.title) break;
      first = more;
      count = next;
    }
    const rest = NT.tidy(rows.slice(count).join('\n'));
    if (!first || !hasWords(wordsOf(rest))) return { phrase: oneLine([body].concat(textsOf(others)).join(' ')) };
    const inHead = NT.addresses(rows.slice(0, count).join('\n'));
    const lines = first.whole ? [body] : [rest].concat(textsOf(missingFrom(rest, inHead)));
    return { ...first, phrase: '', ...intoNote('', lines.concat(textsOf(others)), all) };
  }

  /** Un esempio di frase, uno diverso per ogni `n`. Con una lista pronta tra le `lists`, l'ultimo del giro è con lei. */
  function example(n, lists = []) {
    const own = LIST_EXAMPLES.find(([name]) => lists.some(list => list.name === name));
    const isTick = own && own[0] === 'Spesa' && lists.some(list => list.name === 'Spesa' && LS.isTick(list));
    const all = own ? EXAMPLES.concat(isTick ? TICK_EXAMPLE : own[1] + ' nella lista ' + own[0]) : EXAMPLES;
    return all[n % all.length];
  }

  Aura.phrase = { TEXTS, hasLink, wordsOf, parse, over, summary, complete, share, example };
})(window.Aura = window.Aura || {});
