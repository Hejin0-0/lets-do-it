// The glasshouse over the upper pool: painted iron columns on limestone plinths, pierced arches between them, a loaf-shaped
// roof of glass on brass ribs, a crested entrance and an oval lantern on the ridge. Drawn from its reference sheet.
import * as THREE from 'three/webgpu';
import { V, TAU, own, nextId, heap, pour, place, eased, rect, way, course, lathe, block, pipe, archway, planeway, plate, duckBoss, sprays, figurine, ball, upright, along } from './shapes.js';
import { TUBE_CURVES, evalCubic } from './circulation.js';

/** The plan: middle, half its size, the radius of its corners. */
export const HOUSE = { x: 3.7, z: -3.475, hx: 11, hz: 8.025, r: 4.5 };
export const EAVE = 5.0, RISE = 4.4;
const L = HOUSE.x - HOUSE.hx, R = HOUSE.x + HOUSE.hx, B = HOUSE.z - HOUSE.hz, F = HOUSE.z + HOUSE.hz, r = HOUSE.r, d = r * Math.SQRT1_2;
const ROWS = [L + r, 1.15, 6.25, R - r]; // the cross ribs
/** Where the columns stand, walking +x along the front, then round. */
export const POSTS = [
  ...ROWS.map((x) => [x, F]), [R - r + d, F - r + d], [R, F - r], [R, HOUSE.z], [R, B + r], [R - r + d, B + r - d],
  ...[...ROWS].reverse().map((x) => [x, B]), [L + r - d, B + r - d], [L, B + r], [L, HOUSE.z], [L, F - r], [L + r - d, F - r + d],
];
const ENTRANCE = 1; // the bay that starts at this post
const ridge = (x) => Math.min(ROWS[3], Math.max(ROWS[0], x));
/** The roof over a point (x, z) of its eaves, `t` of the way round from eave (0) to ridge (1). */
const vault = (x, z, t) => { const k = 1 - Math.cos((t * Math.PI) / 2); return V(x + (ridge(x) - x) * k, EAVE + RISE * Math.sin((t * Math.PI) / 2), z + (HOUSE.z - z) * k); };
/** How high the roof is over (x, z), or null outside it. */
export function roofOver(x, z) {
  const k = Math.max(Math.abs(z - HOUSE.z) / HOUSE.hz, x < ROWS[0] || x > ROWS[3] ? Math.hypot((x - ridge(x)) / r, (z - HOUSE.z) / HOUSE.hz) : 0);
  return k > 1 ? null : EAVE + RISE * Math.sqrt(1 - k * k);
}

/** The arch to go through on the way from `a` to `b` when one is in the glasshouse and the other out of it: the middle of
 * its opening, or null when no wall is in the way. */
export function wayIn(a, b) {
  const inside = (p) => p.y < (roofOver(p.x, p.z) ?? -Infinity);
  if (inside(a) === inside(b)) return null;
  const gates = POSTS.map(([x, z], i) => { const [u, w] = POSTS[(i + 1) % POSTS.length]; return V((x + u) / 2, 2.3, (z + w) / 2); });
  return gates.reduce((m, g) => (a.distanceTo(g) + g.distanceTo(b) < a.distanceTo(m) + m.distanceTo(b) ? g : m));
}

const tube = TUBE_CURVES.flatMap((c) => Array.from({ length: 40 }, (_, k) => V(...evalCubic(...c, k / 40))));
/** Whether a bar at p would run through the return tube. */
const inTube = (p) => tube.some((q) => q.distanceTo(p) < 0.60);

const BEAM = eased([[-0.12, 4.44], [0.11, 4.44], [0.11, 4.52], [0.07, 4.55], [0.07, 4.80], [0.12, 4.86], [0.19, 4.93], [0.19, 5.03], [-0.12, 5.03]], 0.010, 1);
const BEAD = (y, out, t = 0.028) => eased(rect(out - 0.03, out + t, y, y + t * 1.5), 0.010, 2);
const RIB = eased(rect(-0.13, 0.01, -0.055, 0.055), 0.008, 1), BAND = eased([[0.0, -0.135], [0.045, -0.135], [0.045, -0.095], [0.028, -0.085], [0.028, 0.085], [0.045, 0.095], [0.045, 0.135], [0.0, 0.135]], 0.007, 1);
const BAR = eased(rect(-0.035, 0.022, -0.020, 0.020), 0.005, 1);
const stud = (h, at, out, k = 1) => lathe(h, [[0.040, 0], [0.038, 0.010], [0.026, 0.024], [0, 0.031]], { seg: 10, m: along(at, out, k) });

