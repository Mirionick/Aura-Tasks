/*
 * Aura Tasks — inserimento in linguaggio naturale.
 * parseTaskText("domani alle 10 dentista", adesso) → { title: 'Dentista', date: '2026-10-30', time: '10:00', … }.
 * Con «ogni lunedì», «ogni giorno», «ogni mese»… anche la regola della ripetizione (P-005, passo 5.1).
 * Le frasi come si dicono («alle 8 e mezza», «tra un'ora», «domani mattina», «dalle 15 alle 16:30»…) sono del passo 11.1 di
 * P-011; le liste («nella lista Spesa», «#lavoro») del passo 13.3 di P-013; le scadenze («entro venerdì», «scade il 15») del
 * passo 21.1 di P-021. Che cosa si riconosce, con gli esempi, è in docs/linguaggio-naturale.md; le frasi provate in
 * tests/nlp-frasi.test.js e in tests/nlp-scadenze.test.js.
 * Quello che Aura non sa tenere («ogni 2 ore», «fino alle 18») resta nel titolo, intero: niente sparisce.
 * Funzioni pure, a regole, offline. Niente DOM, niente localStorage. `now` è sempre un parametro (test ripetibili).
 * Le regex non usano lookbehind né gruppi con nome: Safari su iPhone meno recenti non li supporta.
 */
