/*
 * Aura Tasks — le cose da spuntare dette a parole (P-016, passo 16.3; specifica in docs/a-parole.md): «latte, pane e uova
 * nella spesa», «comprare il latte», «è finito il caffè», «ho preso il pane», «che cosa manca?». Le capiscono queste regole,
 * dentro l'app: niente internet e niente intelligenza artificiale, anche con l'assistente spento. Valgono per le liste da
 * spuntare che ci sono (js/checklist.js); le parole della spesa sono quelle dei reparti (js/aisles.js).
 * names() divide una frase in cose, explicit() dice per intero la lista sottintesa, read() capisce che cosa si chiede e
 * apply() lo fa. Solo funzioni pure: niente DOM, niente localStorage.
 */
(function (Aura) {
  'use strict';

  const { utils, lists: LS, checklist: CK, aisles: AI, usual: US, nlp } = Aura;
  const { fold } = nlp; // con la stessa lunghezza del testo: quello che si trova lì si toglie qui

  /* ---------- Schemi ---------- */

  const compiled = new Map();
  /** La regex di uno schema, sul testo piegato: uno spazio vale «uno o più». */
  function rule(source) {
    if (!compiled.has(source)) compiled.set(source, new RegExp(source.replace(/ /g, '\\s+')));
    return compiled.get(source);
  }
  const STOP = '(?![a-z0-9\'])';
  const setOf = text => new Set(text.split(' '));

  // Le parole di cortesia e di passaggio, davanti e in fondo
  const POLITE = rule('^(?:[\\s,.:;!«"-]*(?:ehi|hey|ok|okay|ciao|allora|senti|scusa|si|no|anzi|poi|e(?! (?:quasi |gia )?(?:finit|rimast|pres|comprat))|aura|siri|per (?:favore|piacere)|grazie)' + STOP + ')*[\\s,.:;!«"-]*');
  const THANKS = rule('(?:[\\s,.!?]*(?: per (?:favore|piacere)| grazie))*[\\s,.;:!?…»"-]*$');
  const CAN = '(?:(?:mi |ci )?(?:puoi|potresti|riesci a|vuoi) )?(?:mi |ci )?';
  const ALSO = '(?: (?:anche|ancora|pure|gia|appena|solo|soltanto))*';

  // «Aggiungi», «mettimi», «segnare»; «ricordami il latte»
  const REMIND = CAN + 'ricorda(?:mi|ti|ci|rmi)?(?: di)?' + ALSO + STOP;
  const PUT = CAN + '(?:(?:ri)?aggiung(?:i|imi|ici|ere|ermi|erci|iamo)|inseri(?:sci|scimi|re|rmi|amo)|segn(?:a|ami|aci|are|armi|iamo)|annot(?:a|ami|are|armi|iamo)|' +
    '(?:ri)?mett(?:i|imi|ici|ere|ermi|erci|iamo)|scriv(?:i|imi|ici|ere|ermi|iamo))' + ALSO + STOP;
  // «Comprare», «devo comprare», «ricordami di comprare», «da comprare»
  const HAVE_TO = '(?:(?:devo|dobbiamo|dovrei|dovremmo|devi|bisogna|bisognerebbe|voglio|vorrei|vogliamo|occorre|c\'e da|ci sono da|ho da|abbiamo da|da|vado a|andiamo a|andare a|passare a|' +
    'ricorda(?:mi|ti|ci|re)?(?: di)?|(?:puoi|potresti) ricordarmi di|non (?:dimentic|scord)(?:are|arti|armi|arci) di)' + ALSO + ' )*';
  const BUY = HAVE_TO + '(?:compra(?:re|rmi|rci|rti|mi|ci)?|compri(?:amo)?|acquist(?:a|are|iamo))' + ALSO + STOP;
  const TAKE = HAVE_TO + 'prend(?:ere|ermi|erci|i|imi|iamo)' + ALSO + STOP;
  const BRING = HAVE_TO + 'port(?:are|armi|a|ami|iamo)' + ALSO + STOP; // in valigia: «portare il pane alla nonna» non è la spesa
  // «Ricordami che è finito il latte», «annota che manca il sale»
  const THAT = '(?:ricorda(?:mi|ti|ci)?|annota(?:mi)?|segna(?:mi)?|scrivi(?:mi)?|di\'?|guarda|sai|mi sa) che ';
  // «Serve il latte», «mancano le uova», «ho bisogno di uova», «è finito il caffè», «non c'è più pane», «siamo senza zucchero»
  const NEED = '(?:(?:mi|ci|ti|vi) )?(?:serv(?:e|ono|ira|iranno|irebbe|irebbero)|manc(?:a|ano|hera|heranno)|occorr(?:e|ono)|vuole|vogliono|(?:ho|abbiamo) bisogno(?: di)?)' + ALSO + STOP;
  const ENDED = '(?:(?:e|sono) (?:quasi )?finit[oaie]|(?:ho|abbiamo) (?:quasi )?finito|sta(?:nno)? (?:per finire|finendo)|(?:siamo|sono) (?:rimast[oaie] )?senza|' +
    'non (?:c\'e|ci sono|ho|abbiamo|ne ho|ne abbiamo) (?:quasi )?piu)' + ALSO + STOP;
  const RAN_OUT = ' (?:(?:e|sono) (?:quasi )?finit[oaie]|sta(?:nno)? (?:per finire|finendo))$';
  // «Ho preso il latte», «ho già il burro», «spunta il pane», «segna come prese le uova»; «il latte preso», «il pane ce l'ho»
  const DONE = '(?:pres|comprat|trovat|mess)[oaie]';
  const GOT = '(?:(?:ho|abbiamo)' + ALSO + ' ' + DONE + '|(?:ho|abbiamo|c\'e|ci sono) gia|' + DONE + '|' + CAN + '(?:(?:spunt|depenn|complet)(?:a|ami|are|iamo)|segn(?:a|ami|are)(?: come)? (?:gia )?(?:pres|comprat|fatt)[oaie]))' + ALSO + STOP;
  const IS_GOT = '(?: come (?:gia )?(?:pres|comprat|fatt)[oaie]| (?:gia )?(?:(?:e|sono) (?:gia )?)?' + DONE + '| ce (?:l\'|l[oaie] )(?:ho|abbiamo)(?: gia)?| (?:c\'e|ci sono)(?: gia)?| gia (?:c\'e|ci sono))$';
  // «Togli il latte», «non serve più il pane», «niente uova»; «il pane no»
  const DROP = '(?:' + CAN + '(?:togli(?:mi|ere)?|leva(?:mi|re)?|rimuov(?:i|ere)|elimin(?:a|ami|are)|cancell(?:a|ami|are))|non (?:(?:mi|ci) )?(?:serv(?:e|ono)|prendere|comprare|prendiamo|compriamo)(?: piu)?|niente|lascia(?:mo)? stare)' + ALSO + STOP;
  const NOT_NEEDED = ' (?:non (?:(?:mi|ci) )?serv(?:e|ono)(?: piu)?|no)$';
  // «Sposta il latte»
  const MOVE = CAN + '(?:spost(?:a|ami|are|armi|iamo)|trasferi(?:sci|scimi|re))' + STOP;
  // «C'è il latte?», «il pane è nella spesa?»: una cosa sola
  const IS_THERE = '(?:c\'e|ci sono|ho|abbiamo)' + ALSO + STOP;
  const THERE_IS = ' (?:c\'e|ci sono|e|sono|manca|mancano|serve|servono)(?: ancora)?$';
  // Una domanda: che cosa c'è, che cosa manca
  const ASKS = '(?:(?:a )?(?:che )?cos[ae]?\'?|che|qual[ei]?|come|dove|quando|chi|perche|quant[aeio]|mostr(?:a|ami|are)|legg(?:i|imi|ere)|apri(?:mi|re)?|dimmi|elenca(?:mi)?|(?:fammi |fai )?ved(?:ere|i)|c\'e|ci sono)' + STOP;
  const QUESTION = /\?\s*$/;
  const REQUEST = rule('^(?:(?:mi |ci )?(?:puoi|potresti|riesci a|vuoi) |' + PUT + ')'); // «puoi togliere il latte?» è un ordine

  /* ---------- Il testo ---------- */

  /** Il testo senza cortesie e senza segni ai lati: «Ok Aura, aggiungi il latte, grazie!» → «aggiungi il latte». */
  function trim(text) {
    const start = POLITE.exec(fold(text))[0].length;
    const rest = text.slice(start);
    return rest.slice(0, THANKS.exec(fold(rest)).index).trim();
  }

  /** Quello che viene dopo `source`, se il testo comincia così; null se no. */
  function after(text, source) {
    const match = rule('^' + source + '[\\s,:]*').exec(fold(text));
    return match ? text.slice(match[0].length) : null;
  }

  /** Quello che viene prima di `source`, se il testo finisce così; null se no. */
  function before(text, source) {
    const match = rule(source).exec(fold(text));
    return match && match.index > 0 ? text.slice(0, match.index).trim() : null;
  }

  /* ---------- I nomi ---------- */

  // In valigia non ci va quello che si compra: le parole di una frase detta senza virgole («calzini mutande e caricatore»)
  const LUGGAGE = setOf(('calzini calze calzettoni collant mutande slip boxer reggiseno reggiseni canottiera canottiere maglietta magliette maglia maglie maglione maglioni felpa ' +
    'felpe camicia camicie polo pantaloni pantaloncini jeans leggings gonna gonne vestito vestiti abito giacca giacche giubbotto cappotto piumino impermeabile ' +
    'kway pigiama vestaglia ciabatte pantofole scarpe scarponi sandali infradito stivali costume costumi telo asciugamano asciugamani accappatoio cappello ' +
    'cappellino berretto sciarpa guanti occhiali ombrello cintura cravatta phon asciugacapelli pettine spazzola piastra caricatore caricatori caricabatterie ' +
    'cavo cavi cavetto cavetti powerbank cuffie auricolari tablet computer portatile telefono macchina adattatore passaporto passaporti documenti biglietti patente ' +
    'tessera chiavi portafoglio soldi contanti libro libri guida quaderno penna borraccia zaino marsupio borsa sacco tenda torcia maschera pinne giochi carte').replace(/\s+/g, ' '));

  // Un articolo o una quantità cominciano una cosa: «il latte le uova», «latte due litri di acqua». «Farina 00» e «taglia 4» no
  const ARTICLE = '(?:(?:il|lo|la|i|gli|le|del|dello|della|dei|degli|delle|qualche|altr[oaie]) |(?:l|dell|un)\'\\s*)';
  const AMOUNT = '(?:(?:' + CK.NUMBER + '|un po\'?)(?: ' + CK.UNIT + ')?|' + CK.UNIT + ')';
  const MEASURED = rule('(?:^|\\s)(' + AMOUNT + ' (?:di |d\'\\s*)|' + CK.NUMBER + ' )$');
  const SIZED = rule('(?:^|\\s)(?:0+|(?:taglia|misura|numero|n|tipo|formato|fattore|solare|protezione|spf) \\d+) $');
  const NAMED = rule('(?:^|\\s)(' + ARTICLE + ')$');
  // Queste parole legano una cosa a quella prima: «yogurt alla fragola», «tonno con i fagioli»
  const TIE = '(?:(?:di|da|a|ad|al|allo|alla|ai|agli|alle|con|col|per|senza|in|nel|nello|nella|nei|negli|nelle|su|sul|sulla|sotto|gusto|tipo|o|oppure)' + STOP + '|(?:d|all|nell|sull|sott)\')';
  const TIED = rule('(?:^|\\s)(?:' + TIE + '\\s*(?:(?:il|lo|la|i|gli|le) |l\'\\s*)?|ed? )$'); // la «e» che resta è di una cosa sola (goesOn)
  // Com'è una cosa: «mele rosse e verdi», «acqua naturale e frizzante» sono una cosa sola
  const LOOKS = rule('^(?:bianc|ross|verd|giall|ner|ros|integral|frizzant|natural|lisc|gassat|dolc|salat|piccant|grand|piccol|fresc|secc|inter|scremat|parzialmente|' +
    'magr|light|normal|classic|biologic|bio|matur|crud|cott|lung|cort|gross|mist|scur|chiar|igienic)[a-z]*' + STOP);

  // I gusti: «yogurt fragola», «tè limone», «ravioli ricotta e spinaci». Un frutto solo è un gusto, più di uno si comprano
  const FRUIT = 'fragola limone pesca albicocca arancia mela pera banana ciliegia cocco mandorla nocciola pistacchio vaniglia cannella mirtillo lampone';
  const TASTES = [
    [setOf('yogurt yoghurt gelato gelati torta torte crostata crostate crostatine budino budini biscotti cornetto cornetti brioche merendine barrette marmellata marmellate ' +
      'confettura succo succhi te tea the tisana tisane infuso caramelle sciroppo ghiaccioli sorbetto plumcake crema wafer cereali muesli cioccolato cioccolata torrone'),
    setOf(FRUIT + ' cioccolato cioccolata cacao crema caffe miele menta zenzero stracciatella caramello liquirizia panna fondente')],
    [setOf('ravioli tortellini tortelli tortelloni cannelloni agnolotti pizza pizze pizzette panino panini tramezzini piadina piadine focaccia sugo sughi salsa dado brodo zuppa ' +
      'vellutata hamburger burger polpette crocchette quiche risotto'),
    setOf('prosciutto funghi pomodoro ricotta spinaci carne pesce pollo tacchino manzo maiale vitello tonno verdure zucca formaggio formaggi basilico radicchio speck salame ragu')]
  ];
  const SINGLE = setOf(FRUIT);

  // Le marche, dopo la cosa che fanno: «carta igienica scottex», «pasta barilla». In più, i reparti dove sono altre loro cose
  const BRANDS = new Set(('barilla,de cecco,rio mare,knorr,mutti,cirio,heinz,calve,danone,muller,parmalat,granarolo,galbani,mulino bianco,loacker,ferrero,lindt,milka,' +
    'haribo,kinder,lavazza,illy,twinings,peroni,moretti,ichnusa,heineken,ceres,nastro azzurro,levissima,ferrarelle,san pellegrino,san benedetto,sant anna,uliveto,rocchetta,' +
    'findus,scottex,kleenex,domopak,cuki,dash,dixan,lenor,coccolino,svelto,vanish,napisan,fairy,finish,pril,nelsen,perlana,vileda,swiffer,glade,air wick,omino bianco,' +
    'colgate,mentadent,oral b,gillette,pantene,garnier,nivea,infasil,neutro roberts,borotalco,tampax,pampers,huggies,mellin,plasmon,whiskas,friskies,felix,purina,sheba,monge,' +
    'royal canin').split(','));
  const ALSO_MAKES = { 'mulino bianco': 'bakery', granarolo: 'deli', parmalat: 'deli', galbani: 'dairy', barilla: 'dairy', findus: 'produce', mutti: 'produce', cirio: 'produce' };

  // Queste da sole non dicono un reparto, ma cominciano una cosa: «crema solare», «filetti di merluzzo», «cibo del gatto»
  const HEADS = setOf('crema creme sciroppo filetto filetti trancio tranci snack crocchette umido lingue');
  const JOINS = setOf('cibo gocce tinta detergente pasticche pastiglie tavolette vaschette filtri maschera cera scatolette ricarica'); // «ricarica sapone»

  // Queste invece dicono com'è, o a che serve, la cosa che viene prima: «ceci secchi», «sacchi della spazzatura»…
  const KINDS = setOf('secchi dolce profumato profumata profumati profumate finissimi spazzatura immondizia lavatrice lavastoviglie gatto gatti cane cani');
  // … e queste solo dopo certe cose: «prosciutto cotto», «carne macinata», «detersivo piatti». Dopo le altre sono cose anche loro
  const SOME_KINDS = [
    'riso: basmati arborio carnaroli venere', 'fagioli: borlotti cannellini', 'funghi: porcini champignon', 'insalata: iceberg valeriana lattuga', 'farina: manitoba',
    'pomodori pomodoro pomodorini: pelati ciliegini ciliegino datterini pachino', 'patata patate: dolci', 'gallette: riso mais', 'pesca pesche: noce noci', 'zucchero: semolato',
    'prosciutto: crudo cotto', 'prosciutto speck salame bresaola tacchino: affettato affettata', 'grana: padano', 'parmigiano: reggiano', 'aceto glassa crema: balsamico',
    'formaggio parmigiano grana pecorino pane: grattugiato', 'formaggio crema cioccolata: spalmabile', 'caffe pepe: macinato', 'capsule cialde filtri: caffe',
    'carne manzo vitello maiale pollo tacchino: macinata macinato tritata tritato trita',
    'petto petti coscia cosce fusi ali alette fettina fettine bistecca bistecche arrosto macinato hamburger salsiccia salsicce spezzatino costine polpette straccetti: ' +
      'pollo tacchino manzo vitello maiale agnello coniglio',
    'carta: assorbente stagnola', 'detersivo detergente sapone spugna spugne spugnetta spugnette guanti pastiglie pasticche: piatti', 'detersivo ammorbidente: concentrato',
    'sacchi sacchetti sacco: umido', 'salviette dischetti: struccanti', 'candela candele: profumo',
    'caricatore caricatori caricabatterie cavo cavi cavetto cavetti cuffie borsa zaino adattatore: telefono computer tablet portatile macchina'
  ].map(row => row.split(':').map(words => setOf(words.trim())));
  const OF = rule('^\\s*(?:(?:del|dello|della|dei|degli|delle) |dell\'\\s*)?$'); // «sacchi della spazzatura», «sacchi spazzatura»

  /** Le parole di un testo piegato, con dove stanno: { word, start, end }. */
  function wordsIn(low) {
    const found = [];
    const regex = /[a-z0-9]+/g;
    for (let match = regex.exec(low); match; match = regex.exec(low)) found.push({ word: match[0], start: match.index, end: match.index + match[0].length });
    return found;
  }

  /**
   * Le cose che si riconoscono in un testo, nell'ordine: { start, end, words }. In una lista della spesa le voci dei reparti,
   * in una valigia anche quelle di LUGGAGE. Una voce detta con una parola in mezzo («latte di riso») vale solo così, a parte
   * con `loose`: «gallette riso».
   */
  function entries(low, luggage, loose = false) {
    const content = wordsIn(low).filter(({ word }) => !AI.SMALL.has(word));
    const words = content.map(({ word }) => word);
    const found = [];
    const near = at => at + 1 < words.length && !/[a-z]/.test(low.slice(content[at].end, content[at + 1].start));
    /** Quante parole prende una di queste con la cosa che la segue: «crema mani» e «ricarica sapone» due, «crema latte» una. */
    const headAt = i => {
      if (!HEADS.has(words[i]) && !JOINS.has(words[i])) return 0;
      const next = near(i) ? AI.entryAt(words, i + 1, near) || (AI.isWeak(words[i + 1]) ? 1 : 0) : 0;
      return 1 + (next && (JOINS.has(words[i]) || AI.guess(words[i]) === AI.guess(words.slice(i + 1, i + 1 + next).join(' '))) ? next : 0);
    };
    const apart = loose ? undefined : near;
    for (let i = 0; i < words.length;) {
      const alone = (luggage && LUGGAGE.has(words[i])) || (i === 0 && AI.isWeak(words[i])); // «sacchetti per il freezer»
      const size = AI.entryAt(words, i, apart) || headAt(i) || (alone ? 1 : 0);
      if (size) found.push({ start: content[i].start, end: content[i + size - 1].end, words: words.slice(i, i + size) });
      i += size || 1;
    }
    return found;
  }

  const ORDERS = /^(?:compr|acquist|prend|port|mett|aggiung|togli)/;
  const USED_FOR = /^\s+(?:(?:[a-z0-9]+\s+){0,2}(?:da|per)\s+)?$/;

  /**
   * C'è un verbo: «andare alla spesa», «cercare le chiavi». Non lo è una parola di una cosa che Aura conosce, né quella che
   * viene dopo e dice com'è, o a che serve: «birre», «crema solare», «yogurt da bere», «vino bianco per cucinare».
   */
  function hasVerb(text) {
    const low = fold(text);
    const things = entries(low, true);
    const isOfThing = start => things.some(thing => start >= thing.start && (start < thing.end || USED_FOR.test(low.slice(thing.end, start))));
    return wordsIn(low).some(({ word, start }) => nlp.isVerb(word) && (ORDERS.test(word) || !isOfThing(start)));
  }

  const tasteOf = entry => TASTES.find(([things]) => things.has(entry.words[0])) || null;

  /** `entry` è il gusto di `thing`: «yogurt fragola». Con `taste`, i gusti di quella cosa, vale anche dopo una «e». */
  const isTaste = (entry, taste) => entry.words.length === 1 && Boolean(taste && taste[1].has(entry.words[0]));

  /** `entry` è la marca di `thing`, dello stesso reparto: «birra moretti», e non «pane moretti». */
  function isBrand(entry, thing) {
    const name = entry.words.join(' ');
    if (!BRANDS.has(name) || BRANDS.has(thing.words.join(' '))) return false;
    const aisle = AI.guess(thing.words.join(' '));
    return aisle === AI.guess(name) || aisle === ALSO_MAKES[name];
  }

  /** `entry` dice com'è `thing`, o a che serve, con in mezzo `gap`: «riso basmati», «detersivo dei piatti». */
  function isKind(entry, thing, gap) {
    const [word] = entry.words;
    return entry.words.length === 1 && OF.test(gap) && (KINDS.has(word) || SOME_KINDS.some(([things, kinds]) => things.has(thing.words[0]) && kinds.has(word)));
  }

  /**
   * Dove cominciano le cose dopo la prima, in un pezzo senza virgole: «latte pane integrale due litri di acqua». Restituisce
   * [{ at, opened }]: `opened` se davanti c'è un articolo o una quantità, che non lasciano dubbi. `loose` come in entries().
   */
  function starts(low, luggage, loose) {
    const cuts = [];
    let last = null;
    let taste = null;
    entries(low, luggage, loose).forEach(entry => {
      const gap = last ? low.slice(last.end, entry.start) : '';
      const amount = SIZED.test(low.slice(0, entry.start)) ? null : MEASURED.exec(gap);
      const tied = Boolean(last) && !amount && (TIED.test(gap) || isKind(entry, last, gap) || (!NAMED.test(gap) && isBrand(entry, last)) ||
        (!gap.trim() && entry.words.length === 1 && (SINGLE.has(entry.words[0]) || isTaste(entry, taste)))); // «yogurt fragola»
      if (!last || !tied) taste = tasteOf(entry);
      if (last && !tied) {
        const opens = amount || NAMED.exec(gap);
        cuts.push(opens ? { at: last.end + opens.index + opens[0].length - opens[1].length, opened: true } : { at: entry.start, opened: false });
      }
      last = entry;
    });
    return cuts;
  }

  /** Un testo diviso in quei punti. */
  const slice = (text, cuts) => [0].concat(cuts.map(({ at }) => at)).map((from, index) => text.slice(from, index < cuts.length ? cuts[index].at : text.length));

  const MORE = rule('^(?:mezz[oa]' + STOP + '(?! ' + CK.UNIT + STOP + ')|' + TIE + ')'); // «un chilo e mezzo di pane», «… e alla pesca»
  const PAIRED = rule('(?:^|\\s)(?:cacio|usa)$'); // «cacio e pepe», «usa e getta»

  /** Quello che c'è dopo una «e» è ancora della cosa prima: «mele rosse e verdi», «yogurt alla fragola e alla pesca», «un chilo e mezzo». */
  function goesOn(left, right, luggage) {
    const low = fold(right).trim();
    if (MORE.test(low) || PAIRED.test(fold(left))) return true;
    const next = entries(low, luggage)[0];
    if (LOOKS.test(low) && !(next && next.start === 0)) return true;
    const mine = entries(fold(left), luggage);
    const from = mine.map(tasteOf).reduce((at, taste, index) => (taste ? index : at), -1);
    const taste = from >= 0 && from < mine.length - 1 ? tasteOf(mine[from]) : null; // «ravioli ricotta», e non «ravioli» da soli
    return Boolean(taste && next && next.start === 0 && mine.slice(from + 1).every(entry => isTaste(entry, taste)) && isTaste(next, taste));
  }

  /** I pezzi di un testo dove c'è una «e» che divide. */
  function cutAnd(text, luggage) {
    return text.split(/\s+ed?\s+/i).reduce((parts, part) => {
      if (parts.length && goesOn(parts[parts.length - 1], part, luggage)) parts[parts.length - 1] += ' e ' + part;
      else parts.push(part);
      return parts;
    }, []);
  }

  const AT_MARKET = ' al (?:super|supermercato|mercato)$';
  // «Al supermercato latte e pane», «quando vado al supermercato prendere il latte», «passare al mercato per le uova»
  const MARKET_FIRST = '(?:quando )?' + HAVE_TO + '(?:(?:vado|vai|andiamo|andare|passo|passi|passiamo|passare) )?al (?:super|supermercato|mercato)(?: (?:a|per|e))?' + STOP;
  /** Un testo senza «al supermercato», in fondo o davanti; null se non lo dice. */
  const withoutMarket = said => before(said, AT_MARKET) || after(said, MARKET_FIRST);
  const NOTHING = /^(?:tutt[oaie]|niente|nulla|cos[ae]|roba|qualcosa|quest[oaie]|quell[oaie]|altro|l[oaie]|il?|gli|ne|una?|uno)?$/;
  const FIRST = rule('^(?:(?:anche|ancora|pure) )*(?:' + ARTICLE + '|(?:un|uno|una) (?!' + CK.UNIT + STOP + '|po\'?' + STOP + '|paio|dozzina))*');

  /** Il nome di una cosa detta: senza l'articolo («il latte», «delle uova», «un melone»), ma con la quantità («un litro di latte»). */
  function tidy(text) {
    const said = trim(text);
    const name = / ed?$/.test(said) && !/vitamina e$/i.test(said) ? said.replace(/ ed?$/, '') : said; // mentre si scrive: «latte e»
    const rest = name.slice(FIRST.exec(fold(name))[0].length);
    return NOTHING.test(fold(rest).trim()) ? '' : CK.nameOf(rest);
  }

  /**
   * I nomi delle cose di una frase: «comprare latte, pane integrale e due litri di acqua» → Latte, Pane integrale, Due litri di
   * acqua. Li dividono le virgole e, in una lista della spesa o in una valigia, anche la «e» e le parole che Aura conosce:
   * dettando le virgole non ci sono. Nelle altre liste valgono solo le virgole, con la «e» che chiude un elenco
   * (Aura.checklist.split): «Guerra e pace» resta intero.
   */
  function names(text, list) {
    const shopping = CK.looksShopping(list.name);
    if (!CK.looksTick(list.name)) return CK.split(text);
    const said = (shopping && withoutMarket(trim(text))) || trim(text);
    const bought = [BUY, TAKE].concat(shopping ? [] : [BRING, PUT]).map(verb => after(said, verb)).find(rest => rest !== null && rest.trim());
    const parts = CK.joinAmounts(CK.cut(bought === undefined ? said : bought));
    const cut = parts.map(part => cutAnd(part, !shopping));
    const many = cut.some(group => group.length > 1);
    return [].concat(...cut).reduce((all, part) => {
      const low = fold(part);
      const cuts = starts(low, !shopping);
      // Due cose e basta possono essere una detta in fretta: «gallette riso»
      const sure = cuts.length > 1 || (many && parts.length === 1) || cuts.some(({ opened }) => opened) || starts(low, !shopping, true).length > 0;
      return all.concat(sure ? slice(part, cuts) : [part]);
    }, []).map(tidy).filter(Boolean);
  }

  /* ---------- Il posto ---------- */

  // «Alla spesa», «nella valigia», «in valigia», «dallo zaino»: la lista da spuntare, detta senza la parola «lista»
  const PLACE = '(^|[^a-z0-9\'])((alla|allo|al|per la|nella|nello|nelle|nel|sulla|in|dalla|dallo|dalle|dal) (?:(?:mi[ao]|nostr[ao]) )?(lista|spesa|valigi[ae]|bagagli(?:o|a)?|zaino))' + STOP;
  const HOWS = { alla: 'to', allo: 'to', al: 'to', 'per la': 'to', dalla: 'from', dallo: 'from', dalle: 'from', dal: 'from' }; // gli altri: 'in'
  const WITH_LIST = { to: 'alla lista', from: 'dalla lista', in: 'nella lista' };
  // Dopo il posto, una parola che lo cambia: «nella valigia di Luca». Un giorno no: «nella spesa di domani»
  const OTHER_PLACE = rule('^ (?:di|del|dell[ao]?\'?|dei|per|da|con) (?!(?:oggi|domani|dopodomani|stasera|lunedi|martedi|mercoledi|giovedi|venerdi|sabato|domenica|favore|piacere)' + STOP + ')');
  // «Spesa: latte e pane», «fare la spesa: latte e pane»; dettata, i due punti non ci sono
  const HEADED = '(?:' + HAVE_TO + 'fare )?(?:la )?spesa' + STOP;

  const wordsOfName = name => fold(name.normalize('NFC')).match(/[a-z0-9]+/g) || [];

  /** La lista dove finisce quello che si compra: «Spesa», «Supermercato», e poi le altre («Da comprare»); null se non c'è. */
  function shoppingOf(ticking) {
    const shops = ticking.filter(list => CK.looksShopping(list.name));
    return shops.find(list => LS.fold(list.name) === 'spesa') || shops.find(list => CK.looksMarket(list.name)) || shops[0] || null;
  }

  /**
   * La lista da spuntare che ha quella parola nel nome, e quanto del testo che segue (`next`) è ancora il suo nome: «nella
   * spesa di Natale» è «Spesa di Natale», se c'è. Per «spesa», se nessuna si chiama così, quella dove finisce quello che si
   * compra. { list, length } oppure null.
   */
  function listFor(noun, next, ticking) {
    const here = ticking.map(list => {
      const words = wordsOfName(list.name);
      const at = words.findIndex(word => word === noun || (noun !== 'spesa' && word.slice(0, -1) === noun.slice(0, -1))); // valigia, valigie
      if (at < 0) return null;
      const tail = new RegExp('^' + words.slice(at + 1).map(word => '[^a-z0-9]+' + word).join('') + STOP).exec(next);
      return { list, length: tail ? tail[0].length : 0, whole: Boolean(tail) };
    }).filter(Boolean).sort((a, b) => b.whole - a.whole || b.length - a.length);
    if (here.length) return here[0];
    const list = noun === 'spesa' || noun === 'lista' ? shoppingOf(ticking) : null;
    return list ? { list, length: 0 } : null;
  }

  /** Il posto detto senza la parola «lista»: { list, how, noun, start, end }, con `how` come in Aura.nlp.takeList; null se non c'è. */
  function placeIn(text, ticking) {
    const low = fold(text);
    const regex = new RegExp(rule(PLACE).source, 'g');
    for (let match = regex.exec(low); match; match = regex.exec(low)) {
      const [, , said, prep, noun] = match;
      const end = match.index + match[0].length;
      const found = prep === 'in' && !/^(?:lista|valigi)/.test(noun) ? null : listFor(noun, low.slice(end), ticking);
      if (found && !OTHER_PLACE.test(low.slice(end + found.length))) {
        return { list: found.list, how: HOWS[prep] || 'in', noun, start: end - said.length, end: end + found.length };
      }
      regex.lastIndex = match.index + 1;
    }
    return null;
  }

  /* ---------- Quello che si compra ---------- */

  const keyParts = name => AI.wordsOf(CK.keyOf(name));
  const measured = words => words.length > 1 && rule('^' + CK.UNIT + '$').test(words[0]); // «bottiglia di vino»

  const CLAUSE = rule('(?:^|\\s)(?:quando|dopo|prima|mentre|appena|se|che|perche)(?:\\s|$)');

  // Con queste comincia una cosa della spesa se il suo reparto si capisce: «crema per il viso», «cibo del gatto», «sacchetti»
  const OPENS = new Set([...HEADS, ...JOINS, ...setOf('sacchetto sacchetti busta buste rotolo rotoli surgelato surgelati surgelata surgelate')]);

  // Cominciano come una cosa della spesa, e sono altro: «carta d'identità», «pesca sportiva»
  const NOT_FOOD = rule('^(?:cart[ae] (?:d\'(?:identita|imbarco)|di (?:identita|credito|debito|soggiorno|circolazione|imbarco)|geografic|fedelta)|pesca (?:sportiv|subacque|con|al (?:lago|fiume|mare)|in (?:mare|barca))|sale (?:riunion|prove|d\'))');

  /**
   * Con quante parole comincia un nome che è una cosa della spesa, anche dopo una misura: «pane integrale», «bottiglia di
   * vino», «filetti di merluzzo»; 0 se è altro: «maglia di cotone», «regalo per Marta».
   */
  function opening(name, words) {
    if (NOT_FOOD.test(fold(CK.keyOf(name)))) return 0;
    const sizeAt = at => AI.entryAt(words, at) || (OPENS.has(words[at]) && AI.guess(name) !== AI.OTHER ? 1 : 0);
    const inside = measured(words) ? sizeAt(1) : 0;
    return inside ? 1 + inside : sizeAt(0);
  }

  /** Un nome che comincia con una cosa della spesa: «latte fresco», «latte per la nonna»; «il pane quando torni» no. */
  const isGrocery = name => !CLAUSE.test(fold(name)) && opening(name, keyParts(name)) > 0;

  // Quello che si prende fuori, e che da solo dice anche altro: «caffè», «pizza da Gino», «birra con Luca»
  const TREAT = rule('^(?:caffe|cappuccino|te|tea|the|cioccolata|gelat[oi]|birra|birre|vino|aperitivo|pizza|pizze|cornetto|brioche|panino|torta|torte|dolce|dolci|acqua|(?:bicchiere|calice|boccale|tazza|tazzina)(?= d))' + STOP);
  // Com'è fatta o venduta una cosa: «caffè in grani», «pancetta a cubetti», «yogurt da bere». «Pollo in forno» e «pane a cena» no
  const PACKED = setOf('scatola polvere grani busta bottiglia bottiglie lattina lattine barattolo capsule cialde vaschetta foglie bustina bustine tetrapak vetro');
  const KEPT = setOf('forno frigo frigorifero freezer padella pentola tavola cucina bagno cantina garage giardino balcone ufficio macchina centro piazza famiglia');
  const CUTS = setOf('cubetti dadini fette fettine pezzi pezzetti strisce spicchi velo bottone basso ridotto lunga cialde capsule');
  const USES = setOf('bere cucinare masticare friggere stirare');
  // Non è il nome di una cosa: nomina una lista, o lega la cosa a un posto o a un momento («sale sulla neve», «vino dopo cena»)
  const ELSE = new RegExp('[«»<>|:☐☑]|(?:^|[^a-z])(?:list[ae]|elenc(?:o|hi))(?![a-z])|[^a-z](?:sul|sull[oae]|sui|sugli|sopra|sotto(?! (?:vuoto|olio|aceto|sale|spirito))|' +
    'dentro|fuori|davanti|dietro|vicino|dopo(?! (?:barba|sole))|prima(?! (?:infanzia|colazione|spremitura))|durante|verso|dai|dagli|dalle|tra|fra|nei|negli|nelle|' +
    'come|che|chi|se|quando|dove|perche|ma)(?![a-z])');
  // A chi si dà una cosa: «latte alla nonna», «crocchette al gatto». «Crocchette per il gatto» è la cosa
  const FAMILY = 'nonn[aoie]|mamm[ae]|papa|babbo|zi[aoe]|zii|suocer[aoi]|sorell[ae]|fratell[oi]|cugin[aoie]|nipot[ei]|vicin[aoie]|amic[aoi]|amiche|collegh[ie]|colleg[ah]|maestr[ae]|dottore';
  const PEOPLE = rule('^(?:' + FAMILY + ')$');
  const FED = rule('^(?:' + FAMILY + '|bimb[aoie]|bambin[aoie]|piccol[aoie]|neonat[aoi]|can[ei]|gatt[aoi]|gattin[aoi]|cagnolin[aoi]|cucciol[oi]|cricet[oi]|canarin[oi]|pesci|tartarughe?|galline|piccioni|piante|fiori)$');
  const THE = '(?: (?:il|lo|la|l|i|gli|le))?$';

  /**
   * Una parola di un nome dice com'è la cosa, e non che è un'altra faccenda: `gap` è quello che c'è prima, `known` è vero se
   * Aura la conosce, `isOut` se la cosa si prende anche fuori. «Birra artigianale», «tonno sott'olio», «detersivo per la lana»
   * sì; «latte alla nonna», «pane da Gino», «pasta per 4», «pizza con gli amici» no.
   */
  function describes({ word, raw, gap, known }, isOut) {
    const isName = /^\p{Lu}/u.test(raw);
    const isOther = !known && nlp.isVerb(word);
    if (!gap) return known || !(isOther || (isOut && (isName || FED.test(word)))); // «caffè Marta», «acqua piante»
    if (/^(?:di|d|del|dell[oa]?|dei|degli|delle|senza|sott|gusto|tipo)$/.test(gap)) return !isOther;
    if (gap === 'in') return isOut ? PACKED.has(word) : !KEPT.has(word) && !isOther;
    if (gap === 'a') return CUTS.has(word);
    if (/^(?:al|all[ao]?|ai|agli|alle)$/.test(gap)) return !FED.test(word) && (known || !(isOut || isName || isOther));
    if (rule('^(?:da|per)' + THE).test(gap)) return known || USES.has(word) || !(isOut || isName || isOther || PEOPLE.test(word) || /^\d/.test(word));
    return known && rule('^(?:con|e|ed)' + THE).test(gap);
  }

  /** Un nome senza articolo e quantità, com'è scritto: «due litri di Acqua Panna» → «Acqua Panna». */
  function coreOf(name) {
    const key = CK.keyOf(name);
    const at = fold(name).indexOf(fold(key));
    return at < 0 ? key : name.slice(at, at + key.length);
  }

  /** Un nome che è una cosa della spesa e basta: «pane integrale», «biscotti al cioccolato», «tonno sott'olio»; «latte alla nonna» no. */
  function isPlain(name) {
    const core = coreOf(name);
    const low = fold(core);
    const places = wordsIn(low).filter(({ word }) => !AI.SMALL.has(word));
    const words = places.map(({ word }) => word);
    const isOut = TREAT.test(low);
    let at = opening(name, words);
    if (!at || places[0].start > 0 || ELSE.test(fold(name))) return false; // «a cavallo dell'anno», «latte lista «Per Luca»»
    while (at < words.length) {
      const size = AI.entryAt(words, at) || (AI.isWeak(words[at]) || KINDS.has(words[at]) || LOOKS.test(words[at]) ? 1 : 0);
      const { word, start, end } = places[at];
      const left = low.slice(0, places[at - 1].end);
      const gap = low.slice(left.length, start).replace(/[^a-z]+/g, ' ').trim();
      const isPair = gap === 'e' && PAIRED.test(left); // «rasoi usa e getta»
      if (!isPair && !describes({ word, raw: core.slice(start, end), gap, known: size > 0 }, isOut)) return false;
      at += size || 1;
    }
    return true;
  }

  // Parole dei reparti che da sole dicono un'altra cosa: una faccenda, un posto dove andare, un elettrodomestico
  const CHORES = setOf('lavatrice lavastoviglie bucato piatti spazzatura immondizia pattumiera vetri pavimenti panni doccia barba capelli unghie trucco ceretta farmacia ' +
    'macelleria panetteria panificio pescheria pappa pappe lettiera animali canarino canarini criceto pappagallo colazione merenda dispensa casa cucina forno freezer');
  const SUPPLIES = setOf('lettiera pappa pappe merenda colazione'); // … ma «comprare la lettiera» è la spesa
  // «Prendere le vitamine» è di ogni giorno: a comprarle serve il verbo giusto
  const REMEDY = rule('^(?:farmac|medicin|pomat|tachipirin|aspirin|moment|oki|brufen|ibuprofen|paracetamol|antidolorific|sciropp|collirio|ferment|vitamin|integrator|magnesio|' +
    'potassio|melatonin|enterogermina|buscofen|voltaren|aerosol|spray|pastigli|pasticc)');
  const isRemedy = name => REMEDY.test(fold(CK.keyOf(name))) && AI.guess(name) !== 'home'; // «pastiglie della lavastoviglie» no
  const isChore = (name, isBought) => {
    const key = keyParts(name).join(' ');
    return CHORES.has(key) && !(isBought && SUPPLIES.has(key));
  };
  // «Una cassa d'acqua» no, «una fetta di torta» sì
  const isTreat = name => TREAT.test(fold(CK.keyOf(name))) && !rule('^(?:' + CK.NUMBER + ' )?(?!fett|pezz|bicchier|tazz)' + CK.UNIT + STOP).test(fold(name));
  // Detto da solo, quello che è di sicuro da comprare: «acqua frizzante», «caffè in grani»; «gelato al limone» no
  const isShelf = name => rule('^[a-z]+ (?:(?!' + TIE + '|e )[a-z]|in (?:' + Array.from(PACKED).join('|') + ')$)').test(fold(CK.keyOf(name)));

  /** Una frase con un giorno, un'ora, una scadenza, una ripetizione o un avviso è un'attività, anche se è di una lista da spuntare. */
  function isDated(text, now, lists) {
    const { date, time, deadline, repeat, alert } = nlp.parseDetails(text, now, { lists });
    return Boolean(date || time || deadline || repeat || alert);
  }

  /** … e senza una lista detta lo è anche una cosa che dura: «pane 45 minuti». I 30 m della pellicola sono metri. */
  const isToDo = (text, now) => isDated(text, now, []) || (!/[0-9] ?m(?![a-z])/i.test(text) && Boolean(nlp.parseDetails(text, now, { lists: [] }).duration));

  /**
   * Le cose di una frase che non dice la lista, ma che è della spesa e basta: «comprare il latte», «serve il pane», «è finito
   * il caffè», «aggiungi latte e uova», «latte, pane e uova». { names, said }, con `said` la frase se ha un verbo che resta nel
   * titolo («comprare il latte»), altrimenti null; null se la frase dice altro, o anche un giorno. `alone` se basta un nome
   * solo («latte»): per una frase già finita, di Siri o della chat, e non mentre si scrive.
   */
  function toBuy(text, shop, now, alone) {
    const said = after(trim(text), THAT) || trim(text);
    const market = withoutMarket(said);
    const start = market || said;
    const verb = [BUY, NEED, ENDED, TAKE, REMIND, PUT].find(source => after(start, source) !== null);
    const ran = before(said, RAN_OUT);
    const found = names((verb ? after(start, verb) : ran || start), shop);
    const free = !verb && ran === null; // senza un verbo
    if (!found.length || (QUESTION.test(text) && verb !== PUT)) return null;
    if (free && [IS_GOT, NOT_NEEDED].some(end => before(start, end) !== null)) return null; // «il latte preso», «il pane no»
    if (found.some(name => isChore(name, ran !== null || [BUY, NEED, ENDED].includes(verb)))) return null;
    if (!found.every(verb === PUT || free ? isPlain : isGrocery)) return null;
    if ((verb === TAKE || verb === REMIND || free) && !market && found.some(isRemedy)) return null;
    if ((verb === TAKE || verb === REMIND) && !market && found.length === 1 && isTreat(found[0])) return null;
    if (free && ((found.length === 1 && !alone) || (!market && found.every(name => isTreat(name) && !isShelf(name))))) return null;
    return isToDo(text, now) ? null : { names: found, said: verb === BUY || verb === TAKE ? said : null };
  }

  // Un ordine su quello che nella lista c'è già, che qui non si sa fare: resta a chi risponde a tutto il resto
  const OTHER_ORDER = '(?:finisci|finire|(?:svuot|rimand|rinvi|posticip|anticip|controll|verific|ordin|copi|stamp|invi|mand|cambi|modific|rinomin)a(?:re|r?(?:mi|ci|l[aoei]))?|' +
    '(?:riassum|condivid|corregg)(?:i|ere|(?:i|er)(?:mi|ci|l[aoei])))' + STOP; // «mandorle» e «stampini» no

  /** Quello che resta tolto il verbo di un'aggiunta: «aggiungi il latte», «serve il latte», «è finito il latte» → «il latte». */
  function withoutVerb(text) {
    const said = after(text, THAT) || text;
    const found = [PUT, REMIND, BUY, TAKE, BRING, NEED, ENDED].map(verb => after(said, verb)).find(rest => rest !== null);
    return found !== undefined ? found : before(said, RAN_OUT) || said;
  }

  const VERBS = [PUT, REMIND, BUY, TAKE, BRING, NEED, ENDED, GOT, DROP, ASKS, MOVE];

  /**
   * Il posto è davvero la lista: c'è un verbo che le si addice («aggiungi», «togli», «che cosa c'è»), o nessun verbo e il posto
   * sta all'inizio o in fondo («latte e pane nella spesa»). «Andare alla spesa» e «cercare le chiavi nello zaino» sono altro.
   */
  function fits(text, { list, how, noun, start, end }, now) {
    const left = trim(text.slice(0, start));
    const right = trim(text.slice(end));
    const said = trim(text.slice(0, start) + ' ' + text.slice(end));
    const groceries = found => found.length > 0 && found.every(isGrocery);
    if (noun === 'lista' && withoutVerb(left) && right) return false; // «il latte alla lista viaggio»: quella non c'è, e la spesa non c'entra
    if (noun === 'lista' && !groceries(names(withoutVerb(said), list))) return false;
    if (VERBS.some(verb => after(said, verb) !== null)) return true;
    const isWhen = () => !nlp.parseTaskText(right, now).title; // «latte nella spesa di domani»
    if (how === 'from' || (left && right && !isWhen()) || hasVerb(said)) return false;
    return !said || how === 'in' || groceries(names(said, list));
  }

  const withList = (said, { name }) => said + ' nella lista «' + name + '»';

  /**
   * La frase con la lista da spuntare detta per intero, dove si capisce da sola: «latte nella spesa» → «latte nella lista
   * «Spesa»», «comprare il latte» → «comprare il latte nella lista «Spesa»». Così la leggono tutte le regole che conoscono le
   * liste (js/nlp.js). Se una lista è già detta, o se non c'entra nessuna, la frase com'è. Per `alone`, vedi toBuy().
   */
  function explicit(text, lists, now, { alone = false } = {}) {
    const ticking = lists.filter(LS.isTick);
    if (!ticking.length || /\n/.test(text) || nlp.takeList(text, lists).list) return text;
    const at = placeIn(text, ticking);
    if (at && fits(text, at, now)) return text.slice(0, at.start) + WITH_LIST[at.how] + ' «' + at.list.name + '»' + text.slice(at.end);
    const shop = at ? null : shoppingOf(ticking);
    if (!shop) return text;
    const headed = after(trim(text), HEADED);
    const listed = headed ? names(headed, shop) : [];
    if (listed.length && listed.every(isPlain)) return withList(headed, shop);
    const bought = toBuy(text, shop, now, alone);
    return bought ? withList(bought.said || bought.names.join(', '), shop) : text;
  }

  /* ---------- Che cosa chiede ---------- */

  const NEW = { id: 'nuova', name: 'Spesa', tick: true }; // al posto della lista della spesa, finché non c'è
  // «Tutto», «tutto tranne il latte»: il gruppo 1 è quello che resta fuori
  const ALL = rule('^(?:tutt[oaie]|tutta la spesa|tutta la roba|tutte le cose)(?: (?:tranne|meno|a parte|eccetto|ma non) (.+))?$');
  const EXCEPT = rule(',? (?:tranne|a parte|eccetto|ma non) .*$'); // «il pane ma non il latte»: il latte resta
  // «Le spuntate», «quelle già prese», «le cose comprate»
  const TICKED = rule('^(?:tutt[eio] )?(?:(?:l[ae]|le cose|la roba|quell[ae]|i|gli) )?(?:gia )?(?:spuntat|pres|comprat)[aeio]$');

  /** Le parole di un nome che contano, per riconoscerlo: senza articoli e quantità. */
  const keyWords = name => fold(CK.keyOf(name)).split(/[^a-z0-9]+/).filter(word => word && !AI.SMALL.has(word));
  /** «Uovo» e «uova», «zucchina» e «zucchine»: la stessa parola, a parte la fine. */
  const sameWord = (a, b) => a === b || (Math.min(a.length, b.length) > 3 && Math.abs(a.length - b.length) < 2 && a.slice(0, -1) === b.slice(0, -1));
  const hasAll = (name, words) => words.length > 0 && words.every(word => keyWords(name).some(other => sameWord(word, other)));

  /** Le cose che una frase chiama così: quella con lo stesso nome, o tutte quelle che hanno le sue parole («latte» → «Latte intero»). */
  function called(name, items) {
    const same = items.filter(item => CK.keyOf(item.title) === CK.keyOf(name));
    return same.length ? same : items.filter(item => hasAll(item.title, keyWords(name)));
  }

  /** Un'attività da fare si chiama così, a parte il verbo: «Comprare il latte» per «il latte», e non «Portare il latte a Marta». */
  function isTask(name, tasks) {
    const words = keyWords(name);
    return tasks.some(task => {
      const title = keyWords(task.title);
      const rest = title.length > 1 && nlp.isVerb(title[0]) ? title.slice(1) : title;
      return !task.done && hasAll(task.title, words) && rest.every(word => words.some(other => sameWord(word, other)));
    });
  }

  // La lista intera, senza la parola «lista»: «la spesa», «tutta la valigia». Con «lista» la trova nlp.takeList
  const WHOLE = rule('(^| )(?:tutta )?(?:la|lo|il) (?:(?:mi[ao]|nostr[ao]) )?(spesa|valigia|zaino|bagaglio)(?= |$)');
  const DONE_WHOLE = '(?:e )?(?:gia )?(?:fatt|finit|pront|chius)[ao]$';
  const SHORT_WHOLE = rule('^()(spesa|valigia)(?= ' + DONE_WHOLE + ')'); // «spesa fatta»
  const EMPTY = rule('^' + CAN + '(?:svuot|cancell|elimin|togli)[a-z]*$');
  const FINISHED = rule('^(?:(?:ho|abbiamo) (?:gia |appena )?(?:fatto|finito|preparato|chiuso)$|' + DONE_WHOLE + ')');

  /**
   * «Svuota la spesa», «ho fatto la valigia»: { list, does, sure }, con `does` 'drop' o 'got' e `sure` se parla per forza della
   * lista («svuota», «la lista della spesa»), e non di un'attività («cancella la spesa»); null se dice altro.
   */
  function wholeOf(text, lists, ticking) {
    const said = trim(text);
    const match = WHOLE.exec(fold(said)) || SHORT_WHOLE.exec(fold(said));
    const found = match && listFor(match[2], fold(said).slice(match.index + match[0].length), ticking);
    const { list: id, how, text: words } = nlp.takeList(said, lists);
    const list = found ? found.list : how === 'the' ? LS.find(ticking, id) : null;
    if (!list) return null;
    const rest = fold(trim(found ? said.slice(0, match.index) + ' ' + said.slice(match.index + match[0].length + found.length) : words.replace('queste attività', '')));
    const does = EMPTY.test(rest) ? 'drop' : FINISHED.test(rest) ? 'got' : null;
    return does && { list, does, sure: !found || /svuot/.test(rest) };
  }

  // «Mostrami la spesa», «la spesa?», «leggimi la valigia»; «che cosa manca?», della lista di cui si parla o aperta in Focus
  const SHOW = rule('^(?:' + ASKS + ' )?la (?:(?:mia|nostra) )?(spesa|valigia)$');
  const MISSING = rule('^(?:che )?cos[ae]?\'? (?:(?:mi|ci) )?(?:manca|serve|(?:devo|dobbiamo|resta da|rimane da) (?:ancora )?prendere)(?: ancora)?$');

  /**
   * La lista di una domanda che non la nomina: «cosa devo comprare?», «mostrami la spesa»; null se non è una di queste.
   * `near` sono gli id di quella di cui si parla e di quella aperta in Focus: «che cosa manca?» è della prima che c'è.
   */
  function askedFor(text, ticking, now, near) {
    const said = trim(text);
    const show = SHOW.exec(fold(said));
    if (show) {
      const found = after(said, ASKS) !== null || QUESTION.test(text) ? listFor(show[1], '', ticking) : null;
      return found && found.list;
    }
    if (MISSING.test(fold(said))) return near.map(id => LS.find(ticking, id)).find(Boolean) || (ticking.length === 1 ? ticking[0] : null);
    const shop = shoppingOf(ticking);
    const market = withoutMarket(said);
    if (!shop || after(said, ASKS) === null || !(market || /(?:^|[^a-z])(?:compr|acquist)/.test(fold(said)))) return null;
    const intent = nlp.listIntent((market || said) + ' nella lista «' + shop.name + '»?', now, [shop]);
    return intent && intent.kind === 'ask' && !intent.date ? shop : null;
  }

  // «Le solite cose», «la solita spesa», «le cose di sempre», anche senza un verbo; e insieme ad altro, prima o dopo
  const OUR = '(?:(?:mi[ae]|nostr[ae]) )?';
  const USUAL_THINGS = '(?:tutt[aeo] )?l[ae] ' + OUR + '(?:solit[ae] (?:cose|roba|spesa)|(?:cose|roba|spesa) (?:solit[ae]|di sempre))';
  const USUAL = rule('^(?:' + USUAL_THINGS + '|(?:tutt[aeo] )?(?:l[ae] )?' + OUR + 'solit[ae](?: (?:cose|roba|spesa))?)$');
  const USUAL_TOO = rule('(^| )' + USUAL_THINGS + '(?: e(?: anche| poi)? | piu |, ?)|(?: e(?: anche| poi)? | piu |, ?)' + USUAL_THINGS + '(?= |[,.!]|$)');

  /** La lista di «aggiungi le solite cose» (passo 16.4): quella detta, o la prima che c'è di `near`; null se dice altro. */
  function usualOf(text, lists, ticking, near) {
    const said = trim(text);
    const { list: id, text: words } = nlp.takeList(said, lists);
    const at = id ? null : placeIn(said, ticking);
    const rest = trim(at ? said.slice(0, at.start) + ' ' + said.slice(at.end) : words);
    if (QUESTION.test(text) || !USUAL.test(fold(trim(withoutVerb(rest))))) return null;
    return id ? LS.find(ticking, id) : at ? at.list : near.map(other => LS.find(ticking, other)).find(Boolean) || shoppingOf(ticking);
  }

  const SAME_TALK_MS = 10 * 60 * 1000; // quanto vale l'ordine di prima, come la memoria breve dell'assistente
  /** La lista dell'ordine di prima, se è di poco fa: il suo id, o null. */
  const talkedOf = (last, now) => (last && now - last.at < SAME_TALK_MS ? last.list : null);
  const AGAIN = rule('^[\\s,.]*(?:(?:(?:e|ed|poi) )?(?:anche|pure) |(?:e|ed|poi) (' + ARTICLE + ')?)(?!(?:a|ad|al|alla|per|con|in|da) )');
  const MORE_TOO = rule('(?:^| )(?:anche|pure|ancora) ');
  const EATEN = setOf('produce bakery meat deli dairy pantry sweets drinks frozen');
  /** La voce con cui comincia un nome, a parte la quantità: «due magliette» → ['magliette']; null se non se ne conosce una. */
  const firstOf = name => entries(fold(CK.keyOf(name)), true).filter(({ start }) => start === 0).map(({ words }) => words)[0] || null;
  /** Una cosa da valigia, che non si mangia e non si beve: «costume», «dentifricio». */
  const isPacked = words => Boolean(words) && (LUGGAGE.has(words[0]) || !EATEN.has(AI.guess(words.join(' '))));

  /** «E anche le mutande», «poi il pane», «e burro»: continua la frase di prima. «E chiama Marta» no. */
  function goesAgain(text, list) {
    const match = AGAIN.exec(fold(text));
    return Boolean(match) && (/anche|pure/.test(match[0]) || Boolean(match[1]) || names(text, list).every(firstOf));
  }

  /**
   * Una frase che non dice la lista, ma continua: { list, kind } oppure null. Dopo un ordine da poco (`last`): «e anche le
   * mutande» fa lo stesso, nella stessa lista; «e il pane?» chiede se c'è; «aggiungi anche la torcia» la mette lì. E con la
   * valigia aperta in Focus (`shown`), o detta prima, «aggiungi il costume» va lì: è una cosa da valigia.
   */
  function continued(text, { lists, ticking, now, shown, last }) {
    const same = LS.find(last && last.kind === 'move' ? lists : ticking, talkedOf(last, now));
    const luggage = [same, LS.find(ticking, shown)].find(list => list && LS.isTick(list) && CK.looksTick(list.name) && !CK.looksShopping(list.name));
    if (!same && !luggage) return null;
    const said = trim(text);
    const put = after(said, PUT);
    const isAsked = QUESTION.test(text);
    if ((put === null && VERBS.some(verb => after(said, verb) !== null)) || hasVerb(said) || isToDo(text, now)) return null;
    if (same && put === null && goesAgain(text, same)) {
      if (isAsked) return LS.isTick(same) ? { list: same, kind: 'has' } : null;
      return { list: same, kind: last.kind === 'ask' ? 'add' : last.kind };
    }
    if (put === null || isAsked) return null;
    if (same && LS.isTick(same) && MORE_TOO.test(fold(said))) return { list: same, kind: 'add' };
    return luggage && names(put, luggage).map(firstOf).every(isPacked) ? { list: luggage, kind: 'add' } : null;
  }

  /** Nelle altre liste «il latte» è Latte, ma «I promessi sposi» e «Il nome della rosa» tengono l'articolo. */
  function bare(name, list) {
    const rest = name.slice((rule('^' + ARTICLE).exec(fold(name)) || [''])[0].length);
    return !CK.looksTick(list.name) && rest !== name && firstOf(rest) ? CK.nameOf(rest) : name;
  }

  /** Il nome, o i nomi, di una domanda su quello che c'è: «c'è il latte?», «ho preso le uova?», «il pane è nella spesa?». */
  function askedAbout(rest) {
    const verb = [IS_THERE, GOT, NEED, BUY, TAKE].find(source => after(rest, source) !== null);
    return verb ? after(rest, GOT) || after(rest, verb) : before(rest, IS_GOT) || before(rest, THERE_IS);
  }

  /**
   * Che cosa chiede una frase sulle cose da spuntare; null se parla d'altro, e allora vale tutto il resto (js/nlp.js,
   * js/assistant.js):
   * - { kind: 'ask', list }: «che cosa manca nella spesa?», «cosa devo comprare?»;
   * - { kind: 'add', list, names }: «latte, pane e uova nella spesa», «comprare il latte», «è finito il caffè». `list` è null
   *   se la lista della spesa è detta, ma non c'è ancora: nasce con le sue cose (apply);
   * - { kind: 'got' | 'drop' | 'move' | 'has', list, ids, already, missing, which, every }: «ho preso il latte», «togli il pane
   *   dalla spesa», «sposta il latte nella lista Casa», «c'è il latte?». `ids` sono le cose da prendere di cui parla,
   *   `already` quelle già spuntate, `missing` i nomi che non ci sono, `which` quelli che possono essere più di una cosa:
   *   { name, ids }. `list` è la lista detta (per 'move' quella dove vanno), o null. `every` è vero se valgono per tutta la
   *   lista: «ho fatto la spesa», «togli tutto dalla spesa», che prima si chiede (needsYes).
   * Senza una lista detta, 'got', 'drop' e 'has' valgono solo se almeno un nome è di una cosa, e nessuno di un'attività; «ho
   * preso tutto» vale per quella scelta in Focus (`shown`), o per l'unica che ha qualcosa da prendere. `last` è l'ordine appena
   * dato, per una frase che lo continua (lastOf, continued).
   */
  function read(source, { lists: all, items, tasks, now, shown = null, last = null }) {
    const text = source.trim().replace(/\s*[\r\n]+\s*/g, ', '); // un elenco: una cosa per riga
    const isNew = LS.canAdd(all) && !all.some(list => CK.looksShopping(list.name)) &&
      Boolean(nlp.takeList(text, all.concat(NEW)).list === NEW.id || placeIn(text, [NEW]));
    const lists = isNew ? all.concat(NEW) : all;
    const ticking = lists.filter(LS.isTick);
    if (!ticking.length) return null;
    const known = CK.visible(items).filter(item => ticking.some(({ id }) => id === item.list));
    const whole = wholeOf(text, lists, ticking);
    if (whole) return readWhole(whole, known, tasks);
    /** Un'aggiunta con davanti le solite cose; se adesso non ne manca nessuna, `usual` dice se Aura ne conosce. */
    const withHabits = ({ list: id, names: found }) => {
      const due = id ? US.wanted(items, LS.find(ticking, id), now.getTime()).map(item => item.title) : [];
      const order = { kind: 'add', list: id, names: due.concat(found) };
      return due.length ? order : { ...order, usual: items.some(item => item.list === id && US.isKnown(item)) ? 'known' : 'new' };
    };
    const habit = usualOf(text, lists, ticking, [talkedOf(last, now), shown]);
    if (habit) return withHabits({ list: habit.id === NEW.id ? null : habit.id, names: [] });
    const too = USUAL_TOO.exec(fold(text));
    if (too) { // «aggiungi le solite cose e il burro»: si legge il resto, e le solite si aggiungono davanti
      const rest = text.slice(0, too.index) + (too[1] || ' ') + text.slice(too.index + too[0].length);
      const order = read(rest, { lists: all, items, tasks, now, shown, last });
      if (order && order.kind === 'add') return withHabits(order);
    }
    const again = nlp.takeList(text, lists).list || placeIn(text, ticking) ? null : continued(text, { lists, ticking, now, shown, last });
    const said = again ? withList(trim(text), again.list) : explicit(text, lists, now, { alone: true });
    const { list: id, how, text: words } = nlp.takeList(said, lists);
    const intent = nlp.listIntent(said, now, lists);
    if (intent && intent.kind === 'ask') return LS.isTick(LS.find(all, id)) && !intent.plain && !intent.date ? { kind: 'ask', list: id } : null;
    const asked = id ? null : askedFor(text, ticking, now, [talkedOf(last, now), shown]);
    if (asked) return { kind: 'ask', list: asked.id };
    const list = LS.find(lists, id);
    const rest = withoutMarket(trim(words)) || trim(words);
    const moved = again && again.kind === 'move' ? rest : list && after(rest, MOVE);
    if (list && !moved && !LS.isTick(list)) return null;
    const isAsking = (QUESTION.test(text) && !REQUEST.test(fold(trim(text)))) || rule('^(?:c\'e|ci sono) (?!gia )').test(fold(rest));
    const is = (first, end) => after(rest, first) !== null || before(rest, end) !== null;
    const kind = again ? again.kind : isAsking ? 'has' : moved ? 'move' : is(DROP, NOT_NEEDED) ? 'drop' : is(GOT, IS_GOT) ? 'got' : 'add';
    if (kind === 'add') {
      // «Metti il dentista nella lista Regali» può parlare di un'attività che c'è già (nlp.listIntent): ci pensa chi le conosce
      const isMove = intent && (intent.firm || !intent.about || isTask(intent.about, tasks));
      const other = after(rest, ASKS) !== null || after(rest, OTHER_ORDER) !== null;
      if (!list || how === 'from' || how === 'the' || isMove || other || nlp.takeList(rest, lists).list || isDated(said, now, lists)) return null;
      const found = names(withoutVerb(rest), list).map(name => bare(name, list));
      return found.length ? { kind, list: list.id === NEW.id ? null : list.id, names: found } : null;
    }
    const about = again ? rest : trim({
      has: () => askedAbout(rest) || '',
      move: () => moved,
      drop: () => after(rest, DROP) || before(rest, NOT_NEEDED) || '',
      got: () => after(rest, GOT) || withoutVerb(before(rest, IS_GOT) || '') // «segna il latte come preso»
    }[kind]());
    return readNamed({ kind, about, list, lists, ticking, known, tasks, shown });
  }

  const NOTHING_ELSE = { already: [], missing: [], which: [], every: false };

  /** Un'aggiunta che mette davvero qualcosa: alle solite cose può non mancare niente. */
  const isAdding = ({ kind, names: found }) => kind === 'add' && found.length > 0;

  /** Un ordine che svuota una lista si fa solo dopo un sì. */
  const needsYes = ({ kind, every, ids }) => kind === 'drop' && every && ids.length > 0;

  /** «Svuota la spesa»: tutte le sue cose; «ho fatto la spesa»: quelle da prendere. null se è un'attività («Fare la spesa»). */
  function readWhole({ list, does, sure }, known, tasks) {
    const mine = known.filter(item => item.list === list.id);
    if ((!sure && isTask(list.name, tasks)) || !mine.some(item => does === 'drop' || item.got === null)) return null;
    return { kind: does, ...NOTHING_ELSE, list: list.id, ids: mine.filter(item => does === 'drop' || item.got === null).map(item => item.id), every: true };
  }

  /** Un ordine, o una domanda, su delle cose che ci sono già: `about` sono i nomi detti. */
  function readNamed({ kind, about, list, lists, ticking, known, tasks, shown }) {
    const mine = known.filter(item => (kind === 'move' ? item.list !== list.id : !list || item.list === list.id));
    const open = mine.filter(item => item.got === null);
    const result = { kind, ...NOTHING_ELSE, list: list ? list.id : null };
    const every = ALL.exec(fold(about));
    const isTicked = kind === 'drop' && TICKED.test(fold(about)); // «togli le spuntate»
    if (every || isTicked) {
      const some = mine.filter(item => isTicked === (item.got !== null));
      const from = list || LS.find(ticking, shown) || (new Set(some.map(item => item.list)).size === 1 ? LS.find(lists, some[0].list) : null);
      if (!from || !(kind === 'got' || (kind === 'drop' && (list || isTicked)))) return null;
      const here = (kind === 'got' ? open : isTicked ? some : mine).filter(item => item.list === from.id);
      const left = every && every[1] ? [].concat(...names(every[1], from).map(name => called(name, here))) : [];
      return { ...result, list: from.id, ids: here.filter(item => !left.includes(item)).map(item => item.id), every: Boolean(every) };
    }
    const spoken = names(about.slice(0, about.length - ((EXCEPT.exec(fold(about)) || [''])[0].length)), list && LS.isTick(list) ? list : shoppingOf(ticking) || ticking[0]);
    const found = spoken.map(name => {
      const hits = called(name, open);
      const got = kind === 'move' || (hits.length && kind !== 'has') ? [] : called(name, mine.filter(item => item.got !== null));
      return kind === 'drop' && got.length ? { name, hits: got, got: [] } : { name, hits, got }; // si toglie anche una spuntata
    });
    const sure = kind !== 'move' && Boolean(list);
    if (!found.length || (!sure && (found.some(({ name }) => isTask(name, tasks)) || !found.some(({ hits, got }) => hits.length || got.length)))) return null;
    const one = kind === 'has' ? () => true : ({ hits }) => hits.length === 1; // a «c'è lo yogurt?» si risponde con tutti e due
    return {
      ...result,
      ids: [].concat(...found.filter(one).map(({ hits }) => hits.map(item => item.id))),
      already: [].concat(...found.map(({ got }) => got.map(item => item.id))),
      missing: found.filter(({ hits, got }) => !hits.length && !got.length).map(({ name }) => name),
      which: found.filter(entry => !one(entry) && entry.hits.length > 1).map(({ name, hits }) => ({ name, ids: hits.map(item => item.id) }))
    };
  }

  /* ---------- Farlo ---------- */

  /**
   * Fa quello che chiede un ordine (read, tranne 'ask'). `state` ha { tasks, items, stats, lists } di adesso. Restituisce
   * { items, lists, did }, con `did` = { kind, list, born, names, same, left, already, missing, which, every }: la lista (quella
   * detta, o l'unica di quelle cose; null se sono di più liste) e se è nata adesso, i nomi delle cose cambiate, quelli che
   * c'erano già o erano già spuntati, quante non ci stanno, e quello che resta dell'ordine.
   */
  function apply(state, order, now) {
    const { kind } = order;
    // Nell'ordine in cui sono dette. Un pulsante si tocca anche dopo un po': quelle che non ci sono più non contano
    const here = ids => ids.map(id => CK.find(state.items, id)).filter(item => item && !item.away);
    if (kind === 'add') {
      // Con niente da metterci (le solite cose che Aura non sa ancora) la lista della spesa non nasce
      if (!order.list && !order.names.length) return { items: state.items, lists: state.lists, did: { kind, list: null, born: false, names: [], same: [], left: 0, ...NOTHING_ELSE, usual: order.usual } };
      const born = order.list ? null : LS.addList(state.lists, { name: NEW.name, color: LS.colorFor(NEW.name, state.lists), tick: true }, now, state.tasks);
      const lists = born ? born.lists : state.lists;
      const list = born ? born.list : LS.find(lists, order.list);
      const result = CK.add(state, list.id, order.names, now);
      const named = ids => ids.map(id => CK.find(result.items, id).title);
      return {
        items: result.items, lists,
        did: {
          kind, list: list.id, born: Boolean(born), names: named(result.added.concat(result.back)), same: named(result.same), left: result.left, ...NOTHING_ELSE,
          ...(order.usual ? { usual: order.usual } : {})
        }
      };
    }
    const { missing, which, every } = order;
    const found = here(order.ids);
    const already = here(order.already);
    const ids = found.map(item => item.id);
    const change = {
      got: () => ids.reduce((items, id) => CK.setGot(items, id, true, now), state.items),
      drop: () => CK.remove(state.items, ids),
      move: () => ids.reduce((items, id) => CK.update(items, id, { list: order.list }), state.items),
      has: () => state.items
    }[kind];
    const where = new Set(found.concat(already).map(item => item.list));
    const titles = things => things.map(item => item.title);
    return {
      items: ids.length ? change() : state.items, lists: state.lists,
      did: {
        kind, list: order.list || (where.size === 1 ? Array.from(where)[0] : null), born: false, names: titles(found), same: [], left: 0,
        already: titles(already), missing, which, every
      }
    };
  }

  /** Un ordine appena fatto (`did`), o una domanda, per la frase che lo continua (read): { kind, list, at }; null se è di più liste. */
  const lastOf = ({ kind, list }, at) => (list ? { kind, list, at } : null);

  /**
   * Più frasi, una dopo l'altra (quelle della casella di Siri e di Claude): ognuna si legge con quello che hanno fatto quelle
   * prima. `phrases` sono { id, text, at }, con `at` (ms) quando è stata detta; `takes(order)` dice se quell'ordine si può
   * fare. Restituisce { state, done, left }: lo stato dopo tutte; per ogni frase capita e fatta { id, order, did }, con `did`
   * null se è una domanda; per ognuna capita e non fatta { id, order }.
   */
  function follow(phrases, state, { now, shown = null, takes = () => true }) {
    let next = state;
    let last = null;
    const done = [];
    const left = [];
    phrases.forEach(({ id, text, at }) => {
      const { lists, items, tasks } = next;
      const order = read(text, { lists, items, tasks, now: new Date(at), shown, last });
      last = null;
      if (!order) return;
      if (!takes(order)) {
        left.push({ id, order });
        return;
      }
      const result = order.kind === 'ask' ? null : apply(next, order, now);
      if (result) next = { ...next, items: result.items, lists: result.lists };
      last = lastOf(result ? result.did : order, at);
      done.push({ id, order, did: result && result.did });
    });
    return { state: next, done, left };
  }

  /**
   * «Annulla»: lo stato di adesso con le cose, e le liste, com'erano `before` di quegli ordini; `after` è lo stato appena
   * dopo. Una cosa spostata in una lista che non si spunta era diventata un'attività, con lo stesso id: se ne va, e torna lei.
   */
  function takeBack(state, before, after) {
    const things = new Set(before.items.map(item => item.id));
    const were = new Set(before.tasks.map(task => task.id));
    const items = CK.undo(state.items, before.items, after.items);
    const tasks = state.tasks.filter(task => were.has(task.id) || !things.has(task.id));
    const born = after.lists.find(list => !LS.find(before.lists, list.id));
    return { tasks, items, lists: LS.dropUnused(state.lists, born || null, tasks.concat(items)) };
  }

  /* ---------- Le frasi ---------- */

  const NAMED_MAX = { row: 12, notice: 4 }; // nomi letti in una riga della chat, e in un avviso

  /** «Latte, Pane e Uova»; dei nomi in più dice quanti sono: «Latte, Pane e altre 3 cose». */
  function together(all, max) {
    const shown = all.length > max ? all.slice(0, max - 1).concat('altre ' + utils.formatNumber(all.length - max + 1) + ' cose') : all;
    return shown.length < 2 ? shown.join('') : shown.slice(0, -1).join(', ') + ' e ' + shown[shown.length - 1];
  }
  const quoted = name => '«' + name + '»';
  const lower = text => text.charAt(0).toLowerCase() + text.slice(1); // dopo «Da Siri: »

  /** Che cosa ha fatto Aura, con una frase intera e senza il punto: «In «Spesa» ho messo Latte e Pane». '' se niente. */
  function doneText({ kind, list: id, born, names: changed, every }, lists, max = NAMED_MAX.row) {
    if (!changed.length) return '';
    const list = LS.find(lists, id);
    const here = list ? quoted(list.name) : '';
    const what = ' ' + (every && changed.length > NAMED_MAX.notice ? CK.countText(changed.length) : together(changed, max));
    if (kind === 'has') return utils.capitalize((here ? 'in ' + here + ' ' : '') + (changed.length > 1 ? 'ci sono' : 'c\'è') + what + ', da prendere');
    if (kind === 'add') return (born ? 'Ho creato la lista ' + here + ' e ci ho messo' : here ? 'In ' + here + ' ho messo' : 'Ho aggiunto') + what;
    if (kind === 'move') return 'In ' + here + ' ho spostato' + what;
    return (here ? (kind === 'got' ? 'In ' : 'Da ') + here + ' ho ' : 'Ho ') + (kind === 'got' ? 'spuntato' : 'tolto') + what;
  }

  /** Quello che non è cambiato, e perché: «C'era già Uova.», «Non trovo «Sale» in «Spesa».». '' se niente. */
  function restText({ kind, list: id, names: changed, same, left, already, missing, which, usual }, lists, max = NAMED_MAX.row) {
    const list = LS.find(lists, id);
    const none = usual ? US.noneText(list && list.name, usual === 'known') : '';
    if (none && !changed.length && !same.length && !left) return none;
    const here = list && kind !== 'move' ? ' in ' + quoted(list.name) : '';
    const has = kind === 'has' ? ['ha', 'hanno'] : ['aveva', 'avevano'];
    if (![changed, same, already, missing, which].some(found => found.length) && !left) {
      return utils.capitalize((here + ' non c\'è niente da ' + (kind === 'got' ? 'spuntare' : 'togliere') + '.').trim());
    }
    return [
      same.length ? (same.length > 1 ? 'C\'erano già ' : 'C\'era già ') + together(same, max) + (changed.length ? '' : here) : '',
      left ? CK.fullText(left) : '',
      already.length ? together(already, max) + ' ' + has[already.length > 1 ? 1 : 0] + ' già la spunta' : '',
      missing.length ? 'Non trovo ' + together(missing.map(quoted), max) + here : ''
    ].filter(Boolean).map(text => text + '.').concat(none || []).join(' ');
  }

  /** La domanda per un nome che può essere più di una cosa. */
  const whichText = ({ name }) => 'Quale ' + quoted(name) + '?';

  /** Tutto quello che c'è da dire di un ordine, da leggere a voce o da sentire: fatto, non cambiato e da chiedere. */
  function tellText(did, lists, max = NAMED_MAX.row) {
    const done = doneText(did, lists, max);
    return [done && done + '.', restText(did, lists, max)].concat(did.which.map(whichText)).filter(Boolean).join(' ');
  }

  /**
   * L'avviso per le frasi arrivate da Siri o da Claude, anche più di una, dopo «Da Siri: »: «in «Spesa» ho messo Latte, Pane e
   * Uova». Quelle dello stesso tipo sulla stessa lista stanno insieme, e la lista si dice una volta: «… Ho spuntato Caffè».
   */
  function noticeText(all, lists) {
    const groups = [];
    all.forEach(did => {
      const twin = groups.find(({ kind, list }) => kind === did.kind && list === did.list);
      if (!twin) {
        groups.push({ ...did });
        return;
      }
      ['names', 'same', 'already', 'missing'].forEach(key => { twin[key] = Array.from(new Set(twin[key].concat(did[key]))); });
      ['same', 'already'].forEach(key => { twin[key] = twin[key].filter(name => !twin.names.includes(name)); }); // «latte», detto due volte
      twin.which = twin.which.concat(did.which);
      twin.left += did.left;
      twin.usual = twin.usual || did.usual;
    });
    const isSaid = (did, i) => i > 0 && did.kind !== 'move' && groups[i - 1].kind !== 'move' && groups[i - 1].list === did.list;
    return lower(groups.map((did, i) => tellText(isSaid(did, i) ? { ...did, list: null } : did, lists, NAMED_MAX.notice)).join(' ').replace(/\.$/, ''));
  }

  /** La domanda prima di un ordine: «Metto Latte e Pane in «Spesa»?», se Aura non può aggiungere da sola; «Svuoto «Spesa»?». */
  function askText({ kind, list: id, names: found, ids }, lists) {
    const list = LS.find(lists, id);
    if (kind === 'drop') return 'Svuoto ' + quoted(list.name) + '? ' + (ids.length > 1 ? 'Ci sono ' : 'C\'è ') + CK.countText(ids.length) + '.';
    return list ? 'Metto ' + together(found, NAMED_MAX.row) + ' in ' + quoted(list.name) + '?'
      : 'Creo la lista ' + quoted(NEW.name) + ' e ci metto ' + together(found, NAMED_MAX.row) + '?';
  }

  /** La stessa domanda in un avviso, dopo «Da Siri: ». */
  const noticeAskText = (order, lists) => lower(askText(order, lists));

  /** Per la memoria breve dell'assistente, che va al server con la frase dopo: quante cose, e mai i nomi. */
  function recallText({ kind, names: changed }) {
    const count = CK.countText(changed.length);
    if (!changed.length || kind === 'has') return 'Nella lista da spuntare non è cambiato niente.';
    return { add: 'Ho messo ' + count + ' in una lista da spuntare.', got: 'Ho spuntato ' + count + '.', drop: 'Ho tolto ' + count + ' da una lista da spuntare.', move: 'Ho spostato ' + count + ' in un\'altra lista.' }[kind];
  }

  /** La lista di una frase, com'è capita (Aura.phrase.summary): «lista «Spesa»», o «3 cose nella lista «Spesa»: Latte, Pane e Uova». */
  function listText({ title, date, deadline, note }, list) {
    const found = LS.isTick(list) && !date && !deadline && !note ? names(title, list) : [];
    return found.length > 1 ? CK.countText(found.length) + ' nella lista ' + quoted(list.name) + ': ' + together(found, NAMED_MAX.row) : 'lista ' + quoted(list.name);
  }

  /**
   * In fondo a «Nuova attività», con una lista da spuntare scelta e senza un giorno: che cosa diventa il titolo, e se sono più
   * cose i loro nomi. Restituisce { text, names }, con `names` '' se è una sola: con una nota lo resta sempre, perché la nota
   * è di quella, e così `editing` un'attività che c'è già.
   */
  function hintText(title, list, { editing = false, note = false } = {}) {
    const found = editing || note ? [] : names(title, list);
    const here = ' da spuntare di ' + quoted(list.name);
    if (found.length > 1) return { text: 'Senza un giorno diventano ' + CK.countText(found.length) + here + ':', names: together(found, NAMED_MAX.row) };
    return { text: 'Senza un giorno ' + (editing ? 'diventa una cosa' : 'va tra le cose') + here + '.', names: '' };
  }

  /** Come si dicono, per chi ha una lista della spesa o una valigia da spuntare: due frasi, o '' se non ce n'è una. */
  function examplesText(lists) {
    const ticking = lists.filter(LS.isTick);
    if (shoppingOf(ticking) && placeIn('nella spesa', ticking)) return '«latte e pane nella spesa» e «ho preso il latte»';
    return placeIn('nella valigia', ticking) ? '«calzini nella valigia» e «ho messo i calzini»' : '';
  }

  /** Sotto «Le tue liste»: come si dice una lista in una frase, e le cose di una da spuntare. `lists` ne ha almeno una. */
  function listsText(lists) {
    const examples = examplesText(lists);
    return 'In una frase, anche con Siri, basta dire «nella lista ' + lists[0].name + '».' + (examples ? ' Per le cose da spuntare anche ' + examples + '.' : '');
  }

  /** In «Che cosa ci puoi fare» di Siri: come si dicono le cose da spuntare. '' se non c'è una lista che si dica così. */
  function siriText(lists) {
    const examples = examplesText(lists);
    return examples ? examples + '. Entrano, o si spuntano, da sole.' : '';
  }

  Aura.spoken = { names, explicit, read, needsYes, isAdding, apply, lastOf, follow, takeBack, doneText, restText, whichText, tellText, noticeText, askText, noticeAskText, recallText, listText, hintText, listsText, siriText };
})(window.Aura = window.Aura || {});
