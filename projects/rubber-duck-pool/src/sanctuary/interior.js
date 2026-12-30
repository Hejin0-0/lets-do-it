// What stands in the bath house and round it, each piece drawn from its own reference sheet: straw mats, the tea table and
// its chairs, the wall consoles, the radio, the pine, the show shelf, the painter's easel, the garden benches, and the yuzu tub under
// its spout.
import * as THREE from 'three/webgpu';
import { V, TAU, heap, own, nextId, pour, place, bendPart, block, stick, lathe, pipe, ball, plate, duckBoss, sprays, boulder, along } from './shapes.js';
import { ENAMEL as E } from './finishes.js';

const MATS = 0.515, WEST = Math.PI / 2; // the mats' top; a turn that makes a front look east from the west wall
const at = (m, x, y, z, turn = 0) => m.clone().multiply(place(x, y, z, turn));
const box = (h, m, [x, y, z], size, r = 0.006, more = {}) => block(h, size, { m: at(m, x, y, z), r, ...more });
const tilt = (m, x, y, z, rx, rz = 0) => at(m, x, y, z).multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, 0, rz)));
const mark = (lot, m, x, y, z, size, deep = 0.35) => { // the house's duck on its two ripples, in gold leaf
  duckBoss(lot.trim, at(m, x, y, z).scale(V(size, size, size * deep)), 10);
  for (const [w, dy] of [[0.62, -0.50], [0.40, -0.62]]) pipe(lot.trim, Array.from({ length: 13 }, (_, i) => { const t = i / 6 - 1; return V(x + t * w * size, y + (dy + 0.045 * Math.cos(t * 7.5)) * size, z); }), 0.021 * size, { seg: 5, m });
};
const loop = (w, h, r, z = 0, seg = 4, inward = false) => { // a rounded frame line; `inward`: with its corners bitten out
  const out = []; for (const [sx, sy, a0] of [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]]) for (let i = 0; i <= seg; i++) { const a = ((a0 + (inward ? 1 - i / seg : i / seg)) * Math.PI) / 2, k = inward ? -1 : 1; out.push(V(sx * (w / 2 - (inward ? 0 : r)) + k * Math.cos(a) * r, sy * (h / 2 - (inward ? 0 : r)) + k * Math.sin(a) * r, z)); } return out;
};
const slab = (w, h, r) => { const s = new THREE.Shape(), x = w / 2, y = h / 2; s.moveTo(-x + r, -y); s.lineTo(x - r, -y).absarc(x - r, -y + r, r, -Math.PI / 2, 0); s.lineTo(x, y - r).absarc(x - r, y - r, r, 0, Math.PI / 2); s.lineTo(-x + r, y).absarc(-x + r, y - r, r, Math.PI / 2, Math.PI); s.lineTo(-x, -y + r).absarc(-x + r, -y + r, r, Math.PI, Math.PI * 1.5); return s; };
const enamel = (lot, id) => [lot.enamel, { id }];
const puff = (h, m, w, d, t) => { // a stuffed cushion
  const part = heap(); block(part, [w, t, d], { r: t * 0.46, soft: 3, cut: [10, 1, 10] });
  bendPart(part, (x, y, z) => { const u = Math.min(1, Math.abs(x / (w / 2))), v = Math.min(1, Math.abs(z / (d / 2))), e = (1 - u ** 4) * (1 - v ** 4); return [x * (1 - 0.05 * (1 - v * v) * u), y * (0.72 + e * 0.75), z * (1 - 0.05 * (1 - u * u) * v)]; });
  pour(h, part, m);
};
const tassel = (h, m, long, opt = {}) => lathe(h, [[0, 0], [long * 0.20, 0.0], [long * 0.17, long * 0.62], [long * 0.09, long * 0.70], [long * 0.13, long * 0.82], [long * 0.09, long * 0.95], [0, long]], { seg: 9, m, ...opt });

/** Straw mats in black cloth edges, laid so that no four corners meet. */
function mats(lot) {
  const X = [-16.81, -11.64], Z = [-8.49, 2.09], rows = 12, long = (X[1] - X[0]) / 3, wide = (Z[1] - Z[0]) / rows, y = MATS - 0.02;
  for (let r = 0; r < rows; r++) for (let k = 0; k < (r % 2 ? 4 : 3); k++) {
    const half = r % 2 && (k === 0 || k === 3), l = half ? long / 2 : long, x = X[0] + (r % 2 ? (k === 0 ? long / 4 : k === 3 ? long * 2.75 : long * k) : long * (k + 0.5)), m = place(x, y, Z[0] + (r + 0.5) * wide);
    block(lot.straws, [l - 0.006, 0.040, wide - 0.006], { m, r: 0.004 });
    for (const s of [-1, 1]) { box(lot.enamel, m, [0, 0.0015, s * (wide / 2 - 0.028)], [l - 0.005, 0.044, 0.052], 0.004, { id: E.SASH }); }
  }
}

