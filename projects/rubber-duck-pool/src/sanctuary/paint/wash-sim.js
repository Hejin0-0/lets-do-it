// The atelier's watercolour, simulated on a coarse grid of paper cells. Plain JS, no DOM: easel-paint.js draws it,
// the tests run it in node. Randomness comes from the seed, time from the caller (step's dt, the pointer's timeMs).
//
// Each cell holds water (w), pigment floating in that water (s, absorbance per RGB channel) and pigment settled into
// the paper (d). A step:
//   1. water flows between neighbours toward lower water + paper height; it enters a dry cell only past a threshold
//      (the wet edge holds), and carries its floating pigment along; floating pigment also diffuses inside the wet area;
//   2. water evaporates, faster on cells at the wet edge, so the interior keeps feeding the edge and pigment piles up
//      there: the dark rim of a drying wash;
//   3. floating pigment settles into the paper, faster in the grain's valleys (granulation) and as the water runs out;
//      a cell that runs dry settles everything.
// The picture is the paper times exp(-absorbance): glazes multiply, so yellow over blue is green, never grey.

import { BRUSHES, PALETTE, PAPERS, PEN } from './wash-presets.js';

const WET = 0.002; // water below this is dry paper
const DEPTH = 40; // undo steps kept
const LUT_SCALE = 64; // absorbance -> 8-bit transmittance table, 1/64 steps up to 10
const LUT = Uint8Array.from({ length: 10 * LUT_SCALE + 1 }, (_, k) => Math.round(255 * Math.exp(-k / LUT_SCALE)));

export function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// One seed per paper, so each paper keeps the same grain however often it comes round.
export const paperSeed = (seed, paper) => [...paper.name].reduce((a, ch) => Math.imul(a ^ ch.charCodeAt(0), 0x01000193) >>> 0, seed >>> 0);

// Paper height 0..1 sampled on a cols x rows grid laid over an outW x outH canvas: smoothed lattice noise in a few
// sizes (the tooth) plus long stretched cells (fibres). The lattices are in canvas pixels, so the display texture
// (cols = outW) and the simulation grid see the same paper. A grid keeps only the grain it can resolve: a lattice less
// than two samples across fades out (gone at one), so the coarse simulation grid gets no grain finer than its cells,
// which would alias into a square mosaic and row streaks in the paint; the display texture keeps its fine grain.
export function paperHeight(paper, outW, outH, cols, rows, seed) {
  const out = new Float32Array(cols * rows);
  const rand = seeded(seed);
  const t = paper.tooth, fb = paper.fiber;
  const layers = [
    [t, t, 0.5 * (1 - fb)], [t * 2.4, t * 2.4, 0.3 * (1 - fb)], [t * 0.5, t * 0.5, 0.2 * (1 - fb)],
    [t * 7, t * 0.7, 0.6 * fb], [t * 0.7, t * 5, 0.4 * fb],
  ];
  const fade = (size, sample) => Math.min(1, Math.max(0, size / sample - 1));
  let total = 0, flat = 0; // a faded layer adds its mean, 0.5, instead of its noise
  for (const [cw, ch, a] of layers) {
    const lw = Math.ceil(outW / cw) + 2, lh = Math.ceil(outH / ch) + 2;
    const lat = new Float32Array(lw * lh);
    for (let k = 0; k < lat.length; k++) lat[k] = rand(); // drawn even when faded, so every grid gets the same lattices
    const amp = a * fade(cw, outW / cols) * fade(ch, outH / rows);
    total += a; flat += (a - amp) * 0.5;
    if (amp <= 0) continue;
    for (let j = 0; j < rows; j++) {
      const gy = ((j + 0.5) * outH) / rows / ch, yi = gy | 0;
      let fy = gy - yi; fy = fy * fy * (3 - 2 * fy);
      for (let i = 0; i < cols; i++) {
        const gx = ((i + 0.5) * outW) / cols / cw, xi = gx | 0;
        let fx = gx - xi; fx = fx * fx * (3 - 2 * fx);
        const k = yi * lw + xi, a = lat[k], b = lat[k + 1], c = lat[k + lw], e = lat[k + lw + 1];
        out[j * cols + i] += amp * (a + (b - a) * fx + (c - a) * fy + (a - b - c + e) * fx * fy);
      }
    }
  }
  for (let k = 0; k < out.length; k++) out[k] = Math.min(1, Math.max(0, 0.5 + ((out[k] + flat) / total - 0.5) * 2.6));
  return out;
}

