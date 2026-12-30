import { POSTS, HOUSE, EAVE } from './conservatory.js';
import { UPPER_FLOATS, GROTTO_FLOATS } from './physics.js';
import { FLOATS } from './floats.js';
import { PLAN } from './garden.js';
import { TOWER } from './waterways.js';
import { SLIDE_CURVES, evalCubic } from './circulation.js';
import { UPPER, LOWER, SEA, STAIRS, STAIR, SLIDE_MOUTH, GROTTO, basinEdge, upperEdge } from './grounds.js';
import { ROOM, ROOF, AISLE } from './bathhouse.js';
import { HEARTH } from './hearth.js';
import { SIGNPOST_POS, SIGNPOST_YAW } from './signpost.js';

// The ride: the eye keeps its place beside the duck. Only when something would hide the duck does it move, and by the least that helps.
const TAU = Math.PI * 2, DEG = Math.PI / 180;
/** Where the eye rides: from the duck. */
export const BESIDE = [-1.9, 1.35, 2.35];

const FLOAT_EXTRA_HEIGHT = {
  Flamingo: 1.75,
  PalmIsland: 1.76,
  RingMint: 0.50,
  RingSunset: 0.50,
  RingGrotto: 0.30,
  BeachBall: 0.48,
  BeachBallAshore: 0.52,
};

const FLOAT_RADIUS_OVERRIDE = {
  Flamingo: 1.35,
  PalmIsland: 1.15,
  RingMint: 0.75,
  RingSunset: 0.75,
  RingGrotto: 0.78,
  BeachBall: 0.55,
  BeachBallAshore: 0.50,
};

const POST_RADIUS = 0.46;
const POST_TOP = EAVE + 0.65;
const BASKET_RADIUS = 0.34;
const BASKET_BOTTOM = 3.15;
const BASKET_TOP = 4.30;
const PENDANT_RADIUS = 0.34;
const PENDANT_BOTTOM = 4.45;
const PENDANT_TOP = 5.25;
const LANTERN_RADIUS = 0.48;
const MONSTERA_RADIUS_SCALE = 0.62;
const MONSTERA_HEIGHT_SCALE = 2.20;
const ORCHID_RADIUS_SCALE = 0.44;
const ORCHID_HEIGHT_SCALE = 1.15;
const BLOOM_RADIUS = 0.40;
const BLOOM_HEIGHT = 0.90;
const MAPLE_TRUNK_SCALE = 0.34;
const MAPLE_CROWN_SCALE = 1.95;
const GREEN_TRUNK_SCALE = 0.42;
const GREEN_CROWN_SCALE = 2.15;
const TOWER_CORE_RADIUS = 1.02;
const TOWER_BOTTOM = -1.70;
const TOWER_TOP = 4.85;
const TOWER_LEG_ORBIT = 1.62;
const TOWER_LEG_RADIUS = 0.30;
const TOWER_LEG_TOP = 0.72;
const SLIDE_PIER_RADIUS = 0.36;
const SLIDE_POST_RADIUS = 0.22;
const SLIDE_POST_TOP = 1.15;
const WALL_RADIUS = 0.46;
const BALUSTRADE_TOP = 1.05;
const STAIR_PIER_RADIUS = 0.34;
const STAIR_PIER_HEIGHT = 1.75;
const HEARTH_RADIUS = 1.45;
const HEARTH_HEIGHT = 1.85;

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
export const wrapAngle = (a) => a - TAU * Math.floor((a + Math.PI) / TAU);

const slidePts = SLIDE_CURVES.flatMap((c, ci) => Array.from({ length: ci ? 100 : 101 }, (_, k) => evalCubic(...c, (k + (ci ? 1 : 0)) / 100)));
const slideSteps = slidePts.slice(1).map((p, i) => Math.hypot(p[0] - slidePts[i][0], p[1] - slidePts[i][1], p[2] - slidePts[i][2]));