/** A low table: [long, high, deep], and `fire`: whether a kettle stands over embers in it. */
function teaTable(lot, m, [L, H, D], fire = true) {
  const w = lot.walnut, t = 0.062, top = H - t, hx = fire ? -L * 0.17 : 9, hw = 0.21;
  const outline = slab(D, L, 0.055), hole = new THREE.Path(); if (fire) { hole.moveTo(-hw, hx - hw); hole.lineTo(-hw, hx + hw); hole.lineTo(hw, hx + hw); hole.lineTo(hw, hx - hw); outline.holes.push(hole); }
  // the plate is cut in XY with its length along y, so that its grain runs along; then laid down
  const lay = m.clone().multiply(new THREE.Matrix4().makeBasis(V(0, 0, 1), V(1, 0, 0), V(0, 1, 0)).setPosition(0, top, 0)), part = heap(); plate(part, outline, t, { bevel: 0.014, curve: 6 }); for (let i = 0; i < part.s.length; i += 4) { const a = part.s[i]; part.s[i] = part.s[i + 1]; part.s[i + 1] = a; } pour(w, part, lay);
  for (const s of [-1, 1]) {
    box(w, m, [0, top - 0.050, s * (D / 2 - 0.095)], [L - 0.24, 0.10, 0.034], 0.006); box(w, m, [s * (L / 2 - 0.125), top - 0.050, 0], [0.034, 0.10, D - 0.2], 0.006);
    box(w, m, [s * (L / 2 - 0.125), 0.085, 0], [0.050, 0.050, D - 0.2], 0.008);
    for (const e of [-1, 1]) { box(w, m, [s * (L / 2 - 0.125), top / 2, e * (D / 2 - 0.10)], [0.092, top, 0.092], 0.012); box(lot.trim, m, [s * (L / 2 - 0.125), 0.028, e * (D / 2 - 0.10)], [0.104, 0.056, 0.104], 0.010); }
  }
  box(w, m, [0, 0.085, 0], [L - 0.3, 0.045, 0.06], 0.008); mark(lot, m, 0, top - 0.040, D / 2 - 0.074, 0.085, 0.2);
  if (!fire) return;
  for (const s of [-1, 1]) { box(lot.trim, m, [hx + s * (hw - 0.012), H - 0.004, 0], [0.030, 0.022, 2 * hw + 0.006], 0.005); box(lot.trim, m, [hx, H - 0.004, s * (hw - 0.012)], [2 * hw - 0.05, 0.022, 0.030], 0.005); box(lot.copper, m, [hx + s * (hw - 0.02), H - 0.065, 0], [0.012, 0.12, 2 * hw - 0.03], 0.003); box(lot.copper, m, [hx, H - 0.065, s * (hw - 0.02)], [2 * hw - 0.05, 0.12, 0.012], 0.003); }
  box(lot.enamel, m, [hx, H - 0.085, 0], [2 * hw - 0.04, 0.02, 2 * hw - 0.04], 0.004, { id: E.EMBER });
  for (let i = 0; i < 16; i++) { const a = i * 2.4, r = 0.035 + 0.032 * Math.sqrt(i); boulder(lot.enamel, i, { detail: 1, id: E.EMBER, m: at(m, hx + Math.cos(a) * r, H - 0.068, Math.sin(a) * r, a, 1).scale(V(0.026, 0.018, 0.022)) }); }
  kettle(lot, at(m, hx, H - 0.022, 0, 0.7), 1);
  // the tray, a cup and a lacquer bowl
  const tr = at(m, L * 0.20, H, 0.02, 0.10); box(lot.enamel, tr, [0, 0.007, 0], [0.36, 0.012, 0.25], 0.004, { id: E.LACQUER }); for (const s of [-1, 1]) { box(lot.enamel, tr, [s * 0.177, 0.014, 0], [0.010, 0.026, 0.25], 0.003, { id: E.LACQUER }); box(lot.enamel, tr, [0, 0.014, s * 0.122], [0.35, 0.026, 0.010], 0.003, { id: E.LACQUER }); }
  const bowl = (x, z, r, id) => { lathe(lot.enamel, [[r * 0.55, 0], [r * 0.60, r * 0.12], [r * 0.90, r * 0.45], [r, r * 1.35], [r * 0.93, r * 1.37], [r * 0.80, r * 0.55], [r * 0.4, r * 0.25], [0, r * 0.22]], { seg: 22, id, m: at(tr, x, 0.012, z) }); };
  bowl(-0.075, 0.03, 0.050, E.CELADON); bowl(0.075, -0.02, 0.052, E.SCARLET); bowl(0.060, 0.075, 0.034, E.CELADON);
}
/** A garden bench, 1.52 long and 0.8 high, facing +z: walnut boards bolted to cast ends that curl over at the arm and the back. */
function gardenBench(lot, m) {
  const half = 0.73, lean = 0.27, up = (s, out) => [0.47 + s * Math.cos(lean) + out * Math.sin(lean), -0.17 - s * Math.sin(lean) + out * Math.cos(lean)];
  const curl = (y, z, r, from, turns) => Array.from({ length: 15 }, (_, k) => { const t = k / 14, a = from + turns * TAU * t, q = r * (1 - 0.62 * t); return [z + Math.cos(a) * q, y + Math.sin(a) * q]; });
  // a band of iron `w(t)` wide along [z, y] points, `deep` through, its edges worn round
  const band = (e, line, w, deep) => {
    const mid = new THREE.CatmullRomCurve3(line.map(([z, y]) => V(z, y, 0)), false, 'centripetal').getSpacedPoints(line.length * 4), L = [], R = [];
    mid.forEach((q, k) => { const d = mid[Math.min(mid.length - 1, k + 1)].clone().sub(mid[Math.max(0, k - 1)]).normalize().multiplyScalar(w(k / (mid.length - 1)) / 2); L.push(new THREE.Vector2(q.x - d.y, q.y + d.x)); R.unshift(new THREE.Vector2(q.x + d.y, q.y - d.x)); });
    plate(lot.dark, new THREE.Shape([...R, ...L]), deep, { bevel: 0.007, crease: 0.5, m: m.clone().multiply(new THREE.Matrix4().makeBasis(V(0, 0, 1), V(0, 1, 0), V(-1, 0, 0)).setPosition(e + deep / 2, 0, 0)) });
  };
  for (const s of [-1, 1]) {
    const e = s * half;
    band(e, [[-0.155, 0.40], [-0.17, 0.47], [-0.216, 0.635], [-0.262, 0.795], ...curl(0.800, -0.296, 0.034, 0.1, 0.72)], (t) => 0.056 - 0.026 * t, 0.058); // the back's post, rolled over at its top
    band(e, [[-0.150, 0.43], [-0.150, 0.31], [-0.185, 0.16], [-0.245, 0.02]], (t) => 0.062 - 0.012 * t, 0.055); band(e, [[0.180, 0.43], [0.170, 0.31], [0.192, 0.16], [0.235, 0.02]], (t) => 0.062 - 0.012 * t, 0.055);
    band(e, [[-0.19, 0.418], [0, 0.418], [0.222, 0.418]], () => 0.046, 0.052); band(e, [[-0.196, 0.155], [-0.13, 0.268], [0, 0.318], [0.13, 0.268], [0.202, 0.155]], (t) => 0.026 + 0.012 * Math.abs(2 * t - 1), 0.044); // the arch between the legs
    band(e, [[-0.215, 0.655], [-0.12, 0.688], [0.02, 0.692], [0.14, 0.678], ...curl(0.598, 0.176, 0.066, 1.05, -0.92)], (t) => 0.044 - 0.016 * t, 0.060); band(e, [[0.196, 0.43], [0.190, 0.49], [0.186, 0.545]], (t) => 0.050 - 0.008 * t, 0.050); // the arm, its scroll and what it stands on
    for (const z of [-0.252, 0.242]) { box(lot.dark, m, [e, 0.016, z], [0.082, 0.032, 0.092], 0.008); }
    ball(lot.trim, tilt(m, e + s * 0.027, 0.418, 0.18, 0).scale(V(0.008, 0.015, 0.015)), 12); ball(lot.trim, tilt(m, e + s * 0.028, 0.54, -0.19, 0).scale(V(0.008, 0.013, 0.013)), 12);
  }
  box(lot.dark, m, [0, 0.185, -0.176], [2 * half - 0.03, 0.040, 0.022], 0.006);
  const bolts = (x, y, z, rx) => ball(lot.trim, tilt(m, x, y, z, rx).scale(V(0.0125, 0.0060, 0.0125)), 12), plank = (y, z, w, t, rx) => block(lot.walnut, [2 * half - 0.02, t, w], { m: tilt(m, 0, y, z, rx), r: 0.009, soft: 3 });
  for (let k = 0; k < 4; k++) { const z = 0.183 - k * 0.104, rx = [0.10, 0, 0, -0.03][k], y = [0.452, 0.4555, 0.4545, 0.4555][k]; plank(y, z, 0.096, 0.032, rx); for (const x of [-1, 1]) bolts(x * (half - 0.075), y + 0.0155, z, rx); }
  for (const [s, w] of [[0.062, 0.088], [0.168, 0.088], [0.288, 0.118]]) { const [y, z] = up(s, 0.044), flat = Math.PI / 2 - lean; plank(y, z, w, 0.028, flat); const [by, bz] = up(s, 0.0575); for (const x of [-1, 1]) bolts(x * (half - 0.075), by, bz, flat); }
  for (const x of [-0.44, 0.44]) { const [y, z] = up(0.175, 0.024); block(lot.dark, [0.036, 0.34, 0.012], { m: tilt(m, x, y, z, -lean), r: 0.004 }); }
  const [y, z] = up(0.292, 0.0585); mark(lot, tilt(m, 0, y, z, -lean), 0, 0.006, 0, 0.078, 0.22);
}

/** An iron kettle on three feet, its bail bound with cane. */
function kettle(lot, m, k) {
  const [h, o] = enamel(lot, E.IRON), s = m.clone().scale(V(k, k, k));
  lathe(h, [[0, 0.028], [0.075, 0.028], [0.118, 0.052], [0.136, 0.095], [0.124, 0.140], [0.080, 0.168], [0.074, 0.176], [0.086, 0.180], [0.080, 0.190], [0.040, 0.202], [0.012, 0.206], [0.012, 0.216], [0.020, 0.226], [0.012, 0.238], [0, 0.240]], { seg: 30, m: s, ...o });
  for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU + 0.5; pipe(h, [V(Math.cos(a) * 0.085, 0.045, Math.sin(a) * 0.085), V(Math.cos(a) * 0.105, 0, Math.sin(a) * 0.105)], 0.014, { seg: 8, m: s, ...o }); }
  pipe(h, [V(0.11, 0.095, 0), V(0.155, 0.110, 0), V(0.178, 0.140, 0), V(0.190, 0.168, 0)], (t) => 0.024 - 0.011 * t, { seg: 10, m: s, ...o });
  const bail = Array.from({ length: 19 }, (_, i) => { const a = (i / 18) * Math.PI; return V(Math.cos(a) * 0.098, 0.165 + Math.sin(a) * 0.150, 0); });
  pipe(h, bail, 0.0062, { seg: 7, m: s, ...o }); pipe(lot.straw, bail.slice(5, 14), 0.0115, { seg: 8, m: s });
  mark(lot, s, 0, 0.095, 0.130, 0.062, 0.3);
}

/** A legless chair: a slatted back over a low frame, and a green cushion tied at its corners. Its sitter looks to +z. */
function zaisu(lot, m) {
  const w = lot.walnut, W = 0.50, D = 0.52;
  for (const s of [-1, 1]) { box(w, m, [s * (W / 2 - 0.03), 0.040, 0], [0.056, 0.050, D], 0.010); for (const e of [-1, 1]) { box(w, m, [s * (W / 2 - 0.03), 0.075, e * (D / 2 - 0.045)], [0.060, 0.15, 0.060], 0.010); box(lot.trim, m, [s * (W / 2 - 0.03), 0.020, e * (D / 2 - 0.045)], [0.068, 0.040, 0.068], 0.008); } }
  for (const e of [-1, 1]) box(w, m, [0, 0.118, e * (D / 2 - 0.045)], [W - 0.05, 0.050, 0.044], 0.008); box(w, m, [0, 0.120, 0], [W - 0.08, 0.020, D - 0.10], 0.004);
  const lean = (y) => -D / 2 + 0.035 - 0.055 * y - 0.17 * y * y; // the back's curve
  for (const s of [-1, 1]) pipe(w, Array.from({ length: 7 }, (_, i) => { const y = 0.10 + i * 0.092; return V(s * (W / 2 - 0.022), y, lean(y)); }), 0.026, { seg: 14, m });
  for (let i = 0; i < 5; i++) pipe(w, Array.from({ length: 6 }, (_, k) => { const y = 0.13 + k * 0.102; return V((i - 2) * 0.080, y, lean(y) - 0.006 * Math.sin((k / 5) * Math.PI)); }), 0.0135, { seg: 10, m });
  pipe(w, Array.from({ length: 7 }, (_, i) => { const t = i / 3 - 1; return V(t * (W / 2 + 0.012), 0.668 + 0.014 * (1 - t * t), lean(0.668) - 0.022 * (1 - t * t)); }), 0.033, { seg: 22, m });
  zabuton(lot, at(m, 0, 0.175, 0.025), 0.45, 0.43);
}
function zabuton(lot, m, w, d, h = lot.cloth) {
  puff(h, m, w, d, 0.062); pipe(lot.trim, loop(w * 0.965, d * 0.965, 0.04).map((q) => V(q.x, 0, q.y)), 0.0058, { seg: 6, closed: true, m });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const x = sx * w * 0.475, z = sz * d * 0.475; ball(lot.trim, at(m, x, 0, z).scale(V(0.012, 0.012, 0.012)), 8); tassel(lot.trim, tilt(m, x + sx * 0.012, -0.004, z + sz * 0.012, sz * 2.3, -sx * 0.5), 0.062); }
  mark(lot, tilt(m, w * 0.27, 0.030, d * 0.27, -1.42), 0, 0, 0.004, 0.066, 0.10);
}

