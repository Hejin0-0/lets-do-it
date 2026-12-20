import { rng } from './kit.js';

const ink = '#1f4245', paper = '#e9e1c5', red = '#9b4027';
const css = (value) => typeof value === 'number' ? '#' + value.toString(16).padStart(6, '0') : value;

function paint(c, color, x, y, w, h) {
  c.fillStyle = css(color);
  c.fillRect(x, y, w, h);
}

function type(c, string, x, y, size, color = ink, max = 1800) {
  c.font = 'bold ' + size + 'px "Helvetica Neue", Arial, sans-serif';
  c.fillStyle = css(color);
  c.fillText(string, x, y, max);
}

export const cards = [
  ['WALK', 'W A S D', 'Walk or swim', 'MOUSE  /  ARROWS', 'Look  /  Esc frees cursor', 'W  /  S   ON LADDERS', 'Climb up  /  down'],
  ['USE', 'E  /  CLICK', 'Use, hold or set down', 'Q   /   F', 'Throw or light lamp  /  Torch', 'R   /   M', 'Reset view  /  Mute'],
  ['TOUCH', 'DRAG LEFT  /  RIGHT', 'Move  /  Look', 'TAP  /  HOLD', 'Use  /  Throw or light', 'TAP THE GUIDE', 'Read the next card'],
];

function board(c) {
  const noise = rng(66);
  paint(c, '#755039', 0, 0, 2048, 912);
  for (let n = 0; n < 42000; n++) {
    paint(c, noise() > 0.5 ? '#351e1250' : '#dbad7d66', noise() * 2048, noise() * 912, noise() * 5, noise() * 6);
  }
  paint(c, ink, 22, 22, 2004, 162);
  type(c, 'MUNICIPAL  BATHS', 68, 131, 98, paper);
  c.textAlign = 'right';
  type(c, 'VISITOR  GUIDE', 1972, 121, 46, paper);
  c.textAlign = 'left';
  for (const [i, [title, ...lines]] of cards.entries()) {
    c.save();
    c.translate(40 + 666 * i, 211);
    c.rotate([0.006, -0.009, 0.008][i]);
    paint(c, '#23160e77', 6, 9, 629, 530);
    paint(c, paper, 0, 0, 629, 530);
    type(c, title, 44, 90, 68, red);
    paint(c, ink, 44, 114, 541, 5);
    for (let j = 0; j < 3; j++) {
      type(c, lines[2 * j], 44, 183 + j * 120, 44, ink, 542);
      type(c, lines[2 * j + 1], 44, 234 + j * 120, 43, '#393b30', 542);
    }
    for (const x of [18, 606]) {
      c.beginPath();
      c.arc(x, 18, 8, 0, Math.PI * 2);
      c.fillStyle = red;
      c.fill();
    }
    c.restore();
  }
  paint(c, '#eee1b9', 38, 777, 1972, 102);
  type(c, '01   ISLAND', 82, 844, 43);
  c.textAlign = 'center';
  type(c, 'FIRST AID   /   LIDO   /   GLASS BATHS', 1024, 844, 39, red, 628);
  c.textAlign = 'right';
  type(c, '02   SANCTUARY', 1964, 844, 43);
}

function dial(c) {
  c.translate(300, 300);
  c.fillStyle = paper;
  c.beginPath();
  c.arc(0, 0, 298, 0, Math.PI * 2);
  c.fill();
  c.textAlign = 'center';
  for (let i = 0; i < 60; i++) {
    const a = i * Math.PI / 30;
    c.save();
    c.rotate(a);
    paint(c, ink, -3, -284, 6, i % 5 === 0 ? 30 : 12);
    c.restore();
    if (i % 5 === 0) type(c, String(i / 5 || 12), Math.sin(a) * 210, -Math.cos(a) * 210 + 24, 66);
  }
  type(c, 'NORTH  •  PIER', 0, 110, 22, ink);
}

function lettering(c, { text, background, foreground, aspect }) {
  const h = 128, w = Math.min(1024, Math.round(h * aspect));
  paint(c, background, 0, 0, w, h);
  c.lineWidth = 3;
  c.strokeStyle = css(foreground);
  c.strokeRect(8, 8, w - 16, h - 16);
  c.textAlign = 'center';
  type(c, text, w / 2, 92, 80, foreground, w - 44);
}

const files = {
  notice: ['NOTICE OF CLOSURE', '29 AUG 1996', 'The diving hall is closed.', 'Loose tiles have fallen', 'from the west wall.', 'Return keys to the desk.', 'Leave the pump running', 'until the deep end is dry.', 'BUILDING SERVICES'],
  log: ['NIGHT REPORT', '16 SEP 1999', 'The roof is leaking again.', 'Someone sleeps beside', 'the lockers. Two blankets', 'and a tin of matches.', 'I left clean dressings', 'and water in the bag.', 'NORTH PIER WATCH'],
};

function record(c, [title, date, ...lines]) {
  paint(c, '#c3b893', 0, 0, 432, 612);
  paint(c, ink, 26, 24, 380, 56);
  type(c, title, 42, 63, 29, paper, 344);
  type(c, date, 38, 132, 23, red);
  for (let i = 0; i < 10; i++) paint(c, '#78654580', 22, 158 + i * 45, 388, 2);
  for (const [i, line] of lines.entries()) {
    type(c, line, 34, 196 + i * 45, 26, '#293630', 363);
  }
  c.translate(247,515);
  c.rotate(-.16);
  c.lineWidth = 4;
  c.strokeStyle = red;
  c.strokeRect(-5,-32,143,48);
  type(c, 'ARCHIVE', 7, 2, 26, red);
}

export function paperAtlas() {
  const sheet = document.createElement('canvas');
  sheet.width = 4096;
  sheet.height = 2048;
  const c = sheet.getContext('2d');
  const entries = new Map();
  let x = 4, y = 4, row = 0;
  function put(key, w, h, draw) {
    if (x + w > sheet.width - 4) {
      y += row + 8;
      x = 4;
      row = 0;
    }
    if (y + h > sheet.height - 4) throw Error('Out of space for signs');
    c.save();
    c.translate(x, y);
    draw(c);
    c.restore();
    entries.set(key, [x / sheet.width, 1 - (y + h) / sheet.height, w / sheet.width, h / sheet.height]);
    row = Math.max(row, h);
    x += w + 8;
  }
  put('guide', 2048, 912, board);
  put('dial', 600, 600, dial);
  put('vision', 480, 720, (c) => {
    paint(c, paper, 0, 0, 480, 720);
    c.textAlign = 'center';
    let y = 0;
    for (const [i, line] of ['E', 'F P', 'T O Z', 'L P E D', 'P E C F D', 'E D F C Z P', 'F E L O P Z D', 'D E F P O T E C'].entries()) {
      const height = 150 * 0.756 ** i;
      y += height + 19;
      type(c, line, 240, y, height, '#1a2829', 400);
    }
  });
  for (const [key, lines] of Object.entries(files)) put(key, 432, 612, (ctx) => record(ctx, lines));
  function locate(label) {
    const key = JSON.stringify(label);
    if (!entries.has(key)) put(key, Math.min(1024, Math.round(128 * label.aspect)), 128, (g) => lettering(g, label));
    return entries.get(key);
  }
  return { sheet, locate: (label) => entries.get(label) ?? locate(label) };
}
