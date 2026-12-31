/*
 * Test delle cose da spuntare dette a parole (js/spoken.js, P-016 passo 16.3; specifica in docs/a-parole.md): come una frase
 * si divide in cose, quando parla di una lista da spuntare e quando no, che cosa chiede, come si fa e come si dice. Le frasi
 * sono scritte com'è facile dirle, anche dettate, senza virgole. "Adesso" è fisso: giovedì 17/12/2026 alle 9:40 (ora locale).
 */
(function () {
  'use strict';

  const { test, assert, assertEqual } = window.AuraTest;
  const { spoken: SP, checklist: CK, lists: LS, storage } = window.Aura;

  const NOW = new Date(2026, 11, 17, 9, 40);
  const MIN = 60 * 1000;

  const list = (id, name, tick) => ({ id, name, color: 'blue', createdAt: 1, ...(tick ? { tick } : {}) });
  const SPESA = list('spesa', 'Spesa', true);
  const VALIGIA = list('valigia', 'Valigia', true);
  const LIBRI = list('libri', 'Libri', true);
  const CASA = list('casa', 'Casa');
  const LISTS = [SPESA, VALIGIA, CASA, list('lavoro', 'Lavoro'), LIBRI];

  const item = (id, title, where, got = null) => ({ id, list: where, title, got, createdAt: 1 });
  const ITEMS = [item('latte', 'Latte', 'spesa'), item('pane', 'Pane integrale', 'spesa'), item('uova', 'Uova', 'spesa'),
    item('bianco', 'Yogurt bianco', 'spesa'), item('fragola', 'Yogurt alla fragola', 'spesa'), item('zucchero', 'Zucchero', 'spesa', 5),
    item('calzini', 'Calzini', 'valigia'), item('caricatore', 'Caricatore', 'valigia'), item('uomo', 'Se questo è un uomo', 'libri')];
  const task = (id, title, where) => ({
    id, title, duration: 30, energy: 'medium', date: null, time: null, done: false, createdAt: 1, completedAt: null, pointsAwarded: null, repeat: null, seriesId: null,
    ...(where ? { list: where } : {})
  });
  const TASKS = [task('marta', 'Portare il pane a Marta', 'casa'), task('dentista', 'Dentista')];
  const state = change => ({ ...storage.emptyState(), lists: LISTS, items: ITEMS, tasks: TASKS, ...change });

  const read = (text, change = {}, { shown = null, last = null, now = NOW } = {}) => SP.read(text, { ...state(change), now, shown, last });
  const names = ids => ids.map(id => CK.find(ITEMS, id).title).join(' | ');

  /** Un ordine in una riga: «spunta Spesa: Latte già Zucchero non trova Sale», «aggiunge a Spesa: Latte»; «–» se la frase dice altro. */
  function say(order, lists = LISTS) {
    if (!order) return '–';
    const where = order.list ? LS.find(lists, order.list).name : '';
    if (order.kind === 'ask') return 'chiede ' + where;
    if (order.kind === 'add') return 'aggiunge a ' + (where || 'una lista nuova') + ': ' + order.names.join(' | ');
    const does = { got: 'spunta', drop: 'toglie', move: 'sposta', has: 'cerca' }[order.kind];
    return [does + (order.every ? ' tutto' : '') + (where ? ' ' + where : '') + ':', order.every ? order.ids.length : names(order.ids),
      order.already.length ? 'già ' + names(order.already) : '', order.missing.length ? 'non trova ' + order.missing.join(' | ') : '',
      ...order.which.map(({ name, ids }) => 'quale ' + name + ' (' + names(ids).replace(/ \| /g, ', ') + ')')].filter(Boolean).join(' ');
  }

  /** Guarda ogni riga «frase => esito» di una tabella; alla fine dice tutte quelle sbagliate. */
  function check(table, answer) {
    const rows = table.trim().split('\n').map(line => line.split('=>').map(part => part.trim()));
    assert(rows.length > 1 && rows.every(row => row.length === 2 && row[1]), 'una riga della tabella non ha il suo esito');
    assertEqual(rows.map(([text, want]) => [text, answer(text), want]).filter(([, got, want]) => got !== want), []);
  }

  /** Le frasi di un elenco, divise da «|». */
  const rows = text => text.split('|').map(one => one.trim());

  /** I nomi delle cose che una frase mette nella «Spesa»: «Latte | Pane»; altrimenti che altro chiede. */
  function bought(text) {
    const order = read(text);
    return order && order.kind === 'add' && order.list === 'spesa' ? order.names.join(' | ') : say(order);
  }

  /* ---------- I nomi ---------- */

  const namesIn = where => text => SP.names(text, where).join(' | ');

  test('A parole: una frase si divide in cose, anche dettata senza virgole', () => {
    check(`
      latte, pane, uova => Latte | Pane | Uova
      latte, pane e uova => Latte | Pane | Uova
      Latte, pane e uova. => Latte | Pane | Uova
      latte e pane, uova e burro => Latte | Pane | Uova | Burro
      mele, 1 kg, pere => Mele, 1 kg | Pere
      1,5 l di latte, pane => 1,5 l di latte | Pane
      latte pane e uova => Latte | Pane | Uova
      latte pane uova => Latte | Pane | Uova
      latte pane uova burro zucchero e farina => Latte | Pane | Uova | Burro | Zucchero | Farina
      latte e pane => Latte | Pane
      il latte e il pane => Latte | Pane
      il latte le uova e il pane => Latte | Uova | Pane
      il latte le uova il pane => Latte | Uova | Pane
      del latte delle uova e del pane => Latte | Uova | Pane
      due litri di latte sei uova => Due litri di latte | Sei uova
      due litri di latte sei uova e un chilo di pane => Due litri di latte | Sei uova | Un chilo di pane
      un litro di latte e mezzo chilo di pane => Un litro di latte | Mezzo chilo di pane
      un chilo e mezzo di pane => Un chilo e mezzo di pane
      un chilo e mezzo di pane e due mele => Un chilo e mezzo di pane | Due mele
      latte 2 litri pane e uova => Latte 2 litri | Pane | Uova
      6 uova 2 litri di latte 1 kg di farina => 6 uova | 2 litri di latte | 1 kg di farina
      pane integrale latte parzialmente scremato e mele golden => Pane integrale | Latte parzialmente scremato | Mele golden
      latte senza lattosio pane uova => Latte senza lattosio | Pane | Uova
      carta igienica scottex e detersivo per i piatti => Carta igienica scottex | Detersivo per i piatti
      carta da forno pellicola e alluminio => Carta da forno | Pellicola | Alluminio
      olio d'oliva sale zucchero => Olio d'oliva | Sale | Zucchero
      olio di semi e aceto => Olio di semi | Aceto
      latte riso e pane => Latte | Riso | Pane
      latte di riso e pane => Latte di riso | Pane
      insalata pomodori mozzarella e basilico => Insalata | Pomodori | Mozzarella | Basilico
      pasta passata di pomodoro tonno e capperi => Pasta | Passata di pomodoro | Tonno | Capperi
      pasta sfoglia ricotta e spinaci => Pasta sfoglia | Ricotta | Spinaci
      crocchette per il gatto latte e pane => Crocchette per il gatto | Latte | Pane
      cibo per il gatto e lettiera => Cibo per il gatto | Lettiera
      birra vino rosso e patatine => Birra | Vino rosso | Patatine
      pannolini salviette e omogeneizzati => Pannolini | Salviette | Omogeneizzati
      latte o yogurt e pane => Latte o yogurt | Pane
      yogurt fragola => Yogurt fragola
      yogurt alla fragola => Yogurt alla fragola
      yogurt alla fragola e alla pesca => Yogurt alla fragola e alla pesca
      yogurt fragola e banana => Yogurt fragola e banana
      yogurt fragola e pane => Yogurt fragola | Pane
      latte yogurt fragola e pane => Latte | Yogurt fragola | Pane
      tè limone latte e biscotti => Tè limone | Latte | Biscotti
      gelato pistacchio latte e pane => Gelato pistacchio | Latte | Pane
      ravioli ricotta e spinaci => Ravioli ricotta e spinaci
      ravioli di ricotta e spinaci e parmigiano => Ravioli di ricotta e spinaci | Parmigiano
      pizza prosciutto e funghi => Pizza prosciutto e funghi
      tisana zenzero e limone => Tisana zenzero e limone
      succo di pera e mela => Succo di pera e mela
      succo di pera e mele => Succo di pera | Mele
      ravioli e spinaci => Ravioli | Spinaci
      yogurt e fragole => Yogurt | Fragole
      mele rosse e verdi => Mele rosse e verdi
      acqua naturale e frizzante => Acqua naturale e frizzante
      olive verdi e nere e capperi => Olive verdi e nere | Capperi
      carta igienica e da cucina => Carta igienica e da cucina
      latte => Latte
      pasta pomodoro => Pasta | Pomodoro
      riso pollo => Riso | Pollo
      gallette riso => Gallette riso
      burro arachidi => Burro arachidi
      torta di mele => Torta di mele
      un melone => Melone
      un litro di latte => Un litro di latte
      una bottiglia d'olio => Una bottiglia d'olio
      un po' di prezzemolo => Un po' di prezzemolo
      dell'insalata => Insalata
      l'olio => Olio
      le uova => Uova
      regalo per Anna => Regalo per Anna
      pile AAA => Pile AAA
      acqua 6 bottiglie => Acqua 6 bottiglie
      uova x12 => Uova x12
      comprare il latte => Latte
      comprare latte pane e uova => Latte | Pane | Uova
      devo comprare il pane => Pane
      ricordami di comprare le uova e il burro => Uova | Burro
      prendere il latte => Latte
      compra anche il pane => Pane
      bisogna comprare la farina => Farina
      comprare => Comprare
      latte e quaderni => Latte | Quaderni
      scotch e colla a caldo => Scotch | Colla a caldo
      sale e pepe => Sale | Pepe
      pane e burro => Pane | Burro`, namesIn(SPESA));
  });

  test('A parole: una cosa di più parole resta intera, anche in mezzo alle altre', () => {
    const things = `
      prosciutto cotto; riso basmati; sacchi della spazzatura; aceto balsamico; carne macinata; crema per le mani; fagioli borlotti; cibo del gatto; pesche noci;
      detersivo dei piatti; formaggio grattugiato; pannolini taglia 4; tonno sott'olio; patate dolci; ceci secchi; capsule del caffè; farina 00; crocchette di patate;
      crema solare 50; filetti di merluzzo; pastiglie della lavastoviglie; latte a lunga conservazione; petto di pollo; olio di semi di girasole; carta assorbente;
      insalata iceberg; pomodori datterini; sacchetti per il freezer; umido per il gatto; ammorbidente concentrato; caffè macinato; gocce di cioccolato; pane grattugiato;
      parmigiano reggiano; crackers non salati; salviette struccanti; filtri del caffè; grana padano; rasoi usa e getta; spugne per i piatti; sale grosso; bicchieri di carta`
      .split(';').map(text => text.trim());
    const wrong = things.map((thing, n) => [thing, things[(n + 1) % things.length], things[(n + 2) % things.length]])
      .map(three => [three.map(window.Aura.utils.capitalize).join(' | '), SP.names(three.join(' '), SPESA).join(' | ')]).filter(([want, got]) => want !== got);
    assertEqual(wrong, []);
    check(`
      bicchieri piatti e tovaglioli => Bicchieri | Piatti | Tovaglioli
      latte macinato e pane => Latte | Macinato | Pane
      pane crudo e mozzarella => Pane | Crudo | Mozzarella`, namesIn(SPESA));
  });

  test('A parole: in valigia si riconoscono anche i vestiti e gli oggetti; nelle altre liste dividono solo le virgole', () => {
    check(`
      calzini mutande e caricatore => Calzini | Mutande | Caricatore
      spazzolino dentifricio e due magliette => Spazzolino | Dentifricio | Due magliette
      il costume l'asciugamano la crema solare => Costume | Asciugamano | Crema solare
      portare il libro e le cuffie => Libro | Cuffie
      mettere il passaporto => Passaporto
      maglia di lana e sciarpa => Maglia di lana | Sciarpa`, namesIn(VALIGIA));
    check(`
      Guerra e pace => Guerra e pace
      Se questo è un uomo, Il nome della rosa => Se questo è un uomo | Il nome della rosa
      latte pane e uova => Latte pane e uova`, namesIn(LIBRI));
  });

  test('A parole: quello che non è un nome non diventa una cosa', () => {
    ['', '   ', '...', 'e', 'per favore', 'il', 'tutto', 'comprare qualcosa'].forEach(text => assertEqual(SP.names(text, SPESA), [], text));
    assertEqual(SP.names('latte e', SPESA), ['Latte'], 'mentre si scrive');
    assertEqual(SP.names('latte, vitamina e', SPESA), ['Latte', 'Vitamina e']);
  });

  /* ---------- Che cosa si chiede ---------- */

  test('A parole: quello che finisce nella spesa, con la lista detta o no', () => {
    check(`
      aggiungi latte, pane e uova alla lista della spesa => Latte | Pane | Uova
      aggiungi latte pane e uova alla spesa => Latte | Pane | Uova
      latte pane e uova nella spesa => Latte | Pane | Uova
      latte nella spesa => Latte
      metti il latte nella spesa per favore => Latte
      ok aura, aggiungi il burro alla spesa, grazie => Burro
      puoi aggiungere il burro alla spesa? => Burro
      nella spesa latte e pane => Latte | Pane
      comprare il latte => Latte
      devo comprare il burro e la farina => Burro | Farina
      ricordami di comprare le uova => Uova
      compra anche il pane => Pane
      prendere il latte => Latte
      prendere il latte al supermercato => Latte
      mi serve il latte => Latte
      servono le uova e la farina => Uova | Farina
      manca il sale => Sale
      è finito il caffè => Caffè
      abbiamo finito il latte e il pane => Latte | Pane
      non c'è più zucchero => Zucchero
      il latte è finito => Latte
      siamo senza pane => Pane
      aggiungi il latte alla lista => Latte
      metti in lista il latte e le uova => Latte | Uova
      aggiungi alla lista latte e pane => Latte | Pane
      latte => Latte
      aggiungi il latte => Latte
      aggiungi latte e uova => Latte | Uova
      aggiungimi anche il burro => Burro
      segna il detersivo => Detersivo
      ricordami il latte => Latte
      ricordami le uova e il pane => Uova | Pane
      latte, pane e uova => Latte | Pane | Uova
      latte pane uova => Latte | Pane | Uova
      pane integrale e latte intero => Pane integrale | Latte intero
      uova => Uova
      carta igienica => Carta igienica
      detersivo per i piatti => Detersivo per i piatti
      due litri di latte => Due litri di latte
      e anche le uova => Uova
      anche il burro => Burro
      shampoo e balsamo => Shampoo | Balsamo
      prendere lo shampoo => Shampoo
      da comprare: latte e pane => Latte | Pane
      da comprare latte e pane => Latte | Pane
      spesa: latte, pane e uova => Latte | Pane | Uova
      spesa latte pane e uova => Latte | Pane | Uova
      fare la spesa: latte e pane => Latte | Pane
      devo fare la spesa latte e pane => Latte | Pane
      lista spesa latte e pane => Latte | Pane
      comprare le vitamine => Vitamine
      andare a prendere il pane => Pane
      passare a prendere il latte => Latte
      prendere le uova da Marta => Uova da Marta
      e anche il pane => Pane
      e il burro => Burro
      aggiungi anche lo spazzolino => Spazzolino
      metti anche le uova => Uova
      rimetti il latte nella spesa => Latte
      rimetti il latte => Latte
      ho finito il latte => Latte
      sta finendo la carta igienica => Carta igienica
      ci serve il pane => Pane
      mi mancano le uova => Uova
      non ho più caffè => Caffè
      non c'è più il sale => Sale
      ricordati il pane => Pane
      ricordami di prendere il pane => Pane
      ricordami che è finito il latte => Latte
      abbiamo bisogno di latte => Latte
      ho bisogno di uova => Uova
      mi servirebbe del sale => Sale
      bisogna comprare il detersivo => Detersivo
      serve anche il burro => Burro
      manca solo il pane => Pane
      due latte => Due latte
      altre due uova => Due uova
      un altro latte => Latte
      latte pane e uova per la spesa => Latte | Pane | Uova
      per la spesa latte e pane => Latte | Pane
      in lista latte => Latte
      in lista della spesa metti il latte => Latte
      nella lista metti il latte => Latte
      aggiungi alla spesa: 2 birre, patatine => 2 birre | Patatine
      scrivi latte => Latte
      segna latte => Latte
      annota che manca il latte => Latte
      dì che manca il latte => Latte
      al supermercato devo prendere il latte => Latte
      al supermercato latte e pane => Latte | Pane
      quando vado al supermercato prendere il latte => Latte
      devo andare al supermercato a comprare il latte => Latte
      passare al supermercato per il latte => Latte`, bought);
  });

  test('A parole: una cosa della spesa si riconosce anche con le parole che dicono com\'è', () => {
    check(`
      birre nella spesa => Birre
      birra artigianale => Birra artigianale
      crema solare nella spesa => Crema solare
      aggiungi la crema solare => Crema solare
      acqua micellare e olive nere => Acqua micellare | Olive nere
      sale fino e sale grosso => Sale fino | Sale grosso
      mandorle, mandarini e pancarrè nella spesa => Mandorle | Mandarini | Pancarrè
      comprare filetti di merluzzo => Filetti di merluzzo
      yogurt da bere => Yogurt da bere
      tonno sott'olio => Tonno sott'olio
      caffè in grani => Caffè in grani
      acqua frizzante => Acqua frizzante
      una cassa d'acqua => Una cassa d'acqua
      pancetta a cubetti => Pancetta a cubetti
      ghiaccio in cubetti => Ghiaccio in cubetti
      pane in cassetta => Pane in cassetta
      detersivo per la lana => Detersivo per la lana
      gomme da masticare => Gomme da masticare
      crocchette per il gatto => Crocchette per il gatto
      crema per la notte => Crema per la notte
      crema dopo sole => Crema dopo sole
      salmone sotto vuoto => Salmone sotto vuoto
      latte 🥛 => Latte 🥛
      comprare la lettiera => Lettiera
      è finita la pappa => Pappa
      comprare pellicola 30 m => Pellicola 30 m
      riso 10 minuti nella spesa => Riso 10 minuti`, bought);
  });

  test('A parole: e quello che comincia come la spesa ma è altro resta un\'attività', () => {
    const others = `
      crocchette al gatto | aggiungi pappa al cane | dare il latte al gattino | pizza con gli amici | birra con Luca | caffè da Marta | caffè Marta | tè in ufficio |
      pasta per 4 | pane a cena | pollo in forno | salmone in padella | sapone in bagno | latte in frigo | mele da raccogliere | zucchero nel caffè |
      sale sulla neve | pane sotto il letto | vino dopo cena | carta d'identità | serve la carta di credito | carta geografica | pesca al lago | pesca sportiva |
      sale riunioni | pane 45 minuti | comprare il latte 10 minuti | una fetta di torta | un bicchiere di vino | prendere una tazza di tè | casa mia |
      casa al mare | cucina nuova | a cavallo dell'anno | latte lista «Per Luca» | latte lista per Luca | ☐ latte ☑ pane | pulire i vetri | mani | viso`;
    assertEqual(rows(others).map(text => [text, say(read(text))]).filter(([, got]) => got !== '–'), []);
  });

  test('A parole: e nelle altre liste da spuntare', () => {
    check(`
      calzini in valigia => aggiunge a Valigia: Calzini
      metti i calzini e le mutande in valigia => aggiunge a Valigia: Calzini | Mutande
      mettere il costume in valigia => aggiunge a Valigia: Costume
      aggiungi Guerra e pace alla lista Libri => aggiunge a Libri: Guerra e pace
      aggiungi il nome della rosa e basta alla lista libri => aggiunge a Libri: Il nome della rosa e basta
      metti il latte nella lista libri => aggiunge a Libri: Latte
      aggiungi I promessi sposi alla lista libri => aggiunge a Libri: I promessi sposi`, text => say(read(text)));
  });

  test('A parole: faccende, posti, cene, medicine, quello che ha un giorno e le attività restano come prima', () => {
    const others = `
      nello zaino la borraccia | aggiungi il latte alla spesa per domani | comprare il latte domani | comprare un regalo per Anna | comprare una maglia di cotone |
      comprare casa | prendere un caffè con Sara | prendere la pastiglia | serve una mano | ho finito i compiti | ho finito il libro | andare alla spesa |
      pensare alla spesa | portare la spesa a casa | fare la spesa | fare la lista della spesa | cercare le chiavi nello zaino | aiutare la mamma nella spesa |
      calzini nella valigia di Luca | aggiungi il latte alla lista viaggio | cosa devo comprare domani? | lista della spesa | cosa manca? | che cosa devo fare oggi? |
      ho preso il treno | ho preso appuntamento dal dentista | ho preso tutto | ho preso tutto? | cancella il dentista | sposta il dentista nella lista casa |
      sposta il latte a domani | chiamare Rossi nella lista lavoro | dentista domani alle 10 | organizza la giornata | lavatrice | spesa al mercato | spesa domani |
      spesa con la mamma | fare la spesa domani | lavatrice e lavastoviglie | bucato e piatti | aggiungi la lavatrice | comprare la lavatrice | è finita la lavatrice |
      è finito il bucato | doccia e barba | trucco e capelli | farmacia e panetteria | vetri e pavimenti | spazzatura | pizza e birra | prendere una pizza | gelato |
      torta | prendere le vitamine | prendere le pastiglie e lo sciroppo | ricordami le vitamine | vitamine e magnesio | pane e latte alla nonna |
      portare il pane alla nonna | torta per Anna | latte e biscotti alla nonna | pulire il forno | cucinare pasta e fagioli | cena: pasta e insalata |
      pranzo pasta e insalata | palestra e spesa | chiamare il macellaio | prendere i bambini a scuola | ho preso il giornale | ho preso tutto tranne il latte |
      latte e pane domani | comprare il latte alle 18 | ogni lunedì comprare il latte | comprare il latte, avvisami un'ora prima | e anche le mutande | anche la torcia |
      prendi il pane quando torni | latte per 2 | la spesa per domani: latte e pane | spesa di domani latte e pane | domani al supermercato prendere il latte |
      passare al supermercato | latte entro venerdì | latte nella spesa entro venerdì | aggiungi il latte alla spesa entro domani | comprare il pane entro sabato |
      latte, pane e uova entro venerdì | serve il pane entro domani | comprare il burro al massimo venerdì | lo yogurt scade oggi | il latte scade domani |
      metti il costume in valigia entro venerdì`;
    assertEqual(rows(others).map(text => [text, say(read(text))]).filter(([, got]) => got !== '–'), []);
  });

  test('A parole: spuntare', () => {
    check(`
      ho preso il latte => spunta: Latte
      ho preso il pane => spunta: Pane integrale
      ho preso il pane integrale => spunta: Pane integrale
      ho comprato latte e uova => spunta: Latte | Uova
      ho preso lo yogurt => spunta: quale Yogurt (Yogurt bianco, Yogurt alla fragola)
      ho preso lo yogurt bianco => spunta: Yogurt bianco
      spunta il latte => spunta: Latte
      spunta le uova e il latte => spunta: Uova | Latte
      segna come preso il latte => spunta: Latte
      il latte preso => spunta: Latte
      il latte ce l'ho => spunta: Latte
      ho preso tutto nella spesa => spunta tutto Spesa: 5
      ho messo tutto in valigia => spunta tutto Valigia: 2
      ho messo i calzini in valigia => spunta Valigia: Calzini
      ho messo i calzini => spunta: Calzini
      ho preso lo zucchero => spunta: già Zucchero
      ho preso il latte e il giornale => spunta: Latte non trova Giornale
      ho preso tutto nella spesa tranne il latte => spunta tutto Spesa: 4
      ho preso il pane ma non il latte => spunta: Pane integrale
      nella spesa ho preso latte e uova => spunta Spesa: Latte | Uova
      la spesa è finita => spunta tutto Spesa: 5
      ho finito la spesa => spunta tutto Spesa: 5
      spesa fatta => spunta tutto Spesa: 5
      ho fatto la spesa => spunta tutto Spesa: 5
      ho già il latte => spunta: Latte
      il latte ce l'ho già => spunta: Latte
      il latte c'è => spunta: Latte
      abbiamo già il pane => spunta: Pane integrale`, text => say(read(text)));
  });

  test('A parole: togliere e spostare', () => {
    check(`
      togli il latte => toglie: Latte
      togli il latte dalla spesa => toglie Spesa: Latte
      togli il sale dalla spesa => toglie Spesa: non trova Sale
      togli lo yogurt dalla lista della spesa => toglie Spesa: quale Yogurt (Yogurt bianco, Yogurt alla fragola)
      non serve più il latte => toglie: Latte
      il latte non serve più => toglie: Latte
      elimina le uova dalla lista della spesa => toglie Spesa: Uova
      togli tutto dalla spesa => toglie tutto Spesa: 6
      svuota la spesa => toglie tutto Spesa: 6
      svuota la lista della spesa => toglie tutto Spesa: 6
      cancella tutto dalla spesa => toglie tutto Spesa: 6
      elimina tutta la spesa => toglie tutto Spesa: 6
      togli le spuntate dalla spesa => toglie Spesa: Zucchero
      togli le cose spuntate => toglie Spesa: Zucchero
      togli le cose prese dalla spesa => toglie Spesa: Zucchero
      cancella la lista della spesa => toglie tutto Spesa: 6
      non mi serve il latte => toglie: Latte
      niente latte => toglie: Latte
      lascia stare il latte => toglie: Latte
      togli latte e uova => toglie: Latte | Uova
      il latte no => toglie: Latte
      sposta il latte nella lista casa => sposta Casa: Latte
      sposta i calzini nella spesa => sposta Spesa: Calzini`, text => say(read(text)));
  });

  test('A parole: le domande, su una lista e su una cosa', () => {
    check(`
      che cosa manca nella spesa? => chiede Spesa
      cosa c'è nella spesa => chiede Spesa
      cosa devo comprare? => chiede Spesa
      che cosa mi serve al supermercato? => chiede Spesa
      cosa devo mettere in valigia? => chiede Valigia
      cosa manca in valigia => chiede Valigia
      mostrami la spesa => chiede Spesa
      la spesa? => chiede Spesa
      leggimi la valigia => chiede Valigia
      che cosa ho nella lista della spesa? => chiede Spesa
      ho preso il latte? => cerca: Latte
      manca il pane? => cerca: Pane integrale
      c'è il latte? => cerca: Latte
      abbiamo il latte? => cerca: Latte
      c'è il latte nella spesa? => cerca Spesa: Latte
      il latte è nella spesa? => cerca Spesa: Latte
      quante cose ho nella spesa? => chiede Spesa
      quanto manca alla spesa? => chiede Spesa`, text => say(read(text)));
  });

  test('A parole: una frase può continuare quella di prima', () => {
    check(`
      metti i calzini in valigia >> e anche le mutande => aggiunge a Valigia: Mutande
      metti i calzini in valigia >> anche la torcia => aggiunge a Valigia: Torcia
      metti i calzini in valigia >> aggiungi anche lo spazzolino => aggiunge a Valigia: Spazzolino
      metti i calzini in valigia >> aggiungi il costume => aggiunge a Valigia: Costume
      metti i calzini in valigia >> aggiungi dentista => –
      metti i calzini in valigia >> e chiama Marta => –
      metti i calzini in valigia >> e il dentista domani => –
      metti i calzini in valigia >> e il latte nella spesa => aggiunge a Spesa: Latte
      metti i calzini in valigia >> latte => aggiunge a Spesa: Latte
      latte nella spesa >> e anche il pane => aggiunge a Spesa: Pane
      latte nella spesa >> e il burro => aggiunge a Spesa: Burro
      latte nella spesa >> anche la lampadina => aggiunge a Spesa: Lampadina
      latte nella spesa >> poi le candele => aggiunge a Spesa: Candele
      ho preso il latte >> e anche il pane => spunta Spesa: Pane integrale
      ho preso il latte >> e le uova => spunta Spesa: Uova
      ho preso il latte >> e il pane? => cerca Spesa: Pane integrale
      ho preso il latte >> anche lo zucchero => spunta Spesa: già Zucchero
      ho preso il latte >> e il sale => spunta Spesa: non trova Sale
      togli il latte >> e anche il pane => toglie Spesa: Pane integrale
      togli il latte >> e le uova => toglie Spesa: Uova
      togli il latte >> e aggiungi il burro => aggiunge a Spesa: Burro
      sposta il latte nella lista Casa >> e anche il pane => sposta Casa: Pane integrale
      sposta il latte nella lista Casa >> e il pane? => –
      c'è il latte? >> e il pane? => cerca Spesa: Pane integrale
      c'è il latte? >> e il pane => cerca Spesa: Pane integrale
      c'è il latte? >> e il sale? => cerca Spesa: non trova Sale
      che cosa manca nella spesa? >> e il pane? => cerca Spesa: Pane integrale
      che cosa manca nella spesa? >> e anche il sale => aggiunge a Spesa: Sale
      che cosa manca nella spesa? >> e in valigia? => chiede Valigia
      che cosa manca nella valigia? >> aggiungi il costume => aggiunge a Valigia: Costume
      che cosa manca nella valigia? >> aggiungi il latte => aggiunge a Spesa: Latte
      ho preso il latte >> che cosa manca? => chiede Spesa
      metti i calzini in valigia >> cosa manca ancora? => chiede Valigia
      sposta il latte nella lista Casa >> che cosa manca? => –
      ho messo i calzini >> e anche il caricatore => spunta Valigia: Caricatore
      ho messo i calzini >> e il caricatore => spunta Valigia: Caricatore
      ho fatto la spesa >> e anche il pane => spunta Spesa: già Pane integrale
      svuota la spesa >> e anche il pane => toglie Spesa: non trova Pane
      metti i calzini in valigia >> e chiama la mamma => –
      metti i calzini in valigia >> e mutande => aggiunge a Valigia: Mutande
      metti i calzini in valigia >> e la riunione => aggiunge a Valigia: Riunione
      metti i calzini in valigia >> e un adattatore => aggiunge a Valigia: Adattatore
      metti i calzini in valigia >> e due magliette => aggiunge a Valigia: Due magliette
      latte nella spesa >> e burro => aggiunge a Spesa: Burro
      latte nella spesa >> e basta => –
      latte nella spesa >> e poi => –
      latte nella spesa >> ok => –
      latte nella spesa >> grazie => –
      latte nella spesa >> e per domani => –
      latte nella spesa >> anche a Marta => –`, text => {
      const [first, then] = text.split('>>').map(part => part.trim());
      const order = read(first);
      const done = order.kind === 'ask' ? { ...state(), did: order } : { ...state(), ...SP.apply(state(), order, NOW.getTime()) };
      return say(read(then, { items: done.items }, { last: SP.lastOf(done.did, NOW.getTime()) }));
    });
  });

  test('A parole: si continua solo per dieci minuti, e una valigia aperta in Focus prende le cose da valigia', () => {
    const last = SP.lastOf({ kind: 'add', list: 'valigia' }, NOW.getTime());
    const after = minutes => say(read('e anche le mutande', {}, { last, now: new Date(NOW.getTime() + minutes * MIN) }));
    assertEqual([after(9), after(10)], ['aggiunge a Valigia: Mutande', '–']);
    assertEqual(SP.lastOf({ kind: 'got', list: null }, 1), null, 'cose di più liste: non si sa quale continuare');
    check(`
      aggiungi il costume => aggiunge a Valigia: Costume
      metti le ciabatte e il phon => aggiunge a Valigia: Ciabatte | Phon
      aggiungi il dentifricio => aggiunge a Valigia: Dentifricio
      aggiungi il latte => aggiunge a Spesa: Latte
      aggiungi dentista => –
      e anche le mutande => –
      latte => aggiunge a Spesa: Latte
      cosa manca? => chiede Valigia
      ho preso tutto => spunta tutto Valigia: 2`, text => say(read(text, {}, { shown: 'valigia' })));
    assertEqual(say(read('aggiungi il costume', {}, { shown: 'casa' })), '–', 'non è da spuntare');
  });

  test('A parole: senza una lista della spesa «latte nella spesa» la fa nascere, se si può', () => {
    const others = { lists: [CASA, VALIGIA], items: [] };
    check(`
      latte e pane nella spesa => aggiunge a una lista nuova: Latte | Pane
      metti il latte nella lista della spesa => aggiunge a una lista nuova: Latte
      spesa: latte e pane => –
      comprare il latte => –
      latte => –
      ho preso il latte => –
      che cosa manca nella spesa? => –
      svuota la spesa => –`, text => say(read(text, others)));
    const spesa = { ...SPESA, tick: false };
    assertEqual(say(read('latte nella spesa', { lists: [spesa], items: [] })), '–', 'c\'è, e non è da spuntare: ci mette un\'attività come prima');
    const full = Array.from({ length: LS.LISTS.max }, (_, n) => list('l' + n, 'Lista ' + n));
    assertEqual(say(read('latte nella spesa', { lists: full, items: [] })), '–', 'non ce ne stanno altre');
    // «Supermercato» è la lista della spesa, e «Da comprare» se non c'è di meglio
    const market = list('super', 'Supermercato', true);
    const buy = list('compra', 'Da comprare', true);
    assertEqual(read('latte nella spesa', { lists: [buy, market], items: [] }).list, 'super');
    assertEqual(read('comprare il latte', { lists: [buy], items: [] }).list, 'compra');
    // Il nome intero prima della parola: «Spesa di Natale»
    const xmas = list('natale', 'Spesa di Natale', true);
    assertEqual(['panettone nella spesa di Natale', 'panettone nella spesa'].map(text => read(text, { lists: [SPESA, xmas], items: [] }).list), ['natale', 'spesa']);
  });

  test('A parole: un\'attività con quel nome viene prima di una cosa', () => {
    const errand = { tasks: [task('t', 'Comprare il latte')] };
    assertEqual(['ho preso il latte', 'togli il latte', 'c\'è il latte?'].map(text => say(read(text, errand))), ['–', '–', '–']);
    assertEqual(say(read('ho preso il latte dalla spesa', errand)).slice(0, 13), 'spunta Spesa:', 'con la lista detta no');
    assertEqual(say(read('ho preso il pane')), 'spunta: Pane integrale', '«Portare il pane a Marta» è altro');
    const shopping = { tasks: [task('t', 'Fare la spesa')] };
    assertEqual(['ho fatto la spesa', 'cancella la spesa', 'svuota la spesa'].map(text => say(read(text, shopping))), ['–', '–', 'toglie tutto Spesa: 6']);
    assertEqual(say(read('ho fatto la spesa', { items: ITEMS.filter(entry => entry.got !== null) })), '–', 'niente da spuntare');
  });

  test('A parole: la lista sottintesa detta per intero, per le regole che conoscono le liste', () => {
    check(`
      latte e pane nella spesa => latte e pane nella lista «Spesa»
      latte nella spesa di domani alle 18 => latte nella lista «Spesa» di domani alle 18
      comprare il latte => comprare il latte nella lista «Spesa»
      è finito il caffè => Caffè nella lista «Spesa»
      latte => latte
      dentista domani alle 10 => dentista domani alle 10
      latte, pane e uova entro venerdì => latte, pane e uova entro venerdì
      latte nella lista Casa => latte nella lista Casa
      calzini in valigia => calzini nella lista «Valigia»`, text => SP.explicit(text, LISTS, NOW));
    assertEqual(SP.explicit('latte', LISTS, NOW, { alone: true }), 'Latte nella lista «Spesa»', 'una frase finita, di Siri o della chat');
    assertEqual(SP.explicit('latte e pane nella spesa', [CASA, { ...SPESA, tick: false }], NOW), 'latte e pane nella spesa', 'niente da spuntare: com\'è');
  });

  /* ---------- Farlo ---------- */

  const titles = items => CK.visible(items).map(entry => (entry.got === null ? '' : '✓ ') + entry.title);
  const obey = (text, change) => SP.apply(state(change), read(text, change), NOW.getTime());

  test('A parole: aggiungere, anche quello che c\'è già, che era spuntato o che non ci sta', () => {
    const { items, lists, did } = obey('farina, latte e zucchero nella spesa');
    assertEqual([titles(items).slice(0, 2), titles(items).includes('Zucchero'), items.length, lists === LISTS], [['Latte', 'Pane integrale'], true, ITEMS.length + 1, true]);
    assertEqual([did.names, did.same, did.left, did.born, did.list], [['Farina', 'Zucchero'], ['Latte'], 0, false, 'spesa']);
    const same = obey('latte e uova nella spesa');
    assert(same.items === ITEMS, 'niente di nuovo: niente da salvare');
    const full = Array.from({ length: CK.LIMITS.perList - 1 }, (_, n) => item('x' + n, 'Cosa ' + n, 'spesa'));
    const more = obey('farina, burro e sale nella spesa', { items: full });
    assertEqual([more.did.names, more.did.left], [['Farina'], 2]);
  });

  test('A parole: la «Spesa» che non c\'è nasce da spuntare, con le sue cose', () => {
    const { items, lists, did } = obey('latte e pane nella spesa', { lists: [CASA], items: [] });
    const [, born] = lists;
    assertEqual([born.name, born.tick, did.born, did.list === born.id, items.map(entry => entry.list === born.id), did.names], ['Spesa', true, true, true, [true, true], ['Latte', 'Pane']]);
  });

  test('A parole: spuntare, togliere e spostare; quello che intanto non c\'è più non conta', () => {
    const got = obey('ho preso il latte e lo zucchero');
    assertEqual([CK.find(got.items, 'latte').got, got.did.names, got.did.already, got.did.list], [NOW.getTime(), ['Latte'], ['Zucchero'], 'spesa'], 'la lista è quella delle cose');
    const both = obey('ho preso il latte e i calzini');
    assertEqual([both.did.names, both.did.list], [['Latte', 'Calzini'], null], 'di due liste');
    const gone = obey('togli il latte');
    assertEqual([CK.find(gone.items, 'latte'), gone.did.names], [null, ['Latte']]);
    assertEqual(CK.find(obey('sposta i calzini nella spesa').items, 'calzini').list, 'spesa');
    assert(obey('c\'è il latte?').items === ITEMS, 'una domanda non cambia niente');
    // Un pulsante toccato dopo un po': il latte l'ha già tolto un altro dispositivo
    const late = SP.apply(state({ items: ITEMS.slice(1) }), read('ho preso latte e uova'), NOW.getTime());
    assertEqual([late.did.names, late.did.list], [['Uova'], 'spesa']);
  });

  test('A parole: più frasi una dopo l\'altra, ognuna con quello che hanno fatto le altre', () => {
    const at = NOW.getTime();
    const say3 = texts => texts.map((text, n) => ({ id: 'f' + n, text, at: at + n * MIN }));
    const { state: end, done, left } = SP.follow(say3(['farina nella spesa', 'dentista domani alle 10', 'ho preso la farina', 'e anche il latte', 'che cosa manca nella spesa?']), state(), { now: at });
    assertEqual([done.map(({ id }) => id), left, titles(end.items).filter(title => /Farina|Latte/.test(title))], [['f0', 'f2', 'f3', 'f4'], [], ['✓ Latte', '✓ Farina']]);
    assertEqual([done[1].did.kind, done[2].did.names, done[3].did, done[3].order.kind], ['got', ['Latte'], null, 'ask']);
    // Quello che non si può fare resta fuori, e le altre vanno avanti
    const some = SP.follow(say3(['svuota la spesa', 'ho preso il latte']), state(), { now: at, takes: order => !SP.needsYes(order) });
    assertEqual([some.left.map(({ id }) => id), some.done.map(({ id }) => id), some.state.items.length], [['f0'], ['f1'], ITEMS.length]);
    // «E anche» dopo una frase d'altro non continua niente
    assertEqual(SP.follow(say3(['calzini in valigia', 'dentista domani', 'e anche le mutande']), state(), { now: at }).done.length, 1);
  });

  test('A parole: «Annulla» rimette le cose e le liste com\'erano, e lascia quello che è cambiato intanto', () => {
    const undo = (before, change, later = now => now) => {
      const after = { ...before, ...change };
      return SP.takeBack(later(after), before, after);
    };
    const now = state();
    const got = SP.apply(now, read('ho preso il latte'), NOW.getTime());
    const back = undo(now, { items: got.items }, after => ({ ...after, items: CK.setGot(after.items, 'uova', true, 9) }));
    assertEqual([titles(back.items).slice(0, 3), back.lists === LISTS, back.tasks], [['Latte', 'Pane integrale', '✓ Uova'], true, TASKS]);
    // La lista nata per quelle cose se ne va, se non è servita ad altro
    const empty = state({ lists: [CASA], items: [], tasks: [] });
    const born = SP.apply(empty, SP.read('latte nella spesa', { ...empty, now: NOW }), NOW.getTime());
    assertEqual(undo(empty, { items: born.items, lists: born.lists }).lists.map(({ id }) => id), ['casa']);
    const used = undo(empty, { items: born.items, lists: born.lists }, after => ({ ...after, items: CK.add(after, born.did.list, ['Pane'], 5).items }));
    assertEqual([used.lists.map(({ name }) => name), titles(used.items)], [['Casa', 'Spesa'], ['Pane']]);
    // Spostata in una lista che non si spunta era diventata un'attività, con lo stesso id
    const moved = SP.apply(now, read('sposta il latte nella lista casa'), NOW.getTime());
    const settled = CK.settle({ ...now, items: moved.items });
    assert(settled.tasks.some(entry => entry.id === 'latte'), 'adesso è un\'attività');
    const again = SP.takeBack(settled, now, settled);
    assertEqual([again.tasks.map(({ id }) => id), titles(again.items).sort()], [['marta', 'dentista'], titles(ITEMS).sort()]);
  });

  /* ---------- Come si dice ---------- */

  const tell = (text, change) => {
    const { did, lists } = obey(text, change);
    return SP.tellText(did, lists);
  };

  test('A parole: che cosa ha fatto Aura, e quello che non è cambiato', () => {
    check(`
      farina e sale nella spesa => In «Spesa» ho messo Farina e Sale.
      farina e latte nella spesa => In «Spesa» ho messo Farina. C'era già Latte.
      latte e uova nella spesa => C'erano già Latte e Uova in «Spesa».
      ho preso il latte => In «Spesa» ho spuntato Latte.
      ho preso il latte e i calzini => Ho spuntato Latte e Calzini.
      ho preso lo zucchero => Zucchero aveva già la spunta.
      ho preso il latte e il giornale => In «Spesa» ho spuntato Latte. Non trovo «Giornale» in «Spesa».
      ho preso lo yogurt => Quale «Yogurt»?
      ho preso tutto nella spesa => In «Spesa» ho spuntato 5 cose.
      ho messo tutto in valigia => In «Valigia» ho spuntato Calzini e Caricatore.
      togli il latte => Da «Spesa» ho tolto Latte.
      togli il sale dalla spesa => Non trovo «Sale» in «Spesa».
      svuota la spesa => Da «Spesa» ho tolto 6 cose.
      sposta il latte nella lista casa => In «Casa» ho spostato Latte.
      sposta il sale nella lista casa => –
      c'è il latte? => In «Spesa» c'è Latte, da prendere.
      ci sono le uova e il latte? => In «Spesa» ci sono Uova e Latte, da prendere.
      c'è lo zucchero? => Zucchero ha già la spunta.
      c'è il sale nella spesa? => Non trovo «Sale» in «Spesa».`, text => (read(text) ? tell(text) : '–'));
    assertEqual(tell('latte nella spesa', { lists: [CASA], items: [] }), 'Ho creato la lista «Spesa» e ci ho messo Latte.');
    const ticked = { items: ITEMS.filter(entry => entry.got === null) };
    assertEqual([tell('togli le spuntate dalla spesa', ticked), tell('ho preso tutto in valigia', { items: [] })], ['In «Spesa» non c\'è niente da togliere.', 'In «Valigia» non c\'è niente da spuntare.']);
    const full = Array.from({ length: CK.LIMITS.perList }, (_, n) => item('x' + n, 'Cosa ' + n, 'spesa'));
    assertEqual(tell('farina nella spesa', { items: full }), 'Una cosa non ci sta: in una lista ce ne sono al massimo 300.');
  });

  test('A parole: l\'avviso per Siri mette insieme le frasi uguali, e conta i nomi di troppo', () => {
    const notice = (...texts) => {
      const { state: end, done } = SP.follow(texts.map((text, n) => ({ id: 'f' + n, text, at: NOW.getTime() })), state(), { now: NOW.getTime() });
      return SP.noticeText(done.map(({ did }) => did).filter(Boolean), end.lists);
    };
    assertEqual([notice('farina nella spesa'), notice('farina nella spesa', 'sale nella spesa', 'comprare il burro')],
      ['in «Spesa» ho messo Farina', 'in «Spesa» ho messo Farina, Sale e Burro']);
    assertEqual(notice('farina, sale, burro, miele e cacao nella spesa'), 'in «Spesa» ho messo Farina, Sale, Burro e altre 2 cose');
    // La stessa lista si dice una volta sola
    assertEqual(notice('farina nella spesa', 'ho preso il latte'), 'in «Spesa» ho messo Farina. Ho spuntato Latte');
    assertEqual(notice('ho preso il latte', 'farina e uova nella spesa'), 'in «Spesa» ho spuntato Latte. Ho aggiunto Farina. C\'era già Uova');
    assertEqual(notice('ho preso il latte', 'togli il sale dalla spesa'), 'in «Spesa» ho spuntato Latte. Non trovo «Sale»');
    assertEqual(notice('farina nella spesa', 'ho messo i calzini', 'ho preso il latte'), 'in «Spesa» ho messo Farina. In «Valigia» ho spuntato Calzini. In «Spesa» ho spuntato Latte');
    assertEqual(notice('sposta il latte nella lista casa', 'farina nella spesa'), 'in «Casa» ho spostato Latte. In «Spesa» ho messo Farina');
    assertEqual(notice('farina nella spesa', 'farina nella spesa'), 'in «Spesa» ho messo Farina', 'detta due volte');
    assertEqual(notice('ho preso lo yogurt'), 'quale «Yogurt»?');
  });

  test('A parole: le domande prima di fare, e quello che resta nella memoria breve', () => {
    const ask = (text, change) => SP.askText(read(text, change), state(change).lists);
    assertEqual(ask('farina e sale nella spesa'), 'Metto Farina e Sale in «Spesa»?');
    assertEqual(ask('latte nella spesa', { lists: [], items: [] }), 'Creo la lista «Spesa» e ci metto Latte?');
    assertEqual([ask('svuota la spesa'), ask('svuota la lista libri')], ['Svuoto «Spesa»? Ci sono 6 cose.', 'Svuoto «Libri»? C\'è 1 cosa.']);
    assertEqual(SP.noticeAskText(read('svuota la spesa'), LISTS), 'svuoto «Spesa»? Ci sono 6 cose.');
    assertEqual(['svuota la spesa', 'togli tutto dalla spesa', 'togli il latte', 'togli le spuntate dalla spesa', 'ho fatto la spesa', 'latte nella spesa'].map(text => SP.needsYes(read(text))),
      [true, true, false, false, false, false]);
    const recall = text => SP.recallText(obey(text).did);
    const all = ['farina e sale nella spesa', 'ho preso il latte', 'togli latte e uova', 'sposta il latte nella lista casa', 'c\'è il latte?', 'togli il sale dalla spesa'].map(recall);
    assertEqual(all, ['Ho messo 2 cose in una lista da spuntare.', 'Ho spuntato 1 cosa.', 'Ho tolto 2 cose da una lista da spuntare.', 'Ho spostato 1 cosa in un\'altra lista.',
      'Nella lista da spuntare non è cambiato niente.', 'Nella lista da spuntare non è cambiato niente.']);
    assert(!/latte|farina|sale|uova|spesa|casa/i.test(all.join(' ')), 'niente nomi: questa va al server con la frase dopo');
  });

  /* ---------- Le solite cose (passo 16.4, js/usual.js) ---------- */

  const DAY = 24 * 60 * MIN;
  /** Una cosa tolta, spuntata tanti giorni fa: di lei resta il ricordo. */
  const gone = (id, title, where, ...days) => ({ ...item(id, title, where, NOW - days[days.length - 1] * DAY), past: days.map(day => NOW - day * DAY), away: true });
  // Latte e pane di solito a quest'ora mancano; il riso, di ogni mese, è di ieri; il miele si è preso una volta sola
  const HABITS = [gone('latte', 'Latte', 'spesa', 21, 14, 7), gone('pane', 'Pane', 'spesa', 9, 6, 3), gone('riso', 'Riso', 'spesa', 61, 31, 1),
    gone('miele', 'Miele', 'spesa', 20), gone('costume', 'Costume', 'valigia', 400, 150)];
  const habitual = (text, items = HABITS, about) => read(text, { items }, about);

  test('A parole: «le solite cose» sono quelle che di solito a quest\'ora mancano', () => {
    rows(`aggiungi le solite cose | le solite cose | la solita spesa | metti le solite cose nella spesa | aggiungi le mie solite cose alla spesa | rimetti le solite
      | le cose di sempre | Aura, aggiungi la solita roba per favore | mi servono le solite cose | devo comprare le solite cose | segna le solite cose nella lista della spesa`)
      .forEach(text => assertEqual(say(habitual(text)), 'aggiunge a Spesa: Latte | Pane', text));
    assertEqual(say(habitual('metti le solite cose in valigia')), 'aggiunge a Valigia: Costume');
    assertEqual(say(habitual('aggiungi le solite cose', HABITS, { shown: 'valigia' })), 'aggiunge a Valigia: Costume', 'con la valigia aperta davanti');
    assertEqual(say(habitual('aggiungi le solite cose', HABITS, { last: { list: 'valigia', kind: 'add', at: NOW - MIN } })), 'aggiunge a Valigia: Costume', 'o se se ne parlava adesso');
  });

  test('A parole: le solite cose insieme ad altro', () => {
    rows('aggiungi le solite cose e il burro | metti le solite cose, il burro | aggiungi il burro e le solite cose | le solite cose più burro nella spesa')
      .forEach(text => assertEqual(say(habitual(text)), 'aggiunge a Spesa: Latte | Pane | Burro', text));
    assertEqual(say(habitual('metti in valigia le solite cose e i calzini')), 'aggiunge a Valigia: Costume | Calzini');
  });

  test('A parole: quello che somiglia alle solite cose ma è altro', () => {
    check(`
      fare la solita spesa => –
      andare al solito posto => –
      il solito => –
      le solite pastiglie => –
      aggiungi le solite cose domani => –
      quali sono le solite cose? => –
    `, text => say(habitual(text)));
  });

  test('A parole: se delle solite cose non manca niente, o non si sanno ancora, Aura lo dice', () => {
    const tell = (text, items) => {
      const order = habitual(text, items);
      const { did } = SP.apply(state({ items }), order, NOW.getTime());
      return [SP.isAdding(order), SP.tellText(did, LISTS)];
    };
    const taken = [gone('latte', 'Latte', 'spesa', 14, 7, 1)];
    const known = 'Delle solite cose di «Spesa» adesso non manca niente.';
    const unknown = 'Non so ancora quali sono le solite cose di «Spesa»: le imparo da quelle che spunti più volte.';
    assertEqual(tell('aggiungi le solite cose', HABITS), [true, 'In «Spesa» ho messo Latte e Pane.']);
    assertEqual(tell('aggiungi le solite cose', taken), [false, known]);
    assertEqual(tell('aggiungi le solite cose', []), [false, unknown]);
    assertEqual(tell('aggiungi le solite cose e il burro', []), [true, 'In «Spesa» ho messo Burro. ' + unknown]);
    assertEqual(tell('aggiungi le solite cose', [{ ...HABITS[0], usual: false }]), [false, known], 'tolta dalle solite: Aura la conosce, e non la propone');
    // Senza una «Spesa»: con solo le solite cose non nasce, con il burro sì
    const first = text => {
      const order = read(text, { lists: [], items: [], tasks: [], now: NOW });
      const { did, lists } = SP.apply(state({ lists: [], items: [] }), order, NOW.getTime());
      return [SP.isAdding(order), lists.map(list => list.name), SP.tellText(did, lists)];
    };
    assertEqual(first('aggiungi le solite cose nella spesa'), [false, [], unknown.replace(' di «Spesa»', '')]);
    assertEqual(first('aggiungi le solite cose e il burro nella spesa'), [true, ['Spesa'], 'Ho creato la lista «Spesa» e ci ho messo Burro. ' + unknown]);
    // Da Siri, in un avviso solo con il resto
    const said = ['aggiungi le solite cose', 'burro nella spesa'].map((phrase, id) => ({ id, text: phrase, at: NOW.getTime() }));
    const { done } = SP.follow(said, state({ items: taken }), { now: NOW.getTime() });
    assertEqual(SP.noticeText(done.map(({ did }) => did), LISTS), 'in «Spesa» ho messo Burro. ' + known.replace(/\.$/, ''));
  });

  test('A parole: come le capisce «Nuova attività», e come si impara a dirle', () => {
    const said = (title, more) => ({ title, date: null, note: '', ...more });
    assertEqual(SP.listText(said('Latte, pane e uova'), SPESA), '3 cose nella lista «Spesa»: Latte, Pane e Uova');
    assertEqual([SP.listText(said('Latte'), SPESA), ...[{ date: '2026-12-18' }, { deadline: '2026-12-18' }, { note: 'Bio' }].map(more => SP.listText(said('Latte e pane', more), SPESA)),
      SP.listText(said('Latte e pane'), CASA)], ['lista «Spesa»', 'lista «Spesa»', 'lista «Spesa»', 'lista «Spesa»', 'lista «Casa»'], 'una cosa sola, o un\'attività');
    assertEqual(SP.hintText('Latte e pane', SPESA), { text: 'Senza un giorno diventano 2 cose da spuntare di «Spesa»:', names: 'Latte e Pane' });
    assertEqual([SP.hintText('Latte', SPESA), SP.hintText('Latte e pane', SPESA, { note: true })].map(({ text, names: found }) => [text, found]),
      [['Senza un giorno va tra le cose da spuntare di «Spesa».', ''], ['Senza un giorno va tra le cose da spuntare di «Spesa».', '']]);
    assertEqual(SP.hintText('Latte e pane', SPESA, { editing: true }), { text: 'Senza un giorno diventa una cosa da spuntare di «Spesa».', names: '' });
    assertEqual([SP.listsText([CASA]), SP.siriText([CASA, LIBRI])], ['In una frase, anche con Siri, basta dire «nella lista Casa».', '']);
    assertEqual(SP.listsText([CASA, SPESA]), 'In una frase, anche con Siri, basta dire «nella lista Casa». Per le cose da spuntare anche «latte e pane nella spesa» e «ho preso il latte».');
    assertEqual(SP.siriText([VALIGIA]), '«calzini nella valigia» e «ho messo i calzini». Entrano, o si spuntano, da sole.');
    // Gli esempi funzionano davvero
    assertEqual([say(read('latte e pane nella spesa')), say(read('ho preso il latte')), say(read('calzini nella valigia')), say(read('ho messo i calzini'))],
      ['aggiunge a Spesa: Latte | Pane', 'spunta: Latte', 'aggiunge a Valigia: Calzini', 'spunta: Calzini']);
  });
})();
