// The page's pen: Leon Sans written stroke by stroke (as lettering.js), pencil rings and lines, for the logbook's pages
// (book-spread.js) and for the words and marks over the things (createInk): one clear sheet over the scene, with a ring
// for the keyboard's place and three short arcs for a press, hidden while nothing is on it. Marks only: what a screen
// reader reads is in the real controls (seat-menu.js, book-view.js).
import LeonSans from '../../vendor/leonsans/leonsans.js';

export const EDGE = 20;   // the least room between a word and the window's edge, in CSS px
const PAPER = '#fffdf4', HALO = 'rgba(6,16,20,.78)';   // over the scene, one ink at every hour: paper-white, its soft dark edge holds it off sand and sky
const kept = new Map();
let slip = null;
function lettered(text, size, weight) {
  const key = `${text}|${size}|${weight}`; let l = kept.get(key);
  if (!l) { if (kept.size > 400) kept.clear(); kept.set(key, l = new LeonSans({ text, size, weight, tracking: size > 30 ? 0 : 0.3, color: ['#000'] })); }
  return l;
}
export const width = (text, size, weight = 520) => lettered(text, size, weight).rect.w;
/** text broken between words into lines no wider than max. */
export const wrap = (text, max, size, weight) => text.split(' ').reduce((out, w) => {
  const joined = out.length ? `${out[out.length - 1]} ${w}` : null;
  if (joined && width(joined, size, weight) <= max) out[out.length - 1] = joined; else out.push(w);
  return out;
}, []);
/** Where a word goes, wide to either side of its middle: at (x, y), or the nearest place clear of the words that are there
 * already (taken: [x0, y0, x1, y1] each) and of the edges of a window W by H. */
export function clearSpot(x, y, wide, size, taken, W, H) {
  const fit = (v, room, all) => (2 * room > all ? all / 2 : Math.max(room, Math.min(all - room, v))), across = (v) => fit(v, wide + EDGE, W), down = (v) => fit(v, size / 2 + EDGE, H);
  // round each word there is, the middles this one's may not come to
  const kept = taken.map(([x0, y0, x1, y1]) => [x0 - wide - size * 0.6, y0 - size * 0.85, x1 + wide + size * 0.6, y1 + size * 0.85]), free = (a, b) => !kept.some(([x0, y0, x1, y1]) => a > x0 && a < x1 && b > y0 && b < y1);
  let best = [across(x), down(y)], least = Infinity;
  if (free(...best)) return best;
  for (const a of [x, ...kept.flatMap((k) => [k[0], k[2]])].map(across)) for (const b of [y, ...kept.flatMap((k) => [k[1], k[3]])].map(down)) {
    const far = Math.hypot(a - x, b - y); if (far < least && free(a, b)) { least = far; best = [a, b]; }
  }
  return best;
}
/** text at (x, y), y its middle. o: { size, weight, colour, align (-1 from the left, 0, 1 to the right), p (0 to 1
 * written), halo (a soft edge of this colour, over a scene) }. */
