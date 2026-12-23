// The garden's hard goods and its planting plan: stone lanterns, terracotta and pale pots, hanging baskets, the hearth's
// timber kerb with benches round it, paper lamps, tree pits. foliage.js grows the plants where PLAN and the lists say.
// Drawn from their reference sheets.
import * as THREE from 'three/webgpu';
import { V, TAU, nextId, heap, pour, place, eased, way, arc, course, lathe, block, stick, bendPart, pipe, ball, duckBoss, duckOutline, sprays, boulder } from './shapes.js';
import { LOWER } from './grounds.js';
import { GREENS, bankTop } from './shore.js';
import { HEARTH, raiseHearth } from './hearth.js';
import { andon } from './interior.js';

const turn = (m, dx, dy, dz) => m.clone().multiply(new THREE.Matrix4().makeTranslation(dx, dy, dz));

/** What grows where. Maples: foot, the middle of the crown, the crown's size, how many leaves. Greens likewise, on the bank
 * behind the walls. Potted monsteras: [x, y, z, size]. Orchids: the same, in pale bowls. Vines: how far along an edge
 * (`sea`: the lower balustrade, by x; `wall`: the retaining wall, by x) and how wide they hang. */
export const PLAN = {
  maples: [
    { foot: [-15.2, 0, -11.55], crown: [-16.1, 7.6, -13.1], size: 1.58, leaves: 11500, pit: 0.72 },
    { foot: [-8.35, 0, -10.6], crown: [-8.4, 7.5, -12.4], size: 1.42, leaves: 10100, pit: 0.85 },
    { foot: [-17.0, 0, 5.25], crown: [-18.1, 4.2, 6.7], size: 1.02, leaves: 7000, pit: 0.70 },
    { foot: [-5.5, LOWER, 8.55], crown: [-5.35, -0.35, 8.95], size: 0.52, leaves: 3600 },
    { foot: [15.55, 0, 4.55], crown: [17.0, 4.2, 5.3], size: 1.12, leaves: 7700, pit: 0.75 },
    { foot: [12.7, -2.95, 18.35], crown: [13.1, -0.85, 18.7], size: 0.62, leaves: 3800, rock: 1.25 },
  ],
  greens: [
    { crown: [-23.2, 5.0, -11.8], size: 1.70, leaves: 7700 },
    { crown: [-12.6, 8.2, -18.6], size: 1.95, leaves: 8800 },
    { crown: [-3.2, 6.6, -17.4], size: 1.80, leaves: 8400 },
    { crown: [5.6, 8.0, -18.0], size: 2.00, leaves: 8800 },
    { crown: [14.2, 7.2, -17.4], size: 1.90, leaves: 8600 },
    { crown: [21.8, 6.2, -9.4], size: 1.85, leaves: 8400 },
    { crown: [22.6, 3.6, 0.2], size: 1.25, leaves: 5300 },
  ].map((t, i) => ({ ...t, foot: [GREENS[i][0], bankTop(...GREENS[i]) - 0.1, GREENS[i][1]] })),
  monsteras: [[-12.55, LOWER, 14.75, 1.05], [12.3, LOWER, 14.4, 1.05], [6.75, 0, 7.0, 1], [-6.3, 0, 5.9, 0.92], [16.25, 0, -1.9, 1], [15.6, 0, -11.0, 1], [-5.9, 0, -12.0, 0.9], [4.2, LOWER, 17.75, 0.8]],
  orchids: [[-6.15, 0, 3.55, 1], [-2.55, 0, 4.92, 1.1], [8.9, 0, 5.05, 1.1], [-10.0, 0.44, 2.95, 0.85], [-16.7, 0.44, 3.12, 0.9], [13.85, 0, 5.4, 1.1], [-8.35, 0, -2.9, 1], [-3.05, 0, -9.95, 1], [8.7, 0, -10.2, 1], [15.0, 0, -7.6, 1], [-12.9, LOWER, 10.0, 0.9]],
  // round bushes with white flowers: [x, y, z, radius]
  shrubs: [[-17.35, 0, 4.15, 0.42], [-15.95, 0.02, 4.0, 0.30], [-12.55, 0, 4.0, 0.33], [-9.0, 0, 2.7, 0.34], [-9.0, 0, 0.4, 0.30], [-6.9, 0, -12.2, 0.45], [-1.0, 0, -12.2, 0.42], [2.2, 0, -12.25, 0.36], [7.0, 0, -12.2, 0.44], [11.2, 0, -12.2, 0.40], [16.4, 0, -7.6, 0.42], [16.5, 0, 1.6, 0.40], [-13.75, LOWER, 9.75, 0.36], [13.65, LOWER, 10.5, 0.42], [9.55, LOWER, 8.3, 0.40], [-8.95, LOWER, 8.2, 0.36]],
  blooms: [[-4.55, 10.05], [-3.0, 17.35], [3.6, 16.95], [5.1, 10.9], [-5.0, 13.2], [6.6, 8.7], [-7.4, 9.0], [1.4, 18.35]], // white orchids in the lower bed
  lanterns: [[-7.15, LOWER, 9.65, 0.2], [3.15, LOWER, 9.05, -0.3], [-8.1, 0, 3.15, 0.5], [-7.35, 0, -9.75, 0.1], [-11.0, 0, -11.6, 0.9], [13.1, 0, 6.45, 0.4]],
  sea: [[-13.6, 1.5], [-10.4, 1.3], [-7.0, 1.4], [-1.6, 1.6], [2.2, 1.7], [5.6, 1.5], [8.6, 1.4], [11.4, 1.5], [13.9, 1.4]],
  wall: [[-9.1, 1.3], [-6.9, 1.7], [-4.2, 1.3], [0.7, 1.3], [2.9, 1.6], [5.6, 1.4], [8.3, 1.5], [-13.15, 0.7], [-15.9, 1.1], [13.6, 1.2], [15.6, 1.3]],
};