/** Upright obstacles across the sanctuary, built from the scene's own placement tables. */
export function buildObstacles() {
  const list = [];
  const add = (x, z, radius, bottom, top, kind, seeThrough = false) => {
    list.push({ x, z, radius, bottom, top, kind, seeThrough });
  };

  for (let i = 0; i < POSTS.length; i++) {
    const [x, z] = POSTS[i];
    add(x, z, POST_RADIUS, UPPER, POST_TOP, 'post');
    if (i !== 1) {
      const [nx, nz] = POSTS[(i + 1) % POSTS.length];
      add((x + nx) * 0.5, (z + nz) * 0.5, BASKET_RADIUS, BASKET_BOTTOM, BASKET_TOP, 'basket');
    }
  }
  const rows = POSTS.slice(0, 4).map((p) => p[0]);
  for (const x of rows) {
    for (const z of [HOUSE.z - 3.35, HOUSE.z + 3.35]) {
      add(x, z, PENDANT_RADIUS, PENDANT_BOTTOM, PENDANT_TOP, 'pendant');
    }
  }

  for (const f of FLOATS) {
    const extra = FLOAT_EXTRA_HEIGHT[f.name];
    if (extra === undefined) continue;
    const match = UPPER_FLOATS.find((u) => Math.hypot(u.bx - f.at[0], -u.by - f.at[2]) < 0.25);
    const radius = FLOAT_RADIUS_OVERRIDE[f.name] ?? match?.r ?? f.reach;
    add(f.at[0], f.at[2], radius, f.at[1] - 0.35, f.at[1] + extra, 'float');
  }
  for (const f of GROTTO_FLOATS) {
    add(f.bx, -f.by, f.r, LOWER - 0.25, -1.2, 'grotto_float');
  }

  for (const [x, y, z] of PLAN.lanterns) {
    const k = y ? 0.96 : 0.92;
    add(x, z, LANTERN_RADIUS, y, y + 2.05 * k, 'lantern');
  }
  for (const [x, y, z, k] of PLAN.monsteras) {
    add(x, z, MONSTERA_RADIUS_SCALE * k, y, y + MONSTERA_HEIGHT_SCALE * k, 'monstera');
  }
  for (const [x, y, z, k] of PLAN.orchids) {
    add(x, z, ORCHID_RADIUS_SCALE * k, y, y + ORCHID_HEIGHT_SCALE * k, 'orchid');
  }
  for (const [x, z] of PLAN.blooms) {
    add(x, z, BLOOM_RADIUS, LOWER, LOWER + BLOOM_HEIGHT, 'bloom');
  }
  for (const [x, y, z, r] of PLAN.shrubs) {
    add(x, z, r, y, y + r * 1.15, 'shrub');
  }

  for (const { foot: [fx, fy, fz], crown: [cx, cy, cz], size } of PLAN.maples) {
    add(fx, fz, MAPLE_TRUNK_SCALE * size, fy, cy, 'maple_trunk');
    add(cx, cz, MAPLE_CROWN_SCALE * size, cy - 0.55 * size, cy + 1.55 * size, 'maple_crown');
  }
  for (const { foot: [fx, fy, fz], crown: [cx, cy, cz], size } of PLAN.greens) {
    add(fx, fz, GREEN_TRUNK_SCALE * size, fy, cy, 'green_trunk');
    add(cx, cz, GREEN_CROWN_SCALE * size, cy - 0.85 * size, cy + 1.75 * size, 'green_crown');
  }

  // The siphon column is clear glass: the eye stays outside it, while sight into it is open when the duck rides inside.
  add(TOWER.x, TOWER.z, TOWER_CORE_RADIUS, TOWER_BOTTOM, TOWER_TOP, 'tower', true);
  for (let k = 0; k < 4; k++) {
    const a = TAU / 8 + (k * TAU) / 4;
    add(
      TOWER.x + Math.cos(a) * TOWER_LEG_ORBIT,
      TOWER.z + Math.sin(a) * TOWER_LEG_ORBIT,
      TOWER_LEG_RADIUS,
      TOWER_BOTTOM,
      TOWER_LEG_TOP,
      'tower_leg',
    );
  }

  const [mx, , mz] = SLIDE_CURVES[0][0];
  for (const side of [-1, 1]) {
    add(mx + side * 0.86, mz + 0.60, SLIDE_POST_RADIUS, UPPER, SLIDE_POST_TOP, 'slide_post');
  }
  for (let i = 4; i < slidePts.length; i += 6) { // the trough's two rolled rims
    const [x, y, z] = slidePts[i], [bx, , bz] = slidePts[i - 4], l = Math.hypot(x - bx, z - bz);
    for (const side of [-0.68, 0.68]) add(x - ((z - bz) / l) * side, z + ((x - bx) / l) * side, 0.09, y - 0.1, y + 0.46, 'slide_side');
  }
  for (let k = 0; k < 64; k++) { // the lower pool's coping, but for where the canal leaves it
    const a = (k / 64) * TAU, x = GROTTO.x + Math.cos(a) * (GROTTO.r + 0.23), z = GROTTO.z + Math.sin(a) * (GROTTO.r + 0.23);
    if (basinEdge(x, z) > 0.15) add(x, z, 0.23, LOWER - 1, -1.70, 'rim');
  }
  let runDist = 0;
  let nextPier = 0.7;
  for (let i = 1; i < slidePts.length - 4; i++) {
    const prev = slidePts[i - 1];
    const cur = slidePts[i];
    runDist += Math.hypot(cur[0] - prev[0], cur[1] - prev[1], cur[2] - prev[2]);
    if (runDist < nextPier) continue;
    nextPier += 1.32;
    const under = cur[1] - 0.14;
    if (cur[2] >= 8.0 && under - LOWER >= 0.42) {
      add(cur[0], cur[2], SLIDE_PIER_RADIUS, LOWER, under, 'slide_pier');
    }
  }

  const stairFootZ = STAIR.z + STAIR.run * STAIR.treads + 0.22;
  for (const { x } of STAIRS) {
    for (const side of [-1, 1]) {
      add(x + side * (STAIR.wide / 2 + 0.22), stairFootZ, STAIR_PIER_RADIUS, LOWER, LOWER + STAIR_PIER_HEIGHT, 'stair_pier');
    }
  }

  for (let x = -16.5; x <= 16.5; x += 1.25) {
    let lo = 1.0;
    let hi = 11.5;
    for (let it = 0; it < 16; it++) {
      const m = (lo + hi) * 0.5;
      if (upperEdge(x, m) < 0) lo = m;
      else hi = m;
    }
    const z = (lo + hi) * 0.5 - 0.22;
    const inSlideMouth = Math.abs(x - SLIDE_MOUTH.x) < SLIDE_MOUTH.half + 0.35;
    const inStair = STAIRS.some((s) => Math.abs(x - s.x) < STAIR.wide / 2 + 0.35);
    const top = inSlideMouth ? -0.35 : inStair ? UPPER : UPPER + BALUSTRADE_TOP;
    add(x, z, WALL_RADIUS, LOWER, top, 'wall');
  }

  const bathTop = ROOF.eave + ROOF.high;
  for (let z = ROOM.z0; z <= ROOM.z1 + 0.9; z += 1.8) {
    add(ROOM.x1 + 1.0, z, 0.95, UPPER, bathTop, 'bathhouse');
  }
  for (let x = ROOM.x0; x <= ROOM.x1; x += 1.8) {
    add(x, ROOM.z1 + 0.85, 0.85, UPPER, bathTop, 'bathhouse');
  }
  for (const side of [-1, 1]) {
    add(-8.32, AISLE.z + side * 1.02, 0.28, UPPER, AISLE.eave, 'aisle_post');
  }

  add(HEARTH.x, HEARTH.z, HEARTH_RADIUS, LOWER, LOWER + HEARTH_HEIGHT, 'hearth');
  for (const along of [-0.8, 0, 0.8]) add(SIGNPOST_POS[0] + Math.cos(SIGNPOST_YAW) * along, SIGNPOST_POS[2] - Math.sin(SIGNPOST_YAW) * along, 0.42, SIGNPOST_POS[1], SIGNPOST_POS[1] + 2.8, 'signpost');

  return list;
}

