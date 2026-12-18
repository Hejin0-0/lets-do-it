// The easel's paint as a 2D canvas: paper, the reference sketch and the paint of wash-sim.js, multiplied on top.
// The canvas holds the finished picture at all times (the easel texture and the duck thumbnail read it).
// It runs its own animation frames only while paint is wet or a stroke is open, then sleeps.

import { WashSim, paperHeight, paperSeed } from './wash-sim.js';
import { PAPERS } from './wash-presets.js';

const CELL = 2.5; // canvas pixels per simulation cell

const canvas2d = (w, h) => {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')];
};

// Ends the open stroke however the press ends: released anywhere (over the atelier's panels, outside the window),
// cancelled, or the window blurred or hidden. A stroke left open would keep the paint awake for good.
export function endStrokeOnRelease(win, end) {
  for (const type of ['pointerup', 'pointercancel', 'blur']) win.addEventListener(type, end);
  win.document.addEventListener('visibilitychange', () => { if (win.document.hidden) end(); });
}

// A 1-2-1 tent over src (RGBA, cols x rows) into dst, for cells x0..x1, y0..y1 (it reads one cell around them).
// Scaled up with smoothing, the cells then read as a smooth spline: no 2.5 px steps along a hard wet edge and no
// square mosaic in granulated paint. The paper under the paint keeps its full-resolution grain.
export function smoothRgba(src, dst, cols, rows, x0, y0, x1, y1) {
  for (let y = y0; y <= y1; y++) {
    const ya = Math.max(0, y - 1) * cols, yb = y * cols, yc = Math.min(rows - 1, y + 1) * cols;
    for (let x = x0; x <= x1; x++) {
      const xa = Math.max(0, x - 1), xc = Math.min(cols - 1, x + 1), o = (yb + x) * 4;
      const a0 = (ya + xa) * 4, a1 = (ya + x) * 4, a2 = (ya + xc) * 4, b0 = (yb + xa) * 4, b2 = (yb + xc) * 4;
      const c0 = (yc + xa) * 4, c1 = (yc + x) * 4, c2 = (yc + xc) * 4;
      for (let c = 0; c < 3; c++) {
        dst[o + c] = (src[a0 + c] + 2 * src[a1 + c] + src[a2 + c] + 2 * (src[b0 + c] + 2 * src[o + c] + src[b2 + c])
          + src[c0 + c] + 2 * src[c1 + c] + src[c2 + c] + 8) >> 4;
      }
      dst[o + 3] = 255;
    }
  }
}

export class EaselPaint {
  constructor(width, height, onRender, { seed = 1 } = {}) {
    this.width = width; this.height = height; this.onRender = onRender;
    [this.canvas, this.ctx] = canvas2d(width, height);
    const cols = Math.round(width / CELL), rows = Math.round(height / CELL);
    this.sim = new WashSim(cols, rows, { seed, outW: width, outH: height, paper: PAPERS[0] });
    [this.layer, this.layerCtx] = canvas2d(cols, rows);
    this.pixels = this.layerCtx.createImageData(cols, rows); // smoothed: what the layer shows
    this.raw = new Uint8ClampedArray(cols * rows * 4); // shaded cells before smoothing
    [this.paperCanvas, this.paperCtx] = canvas2d(width, height);
    this.ref = null; this.refOpacity = 0;
    this.raf = 0; this.lastT = 0;
    this.tick = (t) => {
      this.raf = 0;
      const dt = this.lastT ? Math.min(1 / 30, Math.max(0, (t - this.lastT) / 1000)) : 1 / 60;
      this.lastT = t;
      this.sim.step(dt);
      this._render();
      this._wake();
    };
    this._paper(PAPERS[0]);
    this.sim.shade(this.raw);
    smoothRgba(this.raw, this.pixels.data, cols, rows, 0, 0, cols - 1, rows - 1);
    this.layerCtx.putImageData(this.pixels, 0, 0);
    this._render(true);
  }

  get tool() { return this.sim.tool; }
  setTool(id) { this.sim.tool = id; }
  setBrush(brush) { this.sim.brush = brush; }
  setPigment(pigment) { this.sim.setPigment(pigment); }
  setParams(partial) { this.sim.setParams(partial); }

  setPaper(paper) {
    this.sim.setPaper(paper);
    this._paper(paper);
    this._render(true);
  }

