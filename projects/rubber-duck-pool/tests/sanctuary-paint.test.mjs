import test from 'node:test';
import assert from 'node:assert/strict';
import { WashSim, paperHeight } from '../src/sanctuary/paint/wash-sim.js';
import { endStrokeOnRelease, smoothRgba } from '../src/sanctuary/paint/easel-paint.js';
import { BRUSHES, PALETTE, PAPERS, makeBrush } from '../src/sanctuary/paint/wash-presets.js';
import { BRUSH_VISUALS } from '../src/sanctuary/brush-icons.js';

const COLS = 160, ROWS = 120; // half the page's grid, same 800x600 canvas
const sim = (seed = 11, paper = PAPERS[0]) => new WashSim(COLS, ROWS, { seed, outW: 800, outH: 600, paper });
const pixels = (s) => { const px = new Uint8ClampedArray(COLS * ROWS * 4); s.shade(px); return px; };
const at = (px, u, v) => { const o = (Math.floor((1 - v) * ROWS) * COLS + Math.floor(u * COLS)) * 4; return [px[o], px[o + 1], px[o + 2]]; };
const brush = (id) => makeBrush(BRUSHES.find((b) => b.id === id));
const byName = (re) => PALETTE.find((p) => re.test(p.name));

// The demo hook's calls: pointer events with a synthetic clock, steps in between.
function wave(s, pigment, x0, y0, x1, y1) {
  s.setPigment(pigment);
  let t = 1000;
  s.down(x0, y0, 0.78, t);
  s.step(1 / 60);
  for (let i = 1; i <= 16; i++) {
    t += 36;
    s.move(x0 + ((x1 - x0) * i) / 16, y0 + ((y1 - y0) * i) / 16 + Math.sin((i / 16) * Math.PI * 2) * 0.025, 0.78, t);
    s.step(1 / 60); s.step(1 / 60);
  }
  s.up();
  for (let k = 0; k < 10; k++) s.step(1 / 60);
}
function demo(s) {
  s.brush = brush('mop');
  s.setParams({ size: 0.56, water: 0.76, load: 0.62, flow: 0.42, bleed: 0.7, edge: 0.65, granulation: 0.55 });
  wave(s, PALETTE[3].pigment, 0.1, 0.82, 0.44, 0.85);
  wave(s, PALETTE[5].pigment, 0.28, 0.86, 0.62, 0.8);
  for (let k = 0; k < 20; k++) s.step(1 / 60);
}
const dryOut = (s, max = 4000) => { let n = 0; while (s.step(1 / 60) && n < max) n++; return n; };

