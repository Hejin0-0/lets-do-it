// The bath house and the covered way to it: cedar posts in iron joints on stone feet, paper screens, a green glazed roof that
// sweeps up at its corners, brass on its ridge, a duck in its gable and a curtain in its door. Drawn from its reference sheet.
import * as THREE from 'three/webgpu';
import { V, TAU, own, nextId, place, eased, rect, way, course, lathe, block, stick, pipe, planeway, plate, duckBoss, sprays, upright, along } from './shapes.js';

/** The room between its walls, and how high its floor lies. */
export const ROOM = { x0: -17.3, x1: -11.35, z0: -9.05, z1: 2.7, floor: 0.44 };
const { x0: W, x1: E, z0: N, z1: S, floor: FLOOR } = ROOM, MID = (W + E) / 2, DECK = { x: -9.35, z: 3.60 };
/** The roof: its ridge's line, half its width, its ends, the height of its eaves and how far it climbs. */
export const ROOF = { x: MID, half: 5.1, z0: -9.95, z1: 3.55, eave: 3.18, high: 2.95 };
const DOOR = [-15.62, -13.03];
/** The covered way's roof, from the veranda to the glasshouse. */
export const AISLE = { z: -5.2375, half: 1.45, x0: -9.95, x1: -7.12, eave: 3.06, high: 0.72 };

