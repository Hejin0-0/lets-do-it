// The sanctuary's ground: two terraces of cream limestone over an arcaded sea wall, their balustrades, stairs and wall
// fountain, the two pools and the canal between them. Laid out in metres from the site plan; everything here is cut from
// shapes.js and handed over as one heap a finish. (Three.js axes: x east, y up, z toward the sea in front.)
import * as THREE from 'three/webgpu';
import {
  V, TAU, own, nextId, startCount, heap, meshOf, pour, place, eased, rect, way, beside, arc, course, curtain, ribbon, floor, lathe, block,
  pipe, archway, smin, roundBox, trace, reveal, plate, raised, duckMedal, boulder, ball, duckBoss,
} from './shapes.js';

export const UPPER = 0, LOWER = -2.1, SEA = -4.15;
export const GROTTO = { x: 0.2, z: 13.2, r: 4.0 };
export const STAIRS = [{ x: -11.35 }, { x: 11.35 }], STAIR = { wide: 3.0, z: 7.5, run: 0.4, rise: 2.1 / 9, treads: 8 };
const FOOT = STAIR.z + STAIR.run * STAIR.treads;
export const SLIDE_MOUTH = { x: -1.53, half: 0.93 };
export const FOUNTAIN = { x: -14.45, z: 7.5 };
/** The gap in the sea balustrade where the pier's steps go down. */
const PIER = { x: -3.8, half: 1.25 };

// ---- outlines: metres outside each edge, less than 0 within
export const upperEdge = (x, z) => smin(roundBox(x, z, -0.5, -2.75, 18, 10.25, 3.4), Math.hypot(x - 5.3, z - 3.4) - 5.3, 0.7);
const lowerEdge = (x, z) => { const q = (Math.abs(x) / 15.6) ** 2.6 + (Math.abs(z - 7) / 12.7) ** 2.6; return (Math.max(q, 1e-6) ** (1 / 2.6) - 1) * 13.5; };
export const poolEdge = (x, z) => smin(roundBox(x, z, 4.7, -1.5, 8.07, 4.92, 1.18), Math.hypot(x + 2.7, z + 1.5) - 3.4, 0.35);
const canalEdge = (x, z) => roundBox(x, z, 5.5, 13.2, 3.15, 0.9, 0.12);
export const basinEdge = (x, z) => smin(Math.hypot(x - GROTTO.x, z - GROTTO.z) - GROTTO.r, canalEdge(x, z), 0.12);
/** The planted ground round the lower pool and along the foot of the retaining wall. */
const bedEdge = (x, z) => smin(Math.hypot(x - GROTTO.x, z - GROTTO.z) - 5.75, roundBox(x, z, -0.2, 8.4, 8.6, 1.35, 1.2), 0.9);
/** Metres from the whole island's edge at (x, z): less than 0 on it. */
export const footDist = (x, z) => Math.min(upperEdge(x, z), lowerEdge(x, z));
/** How far each spot of the two floors lies from the water and from what stands on it, up to REACH metres, as a small picture:
 * red and green for the upper floor, blue and alpha for the lower. */
export const SITE = { x: -20, z: -15, wide: 40, deep: 36, w: 400, h: 360, REACH: 1.6 };
export function siteMap(posts) {
  const { x, z, wide, deep, w, h, REACH } = SITE, out = new Uint8Array(w * h * 4), far = (d) => Math.round(Math.max(0, Math.min(1, d / REACH)) * 255);
  for (let j = 0, k = 0; j < h; j++) for (let i = 0; i < w; i++, k += 4) {
    const a = x + ((i + 0.5) / w) * wide, b = z + ((j + 0.5) / h) * deep, up = upperEdge(a, b);
    let post = 9; for (const [p, q] of posts) post = Math.min(post, Math.hypot(a - p, b - q) - 0.30);
    out[k] = far(poolEdge(a, b) - 0.35); out[k + 1] = far(Math.min(-up - 0.38, post));
    out[k + 2] = far(Math.min(basinEdge(a, b) - 0.35, Math.hypot(a - FOUNTAIN.x, b - FOUNTAIN.z - 0.4) - 1.15)); out[k + 3] = far(Math.min(-lowerEdge(a, b) - 0.38, up > 0 ? up : 9, Math.abs(bedEdge(a, b))));
  }
  return out;
}
/** Whether (x, z) is planted ground. */
export const inBed = (x, z) => bedEdge(x, z) < -0.2 && basinEdge(x, z) > 0.55;

/** An empty lot: a heap for every finish, and lists of what others put in place. */
export function newLot() {
  startCount();
  const lot = { lamps: [], pots: [], vines: [], beds: [], runs: [] };
  for (const k of ['cut', 'wall', 'sea', 'paving', 'tile', 'drowned', 'iron', 'bars', 'brass', 'copper', 'wood', 'dark', 'roof', 'soil', 'rock', 'glow', 'cloth', 'paper', 'glass', 'vessel', 'rising', 'clay', 'straw', 'plaster', 'noren', 'pale', 'dim', 'trim', 'ash', 'flow', 'walnut', 'honey', 'enamel', 'straws', 'oak', 'coal', 'kettle', 'brocade', 'lens']) lot[k] = heap();
  return lot;
}

// ---- parts used all over

