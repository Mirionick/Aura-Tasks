/*
 * Test dei reparti della spesa (P-016, passo 16.2; specifica in docs/reparti.md): js/aisles.js (in quale reparto sta una cosa,
 * dal suo nome, e l'ordine in cui si vedono) e quello che cambia in js/checklist.js, js/lists.js, js/search.js, js/send.js,
 * js/assistant.js, js/storage.js e js/sync.js: il reparto scelto a mano, e il ricordo di una cosa tolta.
 * "Adesso" è fisso: giovedì 17/12/2026 alle 9:40 (ora locale).
 */
(function () {
  'use strict';

  const { test, assert, assertEqual } = window.AuraTest;
  const { aisles: AI, checklist: CK, lists: LS, storage, sync: S, search: SR, send: SD, assistant: AS } = window.Aura;

  const NOW = new Date(2026, 11, 17, 9, 40).getTime();
  const DAY = 24 * 60 * 60 * 1000;

  const SPESA = { id: 'spesa', name: 'Spesa', color: 'green', createdAt: NOW - DAY, tick: true };
  const CASA = { id: 'casa', name: 'Casa', color: 'orange', createdAt: NOW - DAY + 1 };

  const item = (id, title, extra) => ({ id, list: 'spesa', title, got: null, createdAt: NOW - DAY, ...extra });
  const state = (items, { tasks = [], lists = [SPESA, CASA] } = {}) => ({ ...storage.emptyState(), lists, tasks, items });
  const titles = list => list.map(entry => entry.title);
  const addTo = (items, text, now = NOW) => CK.add(state(items), 'spesa', CK.split(text), now);
  const open = items => titles(AI.inOrder(SPESA, CK.ofList(items, 'spesa').open));

  /* ---------- Le parole ---------- */

  // Cose come le scrive chi fa la spesa, e il reparto dove le cercherebbe: scritte prima dell'elenco di js/aisles.js
  const EXPECTED = {
    produce: `
      mele; 1 kg di mele; Mele golden; pere; banane; 6 banane; arance da spremuta; limoni; 2 limoni bio; kiwi; uva; fragole;
      ciliegie; pesche; pesche noci; albicocche; prugne; melone; anguria; cocomero; ananas; mango; avocado; frutti di bosco;
      mirtilli; lamponi; castagne; noci; mandorle; frutta secca; datteri; insalata; insalata in busta; lattuga; rucola;
      radicchio; spinaci; bietole; cavolfiore; cavolo nero; verza; broccoli; carote; sedano; finocchi; patate; 2 kg patate;
      patate dolci; zucca; zucchine; melanzane; peperoni; pomodori; pomodorini; cetrioli; cipolle; cipolla rossa di Tropea;
      scalogno; aglio; porri; asparagi; carciofi; fagiolini; funghi; funghi champignon; zenzero; basilico; prezzemolo;
      rosmarino; frutta; verdura; verdure per il minestrone; cime di rapa; soncino; finocchio; mandarini; clementine; cachi;
      melograno; pompelmo; fave; piselli freschi; menta; salvia`,
    bakery: `
      pane; pane integrale; pane in cassetta; pancarrè; pan bauletto; panini; panini per hamburger; baguette; focaccia; piadine;
      grissini; crackers; cracker integrali; taralli; pangrattato; pane grattugiato; gallette di riso; gallette di mais;
      crostini; tramezzini; friselle`,
    meat: `
      pollo; petto di pollo; cosce di pollo; tacchino; fettine di vitello; macinato; carne macinata; 500 g di carne trita;
      hamburger; bistecche; salsiccia; salsicce; costine; arrosto; polpette; cotolette; spiedini; coniglio; agnello; fegato;
      pesce; salmone; salmone affumicato; orata; 2 orate; branzino; merluzzo; filetti di merluzzo; gamberi; gamberetti; cozze;
      vongole; calamari; polpo; seppie; tonno fresco; alici fresche; pesce spada; insalata di mare; lonza di maiale; scaloppine;
      ossobuco; carne; surimi`,
    deli: `
      prosciutto; prosciutto cotto; prosciutto crudo; 1 etto di prosciutto; salame; mortadella; bresaola; speck; pancetta a
      cubetti; guanciale; affettati; wurstel; würstel; mozzarella; 2 mozzarelle; mozzarella di bufala; parmigiano; grana; grana
      grattugiato; pecorino; ricotta; gorgonzola; stracchino; philadelphia; mascarpone; scamorza; provola; feta; burrata;
      formaggio; formaggio spalmabile; sottilette; formaggini; fiocchi di latte; asiago; fontina; brie; salumi; emmental;
      robiola`,
    dairy: `
      latte; 2 litri di latte; latte intero; latte senza lattosio; latte di soia; latte di mandorla; latte d'avena; latte di
      riso; yogurt; yogurt greco; yogurt alla fragola; uova; 6 uova; uova bio; burro; panna; panna da cucina; besciamella;
      kefir; margarina; pasta fresca; tortellini; ravioli; gnocchi; pasta sfoglia; pasta frolla; pasta brisè; tofu; hummus;
      budino; lievito di birra; actimel; skyr`,
    pantry: `
      pasta; 3 pacchi di pasta; spaghetti; penne; penne rigate; fusilli; riso; riso basmati; riso per risotti; farro; cous cous;
      couscous; quinoa; farina; farina 00; farina di mais; polenta; passata; passata di pomodoro; pelati; pomodori pelati; polpa
      di pomodoro; concentrato di pomodoro; sugo; pesto; olio; olio d'oliva; olio extravergine; olio di semi; aceto; aceto di
      mele; aceto balsamico; sale; sale grosso; sale fino; zucchero; zucchero di canna; zucchero a velo; pepe; spezie; curry;
      curcuma; origano; cannella; noce moscata; dado; dado vegetale; brodo; brodo di pollo; tonno; tonno in scatola; scatolette
      di tonno; acciughe; olive; olive verdi; capperi; sottaceti; carciofini sott'olio; funghi secchi; maionese; ketchup;
      senape; salsa di soia; fagioli; ceci; ceci in scatola; lenticchie; legumi; mais; patatine; popcorn; pop corn; lievito per
      dolci; lievito; bicarbonato; semi di chia; pesche sciroppate; carne in scatola; dolcificante; ragù; zuppa; lasagne;
      noodles`,
    sweets: `
      biscotti; biscotti al cioccolato; fette biscottate; cereali; corn flakes; muesli; marmellata; marmellata di albicocche;
      miele; nutella; crema di nocciole; burro di arachidi; cioccolato; cioccolata fondente; cioccolatini; caramelle; gomme da
      masticare; caffè; caffe; capsule caffè; cialde caffè; caffè d'orzo; tè; tè verde; the; tisana; camomilla; cacao;
      merendine; brioche; cornetti; plumcake; torta; torta di mele; crostata; panettone; pandoro; colomba; uovo di Pasqua;
      wafer; fiocchi d'avena; barrette; crostatine; lingue di gatto`,
    drinks: `
      acqua; acqua naturale; acqua frizzante; 2 casse d'acqua; vino; vino rosso; vino bianco per cucinare; birra; birre;
      prosecco; spumante; coca cola; Coca-Cola zero; cocacola; aranciata; succo; succo di mela; succo d'arancia; succhi di
      frutta; tè freddo; estathe; acqua tonica; gin; aperol; chinotto; sprite; fanta; limoncello; amaro; bibite; energy drink;
      gatorade`,
    frozen: `
      gelato; gelati; ghiaccioli; piselli surgelati; spinaci surgelati; surgelati; bastoncini di pesce; sofficini; pizza; pizza
      surgelata; pizze surgelate; minestrone; minestrone surgelato; patatine fritte; ghiaccio; crocchette di patate; 4 salti in
      padella; verdure surgelate; gamberi surgelati; pasta sfoglia surgelata`,
    home: `
      carta igienica; carta casa; scottex; carta da forno; carta forno; rotoli carta; fazzoletti; tovaglioli; tovaglioli di
      carta; detersivo; detersivo piatti; detersivo per i piatti; detersivo lavatrice; detersivo per lavastoviglie; pastiglie
      lavastoviglie; sale per lavastoviglie; brillantante; ammorbidente; candeggina; sgrassatore; anticalcare; spugne;
      spugnette; panni; guanti; sacchetti spazzatura; sacchi della spazzatura; sacchetti dell'umido; sacchetti gelo; sacchetti
      per il freezer; pellicola; pellicola trasparente; alluminio; carta stagnola; pile; pile stilo; lampadine; piatti di
      plastica; bicchieri di carta; stuzzicadenti; candele; accendino; insetticida; scopa; mocio; sapone per i piatti; swiffer;
      acqua distillata; deodorante per ambienti; tovaglia di carta; mollette; acqua demineralizzata; zampironi; alcool; vetril`,
    care: `
      shampoo; balsamo; bagnoschiuma; docciaschiuma; sapone; sapone mani; sapone liquido; saponetta; dentifricio; spazzolino;
      spazzolini; collutorio; filo interdentale; deodorante; assorbenti; salvaslip; rasoi; lamette; schiuma da barba; dopobarba;
      cotton fioc; cotone; dischetti struccanti; struccante; crema viso; crema mani; crema solare; crema; latte detergente;
      acqua micellare; cerotti; disinfettante; acqua ossigenata; tachipirina; aspirina; vitamine; integratori; garze;
      burrocacao; salviettine umidificate; detergente intimo; amuchina; profumo; mascherine; lacca; gel per capelli; tinta
      capelli; preservativi; smalto; termometro; fermenti lattici`,
    baby: `
      pannolini; pannolini taglia 4; omogeneizzati; omogeneizzati alla frutta; latte in polvere; latte artificiale; biberon;
      ciuccio; pappa; crema per il pannolino; pasta fissan; biscotti plasmon`,
    pets: `
      crocchette; crocchette cane; crocchette per il gatto; cibo per cani; cibo gatti; croccantini; lettiera; lettiera gatto;
      sabbia per il gatto; umido per il gatto; scatolette gatto; snack per il cane; mangime; antipulci; cibo per pesci`,
    other: `
      regalo per Marta; giornale; fiori; ricarica telefono; ritirare il pacco; chiavi; cosa; xyz; 2 kg; libro; quaderno;
      francobolli`
  };

  test('reparti: le cose della spesa stanno dove le si cerca', () => {
    const wrong = [];
    Object.keys(EXPECTED).forEach(key => EXPECTED[key].split(';').map(name => name.trim()).forEach(name => {
      const found = AI.guess(name);
      if (found !== key) wrong.push(name + ': ' + found + ' invece di ' + key);
    }));
    assertEqual(wrong, []);
    assertEqual(Object.keys(EXPECTED).sort(), AI.AISLES.map(aisle => aisle.key).sort(), 'ce n\'è per ogni reparto');
  });

  test('reparti: ogni voce dell\'elenco sta in un reparto solo, ed è il suo', () => {
    const seen = new Map();
    const wrong = [];
    Object.keys(AI.WORDS).forEach(key => {
      assert(AI.isKnown(key), key);
      AI.WORDS[key].split(',').map(entry => entry.replace(/\s+/g, ' ').trim()).forEach(entry => {
        const name = CK.keyOf(entry);
        if (!entry || seen.has(name)) wrong.push(entry + ': vuota, o anche in ' + seen.get(name));
        else if (AI.guess(entry) !== key) wrong.push(entry + ': sta in ' + key + ', ma esce ' + AI.guess(entry));
        seen.set(name, key);
      });
    });
    assertEqual(wrong, []);
    assert(seen.size > 1000, 'voci: ' + seen.size);
  });

  test('reparti: vince la voce con più parole, e tra quelle uguali la prima', () => {
    const says = {
      'succo di mela': 'drinks', 'torta di mele': 'sweets', 'pane per hamburger': 'bakery', 'pasta di mandorle': 'sweets', 'latte di mandorla': 'dairy',
      'olio per capelli': 'care', 'olio d\'oliva': 'pantry', 'sale per lavastoviglie': 'home', 'carta da forno': 'home', 'uova di Pasqua': 'sweets',
      'tonno fresco': 'meat', 'tonno': 'pantry', 'pasta fresca': 'dairy', 'pasta': 'pantry'
    };
    assertEqual(Object.keys(says).map(name => [name, AI.guess(name)]), Object.keys(says).map(name => [name, says[name]]));
  });

  test('reparti: maiuscole, accenti, articoli e quantità non contano', () => {
    ['mele', 'Mele', 'MELE', 'le mele', '2 kg di mele', 'Mele golden', 'mele, 1 kg', 'mele x3', '6 mele', 'qualche mela'].forEach(name => assertEqual(AI.guess(name), 'produce', name));
    ['caffè', 'caffe', 'CAFFÈ', 'caffe\u0300', 'due pacchi di caffè'].forEach(name => assertEqual(AI.guess(name), 'sweets', name));
  });

  test('reparti: certe parole contano solo da sole, altre decidono sempre', () => {
    assertEqual(['crema mani', 'crema di nocciole', 'sacchetti', 'sacchetti di patatine'].map(AI.guess), ['care', 'sweets', 'home', 'pantry']);
    assertEqual(['filetti di merluzzo', 'filetti di merluzzo surgelati', 'piselli', 'piselli in scatola', 'funghi', 'funghi sott\'olio', 'pollo', 'pollo per il gatto'].map(AI.guess),
      ['meat', 'frozen', 'produce', 'pantry', 'produce', 'pantry', 'meat', 'pets']);
  });

  test('reparti: basta che una parola cominci come una dell\'elenco, se è lunga', () => {
    assertEqual(['biscottini', 'pomodoroni', 'formaggetta', 'detersivone'].map(AI.guess), ['sweets', 'produce', 'deli', 'home']);
    assertEqual(['pesca', 'pesce', 'pesci'].map(AI.guess), ['produce', 'meat', 'other'], 'le parole corte vogliono la parola intera');
  });

  test('reparti: quello che non si conosce sta in «Altro»', () => {
    ['Regalo per Luca', 'biglietto', 'xyz', '🎁', '', '3'].forEach(name => assertEqual(AI.guess(name), 'other', name));
    assertEqual([AI.nameOf('other'), AI.nameOf('mai-visto'), AI.nameOf('produce')], ['Altro', 'Altro', 'Frutta e verdura']);
  });

  /* ---------- L'ordine ---------- */

  test('reparti: le cose si vedono divise, nell\'ordine in cui si gira', () => {
    const { items } = addTo([], 'detersivo, latte, mele, regalo, uova, insalata');
    const list = CK.ofList(items, 'spesa').open;
    assertEqual(AI.group(list).map(({ key, name, items: things }) => [key, name, titles(things)]), [
      ['produce', 'Frutta e verdura', ['Mele', 'Insalata']], ['dairy', 'Latte, uova e frigo', ['Latte', 'Uova']], ['home', 'Casa e pulizie', ['Detersivo']], ['other', 'Altro', ['Regalo']]
    ]);
    assertEqual(titles(AI.inOrder(SPESA, list)), ['Mele', 'Insalata', 'Latte', 'Uova', 'Detersivo', 'Regalo']);
    const plain = { ...SPESA, aisles: false };
    assert(AI.inOrder(plain, list) === list, 'in una lista senza reparti resta l\'ordine di sempre');
    assertEqual(AI.group([]), []);
  });

  test('reparti: vale quello scelto a mano; uno di una versione più nuova non si perde, e intanto vale quello di Aura', () => {
    assertEqual([AI.of(item('a', 'Latte')), AI.of(item('b', 'Latte', { aisle: 'drinks' })), AI.of(item('c', 'Latte', { aisle: 'enoteca' }))], ['dairy', 'drinks', 'dairy']);
    assertEqual([AI.chosen('Latte', 'drinks'), AI.chosen('Latte', 'dairy'), AI.chosen('Regalo', 'other')], ['drinks', null, null], 'uguale a quello di Aura: niente da salvare');
    assertEqual([AI.isKnown('drinks'), AI.isKnown('enoteca'), AI.isKnown(undefined)], [true, false, false]);
  });

  test('reparti: in quali liste, dal nome o come si è scelto', () => {
    const list = (name, extra) => ({ id: 'x', name, color: 'green', createdAt: 1, tick: true, ...extra });
    assertEqual(['Spesa', 'La spesa', 'Lista della spesa', 'Supermercato', 'Spesa di Natale'].map(name => CK.byAisle(list(name))), [true, true, true, true, true]);
    assertEqual(['Valigia', 'Da comprare', 'Casa', 'Spese', 'Sospesa'].map(name => CK.byAisle(list(name))), [false, false, false, false, false]);
    assertEqual([CK.byAisle(list('Spesa', { aisles: false })), CK.byAisle(list('Valigia', { aisles: true })), CK.byAisle(list('Spesa', { tick: false })), CK.byAisle(list('Spesa', { tick: undefined, aisles: true })), CK.byAisle(null)],
      [false, true, false, false, false], 'e solo se è da spuntare');
  });

  test('reparti: il campo della lista, e «Annulla»', () => {
    const on = LS.updateList([SPESA], 'spesa', { name: 'Spesa', color: 'green', aisles: false });
    assertEqual([on.changed, on.lists[0].aisles, on.lists[0].tick], [true, false, true]);
    assert(!LS.updateList(on.lists, 'spesa', { name: 'Spesa', color: 'green' }).changed, 'chi non lo dice non lo cambia');
    const { name, color, tick, aisles } = on.previous;
    assertEqual(LS.updateList(on.lists, 'spesa', { name, color, tick, aisles }).lists, [SPESA], '«Annulla» di una lista che non l\'aveva');
    assertEqual([LS.sanitizeList({ ...SPESA, aisles: 'sì' }), LS.sanitizeList({ ...SPESA, aisles: false }).aisles], [SPESA, false]);
    assertEqual(LS.validateInput({ name: 'Valigia', color: 'blue', tick: true, aisles: true }, []).value, { name: 'Valigia', color: 'blue', tick: true, aisles: true });
    assertEqual(LS.addList([], { name: 'Valigia', color: 'blue', tick: true, aisles: true }, NOW).list.aisles, true);
  });

  /* ---------- Il reparto scelto a mano ---------- */

  test('reparti: cambiare reparto, e tornare a quello di Aura', () => {
    const items = [item('a', 'Colla'), item('b', 'Pane')];
    const moved = CK.update(items, 'a', { title: 'Colla', aisle: 'other' });
    assertEqual([moved[0].aisle, AI.of(moved[0]), moved[1] === items[1]], ['other', 'other', true]);
    assert(CK.update(moved, 'a', { title: 'Colla', aisle: 'other' }) === moved, 'uguale: lo stesso elenco');
    assertEqual(CK.update(moved, 'a', { title: 'Colla a caldo' })[0].aisle, 'other', 'cambiando solo il nome resta quello scelto');
    const back = CK.update(moved, 'a', { title: 'Colla', aisle: null });
    assertEqual([back, AI.of(back[0])], [items, 'home']);
  });

  test('reparti: una cosa tolta si dimentica, il reparto scelto no: riscritta ci torna da sola', () => {
    const items = [item('a', 'Colla a caldo', { aisle: 'other', note: 'stick piccoli' }), item('b', 'Pane'), item('c', 'Sale', { got: NOW - 5, aisle: 'home' })];
    const left = CK.remove(items, ['a', 'b', 'c']);
    assertEqual(left, [
      { id: 'a', list: 'spesa', title: 'Colla a caldo', got: NOW - DAY, createdAt: NOW - DAY, aisle: 'other', away: true },
      { id: 'c', list: 'spesa', title: 'Sale', got: NOW - 5, createdAt: NOW - DAY, aisle: 'home', past: [NOW - 5], away: true }
    ], 'restano il nome, il reparto e quando era stata spuntata, senza la nota; del pane niente');
    const again = addTo(left, 'sale, 2 colle a caldo, colla a caldo');
    assertEqual([again.back, again.added.length], [['c', 'a'], 1], '«colle» è un\'altra parola');
    const back = CK.find(again.items, 'a');
    assertEqual([back.title, back.got, back.aisle, 'away' in back, 'note' in back], ['Colla a caldo', null, 'other', false, false]);
    const sorted = list => list.slice().sort((a, b) => (a.id < b.id ? -1 : 1));
    assertEqual(sorted(CK.undo(left, items, left)), items, '«Annulla» rimette tutto com\'era');
    assertEqual(sorted(CK.undo(again.items, left, again.items)), left, 'anche quello di un\'aggiunta: torna solo il ricordo');
    assertEqual(CK.drop(items, ['a', 'b']), [items[2]], 'e chi toglie del tutto non lascia niente');
  });

  test('reparti: una cosa tolta non si vede e non si conta da nessuna parte', () => {
    const items = CK.remove([item('a', 'Colla', { aisle: 'other' }), item('b', 'Pane'), item('c', 'Sale', { got: NOW })], ['a']);
    assertEqual(titles(CK.visible(items)), ['Pane', 'Sale']);
    const { open: left, got } = CK.ofList(items, 'spesa');
    assertEqual([titles(left), titles(got), CK.openCount(items, 'spesa')], [['Pane'], ['Sale'], 1]);
    assertEqual(Array.from(LS.openCounts([SPESA], [], items)), [['spesa', 1]]);
    assertEqual(titles(SR.find([], 'colla', [SPESA], items).things), []);
    const sent = SD.ofList(SPESA, [], '2026-12-17', { items, done: true, notes: true });
    assertEqual([sent.text, sent.open, sent.done], ['Spesa:\n- Pane\n\nGià spuntate:\n- Sale', 1, 1]);
    assert(CK.reset(items, 'spesa').some(entry => entry.away), '«Rimettile tutte» non la rimette');
    assertEqual(titles(CK.ofList(CK.reset(items, 'spesa'), 'spesa').open).sort(), ['Pane', 'Sale']);
    assertEqual(CK.switchEffect(state(items), 'spesa', false), { move: 1, lose: 1 });
    assertEqual(CK.keptText(state(items), SPESA), 'Se la elimini, se ne vanno anche le sue 2 cose.');
    const gone = CK.settle(state(items, { lists: [{ ...SPESA, tick: false }] }));
    assertEqual([titles(gone.tasks), gone.items], [['Pane'], []], 'spento l\'interruttore, se ne va anche il ricordo');
  });

  test('reparti: in una lista piena il ricordo lascia il posto per primo', () => {
    const full = Array.from({ length: CK.LIMITS.perList }, (_, i) => item('i' + i, 'Cosa ' + i + ' z', i === 7 ? { got: NOW - 1, aisle: 'home', away: true } : i === 3 ? { got: NOW - DAY } : {}));
    const one = addTo(full, 'latte');
    assertEqual([one.added.length, one.left, CK.find(one.items, 'i7'), CK.find(one.items, 'i3') !== null], [1, 0, null, true]);
    const two = addTo(one.items, 'pane');
    assertEqual([two.added.length, CK.find(two.items, 'i3')], [1, null], 'poi la spuntata');
  });

  test('reparti: da cosa ad attività, e ritorno, il reparto resta', () => {
    const items = [item('a', 'Colla', { aisle: 'other' })];
    const asTask = CK.settle(state(items, { lists: [{ ...SPESA, tick: false }] }));
    assertEqual([asTask.items, asTask.tasks[0].aisle], [[], 'other']);
    const back = CK.settle({ ...asTask, lists: [SPESA] });
    assertEqual([back.tasks, back.items], [[], items]);
    const added = CK.addTasks(state([]), [{ ...asTask.tasks[0], id: 't' }], NOW);
    assertEqual(added.items[0].aisle, 'other');
  });

  /* ---------- I dati letti e la sincronizzazione ---------- */

  test('reparti: i dati letti, ripuliti, e il backup', () => {
    const items = [item('a', 'Latte', { aisle: 'drinks' }), item('b', 'Colla', { aisle: 'other', got: NOW, away: true })];
    const raw = [
      ...items, item('c', 'Pane', { aisle: 7 }), item('d', 'Vino', { aisle: 'x'.repeat(21) }), item('e', 'Uova', { aisle: 'enoteca' }), item('f', 'Sale', { away: true }), item('g', 'Pepe', { got: NOW, away: 'sì' })
    ];
    assertEqual(storage.fromData({ version: 9, tasks: [], lists: [SPESA], items: raw }).items, [
      ...items, item('c', 'Pane'), item('d', 'Vino'), item('e', 'Uova', { aisle: 'enoteca' }), item('f', 'Sale'), item('g', 'Pepe', { got: NOW })
    ], 'una da prendere non è tolta');
    const { state: back, error } = storage.readBackup(storage.backupFile(state(items), NOW).text);
    assertEqual([error, back.items], [null, items]);
  });

  test('reparti: su due dispositivi il reparto si unisce al resto, e tolta vale come tolta', () => {
    const base = item('a', 'Colla');
    const moved = { ...base, aisle: 'other' };
    const got = { ...base, got: NOW };
    const merge = (from, local, remote) => S.canonical(S.merge('item', 'a', from, local, remote));
    assertEqual(merge(base, moved, got), S.canonical({ ...base, got: NOW, aisle: 'other' }), 'spostata qui, spuntata là');
    const [away] = CK.remove([moved], ['a']);
    const noted = { ...moved, note: 'stick' };
    assertEqual(merge(moved, away, noted), S.canonical(noted), 'tolta qui e cambiata là: è da prendere, resta');
    assertEqual(merge(moved, noted, away), S.canonical(noted));
    assertEqual(merge(moved, away, { ...moved, got: NOW }), S.canonical(away), 'spuntata là: resta tolta, con il ricordo');
    assertEqual(merge(moved, { ...moved, got: NOW }, away), S.canonical(away));
    assertEqual([S.merge('item', 'a', away, { ...away, aisle: 'home' }, null), S.merge('item', 'a', moved, away, null)], [null, null], 'tolta del tutto da una parte: niente ricordo');
    const back = { ...moved, createdAt: NOW };
    assertEqual(merge(away, back, { ...away, aisle: 'home' }), S.canonical(back), 'rimessa qui');
  });

  test('reparti: scritta qui e altrove senza saperlo: vale l\'account, ma niente si perde', () => {
    const adopt = (local, remote) => S.canonical(S.adopt('item', 'a', local, remote));
    const mine = item('a', 'Colla', { note: 'stick', aisle: 'other', createdAt: NOW });
    const theirs = item('a', 'colla', { got: NOW - 5 });
    assertEqual(adopt(mine, theirs), S.canonical({ ...theirs, note: 'stick', aisle: 'other' }), 'la nota e il reparto di qui, se là non ci sono');
    assertEqual(adopt(mine, { ...theirs, note: 'liquida', aisle: 'home' }), S.canonical({ ...theirs, note: 'liquida', aisle: 'home' }));
    const [away] = CK.remove([{ ...theirs, aisle: 'home' }], ['a']);
    assertEqual(adopt(item('a', 'Colla'), away), S.canonical(item('a', 'Colla', { aisle: 'home', past: away.past })), 'là era stata tolta, qui serve: resta, nel suo reparto');
    assertEqual(adopt(item('a', 'Colla', { got: NOW }), away), S.canonical(away), 'spuntata anche qui: tolta');
    assertEqual(adopt(away, theirs), S.canonical({ ...theirs, aisle: 'home', past: away.past }));
  });

  /* ---------- Dove si leggono ---------- */

  test('reparti: «Invia» e Aura le dicono nell\'ordine in cui si vedono', () => {
    const { items } = addTo([], 'detersivo, latte, mele');
    assertEqual(SD.ofList(SPESA, [], '2026-12-17', { items }).text, 'Spesa:\n- Mele\n- Latte\n- Detersivo');
    assertEqual(SD.ofList({ ...SPESA, aisles: false }, [], '2026-12-17', { items }).text, 'Spesa:\n- Detersivo\n- Latte\n- Mele');
    assertEqual(open(items), ['Mele', 'Latte', 'Detersivo']);
  });

  test('reparti: le frasi', () => {
    const { items } = addTo([], 'focaccia');
    assertEqual([AI.placedText(items), AI.placedText([])], ['In «Pane»: Focaccia.', '']);
    assertEqual(AI.placedText(addTo([], 'mele, shampoo, pere').items), 'In «Frutta e verdura»: Mele, Pere. In «Igiene e salute»: Shampoo.');
    assertEqual(AI.placedText(addTo([], 'mele, pere, banane, kiwi').items), 'In «Frutta e verdura»: 4 cose.');
    assertEqual(AI.placedText(addTo([], 'mele, pane, latte').items), '3 cose aggiunte, ognuna nel suo reparto.');
    assertEqual([AI.movedText('care'), AI.movedText('other')], ['Adesso è in «Igiene e salute»', 'Adesso è in «Altro»']);
    assert(AI.otherHint(items).startsWith('Con i tre puntini'));
    assertEqual([AI.otherHint([item('a', 'Colla', { aisle: 'other', got: 1, away: true })]), AI.otherHint([item('a', 'Colla', { aisle: 'enoteca' })]) !== ''], ['', true], 'fatto una volta, non serve più');
    assert(CK.offerText('Spesa', { move: 0, lose: 0 }).text.endsWith('Aura li mette in ordine di reparto.'));
    assert(!CK.offerText('Valigia', { move: 0, lose: 0 }).text.includes('reparto'));
  });

  test('reparti: la voce più lunga che comincia da una parola, per dividere una frase (Aura.spoken)', () => {
    const at = (text, from = 0, near = false) => AI.entryAt(AI.wordsOf(text), from, () => near);
    assertEqual([at('pane integrale'), at('latte'), at('frutti di bosco'), at('quaderno'), at('latte', 1)], [1, 1, 2, 0, 0]);
    assertEqual([at('burro arachidi', 0, true), at('burro di arachidi')], [1, 2], 'senza la «di», in un elenco sono due cose');
    assertEqual(at('spray multiuso', 0, true), 2, 'questa si dice proprio così');
    assertEqual([AI.isWeak('sacchetti'), AI.isWeak('latte')], [true, false]);
    // «Biscottini» comincia come «biscotti»; «conservazione» non è una conserva
    assertEqual(['biscottini', 'conservazione', 'cornflakes', 'bagnodoccia'].map(AI.guess), ['sweets', 'other', 'sweets', 'care']);
    assertEqual(AI.guess('latte a lunga conservazione'), 'dairy');
  });
})();
