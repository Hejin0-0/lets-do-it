// The fishing pier off the lower terrace: cedar planks on piles in the sea, railed and capped in brass like the bath house.
import * as THREE from 'three/webgpu';
import { V, TAU, own, place, along, block, lathe, pipe, stick } from './shapes.js';
import { LOWER, lantern } from './grounds.js';

const X = -3.80, HALF = 1.30, TOP = -1.40, Z0 = 19.05, Z1 = 22.64, ROWS = [20.04, 21.25, 22.46];
/** Where a click means the pier. */
export const PIER_BOX = { at: [X, TOP + 0.35, (Z0 + Z1) / 2], size: [2 * HALF, 0.9, Z1 - Z0] };
/** Where its timbers go into the sea: [x, z, radius, how much x changes with each metre up]. */
export const PILES = [-1, 1].flatMap((s) => [...ROWS.flatMap((z) => [[X + s * 1.226, z, 0.12, -s * 0.024], [X + s * 0.748, z, 0.055, -s * 0.819]]), ...ROWS.slice(0, 2).map((z) => [X + s * 1.264, z + 0.262, 0.055, -s * 0.028])]);
const vary = (k, n) => own(k * 7 + n) - 0.5;

export function raisePier(lot) {
  const n = 24, deep = (Z1 - Z0) / n, nail = (x, z) => lathe(lot.trim, [[0.011, 0], [0.009, 0.004], [0, 0.005]], { seg: 12, m: place(x, TOP, z) });
  for (let i = 0; i < n; i++) { // planks, each laid by hand
    const z = Z0 + (i + 0.5) * deep;
    block(lot.wood, [2 * HALF + 0.10 + vary(i, 1) * 0.05, 0.046, deep - 0.009], { m: place(X + vary(i, 2) * 0.03, TOP - 0.024 + vary(i, 3) * 0.004, z, vary(i, 4) * 0.004), r: 0.006 });
    for (const x of [-1.06, 0, 1.06]) for (const s of [-1, 1]) nail(X + x + vary(i, 5) * 0.01, z + s * deep * 0.26);
  }
  for (const x of [-1.06, 0, 1.06]) block(lot.wood, [0.12, 0.18, Z1 - Z0 - 0.06], { m: place(X + x, TOP - 0.140, (Z0 + Z1) / 2), r: 0.01 });
  for (const s of [-1, 1]) block(lot.wood, [0.035, 0.16, Z1 - Z0 + 0.02], { m: place(X + s * (HALF + 0.085), TOP - 0.070, (Z0 + Z1) / 2), r: 0.008 });
  block(lot.wood, [2 * HALF + 0.2, 0.16, 0.035], { m: place(X, TOP - 0.070, Z1 + 0.018), r: 0.008 });
  ROWS.forEach((z, k) => {
    block(lot.dim, [2 * HALF + 0.42, 0.20, 0.16], { m: place(X, TOP - 0.330, z), r: 0.014 });
    for (const s of [-1, 1]) {
      const x = X + s * 1.19, high = TOP + 0.90;
      pipe(lot.dim, [V(x + s * 0.10, -5.7, z), V(x, TOP - 0.05, z)], 0.115, { seg: 18 }); // the pile, battered outward
      pipe(lot.wood, [V(x, TOP - 0.06, z), V(x, TOP + 0.4, z), V(x, high, z)], 0.075, { seg: 18 });
      lathe(lot.brass, [[0.080, -0.004], [0.105, 0], [0.105, 0.012], [0.086, 0.028], [0.084, 0.10], [0.078, 0.105]], { seg: 22, m: place(x, TOP, z) });
      lathe(lot.dark, [[0.117, 0], [0.127, 0.004], [0.127, 0.056], [0.117, 0.06]], { seg: 22, m: place(x, TOP - 0.50, z) });
      lathe(lot.brass, [[0.077, -0.09], [0.088, -0.085], [0.088, 0], [0.100, 0.006], [0.100, 0.024], [0.070, 0.036], [0.030, 0.046]], { seg: 22, m: place(x, high, z) });
      if (k === 2 && s > 0) lantern(lot, x, high + 0.03, z, { size: 0.50, power: 0.5 });
      else lathe(lot.brass, [[0.024, 0.040], [0.030, 0.060], [0.052, 0.082], [0.060, 0.112], [0.052, 0.142], [0.026, 0.164], [0, 0.170]], { seg: 20, m: place(x, high, z) });
    }
    for (const s of [-1, 1]) pipe(lot.dim, [V(X + s * 1.24, -4.75, z), V(X - s * 1.16, TOP - 0.42, z)], 0.048, { seg: 10 });
  });
  for (const s of [-1, 1]) {
    const x = X + s * 1.19, a = ROWS[0], b = ROWS[2];
    for (const [i, j] of [[0, 1], [1, 2]]) pipe(lot.dim, [V(x + s * 0.09, -4.7, ROWS[i]), V(x + s * 0.01, TOP - 0.44, ROWS[j])], 0.048, { seg: 10 });
    block(lot.wood, [0.105, 0.052, b - a], { m: place(x, TOP + 0.745, (a + b) / 2), r: 0.022 });
    block(lot.wood, [0.046, 0.058, b - a], { m: place(x, TOP + 0.300, (a + b) / 2), r: 0.010 });
    // a braced lattice between the rails
    const m = 8, w = (b - a) / m; for (let i = 0; i < m; i++) for (const e of [-1, 1]) stick(lot.wood, [0.020, 0.024, Math.hypot(w, 0.40)], place(x, TOP + 0.522, a + (i + 0.5) * w).multiply(new THREE.Matrix4().makeRotationX(e * Math.atan2(0.40, w))));
  }
  // a mooring line made fast to the seaward post
  const coil = Array.from({ length: 6 * 14 + 1 }, (_, i) => { const a = (i / 14) * TAU; return V(X - 1.19 + Math.cos(a) * 0.094, TOP + 0.13 + (i / 14) * 0.027, ROWS[2] + Math.sin(a) * 0.094); });
  pipe(lot.straw, coil, 0.0145, { seg: 7 });
  // a cleat at the deck's edge
  { const x = X - 1.18, z = 21.72, y = TOP + 0.062;
    block(lot.brass, [0.062, 0.010, 0.17], { m: place(x, TOP + 0.005, z), r: 0.004 });
    for (const e of [-1, 1]) lathe(lot.brass, [[0.022, 0.008], [0.014, 0.022], [0.012, 0.045], [0.016, 0.062]], { seg: 16, m: place(x, TOP, z + e * 0.038) });
    pipe(lot.brass, Array.from({ length: 13 }, (_, i) => V(x, y + 0.016 * Math.abs(i / 6 - 1) ** 2.5, z + (i / 6 - 1) * 0.135)), (f) => 0.019 - 0.010 * Math.abs(2 * f - 1) ** 1.6, { seg: 14 }); }
  // the rod's rest: a turned post with a brass fork, in which the pins of its holder lie (tackle.js)
  { const at = (y) => place(X, TOP + y, 22.42), arm = [[-0.060, 0.352], [-0.060, 0.300], [-0.050, 0.262], [-0.026, 0.240], [0, 0.234], [0.026, 0.240], [0.050, 0.262], [0.060, 0.300], [0.060, 0.352]];
    block(lot.walnut, [0.30, 0.026, 0.30], { m: at(0.013), r: 0.008, soft: 2 }); block(lot.walnut, [0.23, 0.022, 0.23], { m: at(0.037), r: 0.009, soft: 2 });
    for (const x of [-1, 1]) for (const z of [-1, 1]) lathe(lot.brass, [[0.011, 0.026], [0.010, 0.029], [0.006, 0.031], [0, 0.0315]], { seg: 14, m: place(X + x * 0.132, TOP, 22.42 + z * 0.132) });
    lathe(lot.brass, [[0.066, 0.048], [0.068, 0.052], [0.064, 0.060], [0.050, 0.066], [0.044, 0.074]], { seg: 32, m: at(0) });
    lathe(lot.walnut, [[0.042, 0.070], [0.040, 0.084], [0.031, 0.096], [0.029, 0.112], [0.036, 0.138], [0.039, 0.158], [0.034, 0.178], [0.027, 0.190], [0.027, 0.200]], { seg: 32, m: at(0) });
    lathe(lot.brass, [[0.027, 0.196], [0.033, 0.198], [0.034, 0.204], [0.030, 0.210], [0.022, 0.216], [0.018, 0.230], [0.014, 0.238]], { seg: 28, m: at(0) });
    pipe(lot.brass, arm.map(([x, y]) => V(X + x, TOP + y, 22.42)), (f) => 0.0085 + 0.003 * Math.sin(f * Math.PI), { seg: 14 });
    for (const e of [-1, 1]) lathe(lot.brass, [[0, -0.0105], [0.0165, -0.010], [0.0180, -0.007], [0.0180, 0.007], [0.0165, 0.010], [0.0100, 0.0115], [0.0085, 0.016], [0, 0.018]], { seg: 26, m: along(V(X + e * 0.060, TOP + 0.360, 22.42), V(e, 0, 0)) }); }
  // four steps up from the terrace, between two strings
  const rise = (TOP - LOWER) / 4, run = 0.285;
  for (let i = 0; i < 3; i++) { const y = LOWER + rise * (i + 1), z = Z0 - run * (3 - i) + run / 2; block(lot.wood, [2.16, 0.05, run + 0.03], { m: place(X, y - 0.025, z), r: 0.012 }); block(lot.wood, [2.10, rise - 0.05, 0.025], { m: place(X, y - 0.05 - (rise - 0.05) / 2, z - run / 2 + 0.03), r: 0.004 }); }
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) block(lot.wood, [0.06, rise * (i + 1), run + 0.002], { m: place(X + s * 1.11, LOWER + (rise * (i + 1)) / 2, Z0 - run * (3 - i) + run / 2), r: 0.006 });
}