const RAIL = eased([[-0.13, 0], [0.13, 0], [0.13, 0.03], [0.17, 0.055], [0.17, 0.10], [0.13, 0.145], [-0.13, 0.145], [-0.17, 0.10], [-0.17, 0.055], [-0.13, 0.03]], 0.014, 1);
const PLINTH = eased([[-0.16, 0], [0.16, 0], [0.16, 0.09], [0.125, 0.13], [-0.125, 0.13], [-0.16, 0.09]], 0.012, 1);
const BALUSTER = [[0.068, 0], [0.068, 0.045], [0.050, 0.055], [0.044, 0.075], [0.052, 0.098], [0.074, 0.150], [0.084, 0.205], [0.078, 0.262], [0.056, 0.335], [0.040, 0.400], [0.036, 0.440], [0.046, 0.462], [0.046, 0.476], [0.034, 0.490], [0.050, 0.515], [0.066, 0.525], [0.066, 0.57]];
let baluster = null;
const balusterPart = () => (baluster ??= lathe(heap(), BALUSTER, { seg: 11, id: 0 }));

/** A square pier with a moulded foot and cap, its top at y + high. */
export function pier(lot, x, y, z, high, { wide = 0.42, turn = 0, cap = true } = {}) {
  const m = place(x, y, z, turn), h = lot.cut, at = (dy, m2 = m) => m2.clone().multiply(new THREE.Matrix4().makeTranslation(0, dy, 0)), id = nextId();
  block(h, [wide + 0.10, 0.12, wide + 0.10], { m: at(0.06), r: 0.012 });
  block(h, [wide + 0.05, 0.05, wide + 0.05], { m: at(0.145), r: 0.022, id });
  const body = high - 0.17 - (cap ? 0.15 : 0), drums = Math.max(1, Math.round(body / 0.42));
  for (let k = 0; k < drums; k++) block(h, [wide, body / drums - 0.004, wide], { m: at(0.17 + (body * (k + 0.5)) / drums), r: 0.009 });
  if (!cap) return;
  block(h, [wide + 0.06, 0.045, wide + 0.06], { m: at(high - 0.127), r: 0.02, id });
  block(h, [wide + 0.13, 0.075, wide + 0.13], { m: at(high - 0.067), r: 0.018 });
  block(h, [wide + 0.02, 0.03, wide + 0.02], { m: at(high - 0.014), r: 0.012, id });
}

/** A square lantern of brass and green iron on (x, y, z); `size` is its height without the ball. */
export function lantern(lot, x, y, z, { size = 0.52, turn = 0, power = 1 } = {}) {
  const k = size / 0.52, m = place(x, y, z, turn, k), at = (dx, dy, dz) => m.clone().multiply(new THREE.Matrix4().makeTranslation(dx, dy, dz)), id = nextId();
  block(lot.brass, [0.30, 0.03, 0.30], { m: at(0, 0.015, 0), r: 0.008 }); block(lot.iron, [0.25, 0.035, 0.25], { m: at(0, 0.047, 0), r: 0.008 });
  for (const a of [-1, 1]) for (const b of [-1, 1]) {
    block(lot.iron, [0.028, 0.29, 0.028], { m: at(a * 0.103, 0.21, b * 0.103), r: 0.005 });
    lathe(lot.trim, [[0.014, 0], [0.020, 0.008], [0.014, 0.018], [0, 0.026]], { seg: 8, m: at(a * 0.125, 0.40, b * 0.125) });
  }
  for (const [dx, dz, w, d] of [[0, 0.104, 1, 0], [0, -0.104, 1, 0], [0.104, 0, 0, 1], [-0.104, 0, 0, 1]]) { // glazing bars
    block(lot.brass, [w ? 0.19 : 0.012, 0.010, d ? 0.19 : 0.012], { m: at(dx, 0.285, dz), r: 0.003 });
    block(lot.brass, [w ? 0.010 : 0.012, 0.28, d ? 0.010 : 0.012], { m: at(dx, 0.21, dz), r: 0.003 });
  }
  block(lot.glow, [0.196, 0.285, 0.196], { m: at(0, 0.21, 0), r: 0.004 });
  block(lot.brass, [0.27, 0.022, 0.27], { m: at(0, 0.365, 0), r: 0.006 });
  // the roof: a pyramid with a swept brim
  const roof = heap(), ring = [[0.185, 0.376], [0.185, 0.388], [0.125, 0.418], [0.072, 0.468], [0.040, 0.492]];
  lathe(roof, ring, { seg: 4, m: at(0, 0, 0).multiply(new THREE.Matrix4().makeRotationY(Math.PI / 4)).multiply(new THREE.Matrix4().makeScale(Math.SQRT2 * 0.92, 1, Math.SQRT2 * 0.92)), id });
  flatten(roof); pour(lot.iron, roof);
  lathe(lot.brass, [[0.040, 0.488], [0.044, 0.496], [0.020, 0.506], [0.016, 0.516], [0.034, 0.534], [0.036, 0.548], [0.028, 0.566], [0, 0.578]], { seg: 12, m });
  lot.lamps.push([x, y + 0.21 * k, z, power * k]);
}
/** Gives every face of a part its own flat normal: for what is folded, not turned. */
export function flatten(part) {
  const a = V(), b = V(), c = V(), o = heap();
  for (let i = 0; i < part.i.length; i += 3) {
    const t = part.i.slice(i, i + 3); a.fromArray(part.p, t[0] * 3); b.fromArray(part.p, t[1] * 3).sub(a); c.fromArray(part.p, t[2] * 3).sub(a); b.cross(c);
    if (b.length() < 1e-10) continue; b.normalize();
    for (const k of t) { o.p.push(...part.p.slice(k * 3, k * 3 + 3)); o.n.push(b.x, b.y, b.z); o.s.push(...part.s.slice(k * 4, k * 4 + 4)); o.i.push(o.p.length / 3 - 1); }
  }
  return Object.assign(part, o);
}
const mark = (x, y) => duckMedal(x, y) * 0.9;
/** A brass medal with the duck on it, in a moulded ring; `m` stands it up facing +z. `down`: how far its green has run down the stone. */
export function medal(lot, m, r = 0.3, down = 0) {
  if (down) lot.runs.push([m, r, down]);
  raised(lot.brass, mark, { rings: r > 0.35 ? 72 : 40, seg: r > 0.35 ? 288 : 132, m: m.clone().multiply(new THREE.Matrix4().makeScale(r, r, r * 0.62)) }); // fine enough that every laurel leaf keeps its edge
  lathe(lot.brass, [[r * 1.10, 0], [r * 1.12, 0.018], [r * 1.05, 0.034], [r * 0.985, 0.022], [r * 0.985, 0]], { seg: 48, m: m.clone().multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2)) });
}
/** A ball on a turned foot, for the tops of piers. */
export const finial = (h, x, y, z, k = 1) => lathe(h, [[0.075, 0], [0.080, 0.018], [0.045, 0.034], [0.032, 0.062], [0.050, 0.078], [0.086, 0.118], [0.094, 0.155], [0.082, 0.196], [0.050, 0.228], [0.018, 0.242], [0.014, 0.262], [0, 0.274]].map(([r, q]) => [r * k, q * k]), { seg: 30, m: place(x, y, z) });