function column(lot, x, z, out) {
  const m = place(x, 0, z, Math.atan2(out.x, out.z)), at = (dx, y, dz) => m.clone().multiply(new THREE.Matrix4().makeTranslation(dx, y, dz));
  block(lot.cut, [0.92, 0.16, 0.92], { m: at(0, 0.08, 0), r: 0.016 }); block(lot.cut, [0.80, 0.24, 0.80], { m: at(0, 0.28, 0), r: 0.018 });
  block(lot.cut, [0.86, 0.06, 0.86], { m: at(0, 0.43, 0), r: 0.022 }); block(lot.cut, [0.70, 0.10, 0.70], { m: at(0, 0.51, 0), r: 0.03 });
  lathe(lot.brass, [[0.325, 0.56], [0.33, 0.60], [0.33, 0.66], [0.305, 0.69], [0.285, 0.71], [0.285, 0.80], [0.30, 0.82], [0.30, 0.86], [0.275, 0.885], [0.24, 0.90]], { seg: 32, m });
  for (let k = 0; k < 4; k++) { const a = (k / 4) * TAU + TAU / 8, n = V(Math.cos(a), 0, Math.sin(a)); stud(lot.trim, n.clone().multiplyScalar(0.284).add(V(0, 0.755, 0)).applyMatrix4(m), n.transformDirection(m), 0.9); }
  lathe(lot.iron, [[0.245, 0.88], [0.245, 0.94], [0.243, 1.00], [0.232, 1.95], [0.220, 2.80], [0.220, 2.86], [0.220, 2.92]], { seg: 48, m, flutes: [12, 0.024, 0.93, 2.87] });
  lathe(lot.brass, [[0.222, 2.90], [0.262, 2.915], [0.270, 2.945], [0.262, 2.975], [0.236, 2.99], [0.236, 3.06], [0.265, 3.085], [0.300, 3.13], [0.300, 3.20], [0.27, 3.22]], { seg: 32, m });
  block(lot.iron, [0.40, 0.055, 0.40], { m: at(0, 3.235, 0), r: 0.012 });
  block(lot.iron, [0.30, 1.22, 0.30], { m: at(0, 3.86, 0), r: 0.020 }); // the post goes on up behind the arches' feet
  for (const s of [-1, 1]) for (const [a, b] of [[s, 0], [0, s]]) block(lot.iron, [a ? 0.02 : 0.19, 0.84, b ? 0.02 : 0.19], { m: at(a * 0.151, 3.86, b * 0.151), r: 0.008 });
  // the box that clasps beam, post and rib
  block(lot.brass, [0.44, 0.06, 0.44], { m: at(0, 4.42, 0), r: 0.014 }); block(lot.brass, [0.40, 0.50, 0.40], { m: at(0, 4.70, 0.02), r: 0.030 });
  block(lot.brass, [0.50, 0.07, 0.50], { m: at(0, 4.98, 0.02), r: 0.016 }); block(lot.brass, [0.36, 0.09, 0.36], { m: at(0, 5.06, 0.03), r: 0.022 });
  lathe(lot.brass, [[0.10, 0], [0.105, 0.018], [0.075, 0.032], [0.062, 0.050], [0.030, 0.066], [0, 0.070]], { seg: 20, m: along(V(0, 4.70, 0.22).applyMatrix4(m), out) });
  lathe(lot.brass, [[0.13, 5.10], [0.13, 5.13], [0.085, 5.155], [0.065, 5.20], [0.075, 5.225], [0.13, 5.27], [0.165, 5.34], [0.172, 5.41], [0.155, 5.485], [0.105, 5.545], [0.045, 5.575], [0.03, 5.60], [0, 5.615]], { seg: 22, m: at(0, 0, 0.05) });
}

