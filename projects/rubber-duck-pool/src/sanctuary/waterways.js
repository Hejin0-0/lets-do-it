// The water's way round: the copper slide down from the upper pool, the glass siphon that lifts the ducks out of the canal,
// and the tube that carries them back through the glasshouse roof. Drawn from their reference sheets.
import * as THREE from 'three/webgpu';
import { V, TAU, place, eased, rect, course, lathe, block, pipe, planeway, plate, upright, along } from './shapes.js';
import { SLIDE_CURVES, TUBE_CURVES, evalCubic } from './circulation.js';
import { finial, medal } from './grounds.js';
import { roofOver } from './conservatory.js';

const LOWER = -2.1; export const TOWER = { x: 7.75, z: 13.2 }; const RIM = -1.70, TUBE_R = 0.42;
export const LEVEL = 3.52; // how high the water stands in the lift
const stud = (h, at, out, k = 1) => lathe(h, [[0.040, 0], [0.038, 0.010], [0.026, 0.024], [0, 0.031]], { seg: 10, m: along(at, out, k) });
const turned = (at, dir) => along(at, dir);

/** Points along two cubic curves, about evenly spaced: { p, t } with unit tangents. */
function run(curves, step = 0.12) {
  const raw = curves.flatMap((c, i) => Array.from({ length: i ? 200 : 201 }, (_, k) => V(...evalCubic(...c, (k + (i ? 1 : 0)) / 200)))), out = [raw[0]];
  let left = step;
  for (let k = 1; k < raw.length; k++) { left -= raw[k].distanceTo(raw[k - 1]); if (left <= 0 || k === raw.length - 1) { out.push(raw[k]); left = step; } }
  return out.map((p, k) => ({ p, t: V().subVectors(out[Math.min(out.length - 1, k + 1)], out[Math.max(0, k - 1)]).normalize() }));
}