/** A balustrade along a way between two places on it, with piers about every `bay` metres. `y`: the ground under it. */
function balustrade(lot, w, from, to, y, { bay = 2.5, ends = [1, 1], tops = 'lantern', skip = [], inset = -0.22 } = {}) {
  const long = to - from, n = Math.max(1, Math.round(long / bay)), HIGH = 0.90, line = beside(w, inset, 0.15), k = line.long / w.long, S = (s) => s * k;
  for (let i = 0; i <= n; i++) {
    const s = from + (long * i) / n, q = line.at(S(s)), turn = Math.atan2(-q.tz, q.tx);
    if ((i === 0 && !ends[0]) || (i === n && !ends[1])) continue;
    pier(lot, q.x, y, q.z, HIGH + 0.06, { turn });
    const lit = tops === 'lantern' ? (i % 2 === 0) : tops === 'ends' ? i === 0 || i === n : false;
    if (lit) lantern(lot, q.x, y + HIGH + 0.06, q.z, { turn, power: 0.9 }); else finial(lot.iron, q.x, y + HIGH + 0.06, q.z, 0.92);
  }
  for (let i = 0; i < n; i++) {
    const a = S(from + (long * i) / n) + 0.21, b = S(from + (long * (i + 1)) / n) - 0.21, mid = (a + b) / 2;
    course(lot.cut, line, PLINTH.map((q) => ({ ...q, y: q.y + y })), { from: a, to: b, piece: 0.9, step: 0.5, settle: 0.002 });
    course(lot.cut, line, RAIL.map((q) => ({ ...q, y: q.y + y + HIGH - 0.145 })), { from: a, to: b, piece: 1.1, step: 0.55, settle: 0.002 });
    if (skip.includes(i)) { panel(lot, line, mid, y, Math.min(b - a, 1.5)); if (b - a < 1.7) continue; }
    const m = Math.max(2, Math.round((b - a) / 0.235));
    for (let j = 0; j < m; j++) {
      const s = a + ((b - a) * (j + 0.5)) / m; if (skip.includes(i) && Math.abs(s - mid) < 0.86) continue;
      const q = line.at(s); pour(lot.cut, balusterPart(), place(q.x, y + 0.13, q.z, own(j * 3 + i, 1) * TAU).multiply(new THREE.Matrix4().makeScale(1, (HIGH - 0.275) / 0.57, 1)), nextId());
    }
  }
}
/** A stone panel in a balustrade, its top an arch, the duck in brass on its seaward face. */
function panel(lot, line, s, y, wide) {
  const q = line.at(s), m = new THREE.Matrix4().makeBasis(V(q.tx, 0, q.tz), V(0, 1, 0), V(q.nx, 0, q.nz)).setPosition(q.x, y, q.z), half = wide / 2, shape = new THREE.Shape();
  shape.moveTo(-half, 0.1).lineTo(half, 0.1).lineTo(half, 0.76); shape.absellipse(0, 0.76, half, 0.44, 0, Math.PI, false);
  plate(lot.cut, shape, 0.30, { bevel: 0.016, m: m.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0, -0.15)), curve: 20 });
  const cap = archway(0, 0.76, half, 0, Math.PI, 0, 0.44), part = heap();
  course(part, cap, eased([[-0.05, -0.19], [0.055, -0.19], [0.075, -0.16], [0.075, 0.16], [0.055, 0.19], [-0.05, 0.19]], 0.012, 1), { piece: 0.42 });
  pour(lot.cut, part, m);
  medal(lot, m.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0.60, 0.150)), 0.36, 0.34);
  const leaf = heap(); lathe(leaf, [[0.36 * 1.16, 0], [0.36 * 1.2, 0.012], [0.36 * 1.12, 0.02]], { seg: 40 }); pour(lot.cut, leaf, m.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0.60, 0.148)).multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2)));
}

// ---- the terraces

const STRING = eased([[-0.30, -0.34], [0.03, -0.34], [0.05, -0.30], [0.05, -0.25], [0.13, -0.17], [0.19, -0.13], [0.19, -0.035], [0.165, 0.0], [-0.30, 0.0]], 0.014, 1);
const COPE = eased([[-0.34, -0.15], [0.05, -0.15], [0.10, -0.115], [0.10, -0.03], [0.08, 0.0], [-0.34, 0.0]], 0.014, 1);

