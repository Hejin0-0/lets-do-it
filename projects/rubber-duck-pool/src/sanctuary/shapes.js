// How the sanctuary's buildings are cut: mouldings run along a way, posts turned on a lathe, blocks laid or bent to a curve.
// Pure geometry, no GPU. Every point also carries `stuff`: where it lies on its own piece (metres along and across), which
// piece that is, and how the place wears (1 on an arris, -1 in a hollow).
import * as THREE from 'three/webgpu';
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const TAU = Math.PI * 2;
export const frac = (n) => n - Math.floor(n);
/** A piece's own numbers, 0 to 1. */
export const own = (id, k = 0) => frac(id * [0.6180339887, 0.7548776662, 0.5698402910, 0.8191725134][k & 3] + (k >> 2) * 0.37);

let pieces = 0;
export const nextId = () => ++pieces;
export const startCount = () => { pieces = 0; };

export const heap = () => ({ p: [], n: [], s: [], i: [] });
export const vert = (h, x, y, z, nx, ny, nz, u, v, id, wear) => { h.p.push(x, y, z); h.n.push(nx, ny, nz); h.s.push(u, v, id, wear); return h.p.length / 3 - 1; };

export function meshOf(h) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(h.p, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(h.n, 3));
  g.setAttribute('stuff', new THREE.Float32BufferAttribute(h.s, 4));
  g.setIndex(h.i);
  return g;
}

/** Pours a finished part into a heap, moved by `m`. */
export function pour(h, part, m = null, id = null) {
  const base = h.p.length / 3, v = V(), q = m && new THREE.Matrix3().getNormalMatrix(m), flip = m && m.determinant() < 0;
  for (let i = 0; i < part.p.length; i += 3) {
    v.fromArray(part.p, i); if (m) v.applyMatrix4(m); h.p.push(v.x, v.y, v.z);
    v.fromArray(part.n, i); if (m) v.applyMatrix3(q).normalize(); h.n.push(v.x, v.y, v.z);
  }
  for (let i = 0; i < part.s.length; i += 4) h.s.push(part.s[i], part.s[i + 1], id ?? part.s[i + 2], part.s[i + 3]);
  for (let i = 0; i < part.i.length; i += 3) h.i.push(base + part.i[i], base + part.i[i + (flip ? 2 : 1)], base + part.i[i + (flip ? 1 : 2)]);
  return h;
}
export const place = (x, y, z, turn = 0, size = 1) => new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), turn), V(size, size, size));

/** A moulding's outline [[out, up, round?]…], anticlockwise, with its corners rounded by `r`. */
export function eased(outline, r = 0.008, seg = 2, closed = true) {
  const out = [], N = outline.length;
  let run = 0, last = null;
  const push = (d, y, nd, ny, e) => { if (last) run += Math.hypot(d - last[0], y - last[1]); last = [d, y]; out.push({ d, y, nd, ny, e, l: run }); };
  for (let k = 0; k < N; k++) {
    const [d, y, own] = outline[k], a = outline[(k + N - 1) % N], b = outline[(k + 1) % N], end = !closed && (k === 0 || k === N - 1);
    const la = Math.hypot(d - a[0], y - a[1]), lb = Math.hypot(b[0] - d, b[1] - y), i = [(d - a[0]) / la, (y - a[1]) / la], o = [(b[0] - d) / lb, (b[1] - y) / lb];
    if (end) { const q = k ? i : o; push(d, y, q[1], -q[0], 0); continue; }
    const turn = Math.atan2(i[0] * o[1] - i[1] * o[0], i[0] * o[0] + i[1] * o[1]), side = Math.sign(turn), t = Math.min(Math.abs(Math.tan(turn / 2)) * (own ?? r), la * 0.48, lb * 0.48);
    if (Math.abs(turn) < 0.02) { push(d, y, i[1], -i[0], 0); continue; }
    const R = t / Math.abs(Math.tan(turn / 2)), c = [d - i[0] * t - i[1] * R * side, y - i[1] * t + i[0] * R * side], n = Math.max(1, Math.round(seg * Math.abs(turn) / 1.57));
    for (let j = 0; j <= n; j++) {
      const w = Math.atan2(-i[0], i[1]) + (turn * j) / n, nd = Math.cos(w), ny = Math.sin(w);
      push(c[0] + nd * R * side, c[1] + ny * R * side, nd, ny, side);
    }
  }
  if (closed) { const f = out[0]; push(f.d, f.y, f.nd, f.ny, f.e); }
  return Object.assign(out, { closed });
}
export const rect = (d0, d1, y0, y1) => [[d0, y0], [d1, y0], [d1, y1], [d0, y1]];

/** A way over the ground through [x, z] or [x, y, z]: at(s) gives the place, and which way is out (to the right of someone
 * walking with their head toward the viewer's sky: +z when walking toward +x). */