/** Presses a round turning into a six-sided one with worn corners; `lift` raises its corners, as an eave's. */
const six = (lift = 0, R = 1) => (x, y, z) => {
  const a = Math.atan2(z, x), r = Math.hypot(x, z); let q = 0; for (let k = 0; k < 3; k++) q += Math.abs(Math.cos(a - (k * Math.PI) / 3)) ** 15;
  const k = q ** (-1 / 15), corner = Math.max(0, (k - 1) / 0.095); return [x * k, y + lift * corner ** 2 * (r / R) ** 4, z * k];
};

/** A stone lantern as tall as a person: a six-sided foot, a waisted shaft, a lit chamber behind a lattice, a swept roof. */
export function stoneLantern(lot, x, y, z, yaw = 0, k = 1) {
  const m = place(x, y, z, yaw, k), stone = (P, lift, R) => { const part = heap(); lathe(part, P, { seg: 48 }); pour(lot.rock, bendPart(part, six(lift, R)), m); };
  stone([[0, 0], [0.400, 0], [0.415, 0.02], [0.412, 0.135], [0.385, 0.160], [0.325, 0.166], [0, 0.166]]);
  stone([[0, 0.166], [0.315, 0.166], [0.322, 0.18], [0.316, 0.225], [0.262, 0.262], [0.218, 0.285], [0.186, 0.36], [0.158, 0.50], [0.146, 0.64], [0.150, 0.76], [0.172, 0.85], [0.196, 0.885], [0.196, 0.905], [0, 0.905]]);
  stone([[0, 0.905], [0.185, 0.905], [0.225, 0.935], [0.300, 0.985], [0.318, 1.0], [0.318, 1.045], [0.300, 1.062], [0.255, 1.066], [0.250, 1.090], [0, 1.090]]);
  lathe(lot.glow, [[0.192, 1.085], [0.192, 1.405]], { seg: 24, m }); lot.lamps.push([x, y + 1.24 * k, z, 1.1 * k]);
  for (let i = 0; i < 6; i++) {
    const a = ((i + 0.5) / 6) * TAU, p = turn(m, 0, 0, 0).multiply(new THREE.Matrix4().makeRotationY(-a)); block(lot.rock, [0.062, 0.32, 0.075], { m: turn(p, 0.243, 1.245, 0), r: 0.010 });
    // a brass lattice of crossing arcs between the posts
    const f = turn(m, 0, 0, 0).multiply(new THREE.Matrix4().makeRotationY(-(i / 6) * TAU)); f.multiply(new THREE.Matrix4().makeBasis(V(0, 0, 1), V(0, 1, 0), V(-1, 0, 0)));
    for (const s of [-1, 1]) for (const e of [-1, 1]) pipe(lot.trim, Array.from({ length: 6 }, (_, j) => { const t = (j / 5) * (Math.PI / 2); return V(s * (0.012 + 0.078 * Math.cos(t)), 1.245 + e * 0.135 * Math.sin(t), -0.212); }), 0.0055, { seg: 4, m: f, id: 7 });
    for (const h of [1.105, 1.385]) stick(lot.brass, [0.19, 0.016, 0.016], turn(f, 0, h, -0.212), 7);
  }
  stone([[0, 1.400], [0.262, 1.400], [0.285, 1.415], [0.300, 1.440], [0.430, 1.452], [0.470, 1.468], [0.478, 1.505], [0.455, 1.530], [0.330, 1.572], [0.225, 1.640], [0.150, 1.725], [0.118, 1.780], [0.112, 1.800], [0, 1.800]], 0.075, 0.47);
  lathe(lot.brass, [[0.098, 1.795], [0.110, 1.800], [0.112, 1.820], [0.095, 1.828]], { seg: 24, m });
  lathe(lot.rock, [[0.085, 1.822], [0.105, 1.836], [0.100, 1.856], [0.066, 1.870], [0.090, 1.892], [0.112, 1.930], [0.108, 1.972], [0.070, 2.010], [0.030, 2.036], [0, 2.052]], { seg: 24, m });
}

