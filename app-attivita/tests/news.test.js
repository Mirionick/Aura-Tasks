/*
 * Test delle novità (P-017, passo 17.3; specifica in docs/guida.md, «Le novità»): js/news.js. L'elenco è in ordine e ogni
 * novità ha la sua voce nella guida; su questo dispositivo contano solo quelle arrivate da quando si usa Aura; l'avviso le
 * dice una volta, e quelle non ancora viste si riconoscono.
 */
(function () {
  'use strict';

  const { test, assert, assertEqual } = window.AuraTest;
  const { news: N, guide: G, update: U, storage } = window.Aura;

  const topics = G.topicsFor({ server: true, voice: true, wide: true, browser: true });
  const current = U.versionNumber(U.VERSION);
  const versions = N.NEWS.map(([version]) => version);
  const ids = news => news.map(({ entry }) => entry.id);
  const at = (from, told = from, seen = told) => ({ from, told, seen });

  test('Novità: dalla più recente, nessuna di una versione che non c\'è ancora, e ognuna con la sua voce nella guida', () => {
    assert(versions.every((version, index) => index === 0 || version <= versions[index - 1]), versions.join(' '));
    assert(versions[0] <= current, 'la prima è della versione ' + versions[0] + ', l\'app è alla ' + current);
    const known = topics.flatMap(topic => topic.entries.map(entry => entry.id));
    const listed = N.NEWS.map(([, id]) => id);
    assertEqual(listed.filter(id => !known.includes(id)), []);
    assertEqual(new Set(listed).size, listed.length, 'una riga per voce: se una funzione cambia, si sposta la sua');
  });

  test('Novità: per chi comincia oggi niente è nuovo, per chi usava già Aura lo è la spesa e quello che è venuto dopo', () => {
    assertEqual(N.start(false, 84), at(84));
    assertEqual(N.list(N.start(false, current), topics), []);
    const before = N.list(N.start(true, current), topics);
    assertEqual(ids(before).slice(-4), ['domande', 'solite', 'spesa-parole', 'spesa']);
    assert(before.every(({ fresh }) => fresh));
  });

  test('Novità: quello che si è salvato si riconosce, il resto riparte da capo', () => {
    assertEqual(N.sanitize({ from: 77, told: 84, seen: 80, altro: 1 }), at(77, 84, 80));
    [null, undefined, 'testo', [], {}, { from: 77, told: 84 }, { from: 77, told: '84', seen: 80 }, { from: 0, told: 1, seen: 1 }, { from: 7.5, told: 8, seen: 8 }]
      .forEach(raw => assertEqual(N.sanitize(raw), null, JSON.stringify(raw)));
    assertEqual(storage.sanitizePrefs({ news: at(77, 84, 80) }).news, at(77, 84, 80), 'sta nelle preferenze di questo dispositivo');
    assertEqual(storage.sanitizePrefs(null).news, null);
  });

  test('Novità: quelle arrivate da quando si usa Aura; una vista resta, ma non è più da vedere', () => {
    const [first, second] = N.NEWS;
    const news = N.list(at(79, 79, second[0]), topics); // viste tutte, tranne l'ultima arrivata
    assertEqual(ids(news).slice(0, 2), [first[1], second[1]]);
    assertEqual(news.slice(0, 2).map(({ fresh, version }) => [version, fresh]), [[first[0], true], [second[0], false]]);
    assert(news.every(({ topic, entry }) => topic.entries.includes(entry)), 'ognuna sa di che argomento è');
    assertEqual([ids(N.fresh(news)), news.length], [[first[1]], 8], 'delle viste ne restano fino a otto in tutto');
    assertEqual(ids(N.list(at(79, 79, 80), topics)).slice(-2), ['domande', 'solite'], 'quelle da vedere ci sono tutte');
  });

  test('Novità: ne restano otto, ma quelle ancora da vedere ci sono tutte', () => {
    assert(N.NEWS.length > 8, 'se no qui non si prova niente');
    assertEqual(N.list(at(1, current), topics).length, 8);
    assertEqual(N.list(at(1), topics).length, N.NEWS.length);
  });

  test('Novità: di quello che su questo dispositivo non c\'è non si parla', () => {
    const alone = N.list(at(77), G.topicsFor({}));
    assertEqual([ids(alone).includes('domande'), ids(alone).includes('solite')], [false, true]);
  });

  test('Novità: l\'avviso dice solo quelle mai dette e mai viste', () => {
    assertEqual(N.untold(at(77, current), topics), [], 'già dette');
    assertEqual(N.untold(at(77, 77, current), topics), [], 'già viste nella guida');
    assertEqual(ids(N.untold(at(77, 81, 77), topics)).slice(-1), ['domande'], 'le altre non si ripetono');
    assertEqual(N.fresh(N.list(at(77, 81, 77), topics)).length >= 4, true, 'ma nella guida sono ancora da vedere');
  });

  test('Novità: di una sola l\'avviso dice il nome, di più quante sono', () => {
    const [one] = N.list(at(80, 80), topics).slice(-1);
    assertEqual(N.notice([one]), 'Novità: ricomprare le solite cose');
    assertEqual(N.notice([one, one, one]), 'Ci sono 3 novità in Aura');
    assertEqual([N.countText(1), N.countText(4)], ['1 da vedere', '4 da vedere']);
    N.list(at(1), topics).forEach(each => assert(N.notice([each]).length <= 52, 'su due righe del telefono piccolo: ' + N.notice([each])));
  });
})();