export function way(points, closed = false) {
  const P = points.map((q) => (q.length === 2 ? [q[0], 0, q[1]] : q));
  if (closed) P.push(P[0]);
  const L = [0];
  for (let i = 1; i < P.length; i++) L.push(L[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][2] - P[i - 1][2]));
  const long = L.at(-1);
  const spot = (s) => {
    s = closed ? ((s % long) + long) % long : s;
    let a = 0, b = L.length - 1;
    while (b - a > 1) { const m = (a + b) >> 1; if (L[m] <= s) a = m; else b = m; }
    const t = (s - L[a]) / (L[b] - L[a] || 1);
    return [0, 1, 2].map((k) => P[a][k] + (P[b][k] - P[a][k]) * t);
  };
  const at = (s, e = 0.03) => {
    const p = spot(s), a = spot(closed ? s - e : Math.max(0, s - e)), b = spot(closed ? s + e : Math.min(long, s + e)), l = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1;
    const tx = (b[0] - a[0]) / l, tz = (b[2] - a[2]) / l;
    return { x: p[0], y: p[1], z: p[2], tx, tz, ty: (b[1] - a[1]) / l, nx: -tz, nz: tx };
  };
  /** How far along the way the point nearest (x, z) is. */
  const near = (x, z) => { let best = 0, least = Infinity; for (let s = 0; s <= long; s += 0.05) { const p = spot(s), d = (p[0] - x) ** 2 + (p[2] - z) ** 2; if (d < least) { least = d; best = s; } } return best; };
  return { long, closed, at, near, P };
}
/** The same way, `d` metres further out. */
export const beside = (w, d, step = 0.1) => {
  const n = Math.max(2, Math.ceil(w.long / step)), P = [];
  for (let k = 0; k < (w.closed ? n : n + 1); k++) { const q = w.at((k / n) * w.long); P.push([q.x + q.nx * d, q.y, q.z + q.nz * d]); }
  return way(P, w.closed);
};
export const arc = (x, z, r, a0, a1, step = 0.12) => { const n = Math.max(2, Math.ceil(Math.abs(a1 - a0) * r / step)); return Array.from({ length: n + 1 }, (_, k) => { const a = a0 + ((a1 - a0) * k) / n; return [x + Math.cos(a) * r, z + Math.sin(a) * r]; }); };

/** Runs a moulding along a way in pieces about `piece` long, each with its own number, eased at its ends. */
export function course(h, w, profile, { from = 0, to = w.long, piece = 0.6, gap = 0.004, bevel = 0.004, step = 0.14, uneven = 0, settle = 0, caps = true } = {}) {
  if (Array.isArray(profile[0])) profile = eased(profile, 0.005, 1); // a bare outline
  const long = to - from, n = Math.max(1, Math.round(long / piece)), cuts = [from];
  for (let k = 1; k < n; k++) cuts.push(from + (k + (own(k * 7 + n, 1) - 0.5) * uneven) * (long / n));
  cuts.push(to);
  const m = profile.length, joined = w.closed && n === 1;
  for (let k = 0; k < n; k++) {
    const id = nextId(), a = cuts[k] + (joined ? 0 : gap / 2), b = cuts[k + 1] - (joined ? 0 : gap / 2), mid = (a + b) / 2, inner = Math.max(1, Math.ceil((b - a - 2 * bevel) / step)), rows = [];
    const sink = (own(id, 2) - 0.5) * settle, lean = (own(id, 3) - 0.5) * settle * 1.4;
    const stations = joined ? Array.from({ length: inner + 1 }, (_, j) => [a + ((b - a) * j) / inner, 0, 0])
      : [[a, bevel, -1], ...Array.from({ length: inner + 1 }, (_, j) => [a + bevel + ((b - a - 2 * bevel) * j) / inner, 0, 0]), [b, bevel, 1]];
    for (const [s, inset, face] of stations) {
      const q = w.at(s), row = [];
      for (const { d, y, nd, ny, e, l } of profile) {
        const D = d - nd * inset, Y = y - ny * inset, k2 = face ? Math.SQRT1_2 : 1, down = q.uy === 0 ? 0 : -q.ty * ny; // on a slope the top looks back
        const { ny: n1 = 0, ux = 0, uy = 1, uz = 0 } = q, off = Y + sink + lean * ((s - mid) / (b - a));
        const nx = (q.nx * nd + ux * ny + q.tx * down) * k2 + q.tx * face * 0.7071, n2 = (n1 * nd + uy * ny) * k2 + (uy ? 0 : q.ty * face * 0.7071), nz = (q.nz * nd + uz * ny + q.tz * down) * k2 + q.tz * face * 0.7071, nl = Math.hypot(nx, n2, nz);
        row.push(vert(h, q.x + q.nx * D + ux * off, q.y + n1 * D + uy * off, q.z + q.nz * D + uz * off, nx / nl, n2 / nl, nz / nl, s - mid, l, id, face ? 1 : e));
      }
      rows.push(row);
    }
    for (let r = 0; r + 1 < rows.length; r++) for (let j = 0; j + 1 < m; j++) {
      if (profile[j].d === profile[j + 1].d && profile[j].y === profile[j + 1].y) continue;
      const [A, B, C, D] = [rows[r][j], rows[r + 1][j], rows[r][j + 1], rows[r + 1][j + 1]];
      h.i.push(A, B, C, B, D, C);
    }
    if (joined || !caps || !profile.closed) continue;
    const flat = profile.slice(0, -1).filter((q, j, all) => { const o = all[(j + 1) % all.length]; return Math.hypot(q.d - o.d, q.y - o.y) > 1e-5; });
    const tris = THREE.ShapeUtils.triangulateShape(flat.map((q) => new THREE.Vector2(q.d, q.y)), []);
    for (const [s, face] of [[a, -1], [b, 1]]) {
      const q = w.at(s), { ny: n1 = 0, ux = 0, uy = 1, uz = 0 } = q, ring = flat.map(({ d, y, nd, ny }) => { const D = d - nd * bevel, Y = y - ny * bevel + sink + lean * ((s - mid) / (b - a)); return vert(h, q.x + q.nx * D + ux * Y, q.y + n1 * D + uy * Y, q.z + q.nz * D + uz * Y, q.tx * face, uy ? 0 : q.ty * face, q.tz * face, d, y, id, -0.4); });
      for (const t of tris) h.i.push(ring[t[0]], ring[t[face < 0 ? 1 : 2]], ring[t[face < 0 ? 2 : 1]]);
    }
  }
  return h;
}