function terraces(lot) {
  const up = trace(upperEdge, 17.5, 0), low = trace(lowerEdge, 15.6, 9), pool = trace(poolEdge, 12.77, -1.5);
  const ring = (w, step) => { const n = Math.ceil(w.long / step); return Array.from({ length: n }, (_, k) => { const q = w.at((k / n) * w.long); return [q.x, q.z]; }); };
  // where the lower terrace leaves from under the upper one, left and right
  const left = low.near(-15.6, 7.4), right = low.near(15.6, 7.4), span = (right - left + low.long) % low.long, front = way(Array.from({ length: 700 }, (_, k) => { const q = low.at(left + (span * k) / 699); return [q.x, q.z]; }));

  // paving, holed for the pools and the bed
  const basin = trace((x, z) => basinEdge(x, z) - 0.05, GROTTO.x - 4.05, GROTTO.z);
  floor(lot.paving, ring(beside(up, 0.06), 0.35), [ring(beside(pool, 0.22), 0.3)], UPPER);
  const wet = trace((x, z) => smin(bedEdge(x, z), basinEdge(x, z) - 0.20, 0.15), GROTTO.x, GROTTO.z + 5.75); // one hole for the bed, the basin and the canal
  const outer = ring(beside(front, 0.06), 0.35).filter(([, z]) => z > 7.25);
  floor(lot.paving, [...outer, [15.2, 7.2], [-15.2, 7.2]], [ring(wet, 0.2).map(([x, z]) => [x, Math.max(z, 7.32)])], LOWER);
  floor(lot.soil, ring(wet, 0.2).map(([x, z]) => [x, Math.max(z, 7.32)]), [ring(basin, 0.2)], LOWER + 0.05);

  // retaining wall in front, garden walls round the sides and back
  curtain(lot.wall, up, -5.2, UPPER - 0.13, { step: 0.3 });
  const at = (x, z) => up.near(x, z), recess = [at(FOUNTAIN.x - 0.72, FOUNTAIN.z), at(FOUNTAIN.x + 0.72, FOUNTAIN.z)].sort((a, b) => a - b); // behind the fountain's niche the coping keeps back
  for (const [from, to, P] of [[0, recess[0], COPE], [...recess, COPE.map((q) => ({ ...q, d: Math.min(q.d, -0.24) }))], [recess[1], up.long, COPE]]) course(lot.cut, up, P, { from, to, piece: 0.95, step: 0.5, settle: 0.004, uneven: 0.25 });
  course(lot.cut, up, eased([[-0.1, LOWER], [0.07, LOWER], [0.07, LOWER + 0.24], [0.02, LOWER + 0.29], [-0.1, LOWER + 0.29]], 0.012, 1), { from: at(-13.2, 7.5), to: at(13.2, 7.5), piece: 1.0, step: 0.32 });
  const stairAt = ({ x }, side) => at(x + side * (STAIR.wide / 2 + 0.22), 7.5);
  const sections = [[at(-17.6, 7.0), stairAt(STAIRS[0], -1), 'ends'], [stairAt(STAIRS[0], 1), at(SLIDE_MOUTH.x - SLIDE_MOUTH.half - 0.2, 7.5), 'ends'], [at(SLIDE_MOUTH.x + SLIDE_MOUTH.half + 0.2, 7.5), stairAt(STAIRS[1], -1), 'lantern'], [stairAt(STAIRS[1], 1), at(17.3, 5.6), 'ends']];
  for (const [a, b, tops] of sections) if (b > a) balustrade(lot, up, a, b, UPPER, { tops });
  // a low wall round the rest, lantern piers standing in it
  const r0 = at(17.3, 5.6) + 0.2, r1 = at(-17.6, 7.0) - 0.2 + (at(-17.6, 7.0) < at(17.3, 5.6) ? up.long : 0), back = beside(up, -0.22, 0.2), bk = back.long / up.long;
  course(lot.cut, back, eased(rect(-0.15, 0.15, 0, 0.52), 0.01, 1), { from: r0 * bk, to: r1 * bk, piece: 0.8, step: 0.35, uneven: 0.3 });
  course(lot.cut, back, eased([[-0.19, 0.52], [0.19, 0.52], [0.21, 0.55], [0.21, 0.59], [0.17, 0.63], [-0.17, 0.63], [-0.21, 0.59], [-0.21, 0.55]], 0.012, 1), { from: r0 * bk, to: r1 * bk, piece: 1.05, step: 0.35 });
  const posts = Math.round((r1 - r0) / 5.4);
  for (let k = 0; k <= posts; k++) { const q = back.at((r0 + ((r1 - r0) * k) / posts) * bk), turn = Math.atan2(-q.tz, q.tx); pier(lot, q.x, 0, q.z, 0.86, { turn }); lantern(lot, q.x, 0.86, q.z, { turn, power: 0.8 }); }

  arcade(lot, front);
  course(lot.cut, front, STRING.map((q) => ({ ...q, y: q.y + LOWER })), { piece: 0.9, step: 0.5, settle: 0.004, uneven: 0.2 });
  const gap = [front.near(PIER.x - PIER.half, 19.7), front.near(PIER.x + PIER.half, 19.7)];
  balustrade(lot, front, 0.55, gap[0], LOWER, { tops: 'lantern', skip: [4], ends: [0, 1] });
  balustrade(lot, front, gap[1], front.long - 0.55, LOWER, { tops: 'lantern', skip: [1], ends: [1, 0] });

  STAIRS.forEach(({ x }) => stairs(lot, x));
  upperPool(lot, pool);
  lowerPool(lot);
  return { up, front, pool };
}