/** The pierced arch that braces a bay `wide` between post middles; `m` stands it up facing out. */
function brace(lot, m, wide) {
  const W = wide / 2 - 0.15, foot = 3.27, top = 4.46, rx = W - 0.085, ry = 0.92, shape = new THREE.Shape();
  shape.moveTo(-W, foot).lineTo(-rx, foot); shape.absellipse(0, foot, rx, ry, Math.PI, 0, true); shape.lineTo(W, foot).lineTo(W, top).lineTo(-W, top).closePath();
  const ring = (x, y, q) => { if (q > 0.05) for (const s of [-1, 1]) { const o = new THREE.Path(); o.absarc(s * x, y, q, 0, TAU, true); shape.holes.push(o); lathe(lot.iron, [[q - 0.004, 0], [q + 0.022, 0.0], [q + 0.022, 0.018], [q + 0.004, 0.024], [q - 0.004, 0.012]], { seg: 18, m: m.clone().multiply(new THREE.Matrix4().makeTranslation(s * x, y, 0.055)).multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2)) }); } };
  const under = (x) => foot + ry * Math.sqrt(Math.max(0, 1 - (x / rx) ** 2)), fit = (x) => { let q = 0.3; while (q > 0.03) { const y = top - 0.07 - q; let clear = Math.min(W - x - 0.05, 9); for (let e = -q; e <= q; e += q / 4) clear = Math.min(clear, Math.hypot(e, y - under(Math.min(rx, Math.abs(x + e)))) - 0.055); if (clear >= q) break; q -= 0.01; } return [x, top - 0.07 - q, q]; };
  const first = fit(W - 0.36); ring(...first); const second = fit(first[0] - first[2] - 0.24); ring(...second); const third = fit(second[0] - second[2] - 0.15); ring(...third);
  plate(lot.iron, shape, 0.11, { bevel: 0.010, m: m.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0, -0.055)), curve: 22 });
  const edge = heap(); course(edge, archway(0, foot, rx, 0, Math.PI, 0, ry), eased([[-0.030, -0.085], [0.018, -0.085], [0.018, 0.085], [-0.030, 0.085]], 0.012, 2), { piece: 99, step: 0.22 }); pour(lot.brass, edge, m);
}