test('presets: the ten brush ids in the order the atelier and its icons use, a red at 3 and a blue at 5', () => {
  assert.deepEqual(BRUSHES.map((b) => b.id), ['round', 'detail', 'flat', 'hake', 'mop', 'dry', 'fan', 'sponge', 'spatter', 'sumi']);
  for (const b of BRUSHES) { assert.ok(BRUSH_VISUALS[b.id], b.id); assert.ok(b.name && b.hint, b.id); }
  for (const p of PALETTE) { assert.match(p.hex, /^#[0-9a-f]{6}$/); assert.equal(p.pigment.absorb.length, 3); }
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(PALETTE[3].hex.slice(i, i + 2), 16));
  assert.ok(r > g + 80 && r > b + 50, 'PALETTE[3] is a red');
  const [r5, g5, b5] = [1, 3, 5].map((i) => parseInt(PALETTE[5].hex.slice(i, i + 2), 16));
  assert.ok(b5 > r5 + 80 && b5 > g5 + 50, 'PALETTE[5] is a blue');
  assert.ok(PAPERS.length >= 1 && PAPERS.every((p) => p.name));
});

test('deterministic: same seed and calls give the same picture, another seed a different one', () => {
  const a = sim(11), b = sim(11), c = sim(12);
  for (const s of [a, b, c]) demo(s);
  assert.deepEqual(pixels(a), pixels(b));
  assert.notDeepEqual(pixels(a), pixels(c));
});

test('deterministic: after clear() the same calls replay exactly', () => {
  const s = sim(11);
  demo(s);
  const first = pixels(s);
  dryOut(s);
  s.clear();
  demo(s);
  assert.deepEqual(pixels(s), first);
});

test('colours mix like glazes: yellow + blue goes green, red + blue goes violet, and darker, not brighter', () => {
  const glaze = (p1, p2) => {
    const s = sim();
    s.brush = brush('round');
    for (const p of [p1, p2]) {
      if (!p) continue;
      s.setPigment(p.pigment);
      s.down(0.3, 0.5, -1, 0); s.move(0.7, 0.5, -1, 200); s.up();
      dryOut(s);
    }
    return at(pixels(s), 0.5, 0.5);
  };
  const yellow = byName(/primrose/i), blue = PALETTE[5], red = PALETTE[3];
  const y = glaze(yellow), bl = glaze(blue), green = glaze(yellow, blue), violet = glaze(red, blue);
  assert.ok(green[1] > green[0] && green[1] > green[2], `yellow over blue is green: ${green}`);
  assert.ok(violet[2] > violet[1] && violet[0] > violet[1], `red over blue is violet: ${violet}`);
  for (let c = 0; c < 3; c++) assert.ok(green[c] <= Math.min(y[c], bl[c]) + 1, 'a glaze never lightens a channel');
});

test('wet paint keeps changing after pen-up, then dries and the simulation sleeps', () => {
  const s = sim();
  s.brush = brush('round');
  s.down(0.3, 0.5, -1, 0); s.move(0.7, 0.5, -1, 200); s.up();
  const wet = pixels(s);
  for (let k = 0; k < 60; k++) s.step(1 / 60);
  assert.notDeepEqual(pixels(s), wet, 'a second of drying moves the paint');
  assert.ok(s.awake);
  const n = dryOut(s);
  assert.ok(n < 1200, `dry within 20 s of steps, took ${n}`);
  assert.equal(s.awake, false);
  s.takeDirty();
  const dry = pixels(s);
  assert.equal(s.step(1 / 60), false, 'a dry canvas does no work');
  assert.equal(s.takeDirty(), null, 'and changes no pixels');
  assert.deepEqual(pixels(s), dry);
});

test('fix() dries everything at once and is one undo step', () => {
  const s = sim();
  demo(s);
  assert.ok(s.awake === true || s.box !== null);
  const before = pixels(s);
  s.fix();
  assert.equal(s.awake, false);
  const fixed = pixels(s);
  assert.equal(s.step(1 / 60), false);
  assert.deepEqual(pixels(s), fixed);
  s.undo();
  assert.deepEqual(pixels(s), before, 'undo brings the wet paint back');
});

test('undo / redo step over strokes; a new stroke drops the redo branch', () => {
  const s = sim();
  s.brush = brush('round');
  const blank = pixels(s);
  s.down(0.2, 0.3, -1, 0); s.move(0.5, 0.3, -1, 200); s.up(); dryOut(s);
  const one = pixels(s);
  s.down(0.2, 0.6, -1, 0); s.move(0.5, 0.6, -1, 200); s.up(); dryOut(s);
  const two = pixels(s);
  s.undo();
  assert.deepEqual(pixels(s), one);
  s.redo();
  assert.deepEqual(pixels(s), two);
  s.undo(); s.undo();
  assert.deepEqual(pixels(s), blank);
  assert.equal(s.undo(), false, 'nothing left to undo is safe');
  s.redo();
  assert.deepEqual(pixels(s), one);
  s.down(0.6, 0.6, -1, 0); s.up();
  assert.equal(s.redo(), false, 'a new step after undo drops redo');
  s.clear();
  assert.deepEqual(pixels(s), blank);
  s.undo();
  assert.notDeepEqual(pixels(s), blank, 'clear is undoable');
});

test('a drying wash ends in a darker rim than just inside it', () => {
  const s = sim();
  s.brush = brush('round');
  s.setPigment(PALETTE[5].pigment);
  s.down(0.2, 0.5, -1, 0);
  for (let i = 1; i <= 20; i++) s.move(0.2 + (0.6 * i) / 20, 0.5, -1, i * 30);
  s.up();
  dryOut(s);
  const row = (y) => { let a = 0; for (let x = 60; x < 100; x++) a += s.d[0][y * COLS + x]; return a / 40; };
  const ys = Array.from({ length: ROWS }, (_, y) => y).filter((y) => row(y) > 0.01);
  // the edge is ragged (it follows the grain), so the rim is the darkest of the outer three rows
  const darkest = (rows) => rows.reduce((a, b) => (row(b) > row(a) ? b : a));
  const top = darkest(ys.slice(0, 3)), bottom = darkest(ys.slice(-3));
  assert.ok(row(top) > row(top + 2) * 1.2, `top rim ${row(top)} vs inside ${row(top + 2)}`);
  assert.ok(row(bottom) > row(bottom - 2) * 1.2, `bottom rim ${row(bottom)} vs inside ${row(bottom - 2)}`);
});

test('pigment settles into the paper grain: more in the valleys, and each paper has its own grain', () => {
  const s = sim(11, PAPERS[1]);
  s.brush = brush('hake');
  s.setParams({ granulation: 1 });
  s.setPigment(PALETTE[5].pigment);
  s.down(0.1, 0.5, -1, 0); s.move(0.9, 0.5, -1, 600); s.up();
  dryOut(s);
  let lo = 0, nlo = 0, hi = 0, nhi = 0;
  for (let i = 0; i < s.h.length; i++) {
    if (s.d[0][i] < 0.05) continue;
    if (s.h[i] < 0.35) { lo += s.d[0][i]; nlo++; } else if (s.h[i] > 0.65) { hi += s.d[0][i]; nhi++; }
  }
  assert.ok(nlo > 50 && nhi > 50);
  assert.ok(lo / nlo > (hi / nhi) * 1.15, `valleys ${lo / nlo} vs hills ${hi / nhi}`);
  const a = paperHeight(PAPERS[0], 800, 600, COLS, ROWS, 1), b = paperHeight(PAPERS[1], 800, 600, COLS, ROWS, 1);
  assert.notDeepEqual(a, b);
  const mean = a.reduce((x, y) => x + y, 0) / a.length;
  assert.ok(Math.sqrt(a.reduce((x, y) => x + (y - mean) ** 2, 0) / a.length) > 0.1, 'the grain is not flat');
});

test('tools: water adds no pigment, lift takes pigment off, pen draws a thin line', () => {
  const s = sim();
  s.brush = brush('round');
  s.down(0.3, 0.5, -1, 0); s.move(0.7, 0.5, -1, 200); s.up(); dryOut(s);
  const sum = () => s.d[0].reduce((a, v) => a + v, 0) + s.s[0].reduce((a, v) => a + v, 0);
  const painted = sum();
  s.tool = 'water';
  s.down(0.3, 0.2, -1, 0); s.move(0.7, 0.2, -1, 200); s.up();
  assert.ok(Math.abs(sum() - painted) < 1e-3, 'clean water adds no pigment');
  dryOut(s);
  s.tool = 'lift';
  s.down(0.3, 0.5, -1, 0); s.move(0.7, 0.5, -1, 200); s.up();
  assert.ok(sum() < painted * 0.95, 'lift takes pigment off');
  const p = sim();
  p.tool = 'pen';
  p.down(0.2, 0.5, -1, 0); p.move(0.8, 0.5, -1, 300); p.up(); dryOut(p);
  const inked = [];
  for (let y = 0; y < ROWS; y++) if (p.d[0][y * COLS + 80] > 0.05) inked.push(y);
  assert.ok(inked.length > 0 && inked.length <= 4, `pen line ${inked.length} cells wide`);
});

test('a stroke ends however the press ends: released off the easel, cancelled, window blurred or hidden', () => {
  for (const [type, hidden] of [['pointerup'], ['pointercancel'], ['blur'], ['visibilitychange', true]]) {
    const win = new EventTarget();
    win.document = Object.assign(new EventTarget(), { hidden: false });
    const s = sim();
    s.brush = brush('round');
    endStrokeOnRelease(win, () => s.up());
    s.down(0.3, 0.5, -1, 0); s.move(0.5, 0.5, -1, 100);
    win.document.dispatchEvent(new Event('visibilitychange')); // still visible: the stroke goes on
    assert.ok(s.stroke, type);
    win.document.hidden = !!hidden;
    (type === 'visibilitychange' ? win.document : win).dispatchEvent(new Event(type));
    assert.equal(s.stroke, null, `${type} ends the stroke`);
    dryOut(s);
    assert.equal(s.awake, false, `${type}: the paint dries and the simulation sleeps`);
  }
});

test('too little water to be wet settles at once: nothing stays damp after drying, and undo keeps no water fields', () => {
  for (const water of [0.05, 0.65]) {
    for (const tip of [...BRUSHES.map((b) => b.id), 'pen']) {
      const s = sim();
      s.setParams({ water });
      if (tip === 'pen') s.tool = 'pen'; else s.brush = brush(tip);
      s.down(0.2, 0.5, 0.7, 0); s.move(0.5, 0.55, 0.7, 120); s.move(0.8, 0.5, 0.7, 240); s.up();
      dryOut(s);
      const damp = s.w.some((v) => v !== 0) || s.s.some((a) => a.some((v) => v !== 0));
      assert.equal(damp, false, `${tip} at water ${water} leaves damp cells`);
      s.down(0.5, 0.2, -1, 300); s.up(); // its undo snapshot is of dry paint
      const snap = s.past.at(-1);
      assert.ok(snap.w === null && snap.s.every((a) => a === null), `${tip}: a dry snapshot stores no water or floating pigment`);
    }
  }
});

test('fix() on paint that is already dry does nothing: no undo step, no redraw', () => {
  const s = sim();
  s.brush = brush('round');
  s.down(0.3, 0.5, -1, 0); s.move(0.7, 0.5, -1, 200); s.up(); dryOut(s);
  s.takeDirty();
  const steps = s.past.length;
  assert.equal(s.fix(), false);
  assert.equal(s.past.length, steps, 'no undo step');
  assert.equal(s.takeDirty(), null, 'nothing to redraw');
  s.undo();
  assert.ok(s.d[0].every((v) => v === 0), 'the first undo still removes the stroke');
});

test('bad input is ignored: a non-finite pointer, a step of no time', () => {
  const s = sim();
  s.down(NaN, 0.5, -1, 0);
  assert.equal(s.stroke, null);
  assert.equal(s.past.length, 0, 'no undo step');
  s.down(0.3, 0.5, -1, 0); s.move(0.5, Infinity, -1, 50);
  const wet = s.w.slice();
  assert.equal(s.step(0), false);
  assert.equal(s.step(-0.1), false);
  assert.deepEqual(s.w, wet, 'no step, no change');
  assert.ok(s.takeDirty().every(Number.isFinite));
});

test('water re-wets dried paint and moves it, without adding pigment', () => {
  const s = sim();
  s.brush = brush('round');
  s.down(0.3, 0.5, -1, 0); s.move(0.7, 0.5, -1, 200); s.up(); dryOut(s);
  const before = s.d[0].slice(), total = (a) => a.reduce((x, v) => x + v, 0);
  s.tool = 'water';
  s.down(0.3, 0.45, -1, 0); s.move(0.7, 0.45, -1, 200); s.up(); dryOut(s);
  let moved = 0;
  for (let i = 0; i < before.length; i++) moved += Math.abs(s.d[0][i] - before[i]);
  assert.ok(moved > 1, `re-wet moved ${moved}`);
  assert.ok(Math.abs(total(s.d[0]) - total(before)) < 1e-2 * total(before), 'pigment is kept');
});

test('smoothing only the changed cells gives the same layer as smoothing all of them, and turns a step into a ramp', () => {
  const s = sim();
  s.brush = brush('round');
  s.down(0.2, 0.5, -1, 0); s.move(0.5, 0.5, -1, 200); s.up(); dryOut(s);
  const raw = new Uint8ClampedArray(COLS * ROWS * 4), part = new Uint8ClampedArray(raw.length), full = new Uint8ClampedArray(raw.length);
  s.shade(raw); smoothRgba(raw, part, COLS, ROWS, 0, 0, COLS - 1, ROWS - 1); s.takeDirty();
  s.setPigment(PALETTE[5].pigment);
  s.down(0.4, 0.6, -1, 0); s.move(0.9, 0.4, -1, 200); s.up();
  for (let k = 0; k < 30; k++) s.step(1 / 60);
  const [x0, y0, x1, y1] = s.takeDirty();
  s.shade(raw, x0, y0, x1, y1);
  smoothRgba(raw, part, COLS, ROWS, Math.max(0, x0 - 1), Math.max(0, y0 - 1), Math.min(COLS - 1, x1 + 1), Math.min(ROWS - 1, y1 + 1));
  smoothRgba(raw, full, COLS, ROWS, 0, 0, COLS - 1, ROWS - 1);
  assert.deepEqual(part, full);
  const edge = new Uint8ClampedArray(4 * 4 * 4).map((_, k) => ((k >> 2) % 4 < 2 ? 0 : 255)), out = new Uint8ClampedArray(edge.length);
  smoothRgba(edge, out, 4, 4, 0, 0, 3, 3);
  assert.deepEqual([0, 1, 2, 3].map((x) => out[(4 + x) * 4]), [0, 64, 191, 255]);
});

test('a drying wash forms its rim once, along its outline, not again at each row the drying passes inward', () => {
  const s = sim();
  s.brush = brush('mop');
  s.setParams({ size: 1, water: 0.9 });
  s.down(0.15, 0.5, -1, 0);
  for (let k = 1; k <= 20; k++) s.move(0.15 + (0.7 * k) / 20, 0.5, -1, k * 30);
  s.up();
  const wet = s.w.map((v) => (v > 0.002 ? 1 : 0)), inner = [];
  for (let y = 4; y < ROWS - 4; y++) {
    for (let x = 4; x < COLS - 4; x++) {
      let ok = true;
      for (let dy = -4; dy <= 4 && ok; dy++) for (let dx = -4; dx <= 4 && ok; dx++) ok = wet[(y + dy) * COLS + x + dx] === 1;
      if (ok) inner.push(y * COLS + x);
    }
  }
  assert.ok(inner.length > 1000, `${inner.length} cells well inside the wash`);
  const rimmed = new Set();
  let n = 0;
  while (s.step(1 / 60) && n++ < 4000) for (const i of inner) if (s.edge[i] && s.w[i] > 0.002) rimmed.add(i);
  assert.ok(rimmed.size < inner.length * 0.02, `${rimmed.size} of ${inner.length} inner cells became a wet edge`);
});

test('the simulation grid keeps no paper grain finer than its cells (it would alias into a mosaic and row streaks)', () => {
  const cellDetail = (h, c, r) => {
    let e = 0;
    for (let j = 1; j < r - 1; j++) for (let i = 1; i < c - 1; i++) { const k = j * c + i; e += Math.abs(h[k] - (h[k - 1] + h[k + 1] + h[k - c] + h[k + c]) / 4); }
    return e / ((c - 2) * (r - 2));
  };
  const C = 320, R = 240, k = 800 / C; // the page's grid: 2.5 canvas px a cell
  for (const paper of PAPERS) {
    const fine = paperHeight(paper, 800, 600, 800, 600, 7), grid = paperHeight(paper, 800, 600, C, R, 7);
    const avg = new Float32Array(C * R); // the display paper averaged over each cell
    for (let j = 0; j < R; j++) {
      for (let i = 0; i < C; i++) {
        let a = 0, n = 0;
        for (let y = Math.floor(j * k); y < Math.ceil((j + 1) * k); y++) for (let x = Math.floor(i * k); x < Math.ceil((i + 1) * k); x++) { a += fine[y * 800 + x]; n++; }
        avg[j * C + i] = a / n;
      }
    }
    const g = cellDetail(grid, C, R), f = cellDetail(avg, C, R);
    assert.ok(g < f * 1.35, `${paper.name}: grid cell detail ${g.toFixed(3)} vs the averaged paper's ${f.toFixed(3)}`);
  }
});