/** The sea wall: arches standing in the water under the lower terrace. */
function arcade(lot, w) {
  const n = Math.round(w.long / 2.34), bay = w.long / n, half = 0.86, spring = -3.80, deep = 1.25, FLOOR = -5.2, crown = (d) => spring + Math.sqrt(Math.max(0, half * half - d * d));
  const back = beside(w, -deep, 0.2);
  curtain(lot.sea, back, FLOOR, LOWER - 0.2, { step: 0.5 });
  for (let k = 0; k < n; k++) {
    const a = k * bay, mid = a + bay / 2, l = mid - half, r = mid + half, N = 14;
    curtain(lot.sea, w, FLOOR, LOWER - 0.32, { from: a, to: l, step: 0.3 }); curtain(lot.sea, w, FLOOR, LOWER - 0.32, { from: r, to: a + bay, step: 0.3 });
    // over the arch the wall starts at its curve
    const base = lot.sea.p.length / 3, xs = Array.from({ length: N * 2 + 1 }, (_, j) => -Math.cos((j / (N * 2)) * Math.PI) * half);
    for (const d of xs) { const q = w.at(mid + d); for (const y of [crown(d), LOWER - 0.32]) { lot.sea.p.push(q.x, y, q.z); lot.sea.n.push(q.nx, 0, q.nz); lot.sea.s.push(mid + d, y, 0, 0); } }
    for (let j = 0; j < N * 2; j++) { const A = base + j * 2; lot.sea.i.push(A, A + 2, A + 1, A + 2, A + 3, A + 1); }
    reveal(lot.sea, w, [[l, FLOOR], [l, spring], ...xs.slice(1, -1).map((d) => [mid + d, crown(d)]), [r, spring], [r, FLOOR]], 0, -deep, { id: nextId() });
    // the ring of wedge stones, standing a little proud, and a long keystone
    const count = 11, thick = 0.25;
    for (let j = 0; j < count; j++) {
      const key = j === count >> 1, a0 = Math.PI - (Math.PI * (j + 0.5)) / count, wide = (Math.PI / count) * (half + thick / 2) - 0.006, high = key ? thick + 0.12 : thick, out = key ? 0.075 : 0.035;
      block(lot.sea.cut ??= lot.cut, [wide, high, 0.34], { r: 0.014, cut: [2, 1, 1], bend: (x, y, z) => { const t = a0 - x / (half + thick / 2), rad = half + 0.004 + high / 2 + y, q = w.at(mid + Math.cos(t) * rad), d = z - 0.17 + out; return [q.x + q.nx * d, spring + Math.sin(t) * rad, q.z + q.nz * d]; } });
    }
    for (const s of [l, r]) { // imposts
      const side = s === l ? -1 : 1;
      block(lot.cut, [0.34, 0.12, 0.40], { r: 0.02, bend: (x, y, z) => { const q = w.at(s + side * 0.135 + x), d = z - 0.20 + 0.055; return [q.x + q.nx * d, spring - 0.05 + y, q.z + q.nz * d]; } });
    }
    // a buttress on every pier, stepped back at the top
    const q = w.at(a), m = new THREE.Matrix4().makeBasis(V(q.tx, 0, q.tz), V(0, 1, 0), V(q.nx, 0, q.nz)).setPosition(q.x, 0, q.z);
    for (const [y0, y1, out, wide] of [[-5.2, -4.45, 0.34, 0.62], [-4.45, -3.92, 0.27, 0.56], [-3.92, -3.36, 0.16, 0.44], [-3.36, -2.86, 0.15, 0.42], [-2.86, LOWER - 0.34, 0.14, 0.40]])
      block(lot.cut, [wide, y1 - y0 - 0.005, 0.4 + out], { m: m.clone().multiply(new THREE.Matrix4().makeTranslation(0, (y0 + y1) / 2, out / 2 - 0.2)), r: 0.02 });
  }
}

/** One flight: limestone treads over green tiled risers, between balustrades that go down with it. */
function stairs(lot, x) {
  const half = STAIR.wide / 2;
  for (let k = 0; k <= STAIR.treads; k++) {
    const y = -(k + 1) * STAIR.rise, z = STAIR.z + 0.04 + k * STAIR.run;
    curtain(lot.tile, way([[x - half, z], [x + half, z]]), y, y + STAIR.rise - 0.05, { step: 3 });
    if (k < STAIR.treads) for (let j = 0; j < 3; j++) block(lot.cut, [STAIR.wide / 3 - 0.004, 0.056, STAIR.run + 0.05], { m: place(x + (j - 1) * (STAIR.wide / 3), y - 0.028 + (own(k * 3 + j, 1) - 0.5) * 0.003, z + STAIR.run / 2 + 0.012), r: 0.016, soft: 2 });
  }
  for (const side of [-1, 1]) {
    const cx = x + side * (half + 0.22), a = [cx, UPPER, STAIR.z - 0.02], b = [cx, LOWER, FOOT], w = way([a, b]), slope = (s) => a[1] + ((b[1] - a[1]) * s) / w.long;
    for (const [d, out] of [[0.16, 1], [-0.16, -1]]) curtain(lot.wall, w, LOWER, (s) => slope(s) + 0.10, { d, out, step: 0.4 });
    course(lot.cut, w, eased([[-0.17, 0], [0.17, 0], [0.21, 0.03], [0.21, 0.10], [0.13, 0.15], [-0.13, 0.15], [-0.21, 0.10], [-0.21, 0.03]], 0.014, 1).map((q) => ({ ...q, y: q.y + 0.06 })), { piece: 0.8, step: 0.5 });
    course(lot.cut, w, RAIL.map((q) => ({ ...q, y: q.y + 0.78 })), { piece: 1.05, step: 0.5, from: 0.02 });
    const n = 12; for (let k = 0; k < n; k++) { const s = 0.24 + ((w.long - 0.5) * (k + 0.5)) / n, q = w.at(s); pour(lot.cut, balusterPart(), place(q.x, slope(s) + 0.17, q.z, own(k, 2) * TAU).multiply(new THREE.Matrix4().makeScale(1, 1.13, 1)), nextId()); }
    pier(lot, cx, LOWER, FOOT + 0.22, 1.14, { wide: 0.46 }); lantern(lot, cx, LOWER + 1.14, FOOT + 0.22, { size: 0.58, power: 1.2 });
    medal(lot, place(cx, LOWER + 0.62, FOOT + 0.22 + 0.232), 0.15, 0.30);
  }
}