/** An upright face along a way, from height `low(s)` to `high(s)`; its stuff is metres along and height. */
export function curtain(h, w, low, high, { from = 0, to = w.long, step = 0.2, id = 0, out = 1, d = 0, rows = 1 } = {}) {
  const n = Math.max(1, Math.ceil((to - from) / step)), base = h.p.length / 3, lo = typeof low === 'function' ? low : () => low, hi = typeof high === 'function' ? high : () => high;
  for (let k = 0; k <= n; k++) {
    const s = from + ((to - from) * k) / n, q = w.at(s), a = lo(s), b = hi(s);
    for (let r = 0; r <= rows; r++) { const y = a + ((b - a) * r) / rows; vert(h, q.x + q.nx * d, y, q.z + q.nz * d, q.nx * out, 0, q.nz * out, s, y, id, 0); }
  }
  for (let k = 0; k < n; k++) for (let r = 0; r < rows; r++) {
    const A = base + k * (rows + 1) + r, B = A + rows + 1;
    if (out > 0) h.i.push(A, B, A + 1, B, B + 1, A + 1); else h.i.push(A, A + 1, B, B, A + 1, B + 1);
  }
  return h;
}

/** A level band beside a way, from `d0` to `d1` metres out. Its stuff is metres along and out. */
export function ribbon(h, w, d0, d1, y, { from = 0, to = w.long, step = 0.15, id = 0, flip = false } = {}) {
  const n = Math.max(1, Math.ceil((to - from) / step)), base = h.p.length / 3;
  for (let k = 0; k <= n; k++) {
    const s = from + ((to - from) * k) / n, q = w.at(s);
    for (const d of [d0, d1]) vert(h, q.x + q.nx * d, q.y + y, q.z + q.nz * d, 0, flip ? -1 : 1, 0, s, d, id, 0);
  }
  for (let k = 0; k < n; k++) { const A = base + k * 2, up = (d1 > d0) !== flip; if (up) h.i.push(A, A + 1, A + 2, A + 1, A + 3, A + 2); else h.i.push(A, A + 2, A + 1, A + 1, A + 2, A + 3); }
  return h;
}

/** A level floor inside an outline [[x, z]…], less its holes. */
export function floor(h, outline, holes, y, { id = 0, down = false } = {}) {
  const contour = outline.map(([x, z]) => new THREE.Vector2(x, -z)), inner = holes.map((o) => o.map(([x, z]) => new THREE.Vector2(x, -z)));
  if (THREE.ShapeUtils.isClockWise(contour)) contour.reverse();
  for (const o of inner) if (!THREE.ShapeUtils.isClockWise(o)) o.reverse();
  const all = [contour, ...inner].flat(), base = h.p.length / 3;
  for (const q of all) vert(h, q.x, y, -q.y, 0, down ? -1 : 1, 0, q.x, -q.y, id, 0);
  for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(contour, inner)) h.i.push(base + a, base + (down ? c : b), base + (down ? b : c));
  return h;
}

/** Turned on a lathe: [radius, height] from the bottom up. Corners sharper than about 40 degrees stay sharp. `flutes`: [count, depth, from, to]. */
export function lathe(h, profile, { seg = 24, m = null, id = nextId(), flutes = null, arcs = TAU } = {}) {
  const part = heap(), N = profile.length, slope = profile.slice(1).map(([r, y], k) => { const dr = r - profile[k][0], dy = y - profile[k][1], l = Math.hypot(dr, dy) || 1; return [dy / l, -dr / l]; });
  let run = 0, wide = Math.max(...profile.map(([r]) => r));
  const rings = [];
  profile.forEach(([r, y], k) => {
    if (k) run += Math.hypot(r - profile[k - 1][0], y - profile[k - 1][1]);
    const a = slope[k - 1] ?? slope[k], b = slope[k] ?? slope[k - 1], soft = a[0] * b[0] + a[1] * b[1] > 0.76, bend = a[0] * b[1] - a[1] * b[0];
    const wear = Math.max(-1, Math.min(1, bend * 1.6));
    const list = soft ? [[a[0] + b[0], a[1] + b[1]]] : [a, b];
    for (const n of list) { const l = Math.hypot(...n); rings.push([r, y, n[0] / l, n[1] / l, run, wear]); }
  });
  for (const [r, y, nr, ny, l, wear] of rings) for (let j = 0; j <= seg; j++) {
    const a = (j / seg) * arcs, c = Math.cos(a), s = Math.sin(a);
    let R = r, tilt = 0;
    if (flutes && nr > 0.1 && r > 0.05 && y > flutes[2] && y < flutes[3]) { const t = frac((a / TAU) * flutes[0]) - 0.5, soft = Math.min(1, (y - flutes[2]) / 0.05, (flutes[3] - y) / 0.05); R -= flutes[1] * soft * (0.5 + 0.5 * Math.cos(t * TAU)); tilt = -flutes[1] * soft * 0.5 * Math.sin(t * TAU) * flutes[0] / r; }
    // a flute's side leans round the post
    const nx = c * nr + s * tilt, nz = s * nr - c * tilt, q = Math.hypot(nx, ny, nz);
    vert(part, c * R, y, s * R, nx / q, ny / q, nz / q, a * wide, l, id, wear);
  }
  for (let k = 0; k + 1 < rings.length; k++) {
    if (rings[k][0] === rings[k + 1][0] && rings[k][1] === rings[k + 1][1]) continue;
    for (let j = 0; j < seg; j++) { const A = k * (seg + 1) + j, B = A + seg + 1; if (rings[k][0] > 1e-6) part.i.push(A, B, A + 1); if (rings[k + 1][0] > 1e-6) part.i.push(A + 1, B, B + 1); }
  }
  return pour(h, part, m);
}