/** A console for the wall, 0.9 by 0.65: a walnut case, a black lacquer face, a brass wheel or levers, and ivory sliders. */
function wallConsole(lot, m, kind) {
  const w = lot.walnut, b = lot.brass, W = 0.92, H = 0.66;
  plate(w, slab(W, H, 0.045), 0.075, { bevel: 0.016, m, curve: 6 }); plate(lot.enamel, slab(W - 0.10, H - 0.10, 0.014), 0.012, { bevel: 0.003, m: at(m, 0, 0, 0.070), id: E.LACQUER, curve: 4 });
  pipe(w, loop(W - 0.095, H - 0.095, 0.02, 0.078), 0.014, { seg: 8, closed: true, m }); pipe(lot.trim, loop(W - 0.140, H - 0.140, 0.030, 0.083, 6, true), 0.0038, { seg: 6, closed: true, m });
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) ball(lot.trim, at(m, sx * (W / 2 - 0.074), sy * (H / 2 - 0.074), 0.083).scale(V(0.011, 0.011, 0.007)), 8);
  const Z = 0.083, wheel = (x, y, r) => {
    pipe(b, Array.from({ length: 36 }, (_, i) => V(x + Math.cos((i / 36) * TAU) * r, y + Math.sin((i / 36) * TAU) * r, Z + 0.045)), 0.0145, { seg: 10, closed: true, m });
    for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + 0.26, c = Math.cos(a), s = Math.sin(a); pipe(b, [V(x + c * 0.02, y + s * 0.02, Z + 0.036), V(x + c * r * 0.55, y + s * r * 0.55, Z + 0.040), V(x + c * r, y + s * r, Z + 0.045)], 0.0088, { seg: 8, m }); ball(b, at(m, x + c * r, y + s * r, Z + 0.045).scale(V(0.022, 0.022, 0.019)), 10); }
    lathe(b, [[0.052, 0], [0.048, 0.010], [0.030, 0.016], [0.030, 0.034], [0.040, 0.040], [0.040, 0.052], [0.026, 0.062], [0, 0.066]], { seg: 24, m: tilt(m, x, y, Z, Math.PI / 2) });
  }, slider = (x, y, long, t) => {
    box(lot.dark, m, [x, y, Z], [long, 0.013, 0.006], 0.002); pipe(b, [V(x - long / 2, y, Z + 0.016), V(x + long / 2, y, Z + 0.016)], 0.0055, { seg: 8, m }); for (const s of [-1, 1]) box(b, m, [x + (s * long) / 2, y, Z + 0.010], [0.014, 0.026, 0.026], 0.004);
    box(lot.enamel, m, [x + (t - 0.5) * long * 0.8, y, Z + 0.028], [0.082, 0.044, 0.028], 0.013, { id: E.IVORY, soft: 3 }); duckBoss(lot.trim, at(m, x + (t - 0.5) * long * 0.8, y, Z + 0.042).scale(V(0.026, 0.026, 0.008)), 7);
  }, tower = (x, y, high) => { for (let i = 0; i < 5; i++) { const c = y + (i - 2) * (high / 5); pipe(lot.enamel, [V(x, c - high * 0.082, Z + 0.024), V(x, c + high * 0.082, Z + 0.024)], 0.023, { seg: 14, id: E.LAMP, m }); }
    for (let i = 0; i <= 5; i++) lathe(b, [[0.0, -0.007], [0.029, -0.007], [0.031, 0], [0.029, 0.007], [0, 0.007]], { seg: 16, m: at(m, x, y + (i - 2.5) * (high / 5), Z + 0.024) }); };
  if (kind === 'light') {
    wheel(-0.235, 0.015, 0.145); tower(-0.025, 0.02, 0.36); for (const y of [0.14, 0.02, -0.10]) { box(b, m, [0.075, y, Z + 0.012], [0.054, 0.054, 0.026], 0.009, { soft: 2 }); slider(0.260, y, 0.215, y > 0.1 ? 0.75 : y > 0 ? 0.35 : 0.55); }
  } else {
    [0.165, 0.065, -0.035, -0.135].forEach((y, i) => slider(-0.115, y, 0.42, [0.72, 0.46, 0.80, 0.30][i])); tower(0.175, 0.015, 0.34);
    for (const [y, a] of [[0.10, 0.5], [-0.07, -0.35]]) { lathe(b, [[0.042, 0], [0.040, 0.010], [0.024, 0.016], [0.022, 0.026], [0, 0.028]], { seg: 20, m: tilt(m, 0.300, y, Z, Math.PI / 2) }); pipe(b, [V(0.300, y, Z + 0.022), V(0.300 + Math.sin(a) * 0.05, y + Math.cos(a) * 0.05, Z + 0.045)], 0.007, { seg: 8, m }); ball(lot.enamel, at(m, 0.300 + Math.sin(a) * 0.055, y + Math.cos(a) * 0.055, Z + 0.048).scale(V(0.015, 0.015, 0.015)), 10, E.SCARLET); }
  }
  mark(lot, m, 0, -0.205, Z, 0.060, 0.35); for (const s of [-1, 1]) pipe(lot.trim, [V(s * 0.06, -0.222, Z), V(s * 0.30, -0.222, Z)], 0.0032, { seg: 5, m });
}

/** The walnut table radio, 0.42 wide. Returns where its dial goes: a matrix, and [wide, high]. */
function radio(lot, m) {
  const w = lot.walnut, b = lot.trim, W = 0.42, H = 0.245, D = 0.20, F = D / 2;
  block(w, [W, H, D], { m: at(m, 0, 0.022 + H / 2, 0), r: 0.036, soft: 4 }); const f = at(m, 0, 0.022 + H / 2, F);
  pipe(w, loop(W - 0.030, H - 0.030, 0.026, -0.002), 0.0075, { seg: 8, closed: true, m: f }); pipe(b, loop(0.155, 0.176, 0.016, 0.001).map((q) => V(q.x - 0.108, q.y, q.z)), 0.0036, { seg: 6, closed: true, m: f });
  plate(lot.enamel, slab(0.152, 0.172, 0.014), 0.003, { bevel: 0.0008, m: at(f, -0.108, 0, 0.0005), id: E.LACQUER, curve: 4 });
  for (let i = 0; i < 9; i++) box(b, f, [-0.108, (i - 4) * 0.0178, 0.006], [0.148, 0.0068, 0.008], 0.0028);
  pipe(b, loop(0.186, 0.092, 0.013, 0.002).map((q) => V(q.x + 0.090, q.y + 0.044, q.z)), 0.0050, { seg: 7, closed: true, m: f });
  const knob = (x, y, r) => { lathe(b, [[r * 1.22, 0], [r * 1.20, 0.004], [r, 0.006], [r, 0.020], [r * 0.86, 0.025], [r * 0.5, 0.026], [0, 0.027]], { seg: 22, flutes: [18, 0.0010, 0.007, 0.019], m: tilt(f, x, y, 0.001, Math.PI / 2) }); for (let i = 0; i < 7; i++) { const a = -0.6 + (i / 6) * (Math.PI + 1.2); ball(b, at(f, x + Math.cos(a) * r * 1.55, y + Math.sin(a) * r * 1.55, 0.001).scale(V(0.0016, 0.0016, 0.001)), 5); } };
  knob(0.035, -0.060, 0.014); knob(0.083, -0.060, 0.018); knob(0.131, -0.060, 0.014); mark(lot, f, 0.172, -0.058, 0.001, 0.026, 0.3);
  for (const x of [-1, 1]) for (const z of [-1, 1]) lathe(b, [[0.013, 0], [0.018, 0.006], [0.018, 0.018], [0.013, 0.026]], { seg: 14, m: at(m, x * (W / 2 - 0.05), 0, z * (D / 2 - 0.045)) });
  const T = 0.022 + H; for (const s of [-1, 1]) { lathe(b, [[0.019, -0.002], [0.020, 0.006], [0.010, 0.012], [0.009, 0.034]], { seg: 14, m: at(m, s * 0.115, T, 0) }); ball(b, at(m, s * 0.115, T + 0.038, 0).scale(V(0.0145, 0.0145, 0.0145)), 10); }
  pipe(w, Array.from({ length: 9 }, (_, i) => { const t = i / 4 - 1; return V(t * 0.112, T + 0.040 + 0.012 * (1 - t ** 4), 0); }), 0.0125, { seg: 10, m });
  const root = V(0.165, T + 0.004, -0.05), tip = V(0.245, T + 0.21, -0.085); ball(b, at(m, root.x, root.y + 0.006, root.z).scale(V(0.012, 0.012, 0.012)), 10); pipe(b, [root, V().lerpVectors(root, tip, 0.45)], 0.0046, { seg: 7, m }); pipe(b, [V().lerpVectors(root, tip, 0.44), tip], 0.0030, { seg: 7, m }); ball(b, at(m, tip.x, tip.y, tip.z).scale(V(0.0075, 0.0075, 0.0075)), 8);
  for (const y of [0.05, -0.05, 0]) box(lot.enamel, at(m, 0, 0.022 + H / 2, -F, Math.PI), [0, y, 0.001], [0.20, 0.010, 0.002], 0.0006, { id: E.LACQUER });
  return { m: at(f, 0.090, 0.044, 0.0024), size: [0.180, 0.086] };
}
/** The dial's face: two scales on lit ivory, and a red needle. */
function dialFace() {
  const c = document.createElement('canvas'); c.width = 768; c.height = 367; const g = c.getContext('2d'), glow = g.createRadialGradient(384, 190, 30, 384, 190, 430);
  glow.addColorStop(0, '#fff0c4'); glow.addColorStop(0.7, '#f4d695'); glow.addColorStop(1, '#d9ab5f'); g.fillStyle = glow; g.fillRect(0, 0, 768, 367); g.fillStyle = g.strokeStyle = '#4a2a14'; g.lineWidth = 3; g.textAlign = 'center'; g.font = '600 30px Georgia, serif';
  g.fillText('FM', 58, 118); g.fillText('AM', 58, 292); g.beginPath(); g.moveTo(50, 188); g.lineTo(718, 188); g.stroke();
  [88, 92, 96, 100, 104, 108].forEach((n, i) => g.fillText(String(n), 146 + i * 108, 118)); [530, 700, 900, 1100, 1300, 1600].forEach((n, i) => g.fillText(String(n), 146 + i * 108, 292));
  for (let i = 0; i <= 50; i++) { const x = 146 + i * 10.8, h = i % 5 ? 11 : 24; g.beginPath(); g.moveTo(x, 186 - h); g.lineTo(x, 188 + h); g.stroke(); } g.fillStyle = '#c42a16'; g.fillRect(424, 66, 7, 246);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return Object.assign(new THREE.MeshStandardNodeMaterial({ name: 'M_Radio_Dial', map: t, emissive: 0xffd9a0, emissiveMap: t, emissiveIntensity: 0.55, roughness: 0.25 }), { userData: { weathered: true } });
}