/** The upper pool: tiled walls and floor, steps round its bay, a rounded limestone rim with a green band let into it. */
function upperPool(lot, w) {
  const FLOOR = -1.10, n = Math.ceil(w.long / 0.2), outline = Array.from({ length: n }, (_, k) => { const q = w.at((k / n) * w.long); return [q.x, q.z]; });
  floor(lot.drowned, outline, [], FLOOR);
  curtain(lot.drowned, w, FLOOR, 0.02, { out: -1, step: 0.2, rows: 3 });
  for (const [r, y] of [[2.62, -0.38], [1.92, -0.62], [1.24, -0.86]]) { // each step a ring inside the last, open to the pool
    const cut = Math.asin(0.2 / r), inner = arc(-2.7, -1.5, r, Math.PI / 2 + cut, Math.PI * 1.5 - cut, 0.12), wide = Math.min(3.36, r + 0.80), c2 = Math.asin(0.2 / wide), outer = arc(-2.7, -1.5, wide, Math.PI * 1.5 - c2, Math.PI / 2 + c2, 0.15);
    curtain(lot.drowned, way(inner), FLOOR, y, { out: way(inner).at(1).nx > 0 ? 1 : -1, step: 0.15 });
    floor(lot.drowned, [...inner, ...outer], [], y);
    for (const side of [-1, 1]) { const z0 = -1.5 + side * r * Math.cos(cut), z1 = -1.5 + side * wide * Math.cos(c2), w2 = way(side > 0 ? [[-2.9, z1], [-2.9, z0]] : [[-2.9, z0], [-2.9, z1]]); curtain(lot.drowned, w2, FLOOR, y, { step: 0.3 }); }
  }
  // the rim leaves a gap where the slide's water goes over
  const mouth = [w.near(-0.90 - 0.62, 3.42), w.near(-0.90 + 0.62, 3.42)].sort((a, b) => a - b);
  const rim = eased([[-0.07, 0.012], [-0.055, 0.0], [0.46, 0.0], [0.46, 0.075, 0.03], [0.40, 0.115, 0.05], [-0.02, 0.115, 0.05], [-0.07, 0.065, 0.03]], 0.02, 3);
  course(lot.cut, w, rim, { from: mouth[1], to: mouth[0] + w.long, piece: 0.62, step: 0.16, settle: 0.003, uneven: 0.12 });
  ribbon(lot.tile, w, 0.462, 0.70, 0.004, { step: 0.12 });
  course(lot.cut, w, eased(rect(0.70, 0.82, -0.03, 0.012), 0.006, 1), { piece: 0.8, step: 0.2 });
}

/** The round lower pool, standing up out of its planting, and the canal that runs from it to the siphon. */
function lowerPool(lot) {
  const FLOOR = -3.28, TOP = -1.74, w = trace(basinEdge, GROTTO.x - GROTTO.r, GROTTO.z, 0.08), n = Math.ceil(w.long / 0.2);
  floor(lot.drowned, Array.from({ length: n }, (_, k) => { const q = w.at((k / n) * w.long); return [q.x, q.z]; }), [], FLOOR);
  curtain(lot.drowned, w, FLOOR, TOP + 0.02, { out: -1, step: 0.15, rows: 4 });
  curtain(lot.tile, beside(w, 0.36, 0.08), LOWER - 0.1, TOP + 0.01, { step: 0.15 });
  course(lot.cut, w, eased([[-0.06, -0.10, 0.03], [0.40, -0.10], [0.44, -0.07], [0.44, -0.02, 0.03], [0.37, 0.04, 0.06], [0.0, 0.04, 0.06], [-0.06, -0.03, 0.04]], 0.014, 3).map((q) => ({ ...q, y: q.y + TOP })), { piece: 0.66, step: 0.14, settle: 0.004, uneven: 0.12 });
  course(lot.cut, w, eased([[0.30, LOWER - 0.1], [0.43, LOWER - 0.1], [0.43, LOWER + 0.06], [0.38, LOWER + 0.09], [0.30, LOWER + 0.09]], 0.012, 1), { piece: 0.7, step: 0.16 });
  // brass straps clasp the rim, a stud at each fold
  const strap = [[-0.095, -0.16], [-0.095, 0.0], [-0.045, 0.072], [0.40, 0.072], [0.475, 0.01], [0.475, -0.30]];
  for (let k = 0; k < 10; k++) {
    const a = -Math.PI / 2 + 0.31 + (k * TAU) / 10, x = GROTTO.x + Math.cos(a) * GROTTO.r, z = GROTTO.z + Math.sin(a) * GROTTO.r;
    if (Math.abs(basinEdge(x, z)) > 0.05 || (Math.abs(x + 3.1) < 0.9 && z < 12)) continue; // the slide lies here
    const s = w.near(x, z), out = strap.map(([d, y]) => [d + 0.020, y + (y > 0.05 ? 0.018 : 0)]);
    const shell = eased([...strap, ...out.reverse()], 0.004, 1);
    course(lot.brass, w, shell.map((q) => ({ ...q, y: q.y + TOP })), { from: s - 0.15, to: s + 0.15, piece: 9, bevel: 0.006, step: 0.1 });
    const q = w.at(s); for (const [d, y, flat] of [[0.495, -0.04, 1], [0.495, -0.24, 1], [0.10, 0.090, 0], [0.30, 0.090, 0]]) { const m = new THREE.Matrix4().makeBasis(V(q.tx, 0, q.tz), flat ? V(q.nx, 0, q.nz) : V(0, 1, 0), flat ? V(0, -1, 0) : V(q.nx, 0, q.nz).negate()).setPosition(q.x + q.nx * d, TOP + y, q.z + q.nz * d); if (m.determinant() < 0) m.scale(V(-1, 1, 1)); lathe(lot.brass, [[0.034, 0], [0.032, 0.010], [0.020, 0.022], [0, 0.027]], { seg: 14, m }); }
  }
  // the bed's kerb: field stones set by hand
  const bed = trace((x, z) => bedEdge(x, z) - 0.02, GROTTO.x, GROTTO.z + 5.77);
  for (let s = 0, k = 0; s < bed.long; k++) {
    const long = 0.34 + own(k, 1) * 0.36, q = bed.at(s + long / 2); s += long * 0.93;
    if (q.z < 7.75 || canalEdge(q.x, q.z) < 0.62) continue;
    boulder(lot.rock, 40 + (k % 14), { detail: 3, m: new THREE.Matrix4().compose(V(q.x, LOWER + 0.03 + own(k, 3) * 0.05, q.z), new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), Math.atan2(-q.tz, q.tx) + (own(k, 2) - 0.5) * 0.4), V(long * 0.62, 0.15 + own(k, 0) * 0.12, 0.19 + own(k, 2) * 0.09)) });
  }
}

