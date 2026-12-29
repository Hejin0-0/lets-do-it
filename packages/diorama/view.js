// The page side every jelly-block diorama shares: the orbit camera framed in the free space of the page,
// the sun, the core uniforms, and pointer input. A drag starts on whatever the specimen's pick() says is
// under the finger: the sea (stir it), the block (tip it), a thing with a handler (grab and throw for
// 'body' by default), or nothing (orbit). Right-drag orbits, two fingers pinch, the wheel zooms.
import { M4, srgbToLinear } from './math.js';
import { UO } from './renderer.js';

// the backdrop radiance that the composite's tone shoulder turns back into exactly the page paper
const invShoulder = (y) => (y <= 0.8 ? y : 0.8 - 0.2 * Math.log(1 - Math.min(0.999, (y - 0.8) / 0.2)));
export const paperRadiance = (hex) => srgbToLinear(hex).map(invShoulder);

/** The sun: its direction, and the orthographic view of its shadow map: extent round centre, reach to either side of it along
 * the light. texels: the map's width, to move it by whole texels only (a map that follows the camera would shimmer). */
export function sunSetup(dir = [-0.5, 0.82, 0.16], centre = [0, 0.9, 0], extent = 4.1, reach = 14, texels = 0) {
  const l = Math.hypot(...dir), SUN = dir.map((x) => x / l);
  if (texels) {
    const { x, y } = M4.lookAt(SUN, [0, 0, 0], [0, 1, 0]), d = 2 * extent / texels, at = [x, y].map((a) => { const u = a[0] * centre[0] + a[1] * centre[1] + a[2] * centre[2]; return Math.round(u / d) * d - u; });
    centre = centre.map((v, i) => v + x[i] * at[0] + y[i] * at[1]);
  }
  const e = centre.map((v, i) => v + SUN[i] * reach);
  const VP = M4.mul(M4.ortho(-extent, extent, -extent, extent, 2, 2 * reach), M4.lookAt(e, centre, [0, 1, 0]).m);
  const SUNV = new Float32Array(48);
  SUNV.set(VP, 0); SUNV.set([e[0], e[1], e[2], 0], 32);
  return { SUN, VP, SUNV };
}
function refracted(sl) {   // the sun refracted by a flat sea, in the block frame
  const eta = 0.752, I = [-sl[0], -sl[1], -sl[2]], ci = sl[1], k = 1 - eta * eta * (1 - ci * ci), s = eta * ci - Math.sqrt(Math.max(0, k));
  return [eta * I[0], eta * I[1] + s, eta * I[2]];
}
const FOV = (34 * Math.PI) / 180;
function camera(c, W, H) {
  const ce = Math.cos(c.el), eye = [c.target[0] + c.dist * ce * Math.sin(c.az), c.target[1] + c.dist * Math.sin(c.el), c.target[2] + c.dist * ce * Math.cos(c.az)];
  const L = M4.lookAt(eye, c.target, [0, 1, 0]), P = M4.persp(c.fov, W / H, 0.1, c.far);
  P[8] -= c.shift[0]; P[9] -= c.shift[1];   // lens shift: the block sits in the free space of the layout
  const vp = M4.mul(P, L.m);
  return { vp, inv: M4.inv(vp), eye, right: L.x, up: L.y, fwd: L.z.map((v) => -v) };
}
/** Where the overview's camera stands for a window of W by H: as near as keeps every fit point in it, clear of the page's
 * blocks (rects [left, top, right, bottom]): { dist, shift }, shift the lens's. o: as createDioramaView's; middle: of
 * several as near, the one that shifts the picture least. */