const X = V(1, 0, 0), Y = V(0, 1, 0), Z = V(0, 0, 1), up = (h, y) => eased(h.map(([a, b]) => [a, b + y]), 0.010, 1);
const stud = (h, at, out, k = 1) => lathe(h, [[0.040, 0], [0.038, 0.010], [0.026, 0.024], [0, 0.031]], { seg: 10, m: along(at, out, k) });
const box = (h, x0, x1, y0, y1, z0, z1, r = 0.008) => block(h, [Math.abs(x1 - x0), y1 - y0, Math.abs(z1 - z0)], { m: place((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), r });

/** One slope of a tiled roof. `at(a, u)`: the place `a` metres along the ridge, `u` of the way from eaves to ridge. */
function slope(lot, at, long, run, { row = 0.42, course: deep = 0.46, rafters = 0.45, from = 0.012 } = {}) {
  const e = 1e-3, frame = (a, u) => { const A = at(a + e, u).sub(at(a - e, u)).normalize(), U = at(a, u + e).sub(at(a, u - e)).normalize(), O = V().crossVectors(A, U); if (O.y < 0) O.negate(); return { p: at(a, u), A, U, O }; };
  const n = Math.round(long / row), w = long / n, rows = Math.round(run / deep), R = w * 0.27, h = lot.roof;
  // across a row: a round cover tile, then the hollow one it laps
  const cover = [0, 1, 2, 3, 4].map((k) => { const t = (k / 4) * Math.PI; return [R - R * Math.cos(t), R * Math.sin(t) * 1.05, -Math.cos(t), Math.sin(t)]; }), pan = [[2 * R, 0, 0.42, 0.90], [(2 * R + w) / 2, -0.034, 0, 1], [w, 0, -0.42, 0.90]];
  for (let i = 0; i < n; i++) for (let j = 0; j < rows; j++) for (const line of [cover, pan]) {
    const id = nextId(), base = h.p.length / 3, m = line.length, lap = 0.036 + own(id, 1) * 0.008, askew = (own(id, 2) - 0.5) * 0.010;
    for (const [u, lift, kind] of [[j / rows, j ? 0.002 : -0.075, 0], [j / rows, lap, 0], [j / rows, lap, 1], [(j + 1) / rows, 0.002, 1]]) for (const [d, y, na, no] of line) {
      const { p, A, U, O } = frame(i * w + d, u); p.addScaledVector(O, y + lift + askew * (d / w - 0.25));
      const q = kind ? V().addScaledVector(A, na).addScaledVector(O, no).addScaledVector(U, -0.05).normalize() : U.negate();
      h.p.push(p.x, p.y, p.z); h.n.push(q.x, q.y, q.z); h.s.push(u * run, d, id, kind ? (line === pan ? -0.55 : 0.1) : 0.6);
    }
    const flip = V().crossVectors(frame(i * w, 0.5).A, frame(i * w, 0.5).U).y < 0;
    for (const r of [0, 2]) for (let k = 0; k < m - 1; k++) { const a = base + r * m + k, b = a + m, q = [a, a + 1, b + 1, a, b + 1, b]; h.i.push(...(flip ? [q[0], q[2], q[1], q[3], q[5], q[4]] : q)); }
  }
  for (let i = 0; i < n; i++) { const { p, U, O } = frame(i * w + R, 0); lathe(h, [[R * 1.12, -0.03], [R * 1.12, 0.010], [R * 0.92, 0.020], [R * 0.80, 0.008], [R * 0.40, 0.012], [0, 0.024]], { seg: 12, m: along(p.addScaledVector(O, 0.022), U.negate()) }); }
  // boards under the tiles, rafters under the boards
  const BOARD = 0.24, k = Math.round(long / BOARD), b = lot.wood, steps = 6;
  for (let i = 0; i < k; i++) { const id = nextId(), base = b.p.length / 3; for (let j = 0; j <= steps; j++) for (const s of [0, 1]) { const { p, O } = frame(((i + s) / k) * long, j / steps); p.addScaledVector(O, -0.085); b.p.push(p.x, p.y, p.z); b.n.push(-O.x, -O.y, -O.z); b.s.push((j / steps) * run, s * BOARD, id, s ? 0.2 : -0.3); }
    const { A, U } = frame(0.1, 0.5), flip = V().crossVectors(A, U).y > 0; for (let j = 0; j < steps; j++) { const q = base + j * 2, f = [q, q + 1, q + 3, q, q + 3, q + 2]; b.i.push(...(flip ? [f[0], f[2], f[1], f[3], f[5], f[4]] : f)); } }
  const m = Math.round((long - 0.3) / rafters), along_ = frame(0.1, 0.5).A;
  for (let i = 0; i <= m; i++) { const a = 0.15 + (i / m) * (long - 0.3); course(b, planeway(Array.from({ length: 9 }, (_, q) => { const { p, O } = frame(a, from + (q / 8) * (0.99 - from)); return p.addScaledVector(O, -0.140); }), along_), rect(-0.055, 0.055, -0.036, 0.036), { piece: 99, step: run / 7 }); }
  // the fascia that ties their feet
  course(b, planeway(Array.from({ length: 25 }, (_, q) => { const { p, O } = frame((q / 24) * long, 0.012); return p.addScaledVector(O, -0.105); }), V(0, 1, 0)), rect(-0.022, 0.022, -0.055, 0.055), { piece: 3, step: 0.5 });
  return frame;
}
/** Round tiles laid up the edge of a slope, each lapping the one below, a brass boss at their foot. */
function verge(lot, frame, a, run) {
  const n = Math.round(run / 0.36);
  for (let k = 0; k < n; k++) pipe(lot.roof, Array.from({ length: 5 }, (_, q) => { const { p, O } = frame(a, Math.max(0, (k - 0.12 + q * 0.28) / n)); return p.addScaledVector(O, 0.075); }), (f) => 0.139 - 0.020 * f, { seg: 16 });
  const { p, U, O } = frame(a, 0); p.addScaledVector(O, 0.075);
  lathe(lot.brass, [[0.125, -0.10], [0.150, -0.09], [0.168, -0.06], [0.172, 0.0], [0.160, 0.026], [0.128, 0.030], [0.118, 0.018], [0.085, 0.026], [0.050, 0.052], [0, 0.064]], { seg: 28, m: along(p, U.clone().negate(), 1.25) });
}
/** A ridge along `pts`: green tiles under a brass roll, with a brass mask at each open end. `side`: level, across the ridge. */
function ridge(lot, pts, side, { k = 1, ends = [1, 1] } = {}) {
  const w = planeway(pts, side), s = (P) => P.map(([a, b]) => [a * k, b * k]);
  course(lot.roof, w, eased(s([[-0.20, -0.19], [0.06, -0.19], [0.06, -0.165], [0.115, -0.165], [0.115, -0.135], [0.17, -0.135], [0.17, 0.135], [0.115, 0.135], [0.115, 0.165], [0.06, 0.165], [0.06, 0.19], [-0.20, 0.19]]), 0.008, 1), { piece: 0.62, step: 0.32, gap: 0.006 });
  course(lot.brass, w, eased(s([[0.15, -0.125], [0.18, -0.125], [0.255, -0.100], [0.305, -0.045], [0.305, 0.045], [0.255, 0.100], [0.18, 0.125], [0.15, 0.125]]), 0.012, 2), { piece: 1.4, step: 0.35 });
  for (let q = 0.5; q < w.long; q += 1.4) course(lot.brass, w, eased(s([[0.14, -0.145], [0.19, -0.145], [0.27, -0.115], [0.33, -0.05], [0.33, 0.05], [0.27, 0.115], [0.19, 0.145], [0.14, 0.145]]), 0.008, 1), { from: q, to: q + 0.09, piece: 9, step: 9 });
  const mask = new THREE.Shape(); mask.moveTo(-0.36, -0.27); mask.absarc(-0.245, -0.075, 0.205, Math.PI * 1.25, Math.PI * 0.42, true); mask.absarc(0, 0.165, 0.235, Math.PI * 0.93, Math.PI * 0.07, true); mask.absarc(0.245, -0.075, 0.205, Math.PI * 0.58, -Math.PI * 0.25, true); mask.lineTo(0.16, -0.20).lineTo(-0.16, -0.20).closePath();
  [0, w.long].forEach((at, i) => {
    if (!ends[i]) return; const q = w.at(at), out = V(q.tx, 0, q.tz).normalize().multiplyScalar(i ? 1 : -1), t = V(out.z, 0, -out.x), m = upright(q.x, q.y + 0.10 * k, q.z, t, out).scale(V(k, k, k));
    plate(lot.brass, mask, 0.15, { bevel: 0.018, m: m.clone().multiply(place(0, 0, -0.07)), curve: 14 });
    lathe(lot.brass, [[0.165, 0.07], [0.170, 0.10], [0.150, 0.118], [0.128, 0.100], [0.105, 0.108], [0.070, 0.140], [0, 0.155]], { seg: 28, m: m.clone().multiply(place(0, 0.02, 0)).multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2)) });
    for (const e of [-1, 1]) lathe(lot.brass, [[0.080, 0.07], [0.082, 0.092], [0.055, 0.110], [0, 0.120]], { seg: 18, m: m.clone().multiply(place(e * 0.255, -0.085, 0)).multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2)) });
  });
}

