/*
 * Test della logica di «Completate» (js/history.js, P-012 passo 12.1; specifica in docs/completate.md): i giorni, un pezzo
 * alla volta, da dove cominciare per mostrare un'attività, e le parole.
 */
(function () {
  'use strict';

  const { test, assert, assertEqual } = window.AuraTest;
  const { history: H, utils } = window.Aura;

  const TODAY = '2026-12-17';

  /** Completate dalla più recente: [['2026-12-17', 3], …] sono i giorni con quante attività, una ogni minuto dalle 9 in giù. */
  const done = days => days.flatMap(([day, count]) => Array.from({ length: count }, (_, i) => ({
    id: day.slice(5) + '-' + i, duration: 10, completedAt: utils.parseISODate(day).getTime() + (9 * 60 - i) * 60000
  })));
  /** Un pezzo, in breve: { days: ['12-17 3 30'], before, rest }. */
  const brief = piece => ({ ...piece, days: piece.days.map(({ day, tasks, minutes }) => day.slice(5) + ' ' + tasks.length + ' ' + minutes) });

  test('completate: divise per giorno di completamento, ognuno con le sue attività e i minuti', () => {
    const list = done([['2026-12-17', 2], ['2026-12-15', 1], ['2025-12-15', 3]]);
    assertEqual(brief(H.slice(list)), { days: ['12-17 2 20', '12-15 1 10', '12-15 3 30'], before: 0, rest: 0 }, 'lo stesso giorno di un altro anno è un altro giorno');
    assertEqual(H.slice(list).days[0].tasks.map(task => task.id), ['12-17-0', '12-17-1'], 'dalla più recente');
    assertEqual(H.slice([]), { days: [], before: 0, rest: 0 });
  });

  test('completate: il giorno è quello locale, dalla mezzanotte', () => {
    const at = (...parts) => new Date(...parts).getTime();
    const list = [at(2026, 9, 26, 0, 0), at(2026, 9, 25, 23, 59), at(2026, 9, 25, 0, 0), at(2026, 9, 24, 23, 59)].map((completedAt, id) => ({ id, duration: 5, completedAt }));
    assertEqual(brief(H.slice(list)).days, ['10-26 1 5', '10-25 2 10', '10-24 1 5'], 'anche nel giorno in cui cambia l\'ora');
    assertEqual(brief(H.slice(list, { from: '2026-10-25' })), { days: ['10-25 2 10', '10-24 1 5'], before: 1, rest: 0 });
  });

  test('completate: un pezzo ha giorni interi, finché bastano', () => {
    const list = done([['2026-12-17', 20], ['2026-12-16', 15], ['2026-12-15', 40], ['2026-12-14', 1]]);
    assertEqual(H.PAGE, 30);
    assertEqual(brief(H.slice(list)), { days: ['12-17 20 200', '12-16 15 150'], before: 0, rest: 41 }, '20 non bastano, 35 sì');
    assertEqual(brief(H.slice(list, { shown: 35 })).rest, 41, 'giusto 35: il giorno dopo non serve');
    assertEqual(brief(H.slice(list, { shown: 36 })).rest, 1);
    assertEqual(brief(H.slice(list, { shown: 60 })), { days: ['12-17 20 200', '12-16 15 150', '12-15 40 400'], before: 0, rest: 1 });
    assertEqual(brief(H.slice(list, { shown: 90 })).rest, 0);
  });

  test('completate: con migliaia di attività guarda solo quelle che mostra', () => {
    let read = 0;
    const list = Array.from({ length: 5000 }, (_, i) => ({
      id: String(i), duration: 5,
      get completedAt() {
        read++;
        return new Date(2026, 11, 17, 12).getTime() - Math.floor(i / 7) * 86400000;
      }
    }));
    assertEqual(brief(H.slice(list)).rest, 5000 - 35);
    assert(read <= 36, 'lette ' + read + ' attività per mostrarne 35');
  });

  test('completate: da un giorno in poi, anche se quel giorno non ha più niente', () => {
    const list = done([['2026-12-17', 3], ['2026-12-10', 2], ['2026-12-01', 1]]);
    assertEqual(brief(H.slice(list, { from: '2026-12-10' })), { days: ['12-10 2 20', '12-01 1 10'], before: 3, rest: 0 });
    assertEqual(brief(H.slice(list, { from: '2026-12-10', shown: 1 })), { days: ['12-10 2 20'], before: 3, rest: 1 });
    assertEqual(brief(H.slice(list, { from: '2026-12-09' })), { days: ['12-01 1 10'], before: 5, rest: 0 }, 'il primo giorno prima di quello');
    assertEqual(brief(H.slice(list, { from: '2026-11-01' })), { days: ['12-17 3 30', '12-10 2 20', '12-01 1 10'], before: 0, rest: 0 }, 'niente di così vecchio: dalla più recente');
    assertEqual(brief(H.slice(list, { from: '2026-12-17' })).before, 0);
  });

  test('completate: da dove cominciare per mostrare un\'attività', () => {
    const list = done([['2026-12-17', 20], ['2026-12-16', 15], ['2026-12-10', 2]]);
    assertEqual(H.dayToShow(list, '12-16-14'), null, 'si vede già');
    assertEqual(H.dayToShow(list, '12-10-1'), '2026-12-10', 'fuori: dal suo giorno');
    assertEqual(H.dayToShow(list, '12-10-1', { shown: 60 }), null, 'dopo «Mostra altre» si vede');
    assertEqual(H.dayToShow(list, '12-17-0', { from: '2026-12-10' }), '2026-12-17', 'più recente del pezzo mostrato');
    assertEqual(H.dayToShow(list, 'altra'), undefined);
  });

  test('completate: i titoli dei giorni', () => {
    assertEqual(['2026-12-17', '2026-12-16', '2026-12-15', '2026-01-01', '2025-12-16'].map(day => H.title(day, TODAY)),
      ['Oggi', 'Ieri', 'Martedì 15 dicembre', 'Giovedì 1 gennaio', 'Martedì 16 dicembre 2025']);
    assertEqual(H.title('2025-12-31', '2026-01-01'), 'Ieri', 'anche a Capodanno');
    assertEqual(H.info({ tasks: [1, 2, 3], minutes: 80 }), '3 attività · 1 h 20 min');
  });

  test('completate: la conferma di «Svuota» dice quante sono, da dove spariscono e che cosa resta', () => {
    assertEqual(H.clearText(151, false), {
      question: 'Eliminare 151 attività completate?',
      detail: 'Spariscono da qui e dall\'Agenda. Per trenta giorni le riprendi da «Eliminate di recente», nelle Impostazioni. Punti, serie e abitudini restano.'
    });
    assertEqual(H.clearText(1, false), {
      question: 'Eliminare l\'attività completata?',
      detail: 'Sparisce da qui e dall\'Agenda. Per trenta giorni la riprendi da «Eliminate di recente», nelle Impostazioni. Punti, serie e abitudini restano.'
    });
    assertEqual(H.clearText(12345, true), {
      question: 'Eliminare 12.345 attività completate?',
      detail: 'Spariscono da qui e dall\'Agenda, anche sugli altri dispositivi. Per trenta giorni le riprendi da «Eliminate di recente», nelle Impostazioni. Punti, serie e abitudini restano.'
    });
  });
})();
