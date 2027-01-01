/*
 * Aura Tasks — i reparti della spesa (P-016, passo 16.2; specifica in docs/reparti.md): in quale reparto del supermercato sta
 * una cosa, dal suo nome. Lo dice l'elenco di parole qui sotto, dentro l'app: niente internet e niente intelligenza
 * artificiale. Quello che non c'è sta in «Altro». Chi usa la lista può spostare una cosa in un altro reparto: vale quello
 * scelto (il campo `aisle` della cosa), e la volta dopo ci torna da sola.
 * Solo funzioni pure: niente DOM, niente localStorage. Le righe divise per reparto le disegna js/ui-checklist.js.
 */
(function (Aura) {
  'use strict';

  const { checklist: CK } = Aura;

  /** I reparti, nell'ordine in cui di solito si gira; `key` è quella salvata nei dati. L'ultimo è per quello che non si sa. */
  const AISLES = [
    { key: 'produce', name: 'Frutta e verdura' },
    { key: 'bakery', name: 'Pane' },
    { key: 'meat', name: 'Carne e pesce' },
    { key: 'deli', name: 'Salumi e formaggi' },
    { key: 'dairy', name: 'Latte, uova e frigo' },
    { key: 'pantry', name: 'Dispensa' },
    { key: 'sweets', name: 'Colazione e dolci' },
    { key: 'drinks', name: 'Bevande' },
    { key: 'frozen', name: 'Surgelati' },
    { key: 'home', name: 'Casa e pulizie' },
    { key: 'care', name: 'Igiene e salute' },
    { key: 'baby', name: 'Bambini' },
    { key: 'pets', name: 'Animali' },
    { key: 'other', name: 'Altro' }
  ];
  const OTHER = 'other';

  /* ---------- Le parole ---------- */

  /**
   * Per ogni reparto le parole che lo dicono, da sole («mele») o insieme («carta da forno»), al singolare e al plurale quando
   * servono tutti e due. In un nome vince la voce con più parole, e tra quelle uguali la prima: «succo di mela» è una bevanda.
   * Maiuscole, accenti, «di», «da», «per» e gli articoli non contano.
   */
  const WORDS = {
    produce: `
      frutta, verdura, verdure, ortaggi, macedonia, mela, mele, pera, pere, banana, banane, arancia, arance, mandarino, mandarini,
      clementina, clementine, mandarancio, mandaranci, limone, limoni, lime, pompelmo, pompelmi, cedro, bergamotto, kiwi, uva,
      uvetta, fragola, fragole, ciliegia, ciliegie, amarene, pesca, pesche, pescanoce, nettarina, nettarine, albicocca, albicocche,
      prugna, prugne, susina, susine, fico, fichi, melone, meloni, anguria, angurie, cocomero, cocomeri, cachi, caco, kaki,
      melograno, melograni, melagrana, ananas, mango, papaya, avocado, cocco, lampone, lamponi, mirtillo, mirtilli, more, ribes,
      frutti di bosco, nespole, dattero, datteri, castagna, castagne, marroni, noce, noci, nocciola, nocciole, mandorla, mandorle,
      pistacchio, pistacchi, anacardi, arachidi, pinoli, frutta secca, prugne secche, fichi secchi, insalata, insalate, lattuga,
      iceberg, rucola, rughetta, radicchio, valeriana, songino, soncino, misticanza, scarola, indivia, cicoria, catalogna,
      puntarelle, spinaci, spinacini, bietola, bietole, erbette, coste, cavolo, cavoli, cavolfiore, cavolfiori, verza, broccolo,
      broccoli, broccoletti, friarielli, cavoletti, cime di rapa, rapa, rape, ravanelli, rapanelli, carota, carote, sedano,
      finocchio, finocchi, patata, patate, zucca, zucche, zucchina, zucchine, zucchino, zucchini, fiori di zucca, melanzana,
      melanzane, peperone, peperoni, friggitelli, pomodoro, pomodori, pomodorino, pomodorini, ciliegini, datterini, cetriolo,
      cetrioli, cipolla, cipolle, cipollotto, cipollotti, scalogno, scalogni, porro, porri, aglio, asparago, asparagi, carciofo,
      carciofi, fagiolino, fagiolini, taccole, pisello, piselli, fava, fave, fungo, funghi, champignon, porcini, tartufo,
      barbabietola, barbabietole, pannocchia, pannocchie, topinambur, cardi, germogli, zenzero, basilico, prezzemolo, rosmarino,
      salvia, menta, timo, maggiorana, aneto, erba cipollina, erbe aromatiche, aromi, odori, soffritto, bieta, biete, erbe`,
    bakery: `
      pane, panino, panini, pancarrè, pan carrè, pan bauletto, pagnotta, filone, filoncino, baguette, ciabatta, ciabatte, rosetta,
      rosette, michette, sfilatino, tramezzini, focaccia, focacce, focaccine, schiacciata, schiacciatine, pizzette, piadina,
      piadine, grissino, grissini, cracker, crackers, crostino, crostini, tarallo, taralli, friselle, bruschette, gallette,
      pangrattato, pan grattato, pita, toast, tigelle, crescentine, pizza bianca, panificio, panetteria`,
    meat: `
      carne, pollo, petto, petti, coscia, cosce, sovracosce, fuselli, alette, tacchino, manzo, vitello, vitellone, maiale, suino,
      agnello, abbacchio, coniglio, cavallo, anatra, faraona, bistecca, bistecche, fiorentina, tagliata, fettina, fettine,
      scaloppine, hamburger, svizzere, macinato, macinata, trita, tritata, salsiccia, salsicce, salamella, salamelle, luganega,
      arrosto, roast beef, roastbeef, brasato, spezzatino, ossobuco, ossibuchi, costina, costine, costolette, costata, puntine,
      braciola, braciole, lonza, arista, polpetta, polpette, polpettone, spiedini, involtini, cotoletta, cotolette, cordon bleu,
      nuggets, fegato, trippa, carpaccio, tartare, spinacine, macelleria, polpa di manzo, polpa di vitello, polpa di maiale,
      polpa di granchio, uova di lompo, uova di pesce, pesce, salmone, orata, orate, branzino, branzini, spigola, spigole, sogliola,
      sogliole, platessa, trota, trote, nasello, merluzzo, baccalà, stoccafisso, pesce spada, tonno fresco, trancio di tonno,
      tranci di tonno, filetto di tonno, filetti di tonno, gambero, gamberi, gamberetti, gamberoni, scampi, mazzancolle, calamaro,
      calamari, totani, seppia, seppie, polpo, polipo, moscardini, cozze, vongole, alici, sarde, cernia, rombo, granchio, aragosta,
      astice, ostriche, capesante, telline, frutti di mare, insalata di mare, surimi, sushi, caviale, bottarga, pescheria`,
    deli: `
      salumi, salume, affettato, affettati, prosciutto, prosciutti, cotto, crudo, salame, salami, salamino, mortadella, bresaola,
      speck, pancetta, guanciale, coppa, capocollo, culatello, porchetta, nduja, wurstel, wustel, hot dog, cotechino, zampone,
      lardo, finocchiona, soppressata, formaggio, formaggi, latticini, mozzarella, mozzarelle, mozzarelline, bocconcini, burrata,
      burrate, stracciatella, ricotta, parmigiano, reggiano, grana, padano, pecorino, gorgonzola, zola, stracchino, crescenza,
      certosa, philadelphia, robiola, mascarpone, scamorza, provola, provolone, caciocavallo, caciotta, fontina, asiago, emmental,
      emmenthal, edamer, gouda, cheddar, taleggio, brie, camembert, feta, halloumi, primo sale, caprino, caprini, tomino, tomini,
      toma, montasio, squacquerone, fiocchi di latte, formaggino, formaggini, sottiletta, sottilette, galbanino, grattugiato, bacon,
      galbani`,
    dairy: `
      latte, yogurt, yoghurt, iogurt, uovo, uova, albume, burro, panna, besciamella, kefir, skyr, margarina, budino, budini,
      panna cotta, creme caramel, fruttolo, actimel, yakult, danacol, activia, bevanda di soia, bevanda di avena,
      bevanda di mandorla, bevanda di riso, bevanda vegetale, pasta fresca, pasta ripiena, tortellini, tortelloni, ravioli,
      agnolotti, cappelletti, gnocchi, pasta sfoglia, sfoglia, pasta frolla, frolla, pasta brisè, brisè, brisée, pasta fillo,
      pasta per la pizza, impasto per la pizza, base pizza, basi pizza, lievito di birra, lievito fresco, tofu, seitan, tempeh,
      hummus, guacamole, tzatziki, insalata russa, torta salata, torte salate, danone, muller, parmalat, granarolo`,
    pantry: `
      dispensa, pasta, pastina, spaghetti, spaghettini, penne, pennette, fusilli, rigatoni, farfalle, linguine, bucatini,
      orecchiette, trofie, paccheri, maccheroni, mezze maniche, tagliatelle, tagliolini, fettuccine, pappardelle, vermicelli,
      conchiglie, tortiglioni, ditalini, lasagna, lasagne, cannelloni, noodles, ramen, riso, risotto, risotti, basmati,
      insalata di riso, condiriso, farro, orzo, bulgur, couscous, cous cous, quinoa, miglio, grano saraceno, polenta, semola,
      semolino, farina, farine, manitoba, lievito, bicarbonato, amido, maizena, fecola, zucchero, dolcificante, stevia, sale, pepe,
      spezie, curcuma, paprika, paprica, cannella, curry, zafferano, sesamo, aroma, essenza, estratto, origano, alloro,
      chiodi di garofano, cumino, noce moscata, peperoncino, vaniglia, vanillina, dado, dadi, brodo, olio, aceto, glassa,
      crema di aceto, crema di balsamico, maionese, ketchup, senape, salsa, salse, barbecue, tabasco, wasabi, pesto, sugo, sughi,
      ragù, passata, polpa, pelati, pomodori pelati, pomodori secchi, concentrato, conserva, tonno, sgombro, sardine, acciuga,
      acciughe, pasta di acciughe, simmenthal, oliva, olive, cappero, capperi, cetriolini, carciofini, giardiniera, sottaceti,
      sottoli, crauti, funghi secchi, porcini secchi, fagiolo, fagioli, borlotti, cannellini, ceci, lenticchie, legumi, lupini,
      soia, mais, zuppa, zuppe, minestra, vellutata, passato di verdure, purè, fiocchi di patate, patatine, chips, pringles,
      popcorn, pop corn, salatini, stuzzichini, noccioline, tacos, tortilla, tortillas, nachos, semi, tahina, alga, alghe, gelatina,
      colla di pesce, cuscus, erbe di provenza, barilla, de cecco, rio mare, knorr, mutti, cirio, heinz, calvé, fonzies, cipster,
      doritos`,
    sweets: `
      colazione, merenda, biscotto, biscotti, frollini, canestrelli, amaretti, cantucci, savoiardi, pavesini, wafer, merendina,
      merendine, brioche, brioches, cornetto, cornetti, croissant, plumcake, muffin, pancake, ciambella, ciambelle, bomboloni,
      krapfen, crostata, crostatina, crostatine, torta, torte, pasticcini, dolce, dolci, dolcetti, panettone, panettoni, pandoro,
      pandori, colomba, torrone, torroni, uovo di Pasqua, uova di Pasqua, ovetti, pan di spagna, tiramisù, cioccolato, cioccolata,
      cioccolatino, cioccolatini, caramella, caramelle, liquirizia, gomme, gomme da masticare, chewing gum, cicche, mentine,
      lecca lecca, marshmallow, nutella, crema di nocciola, crema di nocciole, crema di pistacchio, crema spalmabile,
      crema pasticcera, burro di arachidi, marmellata, marmellate, confettura, confetture, miele, sciroppo d'acero,
      latte condensato, pasta di zucchero, pasta di mandorle, marzapane, zuccherini, confetti, cereali, muesli, granola,
      corn flakes, cornflakes, avena, fiocchi di avena, fette biscottate, barretta, barrette, caffè, cialda, cialde, capsule, cacao, tè, the,
      tisana, tisane, camomilla, infuso, infusi, ginseng, orzo solubile, nesquik, kinder, oreo, pan di stelle, gocciole, ringo,
      loacker, buondì, mulino bianco, baci perugina, ferrero, rocher, lindt, milka, haribo, chupa chups, tic tac, vigorsol,
      vivident, kit kat, lavazza, illy, twinings`,
    drinks: `
      bevanda, bevande, bibita, bibite, acqua, vino, vini, birra, birre, peroni, moretti, ichnusa, heineken, ceres, nastro azzurro,
      prosecco, spumante, champagne, lambrusco, coca cola, cocacola, coca, cola, pepsi, fanta, sprite, schweppes, aranciata,
      chinotto, gassosa, gazzosa, cedrata, limonata, orzata, succo, succhi, spremuta, frullato, frullati, smoothie, tè freddo,
      the freddo, tè alla pesca, the alla pesca, tè al limone, the al limone, estathe, tonica, ginger beer, crodino, sanbitter,
      bitter, aperol, campari, spritz, vermouth, martini, gin, vodka, rum, whisky, limoncello, amaro, grappa, liquore, liquori,
      sangria, sidro, kombucha, energy drink, red bull, gatorade, powerade, sciroppo di menta, levissima, ferrarelle,
      san pellegrino, san benedetto, sant'anna, uliveto, rocchetta`,
    frozen: `
      gelato, gelati, ghiacciolo, ghiaccioli, sorbetto, coni gelato, coppa gelato, coppe gelato, cornetto algida, torta gelato,
      biscotto gelato, ghiaccio, sofficini, bastoncini, minestrone, pizza, pizze, patatine fritte, patate fritte,
      patatine da friggere, crocchette di patate, crocchette di pollo, crocchette di pesce, supplì, arancini, arancino,
      olive ascolane, edamame, salti in padella, findus`,
    home: `
      carta, scottex, rotoloni, rotolone, fazzoletto, fazzoletti, kleenex, tovagliolo, tovaglioli, tovaglietta, tovagliette,
      tovaglia, piatti, bicchiere, bicchieri, posate, forchette, coltelli, cucchiai, cucchiaini, cannucce, stuzzicadenti, detersivo,
      detersivi, detergente piatti, detergente pavimenti, detergente vetri, sapone per i piatti, sapone per i panni, lavapiatti,
      lavastoviglie, sale per lavastoviglie, capsule lavastoviglie, lavatrice, capsule lavatrice, bucato, sapone bucato, appretto,
      brillantante, ammorbidente, candeggina, varechina, smacchiatore, sgrassatore, sgrassante, anticalcare, disincrostante,
      lavapavimenti, lavavetri, igienizzante bucato, disinfettante bucato, disinfettante pavimenti, disgorgante, idraulico liquido,
      wc, spray multiuso, spugna, spugne, spugnetta, spugnette, paglietta, pagliette, panno, panni, strofinaccio, strofinacci, straccio, stracci,
      pezzuole, scopa, scope, scopino, mocio, paletta, secchio, spazzolone, guanti, sacchi, spazzatura, immondizia, pattumiera,
      pellicola, alluminio, stagnola, domopak, cuki, pirofila, teglia, teglie, padella, pentola, contenitori, tagliere, grattugia,
      moka, caffettiera, mollette, appendini, grucce, pila, pile, batteria, batterie, lampadina, lampadine, candela, candele,
      candeline, accendino, accendini, accendigas, fiammiferi, accendifuoco, carbonella, insetticida, zampirone, zampironi,
      antizanzare, zanzare, naftalina, deodorante per ambienti, deodorante ambiente, profumo per ambienti, profumo per la casa,
      profumatore, acqua distillata, acqua demineralizzata, acqua per il ferro da stiro, alcol, alcool, ammoniaca, colla, scotch,
      nastro, nastro adesivo, vetril, viakal, cif, svelto, dash, dixan, lenor, coccolino, vanish, napisan, lysoform, chanteclair,
      mastro lindo, swiffer, vileda, fairy, finish, pril, nelsen, perlana, emulsio, smac, glade, air wick, chante clair,
      omino bianco`,
    care: `
      shampoo, shampo, sciampo, balsamo, bagnoschiuma, bagno schiuma, bagnodoccia, docciaschiuma, doccia schiuma, doccia, sapone, saponi,
      saponetta, saponette, detergente, struccante, struccanti, latte detergente, latte corpo, latte solare, acqua micellare,
      tonico viso, dischetti, cotone, cotton fioc, cottonfioc, bastoncini cotonati, dentifricio, dentifrici, pasta del capitano,
      spazzolino, spazzolini, testine, collutorio, filo interdentale, scovolini, deodorante, deodoranti, assorbente, assorbenti,
      salvaslip, proteggislip, tamponi, tampax, rasoio, rasoi, lamette, lametta, schiuma da barba, gel da barba, dopobarba, barba,
      ceretta, lacca, gel, capelli, unghie, smalto, acetone, trucco, trucchi, mascara, rossetto, fondotinta, burrocacao,
      burro cacao, labello, profumo, solare, doposole, abbronzante, olio solare, olio corpo, olio per capelli, protezione solare,
      salvietta, salviette, salviettine, cerotto, cerotti, garza, garze, benda, bende, disinfettante, igienizzante, amuchina,
      acqua ossigenata, acqua di rose, termometro, mascherina, mascherine, farmacia, farmaci, medicina, medicine, medicinali,
      pomata, ovatta, fisiologica, aerosol, spray nasale, tachipirina, aspirina, moment, oki, brufen, ibuprofene, paracetamolo,
      antidolorifico, sciroppo per la tosse, collirio, fermenti lattici, vitamina, vitamine, integratore, integratori, magnesio,
      potassio, melatonina, preservativi, profilattici, pannoloni, repellente, autan, lenti a contatto, liquido per lenti,
      pastiglie per la gola, pasticche per la gola, caramelle per la gola, colgate, mentadent, oral b, gillette, pantene, garnier,
      nivea, borotalco, infasil, neutro roberts, voltaren, buscofen, enterogermina, tena`,
    baby: `
      pannolino, pannolini, pampers, huggies, omogeneizzato, omogeneizzati, latte in polvere, latte artificiale, latte di crescita,
      latte di proseguimento, pappa, pappe, biberon, ciuccio, ciucci, tettarella, tettarelle, bavaglino, bavaglini, fissan,
      pasta fissan, mellin, plasmon, biscotti plasmon, latte mellin, primi mesi, biscotti primi mesi, crema primi mesi`,
    pets: `
      animali, croccantini, lettiera, sabbietta, sabbia, mangime, becchime, fieno, antipulci, cibo per pesci, cibo per tartarughe,
      cibo per uccellini, canarini, canarino, criceto, pappagallo, whiskas, friskies, felix, purina, sheba, monge, royal canin`
  };

  // Queste contano solo se nel nome non c'è altro: «crema mani» è igiene, «crema di riso» no; «sacchetti di patatine» sono patatine
  const WEAK = {
    care: 'crema, creme, viso, mani, corpo, sciroppo',
    home: 'sacchetto, sacchetti, busta, buste, rotolo, rotoli, casa, cucina, forno, freezer, pavimenti, vetri',
    meat: 'filetto, filetti, trancio, tranci',
    pantry: 'snack, aperitivo',
    pets: 'crocchette'
  };

  // E queste decidono sempre, ovunque stiano: «filetti surgelati», «umido per il gatto», «funghi sott'olio»
  const ALWAYS = [
    ['sweets', /(^| )lingue di gatto( |$)/],
    ['pets', /(^| )(can[ei]|cagnolin[oi]|gatt[aeio](?! di patat)|gattin[aeio]|micio|cuccioli?)( |$)/],
    ['baby', /(^| )neonat[oi]( |$)/],
    ['frozen', /(^| )(surgelat|congelat)[aeio]( |$)/],
    ['pantry', /(^| )(in scatola|sott'? ?(olio|aceto)|sciroppat[aeio])( |$)/]
  ];

  const SMALL = new Set(('a ad ai al alla alle allo all con d da dal dalla dei del della delle dello dell degli di e ed gli i il in l la le lo ' +
    'nel nella per senza su un una uno').split(' '));
  const STEM_MIN = 5; // lettere: «biscottini» comincia come «biscotti», ma «pesce» e «pesca» restano due parole
  const ENDING_MAX = 5; // e quante possono seguire: «conservazione» non è una conserva

  /** Le parole di un nome che contano, senza maiuscole, accenti, quantità e parole piccole: «2 kg di Mele golden» → mele, golden. */
  const wordsOf = text => text.split(/[^\p{L}\p{N}]+/u).filter(word => word && !SMALL.has(word));

  /** Un elenco di parole diventa una tabella: voce (le sue parole, unite da uno spazio) → reparto. */
  function table(lists) {
    const map = new Map();
    Object.keys(lists).forEach(aisle => lists[aisle].split(',').forEach(entry => {
      map.set(wordsOf(CK.keyOf(entry)).join(' '), aisle);
    }));
    return map;
  }

  /** Gli elenchi come servono per cercarci. */
  function prepare() {
    const strong = table(WORDS);
    // Le voci dette con una parola piccola in mezzo: «frutti di bosco», «sapone per i piatti»
    const linked = new Set([].concat(...Object.values(WORDS).map(text => text.split(',')))
      .filter(entry => /\S\s+(?:d[aei]l?|al(?:la)?|per|in|a)\s|\sd'/.test(entry)).map(entry => wordsOf(CK.keyOf(entry)).join(' ')));
    // Le voci di una parola lunga, senza l'ultima lettera: riconoscono «biscottini», «pomodoroni», «formaggetta»
    const stems = new Map();
    strong.forEach((aisle, entry) => {
      if (!entry.includes(' ') && entry.length > STEM_MIN && !stems.has(entry.slice(0, -1))) stems.set(entry.slice(0, -1), aisle);
    });
    return { strong, weak: table(WEAK), linked, stems, longest: Math.max(...Array.from(strong.keys(), entry => entry.split(' ').length)) };
  }

  let prepared = null;
  /** Si preparano la prima volta che servono, e non aprendo Aura: sono più di mille voci (P-021, passo 21.3). */
  const book = () => prepared || (prepared = prepare());

  /** La voce con più parole tra quelle del nome, e tra quelle uguali la prima; undefined se non ce n'è. */
  function match(map, words) {
    const { longest } = book();
    for (let size = Math.min(longest, words.length); size > 0; size--) {
      for (let from = 0; from + size <= words.length; from++) {
        const aisle = map.get(words.slice(from, from + size).join(' '));
        if (aisle) return aisle;
      }
    }
    return undefined;
  }

  /** Una parola che comincia come una dell'elenco: vince l'inizio più lungo. */
  function byStem(word) {
    const { stems } = book();
    for (let end = word.length; end >= Math.max(STEM_MIN, word.length - ENDING_MAX); end--) {
      const aisle = stems.get(word.slice(0, end));
      if (aisle) return aisle;
    }
    return undefined;
  }

  /**
   * Quante di `words` (wordsOf) prende la voce più lunga dell'elenco che comincia da `from`; 0 se non ce n'è. `near(i)` è vero
   * se tra la parola `i` e quella dopo non ce n'è una piccola: «latte riso» sono due cose, «latte di riso» una.
   */
  function entryAt(words, from, near = () => false) {
    const { strong, linked, longest } = book();
    for (let size = Math.min(longest, words.length - from); size > 0; size--) {
      const entry = words.slice(from, from + size).join(' ');
      if (strong.has(entry) && !(size > 1 && linked.has(entry) && near(from))) return size;
    }
    return from < words.length && byStem(words[from]) ? 1 : 0;
  }

  /** Il reparto di un nome, secondo Aura: «other» se non c'è nessuna parola che conosce. */
  function guess(title) {
    const text = CK.keyOf(title);
    const always = ALWAYS.find(([, pattern]) => pattern.test(text));
    if (always) return always[0];
    const words = wordsOf(text);
    const { strong, weak } = book();
    return match(strong, words) || match(weak, words) || words.map(byStem).find(Boolean) || OTHER;
  }

  /* ---------- Le cose di una lista ---------- */

  const byKey = new Map(AISLES.map(aisle => [aisle.key, aisle]));
  const isKnown = key => byKey.has(key);
  const nameOf = key => byKey.get(isKnown(key) ? key : OTHER).name;

  // Il reparto di ogni cosa si calcola una volta: a ogni modifica la cosa è un oggetto nuovo
  const found = new WeakMap();

  /** Il reparto di una cosa: quello scelto a mano, se questa versione lo conosce, o quello di Aura. */
  function of(item) {
    if (!found.has(item)) found.set(item, isKnown(item.aisle) ? item.aisle : guess(item.title));
    return found.get(item);
  }

  /** Quello da salvare in una cosa quando si sceglie un reparto: null se è lo stesso che direbbe Aura. */
  const chosen = (title, key) => (guess(title) === key ? null : key);

  /** Le cose divise per reparto, nell'ordine in cui si gira: [{ key, name, items }]. In ognuno restano nell'ordine che avevano. */
  function group(items) {
    return AISLES.map(({ key, name }) => ({ key, name, items: items.filter(item => of(item) === key) })).filter(aisle => aisle.items.length);
  }

  /** Le cose da prendere di una lista, nell'ordine in cui si vedono: per reparto, se la lista è così. */
  const inOrder = (list, open) => (CK.byAisle(list) ? [].concat(...group(open).map(aisle => aisle.items)) : open);

  /* ---------- Le frasi ---------- */

  /**
   * Sotto il campo, dove sono finite le cose appena scritte, che possono essere più in basso: «In «Pane»: Focaccia.». Con più
   * di due reparti basta quante sono. '' se non ce ne sono.
   */
  function placedText(items) {
    const groups = group(items);
    if (groups.length > 2) return items.length + ' cose aggiunte, ognuna nel suo reparto.';
    return groups.map(({ name, items: things }) => 'In «' + name + '»: ' +
      (things.length > 3 ? things.length + ' cose' : things.map(item => item.title).join(', ')) + '.').join(' ');
  }

  /**
   * Sotto «Altro»: come si sposta una cosa nel suo reparto. Solo finché non lo si è fatto una volta; `items` sono le cose di
   * tutte le liste, anche quelle tolte.
   */
  const otherHint = items => (items.some(item => isKnown(item.aisle)) ? '' : 'Con i tre puntini scegli il reparto: la prossima volta ci va da sola.');

  /** L'avviso dopo che una cosa ha cambiato reparto, che può non vedersi più. */
  const movedText = key => 'Adesso è in «' + nameOf(key) + '»';

  Aura.aisles = { AISLES, OTHER, WORDS, SMALL, wordsOf, entryAt, isWeak: word => book().weak.has(word), guess, isKnown, nameOf, of, chosen, group, inOrder, placedText, otherHint, movedText };
})(window.Aura = window.Aura || {});
