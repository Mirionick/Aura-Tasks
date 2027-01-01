/*
 * Aura Tasks — «Conta da quando la fai» e «Finisce», nella riga «Si ripete» del foglio di un'attività (P-021, passo 21.2; specifica
 * in docs/ripetizioni.md). Le regole e le frasi stanno in js/repeat.js; la regola scelta la tiene app.js.
 */
(function (Aura) {
  'use strict';

  const { utils, repeat: RP } = Aura;

  const TIMES = 10;    // «Dopo 10 volte», finché non se ne scelgono altre
  const TIMES_MIN = 2; // una volta sola non si ripete

  /**
   * `els`: { since (la riga dell'interruttore), sinceInput, box («Finisce»), chips, picker, label, input, stepper, count }.
   * `onChange(rule)` dopo una scelta fatta a mano: la regola nuova. Restituisce:
   * - draw(rule, date): mostra la regola di una volta del giorno `date`; null se non si ripete, e qui non c'è niente;
   * - reset(): un'altra attività: «Dopo … volte» riparte da 10.
   */
  function createField(els, { onChange }) {
    const chips = Array.from(els.chips.querySelectorAll('[data-end]'));
    let rule = null;
    let date = '';
    let times = TIMES; // le ultime viste: chi tocca «Mai» e poi ci ripensa le ritrova
    let nth = 1;

    const endOf = () => (rule.until ? 'day' : rule.times ? 'times' : 'never');
    /** Al meno quante volte: quelle già cominciate non si tolgono. */
    const least = () => Math.max(TIMES_MIN, nth);

    function draw(next, day) {
      rule = next;
      date = day;
      els.since.hidden = !rule || !RP.canCountFromDone(rule);
      els.box.hidden = !rule;
      if (!rule) return;
      if (rule.times) [times, nth] = [rule.times, RP.turnOf(rule)];
      const end = endOf();
      els.sinceInput.checked = Boolean(rule.from);
      chips.forEach(chip => {
        chip.setAttribute('aria-pressed', String(chip.dataset.end === end));
        if (chip.dataset.end === 'times') chip.textContent = 'Dopo ' + RP.timesText(times);
      });
      els.picker.hidden = end !== 'day';
      if (rule.until) {
        if (els.input.value !== rule.until) els.input.value = rule.until;
        els.input.min = rule.until < date ? rule.until : date;
        els.label.textContent = utils.formatShortDate(rule.until, utils.todayISO());
      }
      els.stepper.hidden = end !== 'times';
      els.count.textContent = RP.timesText(times);
      els.stepper.querySelectorAll('[data-times]').forEach(button => {
        button.setAttribute('aria-disabled', String(times === (button.dataset.times === '1' ? RP.TIMES_MAX : least())));
      });
    }

    /** Una delle tre. «Un giorno» comincia da quello in cui cadrebbe l'ultima di quelle volte. */
    function pick(end) {
      if (!rule || end === endOf()) return;
      const counted = RP.withEnd(rule, { times, nth });
      if (end === 'times') onChange(counted);
      else onChange(RP.withEnd(rule, { until: end === 'day' ? RP.lastDay(counted, date, utils.todayISO()) : null }));
    }

    /** Il giorno scelto nel calendario. A metà di una data scritta con la tastiera non c'è ancora niente: resta quello di prima. */
    function pickDay() {
      const day = els.input.value;
      if (rule && utils.isISODate(day) && day !== rule.until) onChange(RP.withEnd(rule, { until: day }));
    }

    /** − e +. */
    function step(direction) {
      if (!rule || !rule.times) return;
      const next = Math.min(RP.TIMES_MAX, Math.max(least(), times + direction));
      if (next !== times) onChange(RP.withEnd(rule, { times: next, nth }));
    }

    els.sinceInput.addEventListener('change', () => {
      if (rule) onChange(RP.withFromDone(rule, els.sinceInput.checked));
    });
    els.chips.addEventListener('click', event => {
      const chip = event.target.closest('[data-end]');
      if (chip) pick(chip.dataset.end);
    });
    ['input', 'change'].forEach(type => els.input.addEventListener(type, pickDay));
    els.input.addEventListener('blur', () => {
      if (rule && rule.until) els.input.value = rule.until; // svuotata, o lasciata a metà
    });
    Aura.hold.repeatOnHold(els.stepper, '[data-times]', button => step(Number(button.dataset.times)));

    return {
      draw,
      reset: () => {
        [times, nth] = [TIMES, 1];
      }
    };
  }

  Aura.repeatEndUI = { TIMES, TIMES_MIN, createField };
})(window.Aura = window.Aura || {});