export const OBSTACLES = buildObstacles();

/** Minimum safe eye height above the paving or water at (x, z). */
export function floorAt(x, z) {
  if (upperEdge(x, z) < 0.25) return UPPER + 0.12;
  if (z < 19.6) return LOWER + 0.12;
  return SEA + 0.35;
}

/** Exact signed distance from a 3D point to an upright cylinder (negative when inside). */
export function pointToCylinderDistance(p, ob) {
  const dr = Math.hypot(p.x - ob.x, p.z - ob.z) - ob.radius;
  const dy = p.y < ob.bottom ? ob.bottom - p.y : p.y > ob.top ? p.y - ob.top : 0;
  if (dr <= 0 && dy <= 0) {
    return Math.max(dr, -Math.min(p.y - ob.bottom, ob.top - p.y));
  }
  if (dr > 0 && dy > 0) return Math.hypot(dr, dy);
  return Math.max(dr, dy);
}

/** Distance from point to the nearest obstacle cylinder in the table. */
export function nearestObstacleDistance(point, obstacles = OBSTACLES) {
  let best = Infinity;
  for (let i = 0; i < obstacles.length; i++) {
    const d = pointToCylinderDistance(point, obstacles[i]);
    if (d < best) best = d;
  }
  return best;
}

function segmentHitsCylinder(a, b, ob, radiusPad = 0) {
  const r = ob.radius + radiusPad;
  if (ob.seeThrough) {
    const bt = Math.hypot(b.x - ob.x, b.z - ob.z);
    if (bt <= ob.radius + 0.05 && b.y >= ob.bottom - 0.6 && b.y <= ob.top + 0.25) return false;
  }
  const minY = a.y < b.y ? a.y : b.y;
  const maxY = a.y > b.y ? a.y : b.y;
  if (maxY < ob.bottom || minY > ob.top) return false;

  const ox = a.x - ob.x;
  const oz = a.z - ob.z;
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const aa = dx * dx + dz * dz;
  if (aa < 1e-12) {
    return ox * ox + oz * oz <= r * r;
  }
  const bb = 2 * (ox * dx + oz * dz);
  const cc = ox * ox + oz * oz - r * r;
  const disc = bb * bb - 4 * aa * cc;
  if (disc < 0) return false;
  const sq = Math.sqrt(disc);
  const inv = 0.5 / aa;
  const lo = Math.max(0, (-bb - sq) * inv);
  const hi = Math.min(1, (-bb + sq) * inv);
  if (lo > hi) return false;

  const y0 = a.y + lo * (b.y - a.y);
  const y1 = a.y + hi * (b.y - a.y);
  return Math.max(y0, y1) >= ob.bottom && Math.min(y0, y1) <= ob.top;
}