/** A pine in a glazed tray, 0.5 across and as high. */
function bonsai(lot, m) {
  const [h] = enamel(lot, 0), W = 0.40, D = 0.27, H = 0.115;
  const pot = heap(); block(pot, [W, H, D], { r: 0.014, soft: 2, id: E.TEAL }); bendPart(pot, (x, y, z) => { const k = 0.90 + (y / H + 0.5) * 0.12; return [x * k, y, z * k]; }); pour(h, pot, at(m, 0, 0.028 + H / 2, 0));
  for (const s of [-1, 1]) { box(lot.walnut, m, [0, 0.028 + H, s * (D / 2 - 0.004)], [W + 0.030, 0.020, 0.024], 0.007); box(lot.walnut, m, [s * (W / 2 + 0.003), 0.028 + H, 0], [0.024, 0.020, D], 0.007); for (const e of [-1, 1]) box(lot.walnut, m, [s * (W / 2 - 0.055), 0.016, e * (D / 2 - 0.040)], [0.070, 0.036, 0.045], 0.007); }
  const face = tilt(m, 0, 0.028 + H / 2, D / 2 * 0.962, 0.066); pipe(lot.trim, loop(W * 0.80, H * 0.62, 0.014, 0.001, 4, true), 0.0022, { seg: 5, closed: true, m: face }); mark(lot, face, 0, 0.006, 0.001, 0.052, 0.3);
  const moss = heap(); block(moss, [W - 0.02, 0.03, D - 0.02], { r: 0.012, cut: [16, 1, 12], id: E.MOSS }); bendPart(moss, (x, y, z) => [x, y + (y > 0 ? 0.034 * Math.max(0, 1 - (x / 0.2) ** 2) * Math.max(0, 1 - (z / 0.13) ** 2) + 0.007 * Math.sin(x * 61 + z * 23) * Math.cos(z * 71) : 0), z]); pour(h, moss, at(m, 0, 0.028 + H - 0.004, 0));
  boulder(lot.pale, 3, { detail: 3, m: at(m, 0.105, 0.158, 0.05).scale(V(0.030, 0.021, 0.026)) }); boulder(lot.pale, 7, { detail: 3, m: at(m, 0.140, 0.154, 0.022).scale(V(0.019, 0.015, 0.018)) });
  const trunk = new THREE.CatmullRomCurve3([[-0.035, 0.145, 0], [-0.020, 0.19, 0.005], [0.045, 0.245, 0.012], [0.062, 0.300, 0.0], [0.005, 0.350, -0.012], [-0.040, 0.405, -0.004], [-0.012, 0.465, 0.006], [0.020, 0.515, 0]].map((p) => V(...p)));
  pipe(h, trunk.getPoints(34), (t) => 0.037 * (1 - t) ** 0.75 + 0.007 + 0.0022 * Math.sin(t * 57) * (1 - t) + (t < 0.08 ? (0.08 - t) * 0.28 : 0), { seg: 14, id: E.BARK, m });
  const pads = [[0.012, 0.535, 0, 0.145, 0.105], [-0.150, 0.415, 0.010, 0.120, 0.095], [0.155, 0.440, 0.020, 0.110, 0.090], [0.060, 0.462, -0.085, 0.105, 0.080], [0.205, 0.318, 0.012, 0.105, 0.082], [-0.170, 0.320, -0.020, 0.105, 0.080], [-0.040, 0.452, 0.085, 0.100, 0.070]];
  pads.forEach(([x, y, z, rx, rz], k) => {
    const from = trunk.getPoint(Math.min(0.97, Math.max(0.36, (y - 0.17) / 0.38 - 0.10))), to = V(x, y - 0.012, z);
    if (k) pipe(h, [from, V().lerpVectors(from, to, 0.5).add(V(0, -0.016, 0)), to], (t) => 0.0125 - 0.007 * t, { seg: 8, id: E.BARK, m });
    for (let i = 0; i < 3; i++) { const a = i * 2.1 + k; pipe(h, [to, V(x + Math.cos(a) * rx * 0.7, y - 0.004, z + Math.sin(a) * rz * 0.7)], 0.0035, { seg: 5, id: E.BARK, m }); }
    const n = Math.round(rx * rz * 3400);
    for (let i = 0; i < n; i++) { // tufts of needles on a flat cloud
      const r = Math.sqrt((i + 0.5) / n), a = i * 2.39996 + k, tx = x + Math.cos(a) * r * rx, tz = z + Math.sin(a) * r * rz, ty = y + 0.026 * (1 - r * r), out = V(Math.cos(a) * r * 0.95, 1.15 - r * 0.55, Math.sin(a) * r * 0.95).normalize();
      for (let q = 0; q < 11; q++) { const b = q * 2.39996, c = q ? 0.24 + 0.62 * Math.sqrt(q / 11) : 0, d = V(Math.cos(b) * c, 1, Math.sin(b) * c).normalize().applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), out)), long = 0.040 + 0.012 * own(i * 11 + q, 1); needle(h, V(tx, ty, tz), d, long, m); }
    }
  });
}
function needle(h, p, d, long, m) { // a spike of three faces, dark at its foot
  const part = heap(), u = V(-d.z, 0.2, d.x).cross(d).normalize(), v = V().crossVectors(d, u), w = 0.0022, tip = p.clone().addScaledVector(d, long), n = V();
  for (let i = 0; i < 3; i++) for (const [a, t] of [[i, 0], [i + 1, 0], [i + 0.5, 1]]) { const an = (a / 3) * TAU; n.copy(u).multiplyScalar(Math.cos(an)).addScaledVector(v, Math.sin(an)); const q = t ? tip : V().copy(p).addScaledVector(d, long * 0.05).addScaledVector(n, w * 1.4); part.p.push(q.x, q.y, q.z); n.addScaledVector(d, 0.7).normalize(); part.n.push(n.x, n.y, n.z); part.s.push(0, t, E.NEEDLE, 0); part.i.push(part.i.length); }
  for (let i = 0; i < 9; i += 3) { const a = V().fromArray(part.p, i * 3), b = V().fromArray(part.p, i * 3 + 3).sub(a), c = V().fromArray(part.p, i * 3 + 6).sub(a), f = b.cross(c); if (f.dot(V().fromArray(part.n, i * 3 + 6).addScaledVector(d, -0.57)) < 0) [part.i[i + 1], part.i[i + 2]] = [part.i[i + 2], part.i[i + 1]]; }
  pour(h, part, m);
}