/** The crested arch over the way in. */
function entrance(lot, m, wide) {
  const W = wide / 2 - 0.06, SPRING = 4.28, foot = 3.27, rx = W - 0.20, ry = 1.40, at = (x, y, z) => m.clone().multiply(new THREE.Matrix4().makeTranslation(x, y, z)), shape = new THREE.Shape();
  shape.moveTo(-W, foot).lineTo(-rx, foot); shape.absellipse(0, foot, rx, ry, Math.PI, 0, true); shape.lineTo(W, foot).lineTo(W, SPRING); shape.absarc(0, SPRING, W, 0, Math.PI, false); shape.closePath();
  for (const [x, y, q] of [[2.17, 4.32, 0.17], [1.86, 4.72, 0.125], [1.55, 4.66, 0.115]]) for (const s of [-1, 1]) {
    const o = new THREE.Path(); o.absarc(s * x, y, q, 0, TAU, true); shape.holes.push(o);
    lathe(lot.iron, [[q - 0.004, 0], [q + 0.026, 0.0], [q + 0.026, 0.02], [q + 0.004, 0.028], [q - 0.004, 0.014]], { seg: 22, m: at(s * x, y, 0.18).multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2)) });
  }
  plate(lot.iron, shape, 0.18, { bevel: 0.012, m: at(0, 0, 0), curve: 32 });
  const edges = heap(), low = archway(0, foot, rx, 0, Math.PI, 0.09, ry), high = archway(0, SPRING, W, 0, Math.PI, 0.09);
  course(edges, low, eased([[-0.045, -0.135], [0.022, -0.135], [0.022, 0.135], [-0.045, 0.135]], 0.014, 2), { piece: 99, step: 0.2 });
  course(edges, high, eased([[-0.05, -0.17], [0.035, -0.17], [0.075, -0.14], [0.075, 0.14], [0.035, 0.17], [-0.05, 0.17]], 0.014, 2), { piece: 99, step: 0.2 });
  course(edges, archway(0, SPRING, W - 0.24, 0.0, Math.PI, 0.20), eased([[-0.03, -0.03], [0.03, -0.03], [0.03, 0.03], [-0.03, 0.03]], 0.014, 2), { piece: 99, step: 0.2 });
  pour(lot.brass, edges, m);
  for (let k = 1; k < 12; k++) { if (k === 6) continue; const a = (k / 12) * Math.PI; stud(lot.trim, V(Math.cos(a) * (W - 0.125), SPRING + Math.sin(a) * (W - 0.125), 0.18).applyMatrix4(m), V(0, 0, 1).transformDirection(m), 1.1); }
  // the lunette, its duck between sprays of laurel
  const r0 = 2.0, low0 = 5.04, half = Math.sqrt(r0 * r0 - (low0 - SPRING) ** 2) - 0.02, a0 = Math.asin((low0 - SPRING) / r0), field = new THREE.Shape();
  field.moveTo(half, low0); field.absarc(0, SPRING, r0, a0, Math.PI - a0, false); field.closePath();
  plate(lot.dark, field, 0.04, { bevel: 0.004, m: at(0, 0, 0.175), curve: 32 });
  const frame = heap(), lip = eased([[-0.045, -0.02], [0.045, -0.02], [0.045, 0.03], [0.02, 0.05], [-0.02, 0.05], [-0.045, 0.03]], 0.010, 2);
  course(frame, archway(0, SPRING, r0, a0 - 0.02, Math.PI - a0 + 0.02, 0.20), lip, { piece: 99, step: 0.2 });
  course(frame, planeway([V(-half - 0.03, low0, 0.20), V(half + 0.03, low0, 0.20)], V(0, 0, 1)), lip, { piece: 99, step: 0.4 });
  pour(lot.brass, frame, m);
  const mark = at(0, 5.62, 0.215).scale(V(1.02, 1.02, 0.62)); duckBoss(lot.brass, at(0, 5.62, 0.215).scale(V(0.98, 0.98, 0.62)), 20); sprays(lot.brass, mark.multiply(place(0, -0.10, 0)), 0.62);
  // the keystone and its ball
  block(lot.brass, [0.50, 0.46, 0.40], { m: at(0, SPRING + W - 0.10, 0.10), r: 0.03, bend: (x, y, z) => [x * (1 + y * 0.5), y, z] }); block(lot.brass, [0.62, 0.08, 0.50], { m: at(0, SPRING + W + 0.17, 0.10), r: 0.02 });
  stud(lot.trim, V(0, SPRING + W - 0.10, 0.30).applyMatrix4(m), V(0, 0, 1).transformDirection(m), 2.2);
  ball(lot.brass, at(0, SPRING + W + 0.42, 0.10).scale(V(0.19, 0.19, 0.19)), 22); lathe(lot.brass, [[0.13, 0], [0.13, 0.03], [0.07, 0.06], [0.07, 0.10]], { seg: 20, m: at(0, SPRING + W + 0.20, 0.10) });
  // behind the crest, a hood runs back until it meets the roof
  const N = 32, deep = (y) => -HOUSE.hz * (1 - Math.sqrt(Math.max(0, 1 - Math.max(0, (y - EAVE) / RISE) ** 2))) - 0.16;
  for (const [q, side] of [[W - 0.02, 1], [W - 0.07, -1]]) {
    const h = heap(), id = nextId();
    for (let k = 0; k <= N; k++) { const a = (k / N) * Math.PI, c = Math.cos(a), y = SPRING + Math.sin(a) * q; for (const z of [0.02, deep(y)]) { h.p.push(c * q, y, z); h.n.push(c * side, Math.sin(a) * side, 0); h.s.push(a * q, z, id, 0); } }
    for (let k = 0; k < N; k++) { const b = k * 2; if (side > 0) h.i.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); else h.i.push(b, b + 2, b + 1, b + 1, b + 2, b + 3); }
    // (its winding is checked against its normals, for the crest may face any way)
    const [A, B2, C] = h.i.slice(0, 3).map((q2) => V().fromArray(h.p, q2 * 3)), f = B2.sub(A).cross(C.sub(A)); if (f.dot(V().fromArray(h.n, h.i[0] * 3)) < 0) for (let t = 0; t < h.i.length; t += 3) [h.i[t + 1], h.i[t + 2]] = [h.i[t + 2], h.i[t + 1]];
    pour(lot.iron, h, m);
  }
}