const bed = (d) => 0.55 * d * d + 1.3 * d ** 4 - 0.06;
function slide(lot) {
  const line = run(SLIDE_CURVES), side = (t) => V(-t.z, 0, t.x).normalize();
  for (const s of [-1, 1]) { // rolled rims
    pipe(lot.copper, line.map(({ p, t }) => p.clone().addScaledVector(side(t), s * 0.665).add(V(0, bed(0.645) + 0.015, 0))), 0.052, { seg: 12 });
    pipe(lot.brass, line.map(({ p, t }) => p.clone().addScaledVector(side(t), s * 0.735).add(V(0, bed(0.645) - 0.075, 0))), 0.017, { seg: 7 });
  }
  let far = 0, next = 0.7, i = 0;
  line.forEach(({ p, t }, k) => {
    if (k) far += p.distanceTo(line[k - 1].p);
    if (far < next || k > line.length - 4) return; next += 1.32; i++;
    // a clasp round the trough's outside and over both rims
    const n = side(t), u = V(t.x, 0, t.z).normalize(), pts = [], top = bed(0.645) + 0.075;
    const over = (s) => Array.from({ length: 9 }, (_, j) => { const a = (2.75 - (j / 8) * 3.3); return [s * (0.665 + Math.cos(a) * 0.066), bed(0.645) + 0.015 + Math.sin(a) * 0.066]; }); // round the rolled rim
    pts.push(...over(-1));
    for (let j = 0; j <= 14; j++) { const d = -0.61 + (1.22 * j) / 14; const b = 1.1 * d + 5.2 * d ** 3, l = Math.hypot(1, b), OFF = 0.092; pts.push([d + (OFF * b) / l, bed(d) - OFF / l]); }
    pts.push(...over(1).reverse());
    const w = planeway(pts.map(([d, y]) => p.clone().addScaledVector(n, d).add(V(0, y, 0))), u);
    course(lot.brass, w, eased(rect(-0.012, 0.024, -0.115, 0.115), 0.008, 2), { piece: 99, step: 0.08 });
    for (const s of [-1, 1]) for (const y of [top - 0.12, top - 0.24]) { const d = y > top - 0.2 ? 0.765 : 0.725; stud(lot.trim, p.clone().addScaledVector(n, s * d).add(V(0, y, 0)), n.clone().multiplyScalar(s), 0.95); }
    // where the ground drops away it stands on arched piers
    const under = p.y + bed(0) - 0.08; if (p.z < 8.0 || under - LOWER < 0.42) return;
    const h = under - LOWER, foot = place(p.x, LOWER, p.z, Math.atan2(u.x, u.z));
    block(lot.cut, [0.62, 0.12, 0.62], { m: foot.clone().multiply(place(0, 0.06, 0)), r: 0.02 }); block(lot.cut, [0.50, 0.08, 0.50], { m: foot.clone().multiply(place(0, 0.16, 0)), r: 0.02 });
    lathe(lot.brass, [[0.19, 0.20], [0.19, 0.26], [0.15, 0.30]], { seg: 24, m: foot }); lathe(lot.iron, [[0.145, 0.28], [0.14, 0.34], [0.128, h - 0.30], [0.128, h - 0.25]], { seg: 32, m: foot, flutes: [8, 0.014, 0.33, h - 0.29] });
    lathe(lot.brass, [[0.13, h - 0.29], [0.175, h - 0.27], [0.185, h - 0.22], [0.15, h - 0.18], [0.20, h - 0.10], [0.20, h - 0.02]], { seg: 24, m: foot });
    const arm = new THREE.Shape(); arm.moveTo(0.10, h - 0.34).quadraticCurveTo(0.40, h - 0.16, 0.66, h + 0.20).lineTo(0.72, h + 0.26).lineTo(0.72, h + 0.16).quadraticCurveTo(0.42, h - 0.44, 0.10, h - 0.62).closePath();
    if (h > 0.8) for (const s of [-1, 1]) plate(lot.iron, arm, 0.07, { bevel: 0.008, m: upright(p.x, LOWER, p.z, n.clone().multiplyScalar(s), u.clone().multiplyScalar(s)).multiply(place(0, 0, -0.035)) });
  });
  // posts either side of the mouth
  for (const x of [-0.90 - 0.86, -0.90 + 0.86]) {
    const m = place(x, 0, 4.06); block(lot.cut, [0.40, 0.14, 0.40], { m: m.clone().multiply(place(0, 0.07, 0)), r: 0.02 }); lathe(lot.brass, [[0.15, 0.14], [0.15, 0.20], [0.11, 0.24]], { seg: 22, m });
    lathe(lot.iron, [[0.105, 0.22], [0.10, 0.28], [0.095, 0.70], [0.095, 0.74]], { seg: 32, m, flutes: [8, 0.010, 0.26, 0.72] }); lathe(lot.brass, [[0.10, 0.72], [0.14, 0.74], [0.14, 0.80], [0.10, 0.83]], { seg: 22, m }); finial(lot.brass, x, 0.82, 4.06, 0.95);
  }
}