export function frameView({ cam0, fitPoints, minDist = 3.5, maxDist = 28, middle = false }, W, H, rects = []) {
  const m = 12, cam = { ...cam0, fov: FOV, far: 140 };
  const ok = (d, sx, sy) => {
    const v = camera({ ...cam, dist: d, shift: [sx, sy] }, W, H).vp;
    for (const p of fitPoints) {
      const w = v[3] * p[0] + v[7] * p[1] + v[11] * p[2] + v[15];
      const x = ((v[0] * p[0] + v[4] * p[1] + v[8] * p[2] + v[12]) / w * 0.5 + 0.5) * W, y = (0.5 - (v[1] * p[0] + v[5] * p[1] + v[9] * p[2] + v[13]) / w * 0.5) * H;
      if (x < m || x > W - m || y < m || y > H - m) return false;
      for (const q of rects) if (x > q[0] && x < q[2] && y > q[1] && y < q[3]) return false;
    }
    return true;
  };
  let best = { d: maxDist, sx: 0, sy: 0 };
  for (let cx = 0.28; cx <= 0.72; cx += 0.02) for (let cy = 0.36; cy <= 0.7; cy += 0.03) {
    const sx = cx * 2 - 1, sy = 1 - cy * 2;
    if (!ok(maxDist, sx, sy)) continue;
    let lo = minDist, hi = maxDist;
    for (let it = 0; it < 16; it++) { const mid = (lo + hi) / 2; if (ok(mid, sx, sy)) hi = mid; else lo = mid; }
    if (hi < best.d - 1e-3 || (middle && hi < best.d + 1e-3 && Math.hypot(sx, sy) < Math.hypot(best.sx, best.sy))) best = { d: hi, sx, sy };
  }
  return { dist: Math.min(maxDist, best.d * 1.02), shift: [best.sx, best.sy] };
}
/** Points along the block's edges (base and top) that framing keeps in view. */
export function blockEdgePoints(half, top) {
  const P = [], C = [[-half, -half], [half, -half], [half, half], [-half, half]];
  for (let k = 0; k < 4; k++) for (let s = 0; s < 6; s++) {
    const a = C[k], b = C[(k + 1) % 4], t = s / 6, x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t;
    P.push([x, 0, z], [x, top, z]);
  }
  return P;
}
/**
 * A block-local ray against the block: { kind: 'water', point } on the open water, { kind: 'block', point } on the
 * ground or a cut side (where a drag tips the block), or null. top: the height the block's sides are picked up to.
 */
export function pickBlock(o, d, { half, top, terrainH, water }) {
  let t0 = 0, t1 = Infinity;
  for (const [k, lo, hi] of [[0, -half, half], [1, 0, top], [2, -half, half]]) {
    if (Math.abs(d[k]) < 1e-9) { if (o[k] < lo || o[k] > hi) return null; continue; }
    let a = (lo - o[k]) / d[k], b = (hi - o[k]) / d[k];
    if (a > b) [a, b] = [b, a];
    t0 = Math.max(t0, a); t1 = Math.min(t1, b);
  }
  if (t0 > t1) return null;
  for (let t = t0, first = true; t <= t1 + 1e-6; t += 0.008, first = false) {
    const x = o[0] + d[0] * t, y = o[1] + d[1] * t, z = o[2] + d[2] * t;
    const ys = water.surface(x, z), yt = terrainH(x, z);
    if (y <= yt) return { kind: 'block', t, point: [x, y, z] };
    if (y <= ys) return first && Math.abs(y - top) > 1e-3 ? { kind: 'block', t, point: [x, y, z] } : water.isWet(x, z) ? { kind: 'water', t, point: [x, ys, z] } : { kind: 'block', t, point: [x, y, z] };
  }
  return null;
}
const CURSOR = { 'is-pick': 'pointer', 'is-water': 'crosshair', 'is-tilt': 'move', 'is-grabbing': 'grabbing' };

