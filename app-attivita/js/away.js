/*
 * Aura Tasks — le frasi della vacanza (P-018, passo 18.4; specifica in docs/vacanza.md): «sono in vacanza fino al 6 gennaio»,
 * «vado in ferie da sabato per una settimana», «sono stato via dal 20 al 28 dicembre», «sono tornato». Dette ad Aura o a Siri,
 * aprono il foglio della vacanza con i giorni già scelti. Solo funzioni pure: `now` è sempre un parametro.
 *
 * Le frasi con una vacanza dentro sono quasi tutte attività: «prenotare la vacanza», «chiedere le ferie», «parto sabato alle
 * 9». Per questo la frase vale solo tutta intera: tolti i giorni e il posto («a Lisbona») deve restare un modo di dire che si
 * parte, si è via o si è tornati. Se avanza una parola la frase dice altro, e va dove andava prima.
 */
(function (Aura) {
  'use strict';

  const { utils, nlp: N } = Aura;

  const MAX = 140;   // caratteri: una frase più lunga dice altro
  const BACK = 45;   // quanti giorni indietro si cerca «dal 20 al 28 dicembre», detto al ritorno
  const SINCE = 31;  // e quanti per «sono in vacanza dal 28»
  const LONGEST = 365;

  const at = iso => utils.parseISODate(iso);
  const one = (...words) => '(?:' + words.join('|') + ')';
  const numeric = iso => iso.split('-').reverse().join('/');
  const trim = text => (' ' + text.trim() + ' ').replace(/\s+/g, ' ');

  const WEEK = ['lunedi', 'martedi', 'mercoledi', 'giovedi', 'venerdi', 'sabato', 'domenica'];
  const MONTHS = one('gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre',
    'dicembre');
  const FEASTS = one('natale', 'capodanno', 'ferragosto', 'pasqua', 'pasquetta', 'befana', 'epifania', 'santo stefano', 'san silvestro',
    'immacolata', 'ognissanti');

  /* ---------- Come si cerca nella frase ---------- */

  // Due giorni di fila detti uno per uno: «sabato e domenica», «oggi e domani», «il 4 e il 5 gennaio»
  const NEXT = [['oggi', 'domani'], ['domani', 'dopodomani']].concat(WEEK.map((day, i) => [day, WEEK[(i + 1) % 7]]));
  const PAIR = new RegExp(' (?:(?:il|la) )?' + one(...NEXT.map(([first, second]) => first + ' e (?:(?:il|la) )?' + second)) + '(?= )');
  const NUMBERS = / (?:il |l' ?)(\d{1,2}) e (?:il |l' ?)?(\d{1,2})(?= )/;

  const MONTH_ALONE = new RegExp(' (?:ad?|in|di|nel mese di) (' + MONTHS + ')(?! 20\\d\\d)(?= )');
  const DAY_ALONE = new RegExp(' (dal|dall\'|al|all\'|il|l\') (\\d{1,2})(?= )(?! ' + MONTHS + ' )', 'g');

  const STAYS = / (?:allung|prolung|estend|accorc|finisc|termin|rest|riman|torn|rientr)/;

  /** «Ad agosto vado in vacanza dal 10 al 24»: il mese detto da solo è quello dei giorni che non ne hanno uno. */
  function monthEach(text, today) {
    const month = MONTH_ALONE.exec(text);
    const rest = month && text.replace(month[0], ' ');
    const said = month && rest.replace(DAY_ALONE, (all, before, number) => ' ' + before + ' ' + number + ' ' + month[1]);
    if (said === rest) return text;
    // «Ad agosto sono in vacanza fino al 24»: da quando comincia il mese
    const whole = !/ (?:dal|dall'|il|l') \d/.test(said) && !STAYS.test(said) && monthOf(month[1], today).from > today;
    return whole ? said.replace(/ (?:(?:fino|sino) )?al (?=\d)/, ' dal 1 ' + month[1] + ' al ') : said;
  }

  /** Senza accenti, maiuscole e segni, a spazi singoli; restano «6/1», «6.1.2027» e gli apostrofi. «Ieri» diventa la data. */
  function plain(text, today) {
    const day = back => numeric(utils.addDays(today, -back));
    const said = trim(N.fold(text).replace(/\.(?!\d)|[^a-z0-9'./\-\s]/g, ' ').replace(/'\s*/g, '\' '))
      .replace(/ (?:(d?all'|a l'|l')? ?altro ?ieri)(?= )/, (all, lead) =>
        (/^d/.test(lead || '') ? ' dal ' : / altro|altroieri/.test(all) ? ' il ' : ' ') + day(2))
      .replace(/ (da |a |di )?ieri(?= )/, (all, lead) => (lead === 'da ' ? ' dal ' : lead === 'a ' ? ' al ' : ' il ') + day(1))
      .replace(PAIR, pair => ' da ' + pair.trim().replace(/^(?:il|la) /, '').replace(/ e (?:(?:il|la) )?/, ' a '))
      .replace(NUMBERS, (all, first, second) => (Number(second) === Number(first) + 1 ? ' dal ' + first + ' al ' + second : all))
      .replace(/ (?:e )?dur(?:a|ano|era|eranno)(?= (?:fino|per|da|un|una|due|tre|\d))/, ' '); // «iniziano il 10 e durano due settimane»
    return monthEach(said, today);
  }

  /* ---------- Da quando a quando ---------- */

  const COUNT = one(N.COUNT, 'un paio di');
  const UNIT = '(giorn[oi]|settiman[ae]|mes[ei])';
  // Il giorno dopo l'ultimo: «torno il 7», «rientriamo lunedì», «ci vediamo il 7»
  const RETURN = '(?:e )?(?:poi )?' + one('(?:ri)?torn(?:o|iamo|ero|eremo)', 'rientr(?:o|iamo|ero|eremo)', 'ricominci(?:o|amo)', 'riprend(?:o|iamo)',
    'si (?:(?:ri)?torna|rientra|ricomincia|riprende)', 'ci (?:ri)?(?:vediamo|sentiamo)', 'ci si (?:ri)?(?:vede|sente)') +
    '(?: ' + one('qui', 'a casa', 'al lavoro', 'a lavorare', 'in ufficio', 'a scuola', 'a lavoro') + ')?';
  // L'ultimo, compreso: «le vacanze finiscono il 7»
  const FINISH = '(?:e )?(?:poi )?' + one('finisc(?:e|o|ono)', 'finiamo', 'termina(?:no)?');

  const count = word => (/^un paio/.test(word) ? 2 : N.toNumber(word));
  const sundayOf = iso => utils.addDays(iso, (7 - at(iso).getDay()) % 7);
  const later = (iso, n, unit) => (/^m/.test(unit) ? N.addMonths(iso, n) : utils.addDays(iso, n * (/^s/.test(unit) ? 7 : 1)));
  /** L'ultimo giorno di un periodo che comincia da `iso` e dura [n, unità]. */
  const lastOf = (iso, [n, unit]) => utils.addDays(later(iso, n, unit), -1);

  /** L'ultimo giorno `day` del mese prima di `iso`, compreso: «dal 28 al 3 gennaio» comincia a dicembre. */
  function numberBefore(day, iso) {
    for (let back = 0; back <= 62; back += 1) {
      const date = utils.addDays(iso, -back);
      if (Number(date.slice(8)) === day) return date;
    }
    return null;
  }

  /** Il mese detto per nome: { from, to }. In agosto «ad agosto» è questo; con `next` è il prossimo. */
  function monthOf(name, today, next) {
    const first = N.dayIn('a ' + name, at(today)).from.slice(0, 8) + '01';
    const own = today.slice(0, 8) + '01';
    const from = /\d/.test(name) || first.slice(5) !== own.slice(5) ? first : next ? N.addMonths(own, 12) : own;
    return { from, to: utils.addDays(N.addMonths(from, 1), -1) };
  }

  /** «Le prime due settimane di agosto», «la settimana di Ferragosto», «tutta la settimana»: { from, to, said }. */
  function partOf(text, today, past) {
    const month = new RegExp(' (?:(?:per|nel|nella|nelle|in|durante) )?(?:la |le |l\' )(prim[ae]|second[ae]|terz[ae]|ultim[ae])(?: (due|tre))? ' +
      '(settiman[ae]|meta) (?:di |d\' )(' + MONTHS + '(?: 20\\d\\d)?)(?= )').exec(text);
    if (month) {
      const [said, which, many, piece, name] = month;
      const length = piece === 'meta' ? 15 : 7 * (many ? N.toNumber(many) : 1);
      const atEnd = /^ultim/.test(which) || (piece === 'meta' && /^sec/.test(which));
      const after = /^prim/.test(which) ? 0 : /^sec/.test(which) ? 7 : 14;
      const startIn = ({ from, to }) => (atEnd ? utils.addDays(to, 1 - length) : utils.addDays(from, after));
      const near = startIn(monthOf(name, today));
      const from = utils.addDays(near, length - 1) < today ? startIn(monthOf(name, today, true)) : near;
      return { from, to: utils.addDays(from, length - 1), said };
    }
    const feast = new RegExp(' (?:(?:per|nella|in|durante) )?(?:la )?settimana (?:di |dell\' )(' + FEASTS + ')(?= )').exec(text);
    if (feast) {
      const sunday = sundayOf(N.dayIn('a ' + feast[1], at(today)).from);
      return { from: utils.addDays(sunday, -6), to: sunday, said: feast[0] };
    }
    const now = / (?:(?:per|in) )?(?:tutt[oa] (?:quest[oa]|il|la)|quest[oa]) (settimana|mese)(?! (?:prossim|che|scors|passat|entrant|di ))(?= )/
      .exec(text);
    if (!now) return null;
    const first = now[1] === 'settimana' ? utils.addDays(sundayOf(today), -6) : today.slice(0, 8) + '01';
    if (past) return { from: first, to: utils.addDays(today, -1), said: now[0] };
    return { from: today, to: now[1] === 'settimana' ? sundayOf(today) : utils.addDays(N.addMonths(first, 1), -1), said: now[0] };
  }

  /**
   * I giorni di una frase in `plain()`, detta il giorno `today`: { from, to, open, home, length, rest }. `past`: si è già tornati.
   * `from` e `to` sono null se non si dicono. `open`: il primo comincia qualcosa («da sabato») e non è un giorno solo («sabato»).
   * `home`: l'ultimo viene dal ritorno («torno il 7»). `length`: [quanti, unità] se si dice solo quanto dura. `rest`: la frase senza.
   */
  function daysOf(text, today, past) {
    const part = partOf(text, today, past);
    if (part) return { from: part.from, to: part.to, rest: text.replace(part.said, ' ') };
    // «Tutto agosto», «per tutto il mese di agosto»: come «ad agosto»
    let rest = text
      .replace(new RegExp(' (?:per |in |durante )?(?:tutt[oa] |l\' inter[oa] )?(?:il |nel )?mese di (?=' + MONTHS + ' )'), ' a ')
      .replace(new RegExp(' (?:per )?(?:tutt[oa] |l\' inter[oa] )(?=' + MONTHS + ' )'), ' a ')
      .replace(/ (?:per )?(?:tutt[oa] |l' inter[oa] )(?=(?:il |la )?(?:prossim|(?:settimana|mese) (?:prossim|che)|week|fine))/, ' ');

    // L'ultimo giorno: «torno il 7», «fino al 6», «dal 2 al 9»
    let end = null;
    const cut = (index, tail, home) => {
      const day = N.dayIn(tail, at(today));
      if (!day || day.start !== 0) return false;
      // «Torno domenica sera»: domenica si è ancora via. «Fino ad agosto»: fino a quando comincia, o alla fine se è già agosto
      const evening = /^[^a-z]*[a-z' ]*?(?:sera|notte|tardi|pomeriggio)(?= )/.test(tail.slice(0, tail.length - day.rest.trim().length));
      end = { tail, home, back: home && !evening ? 1 : 0, wide: day.from > today && day.to > utils.addDays(day.from, 20) };
      rest = trim(rest.slice(0, index) + ' ' + day.rest.replace(/ compres[oaie]| inclus[oaie]/, ' '));
      return true;
    };
    for (const [verb, home] of [[RETURN, true], [FINISH, false]]) {
      const said = !end && new RegExp(' ' + verb + ' ').exec(rest);
      if (said) cut(said.index, rest.slice(said.index + said[0].length), home);
    }
    const marks = / (?:(?:fino|sino) (?:a )?|(?=(?:a|ad|al|all'|alla|allo|ai|agli) ))/g;
    let mark;
    while (!end && (mark = marks.exec(rest))) {
      const tail = rest.slice(mark.index + mark[0].length);
      const ends = mark[0] !== ' ' || / (?:da|dal|dall'|dalla|dai|dagli) /.test(rest.slice(0, mark.index + 1));
      if (ends) cut(mark.index, /^(?:a|ad|al|all'|alla|allo|ai|agli) /.test(tail) ? tail : 'a ' + tail, false);
      marks.lastIndex = mark.index + 1;
    }
    const endFrom = base => {
      const day = N.dayIn(end.tail, at(base));
      return utils.addDays(end.wide ? day.from : day.to, -end.back);
    };
    let to = end ? endFrom(today) : null;
    const home = Boolean(end && end.home);

    // Il primo: «da tre giorni», «da Natale», «dal 2», «sabato»
    const since = new RegExp(' da (?:circa )?(' + COUNT + ') ' + UNIT + ' ').exec(rest);
    if (since) return { from: later(today, -count(since[1]), since[2]), to, open: true, home, rest: rest.replace(since[0], ' ') };
    const feast = new RegExp(' da(?:l|lla|ll\'|llo)? (?=' + FEASTS + ' )').exec(rest);
    if (feast) rest = rest.replace(feast[0], ' a ');
    const named = !end && new RegExp(' (?:ad?|in|per) (' + MONTHS + ')(?! 20\\d\\d)(?= )').exec(rest);
    const month = named && monthOf(named[1], today);
    const day = month && month.from <= today
      ? { from: past ? month.from : today, to: month.to, lead: '', start: named.index, rest: rest.replace(named[0], ' ') }
      : N.dayIn(rest, at(today));
    let from = day ? day.from : null;
    let open = false;
    if (day) {
      const number = /^(?:da|dal|dall'|dalla) (?:giorno )?(\d{1,2}) (?=[a-z]|$)(?!gen|feb|mar[^t]|apr|mag|giu|lug|ago|set|ott|nov|dic)/
        .exec(rest.slice(day.start));
      rest = trim(day.rest);
      open = Boolean(feast) || /(?:^| )(?:da|dal|dall'|dalla|dai) ?$/.test(day.lead);
      if (!to && day.to > day.from) to = day.to;
      else if (end && number && (from > to || new RegExp(MONTHS).test(end.tail))) {
        from = numberBefore(Number(number[1]), to) || from;
      } else if (end && from > to) {
        // «Dal 28 dicembre al 6 gennaio», detto il 2 gennaio: è già cominciata. Se no la fine è la prima dopo l'inizio
        const before = (Number(from.slice(0, 4)) - 1) + from.slice(4);
        if (utils.isISODate(before) && utils.daysBetween(before, to) <= 62) from = before;
        else to = endFrom(from);
      }
    }

    // Quanto dura: «per una settimana», «altri dieci giorni»
    const long = new RegExp(' (?:(?:per|di) )?(?:(?:i|le|la|il) )?(?:(?:prossim[ie]|circa|almeno|altr[ie]|bei|belle) )*(' + COUNT + ') ' + UNIT +
      '(?= )').exec(rest);
    if (!long || end) return { from, to, open, home, rest };
    const start = from || today;
    const length = [count(long[1]), long[2]];
    return { from: start, to: lastOf(start, length), length, rest: rest.replace(long[0], ' ') };
  }

  /* ---------- Che cosa dice ---------- */

  const WHO = '(?:' + one('io', 'noi', 'anche io', 'anche noi', 'anch\' io', 'io e [a-z]+') + ' )?';
  const YET = '(?:' + one('gia', 'finalmente', 'ufficialmente', 'ancora', 'anche', 'tutt[ei]', 'appena', 'sempre', 'proprio', 'ormai', 'qui',
    'purtroppo') + ' )*';
  const OUR = '(?:(?:mia|mie|nostra|nostre) )?';
  const MY = '(?:' + one('la', 'le', 'una', 'un po\' di', 'di', 'delle', 'dei giorni di', '(?:qualche|un|il|i) giorn[oi] di',
    'alcuni giorni di') + ' )?' + OUR;
  const TRIP = '(?:vacanz[ae]|ferie)(?: ' + one('di (?:natale|pasqua|capodanno|fine anno|carnevale|agosto|luglio)', 'estiv[ae]', 'invernal[ei]',
    'natalizi[ae]', 'pasqual[ei]') + ')?';
  const BE = one('sono', 'siamo', 'saro', 'saremo', 'sto', 'stiamo', 'staro', 'staremo', 'resto', 'restiamo', 'restero', 'resteremo', 'rimango',
    'rimaniamo', 'rimarro');
  const WAS = one('sono stat[oa]', 'siamo stat[ie]', 'ero', 'eravamo', 'sono rimast[oa]', 'siamo rimast[ie]');
  const WENT = one('sono andat[oa]', 'siamo andat[ie]');
  const LEAVE = one('sto per partire', 'stiamo per partire', 'si parte', 'parto', 'partiamo', 'partiro', 'partiremo');
  const GO = one('vado', 'andiamo', 'andro', 'andremo', 'si va', 'me ne vado', 'ce ne andiamo', 'sto andando', 'stiamo andando', 'sto per andare',
    'stiamo per andare');
  const FEVER = one('la febbre', 'l\' influenza', 'la bronchite', 'il covid', 'febbre', 'influenza', 'covid', 'bronchite');
  const ILL = one('(?:am)?malat[oaie]', 'influenzat[oaie]', 'in malattia', 'a letto(?: con ' + FEVER + ')?', 'in convalescenza', 'ricoverat[oaie]',
    'in ospedale');
  // Si è via anche così, ma solo per un periodo: «sono fuori» e «vado al mare domenica» dicono altro
  const AWAY = one('in viaggio', 'in trasferta', 'in congedo', 'in permesso', 'in maternita', 'in paternita', 'assent[ei]', 'via',
    'fuori(?: casa| citta| sede)?', 'all\' estero', 'al mare', 'in montagna', 'al lago', 'in campagna', 'in campeggio', 'in crociera', 'in giro');
  const JOURNEY = one('viaggio(?: di (?:nozze|lavoro))?', 'luna di miele', 'settimana bianca', 'crociera', 'trasferta', 'malattia', 'convalescenza');
  const PAUSE = one('(?:mi |ci )?prend(?:o|iamo) una pausa', 'facci(?:o|amo) una pausa', 'mi fermo', 'ci fermiamo', 'stacco', 'stacchiamo');
  const ROUTINE = '(?:tutt[aeio] )?(?:(?:la|le|il|i) )?(?:(?:mia|mie|miei) )?' + one('serie', 'ripetizioni', 'abitudini', 'routine',
    'attivita (?:ripetut[ae]|ricorrenti|che si ripetono)', 'cose che si ripetono', 'impegni ricorrenti');
  const MODE = '(?:(?:la|una|le|delle|mi) )*' + OUR + one(TRIP, 'modalita (?:vacanz[ae]|ferie|viaggio)');
  // Un ordine: «sospendi…», ma «sospendere…» solo dopo «puoi» o «vorrei», perché da solo è un'attività
  const order = (verbs, infinitives) => one(one(...verbs), '(?:mi )?(?:puoi|potresti|vorrei|voglio|volevo) ' + one(...infinitives));
  const HOLD = order(['sospendi', 'ferma', 'blocca', 'congela', 'interrompi', 'metti(?:amo)? in (?:pausa|stand ?by|vacanza)'],
    ['sospendere', 'fermare', 'bloccare', 'congelare', 'interrompere', 'mettere in (?:pausa|stand ?by|vacanza)']);
  const PUT = order(['metti(?:amo)?'], ['mettere']);
  const RESUME = order(['riattiva', 'riprendi', 'riavvia', 'sblocca', 'scongela', 'fai ripartire'],
    ['riattivare', 'riprendere', 'riavviare', 'sbloccare', 'scongelare', 'far ripartire']);
  const HERE = one('qui', 'qua', 'operativ[oaie]');
  const OVER = '(?:(?:e|sono) )?(?:(?:gia|ormai|purtroppo|finalmente) )?';

  /**
   * I modi di dirlo: [come comincia la frase, { kind, … }]. Dopo può esserci solo un posto o una compagnia.
   * - `needs`, che cosa bisogna aver detto: 'day' un giorno; 'span' un periodo o da quando; 'end' un periodo intero;
   * - `moves`: si parte, quindi «sabato» è il primo giorno e non uno solo; `since`: può essere già cominciata; `ill`: lo è di sicuro;
   * - `place`: ci vuole un posto con la maiuscola; `bare`: non ci può essere niente; `gone`: racconta un fatto, il giorno è passato.
   */
  const SAYS = [
    [WHO + BE + ' ' + YET + 'in ' + TRIP, { kind: 'go', since: true }],
    ['in ' + TRIP, { kind: 'go' }],
    [WHO + one(GO, LEAVE) + ' ' + YET + '(?:in|per) (?:(?:la|le|una|delle) )?' + OUR + TRIP, { kind: 'go', moves: true }],
    [one('inizi(?:a|ano|o|amo|eranno)', 'cominci(?:a|ano|o|amo)', 'partono', 'scattano') + ' ' + MY + TRIP, { kind: 'go', moves: true }],
    [MY + TRIP + ' (?:inizia|iniziano|comincia|cominciano|partono)', { kind: 'go', moves: true, needs: 'day' }],
    [MY + TRIP + ' (?:e|sono|sara|saranno|va|vanno)', { kind: 'go', needs: 'end' }],
    ['(?:' + one('ho', 'abbiamo', '(?:mi |ci )?prend(?:o|iamo)', '(?:mi )?facci(?:o|amo)', 'avro', 'avremo', 'ho preso', 'abbiamo preso', 'ho prenotato',
      'abbiamo prenotato') + ' )?' + MY + TRIP, { kind: 'go', needs: 'day' }],
    ['(?:' + one('ho', 'abbiamo', 'facci(?:o|amo)') + ' )?' + MY + JOURNEY, { kind: 'go', needs: 'end' }],
    [WHO + BE + ' ' + YET + ILL, { kind: 'go', needs: 'day', since: true, ill: true }],
    [WHO + one('(?:ho|abbiamo) ' + YET + FEVER, '(?:sto|stiamo) ' + YET + 'male'), { kind: 'go', needs: 'span', since: true, ill: true }],
    [one('mi sono ammalat[oa]', 'ci siamo ammalat[ie]'), { kind: 'go', since: true, ill: true }],
    [WHO + BE + ' ' + YET + AWAY, { kind: 'go', needs: 'span', since: true }],
    [WHO + 'non ci (?:sono|siamo|saro|saremo)', { kind: 'go', needs: 'span', since: true }],
    [WHO + GO + ' ' + YET + AWAY, { kind: 'go', needs: 'span', moves: true }],
    [WHO + LEAVE, { kind: 'go', needs: 'end', moves: true }],
    [WHO + GO, { kind: 'go', needs: 'end', moves: true, place: true }],
    [WHO + PAUSE, { kind: 'go', needs: 'end', bare: true }],
    [order(['segna(?:mi)?', 'imposta', 'attiva(?:mi)?', 'accendi', 'avvia', 'inserisci', 'registra', 'metti(?:mi)?', 'aggiungi'],
      ['segnare', 'impostare', 'attivare', 'accendere', 'avviare', 'inserire', 'registrare', 'mettere', 'aggiungere']) + ' ' + MODE, { kind: 'go' }],
    ['modalita (?:vacanz[ae]|ferie|viaggio)', { kind: 'go' }],
    [order(['mettimi', 'mi metti', 'mandami', 'metti(?: aura| tutto| l\' app)?'], ['metter(?:mi|ci|e)', 'mandarmi']) + ' in vacanza', { kind: 'go' }],
    [one(HOLD + ' ' + ROUTINE, PUT + ' ' + ROUTINE + ' in (?:pausa|stand ?by|vacanza)'), { kind: 'go' }],
    [one(HOLD + ' tutto', PUT + ' tutto in (?:pausa|stand ?by)'), { kind: 'go', needs: 'day' }],

    [WHO + one('resto', 'restiamo', 'rimango', 'rimaniamo') + '(?: (?:qui|qua))?', { kind: 'until', needs: 'end', bare: true }],
    [order(['allung(?:a|o|hiamo)', 'prolung(?:a|o|hiamo)', 'estend(?:i|o|iamo)', 'accorci(?:a|o|amo)'],
      ['allungare', 'prolungare', 'estendere', 'accorciare']) + ' ' + MY + TRIP, { kind: 'until', needs: 'end' }],
    [one('finisc(?:e|ono)', 'termina(?:no)?') + ' ' + MY + TRIP, { kind: 'until', needs: 'day' }],

    [WHO + WAS + ' ' + YET + 'in ' + TRIP, { kind: 'been' }],
    [WHO + WAS + ' ' + YET + one(ILL, 'male'), { kind: 'been', needs: 'day' }],
    [WHO + one(WAS, WENT) + ' ' + YET + AWAY, { kind: 'been', needs: 'end' }],
    [WHO + one(WAS, WENT), { kind: 'been', needs: 'end', place: true }],
    [WHO + 'non c\' (?:ero|eravamo)', { kind: 'been', needs: 'end' }],
    [WHO + one('ho avuto', 'abbiamo avuto', 'ho fatto', 'abbiamo fatto') + ' ' + MY + one(TRIP, JOURNEY, FEVER), { kind: 'been', needs: 'day' }],

    [WHO + '(?:sono|siamo) ' + YET + '(?:(?:ri)?tornat|rientrat|guarit)[oaie]' +
      '(?: ' + one('qui', 'a casa', 'al lavoro', 'a lavorare', 'in (?:citta|italia|ufficio)', 'operativ[oaie]') + ')*' +
      '(?: (?:dalla|dalle|dal|dai) ' + OUR + one(TRIP, 'viaggio', 'mare', 'montagna', 'lago', 'crociera', 'luna di miele') + ')?', { kind: 'back', gone: true }],
    ['(?:appena )?(?:(?:ri)?tornat|rientrat)[oaie]', { kind: 'back', gone: true, bare: true }],
    [WHO + '(?:sono|siamo) (?:di nuovo )?' + HERE, { kind: 'back', bare: true }],
    [WHO + '(?:sono|siamo) di nuovo a casa', { kind: 'back', bare: true }],
    [one('eccomi', 'eccoci', 'rieccomi', 'rieccoci') + '(?: (?:di nuovo )?' + one(HERE, 'a casa') + ')?', { kind: 'back', bare: true }],
    [WHO + 'non (?:sono|siamo) piu ' + one('in ' + TRIP, ILL, AWAY), { kind: 'back', gone: true, bare: true }],
    [one('sto', 'mi sento') + ' meglio', { kind: 'back', bare: true }],
    [MY + TRIP + ' ' + OVER + '(?:finit|terminat|conclus)[ae]', { kind: 'back', gone: true, bare: true }],
    [OVER + one('finit[ae]', 'fine', 'terminat[ae]', 'basta', '(?:ho|abbiamo) finito') + ' (?:(?:la|le|della|delle|di|con le|con la) )?' + OUR + TRIP,
      { kind: 'back', gone: true, bare: true }],
    [one('finisci', 'termina', 'chiudi', 'interrompi', 'disattiva', 'spegni', 'ferma') + ' ' + MODE, { kind: 'back', bare: true }],
    [RESUME + ' ' + one(ROUTINE, 'tutto'), { kind: 'back', bare: true }],
    [one('si (?:riparte|ricomincia|riprende)', 'ricominciamo', 'ripartiamo', 'riparti', 'si torna (?:alla normalita|al lavoro)',
      '(?:ho|abbiamo) ripreso (?:a lavorare|il lavoro)'), { kind: 'back', bare: true }],

    [WHO + 'non ' + one('vado', 'andiamo', 'andro', 'andremo') + ' piu ' + one('in ' + TRIP, AWAY), { kind: 'off' }],
    [WHO + 'non ' + one('parto', 'partiamo', 'partiro', 'partiremo') + ' piu', { kind: 'off' }],
    [one('togli', 'annulla(?:re)?', 'elimina(?:re)?', 'cancella(?:re)?', 'rimuovi', '(?:ho|abbiamo) (?:annullato|disdetto|cancellato)', 'niente') +
      ' (?:piu )?(?:(?:la|le|questa) )?' + OUR + one(TRIP, 'modalita (?:vacanz[ae]|ferie|viaggio)'), { kind: 'off' }],
    [MY + TRIP + ' ' + OVER + '(?:(?:stat[ae]) )?(?:annullat|saltat|cancellat|rimandat)[ae]', { kind: 'off' }]
  ].map(([source, how]) => [new RegExp('^ ' + source + '(?= )'), how]);

  // Prima e dopo: «ehi Aura», «ti avviso che», «per favore», «evviva»
  const TELL = one('segna', 'segnati', 'ricorda', 'ricordati', 'sappi', 'guarda', 'nota', 'ti avviso', 'ti avverto', 'ti informo', 'ti dico',
    'volevo (?:dirti|avvisarti|informarti)', 'volevo dire', 'devo dirti', 'sai') + ' che';
  const OPENERS = new RegExp('^ (?:' + one('ciao', 'ehi', 'hey', 'aura', 'siri', 'ok', 'okay', 'allora', 'senti', 'guarda', 'ecco', 'scusa', 'per favore',
    'per piacere', 'bene', 'evviva', 'yeah', 'finalmente', 'dai', 'buongiorno', 'buonasera', 'quest\' anno', 'purtroppo',
    '(?:(?:ho|abbiamo) ' + FEVER + '|mi sono ammalat[oa])(?= [a-z])', TELL) + ' )+');
  const CLOSERS = new RegExp(' (?:' + one('grazie', 'per favore', 'per piacere', 'evviva', 'finalmente', 'ciao', 'a presto', 'aura', 'ok', 'yeah', 'dai',
    'purtroppo', 'anche io', 'tutti', 'insieme', 'ancora', 'per lavoro', 'si (?:riparte|ricomincia|riprende)') + ' )+$');
  const OF_PLACE = new RegExp('^ ' + one('a', 'ad', 'in', 'al', 'allo', 'alla', 'alle', 'ai', 'agli', 'all\'', 'nel', 'nello', 'nella', 'nelle', 'nei', 'negli',
    'nell\'', 'sul', 'sullo', 'sulla', 'sulle', 'sui', 'sull\'', 'per', 'da', 'dal', 'dallo', 'dalla', 'dalle', 'dai', 'dall\'', 'con', 'coi', 'verso',
    'presso', 'vicino') + ' ');
  // Un posto dove si va per qualche giorno: «a Roma», «in Sardegna», «alle Maldive»; non «al Conad» e «da Marco»
  const OF_CITY = /^ (?:a|ad|in|nel|nello|nella|nelle|negli|sul|sulla|sulle|alle|ai|per) /;
  // Con una di queste non è un posto: la frase dice anche altro
  const NOT_PLACE = new Set(('e o ma se che come cosa quando dove perche quanto quale quali chi non mi ti ci si devo dobbiamo voglio vorrei posso puoi ' +
    'ricordami ricordati aggiungi metti segna compra prenota chiama alle ore ora ogni prima dopo entro durante poi quindi pero anche leggo faccio ' +
    'torno').split(' '));
  const LIKE_VERB = /^(?:mare|cellulare|militare|altare)$/;

  // «Con i nonni e gli zii», «al mare e in montagna»: la seconda metà di un posto o di una compagnia
  const AND = / e (?=(?:i|il|gli|la|le|lo|l'|mi[oae]|miei|nostr[oaie]|su[oae]|suoi|a|al|alla|in|nel|nella|con) )/g;

  /** Quello che resta è un posto o una compagnia: «a Lisbona», «al mare con i bambini», «dalla nonna», «con Marta e Luca». */
  function isPlace(left, names) {
    if (!OF_PLACE.test(left) || /[0-9]/.test(left)) return false;
    const words = left.replace(AND, ' ').replace(/ e ([a-z]+)(?= )/g, (all, name) => (names.includes(name) ? ' ' + name : all)).trim().split(' ');
    return words.length > 1 && words.length <= 8 && !words.slice(1).some(word => NOT_PLACE.has(word) || (N.isVerb(word) && !LIKE_VERB.test(word)));
  }

  /** Le parole con la maiuscola, tranne la prima: «Lisbona», «Marta». */
  const namesOf = source => source.trim().split(/[^0-9a-zà-öø-ÿ]+/i).slice(1).filter(word => /^[A-ZÀ-ÖØ-Þ]/.test(word)).map(N.fold);

  /** Il modo di dire della frase senza i giorni, o null. `names` sono le parole con la maiuscola. */
  function saysOf(rest, names) {
    const start = trim(trim(rest).replace(OPENERS, ' '));
    const text = trim(start.replace(CLOSERS, ' ')) === ' ' ? start : trim(start.replace(CLOSERS, ' ')); // «si riparte» è già tutto
    const found = SAYS.find(([pattern, how]) => {
      const match = pattern.exec(text);
      if (!match) return false;
      const left = trim(text.slice(match[0].length));
      if (left === ' ') return !how.place;
      if (how.bare || !isPlace(left, names)) return false;
      // «Vado a Roma» e «sono tornato da Lisbona», ma non «vado in palestra» e «sono tornato dal medico»
      const named = left.split(' ').some(word => names.includes(word));
      return how.place ? named && OF_CITY.test(left) : named || how.kind !== 'back';
    });
    return found ? found[1] : null;
  }

  /* ---------- La frase ---------- */

  /** «La settimana scorsa», «lo scorso weekend»: come daysOf(), solo per chi è già tornato. */
  function lastTime(text, today) {
    const which = '(settimana|week ?end|fine settimana)', gone = '(?:scors[oa]|passat[oa])';
    const match = new RegExp(' (?:(?:la|lo|il|l\'|nella|nello|nel) )?(?:' + which + ' ' + gone + '|' + gone + ' ' + which + ')(?= )').exec(text);
    if (!match) return null;
    const sunday = utils.addDays(sundayOf(today), -7);
    return { from: utils.addDays(sunday, (match[1] || match[2]) === 'settimana' ? -6 : -1), to: sunday, rest: text.replace(match[0], ' ') };
  }

  /** I giorni di chi è già tornato: gli ultimi che vanno bene prima di oggi. null se sono altri. */
  function pastDays(said, today) {
    const yesterday = utils.addDays(today, -1);
    const plainly = daysOf(said, today, true);
    if (plainly.length) return { from: utils.addDays(later(yesterday, -plainly.length[0], plainly.length[1]), 1), to: yesterday };
    if (!plainly.from && !plainly.to) return { from: null, to: null };
    for (let back = 0; back <= BACK; back += 1) {
      const { from, to, open } = daysOf(said, utils.addDays(today, -back), true);
      const last = to || (open ? yesterday : from);
      if (last < today && (!from || from <= last)) return { from, to: last };
    }
    return null;
  }

  // «Sono in vacanza dal 28», «sono malato da lunedì»: di solito è già cominciata
  const BEGUN = new RegExp(' ' + one('sono', 'siamo', 'sto', 'stiamo', 'resto', 'restiamo', 'ho', 'abbiamo') + ' (?:.* )?(?:da|dal|dall\')(?: giorno)? ' +
    one(...WEEK, '[0-9]{1,2}', MONTHS, FEASTS) + '(?! prossim)(?= )');

  /** Il primo giorno di chi è già via: l'ultimo «lunedì» o l'ultimo «28» prima di oggi, se è più vicino del prossimo. */
  function begun(said, from, today, ill) {
    if (from <= today || !BEGUN.test(said)) return from;
    for (let back = 1; back <= SINCE; back += 1) {
      const was = daysOf(said, utils.addDays(today, -back)).from;
      if (was && was <= today) return ill || utils.daysBetween(was, today) <= utils.daysBetween(today, from) ? was : from;
    }
    return from;
  }

  /** La frase dice abbastanza: una vacanza si riconosce da sola, «sono via» e «parto» solo con i giorni. */
  function enough(how, { from, to, open, home }, today) {
    if (!how.needs) return true;
    if (how.needs === 'day') return Boolean(from || to);
    return to ? home || to > (from || today) : how.needs === 'span' && Boolean(open);
  }

  /**
   * Una frase della vacanza, o null se dice altro. `now` è quando è stata detta.
   * - { kind: 'go', from, to }: si parte o si è via; `from` e `to` sono null se non si dicono;
   * - { kind: 'until', to }: «torno il 10», «prolunga la vacanza fino al 10»: vale solo se una vacanza c'è già;
   * - { kind: 'been', from, to }: si è già tornati, e lo si dice adesso;
   * - { kind: 'back' }: «sono tornato», «si riparte»;
   * - { kind: 'off', from, to }: «non vado più in vacanza», con i giorni se si dicono.
   */
  function read(text, now) {
    const source = String(text == null ? '' : text);
    if (source.length > MAX || /\?\s*$/.test(source)) return null;
    const today = utils.todayISO(now);
    const said = plain(source, today);
    const names = namesOf(source);
    const last = lastTime(said, today);
    const days = last || daysOf(said, today);
    const alone = days.home && days.to && !trim(days.rest).replace(OPENERS, '').trim(); // «torno il 7» e basta
    const how = alone ? { kind: 'until', needs: 'day' } : saysOf(days.rest, names);
    if (!how) return null;
    let { from, to } = days;
    switch (how.kind) {
      case 'back': return to || (from && !how.gone && from > today) ? null : { kind: 'back' };
      case 'off': {
        const month = !from && !to && new RegExp(' di (' + MONTHS + ')(?= )').exec(said); // «annulla la vacanza di agosto»
        return { kind: 'off', ...(month ? monthOf(month[1], today) : { from: from || null, to: to || null }) };
      }
      case 'been': {
        const past = last || pastDays(said, today);
        return past && enough(how, past, past.from || '') ? { kind: 'been', from: past.from, to: past.to } : null;
      }
      default:
    }
    if (last) return null;
    if (how.kind === 'until' && !to && !days.open) [from, to] = [null, from]; // «accorcia la vacanza al 4»
    if (from && how.since && (!to || days.length)) {
      const was = begun(said, from, today, how.ill);
      const end = days.length && lastOf(was, days.length); // «dal 27 dicembre per una settimana», detto il 31
      if (!end || end >= today) [from, to] = [was, end || to];
    }
    if (from && !to && !days.open && !how.moves) to = from; // «domani sono in ferie»: un giorno solo
    if (!enough(how, { from, to, open: days.open, home: days.home }, today)) return null;
    if (how.kind === 'until' && to === utils.addDays(today, -1)) return { kind: 'back' }; // «torno oggi», «da oggi si riprende»
    if (to && (to < (from || today) || utils.daysBetween(from || today, to) > LONGEST)) return null;
    return how.kind === 'until' ? (from ? null : { kind: 'until', to }) : { kind: 'go', from, to };
  }

  Aura.away = { MAX, read };
})(window.Aura = window.Aura || {});
