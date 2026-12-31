/*
 * Test di js/nlp.js, le frasi che dicono entro quando (P-021, passo 21.1; specifica in docs/linguaggio-naturale.md, parte
 * «Scadenza»): ogni riga è una frase con quello che Aura ne capisce. "Adesso" è fisso: giovedì 29/10/2026 alle 9:00 (ora locale).
 */
(function () {
  'use strict';

  const { test, assert, assertEqual } = window.AuraTest;
  const { nlp, tasks, reminders, repeat, utils } = window.Aura;

  const NOW = new Date(2026, 9, 29, 9, 0);
  const TODAY = '2026-10-29';
  const LISTS = ['Lavoro', 'Spesa'].map(name => ({ id: name, name }));

  /** «30/10», e «01/01/2027» se l'anno non è quello di adesso. */
  const dayText = iso => iso.slice(8) + '/' + iso.slice(5, 7) + (iso.slice(0, 4) === '2026' ? '' : '/' + iso.slice(0, 4));

  const parse = (text, now = NOW) => nlp.parseTaskText(text, now, { lists: LISTS });

  /** [titolo, giorno e ora, scadenza], più i minuti, la ripetizione, l'avviso e la lista se ci sono. */
  function read(text, now) {
    const said = parse(text, now);
    return [said.title, [said.date && dayText(said.date), said.time].filter(Boolean).join(' '), said.deadline ? dayText(said.deadline) : '']
      .concat(said.duration || [], said.repeat ? repeat.label(said.repeat) : [], said.alert && said.alert.lead !== tasks.NO_ALERT ? reminders.leadLabel(said.alert.lead) : [], said.list || []);
  }

  const phrases = []; // tutte le frasi delle tabelle, per le prove in fondo

  function table(name, rows) {
    rows.forEach(([text]) => phrases.push(text));
    test('Scadenze: ' + name, () => rows.forEach(([text, ...expected]) => assertEqual(read(text), expected, '«' + text + '»')));
  }

  /** Le stesse prove dette in un altro momento: [giorno di `now`, [frase, titolo, giorno, scadenza]…]. */
  function later(name, days) {
    test('Scadenze: ' + name, () => days.forEach(([now, ...rows]) => rows.forEach(([text, ...expected]) => (
      assertEqual(read(text, new Date(utils.parseISODate(now).setHours(9))), expected, now + ' «' + text + '»')))));
  }

  table('«entro» un giorno è la scadenza, e l\'attività resta senza data', [
    ['bolletta entro venerdì', 'Bolletta', '', '30/10'],
    ['consegnare la relazione entro venerdì', 'Consegnare la relazione', '', '30/10'],
    ['entro venerdì consegnare la relazione', 'Consegnare la relazione', '', '30/10'],
    ['bisogna pagare la rata entro venerdì', 'Pagare la rata', '', '30/10'],
    ['ricordami di pagare la rata entro venerdì', 'Pagare la rata', '', '30/10'],
    ['da pagare entro il 15', 'Da pagare', '', '15/11'],
    ['prenotare il volo entro lunedì 2 novembre', 'Prenotare il volo', '', '02/11'],
    ['prenotare il volo entro metà novembre', 'Prenotare il volo', '', '15/11'],
    ['entro due settimane consegna tesi', 'Consegna tesi', '', '12/11'],
    ['entro i prossimi 10 giorni prenotare', 'Prenotare', '', '08/11'],
    ['bolletta entro venerdì 20 min energia bassa', 'Bolletta', '', '30/10', 20],
    ['consegnare il report entro martedì nella lista lavoro', 'Consegnare il report', '', '03/11', 'Lavoro'],
    ['bolletta della luce entro il 20 45 euro', 'Bolletta della luce 45 euro', '', '20/11']
  ]);

  table('un periodo finisce con il suo ultimo giorno', [
    ['entro la settimana chiamare Anna', 'Chiamare Anna', '', '01/11'],
    ['chiamare Anna entro questa settimana', 'Chiamare Anna', '', '01/11'],
    ['chiamare Anna entro la fine della settimana', 'Chiamare Anna', '', '01/11'],
    ['entro la settimana prossima chiamare Anna', 'Chiamare Anna', '', '08/11'],
    ['entro il mese rinnovare l\'abbonamento', 'Rinnovare l\'abbonamento', '', '31/10'],
    ['entro la fine del mese pagare l\'affitto', 'Pagare l\'affitto', '', '31/10'],
    ['entro il mese prossimo rinnovare l\'abbonamento', 'Rinnovare l\'abbonamento', '', '30/11'],
    ['prenotare il volo entro novembre', 'Prenotare il volo', '', '30/11'],
    ['revisione auto entro marzo', 'Revisione auto', '', '31/03/2027'],
    ['entro l\'anno visita dal dentista', 'Visita dal dentista', '', '31/12'],
    ['entro fine anno visita dal dentista', 'Visita dal dentista', '', '31/12']
  ]);

  table('con un\'ora, quell\'ora è del giorno della scadenza', [
    ['bolletta entro venerdì alle 12', 'Bolletta', '30/10 12:00', '30/10'],
    ['bolletta entro le 12 di venerdì', 'Bolletta', '30/10 12:00', '30/10'],
    ['bolletta venerdì entro le 12', 'Bolletta', '30/10 12:00', '30/10'],
    ['consegna entro venerdì 14.30', 'Consegna', '30/10 14:30', '30/10'],
    ['bolletta entro venerdì sera', 'Bolletta', '30/10 20:00', '30/10'],
    ['bolletta entro domattina', 'Bolletta', '30/10 09:00', '30/10'],
    ['l\'offerta scade venerdì alle 18', 'L\'offerta', '30/10 18:00', '30/10'],
    ['da consegnare entro il 15 alle 18', 'Da consegnare', '15/11 18:00', '15/11'],
    ['bolletta entro venerdì, avvisami il giorno prima', 'Bolletta', '30/10 09:00', '30/10', 'un giorno prima'],
    ['entro mezzanotte di venerdì inviare il modulo', 'Inviare il modulo', '', '30/10'],
    ['inviare il modulo entro venerdì a mezzanotte', 'Inviare il modulo', '', '30/10']
  ]);

  table('entro oggi, o entro un\'ora, è oggi', [
    ['entro oggi pagare la multa', 'Pagare la multa', '29/10', ''],
    ['entro stasera chiamare Anna', 'Chiamare Anna', '29/10 20:00', ''],
    ['entro le 18 spedire il pacco', 'Spedire il pacco', '29/10 18:00', ''],
    ['entro un\'ora rispondere a Paolo', 'Rispondere a Paolo', '29/10 10:00', '']
  ]);

  table('«scade», «scadenza» e «non oltre»', [
    ['il passaporto scade il 3 marzo', 'Passaporto', '', '03/03/2027'],
    ['la patente scade il 3/3/2027', 'Patente', '', '03/03/2027'],
    ['la bolletta scade tra 10 giorni', 'Bolletta', '', '08/11'],
    ['la bolletta scade entro venerdì', 'Bolletta', '', '30/10'],
    ['scade venerdì la tessera', 'Tessera', '', '30/10'],
    ['scade il bollo auto il 31 gennaio', 'Bollo auto', '', '31/01/2027'],
    ['i punti scadono il 31 dicembre', 'Punti', '', '31/12'],
    ['il 15 scade l\'assicurazione', 'L\'assicurazione', '', '15/11'],
    ['domani scade il bollo', 'Bollo', '', '30/10'],
    ['a marzo scade il passaporto', 'Passaporto', '', '01/03/2027'],
    ['il passaporto scadrà a marzo', 'Passaporto', '', '01/03/2027'],
    ['usare lo yogurt che scade domani', 'Usare lo yogurt', '', '30/10'],
    ['bollo auto scadenza 31 gennaio', 'Bollo auto', '', '31/01/2027'],
    ['bollo auto in scadenza il 31 gennaio', 'Bollo auto', '', '31/01/2027'],
    ['offerta con scadenza domani', 'Offerta', '', '30/10'],
    ['iscrizione, scadenza 15/11', 'Iscrizione', '', '15/11'],
    ['data di scadenza: 15/11 iscrizione', 'Iscrizione', '', '15/11'],
    ['scadenza 15 novembre pagare IMU', 'Pagare IMU', '', '15/11'],
    ['la scadenza del bollo è il 31 gennaio', 'Scadenza del bollo', '', '31/01/2027'],
    ['inviare la domanda non oltre il 15 novembre', 'Inviare la domanda', '', '15/11'],
    ['entro e non oltre il 15 novembre inviare la domanda', 'Inviare la domanda', '', '15/11'],
    ['consegnare entro lunedì e non oltre', 'Consegnare', '', '02/11']
  ]);

  table('«al massimo» e «al più tardi», prima e dopo il giorno', [
    ['chiamare Luca al massimo venerdì', 'Chiamare Luca', '', '30/10'],
    ['chiamare Luca venerdì al massimo', 'Chiamare Luca', '', '30/10'],
    ['al massimo venerdì chiamare Luca', 'Chiamare Luca', '', '30/10'],
    ['consegnare la tesi al più tardi lunedì', 'Consegnare la tesi', '', '02/11'],
    ['bolletta per il 15 al massimo', 'Bolletta', '', '15/11'],
    ['pagare il bollo entro domani al massimo', 'Pagare il bollo', '', '30/10'],
    ['pagare il bollo entro venerdì massimo', 'Pagare il bollo', '', '30/10'],
    ['pagare il bollo entro massimo venerdì', 'Pagare il bollo', '', '30/10'],
    ['rispondere a Rossi al massimo tra 3 giorni', 'Rispondere a Rossi', '', '01/11'],
    ['rispondere a Rossi al massimo entro due settimane', 'Rispondere a Rossi', '', '12/11'],
    ['consegnare al massimo nel weekend', 'Consegnare', '', '01/11'],
    ['rinnovare la patente non più tardi di marzo', 'Rinnovare la patente', '', '31/03/2027'],
    ['comprare i regali non oltre Natale', 'Comprare i regali', '', '25/12'],
    ['spedire il pacco domani alle 18 al massimo', 'Spedire il pacco', '30/10 18:00', '30/10'],
    ['consegna il 20 gennaio al massimo entro le 12', 'Consegna', '20/01/2027 12:00', '20/01/2027'],
    // Di oggi è un'ora come le altre
    ['spedire il pacco al massimo alle 18', 'Spedire il pacco', '29/10 18:00', ''],
    ['spedire il pacco non più tardi delle 18:30', 'Spedire il pacco', '29/10 18:30', ''],
    ['finire tutto oggi al massimo', 'Finire tutto', '29/10', ''],
    // Di quanto dura, o di quante sono
    ['riunione venerdì un\'ora al massimo', 'Riunione', '30/10', '', 60],
    ['domani al massimo 30 minuti di corsa', 'Corsa', '30/10', '', 30],
    ['domani al massimo tre pagine di matematica', 'Al massimo tre pagine di matematica', '30/10', ''],
    // Massimo è anche un nome
    ['chiamare Massimo lunedì', 'Chiamare Massimo', '02/11', ''],
    ['regalo per Massimo entro venerdì', 'Regalo per Massimo', '', '30/10'],
    ['chiamare entro venerdì Massimo', 'Chiamare Massimo', '', '30/10']
  ]);

  table('«prima di» un giorno è entro quello che viene prima', [
    ['comprare i regali prima di Natale', 'Comprare i regali', '', '24/12'],
    ['comprare i regali prima del 20 dicembre', 'Comprare i regali', '', '19/12'],
    ['finire il libro prima di domenica', 'Finire il libro', '', '31/10'],
    ['prima di sabato lavare la macchina', 'Lavare la macchina', '', '30/10'],
    ['finire il libro prima di domani', 'Finire il libro', '29/10', ''],
    ['il giorno prima di Natale cena dai miei', 'Cena dai miei', '24/12', ''],
    ['cena dai miei il giorno prima di Natale', 'Cena dai miei', '24/12', ''],
    ['la sera prima di Natale messa', 'Messa', '24/12 20:00', ''],
    ['la settimana prima di Natale comprare i regali', 'Comprare i regali', '18/12', '']
  ]);

  later('un mese detto per nome è anche quello in corso', [
    ['2027-01-08',
      ['bolletta entro gennaio', 'Bolletta', '', '31/01/2027'],
      ['bolletta entro il mese di gennaio', 'Bolletta', '', '31/01/2027'],
      ['bolletta non oltre gennaio 2027', 'Bolletta', '', '31/01/2027'],
      ['bolletta entro febbraio', 'Bolletta', '', '28/02/2027'],
      ['bolletta entro dicembre', 'Bolletta', '', '31/12/2027'],
      ['il bollo scade a gennaio', 'Bollo', '', '31/01/2027'],
      ['il bollo scade a marzo', 'Bollo', '', '01/03/2027'],
      ['bollo scadenza gennaio', 'Bollo', '', '31/01/2027'],
      ['bollo, scadenza: marzo 2028', 'Bollo', '', '01/03/2028'],
      ['bollo prima di gennaio', 'Bollo', '', '31/12/2027'],
      ['bollo prima di febbraio', 'Bollo', '', '31/01/2027'],
      // Senza una scadenza: da oggi in poi
      ['dentista a gennaio', 'Dentista', '08/01/2027', ''],
      ['dentista nel mese di aprile', 'Dentista', '01/04/2027', ''],
      ['palestra ogni lunedì da gennaio', 'Palestra', '11/01/2027', '', 'Ogni lunedì'],
      ['chiamare Rossi dopo gennaio', 'Chiamare Rossi', '01/02/2027', ''],
      ['preparare il mese di gennaio', 'Preparare il mese di gennaio', '', ''],
      ['la bolletta del mese di gennaio', 'La bolletta del mese di gennaio', '', '']],
    ['2027-01-01', ['bolletta entro gennaio', 'Bolletta', '', '31/01/2027'], ['dentista a gennaio', 'Dentista', '01/01/2027', '']],
    // Sta per finire: «a gennaio» è quello dell'anno dopo, ma non per quello che scade
    ['2027-01-28', ['bolletta entro gennaio', 'Bolletta', '', '31/01/2027'], ['il bollo scade a gennaio', 'Bollo', '', '31/01/2027'],
      ['vacanza a gennaio', 'Vacanza', '01/01/2028', '']],
    ['2027-01-31', ['bolletta entro gennaio', 'Bolletta', '31/01/2027', '']],
    ['2027-01-09', ['il latte scade nel weekend', 'Latte', '', '10/01/2027'], ['il latte scade nel prossimo weekend', 'Latte', '', '16/01/2027']]
  ]);

  table('il giorno in cui la si fa e la scadenza, nella stessa frase', [
    ['domani comincio la relazione da consegnare entro venerdì 6 novembre', 'Comincio la relazione da consegnare', '30/10', '06/11'],
    ['lunedì studiare per l\'esame, finire entro venerdì', 'Studiare per l\'esame, finire', '02/11', '06/11'],
    ['chiamare tra un\'ora il notaio, entro venerdì', 'Chiamare il notaio', '29/10 10:00', '30/10'],
    // Il giorno di un'altra cosa resta nel titolo
    ['preparare la riunione di lunedì entro domenica', 'Preparare la riunione di lunedì', '', '01/11'],
    ['verifica di lunedì: studiare entro domenica', 'Verifica di lunedì: studiare', '', '01/11'],
    ['ferie dal 10 al 15 novembre, richiesta entro venerdì', 'Ferie dal 10 al 15 novembre, richiesta', '', '30/10']
  ]);

  table('una che si ripete ha già i suoi giorni: niente scadenza', [
    ['ogni mese pagare l\'affitto entro il 5', 'Pagare l\'affitto', '05/11', '', 'Ogni mese, il giorno 5'],
    ['ogni lunedì report entro le 12', 'Report', '02/11 12:00', '', 'Ogni lunedì']
  ]);

  table('altre cose, che non sono scadenze', [
    ['relazione per venerdì', 'Relazione', '30/10', ''],
    ['compiti per lunedì', 'Compiti', '02/11', ''],
    ['rientro venerdì', 'Rientro', '30/10', ''],
    ['prima di cena chiamare Luca', 'Prima di cena chiamare Luca', '', ''],
    ['la prima domenica di novembre gita', 'La prima domenica di novembre gita', '', ''],
    ['controllare la scadenza del latte venerdì', 'Controllare la scadenza del latte', '30/10', ''],
    ['controllare quando scade la tessera venerdì', 'Controllare quando scade la tessera', '30/10', ''],
    ['buttare quello che scade domani', 'Buttare quello che scade', '30/10', ''],
    ['la bolletta scaduta', 'La bolletta scaduta', '', ''],
    ['pagare la bolletta scaduta domani', 'Pagare la bolletta scaduta', '30/10', ''],
    ['scadenza venerdì', 'Scadenza', '30/10', ''],
    ['entro quando devo pagare la bolletta', 'Entro quando devo pagare la bolletta', '', '']
  ]);

  test('Scadenze: in ogni frase l\'ultimo giorno è da domani in poi, e il giorno in cui la si fa non viene dopo', () => {
    let found = 0;
    phrases.forEach(text => {
      const said = parse(text);
      if (!said.deadline) return;
      found += 1;
      assert(said.deadline > TODAY, '«' + text + '»: ' + said.deadline);
      assert(!said.date || said.date <= said.deadline, '«' + text + '»: ' + said.date + ' dopo ' + said.deadline);
      assert(!said.repeat, '«' + text + '» si ripete');
    });
    assert(found > 60, found + ' frasi con una scadenza');
  });

  test('Scadenze: «dateSaid» è del giorno in cui la si fa, non della scadenza', () => {
    const said = text => { const words = nlp.parseDetails(text, NOW, { lists: LISTS }); return [words.dateSaid, words.timeSaid]; };
    assertEqual([said('bolletta entro venerdì'), said('il passaporto scade il 3 marzo'), said('bolletta venerdì')], [[false, false], [false, false], [true, false]]);
    assertEqual(said('domani comincio la relazione, entro venerdì 6 novembre'), [true, false]);
  });

  test('Scadenze: un giorno scelto nell\'Agenda resta il giorno in cui la si fa', () => {
    const said = nlp.parseTaskText('relazione entro venerdì 6 novembre', NOW, { chosen: '2026-11-03' });
    assertEqual([said.title, said.deadline], ['Relazione', '2026-11-06']);
  });
})();