  setReferenceImage(img, opacity) {
    this.ref = img;
    this.refOpacity = opacity;
    this._render(true);
  }

  setReferenceOpacity(v) {
    if (v === this.refOpacity) return;
    this.refOpacity = v;
    if (this.ref) this._render(true);
  }

  pointerDownUv(u, v, pressure = -1, timeMs) { this.sim.down(u, v, pressure, timeMs); this._wake(); }
  pointerMoveUv(u, v, pressure = -1, timeMs) { this.sim.move(u, v, pressure, timeMs); }
  pointerUpUv() { this.sim.up(); }

  stepSync(frames, dt) {
    for (let k = 0; k < frames; k++) this.sim.step(dt);
    this._render();
  }

  fix() { if (this.sim.fix()) this._render(); }
  clear() { this.sim.clear(); this._render(); }
  undo() { if (this.sim.undo()) { this._render(); this._wake(); } }
  redo() { if (this.sim.redo()) { this._render(); this._wake(); } }

  _wake() {
    if (this.raf) return;
    if (!this.sim.awake) { this.lastT = 0; return; }
    this.raf = requestAnimationFrame(this.tick);
  }

  _paper(paper) {
    const { width: W, height: H } = this;
    const h = paperHeight(paper, W, H, W, H, paperSeed(this.sim.seed, paper));
    const img = this.paperCtx.createImageData(W, H), px = img.data, [r, g, b] = paper.tint;
    // lit from the top left: a slope facing the light is brighter, valleys a little darker
    for (let i = 0; i < h.length; i++) {
      const up = i >= W + 1 ? h[i - W - 1] : h[i], down = i + W + 1 < h.length ? h[i + W + 1] : h[i];
      const lum = 255 * Math.min(1, 1 - paper.depth * (0.05 * (1 - h[i]) + 0.16 * (up - down)) - 0.01);
      px[i * 4] = r * lum; px[i * 4 + 1] = g * lum; px[i * 4 + 2] = b * lum; px[i * 4 + 3] = 255;
    }
    this.paperCtx.putImageData(img, 0, 0);
  }

  // Redraws the part of the canvas the simulation changed (all of it when full). Calls onRender only if it drew.
  _render(full = false) {
    const box = this.sim.takeDirty();
    if (!box && !full) return;
    const { width: W, height: H, ctx } = this;
    let cells = null; // the layer's changed cells: the dirty box and the one cell around it the smoothing reaches
    if (box) {
      const { cols, rows } = this.sim;
      this.sim.shade(this.raw, ...box);
      cells = [Math.max(0, box[0] - 1), Math.max(0, box[1] - 1), Math.min(cols - 1, box[2] + 1), Math.min(rows - 1, box[3] + 1)];
      const [x0, y0, x1, y1] = cells;
      smoothRgba(this.raw, this.pixels.data, cols, rows, x0, y0, x1, y1);
      this.layerCtx.putImageData(this.pixels, 0, 0, x0, y0, x1 - x0 + 1, y1 - y0 + 1);
    }
    ctx.save();
    if (!full) {
      // scaling up blends each cell with up to two neighbours (a cubic filter): redraw that far around the change
      const [x0, y0, x1, y1] = cells, rx = Math.max(0, Math.floor((x0 - 2) * CELL)), ry = Math.max(0, Math.floor((y0 - 2) * CELL));
      ctx.beginPath();
      ctx.rect(rx, ry, Math.ceil((x1 + 3) * CELL) - rx, Math.ceil((y1 + 3) * CELL) - ry);
      ctx.clip();
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.drawImage(this.paperCanvas, 0, 0);
    const iw = this.ref?.naturalWidth || this.ref?.width, ih = this.ref?.naturalHeight || this.ref?.height;
    if (this.refOpacity > 0 && iw > 0 && ih > 0) {
      const k = Math.max(W / iw, H / ih);
      ctx.globalAlpha = this.refOpacity;
      ctx.drawImage(this.ref, (W - iw * k) / 2, (H - ih * k) / 2, iw * k, ih * k);
      ctx.globalAlpha = 1;
    }
    ctx.globalCompositeOperation = 'multiply';
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(this.layer, 0, 0, W, H);
    ctx.restore();
    this.onRender?.();
  }
}