export function word(g, text, x, y, { size, weight = 520, colour, align = 0, p = 1, halo = null }) {
  if (p <= 0) return;
  const l = lettered(text, size, weight), n = l.drawing.length, k = g.getTransform().a;
  l.color = [colour]; if (!halo) l.position(x - l.rect.w * (align + 1) / 2, y - l.rect.h / 2);
  for (let i = 0; i < n; i++) l.drawing[i].value = Math.min(1, Math.max(0, p * (n * 0.55 + 1) - i * 0.55));
  if (!halo) { g.save(); g.lineCap = g.lineJoin = 'round'; l.draw(g); g.restore(); return; }
  // with an edge: written on a slip of its own, then laid down whole. An edge drawn stroke by stroke costs a blur each, 30 ms for a line
  const pad = Math.ceil(size * 0.4), wide = Math.ceil((l.rect.w + 2 * pad) * k), high = Math.ceil((l.rect.h + 2 * pad) * k), s = (slip ??= document.createElement('canvas').getContext('2d'));
  if (s.canvas.width < wide || s.canvas.height < high) { s.canvas.width = Math.max(wide, s.canvas.width); s.canvas.height = Math.max(high, s.canvas.height); }
  s.setTransform(1, 0, 0, 1, 0, 0); s.clearRect(0, 0, wide, high); s.setTransform(k, 0, 0, k, 0, 0);
  s.lineCap = s.lineJoin = 'round'; l.position(pad, pad); l.draw(s);
  const lay = (off) => g.drawImage(s.canvas, 0, 0, wide, high, x - l.rect.w * (align + 1) / 2 - pad - off, y - l.rect.h / 2 - pad, wide / k, high / k);
  // the edge alone first (the slip itself out of sight, its shadow thrown back), then the letters once, so they stay thin
  g.save(); g.shadowColor = halo; g.shadowOffsetX = 9000 * k;
  g.shadowBlur = size * 0.8 * k; for (let i = 0; i < 3; i++) lay(9000);
  g.shadowBlur = size * 0.22 * k; for (let i = 0; i < 2; i++) lay(9000);
  g.restore(); lay(0);
}
/** A pencil line round a box, p of the way: once round and a little over its own start. seed: another hand's round. */
export function ring(g, [x0, y0, x1, y1], { colour, p = 1, seed = 1, width: line = 2.2 }) {
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, a = (x1 - x0) / 2, b = (y1 - y0) / 2;
  g.save(); g.strokeStyle = colour; g.lineWidth = line; g.lineCap = g.lineJoin = 'round'; g.beginPath();
  for (let i = 0; i <= 72; i++) {
    const t = Math.PI * 2.16 * p * i / 72, q = 1 + 0.035 * Math.sin(t * 1.7 + seed) + 0.03 * t / 6.28, u = t - 2.2;
    g.lineTo(cx + Math.cos(u) * a * q, cy + Math.sin(u) * b * q * (1 + 0.03 * Math.sin(t * 2.3 + seed * 3)));
  }
  g.stroke(); g.restore();
}
/** A pencil line from one point to another, not quite straight nor even. */
export function rule(g, [x0, y0], [x1, y1], { colour, width: line = 1.6, seed = 1 }) {
  const n = 24, len = Math.hypot(x1 - x0, y1 - y0) || 1, nx = -(y1 - y0) / len, ny = (x1 - x0) / len;
  const some = (k) => { const v = Math.sin(k * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };
  const at = (t) => { const w = Math.min(1, len / 120) * (Math.sin(t * 9 + seed) * 1.1 + (some(seed + Math.round(t * n)) - 0.5) * 0.8); return [x0 + (x1 - x0) * t + nx * w, y0 + (y1 - y0) * t + ny * w]; };
  g.save(); g.strokeStyle = colour; g.lineCap = 'round';
  for (let i = 0; i < n; i++) { g.globalAlpha = 0.72 + 0.28 * some(seed * 7 + i); g.lineWidth = line * (0.8 + 0.4 * some(seed + i * 3)); g.beginPath(); g.moveTo(...at(i / n)); g.lineTo(...at((i + 1) / n)); g.stroke(); }
  g.restore();
}

/** canvas: the sheet over the scene; large(): whether the player wants the words larger. Null where there is no 2D canvas (a test's stand-in DOM). */
export function createInk(canvas, large = () => false) {
  const g = canvas?.getContext?.('2d');
  if (!g) return null;
  let last = '', W = 0, H = 0;
  return {
    size: () => Math.min(40, Math.max(25, innerWidth * 0.0205)) * (large() ? 1.4 : 1),
    width,
    /** Draw these marks and nothing else: { text, x, y (its middle), p (0 to 1 written), size } a word,
     * { ring: [x0, y0, x1, y1], p }, { press: [x, y], n (arcs, 1 to 3), r }. */
    show(marks) {
      const key = marks.map((m) => `${m.text ?? ''}|${(m.ring ?? m.press ?? [m.x, m.y]).map((v) => Math.round(v * 2))}|${Math.round((m.p ?? 1) * 100)}|${m.n ?? ''}|${m.size ?? ''}`).join(';') + `;${innerWidth}x${innerHeight}`;
      if (key === last) return;
      last = key; canvas.hidden = !marks.length;
      if (!marks.length) return;
      const k = Math.min(2, devicePixelRatio || 1), w = Math.round(innerWidth * k), h = Math.round(innerHeight * k);
      if (w !== W || h !== H) { canvas.width = W = w; canvas.height = H = h; }
      g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, w, h); g.setTransform(k, 0, 0, k, 0, 0);
      for (const m of marks) {
        const p = m.p ?? 1;
        if (m.text) { word(g, m.text, m.x, m.y, { size: m.size, colour: PAPER, p, halo: HALO }); continue; }
        g.save(); g.shadowColor = HALO; g.shadowBlur = 6 * k; g.strokeStyle = PAPER; g.lineWidth = 2.2; g.lineCap = 'round';
        if (m.ring) { g.shadowColor = 'rgba(6,16,20,.9)'; for (let i = 0; i < 2; i++) ring(g, m.ring, { colour: '#fff6e0', p, width: 3 }); }   // pale with a dark edge: seen on the white lid by day and on the grass by night
        else for (let i = 0; i < m.n; i++) {   // arcs off its upper right, as a comic's bell
          g.beginPath(); g.arc(...m.press, m.r + i * 9, -1.15 - i * 0.04, -0.35 + i * 0.05); g.stroke();
          g.beginPath(); g.arc(...m.press, m.r + i * 9, Math.PI + 0.35 - i * 0.05, Math.PI + 1.15 + i * 0.04); g.stroke();
        }
        g.restore();
      }
    },
  };
}