/** A terracotta pot (0.84 m tall at size 1): a rolled rim, a gilt duck between laurels on its belly, and round its foot an
 * arcade in gilt with green tiles set back under the arches. */
export function clayPot(lot, x, y, z, k = 1, yaw = 0) {
  const m = place(x, y, z, yaw, k), LOW = 0.150, HIGH = 0.362, ARCHES = 10, wide = TAU / ARCHES;
  const wall = [[0.272, 0.098], [0.300, 0.112], [0.345, LOW], [0.374, 0.200], [0.397, 0.260], [0.411, 0.315], [0.418, HIGH], [0.422, 0.420], [0.420, 0.480], [0.413, 0.540], [0.402, 0.595], [0.388, 0.640]];
  const R = (h) => { let i = 0; while (i < wall.length - 2 && wall[i + 1][1] < h) i++; const [a, u] = wall[i], [b, v] = wall[i + 1]; return a + (b - a) * ((h - u) / (v - u)); }, on = (a, h, out = 0) => V(Math.cos(a) * (R(h) + out), h, Math.sin(a) * (R(h) + out));
  lathe(lot.clay, [[0, 0], [0.272, 0], [0.292, 0.008], [0.300, 0.035], [0.294, 0.070], [0.277, 0.088], ...wall, [0.400, 0.652], [0.430, 0.668], [0.449, 0.700], [0.453, 0.740], [0.444, 0.785], [0.420, 0.822], [0.388, 0.840], [0.358, 0.832], [0.342, 0.805], [0.338, 0.74]], { seg: 72, m });
  for (const h of [LOW, HIGH]) lathe(lot.brass, [[R(h) - 0.004, h - 0.013], [R(h) + 0.009, h - 0.010], [R(h) + 0.014, h], [R(h) + 0.009, h + 0.010], [R(h) - 0.004, h + 0.013]], { seg: 72, m });
  for (let i = 0; i < ARCHES; i++) {
    const c = i * wide, half = wide / 2 - 0.014, foot = LOW + 0.008, spring = foot + 0.050, top = HIGH - 0.018, id = nextId(), rise = (t) => (Math.abs(t) >= 1 ? 0 : Math.sqrt(1 - t * t)); // a stilted arch: t runs from -1 to 1 across it
    pipe(lot.brass, [V(-1, foot), V(-1, (foot + spring) / 2), ...Array.from({ length: 15 }, (_, j) => { const a = Math.PI * (1 - j / 14); return V(Math.cos(a), spring + Math.sin(a) * (top - spring)); }), V(1, (foot + spring) / 2), V(1, foot)].map((p) => on(c + p.x * half, p.y, 0.003)), 0.0105, { seg: 6, m, id });
    const part = heap(), N = 12, U = 6;
    for (let j = 0; j <= N; j++) for (let u = 0; u <= U; u++) { const t = Math.sin((j / N - 0.5) * Math.PI), a = c + t * half, h = foot + (u / U) * (spring - foot + rise(t) * (top - spring)), p = on(a, h, 0.002), lean = (R(h + 0.01) - R(h - 0.01)) / 0.02, l = Math.hypot(1, lean); part.p.push(p.x, p.y, p.z); part.n.push(Math.cos(a) / l, -lean / l, Math.sin(a) / l); part.s.push(t * half * R(h) * 1.5, (h - foot) * 1.5, id, 0); }
    for (let j = 0; j < N; j++) for (let u = 0; u < U; u++) { const A = j * (U + 1) + u, B = A + U + 1; part.i.push(A, A + 1, B, A + 1, B + 1, B); }
    pour(lot.tile, part, m);
  }
  // the emblem is bent round the belly
  const part = heap(); duckBoss(part, place(0, 0.492, 0).scale(V(0.225, 0.225, 0.16)), 12); sprays(part, place(0, 0.470, 0).scale(V(0.235, 0.29, 0.22)), 0.42);
  pour(lot.brass, bendPart(part, (px, py, pz) => { const a = Math.PI / 2 - px / 0.42, r = R(py) + pz - 0.001; return [Math.cos(a) * r, py, Math.sin(a) * r]; }), m);
  lathe(lot.soil, [[0.345, 0.775], [0.2, 0.79], [0, 0.795]], { seg: 24, m });
}
/** A pale stone bowl for orchids, on its foot. */
export function paleBowl(lot, x, y, z, k = 1) {
  const m = place(x, y, z, 0, k);
  lathe(lot.pale, [[0, 0], [0.150, 0], [0.162, 0.012], [0.150, 0.040], [0.128, 0.056], [0.150, 0.085], [0.205, 0.150], [0.232, 0.225], [0.228, 0.300], [0.206, 0.345], [0.206, 0.355], [0.232, 0.366], [0.240, 0.385], [0.230, 0.402], [0.205, 0.405], [0.192, 0.390], [0.190, 0.36]], { seg: 44, m });
  lathe(lot.brass, [[0.230, 0.205], [0.240, 0.212], [0.240, 0.232], [0.231, 0.238]], { seg: 44, m }); lathe(lot.soil, [[0.194, 0.375], [0, 0.385]], { seg: 20, m });
}
/** A woven terracotta basket on three brass chains; (x, y, z): the hook it hangs from. */
export function basket(lot, x, y, z) {
  const m = place(x, y, z, x), B = -0.62, R = 0.20;
  lathe(lot.brass, [[0, 0], [0.012, -0.004], [0.018, -0.03], [0.010, -0.055], [0, -0.06]].reverse(), { seg: 12, m });
  for (let c = 0; c < 3; c++) { const a = (c / 3) * TAU, top = V(0, -0.05, 0), foot = V(Math.cos(a) * R, B, Math.sin(a) * R), n = 11, d = foot.clone().sub(top).normalize();
    for (let i = 0; i < n; i++) { const p = top.clone().lerp(foot, (i + 0.5) / n), s = i % 2 ? V(-Math.sin(a), 0, Math.cos(a)) : V().crossVectors(d, V(-Math.sin(a), 0, Math.cos(a))); pipe(lot.trim, Array.from({ length: 7 }, (_, j) => { const t = (j / 7) * TAU; return p.clone().addScaledVector(d, Math.cos(t) * 0.034).addScaledVector(s, Math.sin(t) * 0.013); }), 0.0048, { seg: 3, closed: true, m, id: 3 }); }
    block(lot.brass, [0.03, 0.065, 0.035], { m: turn(m, foot.x, B - 0.01, foot.z), r: 0.006 }); }
  const bowl = (t) => [R * Math.cos(t * 1.38) ** 0.8, B - 0.03 - 0.185 * Math.sin(t * 1.38)];
  lathe(lot.clay, [[R - 0.02, B], [R + 0.012, B + 0.006], [R + 0.016, B - 0.018], [R + 0.004, B - 0.034], ...Array.from({ length: 9 }, (_, i) => { const [r, h] = bowl(i / 8); return [r - 0.012, h]; })].reverse(), { seg: 36, m });
  for (const s of [-1, 1]) for (let i = 0; i < 10; i++) pipe(lot.clay, Array.from({ length: 7 }, (_, j) => { const [r, h] = bowl(j / 6.5), a = (i / 10) * TAU + s * j * 0.12; return V(Math.cos(a) * r, h, Math.sin(a) * r); }), 0.0095, { seg: 4, m, id: i + 2 });
  ball(lot.brass, turn(m, 0, B - 0.235, 0).scale(V(0.022, 0.028, 0.022)), 12);
}