/** The show shelf along the west wall: a chest with paper doors, and three boards stepping up from it. In world metres. */
function shelf(lot) {
  const w = lot.walnut, I = new THREE.Matrix4(), X = -16.82, top = 1.17, [z0, z1] = [-1.10, 2.20], zm = (z0 + z1) / 2, L = z1 - z0, B = MATS;
  box(w, I, [X, top - 0.032, zm], [0.80, 0.064, L], 0.018, { soft: 2 }); box(w, I, [X, B + 0.055, zm], [0.74, 0.05, L - 0.06], 0.012); box(w, I, [X - 0.02, (B + top) / 2, zm], [0.64, top - B - 0.12, L - 0.10], 0.004);
  for (const s of [-1, 1]) for (const e of [-1, 1]) box(w, I, [X + s * 0.33, B + 0.02, zm + e * (L / 2 - 0.10)], [0.10, 0.06, 0.14], 0.012);
  const front = X + 0.302, bays = 3, bay = (L - 0.16) / bays, mid = (B + top) / 2 + 0.005, high = top - B - 0.155;
  for (let i = 0; i <= bays; i++) box(w, I, [front + 0.022, mid, z0 + 0.08 + i * bay], [0.05, high + 0.03, 0.055], 0.008);
  for (let i = 0; i < bays; i++) for (const s of [-1, 1]) {
    const z = z0 + 0.08 + (i + 0.5) * bay + s * (bay / 4 - 0.008), m = place(front, mid, z, WEST); box(lot.enamel, m, [0, 0, 0.008], [bay / 2 - 0.022, high, 0.014], 0.003, { id: E.PAPER });
    if (s < 0) box(w, m, [-bay / 4 + 0.010, 0, 0.012], [0.026, high, 0.026], 0.005);
    pipe(lot.trim, [V(-bay / 4 + 0.03, 0.045, 0.017), V(bay / 4 - 0.02, 0.045, 0.017)], 0.0032, { seg: 6, m });
    pipe(lot.trim, Array.from({ length: 16 }, (_, k) => V(Math.cos((k / 16) * TAU) * 0.017, 0.045 + Math.sin((k / 16) * TAU) * 0.017, 0.022)), 0.0052, { seg: 6, closed: true, m }); tassel(lot.enamel, at(m, 0, -0.058, 0.024), 0.088, { id: E.SCARLET });
    if (i === bays - 1 && s > 0) mark(lot, m, 0.10, -0.13, 0.016, 0.10, 0.12);
  }
  const boards = [[1.548, -1.09, 0.88], [1.948, 0.22, 2.19], [2.388, -0.90, 1.59]]; for (const [y, a, b] of boards) box(w, I, [-16.84, y - 0.030, (a + b) / 2], [0.52, 0.060, b - a], 0.026, { soft: 3 });
  for (const [z, lo, hi] of [[-0.78, top, 1.488], [0.56, top, 1.488], [1.92, top, 1.888], [0.56, 1.548, 1.888], [1.28, 1.948, 2.328], [-0.70, 1.548, 2.328]]) { box(w, I, [-16.94, (lo + hi) / 2, z], [0.078, hi - lo, 0.078], 0.010); for (const y of [lo + 0.026, hi - 0.026]) box(lot.trim, I, [-16.94, y, z], [0.094, 0.052, 0.094], 0.010); }
}

/** The dais under the scroll, and the writing desk by the north wall. In world metres. */
function daisAndDesk(lot) {
  const w = lot.walnut, I = new THREE.Matrix4(), B = MATS;
  box(w, I, [-16.72, 0.672, -3.19], [0.98, 0.095, 3.86], 0.022, { soft: 2 }); box(lot.dim, I, [-16.78, (B + 0.625) / 2, -3.19], [0.80, 0.625 - B, 3.70], 0.006);
  for (const z of [-4.99, -1.39]) box(lot.trim, I, [-16.72, 0.672, z], [0.995, 0.108, 0.10], 0.024, { soft: 2 });
  const top = 1.08; box(w, I, [-16.70, top - 0.034, -6.96], [0.80, 0.068, 3.44], 0.020, { soft: 2 });
  for (const [z, l] of [[-8.18, 0.90], [-5.74, 0.90]]) {
    box(w, I, [-16.74, (B + top) / 2 - 0.02, z], [0.62, top - B - 0.07, l], 0.012);
    for (let i = 0; i < 3; i++) { const m = place(-16.428, B + 0.105 + i * 0.158, z, WEST); box(w, m, [0, 0, 0], [l - 0.10, 0.138, 0.026], 0.010); pipe(lot.trim, Array.from({ length: 9 }, (_, k) => { const a = (k / 8) * Math.PI; return V(Math.cos(a) * 0.045, -0.010 - Math.sin(a) * 0.022, 0.022); }), 0.0042, { seg: 6, m }); for (const s of [-1, 1]) ball(lot.trim, at(m, s * 0.045, -0.008, 0.018).scale(V(0.010, 0.010, 0.008)), 8); }
    for (const e of [-1, 1]) for (const s of [-1, 1]) box(lot.trim, I, [-16.74 + e * 0.30, B + 0.022, z + s * (l / 2 - 0.03)], [0.066, 0.044, 0.066], 0.008);
  }
  box(w, I, [-17.0, 0.86, -6.96], [0.03, 0.30, 1.6], 0.006);
}

/** A tub of cypress staves in brass hoops, `R` wide at the rim and `H` high on its feet. */
function tub(lot, m, R, H, { foot = 0.12, staves = 26, brand = 0 } = {}) {
  const at0 = foot, high = H - foot, t = Math.min(0.055, R * 0.075), k = (y) => 0.945 + 0.055 * (y / high);
  for (let i = 0; i < staves; i++) { const a = (i / staves) * TAU, id = nextId(), wide = 2 * R * Math.tan(Math.PI / staves), up = high + (own(id, 1) - 0.5) * 0.016 * Math.min(1, R), part = heap();
    block(part, [t, up, wide - 0.0022], { r: Math.min(0.009, t * 0.25), cut: [1, 5, 1], id }); bendPart(part, (x, y, z) => { const c = k(y + up / 2); return [(R - t / 2) * c + x, y + up / 2, z * c]; }); pour(lot.honey, part, m.clone().multiply(new THREE.Matrix4().makeRotationY(a)).multiply(place(0, at0, 0))); }
  lathe(lot.honey, [[0, at0 + 0.03], [(R - t) * 0.96, at0 + 0.03], [(R - t) * 0.96, at0 + 0.07], [0, at0 + 0.07]], { seg: 32, m });
  for (const y of [0.20, 0.74]) { const c = R * k(high * y) + 0.001, w = Math.min(0.030, H * 0.05); lathe(lot.brass, [[c - 0.004, at0 + high * y - w], [c + 0.005, at0 + high * y - w], [c + 0.009, at0 + high * y - w * 0.8], [c + 0.010, at0 + high * y + w * 0.8], [c + 0.006, at0 + high * y + w], [c - 0.004, at0 + high * y + w]], { seg: 64, m }); if (R > 0.4) for (let i = 0; i < 14; i++) { const a = (i / 14) * TAU + 0.11; ball(lot.trim, at(m, Math.cos(a) * (c + 0.010), at0 + high * y, Math.sin(a) * (c + 0.010)).scale(V(0.014, 0.014, 0.014)), 8); } }
  if (foot > 0.03) for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + 0.785, q = at(m, Math.cos(a) * R * 0.78, 0, Math.sin(a) * R * 0.78, -a); box(lot.honey, q, [0, at0 * 0.62, 0], [0.17, at0 * 0.80, 0.15], 0.016); box(lot.brass, q, [0, at0 * 0.20, 0], [0.186, at0 * 0.40, 0.166], 0.014); }
  if (brand) { const c = R * k(high * 0.47) + 0.0005; const part = heap(); duckBoss(part, place(0, 0, 0).scale(V(0.17, 0.17, 0.045)), 9); bendPart(part, (x, y, z) => { const a = brand - x / c; return [Math.cos(a) * (c + z - 0.002), at0 + high * 0.47 + y, Math.sin(a) * (c + z - 0.002)]; }); pour(lot.dim, part, m); }
}
/** Yuzu afloat at `y` within `r`: [bearing, how far out, size]. */
function yuzu(lot, m, y, r, list) {
  for (const [a, d, s] of list) { const q = tilt(m, Math.cos(a) * d * r, y + s * 0.22, Math.sin(a) * d * r, Math.sin(a * 3) * 0.6, Math.cos(a * 5) * 0.6).scale(V(s, s * 0.88, s)); lathe(lot.enamel, [[0, -0.97], [0.30, -0.95], [0.62, -0.80], [0.88, -0.47], [1, 0], [0.90, 0.46], [0.63, 0.79], [0.32, 0.92], [0.12, 0.90], [0, 0.86]], { seg: 22, id: E.YUZU, m: q });
    pipe(lot.enamel, [V(0, 0.84, 0), V(0.03, 1.04, 0.02)], 0.055, { seg: 6, id: E.BARK, m: q }); for (const s2 of [-1, 1]) if (s2 > 0 || own(Math.round(a * 97), 2) > 0.4) ball(lot.enamel, tilt(q, 0.30 * s2, 1.0, 0.10, 0.2, -0.25 * s2).scale(V(0.42, 0.03, 0.19)), 9, E.LEAF); }
}
/** A cloth hung over a rim at `m` (its +x outward): `inside` and `outside` metres down each side. */
function hung(lot, m, wide, inside, outside, thick) {
  const bend = (v) => { const r = thick / 2 + 0.012, half = Math.PI * r; if (v < 0) return [-r, v, Math.PI]; if (v > half) return [r, half - v, 0]; const a = Math.PI - (v / half) * Math.PI; return [Math.cos(a) * r, Math.sin(a) * r, a]; };
  const L = inside + outside + 0.1, part = heap(); block(part, [0.010, L, wide], { r: 0.004, cut: [1, 26, 10] });
  bendPart(part, (x, y, z) => { const v = L / 2 - y - inside, [px, py, a] = bend(v), fall = Math.max(0, v - 0.1), wave = 0.012 * Math.sin(z * 21 + 1) * Math.min(1, fall * 4); return [px + Math.cos(a) * x + (v > 0.1 ? wave + fall * 0.02 : 0), py + Math.sin(a) * x, z * (1 - fall * 0.10)]; }); pour(lot.cloth, part, m);
  for (let i = 0; i < 11; i++) pipe(lot.straw, [V(thick / 2 + 0.018 + outside * 0.02, -outside - 0.02, (i / 10 - 0.5) * wide * 0.92), V(thick / 2 + 0.02 + outside * 0.02, -outside - 0.07, (i / 10 - 0.5) * wide * 0.95)], 0.0036, { seg: 5, m });
}
/** The spout: a cedar post in a stone shoe, and a bamboo strapped to it. Its mouth is `reach` out along +x at `high`. */
function spout(lot, m, high, reach) {
  box(lot.pale, m, [0, 0.07, 0], [0.30, 0.16, 0.30], 0.030, { soft: 2, cut: [3, 2, 3] }); box(lot.walnut, m, [0, (high + 0.30) / 2 + 0.05, 0], [0.145, high + 0.22, 0.145], 0.014); box(lot.walnut, m, [0, high + 0.285, 0], [0.175, 0.045, 0.175], 0.016, { soft: 2 });
  box(lot.dark, m, [0.012, high, 0], [0.186, 0.19, 0.178], 0.014); for (const s of [-1, 1]) for (const y of [-0.055, 0.055]) ball(lot.brass, at(m, -0.035 + 0.05, high + y, s * 0.090).scale(V(0.018, 0.018, 0.012)), 10);
  const part = heap(), R = 0.062, node = (y) => [[R, y - 0.022], [R + 0.006, y - 0.006], [R + 0.0105, y], [R + 0.004, y + 0.006], [R, y + 0.022]], L = reach - 0.03; // a stem along y; its open end is cut on the slant
  lathe(part, [[R, 0], ...node(L * 0.18), ...node(L * 0.56), [R, L * 0.62], [R, L * 0.8], [R, L], [R - 0.012, L], [R - 0.013, L * 0.8], [R - 0.013, L * 0.45], [0, L * 0.44]], { seg: 26, id: E.BAMBOO });
  bendPart(part, (x, y, z) => [x, y + (y > L * 0.75 ? ((y - L * 0.75) / (L * 0.25)) * x * 1.5 : 0), z]);
  const run = new THREE.Matrix4().makeBasis(V(-0.13, -0.9915, 0), V(0.9915, -0.13, 0), V(0, 0, 1)).setPosition(0.05, high + 0.02, 0); // falling a little toward its mouth
  pour(lot.enamel, part, m.clone().multiply(run));
  duckBoss(lot.dark, at(m, 0.05 + L * 0.37, high + 0.02 - L * 0.37 * 0.13, R + 0.0005).scale(V(0.075, 0.075, 0.012)), 9);
  return V(0.05 + L * 0.965, high + 0.02 - L * 0.965 * 0.13 - R * 0.75, 0);
}

