/*
 * Test di js/nlp.js, le frasi come si dicono (P-011, passo 11.1; specifica in docs/linguaggio-naturale.md): ogni riga è una frase
 * con quello che Aura ne capisce. "Adesso" è fisso: giovedì 29/10/2026 alle 9:00 (ora locale). Le frasi nuove si aggiungono qui.
 */
(function () {
  'use strict';

  const { test, assert, assertEqual } = window.AuraTest;
  const { nlp, repeat, utils } = window.Aura;

  const NOW = new Date(2026, 9, 29, 9, 0);
  const TODAY = '2026-10-29';

  /** «30/10», e «01/01/2027» se l'anno non è quello di adesso. */
  const dayText = iso => iso.slice(8) + '/' + iso.slice(5, 7) + (iso.slice(0, 4) === '2026' ? '' : '/' + iso.slice(0, 4));

  /** Che cosa si capisce di una frase: [titolo, giorno e ora], più i minuti e la ripetizione se ci sono. */
  function read(text, now = NOW) {
    const said = nlp.parseTaskText(text, now);
    return [said.title, [said.date && dayText(said.date), said.time].filter(Boolean).join(' ')]
      .concat(said.duration || [], said.repeat ? repeat.label(said.repeat) : []);
  }

  const phrases = []; // tutte le frasi delle tabelle, per le prove in fondo

  /** Una riga: [frase, titolo, giorno e ora, minuti, ripetizione]; gli ultimi due solo se ci sono. */
  function table(name, rows) {
    rows.forEach(([text]) => phrases.push(text));
    test('Frasi: ' + name, () => rows.forEach(([text, ...expected]) => assertEqual(read(text), expected, '«' + text + '»')));
  }

  table('gli esempi di P-011 per le ore', [
    ['dopodomani alle 8 e mezza treno', 'Treno', '31/10 08:30'],
    ['alle 5 e un quarto tè', 'Tè', '29/10 17:15'],
    ['alle sei meno dieci pillola', 'Pillola', '29/10 17:50'],
    ['alle otto e venti chiamare Sara', 'Chiamare Sara', '30/10 08:20'],
    ['alle diciotto spesa', 'Spesa', '29/10 18:00'],
    ['a mezzogiorno e mezzo pranzo', 'Pranzo', '29/10 12:30'],
    ['tra un\'ora chiamare Luca', 'Chiamare Luca', '29/10 10:00'],
    ['fra mezz\'ora spegnere il forno', 'Spegnere il forno', '29/10 09:30'],
    ['tra 20 minuti riunione', 'Riunione', '29/10 09:20'],
    ['dalle 15 alle 16:30 riunione', 'Riunione', '29/10 15:00', 90],
    ['domani 14:30 call', 'Call', '30/10 14:30'],
    ['domani h 10 visita', 'Visita', '30/10 10:00'],
    ['venerdì sera alle 9 pizza', 'Pizza', '30/10 21:00'],
    ['ogni mattina alle 7 meditare', 'Meditare', '30/10 07:00', 'Ogni giorno'],
  ]);

  table('le ore, in tutti i modi in cui si dicono', [
    ['alle 8 meno un quarto treno', 'Treno', '30/10 07:45'],
    ['alle 8 meno 5 treno', 'Treno', '30/10 07:55'],
    ['alle 8 e 5 treno', 'Treno', '30/10 08:05'],
    ['alle 14 e 30 treno', 'Treno', '29/10 14:30'],
    ['alle quindici e quarantacinque treno', 'Treno', '29/10 15:45'],
    ['alle otto e ventitré treno', 'Treno', '30/10 08:23'],
    ['alle 8 e due minuti treno', 'Treno', '30/10 08:02'],
    ['alle 8 e due amici', 'Due amici', '30/10 08:00'],
    ['alle ventuno e trenta film', 'Film', '29/10 21:30'],
    ['venerdì alle tre e un quarto dal notaio', 'Notaio', '30/10 15:15'],
    ['a mezzanotte e mezza partenza', 'Partenza', '30/10 00:30'],
    ['all\'una e mezza pranzo', 'Pranzo', '29/10 13:30'],
    ['all\'1:30 pranzo', 'Pranzo', '29/10 13:30'],
    ['alle una pranzo', 'Pranzo', '29/10 13:00'],
    ['le 8 e mezza yoga', 'Yoga', '30/10 08:30'],
    ['le 3 del pomeriggio visita', 'Visita', '29/10 15:00'],
    ['domani alle 1830 visita', 'Visita', '30/10 18:30'],
    ['domani h10 visita', 'Visita', '30/10 10:00'],
    ['domani h. 10:30 visita', 'Visita', '30/10 10:30'],
    ['domani alle ore 9 visita', 'Visita', '30/10 09:00'],
    ['il 15 ore 9 visita', 'Visita', '15/11 09:00'],
    ['1/12/2026 ore 9 visita', 'Visita', '01/12 09:00'],
    ['dentista domani 10:00', 'Dentista', '30/10 10:00'],
    ['14.30 call con il team', 'Call con il team', '29/10 14:30'],
    ['domani 14.30 call', 'Call', '30/10 14:30'],
    ['lunedì 9.15 dentista', 'Dentista', '02/11 09:15'],
    ['alle 9 di domani dentista', 'Dentista', '30/10 09:00'],
    ['alle 9 in punto riunione', 'Riunione', '30/10 09:00'],
    ['alle 9 circa riunione', 'Riunione', '30/10 09:00'],
    ['verso le 9 colazione', 'Colazione', '30/10 09:00'],
    ['intorno alle 18 spesa', 'Spesa', '29/10 18:00'],
    ['dopo le 18 chiamare Anna', 'Chiamare Anna', '29/10 18:00'],
    ['entro le 18 spedire il pacco', 'Spedire il pacco', '29/10 18:00'],
    ['entro un\'ora rispondere a Paolo', 'Rispondere a Paolo', '29/10 10:00'],
    ['tra un\'ora e mezza partenza', 'Partenza', '29/10 10:30'],
    ['tra due ore e un quarto bucato', 'Bucato', '29/10 11:15'],
    ['tra 1h30 bucato', 'Bucato', '29/10 10:30'],
    ['tra un paio d\'ore bucato', 'Bucato', '29/10 11:00'],
    ['tra tre quarti d\'ora bucato', 'Bucato', '29/10 09:45'],
    ['tra 24 ore richiamare', 'Richiamare', '30/10 09:00'],
    ['domani alle 07:30 corsa', 'Corsa', '30/10 07:30'],
    ['domani alle 7:30 corsa', 'Corsa', '30/10 19:30'],
    ['domani alle 0:30 partenza', 'Partenza', '30/10 00:30'],
  ]);

  table('da quando a quando', [
    ['riunione dalle 9:30 alle 11', 'Riunione', '29/10 09:30', 90],
    ['riunione dalle 9 alle 5', 'Riunione', '30/10 09:00', 480],
    ['palestra dalle 7 alle 8', 'Palestra', '29/10 19:00', 60],
    ['turno dalle 22 alle 6', 'Turno', '29/10 22:00', 480],
    ['turno dalle 7 alle 15', 'Turno', '30/10 07:00', 480],
    ['corso dalle 7 alle 12', 'Corso', '30/10 07:00', 300],
    ['lezione dalle 9 alle 11 di sera', 'Lezione', '29/10 21:00', 120],
    ['lezione dalle 3 alle 5 di mattina', 'Lezione', '30/10 03:00', 120],
    ['corso dalle 10 alle 2 del pomeriggio', 'Corso', '29/10 10:00', 240],
    ['corso dalle 10 di mattina alle 2 del pomeriggio', 'Corso', '29/10 10:00', 240],
    ['pranzo dalle 12 alle 14', 'Pranzo', '29/10 12:00', 120],
    ['pranzo da mezzogiorno alle 2', 'Pranzo', '29/10 12:00', 120],
    ['pranzo dalle 11 all\'una', 'Pranzo', '29/10 11:00', 120],
    ['pranzo dall\'una alle 3', 'Pranzo', '29/10 13:00', 120],
    ['tra le 3 e le 4 passa il corriere', 'Passa il corriere', '29/10 15:00', 60],
    ['ore 15-17 lezione', 'Lezione', '29/10 15:00', 120],
    ['domani 15:00-16:30 call', 'Call', '30/10 15:00', 90],
    ['domani 14.30-16.00 call', 'Call', '30/10 14:30', 90],
    ['domani sera dalle 9 alle 11 film', 'Film', '30/10 21:00', 120],
    ['lezione di inglese ogni martedì dalle 18 alle 19:30', 'Lezione di inglese', '03/11 18:00', 90, 'Ogni martedì'],
  ]);

  table('le parti del giorno', [
    ['domani mattina chiamare il medico', 'Chiamare il medico', '30/10 09:00'],
    ['domattina chiamare il medico', 'Chiamare il medico', '30/10 09:00'],
    ['domani pomeriggio spesa', 'Spesa', '30/10 15:00'],
    ['domani sera palestra', 'Palestra', '30/10 20:00'],
    ['domani mattina presto corsa', 'Corsa', '30/10 07:00'],
    ['domani in tarda mattinata riunione', 'Riunione', '30/10 11:00'],
    ['domani nel primo pomeriggio dentista', 'Dentista', '30/10 14:00'],
    ['domani nel tardo pomeriggio palestra', 'Palestra', '30/10 18:00'],
    ['sabato in tarda serata lavatrice', 'Lavatrice', '31/10 22:00'],
    ['nel pomeriggio chiamare Marco', 'Chiamare Marco', '29/10 15:00'],
    ['chiamare Marco nel pomeriggio', 'Chiamare Marco', '29/10 15:00'],
    ['in serata lavatrice', 'Lavatrice', '29/10 20:00'],
    ['la sera leggere', 'Leggere', '29/10 20:00'],
    ['di sera leggere un libro', 'Leggere un libro', '29/10 20:00'],
    ['leggere di sera', 'Leggere', '29/10 20:00'],
    ['la mattina presto correre', 'Correre', '30/10 07:00'],
    ['stasera lavatrice', 'Lavatrice', '29/10 20:00'],
    ['stasera tardi lavatrice', 'Lavatrice', '29/10 22:00'],
    ['stamattina spesa', 'Spesa', '29/10'],
    ['stanotte partenza', 'Partenza', '29/10 23:00'],
    ['sabato mattina mercato', 'Mercato', '31/10 09:00'],
    ['domani sera di corsa in stazione', 'Corsa in stazione', '30/10 20:00'],
    ['la mattina del 23 portare la macchina', 'Portare la macchina', '23/11 09:00'],
    ['il 23 sera partita', 'Partita', '23/11 20:00'],
    ['la sera di sabato partita', 'Partita', '31/10 20:00'],
    ['prenotare il ristorante per sabato sera', 'Prenotare il ristorante', '31/10 20:00'],
    ['domani alle 8 sera riunione', 'Riunione', '30/10 20:00'],
    ['domani mattina alle 12 pranzo', 'Pranzo', '30/10 12:00'],
    ['alle 11 di notte partenza', 'Partenza', '29/10 23:00'],
    ['questo pomeriggio alle 4 merenda', 'Merenda', '29/10 16:00'],
    ['sveglia alle 7', 'Sveglia', '30/10 07:00'],
    ['sveglia alle 7 e un quarto', 'Sveglia', '30/10 07:15'],
    ['svegliare Luca alle 7', 'Svegliare Luca', '30/10 07:00'],
    ['colazione alle 7 con Luca', 'Colazione con Luca', '30/10 07:00'],
    ['cena alle 8', 'Cena', '29/10 20:00'],
    ['cena con Marta alle 9', 'Cena con Marta', '29/10 21:00'],
    ['a cena da Mario alle 8', 'Cena da Mario', '29/10 20:00'],
    ['cena dalle 8 alle 10', 'Cena', '29/10 20:00', 120],
    ['pizza alle 9', 'Pizza', '29/10 21:00'],
    ['aperitivo alle 7', 'Aperitivo', '29/10 19:00'],
    ['cinema alle 10', 'Cinema', '29/10 22:00'],
    ['teatro alle 9', 'Teatro', '29/10 21:00'],
    ['concerto alle 9', 'Concerto', '29/10 21:00'],
    ['andare a cena da Mario alle 8', 'Andare a cena da Mario', '29/10 20:00'],
    ['andare al cinema alle 10', 'Andare al cinema', '29/10 22:00'],
    ['due amici a cena alle 8', 'Due amici a cena', '29/10 20:00'],
    ['domani mattina concerto alle 10', 'Concerto', '30/10 10:00'],
  ]);

  table('la mezzanotte', [
    ['a mezzanotte partenza', 'Partenza', '30/10 00:00'],
    ['alle 24 partenza', 'Partenza', '30/10 00:00'],
    ['alle 12 di notte partenza', 'Partenza', '30/10 00:00'],
    ['oggi a mezzanotte partenza', 'Partenza', '30/10 00:00'],
    ['sabato a mezzanotte partenza', 'Partenza', '01/11 00:00'],
    ['31 dicembre a mezzanotte partenza', 'Partenza', '01/01/2027 00:00'],
    ['stasera a mezzanotte partenza', 'Partenza', '30/10 00:00'],
    ['stasera all\'una partenza', 'Partenza', '30/10 01:00'],
    ['stanotte alle 2 partenza', 'Partenza', '30/10 02:00'],
    ['sabato notte alle 2 partenza', 'Partenza', '01/11 02:00'],
    ['sabato alle 2 di notte partenza', 'Partenza', '31/10 02:00'],
    ['ogni venerdì a mezzanotte backup', 'Backup', '31/10 00:00', 'Ogni sabato'],
    ['ogni giorno a mezzanotte backup', 'Backup', '30/10 00:00', 'Ogni giorno'],
  ]);

  table('gli esempi di P-011 per i giorni', [
    ['sabato 14 festa', 'Festa', '14/11'],
    ['sabato 14 novembre festa', 'Festa', '14/11'],
    ['il primo gennaio brunch', 'Brunch', '01/01/2027'],
    ['l\'8 dicembre albero', 'Albero', '08/12'],
    ['il ventitré dicembre regali', 'Regali', '23/12'],
    ['la mattina del 23 analisi', 'Analisi', '23/11 09:00'],
    ['il 23 sera spesa', 'Spesa', '23/11 20:00'],
    ['a fine mese affitto', 'Affitto', '31/10'],
    ['a metà novembre tagliando', 'Tagliando', '15/11'],
    ['a fine gennaio bilancio', 'Bilancio', '31/01/2027'],
    ['nel weekend sistemare il garage', 'Sistemare il garage', '31/10'],
    ['la settimana prossima chiamare il commercialista', 'Chiamare il commercialista', '02/11'],
    ['venerdì della settimana prossima riunione', 'Riunione', '06/11'],
    ['il mese prossimo revisione', 'Revisione', '01/11'],
    ['tra due mesi visita', 'Visita', '29/12'],
    ['a Natale pranzo dai miei', 'Pranzo dai miei', '25/12'],
    ['la vigilia di Natale cenone', 'Cenone', '24/12'],
    ['a Capodanno brindisi', 'Brindisi', '01/01/2027'],
    ['a Pasqua uovo', 'Uovo', '28/03/2027'],
    ['lunedì prossimo riunione', 'Riunione', '02/11'],
  ]);

  table('i giorni, in tutti i modi in cui si dicono', [
    ['dopo domani mare', 'Mare', '31/10'],
    ['domani: dentista', 'Dentista', '30/10'],
    ['dentista (domani alle 10)', 'Dentista', '30/10 10:00'],
    ['domani venerdì riunione', 'Riunione', '30/10'],
    ['oggi, giovedì 29 ottobre, riunione', 'Riunione', '29/10'],
    ['venerdì 13 novembre 2026 alle 21 film', 'Film', '13/11 21:00'],
    ['martedì 10 novembre ore 17 riunione genitori', 'Riunione genitori', '10/11 17:00'],
    ['mar 3 nov visita', 'Visita', '03/11'],
    ['sab 14 festa', 'Festa', '14/11'],
    ['primo maggio gita', 'Gita', '01/05/2027'],
    ['1° maggio gita', 'Gita', '01/05/2027'],
    ['15 nov scadenza', 'Scadenza', '15/11'],
    ['15.11.2026 scadenza', 'Scadenza', '15/11'],
    ['2026-12-01 scadenza', 'Scadenza', '01/12'],
    ['l\'11 riunione', 'Riunione', '11/11'],
    ['il 31 affitto', 'Affitto', '31/10'],
    ['dal 15 dieta', 'Dieta', '15/11'],
    ['pagare l\'affitto il primo', 'Pagare l\'affitto', '01/11'],
    ['il primo pagare l\'affitto', 'Pagare l\'affitto', '01/11'],
    ['il 15 del mese prossimo visita', 'Visita', '15/11'],
    ['esame il quindici', 'Esame', '15/11'],
    ['entro fine mese affitto', 'Affitto', '31/10'],
    ['a metà mese tagliando', 'Tagliando', '15/11'],
    ['a inizio dicembre regali', 'Regali', '01/12'],
    ['a fine anno bilancio', 'Bilancio', '31/12'],
    ['alla fine del mese prossimo bilancio', 'Bilancio', '30/11'],
    ['a metà ottobre bilancio', 'Bilancio', '15/10/2027'],
    ['il prossimo weekend mare', 'Mare', '07/11'],
    ['nel fine settimana mare', 'Mare', '31/10'],
    ['entro il weekend spesa', 'Spesa', '01/11'],
    ['entro la settimana prossima chiamare Anna', 'Chiamare Anna', '08/11'],
    ['la settimana prossima venerdì riunione', 'Riunione', '06/11'],
    ['venerdì prossimo riunione', 'Riunione', '06/11'],
    ['giovedì prossimo riunione', 'Riunione', '05/11'],
    ['domenica prossima pranzo', 'Pranzo', '08/11'],
    ['il prossimo lunedì riunione', 'Riunione', '02/11'],
    ['lunedì che viene riunione', 'Riunione', '02/11'],
    ['questo sabato mercato', 'Mercato', '31/10'],
    ['l\'anno prossimo passaporto', 'Passaporto', '01/01/2027'],
    ['tra un mese visita', 'Visita', '29/11'],
    ['tra un anno visita', 'Visita', '29/10/2027'],
    ['entro 3 giorni pagare', 'Pagare', '01/11'],
    ['tra 10 giorni visita', 'Visita', '08/11'],
    ['fare il tagliando a gennaio', 'Fare il tagliando', '01/01/2027'],
    ['revisione auto entro marzo', 'Revisione auto', '31/03/2027'],
    ['a Pasquetta gita', 'Gita', '29/03/2027'],
    ['il lunedì di Pasqua gita', 'Gita', '29/03/2027'],
    ['all\'Epifania calza', 'Calza', '06/01/2027'],
    ['il giorno di Natale messa', 'Messa', '25/12'],
    ['la notte di Capodanno festa', 'Festa', '31/12 23:00'],
    ['entro Natale regali', 'Regali', '25/12'],
    ['prima di venerdì consegnare', 'Consegnare', '29/10'],
    ['consegnare prima del 15', 'Consegnare', '14/11'],
    ['dopo il 15 chiamare', 'Chiamare', '16/11'],
    ['dopo il weekend chiamare', 'Chiamare', '02/11'],
    ['da lunedì dieta', 'Dieta', '02/11'],
    ['entro domani chiamare la banca', 'Chiamare la banca', '30/10'],
    ['in giornata chiamare la banca', 'Chiamare la banca', '29/10'],
    ['la riunione di lunedì', 'Riunione', '02/11'],
  ]);

  table('gli esempi di P-011 per le ripetizioni', [
    ['ogni lunedì mercoledì e venerdì palestra', 'Palestra', '30/10', 'Ogni lunedì, mercoledì e venerdì'],
    ['il martedì e il giovedì nuoto', 'Nuoto', '29/10', 'Ogni martedì e giovedì'],
    ['dal lunedì al venerdì stand-up', 'Stand-up', '29/10', 'Dal lunedì al venerdì'],
    ['nei giorni feriali report', 'Report', '29/10', 'Dal lunedì al venerdì'],
    ['tutti i giorni tranne la domenica palestra', 'Palestra', '29/10', 'Ogni lunedì, martedì, mercoledì, giovedì, venerdì e sabato'],
    ['ogni weekend pulizie', 'Pulizie', '31/10', 'Ogni sabato e domenica'],
    ['ogni mattina meditare', 'Meditare', '30/10 09:00', 'Ogni giorno'],
    ['tutte le sere leggere', 'Leggere', '29/10 20:00', 'Ogni giorno'],
    ['il 15 di ogni mese affitto', 'Affitto', '15/11', 'Ogni mese, il giorno 15'],
    ['ogni fine mese bilancio', 'Bilancio', '31/10', 'Ogni mese, l\'ultimo giorno'],
    ['una volta alla settimana chiamare la nonna', 'Chiamare la nonna', '29/10', 'Ogni giovedì'],
  ]);

  table('le ripetizioni che ci sono già, dette in altri modi', [
    ['ogni lunedì e ogni giovedì palestra', 'Palestra', '29/10', 'Ogni lunedì e giovedì'],
    ['ogni lun/mer/ven palestra', 'Palestra', '30/10', 'Ogni lunedì, mercoledì e venerdì'],
    ['nuoto il lunedì, il mercoledì e il venerdì', 'Nuoto', '30/10', 'Ogni lunedì, mercoledì e venerdì'],
    ['di sabato e di domenica giardino', 'Giardino', '31/10', 'Ogni sabato e domenica'],
    ['dal lunedì al sabato apertura negozio', 'Apertura negozio', '29/10', 'Ogni lunedì, martedì, mercoledì, giovedì, venerdì e sabato'],
    ['dal venerdì alla domenica turno', 'Turno', '30/10', 'Ogni venerdì, sabato e domenica'],
    ['ogni giorno feriale sveglia alle 7', 'Sveglia', '30/10 07:00', 'Dal lunedì al venerdì'],
    ['tutti i giorni tranne il weekend report', 'Report', '29/10', 'Dal lunedì al venerdì'],
    ['ogni sera tranne il sabato leggere', 'Leggere', '29/10 20:00', 'Ogni lunedì, martedì, mercoledì, giovedì, venerdì e domenica'],
    ['tutti i lunedì e i giovedì calcetto', 'Calcetto', '29/10', 'Ogni lunedì e giovedì'],
    ['tutte le domeniche pranzo dai miei', 'Pranzo dai miei', '01/11', 'Ogni domenica'],
    ['tutti i pomeriggi alle 4 merenda', 'Merenda', '29/10 16:00', 'Ogni giorno'],
    ['ogni lunedì sera calcetto', 'Calcetto', '02/11 20:00', 'Ogni lunedì'],
    ['ogni lunedì e giovedì sera alle 9 calcetto', 'Calcetto', '29/10 21:00', 'Ogni lunedì e giovedì'],
    ['il lunedì palestra', 'Palestra', '02/11', 'Ogni lunedì'],
    ['palestra il lunedì alle 18', 'Palestra', '02/11 18:00', 'Ogni lunedì'],
    ['mercato il sabato mattina', 'Mercato', '31/10 09:00', 'Ogni sabato'],
    ['il primo di ogni mese affitto', 'Affitto', '01/11', 'Ogni mese, il giorno 1'],
    ['ogni 15 del mese affitto', 'Affitto', '15/11', 'Ogni mese, il giorno 15'],
    ['alla fine di ogni mese bilancio', 'Bilancio', '31/10', 'Ogni mese, l\'ultimo giorno'],
    ['l\'ultimo giorno di ogni mese bilancio', 'Bilancio', '31/10', 'Ogni mese, l\'ultimo giorno'],
    ['ogni mese a fine mese bilancio', 'Bilancio', '31/10', 'Ogni mese, l\'ultimo giorno'],
    ['tutti i mesi il 15 affitto', 'Affitto', '15/11', 'Ogni mese, il giorno 15'],
    ['una volta al mese pulire il filtro', 'Pulire il filtro', '29/10', 'Ogni mese, il giorno 29 (a febbraio l\'ultimo)'],
    ['leggere mezz\'ora al giorno', 'Leggere', '29/10', 30, 'Ogni giorno'],
    ['yoga un\'ora alla settimana', 'Yoga', '29/10', 60, 'Ogni giovedì'],
    ['ogni lunedì dal 15 novembre corso', 'Corso', '16/11', 'Ogni lunedì'],
    ['ogni venerdì dalle 18 alle 20 corso', 'Corso', '30/10 18:00', 120, 'Ogni venerdì'],
  ]);

  table('le durate, con le loro preposizioni', [
    ['corsa per 30 minuti al parco', 'Corsa al parco', '', 30],
    ['riunione di un\'ora con Paolo', 'Riunione con Paolo', '', 60],
    ['call di 15 minuti con Anna alle 12', 'Call con Anna', '29/10 12:00', 15],
    ['un\'ora di lezione di piano', 'Lezione di piano', '', 60],
    ['fare mezz\'ora di yoga', 'Fare yoga', '', 30],
    ['riunione 30 min di allineamento', 'Riunione di allineamento', '', 30],
    ['un\'oretta di giardino', 'Giardino', '', 60],
    ['studiare due ore e un quarto', 'Studiare', '', 135],
    ['studiare 2 ore 15 minuti', 'Studiare', '', 135],
    ['corsa 1,5 ore', 'Corsa', '', 90],
    ['corsa 45\' domani', 'Corsa', '30/10', 45],
    ['corsa 1h 30', 'Corsa', '', 90],
    ['riunione (30 min)', 'Riunione', '', 30],
    ['durata 30 min riunione', 'Riunione', '', 30],
    ['lavorare 12 ore domani', 'Lavorare 12 ore', '30/10'],
  ]);

  table('il titolo senza l\'inizio che si dice a un assistente', [
    ['ricordami di chiamare Luca', 'Chiamare Luca', ''],
    ['ricordami domani alle 9 di portare i documenti', 'Portare i documenti', '30/10 09:00'],
    ['ricordami alle 20 la pastiglia', 'Pastiglia', '29/10 20:00'],
    ['ricordami che domani ho il dentista', 'Dentista', '30/10'],
    ['ricordati di annaffiare', 'Annaffiare', ''],
    ['non dimenticare di comprare il latte', 'Comprare il latte', ''],
    ['devo comprare il pane', 'Comprare il pane', ''],
    ['devo ricordarmi di comprare il pane', 'Comprare il pane', ''],
    ['bisogna pagare la rata entro venerdì', 'Pagare la rata', '30/10'],
    ['domani ho il dentista', 'Dentista', '30/10'],
    ['domani c\'è l\'esame', 'Esame', '30/10'],
    ['venerdì ho appuntamento dal medico alle 9', 'Appuntamento dal medico', '30/10 09:00'],
    ['crea un promemoria per chiamare Luca', 'Chiamare Luca', ''],
    ['crea un promemoria domani alle 10 per chiamare Luca', 'Chiamare Luca', '30/10 10:00'],
    ['aggiungi un\'attività: comprare il pane', 'Comprare il pane', ''],
    ['aggiungi un appuntamento con Luca domani alle 10', 'Appuntamento con Luca', '30/10 10:00'],
    ['promemoria: pagare la bolletta', 'Pagare la bolletta', ''],
    ['per favore ricordami di chiamare Anna', 'Chiamare Anna', ''],
    ['ricordami di chiamare Anna, grazie', 'Chiamare Anna', ''],
    ['Aura, domani alle 10 dentista', 'Dentista', '30/10 10:00'],
    ['domani da Luca', 'Da Luca', '30/10'],
    ['domani con Marco', 'Con Marco', '30/10'],
    ['le 10 regole domani', 'Le 10 regole', '30/10'],
  ]);

  table('la punteggiatura rimasta sola se ne va, quella del titolo resta', [
    ['dentista domani alle 10.', 'Dentista', '30/10 10:00'],
    ['domani, dentista!', 'Dentista!', '30/10'],
    ['comprare il pane domani!', 'Comprare il pane', '30/10'],
    ['dove vado domani?', 'Dove vado', '30/10'],
    ['dentista domani, ore 10.', 'Dentista', '30/10 10:00'],
    ['dentista, domani, alle 10', 'Dentista', '30/10 10:00'],
    ['dentista / domani', 'Dentista', '30/10'],
    ['dentista - domani alle 10', 'Dentista', '30/10 10:00'],
    ['riunione (domani)', 'Riunione', '30/10'],
    ['riunione domani, con Paolo', 'Riunione, con Paolo', '30/10'],
    ['domani... dentista', 'Dentista', '30/10'],
    ['chiamare Luca (domani alle 10) per la cena', 'Chiamare Luca per la cena', '30/10 10:00'],
    ['comprare: pane, latte, uova domani', 'Comprare: pane, latte, uova', '30/10'],
  ]);

  table('quello che Aura non sa tenere resta nel titolo, intero', [
    ['lavoro fino alle 18', 'Lavoro fino alle 18', ''],
    ['aperto fino a venerdì', 'Aperto fino a venerdì', ''],
    ['ferie da lunedì a venerdì', 'Ferie da lunedì a venerdì', '02/11'],
    ['dal 15 al 20 gennaio ferie', 'Dal 15 al 20 gennaio ferie', '15/01/2027'],
    ['ferie dal 28 al 3 gennaio', 'Ferie dal 28 al 3 gennaio', '28/12'],
    ['ferie 15-20 gennaio', 'Ferie 15-20 gennaio', '15/01/2027'],
    ['viaggio a Roma dal 5 all\'8 dicembre', 'Viaggio a Roma dal 5 all\'8 dicembre', '05/12'],
    ['lunedì e giovedì palestra', 'Lunedì e giovedì palestra', '02/11'],
    ['Lunedì, Mercoledì e Venerdì palestra', 'Lunedì, Mercoledì e Venerdì palestra', '30/10'],
    ['tutto il weekend al mare', 'Tutto il weekend al mare', '31/10'],
    ['tutta la settimana prossima ferie', 'Tutta la settimana prossima ferie', '02/11'],
    ['sabato o domenica mare', 'Sabato o domenica mare', '31/10'],
    ['dalle 8 alle 20 mercatino', 'Dalle 8 alle 20 mercatino', '30/10 08:00'],
    ['pastiglia alle 8 e alle 20', 'Pastiglia alle 8 e alle 20', '30/10 08:00'],
    ['avvisami un\'ora prima dentista domani alle 10', 'Avvisami un\'ora prima dentista', '30/10 10:00'],
    ['ogni anno il 12 marzo compleanno', 'Ogni anno compleanno', '12/03/2027'],
    ['prendere il treno delle 8 e mezza', 'Prendere il treno delle 8 e mezza', '30/10 08:30'],
    ['chiamare Anna prima delle 10', 'Chiamare Anna prima delle 10', '29/10 10:00'],
    ['cena con Gio venerdì', 'Cena con Gio venerdì', '30/10'],
  ]);

  /* ---------- Quello che non deve cambiare ---------- */

  // Somigliano a un giorno, a un'ora, a una durata o a un comando, e non lo sono; oppure Aura non le sa tenere
  const SAME = [
    'bere acqua ogni 2 ore',
    'bere acqua ogni ora',
    'ogni mezz\'ora bere',
    'ogni due settimane pulire il filtro',
    'ogni due lunedì riunione',
    'un lunedì sì e uno no riunione',
    'un giorno sì e uno no vitamina',
    'ogni 6 mesi dentista',
    'ogni tanto chiamare la nonna',
    'ogni primo lunedì del mese riunione',
    'dare le medicine al gatto ogni 12 ore',
    '2 volte alla settimana corsa',
    'mezz\'ora prima di cena pastiglia',
    'un\'ora dopo pranzo pastiglia',
    'due ore fa telefonata',
    'lavoro fino alle 18 di domani',
    'aperto fino al 20 gennaio',
    'aperto fino a Natale',
    'fino a 30 minuti di pausa',
    'verbale di lunedì scorso',
    'ricorda a Marco il libro',
    'devo un caffè a Luca',
    'ho il raffreddore',
    'aggiungi zucchero alla lista',
    'metti in ordine la camera',
    'non dimenticare la torta',
    'Aura compleanno',
    'cena con Gio',
    'Luca, Gio e Dom a cena',
    'regalo per Gio',
    'le 10 regole',
    'le 3 foto da stampare',
    'il pane',
    'la spesa grande',
    'torta per 3-4 persone',
    'torta per 10-12 persone',
    'regalo per le 10 persone',
    'comprare 1/2 chilo di pane',
    'comprare 3/4 di litro di latte',
    'comprare 1,5 litri di latte',
    'comprare 5 m di tessuto',
    'assistenza 24/7',
    'corsa 5 km',
    'leggere pagina 15',
    'leggere il primo capitolo',
    'esercizi da 1 a 10',
    'capitoli 3-4',
    'al 3 piano',
    'pagare 14.30 euro',
    'sconto del 20%',
    'versione 3.5',
    'libro 1984',
    'volo 14 ore',
    'fattura del 10',
    'bolletta di gennaio',
    'i regali di Natale',
    'regali per Natale',
    'cena di Capodanno',
    'il venerdì santo processione',
    'corso di sera',
    'serata di gala',
    'la notte di San Lorenzo',
    'crema per la notte',
    'dopo pranzo riposo',
    'in pausa pranzo',
    'tra amici',
    'tra poco uscire',
    'mare',
    'numero 10'
  ];

  test('Frasi: quello che non è un giorno né un\'ora resta scritto com\'è, senza una parola in meno', () => {
    SAME.forEach(text => assertEqual(read(text), [utils.capitalize(text), ''], '«' + text + '»'));
  });

  /* ---------- Tutte le ore, tutti i giorni ---------- */

  const pad = n => String(n).padStart(2, '0');
  const MONTHS = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];
  const WEEKDAYS = ['domenica', 'lunedì', 'martedì', 'mercoledì', 'giovedì', 'venerdì', 'sabato'];
  const UNITS = ['', 'uno', 'due', 'tre', 'quattro', 'cinque', 'sei', 'sette', 'otto', 'nove', 'dieci', 'undici', 'dodici', 'tredici',
    'quattordici', 'quindici', 'sedici', 'diciassette', 'diciotto', 'diciannove'];
  const TENS = ['', '', 'venti', 'trenta', 'quaranta', 'cinquanta'];

  /** Un numero in lettere, da 1 a 59: «ventuno», «ventitré», «cinquantotto». */
  function inWords(n) {
    if (n < 20) return UNITS[n];
    const ten = TENS[Math.floor(n / 10)];
    const unit = n % 10;
    return (unit === 1 || unit === 8 ? ten.slice(0, -1) : ten) + (unit === 3 ? 'tré' : UNITS[unit]);
  }

  /** Ogni minuto del giorno: visit(ora, minuto, «09:05»). */
  function eachMinute(visit) {
    for (let i = 0; i < 24 * 60; i++) visit(Math.floor(i / 60), i % 60, pad(Math.floor(i / 60)) + ':' + pad(i % 60));
  }

  test('Frasi: ogni minuto del giorno in cifre, anche con «di notte», «di mattina», «del pomeriggio» e «di sera»', () => {
    eachMinute((h, m, time) => {
      const seen = ['Visita', '30/10 ' + time];
      assertEqual(read('domani alle ' + time + ' visita'), seen, time);
      assertEqual(read('visita domani ore ' + pad(h) + pad(m)), seen, pad(h) + pad(m));
      if (h === 0) return;
      const part = h < 6 ? 'di notte' : h < 12 ? 'di mattina' : h < 18 ? 'del pomeriggio' : 'di sera';
      const said = (h > 12 ? h - 12 : h) + ':' + pad(m) + ' ' + part;
      assertEqual(read('domani alle ' + said + ' visita'), seen, said);
    });
  });

  test('Frasi: ogni minuto del giorno in lettere; senza altro, dalle una alle sette è il pomeriggio', () => {
    eachMinute((h, m) => {
      if (h === 0) return;
      const minutes = m === 0 ? '' : m === 1 ? ' e un minuto' : ' e ' + inWords(m) + (m < 5 ? ' minuti' : '');
      const said = (h === 1 ? 'all\'una' : 'alle ' + inWords(h)) + minutes;
      assertEqual(read('domani ' + said + ' visita'), ['Visita', '30/10 ' + pad(h < 8 ? h + 12 : h) + ':' + pad(m)], said);
      if (h < 9 || m === 0 || m > 30) return;
      const less = 'alle ' + inWords(h) + ' meno ' + inWords(m) + ' minuti';
      assertEqual(read('domani ' + less + ' visita'), ['Visita', '30/10 ' + pad(h - 1) + ':' + pad(60 - m)], less);
    });
  });

  test('Frasi: ogni giorno dei prossimi dodici mesi, in tutte le forme', () => {
    for (let i = 0; i < 365; i++) {
      const iso = utils.addDays(TODAY, i);
      const [year, month, day] = iso.split('-').map(Number);
      const weekday = WEEKDAYS[utils.parseISODate(iso).getDay()];
      const name = MONTHS[month - 1];
      const forms = ['il ' + day + ' ' + name, day + ' ' + name, weekday + ' ' + day + ' ' + name, day + '/' + month, 'per il ' + pad(day) + '/' + pad(month),
        day + '/' + month + '/' + year, day + '.' + month + '.' + year, iso, weekday + ' ' + day + '/' + month,
        (day === 8 || day === 11 ? 'l\'' : 'il ') + (day === 1 ? 'primo' : inWords(day)) + ' ' + name + ' ' + year];
      if (i < 31) forms.push(weekday + ' ' + day, 'il ' + day);
      if (i > 0 && i < 8) forms.push(weekday, 'entro ' + weekday);
      if (i > 0 && i < 60) forms.push('tra ' + i + ' giorni');
      forms.forEach(form => {
        assertEqual(read(form + ' visita'), ['Visita', dayText(iso)], form + ' visita');
        assertEqual(read('visita ' + form), ['Visita', dayText(iso)], 'visita ' + form);
      });
    }
  });

  /* ---------- Come la si scrive non conta ---------- */

  test('Frasi: il giorno e l\'ora davanti, in mezzo o in fondo danno la stessa attività', () => {
    const titles = ['chiamare Luca', 'dentista', 'comprare il pane', 'pagare l\'affitto', 'riunione con Paolo', 'portare la macchina dal meccanico'];
    const whens = [['domani', 'alle 10', '30/10 10:00'], ['sabato', 'alle 9 e mezza', '31/10 09:30'], ['il 15 novembre', 'alle 18:45', '15/11 18:45'],
      ['venerdì prossimo', 'alle tre', '06/11 15:00'], ['dopodomani', 'a mezzogiorno', '31/10 12:00'], ['il 3', 'all\'una e un quarto', '03/11 13:15'],
      ['lunedì', 'alle 20 e 5', '02/11 20:05'], ['a Natale', 'alle otto meno dieci', '25/12 07:50'], ['tra una settimana', 'alle 8 di sera', '05/11 20:00']];
    titles.forEach(title => whens.forEach(([day, hour, when]) => {
      [[day, hour, title], [hour, day, title], [title, day, hour], [title, hour, day], [day, title, hour], [hour, title, day]].forEach(parts => {
        const text = parts.join(' ');
        assertEqual(read(text), [utils.capitalize(title), when], '«' + text + '»');
      });
    }));
  });

  test('Frasi: apostrofi tipografici, maiuscole, spazi in più e punto finale non cambiano quello che si capisce', () => {
    const names = /(?:^|[\s,/])(?:lun|mar|mer|gio|ven|sab|dom)(?![a-zì])/i; // «Gio» con la maiuscola è una persona
    phrases.concat(SAME).forEach(text => {
      const [title, ...rest] = read(text);
      assertEqual(read(text.replace(/'/g, '’')), [title.replace(/'/g, '’'), ...rest], text.replace(/'/g, '’'));
      assertEqual(read('  ' + text.replace(/ /g, '   ') + ' '), [title, ...rest], 'con tanti spazi: ' + text);
      const [dotted, ...same] = read(text + '.');
      assert(dotted === title || dotted === title + '.', text + '.: ' + dotted);
      assertEqual(same, rest, text + '.');
      if (!names.test(text)) assertEqual(read(text.toUpperCase()), [title.toUpperCase(), ...rest], text.toUpperCase());
    });
  });

  /* ---------- In altri momenti ---------- */

  test('Frasi: dette di notte, di pomeriggio, a fine mese o a fine anno', () => {
    const night = new Date(2026, 9, 30, 0, 30); // venerdì, mezz'ora dopo la mezzanotte
    assertEqual(read('stanotte alle 2 partenza', night), ['Partenza', '30/10 02:00']);
    assertEqual(read('stanotte partenza', night), ['Partenza', '30/10'], 'la notte è già cominciata: solo il giorno');
    assertEqual(read('stasera cinema', night), ['Cinema', '30/10 20:00']);
    assertEqual(read('domani alle 9 visita', night), ['Visita', '31/10 09:00']);
    assertEqual(read('alle 8 colazione', night), ['Colazione', '30/10 08:00']);
    assertEqual(read('a mezzanotte partenza', night), ['Partenza', '31/10 00:00'], 'la prossima');
    const afternoon = new Date(2026, 9, 29, 16, 0);
    assertEqual(read('oggi alle 9 visita', afternoon), ['Visita', '29/10 21:00'], 'le 9 di mattina sono passate');
    assertEqual(read('oggi alle 10:30 visita', afternoon), ['Visita', '29/10 22:30']);
    assertEqual(read('oggi alle 9 di mattina visita', afternoon), ['Visita', '29/10 09:00'], 'detta così resta com\'è');
    assertEqual(read('alle 3 visita', afternoon), ['Visita', '30/10 15:00'], 'senza giorno: la prossima volta');
    assertEqual(read('nel pomeriggio visita', afternoon), ['Visita', '29/10'], 'il pomeriggio è già cominciato: solo oggi');
    assertEqual(read('la mattina presto correre', afternoon), ['Correre', '30/10 07:00']);
    const lateEvening = new Date(2026, 11, 31, 23, 50);
    assertEqual(read('tra 20 minuti brindisi', lateEvening), ['Brindisi', '01/01/2027 00:10'], 'passa la mezzanotte, e l\'anno');
    assertEqual(read('domani brunch', lateEvening), ['Brunch', '01/01/2027']);
    assertEqual(read('a fine mese affitto', lateEvening), ['Affitto', '31/12']);
    assertEqual(read('tra un mese visita', lateEvening), ['Visita', '31/01/2027']);
    assertEqual(read('tra due mesi visita', lateEvening), ['Visita', '28/02/2027'], 'in un mese più corto è l\'ultimo giorno');
  });

  test('Frasi: nel weekend, il weekend e i giorni della settimana si contano da quello che è', () => {
    const at = day => new Date(2026, 9, day, 9, 0);
    const days = text => [26, 30, 31, 32].map(day => read(text, at(day))[1]); // lunedì 26, venerdì 30, sabato 31 ottobre, domenica 1
    assertEqual(days('nel weekend mare'), ['31/10', '31/10', '31/10', '01/11']);
    assertEqual(days('il prossimo weekend mare'), ['07/11', '07/11', '07/11', '07/11']);
    assertEqual(days('la settimana prossima mare'), ['02/11', '02/11', '02/11', '02/11']);
    assertEqual(days('domenica mare'), ['01/11', '01/11', '01/11', '08/11'], 'di domenica è la prossima');
    assertEqual(days('questa domenica mare'), ['01/11', '01/11', '01/11', '01/11'], 'ma «questa» è oggi');
    assertEqual(days('domenica prossima mare'), ['08/11', '08/11', '08/11', '08/11']);
    assertEqual(days('la prossima domenica mare'), ['01/11', '01/11', '08/11', '08/11'], 'la prima che arriva, ma non domani');
  });

  test('Frasi: al cambio dell\'ora «tra un\'ora» è un\'ora vera, e un\'ora detta resta quella', () => {
    [new Date(2026, 9, 25, 1, 30), new Date(2026, 9, 25, 2, 30), new Date(2027, 2, 28, 1, 30), new Date(2027, 2, 27, 23, 30)].forEach(now => {
      const later = new Date(now.getTime() + 60 * 60 * 1000);
      const said = nlp.parseTaskText('tra un\'ora pastiglia', now);
      assertEqual([said.title, said.date, said.time], ['Pastiglia', utils.todayISO(later), pad(later.getHours()) + ':' + pad(later.getMinutes())]);
    });
    assertEqual(read('domani alle 9 visita', new Date(2027, 2, 27, 12, 0)), ['Visita', '28/03/2027 09:00']);
  });

  test('Frasi: una lunghissima, o con la stessa parola ripetuta, si legge comunque', () => {
    ['a ', 'il ', 'lunedì ', 'alle 8 e ', 'ricordami ', 'tra ', 'ogni ', '10 ', 'd\'', 'dalle 9 ', 'la ', 'e, '].forEach(word => {
      const text = word.repeat(200);
      const said = nlp.parseTaskText(text, NOW);
      assert(said.title.length <= 300, 'si ferma a 300 caratteri: ' + word);
    });
    assertEqual(read('comprare ' + 'pane e latte, '.repeat(18) + 'domani alle 10').slice(1), ['30/10 10:00']);
    assertEqual([read(''), read('   '), read(null), read(undefined), read(42)], [['', ''], ['', ''], ['', ''], ['', ''], ['42', '']]);
  });
})();