const hash2 = (x, y, s) => {
  let h = Math.imul(x, 0x27d4eb2d) ^ Math.imul(y, 0x165667b1) ^ s;
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
};

export class WashSim {
  constructor(cols, rows, { seed = 1, outW = cols, outH = rows, paper = PAPERS[0] } = {}) {
    Object.assign(this, { cols, rows, seed: seed >>> 0, outW, outH });
    const n = cols * rows, f = () => new Float32Array(n);
    this.w = f(); this.s = [f(), f(), f()]; this.d = [f(), f(), f()];
    this.dw = f(); this.ds = [f(), f(), f()]; this.edge = new Uint8Array(n);
    this.wash = new Uint16Array(n); this.washId = 0; // which stroke's water last wet each cell
    this.rand = seeded(this.seed);
    this.tool = 'brush';
    this.brush = BRUSHES[0];
    this.absorb = PALETTE[0].pigment.absorb;
    this.params = { size: 0.52, water: 0.65, load: 0.55, flow: 0.5, bleed: 0.5, edge: 0.5, granulation: 0.5, dry: 0.5 };
    this.stroke = null;
    this.box = null; // [x0, y0, x1, y1] around every wet cell, or null when all is dry
    this.dirty = null; // cells changed since the last takeDirty()
    this.past = []; this.future = [];
    this.setPaper(paper);
  }

  get awake() { return this.stroke !== null || this.box !== null; }

  setPaper(paper) {
    this.paper = paper;
    this.h = paperHeight(paper, this.outW, this.outH, this.cols, this.rows, paperSeed(this.seed, paper));
  }

  setParams(partial) {
    for (const k in partial) if (k in this.params && Number.isFinite(partial[k])) this.params[k] = Math.min(1, Math.max(0, partial[k]));
  }

  setPigment(p) { this.absorb = p.absorb; }

  // ---- strokes: u left to right, v bottom to top --------------------------------------------------------------

  down(u, v, pressure = -1, timeMs) {
    if (!Number.isFinite(u) || !Number.isFinite(v)) return;
    if (this.stroke) this.up();
    this.washId = (this.washId % 65535) + 1;
    this._save();
    const x = u * this.cols, y = (1 - v) * this.rows;
    const tip = this._tip(), rand = this.rand;
    const hairs = Array.from({ length: tip.hairs || 0 }, () => (rand() < tip.skip ? 0 : 0.45 + 0.55 * rand()));
    this.stroke = { x, y, t: Number.isFinite(timeMs) ? timeMs : 0, dx: 1, dy: 0, since: 0, hairs };
    this._dab(x, y, this._radius(pressure, 0), 0.5);
  }

  move(u, v, pressure = -1, timeMs) {
    const st = this.stroke;
    if (!st || !Number.isFinite(u) || !Number.isFinite(v)) return;
    const x = u * this.cols, y = (1 - v) * this.rows;
    const t = Number.isFinite(timeMs) ? timeMs : st.t + 16;
    const dx = x - st.x, dy = y - st.y, len = Math.hypot(dx, dy);
    if (len < 1e-4) return;
    // the tip turns toward the motion, smoothed so a jittery pointer doesn't spin a flat brush
    const nx = st.dx * 0.5 + (dx / len) * 0.5, ny = st.dy * 0.5 + (dy / len) * 0.5, nl = Math.hypot(nx, ny) || 1;
    st.dx = nx / nl; st.dy = ny / nl;
    const r = this._radius(pressure, len / Math.max(1, t - st.t));
    const tip = this._tip(), step = Math.max(0.5, r * tip.spacing);
    let along = step - st.since;
    for (; along <= len; along += step) this._dab(st.x + (dx * along) / len, st.y + (dy * along) / len, r, tip.spacing);
    st.since = len - (along - step);
    st.x = x; st.y = y; st.t = t;
  }

  up() { this.stroke = null; }

  _tip() { return this.tool === 'pen' ? PEN : this.brush; }

  // speed in cells per ms; pressure -1 is a mouse
  _radius(pressure, speed) {
    const tip = this._tip(), p = pressure < 0 ? 0.6 : pressure;
    const byPress = 1 - tip.press + tip.press * (0.35 + 1.1 * p);
    const bySpeed = Math.max(0.3, 1 / (1 + tip.taper * speed * 3));
    const size = this.tool === 'pen' ? 0.5 + 0.5 * this.params.size : 0.15 + 0.85 * this.params.size;
    return Math.max(0.7, tip.r * this.rows * size * byPress * bySpeed);
  }

