// Pool Jelly — the still scenery, after the user's plan. The architecture (tools/resort/buildings.py: the back wall and its
// covered colonnade of bulging columns under a straight lintel, a roof over the walk, the arches under it being props;
// the left wall pierced with round windows) is drawn by the props layer, where the lamps light it by night. Part 0
// (buildStill): what grows in the wavy planters; and the
// hourglass, a part of its own. The things for people and the island's dressing are models made in Blender (props.js).
import { A, MAT } from '@lid/diorama/parts.js';
import { P } from './layout.js';

const T = P.TER;
const k = (v) => v * P.K;   // a place on the plan (layout.js: K), drawn on the 2.6 block
/** The colonnade along the back: its columns' x, their z, the lintel's underside (the props' arches stand between them). */
export const COLONNADE = { xs: Array.from({ length: 9 }, (_, i) => k(-2.24 + 0.56 * i)), z: P.COLS + 0.12, lintel: P.PORCH + 1.35 };

export const HOLES = [];   // round windows through the left wall [z, y, r]: none, since the duck mural's sky has the whole of it (buildings.py cuts them)

/** Whether the left wall, the back wall or the walk's roof stands between two places ([x, y, z]; the round windows count as wall). */
export function walled(a, b) {
  const cut = (k, v) => { const t = (v - a[k]) / (b[k] - a[k]); return t > 0 && t < 1 ? a.map((q, i) => q + (b[i] - q) * t) : null; };
  const roof = COLONNADE.lintel + 0.4, left = cut(0, P.WALL_L), back = cut(2, P.WALL_B), top = cut(1, roof), inside = (x) => Math.abs(x) < P.HALF;
  return !!(left && left[1] < T + 1.66 && left[2] < P.FRONT && left[2] > -P.HALF || back && back[1] < roof && inside(back[0]) || top && top[2] < COLONNADE.z + 0.19 && top[2] > -P.HALF && inside(top[0]));
}

export function buildStill(B, rand) {
  const R = rand;
  // ----- the planters: small flowers in their grass (the curbs, the pools, the slide and the ladder: tools/resort/water.py) -----
  const [z0, z1] = P.PLANTER;
  for (const side of [-1, 1]) {
    const edge = (z) => P.planterEdge(side, z), out = side * k(2.5);
    for (let n = 0; n < 90; n++) {
      const z = z0 + 0.05 + R() * (z1 - z0 - 0.1), x = side < 0 ? out + 0.02 + R() * (edge(z) - out - 0.06) : edge(z) + 0.04 + R() * (out - edge(z) - 0.04);
      if (n % 3) continue;
      // a daisy: seven petals round a yellow button, leaning its own way on a thin stem
      const y = T + 0.105 + 0.03 * R(), s = 0.85 + 0.4 * R();
      B.mat(MAT.MATTE).at(A.mul(A.t(x, y, z), A.ry(R() * 6.3), A.rx(0.45 * R()), A.s(s)), () => {
        B.col('#5f9a35').lathe([[0.0022, -0.09], [0.0018, -0.002]], 5);
        B.col(['#fdfaf0', '#f7b9cf', '#fdfaf0'][n % 9 / 3 | 0]);
        for (let i = 0; i < 7; i++) B.at(A.mul(A.ry(i * Math.PI * 2 / 7), A.t(0.0165, 0.001, 0), A.rz(0.18)), () => B.ball(0.0125, 0.0022, 0.0062, 1));
        B.col('#f4b628').at(A.t(0, 0.003, 0), () => B.ball(0.0078, 0.0050, 0.0078, 1));
      });
    }
  }
  // ----- what the wind has brought down: the bougainvillea's bracts below each of its mounds, thinning out over the paving, and a dry leaf here and there -----
  const fallen = (x, z, len, wide, colour) => {
    if (Math.abs(P.terrainH(x, z) - T) > 0.01) return;
    const curl = 0.10 + 0.22 * R();
    B.mat(MAT.MATTE).col(colour).at(A.mul(A.t(x, T + 0.0015, z), A.ry(R() * 6.3), A.rz(0.10 * (R() - 0.5))), () => {   // folded a little along its rib, its sides and its tip up off the ground
      const rib = [[-len, 0.003, 0], [-0.3 * len, 0.0005, 0], [0.4 * len, 0.0005, 0], [len, 0.5 * curl * len, 0]], side = [0.12, 0.92, 0.80, 0.06];
      for (let i = 0; i < 3; i++) for (const s of [1, -1]) {
        const at = (j) => [rib[j][0], rib[j][1] + curl * wide * side[j], s * wide * side[j]];
        if (s > 0) B.quad(rib[i], at(i), at(i + 1), rib[i + 1]); else B.quad(rib[i], rib[i + 1], at(i + 1), at(i));
      }
    });
  };
  const BRACT = ['#d8327e', '#c21f66', '#e65a98', '#b4467a'], DRY = ['#a9793a', '#8c5a2c', '#b9973f'], face = COLONNADE.z + 0.22;
  for (const [mx, n] of [[-3.65, 24], [-2.95, 30], [-2.3, 18], [2.35, 18], [3.0, 30], [3.7, 24]]) for (let i = 0; i < n; i++) fallen(mx + (R() + R() - 1) * 0.55, face + 0.04 + 0.75 * R() * R(), 0.013 + 0.005 * R(), 0.010 + 0.003 * R(), BRACT[Math.floor(R() * 4)]);
  for (let i = 0; i < 26; i++) fallen((R() * 2 - 1) * 4.6, face + 0.1 + R() * 0.7, 0.020 + 0.012 * R(), 0.007 + 0.003 * R(), DRY[Math.floor(R() * 3)]);
}

// ----- the hourglass's sand, a part of its own (its frame and glass are props.js's; 0.5 tall, its neck at 0.25) -----
/** The sand left in the top bulb, from the neck (the origin) up; scaled down toward the neck as it runs out. */
export function buildSandTop(B) { B.col('#f0a62a').mat(MAT.MATTE).lathe([[0.0, 0.004], [0.010, 0.004], [0.017, 0.016], [0.037, 0.038], [0.055, 0.056], [0.070, 0.076], [0.083, 0.100], [0.076, 0.0995], [0.045, 0.093], [0.018, 0.083], [0.0, 0.078]], 28); }
/** The heap in the bottom bulb, from its floor (the origin) up; scaled up from nothing as the sand comes down. */
export function buildSandHeap(B) { B.col('#f0a62a').mat(MAT.MATTE).lathe([[0.0, 0.0], [0.074, 0.001], [0.083, 0.014], [0.088, 0.034], [0.081, 0.048], [0.062, 0.067], [0.040, 0.090], [0.020, 0.111], [0.008, 0.122], [0.0, 0.125]], 28); }
