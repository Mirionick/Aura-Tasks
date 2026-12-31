/*
 * Aura Tasks — l'immagine dell'anno (P-018, passo 18.2; specifica in docs/anno.md): il cielo, quante attività e al massimo tre
 * numeri, disegnati su un <canvas> da tenere o da mandare. La disegna il dispositivo: non passa dal server. Che cosa ci va lo
 * decide Aura.year.picture(); qui c'è solo il disegno, su un contesto 2D. Il foglio sta in js/ui-picture.js.
 */
(function (Aura) {
  'use strict';

  const { width: SKY_WIDTH, side: SKY_SIDE } = Aura.year.YEAR.sky;

  const WIDTH = 1080;
  const HEIGHT = 1350; // quattro quinti: nelle chat e nelle foto si vede intera
  const SIDE = 56;     // il margine ai lati
  const GAP = 28;      // lo spazio tra un numero e l'altro
  const SCALE = (WIDTH - 2 * SIDE) / SKY_WIDTH; // dalle unità del cielo ai pixel
  const SKY_TOP = 492;
  const LOW = 52;      // senza numeri sotto, il resto scende di tanto
  const NAME = 'Aura Tasks';

  // Le righe: dove poggia il testo, quanto è grande e quanto è spesso. I pesi sono centinaia: gli altri non tutti i browser li sanno
  const LINES = {
    title: { y: 126, size: 54, weight: 700 },
    done: { y: 336, size: 220, weight: 800 },
    label: { y: 408, size: 50, weight: 700 },
    days: { y: 464, size: 38, weight: 500 },
    months: { y: 1082, size: 32, weight: 700 },
    value: { y: 1180, size: 58, weight: 800 },
    word: { y: 1226, size: 32, weight: 500 },
    brand: { y: 1308, size: 32, weight: 700 }
  };
  const LIGHTS = [0.42, 0.66, 0.92]; // le stelle, dalle più tenui: come nella pagina
  const BIG = { r: 3, halo: 13, glint: 8.5, line: 1.4 }; // le stelle dei mesi e la loro linea, in unità del cielo: come nella pagina

  /** I colori, dalle variabili CSS del tema: `read(nome)` ne dà il valore. */
  function colorsOf(read) {
    return {
      top: read('--sky-top'), bottom: read('--sky-bottom'), glow: read('--sky-glow'),
      star: read('--sky-star'), line: read('--sky-line'), text: read('--sky-text'),
      mark: read('--hero-text'), check: read('--hero-top')
    };
  }

  const fileName = year => 'aura-' + year + '.png';

  /** Lo stesso colore con un'altra opacità: una sfumatura verso `transparent`, che è nero, lascerebbe un alone scuro. */
  function withAlpha(c, color, alpha) {
    c.fillStyle = color;
    const value = String(c.fillStyle); // il contesto lo riscrive: «#rrggbb», oppure «rgba(r, g, b, a)»
    const parts = value.charAt(0) === '#'
      ? [1, 3, 5].map(at => parseInt(value.slice(at, at + 2), 16))
      : value.match(/[\d.]+/g).slice(0, 3);
    return 'rgba(' + parts.join(', ') + ', ' + alpha + ')';
  }

  /** Una luce tonda, che dal centro sfuma nel niente. */
  function light(c, x, y, radius, from, color) {
    const gradient = c.createRadialGradient(x, y, 0, x, y, radius);
    gradient.addColorStop(0, from);
    gradient.addColorStop(1, withAlpha(c, color, 0));
    c.fillStyle = gradient;
  }

  function circle(c, x, y, radius) {
    c.beginPath();
    c.arc(x, y, radius, 0, 2 * Math.PI);
    c.fill();
  }

  function backdrop(c, colors) {
    const sky = c.createLinearGradient(0, 0, 0, HEIGHT);
    sky.addColorStop(0, colors.top);
    sky.addColorStop(1, colors.bottom);
    c.fillStyle = sky;
    c.fillRect(0, 0, WIDTH, HEIGHT);
    light(c, WIDTH * 0.82, HEIGHT * 0.5, WIDTH * 0.78, colors.glow, colors.glow);
    c.fillRect(0, 0, WIDTH, HEIGHT);
  }

  /** La grandezza, al massimo quella di `line`, con cui tutti i testi stanno in `max` pixel. */
  function fitted(c, texts, { size, weight }, font, max) {
    c.font = weight + ' ' + size + 'px ' + font;
    const widest = Math.max(...texts.map(text => c.measureText(text).width));
    return widest > max ? Math.floor(size * max / widest) : size;
  }

  /** Il cielo, con le stelle delle attività, la linea dei mesi e le loro stelle grandi. `top` è dove comincia. */
  function stars(c, sky, top, colors) {
    const at = ({ x, y }) => [SIDE + x * SCALE, top + y * SCALE];
    c.fillStyle = colors.star;
    sky.layers.forEach((layer, i) => {
      c.globalAlpha = LIGHTS[i];
      c.beginPath();
      layer.forEach(star => {
        const [x, y] = at(star);
        c.moveTo(x + star.r * SCALE, y);
        c.arc(x, y, star.r * SCALE, 0, 2 * Math.PI);
      });
      c.fill();
    });
    c.globalAlpha = 1;
    if (!sky.months.length) return;
    c.strokeStyle = colors.line;
    c.lineWidth = BIG.line * SCALE;
    c.lineJoin = 'round';
    c.beginPath();
    sky.months.forEach((month, i) => c[i ? 'lineTo' : 'moveTo'](...at(month)));
    c.stroke();
    sky.months.forEach(month => {
      const [x, y] = at(month);
      light(c, x, y, BIG.halo * SCALE, withAlpha(c, colors.star, 0.55), colors.star);
      circle(c, x, y, BIG.halo * SCALE);
      c.fillStyle = colors.star;
      circle(c, x, y, BIG.r * SCALE);
      if (month.isBest) glint(c, x, y, BIG.glint * SCALE);
    });
  }

  /** Le quattro punte della stella del mese più pieno. */
  function glint(c, x, y, size) {
    c.beginPath();
    c.moveTo(x, y - size);
    [[1, 0], [0, 1], [-1, 0], [0, -1]].forEach(([dx, dy]) => c.quadraticCurveTo(x, y, x + dx * size, y + dy * size));
    c.fill();
  }

  /** In fondo, al centro: il segno di Aura e il suo nome. */
  function brand(c, { colors, font }) {
    const { y, size, weight } = LINES.brand;
    const mark = 44;
    const unit = mark / 32; // il segno è disegnato in un quadrato di 32, come nell'intestazione
    c.font = weight + ' ' + size + 'px ' + font;
    const left = (WIDTH - mark - 14 - c.measureText(NAME).width) / 2;
    const middle = y - size * 0.36;
    c.fillStyle = withAlpha(c, colors.mark, 0.16);
    circle(c, left + mark / 2, middle, 15 * unit);
    c.fillStyle = colors.mark;
    circle(c, left + mark / 2, middle, 9.5 * unit);
    c.strokeStyle = colors.check;
    c.lineWidth = 2.6 * unit;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(left + 12 * unit, middle + 0.4 * unit);
    c.lineTo(left + 14.9 * unit, middle + 3.3 * unit);
    c.lineTo(left + 20.2 * unit, middle - 2.5 * unit);
    c.stroke();
    c.textAlign = 'left';
    c.fillStyle = colors.text;
    c.fillText(NAME, left + mark + 14, y);
    c.textAlign = 'center';
  }

  /** Disegna `card` (Aura.year.picture) sul contesto `c` di un canvas di WIDTH × HEIGHT. `font` è la famiglia dei caratteri. */
  function draw(c, card, { colors, font }) {
    const down = card.numbers.length ? 0 : LOW;
    const wide = WIDTH - 2 * SIDE;
    const write = (texts, line, color, max, xOf, y = line.y) => {
      const size = fitted(c, texts, line, font, max);
      c.font = line.weight + ' ' + size + 'px ' + font;
      c.fillStyle = color;
      texts.forEach((text, i) => c.fillText(text, xOf(i), y));
    };
    const center = () => WIDTH / 2;
    c.textAlign = 'center';
    c.textBaseline = 'alphabetic';
    backdrop(c, colors);
    write([card.title], LINES.title, colors.text, wide, center, LINES.title.y + down);
    write([card.done], LINES.done, colors.star, wide, center, LINES.done.y + down);
    write([card.doneLabel], LINES.label, colors.text, wide, center, LINES.label.y + down);
    write([card.days], LINES.days, colors.text, wide, center, LINES.days.y + down);
    stars(c, card.sky, SKY_TOP + down, colors);
    const column = (SKY_WIDTH - 2 * SKY_SIDE) / card.months.length;
    write(card.months, LINES.months, colors.text, column * SCALE - 8, i => SIDE + (SKY_SIDE + (i + 0.5) * column) * SCALE, LINES.months.y + down);
    const room = wide / card.numbers.length;
    if (card.numbers.length) {
      const middle = i => SIDE + (i + 0.5) * room;
      write(card.numbers.map(number => number.value), LINES.value, colors.star, room - GAP, middle);
      write(card.numbers.map(number => number.label), LINES.word, colors.text, room - GAP, middle);
    }
    brand(c, { colors, font });
  }

  Aura.picture = { WIDTH, HEIGHT, colorsOf, fileName, draw };
})(window.Aura = window.Aura || {});
