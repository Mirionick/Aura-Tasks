/*
 * Test del disegno dell'immagine dell'anno (js/picture.js, P-018 passo 18.2; specifica in docs/anno.md): una stella per
 * attività, i mesi, i testi al loro posto e mai oltre i margini, i colori presi dal tema. Con un contesto 2D finto, che scrive
 * quello che gli si chiede; in fondo, su un canvas vero.
 */
(function () {
  'use strict';

  const { test, assert, assertEqual } = window.AuraTest;
  const { picture: PI, points: P, utils, year: Y } = window.Aura;

  const TODAY = '2026-12-29';
  const COLORS = {
    top: '#231867', bottom: '#3a28a6', glow: 'rgba(56, 214, 255, 0.22)', star: '#fff5d6', line: 'rgba(255, 245, 214, 0.4)',
    text: 'rgba(255, 255, 255, 0.86)', mark: '#ffffff', check: '#4b2fd0'
  };

  /** Un anno con questi completamenti per giorno e questi minuti di focus. */
  function card(days, focus = {}, year = 2026) {
    const stats = P.emptyStats();
    Object.keys(days).forEach(day => { stats.days[day] = { done: days[day], points: days[day] * 10 }; });
    return Y.picture({ ...stats, focus }, year, TODAY);
  }

  const FULL = () => card({ '2026-01-10': 4, '2026-05-01': 9, '2026-05-02': 3, '2026-05-03': 2, '2026-12-29': 7 }, { '2026-05-01': 2905 });

  /** Un contesto finto: tiene i testi, gli archi e i colori delle sfumature. Ogni lettera è larga metà della grandezza. */
  function pen() {
    const log = { texts: [], arcs: [], stops: [], rects: 0, curves: 0, lines: 0, strokes: 0 };
    const size = c => Number(/([\d.]+)px/.exec(c.font)[1]);
    const gradient = () => ({ addColorStop: (at, color) => log.stops.push(color) });
    const c = {
      font: '', fillStyle: '', strokeStyle: '', globalAlpha: 1, textAlign: '', textBaseline: '',
      createLinearGradient: gradient,
      createRadialGradient: gradient,
      measureText: text => ({ width: text.length * size(c) / 2 }),
      fillText: (text, x, y) => log.texts.push({ text: text.replace(/\u00a0/g, ' '), x, y, size: size(c), width: text.length * size(c) / 2, align: c.textAlign, color: c.fillStyle }),
      arc: (x, y, r) => log.arcs.push({ x, y, r, alpha: c.globalAlpha }),
      fillRect: () => { log.rects += 1; },
      quadraticCurveTo: () => { log.curves += 1; },
      lineTo: () => { log.lines += 1; },
      stroke: () => { log.strokes += 1; },
      beginPath: () => {}, moveTo: () => {}, fill: () => {}
    };
    return { c, log };
  }

  function drawn(what) {
    const { c, log } = pen();
    PI.draw(c, what, { colors: COLORS, font: 'Prova' });
    return log;
  }

  const stars = log => log.arcs.filter(({ alpha }) => alpha < 1);

  test('picture.draw: una stella per attività, in tre luci, e una grande per ogni mese con la sua linea', () => {
    const log = drawn(FULL());
    assertEqual([stars(log).length, Array.from(new Set(stars(log).map(({ alpha }) => alpha))).sort()], [25, [0.42, 0.66, 0.92]]);
    assertEqual(log.arcs.length - stars(log).length, 3 * 2 + 2, 'alone e stella per tre mesi, e il segno di Aura');
    assertEqual([log.curves, log.strokes], [4, 2], 'le quattro punte del mese più pieno; la linea dei mesi e la spunta del segno');
    assert(log.arcs.every(({ x, y, r }) => x - r > 0 && x + r < PI.WIDTH && y - r > 0 && y + r < PI.HEIGHT), 'niente tagliato dai bordi');
  });

  test('picture.draw: il titolo, i numeri con le loro parole, i mesi e il nome, dentro i margini', () => {
    const log = drawn(FULL());
    assertEqual(log.texts.map(({ text }) => text), ['Il mio 2026', '25', 'attività completate', 'in 5 giorni diversi', ...'GFMAMGLASOND', '48 h 25 min', '3 giorni', 'maggio', 'di focus', 'di fila',
      'il mese più pieno', 'Aura Tasks']);
    const edges = log.texts.map(({ x, width, align }) => (align === 'left' ? [x, x + width] : [x - width / 2, x + width / 2]));
    assert(edges.every(([left, right]) => left >= 56 && right <= PI.WIDTH - 56), 'i margini: ' + JSON.stringify(edges));
    const [values, words] = [log.texts.slice(16, 19), log.texts.slice(19, 22)];
    assertEqual([values, words].map(row => new Set(row.map(({ size, y }) => size + '/' + y)).size), [1, 1], 'i tre numeri hanno la stessa grandezza, e così le parole');
    assertEqual(values.map(({ x }) => x), words.map(({ x }) => x));
    assert(values.slice(1).every(({ x, width }, i) => x - width / 2 > values[i].x + values[i].width / 2), 'e non si toccano');
  });

  test('picture.draw: un testo troppo lungo si rimpicciolisce, gli altri restano come sono', () => {
    const sizes = what => drawn(what).texts.map(({ text, size }) => [text, size]);
    const [title, done] = sizes(FULL());
    const long = sizes({ ...FULL(), done: '1.234.567.890' });
    assertEqual(long[0], title);
    assert(long[1][1] < done[1] && long[1][1] * 13 / 2 <= PI.WIDTH - 2 * 56, String(long[1]));
  });

  test('picture.draw: con poco non ci sono la linea, i mesi grandi né i numeri, e il resto scende un po\'', () => {
    const small = drawn(card({ '2026-12-28': 9, '2026-12-29': 3 }));
    assertEqual(small.texts.map(({ text }) => text), ['Il mio 2026', '12', 'attività completate', 'in 2 giorni diversi', 'Dic', 'Aura Tasks']);
    assertEqual([stars(small).length, small.curves, small.strokes], [12, 0, 1]);
    const full = drawn(FULL());
    assert(small.texts[0].y > full.texts[0].y && small.texts[4].y > full.texts[4].y);
    assertEqual(small.texts[5].y, full.texts.slice(-1)[0].y, 'il nome resta in fondo');
  });

  test('picture.draw: le sfumature finiscono nello stesso colore, trasparente', () => {
    const { stops } = drawn(FULL());
    assertEqual(stops.slice(0, 4), ['#231867', '#3a28a6', 'rgba(56, 214, 255, 0.22)', 'rgba(56, 214, 255, 0)']);
    assertEqual(stops.slice(4, 6), ['rgba(255, 245, 214, 0.55)', 'rgba(255, 245, 214, 0)']);
  });

  test('picture: i colori vengono dal tema, e il file dice di che anno è', () => {
    const asked = [];
    const colors = PI.colorsOf(name => { asked.push(name); return name; });
    assertEqual([asked.length, colors.star, colors.check], [8, '--sky-star', '--hero-top']);
    assertEqual(PI.fileName(2026), 'aura-2026.png');
  });

  test('picture.draw: su un canvas vero, il cielo è del suo colore e ci sono le stelle', () => {
    const canvas = document.createElement('canvas');
    canvas.width = PI.WIDTH;
    canvas.height = PI.HEIGHT;
    const c = canvas.getContext('2d');
    PI.draw(c, card({ [utils.addDays(TODAY, -40)]: 30, [TODAY]: 40 }), { colors: COLORS, font: 'sans-serif' });
    assertEqual(Array.from(c.getImageData(2, 2, 1, 1).data), [35, 24, 103, 255], 'in alto il colore di partenza');
    const sky = c.getImageData(0, 492, PI.WIDTH, 540).data;
    let bright = 0;
    for (let i = 0; i < sky.length; i += 4) if (sky[i] > 200 && sky[i + 1] > 190) bright += 1;
    assert(bright > 200, 'pixel di stelle: ' + bright);
  });
})();
