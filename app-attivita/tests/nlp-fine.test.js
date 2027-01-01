/*
 * Test di js/nlp.js, le ripetizioni che finiscono e quelle che si contano da quando le si fa (P-021, passo 21.2; specifica in
 * docs/linguaggio-naturale.md, parte «Una ripetizione che finisce»): ogni riga è una frase con quello che Aura ne capisce. "Adesso"
 * è fisso: giovedì 29/10/2026 alle 9:00 (ora locale).
 */
(function () {
  'use strict';

  const { test, assert, assertEqual } = window.AuraTest;
  const { nlp, phrase: PH, reminders, repeat, utils } = window.Aura;

  const NOW = new Date(2026, 9, 29, 9, 0);
  const TODAY = '2026-10-29';
  const LISTS = ['Lavoro', 'Spesa'].map(name => ({ id: name, name }));

  /** «30/10», e «01/01/2027» se l'anno non è quello di adesso. */
  const dayText = iso => iso.slice(8) + '/' + iso.slice(5, 7) + (iso.slice(0, 4) === '2026' ? '' : '/' + iso.slice(0, 4));

  /** [titolo, giorno e ora, ripetizione], più i minuti, l'avviso e la lista se ci sono. */
  function read(text, now = NOW) {
    const said = nlp.parseTaskText(text, now, { lists: LISTS });
    return [said.title, [said.date && dayText(said.date), said.time].filter(Boolean).join(' '), said.repeat ? repeat.label(said.repeat, utils.todayISO(now)) : '']
      .concat(said.duration || [], said.alert ? reminders.leadLabel(said.alert.lead) : [], said.list || []);
  }

  const phrases = []; // tutte le frasi delle tabelle, per la prova in fondo

  function table(name, rows) {
    rows.forEach(([text]) => phrases.push(text));
    test('Ripetizioni che finiscono: ' + name, () => rows.forEach(([text, ...expected]) => assertEqual(read(text), expected, '«' + text + '»')));
  }

  table('«per 10 giorni» si conta dal primo', [
    ['antibiotico ogni giorno per 10 giorni', 'Antibiotico', '29/10', 'Ogni giorno, fino al 7 novembre'],
    ['antibiotico ogni giorno per 10 giorni alle 8', 'Antibiotico', '30/10 08:00', 'Ogni giorno, fino all\'8 novembre'],
    ['antibiotico alle 8 ogni giorno per dieci giorni', 'Antibiotico', '30/10 08:00', 'Ogni giorno, fino all\'8 novembre'],
    ['prendere l\'antibiotico ogni mattina per una settimana', 'Prendere l\'antibiotico', '30/10 09:00', 'Ogni giorno, fino al 5 novembre'],
    ['ogni sera per una settimana tisana', 'Tisana', '29/10 20:00', 'Ogni giorno, fino al 4 novembre'],
    ['ogni giorno per i prossimi 10 giorni crema', 'Crema', '29/10', 'Ogni giorno, fino al 7 novembre'],
    ['crema ogni giorno per le prossime due settimane', 'Crema', '29/10', 'Ogni giorno, fino all\'11 novembre'],
    ['crema per 10 giorni ogni sera', 'Crema', '29/10 20:00', 'Ogni giorno, fino al 7 novembre'],
    ['per una settimana crema ogni sera', 'Crema', '29/10 20:00', 'Ogni giorno, fino al 4 novembre'],
    ['da lunedì per due settimane ogni giorno crema', 'Crema', '02/11', 'Ogni giorno, fino al 15 novembre'],
    ['tisana ogni giorno da domani per 5 giorni', 'Tisana', '30/10', 'Ogni giorno, fino al 3 novembre'],
    ['allenamento ogni lunedì mercoledì e venerdì per 6 settimane', 'Allenamento', '30/10', 'Ogni lunedì, mercoledì e venerdì, fino al 10 dicembre'],
    ['lunedì alle 9 e ogni settimana per 6 settimane fisioterapia', 'Fisioterapia', '02/11 09:00', 'Ogni lunedì, fino al 13 dicembre'],
    ['corso ogni sabato per un anno', 'Corso', '31/10', 'Ogni sabato, fino al 30 ottobre 2027'],
    ['abbonamento il 5 di ogni mese per 2 anni', 'Abbonamento', '05/11', 'Ogni mese, il giorno 5, fino al 4 novembre 2028'],
    ['ogni lunedì da gennaio per 3 mesi piscina', 'Piscina', '04/01/2027', 'Ogni lunedì, fino al 3 aprile']
  ]);

  table('«per 10 giorni» accanto a una durata, a un avviso e a una lista', [
    ['ogni giorno per due mesi meditare 10 minuti', 'Meditare', '29/10', 'Ogni giorno, fino al 28 dicembre', 10],
    ['correre ogni giorno per 30 minuti per 3 settimane', 'Correre', '29/10', 'Ogni giorno, fino al 18 novembre', 30],
    ['pillola ogni sera per 21 giorni alle 22', 'Pillola', '29/10 22:00', 'Ogni giorno, fino al 18 novembre'],
    ['crema ogni giorno alle 9 per 21 giorni, avvisami 10 minuti prima', 'Crema', '30/10 09:00', 'Ogni giorno, fino al 19 novembre', '10 minuti prima'],
    ['report ogni venerdì per due mesi nella lista lavoro', 'Report', '30/10', 'Ogni venerdì, fino al 29 dicembre', 'Lavoro']
  ]);

  table('«per 8 volte»', [
    ['fisioterapia ogni lunedì per 8 volte', 'Fisioterapia', '02/11', 'Ogni lunedì, per 8 volte'],
    ['fisioterapia ogni lunedì e giovedì alle 17 per 10 sedute', 'Fisioterapia', '29/10 17:00', 'Ogni lunedì e giovedì, per 10 volte'],
    ['corso di inglese ogni martedì alle 19 per 12 lezioni', 'Corso di inglese', '03/11 19:00', 'Ogni martedì, per 12 volte'],
    ['rata dell\'auto ogni mese per 24 rate', 'Rata dell\'auto', '29/10', 'Ogni mese, il giorno 29 (a febbraio l\'ultimo), per 24 volte'],
    ['rata del telefono ogni mese, 30 rate in tutto', 'Rata del telefono', '29/10', 'Ogni mese, il giorno 29 (a febbraio l\'ultimo), per 30 volte'],
    ['controllo ogni 6 mesi per 3 volte', 'Controllo', '29/10', 'Ogni 6 mesi, il giorno 29 (a febbraio l\'ultimo), per 3 volte'],
    ['palestra ogni lunedì 2 ore per 8 volte', 'Palestra', '02/11', 'Ogni lunedì, per 8 volte', 120],
    ['palestra per 4 lunedì', 'Palestra', '02/11', 'Ogni lunedì, per 4 volte'],
    ['yoga per i prossimi tre sabati', 'Yoga', '31/10', 'Ogni sabato, per 3 volte'],
    ['iniezione ogni giorno per 10 volte', 'Iniezione', '29/10', 'Ogni giorno, per 10 volte']
  ]);

  table('le volte di un\'altra cosa restano nel titolo', [
    ['flessioni ogni giorno per 3 volte', 'Flessioni per 3 volte', '29/10', 'Ogni giorno'],
    ['ogni giorno 10 flessioni per 3 volte', '10 flessioni per 3 volte', '29/10', 'Ogni giorno'],
    ['ogni lunedì ripetere per 3 volte la poesia', 'Ripetere per 3 volte la poesia', '02/11', 'Ogni lunedì'],
    ['fisioterapia per 8 volte', 'Fisioterapia per 8 volte', '', ''],
    ['ogni giorno per 1000 volte prova', 'Per 1000 volte prova', '29/10', 'Ogni giorno'],
    ['ogni lunedì preparare i pasti per 5 giorni', 'Preparare i pasti per 5 giorni', '02/11', 'Ogni lunedì'],
    ['ogni sera lasciare per 2 giorni i ceci in ammollo', 'Lasciare per 2 giorni i ceci in ammollo', '29/10 20:00', 'Ogni giorno'],
    ['ogni giorno per 10 giorni al mese prova', 'Per 10 giorni al mese prova', '29/10', 'Ogni giorno'],
    ['ogni giorno per 1 giorno prova', 'Per 1 giorno prova', '29/10', 'Ogni giorno']
  ]);

  table('«fino a» un giorno, una settimana, un mese', [
    ['yoga ogni lunedì fino a giugno', 'Yoga', '02/11', 'Ogni lunedì, fino al 30 giugno'],
    ['yoga ogni lunedì alle 18 fino al 30 giugno', 'Yoga', '02/11 18:00', 'Ogni lunedì, fino al 30 giugno'],
    ['ogni lunedì sino al 30 giugno yoga', 'Yoga', '02/11', 'Ogni lunedì, fino al 30 giugno'],
    ['ogni lunedì yoga fino al primo dicembre', 'Yoga', '02/11', 'Ogni lunedì, fino al 1° dicembre'],
    ['ogni lunedì yoga fino a giugno compreso', 'Yoga', '02/11', 'Ogni lunedì, fino al 30 giugno'],
    ['ogni giorno fino a venerdì innaffiare le piante', 'Innaffiare le piante', '29/10', 'Ogni giorno, fino al 30 ottobre'],
    ['ogni giorno tisana fino a domenica escluso', 'Tisana', '29/10', 'Ogni giorno, fino al 31 ottobre'],
    ['camminare ogni giorno fino alla fine del mese', 'Camminare', '29/10', 'Ogni giorno, fino al 31 ottobre'],
    ['camminare tutti i giorni fino a Natale', 'Camminare', '29/10', 'Ogni giorno, fino al 25 dicembre'],
    ['calcetto ogni giovedì fino a maggio 2027', 'Calcetto', '29/10', 'Ogni giovedì, fino al 31 maggio'],
    ['ogni due settimane il giovedì calcetto fino a maggio', 'Calcetto', '29/10', 'Ogni 2 settimane, il giovedì, fino al 31 maggio'],
    ['riunione ogni lunedì dalle 15 alle 18 fino al 30 giugno', 'Riunione', '02/11 15:00', 'Ogni lunedì, fino al 30 giugno', 180],
    ['ogni giorno da lunedì fino a venerdì 13 novembre prova', 'Prova', '02/11', 'Ogni giorno, fino al 13 novembre'],
    ['da lunedì ogni giorno fino a venerdì tisana', 'Tisana', '02/11', 'Ogni giorno, fino al 6 novembre'],
    ['affitto ogni primo del mese fino a dicembre', 'Affitto', '01/11', 'Ogni mese, il giorno 1, fino al 31 dicembre'],
    ['ogni mese a fine mese affitto fino a giugno', 'Affitto', '31/10', 'Ogni mese, l\'ultimo giorno, fino al 30 giugno']
  ]);

  table('«fino a» qualcosa che non è un giorno resta nel titolo', [
    ['studiare ogni giorno per un\'ora fino all\'esame', 'Studiare fino all\'esame', '29/10', 'Ogni giorno', 60],
    ['chiamare la mamma ogni domenica fino a quando torna', 'Chiamare la mamma fino a quando torna', '01/11', 'Ogni domenica'],
    ['riunione ogni lunedì fino alle 18', 'Riunione fino alle 18', '02/11', 'Ogni lunedì'],
    ['bere acqua ogni giorno fino a sera', 'Bere acqua fino a sera', '29/10', 'Ogni giorno'],
    ['camminare ogni giorno fino a 3 km', 'Camminare fino a 3 km', '29/10', 'Ogni giorno'],
    ['corso ogni sabato fino al 2027', 'Corso fino al 2027', '31/10', 'Ogni sabato'],
    ['ogni giorno fino a ieri prova', 'Fino a ieri prova', '29/10', 'Ogni giorno'],
    ['ogni lunedì fino a domani prova', 'Fino a domani prova', '02/11', 'Ogni lunedì']
  ]);

  table('dal primo giorno all\'ultimo', [
    ['dal 3 al 10 febbraio ogni giorno tisana', 'Tisana', '03/02/2027', 'Ogni giorno, fino al 10 febbraio'],
    ['tisana ogni giorno da domani a venerdì', 'Tisana', '30/10', 'Ogni giorno, fino al 6 novembre'],
    ['corso di inglese ogni martedì da ottobre a maggio', 'Corso di inglese', '03/11', 'Ogni martedì, fino al 31 maggio'],
    ['corso ogni martedì da gennaio 2027 a marzo 2027', 'Corso', '05/01/2027', 'Ogni martedì, fino al 31 marzo'],
    ['palestra ogni lunedì per tutto gennaio', 'Palestra', '04/01/2027', 'Ogni lunedì, fino al 31 gennaio'],
    ['palestra ogni lunedì di gennaio', 'Palestra', '04/01/2027', 'Ogni lunedì, fino al 31 gennaio'],
    ['allenamento ogni giorno di novembre', 'Allenamento', '01/11', 'Ogni giorno, fino al 30 novembre'],
    ['tisana ogni sera per tutta la settimana', 'Tisana', '29/10 20:00', 'Ogni giorno, fino al 1° novembre'],
    ['tisana ogni sera per tutta la settimana prossima', 'Tisana', '02/11 20:00', 'Ogni giorno, fino all\'8 novembre'],
    ['ferie ogni anno dal 3 al 20 agosto', 'Ferie dal 3 al 20 agosto', '03/08/2027', 'Ogni anno, il 3 agosto'],
    ['ogni lunedì report di gennaio', 'Report di gennaio', '02/11', 'Ogni lunedì'],
    ['ogni anno a gennaio revisione caldaia', 'Revisione caldaia', '01/01/2027', 'Ogni anno, il 1° gennaio']
  ]);

  table('«ogni giorno dal lunedì al venerdì» sono i giorni della settimana', [
    ['ogni giorno dal lunedì al venerdì sveglia alle 7', 'Sveglia', '30/10 07:00', 'Dal lunedì al venerdì'],
    ['sveglia alle 7 ogni giorno da lunedì a venerdì', 'Sveglia', '30/10 07:00', 'Dal lunedì al venerdì'],
    ['ogni mattina da lunedì a sabato yoga', 'Yoga', '30/10 09:00', 'Ogni lunedì, martedì, mercoledì, giovedì, venerdì e sabato'],
    ['antibiotico ogni giorno da lunedì a venerdì', 'Antibiotico', '02/11', 'Ogni giorno, fino al 6 novembre'] // una medicina si prende per qualche giorno
  ]);

  table('una medicina si prende ogni giorno, anche se non è detto', [
    ['antibiotico per 7 giorni', 'Antibiotico', '29/10', 'Ogni giorno, fino al 4 novembre'],
    ['ricordami di prendere l\'antibiotico per 7 giorni alle 8', 'Prendere l\'antibiotico', '30/10 08:00', 'Ogni giorno, fino al 5 novembre'],
    ['2 compresse di antibiotico per 5 giorni', '2 compresse di antibiotico', '29/10', 'Ogni giorno, fino al 2 novembre'],
    ['sciroppo fino a venerdì', 'Sciroppo', '29/10', 'Ogni giorno, fino al 30 ottobre'],
    ['gocce per 10 giorni prima di dormire', 'Gocce prima di dormire', '29/10', 'Ogni giorno, fino al 7 novembre'],
    ['antibiotico per 7 giorni dopo i pasti', 'Antibiotico dopo i pasti', '29/10', 'Ogni giorno, fino al 4 novembre'],
    ['antibiotico dal 3 al 10 febbraio', 'Antibiotico', '03/02/2027', 'Ogni giorno, fino al 10 febbraio'],
    ['antibiotico per 7 giorni, avvisami 10 minuti prima', 'Antibiotico', '29/10', 'Ogni giorno, fino al 4 novembre', '10 minuti prima']
  ]);

  table('ma non tutto quello che le somiglia', [
    ['comprare l\'antibiotico per 7 giorni', 'Comprare l\'antibiotico per 7 giorni', '', ''],
    ['terapia di coppia per 2 mesi', 'Terapia di coppia per 2 mesi', '', ''],
    ['farmacia per 2 giorni', 'Farmacia per 2 giorni', '', ''],
    ['crema per 10 giorni', 'Crema per 10 giorni', '', ''],
    ['pastiglia per dormire', 'Pastiglia per dormire', '', ''],
    ['sciroppo per la tosse', 'Sciroppo per la tosse', '', ''],
    ['antibiotico domani', 'Antibiotico', '30/10', ''],
    ['antibiotico a gennaio', 'Antibiotico', '01/01/2027', '']
  ]);

  table('contata da quando la si fa', [
    ['annaffiare ogni 3 giorni da quando lo faccio', 'Annaffiare', '29/10', 'Ogni 3 giorni da quando la fai'],
    ['cambiare lo spazzolino ogni 3 mesi contando da quando lo faccio', 'Cambiare lo spazzolino', '29/10', 'Ogni 3 mesi da quando la fai'],
    ['tagliare i capelli ogni due mesi dall\'ultima volta', 'Tagliare i capelli', '29/10', 'Ogni 2 mesi da quando la fai'],
    ['tagliare le unghie ogni due settimane da quando le taglio', 'Tagliare le unghie', '29/10', 'Ogni 2 settimane da quando la fai'],
    ['lavare la macchina ogni mese dopo averla lavata', 'Lavare la macchina', '29/10', 'Ogni mese da quando la fai'],
    ['ogni 3 giorni da quando lo faccio per 10 volte annaffiare', 'Annaffiare', '29/10', 'Ogni 3 giorni da quando la fai, per 10 volte'],
    ['ogni lunedì da quando lo faccio prova', 'Da quando lo faccio prova', '02/11', 'Ogni lunedì'],
    ['ogni giorno da quando lo faccio prova', 'Da quando lo faccio prova', '29/10', 'Ogni giorno'],
    ['cambiare le lenzuola 10 giorni dopo averle cambiate', 'Cambiare le lenzuola 10 giorni dopo averle cambiate', '', '']
  ]);

  test('Ripetizioni che finiscono: solo «per 10 giorni» si conta dal primo giorno, e la frase lo dice', () => {
    const lasting = text => nlp.parseTaskText(text, NOW, {}).lasting;
    assertEqual(['antibiotico per 7 giorni', 'crema ogni sera per due settimane'].map(lasting), [true, true]);
    assertEqual(['yoga ogni lunedì fino a giugno', 'yoga ogni lunedì per 8 volte', 'yoga ogni lunedì', 'yoga domani', 'ogni giorno per 1 giorno prova'].map(lasting),
      [undefined, undefined, undefined, undefined, undefined]);
  });

  test('Ripetizioni che finiscono: con un giorno già scelto nel foglio si conta da quello', () => {
    const said = nlp.parseTaskText('antibiotico per 7 giorni', NOW, { chosen: '2026-11-02' });
    assertEqual([said.date, said.repeat], ['2026-11-02', { every: 'day', until: '2026-11-08' }]);
  });

  test('Ripetizioni che finiscono: il mese in corso, detto in un altro giorno', () => {
    const on = (y, m, d) => new Date(y, m - 1, d, 9);
    assertEqual(read('tisana ogni giorno fino a gennaio', on(2027, 1, 8)).slice(1), ['08/01/2027', 'Ogni giorno, fino al 31 gennaio']);
    assertEqual(read('palestra ogni lunedì di gennaio', on(2027, 1, 8)).slice(1), ['11/01/2027', 'Ogni lunedì, fino al 31 gennaio']);
    assertEqual(read('corso ogni martedì da ottobre a maggio', on(2027, 1, 8)).slice(1), ['12/01/2027', 'Ogni martedì, fino al 31 maggio']);
    assertEqual(read('corso ogni martedì da ottobre a maggio', on(2027, 6, 8)).slice(1), ['05/10/2027', 'Ogni martedì, fino al 31 maggio 2028']);
  });

  test('Ripetizioni che finiscono: Aura rilegge le regole come le scrive', () => {
    const rules = [
      { every: 'day', until: '2026-11-17' }, { every: 'week', days: [1], times: 8 }, { every: 'week', days: [1, 4], until: '2027-06-30' },
      { every: 'week', days: [1, 2, 3, 4, 5], times: 20 }, { every: 'day', step: 3, from: 'done' }, { every: 'month', day: 5, times: 24 },
      { every: 'week', days: [6], step: 2, times: 6 }, { every: 'month', day: 12, step: 12, month: 3, times: 3 }
    ];
    rules.forEach(rule => {
      const text = 'Prova ' + repeat.label(rule, TODAY).toLowerCase();
      const said = nlp.parseTaskText(text, NOW, {});
      assertEqual([said.title, said.repeat && repeat.label(said.repeat, TODAY)], ['Prova', repeat.label(rule, TODAY)], text);
    });
  });

  test('Ripetizioni che finiscono: la riga sotto la frase dice la fine', () => {
    const said = PH.parse('antibiotico alle 8 per 7 giorni', NOW, { today: TODAY, lists: [] });
    assertEqual(PH.summary(said, { today: TODAY, lists: [], untimed: '' }).replace(/\u00a0/g, ' '), 'Capito: Domani · ogni giorno, fino al 5 novembre · alle 08:00');
  });

  test('Ripetizioni che finiscono: nessuna frase finisce prima di cominciare, e almeno una volta torna', () => {
    phrases.forEach(text => {
      const { date, repeat: rule } = nlp.parseTaskText(text, NOW, { lists: LISTS });
      if (!rule || !(rule.until || rule.times)) return;
      assert(!rule.until || rule.until > date, '«' + text + '» finisce il ' + rule.until);
      assert(repeat.afterDone(rule, date, date), '«' + text + '» torna almeno una volta');
      assertEqual(repeat.clean(rule), rule, '«' + text + '»: una regola valida');
    });
  });
})();
