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

export class EaselPaint {
  constructor(width, height, onRender, { seed = 1 } = {}) {
    this.width = width; this.height = height; this.onRender = onRender;
    [this.canvas, this.ctx] = canvas2d(width, height);
    const cols = Math.round(width / CELL), rows = Math.round(height / CELL);
    this.sim = new WashSim(cols, rows, { seed, outW: width, outH: height, paper: PAPERS[0] });
    [this.layer, this.layerCtx] = canvas2d(cols, rows);
    this.pixels = this.layerCtx.createImageData(cols, rows);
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
    this.sim.shade(this.pixels.data);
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

  fix() { this.sim.fix(); this._render(); }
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
    if (box) {
      const [x0, y0, x1, y1] = box;
      this.sim.shade(this.pixels.data, x0, y0, x1, y1);
      this.layerCtx.putImageData(this.pixels, 0, 0, x0, y0, x1 - x0 + 1, y1 - y0 + 1);
    }
    ctx.save();
    if (!full) {
      const [x0, y0, x1, y1] = box, rx = Math.max(0, Math.floor(x0 * CELL) - 3), ry = Math.max(0, Math.floor(y0 * CELL) - 3);
      ctx.beginPath();
      ctx.rect(rx, ry, Math.ceil((x1 + 1) * CELL) + 3 - rx, Math.ceil((y1 + 1) * CELL) + 3 - ry);
      ctx.clip();
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.drawImage(this.paperCanvas, 0, 0);
    if (this.ref && this.refOpacity > 0) {
      const { naturalWidth: iw = this.ref.width, naturalHeight: ih = this.ref.height } = this.ref;
      const k = Math.max(W / iw, H / ih);
      ctx.globalAlpha = this.refOpacity;
      ctx.drawImage(this.ref, (W - iw * k) / 2, (H - ih * k) / 2, iw * k, ih * k);
      ctx.globalAlpha = 1;
    }
    ctx.globalCompositeOperation = 'multiply';
    ctx.imageSmoothingEnabled = true;
    ctx.filter = 'blur(1px)'; // hides the cell steps along a hard wet edge; ignored where canvas filters are missing
    ctx.drawImage(this.layer, 0, 0, W, H);
    ctx.filter = 'none';
    ctx.restore();
    this.onRender?.();
  }
}