/** The hearth's kerb: heavy cedar bound in studded iron at its corners, a duck burnt into each side; benches round it. */
function hearth(lot) {
  const { x, z } = HEARTH, IN = 1.24, WIDE = 0.27, TOP = LOWER + 0.27, mid = IN + WIDE / 2;
  for (let s = 0; s < 4; s++) {
    const f = place(x, 0, z, (s * Math.PI) / 2);
    block(lot.oak, [2 * IN + (s % 2 ? 0.02 : 2 * WIDE - 0.02), 0.23, WIDE], { m: turn(f, 0, TOP - 0.115, mid), r: 0.016, soft: 2 }); block(lot.dim, [2 * IN + 0.2, 0.05, WIDE - 0.07], { m: turn(f, 0, LOWER + 0.02, mid - 0.01), r: 0.004 }); // a sill in its shadow
    const on = turn(f, 0, TOP - 0.118, IN + WIDE + 0.0005).scale(V(0.225, 0.225, 0.5)); // burnt in: the duck's outline, its wing and its eye
    pipe(lot.dark, duckOutline(), 0.021, { seg: 6, closed: true, m: on, id: 3 });
    pipe(lot.dark, Array.from({ length: 12 }, (_, j) => { const a = 2.7 + (j / 11) * 3.5; return V(0.13 + Math.cos(a) * 0.20, -0.10 + Math.sin(a) * 0.13, 0); }), (t) => 0.019 * Math.sin(0.35 + t * 2.4), { seg: 6, m: on, id: 3 });
    ball(lot.dark, on.clone().multiply(new THREE.Matrix4().makeTranslation(-0.255, 0.265, 0)).scale(V(0.024, 0.024, 0.02)), 8);
    for (const e of [-1, 1]) for (const k of [0, 1]) pipe(lot.dark, Array.from({ length: 9 }, (_, j) => V(e * (0.19 + k * 0.05) + Math.sin(j * 0.8) * 0.008, TOP - 0.165 + j * 0.011, IN + WIDE + 0.002)), 0.0055, { seg: 5, m: f, id: 3 });
    const c = turn(f, mid, 0, mid); block(lot.dark, [WIDE + 0.035, 0.25, WIDE + 0.035], { m: turn(c, 0, TOP - 0.112, 0), r: 0.022, soft: 2 }); block(lot.oak, [0.20, 0.06, 0.20], { m: turn(c, -0.02, LOWER + 0.03, -0.02), r: 0.01 });
    for (const [a, b] of [[-0.085, 0.07], [0.085, 0.07], [-0.085, -0.07], [0.085, -0.07]]) { ball(lot.trim, turn(c, a, TOP - 0.112 + b, WIDE / 2 + 0.018).scale(V(0.018, 0.018, 0.012)), 9); ball(lot.trim, turn(c, WIDE / 2 + 0.018, TOP - 0.112 + b, a).scale(V(0.012, 0.018, 0.018)), 9); }
    for (const [a, b] of [[-0.085, 0.085], [0.085, -0.085]]) ball(lot.trim, turn(c, a, TOP + 0.014, b).scale(V(0.018, 0.010, 0.018)), 9);
  }
  raiseHearth(lot);
  // the bed of ash: raked level at the kerb, heaped toward the fire
  const n = 24, base = lot.ash.p.length / 3; for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const u = (i / n - 0.5) * 2 * (IN + 0.02), v = (j / n - 0.5) * 2 * (IN + 0.02), h = 0.035 * Math.exp(-(u * u + v * v) * 1.6) + 0.007 * Math.sin(u * 11 + 2 * Math.sin(v * 5)) * Math.sin(v * 9 + 1); lot.ash.p.push(x + u, LOWER + 0.047 + h, z + v); lot.ash.n.push(0, 1, 0); lot.ash.s.push(u, v, 1, 0); if (i && j) { const k = base + j * (n + 1) + i; lot.ash.i.push(k - n - 2, k - 1, k - n - 1, k - n - 1, k - 1, k); } }
  for (const [dx, dz, yaw] of [[0, -2.30, 0], [-2.22, 0.1, Math.PI / 2], [2.12, 0.55, Math.PI / 2], [0.1, 2.28, 0]]) bench(lot, x + dx, z + dz, yaw + dz * 0.01);
  andon(lot, x - 1.95, LOWER, z - 1.95, 0.3); andon(lot, x + 1.75, LOWER, z - 1.92, -0.2); andon(lot, x - 1.8, LOWER, z + 1.72, 0.5);
}
/** A low cedar bench with a green cushion tied to it. */
function bench(lot, x, z, yaw) {
  const m = place(x, LOWER, z, yaw), L = 1.32, D = 0.40, H = 0.40;
  for (let i = 0; i < 4; i++) block(lot.wood, [L, 0.052, D / 4 - 0.006], { m: turn(m, 0, H - 0.026, (i - 1.5) * (D / 4)), r: 0.008 });
  for (const s of [-1, 1]) { block(lot.wood, [0.10, H - 0.05, D - 0.04], { m: turn(m, s * (L / 2 - 0.15), (H - 0.05) / 2, 0), r: 0.012 }); block(lot.brass, [0.112, 0.04, D - 0.028], { m: turn(m, s * (L / 2 - 0.15), 0.02, 0), r: 0.008 }); }
  block(lot.wood, [L - 0.35, 0.07, 0.05], { m: turn(m, 0, 0.17, 0), r: 0.008 });
  // the cushion: a stuffed slab, pinched at five buttons, corded round its seam
  const part = heap(), cl = L - 0.16, cd = D + 0.015, ch = 0.075; block(part, [cl, ch, cd], { r: 0.034, soft: 3, cut: [56, 1, 22] });
  bendPart(part, (px, py, pz) => { const e = Math.max(0, 1 - Math.abs(px / (cl / 2)) ** 6) * Math.max(0, 1 - Math.abs(pz / (cd / 2)) ** 4); let q = 0; for (const b of [-0.4, 0, 0.4]) { const d = Math.hypot(px - b, pz), a = Math.atan2(pz, px - b); q += Math.exp(-(d * d) / 0.0020) * 0.75 + Math.exp(-(d * d) / 0.022) * 0.45 + 0.11 * Math.sin(a * 7 + b * 20 + Math.sin(a * 3 + x)) * Math.exp(-(d * d) / 0.0095) * Math.min(1, d / 0.035); }
    const seat = 0.012 * Math.exp(-(((px - 0.13) ** 2) / 0.03 + (pz * pz) / 0.02)), pucker = 0.0022 * Math.sin((px + pz) * 95) * (1 - e); // where someone sat; gathers along the seam
    return [px, py + (py > 0 ? e * 0.040 - q * 0.030 - seat : 0) + pucker + 0.004 * Math.sin(px * 9 + pz * 4), pz]; });
  pour(lot.cloth, part, turn(m, 0, H + ch / 2, 0)); for (const b of [-0.4, 0, 0.4]) ball(lot.trim, turn(m, b, H + ch + 0.006, 0).scale(V(0.014, 0.007, 0.014)), 10);
  const cord = [], c = 0.03; for (const [sx, sz, a0] of [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]]) for (let i = 0; i <= 4; i++) { const a = ((a0 + i / 4) * Math.PI) / 2; cord.push(V(sx * (cl / 2 - c) + Math.cos(a) * c, H + ch * 0.52, sz * (cd / 2 - c) + Math.sin(a) * c)); }
  pipe(lot.straw, cord, 0.0065, { seg: 6, closed: true, m });
}