/** A block w (x) by t (y) by d (z), its arrises rounded by `r`, about its own middle; `bend(x, y, z)` may move every point. */
export function block(h, [w, t, d], { m = null, r = 0.006, id = nextId(), bend = null, cut = [1, 1, 1], soft = 1 } = {}) {
  const part = heap(), half = [w / 2, t / 2, d / 2], R = Math.min(r, ...half.map((q) => q * 0.98)), q = V(), n = V(), e = V();
  for (let axis = 0; axis < 3; axis++) for (const side of [-1, 1]) {
    const U = (axis + 1) % 3, W = (axis + 2) % 3, line = (k) => { const flat = half[k] - R, out = []; for (let i = 0; i < soft; i++) out.push(-half[k] + R * (1 - Math.cos((i / soft) * Math.PI / 2)) * 1); for (let i = 0; i <= cut[k]; i++) out.push(-flat + (2 * flat * i) / cut[k]); for (let i = soft - 1; i >= 0; i--) out.push(half[k] - R * (1 - Math.cos((i / soft) * Math.PI / 2))); return out; };
    const us = line(U), ws = line(W), base = part.p.length / 3;
    for (const b of ws) for (const a of us) {
      const c = [0, 0, 0]; c[axis] = side * half[axis]; c[U] = a; c[W] = b;
      e.set(...c.map((v, k) => Math.max(-half[k] + R, Math.min(half[k] - R, v)))); q.set(...c); n.copy(q).sub(e).normalize(); q.copy(e).addScaledVector(n, R);
      const edge = Math.max(Math.abs(a) > half[U] - R - 1e-6 ? 1 : 0, Math.abs(b) > half[W] - R - 1e-6 ? 1 : 0), st = [q.x, q.y, q.z].filter((_, k) => k !== axis); if (half[axis === 0 ? 1 : 0] < half[axis === 2 ? 1 : 2]) st.reverse(); // s runs along the longer side
      vert(part, q.x, q.y, q.z, n.x, n.y, n.z, st[0], st[1], id, edge * 0.8);
    }
    const nu = us.length;
    for (let j = 0; j + 1 < ws.length; j++) for (let i = 0; i + 1 < nu; i++) { const A = base + j * nu + i, B = A + nu; if (side > 0) part.i.push(A, A + 1, B, A + 1, B + 1, B); else part.i.push(A, B, A + 1, A + 1, B, B + 1); }
  }
  if (bend) bendPart(part, bend);
  return pour(h, part, m);
}

/** Moves every point of a part through `to(x, y, z)` and turns its normals with it. */
export function bendPart(part, to) {
  const E = 1e-3, a = V(), b = V(), c = V(), o = V(), n = V();
  let turned = 0;
  for (let i = 0; i < part.p.length; i += 3) {
    const [x, y, z] = part.p.slice(i, i + 3);
    o.set(...to(x, y, z)); a.set(...to(x + E, y, z)).sub(o); b.set(...to(x, y + E, z)).sub(o); c.set(...to(x, y, z + E)).sub(o);
    // the normal goes by the cofactors of the bend
    const bc = V().crossVectors(b, c), ca = V().crossVectors(c, a), ab = V().crossVectors(a, b), s = Math.sign(a.dot(bc)) || 1; turned += s;
    n.set(0, 0, 0).addScaledVector(bc, part.n[i] * s).addScaledVector(ca, part.n[i + 1] * s).addScaledVector(ab, part.n[i + 2] * s).normalize();
    part.p[i] = o.x; part.p[i + 1] = o.y; part.p[i + 2] = o.z; part.n[i] = n.x; part.n[i + 1] = n.y; part.n[i + 2] = n.z;
  }
  if (turned < 0) for (let i = 0; i < part.i.length; i += 3) [part.i[i + 1], part.i[i + 2]] = [part.i[i + 2], part.i[i + 1]]; // the bend mirrored it
  return part;
}

/** A tube along points (Vector3), of radius r or r(t), closed at its ends unless `open`. */
export function pipe(h, points, r, { seg = 10, id = nextId(), m = null, open = false, closed = false } = {}) {
  const part = heap(), n = points.length, R = typeof r === 'function' ? r : () => r, T = V(), N = V(), B = V(), last = V(); let run = 0;
  const rows = closed ? n + 1 : n;
  for (let k = 0; k < rows; k++) {
    const q = points[k % n], a = points[closed ? (k - 1 + n) % n : Math.max(0, k - 1)], b = points[closed ? (k + 1) % n : Math.min(n - 1, k + 1)];
    T.subVectors(b, a).normalize();
    if (!k) N.set(Math.abs(T.y) > 0.9 ? 1 : 0, Math.abs(T.y) > 0.9 ? 0 : 1, 0); // carried along, so the tube does not twist
    N.addScaledVector(T, -N.dot(T)).normalize(); B.crossVectors(T, N);
    if (k) run += q.distanceTo(last); last.copy(q);
    const w = R(k / (rows - 1));
    for (let j = 0; j <= seg; j++) { const c = Math.cos((j / seg) * TAU), s = Math.sin((j / seg) * TAU), nx = N.x * c + B.x * s, ny = N.y * c + B.y * s, nz = N.z * c + B.z * s; vert(part, q.x + nx * w, q.y + ny * w, q.z + nz * w, nx, ny, nz, run, (j / seg) * TAU * w, id, 0); }
  }
  for (let k = 0; k + 1 < rows; k++) for (let j = 0; j < seg; j++) { const A = k * (seg + 1) + j, D = A + seg + 1; part.i.push(A, A + 1, D, A + 1, D + 1, D); }
  if (!open && !closed) for (const [k, s] of [[0, -1], [rows - 1, 1]]) {
    const q = points[k], o = points[k ? k - 1 : 1]; T.subVectors(q, o).normalize();
    const c = vert(part, q.x, q.y, q.z, T.x, T.y, T.z, 0, 0, id, 0), ring = Array.from({ length: seg + 1 }, (_, j) => { const i = (k * (seg + 1) + j) * 3; return vert(part, part.p[i], part.p[i + 1], part.p[i + 2], T.x, T.y, T.z, 0, 0.01, id, 0.5); });
    for (let j = 0; j < seg; j++) if (s > 0) part.i.push(c, ring[j], ring[j + 1]); else part.i.push(c, ring[j + 1], ring[j]);
  }
  return pour(h, part, m);
}