const mainRoof = (side) => (a, u) => { const z = ROOF.z0 + a, v = Math.abs((2 * a) / (ROOF.z1 - ROOF.z0) - 1); return V(ROOF.x + side * ROOF.half * (1 - u), ROOF.eave + ROOF.high * (0.52 * u + 0.48 * u * u) + 0.42 * v ** 3.2 * (1 - 0.62 * u), z); };
/** How high the bath house's roof is over a place across it (`x`), at the middle of its length. */
const under = (x) => { const u = 1 - Math.abs(x - ROOF.x) / ROOF.half; return ROOF.eave + ROOF.high * (0.52 * u + 0.48 * u * u); };

/** A sliding screen: cedar frame, thin bars, paper. (x, y): its lower left corner on the wall `m`; `z`: which groove it runs in. */
function screen(lot, m, x, y, w, h, z, { skirt = 0.42, cols = 4, rows = 6 } = {}) {
  const at = (dx, dy, dz = 0) => m.clone().multiply(new THREE.Matrix4().makeTranslation(x + dx, y + dy, z + dz)), F = 0.042, D = 0.032;
  for (const dx of [F / 2, w - F / 2]) block(lot.wood, [F, h, D], { m: at(dx, h / 2), r: 0.004 });
  for (const dy of [0.03, h - 0.025, ...(skirt ? [skirt] : [])]) block(lot.wood, [w - 2 * F, 0.05, D * 0.9], { m: at(w / 2, dy), r: 0.004 });
  if (skirt) stick(lot.wood, [w - 2 * F, skirt - 0.05, 0.012], at(w / 2, skirt / 2 + 0.01));
  const y0 = skirt ? skirt + 0.025 : 0.055, y1 = h - 0.05, tall = y1 - y0, wide = w - 2 * F;
  for (let c = 1; c < cols; c++) stick(lot.wood, [0.011, tall, 0.022], at(F + (wide * c) / cols, y0 + tall / 2));
  for (let r = 1; r < rows; r++) stick(lot.wood, [wide, 0.011, 0.018], at(w / 2, y0 + (tall * r) / rows));
  const p = lot.paper, base = p.p.length / 3, id = nextId(), v = V(), n = V(0, 0, 1).transformDirection(m);
  for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { v.set(F + a * wide, y0 + b * tall, 0.001).applyMatrix4(at(0, 0)); p.p.push(v.x, v.y, v.z); p.n.push(n.x, n.y, n.z); p.s.push(a * wide, b * tall, id, 0); }
  p.i.push(base, base + 1, base + 2, base, base + 2, base + 3);
}
const LINTEL = 2.32, BEAM = 3.06, POST = 0.22;
/** What stands between two posts. */
function bay(lot, a, b, kind) {
  const t = V(b[0] - a[0], 0, b[1] - a[1]), wide = t.length() - POST; t.normalize(); const n = V(-t.z, 0, t.x), m = upright((a[0] + b[0]) / 2, FLOOR, (a[1] + b[1]) / 2, t, n), at = (x, y, z = 0) => m.clone().multiply(new THREE.Matrix4().makeTranslation(x, y, z)), half = wide / 2;
  block(lot.wood, [wide, 0.07, 0.15], { m: at(0, 0.035), r: 0.008 }); block(lot.wood, [wide + 0.02, 0.13, 0.15], { m: at(0, LINTEL + 0.065), r: 0.010 });
  // over the lintel: plaster, two short struts
  stick(lot.plaster, [wide, BEAM - LINTEL - 0.13, 0.05], at(0, (BEAM + LINTEL + 0.13) / 2)); for (const x of wide > 2 ? [-wide / 6, wide / 6] : [0]) block(lot.wood, [0.09, BEAM - LINTEL - 0.12, 0.09], { m: at(x, (BEAM + LINTEL + 0.13) / 2), r: 0.006 });
  const y = 0.07, h = LINTEL - y, wainscot = (top) => { for (let k = 0, c = Math.round(wide / 0.17); k < c; k++) block(lot.wood, [wide / c - 0.004, top - 0.02, 0.03], { m: at(-half + ((k + 0.5) * wide) / c, y + top / 2), r: 0.005 }); block(lot.wood, [wide, 0.06, 0.13], { m: at(0, y + top + 0.02), r: 0.008 }); };
  if (kind === 'screens') { screen(lot, m, -half, y, half + 0.02, h, 0.022, { cols: 5 }); screen(lot, m, -0.02, y, half + 0.02, h, -0.022, { cols: 5 }); }
  else if (kind === 'screen') screen(lot, m, -half, y, wide, h, 0.0, { cols: 5 });
  else if (kind === 'open') { screen(lot, m, -half, y, half + 0.02, h, 0.022, { cols: 5 }); screen(lot, m, -half + 0.10, y, half + 0.02, h, -0.022, { cols: 5 }); }
  else if (kind === 'door') for (const s of [0, 1]) screen(lot, m, s ? half - 0.62 : -half, y, 0.62, h, s ? 0.022 : -0.022, { cols: 3 });
  else if (kind === 'window') { wainscot(0.70); screen(lot, m, -half, y + 0.75, half + 0.02, h - 0.75, 0.022, { skirt: 0, cols: 5, rows: 5 }); screen(lot, m, -0.02, y + 0.75, half + 0.02, h - 0.75, -0.022, { skirt: 0, cols: 5, rows: 5 }); }
  else { wainscot(0.70); stick(lot.plaster, [wide, h - 0.75, 0.06], at(0, y + 0.75 + (h - 0.75) / 2)); block(lot.wood, [0.09, h - 0.75, 0.09], { m: at(0, y + 0.75 + (h - 0.75) / 2), r: 0.006 }); }
}
/** A cedar post on its stone, shod in iron and jointed with it under the beam. `out`: ways its studs look. */
function post(lot, x, z, top, outs, { size = POST, foot = 0 } = {}) {
  block(lot.cut, [size + 0.24, 0.25 + foot, size + 0.24], { m: place(x, (0.25 + foot) / 2, z), r: 0.03 });
  block(lot.wood, [size, top - 0.2, size], { m: place(x, (top + 0.2) / 2, z), r: 0.012 });
  for (const [y, h, g] of [[FLOOR + 0.11, 0.22, 0.05], [top - 0.38, 0.26, 0.07]]) for (const o of outs) { block(lot.dark, [o.x ? 0.034 : size + g, h, o.x ? size + g : 0.034], { m: place(x + o.x * (size + g - 0.034) / 2, y, z + o.z * (size + g - 0.034) / 2), r: 0.010 }); stud(lot.trim, V(x, y, z).addScaledVector(o, (size + g) / 2), o, 0.95); }
}
/** A long beam capped in iron at both ends. */
function beam(lot, a, b, y, [w, h], out = 0.34) {
  const A = V(a[0], y, a[1]), B = V(b[0], y, b[1]), d = B.clone().sub(A).normalize(), mid = A.clone().add(B).multiplyScalar(0.5), m = new THREE.Matrix4().makeBasis(d, Y, V().crossVectors(d, Y)).setPosition(mid.x, mid.y, mid.z), long = A.distanceTo(B) + 2 * out;
  block(lot.wood, [long, h, w], { m, r: 0.012 });
  for (const s of out ? [-1, 1] : []) { block(lot.dark, [0.13, h + 0.03, w + 0.03], { m: m.clone().multiply(place(s * (long / 2 - 0.05), 0, 0)), r: 0.012 }); stud(lot.trim, mid.clone().addScaledVector(d, s * (long / 2 + 0.014)), d.clone().multiplyScalar(s), 0.9); }
}