/** The painter's easel, round the canvas that stands in the scene: `C` rises along it, `F` stands level before it. */
/** The painter's stool: a dished seat on four splayed legs, a brass ring to rest the feet on. */
function stool(lot, m) {
  const w = lot.walnut, leg = (a, f) => V(Math.cos(a) * (0.205 - 0.085 * f), 0.575 * f, Math.sin(a) * (0.205 - 0.085 * f));
  lathe(w, [[0.02, 0.562], [0.165, 0.562], [0.186, 0.570], [0.196, 0.584], [0.197, 0.596], [0.190, 0.607], [0.176, 0.611], [0.120, 0.604], [0.060, 0.600], [0, 0.599]], { seg: 56, m });
  for (let k = 0; k < 4; k++) {
    const a = Math.PI / 4 + (k * TAU) / 4;
    pipe(w, Array.from({ length: 9 }, (_, i) => leg(a, i / 8)), (f) => 0.0135 + 0.0085 * Math.sin(Math.PI * Math.min(1, 0.12 + f * 0.80)), { seg: 16, m });
    lathe(lot.brass, [[0, 0], [0.0175, 0], [0.0185, 0.004], [0.0185, 0.040], [0.0165, 0.044]], { seg: 20, m: m.clone().multiply(along(leg(a, 0), leg(a, 1).sub(leg(a, 0)).normalize())) });
  }
  const R = 0.205 - 0.085 * (0.19 / 0.575) + 0.017; pipe(lot.brass, Array.from({ length: 48 }, (_, k) => V(Math.cos((k / 48) * TAU) * R, 0.19, Math.sin((k / 48) * TAU) * R)), 0.0075, { seg: 12, closed: true, m });
}

function easel(lot) {
  const r = V(0.978, 0, -0.207), up = V(-0.043, 0.978, -0.203), foot = V(2.8715, 0.95, 5.6535), C = new THREE.Matrix4().makeBasis(r, up, V().crossVectors(r, up)).setPosition(foot), F = new THREE.Matrix4().makeBasis(r, V(0, 1, 0), V(0.207, 0, 0.978)).setPosition(foot), w = lot.honey, down = -0.955 / 0.978;
  const bar = (h, m, a, b, wide, deep, rr = 0.010) => { const d = V().subVectors(b, a), l = d.length(); block(h, [wide, l, deep], { r: rr, m: m.clone().multiply(new THREE.Matrix4().compose(V().addVectors(a, b).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize()), V(1, 1, 1))) }); };
  for (const s of [-1, 1]) {
    bar(w, C, V(s * 0.560, down, -0.050), V(s * 0.425, 0.840, -0.050), 0.082, 0.052); bar(lot.iron, C, V(s * 0.566, -0.10, -0.018), V(s * 0.492, 0.770, -0.018), 0.050, 0.020, 0.006); // the green boards beside it
    box(lot.iron, C, [s * 0.558, down + 0.045, -0.050], [0.106, 0.095, 0.076], 0.014);
  }
  box(w, C, [0, 0.795, -0.044], [1.06, 0.105, 0.060], 0.016, { soft: 2 }); box(w, C, [0, 0.885, -0.046], [0.46, 0.082, 0.056], 0.024, { soft: 3 }); box(w, C, [0, 0.36, -0.048], [0.90, 0.060, 0.034], 0.008); box(w, C, [0, 0.38, -0.046], [0.075, 0.90, 0.030], 0.008);
  plate(lot.brass, slab(0.30, 0.125, 0.040), 0.016, { bevel: 0.005, m: at(C, 0, 0.815, -0.014) }); duckBoss(lot.brass, at(C, 0, 0.820, 0.004).scale(V(0.105, 0.105, 0.05)), 12); sprays(lot.trim, at(C, 0, 0.812, 0.002).scale(V(0.10, 0.10, 0.08)), 0.62);
  lathe(lot.brass, [[0.050, 0], [0.050, 0.014], [0.024, 0.022], [0.024, 0.036], [0.056, 0.044], [0.060, 0.056], [0.060, 0.082], [0.052, 0.094], [0, 0.098]], { seg: 30, flutes: [20, 0.003, 0.046, 0.090], m: at(C, 0, 0.925, -0.046) }); box(lot.brass, C, [0, 0.728, 0.006], [0.090, 0.034, 0.030], 0.008);
  // the hind leg and the stretchers
  bar(w, F, V(0, 0.80, -0.225), V(0, -0.945, -0.665), 0.075, 0.050); box(lot.iron, F, [0, -0.905, -0.652], [0.100, 0.090, 0.076], 0.012); bar(w, C, V(-0.525, -0.66, -0.050), V(0.525, -0.66, -0.050), 0.050, 0.036); bar(w, F, V(0, -0.655, 0.085), V(0, -0.655, -0.595), 0.044, 0.030);
  // the shelf before it, and the paints on it
  box(w, F, [0, -0.030, 0.100], [1.09, 0.040, 0.265], 0.010); box(w, F, [0, -0.052, 0.222], [1.10, 0.098, 0.034], 0.012, { soft: 2 }); for (const s of [-1, 1]) box(w, F, [s * 0.530, -0.050, 0.095], [0.034, 0.09, 0.25], 0.010); box(w, F, [0, 0.004, 0.012], [1.0, 0.030, 0.026], 0.006);
  plate(lot.brass, slab(0.24, 0.080, 0.022), 0.010, { bevel: 0.003, m: at(F, 0, -0.052, 0.236) }); duckBoss(lot.brass, at(F, 0, -0.048, 0.247).scale(V(0.066, 0.066, 0.03)), 10); sprays(lot.trim, at(F, 0, -0.053, 0.246).scale(V(0.064, 0.064, 0.06)), 0.62);
  for (const s of [-1, 1]) bar(w, F, V(s * 0.47, -0.05, 0.19), V(s * 0.50, -0.33, 0.02), 0.040, 0.030);
  const p = at(F, -0.27, -0.010, 0.115, 0.10); box(lot.iron, p, [0, 0.014, 0], [0.34, 0.028, 0.17], 0.008); box(lot.enamel, p, [0, 0.024, 0], [0.322, 0.010, 0.154], 0.003, { id: E.IVORY }); for (let i = 0; i < 15; i++) box(lot.enamel, p, [((i % 5) - 2) * 0.061, 0.031, (Math.floor(i / 5) - 1) * 0.046], [0.050, 0.010, 0.036], 0.004, { id: E.PAINTS + i });
  const lid = tilt(p, 0, 0.028, -0.090, -1.22); box(lot.iron, lid, [0, 0.080, 0], [0.34, 0.16, 0.012], 0.005); box(lot.enamel, lid, [0, 0.080, 0.007], [0.318, 0.14, 0.006], 0.003, { id: E.IVORY });
  const dish = at(F, 0.03, -0.010, 0.120); lathe(lot.enamel, [[0.040, 0], [0.050, 0.004], [0.066, 0.022], [0.062, 0.024], [0.045, 0.010], [0, 0.008]], { seg: 30, flutes: [6, 0.006, 0.003, 0.025], id: E.IVORY, m: dish }); ball(lot.enamel, at(dish, 0.012, 0.009, 0.006).scale(V(0.026, 0.003, 0.021)), 10, E.PAINTS + 1);
  const pot = at(F, 0.20, -0.010, 0.085); lathe(lot.enamel, [[0.040, 0], [0.047, 0.006], [0.050, 0.05], [0.046, 0.105], [0.049, 0.112], [0.042, 0.112], [0.040, 0.02], [0, 0.018]], { seg: 24, id: E.CELADON, m: pot });
  for (const [a, l, id] of [[0.4, 0.30, E.BARK], [2.2, 0.27, E.SCARLET], [4.1, 0.32, E.TEAL], [5.4, 0.25, E.BARK]]) { const d = V(Math.cos(a) * 0.20, 1, Math.sin(a) * 0.20).normalize(), q = (t) => V(Math.cos(a) * -0.012, 0.02, Math.sin(a) * -0.012).addScaledVector(d, t); pipe(lot.enamel, [q(0), q(l * 0.7)], (t) => 0.0045 + 0.002 * t, { seg: 7, id, m: pot }); pipe(lot.trim, [q(l * 0.69), q(l * 0.80)], 0.0066, { seg: 8, m: pot }); pipe(lot.enamel, [q(l * 0.79), q(l * 0.88), q(l)], (t) => 0.0088 * (1 - t) ** 0.7 + 0.0006, { seg: 8, id: E.IRON, m: pot }); }
  const jar = at(F, 0.36, -0.010, 0.105); lathe(lot.vessel, [[0, 0.002], [0.040, 0.002], [0.047, 0.010], [0.049, 0.030], [0.049, 0.080], [0.040, 0.100], [0.036, 0.108], [0.042, 0.112], [0.042, 0.122], [0.038, 0.122]], { seg: 30, m: jar }); lathe(lot.vessel, [[0.0465, 0.012], [0.0465, 0.070], [0, 0.071]], { seg: 26, m: jar });
  // white blossom at its shoulder and its foot; foliage.js grows it: [where, the way it faces, size]
  lot.posies = [[-0.555, 0.735, 0.060], [-0.480, 0.815, 0.050], [-0.600, 0.635, 0.050], [-0.560, 0.545, 0.040], [0.585, 0.02, 0.052], [-0.605, -0.02, 0.046]].map(([x, y, size]) => [V(x, y, 0.012).applyMatrix4(C), V(x * 0.5, 0.35, 1).transformDirection(C), size]);
}