/** The fountain on the retaining wall: a tiled niche under an arch, a brass spout, a fluted bowl over a stone basin. */
function wallFountain(lot) {
  const { x, z } = FOUNTAIN, m = place(x, LOWER, z), at = (dx, dy, dz) => m.clone().multiply(new THREE.Matrix4().makeTranslation(dx, dy, dz)), R = 0.66, SPRING = 1.72;
  // the front, cut out for the niche
  const face = new THREE.Shape(), hole = new THREE.Path(); face.moveTo(-1.06, 0).lineTo(1.06, 0).lineTo(1.06, SPRING); face.absarc(0, SPRING, 1.06, 0, Math.PI, false);
  hole.moveTo(-R, 0.62).lineTo(-R, SPRING); hole.absarc(0, SPRING, R, Math.PI, 0, true); hole.lineTo(R, 0.62); face.holes.push(hole);
  plate(lot.cut, face, 0.30, { bevel: 0.012, m: at(0, 0, 0.02), curve: 28 });
  const niche = heap(); curtain(niche, way([[-R, 0], [R, 0]]), 0.5, SPRING + R, { step: 0.1 }); pour(lot.tile, niche, at(0, 0, 0.05));
  const ring = heap();
  course(ring, archway(0, SPRING, R, 0, Math.PI, 0), eased([[-0.015, 0], [0.20, 0], [0.20, 0.05], [0.16, 0.085], [0.05, 0.085], [-0.015, 0.05]], 0.012, 1), { piece: 0.26 });
  course(ring, archway(0, SPRING, 1.06, 0, Math.PI, 0), eased([[-0.08, -0.34], [0.07, -0.34], [0.10, -0.30], [0.10, 0.07], [0.05, 0.11], [-0.08, 0.11]], 0.014, 1), { piece: 0.42 });
  pour(lot.cut, ring, at(0, 0, 0.32));
  for (const side of [-1, 1]) {
    block(lot.cut, [0.24, 0.10, 0.12], { m: at(side * (R + 0.10), SPRING - 0.05, 0.35), r: 0.018 });
    for (let k = 0; k < 3; k++) block(lot.cut, [0.19, 0.345, 0.06], { m: at(side * (R + 0.095), 0.80 + k * 0.35, 0.34), r: 0.01 });
    // a lamp on a bracket either side
    pipe(lot.brass, [V(side * 0.90, 1.18, 0.33), V(side * 0.90, 1.12, 0.44), V(side * 0.90, 1.14, 0.52), V(side * 0.90, 1.20, 0.54)], 0.013, { m, seg: 8 });
    lathe(lot.brass, [[0.055, 0], [0.05, 0.015], [0.02, 0.022]], { seg: 16, m: at(side * 0.90, 1.18, 0.32).multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2)) });
    lantern(lot, x + side * 0.90, LOWER + 1.20, z + 0.54, { size: 0.40, power: 1.1 });
  }
  medal(lot, at(0, SPRING + 0.16, 0.06), 0.37);
  // the keystone, in green iron between brass bands
  const key = (w0, w1, h) => { const s = new THREE.Shape(); s.moveTo(-w0 / 2, 0).lineTo(w0 / 2, 0).lineTo(w1 / 2, h).lineTo(-w1 / 2, h).closePath(); return s; }, KEY = SPRING + R - 0.045;
  plate(lot.iron, key(0.185, 0.265, 0.30), 0.10, { bevel: 0.010, m: at(0, KEY, 0.34) });
  for (const [y, w0, w1] of [[0.0, 0.200, 0.212], [0.252, 0.268, 0.282]]) plate(lot.brass, key(w0, w1, 0.048), 0.118, { bevel: 0.007, m: at(0, KEY + y, 0.34) });
  duckBoss(lot.brass, at(0, KEY + 0.150, 0.450).scale(V(0.085, 0.085, 0.05)), 12);
  // the spout: a brass lip under a scroll
  lathe(lot.brass, [[0.15, 0], [0.155, 0.02], [0.12, 0.04], [0.06, 0.05]], { seg: 28, m: at(0, 1.40, 0.05).multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2)) });
  pipe(lot.brass, [V(0, 1.40, 0.06), V(0, 1.425, 0.15), V(0, 1.420, 0.24), V(0, 1.375, 0.315), V(0, 1.300, 0.350)], (t) => 0.052 - t * 0.010, { m, seg: 18 });
  pipe(lot.brass, [V(0, 1.318, 0.342), V(0, 1.288, 0.356)], 0.051, { m, seg: 18 });
  // bowl, stem, basin
  const flute = { seg: 96, m: at(0, 0, 0.54) };
  lathe(lot.cut, [[0.12, 0.62], [0.15, 0.66], [0.28, 0.715], [0.41, 0.80], [0.475, 0.87], [0.485, 0.905], [0.455, 0.925], [0.425, 0.905], [0.38, 0.84], [0.25, 0.775], [0, 0.755]], { ...flute, flutes: [24, 0.020, 0.66, 0.875] });
  lathe(lot.brass, [[0.480, 0.858], [0.496, 0.862], [0.502, 0.872], [0.502, 0.905], [0.490, 0.918]], { seg: 64, m: at(0, 0, 0.54) });
  for (let i = 0; i < 26; i++) { const a = (i / 26) * TAU; ball(lot.trim, at(Math.cos(a) * 0.502, 0.888, 0.54 + Math.sin(a) * 0.502).scale(V(0.010, 0.010, 0.010)), 8); }
  lathe(lot.cut, [[0.21, 0.0], [0.21, 0.09], [0.15, 0.13], [0.095, 0.22], [0.085, 0.40], [0.11, 0.52], [0.15, 0.56], [0.125, 0.62]], { seg: 32, m: at(0, 0, 0.54) });
  const basin = way(arc(x, z + 0.42, 0.98, Math.PI, 0, 0.06).map(([a, b]) => [a, b])), wall = eased([[-0.09, 0], [0.09, 0], [0.09, 0.30], [0.14, 0.34], [0.14, 0.40, 0.02], [0.10, 0.44, 0.03], [-0.08, 0.44, 0.03], [-0.12, 0.40, 0.02], [-0.09, 0.34]], 0.012, 2).map((q) => ({ ...q, y: q.y + LOWER }));
  const round = way(Array.from({ length: 80 }, (_, k) => { const a = Math.PI - (k / 79) * Math.PI; return [x + Math.cos(a) * 0.98, z + 0.40 + Math.sin(a) * 0.98]; }));
  course(lot.cut, round, wall, { piece: 0.5, step: 0.08 });
  for (const side of [-1, 1]) course(lot.cut, way(side < 0 ? [[x - 0.98, z + 0.02], [x - 0.98, z + 0.41]] : [[x + 0.98, z + 0.41], [x + 0.98, z + 0.02]]), wall, { piece: 0.5 });
  const inner = heap(); floor(inner, [[x - 0.94, z + 0.05], ...Array.from({ length: 30 }, (_, k) => { const a = Math.PI - (k / 29) * Math.PI; return [x + Math.cos(a) * 0.92, z + 0.4 + Math.sin(a) * 0.92]; }), [x + 0.94, z + 0.05]], [], LOWER + 0.06); pour(lot.tile, inner);
  void basin;
  return { bowl: [x, LOWER + 0.929, z + 0.54, 0.43], basin: [x, LOWER + 0.36, z + 0.40, 0.90], spout: [x, LOWER + 1.294, z + 0.353] };
}