const SMALL = new Set(['orchid', 'bloom', 'shrub', 'basket', 'pendant', 'grotto_float']); // these are part of the picture, not in its way
const HIDING = OBSTACLES.filter((o) => !SMALL.has(o.kind) && !(o.kind === 'float' && o.top - o.bottom < 1.5));

/** True when nothing large stands between the eye and the target. */
export function hasFreeSight(eye, target, obstacles = HIDING, radiusPad = 0) {
  for (let i = 0; i < obstacles.length; i++) {
    if (segmentHitsCylinder(eye, target, obstacles[i], radiusPad)) return false;
  }
  return true;
}

/** Pushes a point outside every obstacle cylinder and above the floor. Mutates and returns eye. */
export function pushClearOfObstacles(eye, obstacles = OBSTACLES, margin = 0.2) {
  const floor = floorAt(eye.x, eye.z);
  if (eye.y < floor) eye.y = floor;
  for (let pass = 0; pass < 3; pass++) {
    let moved = false;
    for (let i = 0; i < obstacles.length; i++) {
      const ob = obstacles[i];
      if (eye.y < ob.bottom - margin || eye.y > ob.top + margin) continue;
      const dx = eye.x - ob.x;
      const dz = eye.z - ob.z;
      const d = Math.hypot(dx, dz);
      const need = ob.radius + margin;
      if (d < need) {
        if (eye.y > ob.top - 0.12 && eye.y <= ob.top + margin) {
          eye.y = ob.top + margin + 0.01;
          moved = true;
          continue;
        }
        const k = d > 1e-4 ? need / d : 0;
        eye.x = ob.x + (k ? dx * k : need);
        eye.z = ob.z + (k ? dz * k : 0);
        moved = true;
      }
    }
    const f2 = floorAt(eye.x, eye.z);
    if (eye.y < f2) eye.y = f2;
    if (!moved) break;
  }
  return eye;
}