/** A drum lantern of paper in brass hoops, hung by a ring at (x, y, z). */
export function hangingLantern(lot, x, y, z, { k = 1, power = 0.8 } = {}) {
  const m = place(x, y, z, 0, k);
  lathe(lot.dark, [[0.02, -0.10], [0.095, -0.115], [0.135, -0.145], [0.140, -0.165], [0.118, -0.170]], { seg: 24, m }); lathe(lot.brass, [[0.112, -0.166], [0.126, -0.170], [0.126, -0.192], [0.112, -0.196]], { seg: 24, m });
  lathe(lot.glow, [[0.112, -0.52], [0.122, -0.46], [0.124, -0.355], [0.122, -0.25], [0.112, -0.19]], { seg: 24, m }); lathe(lot.brass, [[0.112, -0.510], [0.126, -0.514], [0.128, -0.540], [0.105, -0.556], [0.060, -0.565], [0.022, -0.590], [0.018, -0.620], [0, -0.632]], { seg: 24, m });
  for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; pipe(lot.brass, [-0.18, -0.25, -0.355, -0.46, -0.525].map((h, j) => { const r = [0.117, 0.127, 0.129, 0.127, 0.117][j]; return V(Math.cos(a) * r, h, Math.sin(a) * r); }), 0.0045, { seg: 5, m }); }
  lathe(lot.brass, [[0, -0.045], [0.018, -0.050], [0.022, -0.075], [0.014, -0.10]], { seg: 12, m }); pipe(lot.brass, Array.from({ length: 12 }, (_, i) => V(Math.cos((i / 12) * TAU) * 0.028, -0.022 + Math.sin((i / 12) * TAU) * 0.028, 0)), 0.006, { seg: 6, closed: true, m });
  lot.lamps.push([x, y - 0.35 * k, z, power]);
}

