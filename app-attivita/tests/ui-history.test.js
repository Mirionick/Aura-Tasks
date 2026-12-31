/*
 * Test di «Completate» nella pagina (js/ui-history.js, P-012 passo 12.1; specifica in docs/completate.md): le card solo a
 * sezione aperta, i giorni, «Mostra altre», «Mostra le più recenti», l'arrivo da «Cerca» e la conferma di «Svuota». Con
 * una sezione finta che ha gli stessi id di quella vera.
 */
(function () {
  'use strict';

  const { test, assert, assertEqual } = window.AuraTest;
  const { historyUI: UI, utils } = window.Aura;

  const NOW = new Date(2026, 11, 17, 9, 40); // giovedì 17/12/2026

  /** Completate dalla più recente: [['17', 3], …] sono i giorni di dicembre con quante attività. */
  const done = days => days.flatMap(([day, count]) => Array.from({ length: count }, (_, i) => ({
    id: day + '-' + i, title: 'Attività ' + day + '-' + i, duration: 10, done: true,
    completedAt: utils.parseISODate('2026-12-' + day).getTime() + (9 * 60 - i) * 60000
  })));

  function element(tag, id, parent, hidden = false) {
    const node = document.createElement(tag);
    node.id = id;
    node.hidden = hidden;
    parent.appendChild(node);
    return node;
  }

  /** La sezione, come in index.html, e un ctx finto: `page.built` conta le card costruite, `page.cleared` i «Svuota». */
  function start(tasks) {
    const card = element('details', 'history', document.body, true);
    const summary = document.createElement('summary');
    card.appendChild(summary);
    const page = { card, built: 0, cleared: 0, synced: false };
    page.count = element('span', 'history-count', summary);
    page.tools = element('div', 'history-tools', card);
    page.clear = element('button', 'clear-completed', page.tools);
    page.confirm = element('div', 'history-confirm', card, true);
    page.text = element('p', 'history-confirm-text', page.confirm);
    page.text.tabIndex = -1;
    page.text.append(document.createElement('b'), ' ', document.createElement('span'));
    page.ok = element('button', 'history-confirm-ok', page.confirm);
    page.cancel = element('button', 'history-confirm-cancel', page.confirm);
    page.newer = element('button', 'history-newer', card, true);
    page.list = element('div', 'history-list', card);
    page.older = element('button', 'history-older', card, true);
    page.ui = UI.init({
      buildTask: task => {
        page.built++;
        const row = document.createElement('li');
        row.className = 'task';
        row.dataset.id = task.id;
        return row;
      },
      clear: () => {
        page.cleared++;
        if (!page.broken) page.render([]);
      },
      isSynced: () => page.synced,
      moving: change => change(),
      now: () => NOW
    });
    page.render = next => {
      page.ui.render(next, NOW);
      return page;
    };
    page.open = () => {
      card.open = true;
      page.ui.draw();
      return page;
    };
    page.close = () => {
      card.open = false;
      card.dispatchEvent(new Event('toggle')); // il browser lo manda un attimo dopo: qui subito
    };
    page.days = () => Array.from(page.list.children, day => day.querySelector('h3').textContent + ' ' + day.querySelectorAll('.task').length);
    page.shows = id => Boolean(page.list.querySelector('[data-id="' + id + '"]'));
    return page.render(tasks);
  }

  function historyTest(name, tasks, body) {
    test('completate (pagina): ' + name, () => {
      const page = start(tasks);
      try {
        body(page);
      } finally {
        page.card.remove();
      }
    });
  }

  historyTest('chiusa ha solo il numero: nessuna card, neanche ridisegnandola', done([['17', 20], ['16', 15], ['15', 1200]]), page => {
    page.render(done([['17', 21], ['16', 15], ['15', 1200]]));
    assertEqual([page.card.hidden, page.count.textContent, page.built, page.list.children.length], [false, '1236', 0, 0]);
    page.render([]);
    assert(page.card.hidden, 'senza completate non c\'è');
  });

  historyTest('aperta ha i giorni, e «Mostra altre» porta ai prossimi', done([['17', 20], ['16', 15], ['15', 31], ['14', 2]]), page => {
    page.open();
    assertEqual(page.days(), ['Oggi 20', 'Ieri 15']);
    assertEqual([page.built, page.newer.hidden, page.older.hidden], [35, true, false]);
    const [day] = page.list.children;
    assertEqual([day.getAttribute('aria-labelledby'), day.querySelector('h3').id, day.querySelector('.section__info').textContent, day.dataset.flip],
      ['history-2026-12-17', 'history-2026-12-17', '20 attività · 3 h 20 min', 'history:2026-12-17']);
    page.older.click();
    assertEqual(page.days(), ['Oggi 20', 'Ieri 15', 'Martedì 15 dicembre 31']);
    assertEqual(document.activeElement.textContent, 'Martedì 15 dicembre', 'il fuoco va al primo giorno nuovo');
    page.older.click();
    assertEqual([page.days().length, page.older.hidden], [4, true], 'finite');
    page.render(done([['17', 19], ['16', 15], ['15', 31], ['14', 2]]));
    assertEqual(page.days(), ['Oggi 19', 'Ieri 15', 'Martedì 15 dicembre 31', 'Lunedì 14 dicembre 2'], 'dopo una modifica resta dov\'era');
  });

  historyTest('chiudendola le card se ne vanno, e si ricomincia dalle più recenti', done([['17', 30], ['16', 30], ['15', 30]]), page => {
    page.open().older.click();
    assertEqual(page.days().length, 2);
    page.clear.click();
    page.close();
    assertEqual([page.list.children.length, page.older.hidden, page.confirm.hidden, page.tools.hidden], [0, true, true, false]);
    assertEqual(page.open().days(), ['Oggi 30']);
  });

  historyTest('da «Cerca» si apre dove sta la card', done([['17', 20], ['16', 15], ['10', 3], ['09', 40], ['01', 2]]), page => {
    page.ui.openTo('16-3');
    assert(page.card.open && page.shows('16-3') && page.newer.hidden, 'tra le prime: l\'elenco comincia come sempre');
    page.ui.openTo('10-1');
    assertEqual([page.days(), page.newer.hidden, page.older.hidden], [['Giovedì 10 dicembre 3', 'Mercoledì 9 dicembre 40'], false, false], 'lontana: dal suo giorno');
    page.ui.openTo('09-7');
    assertEqual(page.days().length, 2, 'già in vista: non cambia niente');
    page.render(done([['17', 21], ['16', 15], ['10', 3], ['09', 40], ['01', 2]]));
    assertEqual(page.days()[0], 'Giovedì 10 dicembre 3', 'una completata in più non sposta il giorno');
    page.ui.openTo('17-2');
    assert(page.shows('17-2') && page.newer.hidden, 'più recente: di nuovo dall\'inizio');
    page.ui.openTo('01-0');
    page.newer.click();
    assertEqual([page.days(), page.newer.hidden, document.activeElement.textContent], [['Oggi 21', 'Ieri 15'], true, 'Oggi']);
    page.ui.openTo('nessuna');
    assertEqual(page.days(), ['Oggi 21', 'Ieri 15']);
  });

  historyTest('un\'attività che non c\'è non apre la sezione', done([['17', 1]]), page => {
    page.ui.openTo('nessuna');
    assert(!page.card.open);
  });

  historyTest('«Svuota» chiede prima, e «Annulla» torna indietro', done([['17', 20], ['16', 15], ['15', 3]]), page => {
    page.open().clear.click();
    assertEqual([page.cleared, page.confirm.hidden, page.tools.hidden, document.activeElement.id], [0, false, true, 'history-confirm-text']);
    assertEqual(page.text.textContent, 'Eliminare 38 attività completate? Spariscono da qui e dall\'Agenda. Per trenta giorni le riprendi da «Eliminate di recente», nelle Impostazioni. Punti, serie e abitudini restano.', 'tutte, non solo quelle mostrate');
    page.synced = true;
    page.render(done([['17', 1]]));
    assertEqual(page.text.textContent, 'Eliminare l\'attività completata? Sparisce da qui e dall\'Agenda, anche sugli altri dispositivi. Per trenta giorni la riprendi da «Eliminate di recente», nelle Impostazioni. Punti, serie e abitudini restano.', 'il numero segue i dati');
    page.cancel.click();
    assertEqual([page.cleared, page.confirm.hidden, page.tools.hidden, document.activeElement.id], [0, true, false, 'clear-completed']);
    page.clear.click();
    page.ok.click();
    assertEqual([page.cleared, page.card.hidden, page.confirm.hidden, page.list.children.length], [1, true, true, 0]);
    page.render(done([['17', 1]]));
    assertEqual([page.card.hidden, page.confirm.hidden, page.days()], [false, true, ['Oggi 1']], 'dopo «Annulla» dell\'avviso tornano, senza la domanda');
  });

  historyTest('se «Svuota» non riesce a salvare, la sezione resta com\'era', done([['17', 2]]), page => {
    page.broken = true;
    page.open().clear.click();
    page.ok.click();
    assertEqual([page.cleared, page.days(), page.confirm.hidden, page.tools.hidden], [1, ['Oggi 2'], true, false]);
  });
})();