/** Lays panes and bars over one bay of a roof, between two of its posts. `roof(x, z, t)`; rows from `t0` to `t1`. */
function glaze(lot, roof, a, b, { cols = 4, rows = 7, t1 = 1, stop = 1, skip = () => false } = {}) {
  const at = (f, t) => roof(a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, t), dir = V(b[0] - a[0], 0, b[1] - a[1]).normalize(), up = V(dir.x, 0, dir.z).negate();
  for (let c = 0; c < cols; c++) for (let k = 0; k < rows; k++) {
    const q = [[c, k], [c + 1, k], [c + 1, k + 1], [c, k + 1]].map(([i, j]) => at(i / cols, (j / rows) * t1)), n = V().crossVectors(V().subVectors(q[1], q[0]), V().subVectors(q[3], q[0])), id = nextId(), h = lot.glass, base = h.p.length / 3;
    if (n.length() < 1e-6) continue; n.normalize();
    // no pane sits quite true in its putty
    n.addScaledVector(dir, (own(id, 1) - 0.5) * 0.022).addScaledVector(V(0, 1, 0), (own(id, 2) - 0.5) * 0.022).normalize();
    q.forEach((p, i) => { h.p.push(p.x, p.y, p.z); h.n.push(n.x, n.y, n.z); h.s.push(i === 0 || i === 3 ? -1 : 1, i < 2 ? -1 : 1, id, p.y); }); h.i.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  for (let k = 1; k <= rows; k++) { // level bars
    if (k === rows && t1 === 1) continue;
    for (let c = 0; c < cols; c++) { const p = at(c / cols, (k / rows) * t1), q = at((c + 1) / cols, (k / rows) * t1); if (p.distanceTo(q) < 0.12 || skip(V().lerpVectors(p, q, 0.5))) continue; course(lot.bars, way([[p.x, p.y, p.z], [q.x, q.y, q.z]]), eased(rect(-0.03, 0.02, -0.017, 0.017), 0.004, 1), { piece: 99, step: 9, gap: 0, caps: false }); }
  }
  for (let c = 1; c < cols; c++) { // bars that climb
    const N = Math.round(26 * stop), P = Array.from({ length: N + 1 }, (_, j) => at(c / cols, (j / N) * t1 * stop)), side = V(P.at(-1).x - P[0].x, 0, P.at(-1).z - P[0].z).normalize(), u = V(side.z, 0, -side.x);
    if (u.dot(up) > 0) u.negate();
    course(lot.bars, planeway(P, u), BAR, { piece: 99, step: 0.42, caps: false });
  }
}
/** A brass-banded rib from an eave post up to the ridge. */
function rib(lot, roof, [x, z], t1 = 1, { band = BAND, core = RIB, studs = 0.62 } = {}) {
  const N = 40, P = Array.from({ length: N + 1 }, (_, j) => roof(x, z, (j / N) * t1)), a = V(P[0].x - P[N].x, 0, P[0].z - P[N].z).normalize(), u = V(-a.z, 0, a.x), w = planeway(P, u);
  course(lot.iron, w, core, { piece: 99, step: 0.34 }); course(lot.brass, w, band, { piece: 99, step: 0.34 });
  if (studs) for (let s = 0.45; s < w.long - 0.2; s += studs) { const q = w.at(s), n = V(q.nx, q.ny, q.nz); stud(lot.trim, V(q.x, q.y, q.z).addScaledVector(n, 0.026), n, 0.8); }
}

/** The oval lantern astride the ridge. */
function cupola(lot) {
  const cx = HOUSE.x, hx = 2.42, hz = 1.42, cr = 1.32, BASE = EAVE + RISE * Math.sin(0.88 * Math.PI / 2) - 0.10, H = 0.86, TOP = BASE + 0.34 + H, P = [];
  for (const [sx, sz, a0] of [[1, 1, 0], [1, -1, 1], [-1, -1, 2], [-1, 1, 3]]) for (let k = 0; k <= 10; k++) { const a = Math.PI / 2 - (a0 + k / 10) * (Math.PI / 2); P.push([cx + sx * (hx - cr) + Math.cos(a) * cr, HOUSE.z + sz * (hz - cr) + Math.sin(a) * cr]); }
  const w = way(P, true), lay = (h, outline, y, r0 = 0.010) => course(h, w, eased(outline.map(([a, b]) => [a, b + y]), r0, 1), { piece: 99, step: 0.18 });
  lay(lot.iron, [[-0.10, 0], [0.16, 0], [0.16, 0.10], [0.08, 0.16], [0.08, 0.26], [0.12, 0.30], [0.12, 0.34], [-0.10, 0.34]], BASE); lay(lot.brass, [[0.10, 0.10], [0.19, 0.10], [0.19, 0.145], [0.10, 0.16]], BASE); lay(lot.brass, [[0.06, 0.31], [0.145, 0.31], [0.145, 0.355], [0.06, 0.355]], BASE);
  lay(lot.iron, [[-0.08, 0], [0.09, 0], [0.09, 0.10], [0.17, 0.17], [0.17, 0.23], [-0.08, 0.23]], TOP); lay(lot.brass, [[0.08, -0.02], [0.12, -0.02], [0.12, 0.025], [0.08, 0.025]], TOP); lay(lot.brass, [[0.12, 0.18], [0.20, 0.18], [0.20, 0.235], [0.12, 0.235]], TOP);
  const n = 16, eave = TOP + 0.22, rise = 1.02, end = (x) => Math.min(cx + 0.95, Math.max(cx - 0.95, x)), roof = (x, z, t) => { const k = 1 - Math.cos((t * Math.PI) / 2); return V(x + (end(x) - x) * k, eave + rise * Math.sin((t * Math.PI) / 2), z + (HOUSE.z - z) * k); };
  const at = (k) => { const q = w.at(((k + 0.5) / n) * w.long); return [q.x, q.z, q]; };
  for (let k = 0; k < n; k++) {
    const [x, z, q] = at(k), [x2, z2] = at(k + 1), m = upright(x, BASE + 0.34, z, { x: q.tx, z: q.tz }, { x: q.nx, z: q.nz });
    lathe(lot.brass, [[0.055, 0], [0.055, 0.05], [0.034, 0.075], [0.030, 0.40], [0.034, H - 0.09], [0.058, H - 0.05], [0.058, H]], { seg: 14, m });
    const mid = V((x + x2) / 2, 0, (z + z2) / 2), t = V(x2 - x, 0, z2 - z), wide = t.length(); t.normalize();
    const arch = heap(); course(arch, archway(0, H - 0.32, wide / 2 - 0.045, 0, Math.PI, 0, 0.26), eased([[-0.012, -0.022], [0.014, -0.022], [0.014, 0.022], [-0.012, 0.022]], 0.005, 1), { piece: 99, step: 0.14 }); pour(lot.brass, arch, upright(mid.x, BASE + 0.34, mid.z, t, V(-t.z, 0, t.x)));
    const pane = heap(), h = lot.glass, base = h.p.length / 3, id = nextId(); void pane;
    [[x, 0], [x2, 0], [x2, H], [x, H]].forEach(([px, y], i) => { h.p.push(px, BASE + 0.34 + y, i === 0 || i === 3 ? z : z2); h.n.push(-t.z, 0, t.x); h.s.push(i === 0 || i === 3 ? -1 : 1, i < 2 ? -1 : 1, id, 9); }); h.i.push(base, base + 1, base + 2, base, base + 2, base + 3);
    glaze(lot, roof, [x, z], [x2, z2], { cols: 1, rows: 3 });
    rib(lot, roof, [x, z], 1, { band: eased(rect(0, 0.026, -0.045, 0.045), 0.006, 1), core: eased(rect(-0.05, 0.004, -0.022, 0.022), 0.005, 1), studs: 0 });
  }
  const top = eave + rise;
  course(lot.brass, way([[cx - 1.0, top, HOUSE.z], [cx + 1.0, top, HOUSE.z]]), eased(rect(-0.075, 0.075, -0.03, 0.045), 0.02, 2), { piece: 99, step: 9 });
  for (const x of [cx - 1.0, cx + 1.0]) ball(lot.brass, place(x, top + 0.13, HOUSE.z).scale(V(0.11, 0.11, 0.11)), 18);
  lathe(lot.brass, [[0.24, 0], [0.24, 0.05], [0.15, 0.09], [0.10, 0.16], [0.115, 0.20], [0.20, 0.27], [0.26, 0.37], [0.27, 0.46], [0.24, 0.56], [0.16, 0.65], [0.07, 0.70], [0.05, 0.76], [0.02, 0.86], [0, 0.88]], { seg: 28, m: place(cx, top + 0.02, HOUSE.z) });
  return BASE;
}

/** A pendant of leaded cream glass under a brass duck, hung on a chain from the roof. */
function pendant(lot, x, y, z, from) {
  const k = 1.65, m = place(x, y, z, own(nextId(), 1) * TAU, k), up = V(0, 1, 0);
  lathe(lot.glow, [[0.02, 0.012], [0.085, 0.022], [0.145, 0.060], [0.182, 0.108], [0.193, 0.150]], { seg: 32, m }); lathe(lot.glow, [[0.190, 0.176], [0.162, 0.210], [0.112, 0.240], [0.060, 0.254]], { seg: 32, m });
  const bowl = (t) => { const P = [[0.022, 0.012], [0.086, 0.021], [0.146, 0.059], [0.184, 0.107], [0.195, 0.150]], i = Math.min(3, Math.floor(t * 4)), f = t * 4 - i; return [P[i][0] + (P[i + 1][0] - P[i][0]) * f, P[i][1] + (P[i + 1][1] - P[i][1]) * f]; };
  const lead = (path) => pipe(lot.trim, path, 0.0034, { seg: 5, m });
  for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU, w = TAU / 18, on = (t, da) => { const [q, h] = bowl(t); return V(Math.cos(a + da) * q, h, Math.sin(a + da) * q); }; lead(Array.from({ length: 5 }, (_, j) => on(0.55 * (j / 4), 0))); for (const s of [-1, 1]) lead(Array.from({ length: 6 }, (_, j) => on(0.55 + 0.45 * (j / 5), s * w * Math.sin((j / 5) * Math.PI / 2)))); }
  lathe(lot.brass, [[0.190, 0.142], [0.206, 0.142], [0.210, 0.150], [0.206, 0.176], [0.196, 0.182], [0.186, 0.180]], { seg: 40, m });
  lathe(lot.brass, [[0, -0.022], [0.012, -0.018], [0.014, -0.006], [0.028, 0.002], [0.030, 0.014], [0.020, 0.018]], { seg: 14, m });
  for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU, on = (q, h) => V(Math.cos(a) * q, h, Math.sin(a) * q); pipe(lot.brass, [on(0.200, 0.176), on(0.185, 0.225), on(0.135, 0.262), on(0.066, 0.278)], 0.0085, { seg: 7, m }); stud(lot.trim, on(0.209, 0.160).applyMatrix4(m), V(Math.cos(a), 0, Math.sin(a)).transformDirection(m), 0.7); }
  lathe(lot.brass, [[0.074, 0.252], [0.078, 0.266], [0.064, 0.276], [0.058, 0.290], [0.046, 0.298], [0, 0.300]], { seg: 24, m }); figurine(lot.brass, m.clone().multiply(place(-0.005, 0.296, 0, 0, 0.115)), 12);
  let h = y + 0.385 * k; const link = 0.066;
  for (let i = 0; i < 9; i++, h += link * 0.74) pipe(lot.trim, Array.from({ length: 10 }, (_, j) => { const a = (j / 10) * TAU, c = Math.cos(a) * 0.017, s = Math.sin(a) * link * 0.5; return V(x + (i % 2 ? c : 0), h + s, z + (i % 2 ? 0 : c)); }), 0.0046, { seg: 5, closed: true });
  pipe(lot.brass, [V(x, h - 0.02, z), V(x, from + 0.02, z)], 0.0075, { seg: 6 }); lathe(lot.brass, [[0.022, 0], [0.075, 0.03], [0.095, 0.055], [0.095, 0.075]], { seg: 20, m: place(x, from - 0.09, z) }); void up;
  lot.lamps.push([x, y + 0.2, z, 1.35]); lot.shades.push([x, y + 0.02, z, 0.20 * k]);
}

