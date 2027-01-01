/*
 * Test di js/nlp.js, le frasi come si dicono (P-011, passi da 11.1 a 11.3, P-013, passo 13.3 per le liste, e P-015, passo 15.4
 * per chi non vuole avvisi; specifica in docs/linguaggio-naturale.md): ogni riga è una frase con quello che Aura ne capisce. "Adesso" è fisso: giovedì 29/10/2026 alle
 * 9:00 (ora locale). Le frasi nuove si aggiungono qui; quelle con una scadenza (P-021, passo 21.1), in tests/nlp-scadenze.test.js.
 */
(function () {
  'use strict';

  const { test, assert, assertEqual } = window.AuraTest;
  const { nlp, reminders, repeat, tasks, utils } = window.Aura;

  const NOW = new Date(2026, 9, 29, 9, 0);
  const TODAY = '2026-10-29';

  // Le liste di chi parla; l'id è il nome, così nelle righe si legge
  const listsOf = names => names.map(name => ({ id: name, name }));
  const LISTS = listsOf(['Casa', 'Lavoro', 'Spesa', 'Casa al mare', 'Università', 'Weekend', 'Corsi & esami', 'Libri 📚']);

  /** «30/10», e «01/01/2027» se l'anno non è quello di adesso. */
  const dayText = iso => iso.slice(8) + '/' + iso.slice(5, 7) + (iso.slice(0, 4) === '2026' ? '' : '/' + iso.slice(0, 4));

  /** L'avviso di una frase: «un'ora prima», «2 avvisi», «un giorno prima, 2 avvisi» o «nessuno». */
  const alertText = ({ lead, alerts }) => lead === tasks.NO_ALERT ? 'nessuno' :
    [lead === null ? '' : reminders.leadLabel(lead), alerts ? alerts + ' avvisi' : ''].filter(Boolean).join(', ');

  /** Che cosa si capisce di una frase: [titolo, giorno e ora], più la scadenza, i minuti, la ripetizione, l'avviso e la lista se ci sono. */
  function read(text, now = NOW, lists = LISTS) {
    const said = nlp.parseTaskText(text, now, { lists });
    return [said.title, [said.date && dayText(said.date), said.time].filter(Boolean).join(' ')]
      .concat(said.deadline ? 'entro ' + dayText(said.deadline) : [], said.duration || [], said.repeat ? repeat.label(said.repeat) : [], said.alert ? alertText(said.alert) : [], said.list ? 'lista ' + said.list : []);
  }

  const phrases = []; // tutte le frasi delle tabelle, per le prove in fondo

  /** Una riga: [frase, titolo, giorno e ora, scadenza, minuti, ripetizione, avviso, lista]; gli ultimi cinque solo se ci sono. */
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
    ['entro fine mese affitto', 'Affitto', '', 'entro 31/10'],
    ['a metà mese tagliando', 'Tagliando', '15/11'],
    ['a inizio dicembre regali', 'Regali', '01/12'],
    ['a fine anno bilancio', 'Bilancio', '31/12'],
    ['alla fine del mese prossimo bilancio', 'Bilancio', '30/11'],
    ['a metà ottobre bilancio', 'Bilancio', '15/10/2027'],
    ['il prossimo weekend mare', 'Mare', '07/11'],
    ['nel fine settimana mare', 'Mare', '31/10'],
    ['entro il weekend spesa', 'Spesa', '', 'entro 01/11'],
    ['entro la settimana prossima chiamare Anna', 'Chiamare Anna', '', 'entro 08/11'],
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
    ['entro 3 giorni pagare', 'Pagare', '', 'entro 01/11'],
    ['tra 10 giorni visita', 'Visita', '08/11'],
    ['fare il tagliando a gennaio', 'Fare il tagliando', '01/01/2027'],
    ['revisione auto entro marzo', 'Revisione auto', '', 'entro 31/03/2027'],
    ['a Pasquetta gita', 'Gita', '29/03/2027'],
    ['il lunedì di Pasqua gita', 'Gita', '29/03/2027'],
    ['all\'Epifania calza', 'Calza', '06/01/2027'],
    ['il giorno di Natale messa', 'Messa', '25/12'],
    ['la notte di Capodanno festa', 'Festa', '31/12 23:00'],
    ['entro Natale regali', 'Regali', '', 'entro 25/12'],
    ['prima di venerdì consegnare', 'Consegnare', '29/10'],
    ['consegnare prima del 15', 'Consegnare', '', 'entro 14/11'],
    ['dopo il 15 chiamare', 'Chiamare', '16/11'],
    ['dopo il weekend chiamare', 'Chiamare', '02/11'],
    ['da lunedì dieta', 'Dieta', '02/11'],
    ['entro domani chiamare la banca', 'Chiamare la banca', '', 'entro 30/10'],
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

  /* ---------- Ogni quanti (passo 11.2) ---------- */

  table('ogni quanti, gli esempi di P-011 per il passo 11.2', [
    ['ogni due settimane pulire il filtro', 'Pulire il filtro', '29/10', 'Ogni 2 settimane, il giovedì'],
    ['ogni 3 giorni innaffiare le piante', 'Innaffiare le piante', '29/10', 'Ogni 3 giorni'],
    ['un giorno sì e uno no vitamina', 'Vitamina', '29/10', 'Ogni 2 giorni'],
    ['a settimane alterne spazzatura', 'Spazzatura', '29/10', 'Ogni 2 settimane, il giovedì'],
    ['un lunedì sì e uno no riunione', 'Riunione', '02/11', 'Ogni 2 settimane, il lunedì'],
    ['ogni sei mesi dentista', 'Dentista', '29/10', 'Ogni 6 mesi, il giorno 29 (a febbraio l\'ultimo)'],
    ['ogni anno controllo caldaia', 'Controllo caldaia', '29/10', 'Ogni anno, il 29 ottobre'],
    ['ogni anno il 12 marzo compleanno di Luca', 'Compleanno di Luca', '12/03/2027', 'Ogni anno, il 12 marzo'],
    ['ogni 15 giorni cambiare le lenzuola', 'Cambiare le lenzuola', '29/10', 'Ogni 2 settimane, il giovedì'],
  ]);

  table('ogni quanti, negli altri modi in cui si dice', [
    ['una volta ogni due settimane bagno al cane', 'Bagno al cane', '29/10', 'Ogni 2 settimane, il giovedì'],
    ['tagliare l\'erba una volta ogni 10 giorni', 'Tagliare l\'erba', '29/10', 'Ogni 10 giorni'],
    ['ogni 14 giorni cambiare le lenzuola', 'Cambiare le lenzuola', '29/10', 'Ogni 14 giorni'],
    ['ogni 45 giorni taglio capelli', 'Taglio capelli', '29/10', 'Ogni 45 giorni'],
    ['ogni 1 giorno vitamina', 'Vitamina', '29/10', 'Ogni giorno'],
    ['ogni due mesi bolletta', 'Bolletta', '29/10', 'Ogni 2 mesi, il giorno 29 (a febbraio l\'ultimo)'],
    ['ogni trimestre report', 'Report', '29/10', 'Ogni 3 mesi, il giorno 29 (a febbraio l\'ultimo)'],
    ['ogni semestre bilancio', 'Bilancio', '29/10', 'Ogni 6 mesi, il giorno 29 (a febbraio l\'ultimo)'],
    ['ogni 18 mesi controllo', 'Controllo', '29/10', 'Ogni 18 mesi, il giorno 29 (a febbraio l\'ultimo)'],
    ['ogni 6 mesi dentista', 'Dentista', '29/10', 'Ogni 6 mesi, il giorno 29 (a febbraio l\'ultimo)'],
    ['ogni 12 mesi revisione', 'Revisione', '29/10', 'Ogni anno, il 29 ottobre'],
    ['ogni 24 mesi revisione', 'Revisione', '29/10', 'Ogni 2 anni, il 29 ottobre'],
    ['rinnovare la patente ogni 10 anni', 'Rinnovare la patente', '29/10', 'Ogni 10 anni, il 29 ottobre'],
    ['un giorno sì e un giorno no innaffiare', 'Innaffiare', '29/10', 'Ogni 2 giorni'],
    ['un giorno sì, uno no innaffiare', 'Innaffiare', '29/10', 'Ogni 2 giorni'],
    ['una settimana sì e l\'altra no spazzatura', 'Spazzatura', '29/10', 'Ogni 2 settimane, il giovedì'],
    ['innaffiare a giorni alterni', 'Innaffiare', '29/10', 'Ogni 2 giorni'],
    ['ogni altro giorno correre', 'Correre', '29/10', 'Ogni 2 giorni'],
    ['ogni altra settimana riunione', 'Riunione', '29/10', 'Ogni 2 settimane, il giovedì'],
    ['un mese sì e uno no bolletta', 'Bolletta', '29/10', 'Ogni 2 mesi, il giorno 29 (a febbraio l\'ultimo)'],
    ['una sera sì e una no camminare', 'Camminare', '29/10 20:00', 'Ogni 2 giorni'],
    ['ogni due giorni la sera innaffiare', 'Innaffiare', '29/10 20:00', 'Ogni 2 giorni'],
    ['un\'ora di inglese ogni due giorni', 'Inglese', '29/10', 60, 'Ogni 2 giorni'],
    ['ogni 3 giorni alle 21 lavatrice', 'Lavatrice', '29/10 21:00', 'Ogni 3 giorni'],
    ['ogni tre giorni da domani antibiotico', 'Antibiotico', '30/10', 'Ogni 3 giorni'],
    ['prendere 2 pastiglie ogni 3 giorni', 'Prendere 2 pastiglie', '29/10', 'Ogni 3 giorni'],
    ['fare benzina ogni 2 settimane circa', 'Fare benzina', '29/10', 'Ogni 2 settimane, il giovedì'],
    ['ogni giorno per 7 giorni antibiotico', 'Antibiotico', '29/10', 'Ogni giorno, fino al 4 novembre'], // P-021: tests/nlp-fine.test.js
    ['da lunedì per due settimane ferie', 'Per due settimane ferie', '02/11'],
  ]);

  table('ogni quanti, con i giorni della settimana', [
    ['ogni due lunedì riunione', 'Riunione', '02/11', 'Ogni 2 settimane, il lunedì'],
    ['ogni 2 sabati spesa grande', 'Spesa grande', '31/10', 'Ogni 2 settimane, il sabato'],
    ['una domenica sì e una no pranzo dai miei', 'Pranzo dai miei', '01/11', 'Ogni 2 settimane, la domenica'],
    ['a domeniche alterne pranzo', 'Pranzo', '01/11', 'Ogni 2 settimane, la domenica'],
    ['a sabati e domeniche alterni montagna', 'Montagna', '31/10', 'Ogni 2 settimane, il sabato e la domenica'],
    ['ogni due weekend dai nonni', 'Dai nonni', '31/10', 'Ogni 2 settimane, il sabato e la domenica'],
    ['un weekend sì e uno no dai nonni', 'Dai nonni', '31/10', 'Ogni 2 settimane, il sabato e la domenica'],
    ['ogni due settimane il lunedì riunione', 'Riunione', '02/11', 'Ogni 2 settimane, il lunedì'],
    ['ogni due settimane, lunedì riunione', 'Riunione', '02/11', 'Ogni 2 settimane, il lunedì'],
    ['ogni due settimane di lunedì alle 10 riunione', 'Riunione', '02/11 10:00', 'Ogni 2 settimane, il lunedì'],
    ['riunione il lunedì ogni due settimane', 'Riunione', '02/11', 'Ogni 2 settimane, il lunedì'],
    ['riunione lunedì ogni due settimane alle 15', 'Riunione', '02/11 15:00', 'Ogni 2 settimane, il lunedì'],
    ['ogni due settimane il lunedì e il giovedì palestra', 'Palestra', '29/10', 'Ogni 2 settimane, il lunedì e il giovedì'],
    ['palestra lunedì e giovedì ogni due settimane', 'Palestra', '29/10', 'Ogni 2 settimane, il lunedì e il giovedì'],
    ['ogni due settimane dal lunedì al venerdì turno di notte', 'Turno di notte', '29/10', 'Ogni 2 settimane, dal lunedì al venerdì'],
    ['ogni lunedì a settimane alterne riunione', 'Riunione', '02/11', 'Ogni 2 settimane, il lunedì'],
    ['ogni venerdì ogni due settimane riunione', 'Riunione', '30/10', 'Ogni 2 settimane, il venerdì'],
    ['riunione un martedì sì e uno no dalle 14 alle 15', 'Riunione', '03/11 14:00', 60, 'Ogni 2 settimane, il martedì'],
    ['report ogni due venerdì pomeriggio', 'Report', '30/10 15:00', 'Ogni 2 settimane, il venerdì'],
    ['riunione ogni due settimane da martedì prossimo', 'Riunione', '03/11', 'Ogni 2 settimane, il martedì'],
    ['ogni due lunedì a mezzanotte backup', 'Backup', '03/11 00:00', 'Ogni 2 settimane, il martedì'],
    ['ogni settimana il lunedì e il giovedì palestra', 'Palestra', '29/10', 'Ogni lunedì e giovedì'],
    ['ogni settimana lunedì e giovedì palestra', 'Palestra', '29/10', 'Ogni lunedì e giovedì'],
    ['ogni settimana palestra il lunedì e il giovedì', 'Palestra', '29/10', 'Ogni lunedì e giovedì'],
    ['ogni lunedì report di ogni settimana', 'Report di ogni settimana', '02/11', 'Ogni lunedì'],
  ]);

  table('ogni quanti, con il giorno del mese', [
    ['ogni tre mesi il 15 bolletta', 'Bolletta', '15/11', 'Ogni 3 mesi, il giorno 15'],
    ['il 15 ogni tre mesi bolletta', 'Bolletta', '15/11', 'Ogni 3 mesi, il giorno 15'],
    ['ogni tre mesi il giorno 15 bolletta', 'Bolletta', '15/11', 'Ogni 3 mesi, il giorno 15'],
    ['ogni mese il giorno 5 bonifico', 'Bonifico', '05/11', 'Ogni mese, il giorno 5'],
    ['ogni due mesi a fine mese affitto', 'Affitto', '31/10', 'Ogni 2 mesi, l\'ultimo giorno'],
    ['ogni due mesi l\'ultimo giorno affitto', 'Affitto', '31/10', 'Ogni 2 mesi, l\'ultimo giorno'],
    ['ogni mese l\'ultimo giorno del mese affitto', 'Affitto', '31/10', 'Ogni mese, l\'ultimo giorno'],
    ['visita di controllo ogni sei mesi da gennaio', 'Visita di controllo', '01/01/2027', 'Ogni 6 mesi, il giorno 1'],
  ]);

  table('ogni anno', [
    ['compleanno di Luca ogni 12 marzo', 'Compleanno di Luca', '12/03/2027', 'Ogni anno, il 12 marzo'],
    ['compleanno di Luca il 12 marzo di ogni anno', 'Compleanno di Luca', '12/03/2027', 'Ogni anno, il 12 marzo'],
    ['compleanno di Anna 3 aprile tutti gli anni', 'Compleanno di Anna', '03/04/2027', 'Ogni anno, il 3 aprile'],
    ['compleanno della mamma il 5 luglio, ogni anno', 'Compleanno della mamma', '05/07/2027', 'Ogni anno, il 5 luglio'],
    ['una volta all\'anno controllo caldaia', 'Controllo caldaia', '29/10', 'Ogni anno, il 29 ottobre'],
    ['una volta l\'anno controllo caldaia', 'Controllo caldaia', '29/10', 'Ogni anno, il 29 ottobre'],
    ['ogni 8 marzo mimose', 'Mimose', '08/03/2027', 'Ogni anno, l\'8 marzo'],
    ['ogni primo gennaio buoni propositi', 'Buoni propositi', '01/01/2027', 'Ogni anno, il 1° gennaio'],
    ['ogni 1° maggio gita', 'Gita', '01/05/2027', 'Ogni anno, il 1° maggio'],
    ['ogni 29 febbraio festa', 'Festa', '29/02/2028', 'Ogni anno, il 29 febbraio (o il 28)'],
    ['ogni due anni il 3 maggio revisione', 'Revisione', '03/05/2027', 'Ogni 2 anni, il 3 maggio'],
    ['ogni anno a marzo dichiarazione', 'Dichiarazione', '01/03/2027', 'Ogni anno, il 1° marzo'],
    ['bollo auto ogni anno a fine gennaio', 'Bollo auto', '31/01/2027', 'Ogni anno, il 31 gennaio'],
    ['ogni Natale pranzo dai nonni', 'Pranzo dai nonni', '25/12', 'Ogni anno, il 25 dicembre'],
    ['ogni anno a Natale regali', 'Regali', '25/12', 'Ogni anno, il 25 dicembre'],
    ['ogni Santo Stefano tombola', 'Tombola', '26/12', 'Ogni anno, il 26 dicembre'],
    ['ogni Capodanno a mezzanotte brindisi', 'Brindisi', '01/01/2027 00:00', 'Ogni anno, il 1° gennaio'],
    ['brindisi a mezzanotte a Capodanno', 'Brindisi', '01/01/2027 00:00'],
    ['anniversario ogni 20 giugno alle 20', 'Anniversario', '20/06/2027 20:00', 'Ogni anno, il 20 giugno'],
  ]);

table('gli avvisi, gli esempi di P-011 per il passo 11.3', [
    ['dentista domani alle 15, avvisami un\'ora prima', 'Dentista', '30/10 15:00', 'un\'ora prima'],
    ['volo sabato alle 9, ricordamelo il giorno prima', 'Volo', '31/10 09:00', 'un giorno prima'],
    ['dentista domani alle 15, avvisami due volte', 'Dentista', '30/10 15:00', '2 avvisi'],
  ]);

  table('gli avvisi, in tutti i modi in cui si chiedono', [
    ['dentista domani alle 15 avvisami un\'ora prima', 'Dentista', '30/10 15:00', 'un\'ora prima'],
    ['dentista domani alle 15. Avvisami un\'ora prima.', 'Dentista', '30/10 15:00', 'un\'ora prima'],
    ['dentista domani alle 15 e avvisami un\'ora prima', 'Dentista', '30/10 15:00', 'un\'ora prima'],
    ['dentista domani alle 15 (avvisami un\'ora prima)', 'Dentista', '30/10 15:00', 'un\'ora prima'],
    ['dentista domani alle 15, ricordami un\'ora prima', 'Dentista', '30/10 15:00', 'un\'ora prima'],
    ['dentista domani alle 15, avvisa un\'ora prima', 'Dentista', '30/10 15:00', 'un\'ora prima'],
    ['dentista domani alle 15, mi avvisi un\'ora prima?', 'Dentista', '30/10 15:00', 'un\'ora prima'],
    ['dentista domani alle 15, puoi ricordarmelo un\'ora prima?', 'Dentista', '30/10 15:00', 'un\'ora prima'],
    ['dentista domani alle 15, voglio essere avvisato un\'ora prima', 'Dentista', '30/10 15:00', 'un\'ora prima'],
    ['dentista domani alle 15, avvisami anche un\'ora prima', 'Dentista', '30/10 15:00', 'un\'ora prima'],
    ['dentista domani alle 15, un\'ora prima avvisami', 'Dentista', '30/10 15:00', 'un\'ora prima'],
    ['dentista domani alle 15 con avviso un\'ora prima', 'Dentista', '30/10 15:00', 'un\'ora prima'],
    ['dentista domani alle 15, con un promemoria il giorno prima', 'Dentista', '30/10 15:00', 'un giorno prima'],
    ['dentista domani alle 15, mandami una notifica 2 ore prima', 'Dentista', '30/10 15:00', '2 ore prima'],
    ['dentista domani alle 15, avvisami con un\'ora di anticipo', 'Dentista', '30/10 15:00', 'un\'ora prima'],
    ['dentista domani alle 15, avvisami quando manca un\'ora', 'Dentista', '30/10 15:00', 'un\'ora prima'],
    ['dentista domani alle 15, avvisami quando mancano 10 minuti', 'Dentista', '30/10 15:00', '10 minuti prima'],
    ['dentista domani alle 15, avvisami all\'ora esatta', 'Dentista', '30/10 15:00', 'all\'ora esatta'],
    ['dentista domani alle 15, avvisami quando inizia', 'Dentista', '30/10 15:00', 'all\'ora esatta'],
    ['pastiglie domani alle 8, ricordamele 5 minuti prima', 'Pastiglie', '30/10 08:00', '5 minuti prima'],
    ['riunione alle 15 avviso 5 min prima', 'Riunione', '29/10 15:00', '5 minuti prima'],
    ['riunione alle 15 avvisami mezz\'ora prima', 'Riunione', '29/10 15:00', '30 minuti prima'],
    ['riunione alle 15 avvisami un quarto d\'ora prima', 'Riunione', '29/10 15:00', '15 minuti prima'],
    ['riunione alle 15 avvisami un\'ora e mezza prima', 'Riunione', '29/10 15:00', 'un\'ora e mezza prima'],
    ['riunione alle 15 avvisami 90 minuti prima', 'Riunione', '29/10 15:00', 'un\'ora e mezza prima'],
    ['riunione alle 15 avvisami almeno 12 ore prima', 'Riunione', '29/10 15:00', '12 ore prima'],
  ]);

  // Senza nessuna di queste parole gli schemi degli avvisi non si provano nemmeno: sono i più lunghi (P-021, passo 21.3)
  table('gli avvisi, con ognuna delle parole con cui si chiedono, e senza', [
    ['riunione domani alle 15, avvertimi un\'ora prima', 'Riunione', '30/10 15:00', 'un\'ora prima'],
    ['riunione domani alle 15, notificami un\'ora prima', 'Riunione', '30/10 15:00', 'un\'ora prima'],
    ['riunione domani alle 15, promemoria un\'ora prima', 'Riunione', '30/10 15:00', 'un\'ora prima'],
    ['riunione domani alle 15, AVVISAMI un\'ora prima', 'Riunione', '30/10 15:00', 'un\'ora prima'],
    ['RICORDAMELO un\'ora prima: riunione domani alle 15', 'Riunione', '30/10 15:00', 'un\'ora prima'],
    ['non dimenticare la riunione domani alle 15, un\'ora prima', 'Non dimenticare la riunione', '30/10 15:00', 'un\'ora prima'],
    ['non scordare la riunione domani alle 15, un\'ora prima', 'Non scordare la riunione', '30/10 15:00', 'un\'ora prima'],
    ['riunione domani alle 15, un\'ora prima', 'Riunione, un\'ora prima', '30/10 15:00'],
    ['preparare la borsa la sera prima', 'Preparare la borsa la sera prima', '']
  ]);

  table('gli avvisi, detti prima dell\'attività', [
    ['avvisami un\'ora prima dentista domani alle 10', 'Dentista', '30/10 10:00', 'un\'ora prima'],
    ['avvisami un\'ora prima del dentista domani alle 15', 'Dentista', '30/10 15:00', 'un\'ora prima'],
    ['avvisami un\'ora prima dell\'appuntamento di domani alle 15', 'Appuntamento', '30/10 15:00', 'un\'ora prima'],
    ['avvisami 10 minuti prima della partita alle 20:45', 'Partita', '29/10 20:45', '10 minuti prima'],
    ['avvisami 10 minuti prima che inizi la partita alle 20:45', 'Partita', '29/10 20:45', '10 minuti prima'],
    ['avvisami quando inizia la partita alle 20:45', 'Partita', '29/10 20:45', 'all\'ora esatta'],
    ['avvisa un\'ora prima della riunione delle 15', 'Riunione delle 15', '29/10 15:00', 'un\'ora prima'],
    ['ricordami un\'ora prima di chiamare Luca alle 15', 'Chiamare Luca', '29/10 15:00', 'un\'ora prima'],
    ['ricordami la riunione di domani alle 15 un\'ora prima', 'Riunione', '30/10 15:00', 'un\'ora prima'],
    ['ricordami di chiamare Luca domani alle 15 dieci minuti prima', 'Chiamare Luca', '30/10 15:00', '10 minuti prima'],
    ['mandami due notifiche per il dentista di domani alle 15', 'Dentista', '30/10 15:00', '2 avvisi'],
  ]);

  table('gli avvisi, con la durata e con le ripetizioni', [
    ['riunione domani alle 15 un\'ora, avvisami 10 minuti prima', 'Riunione', '30/10 15:00', 60, '10 minuti prima'],
    ['riunione domani dalle 15 alle 16:30, avvisami 10 minuti prima', 'Riunione', '30/10 15:00', 90, '10 minuti prima'],
    ['corsa 30 min domani alle 18, avvisami 10 minuti prima', 'Corsa', '30/10 18:00', 30, '10 minuti prima'],
    ['ogni lunedì alle 18 palestra, avvisami un\'ora prima', 'Palestra', '02/11 18:00', 'Ogni lunedì', 'un\'ora prima'],
    ['ogni giorno alle 21 pastiglia, avvisami due volte', 'Pastiglia', '29/10 21:00', 'Ogni giorno', '2 avvisi'],
    ['tra due ore chiamare Luca, avvisami 10 minuti prima', 'Chiamare Luca', '29/10 11:00', '10 minuti prima'],
  ]);

  table('più avvisi, quando sono quelli che Aura sa mandare', [
    ['dentista domani alle 15, avvisami 3 volte', 'Dentista', '30/10 15:00', '3 avvisi'],
    ['dentista domani alle 15 con due avvisi', 'Dentista', '30/10 15:00', '2 avvisi'],
    ['dentista domani alle 15, due avvisi', 'Dentista', '30/10 15:00', '2 avvisi'],
    ['dentista domani alle 15, avvisami due volte un\'ora prima', 'Dentista', '30/10 15:00', 'un\'ora prima, 2 avvisi'],
    ['dentista domani alle 15, avvisami un\'ora prima e all\'ora', 'Dentista', '30/10 15:00', 'un\'ora prima, 2 avvisi'],
    ['dentista domani alle 15, avvisami 10 minuti prima e all\'ora', 'Dentista', '30/10 15:00', '10 minuti prima, 2 avvisi'],
    ['dentista domani alle 15, avvisami 10 minuti prima, 5 minuti prima e all\'ora', 'Dentista', '30/10 15:00', '10 minuti prima, 3 avvisi'],
    ['dentista domani alle 15, avvisami un giorno prima e un\'ora prima', 'Dentista', '30/10 15:00', 'un giorno prima, 2 avvisi'],
    ['dentista domani alle 15, avvisami un giorno prima, un\'ora prima e all\'ora esatta', 'Dentista', '30/10 15:00', 'un giorno prima, 3 avvisi'],
    ['dentista domani alle 15 con 2 avvisi, un giorno prima e un\'ora prima', 'Dentista', '30/10 15:00', 'un giorno prima, 2 avvisi'],
    ['treno domani alle 9:20, avvisami un\'ora prima, poi quando parte', 'Treno', '30/10 09:20', 'un\'ora prima, 2 avvisi'],
  ]);

  table('il giorno prima, la sera prima; senza un\'ora la sceglie Aura', [
    ['esame sabato alle 9, ricordamelo il giorno prima', 'Esame', '31/10 09:00', 'un giorno prima'],
    ['esame sabato alle 9, ricordamelo la sera prima', 'Esame', '31/10 09:00', '13 ore prima'],
    ['esame sabato alle 9, ricordamelo la sera prima alle 9', 'Esame', '31/10 09:00', '12 ore prima'],
    ['esame sabato alle 9, ricordamelo il giorno prima alle 18', 'Esame', '31/10 09:00', '15 ore prima'],
    ['esame sabato alle 9, ricordamelo 24 ore prima', 'Esame', '31/10 09:00', 'un giorno prima'],
    ['concerto sabato alle 21, ricordamelo la sera prima', 'Concerto', '31/10 21:00', 'un giorno prima'],
    ['compleanno di Luca il 3 gennaio, ricordamelo il giorno prima', 'Compleanno di Luca', '03/01/2027 09:00', 'un giorno prima'],
    ['compleanno di Luca il 3 gennaio, ricordamelo la sera prima', 'Compleanno di Luca', '03/01/2027 09:00', '13 ore prima'],
    ['compleanno di Luca il 3 gennaio, ricordamelo il giorno prima alle 8', 'Compleanno di Luca', '03/01/2027 08:00', 'un giorno prima'],
    ['ogni anno il 12 marzo compleanno di Sara, ricordamelo il giorno prima', 'Compleanno di Sara', '12/03/2027 09:00', 'Ogni anno, il 12 marzo', 'un giorno prima'],
    ['bolletta entro venerdì, avvisami il giorno prima', 'Bolletta', '30/10 09:00', 'entro 30/10', 'un giorno prima'],
  ]);

  table('gli avvisi, a un\'ora o in un giorno detti', [
    ['riunione domani alle 15, avvisami alle 14', 'Riunione', '30/10 15:00', 'un\'ora prima'],
    ['riunione domani alle 15, avvisami alle 2', 'Riunione', '30/10 15:00', 'un\'ora prima'],
    ['riunione domani alle 15, avvisami alle 9', 'Riunione', '30/10 15:00', '6 ore prima'],
    ['riunione domani alle 15, ricordamelo stasera', 'Riunione', '30/10 15:00', '19 ore prima'],
    ['riunione domani alle 15, ricordamelo stasera alle 9', 'Riunione', '30/10 15:00', '18 ore prima'],
    ['riunione domani alle 15, ricordamelo domani mattina', 'Riunione', '30/10 15:00', '6 ore prima'],
    ['riunione domani alle 15, ricordamelo oggi', 'Riunione', '30/10 15:00', 'un giorno prima'],
    ['riunione delle 15 domani, avvisami alle 14', 'Riunione delle 15', '30/10 15:00', 'un\'ora prima'],
    ['riunione domani alle 8, ricordamelo alle 21', 'Riunione', '30/10 08:00', '11 ore prima'],
    ['cena sabato alle 20, avvisami alle 7', 'Cena', '31/10 20:00', 'un\'ora prima'],
    ['cena sabato alle 20, avvisami alle 7 di mattina', 'Cena', '31/10 20:00', '13 ore prima'],
    ['esame sabato alle 9, ricordamelo venerdì', 'Esame', '31/10 09:00', 'un giorno prima'],
    ['esame sabato alle 9, ricordamelo venerdì sera', 'Esame', '31/10 09:00', '13 ore prima'],
    ['esame sabato alle 9, ricordami venerdì alle 18', 'Esame', '31/10 09:00', '15 ore prima'],
  ]);

  table('«ricordamelo» e «avvisami» da soli: va via il verbo, e gli avvisi sono quelli di sempre', [
    ['dentista domani alle 15, ricordamelo', 'Dentista', '30/10 15:00'],
    ['dentista domani alle 15, avvisami come sempre', 'Dentista', '30/10 15:00'],
    ['dentista domani alle 15, mi avvisi?', 'Dentista', '30/10 15:00'],
    ['dentista domani alle 15, ricordamelo, grazie', 'Dentista', '30/10 15:00'],
    ['chiamare Luca, ricordamelo domani alle 9', 'Chiamare Luca', '30/10 09:00'],
    ['comprare il latte, avvisami stasera', 'Comprare il latte', '29/10 20:00'],
    ['comprare il latte ricordami domani', 'Comprare il latte', '30/10'],
    ['ogni giorno alle 8 pastiglia, ricordamelo', 'Pastiglia', '30/10 08:00', 'Ogni giorno'],
    ['avvisami domani alle 15 del dentista', 'Dentista', '30/10 15:00'],
    ['avvisami alle 18 di spegnere il forno', 'Spegnere il forno', '29/10 18:00'],
    ['avvisami di chiamare Luca', 'Chiamare Luca', ''],
    ['avvisami che domani alle 9 c\'è il dentista', 'Dentista', '30/10 09:00'],
    ['domani alle 9 avvisami', 'Avvisami', '30/10 09:00'],
    ['ricordamelo domani alle 9', 'Ricordamelo', '30/10 09:00'],
  ]);

  table('gli avvisi che Aura non sa mandare restano nel titolo, interi', [
    ['dentista venerdì alle 9, avvisami due giorni prima', 'Dentista, avvisami due giorni prima', '30/10 09:00'],
    ['dentista venerdì alle 9, avvisami una settimana prima', 'Dentista, avvisami una settimana prima', '30/10 09:00'],
    ['dentista venerdì alle 9, avvisami 5 minuti dopo', 'Dentista, avvisami 5 minuti dopo', '30/10 09:00'],
    ['dentista venerdì alle 9, avvisami 30 ore prima', 'Dentista, avvisami 30 ore prima', '30/10 09:00'],
    ['dentista venerdì alle 9, avvisami un\'ora prima e due giorni prima', 'Dentista, avvisami un\'ora prima e due giorni prima', '30/10 09:00'],
    ['dentista venerdì alle 9, avvisami mezz\'ora prima e 10 minuti prima', 'Dentista, avvisami mezz\'ora prima e 10 minuti prima', '30/10 09:00'],
    ['dentista venerdì alle 9, avvisami un giorno prima e all\'ora', 'Dentista, avvisami un giorno prima e all\'ora', '30/10 09:00'],
    ['esame sabato alle 9, ricordamelo il giorno prima alle 8', 'Esame, ricordamelo il giorno prima alle 8', '31/10 09:00'],
    ['esame sabato alle 9, ricordamelo giovedì', 'Esame, ricordamelo giovedì', '31/10 09:00'],
  ]);

  table('l\'avviso è la cosa da fare, non una richiesta ad Aura', [
    ['preparare due avvisi domani alle 10', 'Preparare due avvisi', '30/10 10:00'],
    ['mandare un avviso un\'ora prima dell\'assemblea di domani alle 18', 'Mandare un avviso un\'ora prima dell\'assemblea', '30/10 18:00'],
    ['avvisa un\'ora prima i vicini della festa di sabato alle 21', 'Avvisa un\'ora prima i vicini della festa', '31/10 21:00'],
    ['dire a Marco di avvisarmi domani', 'Dire a Marco di avvisarmi', '30/10'],
    ['se domani piove avvisami', 'Se piove avvisami', '30/10'],
    ['avvisami quando arriva Luca domani', 'Avvisami quando arriva Luca', '30/10'],
    ['avviso di pagamento entro venerdì', 'Avviso di pagamento', '', 'entro 30/10'],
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
    ['bisogna pagare la rata entro venerdì', 'Pagare la rata', '', 'entro 30/10'],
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
    'ogni tanto chiamare la nonna',
    'ogni primo lunedì del mese riunione',
    'ogni 100 giorni controllo',
    'ogni 11 anni passaporto',
    'ogni 0 giorni prova',
    'ogni 2 giorni e mezzo',
    'ogni 48 ore antibiotico',
    'due volte a settimana palestra',
    'due volte l\'anno dentista',
    'ogni due mesi il primo lunedì riunione',
    'ogni mese, l\'ultimo venerdì aperitivo',
    'il secondo sabato di ogni mese mercatino',
    'ogni Pasqua pranzo',
    'ogni anno a Pasqua uova',
    'a Pasquetta di ogni anno gita',
    'ogni compleanno di Luca',
    'ogni estate mare',
    'ogni volta che piove',
    'ogni due per tre',
    'ogni 3 pagine una pausa',
    'riunione quindicinale',
    'abbonamento annuale palestra',
    'un giorno sì',
    'per 3 giorni niente dolci',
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
    'numero 10',
    // L'avviso che Aura non sa mandare, o che è la cosa da fare (passo 11.3)
    'avvisami',
    'avvisami prima',
    'avvisami un\'ora prima di cena',
    'avvisami all\'ora di pranzo',
    'avvisami due giorni prima',
    'avvisami quando arriva Luca',
    'avvisami quando inizia il corso',
    'avvisami appena arriva il pacco',
    'avvisami 5 volte',
    'ricordamelo',
    'quando arrivi avvisami',
    'avvisa Marco un\'ora prima',
    'avvisa la sera prima i vicini',
    'avverti il giorno prima la scuola',
    'dire a Marco di avvisarmi',
    'mandare due avvisi ai condomini',
    'scrivere due avvisi',
    'metti due avvisi in bacheca',
    'aggiungi due promemoria: comprare il latte e il pane',
    'leggere gli avvisi della scuola',
    'controllare le notifiche'
  ];

  test('Frasi: quello che non è un giorno né un\'ora resta scritto com\'è, senza una parola in meno', () => {
    SAME.forEach(text => assertEqual(read(text), [utils.capitalize(text), ''], '«' + text + '»'));
  });

  /* ---------- Le liste (P-013, passo 13.3) ---------- */

  const everyday = phrases.concat(SAME); // le frasi fin qui, che non dicono nessuna lista

  test('Frasi: con le liste, senza, o con altre, chi non ne dice una ha la stessa attività di sempre', () => everyday.forEach(text => {
    const alone = nlp.parseDetails(text, NOW);
    assertEqual(nlp.parseDetails(text, NOW, { lists: LISTS }), alone, '«' + text + '»');
    assertEqual(alone.list, null, '«' + text + '»');
  }));

  table('gli esempi di P-013 per le liste', [
    ['comprare il latte nella lista Spesa', 'Comprare il latte', '', 'lista Spesa'],
    ['aggiungi alla lista della spesa il latte', 'Latte', '', 'lista Spesa'],
    ['lista lavoro chiamare Rossi', 'Chiamare Rossi', '', 'lista Lavoro'],
    ['#lavoro chiamare Rossi', 'Chiamare Rossi', '', 'lista Lavoro'],
    ['chiamare Rossi #lavoro domani alle 10', 'Chiamare Rossi', '30/10 10:00', 'lista Lavoro'],
  ]);

  table('le liste, in tutti i modi in cui si dicono', [
    ['chiamare Rossi nella lista lavoro', 'Chiamare Rossi', '', 'lista Lavoro'],
    ['chiamare Rossi nella lista del lavoro', 'Chiamare Rossi', '', 'lista Lavoro'],
    ['chiamare Rossi nella mia lista di lavoro', 'Chiamare Rossi', '', 'lista Lavoro'],
    ['nella lista per il lavoro chiamare Rossi', 'Chiamare Rossi', '', 'lista Lavoro'],
    ['nella lista per l\'università iscriversi all\'esame', 'Iscriversi all\'esame', '', 'lista Università'],
    ['iscriversi all\'esame, lista dell\'universita', 'Iscriversi all\'esame', '', 'lista Università'],
    ['latte sulla lista della spesa', 'Latte', '', 'lista Spesa'],
    ['latte dentro la lista spesa', 'Latte', '', 'lista Spesa'],
    ['latte in lista spesa', 'Latte', '', 'lista Spesa'],
    ['latte lista spesa', 'Latte', '', 'lista Spesa'],
    ['latte, lista spesa', 'Latte', '', 'lista Spesa'],
    ['latte (lista spesa)', 'Latte', '', 'lista Spesa'],
    ['latte (nella lista «Spesa»)', 'Latte', '', 'lista Spesa'],
    ['«lista spesa» latte', 'Latte', '', 'lista Spesa'],
    ['lista spesa: latte e uova', 'Latte e uova', '', 'lista Spesa'],
    ['nella lista «Spesa» latte', 'Latte', '', 'lista Spesa'],
    ['nella lista "Spesa" latte', 'Latte', '', 'lista Spesa'],
    ['nella lista: spesa, latte', 'Latte', '', 'lista Spesa'],
    ['latte #spesa', 'Latte', '', 'lista Spesa'],
    ['latte # spesa', 'Latte', '', 'lista Spesa'],
    ['#Spesa: latte', 'Latte', '', 'lista Spesa'],
    ['latte hashtag spesa', 'Latte', '', 'lista Spesa'],
    ['pere lista spesa', 'Pere', '', 'lista Spesa'],
    ['comprare carne lista spesa', 'Comprare carne', '', 'lista Spesa'],
    ['comprare 3 torte lista spesa', 'Comprare 3 torte', '', 'lista Spesa'],
    ['chiamare Carla lista casa', 'Chiamare Carla', '', 'lista Casa'],
    ['visita dal dottore lista casa', 'Visita dal dottore', '', 'lista Casa'],
    ['corriere lista lavoro', 'Corriere', '', 'lista Lavoro'],
    ['birre lista spesa', 'Birre', '', 'lista Spesa'],
    ['crema solare lista spesa', 'Crema solare', '', 'lista Spesa'],
    ['caricatore del cellulare lista casa', 'Caricatore del cellulare', '', 'lista Casa'],
    ['latte e olive nere lista spesa', 'Latte e olive nere', '', 'lista Spesa'],
  ]);

  table('il sale fino e lo zucchero fino non dicono fino a quando', [
    ['sale fino nella lista spesa', 'Sale fino', '', 'lista Spesa'],
    ['comprare sale fino domani', 'Comprare sale fino', '30/10'],
    ['comprare zucchero fino alle 18', 'Comprare zucchero fino', '29/10 18:00'],
    ['saldi fino a domani', 'Saldi fino a domani', ''],
  ]);

  test('Frasi: un infinito si distingue dai nomi e dagli aggettivi che gli somigliano', () => {
    const { isVerb } = window.Aura.nlp;
    const verbs = 'comprare prendere finire portarlo comprarne ricordarmi dirle proporre raccogliere togliere scegliere'.split(' ');
    const nouns = ('birre carne pere mare bicchiere cameriere tagliere cavaliere solare cellulare micellare nere cenere venere torri perle vermi carlo parti versi lanterne ' +
      'latte pane mandorle mandarini zucchero').split(' ');
    assertEqual(verbs.filter(word => !isVerb(word)), [], 'verbi');
    assertEqual(nouns.filter(isVerb), [], 'nomi e aggettivi');
  });

  table('le liste, con il giorno, l\'ora, i minuti, le ripetizioni e gli avvisi', [
    ['domani alle 10 chiamare Rossi nella lista lavoro', 'Chiamare Rossi', '30/10 10:00', 'lista Lavoro'],
    ['nella lista lavoro domani alle 10 chiamare Rossi', 'Chiamare Rossi', '30/10 10:00', 'lista Lavoro'],
    ['domani nella lista lavoro alle 10 chiamare Rossi', 'Chiamare Rossi', '30/10 10:00', 'lista Lavoro'],
    ['riunione con Sara lista lavoro venerdì alle 15 un\'ora', 'Riunione con Sara', '30/10 15:00', 60, 'lista Lavoro'],
    ['ogni lunedì lista lavoro mandare il report', 'Mandare il report', '02/11', 'Ogni lunedì', 'lista Lavoro'],
    ['nella lista casa bolletta il 15 novembre alle 10, avvisami il giorno prima', 'Bolletta', '15/11 10:00', 'un giorno prima', 'lista Casa'],
    ['ricordami di comprare il latte domani nella lista della spesa', 'Comprare il latte', '30/10', 'lista Spesa'],
    ['nella lista casa cena alle 8', 'Cena', '29/10 20:00', 'lista Casa'],
    ['nella lista weekend domani controllare le gomme', 'Controllare le gomme', '30/10', 'lista Weekend'],
    ['nel weekend controllare le gomme', 'Controllare le gomme', '31/10'],
  ]);

  table('i nomi delle liste: vince il più lungo, e i segni si possono non dire', [
    ['chiudere il gas nella lista casa al mare', 'Chiudere il gas', '', 'lista Casa al mare'],
    ['chiudere il gas nella lista casa', 'Chiudere il gas', '', 'lista Casa'],
    ['#casaalmare chiudere il gas', 'Chiudere il gas', '', 'lista Casa al mare'],
    ['#casa-al-mare chiudere il gas', 'Chiudere il gas', '', 'lista Casa al mare'],
    ['#casa_al_mare chiudere il gas', 'Chiudere il gas', '', 'lista Casa al mare'],
    ['iscrizione nella lista corsi & esami', 'Iscrizione', '', 'lista Corsi & esami'],
    ['iscrizione nella lista corsi e esami', 'Iscrizione', '', 'lista Corsi & esami'],
    ['iscrizione nella lista corsi esami', 'Iscrizione', '', 'lista Corsi & esami'],
    ['#corsi&esami iscrizione', 'Iscrizione', '', 'lista Corsi & esami'],
    ['Calvino, lista libri', 'Calvino', '', 'lista Libri 📚'],
    ['Calvino, lista libri 📚', 'Calvino', '', 'lista Libri 📚'],
  ]);

  table('con una lista detta va via anche il verbo che si dice a un assistente', [
    ['aggiungi il latte alla lista della spesa', 'Latte', '', 'lista Spesa'],
    ['aggiungi latte e uova alla lista spesa', 'Latte e uova', '', 'lista Spesa'],
    ['aggiungi alla mia lista della spesa il latte', 'Latte', '', 'lista Spesa'],
    ['aggiungimi le uova alla lista della spesa', 'Uova', '', 'lista Spesa'],
    ['metti il latte nella lista della spesa', 'Latte', '', 'lista Spesa'],
    ['mettimi il latte nella lista della spesa', 'Latte', '', 'lista Spesa'],
    ['metti il latte sulla lista della spesa per domani', 'Latte', '30/10', 'lista Spesa'],
    ['segna il latte nella lista della spesa', 'Latte', '', 'lista Spesa'],
    ['scrivi nella lista della spesa latte', 'Latte', '', 'lista Spesa'],
    ['puoi aggiungere il latte alla lista della spesa?', 'Latte', '', 'lista Spesa'],
    ['ok aura, aggiungi il latte alla lista della spesa', 'Latte', '', 'lista Spesa'],
    ['aggiungi lista lavoro chiamare Rossi', 'Chiamare Rossi', '', 'lista Lavoro'],
    ['metti in ordine il garage nella lista casa', 'Metti in ordine il garage', '', 'lista Casa'],
    ['metti via i giochi nella lista casa', 'Metti via i giochi', '', 'lista Casa'],
    ['inserire i dati nella lista lavoro', 'Inserire i dati', '', 'lista Lavoro'],
    ['scrivi la relazione nella lista lavoro', 'Scrivi la relazione', '', 'lista Lavoro'],
  ]);

  table('quando la cosa da fare è la lista, le parole restano nel titolo', [
    ['fare la lista della spesa', 'Fare la lista della spesa', ''],
    ['fare lista spesa', 'Fare lista spesa', ''],
    ['domani fare la lista della spesa', 'Fare la lista della spesa', '30/10'],
    ['ricordami di fare lista spesa', 'Fare lista spesa', ''],
    ['andare a fare lista spesa', 'Andare a fare lista spesa', ''],
    ['stampa lista lavoro', 'Stampa lista lavoro', ''],
    ['prepara lista spesa', 'Prepara lista spesa', ''],
    ['controllare la lista lavoro', 'Controllare la lista lavoro', ''],
    ['dalla lista casa togliere la lampadina', 'Dalla lista casa togliere la lampadina', ''],
    ['mettersi in lista per la casa', 'Mettersi in lista per la casa', ''],
    ['la mia lista lavoro', 'La mia lista lavoro', ''],
    ['fare la lista della spesa nella lista casa', 'Fare la lista della spesa', '', 'lista Casa'],
  ]);

  table('una lista che non c\'è, o il suo nome da solo, non toglie niente', [
    ['latte nella lista viaggio', 'Latte nella lista viaggio', ''],
    ['comprare il pane nella lista vacanze', 'Comprare il pane nella lista vacanze', ''],
    ['aggiungi il latte alla lista viaggio', 'Aggiungi il latte alla lista viaggio', ''],
    ['lista invitati chiamare Rossi', 'Lista invitati chiamare Rossi', ''],
    ['#idea scrivere un libro', '#idea scrivere un libro', ''],
    ['lavoro da finire', 'Lavoro da finire', ''],
    ['portare la spesa a casa', 'Portare la spesa a casa', ''],
    ['nella lista chiamare Rossi', 'Nella lista chiamare Rossi', ''],
    ['nella lista casale chiamare Rossi', 'Nella lista casale chiamare Rossi', ''],
    ['fattura #12 lavoro', 'Fattura #12 lavoro', ''],
  ]);

  test('Frasi: solo la lista, senza altro', () => {
    assertEqual(read('lista della spesa'), ['Lista della spesa', '', 'lista Spesa'], 'è lei la cosa da fare');
    assertEqual(read('lista della spesa domani alle 10'), ['Lista della spesa', '30/10 10:00', 'lista Spesa']);
    ['nella lista spesa', 'aggiungi alla lista della spesa', '#spesa', 'ricordami nella lista spesa'].forEach(text =>
      assertEqual(read(text), ['', '', 'lista Spesa'], '«' + text + '»: manca che cosa'));
    assertEqual(read('domani nella lista spesa'), ['', '30/10', 'lista Spesa']);
  });

  test('Frasi: con due liste vale la prima, e l\'altra resta scritta', () => {
    assertEqual(read('latte nella lista spesa e nella lista casa'), ['Latte e nella lista casa', '', 'lista Spesa']);
    assertEqual(read('#lavoro #casa chiamare Rossi'), ['#casa chiamare Rossi', '', 'lista Lavoro']);
  });

  test('Frasi: i nomi delle liste che cominciano come una frase, le emoji e gli altri alfabeti', () => {
    const inList = (text, name) => assertEqual(read(text, NOW, listsOf([name])), ['Latte', '', 'lista ' + name], '«' + text + '»');
    ['latte nella lista della spesa', 'latte nella lista spesa', 'latte nella lista «Lista della spesa»', '#spesa latte'].forEach(text => inList(text, 'Lista della spesa'));
    ['latte nella lista la spesa', 'latte nella lista spesa', 'latte nella lista della spesa'].forEach(text => inList(text, 'La spesa'));
    ['latte nella lista per Luca', 'latte lista «Per Luca»'].forEach(text => inList(text, 'Per Luca'));
    ['latte nella lista 🎁', '#🎁 latte'].forEach(text => inList(text, '🎁'));
    ['latte nella lista C++', 'latte nella lista c++'].forEach(text => inList(text, 'C++'));
    inList('latte nella lista domani', 'Domani');
    inList('latte nella lista покупки', 'Покупки');
    inList('latte nella lista 10 minuti', '10 minuti');
    assertEqual(read('latte nella lista (a|b)*', NOW, listsOf(['(a|b)*'])), ['Latte', '', 'lista (a|b)*'], 'i segni di uno schema sono segni');
  });

  test('Frasi: una domanda su una lista, o un\'attività da spostare in una lista, si capisce senza il server', () => {
    const name = id => LISTS.find(list => list.id === id).name;
    /** «Lavoro domani» per una domanda, «→ Casa: il dentista» per uno spostamento; null per tutte le altre frasi. */
    const intent = text => {
      const said = nlp.listIntent(text, NOW, LISTS);
      if (!said) return null;
      if (said.kind === 'ask') return [name(said.list), said.date && dayText(said.date), said.plain && 'e basta'].filter(Boolean).join(' ');
      return '→ ' + name(said.list) + ': ' + [said.about, said.date && dayText(said.date), !said.firm && 'o nuova', said.all && 'tutte'].filter(Boolean).join(', ');
    };
    const each = (texts, expected) => texts.forEach(text => assertEqual(intent(text), expected, '«' + text + '»'));
    each(['che cosa ho nella lista Lavoro?', 'cosa c\'è nella lista lavoro', 'mostrami la lista lavoro', 'fammi vedere la lista lavoro', 'leggimi la lista di lavoro per favore',
      'quante cose ho ancora nella lista lavoro?', 'e nella lista lavoro?', 'nella lista lavoro?', 'lista lavoro?', 'allora, cosa ho nella lista lavoro?', 'ok Aura, apri la lista lavoro'], 'Lavoro');
    each(['cosa devo fare domani nella lista lavoro', 'che cosa ho nella lista lavoro domani?', 'e domani nella lista lavoro?'], 'Lavoro 30/10');
    each(['lista della spesa', 'la lista della spesa', '#spesa'], 'Spesa e basta');
    each(['che cosa mi serve nella lista della spesa?', 'cosa devo acquistare nella lista spesa', 'cosa serve ancora nella lista spesa?', 'manca qualcosa nella lista della spesa?'], 'Spesa');
    each(['sposta il dentista nella lista Casa', 'puoi spostare il dentista nella lista casa?', 'spostami il dentista nella lista casa', 'ok aura, per favore sposta il dentista nella lista casa',
      'sposta nella lista casa il dentista', 'trasferisci il dentista nella lista casa, grazie', 'sposta il dentista nella lista casa per favore'], '→ Casa: il dentista');
    each(['sposta il dentista di domani nella lista casa'], '→ Casa: il dentista, 30/10');
    each(['metti il dentista nella lista casa'], '→ Casa: il dentista, o nuova');
    each(['spostalo nella lista casa', 'mettila nella lista casa', 'anzi, spostalo nella lista casa', 'no, nella lista casa', 'nella lista casa', 'puoi metterlo nella lista casa?'], '→ Casa: ');
    each(['mettili nella lista casa', 'spostale nella lista casa'], '→ Casa: tutte');
    each(['aggiungi il latte alla lista della spesa', 'nella lista lavoro chiamare Rossi', 'togli il latte dalla lista della spesa', 'fare la lista della spesa domani', 'quanto è lunga la lista della spesa?',
      'sposta tutte le cose della lista lavoro a domani', 'il latte nella lista casa?', 'cosa ho alle 15 nella lista lavoro?', 'che cosa ho nella lista viaggio?', 'sposta il dentista a domani', ''], null);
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
      if (i > 0 && i < 8) forms.push(weekday);
      if (i > 0 && i < 60) forms.push('tra ' + i + ' giorni');
      forms.forEach(form => {
        assertEqual(read(form + ' visita'), ['Visita', dayText(iso)], form + ' visita');
        assertEqual(read('visita ' + form), ['Visita', dayText(iso)], 'visita ' + form);
        // Le stesse forme dicono anche entro quando: da domani in poi, è la scadenza
        if (i > 0 && !/^(?:per|tra) /.test(form)) assertEqual(read('visita entro ' + form), ['Visita', '', 'entro ' + dayText(iso)], 'visita entro ' + form);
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

  test('Frasi: con un giorno già scelto nel foglio, l\'ora e le ripetizioni sono di quel giorno; un giorno detto vince', () => {
    const on = (text, chosen) => {
      const said = nlp.parseTaskText(text, NOW, { chosen });
      return [said.title, [said.date && dayText(said.date), said.time].filter(Boolean).join(' ')].concat(said.repeat ? repeat.label(said.repeat) : []);
    };
    const saturday = text => on(text, '2026-11-07');
    assertEqual(saturday('cena alle 20'), ['Cena', '07/11 20:00']);
    assertEqual(saturday('alle 8 colazione'), ['Colazione', '07/11 08:00'], 'oggi le 8 sono passate, quel giorno no');
    assertEqual(saturday('riunione dalle 15 alle 16'), ['Riunione', '07/11 15:00']);
    assertEqual(saturday('la mattina presto correre'), ['Correre', '07/11 07:00']);
    assertEqual(saturday('festa a mezzanotte'), ['Festa', '08/11 00:00'], 'la mezzanotte che chiude quel giorno');
    assertEqual(saturday('ogni giorno alle 8 pastiglia'), ['Pastiglia', '07/11 08:00', 'Ogni giorno']);
    assertEqual(saturday('ogni lunedì palestra'), ['Palestra', '09/11', 'Ogni lunedì'], 'il primo lunedì da quel giorno');
    assertEqual(saturday('ogni due settimane pulire il filtro'), ['Pulire il filtro', '07/11', 'Ogni 2 settimane, il sabato']);
    assertEqual(saturday('ogni mese affitto'), ['Affitto', '07/11', 'Ogni mese, il giorno 7']);
    assertEqual(saturday('ogni anno controllo caldaia'), ['Controllo caldaia', '07/11', 'Ogni anno, il 7 novembre']);
    assertEqual(saturday('domani alle 10 dentista'), ['Dentista', '30/10 10:00'], 'un giorno detto vince');
    assertEqual(saturday('tra un\'ora chiamare Luca'), ['Chiamare Luca', '29/10 10:00']);
    assertEqual(saturday('stasera cinema'), ['Cinema', '29/10 20:00']);
    assertEqual(saturday('comprare il pane'), ['Comprare il pane', ''], 'senza ora né ripetizione non dice niente del giorno');
    phrases.forEach(text => {
      const plain = nlp.parseDetails(text, NOW);
      [TODAY, '2026-10-01', '', null].forEach(chosen => assertEqual(nlp.parseDetails(text, NOW, { chosen }), plain, '«' + text + '», con oggi, un giorno passato o niente'));
      if (plain.dateSaid) assertEqual(nlp.parseDetails(text, NOW, { chosen: '2026-11-07' }), plain, '«' + text + '» dice già il giorno');
    });
  });

  table('chi non vuole avvisi lo dice, in tutti i modi (P-015, passo 15.4)', [
    ['palestra ogni giovedì alle 18 senza avviso', 'Palestra', '29/10 18:00', 'Ogni giovedì', 'nessuno'],
    ['senza avviso palestra domani alle 18', 'Palestra', '30/10 18:00', 'nessuno'],
    ['palestra domani senza avviso alle 18', 'Palestra', '30/10 18:00', 'nessuno'],
    ['dentista domani alle 15, senza promemoria', 'Dentista', '30/10 15:00', 'nessuno'],
    ['dentista domani alle 15 senza nessun avviso', 'Dentista', '30/10 15:00', 'nessuno'],
    ['dentista domani alle 15, niente avvisi', 'Dentista', '30/10 15:00', 'nessuno'],
    ['dentista domani alle 15, nessuna notifica', 'Dentista', '30/10 15:00', 'nessuno'],
    ['dentista domani alle 15 e non avvisarmi', 'Dentista', '30/10 15:00', 'nessuno'],
    ['dentista domani alle 15. Non ricordarmelo', 'Dentista', '30/10 15:00', 'nessuno'],
    ['dentista domani alle 15 non serve avvisarmi', 'Dentista', '30/10 15:00', 'nessuno'],
    ['dentista domani alle 15, non mi serve l\'avviso', 'Dentista', '30/10 15:00', 'nessuno'],
    ['dentista domani alle 15, non voglio essere avvisata', 'Dentista', '30/10 15:00', 'nessuno'],
    ['riunione delle 15 di un\'ora senza avvisarmi', 'Riunione delle 15', '29/10 15:00', 60, 'nessuno'],
    ['bucato senza avviso', 'Bucato', '', 'nessuno'],
    ['palestra domani alle 18 senza l\'avviso', 'Palestra', '30/10 18:00', 'nessuno'],
    ['palestra domani alle 18 con zero notifiche', 'Palestra', '30/10 18:00', 'nessuno'],
    ['palestra domani alle 18, non serve nessun avviso', 'Palestra', '30/10 18:00', 'nessuno'],
    ['palestra domani alle 18, non mandarmi avvisi', 'Palestra', '30/10 18:00', 'nessuno'],
    ['palestra domani alle 18, non voglio più promemoria', 'Palestra', '30/10 18:00', 'nessuno'],
    ['palestra domani alle 18, non mi avvisare più', 'Palestra', '30/10 18:00', 'nessuno'],
    ['palestra domani alle 18 senza che me lo ricordi', 'Palestra', '30/10 18:00', 'nessuno'],
    ['palestra domani senza avviso dalle 18 alle 19', 'Palestra', '30/10 18:00', 60, 'nessuno'],
    // Altre cose, che restano nel titolo
    ['studiare dalle 15 alle 17 senza notifiche', 'Studiare senza notifiche', '29/10 15:00', 120],
    ['raccomandata senza avviso di ricevimento domani', 'Raccomandata senza avviso di ricevimento', '30/10'],
    ['ritirare il pacco lasciato senza avviso al portiere', 'Ritirare il pacco lasciato senza avviso al portiere', ''],
    ['togliere l\'avviso dal portone domani', 'Togliere l\'avviso dal portone', '30/10'],
    ['avvisare Marco senza preavviso', 'Avvisare Marco senza preavviso', ''],
    ['telefonare domani se non arriva nessun avviso', 'Telefonare se non arriva nessun avviso', '30/10'],
    ['nessun avviso dal condominio', 'Nessun avviso dal condominio', ''],
    ['smetti di avvisarmi', 'Smetti di avvisarmi', '']
  ]);

  test('Frasi: togliere l\'avviso a un\'attività che c\'è già', () => {
    const forGym = text => { const alert = nlp.alertFor(text, NOW, { date: '2026-10-30', time: '18:00' }); return alert && alertText(alert); };
    const about = text => { const intent = nlp.alertIntent(text, NOW); return intent && [intent.about, intent.date].filter(Boolean).join(' '); };
    ['togli l\'avviso', 'elimina il promemoria', 'disattiva le notifiche', 'annulla l\'avviso', 'smetti di avvisarmi', 'non avvisarmi più', 'senza avviso']
      .forEach(text => assertEqual([forGym(text), about(text)], ['nessuno', ''], '«' + text + '»'));
    ['non avvisarmi per la palestra', 'palestra senza avviso', 'non ricordarmi più la palestra', 'non voglio più l\'avviso della palestra']
      .forEach(text => assertEqual(about(text), 'Palestra', '«' + text + '»'));
    assertEqual(about('togli l\'avviso della palestra di domani'), 'Palestra 2026-10-30');
    assertEqual(forGym('spostala a venerdì e togli l\'avviso'), 'nessuno');
    assertEqual(nlp.parseTaskText('togli l\'avviso alla palestra', NOW).alert, null, 'in un\'attività nuova è la cosa da fare');
    ['palestra domani alle 18 senza avviso', 'togliere l\'avviso dal portone', 'non avvisarmi quando piove']
      .forEach(text => assertEqual(nlp.alertIntent(text, NOW), null, '«' + text + '» è un\'altra cosa'));
  });

  test('Frasi: un avviso per un\'attività che c\'è già, contato dal suo giorno e dalla sua ora', () => {
    // «Dentista», venerdì alle 15:00
    const forDentist = text => { const alert = nlp.alertFor(text, NOW, { date: '2026-10-30', time: '15:00' }); return alert && alertText(alert); };
    assertEqual(forDentist('avvisami un\'ora prima del dentista'), 'un\'ora prima');
    assertEqual(forDentist('ricordamelo la sera prima'), '19 ore prima', 'le 20:00 del giorno prima delle 15:00');
    assertEqual(forDentist('per il dentista due avvisi, un giorno prima e un\'ora prima'), 'un giorno prima, 2 avvisi');
    assertEqual(forDentist('spostalo a venerdì e avvisami il giorno prima alle 18'), '21 ore prima');
    assertEqual([forDentist('avvisami due giorni prima del dentista'), forDentist('sposta il dentista a lunedì'), forDentist('')], [null, null, null]);
    assertEqual(nlp.alertFor('avvisami un\'ora prima', NOW, { date: '2026-10-30', time: null }), null, 'senza un\'ora non c\'è avviso');

    const about = text => { const intent = nlp.alertIntent(text, NOW); return intent && [intent.about, intent.date].filter(Boolean).join(' '); };
    assertEqual(about('avvisami un\'ora prima del dentista'), 'Dentista');
    assertEqual(about('avvisami un\'ora prima della riunione con Luca'), 'Riunione con Luca');
    assertEqual(about('per il dentista di domani ricordamelo la sera prima'), 'Dentista 2026-10-30');
    assertEqual(about('mandami due avvisi per il volo'), 'Volo');
    assertEqual(about('ricordamelo un\'ora prima'), '');
    ['dentista domani alle 15, avvisami un\'ora prima', 'palestra ogni lunedì, avvisami un\'ora prima', 'riunione di un\'ora, avvisami 10 minuti prima',
      'avvisami due giorni prima del dentista', 'dentista domani, ricordamelo', 'sposta il dentista a lunedì', 'avvisami', '']
      .forEach(text => assertEqual(nlp.alertIntent(text, NOW), null, '«' + text + '» è un\'altra cosa'));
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