/** Railings along the deck from a to b. */
function rail(lot, a, b, ends = [1, 1]) {
  const w = way([a, b]), n = Math.max(1, Math.round(w.long / 1.45));
  for (let k = 0; k <= n; k++) { if ((!k && !ends[0]) || (k === n && !ends[1])) continue; const q = w.at((k / n) * w.long); block(lot.wood, [0.115, 0.80, 0.115], { m: place(q.x, FLOOR + 0.40, q.z), r: 0.010 }); block(lot.brass, [0.135, 0.05, 0.135], { m: place(q.x, FLOOR + 0.81, q.z), r: 0.014 }); lathe(lot.brass, [[0.030, 0.83], [0.044, 0.855], [0.040, 0.885], [0.020, 0.905], [0, 0.91]].map(([r, y]) => [r, y + FLOOR]), { seg: 14, m: place(q.x, 0, q.z) }); }
  course(lot.wood, w, up(rect(-0.055, 0.055, -0.03, 0.03), FLOOR + 0.70), { piece: 99, step: 9 }); course(lot.wood, w, up(rect(-0.032, 0.032, -0.026, 0.026), FLOOR + 0.46), { piece: 99, step: 9 }); course(lot.wood, w, up(rect(-0.032, 0.032, -0.026, 0.026), FLOOR + 0.22), { piece: 99, step: 9 });
}
/** Boards laid side by side over a rectangle, along x or z. */
function planks(lot, x0, x1, z0, z1, alongX, y = FLOOR, wide = 0.145) {
  const long = alongX ? x1 - x0 : z1 - z0, across = alongX ? z1 - z0 : x1 - x0, n = Math.round(across / wide), w = across / n, c = Math.max(1, Math.round(long / 3));
  for (let i = 0; i < n; i++) { let from = 0; for (let k = 0; k < c; k++) { const to = k === c - 1 ? long : ((k + 1 + (own(i * 5 + k, 1) - 0.5) * 0.7) * long) / c, l = to - from - 0.003, s = (from + to) / 2, d = (i + 0.5) * w; block(lot.wood, alongX ? [l, 0.036, w - 0.005] : [w - 0.005, 0.036, l], { m: place(alongX ? x0 + s : x0 + d, y - 0.018 + (own(i * 3 + k, 2) - 0.5) * 0.003, alongX ? z0 + d : z0 + s), r: 0.004 }); from = to; } }
}

function deck(lot) {
  const L = W - 0.42, R = DECK.x, back = N - 0.45, y = FLOOR;
  planks(lot, L, E, S + 0.11, DECK.z, true); planks(lot, E + 0.11, R, back, S + 0.11, false); planks(lot, E, R, S + 0.11, DECK.z, true); box(lot.wood, W, E, y - 0.05, y + 0.028, N, S, 0.004);
  // its edge beams, and the stones they sit on
  for (const [a, b] of [[[L, DECK.z - 0.07], [R, DECK.z - 0.07]], [[R - 0.07, DECK.z], [R - 0.07, back]], [[L + 0.07, back], [L + 0.07, DECK.z]], [[L, back + 0.07], [R, back + 0.07]]]) beam(lot, a, b, y - 0.135, [0.14, 0.19], 0);
  for (const [x, z] of [[L + 0.1, DECK.z - 0.1], [R - 0.1, DECK.z - 0.1], [R - 0.1, back + 0.1], [L + 0.1, back + 0.1]]) { block(lot.brass, [0.24, 0.215, 0.24], { m: place(x, y - 0.135, z), r: 0.014 }); }
  const stone = (x, z) => { block(lot.cut, [0.46, 0.21, 0.46], { m: place(x, 0.105, z, (own(nextId(), 1) - 0.5) * 0.1), r: 0.035 }); };
  for (let x = L + 0.35; x < R; x += 1.62) { stone(x, DECK.z - 0.16); stone(x, back + 0.16); } for (let z = back + 1.6; z < DECK.z - 0.9; z += 1.62) { stone(R - 0.16, z); stone(L + 0.16, z); }
  // steps up to the door, and up from the covered way
  const flight = (m, wide) => { for (let k = 0; k < 3; k++) { const h = 0.335 - k * 0.112, z = 0.17 + k * 0.30; block(lot.wood, [wide, 0.05, 0.33], { m: m.clone().multiply(place(0, h - 0.025, z)), r: 0.008 }); stick(lot.wood, [wide - 0.04, 0.09, 0.02], m.clone().multiply(place(0, h - 0.09, z + 0.12))); }
    for (const s of [-1, 1]) { const side = new THREE.Shape(); side.moveTo(0, 0).lineTo(1.10, 0).lineTo(1.10, 0.16).lineTo(0.12, 0.52).lineTo(0, 0.52).closePath(); plate(lot.wood, side, 0.13, { bevel: 0.01, m: m.clone().multiply(place(s * (wide / 2 + 0.075) + 0.065, 0, 0)).multiply(new THREE.Matrix4().makeRotationY(-Math.PI / 2)) }); block(lot.brass, [0.155, 0.19, 0.12], { m: m.clone().multiply(place(s * (wide / 2 + 0.075), 0.095, 1.07)), r: 0.014 }); } };
  flight(place((DOOR[0] + DOOR[1]) / 2, 0, DECK.z), DOOR[1] - DOOR[0] - 0.5); flight(place(R, 0, AISLE.z, Math.PI / 2), 1.7);
  // railings: along the front either side of the steps, down the side as far as the covered way
  const z = DECK.z - 0.10, x = R - 0.10, g = 0.10;
  rail(lot, [L + 0.10, z], [DOOR[0] + g, z]); rail(lot, [DOOR[1] - g, z], [x, z]); rail(lot, [x, z], [x, AISLE.z + 1.05], [0, 1]); rail(lot, [x, AISLE.z - 1.05], [x, back + 0.10]);
}