(function (Aura) {
  'use strict';

  const { utils, repeat: RP } = Aura;

  const WEEKDAYS = ['domenica', 'lunedi', 'martedi', 'mercoledi', 'giovedi', 'venerdi', 'sabato'];
  const WEEKDAYS_SHORT = ['dom', 'lun', 'mar', 'mer', 'gio', 'ven', 'sab'];
  const MONTHS = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];
  // Senza «set», che in palestra è un'altra cosa («5 set di squat»)
  const MONTHS_SHORT = ['gen', 'feb', 'mar', 'apr', 'mag', 'giu', 'lug', 'ago', 'sett', 'ott', 'nov', 'dic'];
  const DAY_MINUTES = 24 * 60;
  const DURATION_MAX = 600;             // la durata più lunga di un'attività, in minuti
  const MOMENT_MAX = 10 * DAY_MINUTES;  // «tra 72 ore»: più in là si dicono i giorni

  /* ---------- Numeri ---------- */

  /** I numeri in lettere, senza accenti: da «uno» a «sessanta», e «novanta» e «centoventi» per i minuti. */
  const NUMBERS = (function () {
    const units = ['uno', 'due', 'tre', 'quattro', 'cinque', 'sei', 'sette', 'otto', 'nove', 'dieci', 'undici', 'dodici', 'tredici',
      'quattordici', 'quindici', 'sedici', 'diciassette', 'diciotto', 'diciannove'];
    const numbers = { un: 1, una: 1, sessanta: 60, novanta: 90, centoventi: 120 };
    units.forEach((word, i) => { numbers[word] = i + 1; });
    ['venti', 'trenta', 'quaranta', 'cinquanta'].forEach((ten, i) => {
      const value = (i + 2) * 10;
      numbers[ten] = value;
      // «ventuno» e «ventotto» perdono la vocale di «venti»
      for (let n = 1; n <= 9; n++) numbers[(n === 1 || n === 8 ? ten.slice(0, -1) : ten) + units[n - 1]] = value + n;
    });
    return numbers;
  })();

  const toNumber = word => (/^\d+$/.test(word) ? Number(word) : NUMBERS[word]);
  /** Lo schema dei numeri in lettere da `from` a `to`. */
  const words = (from, to) => Object.keys(NUMBERS).filter(word => NUMBERS[word] >= from && NUMBERS[word] <= to).join('|');

  const pad2 = n => String(n).padStart(2, '0');
  const isoOf = (y, m, d) => y + '-' + pad2(m) + '-' + pad2(d);
  const clockOf = minutes => pad2(Math.floor(minutes / 60)) + ':' + pad2(minutes % 60);
  const minutesNow = now => now.getHours() * 60 + now.getMinutes();
  const minutesIn = time => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));

  /* ---------- Il testo ---------- */

  /** Parole che, rimaste ai bordi del titolo dopo aver tolto data e ora, non servono più. */
  const LOOSE_WORDS = ['a', 'al', 'alle', 'all', 'il', 'lo', 'la', 'le', 'i', 'gli', 'per', 'di', 'del', 'della', 'da', 'dal', 'dalle',
    'e', 'ed', 'entro', 'verso', 'ore', 'tra', 'fra', 'in', 'con', 'circa', 'poi'];

  /** Ma all'inizio dicono qualcosa «da portare», «con Anna», «al massimo tre pagine». */
  const KEPT_START = /^(?:(?:da|con)(?: |$)|al (?:massimo|piu)$)/;

  /** Ogni carattere in minuscolo e senza accento, con la stessa lunghezza del testo originale. */
  function fold(text) {
    let out = '';
    for (let i = 0; i < text.length; i++) {
      const c = text[i] === '’' || text[i] === '‘' || text[i] === '`' ? '\'' : text[i];
      out += c.normalize('NFD').charAt(0).toLowerCase().charAt(0) || ' ';
    }
    return out;
  }

  const HOLE = '\u0001'; // al posto di un pezzo già letto: non è uno spazio, così uno schema non ci passa attraverso
  const GLUE = '\u0002'; // al posto degli spazi di un pezzo che resta nel titolo: cleanTitle() non ne toglie le parole
  const START = '(^|[\\s;(\\["«“' + HOLE + ']|,(?!\\d))'; // la virgola di «1,5 ore» è dentro un numero
  const END = '(?=$|[\\s;!?)\\]"»”…' + HOLE + ']|[,.:](?!\\d))';

  // «Fino alle 18», «fino a venerdì»: dicono quando finisce, non quando è. Il sale fino e lo zucchero fino sono cose
  const LIMIT = /(?:^|\s)(sale\s+|zucchero\s+)?[fs]ino(?:\s+(?:a|ad|al|alla|alle|allo)(?:\s+(?:il|la|ore))?|\s+all')?\s*$/;
  const isLimit = left => {
    const match = LIMIT.exec(left);
    return Boolean(match) && !match[1];
  };

  const compiled = new Map();
  /** La regex di uno schema. Negli schemi uno spazio vale «uno o più spazi». */
  function regexOf(source) {
    if (!compiled.has(source)) compiled.set(source, new RegExp(source.replace(/ /g, '\\s+'), 'g'));
    const regex = compiled.get(source);
    regex.lastIndex = 0;
    return regex;
  }

  /**
   * Cerca i pezzi riconoscibili su una copia "piegata" del testo. take() li segna da togliere dal titolo, keep() li lascia
   * nel titolo interi; tutti e due li cancellano dalla copia, così una regola successiva non li legge una seconda volta.
   */
  function scanner(text) {
    let work = fold(text);
    const pieces = [];

    function claim(piece, start, end, kept) {
      work = work.slice(0, start) + HOLE.repeat(end - start) + work.slice(end);
      pieces.push({ start, end, piece });
      piece.start = Math.min(piece.start, start);
      piece.end = Math.max(piece.end, end);
      piece.kept = kept;
      return piece;
    }

    return {
      /** Il primo pezzo che corrisponde e che va bene (`accept`), oppure null. I gruppi sono in `groups`. */
      find(pattern, accept) {
        const regex = regexOf(START + pattern + END);
        let match;
        while ((match = regex.exec(work))) {
          const start = match.index + match[1].length;
          const end = match.index + match[0].length;
          const piece = { start, end, kept: false, text: work.slice(start, end), raw: text.slice(start, end), groups: match.slice(2) };
          piece.take = () => claim(piece, start, end, false);
          piece.keep = () => claim(piece, start, end, true);
          /** Prende solo la fine del pezzo, lunga `length` («domani 14.30»: solo l'ora). */
          piece.takeLast = length => {
            piece.start = end - length;
            return claim(piece, end - length, end, false);
          };
          if (!isLimit(work.slice(0, start)) && (!accept || accept(piece))) return piece;
          regex.lastIndex = match.index + 1;
        }
        return null;
      },
      /**
       * Quello che viene subito dopo un pezzo già preso («domani» + «mattina»): lo aggiunge al pezzo e dà il suo gruppo.
       * `end` è vuoto per una parola attaccata a quella dopo («dell'»).
       */
      after(piece, pattern, end = END) {
        const match = regexOf('^[\\s,]\\s*' + pattern + end).exec(work.slice(piece.end));
        if (!match) return null;
        claim(piece, piece.end, piece.end + match[0].length, piece.kept);
        return match[1] || match[0];
      },
      /** Allunga un pezzo già preso di `length` caratteri. */
      stretch: (piece, length) => claim(piece, piece.end, piece.end + length, piece.kept),
      /** Quello che viene subito prima («la mattina» + «del 23»). `start` è vuoto per un segno («alle 15. Avvisami…»). */
      before(piece, pattern, start = START) {
        const match = regexOf(start + pattern + '\\s+$').exec(work.slice(0, piece.start));
        if (!match) return null;
        claim(piece, match.index + match[1].length, piece.start, piece.kept);
        return match[2] || match[0];
      },
      /** Il testo, piegato, prima e dopo un pezzo: serve ad `accept`. */
      left: piece => work.slice(0, piece.start),
      right: piece => work.slice(piece.end),
      /** Il testo com'è scritto, dopo un pezzo. */
      raw: piece => text.slice(piece.end),
      /** True se si è riconosciuto qualcosa. */
      touched: () => pieces.length > 0,
      rest() {
        const out = text.split('');
        pieces.forEach(({ start, end, piece }) => {
          for (let i = start; i < end; i++) out[i] = !piece.kept ? ' ' : /\s/.test(out[i]) ? GLUE : out[i];
        });
        return out.join('');
      }
    };
  }

  /* ---------- Pezzi di schema ---------- */

  const COUNT = '(?:\\d{1,3}|' + words(1, 120) + ')';
  const HOUR = '(?:\\d{1,2}|una|' + words(2, 23) + ')';
  // «alle 8 e 5», «alle otto e ventitré»; meno di cinque solo con «minuti»: «alle 8 e due» è altro
  const MINUTE = '(?:(?:[0-5]?\\d|' + words(1, 59) + ') minut[io]|[0-5]\\d|5|' + words(5, 59) + ')';
  const AND_MINUTES = ' e (?:mezz[ao]|tre quarti|(?:un )?quarto|' + MINUTE + ')';
  const SPOKEN = '(?:' + AND_MINUTES + '| meno (?:un quarto|' + MINUTE + '))';
  const MINUTES = '(?:[:.,][0-5]\\d|' + SPOKEN + ')';
  const CLOCK = '(?:(?:[01]\\d|2[0-3])[0-5]\\d|' + HOUR + MINUTES + '?)'; // «10», «10:30», «1030», «otto e mezza»
  const ONE = '(?:una' + MINUTES + '?|1' + MINUTES + ')';                 // dopo «all'»: «l'1» da solo è un giorno
  const NOON = '(?:mezzogiorno|mezzanotte)' + SPOKEN + '?';

  // «mattina», «tarda sera», «mattina presto»; «serata» e simili sono anche cose da fare, e vogliono «in» davanti
  const PART = '(?:(?:prim[ao]|tard[ao]) )?(?:mattin[ao]|pomeriggio|sera|notte)(?: (?:presto|tardi))?';
  const PART_NOUN = '(?:(?:prima|tarda) )?(?:mattinata|serata|nottata)';
  const OF_SOMETHING = '(?! (?:bianca|rosa|di|del|dei|degli|della|delle)(?![a-z]))'; // «notte bianca», «sera dei miracoli»
  const PART_SAID = '(?:di|del|della|in|nel|nella|al|verso) (' + PART + '|' + PART_NOUN + ')';
  const PART_BARE = '((?!notte)' + PART + '|notte' + OF_SOMETHING + ')';

  const DAY_FULL = '(?:' + WEEKDAYS.join('|') + ')';
  const DAY = '(?:' + WEEKDAYS.concat('sabati', 'domeniche', WEEKDAYS_SHORT).join('|') + ')';
  const DAY_LIST = DAY + '(?:(?:\\s*[,/]\\s*(?:e )?| e | )(?:(?:ogni|di|il|la|i|le) )?' + DAY + ')*';
  const WEEKEND = '(?:week[-\\s]*end|fine settimana)';
  const MONTH_FULL = '(?:' + MONTHS.join('|') + ')';
  const MONTH = '(?:' + MONTHS.concat(MONTHS_SHORT).join('|') + ')';
  const YEAR = '(?: (?:del )?(20\\d\\d))?';
  const NEXT_WEEK = '(?:settimana (?:prossima|che viene|entrante)|prossima settimana)';
  const NEXT_MONTH = '(?:mese (?:prossimo|che viene)|prossimo mese)';

  // «per le 10 persone», «al 3 piano»: un numero di cose, non un'ora o un giorno
  const NOT_THINGS = '(?! (?:settiman[ae]|giorn[io]|mes[ei]|ann[io]|or[ae]|minut[io]|person[ae]|volt[ae]|euro|per cento|pian[io]|post[io]|' +
    'amic[io]|amiche|ragazz[aeio]|bambin[aeio]|figli[ae]?|collegh[ei]|sorelle|fratelli|gatt[io]|can[ei]|pagin[ae]|capitol[io]|cos[ae]|kg|' +
    'chil[io]|km|metri|litri)(?![a-z]))';

  // Una durata: «mezz'ora», «un'ora e mezza», «2 ore e 15», «1,5 ore», «1h30», «30 min»
  const AMOUNT = '(?:tre quarti d\'ora|(?:un )?quarto d\'ora|mezz(?:\'\\s*|a )?ora|mezz\'?oretta|un paio d(?:\'|i )ore|' +
    '\\d{1,2}[.,]\\d\\s*(?:ore|h)|\\d{1,2}\\s*h\\s*\\d{1,2}(?:\\s*(?:min|m))?|' +
    '(?:un\'\\s*|' + COUNT + '\\s*)(?:or[ae]|orett[ae]|h)(?:' + AND_MINUTES + '| \\d{1,2}\\s*(?:minuti|min|m))?|' +
    COUNT + '\\s*(?:minuti|minuto|min|m(?! (?:di |d\'))|\'))';

  /** Quanti minuti: «mezza» 30, «un quarto» 15, «tre quarti» 45, «venti minuti» 20. */
  function minutesSaid(text) {
    if (/^mezz/.test(text)) return 30;
    if (/quarti/.test(text)) return 45;
    return /quarto/.test(text) ? 15 : toNumber(text.split(/\s/)[0]);
  }

  /** I minuti di una durata scritta come AMOUNT. */
  function minutesOf(text) {
    const said = text.replace(/\s+/g, ' ');
    if (/^tre quarti/.test(said)) return 45;
    if (/quarto d'ora$/.test(said)) return 15;
    if (/^mezz/.test(said)) return 30;
    if (/^un paio/.test(said)) return 120;
    if (/^\d+[.,]/.test(said)) return Math.round(parseFloat(said.replace(',', '.')) * 60);
    const hours = /^(\d+|[a-z]+?)'? ?(?:orett[ae]|or[ae]|h) ?(?:e (.+)|(\d{1,2}).*)?$/.exec(said); // «un'ora», «2 ore e 15», «1h30»
    if (hours) return toNumber(hours[1]) * 60 + (hours[2] ? minutesSaid(hours[2]) : Number(hours[3] || 0));
    return toNumber(/^(\d+|[a-z]+?) ?(?:minuti|minuto|min|m|')$/.exec(said)[1]);
  }

  /* ---------- Orario ---------- */

  // Nome, ore se la frase non ne dice una (presto, di solito, tardi), ore in cui finisce, parole
  const PARTS = [
    ['mattina', [7, 9, 11], [9, 13, 13], /mattin|stama/],
    ['pomeriggio', [14, 15, 18], [16, 19, 20], /pomerigg/],
    ['sera', [19, 20, 22], [21, 24, 24], /ser[ae]/],
    ['notte', [23, 23, 23], [24, 24, 24], /nott/]
  ];

  /**
   * Una parte del giorno: il suo nome, l'orario che vale quando la frase non ne dice uno (P-011, decisione 1: un'attività
   * senza ora non avvisa mai) e quando finisce, in minuti. «Presto», «prima» e «tarda» spostano l'orario.
   */
  function partOf(text) {
    const which = /^prim|presto$/.test(text || '') ? 0 : /^tard|tardi$/.test(text || '') ? 2 : 1;
    const [name, hours, ends] = PARTS.find(([, , , words]) => words.test(text)) || [];
    return name ? { name, time: clockOf(hours[which] * 60), end: ends[which] * 60 } : null;
  }

  /**
   * Un'ora scritta come CLOCK, ONE o NOON: { hour, minute, exact, midnight }. «Sei meno dieci» ha minute −10. `exact`: è già
   * sulle 24 ore, e non c'è da scegliere tra mattina e pomeriggio («15», «07:30», «1030», «mezzogiorno»). `midnight`: è la
   * mezzanotte che chiude il giorno («mezzanotte», «24»). null se l'ora non esiste («25»).
   */
  function readClock(text) {
    const said = text.replace(/\s+/g, ' ');
    let hour;
    let minute = 0;
    let exact = true;
    if (/^mezz(?:ogiorno|anotte)/.test(said)) {
      hour = /^mezzogiorno/.test(said) ? 12 : 24;
    } else if (/^\d{4}$/.test(said)) {
      hour = Number(said.slice(0, 2));
      minute = Number(said.slice(2));
    } else {
      const parts = /^(\d+|[a-z]+)(?:[:.,](\d\d))?/.exec(said);
      hour = toNumber(parts[1]);
      minute = Number(parts[2] || 0);
      exact = hour > 12 || /^0/.test(parts[1]);
    }
    const spoken = / (e|meno) (.+)$/.exec(said);
    if (spoken) minute = (spoken[1] === 'e' ? 1 : -1) * minutesSaid(spoken[2]);
    if (hour > 24 || (/^24/.test(said) && minute)) return null;
    return { hour: hour % 24, minute, exact, midnight: hour === 24 };
  }

  /**
   * I minuti di un'ora dalla mezzanotte del suo giorno (da 1440 in poi è il giorno dopo). Senza «mattina» o «sera» le ore
   * dalle 1 alle 7 sono del pomeriggio («alle 3» → 15:00) e dalle 8 restano come sono; `lean` è la parte del giorno che
   * vuole il titolo («cena alle 8» → 20:00, «sveglia alle 7» → 07:00). `named`: la frase dice il giorno, e allora «sabato a
   * mezzanotte» e «sabato notte alle 2» (`night`) vengono dopo quel sabato.
   */
  function dayMinutes({ hour, minute, exact, midnight }, part, { lean = null, named = false, night = false } = {}) {
    let h = hour;
    if (midnight) {
      h = named || part === 'sera' ? 24 : 0;
    } else if (part === 'sera') {
      if (h <= 3 || (h === 12 && !exact)) h = h === 12 ? 24 : h + 24;
      else if (!exact && h < 12) h += 12;
    } else if (part === 'notte') {
      if (!exact && h === 12) h = 0;
      else if (!exact && h >= 8) h += 12;
      if (night && h < 12) h += 24;
    } else if (!exact && h < 12) {
      if (part === 'pomeriggio' || (!part && (lean === 'sera' || (h <= 7 && lean !== 'mattina')))) h += 12;
    }
    return h * 60 + minute;
  }

  // «Al massimo venerdì», «alle 18 al più tardi», «non più tardi di marzo»: entro allora
  const MOST = '(?:al massimo|(?:al|non) piu tardi)';
  const AT_MOST = 'al (?:massimo|piu tardi)';
  const AT = '(?:(?:alle ore|alle|ore|per le|verso le|entro (?:(?:al )?massimo )?le|dopo le|intorno alle|attorno alle|sulle|a partire dalle|dalle|non piu tardi delle) |(?:alle )?h\\.?\\s*)';
  const AT_ONE = '(?:(?:all|per l|verso l|entro l|dopo l|intorno all|attorno all|sull|dall)\'\\s*|alla )';
  const AT_NOON = '(?:(?:a|per|verso|entro|dopo|di|da) )?';
  const SAID_CLOCK = '(?:' + AT_MOST + ' )?(?:' + AT + '(' + CLOCK + ')' + NOT_THINGS + '|' + AT_ONE + '(' + ONE + ')|' + AT_NOON + '(' + NOON + '))';
  // Restano nel titolo anche se danno l'ora: «il treno delle 8:30», «chiamare prima delle 10»
  const KEPT_CLOCK = '(?:(?:non )?prima (?:delle (' + CLOCK + ')' + NOT_THINGS + '|dell\'\\s*(' + ONE + ')|di (' + NOON + '))|' +
    'delle (' + HOUR + MINUTES + ')|dell\'\\s*(' + ONE + '))';
  // «dalle 15 alle 16:30», «tra le 3 e le 4», «ore 15-17», «dalle 11 all'una», «da mezzogiorno alle 2»
  const SAID_RANGE = '(?:(?:dalle(?: ore)?|tra le|fra le|ore|h) (' + CLOCK + ')|(?:dall|tra l|fra l)\'\\s*(' + ONE + ')|(?:da|tra|fra) (' + NOON + '))' +
    '(?: ' + PART_SAID + ')?' +
    '(?: (?:fino )?(?:alle(?: ore)?|e le) (' + CLOCK + ')| (?:fino )?(?:all|e l)\'\\s*(' + ONE + ')| (?:fino )?(?:a|e) (' + NOON + ')|\\s*[-–]\\s*(' + CLOCK + '))';
  const COLON = '\\d{1,2}:[0-5]\\d';
  const QUARTER = '\\d{1,2}\\.(?:00|15|30|45)';
  // Le ore scritte da sole: con i due punti sempre, con il punto solo dove non può essere un prezzo
  const BARE_RANGE = '(?:(' + COLON + ')\\s*[-–]\\s*(' + CLOCK + ')|(\\d{1,2})\\s*[-–]\\s*(' + COLON + ')|(' + QUARTER + ')\\s*[-–]\\s*(' + QUARTER + '))';
  const DOTTED = '(?:oggi|domani|dopodomani|' + DAY_FULL + '|\\d{1,2}(?:/\\d{1,2}| ' + MONTH + ')) (' + QUARTER + ')';
  const INFINITIVE = '[a-z]{2,}(?:r(?:e|mi|ti|si|ci|vi|lo|la|li|le|ne|gli|cela|cele|melo|mela|telo|tela)|rre)(?![a-z])';
  const PHRASE_END = '(?=\\s*(?:$|[,;:!?]|\\.(?!\\d)|' + HOLE + '))';

  const firstOf = groups => groups.find(Boolean);
  const isClock = text => Boolean(text && readClock(text));

  /** La parte del giorno detta subito dopo un'ora: «alle 8 di sera», «alle 8 sera». Toglie anche «circa». */
  function partAfterClock(scan, piece, { exact }) {
    const part = scan.after(piece, PART_SAID) || scan.after(piece, exact ? '(' + PART + ')' + PHRASE_END : PART_BARE);
    scan.after(piece, '(?:circa|in punto|precise|in poi|in avanti)');
    return partOf(part);
  }

  /** «Dalle 15 alle 16:30»: { from, to, part, toPart, piece }, con le ore di readClock e le parti del giorno attaccate. */
  function findRange(scan) {
    const said = scan.find(SAID_RANGE, ({ groups: g }) => isClock(firstOf(g.slice(0, 3))) && isClock(firstOf(g.slice(4))));
    if (said) {
      const g = said.groups;
      const piece = said.take();
      const to = readClock(firstOf(g.slice(4)));
      const toPart = partAfterClock(scan, piece, to);
      scan.after(piece, AT_MOST);
      return { from: readClock(firstOf(g.slice(0, 3))), to, part: partOf(g[3]), toPart, piece };
    }
    const bare = scan.find(BARE_RANGE, ({ groups }) => groups.filter(Boolean).every(isClock));
    if (!bare) return null;
    const [from, to] = bare.groups.filter(Boolean).map(readClock);
    return { from, to, part: null, toPart: null, piece: bare.take() };
  }

  /** «2 ore 15 minuti» e «1 h 15» non dicono «ore 15»; «il 15 ore 9» e «1/12 ore 9» invece dicono le 9. */
  function isAmount(scan, piece) {
    if (!/^(?:or|h)/.test(piece.text)) return false;
    const number = regexOf('(?:^|[\\s,;(])(il |al |dal |' + DAY + ' )?(?:\\d{1,2}|' + words(1, 120) + ')\\s*$').exec(scan.left(piece));
    return Boolean(number) && !number[1];
  }

  /**
   * L'ora detta: { from, part, piece, by }, con `by` se è l'ultima utile («entro le 18»). null se non c'è: un'ora impossibile («alle 25») resta nel titolo. `asked`: la frase
   * chiede un avviso, e allora anche «la riunione delle 15» dice l'ora; da sola no («il treno delle 8» può essere un altro).
   */
  function findClock(scan, asked = false) {
    const found = (piece, text) => {
      const part = partAfterClock(scan, piece, readClock(text));
      return { from: readClock(text), part, piece, by: Boolean(scan.after(piece, AT_MOST)) || regexOf('^(?:entro|' + MOST + ') ').test(piece.text) };
    };
    const kept = scan.find(KEPT_CLOCK, piece => isClock(firstOf(piece.groups)) && !/ piu tardi\s+$/.test(scan.left(piece)));
    if (kept) return found(kept.keep(), firstOf(kept.groups));
    const said = scan.find(SAID_CLOCK, piece => isClock(firstOf(piece.groups)) && !isAmount(scan, piece));
    if (said) {
      const clock = found(said.take(), firstOf(said.groups));
      // «alle 8 e alle 20»: Aura ne tiene una sola, e il titolo le dice tutte e due
      if (scan.after(clock.piece, '(?:e )?(?:alle ' + CLOCK + '|all\'\\s*' + ONE + ')')) clock.piece.kept = true;
      return clock;
    }
    const bare = scan.find('(' + COLON + ')', ({ groups }) => isClock(groups[0]));
    if (bare) return found(bare.take(), bare.groups[0]);
    // «le 8 e mezza», «le 3 del pomeriggio»; «le 3» da solo può essere altro («le 3 foto»)
    const the = scan.find('le (' + HOUR + MINUTES + ')', ({ groups }) => isClock(groups[0])) ||
      scan.find('le (' + HOUR + ')(?= ' + PART_SAID + ')', ({ groups }) => isClock(groups[0]));
    if (the) return found(the.take(), the.groups[0]);
    // «domani 14.30 call», «14.30 call»
    const dotted = scan.find(DOTTED, ({ groups }) => isClock(groups[0])) ||
      scan.find('(' + QUARTER + ')' + NOT_THINGS, piece => !scan.left(piece).trim() && isClock(piece.groups[0]) && !/^\s*[€$%]/.test(scan.right(piece)));
    if (dotted) return found(dotted.takeLast(dotted.groups[0].length), dotted.groups[0]);
    const of = asked && scan.find('delle (' + CLOCK + ')' + NOT_THINGS, ({ groups }) => isClock(groups[0]));
    return of ? found(of.keep(), of.groups[0]) : null;
  }

  /** «Tra un'ora», «fra mezz'ora», «entro 20 minuti»: il giorno e l'ora contati da adesso. Troppo in là, resta nel titolo. */
  function findMoment(scan, now) {
    const said = scan.find('(?:tra|fra|entro) (?:circa )?(' + AMOUNT + ')(?: circa)?', ({ groups }) => {
      const minutes = minutesOf(groups[0]);
      return minutes >= 1 && minutes <= MOMENT_MAX;
    });
    if (!said) return null;
    said.take();
    const moment = new Date(now.getTime() + minutesOf(said.groups[0]) * 60 * 1000);
    return { date: utils.todayISO(moment), time: clockOf(minutesNow(moment)) };
  }

  /* ---------- Durata ---------- */

  /** I minuti della prima durata detta, da 1 a 600; null se non c'è. Più lunga di così resta nel titolo. */
  function findDuration(scan) {
    const said = scan.find('((?:(?:per|di|da|in|circa|al massimo|durata:?|dura|lung[ao]|le) )*)(' + AMOUNT + ')(?: circa| al massimo)?');
    const minutes = said ? minutesOf(said.groups[1]) : 0;
    if (minutes < 1 || minutes > DURATION_MAX) return null;
    const alone = !said.groups[0] && /(?:^|re\s+|[,;:\u0001]\s*)$/.test(scan.left(said));
    const piece = said.take();
    if (alone) scan.after(piece, 'di(?= )'); // «un'ora di lezione» → «lezione», ma «riunione 30 min di reparto» tiene «di»
    return minutes;
  }

  /* ---------- Giorno ---------- */

  /** "lunedi" o "lun" → 1 … "domenica" o "dom" → 7, i giorni di Aura.repeat. */
  function weekdayNumber(word) {
    if (word === 'sabati') return 6;
    if (word === 'domeniche') return 7;
    const index = WEEKDAYS.indexOf(word) >= 0 ? WEEKDAYS.indexOf(word) : WEEKDAYS_SHORT.indexOf(word);
    return index === 0 ? 7 : index;
  }

  const monthNumber = word => (MONTHS.indexOf(word) >= 0 ? MONTHS.indexOf(word) : MONTHS_SHORT.indexOf(word)) + 1;
  const weekdayOf = iso => utils.parseISODate(iso).getDay() || 7;
  const lastOfMonth = (year, month) => isoOf(year, month, new Date(year, month, 0).getDate());

  /** Il prossimo giorno della settimana `target` (1–7), escluso oggi. */
  const nextWeekday = (target, today) => utils.addDays(today, (target - weekdayOf(today) + 7) % 7 || 7);
  /** Il giorno della settimana `target` nella prossima settimana, da lunedì a domenica. */
  const weekdayNextWeek = (target, today) => utils.addDays(today, 7 - weekdayOf(today) + target);

  /** Lo stesso giorno, `count` mesi dopo; in un mese più corto è l'ultimo. */
  function addMonths(iso, count) {
    const [year, month, day] = iso.split('-').map(Number);
    const first = new Date(year, month - 1 + count, 1);
    const last = lastOfMonth(first.getFullYear(), first.getMonth() + 1);
    return isoOf(first.getFullYear(), first.getMonth() + 1, Math.min(day, Number(last.slice(8))));
  }

  /** Giorno e mese con l'anno facoltativo: senza anno è il prossimo (oggi compreso). Null se la data non esiste. */
  function withYear(day, month, yearText, today) {
    if (yearText) {
      const year = yearText.length === 2 ? 2000 + Number(yearText) : Number(yearText);
      const iso = isoOf(year, month, day);
      return utils.isISODate(iso) ? iso : null;
    }
    const year = Number(today.slice(0, 4));
    for (let y = year; y <= year + 8; y++) { // il 29 febbraio torna dopo 4 anni, o dopo 8 a cavallo del 2100
      const iso = isoOf(y, month, day);
      if (utils.isISODate(iso) && iso >= today) return iso;
    }
    return null;
  }

  /** Il prossimo giorno `day` di un mese, oggi compreso. */
  function nextDayOfMonth(day, today) {
    if (day < 1 || day > 31) return null;
    let [year, month] = today.split('-').map(Number);
    for (let i = 0; i < 13; i++) {
      const iso = isoOf(year, month, day);
      if (utils.isISODate(iso) && iso >= today) return iso;
      month++;
      if (month > 12) { month = 1; year++; }
    }
    return null;
  }

  /** La Pasqua di un anno (calcolo di Meeus per il calendario gregoriano). */
  function easter(year) {
    const a = year % 19;
    const b = Math.floor(year / 100);
    const c = year % 100;
    const d = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
    const e = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - d - (c % 4)) % 7;
    const n = d + e - 7 * Math.floor((a + 11 * d + 22 * e) / 451) + 114;
    return isoOf(year, Math.floor(n / 31), (n % 31) + 1);
  }

  const HOLIDAYS = {
    epifania: [6, 1], befana: [6, 1], ferragosto: [15, 8], ognissanti: [1, 11], immacolata: [8, 12],
    'vigilia di natale': [24, 12], natale: [25, 12], 'santo stefano': [26, 12], 'san silvestro': [31, 12], capodanno: [1, 1]
  };

  /** Il giorno di una festa, il prossimo da oggi in poi se la frase non dice l'anno. */
  function holiday(name, yearText, today) {
    const fixed = HOLIDAYS[name];
    if (fixed) return withYear(fixed[0], fixed[1], yearText, today);
    const inYear = year => utils.addDays(easter(year), name === 'pasqua' ? 0 : 1); // l'altra è Pasquetta
    if (yearText) return inYear(Number(yearText));
    const year = Number(today.slice(0, 4));
    return inYear(year) >= today ? inYear(year) : inYear(year + 1);
  }

  const DAY_NUMBER = '(?:\\d{1,2}|primo|' + words(1, 31) + ')';
  const dayNumber = word => (word === 'primo' ? 1 : toNumber(word));
  const NUMERIC = '(?:20\\d\\d-\\d\\d-\\d\\d|\\d{1,2}/\\d{1,2}(?:/(?:\\d{4}|\\d{2}))?|\\d{1,2}-\\d{1,2}-(?:\\d{4}|\\d{2})|\\d\\d-\\d\\d|\\d{1,2}\\.\\d{1,2}\\.\\d{4})';
  const DAY_MONTH = '(' + DAY_NUMBER + ')[°º]?(?: di)? (' + MONTH + ')' + YEAR;

  /** «15/11», «15-11-2026», «15.11.2026», «2026-11-15». */
  function numericDate(text, today) {
    if (/^\d{4}/.test(text)) return utils.isISODate(text) ? text : null;
    const [day, month, year] = text.split(/[/.-]/);
    return withYear(Number(day), Number(month), year, today);
  }

  /** «15 novembre», «primo maggio 2027», «8 dic» (con i mesi abbreviati il numero è in cifre: «due mar…» è altro). */
  function dayMonth(day, month, year, today) {
    if (MONTHS.indexOf(month) < 0 && !/^\d/.test(day)) return null;
    return withYear(dayNumber(day), monthNumber(month), year, today);
  }

  /** «Domani», «domani mattina»… con la parte del giorno che la parola dice già. */
  const NAMED_DAYS = [
    ['((?:oggi|stamattina|stamani|stamane|stasera|stanotte|questa mattina|questo pomeriggio|questa sera|questa notte|in giornata)(?: (?:presto|tardi))?)', 0],
    ['(dopo\\s*domani)', 2],
    ['(domattina(?: presto)?|domani)', 1]
  ];

  // Le parole davanti a un giorno se ne vanno con lui: «entro venerdì», «per il 15 novembre», «la riunione di lunedì»
  const LEAD = '((?:(?:a partire )?(?:(?:entro (?:e )?)?non oltre|' + MOST + '|entro massimo|per|entro|verso|di|del|della|da|dal|dalla|a|ad|al|alla|il|la|in|nel|nella|questo|questa|prima|dopo) |' +
    '(?:l|d|dell|dall|all|nell|quest)\'\\s*)*)';
  const BY = /(?:^| )(?:entro|oltre|massimo|tardi) /; // «entro venerdì», «entro e non oltre il 15», «al massimo lunedì»

  /**
   * I giorni che si dicono, in ordine: [schema dopo LEAD, (gruppi, oggi, come) → giorno, [primo, ultimo] o null, opzioni].
   * Con [primo, ultimo] il giorno è largo («nel weekend»): vale il primo, o l'ultimo con «entro».
   */
  const DAY_RULES = [
    // «sabato 14 novembre», «sabato 14/11»: conta la data
    [DAY + '(?: (?:il )?|\\s*,\\s*)' + DAY_MONTH, ([day, month, year], today) => dayMonth(day, month, year, today)],
    [DAY + '(?: (?:il )?|\\s*,\\s*)(' + NUMERIC + ')', ([text], today) => numericDate(text, today)],
    // «sabato 14»: il prossimo 14, se è un sabato (altrimenti il numero dice altro: «sabato 3 amici a cena»)
    ['(' + DAY + ') (?:il )?(\\d{1,2})' + NOT_THINGS, ([word, day], today) => {
      const next = nextDayOfMonth(Number(day), today);
      const later = next && nextDayOfMonth(Number(day), utils.addDays(next, 1));
      return [next, later].find(iso => iso && weekdayOf(iso) === weekdayNumber(word)) || null;
    }],
    // «venerdì della settimana prossima», «la settimana prossima venerdì»
    ['(' + DAY + ')(?: (?:della|nella|la))? ' + NEXT_WEEK, ([word], today) => weekdayNextWeek(weekdayNumber(word), today)],
    [NEXT_WEEK + '(?:\\s*,)? (?:di |il |la )?(' + DAY_FULL + ')', ([word], today) => weekdayNextWeek(weekdayNumber(word), today)],
    // «lunedì prossimo» è quello della settimana prossima; «il prossimo lunedì» il primo che arriva (non domani: si direbbe «domani»)
    ['(' + DAY + ') prossim[oa]', ([word], today) => weekdayNextWeek(weekdayNumber(word), today)],
    ['prossim[oa] (' + DAY_FULL + ')', ([word], today) => nextWeekday(weekdayNumber(word), utils.addDays(today, 1))],
    ['(' + DAY + ')(?: (?:che viene|ventur[oa]))?(?! (?:santo|grasso|di pasqua|dell\'\\s*angelo)(?![a-z]))', ([word], today, { lead }) =>
      (/quest[oa] $/.test(lead) && weekdayNumber(word) === weekdayOf(today) ? today : nextWeekday(weekdayNumber(word), today)), { name: true }],
    ['(' + NUMERIC + ')' + NOT_THINGS, ([text], today) => numericDate(text, today)],
    [DAY_MONTH, ([day, month, year], today) => dayMonth(day, month, year, today)],
    // Le feste solo quando sono un giorno: «a Natale», «entro Pasqua», «la vigilia di Natale»; «i regali di Natale» no
    ['((?:giorno (?:di|della|dell\'\\s*) ?)?)(' + Object.keys(HOLIDAYS).join('|') + '|pasquetta|lunedi (?:di pasqua|dell\'\\s*angelo)|pasqua)' + YEAR,
    ([day, name, year], today, { lead, part }) => {
      if (!day && !part && !/^(?:vigilia|lunedi)/.test(name) && !/(?:^| )(?:a|ad|al|alla|entro|oltre|massimo|tardi(?: di)?|verso|prima (?:di|del|della)|dopo(?: la)?) $|all' ?$/.test(lead)) return null;
      return utils.addDays(holiday(name.replace(/\s+/g, ' '), year, today), /nott/.test(part) ? -1 : 0); // «la notte di Natale» comincia la sera prima
    }],
    // «il 15», «l'8», «dal 3», «la mattina del 23», «il giorno 15»
    ['(?:giorno )?(\\d{1,2})[°º]?' + NOT_THINGS + '(?: (?:del|di) (' + NEXT_MONTH + ')| (?:di questo|del) mese| prossimo)?', ([day, nextMonth], today, { lead, part }) => {
      if (!/(?:^| )(?:il|al|dal|l'|all'|dall') ?$/.test(lead) && !((part || /^prima /.test(lead)) && /(?:^| )(?:del|dell') ?$/.test(lead))) return null;
      return nextDayOfMonth(Number(day), nextMonth ? addMonths(today.slice(0, 8) + '01', 1) : today);
    }],
    // In lettere solo dove non può essere altro: «pagare l'affitto il primo», ma «leggere il primo capitolo»
    ['(primo|' + words(2, 31) + ')(?: (?:del|di) (' + NEXT_MONTH + ')| del mese|' + PHRASE_END + '|(?= ' + INFINITIVE + '))', ([word, nextMonth], today, { lead }) =>
      (/(?:^| )(?:il|dal|al|l'|dall'|all') ?$/.test(lead) ? nextDayOfMonth(dayNumber(word), nextMonth ? addMonths(today.slice(0, 8) + '01', 1) : today) : null)],
    // «a fine mese», «a metà novembre», «inizio anno»
    ['(fine|meta|inizio)(?: (?:di|del|dell\'))? (?:(' + NEXT_MONTH + ')|(mese|anno)|(' + MONTH_FULL + ')' + YEAR + ')', (groups, today) => wide(partOfPeriod(groups, today))],
    ['(prossimo )?' + WEEKEND + '( prossimo| che viene)?', ([before, after], today) => {
      const far = before || / prossimo/.test(after || '');
      const saturday = far ? weekdayNextWeek(6, today) : weekdayOf(today) >= 6 ? today : nextWeekday(6, today);
      return [saturday, weekdayOf(saturday) === 7 ? saturday : utils.addDays(saturday, 1)];
    }],
    [NEXT_WEEK, (groups, today) => [weekdayNextWeek(1, today), weekdayNextWeek(7, today)]],
    [NEXT_MONTH, (groups, today) => monthAt(addMonths(today.slice(0, 8) + '01', 1))],
    ['(?:anno prossimo|prossimo anno)', (groups, today) => [Number(today.slice(0, 4)) + 1 + '-01-01', Number(today.slice(0, 4)) + 1 + '-12-31']],
    // «a gennaio», «entro marzo», «nel mese di aprile», «scadenza maggio»; «la bolletta di gennaio» no
    ['(mese di )?(' + MONTH_FULL + ')' + YEAR, ([named, month, year], today, { lead, left, due }) => {
      const said = named ? /(?:^| )(?:nel|al|dal|(?:per|entro|oltre|verso) il) $/ :
        /(?:^| )(?:a|ad|in|per|entro|oltre|massimo|tardi(?: di)?|da|verso|prima di|dopo) $/;
      if (!said.test(lead) && (lead || !/(?:^|\s)scadenza(?:\s+e)?\s*:?\s*$/.test(left))) return null;
      return namedMonth(monthNumber(month), year, today, /prima di $/.test(lead) ? 'after' : due || BY.test(lead) || /(?:^| )dal? $/.test(lead) ? 'now' : null);
    }],
    // «entro la settimana», «entro la fine della settimana», «entro questo mese», «entro l'anno»: finché dura
    ['(?:fine della )?(settimana|mese|anno)(?! (?:prossim[oa]|scors[oa]|che|entrante|di|del|della|dopo|santa|bianca)(?![a-z]))', ([unit], today, { lead }) => {
      if (!BY.test(lead)) return null;
      return wide(unit === 'settimana' ? utils.addDays(today, 7 - weekdayOf(today)) : partOfPeriod(['fine', '', unit], today));
    }]
  ];

  const wide = iso => iso && [iso, iso];
  /** Il primo e l'ultimo giorno del mese che comincia con `first`. */
  const monthAt = first => first && [first, lastOfMonth(Number(first.slice(0, 4)), Number(first.slice(5, 7)))];

  /**
   * Un mese detto per nome: [primo, ultimo]. Quello in corso («a gennaio», detto a gennaio) comincia da oggi; se sta per finire è
   * quello dell'anno dopo, ma non con `which` 'now', per quello che scade o comincia in quel mese. 'after': quello che deve ancora
   * cominciare («prima di gennaio»).
   */
  function namedMonth(month, year, today, which) {
    const first = withYear(1, month, year, which === 'after' ? utils.addDays(today, 1) : today.slice(0, 8) + '01');
    const [from, to] = monthAt(first);
    if (from > today || to < today) return [from, to];
    return year || which === 'now' || utils.daysBetween(today, to) >= 7 ? [today, to] : monthAt(addMonths(first, 12));
  }

  /** «Fine mese», «metà novembre», «inizio anno»: il prossimo da oggi in poi. */
  function partOfPeriod([which, nextMonth, period, month, year], today) {
    if (period === 'anno') {
      if (which === 'inizio') return withYear(1, 1, null, utils.addDays(today, 1));
      return which === 'meta' ? withYear(30, 6, null, today) : withYear(31, 12, null, today);
    }
    const dayIn = first => {
      if (which === 'inizio') return first;
      return which === 'meta' ? first.slice(0, 8) + '15' : monthAt(first)[1];
    };
    const thisMonth = today.slice(0, 8) + '01';
    if (month) {
      const first = withYear(1, monthNumber(month), year, thisMonth);
      return year || dayIn(first) >= today ? dayIn(first) : dayIn(addMonths(first, 12));
    }
    if (nextMonth) return dayIn(addMonths(thisMonth, 1));
    return dayIn(thisMonth) >= today ? dayIn(thisMonth) : dayIn(addMonths(thisMonth, 1));
  }

  const EDGE_LEFT = new RegExp('(?:^|[,;:' + HOLE + '])\\s*$');
  const EDGE_RIGHT = new RegExp('^\\s*(?:$|[,;:.!?' + HOLE + '])');
  const PART_BEFORE = '(?:(?:la|il|nella|nel|in|di|per la|per il|entro la) )?(' + PART + ')';

  /** «Gio» in «cena con Gio» è una persona: un giorno abbreviato non ha la maiuscola a metà frase né «con» o «per» davanti. */
  function isName(scan, piece, word) {
    if (WEEKDAYS_SHORT.indexOf(word) < 0) return false;
    const capital = /^[A-Z]/.test(piece.raw.slice(-word.length));
    return (capital && !/(?:^|[.!?:])\s*$/.test(scan.left(piece))) ||
      (/^(?:gio|sab|dom|mar)$/.test(word) && (Boolean(piece.groups[0]) || /(?:^|\s)(?:con|e)\s+$/.test(scan.left(piece))));
  }

  /**
   * Il giorno detto: { date, vague, part }. `vague`: la frase lo dice largo («nel weekend», «prima di venerdì»), e il
   * giorno l'hanno scelto le regole. `part` è la parte del giorno attaccata: «domani sera», «la mattina del 23».
   * Per dayIn() anche `last`, l'ultimo se è largo, `lead`, le parole davanti («dal »), e `start`, dove comincia; per le
   * scadenze il pezzo (`piece`) e il giorno della settimana, se è detto solo quello (`weekday`, da 1 a 7). Con `only` valgono
   * soltanto i pezzi che le vanno bene.
   */
  function findDay(scan, now, only = null) {
    const today = utils.todayISO(now);
    const finish = (piece, days, own, weekday = 0) => {
      const lead = piece.groups[0].replace(/\s+/g, ' ');
      const [from, to] = Array.isArray(days) ? days : [days, days];
      piece.take();
      const part = scan.after(piece, PART_SAID) || scan.after(piece, PART_BARE) || (/^d/.test(lead) && scan.before(piece, PART_BEFORE));
      const before = /(?:^| )prima /.test(lead);
      const after = /(?:^| )dopo /.test(lead);
      const week = before && scan.before(piece, '(?:(?:il|al|la|nella) )?(giorno|settimana)') === 'settimana'; // «la settimana prima di Natale»
      let date = BY.test(lead) ? to : from;
      if (before) date = [utils.addDays(from, week ? -7 : -1), today].sort()[1]; // mai prima di oggi
      if (after) date = utils.addDays(to, 1);
      return {
        date, vague: before || after || Array.isArray(days), part: partOf(part || own),
        last: before || after ? date : to, lead, start: piece.start, piece, weekday
      };
    };
    for (const [pattern, ahead] of NAMED_DAYS) {
      const piece = scan.find(LEAD + pattern, only);
      if (!piece) continue;
      const date = utils.addDays(today, ahead);
      const found = finish(piece, date, piece.groups[1]);
      // «Domani venerdì», «oggi, giovedì 29 ottobre»: lo stesso giorno detto due volte
      scan.after(piece, WEEKDAYS[weekdayOf(date) % 7] + '(?: ' + Number(date.slice(8)) + '(?: ' + MONTHS[Number(date.slice(5, 7)) - 1] + ')?)?');
      return found;
    }
    const ahead = scan.find(LEAD + '(?:tra|fra) (?:circa )?(' + COUNT + ') (giorn[io]|settiman[ae]|mes[ei]|ann[io])', only) ||
      scan.find('((?:' + AT_MOST + ' )?(?:(?:entro (?:e )?)?non oltre |entro (?:(?:al )?massimo )?))(?:(?:i|le) prossim[ie] )?(' + COUNT + ') (giorn[io]|settiman[ae]|mes[ei]|ann[io])', only);
    if (ahead) {
      const count = toNumber(ahead.groups[1]);
      const unit = ahead.groups[2];
      return finish(ahead, /^g/.test(unit) ? utils.addDays(today, count) : /^s/.test(unit) ? utils.addDays(today, count * 7) :
        addMonths(today, count * (/^m/.test(unit) ? 1 : 12)));
    }
    for (const [pattern, read, options] of DAY_RULES) {
      let days = null;
      const piece = scan.find(LEAD + pattern, found => {
        if ((only && !only(found)) || (options && options.name && isName(scan, found, found.groups[1]))) return false;
        const lead = found.groups[0].replace(/\s+/g, ' ');
        const left = scan.left(found);
        const part = (regexOf(START + PART_BEFORE + '\\s+$').exec(left) || [])[2];
        days = read(found.groups.slice(1), today, { lead, part, left, due: Boolean(only) });
        return Boolean(days);
      });
      if (piece) return finish(piece, days, null, options && options.name ? weekdayNumber(piece.groups[1]) : 0);
    }
    return null;
  }

  /* ---------- Scadenza (P-021, passo 21.1) ---------- */

  const EXPIRES = '(?:(?:e|ed|che) )?scad(?:e|ono|ra|ranno)';
  const EXPIRY = '(?:' + EXPIRES + '|(?:(?:con|in|la|data di) )*scadenza(?: e)?)(?:\\s*:)?';
  // «Vedere cosa scade domani», «quando scade la tessera»: qui si cerca quello che scade
  const ASKED = /(?:^|[^a-z])(?:cos[ae]|che|chi|cio|quando|se|dove|quell[oaie]|quant[oaie]|qual[ei]?)\s+$/;
  // «Il giorno prima di Natale», «due ore prima di lunedì»: è un momento
  const JUST_BEFORE = /(?:^|[^a-z])(?:giorn[oi]|settiman[ae]|mes[ei]|or[ae]|minut[oi]|mattin[ao]|pomeriggio|sera|notte|poco|subito|appena)\s+$/;

  /**
   * Entro quando. Tre modi: «entro venerdì», «entro e non oltre il 15», «al massimo lunedì», «prima di Natale» (il giorno prima);
   * «scade lunedì», «con scadenza il 15», «domani scade il bollo»; e, con la parola all'inizio, «scade il bollo il 31 gennaio», «scadenza bollo
   * 31 gennaio». Come findDay(), con `said`: c'è «scade» o «scadenza». Quelle parole vanno via dal titolo, tranne nell'ultimo
   * modo, dove lo aprono. `alone`: non resta altro («scadenza venerdì»), e allora è solo un giorno. null se la frase non lo dice.
   */
  function findDeadline(scan, now) {
    const first = regexOf('^\\s*(?:' + REMEMBER + ' (?:che )?)?(?:(' + EXPIRES + ')|(?:la )?scadenza)(?= )').exec(scan.right({ end: 0 }));
    const day = findDay(scan, now, piece => {
      const lead = piece.groups[0].replace(/\s+/g, ' ');
      const left = scan.left(piece);
      if (BY.test(lead)) return true;
      if (/(?:^| )prima d(?:i|el|ella) |(?:^| )prima dell'/.test(lead)) return !JUST_BEFORE.test(left);
      if (/(?:^| )(?:prima|dopo|verso|da|dal|dalla) |(?:^| )dall'/.test(lead)) return false;
      if (regexOf('^\\s*' + AT_MOST + '(?! (?:\\d|' + words(1, 120) + '|un)(?![a-z]))' + END).test(scan.right(piece))) return true; // «venerdì al massimo»
      const word = regexOf(START + EXPIRY + '\\s*$').exec(left);
      if (word) return !ASKED.test(left.slice(0, word.index + word[1].length));
      if (first) return !/^(?:di|del|della) |^d(?:ell)?'/.test(lead); // «scade la tessera di sabato»
      return !ASKED.test(left) && regexOf('^\\s*' + EXPIRES + '(?![a-z])').test(scan.right(piece));
    });
    if (!day) return null;
    if (day.date === utils.todayISO(now)) day.date = day.last; // «scade a gennaio», detto a gennaio: è cominciato, vale l'ultimo giorno
    scan.after(day.piece, BY.test(day.lead) && /^\s+massimo/.test(scan.raw(day.piece)) ? 'massimo' : '(?:e non oltre|' + AT_MOST + ')'); // Massimo è un nome
    const besideDay = piece => regexOf('^\\s*' + HOLE).test(scan.right(piece)) || regexOf(HOLE + '\\s*$').test(scan.left(piece));
    const word = scan.find(EXPIRY, piece => besideDay(piece) || Boolean(first && first[1] && piece.end === first[0].length));
    if (!word) return { ...day, said: Boolean(first), alone: false };
    word.take();
    const alone = isOpener(cleanTitle(scan.rest(), true, DATED));
    word.kept = alone;
    return { ...day, said: true, alone };
  }

  /**
   * Il giorno in un pezzo di frase, per chi ne legge più di uno (js/away.js: «dal 2 al 9 gennaio»): { from, to, lead, start,
   * rest }, con `to` diverso da `from` se è largo («nel weekend»), `lead` e `start` come in findDay() e `rest` il pezzo senza
   * il giorno. null se non c'è.
   */
  function dayIn(text, now) {
    const scan = scanner(sourceOf(text));
    const day = findDay(scan, now);
    return day && { from: day.date, to: day.last, lead: day.lead, start: day.start, rest: scan.rest() };
  }

  /** Una parte del giorno detta per conto suo: «nel pomeriggio chiamare Marco», «passeggiata la mattina presto». */
  function findPart(scan) {
    const said = scan.find('(?:in|nel|nella) (' + PART + '|' + PART_NOUN + ')' + OF_SOMETHING) ||
      scan.find('(di|la|il|al|verso|entro) (' + PART + ')' + OF_SOMETHING, piece => {
        const left = scan.left(piece);
        if (/(?:^|\s)per\s+$/.test(left)) return false; // «crema per la notte»
        // «Leggere di sera», ma non «corso di sera»
        return EDGE_LEFT.test(left) || (EDGE_RIGHT.test(scan.right(piece)) && (piece.groups[0] !== 'di' || /r(?:e|si|lo|la|li|le|ne)\s+$/.test(left)));
      });
    return said ? partOf(said.take().groups.pop()) : null;
  }

  /* ---------- Più giorni ---------- */

  const POINT = '(?:(?:' + DAY + ' )?\\d{1,2}(?:/\\d{1,2}(?:/(?:\\d{4}|\\d{2}))?|[°º]?(?: ' + MONTH_FULL + '(?: 20\\d\\d)?)?)' + NOT_THINGS + '|' +
    DAY + '|oggi|domani|dopodomani)';

  /** «Dal 3 al 10 febbraio», «da domani a venerdì», e «da 1 a 10», che sono numeri. */
  const RANGE = '(?:da|dal|dalla|dall\')\\s*(' + POINT + ') (?:fino )?(?:a|al|alla|all\')\\s*(' + POINT + ')';
  const NUMBERS_ONLY = /^da\s+\d+\s+a\s+\d+$/;

  /** Il giorno d'inizio di un intervallo: «lunedì», «15 gennaio», «15» (con il mese della fine, se c'è). */
  function startDay(from, to, today) {
    const day = findDay(scanner(/^\d{1,2}$/.test(from) ? 'il ' + from : from), utils.parseISODate(today));
    const month = regexOf('(' + MONTH_FULL + ')' + YEAR).exec(to);
    if (!month || !/^(?:[a-z]+ )?\d{1,2}$/.test(from)) return day && day.date;
    const end = withYear(1, monthNumber(month[1]), month[2], today.slice(0, 8) + '01');
    const start = Number(/\d+/.exec(from)[0]);
    // «dal 28 al 3 gennaio» comincia il mese prima
    return withYear(start, Number((start > Number(/\d+/.exec(to)[0]) ? addMonths(end, -1) : end).slice(5, 7)), month[2], today);
  }

  /** «Oggi, giovedì»: non sono due giorni. */
  function sameDayTwice(text, today) {
    const [first, second, more] = text.split(/\s*,\s*/);
    const ahead = ['oggi', 'domani', 'dopodomani'].indexOf(first);
    return ahead >= 0 && more === undefined && weekdayNumber(second || '') === weekdayOf(utils.addDays(today, ahead));
  }

  /**
   * Più giorni in una frase sola: «ferie da lunedì a venerdì», «dal 15 al 20 gennaio», «sabato e domenica». Aura ne tiene uno,
   * il primo, e la frase resta intera nel titolo.
   */
  function findSpan(scan, today) {
    const range = scan.find(RANGE, piece => !NUMBERS_ONLY.test(piece.text)) || // «esercizi da 1 a 10»
      scan.find('(\\d{1,2})\\s*[-–]\\s*(\\d{1,2} ' + MONTH_FULL + ')');
    if (range) {
      const date = startDay(range.groups[0], range.groups[1], today);
      if (date) return { date, vague: false, part: null, piece: range.keep() };
    }
    // «tutto il weekend al mare», «tutta la settimana prossima ferie»
    const whole = scan.find('tutt[oa] (?:il |la )?(' + DAY_FULL + '|(?:prossimo )?' + WEEKEND + '(?: prossimo| che viene)?|' + NEXT_WEEK + '|' + NEXT_MONTH + ')');
    if (whole) return { ...findDay(scanner(whole.groups[0]), utils.parseISODate(today)), piece: whole.keep() };
    const list = scan.find('((?:oggi|domani|dopodomani|' + DAY + ')(?:(?:\\s*,\\s*(?:e )?| e | o )(?:domani|dopodomani|' + DAY + '))+|' +
      DAY + '(?:(?:\\s*[,/]\\s*(?:e )?| e | )' + DAY + ')+)',
      piece => !/[\s,/](?:Gio|Sab|Dom|Mar)(?![a-zì])/.test(piece.raw) && !sameDayTwice(piece.text, today)); // «Luca, Gio e Dom» sono persone
    if (!list) return null;
    const dates = list.groups[0].split(/[\s,/]+(?:[eo]\s+)?/).map(word => findDay(scanner(word), utils.parseISODate(today)).date);
    return { date: dates.sort()[0], vague: false, part: null, piece: list.keep() };
  }

  /* ---------- Ripetizione (P-005, passo 5.1) ---------- */

  const daysIn = list => list.match(regexOf(DAY)).map(weekdayNumber);
  const EVERY_DAY = [1, 2, 3, 4, 5, 6, 7];

  /** «Ogni due settimane», «ogni 3 giorni»: { kind, count }, o null se Aura non arriva a tanto. */
  function everyCount(count, unit) {
    const kind = { g: 'day', s: 'week', m: 'month', a: 'year' }[unit[0]];
    if (kind === 'day' && count === 15) return { kind: 'week', count: 2 }; // «ogni 15 giorni» si dice per due settimane
    if (kind === 'month' && count && count % 12 === 0) return everyCount(count / 12, 'anni');
    return count >= 1 && count <= RP.COUNT_MAX[kind] ? { kind, count } : null;
  }

  /** «Lunedì», «sabati e domeniche», «weekend», «giorni», «sera», detti ogni `count`: { kind, days, count, part }. */
  function everyFew(count, word) {
    if (/^(?:week|fine)/.test(word)) return { kind: 'week', days: [6, 7], count };
    if (regexOf('^' + DAY_LIST + '$').test(word)) return { kind: 'week', days: daysIn(word), count };
    const part = partOf(word);
    return part ? { kind: 'day', count, part } : everyCount(count, word);
  }

  const DAY_WORD = '(?:' + DAY_FULL + '|sabati|domeniche|' + WEEKEND + ')';
  const TURN = '(?:giorno|settimana|mese|anno|mattina|pomeriggio|sera|notte|' + DAY_WORD + ')';
  const TIME_NEXT = '(?=\\s*(?:$|[,;:!?]|\\.(?!\\d))| (?:alle|all\'|dalle|dall\'|ore|h|a mezz|verso|(?:(?:di|la) )?' + PART + '|\\d{1,2}[:.]\\d\\d))';

  /**
   * Le ripetizioni che Aura sa tenere, dette in tutti i modi: [schema, gruppi → { kind, days, day, count, part, feast }]. Per
   * «ogni settimana», «ogni mese» e «ogni anno» il giorno viene dopo, dalla data della frase (o da oggi); il 31 è «l'ultimo
   * giorno» del mese. `count` è ogni quanti (P-011, passo 11.2).
   */
  const REPEAT_RULES = [
    // «ogni due settimane», «una volta ogni 3 mesi», «ogni trimestre»
    ['(?:(?:una|1) volta )?ogni (' + COUNT + ') (giorn[oi]|settiman[ae]|mes[ei]|ann[oi])(?! e mezz)', ([count, unit]) => everyCount(toNumber(count), unit)],
    ['ogni (bi|tri|quadri|se)mestre', ([prefix]) => ({ kind: 'month', count: { bi: 2, tri: 3, quadri: 4, se: 6 }[prefix] })],
    // «ogni due lunedì», «un giorno sì e uno no», «a settimane alterne», «ogni altro sabato»
    ['ogni (' + COUNT + ') (' + DAY_WORD + ')', ([count, word]) => (toNumber(count) > 1 && toNumber(count) <= RP.COUNT_MAX.week ? everyFew(toNumber(count), word) : null)],
    ['un[ao]? (' + TURN + ') si(?:\\s*,)?(?: e)? (?:un[ao]?(?: [a-z]+)?|l\'\\s*altr[ao]) no', ([word]) => everyFew(2, word)],
    ['(?:(?:ad? |ogni )?(giorni|settimane|mesi|anni|mattine|sere|notti|' + DAY_WORD + '(?: e ' + DAY_WORD + ')?) altern[ie]|ogni altr[ao] (' + TURN + '))',
      groups => everyFew(2, firstOf(groups))],
    // «ogni anno», «il 12 marzo di ogni anno», «ogni 12 marzo», «ogni Natale»
    ['(?:di )?(?:ogni anno|tutti gli anni|(?:una|1) volta (?:all\'\\s*|l\'\\s*|ogni )anno)', () => ({ kind: 'year' })],
    ['ogni(?= (?:\\d{1,2}[°º]?|primo) ' + MONTH_FULL + ')', () => ({ kind: 'year' })],
    ['ogni (' + Object.keys(HOLIDAYS).join('|') + ')', ([name]) => ({ kind: 'year', feast: name.replace(/\s+/g, ' ') })],
    // «dal lunedì al venerdì», «nei giorni feriali»
    ['dal(?:la)? (' + DAY + ') al(?:la)? (' + DAY + ')', ([from, to]) => {
      const first = weekdayNumber(from);
      const count = (weekdayNumber(to) - first + 7) % 7 + 1;
      return { kind: 'week', days: EVERY_DAY.slice(0, count).map(day => (first + day - 2) % 7 + 1), range: true };
    }],
    ['(?:nei|i|tutti i|ogni|durante i) giorn[oi] (?:ferial[ei]|lavorativ[oi])', () => ({ kind: 'week', days: [1, 2, 3, 4, 5] })],
    // «ogni giorno», «ogni mattina», «tutte le sere tranne il sabato»
    ['(?:ogni giorno|tutti i giorni|ogni (' + PART + ')|tutte le (mattine|sere|notti)|tutti i (pomeriggi))' +
      '(?: (?:tranne|eccetto|escluso|esclusa|esclusi|a parte|salvo|meno)(?: (?:il|la|i|le|di|nel))? (' + DAY_LIST + '|' + WEEKEND + '))?', groups => {
      const part = partOf(firstOf(groups.slice(0, 3)));
      if (!groups[3]) return { kind: 'day', part };
      const off = /^(?:week|fine)/.test(groups[3]) ? [6, 7] : daysIn(groups[3]);
      return { kind: 'week', days: EVERY_DAY.filter(day => off.indexOf(day) < 0), part };
    }],
    // «ogni lunedì e giovedì», «tutte le domeniche», «ogni weekend»
    ['(?:ogni|tutt[ie] (?:i|le)) (' + DAY_LIST + ')', ([list]) => ({ kind: 'week', days: daysIn(list) })],
    ['(?:ogni|tutti i|nei) ' + WEEKEND, () => ({ kind: 'week', days: [6, 7] })],
    // «per 4 lunedì», «per i prossimi tre sabati»: finisce da sola (P-021, passo 21.2)
    ['per (?:i |le )?(?:prossim[ie] )?(' + COUNT + ') (' + DAY_FULL + '|sabati|domeniche)', ([count, word]) =>
      (toNumber(count) > 1 && toNumber(count) <= RP.TIMES_MAX ? { kind: 'week', days: daysIn(word), times: toNumber(count) } : null)],
    // «il martedì e il giovedì», «di sabato e di domenica», «il lunedì alle 18»
    ['(?:(?:il|la) ' + DAY_FULL + '(?:(?:\\s*,\\s*(?:e )?| e )(?:(?:il|la) )?' + DAY_FULL + ')+|di ' + DAY_FULL + '(?:(?:\\s*,\\s*(?:e )?| e )di ' + DAY_FULL + ')+)',
      (groups, piece) => ({ kind: 'week', days: daysIn(piece.text) })],
    ['(?:il|la) (' + DAY_FULL + ')' + TIME_NEXT, ([day], piece, left) =>
      (/(?:^|\s)(?:per|entro|dopo|prima|verso|di|tutto|tutta)\s+$/.test(left) ? null : { kind: 'week', days: [weekdayNumber(day)] })],
    ['(?:il|la) (' + DAY_FULL + ')(?! (?:\\d|prossim|scors|successiv|che |dopo|sant|grass|di |de))', ([day], piece, left) =>
      (EDGE_LEFT.test(left) ? { kind: 'week', days: [weekdayNumber(day)] } : null)],
    ['(?:ogni settimana|tutte le settimane|(?:una|1) volta (?:a|alla|per|ogni) settimana)', () => ({ kind: 'week' })],
    // «il 15 di ogni mese», «ogni 15 del mese», «ogni fine mese»
    ['(?:(?:il |l\'\\s*)(\\d{1,2}|primo)(?: giorno)?[°º]? di (?:ogni mese|tutti i mesi)|ogni (\\d{1,2}|primo)[°º]? del mese)', groups => {
      const day = dayNumber(firstOf(groups));
      return day >= 1 && day <= 31 ? { kind: 'month', day } : null;
    }],
    ['(?:(?:a )?ogni fine mese|(?:(?:al)?la |a )?fine di ogni mese|(?:l\'\\s*)?ultimo(?: giorno)? di ogni mese|ogni mese (?:a|alla) fine(?: mese)?)',
      () => ({ kind: 'month', day: 31 })],
    ['(?:ogni mese|tutti i mesi|(?:una|1) volta al mese)', () => ({ kind: 'month' })]
  ];

  const MONTHLY = '(?:ogni (?:' + COUNT + ' )?mes[ei]|tutti i mesi)';
  const YEARLY = '(?:ogni anno|tutti gli anni)';
  /** Le ripetizioni che Aura non sa tenere: restano intere nel titolo, e vanno cercate prima delle altre. */
  const REPEAT_HELD = [
    // «ogni primo lunedì del mese», «il secondo sabato di ogni mese», «ogni due mesi il primo lunedì»
    '(?:' + MONTHLY + '(?:\\s*,)? )?(?:il |la |l\'\\s*|ogni )?(?:prim[oa]|second[oa]|terz[oa]|quart[oa]|ultim[oa]) ' + DAY_FULL +
      ' (?:del mese|di ' + MONTHLY + '|' + MONTHLY + '|di ' + MONTH_FULL + ')',
    MONTHLY + '(?:\\s*,)? (?:il |la |l\'\\s*)(?:prim[oa]|second[oa]|terz[oa]|quart[oa]|ultim[oa]) ' + DAY_FULL,
    // Pasqua cambia giorno ogni anno: «ogni Pasqua», «ogni anno a Pasquetta»
    '(?:ogni|' + YEARLY + '(?: a)?) (?:pasqua|pasquetta)',
    '(?:a )?(?:pasqua|pasquetta) (?:di )?' + YEARLY
  ];

  /** La prima ripetizione della tabella che c'è nella frase e che va bene (`accept`), oppure null. */
  function readRepeat(scan, accept) {
    for (const [pattern, read] of REPEAT_RULES) {
      let rule = null;
      const piece = scan.find(pattern, found => {
        rule = read(found.groups, found, scan.left(found));
        return Boolean(rule) && (!accept || accept(rule, scan.left(found)));
      });
      if (piece) {
        piece.take();
        return rule.part ? rule : { ...rule, part: partOf(scan.after(piece, PART_SAID) || scan.after(piece, PART_BARE)) };
      }
    }
    return null;
  }

  /**
   * La ripetizione della frase, oppure null. Va cercata prima del giorno e dell'ora: «lunedì» da solo è un giorno. `care`: è una
   * medicina, e «ogni giorno da lunedì a venerdì» sono cinque giorni, non tutte le settimane.
   */
  function findRepeat(scan, care = false) {
    REPEAT_HELD.forEach(pattern => {
      const piece = scan.find(pattern);
      if (piece) piece.keep();
    });
    // «mezz'ora al giorno», «un'ora alla settimana»: la durata resta alla sua regola
    const each = scan.find('(?:' + AMOUNT + ') ((?:al giorno|a settimana|alla settimana|al mese))');
    if (each) {
      each.takeLast(each.groups[0].length);
      return { kind: /giorno/.test(each.groups[0]) ? 'day' : /mese/.test(each.groups[0]) ? 'month' : 'week' };
    }
    const rule = readRepeat(scan);
    if (!rule) return null;
    // «Ogni mattina dal lunedì al venerdì», «ogni giorno da lunedì a venerdì»
    if (rule.range) return { ...rule, part: (readRepeat(scan, found => found.kind === 'day' && !found.count) || rule).part || rule.part };
    if (rule.kind === 'day' && !rule.count && !care) {
      const week = scan.find('da lunedi a (venerdi|sabato)(?! (?:\\d|prossim))');
      if (week) return { kind: 'week', days: EVERY_DAY.slice(0, weekdayNumber(week.take().groups[0])), part: rule.part };
    }
    if (rule.kind === 'month' && !rule.day) {
      // «ogni due mesi a fine mese», «ogni mese l'ultimo giorno»; «il 15» lo legge la regola dei giorni
      const last = scan.find('(?:(?:a|alla|la) fine(?: del)? mese|(?:(?:il|al) |l\'\\s*|all\'\\s*)?ultimo giorno(?: del mese)?)');
      if (last) last.take();
      return last ? { ...rule, day: 31 } : rule;
    }
    if (rule.kind !== 'week') return rule;
    // Ogni quanto e in quali giorni in due pezzi: «ogni due settimane, il lunedì e il giovedì», «ogni lunedì a settimane alterne»
    const other = readRepeat(scan, (found, left) => found.kind === 'week' && Boolean(found.days) !== Boolean(rule.days) && !(found.count && rule.count) &&
      !/(?:^|\s)di\s+$/.test(left)); // «ogni lunedì, report di ogni settimana»
    if (other) return { ...rule, days: rule.days || other.days, count: rule.count || other.count, part: rule.part || other.part };
    const list = !rule.days && scan.find('(?:di )?(' + DAY_FULL + '(?:(?:\\s*,\\s*(?:e )?| e | )(?:di )?' + DAY_FULL + ')+)');
    if (list) list.take();
    return list ? { ...rule, days: daysIn(list.groups[0]) } : rule;
  }

  /* ---------- La fine di una ripetizione, e da quando si conta (P-021, passo 21.2) ---------- */

  // Quello che si fa una volta per volta: «per 8 volte», «per 10 sedute», «per 24 rate»…
  const TURNS = '(?:volt[ae]|sedut[ae]|rat[ae]|dos[ei]|session[ei]|incontr[io]|mensilita)';
  // … e quello che si conta così solo accanto alla ripetizione: «ogni martedì alle 19 per 12 lezioni», ma «ogni sera i fogli per 12 lezioni»
  const LESSONS = '(?:lezion[ei]|allenament[io]|appuntament[io]|puntat[ae])';
  const SOME_TURNS = 'per (?:un totale di |altr[ie] )?(?:(?:i|gli|le) )?(?:prossim[ie] )?(' + COUNT + ') ';
  const IN_ALL = '(?:in (?:tutto|totale))';
  /** «10 flessioni per 3 volte»: le volte sono delle flessioni. Non «alle 17 per 10 sedute», né «2 ore per 8 volte». */
  const OF_THINGS = START + '(?:' + COUNT + ') (?!(?:or[ae]|giorn[io]|settiman[ae]|mes[ei]|ann[io]|' + MONTH + ')(?![a-z]))[a-z]{3,}\\s+$';
  /** Tra la ripetizione, già letta, e un pezzo accanto ci possono essere la sua ora e il suo inizio: «ogni martedì alle 19 per 12 lezioni». */
  const BETWEEN = '(?:[\\s,]+(?:alle|dalle|ore|di|del|della|la|e|un|mezz[ao]|quarto|mattina|pomeriggio|sera|notte|presto|tardi|da|dal|dalla|oggi|domani|dopodomani|' +
    DAY + '|' + MONTH + '|' + CLOCK + '))*[\\s,]*';

  // «Per 10 giorni», «per le prossime due settimane», «per 7 giorni dopo pranzo»; non «per 10 giorni al mese», né «per due giorni prima di Natale»
  const AT_TABLE = '(?:(?:i|il|la|di|aver|ogni) )*(?:past[oi]|pranz|cen[ae]|colazion|merend|dormire|coricarsi|andare a|letto|mangia|svegli|doccia)';
  const SO_LONG = '(?:per|nei|nelle) (?:(?:i|gli|le) )?(?:prossim[ie] )?(' + COUNT + ') (giorn[io]|settiman[ae]|mes[ei]|ann[io])' +
    '(?: (?:di (?:fila|seguito)|consecutiv[ei]|inter[oaie]))?(?! (?:(?:al (?:giorno|mese)|all\'\\s*anno|a(?:lla)? settimana|ogni|fa)(?![a-z])|(?:prima|dopo)(?! ' + AT_TABLE + ')))';

  /** L'ultimo giorno di `count` giorni, settimane, mesi o anni che cominciano il giorno `from`. */
  function lastOfSpan(from, count, unit) {
    if (/^[gs]/.test(unit)) return utils.addDays(from, count * (/^s/.test(unit) ? 7 : 1) - 1);
    return utils.addDays(addMonths(from, count * (/^a/.test(unit) ? 12 : 1)), -1);
  }

  /**
   * Il giorno detto subito dopo un pezzo, letto come se cominciasse con «entro», perché di un periodo vale l'ultimo: «fino» + «a giugno»
   * è il 30. Restituisce { length, on }: quanto è lungo, e il giorno visto da un altro. null se lì non c'è un giorno.
   */
  function limitAfter(scan, piece, now) {
    const said = 'entro' + scan.right(piece);
    const read = (text, at) => findDay(scanner(text), at, found => found.start === 0);
    const day = read(said, now);
    if (!day) return null;
    const words = said.slice(0, day.piece.end);
    // «Da lunedì fino a venerdì», detto di giovedì: il venerdì dopo quel lunedì
    const again = from => (/(?:^| )(?:oggi|domani|dopo ?domani)$/.test(words.replace(/\s+/g, ' ')) ? null : read(words, utils.parseISODate(from)));
    return { length: day.piece.end - 'entro'.length, on: from => (day.date >= from ? day.date : (again(from) || {}).date || null) };
  }

  /** «Da ottobre a maggio»: { start, until }. Se è già cominciato, da oggi. */
  function monthRange([first, firstYear, last, lastYear], today) {
    const [from, to, now] = [monthNumber(first), monthNumber(last), Number(today.slice(5, 7))];
    const begun = !firstYear && (now - from + 12) % 12 <= (to - from + 12) % 12;
    const start = begun ? today : withYear(1, from, firstYear, today);
    return { start, until: monthAt(withYear(1, to, lastYear, start.slice(0, 8) + '01'))[1] };
  }

  /**
   * Quando finisce una ripetizione, se la frase lo dice: { piece, times }, «per 8 volte»; oppure { piece, until }, dove `until(from)` è
   * l'ultimo giorno buono se la prima volta è il giorno `from`. `lasting`: si conta da lì, «per 10 giorni». `start`: la frase dice
   * anche quando comincia, «dal 3 al 10 febbraio», «a gennaio». null se non lo dice, o se Aura non lo capisce: «fino all'esame».
   */
  function findEnding(scan, now, { kind, count = 1, times: own }) {
    const today = utils.todayISO(now);
    if (own) return { piece: {}, times: own };
    const beside = piece => regexOf(HOLE + BETWEEN + '$').test(scan.left(piece)) || regexOf('^' + BETWEEN + HOLE).test(scan.right(piece));
    const atEdge = piece => beside(piece) || EDGE_LEFT.test(scan.left(piece)) || regexOf('^' + BETWEEN + '(?:$|[;:.!?])').test(scan.right(piece));
    // «Ogni sera ripetere per 3 volte la poesia», «ogni giorno per 3 volte»: quante volte al giorno, non quanti giorni
    const many = piece => toNumber(piece.groups[0]) <= RP.TIMES_MAX && (kind !== 'day' || count > 1 || (toNumber(piece.groups[0]) > 4 && beside(piece)));
    const times = scan.find(SOME_TURNS + TURNS + '(?: ' + IN_ALL + ')?', piece => many(piece) && atEdge(piece) && !regexOf(OF_THINGS).test(scan.left(piece))) ||
      scan.find(SOME_TURNS + '(?:' + LESSONS + '|' + DAY_WORD + ')(?: ' + IN_ALL + ')?', piece => many(piece) && beside(piece)) ||
      scan.find('(' + COUNT + ') (?:' + TURNS + '|' + LESSONS + ') ' + IN_ALL) || scan.find(IN_ALL + ' (' + COUNT + ') (?:' + TURNS + '|' + LESSONS + ')');
    if (times) return { piece: times.take(), times: toNumber(times.groups[0]) };

    // «Lasciare per 2 giorni i ceci in ammollo ogni sera» no, «per 7 giorni dopo i pasti» sì
    const span = scan.find(SO_LONG, piece => atEdge(piece) || /^\s+(?:prima|dopo|a|ad|ai|al|alla|con|durante|in)\s/.test(scan.right(piece)));
    if (span) return { piece: span.take(), lasting: true, until: from => lastOfSpan(from, toNumber(span.groups[0]), span.groups[1]) };

    let limit = null;
    const said = scan.find('(?:(?:e )?[fs]ino|(?:per|durante) tutt[oa])(?= )', piece => {
      limit = limitAfter(scan, piece, now);
      return Boolean(limit);
    });
    if (said) {
      const whole = /tutt[oa]$/.test(said.text) && findDay(scanner('a' + scan.right(said)), now, found => found.start === 0); // «per tutto gennaio»
      const piece = scan.stretch(said.take(), limit.length);
      if (whole && whole.date > today) return { piece, start: whole.date, until: limit.on, loose: true };
      if (scan.after(piece, 'esclus[oa]')) return { piece, until: from => utils.addDays(limit.on(from), -1) };
      scan.after(piece, '(?:compres[oa]|inclus[oa])');
      return { piece, until: limit.on };
    }

    const range = scan.find(RANGE, piece => !NUMBERS_ONLY.test(piece.text) && Boolean(startDay(piece.groups[0], piece.groups[1], today)));
    if (range) {
      const start = startDay(range.groups[0], range.groups[1], today);
      const last = findDay(scanner(/^\d{1,2}$/.test(range.groups[1]) ? 'il ' + range.groups[1] : range.groups[1]), utils.parseISODate(start));
      return { piece: range.take(), start, until: () => last && last.date };
    }
    const months = scan.find('(?:da|dal mese di) (' + MONTH_FULL + ')' + YEAR + ' (?:a|ad|al mese di) (' + MONTH_FULL + ')' + YEAR);
    if (months) {
      const { start, until } = monthRange(months.groups, today);
      return { piece: months.take(), start, until: () => until };
    }
    // «Ogni lunedì di gennaio», «ogni giorno a gennaio»: solo in quel mese. «Ogni anno a gennaio» dice quando
    const month = /^(?:day|week)$/.test(kind) && scan.find('(di|a|ad|in|nel mese di|durante|durante il mese di) (' + MONTH_FULL + ')' + YEAR,
      piece => piece.groups[0] !== 'di' || regexOf(HOLE + '\\s*$').test(scan.left(piece)));
    if (!month) return null;
    const [start, last] = namedMonth(monthNumber(month.groups[1]), month.groups[2], today, null);
    return { piece: month.take(), start, until: () => last, loose: true };
  }

  // «Antibiotico per 7 giorni», «prendere lo sciroppo fino a venerdì»: una medicina si prende ogni giorno, anche se non è detto
  const TAKE = '^(?:(?:prender[ei]|prendi|dar[ei]|metter[ei]|assumere|continuare|far[ei]|finire|iniziare|cominciare) )?' +
    '(?:(?:il|lo|la|i|gli|le|un|uno|una|mezza|' + COUNT + ') |l\'\\s*|un\'\\s*)?(?!terapi|farmaci[ae]|farmacist)([a-z]+)';
  const startsWithCare = title => RP.isCare((regexOf(TAKE).exec(fold(title)) || [])[1] || '');

  const DONE_IT = '(?:(?:lo|la|li|le) (?:[a-z]+o|fai)|l\'\\s*ho [a-z]+[ts][oaie]|(?:li|le) ho [a-z]+[ts][ie])';
  /** Da quando la si fa: «da quando lo faccio», «da quando la fai» (come lo scrive Aura), «dall'ultima volta», «dopo averle cambiate», «dopo che l'ho fatto». */
  const SINCE_DONE = '(?:(?:contando|a partire|partendo|a contare) )?(?:da quando (?:' + DONE_IT + '|finisco)|dall\'\\s*ultima volta(?: che ' + DONE_IT + ')?|' +
    'dopo (?:aver(?:lo|la|li|le) [a-z]+[ts][oaie]|che ' + DONE_IT + '))';

  /**
   * La ripetizione si conta da quando la si fa? Il pezzo che lo dice, o null. Con un giorno scelto («ogni lunedì», «il 5 di ogni
   * mese») e con «ogni giorno» no: la frase resta nel titolo.
   */
  function findSinceDone(scan, { kind, days, day, count = 1 }) {
    const said = !days && !day && (kind !== 'day' || count > 1) ? scan.find(SINCE_DONE) : null;
    return said && said.take();
  }

  /** La regola con la fine detta, se dopo la prima volta, del giorno `date`, ce n'è almeno un'altra; se no quelle parole restano nel titolo. */
  function endedBy(rule, ending, date) {
    const until = ending.until ? ending.until(date) : null;
    const ended = RP.withEnd(rule, ending.until ? { until } : ending);
    if ((ending.times || until) && (ending.times || 2) > 1 && RP.nextAfter(ended, date)) return ended;
    ending.piece.kept = !ending.loose;
    return rule;
  }

  /* ---------- Avvisi (P-011, passo 11.3) ---------- */

  const AND = '(?:(?:e|ed|poi) )?';
  // Chi chiede un avviso ad Aura: «avvisami», «ricordamelo», «puoi avvisarmi»; non «dire a Marco di avvisarmi»
  const ASK_ME = AND + '(?:avvis(?:ami|aci)|avvert(?:imi|ici)|notificami|ricordamel[oaie]|(?:puoi|potresti) (?:avvisarmi|avvertirmi|ricordarmel[oaie])|' +
    'mi (?:avvisi|avverti|(?:puoi|potresti) (?:avvisare|avvertire))|me l[oaie] ricordi|(?:voglio|vorrei) essere avvisat[oa])';
  const TO_ME = '(?:mandami|dammi|fammi|mettimi|impostami|aggiungimi|voglio|vorrei|con)';
  const TO_DO = '(?:metti|imposta|aggiungi)';
  const ASK_ONE = '(?:' + ASK_ME + '|' + AND + '(?:ricordami|avvisa|avverti)|' +
    AND + '(?:(?:' + TO_ME + '|' + TO_DO + ') )?(?:(?:un|una|il|la) |l\'\\s*)?(?:avviso|promemoria|notifica))(?: (?:anche|solo))?';
  const SOME = '(2|3|due|tre) (?:avvisi|promemoria|notifiche)';
  const TIMES = '(1|2|3|una|due|tre) volt[ae]';
  const THEN = '(?:\\s*[,:]\\s*| )';
  // Quando: «un'ora prima», «il giorno prima», «con 10 minuti di anticipo», «quando manca un'ora», «all'ora esatta»
  const WHEN = '(?:(?:(?:circa|almeno) )?(?:(?:' + AMOUNT + '|(?:un|il|1) giorno|(?:la )?sera) prima|(?:con )?(?:' + AMOUNT + '|(?:un|1) giorno) (?:di |d\'\\s*)anticipo|' +
    '(?:quando )?manc(?:a|ano) ' + AMOUNT + ')|all\'\\s*(?:ora|orario|inizio)(?: esatt[ao]| precis[ao])?(?! d)|quando (?:inizia|comincia|parte)' + '(?=' + PHRASE_END + '| e | (?:il|lo|la|i|gli|le|l)(?![a-z])))';
  const WHENS = '(' + WHEN + '(?:(?:\\s*,\\s*(?:e )?| e )(?:poi )?' + WHEN + '){0,2})';
  // Quello che Aura non sa fare: «due giorni prima», «una settimana prima», «5 minuti dopo»
  const OTHER_WHEN = '(?:(?:' + COUNT + '|la|il) (?:giorn[oi]|settiman[ae]|mes[ei]|ann[oi])|' + AMOUNT + ') (?:prima|dopo)';
  const EVENING = 20 * 60;    // «la sera prima»
  const MORNING = 9 * 60;     // «compleanno di Luca il 3 gennaio, ricordamelo il giorno prima»: l'ora che la frase non dice

  /** Come si chiede un avviso, dalla forma più lunga. Due gruppi: quante volte, e quando. */
  const ALERTS = [
    AND + TO_ME + ' ' + SOME + '(?:' + THEN + WHENS + ')?',                                    // «con due avvisi, un giorno prima e un'ora prima»
    AND + '(?:' + TO_DO + ' )?' + SOME + '(?:' + THEN + WHENS + '|(?!\\s*:)' + PHRASE_END + ')', // «dentista alle 15, due avvisi»
    ASK_ONE + '(?: ' + TIMES + ')?' + THEN + WHENS,
    '()' + WHENS + '\\s*,? ' + ASK_ME + '(?! quando)',                                         // «un'ora prima avvisami»
    ASK_ME + ' ' + TIMES + '()'
  ];

  // Chi non ne vuole (P-015, passo 15.4). «Senza avviso di sfratto» è un'altra cosa; «studiare senza notifiche» resta nel
  // titolo, perché può voler dire quelle del telefono, e un avviso di troppo dà meno fastidio di uno che non arriva
  const NOTICES = '(?:avvis[oi]|promemoria|notific(?:a|he))';
  const NOT_OF = '(?! (?:di|de[il]|dell[aeo]?|degli|da[il]|dall[ao]?|dagli|al|allo|alla|ai|agli)(?![a-z]))';
  const NOT_WHEN = '(?! (?:quando|se|che|fino|finche|prima|dopo|alle|un[ao]?|\\d+|il giorno|la sera)(?![a-z]))';
  const ANY = 'nessun[oa]?';
  const NO_ALERTS = [
    AND + 'senza (?:(?:' + ANY + '|alcun[oa]?|il) |l\'\\s*)?(?!notifiche)' + NOTICES + NOT_OF,
    AND + '(?:(?:con )?(?:' + ANY + '|zero)|niente|no) ' + NOTICES + NOT_OF,
    AND + '(?:senza|non(?: (?:serve|voglio|c\'e bisogno di))?) (?:avvisarmi|avvertirmi|ricordarmel[oaie])(?: piu)?' + NOT_WHEN,
    AND + '(?:non|senza che(?: tu)?) (?:mi avvis(?:are|i)|mi avvert(?:ire|a)|me l[oaie] ricord(?:are|i))(?: piu)?' + NOT_WHEN,
    AND + 'non (?:voglio|mandarmi|darmi|mi serv(?:e|ono)|serv(?:e|ono))(?: piu)? (?:(?:l\'\\s*|(?:un|gli|il|i|la|le|' + ANY + ') )?' + NOTICES + NOT_OF +
      '|essere avvisat[oa]' + NOT_WHEN + ')'
  ];
  // Solo nella chat, per un'attività che c'è già: «togli l'avviso alla palestra», «non ricordarmi più la palestra»
  const DROP_ALERTS = [
    '(?:(?:togli|leva|rimuovi|elimina|cancella|annulla|disattiva|spegni)(?:mi)?|non (?:voglio|(?:mi )?serv(?:e|ono))(?: piu)?) ' +
      '(?:l\'\\s*avviso|gli avvisi|(?:il|i) promemoria|la notifica|le notifiche)',
    'smetti(?:la)? di (?:avvisarmi|ricordarmel[oaie]|mandarmi ' + NOTICES + ')',
    'non ricordarmi(?: piu)?(?= (?:il|lo|la|i|gli|le|l|di|del|dell[aeo]?|dei|degli)(?![a-z]))'
  ];

  // Una richiesta di avviso ha sempre una di queste parole, anche «non dimenticare la riunione, un'ora prima». Senza, gli schemi
  // qui sopra non si provano: sono i più lunghi di tutti, e la prima volta pesano più del resto della frase insieme
  const ALERT_WORDS = /avvis|avvert|notific|promemoria|ricord|dimentic|scord/;

  /** «Telefonare se non arriva nessun avviso»: il «non» di prima vuole il suo «nessuno», e Aura non c'entra. */
  function isDouble(piece, scan) {
    return /^(?:(?:e|ed|poi|con)\s+)*(?:nessun|niente|no\s)/.test(piece.text) &&
      /(?:^|[^a-z])non\s+(?:[a-z']+\s+){1,3}$/.test(scan.left(piece));
  }

  /** «Mandare un avviso un'ora prima», «avvisa la sera prima i vicini»: qui l'avviso è la cosa da fare, non una richiesta ad Aura. */
  function forAura(piece, scan) {
    if (regexOf('(?:^|[^a-z])' + INFINITIVE + '\\s+(?:(?:un|una|il|la) |l\'\\s*)?$').test(scan.left(piece))) return false;
    return !/^(?:(?:e|ed|poi)\s+)?avv(?:isa|erti)\s/.test(piece.text) || regexOf('^(?:' + PHRASE_END + '| (?:che|de[il])(?![a-z])| d[ei]ll)').test(scan.right(piece));
  }

  /** Un pezzo di WHENS: { minutes } prima dell'inizio, oppure { day: true, at } per il giorno prima (a un'ora, se è detta). */
  function readWhen(text) {
    if (/^(?:all|quando\s+[^m\s])/.test(text)) return { minutes: 0 };
    if (/giorno/.test(text)) return { day: true, at: null };
    if (/sera\s+prima/.test(text)) return { day: true, at: EVENING, evening: true };
    return { minutes: minutesOf(regexOf(AMOUNT).exec(text)[0]) };
  }

  /** «Alle 14», «mercoledì sera», «domani»: un momento e nient'altro, oppure null. */
  function readMoment(text, now) {
    const scan = scanner(text);
    const clock = findClock(scan);
    const day = findDay(scan, now);
    const part = (clock && clock.part) || (day && day.part) || findPart(scan);
    return (clock || day || part) && !cleanTitle(scan.rest(), true, DATED) ? { clock, date: day && day.date, part } : null;
  }

  /**
   * L'avviso che la frase chiede: { piece, whens, count, of }, oppure null. `whens` sono i momenti detti (readWhen o
   * readMoment), null se Aura non sa tenerli; `count` quante volte, null se non è detto. `of`: «avvisami un'ora prima di
   * cena» vale solo se la frase dice quando è la cena. `none`: non ne vuole («senza avviso»; con `chat` anche «togli
   * l'avviso»). Va cercato per primo: «un'ora prima» non è una durata.
   */
  function findAlert(scan, now, chat = false) {
    if (!ALERT_WORDS.test(scan.right({ end: 0 }))) return null;
    const none = NO_ALERTS.concat(chat ? DROP_ALERTS : [])
      .reduce((found, pattern) => found || scan.find(pattern, piece => !isDouble(piece, scan)), null);
    if (none) {
      const piece = none.take();
      scan.before(piece, '([.;:])', '()');
      return { piece, whens: [], count: null, of: false, none: true };
    }
    const mine = piece => forAura(piece, scan);
    const other = scan.find('(?:' + ASK_ONE + '|' + AND + '(?:' + TO_ME + ' )?' + SOME + ')(?: ' + TIMES + ')?' + THEN + OTHER_WHEN, ({ text }) =>
      !regexOf('(?:' + AMOUNT + '|(?:^| )(?:un|il|1) giorno) prima$').test(text));
    if (other) {
      other.keep();
      return null;
    }
    const asked = ALERTS.reduce((found, pattern) => found || scan.find(pattern, mine), null);
    // «Ricordami la riunione di domani alle 15 un'ora prima»
    const said = asked || scan.find('()' + WHENS + PHRASE_END, piece =>
      /prima$/.test(piece.text) && regexOf('^\\s*(?:' + REMEMBER + '|' + ASK_ME + ')(?![a-z])').test(scan.left(piece)));
    if (!said) return findAlertAt(scan, now);
    const [times, list] = said.groups;
    const piece = said.take();
    const whens = list ? list.match(regexOf(WHEN)).map(readWhen) : [];
    // «il giorno prima alle 18», «la sera prima alle 9»
    const last = whens[whens.length - 1];
    const clock = last && last.day && scan.after(piece, '(' + SAID_CLOCK + ')');
    if (clock) {
      const { from, part } = findClock(scanner(clock));
      last.at = dayMinutes(from, part ? part.name : last.evening ? 'sera' : null) % DAY_MINUTES;
      last.evening = false;
    }
    const more = scan.after(piece, '((?:e )?' + OTHER_WHEN + ')');
    const of = scan.after(piece, '(che(?: (?:inizi|cominci|parta))?|di|del|dello|della|dei|degli|delle)') || scan.after(piece, '(dell\'\\s*)(?=[a-z])', '') ||
      (/quando\s+[^m\s][a-z]+$/.test(piece.text) && !regexOf('^' + PHRASE_END).test(scan.right(piece))); // «quando inizia la partita»
    scan.before(piece, '([.;:])', '()');
    return { piece, whens: more ? null : whens, count: times ? toNumber(times) : null, of: Boolean(of) || !asked };
  }

  /**
   * «Riunione domani alle 15, avvisami alle 14», «… ricordamelo stasera»: { piece, whens } con quel momento. Se prima non c'è
   * un'ora, il momento è quello dell'attività («chiamare Luca, ricordamelo domani alle 9»): va via solo il verbo, come
   * quando è da solo alla fine («dentista domani alle 15, ricordamelo»). Resta se è tutta l'attività («domani alle 9 avvisami»).
   */
  function findAlertAt(scan, now) {
    const ask = '(?:' + ASK_ME + '|' + AND + 'ricordami)';
    const readLeft = piece => {
      const left = scan.left(piece);
      const before = scanner(left);
      const repeat = findRepeat(before);
      const hour = Boolean(findRange(before) || findMoment(before, now) || findClock(before, true));
      const dated = Boolean(findDay(before, now) || repeat || hour);
      return cleanTitle(before.rest(), true, DATED) && !/(?:^|[^a-z])(?:quando|se|appena|finche)(?![a-z])/.test(left) ? { hour, dated } : null;
    };
    let moment = null;
    let left = null;
    const said = scan.find(ask + ' ([^,;]{2,60})' + PHRASE_END, piece => {
      moment = readMoment(piece.groups[0], now);
      left = moment && readLeft(piece);
      return Boolean(left);
    });
    if (said && left.hour) {
      const piece = said.take();
      scan.before(piece, '([.;:])', '()');
      return { piece, whens: [moment], count: null, of: false };
    }
    const verb = said ? scan.find(ask, piece => piece.start === said.start) :
      scan.find(ask + '(?: prima| come (?:sempre|al solito))?' + PHRASE_END, piece => (readLeft(piece) || {}).dated);
    if (verb) verb.take();
    return null;
  }

  /** Quanto manca all'inizio (`start`, in minuti) da un momento detto (readMoment); −1 se Aura non ci arriva. */
  function leadFrom({ clock, date, part }, when, start) {
    const days = date ? utils.daysBetween(date, when.date) : null;
    if (!clock && !part) return days === 1 ? DAY_MINUTES : days === 0 ? start - MORNING : -1; // «ricordamelo mercoledì»
    const at = (clock ? dayMinutes(clock.from, part && part.name) : minutesIn(part.time)) % DAY_MINUTES;
    if (days !== null) return days * DAY_MINUTES + start - at;
    // Senza il giorno: l'ultima volta che è quell'ora prima dell'attività, di mattina o di sera se la frase non lo dice
    const hours = clock && !part && !clock.from.exact ? [at, (at + DAY_MINUTES / 2) % DAY_MINUTES] : [at];
    return Math.min(...hours.map(hour => (start - hour + DAY_MINUTES) % DAY_MINUTES));
  }

  /**
   * L'avviso detto, messo d'accordo con il giorno e l'ora della frase: { lead, alerts, minutes }. `lead` sono i minuti prima,
   * `alerts` quante volte (null se la frase non lo dice), `minutes` l'ora dell'attività: con «il giorno prima» e senza
   * un'ora la scelgono le regole, perché senza un'ora non c'è nessun avviso. null se Aura non sa farlo: resta nel titolo.
   * Con `none` l'anticipo è Aura.tasks.NO_ALERT, «Nessuno».
   */
  function settleAlert({ whens, count, of, none = false }, when, hasClock, today) {
    if (none) return { lead: Aura.tasks.NO_ALERT, alerts: null, minutes: when.minutes };
    if (!whens || (of && !hasClock && !when.date)) return null;
    let start = when.minutes;
    if (start === null && when.date && when.date > today && whens.some(({ day }) => day)) {
      start = Math.min(MORNING, ...whens.map(({ at }) => at).filter(Number.isInteger)); // «il giorno prima alle 8»: anche lei alle 8
    }
    const leads = whens.map(({ day, at, evening, minutes, ...moment }) => {
      if (minutes !== undefined) return minutes;
      if (day && at === null) return DAY_MINUTES;
      if (start === null) return -1;
      if (!day) return leadFrom(moment, when, start);
      return evening ? Math.min(DAY_MINUTES, DAY_MINUTES - at + start) : DAY_MINUTES - at + start;
    }).filter((lead, i, list) => list.indexOf(lead) === i).sort((a, b) => b - a);
    if (leads.some(lead => lead < 0 || lead > DAY_MINUTES)) return null;
    const alerts = count || (leads.length > 1 ? leads.length : null);
    if (leads.length > 1) {
      const plan = Aura.reminders.alertPlan({ lead: leads[0], alerts }).map(item => -item.minutes);
      if (plan.length !== leads.length || plan.some((lead, i) => lead + 0 !== leads[i])) return null;
    }
    return { lead: leads.length ? leads[0] : null, alerts, minutes: start };
  }

  /* ---------- Quello che resta nel titolo ---------- */

  const UNITS = '(?:chil[io]|kg|litr[io]|l|ett[io]|tazz[ae]|bicchier[ei]|cucchia[io]|pizz[ae]|tort[ae]|dose|porzion[ei]|confezion[ei]|' +
    'bust[ae]|panett[io]|giornata|pagin[ae])';

  /** Le cose che somigliano a un'ora, a una durata o a un giorno e non lo sono, o che Aura non sa tenere: restano intere. */
  const HELD = [
    'ogni (?:' + COUNT + ' (?:or[ae]|minut[io]|giorn[io]|settiman[ae]|mes[ei]|ann[io])|' + AMOUNT + '|ora)', // «ogni 2 ore», «ogni 100 giorni»
    'per (?:(?:i|le) (?:prossim[ie] )?)?' + COUNT + ' (?:giorn[io]|settiman[ae]|mes[ei]|ann[io])',               // «ogni giorno per 7 giorni»
    'fino (?:alle |all\'\\s*)' + CLOCK + ' di (?:domani|dopodomani|' + DAY_FULL + ')',
    '(?:avvisami |ricordamelo )?(?:circa )?' + AMOUNT + ' (?:prima|fa)',                                                 // «mezz'ora prima di cena»
    DAY_FULL + ' scors[oa]',
    '\\d{1,2}/\\d{1,2} (?:(?:di|d\'\\s*) ?)?' + UNITS,                                                                    // «1/2 chilo»
    '(?:assistenza|supporto|servizio|apert[aeio]|attiv[aeio]|disponibil[ei]) 24/7'
  ];

  function hold(scan) {
    HELD.forEach(pattern => {
      for (let piece = scan.find(pattern); piece; piece = scan.find(pattern)) piece.keep();
    });
    // «un'ora dopo pranzo…» all'inizio; «corsa 30 minuti dopo cena» invece dura 30 minuti
    const after = scan.find(AMOUNT + ' dopo(?= )', piece => EDGE_LEFT.test(scan.left(piece)));
    if (after) after.keep();
  }

  /* ---------- La lista (P-013, passo 13.3) ---------- */

  const escape = text => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  // Tra «lista» e il suo nome: «lista della spesa», «lista di Casa», «lista per il lavoro»; e un segno: «lista «Casa»»
  const OF = '(?:della|dello|delle|degli|del|dei|di) |(?:dell|d)\'\\s*';
  const FOR = 'per (?:il |la |l\'\\s*)?';
  const LIST_MARK = '(?:[^a-z0-9\\s' + HOLE + ']{1,4}\\s*)?';
  // Tra le parole di un nome: «Casa & giardino» si dice «casa e giardino», o «casa giardino»
  const IN_NAME = '(?:\\s+(?:[^a-z0-9\\s' + HOLE + ']{1,2}\\s*)?|[^a-z0-9\\s' + HOLE + ']{1,2}\\s*| e )';
  const IN_TAG = '[^a-z0-9' + HOLE + ']{0,2}'; // «#casaalmare», «#casa-al-mare»

  // Le parole che, davanti a «lista» senza «nella» né «alla», dicono che la cosa da fare è lei: «la lista della spesa»,
  // «stampa lista invitati». E così un infinito («fare lista spesa»), ma non una parola che gli somiglia («comprare pere»)
  const LIST_THING = new RegExp('^(?:l[ae]|un[a\']?|quest[ae]|quell[ae]|altr[ae]|stess[ae]|nuov[ae]|vecchi[ae]|prim[ae]|ultim[ae]|mi[ae]|tu[ae]|su[ae]|' +
    'nostr[ae]|vostr[ae]|loro|di|dell[ae]|dall[ae]|nell[ae]|all[ae]|sull[ae]|da|in|a|con|per|tra|fra|senza|su|ogni|qualche|come|e|o|fate|scrivi|prepara|stampa|manda|invia|' +
    'spedisci|compila|rivedi|verifica|aggiorna|finisci|completa|crea|guarda|cerca|trova|dai|togli|cancella|elimina|svuota|sistema|copia|' +
    'chiedi|condividi|apri|mostra|chiudi|correggi|consegna|scarica|salva|(?:ri)?(?:fai|fa|controlla|leggi|ordina))$');
  const LIKE_VERB = /^(?!(?![a-z]*[oe]gliere$)[a-z]*iere$)[a-z]+(?:[aei]r(?:e|mi|ti|si|ci|vi|lo|la|li|le|ne|gli|cela|cele|melo|mela|telo|tela)|rre)$/;
  // Finiscono come un infinito, da solo o con «mi», «lo», «ne», ma sono nomi e aggettivi; e così quelli in «-iere», a parte
  // «togliere», «scegliere» e i loro simili
  const NOT_VERB = new Set(('pere mare gare carne carni lettere camere polvere tessere carlo carla carmela birre barre carre pancarre chitarre torre torri terre serre guerre azzurre zanzare ' +
    'tartare cenere venere genere alveare altare cellulare collare capillare anticalcare antizanzare solare micellare polare lunare oculare nucleare familiare alimentare popolare ' +
    'muscolare particolare singolare nere vere intere sere fodere opere sfere cere tempere vipere pantere libere povere perle perla merlo merla tarli vermi germi armi marmi schermi ' +
    'arti parti quarti sarti scarti reparti certi aperti coperti esperti concerti deserti versi diversi persi marci cervi nervi interne esterne lanterne moderne').split(' '));
  /** Un infinito («comprare», «portarlo»), e non un nome che gli somiglia («carne», «bicchiere», «solare»). */
  const isVerb = word => LIKE_VERB.test(word) && !NOT_VERB.has(word);
  const BEFORE_NOUN = /^(?:il|lo|la|i|gli|le|un|uno|una|del|dell[oae]|dei|degli|al|all[oae]|ai|agli|con|col|\d+)$/;

  /** True se «lista», detta senza «nella» né «alla», è la cosa da fare e non il posto dove metterla. `left` è quello che c'è prima. */
  function isThing(left) {
    const [, before = '', word] = /(?:^|[^a-z0-9'])(?:([a-z0-9]+)\s+)?([a-z']+)\s+$/.exec(left) || [];
    return Boolean(word) && (LIST_THING.test(word) || (isVerb(word) && !isVerb(before) && !BEFORE_NOUN.test(before)));
  }

  /**
   * Le parole del nome di una lista. `lead` sono quelle con cui comincia che si possono non ripetere («Lista della spesa»,
   * «La spesa»), `core` le altre: vuoto se il nome è solo un'emoji.
   */
  function nameWords(name) {
    const text = fold(name.normalize('NFC')).trim();
    const words = text.match(/[\p{L}\p{N}]+/gu) || [];
    let from = 0;
    while (from < words.length - 1 && /^(?:lista|il|lo|la|i|gli|le|l|di|del|dell|della|dei|delle|degli)$/.test(words[from])) from++;
    return { text, lead: words.slice(0, from).map(escape), core: words.slice(from).map(escape) };
  }

  /** Lo schema di un nome, con `between` tra una parola e l'altra. Un'emoji in fondo («Spesa 🛒») si può non scrivere. */
  function namePattern({ text, lead, core }, between) {
    if (!core.length) return escape(text);
    const last = core[core.length - 1];
    const tail = text.slice(text.lastIndexOf(last) + last.length).trim();
    return (lead.length ? '(?:' + lead.join(between) + between + ')?' : '') + core.join(between) + (tail ? '(?:\\s*' + escape(tail) + ')?' : '');
  }

  /**
   * La lista detta nella frase, tra quelle che ci sono (`lists`, [{ id, name }]): { piece, id, how }, oppure null. Un nome che
   * non c'è resta nel titolo, con tutte le sue parole. `how`: 'to' («alla lista»), 'in' («nella lista», «sulla lista»), 'tag'
   * («#lavoro»), 'bare' («lista lavoro», da sola); con `any` anche 'from' («dalla lista», «della lista») e 'the' («la lista»),
   * che servono solo all'assistente. Va cercata per prima: una lista può chiamarsi «Weekend», o «Domani».
   */
  function findList(scan, lists, any = false) {
    if (!lists.length) return null;
    // Il nome più lungo per primo: «Casa al mare» prima di «Casa»
    const names = lists.map(list => ({ id: list.id, words: nameWords(list.name) }))
      .sort((a, b) => b.words.core.join().length - a.words.core.join().length || a.words.lead.length - b.words.lead.length);
    const oneOf = between => '(?:' + names.map(({ words }) => '(' + namePattern(words, between) + ')').join('|') + ')';
    const named = of => 'lista(?: |\\s*(?=[^a-z0-9\\s]))(?:' + of + ')?' + LIST_MARK + oneOf(IN_NAME) + '["»”]?';
    const spoken = '(?:(?:mia|nostra) )?' + named(OF + '|' + FOR);
    const forms = [
      ['to', 'alla ' + spoken],
      ['in', '(?:nella|sulla|dentro la) ' + spoken],
      ['in', '(?:in|a) ' + named(OF)], // «mettersi in lista per la casa» è un'altra cosa
      ['tag', '(?:#\\s*|(?:hashtag|cancelletto) )' + oneOf(IN_TAG)],
      any && ['from', '(?:dalla|della) ' + spoken],
      any && ['the', '(?:la|una|quella|questa) ' + spoken],
      ['bare', '["«“]?' + spoken, piece => !isThing(scan.left(piece))]
    ].filter(Boolean);
    for (const [how, pattern, accept] of forms) {
      const piece = scan.find(pattern, accept);
      if (piece) return { piece: piece.take(), id: names[piece.groups.findIndex(Boolean)].id, how };
    }
    return null;
  }

  /* ---------- Energia ---------- */

  function findEnergy(scan) {
    const explicit = scan.find('energia (bassa|media|alta)');
    if (explicit) {
      explicit.take();
      return { bassa: 'low', media: 'medium', alta: 'high' }[explicit.groups[0]];
    }
    const low = scan.find('(?:facile|leggera|leggero|veloce)');
    if (low) { low.take(); return 'low'; }
    const high = scan.find('(?:impegnativa|impegnativo|difficile|pesante|concentrazione)');
    if (high) { high.take(); return 'high'; }
    return null;
  }

  /* ---------- Titolo ---------- */

  const REMEMBER = '(?:mi ricordi|ricorda(?:mi|ti|temi|rmi|rti|rsi|re)?|(?:puoi|potresti) ricordarmi|mi (?:puoi|potresti) ricordare|' +
    'non (?:dimentic|scord)(?:are|arti|armi|arsi|hiamo))';
  const ADD = '(?:crea|creami|aggiungi|aggiungimi|metti|mettimi|inserisci|imposta|segna|segnami|fammi)';
  const ARTICLE = '(?:(?:un nuovo|una nuova|un altro|un|una|il|la) |(?:un\'altra |un\'|l\')\\s*)';

  // «Aggiungi il latte alla lista della spesa»: il comando per Aura, e l'articolo di quello che c'è dopo
  const PUT = '(?:aggiung(?:i|imi|ici)|inserisci(?:mi)?|segna(?:mi)?|annota(?:mi)?|mett(?:i|imi|ici))';
  const TO_PUT = '(?:aggiunger|inserir|segnar|annotar|metter)(?:e|mi|ci)';
  const PLACE = '(?! (?:in|a|ad|al|allo|alla|ai|da|via|su|giu|insieme|fuori|dentro|sotto|sopra|mano)(?![a-z]))'; // «metti in ordine», «metti via»
  const THING = '(?![a-z])' + PLACE + '(?: (?:il|lo|la|i|gli|le|del|dello|della|dei|degli|delle) | (?:l|dell)\'\\s*)?';

  /**
   * L'inizio che si dice a un assistente, e che non fa parte dell'attività: [schema, quando vale]. Senza niente, sempre;
   * 'dated' se la frase dice un giorno o un'ora; 'listed' se dice la lista («nella lista», «alla lista»), 'to' solo «alla lista»,
   * 'written' subito prima della lista («scrivi nella lista della spesa latte»). «Ricorda a Marco il libro» non corrisponde a
   * niente, e resta com'è.
   */
  const OPENERS = [
    ['(?:ehi|hey|ok) aura(?![a-z])\\s*,?|aura\\s*,|aura(?= (?:' + REMEMBER + '|' + ADD + '|devo|puoi|potresti|per favore)(?![a-z]))'],
    ['per (?:favore|piacere)(?![a-z])'],
    ['(?:' + REMEMBER + '|avvisami|avvertimi) (?:di|che)(?![a-z])'],
    ['ricordami(?![a-z])'],
    ['(?:devo|dobbiamo|dovrei|dovremmo|bisogna|bisognerebbe|voglio|vorrei|occorre)(?: anche| ancora)?(?= ' + INFINITIVE + ')'],
    ['(?:' + ADD + ' ' + ARTICLE + '?|nuov[oa] )(?:(?:promemoria|attivita|task)(?:\\s*:| (?:per|di|che)(?![a-z])|(?![a-z]))|(?:appuntamento|impegno|evento)\\s*:)'],
    ['(?:crea|creami|aggiungi|aggiungimi|inserisci|segna|segnami) ' + ARTICLE + '?(?=(?:appuntamento|impegno|evento|riunione|visita|chiamata)(?![a-z]))'],
    ['promemoria(?:\\s*:| (?:per|di)(?![a-z])|(?= ' + INFINITIVE + '))'],
    ['promemoria(?![a-z])', 'dated'],
    ['avvisami(?! (?:quando|se|appena|non|anche)(?![a-z]))(?![a-z' + GLUE + '])', 'dated'],
    ['(?:ho|abbiamo|c\'e|ci sono|ci sara|avro) (?:(?:il|lo|la|i|gli|le|un|uno|una) |(?:l|un)\'\\s*|' +
      '(?=(?:appuntamento|riunione|lezione|palestra|esame|visita|allenamento|call|turno)(?![a-z])))', 'dated'],
    ['(?:(?:mi|ci) )?' + PUT + THING, 'listed'],
    ['(?:mi )?(?:puoi|potresti|riesci a|vuoi) ' + TO_PUT + THING, 'listed'],
    ['(?:aggiunger|inserir)(?:e|mi|ci)' + THING, 'to'],
    ['scrivi(?:mi)?' + THING, 'written']
  ].map(([pattern, when]) => ['^(?:' + pattern + ')', when]);

  const DATED = { dated: true };

  /** Il titolo senza l'inizio che si dice a un assistente; se non resta niente, com'era. `said`: { dated, listed, to, written }. */
  function withoutOpener(text, said) {
    let title = text.replace(/,?\s+per (?:favore|piacere)[.!?]*$|,\s+grazie[.!?]*$/i, '');
    for (let again = true; again;) {
      again = false;
      for (const [pattern, when] of OPENERS) {
        if (when && !said[when]) continue;
        const match = regexOf(pattern).exec(fold(title));
        const rest = match ? title.slice(match[0].length).replace(/^[\s,;:]+/, '') : '';
        if (/[^\s,.;:!?]/.test(rest)) { title = rest; again = true; }
      }
    }
    return title;
  }

  /** True se del titolo resta solo l'inizio che si dice a un assistente («ricordami»), o niente. */
  const isOpener = title => !title || OPENERS.some(([pattern]) => {
    const match = regexOf(pattern).exec(fold(title));
    return Boolean(match) && !/[^\s,.;:!?]/.test(title.slice(match[0].length));
  });

  /** Quali inizi per l'assistente valgono con questa lista (findList): vedi OPENERS. */
  function listFlags(scan, said) {
    if (!said) return {};
    const { how, piece } = said;
    const left = scan.left(piece);
    const next = regexOf('(?:^|[^a-z])(?:' + PUT + '|' + TO_PUT + ')\\s+$').test(left); // «aggiungi lista lavoro chiamare Rossi»
    return { listed: how === 'to' || how === 'in' || (how === 'bare' && next), to: how === 'to', written: /(?:^|[^a-z])scrivi(?:mi)?\s+$/.test(left) };
  }

  /** Il testo senza i segni rimasti soli dove c'era un pezzo: parentesi vuote, due virgole di seguito, uno spazio prima. */
  const mend = text => text.replace(/[(\[]\s*[)\]]/g, ' ').replace(/\s+/g, ' ').replace(/ ?,(?: ?,)+/g, ',').replace(/ ([,;:.!?])(?= )/g, '$1').trim();

  /**
   * Quello che resta della frase: senza l'inizio per l'assistente, senza le parole rimaste sole ai bordi, senza le parentesi e
   * le virgole dei pezzi tolti. Se le regole non hanno tolto niente, è quello che la persona ha scritto. `said` dice quali
   * inizi valgono (withoutOpener).
   */
  function cleanTitle(rest, touched, said) {
    const flat = rest.replace(/\s+/g, ' ').trim().replace(/^[\s,;:.!?-]+(?=\S)/, '');
    const opened = withoutOpener(mend(flat), said);
    const items = opened.split(' ').filter(Boolean);
    const loose = word => LOOSE_WORDS.indexOf(fold(word).replace(/[,.;:!?']+$/, '')) >= 0 || /^[,.;:!?/|–—-]+$/.test(word);
    if (touched || opened !== flat) {
      while (items.length && loose(items[items.length - 1]) && !/^\d/.test(items[items.length - 2] || '')) items.pop(); // «12 ore»
      while (items.length && loose(items[0]) && !KEPT_START.test(fold(items.slice(0, 2).join(' '))) && !/^\d/.test(items[1] || '')) items.shift();
    }
    const title = items.join(' ').replace(/[\s,;:]+$/, '').split(GLUE).join(' ').replace(/\s+/g, ' ').trim();
    return utils.capitalize(title);
  }

  // Certe cose dicono da sole a che ora si fanno: «cena alle 8» e «andare al cinema alle 9» di sera, «sveglia alle 7» di mattina
  const LEANS = [
    ['sera', /^(?:cena|pizza|aperitivo|cinema|teatro|concerto)(?![a-z])|(?:^| )al? (?:cena|cinema|teatro|concerto)(?![a-z])/],
    ['mattina', /^(?:sveglia(?:r[a-z]+)?|colazione)(?![a-z])|(?:^| )a colazione(?![a-z])/]
  ];
  const leanOf = title => (LEANS.find(([, words]) => words.test(fold(title))) || [null])[0];

  /* ---------- Tutta la frase ---------- */

  /** Il testo com'è letto dalle regole: al massimo 300 caratteri, senza i segni che le regole usano per sé. */
  const sourceOf = (text, max = 300) => String(text == null ? '' : text).slice(0, max).replace(/[\u0001\u0002]/g, ' ');

  /** I minuti tra due ore: la fine è la prima possibile dopo l'inizio, quindi «dalle 22 alle 2» sono 4 ore. */
  function lengthFrom(start, { to, toPart, part }) {
    const evening = part && /sera|notte/.test(part.name);
    const cycle = to.exact || toPart || (to.hour === 12 && !evening) ? DAY_MINUTES : DAY_MINUTES / 2;
    return ((dayMinutes(to, toPart && toPart.name) - start) % cycle + cycle) % cycle || cycle;
  }

  /**
   * L'inizio e, se la frase la dice, la fine: { start, length }, in minuti. La parte del giorno della fine vale anche per
   * l'inizio se ci sta («dalle 9 alle 11 di sera»); «dalle 7 alle 15» comincia di mattina, perché dalle 19 sarebbero 20 ore.
   */
  function readHours(clock, part, options) {
    const start = dayMinutes(clock.from, part, options);
    if (!clock.to) return { start, length: null };
    const length = lengthFrom(start, clock);
    if (!part && clock.toPart) {
      const same = dayMinutes(clock.from, clock.toPart.name, options);
      const end = dayMinutes(clock.to, clock.toPart.name, options);
      if (same < end) return { start: same, length: end - same };
    }
    const said = clock.from.hour * 60 + clock.from.minute;
    return length > DURATION_MAX && !part && said < start && lengthFrom(said, clock) <= DURATION_MAX ?
      { start: said, length: lengthFrom(said, clock) } : { start, length };
  }

  /** Il giorno e l'ora della frase, contati da adesso: { date, minutes, length, shift }. `shift`: l'ora è del giorno dopo. */
  function settle({ clock, part, day, repeat, lean }, now) {
    const today = utils.todayISO(now);
    const current = minutesNow(now);
    const isToday = Boolean(day && day.date === today);
    const nightNow = Boolean(isToday && part && part.name === 'notte' && current < 6 * 60); // «stanotte», detto a mezzanotte e mezza
    let minutes = null;
    let length = null;
    if (clock) {
      const night = Boolean(part && part.name === 'notte' && !clock.part) && !(nightNow && dayMinutes(clock.from, 'notte') > current);
      const hours = readHours(clock, part && part.name, { lean, named: Boolean(day || (repeat && repeat.days)), night });
      minutes = hours.start;
      length = hours.length;
      // «Oggi alle 9» detto alle 15 sono le 21
      const { hour, exact } = clock.from;
      if (isToday && !part && !exact && hour >= 8 && hour < 12 && minutes <= current && minutes + 720 > current) minutes += 720;
    } else if (part) {
      // L'ora di una parte del giorno già cominciata non serve più: «nel pomeriggio» detto alle 16 è solo oggi
      minutes = minutesIn(part.time);
      const started = isToday || (!day && current < part.end);
      if (nightNow || (minutes <= current && started && !repeat)) return { date: today, minutes: null, length, shift: 0 };
    }
    if (minutes === null) return { date: day ? day.date : null, minutes, length, shift: 0 };
    // La mezzanotte di Capodanno apre l'anno: è la sola che non chiude il giorno di cui si parla
    const newYear = Boolean(clock && clock.from.midnight && day && day.date.slice(5) === '01-01');
    const shift = newYear ? 0 : Math.floor(minutes / DAY_MINUTES);
    // Solo l'ora: oggi, oppure domani se a quell'ora siamo già passati
    const start = day ? day.date : minutes > current ? today : utils.addDays(today, 1);
    return { date: repeat && repeat.days && !day ? start : utils.addDays(start, shift), minutes: minutes % DAY_MINUTES, length, shift };
  }

  /**
   * Il giorno in cui si fa (`daySaid`) e quello entro cui va fatta (`due`), ognuno null se la frase non lo dice (P-021, passo
   * 21.1). «Entro oggi» è un giorno; «scade oggi» anche una scadenza. Una ripetizione non ha scadenza: «ogni mese pagare entro il
   * 5» è il 5. «Entro le 18 di venerdì» dice il giorno e la scadenza insieme.
   */
  function dayAndDeadline(scan, now, { span, clock, repeatSaid }) {
    const today = utils.todayISO(now);
    const feast = repeatSaid && repeatSaid.feast ? { date: holiday(repeatSaid.feast, null, today), vague: false, part: null } : null;
    const last = repeatSaid ? null : findDeadline(scan, now);
    if (!last || last.alone || last.date < today || (last.date === today && !last.said)) {
      const daySaid = span || last || findDay(scan, now) || feast;
      const byClock = Boolean(clock && clock.by && !repeatSaid && !span && daySaid && daySaid.date > today);
      return { due: byClock ? daySaid : null, daySaid };
    }
    const other = span || findDay(scan, now);
    if (!other) return { due: last, daySaid: null };
    // «Preparare la riunione di lunedì entro venerdì»: lunedì è della riunione
    const ofThing = !span && !other.part && /^(?:di|del|della) |^d(?:ell)?'/.test(other.lead);
    if (!ofThing && other.date <= last.date) return { due: last, daySaid: other };
    // «Lunedì studiare, e finire entro venerdì»: il venerdì dopo
    if (!ofThing && last.weekday && other.start < last.start) return { due: { ...last, date: nextWeekday(last.weekday, other.date) }, daySaid: other };
    other.piece.kept = true;
    return { due: last, daySaid: null };
  }

  /**
   * Come parseTaskText(), più `dateSaid` e `timeSaid`: true se la frase dice il giorno o l'ora, false se li hanno scelti le
   * regole. Succede con solo l'ora («alle 3 dentista»: oggi, o domani se le 15 sono passate) e con le espressioni larghe
   * («domani mattina» → 09:00, «la settimana prossima» → lunedì). Servono all'assistente (js/assistant.js).
   * Con una ripetizione il giorno è il primo della regola da quel giorno (o da oggi) in poi: «palestra ogni lunedì e
   * giovedì alle 18» è la prima volta il primo dei due giorni, oggi compreso se le 18 non sono passate.
   * `chosen` è il giorno che nel foglio è già scelto: se viene dopo oggi vale per una frase che dice l'ora, una parte del
   * giorno o una ripetizione, ma non il giorno («cena alle 20», scritto in Agenda sul 24, è il 24).
   * `lists` sono le liste che ci sono ([{ id, name }]), le sole che una frase può dire. `course`: la chiama lei stessa, per una
   * medicina («antibiotico per 7 giorni»).
   */
  function parseDetails(text, now, { chosen = null, lists = [], course = false } = {}) {
    const today = utils.todayISO(now);
    const scan = scanner(sourceOf(text));

    // L'ordine conta: ogni regola toglie il suo pezzo, e quelle dopo non lo leggono più
    const listSaid = findList(scan, lists);
    const alertSaid = findAlert(scan, now);
    const care = RP.isCare(text);
    const repeatSaid = findRepeat(scan, care);
    if (care && !course && !repeatSaid) {
      const daily = parseDetails('ogni giorno ' + text, now, { chosen, lists, course: true });
      if (daily.repeat && daily.repeat.until && startsWithCare(daily.title)) return daily;
    }
    const sinceDone = repeatSaid && findSinceDone(scan, repeatSaid);
    const ending = repeatSaid && findEnding(scan, now, course ? { kind: 'course' } : repeatSaid);
    const range = findRange(scan);
    hold(scan);
    const span = ending && ending.start ? { date: ending.start, vague: Boolean(ending.loose), part: null, piece: ending.piece } : findSpan(scan, today);
    const moment = range ? null : findMoment(scan, now);
    const clock = range || (moment ? null : findClock(scan, Boolean(alertSaid)));
    let duration = range ? null : findDuration(scan);
    const { due, daySaid } = dayAndDeadline(scan, now, { span, clock, repeatSaid });
    const energy = findEnergy(scan);
    const part = (clock && clock.part) || (daySaid && daySaid.part) || (due && due.part) || (repeatSaid && repeatSaid.part) || findPart(scan);
    const dayBefore = Boolean(alertSaid && alertSaid.whens && alertSaid.whens.some(when => when.day));
    // Con un'ora o un avviso serve un giorno: se la frase dice solo entro quando, è l'ultimo
    const lastDay = due && (clock || part || (alertSaid && alertSaid.whens && alertSaid.whens.length)) ? due : null;
    const later = chosen && chosen > today && (clock || part || repeatSaid || dayBefore) ? { date: chosen, vague: true, part: null } : null;
    const day = daySaid || lastDay || later;

    const said = { dated: Boolean(day || due || clock || moment || repeatSaid || part), ...listFlags(scan, listSaid) };
    const titleNow = () => cleanTitle(scan.rest(), scan.touched(), said);
    const lean = clock && !part ? leanOf(titleNow()) : null;
    const when = moment ? { date: moment.date, minutes: minutesIn(moment.time), length: null, shift: 0 } : settle({ clock, part, day, repeat: repeatSaid, lean }, now);
    if (day && day === lastDay && when.date > due.date) Object.assign(when, { date: null, minutes: null, shift: 0 }); // «entro venerdì a mezzanotte»
    const alert = alertSaid && settleAlert(alertSaid, when, Boolean(clock || moment), today);
    if (alert) when.minutes = alert.minutes;
    else if (alertSaid) alertSaid.piece.kept = true; // Aura non sa farlo: resta nel titolo
    if (when.length !== null && when.length <= DURATION_MAX) duration = when.length;
    else if (when.length !== null) range.piece.kept = true; // più lunga di un'attività: «dalle 8 alle 20» resta nel titolo

    let { date } = when;
    let repeat = null;
    if (repeatSaid) {
      const from = date || today;
      const { days, day: monthDay, count = 1 } = repeatSaid;
      if (days) repeat = RP.withCount(RP.clean({ every: 'week', days: days.map(d => (when.shift ? d % 7 + 1 : d)) }), count);
      else repeat = monthDay ? RP.withCount({ every: 'month', day: monthDay }, count) : RP.fromKind(repeatSaid.kind, from, count);
      date = RP.onOrAfter(repeat, from);
      if (sinceDone) repeat = RP.withFromDone(repeat, true);
      if (ending) repeat = endedBy(repeat, ending, date);
    }
    let title = titleNow();
    if (listSaid && isOpener(title)) {
      listSaid.piece.kept = listSaid.how === 'bare'; // «lista della spesa», e basta: è lei la cosa da fare
      title = listSaid.piece.kept ? titleNow() : '';
    }
    const lasting = Boolean(ending && ending.lasting && repeat.until);
    return {
      title, duration, energy, date,
      time: when.minutes === null ? null : clockOf(when.minutes),
      dateSaid: Boolean(moment || (day && !day.vague)), timeSaid: Boolean(moment || clock), repeat, deadline: due ? due.date : null,
      alert: alert ? { lead: alert.lead, alerts: alert.alerts } : null, list: listSaid ? listSaid.id : null,
      ...(lasting ? { lasting } : {})
    };
  }

  /**
   * Capisce una frase come "domani alle 10 dentista 30 min".
   * Restituisce { title, duration, energy, date, time, repeat, deadline, alert, list }: un campo non riconosciuto vale null (il
   * titolo vale '' se non resta niente). `deadline` è il giorno entro cui va fatta, e senza un'ora non dice anche `date`;
   * `alert` è { lead, alerts }: i minuti prima e quante volte, null quello che la frase non dice; `list` l'id di una delle
   * `lists`. Con «per 10 giorni» c'è anche `lasting`: l'ultimo giorno della ripetizione si conta dal primo (P-021, passo 21.2).
   * `options` come in parseDetails().
   */
  function parseTaskText(text, now, options) {
    const { dateSaid, timeSaid, ...fields } = parseDetails(text, now, options);
    return fields;
  }

  /* ---------- Un avviso per un'attività che c'è già (P-011, passo 11.3) ---------- */

  /**
   * L'avviso che la frase chiede per un'attività di cui si sanno giorno e ora: { lead, alerts }, come `alert` in
   * parseTaskText(). null se non ne chiede, o se Aura non sa farlo.
   */
  function alertFor(text, now, { date, time }) {
    const said = date && time ? findAlert(scanner(sourceOf(text)), now, true) : null;
    const alert = said && settleAlert({ ...said, of: false }, { date, minutes: minutesIn(time) }, true, utils.todayISO(now));
    return alert ? { lead: alert.lead, alerts: alert.alerts } : null;
  }

  /**
   * «Avvisami un'ora prima del dentista», «ricordamelo la sera prima», «togli l'avviso alla palestra»: una frase che dice
   * solo quando avvisare, o di non farlo. Restituisce { about, date }: le parole che dicono per quale attività ('' se
   * nessuna) e il suo giorno, se è detto. null per le altre frasi: con un'ora, una durata o una ripetizione è un'attività
   * nuova, o un'altra modifica.
   */
  function alertIntent(text, now) {
    const scan = scanner(sourceOf(text));
    const said = findAlert(scan, now, true);
    if (!said || !said.whens || findRepeat(scan) || findRange(scan) || findMoment(scan, now) || findClock(scan, true) || findDuration(scan)) return null;
    const day = findDay(scan, now);
    return { about: cleanTitle(scan.rest(), true, DATED), date: day ? day.date : null };
  }

  /* ---------- Le liste, dette all'assistente (P-013, passo 13.3) ---------- */

  const MESSAGE_MAX = 500; // caratteri di un messaggio ad Aura (js/assistant.js)
  const bare = text => mend(text).replace(/^[\s,;:–—-]+|[\s,;:–—-]+$/g, '');

  /**
   * La frase senza le parole che dicono la lista: { list, how, text }, con `how` di findList(). Al server dell'assistente va
   * `text`, senza il nome della lista. Con «la lista» che non è un posto (how 'the': «quanto è lunga la lista della spesa?»)
   * al suo posto ci sono «queste attività». Senza una lista { list: null, how: null, text }, con la frase com'era.
   */
  function takeList(text, lists) {
    const source = sourceOf(text, MESSAGE_MAX);
    const scan = scanner(source);
    const said = findList(scan, lists, true);
    if (!said) return { list: null, how: null, text };
    const { piece: { start, end }, id, how } = said;
    return { list: id, how, text: bare(how === 'the' ? source.slice(0, start) + 'queste attività' + source.slice(end) : scan.rest() + ' ') };
  }

  /** Le parole di una domanda su una lista: tolti la lista e il giorno non ne resta un'altra, e almeno una è tra le prime. */
  const LIST_ASKS = /^(?:che|cos[ae]?|quali|quant[eio]|come?|attivita|impegni|mostr(?:a|ami|armi|i)|ved(?:i|ere|iamo)|legg(?:i|imi|ere|ermi)|apr(?:i|imi|ire|irmi)|elenc(?:a|ami|armi|hi)|dimmi)$/;
  const LIST_ASK_WORDS = new Set(('ho hai abbiamo c ci sono sta stanno va manca mancano mi resta restano rimane rimangono devo dobbiamo fare faccio ' +
    'comprare acquistare prendere mettere portare serve servono qualcosa da di ancora messa segnato scritto dentro tutto tutte quello fammi fai farmi puoi potresti vorrei voglio sapere dire dirmi ' +
    'un po il la le l gli i').split(' '));
  // Le parole di cortesia e di passaggio: «no, nella lista Casa», «ok Aura, per favore sposta…»
  const FILLERS = ['ehi', 'hey', 'ok', 'okay', 'si', 'no', 'anzi', 'allora', 'invece', 'meglio', 'e', 'poi', 'scusa', 'scusami', 'senti', 'dai', 'aura', 'per', 'favore',
    'piacere', 'grazie', 'ora', 'adesso'];
  // «Sposta il dentista», «mettilo», «mettimi il dentista»: il gruppo 1 c'è se può parlare solo di un'attività che c'è già, il
  // 2 è la vocale di «spostalo», «spostale»
  const LIST_MOVE = new RegExp('^(?:(?:' + FILLERS.join('|') + ')[\\s,.]+)*(?:(?:mi )?(?:puoi|potresti) )?' +
    '(?:(spost(?:a|ami|are|armi)|trasferi(?:sci|scimi|re)|(?:spost(?:a|ar)|trasferi(?:sci|r)|mett(?:i|er)|inseri(?:sci|r)|aggiung(?:i|er))l([oaie]))|mett(?:i|imi|ere|ermi))(?![a-z])\\s*');

  /**
   * Una frase su una lista che le regole capiscono da sole, senza il server; null per tutte le altre:
   * - { kind: 'ask', list, date, plain }: «che cosa ho nella lista Lavoro?», «mostrami la lista della spesa», «e nella lista
   *   Casa?», e il giorno se è detto. `plain` se dice solo la lista («lista della spesa»);
   * - { kind: 'move', list, about, date, firm, all }: «sposta il dentista nella lista Casa». `about` sono le parole che dicono
   *   quale attività («il dentista»; vuoto con «spostalo» e con «no, nella lista Casa»), `date` il giorno detto; `firm` è
   *   false se potrebbe essere un'attività nuova («metti il latte nella lista Spesa»); `all` con «spostale», «mettili».
   */
  function listIntent(text, now, lists) {
    const source = sourceOf(text, MESSAGE_MAX);
    const scan = scanner(source);
    const said = findList(scan, lists, true);
    if (!said) return null;
    if (findAlert(scan, now) || findRepeat(scan) || findRange(scan) || findMoment(scan, now) || findDuration(scan)) return null;
    const clock = findClock(scan);
    const day = findDay(scan, now);
    const date = day ? day.date : null;
    const rest = bare(scan.rest() + ' ').replace(/[.!?…]+$/, '').replace(/[\s,]+(?:grazie|per favore|per piacere)$/i, '').trim();
    const words = fold(rest).split(/[^a-z0-9]+/).filter(word => word && !FILLERS.includes(word));
    const asks = words.some(word => LIST_ASKS.test(word)) || /\?\s*$/.test(source);
    const place = said.how === 'to' || said.how === 'in';
    if (!clock && (asks ? words.every(word => LIST_ASKS.test(word) || LIST_ASK_WORDS.has(word)) : !words.length && !place)) {
      return { kind: 'ask', list: said.id, date, plain: !asks };
    }
    if (said.how === 'from' || said.how === 'the') return null;
    const move = LIST_MOVE.exec(fold(rest));
    if (!move && (words.length || !place)) return null; // «nella lista Casa», e basta: quella di cui si parlava
    return {
      kind: 'move', list: said.id, about: move ? rest.slice(move[0].length) : '', date,
      firm: !move || Boolean(move[1]), all: Boolean(move && /[ie]/.test(move[2] || ''))
    };
  }

  /* ---------- «Organizza la giornata» (P-008, passo 8.2) ---------- */

  // Il comando, al più dopo «Aura», «per favore», «puoi», «mi»: «organizza», «organizzami», «riorganizza», «pianifica»,
  // «sistema», «metti in fila», «metti in ordine», nelle forme che si dicono a qualcuno.
  const ORGANIZE_HEAD = '(?:aura )?(?:per (?:favore|piacere) )?(?:(?:mi )?(?:puoi|potresti|riesci a|vuoi) )?(?:mi )?' +
    '(?:(?:ri)?organizz(?:a|ami|are|iamo|i)|pianific(?:a|ami|are|hiamo|hi)|sistem(?:a|ami|are|iamo|i)|' +
    'mett(?:i|imi|ere|iamo) in (?:fila|ordine))';
  /** Le sole parole che possono restare, oltre al comando e al giorno: «la mia giornata», «le cose da fare», «per favore». */
  const ORGANIZE_WORDS = ['la', 'il', 'i', 'le', 'mia', 'mio', 'miei', 'mie', 'questa', 'questo', 'giornata', 'giorno', 'cose',
    'attivita', 'impegni', 'tutto', 'tutta', 'tutte', 'resto', 'della', 'del', 'da', 'fare', 'di', 'per', 'favore', 'piacere',
    'grazie', 'me'];
  /** Tutta la frase senza il giorno, con gli spazi singoli: il comando all'inizio e dopo solo quelle parole. */
  const ORGANIZE_PHRASE = new RegExp('^' + ORGANIZE_HEAD + '(?: (?:' + ORGANIZE_WORDS.join('|') + '))*$');
  const ORGANIZE_MAX = 120; // caratteri, senza gli spazi in più: una frase più lunga chiede altro

  /**
   * «organizza la giornata», «organizzami domani», «metti in fila le cose di oggi»: il comando che apre il foglio
   * «Organizza la giornata» (P-008, passo 8.2) per quel giorno, detto prima o dopo il comando, oppure oggi (i giorni come
   * per le attività: «venerdì» è il prossimo venerdì). Restituisce { date } oppure null: null anche se nella frase c'è altro,
   * perché «organizza la festa di Marco» o «sistema la bici domani» sono attività da aggiungere, e «non organizzare…» non
   * è un comando.
   */
  function organizeIntent(text, now) {
    const plain = fold(String(text == null ? '' : text)).replace(/[,.;:!?"«»()]/g, ' ').replace(/\s+/g, ' ').trim();
    if (plain.length > ORGANIZE_MAX) return null;
    if (/ (?:mattin[ao]|pomeriggio|sera|notte)(?= |$)/.test(plain)) return null; // «domani mattina» non è un giorno intero
    const scan = scanner(plain);
    const day = findDay(scan, now); // può stare anche prima del comando: «domani organizzami»
    if (day && day.vague) return null;
    return ORGANIZE_PHRASE.test(scan.rest().replace(/\s+/g, ' ').trim()) ? { date: day ? day.date : utils.todayISO(now) } : null;
  }

  Aura.nlp = { COUNT, fold, toNumber, addMonths, isVerb, dayIn, parseTaskText, parseDetails, alertFor, alertIntent, takeList, listIntent, organizeIntent };
})(window.Aura = window.Aura || {});