/** One field of hemp-leaf lattice, `w` by `h`: a six-pointed star in the middle and its halves at the sides. */
const hempLeaf = (() => {
  const seen = new Set(), out = [], half = 1; // in half-widths across, half-heights up
  const line = (a, b) => { // kept inside the field
    let [t0, t1] = [0, 1]; const d = b[0] - a[0];
    if (Math.abs(d) < 1e-6) { if (Math.abs(a[0]) > half + 1e-6) return; } else { const p = (-half - a[0]) / d, q = (half - a[0]) / d; t0 = Math.max(0, Math.min(p, q)); t1 = Math.min(1, Math.max(p, q)); if (t1 - t0 < 0.02) return; }
    const at = (t) => [a[0] + d * t, a[1] + (b[1] - a[1]) * t], ends = [at(t0), at(t1)], key = ends.map((e) => e.map((c) => c.toFixed(3)).join()).sort().join();
    if (!seen.has(key)) { seen.add(key); out.push(ends); }
  };
  for (const s of [-1, 1]) for (let k = -2; k <= 2; k++) for (const tri of [[[k, 0], [k + 1, 0], [k + 0.5, s]], [[k - 0.5, s], [k + 0.5, s], [k, 0]]]) {
    const c = [0, 1].map((n) => (tri[0][n] + tri[1][n] + tri[2][n]) / 3);
    tri.forEach((p, n) => { line(p, c); if (Math.abs(p[1] - tri[(n + 1) % 3][1]) > 0.5) line(p, tri[(n + 1) % 3]); });
  }
  return out;
})();
/** The ring a lantern is carried by, on its brass boss, with a green cord tied round it and two tassels over the edge; `far`: how far the edge is. */
function carryRing(lot, m, r, far) {
  lathe(lot.brass, [[0.052, 0], [0.056, 0.010], [0.046, 0.026], [0.020, 0.040], [0.015, 0.054], [0, 0.058]], { seg: 26, m });
  pipe(lot.brass, Array.from({ length: 22 }, (_, i) => V(Math.cos((i / 22) * TAU) * r, 0.054 + r + Math.sin((i / 22) * TAU) * r, 0)), r * 0.21, { seg: 10, closed: true, m });
  const cord = [lot.enamel, { id: E.MOSS }], knot = V(0.020, 0.024, 0.050);
  for (const s of [-1, 1]) { pipe(cord[0], Array.from({ length: 12 }, (_, i) => { const a = (i / 12) * TAU; return V(knot.x + s * (0.026 - Math.cos(a) * 0.026), knot.y + 0.012 + Math.sin(a) * 0.012 + s * 0.002, knot.z + 0.004 * Math.sin(a * 2)); }), 0.0052, { seg: 7, closed: true, m, ...cord[1] });
    const end = V(knot.x + s * 0.024 + 0.012, -0.016, far); pipe(cord[0], [knot, V(end.x * 0.8 + 0.004, 0.014, far * 0.645), V(end.x, 0.006, far - 0.010), end], 0.0050, { seg: 7, m, ...cord[1] }); tassel(cord[0], tilt(m, end.x, end.y + 0.004, end.z, Math.PI), 0.090, cord[1]); }
  ball(cord[0], at(m, knot.x, knot.y + 0.004, knot.z).scale(V(0.013, 0.012, 0.012)), 10, E.MOSS);
}
/** A floor lantern: paper in a cedar frame on four turned feet, hemp-leaf lattice above and below, the house's duck on two of its
 * sides, brass at its corners. */
export function andon(lot, x, y, z, yaw = 0, k = 1) {
  const m = place(x, y, z, yaw, k), w = lot.dim, W = 0.135, T = 0.795, fields = [0.200, 0.660], H = 0.074;
  for (const [s, h, b] of [[0.345, 0.052, 0.072], [0.312, 0.026, 0.110]]) block(w, [s, h, s], { m: at(m, 0, b, 0), r: 0.010 });
  block(lot.glow, [0.250, 0.645, 0.250], { m: at(m, 0, 0.445, 0), r: 0.004 }); stick(w, [0.236, 0.640, 0.236], at(m, 0, 0.445, 0)); // what is in it only throws the paper's shadow
  block(lot.glow, [0.270, 0.010, 0.270], { m: at(m, 0, T, 0), r: 0.002 }); lot.lamps.push([x, y + 0.43 * k, z, 1.0 * k]);
  for (let i = 0; i < 4; i++) {
    const f = m.clone().multiply(new THREE.Matrix4().makeRotationY((i * Math.PI) / 2)), slat = (a, b, l, wide, deep, h = lot.honey) => { const d = V(b[0] - a[0], b[1] - a[1], 0); stick(h, [d.length() + l, wide, deep], at(f, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, W - 0.002).multiply(new THREE.Matrix4().makeRotationZ(Math.atan2(d.y, d.x))), 5); };
    lathe(w, [[0, 0], [0.020, 0], [0.030, 0.014], [0.031, 0.030], [0.022, 0.050]], { seg: 14, m: at(f, W, 0, W) });
    box(w, f, [W, 0.445, W], [0.038, 0.660, 0.038], 0.006); box(w, f, [0, T, 0.152], [0.266, 0.050, 0.046], 0.008);
    for (const [cy, s, h] of [[0.072, 0.158, 0.064], [T, 0.156, 0.062]]) { box(lot.brass, f, [s, cy, s], [0.062, h, 0.062], 0.010); for (const [a, b] of [[s, s + 0.032], [s + 0.032, s]]) ball(lot.trim, at(f, a, cy, b).scale(V(0.009, 0.009, 0.009)), 7); }
    for (const t of [-0.045, 0.045]) box(w, f, [t, T + 0.010, 0], [0.012, 0.016, 0.28], 0.003);
    for (const c of fields) { for (const e of [-1, 1]) slat([-0.118, c + e * H], [0.118, c + e * H], 0, 0.013, 0.018); for (const [p, q] of hempLeaf) slat([p[0] * 0.118, c + p[1] * H], [q[0] * 0.118, c + q[1] * H], 0.002, 0.0062, 0.011); }
    for (const t of i % 2 ? [-0.042, 0.042] : [-0.094, 0.094]) slat([t, fields[0] + H], [t, fields[1] - H], 0, 0.009, 0.014);
    if (i % 2 === 0) mark(lot, f, 0, 0.440, 0.127, 0.104, 0.07);
  }
  box(w, m, [0, T + 0.020, 0], [0.118, 0.018, 0.118], 0.006); carryRing(lot, at(m, 0, T + 0.028, 0), 0.046, 0.186);
}