/** A way through points (Vector3) that all lie in one upright plane, whose sideways direction is `u` (level): a moulding's
 * `up` goes toward `u`, its `out` to the side of the plane that `u` sees on the right of someone going along. */
export function planeway(points, u) {
  const L = [0], n = points.length; for (let k = 1; k < n; k++) L.push(L[k - 1] + points[k].distanceTo(points[k - 1]));
  const tangent = points.map((_, k) => V().subVectors(points[Math.min(n - 1, k + 1)], points[Math.max(0, k - 1)]).normalize()), t = V(), o = V(), p = V();
  const at = (s) => {
    let k = 0; while (k < n - 2 && L[k + 1] < s) k++;
    const f = Math.min(1, Math.max(0, (s - L[k]) / (L[k + 1] - L[k] || 1)));
    p.lerpVectors(points[k], points[k + 1], f); t.lerpVectors(tangent[k], tangent[k + 1], f).normalize(); o.crossVectors(t, u);
    return { x: p.x, y: p.y, z: p.z, tx: t.x, ty: t.y, tz: t.z, nx: o.x, ny: o.y, nz: o.z, ux: u.x, uy: u.y, uz: u.z };
  };
  return { long: L.at(-1), closed: false, at };
}
const HALF_BALL = Array.from({ length: 9 }, (_, k) => { const a = -Math.PI / 2 + (k * Math.PI) / 8; return [Math.max(0, Math.cos(a)), Math.sin(a)]; });
/** A ball of radius 1 (stretch it with `m`). */
export const ball = (h, m, seg = 14, id = nextId()) => lathe(h, seg < 11 ? HALF_BALL.filter((_, k) => k % 2 === 0) : HALF_BALL, { seg, m, id });
/** A little cast duck, one unit long, sitting on y = 0 and facing +x. */
export function figurine(h, m, seg = 14) {
  const id = nextId(), add = (x, y, z, a, b, c, tilt = 0) => ball(h, m.clone().multiply(new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), tilt), V(a, b, c))), seg, id);
  add(0, 0.24, 0, 0.42, 0.25, 0.27); add(-0.33, 0.36, 0, 0.19, 0.11, 0.14, -0.7); add(0.17, 0.42, 0, 0.16, 0.22, 0.16, -0.2); add(0.20, 0.63, 0, 0.195, 0.19, 0.18); add(0.42, 0.60, 0, 0.12, 0.045, 0.10, -0.1);
  for (const side of [-1, 1]) add(-0.05, 0.29, side * 0.22, 0.25, 0.15, 0.09, -0.15);
}
/** What `up(x, y)` raises over its ground, as a relief that ends at its own outline: a fan of `rings` by `seg` round (cx, cy),
 * from which every edge must be in sight. It goes on a little way behind the ground, so it never hovers. */
export function relief(up, { cx = 0, cy = 0, seg = 72, rings = 14, sunk = 0.06 } = {}) {
  const part = heap(), E = 0.004;
  for (let j = 0; j <= seg; j++) {
    const a = (j / seg) * TAU, c = Math.cos(a), s = Math.sin(a); let lo = 0, hi = 1.4;
    for (let k = 0; k < 24; k++) { const r = (lo + hi) / 2; if (up(cx + c * r, cy + s * r) > 0) lo = r; else hi = r; }
    for (let i = 0; i <= rings + 1; i++) {
      const r = lo * Math.sin((Math.min(i, rings) / rings) * Math.PI / 2), x = cx + c * r, y = cy + s * r, z = up(x, y);
      const dx = up(x + E, y) - up(x - E, y), dy = up(x, y + E) - up(x, y - E), rim = i >= rings, l = rim ? 1 : Math.hypot(dx, dy, 2 * E);
      const bend = (up(x + 0.03, y) + up(x - 0.03, y) + up(x, y + 0.03) + up(x, y - 0.03)) / 4 - z;
      vert(part, x, y, rim ? (i > rings ? -sunk : 0) : z, rim ? c : -dx / l, rim ? s : -dy / l, rim ? 0 : 2 * E / l, x, y, 0, rim ? -0.6 : Math.max(-1, Math.min(1, -bend * 42)));
    }
  }
  const n = rings + 2;
  for (let j = 0; j < seg; j++) for (let i = 0; i <= rings; i++) { const A = j * n + i, B = A + n; if (i) part.i.push(A, B + 1, B); part.i.push(A, A + 1, B + 1); }
  return part;
}
/** A laurel leaf along x, 2 long: pointed at both ends, and folded along its rib. */
const LEAF = relief((x, y) => { const w = 0.40 * (1 - x * x) * (1 - 0.22 * x), q = w > 0 ? 1 - (y / w) ** 2 : -1; return q > 0 ? Math.sqrt(q) * (0.07 + 0.55 * w) - 0.075 * Math.exp(-((y / 0.045) ** 2)) * Math.sqrt(q) : 0; }, { seg: 20, rings: 4, sunk: 0.1 });
/** Two sprays of laurel either side of a mark `gap` from its middle; about 1.2 out to their tips. */
export function sprays(h, m, gap = 0.66) {
  for (const s of [-1, 1]) {
    const on = (u) => V(s * (gap + u * 0.54), -0.34 + u * 0.70 - u * u * 0.22, 0.01), id = nextId(), way = (u) => { const a = on(u - 0.01), b = on(u + 0.01); return Math.atan2(b.y - a.y, b.x - a.x); };
    const leaf = (u, lean, l) => { const p = on(u), t = way(u) + lean; pour(h, LEAF, m.clone().multiply(new THREE.Matrix4().compose(V(p.x + Math.cos(t) * l * 1.06, p.y + Math.sin(t) * l * 1.06, 0.012), new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), t), V(l, l * 0.92, l * 0.9))), id); };
    pipe(h, Array.from({ length: 10 }, (_, k) => on(k / 9)), (f) => 0.019 - 0.010 * f, { seg: 6, m, id });
    for (let k = 0; k < 5; k++) for (const e of [-1, 1]) { const u = 0.10 + k * 0.17 + (e > 0 ? 0.05 : 0); leaf(u, e * (0.78 - 0.16 * u), 0.122 - 0.042 * u); }
    leaf(0.985, 0, 0.082);
  }
}
const ducks = {};
/** The house's duck as a boss on a wall, one unit across, looking left as seen from the front, its middle at the origin. */
export const duckBoss = (h, m, seg = 16) => pour(h, ducks[seg] ??= relief(duckRelief, { cx: -0.04, cy: -0.02, seg: seg * 5, rings: Math.max(6, seg) }), m, nextId());
/** A plain sawn stick with sharp edges (12 triangles), for what is too thin to show its arrises. */
export function stick(h, [w, t, d], m, id = nextId()) {
  const half = [w / 2, t / 2, d / 2], part = heap(), long = w >= t && w >= d ? 0 : t >= d ? 1 : 2;
  for (let k = 0; k < 3; k++) for (const e of [-1, 1]) {
    const U = (k + 1) % 3, W = (k + 2) % 3, base = part.p.length / 3, n = [0, 0, 0]; n[k] = e;
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const q = [0, 0, 0]; q[k] = e * half[k]; q[U] = a * half[U]; q[W] = b * half[W]; const other = [0, 1, 2].find((o) => o !== long && o !== k) ?? U; vert(part, ...q, ...n, q[long], q[other], id, 0); }
    if (e > 0) part.i.push(base, base + 1, base + 2, base, base + 2, base + 3); else part.i.push(base, base + 2, base + 1, base, base + 3, base + 2);
  }
  pour(h, part, m, id);
}
/** The matrix that stands a flat part up: its x along `t`, its y up, its face toward `n`. */
export const upright = (x, y, z, t, n) => new THREE.Matrix4().makeBasis(V(t.x, 0, t.z), V(0, 1, 0), V(n.x, 0, n.z)).setPosition(x, y, z);
/** The matrix that turns a lathed part so that its axis runs along `dir`. */
export const along = (at, dir, size = 1) => new THREE.Matrix4().compose(at, new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), dir.clone().normalize()), V(size, size, size));