function gable(lot, z, out) {
  const at = (x, y, dz = 0) => upright(MID, 0, z, V(out.z, 0, 0), out).multiply(new THREE.Matrix4().makeTranslation(x, y, dz)), half = (E - W) / 2, wall = new THREE.Shape(), low = FLOOR + BEAM - 0.05, top = (x) => mainRoof(1)(z - ROOF.z0, 1 - Math.abs(x) / ROOF.half).y - 0.09;
  wall.moveTo(-half, low).lineTo(half, low); for (let k = 0; k <= 20; k++) { const x = half - (k / 20) * 2 * half; wall.lineTo(x, top(x)); } wall.closePath();
  plate(lot.plaster, wall, 0.05, { bevel: 0, m: at(0, 0, -0.025) }); plate(lot.plaster, wall, 0.02, { bevel: 0, m: at(0, 0, -0.07) });
  // inside, a tie beam covers where the wall meets the gable; outside, a bowed beam, a king post, and struts
  block(lot.wood, [2 * half - 0.1, 0.20, 0.11], { m: at(0, low + 0.06, -0.125), r: 0.010 });
  const bow = Array.from({ length: 17 }, (_, k) => { const x = -half - 0.42 + (k / 16) * (2 * half + 0.84); return V(MID + x, FLOOR + BEAM + 0.17 + 0.09 * (1 - (x / (half + 0.42)) ** 2), z + out.z * 0.10); });
  course(lot.wood, planeway(bow, Z), eased(rect(-0.17, 0.17, -0.13, 0.13), 0.016, 2), { piece: 99, step: 0.4 });
  for (const s of [-1, 1]) { const q = s < 0 ? bow[0] : bow[16]; block(lot.dark, [0.17, 0.38, 0.30], { m: place(q.x + s * 0.02, q.y + 0.01, q.z), r: 0.014 }); stud(lot.trim, V(q.x + s * 0.02, q.y + 0.01, q.z + out.z * 0.15), out, 1.1); stud(lot.trim, V(q.x + s * 0.107, q.y + 0.01, q.z), V(s, 0, 0), 1.1); }
  const c = 4.78, r = 0.47, base = FLOOR + BEAM + 0.42; block(lot.wood, [0.20, under(MID) - 0.2 - (c + r), 0.13], { m: at(0, (under(MID) - 0.2 + c + r) / 2, 0.05), r: 0.01 });
  for (const s of [-1, 1]) { const x = s * 1.72; block(lot.wood, [0.13, under(MID + x) - 0.18 - base + 0.1, 0.11], { m: at(x, (under(MID + x) - 0.18 + base - 0.1) / 2, 0.04), r: 0.008 }); }
  const face = new THREE.Matrix4().makeRotationX(Math.PI / 2);
  lathe(lot.wood, [[r - 0.02, 0.02], [r - 0.02, 0.055], [0, 0.055]], { seg: 40, m: at(0, c, 0).multiply(face) }); lathe(lot.brass, [[r + 0.050, 0], [r + 0.050, 0.045], [r + 0.036, 0.078], [r + 0.008, 0.094], [r - 0.020, 0.088], [r - 0.038, 0.068], [r - 0.044, 0.050]], { seg: 64, m: at(0, c, 0).multiply(face) });
  duckBoss(lot.brass, at(0, c - 0.005, 0.054).scale(V(0.68, 0.68, 0.52)), 18); sprays(lot.brass, at(0, c - 0.17, 0.026), 0.42);
  // barge boards under the tiles' edge, plated with brass at foot and peak
  const edge = z > -3 ? ROOF.z1 - 0.07 : ROOF.z0 + 0.07;
  for (const side of [-1, 1]) {
    const at2 = mainRoof(side), a = edge - ROOF.z0, P = Array.from({ length: 21 }, (_, k) => { const u = 0.004 + (k / 20) * 0.992, p = at2(a, u), q = at2(a, u + 0.002).sub(at2(a, u - 0.002)).normalize(); return p.add(V(q.y * Math.sign(q.x), -Math.abs(q.x), 0).multiplyScalar(0.235)); });
    course(lot.wood, planeway(P, Z), eased(rect(-0.155, 0.155, -0.038, 0.038), 0.012, 2), { piece: 99, step: 0.32 });
    const foot = P[0], dir = P[1].clone().sub(P[0]).normalize(), ang = Math.atan2(dir.y, dir.x); block(lot.brass, [0.30, 0.335, 0.10], { m: new THREE.Matrix4().makeRotationZ(ang).setPosition(foot.x + dir.x * 0.12, foot.y + dir.y * 0.12, foot.z), r: 0.012 }); stud(lot.trim, foot.clone().addScaledVector(dir, 0.12).addScaledVector(out, 0.05), out, 1.2);
  }
  const peak = under(MID) - 0.26; const drop = new THREE.Shape(); drop.moveTo(-0.30, 0.10).lineTo(0.30, 0.10).quadraticCurveTo(0.34, -0.16, 0.15, -0.20).quadraticCurveTo(0.10, -0.40, 0, -0.44).quadraticCurveTo(-0.10, -0.40, -0.15, -0.20).quadraticCurveTo(-0.34, -0.16, -0.30, 0.10);
  plate(lot.brass, drop, 0.07, { bevel: 0.012, m: upright(MID, peak + 0.26, edge + out.z * 0.035, V(out.z, 0, 0), out), curve: 10 }); stud(lot.trim, V(MID, peak + 0.20, edge + out.z * 0.10), out, 2.4);
}