/** Ground opened in the paving for a tree: a ring of kerb stones round a mound of soil and moss, and the garden's marker. */
function pit(lot, x, y, z, r) {
  const w = way(arc(x, z, r, 0, TAU, 0.1).slice(0, -1), true);
  course(lot.cut, w, eased([[-0.02, -0.02], [0.17, -0.02], [0.17, 0.10], [0.14, 0.125], [0.01, 0.125], [-0.02, 0.10]], 0.018, 2).map((q) => ({ ...q, y: q.y + y })), { piece: 0.38, step: 0.12, settle: 0.006 });
  lathe(lot.soil, [[r + 0.01, y + 0.07], [r * 0.7, y + 0.12], [r * 0.35, y + 0.17], [0, y + 0.19]], { seg: 32, m: place(x, 0, z) });
  for (let k = 0; k < 4; k++) { const a = x * 3 + k * 1.7, s = 0.10 + 0.05 * ((k * 7) % 3); boulder(lot.rock, k + Math.round(Math.abs(x) * 10), { detail: 3, m: place(x + Math.cos(a) * r * 0.72, y + 0.10, z + Math.sin(a) * r * 0.72, a, s) }); }
}

/** Sets the garden's goods out in the lot, and lists in lot.pots where something is to be planted. */
export function furnishGarden(lot) {
  for (const [x, y, z, yaw] of PLAN.lanterns) stoneLantern(lot, x, y, z, yaw, y ? 0.96 : 0.92);
  PLAN.monsteras.forEach(([x, y, z, k]) => clayPot(lot, x, y, z, k, Math.atan2(2.5 - x, (y < 0 ? 13.2 : -1.6) - z))); // the emblem looks to the pool
  for (const [x, y, z, k] of PLAN.orchids) paleBowl(lot, x, y, z, k);
  for (const [x, y, z] of lot.hangs ?? []) basket(lot, x, y, z);
  for (const { foot: [x, y, z], pit: r, rock } of PLAN.maples) { if (r) pit(lot, x, y, z, r); if (rock) boulder(lot.rock, 91, { detail: 5, m: place(x, y - rock * 0.93, z, 0.4, rock * 1.25) }); }
  hearth(lot);
  andon(lot, -12.5, 0, 5.2, 0.2); andon(lot, -15.95, 0, 4.55, -0.2);
}