  _dab(cx, cy, r, amount) {
    const tip = this._tip();
    if (tip.tip === 'spray' && this.tool !== 'lift') {
      const rand = this.rand, drops = 3 + ((rand() * 4) | 0);
      for (let k = 0; k < drops; k++) {
        const a = rand() * Math.PI * 2, dist = r * 1.7 * Math.sqrt(rand());
        this._stamp(cx + Math.cos(a) * dist, cy + Math.sin(a) * dist, Math.max(0.6, r * (0.07 + 0.2 * rand())), tip, 'disc', 1);
      }
      return;
    }
    this._stamp(cx, cy, r, tip, tip.tip, amount);
  }

  _stamp(cx, cy, r, tip, shape, amount) {
    const { cols, rows, w, s, d, h, wash, washId, params: P, tool, stroke } = this;
    const x0 = Math.max(0, Math.floor(cx - r - 1)), x1 = Math.min(cols - 1, Math.ceil(cx + r + 1));
    const y0 = Math.max(0, Math.floor(cy - r - 1)), y1 = Math.min(rows - 1, Math.ceil(cy + r + 1));
    if (x0 > x1 || y0 > y1) return;
    const ux = stroke ? stroke.dx : 1, uy = stroke ? stroke.dy : 0;
    const halfW = Math.max(0.8, r * (tip.aspect || 1)), soft = Math.max(0.05, tip.soft);
    const hairs = stroke ? stroke.hairs : [];
    const blotSeed = shape === 'blot' ? (this.rand() * 4294967296) | 0 : 0, blotCell = Math.max(1.2, r * 0.22);
    const hillCut = tip.hills ? 0.58 * tip.hills - 0.05 : -1;
    const water = Math.min(1.4, P.water * tip.wet * 0.9);
    const pig = amount * P.load * tip.carry * 0.95, direct = tip.direct, A = this.absorb;
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const px = x + 0.5 - cx, py = y + 0.5 - cy;
        let f;
        if (shape === 'band' || shape === 'bristle') {
          const along = px * ux + py * uy, across = -px * uy + py * ux;
          const fa = 1 - Math.abs(along) / halfW, fc = 1 - Math.abs(across) / r;
          if (fa <= 0 || fc <= 0) continue;
          f = Math.min(1, fc / soft) * Math.min(1, fa * 2);
          if (shape === 'bristle' && hairs.length) f *= hairs[Math.min(hairs.length - 1, (((across / r) * 0.5 + 0.5) * hairs.length) | 0)];
        } else {
          const q = Math.hypot(px, py) / r;
          if (q >= 1) continue;
          f = Math.min(1, (1 - q) / soft);
          if (shape === 'blot') f *= hash2(Math.floor(x / blotCell), Math.floor(y / blotCell), blotSeed) > 0.42 ? 1 : 0.1;
        }
        const i = y * cols + x;
        if (hillCut > 0) f *= Math.min(1, Math.max(0, (h[i] - hillCut) / 0.15));
        if (f <= 0) continue;
        if (tool === 'lift') {
          w[i] *= 1 - 0.3 * f;
          for (let c = 0; c < 3; c++) { s[c][i] *= 1 - 0.35 * f; d[c][i] *= 1 - 0.09 * f; }
        } else {
          const target = tool === 'water' ? Math.min(1.4, water * 1.15) : water;
          if (w[i] < target) w[i] += (target - w[i]) * Math.min(1, f * 2.5) * 0.55; // water's edge is crisper than the pigment's
          if (w[i] > WET) wash[i] = washId;
          if (tool !== 'water') {
            const m = pig * f;
            for (let c = 0; c < 3; c++) { s[c][i] += A[c] * m * (1 - direct); d[c][i] += A[c] * m * direct; }
          } else if (w[i] > WET) {
            for (let c = 0; c < 3; c++) { const m = d[c][i] * 0.05 * f; d[c][i] -= m; s[c][i] += m; } // re-wet lifts a little
          }
        }
        // too little water to count as wet (a dry brush, a thin touch, a lift): dry paper, its pigment settles now
        if (w[i] <= WET) { w[i] = 0; for (let c = 0; c < 3; c++) { d[c][i] += s[c][i]; s[c][i] = 0; } }
      }
    }
    this._touch(x0, y0, x1, y1);
    this.box = this.box ? grow(this.box, x0, y0, x1, y1) : [x0, y0, x1, y1];
  }

  _touch(x0, y0, x1, y1) { this.dirty = this.dirty ? grow(this.dirty, x0, y0, x1, y1) : [x0, y0, x1, y1]; }

  takeDirty() { const b = this.dirty; this.dirty = null; return b; }

  // ---- simulation ---------------------------------------------------------------------------------------------

  // One step of dt seconds over the wet area. Returns false (and does nothing) once everything is dry.
  step(dt) {
    if (!this.box || !(dt > 0)) return false;
    const { cols, rows, w, h, s, d, dw, ds, edge, wash, params: P, paper } = this;
    const x0 = Math.max(0, this.box[0] - 1), y0 = Math.max(0, this.box[1] - 1);
    const x1 = Math.min(cols - 1, this.box[2] + 1), y1 = Math.min(rows - 1, this.box[3] + 1);
    const [s0, s1, s2] = s, [d0, d1, d2] = d, [e0, e1, e2] = ds;
    for (let y = y0; y <= y1; y++) {
      const a = y * cols + x0, b = y * cols + x1 + 1;
      dw.fill(0, a, b); e0.fill(0, a, b); e1.fill(0, a, b); e2.fill(0, a, b); edge.fill(0, a, b);
    }
    const flow = Math.min(0.12, (2 + 8 * P.flow) * dt);
    const pin = 0.5 - 0.3 * P.bleed;
    const spread = Math.min(0.2, (1 + 6 * P.bleed) * dt);
    const lift = 0.05 * paper.depth, rough = 0.5 * paper.depth;

    // dry 4-neighbours of each wet cell: the wet edge. A neighbour the same stroke wet that has dried since doesn't
    // count, so the rim forms once along the wash's outline instead of again at every row the drying passes inward
    // (which left row-by-row stripes).
    const out = (j, k) => w[j] <= WET && wash[j] !== k;
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const i = y * cols + x, k = wash[i];
        if (w[i] > WET) edge[i] = (x > 0 && out(i - 1, k)) + (x < cols - 1 && out(i + 1, k)) + (y > 0 && out(i - cols, k)) + (y < rows - 1 && out(i + cols, k));
      }
    }
    // the edge pulls water outward (it evaporates fastest there), which is what carries pigment into the rim
    const pull = 0.1 * P.edge;
    const pair = (i, j) => {
      const wi = w[i], wj = w[j];
      if (wi <= WET && wj <= WET) return;
      const level = wi + lift * h[i] - wj - lift * h[j];
      let src = i, dst = j, dp = level - pull * (edge[i] - edge[j]);
      if (dp < 0) { src = j; dst = i; dp = -dp; }
      const ws = w[src], wd = w[dst];
      if (ws <= WET) return;
      let f;
      if (wd <= WET) {
        // a dry cell takes water only past the threshold, higher on the paper's ridges: the wet edge follows the grain
        const lv = src === i ? level : -level, bar = pin + rough * (h[dst] - 0.5);
        if (lv < bar) return;
        f = (lv - bar) * flow * 0.5;
        wash[dst] = wash[src];
      } else f = dp * flow;
      f = Math.min(f, ws * 0.2);
      dw[src] -= f; dw[dst] += f;
      // floating pigment moves with the water, and diffuses between two wet cells (by concentration)
      const carry = f / ws, mix = wd > WET ? spread * Math.min(ws, wd) : 0, ka = carry + mix / ws, kb = mix > 0 ? mix / wd : 0;
      let m0 = s0[src] * ka - s0[dst] * kb, m1 = s1[src] * ka - s1[dst] * kb, m2 = s2[src] * ka - s2[dst] * kb;
      m0 = m0 > 0 ? Math.min(m0, s0[src] * 0.2) : Math.max(m0, -s0[dst] * 0.2);
      m1 = m1 > 0 ? Math.min(m1, s1[src] * 0.2) : Math.max(m1, -s1[dst] * 0.2);
      m2 = m2 > 0 ? Math.min(m2, s2[src] * 0.2) : Math.max(m2, -s2[dst] * 0.2);
      e0[src] -= m0; e1[src] -= m1; e2[src] -= m2;
      e0[dst] += m0; e1[dst] += m1; e2[dst] += m2;
    };
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const i = y * cols + x;
        if (x < x1) pair(i, i + 1);
        if (y < y1) pair(i, i + cols);
      }
    }

    const evap = (0.04 + 0.22 * P.dry) * dt;
    const rim = 3 * P.edge;
    const grain = P.granulation * paper.depth * 1.6;
    let nx0 = cols, ny0 = rows, nx1 = -1, ny1 = -1;
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const i = y * cols + x;
        if (w[i] <= WET && dw[i] === 0) continue;
        let wv = w[i] + dw[i];
        const a0 = Math.max(0, s0[i] + e0[i]), a1 = Math.max(0, s1[i] + e1[i]), a2 = Math.max(0, s2[i] + e2[i]);
        const border = edge[i] + (x === 0) + (y === 0) + (x === cols - 1) + (y === rows - 1);
        wv -= evap * (1 + rim * border);
        if (wv <= WET) {
          w[i] = 0; s0[i] = s1[i] = s2[i] = 0;
          d0[i] += a0; d1[i] += a1; d2[i] += a2;
          continue;
        }
        const valley = Math.max(0.05, 1 - grain * (h[i] - 0.5) * 2);
        const k = Math.min(0.5, (0.08 + (wv < 0.12 ? (0.12 - wv) * 20 : 0)) * valley * dt);
        w[i] = wv;
        s0[i] = a0 * (1 - k); s1[i] = a1 * (1 - k); s2[i] = a2 * (1 - k);
        d0[i] += a0 * k; d1[i] += a1 * k; d2[i] += a2 * k;
        if (x < nx0) nx0 = x; if (x > nx1) nx1 = x; if (y < ny0) ny0 = y; if (y > ny1) ny1 = y;
      }
    }
    this._touch(x0, y0, x1, y1);
    this.box = nx1 >= 0 ? [nx0, ny0, nx1, ny1] : null;
    return true;
  }

  // ---- steps the player can undo ------------------------------------------------------------------------------

  // Dries all wet paint now. Returns false, and records no undo step, when nothing is wet.
  fix() {
    if (this.stroke) this.up();
    if (!this.box) return false;
    this._save();
    const { w, s, d } = this;
    for (let i = 0; i < w.length; i++) {
      for (let c = 0; c < 3; c++) { d[c][i] += s[c][i]; s[c][i] = 0; }
      w[i] = 0;
    }
    this.box = null;
    this._touch(0, 0, this.cols - 1, this.rows - 1);
    return true;
  }

  clear() {
    this.stroke = null;
    this._save();
    for (const a of [this.w, ...this.s, ...this.d]) a.fill(0);
    this.box = null;
    this.rand = seeded(this.seed); // a cleared canvas replays exactly
    this.wash.fill(0); this.washId = 0;
    this._touch(0, 0, this.cols - 1, this.rows - 1);
  }

  undo() { return this._swap(this.past, this.future); }
  redo() { return this._swap(this.future, this.past); }

  _swap(from, to) {
    this.stroke = null;
    if (!from.length) return false;
    to.push(this._snap());
    this._restore(from.pop());
    return true;
  }

  _save() {
    this.past.push(this._snap());
    if (this.past.length > DEPTH) this.past.shift();
    this.future.length = 0;
  }

  // an all-zero field is stored as null: a dry or blank canvas costs little to keep
  _snap() {
    const keep = (a) => (a.some((v) => v !== 0) ? a.slice() : null);
    return { w: keep(this.w), s: this.s.map(keep), d: this.d.map(keep) };
  }

  _restore(snap) {
    const put = (a, b) => (b ? a.set(b) : a.fill(0));
    put(this.w, snap.w);
    snap.s.forEach((b, c) => put(this.s[c], b));
    snap.d.forEach((b, c) => put(this.d[c], b));
    const { w, cols } = this;
    let box = null;
    for (let i = 0; i < w.length; i++) {
      if (w[i] <= WET) continue;
      const x = i % cols, y = (i / cols) | 0;
      box = box ? grow(box, x, y, x, y) : [x, y, x, y];
    }
    this.box = box;
    this._touch(0, 0, this.cols - 1, this.rows - 1);
  }

  // ---- picture ------------------------------------------------------------------------------------------------

  // Writes the paint's transmittance (RGBA, 255 = no paint) for cells x0..x1, y0..y1 into rgba (cols*rows*4).
  // Wet paint reads a little darker, so a wash lightens as it dries.
  shade(rgba, x0 = 0, y0 = 0, x1 = this.cols - 1, y1 = this.rows - 1) {
    const { cols, w, s, d } = this, top = LUT.length - 1;
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const i = y * cols + x, o = i * 4;
        const wet = w[i] > WET ? 1 + 0.2 * Math.min(1, w[i]) : 1;
        for (let c = 0; c < 3; c++) rgba[o + c] = LUT[Math.min(top, ((d[c][i] + s[c][i]) * wet * LUT_SCALE) | 0)];
        rgba[o + 3] = 255;
      }
    }
  }
}

function grow(b, x0, y0, x1, y1) {
  return [Math.min(b[0], x0), Math.min(b[1], y0), Math.max(b[2], x1), Math.max(b[3], y1)];
}