/** A way round an arch in the XY plane, seen from +z: a moulding's `out` is away from the middle, its `up` toward +z. */
export function archway(x, y, r, a0, a1, z = 0, ry = r) {
  const n = 96, P = Array.from({ length: n + 1 }, (_, k) => { const a = a0 + ((a1 - a0) * k) / n; return [x + Math.cos(a) * r, y + Math.sin(a) * ry, a]; }), L = [0];
  for (let k = 1; k <= n; k++) L.push(L[k - 1] + Math.hypot(P[k][0] - P[k - 1][0], P[k][1] - P[k - 1][1]));
  const long = L.at(-1), at = (s) => {
    let k = 0; while (k < n - 1 && L[k + 1] < s) k++;
    const t = Math.min(1, Math.max(0, (s - L[k]) / (L[k + 1] - L[k]))), a = P[k][2] + (P[k + 1][2] - P[k][2]) * t, tx = -Math.sin(a) * r, ty = Math.cos(a) * ry, l = Math.hypot(tx, ty);
    return { x: x + Math.cos(a) * r, y: y + Math.sin(a) * ry, z, tx: tx / l, ty: ty / l, tz: 0, nx: ty / l, ny: -tx / l, nz: 0, ux: 0, uy: 0, uz: 1 };
  };
  return { long, closed: false, at };
}

export const smin = (a, b, k) => { const h = Math.max(0, Math.min(1, 0.5 + (b - a) / (2 * k))); return b + (a - b) * h - k * h * (1 - h); };
export const roundBox = (x, z, cx, cz, hx, hz, r) => { const a = Math.abs(x - cx) - hx + r, b = Math.abs(z - cz) - hz + r; return Math.hypot(Math.max(a, 0), Math.max(b, 0)) + Math.min(Math.max(a, b), 0) - r; };
/** Walks round the line where `d(x, z)` is nought, starting near (x, z): a closed way with the outside on its right. */
export function trace(d, x, z, step = 0.1) {
  const E = 1e-3, slope = () => { const v = d(x, z), a = (d(x + E, z) - v) / E, b = (d(x, z + E) - v) / E, l = Math.hypot(a, b) || 1e-9; return [v / l, a / l, b / l]; };
  const settle = () => { for (let k = 0; k < 8; k++) { const [v, a, b] = slope(); x -= a * v; z -= b * v; } };
  settle();
  const from = [x, z], out = [[x, z]];
  for (let k = 0; k < 9000; k++) {
    const [, a, b] = slope(); x += b * step; z -= a * step; settle();
    if (k > 4 && Math.hypot(x - from[0], z - from[1]) < step * 0.75) break;
    out.push([x, z]);
  }
  return way(out, true);
}

/** Along a way, a surface through [metres along, height] points, reaching from `d0` to `d1` metres out: the inside of an arch. */
export function reveal(h, w, pts, d0, d1, { id = 0, flip = false } = {}) {
  const base = h.p.length / 3, n = pts.length; let run = 0;
  pts.forEach(([s, y], k) => {
    const a = pts[Math.max(0, k - 1)], b = pts[Math.min(n - 1, k + 1)], ds = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(ds, dy) || 1, q = w.at(s), f = flip ? -1 : 1, ns = (dy / l) * f, ny = (-ds / l) * f;
    if (k) run += Math.hypot(s - pts[k - 1][0], y - pts[k - 1][1]);
    for (const d of [d0, d1]) vert(h, q.x + q.nx * d, y, q.z + q.nz * d, q.tx * ns, ny, q.tz * ns, d, run, id, d === d1 ? -0.4 : 0.3);
  });
  for (let k = 0; k + 1 < n; k++) { const A = base + k * 2, B = A + 2; if ((d1 > d0) !== flip) h.i.push(A, B, A + 1, B, B + 1, A + 1); else h.i.push(A, A + 1, B, B, A + 1, B + 1); }
  return h;
}