function siphon(lot) {
  const { x, z } = TOWER, m = place(x, 0, z), at = (dx, y, dz) => m.clone().multiply(new THREE.Matrix4().makeTranslation(dx, y, dz));
  const turn = (h, profile, seg = 48) => lathe(h, profile, { seg, m });
  // four legs, each a pierced plate that springs from the canal's rim to the belt
  for (let k = 0; k < 4; k++) {
    const a = TAU / 8 + (k * TAU) / 4, out = V(Math.cos(a), 0, Math.sin(a)), t = V(out.z, 0, -out.x), leg = new THREE.Shape(), R = 1.62;
    leg.moveTo(R - 0.15, RIM + 0.12).lineTo(R + 0.15, RIM + 0.12).lineTo(R + 0.13, -0.62).bezierCurveTo(R + 0.10, 0.10, R - 0.20, 0.42, 1.02, 0.62).lineTo(0.72, 0.66).lineTo(0.72, 0.12).bezierCurveTo(1.18, 0.02, R - 0.17, -0.30, R - 0.15, -0.95).closePath();
    for (const [q, y, r] of [[1.42, -0.18, 0.115], [1.17, 0.18, 0.13], [0.92, 0.38, 0.105]]) { const o = new THREE.Path(); o.absarc(q, y, r, 0, TAU, true); leg.holes.push(o); }
    const mm = upright(x, 0, z, out, t.clone().negate()); if (mm.determinant() < 0) mm.multiply(new THREE.Matrix4().makeScale(1, 1, -1));
    plate(lot.iron, leg, 0.17, { bevel: 0.014, m: mm.clone().multiply(place(0, 0, -0.085)), curve: 16 });
    for (const [y, s] of [[-0.62, 1.12], [RIM + 0.36, 1.2]]) block(lot.brass, [0.34 * s, 0.09, 0.22 * s], { m: mm.clone().multiply(place(R, y, 0)), r: 0.02 });
    const foot = V(x, 0, z).addScaledVector(out, R); block(lot.brass, [0.46, 0.10, 0.36], { m: mm.clone().multiply(place(R, RIM + 0.05, 0)), r: 0.02 }); block(lot.brass, [0.40, 0.14, 0.30], { m: mm.clone().multiply(place(R, RIM + 0.16, 0)), r: 0.03 });
    stud(lot.trim, V(foot.x, RIM + 0.16, foot.z).addScaledVector(out, 0.20), out, 1.7);
  }
  // the bell, its mouth over the water
  turn(lot.vessel, [[1.00, -1.62], [0.965, -1.52], [0.885, -1.30], [0.795, -1.00], [0.725, -0.66], [0.675, -0.30], [0.650, 0.10]], 64);
  turn(lot.brass, [[0.975, -1.60], [0.985, -1.655], [1.02, -1.675], [1.055, -1.655], [1.055, -1.605], [1.02, -1.585], [0.99, -1.585]], 64); turn(lot.brass, [[0.66, -0.12], [0.695, -0.11], [0.70, -0.07], [0.695, -0.03], [0.66, -0.02]]);
  // the belt
  turn(lot.brass, [[0.66, 0.04], [0.80, 0.05], [0.84, 0.08], [0.84, 0.15], [0.79, 0.18], [0.765, 0.20], [0.765, 0.72], [0.79, 0.74], [0.84, 0.77], [0.84, 0.86], [0.80, 0.90], [0.70, 0.92], [0.62, 0.92]], 64);
  for (let k = 0; k < 4; k++) { const a = (k * TAU) / 4, n = V(Math.cos(a), 0, Math.sin(a)); if (k !== 0) medal(lot, upright(x + n.x * 0.755, 0.46, z + n.z * 0.755, V(n.z, 0, -n.x), n), 0.215); }
  for (let k = 0; k < 16; k++) { const a = ((k + 0.5) / 16) * TAU, n = V(Math.cos(a), 0, Math.sin(a)); for (const y of [0.115, 0.815]) stud(lot.trim, V(x, y, z).addScaledVector(n, 0.838), n, 0.62); }
  // the glass column in its cage of slender brass columns and pointed arches
  turn(lot.vessel, [[0.56, 0.90], [0.56, 2.6], [0.56, 4.28]], 48);
  const C = 8, Q = 0.655, step = TAU / C, on = (a, y, q = Q) => V(x + Math.cos(a) * q, y, z + Math.sin(a) * q);
  for (let k = 0; k < C; k++) {
    const a = k * step + step / 2; lathe(lot.brass, [[0.060, 0.92], [0.060, 0.98], [0.038, 1.01], [0.030, 1.10], [0.028, 3.28], [0.044, 3.33], [0.052, 3.38], [0.030, 3.42], [0.028, 4.02]], { seg: 12, m: place(on(a, 0).x, 0, on(a, 0).z) });
    lathe(lot.brass, [[0.030, 2.10], [0.046, 2.12], [0.046, 2.16], [0.030, 2.18]], { seg: 12, m: place(on(a, 0).x, 0, on(a, 0).z) });
    for (const s of [-1, 1]) pipe(lot.brass, Array.from({ length: 9 }, (_, j) => { const f = j / 8; return on(a + (s * step / 2) * Math.sin((f * Math.PI) / 2) ** 1.0, 3.38 + 0.52 * (1 - Math.cos((f * Math.PI) / 2)) ** 0.62); }), 0.019, { seg: 7 });
    lathe(lot.brass, [[0.036, 0], [0.044, 0.010], [0.036, 0.022], [0, 0.026]], { seg: 14, m: along(on(a + step / 2, 3.955, Q - 0.01), V(Math.cos(a + step / 2), 0, Math.sin(a + step / 2))) });
  }
  turn(lot.brass, [[0.60, 2.09], [0.675, 2.10], [0.690, 2.14], [0.675, 2.18], [0.60, 2.19]]);
  turn(lot.brass, [[0.58, 4.00], [0.70, 4.01], [0.72, 4.05], [0.70, 4.09], [0.67, 4.12], [0.67, 4.30], [0.70, 4.33], [0.76, 4.36], [0.76, 4.45], [0.70, 4.48], [0.64, 4.50], [0.60, 4.60], [0.53, 4.68], [0.50, 4.72], [0.50, 4.82], [0.42, 4.82]], 64);
  turn(lot.iron, [[0.675, 4.13], [0.685, 4.13], [0.685, 4.29], [0.675, 4.29]]);
  for (let k = 0; k < 12; k++) { const a = (k / 12) * TAU, n = V(Math.cos(a), 0, Math.sin(a)); stud(lot.trim, V(x, 4.405, z).addScaledVector(n, 0.758), n, 0.8); stud(lot.trim, V(x, 4.21, z).addScaledVector(n, 0.684), n, 0.8); }
  // the handwheel that sets the draught
  const hub = V(x + 1.20, 0.46, z), X = V(1, 0, 0); pipe(lot.brass, [V(x + 0.74, 0.46, z), V(x + 1.24, 0.46, z)], 0.040, { seg: 14 });
  lathe(lot.brass, [[0.14, 0], [0.14, 0.05], [0.09, 0.08], [0.075, 0.20], [0.095, 0.22], [0.095, 0.27], [0.05, 0.29]], { seg: 24, m: along(V(x + 0.75, 0.46, z), X) }); lathe(lot.copper, [[0.055, -0.045], [0.07, -0.03], [0.07, 0.03], [0.055, 0.045], [0, 0.055]], { seg: 20, m: along(hub, X) });
  pipe(lot.copper, Array.from({ length: 40 }, (_, k) => V(hub.x, hub.y + Math.cos((k / 40) * TAU) * 0.30, hub.z + Math.sin((k / 40) * TAU) * 0.30)), 0.029, { seg: 10, closed: true });
  for (let k = 0; k < 6; k++) { const a = (k / 6) * TAU; pipe(lot.copper, [hub, V(hub.x, hub.y + Math.cos(a) * 0.29, hub.z + Math.sin(a) * 0.29)], (f) => 0.022 - 0.006 * f, { seg: 8 }); }
  // what fills it
  turn(lot.rising, [[0.97, -2.20], [0.955, -1.60], [0.875, -1.30], [0.785, -1.00], [0.715, -0.66], [0.665, -0.30], [0.545, 0.2], [0.545, LEVEL], [0.40, LEVEL + 0.012], [0, LEVEL + 0.02]], 56);
}

