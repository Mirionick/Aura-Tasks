/* Test di js/nlp.js. "Adesso" è sempre fisso: giovedì 29/10/2026 alle 9:00, così i risultati non cambiano col giorno. */
(function () {
  'use strict';

  const { test, assertEqual } = window.AuraTest;
  const { nlp } = window.Aura;

  const NOW = new Date(2026, 9, 29, 9, 0);
  const parse = text => nlp.parseTaskText(text, NOW);
  // Solo i campi indicati, per confronti brevi
  const pick = (text, keys) => { const r = parse(text); return keys.map(k => r[k]); };

  /* ---------- Esempi della tabella di docs/linguaggio-naturale.md ---------- */

  test('nlp: gli esempi di docs/linguaggio-naturale.md', () => {
    assertEqual(parse('domani chiamare il dentista 10 min'), { title: 'Chiamare il dentista', duration: 10, energy: null, date: '2026-10-30', time: null, repeat: null, deadline: null, alert: null, list: null });
    assertEqual(parse('palestra 1h energia alta venerdì'), { title: 'Palestra', duration: 60, energy: 'high', date: '2026-10-30', time: null, repeat: null, deadline: null, alert: null, list: null });
    assertEqual(parse('rispondere alle email mezz\'ora facile'), { title: 'Rispondere alle email', duration: 30, energy: 'low', date: null, time: null, repeat: null, deadline: null, alert: null, list: null });
    assertEqual(parse('studiare storia un\'ora e mezza il 15/11'), { title: 'Studiare storia', duration: 90, energy: null, date: '2026-11-15', time: null, repeat: null, deadline: null, alert: null, list: null });
    assertEqual(parse('comprare il pane'), { title: 'Comprare il pane', duration: null, energy: null, date: null, time: null, repeat: null, deadline: null, alert: null, list: null });
  });

  /* ---------- Orari ---------- */

  test('nlp: "domani alle 10 dentista"', () => {
    assertEqual(parse('domani alle 10 dentista'), { title: 'Dentista', duration: null, energy: null, date: '2026-10-30', time: '10:00', repeat: null, deadline: null, alert: null, list: null });
  });

  test('nlp: dalle 1 alle 7 senza "mattina" si intende il pomeriggio', () => {
    assertEqual(pick('domani alle 3', ['time']), ['15:00']);
    assertEqual(pick('domani alle 5', ['time']), ['17:00']);
    assertEqual(pick('domani alle 7', ['time']), ['19:00']);
    assertEqual(pick('domani alle 3:30', ['time']), ['15:30']);
    assertEqual(pick('domani all\'una pranzo', ['time', 'title']), ['13:00', 'Pranzo']);
    assertEqual(pick('domani alle 5 di mattina', ['time']), ['05:00']);
    assertEqual(pick('domani alle 8', ['time']), ['08:00'], 'dalle 8 in poi l\'ora resta com\'è');
    assertEqual(pick('domani alle 15:30', ['time']), ['15:30']);
  });

  test('nlp: altre forme dell\'orario', () => {
    assertEqual(pick('cena alle 8 di sera', ['time', 'title']), ['20:00', 'Cena']);
    assertEqual(pick('riunione ore 15:30', ['time', 'title']), ['15:30', 'Riunione']);
    assertEqual(pick('chiamata alle 10.30', ['time']), ['10:30']);
    assertEqual(pick('pranzo a mezzogiorno', ['time', 'title']), ['12:00', 'Pranzo']);
    assertEqual(pick('stasera alle 9 cinema', ['date', 'time', 'title']), ['2026-10-29', '21:00', 'Cinema']);
    assertEqual(pick('appuntamento alle 3 del pomeriggio', ['time']), ['15:00']);
  });

  test('nlp: solo l\'ora → oggi, oppure domani se è già passata', () => {
    assertEqual(pick('alle 3 dentista', ['date', 'time']), ['2026-10-29', '15:00'], 'le 15 di oggi devono ancora arrivare');
    assertEqual(pick('colazione alle 8:30', ['date', 'time']), ['2026-10-30', '08:30'], 'le 8:30 sono già passate');
    assertEqual(pick('alle 9 caffè', ['date']), ['2026-10-30'], 'proprio adesso: conta come passata');
  });

  test('nlp: un orario impossibile resta nel titolo', () => {
    assertEqual(pick('evento alle 25', ['time', 'title']), [null, 'Evento alle 25']);
  });

  /* ---------- Durate ---------- */

  test('nlp: durate in tutte le forme', () => {
    const d = text => parse(text).duration;
    assertEqual([d('corsa 30m'), d('corsa 30 minuti'), d('corsa 1 ora'), d('corsa 2 ore'), d('corsa 1h30')], [30, 30, 60, 120, 90]);
    assertEqual([d('corsa un\'ora'), d('corsa 1 ora e mezza'), d('corsa un quarto d\'ora'), d('corsa tre quarti d\'ora'), d('corsa dieci minuti')], [60, 90, 15, 45, 10]);
  });

  test('nlp: un numero che fa parte del titolo non è una durata', () => {
    assertEqual(parse('leggere 2 capitoli'), { title: 'Leggere 2 capitoli', duration: null, energy: null, date: null, time: null, repeat: null, deadline: null, alert: null, list: null });
  });

  test('nlp: con più durate vale la prima', () => {
    assertEqual(pick('corsa 20 min poi stretching 10 min', ['duration']), [20]);
  });

  test('nlp: orario e durata insieme non si confondono', () => {
    assertEqual(pick('domani alle 10 dentista 30 min', ['time', 'duration', 'title']), ['10:00', 30, 'Dentista']);
  });

  /* ---------- Date ---------- */

  test('nlp: oggi, domani, dopodomani e "tra"', () => {
    const d = text => parse(text).date;
    assertEqual([d('x oggi'), d('x domani'), d('x dopodomani'), d('x tra 3 giorni'), d('x fra una settimana')],
      ['2026-10-29', '2026-10-30', '2026-10-31', '2026-11-01', '2026-11-05']);
  });

  test('nlp: giorni della settimana (sempre il prossimo, escluso oggi)', () => {
    const d = text => parse(text).date;
    assertEqual([d('x giovedì'), d('x lunedi'), d('x lun'), d('x venerdì prossimo')], ['2026-11-05', '2026-11-02', '2026-11-02', '2026-11-06']);
  });

  test('nlp: date con numeri e mesi', () => {
    const d = text => parse(text).date;
    assertEqual([d('x il 15'), d('x il 29'), d('x il 5'), d('x 15 novembre'), d('x 15-11-2026'), d('x 3/1')],
      ['2026-11-15', '2026-10-29', '2026-11-05', '2026-11-15', '2026-11-15', '2027-01-03']);
  });

  test('nlp: date impossibili e anni bisestili', () => {
    assertEqual(pick('x 31/02', ['date', 'title']), [null, 'X 31/02'], '31 febbraio: resta nel titolo');
    assertEqual(pick('x 29/02/2028', ['date']), ['2028-02-29']);
    assertEqual(pick('x 29/02', ['date']), ['2028-02-29'], 'il prossimo 29 febbraio');
  });

  /* ---------- Energia e titolo ---------- */

  test('nlp: energia da parole', () => {
    const e = text => parse(text).energy;
    assertEqual([e('x energia bassa'), e('x energia media'), e('x leggera'), e('x impegnativa'), e('x concentrazione')], ['low', 'medium', 'low', 'high', 'high']);
  });

  test('nlp: testo vuoto e accenti nel titolo', () => {
    assertEqual(parse(''), { title: '', duration: null, energy: null, date: null, time: null, repeat: null, deadline: null, alert: null, list: null });
    assertEqual(parse('   '), { title: '', duration: null, energy: null, date: null, time: null, repeat: null, deadline: null, alert: null, list: null });
    assertEqual(pick('comprare caffè e però domani', ['title', 'date']), ['Comprare caffè e però', '2026-10-30']);
    assertEqual(pick('Città: prenotare hôtel venerdì', ['title']), ['Città: prenotare hôtel']);
  });

  /* ---------- Ripetizioni (P-005, passo 5.1) ---------- */

  test('nlp: «ogni …» e «tutti i giorni» danno la regola; il primo giorno è il primo della regola da oggi', () => {
    // Adesso è giovedì 29/10/2026 alle 9:00.
    assertEqual(parse('palestra ogni lunedì e giovedì alle 18'),
      { title: 'Palestra', duration: null, energy: null, date: '2026-10-29', time: '18:00', repeat: { every: 'week', days: [1, 4] }, deadline: null, alert: null, list: null },
      'l\'esempio di P-005: oggi è giovedì e le 18 non sono passate');
    assertEqual(pick('meditare ogni giorno alle 7 di mattina', ['title', 'date', 'time', 'repeat']),
      ['Meditare', '2026-10-30', '07:00', { every: 'day' }], 'le 7 sono passate: da domani');
    assertEqual(pick('tutti i giorni leggere 20 min', ['title', 'duration', 'date', 'repeat']), ['Leggere', 20, '2026-10-29', { every: 'day' }]);
    assertEqual(pick('ogni lun, mer e ven corsa', ['title', 'date', 'repeat']), ['Corsa', '2026-10-30', { every: 'week', days: [1, 3, 5] }]);
    assertEqual(pick('ogni sabato e domenica giardino', ['title', 'date', 'repeat']), ['Giardino', '2026-10-31', { every: 'week', days: [6, 7] }]);
  });

  test('nlp: «ogni settimana» e «ogni mese» prendono il giorno dalla data della frase, o da oggi', () => {
    assertEqual(pick('ogni settimana spesa grande', ['title', 'date', 'repeat']), ['Spesa grande', '2026-10-29', { every: 'week', days: [4] }]);
    assertEqual(pick('pulizie ogni settimana venerdì', ['title', 'date', 'repeat']), ['Pulizie', '2026-10-30', { every: 'week', days: [5] }]);
    assertEqual(pick('pagare le bollette ogni mese il 15', ['title', 'date', 'repeat']), ['Pagare le bollette', '2026-11-15', { every: 'month', day: 15 }]);
    assertEqual(pick('ogni mese affitto', ['title', 'date', 'repeat']), ['Affitto', '2026-10-29', { every: 'month', day: 29 }]);
  });

  test('nlp: senza «ogni» non si ripete; «ogni tanto» resta nel titolo', () => {
    assertEqual(pick('lunedì palestra', ['date', 'repeat']), ['2026-11-02', null]);
    assertEqual(pick('ogni tanto chiamare la nonna', ['title', 'repeat']), ['Ogni tanto chiamare la nonna', null]);
    const details = nlp.parseDetails('ogni lunedì palestra', NOW);
    assertEqual([details.date, details.dateSaid, details.repeat], ['2026-11-02', false, { every: 'week', days: [1] }], 'il giorno della regola non è «detto»');
  });

  test('nlp.parseDetails: dice se la frase nomina il giorno e l\'ora, o se li hanno scelti le regole (per l\'assistente)', () => {
    const said = text => { const r = nlp.parseDetails(text, NOW); return [r.date, r.time, r.dateSaid, r.timeSaid]; };
    assertEqual(said('alle 3 dentista'), ['2026-10-29', '15:00', false, true], 'solo l\'ora: giorno calcolato, non detto');
    assertEqual(said('alle 8 colazione'), ['2026-10-30', '08:00', false, true], 'ora già passata: domani, non detto');
    assertEqual(said('domani alle 3 dentista'), ['2026-10-30', '15:00', true, true]);
    assertEqual(said('stasera alle 9 cena'), ['2026-10-29', '21:00', true, true], '«stasera» nomina oggi');
    assertEqual(said('tra un\'ora chiamare Luca'), ['2026-10-29', '10:00', true, true], 'contata da adesso: è detta');
    assertEqual(said('venerdì palestra'), ['2026-10-30', null, true, false]);
    assertEqual(said('domani mattina spesa'), ['2026-10-30', '09:00', true, false], 'una parte del giorno: le 9 le scelgono le regole');
    assertEqual(said('nel pomeriggio spesa'), ['2026-10-29', '15:00', false, false], 'nemmeno il giorno è detto');
    assertEqual(said('la settimana prossima dentista'), ['2026-11-02', null, false, false], 'un giorno largo: il lunedì lo scelgono le regole');
    assertEqual(said('nel weekend alle 10 mercato'), ['2026-10-31', '10:00', false, true]);
    assertEqual(said('comprare il pane'), [null, null, false, false]);
    const { dateSaid, timeSaid, ...rest } = nlp.parseDetails('domani alle 10 dentista 30 min', NOW);
    assertEqual(rest, parse('domani alle 10 dentista 30 min'), 'gli altri campi sono quelli di parseTaskText');
  });

  /* ---------- «Organizza la giornata» (P-008, passo 8.2) ---------- */

  test('nlp.organizeIntent: le frasi che aprono «Organizza la giornata», per il giorno detto o per oggi', () => {
    const day = text => { const r = nlp.organizeIntent(text, NOW); return r && r.date; };
    assertEqual(day('organizza la giornata'), '2026-10-29');
    assertEqual(day('Organizza la mia giornata!'), '2026-10-29');
    assertEqual(day('organizza'), '2026-10-29', 'il comando da solo: oggi');
    assertEqual(day('organizzami domani'), '2026-10-30');
    assertEqual(day('metti in fila le cose di oggi'), '2026-10-29');
    assertEqual(day('Aura, puoi organizzare la giornata di domani per favore?'), '2026-10-30');
    assertEqual(day('mi organizzi sabato?'), '2026-10-31');
    assertEqual(day('riorganizza la giornata'), '2026-10-29');
    assertEqual(day('pianifica dopodomani'), '2026-10-31');
    assertEqual(day('metti in ordine le attività di lunedì'), '2026-11-02');
    assertEqual(day('sistemami i miei impegni di domani'), '2026-10-30');
    assertEqual(day('organizza il resto della giornata'), '2026-10-29');
    assertEqual(day('organizza il 15/11'), '2026-11-15');
    assertEqual(day('organizza giovedì'), '2026-11-05', 'i giorni come per le attività: oggi è giovedì, «giovedì» è il prossimo');
    assertEqual(day('ORGANIZZA LA GIORNATA DI DOMANI'), '2026-10-30');
    assertEqual(day('domani organizzami la giornata'), '2026-10-30', 'il giorno anche prima del comando');
    assertEqual(day('  organizza    la   giornata  '), '2026-10-29', 'gli spazi in più non contano');
    assertEqual(day('Aura, per favore organizzami la giornata di domani, grazie'), '2026-10-30');
    assertEqual(day('riorganizza tutta la mia giornata'), '2026-10-29');
    assertEqual(day('pianifica il mio giorno'), '2026-10-29');
    assertEqual(day('organizza la giornata' + ' per favore'.repeat(9)), '2026-10-29', '120 caratteri: ancora un comando');
  });

  test('nlp.organizeIntent: con altro nella frase è un\'attività da aggiungere, non un piano', () => {
    const none = text => assertEqual(nlp.organizeIntent(text, NOW), null, text);
    none('organizza la festa di Marco');
    none('sistema la bici domani');
    none('metti in fila i libri');
    none('organizza oggi alle 10 la riunione');
    none('organizza la giornata dalle 9 alle 18');
    none('organizza oggi e domani');
    none('organizzazione della giornata');
    none('chiamare Luca per organizzare la cena');
    none('non organizzare la giornata');
    none('organizzami la giornata e la cena');
    none('organizza la giornata' + ' per favore'.repeat(10)); // 131 caratteri: una frase così lunga chiede altro
    none('');
    none(null);
    none(undefined);
  });
})();