/**
 * o: { canvas, signal, renderer, block, water, sun (sunSetup()), cam0: { az, el, target }, fitPoints, tiltMax, far? (the far plane; 140),
 *      maxDpr? (the most device pixels drawn per CSS pixel; 2), sharpness? (a getter: how many pixels, of those there would be; 1; call sharpen() when it changes), minDist?, maxDist? (the zoom's range; 3.5, 28),
 *      obstacles() -> [element], pick(o, d) -> { kind: 'water' | 'block' | other, point?, ... } | null (block-local ray),
 *      bodies?: { grab(b), hold(b, p), throw(b, v), tap?(b) } (the 'body' kind: grab, carry, throw; a quick press that
 *        hardly moves is a tap),
 *      handlers?: { [kind]: { start(hit, ray, view) -> state, move?(state, ray), end?(state, cancel), tap?(state) } } (one
 *        without move only taps: a press on it that moves 6 px turns the camera, as a press on nothing does),
 *      onInterrupt?() (called once when player input drops a running camera ease),
 *      turn?(dx, dy), zoom?(k) (a drag of so many pixels that would turn the camera, a pinch that would take it k times as
 *        far: true when the page has done something else with it, as from a seat, where the head turns and not the camera),
 *      clearance?(p) (how far a block-local point is from what a camera must not fly through: an ease that would come
 *      near it takes another way),
 *      reduced? (prefers-reduced-motion: resetView and lookFrom cut to the view instead of easing) }
 */