/** Round lamps in the pools' walls: a brass collar on four screws, and a ribbed lens. */
function poolLamps(lot) {
  const upper = [-2, 1.5, 5, 8.5, 10.8].flatMap((x) => [[x, -6.44], [x, 3.44]]), lower = Array.from({ length: 10 }, (_, i) => { const a = 0.62 + (i * TAU) / 10; return [GROTTO.x + Math.cos(a) * 4, GROTTO.z + Math.sin(a) * 4]; }).filter(([x, z]) => !(x > 2.6 && z > 11.6 && z < 14.8));
  for (const [edge, y, spots] of [[poolEdge, -0.60, upper], [basinEdge, -2.64, [...lower, [5.2, 12.3], [6.8, 12.3], [5.2, 14.1], [6.8, 14.1]]]]) for (let [x, z] of spots) {
    const grad = () => { const e = 0.01, gx = edge(x + e, z) - edge(x - e, z), gz = edge(x, z + e) - edge(x, z - e), l = Math.hypot(gx, gz) || 1; return [gx / l, gz / l]; };
    for (let i = 0; i < 6; i++) { const [gx, gz] = grad(), d = edge(x, z); x -= gx * d; z -= gz * d; }
    const [gx, gz] = grad(), into = V(-gx, 0, -gz), m = new THREE.Matrix4().makeBasis(V().crossVectors(into, V(0, 1, 0)), into, V(0, 1, 0)).setPosition(x, y, z);
    lathe(lot.brass, [[0.138, -0.03], [0.138, 0.010], [0.130, 0.022], [0.112, 0.028], [0.103, 0.022], [0.101, 0.008]], { seg: 36, m });
    lathe(lot.lens, [[0.102, 0.012], [0.086, 0.024], [0.060, 0.034], [0.030, 0.040], [0, 0.041]], { seg: 32, m });
    for (let i = 0; i < 4; i++) { const a = (i + 0.5) * (TAU / 4); ball(lot.trim, m.clone().multiply(new THREE.Matrix4().makeTranslation(Math.cos(a) * 0.121, 0.026, Math.sin(a) * 0.121)).scale(V(0.008, 0.005, 0.008)), 8); }
  }
}

/** Lays the whole ground into `lot`. Returns the ways that others build along. */
export function layGrounds(lot) {
  const lines = terraces(lot);
  poolLamps(lot);
  return { ...lines, fountain: wallFountain(lot), poolEdge, upperEdge };
}

export { meshOf };