/** A flat plate cut to a THREE.Shape (holes and all), `deep` thick toward +z, its arrises eased. */
export function plate(h, outline, deep, { bevel = 0.006, m = null, id = nextId(), curve = 10, crease = 0 } = {}) {
  const cut = new THREE.ExtrudeGeometry(outline, { depth: deep - 2 * bevel, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 1, curveSegments: curve }), g = crease ? toCreasedNormals(cut, crease) : cut, P = g.attributes.position, N = g.attributes.normal, part = heap();
  for (let i = 0; i < P.count; i++) { const nz = N.getZ(i), side = Math.abs(nz) < 0.3; vert(part, P.getX(i), P.getY(i), P.getZ(i) + bevel, N.getX(i), N.getY(i), nz, P.getX(i), side ? P.getZ(i) : P.getY(i), id, side || Math.abs(nz) > 0.98 ? 0 : 1); part.i.push(i); }
  g.dispose();
  return pour(h, part, m);
}

const struck = new WeakMap(); // what `raised` has worked out for a relief, so that the same one struck again costs nothing
/** A disc of radius 1 in XY raised toward +z by `up(x, y)`, for medals: `rings` by `seg`. */
export function raised(h, up, { rings = 26, seg = 72, m = null, id = nextId() } = {}) {
  const part = heap(), E = 0.012;
  if (!struck.has(up)) struck.set(up, new Map());
  const dies = struck.get(up), die = `${rings} ${seg}`;
  if (!dies.has(die)) {
    const points = []; dies.set(die, points);
    for (let i = 0; i <= rings; i++) for (let j = 0; j <= seg; j++) {
      const r = i / rings, a = (j / seg) * TAU, x = Math.cos(a) * r, y = Math.sin(a) * r, z = up(x, y), dx = (up(x + E, y) - up(x - E, y)) / (2 * E), dy = (up(x, y + E) - up(x, y - E)) / (2 * E), l = Math.hypot(dx, dy, 1);
      const bend = (up(x + E * 3, y) + up(x - E * 3, y) + up(x, y + E * 3) + up(x, y - E * 3)) / 4 - z;
      points.push([x, y, z, -dx / l, -dy / l, 1 / l, Math.max(-1, Math.min(1, -bend * 42))]);
    }
  }
  for (const [x, y, z, nx, ny, nz, bend] of dies.get(die)) vert(part, x, y, z, nx, ny, nz, x, y, id, bend);
  for (let i = 0; i < rings; i++) for (let j = 0; j < seg; j++) { const A = i * (seg + 1) + j, B = A + seg + 1; if (i) part.i.push(A, B, A + 1); part.i.push(A + 1, B, B + 1); }
  return pour(h, part, m);
}
export const lump = (x, y, cx, cy, rx, ry, high, turn = 0) => { const c = Math.cos(turn), s = Math.sin(turn), a = ((x - cx) * c + (y - cy) * s) / rx, b = ((y - cy) * c - (x - cx) * s) / ry, q = 1 - a * a - b * b; return q > 0 ? high * Math.sqrt(q) : 0; };
/** The house's mark: a duck between two sprays of laurel, inside a rim. */
export function duckMedal(x, y) {
  const r = Math.hypot(x, y); let z = 0.02 + 0.09 * Math.exp(-(((r - 0.95) / 0.045) ** 2)) + 0.03 * Math.exp(-(((r - 0.84) / 0.015) ** 2));
  // a leaf of the laurel: broad below its middle, pointed, creased along its rib
  const leaf = (cx, cy, t) => {
    const c = Math.cos(t), s = Math.sin(t), a = ((x - cx) * c + (y - cy) * s) / 0.108; if (Math.abs(a) >= 1) return 0;
    const b = ((y - cy) * c - (x - cx) * s) / (0.048 * (1 - a * a) ** 0.8 * (1 - a * 0.28)), q = 1 - b * b; return q > 0 ? 0.062 * Math.sqrt(q) * (1 - 0.35 * a * a) * (1 - 0.35 * Math.exp(-((b / 0.16) ** 2))) : 0;
  };
  for (let k = 0; k < 9; k++) for (const side of [-1, 1]) {
    const a = -Math.PI / 2 + side * (0.24 + k * 0.245), lean = a + side * (Math.PI / 2 - 0.5), R = 0.685;
    for (const [off, tilt] of [[-0.045, -0.55], [0.05, 0.5]]) { const t = lean + side * tilt; z = Math.max(z, 0.02 + leaf(Math.cos(a) * (R + off) + Math.cos(t) * 0.05, Math.sin(a) * (R + off) + Math.sin(t) * 0.05, t)); }
  }
  if (Math.abs(Math.atan2(x, -y)) < 2.32 && Math.abs(r - 0.685) < 0.016) z = Math.max(z, 0.02 + 0.034 * Math.sqrt(1 - ((r - 0.685) / 0.016) ** 2));
  return z + duckRelief(x, y);
}
/** The duck of the mark, about 1.1 across, as a height over its ground: soft masses that run into one another, a wing of
 * three laid feathers, a bill with its smile, and the socket of an eye. */