function curtainAt(lot, x0, x1, y, z) {
  pipe(lot.brass, [V(x0 - 0.10, y, z), V((x0 + x1) / 2, y - 0.006, z), V(x1 + 0.10, y, z)], 0.019, { seg: 12 }); for (const x of [x0 - 0.10, x1 + 0.10]) lathe(lot.brass, [[0.019, 0], [0.034, 0.012], [0.036, 0.036], [0.020, 0.054], [0, 0.060]], { seg: 14, m: along(V(x, y, z), x < x1 ? V(-1, 0, 0) : X) });
  const n = 3, w = (x1 - x0) / n, H = 1.02, COLS = 48, ROWS = 26;
  for (let i = 0; i < n; i++) {
    const h = lot.noren, base = h.p.length / 3, at = (u, v) => { const fold = Math.sin(u * 15 + i * 2.1) * 0.6 + Math.sin(u * 7.3 + i * 4.7) * 0.4; // it hangs from four loops: it sags between them, and folds run down from each and die into the broad ones
      const k = ((u - 0.11) / 0.2593) * Math.PI, top = Math.exp(-v * 5), crease = Math.exp(-(((v - 0.5) / 0.012) ** 2)) * 0.004 + Math.exp(-(((u - 0.5) / 0.010) ** 2)) * 0.003;
      return V(x0 + (i + 0.012 + u * 0.976) * w + (0.5 - u) * v * 0.022, y - 0.026 - v * H + 0.006 * Math.sin(u * 9 + i) - 0.016 * Math.sin(k) ** 2 * top, z + fold * (0.007 + 0.034 * v) + Math.cos(k * 2) * 0.010 * Math.exp(-v * 2.2) + crease + v * v * (0.02 + 0.015 * Math.sin(i * 3.3))); }, e = 1e-3;
    for (let r = 0; r <= ROWS; r++) for (let c = 0; c <= COLS; c++) { const u = c / COLS, v = r / ROWS, p = at(u, v), q = at(u + e, v).sub(at(u - e, v)).cross(at(u, v - e).sub(at(u, v + e))).normalize(); h.p.push(p.x, p.y, p.z); h.n.push(q.x, q.y, q.z); h.s.push((u - 0.5) * w, (0.5 - v) * H, i, 0); }
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) { const a = base + r * (COLS + 1) + c, b = a + COLS + 1; h.i.push(a, b, a + 1, a + 1, b, b + 1); }
    for (let k = 0; k < 4; k++) { const x = x0 + (i + 0.12 + k * 0.253) * w; block(lot.noren, [0.050, 0.085, 0.052], { m: place(x, y - 0.012, z), r: 0.012, id: 9 }); }
  }
}

/** The covered way between the bath house and the glasshouse. */
function aisle(lot) {
  const { z, half, x0, x1, eave, high } = AISLE, long = x1 - x0;
  for (const side of [-1, 1]) {
    const at = (a, u) => V(x0 + a, eave + high * (0.72 * u + 0.28 * u * u), z + side * half * (1 - u)); slope(lot, at, long, Math.hypot(half, high), { course: 0.32, rafters: 0.42 });
    beam(lot, [DECK.x - 0.3, z + side * 1.02], [x1 - 0.12, z + side * 1.02], eave + 0.02, [0.13, 0.17], 0);
    const px = -8.32, m = place(px, 0, z + side * 1.02); block(lot.cut, [0.46, 0.13, 0.46], { m: m.clone().multiply(place(0, 0.065, 0)), r: 0.018 }); block(lot.cut, [0.36, 0.13, 0.36], { m: m.clone().multiply(place(0, 0.19, 0)), r: 0.018 });
    lathe(lot.brass, [[0.140, 0.25], [0.142, 0.31], [0.112, 0.35]], { seg: 24, m }); lathe(lot.iron, [[0.108, 0.33], [0.104, 0.42], [0.096, 2.50], [0.096, 2.56]], { seg: 32, m, flutes: [8, 0.012, 0.40, 2.54] }); lathe(lot.brass, [[0.100, 2.55], [0.128, 2.57], [0.128, 2.62], [0.104, 2.66], [0.150, 2.74], [0.150, 2.80]], { seg: 24, m });
    block(lot.iron, [0.24, 0.17, 0.20], { m: m.clone().multiply(place(0, 2.88, 0)), r: 0.012 });
    for (const s of [-1, 1]) { const arm = new THREE.Shape(); arm.moveTo(0.09, 2.62).quadraticCurveTo(0.16, 2.88, 0.62, 2.97).lineTo(0.62, 2.91).quadraticCurveTo(0.26, 2.80, 0.17, 2.52).lineTo(0.09, 2.44).closePath(); plate(lot.iron, arm, 0.05, { bevel: 0.006, m: upright(px, 0, z + side * 1.02, V(s, 0, 0), V(0, 0, s)).multiply(place(0, 0, -0.025)) }); }
    hangingLantern(lot, -8.92, eave - 0.10, z + side * 1.02, { k: 0.9, power: 0.7 });
  }
  ridge(lot, Array.from({ length: 5 }, (_, k) => V(x0 + (k / 4) * long, eave + high + 0.02, z)), V(0, 0, -1), { k: 0.62, ends: [0, 1] });
}

