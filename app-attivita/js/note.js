/*
 * Aura Tasks — la nota di un'attività (P-010, passo 10.1; specifica in docs/note.md).
 * Solo funzioni pure, niente DOM. La nota è un testo con gli a capo, al massimo 1000 caratteri. Il campo `note` c'è solo
 * nelle attività che hanno avuto una nota, quindi le altre restano come prima e i dati restano alla versione 9 dello
 * schema. Cancellando la nota il campo resta, vuoto: così recover() non la rimette.
 */
(function (Aura) {
  'use strict';

  const { repeat: RP } = Aura;

  /**
   * - max: caratteri di una nota;
   * - near: sotto quanti caratteri rimasti il foglio lo dice;
   * - links: quanti link si aprono dal foglio;
   * - preview: caratteri della prima riga che vanno sulla card (lì si vede una riga sola, con i puntini).
   */
  const LIMITS = { max: 1000, near: 100, links: 3, preview: 160 };
  const has = (map, key) => Object.prototype.hasOwnProperty.call(map, key);

  /** I primi `max` caratteri di un testo, senza lasciare a metà una coppia di caratteri (come un'emoji). */
  function cut(text, max) {
    if (text.length <= max) return text;
    const short = text.slice(0, max);
    return /[\uD800-\uDBFF]$/.test(short) ? short.slice(0, -1) : short;
  }

  /** Una riga di al massimo `max` caratteri: fino all'ultima parola intera, con «…». */
  function shorten(line, max) {
    if (line.length <= max) return line;
    const start = cut(line, max - 1);
    const space = /\s/.test(line.charAt(start.length)) ? start.length : start.lastIndexOf(' ');
    return (space > 0 ? start.slice(0, space) : start).replace(/[\s,;:.–—-]+$/, '') + '…';
  }

  /**
   * Un testo ripulito, di qualunque lunghezza: gli a capo tutti uguali, un Tab diventa uno spazio e gli altri caratteri di
   * controllo spariscono; via gli spazi in fondo alle righe e le righe vuote all'inizio e alla fine; due o più righe vuote
   * di seguito diventano una. Un valore che non è un testo vale ''.
   */
  function tidy(value) {
    if (typeof value !== 'string') return '';
    const lines = [];
    value
      .replace(/\r\n?|[\u0085\u2028\u2029]/g, '\n')
      .replace(/\t/g, ' ')
      .replace(/[\u0000-\u0009\u000B-\u001F\u007F-\u009F]/g, '')
      .split('\n')
      .forEach(line => {
        const text = line.trimEnd();
        if (text || (lines.length && lines[lines.length - 1])) lines.push(text);
      });
    return lines.join('\n').trimEnd();
  }

  /** La nota ripulita (tidy): al massimo 1000 caratteri. */
  function clean(value) {
    return cut(tidy(value), LIMITS.max).trimEnd();
  }

  /** La nota di un'attività, ripulita ('' se non ne ha). */
  function of(task) {
    return task ? clean(task.note) : '';
  }

  /** true se l'attività ha il campo `note`, anche vuoto: l'ha scritto questa versione dell'app (vedi recover). */
  function hasField(task) {
    return Boolean(task) && typeof task === 'object' && has(task, 'note');
  }

  /**
   * L'attività con questa nota. Senza nota: se aveva il campo, resta vuoto (una nota cancellata a mano non torna con
   * recover()); se non l'aveva, l'attività resta com'è. Con `note` null il campo sparisce («Annulla» di una modifica che
   * l'aveva aggiunta a un'attività senza il campo). Non cambia l'originale.
   */
  function withNote(task, note) {
    if (note === null) {
      if (!hasField(task)) return task;
      const next = { ...task };
      delete next.note;
      return next;
    }
    const text = clean(note);
    if (!text && !hasField(task)) return task;
    return { ...task, note: text };
  }

  /** La prima riga della nota, per la card: al massimo 160 caratteri, con «…» se la riga è più lunga. '' senza nota. */
  function firstLine(note) {
    const line = clean(note).split('\n')[0].trim();
    return line.length > LIMITS.preview ? cut(line, LIMITS.preview - 1).trimEnd() + '…' : line;
  }

  /** «Ti restano 40 caratteri.» sotto il campo, dagli ultimi 100 in poi; '' prima. `length`: i caratteri scritti. */
  function leftText(length) {
    const left = LIMITS.max - length;
    if (left > LIMITS.near) return '';
    if (left <= 0) return 'La nota è piena: al massimo ' + LIMITS.max + ' caratteri.';
    return left === 1 ? 'Ti resta 1 carattere.' : 'Ti restano ' + left + ' caratteri.';
  }

  /**
   * Quello che il lettore dello schermo sente mentre si scrive: solo agli ultimi 100, agli ultimi 20 e a nota piena, non a
   * ogni lettera. '' prima.
   */
  function leftSpoken(length) {
    const left = LIMITS.max - length;
    if (left <= 0) return leftText(length);
    const step = [20, LIMITS.near].find(value => left <= value);
    return step ? 'Ti restano ' + step + ' caratteri o meno.' : '';
  }

  // Un indirizzo web comincia con http://, https:// o www., all'inizio o dopo un segno che non sta in una parola, e finisce
  // al primo spazio, a un segno che in un indirizzo non c'è o a una virgola seguita da un altro indirizzo
  const ADDRESS = /(^|[^\p{L}\p{N}_@./-])((?:https?:\/\/|www\.)(?:(?![,;]https?:\/\/)[^\s<>"«»“”`])+)/giu;
  const CLOSED = { ')': '(', ']': '[', '}': '{' };
  const TRAILING = /[.,;:!?…'’*|\\]/;
  const HOST = /^[a-z0-9_-]+(?:\.[a-z0-9_-]+)*$/i;
  const LAST_PART = /^(?:[a-z][a-z0-9-]*[a-z0-9]|\d+)$/i;

  /**
   * L'indirizzo senza la punteggiatura della frase: «(vedi https://ilpost.it).» → https://ilpost.it. Una parentesi chiusa
   * resta se è sua (https://it.wikipedia.org/wiki/Roma_(nave)).
   */
  function trimAddress(text) {
    const count = {}; // quante parentesi di ogni tipo ci sono, contate una volta sola
    for (const sign of text) if (CLOSED[sign] || '([{'.includes(sign)) count[sign] = (count[sign] || 0) + 1;
    let end = text.length;
    for (; end > 0; end--) {
      const last = text[end - 1];
      const open = CLOSED[last];
      if (open ? count[last] <= (count[open] || 0) : !TRAILING.test(last)) break;
      if (open) count[last]--;
    }
    return text.slice(0, end);
  }

  /**
   * Il nome del sito di un indirizzo, senza «www.»; null se non è un sito dove andare con un tocco. Vuole un punto e una
   * fine vera («ilpost.it»), così mentre si scrive «https://ilp» non compare ancora niente; un nome senza punti
   * (l'intranet di un ufficio) vale solo con `http://` e la barra dopo il nome (`whole`).
   */
  function siteOf(url, whole) {
    const host = url.hostname.replace(/^www\./, '').replace(/\.$/, '');
    if (!HOST.test(host)) return null;
    const parts = host.split('.');
    if (parts.length > 1) return LAST_PART.test(parts[parts.length - 1]) ? host : null;
    return whole ? host : null;
  }

  /**
   * Gli indirizzi web di un testo, nell'ordine in cui sono scritti. Solo `http` e `https`; quelli scritti «www.…» si aprono
   * in https. Restituisce [{ start, end, text, href, site, rest }]: dove comincia e dove finisce nel testo, com'è scritto,
   * dove porta, il nome del sito («ilpost.it») e il resto dell'indirizzo.
   */
  function addresses(text) {
    const found = [];
    for (const match of text.matchAll(ADDRESS)) {
      const address = trimAddress(match[2]);
      const web = /^https?:/i.test(address);
      let url;
      try {
        url = new URL(web ? address : 'https://' + address);
      } catch (err) {
        continue; // sembrava un indirizzo e non lo è: resta testo
      }
      // Con un nome o una password prima del sito l'indirizzo non dice dove porta davvero: resta testo
      if ((url.protocol !== 'http:' && url.protocol !== 'https:') || url.username || url.password) continue;
      const site = siteOf(url, web && /^https?:\/\/[^/]+\//i.test(address));
      if (!site) continue;
      const start = match.index + match[1].length;
      found.push({
        start, end: start + address.length, text: address,
        href: url.href, site, rest: url.pathname.replace(/\/$/, '') + url.search + url.hash
      });
    }
    return found;
  }

  /** Gli indirizzi diversi: di due che portano nello stesso posto resta il primo. */
  function distinct(found) {
    return found.filter((link, i) => found.findIndex(other => other.href === link.href) === i);
  }

  /**
   * I link di una nota: i primi 3 indirizzi web diversi. Restituisce [{ href, name }]: `name`, da scrivere sul pulsante, è
   * il nome del sito, con il resto dell'indirizzo se due link sono dello stesso sito.
   */
  function links(note) {
    const found = distinct(addresses(clean(note))).slice(0, LIMITS.links);
    return found.map(({ href, site, rest }) => {
      const twin = found.filter(link => link.site === site).length > 1;
      return { href, name: twin ? site + rest : site };
    });
  }

  /**
   * La volta dopo creata da una versione dell'app di prima, che non conosce la nota: riprende quella della volta da cui è
   * nata, con la stessa regola dei passi (Aura.repeat.inheritField). Una nota cancellata a mano (campo vuoto) ferma tutto.
   * Restituisce lo stesso elenco se non cambia niente.
   */
  function recover(tasks) {
    return RP.inheritField(tasks, 'note', value => clean(value) || undefined);
  }

  Aura.note = { LIMITS, cut, shorten, tidy, clean, of, hasField, withNote, firstLine, leftText, leftSpoken, addresses, distinct, links, recover };
})(window.Aura = window.Aura || {});