/** A lantern that floats: a paper box with a lattice roof on a turned hull, bound in brass, and the house's duck on its paper. The
 * water stands at y = 0. */
export function poolLantern(lot) {
  const w = lot.walnut, m = place(0, 0, 0), hull = [[0, -0.075], [0.10, -0.070], [0.165, -0.046], [0.205, -0.006], [0.216, 0.034], [0.201, 0.070], [0.165, 0.089], [0.10, 0.094], [0, 0.094]], TOP = 0.412;
  lathe(w, hull, { seg: 40, m });
  for (let i = 0; i < 4; i++) {
    const f = place(0, 0, 0, (i * Math.PI) / 2), corner = [0.152, TOP, 0.152];
    lathe(lot.brass, hull.slice(1, 8).map(([r, y]) => [r + 0.005, y + (y - 0.034) * 0.06]), { seg: 4, arcs: 0.19, m: f.clone().multiply(new THREE.Matrix4().makeRotationY(0.095)) });
    box(w, f, [0.124, 0.245, 0.124], [0.036, 0.320, 0.036], 0.006);
    for (const [y, h, d] of [[0.106, 0.026, 0.030], [0.146, 0.012, 0.018], [0.338, 0.012, 0.018]]) box(w, f, [0, y, 0.124], [0.225, h, d], 0.004);
    box(w, f, [0, TOP, 0.150], [0.262, 0.046, 0.044], 0.008);
    for (const x of [-0.044, 0.044]) box(w, f, [x, TOP + 0.010, 0], [0.012, 0.016, 0.27], 0.003);
    box(lot.brass, f, corner, [0.066, 0.064, 0.066], 0.012); for (const [x, z] of [[0.152, 0.186], [0.186, 0.152]]) ball(lot.brass, at(f, x, TOP, z).scale(V(0.010, 0.010, 0.010)), 8);
  }
  block(lot.glow, [0.222, 0.29, 0.222], { m: at(m, 0, 0.245, 0), r: 0.004 }); block(lot.glow, [0.262, 0.008, 0.262], { m: at(m, 0, TOP, 0), r: 0.002 });
  mark(lot, m, 0, 0.250, 0.1125, 0.058, 0.10);
  box(w, m, [0, TOP + 0.020, 0], [0.118, 0.018, 0.118], 0.006);
  carryRing(lot, at(m, 0, TOP + 0.028, 0), 0.040, 0.186);
}
/** The mounting of the duck's picture, `W` by `H` round `m`: green brocade, a walnut rod above and a roller below in brass caps, two
 * gold straps, and the cord it hangs by. */
function scroll(lot, m, W, H) {
  const e = 0.085, x = W / 2 + e, top = H / 2 + e + 0.05, low = -H / 2 - e - 0.03;
  box(lot.brocade, m, [0, 0.01, -0.016], [2 * x, top - low, 0.012], 0.004);
  for (const s of [-1, 1]) { box(lot.brocade, m, [s * (W / 2 + e / 2 + 0.006), 0.01, -0.002], [e - 0.012, top - low, 0.016], 0.006); box(lot.trim, m, [s * (W / 2 + 0.003), 0, 0.003], [0.012, H + 0.02, 0.008], 0.003); box(lot.trim, m, [0, s * (H / 2 + 0.004), 0.003], [W + 0.02, 0.012, 0.008], 0.003);
    box(lot.brocade, m, [0, s > 0 ? (H / 2 + top) / 2 : (-H / 2 + low) / 2, -0.002], [2 * x - 0.02, s > 0 ? top - H / 2 - 0.01 : -H / 2 - low - 0.01, 0.016], 0.006); }
  const rod = (h, y, r) => pipe(h, [V(-x - 0.05, y, 0.012), V(x + 0.05, y, 0.012)], r, { seg: 20, m });
  rod(lot.walnut, top + 0.012, 0.030); rod(lot.brocade, low - 0.018, 0.040);
  for (const [y, r] of [[top + 0.012, 0.030], [low - 0.018, 0.040]]) for (const s of [-1, 1]) lathe(lot.brass, [[r, 0], [r + 0.012, 0.004], [r + 0.012, 0.030], [r + 0.004, 0.036], [r + 0.008, 0.050], [r + 0.006, 0.066], [r - 0.010, 0.076], [0, 0.078]], { seg: 24, m: at(m, s * (x + 0.03), y, 0.012).multiply(new THREE.Matrix4().makeRotationZ(-s * Math.PI / 2)) });
  for (const s of [-1, 1]) { const q = at(m, s * W * 0.30, top - 0.055, 0); box(lot.brass, q, [0, 0, 0.012], [0.062, 0.20, 0.008], 0.003); lathe(lot.brass, [[0.033, -0.031], [0.037, -0.031], [0.037, 0.031], [0.033, 0.031]], { seg: 22, m: at(q, 0, 0.067, 0.012).multiply(new THREE.Matrix4().makeRotationZ(Math.PI / 2)) }); }
  const peak = V(0, top + 0.30, 0.006); for (const s of [-1, 1]) pipe(lot.straw, [V(s * W * 0.40, top + 0.035, 0.012), V(s * W * 0.2, top + 0.165, 0.010), peak], 0.0075, { seg: 8, m });
  lathe(lot.brass, [[0.012, 0], [0.012, 0.04], [0.026, 0.044], [0.024, 0.054], [0, 0.058]], { seg: 16, m: at(m, peak.x, peak.y, -0.03).multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2)) });
}
/** The tub outside, under its spout: where its water lies and where the spring falls. */
const TUB = { x: -10.30, z: -10.78, r: 0.98, high: 0.80 };

/** Furnishes the lot. Returns { meshes, spring }: what needs a mesh of its own, and the spring's [from, to, tub]. */
export function furnishInterior(lot) {
  mats(lot); shelf(lot); daisAndDesk(lot);
  teaTable(lot, place(-14.70, MATS, -3.20, WEST), [2.30, 0.44, 1.02]); for (const z of [-4.05, -2.40]) { zaisu(lot, place(-13.62, MATS, z, -WEST + (z + 3.2) * 0.12, 1.12)); zabuton(lot, place(-15.66, MATS + 0.036, z, WEST), 0.62, 0.60); }
  wallConsole(lot, place(-17.055, 2.02, -6.15, WEST, 1.5), 'light'); wallConsole(lot, place(-17.055, 2.02, -7.82, WEST, 1.5), 'ducks');
  const dial = radio(lot, place(-14.66, MATS + 0.44, -2.42, WEST - 0.12, 1.45)), face = new THREE.Mesh(new THREE.PlaneGeometry(...dial.size), dialFace()); face.name = 'Interior_Dial'; face.applyMatrix4(dial.m); face.userData.level = true;
  bonsai(lot, place(-16.62, 0.720, -1.98, WEST, 1.85)); andon(lot, -16.62, 0.720, -4.50, 0.2, 0.62);
  const b = place(-16.60, 0.720, -3.20); tub(lot, b, 0.37, 0.285, { foot: 0, staves: 16 }); zabuton(lot, place(-16.62, 0.742, -3.20, WEST), 0.80, 0.80);
  yuzu(lot, b, 0.262, 0.33, [[0.5, 0.78, 0.050], [2.4, 0.80, 0.046], [4.4, 0.74, 0.052]]);
  teaTable(lot, place(-10.02, 0.44, -2.35, WEST), [1.34, 0.36, 0.80]);
  for (const x of [-1.8, 11.2]) gardenBench(lot, place(x, 0, -9.95));
  easel(lot); stool(lot, place(2.02, 0, 6.07, 0.3)); scroll(lot, place(-17.03, 2.07, -3.20, WEST), 1.24, 1.78);
  const m = place(TUB.x, 0, TUB.z), y = TUB.high - 0.105; tub(lot, m, TUB.r, TUB.high, { brand: 0.95 });
  yuzu(lot, m, y, TUB.r - 0.10, [[0.3, 0.55, 0.066], [1.25, 0.80, 0.060], [2.3, 0.50, 0.070], [3.3, 0.78, 0.062], [4.05, 0.40, 0.058], [5.6, 0.82, 0.068]]);
  hung(lot, at(m, 0, TUB.high, 0).multiply(new THREE.Matrix4().makeRotationY(-1.65)).multiply(place(TUB.r - 0.028, 0.006, 0)), 0.42, 0.16, 0.36, 0.055);
  const s = place(TUB.x - 1.24, 0, TUB.z - 0.62, -0.46), mouth = spout(lot, s, 1.12, 0.80).applyMatrix4(s), dir = V(1, 0, 0).applyMatrix4(new THREE.Matrix4().extractRotation(s));
  const box3 = (name, size, x, yy, z) => { const o = new THREE.Mesh(new THREE.BoxGeometry(...size).translate(x, yy, z), new THREE.MeshBasicNodeMaterial({ visible: false })); o.name = name; o.userData.level = true; return o; };
  return { spring: { from: mouth, to: mouth.clone().addScaledVector(dir, 0.17).setY(y), tub: [TUB.x, y, TUB.z, TUB.r - 0.045] },
    meshes: [face, box3('UI_Control_BrightnessDial', [0.2, 1.05, 1.42], -16.96, 2.02, -6.15), box3('UI_Control_DuckCapSlider', [0.2, 1.05, 1.42], -16.96, 2.02, -7.82), box3('UI_Control_RadioConsole', [0.42, 0.62, 0.72], -14.66, MATS + 0.72, -2.42)] };
}
