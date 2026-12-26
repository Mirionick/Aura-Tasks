/*
 * Test dello schermo che resta acceso (js/awake.js), con un blocco finto: chi lo chiede, chi lo lascia, la pagina nascosta e
 * il telefono che dice di no. Quello vero si prova sul telefono: qui la pagina non deve tenere acceso niente.
 */
(function () {
  'use strict';

  const { test, assertEqual } = window.AuraTest;

  /** Un telefono finto: quante volte gli è stato chiesto, e se adesso lo schermo è bloccato acceso. */
  function phone({ refuses = false } = {}) {
    const state = { asked: 0, on: false, hidden: false, refuses, lock: null };
    const screen = window.Aura.awake.create({
      isHidden: () => state.hidden,
      request: () => {
        state.asked++;
        if (state.refuses) return Promise.reject(new Error('batteria scarica'));
        let onRelease = () => {};
        state.on = true;
        state.lock = {
          addEventListener: (name, fn) => { onRelease = fn; },
          release: () => {
            state.on = false;
            onRelease();
            return Promise.resolve();
          }
        };
        return Promise.resolve(state.lock);
      }
    });
    return { state, screen };
  }
  const soon = () => new Promise(resolve => setTimeout(resolve, 0));

  test('schermo acceso: finché serve a qualcuno, chiesto una volta sola', async () => {
    const { state, screen } = phone();
    screen.drop('focus');
    assertEqual([state.asked, state.on], [0, false], 'non serve a nessuno');
    screen.keep('focus');
    screen.keep('focus');
    screen.keep('spunta');
    await soon();
    screen.keep('focus');
    assertEqual([state.asked, state.on], [1, true]);
    screen.drop('focus');
    assertEqual(state.on, true, 'serve ancora a chi spunta');
    screen.drop('spunta');
    assertEqual(state.on, false);
  });

  test('schermo acceso: lasciato prima che il telefono risponda', async () => {
    const { state, screen } = phone();
    screen.keep('focus');
    screen.drop('focus');
    await soon();
    assertEqual([state.asked, state.on], [1, false]);
    screen.keep('focus');
    await soon();
    assertEqual([state.asked, state.on], [2, true]);
  });

  test('schermo acceso: con la pagina nascosta lo toglie il telefono, e tornando si richiede', async () => {
    const { state, screen } = phone();
    screen.keep('focus');
    await soon();
    state.hidden = true;
    state.lock.release();
    screen.sync();
    screen.keep('spunta');
    assertEqual([state.asked, state.on], [1, false], 'nascosta non si chiede');
    state.hidden = false;
    screen.sync();
    await soon();
    assertEqual([state.asked, state.on], [2, true]);
  });

  test('schermo acceso: se il telefono dice di no si continua lo stesso, e la volta dopo si riprova', async () => {
    const { state, screen } = phone({ refuses: true });
    screen.keep('focus');
    await soon();
    assertEqual([state.asked, state.on], [1, false]);
    state.refuses = false;
    screen.keep('focus');
    await soon();
    assertEqual([state.asked, state.on], [2, true]);
  });
})();