export function duckRelief(x, y) {
  const mass = (cx, cy, rx, ry, high, turn = 0) => { const c = Math.cos(turn), s = Math.sin(turn), a = ((x - cx) * c + (y - cy) * s) / rx, b = ((y - cy) * c - (x - cx) * s) / ry; return high * high * (1 - a * a - b * b); };
  const join = (a, b, k) => -smin(-a, -b, k);
  const body = join(join(mass(0.07, -0.16, 0.40, 0.235, 0.21), mass(-0.13, -0.11, 0.25, 0.24, 0.20), 0.02), mass(0.345, -0.015, 0.215, 0.115, 0.14, 0.62), 0.030);
  const head = join(mass(-0.16, 0.05, 0.155, 0.20, 0.17), mass(-0.20, 0.20, 0.205, 0.200, 0.24), 0.014);
  const bill = Math.max(mass(-0.405, 0.186, 0.140, 0.050, 0.13, -0.16), mass(-0.375, 0.146, 0.105, 0.036, 0.10, -0.06)), all = join(join(body, head, 0.012), bill, 0.004);
  if (all <= 0) return 0;
  const feather = (cx, cy, rx, ry, high, turn) => { const q = mass(cx, cy, rx, ry, 1, turn); return q > 0 ? high * Math.min(1, q * 5) ** 0.7 * (0.75 + 0.25 * q) : 0; };
  const wing = feather(0.195, -0.075, 0.225, 0.105, 0.030, 0.40) + feather(0.145, -0.120, 0.195, 0.100, 0.026, 0.30) + feather(0.085, -0.160, 0.150, 0.085, 0.022, 0.20);
  const e = Math.hypot(x + 0.275, y - 0.25), eye = -0.045 * Math.exp(-((e / 0.026) ** 4));
  return Math.sqrt(all) + wing * Math.min(1, all / 0.012) + eye;
}

/** The outline of that duck, once round, as points on z = 0. */
export const duckOutline = (n = 72) => Array.from({ length: n }, (_, i) => { const a = (i / n) * TAU; let r = 0.75; while (r > 0.05 && duckRelief(-0.04 + Math.cos(a) * r, -0.02 + Math.sin(a) * r) <= 0) r -= 0.005; return V(-0.04 + Math.cos(a) * r, -0.02 + Math.sin(a) * r, 0); });

const grid = (i, j, k, seed) => { let n = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(k, 2147483647) ^ Math.imul(seed + 1, 1274126177); n = Math.imul(n ^ (n >>> 13), 1103515245); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
/** Smooth noise, -1..1. */
export const swirl = (x, y, z, seed) => {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), e = (t) => t * t * (3 - 2 * t), u = e(x - i), v = e(y - j), w = e(z - k), l = (a, b, t) => a + (b - a) * t;
  const c = (a, b, d) => grid(i + a, j + b, k + d, seed);
  return l(l(l(c(0, 0, 0), c(1, 0, 0), u), l(c(0, 1, 0), c(1, 1, 0), u), v), l(l(c(0, 0, 1), c(1, 0, 1), u), l(c(0, 1, 1), c(1, 1, 1), u), v), w) * 2 - 1;
};
/** A boulder the sea has worn: a ball split along a few flat faces, then rounded and pitted. About 1 across each half. A
 * `sunk` one does not round under below its middle: it is the top of a larger rock. `edge`: how far its arrises are worn. */
export function boulder(h, seed, { detail = 5, m = null, id = nextId(), sunk = false, edge = 0.10 } = {}) {
  const g = new THREE.IcosahedronGeometry(1, detail), P = g.attributes.position, seen = new Map(), part = heap(), cuts = Array.from({ length: 9 }, (_, k) => { const a = grid(k, 1, 2, seed) * TAU, y = grid(k, 3, 4, seed) * 1.7 - 0.7, r = Math.sqrt(Math.max(0, 1 - Math.min(1, y * y))); return [Math.cos(a) * r, y, Math.sin(a) * r, 0.60 + grid(k, 5, 6, seed) * 0.30]; });
  const p = V(), form = (q) => {
    let r = 1; for (const [a, b, c, d] of cuts) { const f = q.x * a + q.y * b + q.z * c; if (f > 0.01) r = smin(r, d / f, edge); }
    return r * (1 + swirl(q.x * 1.7, q.y * 1.7, q.z * 1.7, seed) * 0.10 + swirl(q.x * 4.3, q.y * 4.3, q.z * 4.3, seed + 3) * 0.045 + swirl(q.x * 10, q.y * 10, q.z * 10, seed + 5) * 0.016);
  };
  for (let i = 0; i < P.count; i++) {
    p.fromBufferAttribute(P, i).normalize(); const key = `${Math.round(p.x * 1e4)},${Math.round(p.y * 1e4)},${Math.round(p.z * 1e4)}`;
    if (!seen.has(key)) { let r = form(p), wide = 1, deep = 1; if (sunk && p.y < 0) { deep = 2.4; // so far down that no tilt lifts its foot out of the water
      const flat = Math.max(1e-3, Math.hypot(p.x, p.z)); wide = (1 - 0.14 * p.y) / flat; r = form(V(p.x / flat, 0, p.z / flat)); } seen.set(key, vert(part, p.x * r * wide, p.y * r * deep, p.z * r * wide, 0, 0, 0, p.x, p.z, id, 0)); }
    part.i.push(seen.get(key));
  }
  g.dispose();
  const a = V(), b = V(), c = V();
  for (let i = 0; i < part.i.length; i += 3) { const [x, y, z] = part.i.slice(i, i + 3); a.fromArray(part.p, x * 3); b.fromArray(part.p, y * 3).sub(a); c.fromArray(part.p, z * 3).sub(a); b.cross(c); for (const k of [x, y, z]) { part.n[k * 3] += b.x; part.n[k * 3 + 1] += b.y; part.n[k * 3 + 2] += b.z; } }
  for (let i = 0; i < part.n.length; i += 3) { a.fromArray(part.n, i).normalize().toArray(part.n, i); }
  return pour(h, part, m);
}