const place = (duck, { az, el, far }) => ({ x: duck.x + Math.sin(az) * Math.cos(el) * far, y: duck.y + Math.sin(el) * far, z: duck.z + Math.cos(az) * Math.cos(el) * far });
const pose = (eye, duck) => {
  const x = eye.x - duck.x, y = eye.y - duck.y, z = eye.z - duck.z, far = Math.max(0.2, Math.hypot(x, y, z));
  return { az: Math.atan2(x, z), el: Math.asin(clamp(y / far, -0.99, 0.99)), far };
};

const AHEAD = [0, 0.5, 1, 1.5, 2], TURNS = [0]; // seconds looked ahead; ways round the duck, from its own place
for (let a = 15; a <= 165; a += 15) TURNS.push(a * DEG, -a * DEG);
const HIGH = 33 * DEG, HIGHEST = 44 * DEG, FASTEST = 33 * DEG, STAY = 2, BACK = 1.5, HANDS = 4, LIFT = 0.3, LEAP = 1.5;

/** Where the duck will be `t` seconds on: down the slide or toward it, round with the lower pool's current, or straight on. `off` metres from it the slide passes, at its point `from`. */
function ahead({ duck, v }, t, off, from) {
  const speed = Math.hypot(v.x, v.y, v.z); if (!t || speed < 0.02) return duck;
  const on = off < 0.6; let left = Math.max(speed, 1.6) * t - (on ? 0 : off), i = from;
  if (left > 0 && (on || (from === 0 && off < 2.5 && v.z > 0))) {
    for (; i < slideSteps.length && left > 0; i++) left -= slideSteps[i];
    const [x, y, z] = slidePts[i]; return { x, y, z };
  }
  const x = duck.x - GROTTO.x, z = duck.z - GROTTO.z, far = x * x + z * z, round = (x * v.z - z * v.x) / Math.max(far, 1);
  if (duck.y < LOWER && far < GROTTO.r ** 2 && Math.abs(round) * Math.sqrt(far) > speed * 0.7) { const a = round * t, c = Math.cos(a), n = Math.sin(a); return { x: GROTTO.x + x * c - z * n, y: duck.y, z: GROTTO.z + x * n + z * c }; }
  const to = { x: duck.x + v.x * t, y: duck.y + v.y * t, z: duck.z + v.z * t };
  to.y = Math.max(to.y, Math.min(duck.y, floorAt(to.x, to.z) - 0.33)); return to; // it comes down on the water, not through it
}

