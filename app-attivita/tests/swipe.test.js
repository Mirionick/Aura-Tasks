/*
 * Test dello scorrimento sulle card (P-005, passo 5.2; P-014, passo 14.1): le regole pure di js/swipe.js. Il dito o la
 * penna, i bordi dello schermo, il blocco della direzione dopo 10 px, la card che segue il dito, le soglie («Fatto» al 40%
 * verso destra; «Domani» al 30% e «Elimina» in fondo verso sinistra), il colpo veloce, che non elimina, e un gesto intero,
 * dal dito appoggiato al rilascio.
 */
(function () {
  'use strict';

  const { test, assert, assertEqual } = window.AuraTest;
  const { swipe: S } = window.Aura;

  const WIDTH = 350; // una card su un iPhone da 390 px, con i margini

  test('swipe.accepts: il dito e la penna sì, il mouse no', () => {
    assertEqual(['touch', 'pen', 'mouse', '', undefined].map(S.accepts), [true, true, false, false, false]);
  });

  test('swipe.atEdge: a meno di 24 px da un bordo dello schermo la card non si muove', () => {
    assertEqual([0, 23.9, 24, 195, 366, 366.1, 390].map(x => S.atEdge(x, 390)), [true, true, false, false, false, true, true]);
  });

  test('swipe.lock: niente prima di 10 px, poi di lato solo se 1,5 volte più che in verticale', () => {
    assertEqual(S.lock(0, 0), null);
    assertEqual(S.lock(6, 7), null, '9,2 px: ancora niente');
    assertEqual(S.lock(10, 0), 'x');
    assertEqual(S.lock(-10, 0), 'x', 'anche verso sinistra');
    assertEqual(S.lock(0, 10), 'y');
    assertEqual(S.lock(15, 10), 'x', 'esattamente 1,5 volte');
    assertEqual(S.lock(14, 10), 'y', 'poco meno: è la pagina che scorre');
    assertEqual(S.lock(-12, -9), 'y', 'in diagonale: la pagina');
  });

  test('swipe.offset: la card segue il dito, al massimo di una sua larghezza', () => {
    assertEqual([0, 120, -80, 400, -400].map(dx => S.offset(dx, WIDTH)), [0, 120, -80, WIDTH, -WIDTH]);
    assertEqual(S.offset(50, 0), 0, 'senza larghezza resta ferma');
  });

  test('swipe.side: verso destra si scopre «Fatto», verso sinistra «Domani»', () => {
    assertEqual([12, -12, 0].map(S.side), ['done', 'later', null]);
  });

  test('swipe.atEnd: in fondo a sinistra, al 60% della card o con il dito al bordo dello schermo', () => {
    assertEqual([-209, -210, -350].map(x => S.atEnd(x, WIDTH, 120)), [false, true, true], '60% di 350 px');
    assertEqual([S.atEnd(-140, WIDTH, 56), S.atEnd(-140, WIDTH, 57), S.atEnd(-139, WIDTH, 30)], [true, false, false],
      'partendo da metà card il dito arriva al bordo prima: basta il 40%');
    assertEqual([S.atEnd(300, WIDTH, 380), S.atEnd(300, WIDTH, 10), S.atEnd(0, WIDTH, 10)], [false, false, false], 'verso destra non c\'è un fondo');
    assert(!S.atEnd(-300, 0, 10), 'card senza larghezza');
  });

  test('swipe.stage: che cosa succede lasciando la card dov\'è', () => {
    assertEqual([139, 140, 350].map(x => S.stage(x, WIDTH)), [null, 'done', 'done'], 'verso destra dal 40%');
    assertEqual([0, -104, -105, -209, -300].map(x => S.stage(x, WIDTH)), [null, null, 'later', 'later', 'later'], 'verso sinistra dal 30%');
    assertEqual(S.stage(-300, WIDTH, { removing: true }), 'delete', 'fermo in fondo');
    assertEqual(S.stage(300, WIDTH, { removing: true }), 'done', 'verso destra non si elimina mai');
    assertEqual([S.stage(10, 0), S.stage(-10, 0, { removing: true })], [null, null], 'card senza larghezza');
  });

  test('swipe.laterFrom: «Domani» vale da quando la scritta si legge intera, mai oltre metà card', () => {
    assertEqual([S.laterFrom(WIDTH), S.laterFrom(WIDTH, 78), S.laterFrom(WIDTH, 126), S.laterFrom(WIDTH, 260)], [105, 105, 126, 175]);
    assertEqual([-125, -126].map(x => S.stage(x, WIDTH, { label: 126 })), [null, 'later'], 'con il testo grande');
    assertEqual(S.stage(0, 100, { label: 0 }), null);
  });

  test('swipe.velocity: px/ms degli ultimi 100 ms; il dito fermo prima di lasciare non è un colpo veloce', () => {
    assertEqual(S.velocity([{ x: 0, t: 0 }, { x: 50, t: 50 }, { x: 100, t: 100 }]), 1);
    assertEqual(S.velocity([{ x: 0, t: 0 }, { x: 10, t: 200 }, { x: 60, t: 250 }]), 1, 'contano solo gli ultimi 100 ms');
    assertEqual(S.velocity([{ x: 300, t: 0 }, { x: 240, t: 40 }, { x: 200, t: 80 }]), -1.25, 'verso sinistra: negativa');
    assertEqual(S.velocity([{ x: 0, t: 0 }, { x: 100, t: 50 }, { x: 100, t: 300 }]), 0, 'fermo per 250 ms');
    assertEqual([S.velocity([{ x: 5, t: 1 }]), S.velocity([]), S.velocity(null)], [0, 0, 0]);
  });

  test('swipe.decide: oltre una soglia, oppure un colpo veloce di almeno 48 px nella stessa direzione', () => {
    assertEqual(S.decide(140, WIDTH, 0), 'done', 'soglia, lentamente');
    assertEqual(S.decide(139, WIDTH, 0.2), null, 'sotto la soglia e lento: torna al suo posto');
    assertEqual(S.decide(-105, WIDTH, -0.1), 'later');
    assertEqual(S.decide(-104, WIDTH, -0.2), null);
    assertEqual(S.decide(-250, WIDTH, 0, { removing: true }), 'delete', 'fermo in fondo');
    assertEqual(S.decide(-110, WIDTH, 0, { label: 126 }), null, 'la scritta non è ancora intera');
    assertEqual(S.decide(-60, WIDTH, -0.9, { label: 126 }), 'later', 'un colpo veloce non la deve leggere');
    assertEqual(S.decide(48, WIDTH, 0.5), 'done', 'colpo veloce');
    assertEqual(S.decide(-60, WIDTH, -0.9), 'later', 'colpo veloce verso sinistra: rimanda');
    assertEqual(S.decide(-340, WIDTH, -3), 'later', 'anche se arriva in fondo: di corsa non elimina');
    assertEqual(S.decide(47, WIDTH, 2), null, 'veloce ma troppo corto');
    assertEqual(S.decide(60, WIDTH, 0.49), null, 'appena troppo lento');
    assertEqual(S.decide(200, WIDTH, -0.6), null, 'colpo veloce all\'indietro: annulla anche oltre la soglia');
    assertEqual(S.decide(-200, WIDTH, 0.6), null);
    assertEqual(S.decide(-300, WIDTH, 0.6, { removing: true }), null, 'anche con «Elimina» davanti');
    assertEqual(S.decide(0, WIDTH, 3), null, 'al suo posto');
  });

  test('swipe.track: di lato la card parte da dove si decide, senza saltare, e segue il dito', () => {
    const g = S.track(100, 300, 0, WIDTH);
    assertEqual(g.state, 'wait');
    assertEqual(g.move(106, 301, 16), 'wait', '6 px: ancora niente');
    assertEqual(g.move(112, 302, 32), 'swipe', '12 px di lato: scorre');
    assertEqual(g.x, 0, 'nessun salto');
    g.move(172, 310, 48);
    assertEqual(g.x, 60, 'poi segue il dito, anche se va un po\' in verticale');
    g.move(1000, 310, 64);
    assertEqual(g.x, WIDTH, 'al massimo una larghezza');
    assertEqual(g.width, WIDTH);
  });

  test('swipe.track: un gesto in verticale è della pagina fino alla fine', () => {
    const g = S.track(100, 300, 0, WIDTH);
    assertEqual(g.move(104, 315, 16), 'scroll');
    assertEqual(g.move(250, 315, 32), 'scroll', 'anche se poi va di lato');
    assertEqual(g.x, 0);
    assertEqual(g.release(), null);
  });

  test('swipe.track: rilascio oltre la soglia, colpo veloce, sotto la soglia, tocco e annullamento', () => {
    const slow = S.track(40, 300, 0, WIDTH);
    [[60, 100], [120, 300], [200, 500], [202, 700]].forEach(([x, t]) => slow.move(x, 300, t));
    assertEqual(slow.x, 142, 'dal punto in cui ha cominciato a scorrere');
    assertEqual(slow.release(), 'done', '142 px su 350 (oltre i 140 della soglia), lentamente');
    assertEqual(slow.state, 'end');
    assertEqual(slow.move(300, 300, 800), 'end', 'dopo il rilascio non si muove più');

    const flick = S.track(300, 300, 0, WIDTH);
    [[288, 8], [260, 24], [230, 40]].forEach(([x, t]) => flick.move(x, 300, t));
    assertEqual(flick.x, -58);
    assertEqual(flick.release(), 'later', '58 px a quasi 2 px/ms verso sinistra');

    const back = S.track(100, 300, 0, WIDTH);
    [[120, 100], [180, 300], [190, 500]].forEach(([x, t]) => back.move(x, 300, t));
    assertEqual(back.release(), null, '70 px lentamente: torna al suo posto');

    const tap = S.track(100, 300, 0, WIDTH);
    tap.move(103, 302, 40);
    assertEqual(tap.release(), null, 'un tocco: la spunta o la modifica, come sempre');

    const cancelled = S.track(100, 300, 0, WIDTH);
    cancelled.move(300, 300, 100);
    cancelled.cancel();
    assertEqual([cancelled.state, cancelled.release()], ['end', null], 'il browser si è preso il gesto');
  });

  /** Un dito verso sinistra: `points` [[x, t], …] da x = 340, su una card di 350 px che comincia a scorrere a 328. */
  function left(points) {
    const g = S.track(340, 300, 0, WIDTH);
    g.move(328, 300, 20);
    points.forEach(([x, t]) => g.move(x, 300, t));
    return g;
  }

  test('swipe.track: verso sinistra, piano: prima «Domani», poi in fondo «Elimina», e tornando indietro di nuovo «Domani»', () => {
    const g = left([[260, 300]]);
    assertEqual([g.x, g.stage], [-68, null], 'ancora niente');
    g.move(223, 300, 500);
    assertEqual([g.x, g.stage, g.rushing], [-105, 'later', false]);
    g.move(120, 300, 900);
    assertEqual([g.x, g.stage], [-208, 'later'], 'poco prima del fondo');
    g.move(117, 300, 950);
    assertEqual([g.x, g.stage, g.rushing], [-211, 'delete', false], 'in fondo, piano');
    g.move(60, 300, 1000);
    assertEqual(g.stage, 'delete', 'comparso, resta, anche se poi il dito corre');
    g.move(130, 300, 1400);
    assertEqual([g.x, g.stage], [-198, 'later'], 'tornando indietro');
    assertEqual(g.release(130, 1500), 'later');
    assertEqual(left([[223, 500], [117, 900], [100, 1000]]).release(100, 1050), 'delete', 'lasciato in fondo');
  });

  test('swipe.track: di corsa fino in fondo resta «Domani», e «Elimina» compare solo quando il dito si ferma', () => {
    const points = [[290, 40], [220, 80], [150, 120], [80, 160]]; // quasi 2 px/ms
    const fast = left(points);
    assertEqual([fast.x, fast.stage, fast.rushing], [-248, 'later', true]);
    assertEqual(fast.release(70, 170), 'later', 'un colpo veloce, anche lungo, non elimina');
    assertEqual(fast.rushing, false, 'finito il gesto');

    const still = left(points);
    still.rest(30);
    assertEqual([still.stage, still.rushing], ['later', true], 'fermo da 30 ms: ancora di corsa');
    still.rest(100);
    assertEqual([still.x, still.stage, still.rushing], [-248, 'delete', false], 'fermo da un po\': adesso si legge «Elimina»');
    assertEqual(still.release(80, 400), 'delete');

    const lifted = left(points);
    assertEqual(lifted.release(80, 400), 'later', 'il dito si alza prima che «Elimina» compaia: succede quello che si legge');
  });

  test('swipe.track: un gesto partito da metà card arriva a «Elimina» al bordo dello schermo', () => {
    const g = S.track(210, 300, 0, WIDTH);
    [[199, 50], [120, 400], [60, 700]].forEach(([x, t]) => g.move(x, 300, t));
    assertEqual([g.x, g.stage], [-139, 'later']);
    g.move(56, 300, 800);
    assertEqual([g.x, g.stage], [-143, 'delete'], 'più in là non si può andare');
    const rest = S.track(210, 300, 0, WIDTH);
    assertEqual([rest.rest(100), rest.rushing], ['wait', false], 'prima di scorrere, fermarsi non conta');
  });

  test('swipe.track: con una scritta lunga «Domani» aspetta che si legga', () => {
    const g = left([[218, 500]]);
    assertEqual([g.x, g.stage], [-110, 'later']);
    g.reveal(126);
    assertEqual(g.stage, null, 'adesso si sa quanto è lunga');
    g.move(202, 300, 600);
    assertEqual([g.x, g.stage], [-126, 'later']);
    assertEqual(g.release(202, 800), 'later');
  });
})();