/** Raises the bath house into the lot. */
export function raiseBathhouse(lot) {
  const top = FLOOR + BEAM, side = [S, -0.2375, -3.175, -6.1125, N], front = [W, DOOR[0], DOOR[1], E], w = V(-1, 0, 0);
  deck(lot);
  for (const z of side) { post(lot, W, z, top, [w, ...(z === S ? [Z] : [])]); post(lot, E, z, top, [X, ...(z === S ? [Z] : [])]); }
  for (const x of [DOOR[0], DOOR[1]]) post(lot, x, S, top, [Z]); post(lot, MID, N, top, [V(0, 0, -1)]);
  // (each bay walks with its outside on the right)
  ['screen', 'door', 'screen'].forEach((kind, k) => bay(lot, [front[k], S], [front[k + 1], S], kind));
  ['screens', 'open', 'screens', 'window'].forEach((kind, k) => bay(lot, [E, side[k]], [E, side[k + 1]], kind));
  ['window', 'window', 'wall', 'wall'].forEach((kind, k) => bay(lot, [W, side[k + 1]], [W, side[k]], kind));
  bay(lot, [E, N], [MID, N], 'window'); bay(lot, [MID, N], [W, N], 'wall');
  beam(lot, [W, S], [W, N], top + 0.12, [0.20, 0.24]); beam(lot, [E, S], [E, N], top + 0.12, [0.20, 0.24]);
  for (const z of side.slice(1, 4)) { beam(lot, [W, z], [E, z], top + 0.16, [0.18, 0.24], 0); block(lot.wood, [0.16, under(MID) - 0.3 - top - 0.28, 0.16], { m: place(MID, (under(MID) - 0.3 + top + 0.28) / 2, z), r: 0.01 }); }
  box(lot.wood, MID - 0.10, MID + 0.10, under(MID) - 0.44, under(MID) - 0.24, N, S);
  // the veranda's own posts and the beam that carries the eaves
  const ex = DECK.x - 0.26; for (const z of [DECK.z - 0.35, ...side.slice(1, 4), N]) if (Math.abs(z - AISLE.z) > 0.5) { block(lot.wood, [0.15, 2.42, 0.15], { m: place(ex, FLOOR + 1.21, z), r: 0.010 }); block(lot.dark, [0.19, 0.16, 0.19], { m: place(ex, FLOOR + 0.08, z), r: 0.010 }); block(lot.dark, [0.19, 0.18, 0.19], { m: place(ex, FLOOR + 2.30, z), r: 0.010 }); stud(lot.trim, V(ex + 0.095, FLOOR + 2.30, z), X, 0.8); }
  beam(lot, [ex, DECK.z - 0.35], [ex, N], FLOOR + 2.50, [0.15, 0.19], 0.3);
  gable(lot, S + 0.02, Z); gable(lot, N - 0.02, V(0, 0, -1));
  const long = ROOF.z1 - ROOF.z0, run = 5.96;
  for (const s of [-1, 1]) { const frame = slope(lot, mainRoof(s), long, run); verge(lot, frame, 0.10, run); verge(lot, frame, long - 0.10, run); }
  ridge(lot, Array.from({ length: 25 }, (_, k) => mainRoof(1)((k / 24) * long, 1).add(V(0, 0.03, 0))), X);
  // the door's curtain between two lanterns, more along the veranda
  curtainAt(lot, DOOR[0] + 0.22, DOOR[1] - 0.22, FLOOR + LINTEL - 0.02, S + 0.19);
  for (const x of DOOR) { pipe(lot.dark, [V(x, FLOOR + 2.36, S + 0.12), V(x, FLOOR + 2.40, S + 0.30), V(x, FLOOR + 2.37, S + 0.40)], 0.012, { seg: 8 }); hangingLantern(lot, x, FLOOR + 2.36, S + 0.38, { power: 1.1 }); }
  for (const z of [1.2, -1.7, -7.6]) hangingLantern(lot, ex - 0.02, FLOOR + 2.40, z, { k: 0.9, power: 0.7 });
  aisle(lot);
}