/** How much of the next two seconds something is in the way, 0 to 1; what is near in time counts more. */
export function hidden(ride, at) {
  let sum = 0, all = 0;
  for (const [i, duck] of ride.next.entries()) {
    const eye = place(duck, at), floor = floorAt(eye.x, eye.z), w = 1 / (1 + AHEAD[i]), under = eye.y < floor - LIFT; all += w; eye.y = Math.max(eye.y, floor);
    if (under || nearestObstacleDistance(eye, ride.about) < 0.45 || !hasFreeSight(eye, duck, ride.about, 0.05)) sum += w;
  }
  return sum / all;
}

/** Whether the eye would pass through something on its way to `goal`. */
function barred(ride, goal) {
  const { at } = ride, turn = wrapAngle(goal.az - at.az), all = Math.max(Math.abs(turn) / FASTEST, 1.5), n = Math.ceil(all / 0.2), last = AHEAD.length - 1;
  for (let i = 1; i <= n; i++) {
    const t = (all * i) / n, q = i / n, k = Math.min(last - 1, Math.floor(t / 0.5)), m = Math.min(1, t / 0.5 - k), [p, o] = [ride.next[k], ride.next[k + 1]];
    const duck = { x: p.x + (o.x - p.x) * m, y: p.y + (o.y - p.y) * m, z: p.z + (o.z - p.z) * m }, eye = place(duck, { az: at.az + turn * q, el: at.el + (goal.el - at.el) * q, far: at.far + (goal.far - at.far) * q });
    if (eye.y < floorAt(eye.x, eye.z) - LIFT || nearestObstacleDistance(eye, ride.about) < 0.25) return true;
  }
  return false;
}

/** The place that frees the sight with the least change: round the duck first, then nearer or farther, then higher. */
function choose(ride) {
  const { home, goal } = ride; let best = goal, least = Infinity;
  for (const el of new Set([home.el, Math.max(home.el, HIGH), Math.max(home.el, HIGHEST)])) for (const far of [home.far, clamp(home.far * 0.76, 1.2, 11), clamp(home.far * 1.24, 1.2, 11)]) for (const turn of TURNS) {
    const at = { az: home.az + turn, el, far };
    const cost = Math.abs(turn) + Math.abs(wrapAngle(at.az - goal.az)) * 0.7 + Math.abs(far - home.far) * 0.8 + (el - home.el) * 7;
    if (cost >= least) continue;
    let all = cost + hidden(ride, at) * 40; if (all < least && barred(ride, at)) all += 3;
    if (all < least) { least = all; best = at; }
  }
  return best;
}

/** Starts a ride beside `duck`, in its own place or, if that is hidden, already out of the way. A `still` one keeps to that place. */
export function startRide(duck, still = false) {
  const home = pose({ x: BESIDE[0], y: BESIDE[1], z: BESIDE[2] }, { x: 0, y: 0, z: 0 });
  const ride = { still, home, goal: home, at: home, speed: { az: 0, el: 0, far: 0 }, duck: { x: duck.x, y: duck.y, z: duck.z }, v: { x: 0, y: 0, z: 0 }, next: [], about: [], since: STAY, rest: 0, clear: 0, hands: 0, push: [0, 0, 0], give: [0, 0, 0] };
  lookAbout(ride); if (hidden(ride, home)) ride.at = ride.goal = choose(ride);
  return ride;
}
function lookAbout(ride) {
  let off = Infinity, from = 0; const { duck } = ride;
  for (let i = 0; i < slidePts.length; i++) { const [x, y, z] = slidePts[i], d = Math.hypot(x - duck.x, y - duck.y, z - duck.z); if (d < off) { off = d; from = i; } }
  ride.next = AHEAD.map((t) => ahead(ride, t, off, from));
  const reach = Math.max(4.1, ride.home.far * 1.24, ride.at.far) + 1 + Math.max(...ride.next.map((d) => Math.hypot(d.x - duck.x, d.z - duck.z)));
  ride.about = HIDING.filter((o) => Math.hypot(o.x - duck.x, o.z - duck.z) < reach + o.radius);
}