/** A bolted brass flange round the tube. */
function flange(lot, { p, t }, wide = 0.075) {
  const m = turned(p, t); lathe(lot.brass, [[TUBE_R + 0.004, -wide - 0.03], [TUBE_R + 0.035, -wide - 0.03], [TUBE_R + 0.035, -wide], [TUBE_R + 0.115, -wide], [TUBE_R + 0.120, -0.008], [TUBE_R + 0.100, 0], [TUBE_R + 0.120, 0.008], [TUBE_R + 0.115, wide], [TUBE_R + 0.035, wide], [TUBE_R + 0.035, wide + 0.03], [TUBE_R + 0.004, wide + 0.03]], { seg: 40, m });
  for (let k = 0; k < 10; k++) { const a = (k / 10) * TAU, q = TUBE_R + 0.078; for (const s of [-1, 1]) lathe(lot.trim, [[0.022, 0], [0.022, 0.014], [0.012, 0.022], [0, 0.022]], { seg: 6, m: m.clone().multiply(along(V(Math.cos(a) * q, s * wide, Math.sin(a) * q), V(0, s, 0))) }); }
}
function tube(lot) {
  const line = run(TUBE_CURVES, 0.10); pipe(lot.vessel, line.map((q) => q.p), TUBE_R, { seg: 32, open: true });
  pipe(lot.flow, line.map((q) => q.p), TUBE_R - 0.05, { seg: 28, open: true });
  let far = 0, next = 0.35; const last = line.at(-1);
  const roof = line.findIndex(({ p }) => { const y = roofOver(p.x, p.z); return y !== null && p.y < y; });
  line.forEach((q, k) => { if (k) far += q.p.distanceTo(line[k - 1].p); if (far >= next && k < line.length - 6 && Math.abs(k - roof) > 7) { flange(lot, q); next = far + 1.72; } });
  // where it comes in through the glass, a wide lead collar
  if (roof > 0) { const { p, t } = line[roof], m = turned(p, t); lathe(lot.brass, [[TUBE_R + 0.004, -0.34], [TUBE_R + 0.05, -0.33], [TUBE_R + 0.07, -0.20], [TUBE_R + 0.20, -0.05], [TUBE_R + 0.26, 0.0], [TUBE_R + 0.26, 0.05], [TUBE_R + 0.09, 0.09], [TUBE_R + 0.05, 0.30], [TUBE_R + 0.004, 0.31]], { seg: 44, m }); for (let j = 0; j < 14; j++) { const a = (j / 14) * TAU; stud(lot.trim, V(Math.cos(a) * (TUBE_R + 0.21), -0.045, Math.sin(a) * (TUBE_R + 0.21)).applyMatrix4(m), t.clone().negate(), 0.9); } }
  lathe(lot.brass, [[TUBE_R + 0.004, -0.12], [TUBE_R + 0.05, -0.11], [TUBE_R + 0.05, -0.02], [TUBE_R + 0.10, 0.03], [TUBE_R + 0.10, 0.07], [TUBE_R + 0.03, 0.08], [TUBE_R - 0.02, 0.06], [TUBE_R - 0.02, -0.10]], { seg: 40, m: turned(last.p, last.t) });
  // two stays hold its foot
  const a = line[line.length - 14]; for (const s of [-1, 1]) {
    const from = a.p.clone().add(V(s * 0.46, 0, 0)), to = V(a.p.x + s * 1.35, roofOver(a.p.x + s * 1.35, a.p.z - 1.0) - 0.1, a.p.z - 1.0), way = to.clone().sub(from).normalize();
    pipe(lot.brass, [from, to], 0.012, { seg: 10 });
    lathe(lot.trim, [[0.012, -0.11], [0.022, -0.10], [0.022, -0.075], [0.017, -0.07], [0.017, 0.07], [0.022, 0.075], [0.022, 0.10], [0.012, 0.11]], { seg: 6, m: along(from.clone().addScaledVector(way, 1.15), way) });
  }
}

/** Builds the water's circuit into the lot. */
export function raiseWaterways(lot) { slide(lot); siphon(lot); tube(lot); }