/** Raises the glasshouse into the lot. */
export function raiseConservatory(lot) {
  lot.shades = []; lot.hangs = [];
  const n = POSTS.length, bay = (i) => [POSTS[i], POSTS[(i + 1) % n]];
  for (let i = 0; i < n; i++) {
    const [a, b] = bay(i), z = POSTS[(i + n - 1) % n], t = V(b[0] - a[0], 0, b[1] - a[1]), wide = t.length(); t.normalize();
    const out = V(-t.z, 0, t.x), before = V(a[0] - z[0], 0, a[1] - z[1]).normalize(), face = V(-(t.z + before.z), 0, t.x + before.x).normalize(), mid = V((a[0] + b[0]) / 2, 0, (a[1] + b[1]) / 2), m = upright(mid.x, 0, mid.z, t, out), line = way([a, b]);
    column(lot, a[0], a[1], face);
    if (i === ENTRANCE) entrance(lot, m.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0, 0.10)), wide);
    else {
      brace(lot, m, wide);
      course(lot.iron, line, BEAM, { piece: 99, step: 9, from: 0.16, to: line.long - 0.16 }); course(lot.brass, line, BEAD(4.505, 0.11), { piece: 99, step: 9, from: 0.2, to: line.long - 0.2 }); course(lot.brass, line, BEAD(4.93, 0.19), { piece: 99, step: 9, from: 0.2, to: line.long - 0.2 });
      const k = Math.max(1, Math.round(wide / 1.3)); for (let j = 1; j <= k; j++) stud(lot.trim, V(a[0], 4.675, a[1]).addScaledVector(t, (wide * j) / (k + 1)).addScaledVector(out, 0.068), out, j * 2 === k + 1 ? 2.2 : 1.3);
      lot.hangs.push([mid.x, 4.17, mid.z, i]);
    }
    // bulbs on a slack wire under the eaves
    const N = 16, sag = (f) => V(a[0], 4.36 - 0.42 * (1 - (2 * f - 1) ** 2), a[1]).addScaledVector(t, wide * f).addScaledVector(out, -0.24), wire = Array.from({ length: N + 1 }, (_, j) => sag(j / N)); pipe(lot.bars, wire, 0.007, { seg: 5 });
    for (let j = 1, q = Math.round(wide / 0.55); j < q; j++) { const p = sag(j / q); lathe(lot.brass, [[0.014, -0.03], [0.017, -0.026], [0.017, 0.004], [0, 0.008]], { seg: 8, m: place(p.x, p.y, p.z) }); lathe(lot.glow, [[0, -0.105], [0.018, -0.098], [0.031, -0.075], [0.029, -0.052], [0.014, -0.03]], { seg: 10, m: place(p.x, p.y, p.z) }); }
    const middle = (i === ENTRANCE || (a[0] === ROWS[2] && b[0] === ROWS[1])), radial = !(a[1] === b[1]); // the middle bays end at the lantern; the end ones draw to a point
    glaze(lot, vault, a, b, { cols: middle ? 5 : 4, rows: middle ? 6 : 7, t1: middle ? 0.88 : 1, stop: radial ? 0.70 : 1, skip: inTube });
    rib(lot, vault, a);
  }
  // ridge, from each end to the lantern
  const y = EAVE + RISE;
  for (const [x0, x1] of [[ROWS[0], ROWS[1]], [ROWS[2], ROWS[3]]]) course(lot.brass, way([[x0, y, HOUSE.z], [x1, y, HOUSE.z]]), eased([[-0.13, -0.10], [0.13, -0.10], [0.13, 0.03], [0.08, 0.07], [-0.08, 0.07], [-0.13, 0.03]], 0.012, 1), { piece: 99, step: 9 });
  for (const x of [ROWS[0], ROWS[3]]) lathe(lot.brass, [[0.34, -0.05], [0.34, 0.05], [0.24, 0.10], [0.15, 0.13], [0.10, 0.20], [0.12, 0.24], [0.19, 0.31], [0.22, 0.40], [0.20, 0.50], [0.12, 0.58], [0.04, 0.62], [0, 0.66]], { seg: 26, m: place(x, y, HOUSE.z) });
  cupola(lot);
  for (const x of ROWS) for (const z of [HOUSE.z - 3.35, HOUSE.z + 3.35]) pendant(lot, x, 4.55 + own(nextId(), 2) * 0.12, z, roofOver(x, z) - 0.10);
}