export function createDioramaView(o) {
  const { canvas, signal, renderer, block, water, cam0 } = o;
  const on = (el, ev, fn, opt) => el.addEventListener(ev, fn, { signal, ...opt });
  const cam = { az: cam0.az, el: cam0.el, dist: 11.2, target: cam0.target.slice(), shift: [0, 0], fov: FOV, far: o.far || 140 };
  const zoom = [o.minDist ?? 3.5, o.maxDist ?? 28];   // how near and how far framing, a pinch or the wheel may take the camera
  let cssW = 1, cssH = 1, fitDist = cam.dist, framed = cam.shift, centred = false, userZoomed = false, ease = null, view = camera(cam, 1, 1);
  const dropEase = () => { if (!ease) return; ease = null; o.onInterrupt?.(); };
  const pose = () => ({ az: cam.az, el: cam.el, dist: cam.dist, target: cam.target.slice(), shift: cam.shift });
  const Mb = new Float32Array(16), Mi = new Float32Array(16), CAMV = new Float32Array(48);

  // ----- framing: the fit points in the free space, clear of the page's blocks -----
  function obstacleRects() {
    const out = [];
    for (const el of o.obstacles()) {
      if (!el) continue;
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0 && getComputedStyle(el).display !== 'none') out.push([r.left - 10, Math.max(0, r.top) - 10, r.right + 10, Math.min(innerHeight, r.bottom) + 10]);
    }
    return out;
  }
  function fit() {
    const f = frameView(o, cssW, cssH, obstacleRects());
    fitDist = f.dist; framed = f.shift; if (!centred) cam.shift = framed;
    if (!userZoomed && !ease) cam.dist = fitDist;
  }
  /** The canvas's pixels for its size and o.sharpness (how many of them: above 1 lifts the limit, below 1 takes from what there is); whether they changed. */
  function sharpen() {
    const k = o.sharpness ?? 1, dpr = Math.min(window.devicePixelRatio || 1, o.maxDpr ?? 2, Math.sqrt(2.4e6 * Math.max(1, k) / (cssW * cssH))) * Math.sqrt(Math.min(1, k));
    const was = renderer.size?.[0]; renderer.resize(Math.round(cssW * dpr), Math.round(cssH * dpr));
    return renderer.size?.[0] !== was;
  }
  function resize() {
    const r = canvas.getBoundingClientRect();
    cssW = Math.max(1, r.width); cssH = Math.max(1, r.height);
    sharpen(); fit();
  }

  // ----- picking and input -----
  function rayAt(cx, cy) {
    const r = canvas.getBoundingClientRect(), nx = ((cx - r.left) / cssW) * 2 - 1, ny = 1 - ((cy - r.top) / cssH) * 2, f = view.inv;
    const un = (z) => { const q = [0, 1, 2, 3].map((k) => f[k] * nx + f[4 + k] * ny + f[8 + k] * z + f[12 + k]); return [q[0] / q[3], q[1] / q[3], q[2] / q[3]]; };
    const a = un(0), b = un(1), d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d);
    return { o: block.toLocal(view.eye), d: block.dirToLocal(d.map((v) => v / l)) };
  }
  const planeHit = (r, p, n) => {
    const den = r.d[0] * n[0] + r.d[1] * n[1] + r.d[2] * n[2];
    if (Math.abs(den) < 1e-6) return null;
    const t = ((p[0] - r.o[0]) * n[0] + (p[1] - r.o[1]) * n[1] + (p[2] - r.o[2]) * n[2]) / den;
    return t > 0 ? [r.o[0] + r.d[0] * t, r.o[1] + r.d[1] * t, r.o[2] + r.d[2] * t] : null;
  };
  // things: carried on the plane facing the camera, thrown at the pointer's speed
  const grabThrow = (W) => ({
    start(hit, r) {
      const b = hit.body, now = performance.now();
      W.grab(b);
      const n = block.dirToLocal(view.fwd), at = planeHit(r, b.p, n) || b.p.slice();
      return { b, n, off: [b.p[0] - at[0], b.p[1] - at[1], b.p[2] - at[2]], hist: [{ t: now, p: b.p.slice() }] };
    },
    move(s, r) {
      const now = performance.now(), at = planeHit(r, s.b.p, s.n);
      if (!at) return;
      W.hold(s.b, [at[0] + s.off[0], at[1] + s.off[1], at[2] + s.off[2]]);
      s.hist.push({ t: now, p: s.b.p.slice() });
      while (s.hist.length > 2 && now - s.hist[0].t > 160) s.hist.shift();
    },
    end(s, cancel) {
      let v = [0, 0, 0];
      if (!cancel) {
        const now = performance.now(), h = s.hist.filter((q) => now - q.t < 110), a = h[0], b = h[h.length - 1];
        if (h.length >= 2 && b.t - a.t > 12) v = [0, 1, 2].map((k) => ((b.p[k] - a.p[k]) / (b.t - a.t)) * 1000);
      }
      W.throw(s.b, v);
    },
    // a quick press that hardly moved: put it back down where it was, and tap it
    tap: W.tap ? (s) => { W.throw(s.b, [0, 0, 0]); W.tap(s.b); } : null,
  });
  const handlers = { ...(o.bodies ? { body: grabThrow(o.bodies) } : null), ...o.handlers };
  const ptrs = new Map();
  let drag = null, hover = null;
  const setCursor = (c) => { canvas.style.cursor = CURSOR[c] || 'grab'; };
  const cursorFor = (hit) => (!hit ? '' : hit.kind === 'water' ? 'is-water' : hit.kind === 'block' ? 'is-tilt' : 'is-pick');
  function startDrag(e) {
    const r = rayAt(e.clientX, e.clientY), hit = o.pick(r.o, r.d), now = performance.now();
    const h = hit && handlers[hit.kind];
    if (h) drag = { mode: 'own', h, id: e.pointerId, s: h.start(hit, r, view), x: e.clientX, y: e.clientY, t: now, moved: 0 };
    else if (hit && hit.kind === 'water') {
      drag = { mode: 'stir', id: e.pointerId, last: hit.point, t: now, lv: water.levelAt(hit.point[0], hit.point[2]), at: hit.point, t0: now, x: e.clientX, y: e.clientY };
      water.stir(hit.point[0], hit.point[2], 0);
    } else if (hit && hit.kind === 'block') {
      block.grab();
      drag = { mode: 'tilt', id: e.pointerId, x: e.clientX, y: e.clientY, t0: block.t.slice() };
    } else drag = { mode: 'orbit', id: e.pointerId, x: e.clientX, y: e.clientY };
    setCursor(drag.mode === 'stir' ? 'is-water' : drag.mode === 'tilt' ? 'is-tilt' : 'is-grabbing');
  }
  function moveDrag(e) {
    const now = performance.now();
    if (drag.mode === 'orbit') {
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      drag.x = e.clientX; drag.y = e.clientY;
      if (o.turn?.(dx, dy)) return;
      const az = cam.az - dx * 0.0055, el = Math.min(1.35, Math.max(0.06, cam.el + dy * 0.0045));
      Object.assign(cam, [{ az, el }, { az }, { el }].find((to) => free({ ...cam, ...to }))); dropEase();
    } else if (drag.mode === 'tilt') {
      const k = o.tiltMax / (0.26 * Math.min(cssW, cssH)), dx = (e.clientX - drag.x) * k, dy = (e.clientY - drag.y) * k;
      const ca = Math.cos(cam.az), sa = Math.sin(cam.az);
      // screen right tips the top toward camera-right; dragging down tips it toward the viewer
      const d = [ca * dx + sa * dy, -sa * dx + ca * dy];
      block.setTarget(drag.t0[0] + d[1], drag.t0[1] - d[0]);
    } else if (drag.mode === 'stir') {
      if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) >= 6) drag.moved = true;
      const r = rayAt(e.clientX, e.clientY), p = planeHit(r, [0, drag.lv, 0], [0, 1, 0]);
      if (!p || Math.abs(p[0]) > water.half || Math.abs(p[2]) > water.half) { drag.last = null; return; }
      if (drag.last) {
        const dx = p[0] - drag.last[0], dz = p[2] - drag.last[2], len = Math.hypot(dx, dz), speed = len / Math.max((now - drag.t) / 1000, 1 / 120);
        const n = Math.min(40, Math.ceil(len / 0.06));
        for (let k = 1; k <= n; k++) {
          const x = drag.last[0] + (dx * k) / n, z = drag.last[2] + (dz * k) / n;
          if (water.isWet(x, z)) water.stir(x, z, speed);
        }
      }
      drag.last = p; drag.t = now;
    } else if (drag.mode === 'own') {
      drag.moved = Math.max(drag.moved, Math.hypot(e.clientX - drag.x, e.clientY - drag.y));
      if (drag.h.move) drag.h.move(drag.s, rayAt(e.clientX, e.clientY));
      else if (drag.moved >= 6) { drag.h.end?.(drag.s, true); drag = { mode: 'orbit', id: drag.id, x: drag.x, y: drag.y }; moveDrag(e); }
    }
  }
  function releaseDrag(cancel = false) {
    if (!drag) return;
    if (drag.mode === 'own') {
      if (!cancel && drag.h.tap && drag.moved < 6 && performance.now() - drag.t < 300) drag.h.tap(drag.s);
      else drag.h.end?.(drag.s, cancel);
    } else if (drag.mode === 'tilt') block.release();
    else if (drag.mode === 'stir' && !cancel && !drag.moved && performance.now() - drag.t0 < 300) o.onWaterTap?.(drag.at);
    drag = null;
  }
  function endDrag(cancel = false, e = null) {
    if (!drag) return;
    // a lift away from the press is not a tap, even with no move between (a fast touch can lift where it never moved)
    if (drag.mode === 'own' && e) drag.moved = Math.max(drag.moved, Math.hypot(e.clientX - drag.x, e.clientY - drag.y));
    releaseDrag(cancel);
    if (e?.pointerType === 'mouse') hover = cancel ? null : { x: e.clientX, y: e.clientY, pending: true };
    setCursor(cursorFor(hover?.hit));
  }
  function cancel() {
    ptrs.clear(); hover = null;
    releaseDrag(true);
    setCursor('');
  }
  const pinch = () => { const [a, b] = [...ptrs.values()]; drag = { mode: 'pinch', d0: Math.hypot(a.x - b.x, a.y - b.y) || 1, dist0: cam.dist }; };
  on(canvas, 'pointerdown', (e) => {
    try { canvas.setPointerCapture(e.pointerId); } catch { /* synthetic or stale pointer: carry on without capture */ }
    if (e.pointerType === 'touch') ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });   // fingers: two of them pinch
    if (ptrs.size === 2 && ptrs.has(e.pointerId)) { endDrag(true); pinch(); return; }
    if (ptrs.size > 2) { if (drag?.mode === 'pinch') drag = null; return; }   // a third finger ends the pinch
    if (drag) return;
    if (e.button === 2) { drag = { mode: 'orbit', id: e.pointerId, x: e.clientX, y: e.clientY }; setCursor('is-grabbing'); return; }
    startDrag(e);
  });
  on(canvas, 'pointermove', (e) => {
    if (ptrs.has(e.pointerId)) ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (!drag) { if (e.pointerType === 'mouse') hover = { x: e.clientX, y: e.clientY, pending: true }; return; }
    if (drag.mode === 'pinch') {
      if (ptrs.size < 2) return;
      const [a, b] = [...ptrs.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y) || 1;
      if (o.zoom?.((drag.was ?? drag.d0) / d)) { drag.was = d; return; }
      const dist = Math.min(zoom[1], Math.max(zoom[0], (drag.dist0 * drag.d0) / d));
      if (free({ ...cam, dist })) cam.dist = dist;
      userZoomed = true; dropEase();
      return;
    }
    if (e.pointerId === drag.id) moveDrag(e);
  });
  const up = (e, cancel = false) => {
    if (ptrs.delete(e.pointerId) && ptrs.size === 2 && !drag) { pinch(); return; }   // a third finger lifted: the two left pinch on
    if (!drag) return;
    if (drag.mode === 'pinch') { if (ptrs.size < 2) drag = null; return; }
    if (e.pointerId === drag.id) endDrag(cancel, e);
  };
  on(canvas, 'pointerup', (e) => up(e));
  on(canvas, 'pointercancel', (e) => up(e, true));
  on(canvas, 'lostpointercapture', (e) => up(e, true));
  on(canvas, 'pointerleave', () => { if (!drag) { hover = null; setCursor(''); } });
  on(canvas, 'contextmenu', (e) => e.preventDefault());
  on(canvas, 'wheel', (e) => {
    e.preventDefault();
    cam.dist = Math.min(zoom[1], Math.max(zoom[0], cam.dist * Math.exp(e.deltaY * (e.deltaMode === 1 ? 0.04 : 0.0012))));
    userZoomed = true; dropEase();
  }, { passive: false });
  const ro = new ResizeObserver(resize);
  ro.observe(canvas);
  let dprMq = null;
  const onDpr = () => { if (!signal.aborted) { watchDpr(); resize(); } };
  const watchDpr = () => {
    dprMq?.removeEventListener('change', onDpr);
    dprMq = (window.matchMedia || globalThis.matchMedia)?.(`(resolution: ${window.devicePixelRatio || 1}dppx)`) ?? null;
    dprMq?.addEventListener('change', onDpr, { once: true, signal });
  };
  watchDpr();
  signal.addEventListener('abort', () => { ro.disconnect(); dprMq?.removeEventListener('change', onDpr); });
  on(window, 'resize', resize);
  on(window, 'blur', cancel);
  if (globalThis.document) on(document, 'visibilitychange', () => { if (document.hidden) cancel(); });

  // ----- a flight from one view to another: round the target the short way; or, if things stand in that (o.clearance),
  // over them, or straight there turning on the way and swinging out to a side, lower or higher -----
  const goal = (e) => e.to || { ...cam0, dist: fitDist };
  const eyeOf = (c) => { const ce = Math.cos(c.el); return [c.target[0] + c.dist * ce * Math.sin(c.az), c.target[1] + c.dist * Math.sin(c.el), c.target[2] + c.dist * ce * Math.cos(c.az)]; };
  /** Whether the camera may stand so: clear of things, or at least no nearer to them than it is. */
  const free = (c) => { if (!o.clearance) return true; const near = (q) => o.clearance(block.toLocal(eyeOf(q))), d = near(c); return d >= 0.1 || d >= near(cam); };
  function onWay(e, s, t) {
    const f = e.from, to = goal(e), mix = (a, b) => a + (b - a) * s, { lift = 0, side, up = 0, when = 0.5 } = e.way || {}, q = s / (s + (1 - s) * when / (1 - when)), out = 4 * q * (1 - q);   // farthest out at `when`
    const turn = ((to.az - f.az + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;
    const c = { az: f.az + turn * s, el: mix(f.el, to.el) + lift * out, dist: mix(f.dist, to.dist), target: f.target.map((v, k) => mix(v, to.target[k])) };
    if (side !== undefined) {
      const a = eyeOf(f), b = eyeOf(to), now = eyeOf(c), swing = [out * side * (b[2] - a[2]), out * up * Math.hypot(a[0] - b[0], a[2] - b[2]), out * side * (a[0] - b[0])];
      c.target = c.target.map((v, k) => v + mix(a[k], b[k]) + swing[k] - now[k]);
    }
    // coming down from a view of the whole, the head turns evenly through the time of it and not with the flight, which has
    // nearly arrived by then; nor by what was looked at, which the eye flies past
    if (o.clearance && e.to && f.dist > 6) {
      const q = Math.min(1, Math.max(0, (t - 0.12) / 0.88)), w = q * q * (3 - 2 * q), eye = eyeOf(c);
      c.az = f.az + turn * w; c.el = f.el + (to.el - f.el) * w;
      const ce = Math.cos(c.el); c.target = [eye[0] - c.dist * ce * Math.sin(c.az), eye[1] - c.dist * Math.sin(c.el), eye[2] - c.dist * ce * Math.cos(c.az)];
    }
    return c;
  }
  /** How far along a flight is at t (0 to 1): off at once and slowing; a long one down to a seat gathers way first. */
  const pace = (e, t) => 1 - (1 - (o.clearance && e.to ? t ** 1.3 : t)) ** 3;
  const WAYS = [{}, { lift: 0.35 }, { lift: 0.7 }, ...[0.5, 0.25, 0.8].flatMap((when) => [0, -0.05, -0.12, 0.15, 0.4].flatMap((up) => [0, 0.1, -0.1, 0.2, -0.2, 0.3, -0.3, 0.5, -0.5, 0.7, -0.7].map((side) => ({ side, up, when }))))];   // the plainest first
  function steer(e) {
    if (!o.clearance || !e.dur) return;
    let least = Infinity, chosen = null;
    for (const way of WAYS) {
      e.way = way;
      let hidden = way.side === undefined ? 0 : Math.abs(way.side) + Math.abs(way.up) + (way.when === 0.5 ? 0 : 0.5);   // of 60 moments of the flight, how many something fills the picture (and a little for going a longer way about)
      for (let k = 1; k <= 60 && hidden < least; k++) {
        const s = pace(e, k / 60);
        const c = o.clearance(block.toLocal(eyeOf(onWay(e, s, k / 60)))); hidden += (s > 0.97 ? 0 : Math.max(0, 1 - c / 0.35)) + (c < 0.08 ? 15 : 0);   // (near a thing is a nuisance, but the last of it is the seat's own place; through a thing is worse, there too)
      }
      if (hidden < least - 0.05) { least = hidden; chosen = way; }
    }
    e.way = chosen;
  }

  return {
    cam,
    get fitDist() { return fitDist; },
    resize, sharpen, rayAt, planeHit, setCursor, cancel, free,
    /** Size the canvas, frame the block and start at the framed distance. */
    start() { resize(); cam.dist = fitDist; setCursor(''); },
    /** Ease back to the framed starting view. near: turn, on the way, round a point this far before the eye (from a seat
     * looking out: the seat stays in the picture, where round what it looked at the view would sweep over what lies beyond). */
    resetView(dur = 0.7, near = 0) {
      const from = pose(); if (near && from.dist > near) { const eye = eyeOf(from); from.target = eye.map((v, k) => v + (from.target[k] - v) * near / from.dist); from.dist = near; }
      userZoomed = centred = false; ease = { t: 0, dur: o.reduced ? 0 : dur, from, to: null }; steer(ease);
    },
    /** What the mouse is over (the last pick's hit), or null: nothing, or no mouse. */
    get hovered() { return hover?.hit ?? null; },
    /** Ease to a view from eye looking at target (block-local points), as from a seat. Orbiting from there turns round the target.
     * middle: the target in the middle of the window, whatever the framing had shifted the lens by. */
    lookFrom(eye, target, dur = 1.1, middle = false) {
      const e = block.toWorld(eye), t = block.toWorld(target), d = [e[0] - t[0], e[1] - t[1], e[2] - t[2]], dist = Math.hypot(...d);
      userZoomed = true; centred ||= middle;
      ease = { t: 0, dur: o.reduced ? 0 : dur, from: pose(), to: { az: Math.atan2(d[0], d[2]), el: Math.asin(d[1] / dist), dist, target: t } };
      steer(ease);
    },
    /** Once per frame: ease the camera after a reset or to a seat, answer the hover, and write the core uniforms. Returns the camera block. */
    frame(dt, U, time) {
      if (ease) {
        ease.t = ease.dur > 0 ? Math.min(1, ease.t + dt / ease.dur) : 1;
        const s = pace(ease, ease.t), f = ease.from, lens = centred ? [0, 0] : framed;
        Object.assign(cam, onWay(ease, s, ease.t));
        cam.shift = ease.t < 1 ? f.shift.map((v, k) => v + (lens[k] - v) * s) : lens;
        if (ease.t >= 1) ease = null;
      }
      view = camera(cam, cssW, cssH);
      if (hover && hover.pending && !drag) {
        hover.pending = false;
        const r = rayAt(hover.x, hover.y);
        hover.hit = o.pick(r.o, r.d);
        setCursor(cursorFor(hover.hit));
      }
      const [W, H] = renderer.size, sun = o.sun;
      block.matrices(Mb, Mi);
      U.set(Mb, UO.M); U.set(Mi, UO.MINV); U.set(sun.VP, UO.SUNVP); if (sun.far) U.set(sun.far.VP, UO.SUNFAR);
      U.set([view.eye[0], view.eye[1], view.eye[2], time], UO.EYE);
      U.set([block.shear[0], block.shear[1], block.squash, water.level], UO.WOB);
      U.set([sun.SUN[0], sun.SUN[1], sun.SUN[2], 0], UO.SUN);
      const sl = block.dirToLocal(sun.SUN);
      U.set([sl[0], sl[1], sl[2], 0], UO.SUNL);
      U.set([W, H, 1 / W, 1 / H], UO.SCREEN);
      U.set([...refracted(sl), 0], UO.REFR);
      U.set([...(sun.tint || [1, 1, 1]), 0], UO.SUNC);
      CAMV.set(view.vp, 0); CAMV.set(view.inv, 16); CAMV.set([...view.eye, 1], 32); CAMV.set([...view.right, 0], 36); CAMV.set([...view.up, 0], 40);
      return CAMV;
    },
    /** A block-local point to CSS pixels on the canvas, or null when it is behind the camera. */
    toPx(p) {
      const w = block.toWorld(p), v = view.vp, h = v[3] * w[0] + v[7] * w[1] + v[11] * w[2] + v[15];
      if (h <= 1e-6) return null;
      return [((v[0] * w[0] + v[4] * w[1] + v[8] * w[2] + v[12]) / h * 0.5 + 0.5) * cssW, (0.5 - (v[1] * w[0] + v[5] * w[1] + v[9] * w[2] + v[13]) / h * 0.5) * cssH];
    },
  };
}