/** The duck is carried off while the eye stays: from there the ride comes after it. */
export function stayBehind(ride, eye, duck) {
  ride.at = pose(eye, duck); ride.speed = { az: 0, el: 0, far: 0 }; ride.push = [0, 0, 0]; ride.give = [0, 0, 0];
  ride.duck = { x: duck.x, y: duck.y, z: duck.z }; ride.v = { x: 0, y: 0, z: 0 };
}

/** The player has moved the eye: that is its place from now on, and nothing moves it for a while. */
export function takeOver(ride, eye, duck) {
  ride.home = ride.goal = ride.at = pose(eye, duck); ride.speed = { az: 0, el: 0, far: 0 }; ride.push = [0, 0, 0]; ride.give = [0, 0, 0];
  ride.hands = HANDS; ride.clear = 0;
}

/** One frame: the duck is at `duck` now; gives where the eye is. */
export function stepRide(ride, duck, dt) {
  const step = clamp(dt, 1e-4, 0.05), leapt = Math.hypot(duck.x - ride.duck.x, duck.y - ride.duck.y, duck.z - ride.duck.z) > LEAP, k = 1 - Math.exp(-step * 6);
  for (const c of ['x', 'y', 'z']) { ride.v[c] = leapt ? 0 : ride.v[c] + ((duck[c] - ride.duck[c]) / step - ride.v[c]) * k; ride.duck[c] = duck[c]; }
  ride.hands = Math.max(0, ride.hands - step); ride.since += step;
  if (!ride.hands && !ride.still) {
    lookAbout(ride);
    ride.clear = hidden(ride, ride.home) ? 0 : ride.clear + step;
    if (ride.goal !== ride.home && ride.clear > BACK && ride.since > STAY && !barred(ride, ride.home)) { ride.goal = ride.home; ride.since = 0; }
    else if ((ride.since > 0.8 || ride.goal === ride.home) && (ride.rest -= step) < 0) {
      ride.rest = 0.2; const now = hidden(ride, ride.goal), next = (ride.since > STAY ? now : now > 0.5) && choose(ride);
      if (next && hidden(ride, next) < now - 0.05) { ride.goal = next; ride.since = 0; }
    }
  }
  const { at, goal, speed } = ride, next = {};
  for (const c of ['az', 'el', 'far']) {
    const way = c === 'az' ? -wrapAngle(goal.az - at.az) : at[c] - goal[c], rate = 3, e = Math.exp(-rate * step), was = speed[c], limit = c === 'far' ? Math.max(1.5, Math.abs(way) * 1.5) : FASTEST;
    const moved = clamp((way + (was + rate * way) * step) * e - way, -limit * step, limit * step);
    next[c] = at[c] + moved; speed[c] = clamp((was - rate * (was + rate * way) * step) * e, -limit, limit);
  }
  ride.at = next;
  const eye = place(duck, next), out = [0, 0, 0], rate = 9, e = Math.exp(-rate * step); let most = 0;
  for (const t of [0, 0.15, 0.3]) { // out of the way of what is there now or in a moment, and not at a bound
    const at = { x: eye.x + ride.v.x * t, y: eye.y + ride.v.y * t, z: eye.z + ride.v.z * t }, to = pushClearOfObstacles({ ...at }), far = Math.hypot(to.x - at.x, to.y - at.y, to.z - at.z);
    if (far > most) { most = far; out[0] = to.x - at.x; out[1] = to.y - at.y; out[2] = to.z - at.z; }
  }
  for (const [i, c] of ['x', 'y', 'z'].entries()) {
    const way = ride.push[i] - out[i], was = ride.give[i];
    ride.push[i] += clamp((way + (was + rate * way) * step) * e - way, -2.4 * step, 2.4 * step); ride.give[i] = clamp((was - rate * (was + rate * way) * step) * e, -2.4, 2.4);
    eye[c] += ride.push[i];
  }
  return pushClearOfObstacles(eye, OBSTACLES, 0.1);
}
