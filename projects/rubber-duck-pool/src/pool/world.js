// Rubber Duck Pool — the world: two bodies of water (the big pool on the stone, the round one on the lawn below
// it) with a steady current in each, the terrace (the engine's block, held level), the rubber ducks (popped out of
// the middle of the big pool, taken away, picked up and thrown, dressed), the water slide that carries them down
// from the big pool to the round one, the round pool's drain and the clear tube that carries them back up, two
// inflatables and a beach ball. Fixed steps at 120 Hz (the floating things twice over).
import { createShallowWater, terrainGrid, regionMap } from '@lid/diorama/water.js';
import { createBlock } from '@lid/diorama/block.js';
import { createBubbles } from '@lid/diorama/bubbles.js';
import { createFloaters } from '@lid/diorama/floaters.js';
import { createFoam } from '@lid/diorama/foam.js';
import { pickBlock } from '@lid/diorama/view.js';
import { P } from './layout.js';
import { DUCK_FLOAT, MAX_DUCKS, DESIGNS, COMMON, FIRST, PROPELLER, nameOf, pickDesign, arrivalDesign, arrivalHat, wearable } from './ducks.js';
import { STATIONS } from './radio.js';
import { oceanAt } from './ocean.js';
import { offshore, isleH, isleNormal, isleSd } from './island.js';
import { createRescue, reachable } from './rescue.js';
import { ANSWERS, KINDS, createHouse } from './house.js';
import { give } from './habits.js';
import { COLLECTIBLES, GIFTS, giftOf, openShelf } from './collectibles.js';
import { COOLER_SITES } from './cooler-sites.js';
import { createCoolerState } from './cooler-state.js';
import { createSolids } from './solids.js';

const SPEED = 0.2;   // the current at 100%
const INTAKE_REACH = 0.45;
const RIDE_GAP = 0.21, RIDE_EASE = 6;   // on the slide a duck stays its own length behind the next, and slows down by this much a second for each unit it has left to there
const TUBE_SPEED = 1.8;   // the pump current carries ducks briskly through the clear return tube
const TUBE_EXIT_SPEED = 4.8;   // build the outlet speed inside the tube, then follow its downward mouth
const ARRIVE = [10, 20];   // a new duck every 10 to 20 seconds, of a design not in the pools yet, till all of them are
const DEFLATE = 4, REFILL = 45;
const ISLE_HALF = 9.8;   // the island's land reaches 9.55 from the middle   // seconds a held inflatable takes to go flat, and one let go to fill again
const SWAN_WAIT = 24;   // seconds between the swan's hops, give or take
const SWAN_HOP = 0.6, SWAN_LEAP = 1.3;   // its sideways speed on a hop, and on the leap into the pool
const SWAN_IN = 0.12, SWAN_OUT = 1 / 45;   // a second's chance that a duck the swan drifts into is scooped in, and that one inside hops out
const HOP_TIME = 0.45;   // a duck's hop over the swan's rim, in seconds
const DAY_SECONDS = 1800;   // a whole day goes by in thirty minutes
const FLY_WAIT = 25, FLY_OUT = 0.15, FLY_SPEED = 0.45;   // a flyer's rest between flights, chance of a sea trip, and flight speed
const DUCK_MID = 0.0725;   // from here the duck reaches about as far down as up: turned over, it takes the room it took
const TAU = Math.PI * 2;
const RACE_TIMEOUT = 600;
// Distance is from the sea chair's eye: 10–12 units reads offshore while keeping the placeholder visible.
// A 0.32 radian half-cone around the chair's look stays inside the seated 16:9 frame. The palms' crowns hide the middle
// of the sea from the chair: the sight check finds the open water at the cone's right-hand edge.
export const COLLECTIBLE_DELAY = Object.freeze([15, 45]), COLLECTIBLE_DISTANCE = Object.freeze([10, 12]), COLLECTIBLE_SHORE_MARGIN = .5;
export const COLLECTIBLE_VIEW_CONE = .32;
// The very first find (an empty book) is not left to chance: it comes adrift this long after the first sit.
export const COLLECTIBLE_FIRST_DELAY = 5;
// The largest item out at sea (a diorama at the sea scale, props.js): HALF, its half-width, which the sight line keeps
// clear of an occluder as seen at the occluder's distance; TALL, how far over the sea's mean level it reaches on a crest,
// for a sight line under a crown.
export const COLLECTIBLE_SIGHT_HALF = .2, COLLECTIBLE_SIGHT_TALL = .55;
const COLLECTIBLE_SEED = 0x51ed270b, COLLECTIBLE_ATTEMPTS = 256;
/** Whether nothing in occluders stands on the sight line from the sea chair's eye to at: a post ([x, z, radius]) anywhere
 * along it, a crown ([x, z, radius, low]) unless the line passes under its fronds' lowest tips, a chair's back ([x, z,
 * radius, , top]) unless the line to the item's foot passes over it. */
export function inSight(at, occluders) {
  const [ex, ey, ez] = P.SEATS[1].eye, dx = at[0] - ex, dz = at[1] - ez, l2 = dx * dx + dz * dz;
  return occluders.every(([x, z, r, low = -Infinity, top = Infinity]) => {
    const t = ((x - ex) * dx + (z - ez) * dz) / l2, R = r + COLLECTIBLE_SIGHT_HALF * Math.max(0, t), d2 = (x - ex) ** 2 + (z - ez) ** 2 - t * t * l2;
    if (d2 >= R * R) return true;
    const h = Math.sqrt((R * R - d2) / l2);
    if (t + h < 0 || t - h > 1) return true;
    // the line falls from the eye to the item's top, so it is highest where it comes into the disc
    return ey + (P.SEA + COLLECTIBLE_SIGHT_TALL - ey) * Math.max(0, t - h) < low || ey + (P.SEA - ey) * Math.min(1, t + h) > top;
  });
}
/** Which way an item at a place at sea lies from the sea chair's eye. */
const wayTo = ([x, z]) => Math.atan2(x - P.SEATS[1].eye[0], z - P.SEATS[1].eye[2]);
const GIFTS_APART = .6;   // of the view's half-cone
/** Open water in a view from the sea chair: az, which way it looks; half, how far to either side; occluders, what stands in
 * it. Well to one side of beside, a place already taken. */
function collectibleSpot(random, { az, half, occluders }, beside = null) {
  const seat = P.SEATS[1], [d0, d1] = COLLECTIBLE_DISTANCE, clear = (a) => !beside || Math.abs(a - wayTo(beside)) >= GIFTS_APART * half;
  const open = (a, r) => { if (!clear(a)) return null; const at = [seat.eye[0] + Math.sin(a) * r, seat.eye[2] + Math.cos(a) * r]; return inSight(at, occluders) && isleSd(...at) >= COLLECTIBLE_SHORE_MARGIN && reachable(at) ? at : null; };
  for (let attempt = 0; attempt < COLLECTIBLE_ATTEMPTS; attempt++) {
    const at = open(az + (random() * 2 - 1) * half, d0 + random() * (d1 - d0));
    if (at) return at;
  }
  // ponytail: the open water can be a sliver the random tries miss, so then a fixed sweep of the cone, 161 angles
  // from edge to edge, finds it
  for (let i = 0; i <= 160; i++) for (let r = d0; r <= d1; r += .25) { const at = open(az + half * (i / 80 - 1), r); if (at) return at; }
  throw new Error('No reachable collectible spawn in the sea chair view');
}
// A gift the boat did not go for: how fast it drifts on (units a second, after its first EASE seconds), straight out, and how
// far it has gone when it is over the horizon; the last of the way it dwindles to nothing.
const DRIFT = { speed: .45, ease: 5, far: 34, dwindle: .6 };
/** What a visit sets adrift: one missing find or, every page being found, the two gifts that offer(random) names (GIFTS).
 * An item: { id, kind, state, at, t, size }. hidden, till its time t; adrift at a place [x, z]; then aboard and collected, or
 * drifting (since t) and gone. size: 1, less as it goes. */
function createCollectibles(visit, now, initiallyCollected, occluders = [], offer) {
  const random = P.rng(visit ^ COLLECTIBLE_SEED), held = new Set(initiallyCollected);
  const items = COLLECTIBLES.map(({id,kind,shelf}) => ({id,kind,shelf,state:held.has(id) ? 'collected' : 'hidden',at:null,t:null,size:1}));
  let armed = false;
  const copy = ({id,kind,state,at,t,size}) => ({id,kind,state,at:at?.slice() ?? null,t,size});
  const chairView = { az: wayTo([P.SEATS[1].look[0], P.SEATS[1].look[2]]), half: COLLECTIBLE_VIEW_CONE, occluders };
  const api = {
    get list() { return items.map(copy); },
    get adrift() { return items.filter(item=>item.state==='adrift').map(copy); },
    /** Every page is found. */
    get full() { return items.every(item => item.state === 'collected' || giftOf(item.id)); },
    /** view: what the sea chair shows (collectibleSpot), for two things to lie in it; one is placed by the chair's own look. */
    arm(view = chairView) {
      if (armed) return;
      armed = true;
      const shelf = openShelf(id => items.find(item => item.id === id).state === 'collected');
      const missing = items.filter(item => item.state === 'hidden' && item.shelf === shelf);
      const picks = api.full ? offer(random).map(({id,kind}) => ({id,kind,state:'hidden',at:null,t:null,size:1})) : missing.length ? [missing[Math.floor(random() * missing.length)]] : [];
      const first = items.every(item => item.state !== 'collected'), r = random();   // drawn either way: the spot after it stays the same
      const t = now() + (first ? COLLECTIBLE_FIRST_DELAY : COLLECTIBLE_DELAY[0] + r * (COLLECTIBLE_DELAY[1] - COLLECTIBLE_DELAY[0]));
      picks.forEach((item, i) => { item.from = collectibleSpot(random, api.full ? view : chairView, picks[i - 1]?.from); });
      for (const item of picks) { item.t = t; if (!items.includes(item)) items.push(item); }
    },
    setCollected(ids) { for (const item of items) if (ids.includes(item.id)) { item.state='collected'; item.at=null; } },
  };
  return {api, step(time) {
      for (const item of items) {
        if (item.state === 'hidden' && item.t !== null && time >= item.t) { item.state='adrift'; item.at=item.from.slice(); }
        if (item.state !== 'drifting') continue;
        const age=time-item.t, way=DRIFT.speed*(age-DRIFT.ease*(1-Math.exp(-age/DRIFT.ease))), a=wayTo(item.from), u=Math.max(0,(way/DRIFT.far-DRIFT.dwindle)/(1-DRIFT.dwindle));
        item.at=[item.from[0]+Math.sin(a)*way,item.from[1]+Math.cos(a)*way]; item.size=1-u*u*(3-2*u);
        if (u>=1) { item.state='gone'; item.at=null; item.size=0; }
      }
    },
    /** The gifts still to come or to be fetched. */
    due() { return items.filter(item=>/hidden|adrift|aboard/.test(item.state)).map(item=>giftOf(item.id)).filter(Boolean); },
    /** The boat goes for id: the other gift drifts on. */
    letGo(id) { for (const item of items) if (item.state==='adrift' && item.id!==id && giftOf(item.id)) { item.state='drifting'; item.t=now(); } },
    board(id) { const item=items.find(item=>item.id===id && item.state==='adrift'); if (!item) return false; item.state='aboard'; item.at=null; return true; },
    returnAboard(ids) { const found=[]; for (const item of items) if (item.state==='aboard' && ids.includes(item.id)) { item.state='collected'; found.push(item.id); } return found; },
  };
}
/** The floating toys, sized for people (their looks: props.js, made in Blender): a flamingo ring and a yellow ring
 * with an inflatable palm in the big pool, a beach ball on the lawn. */
const ring16 = (R, r) => Array.from({ length: 16 }, (_, i) => { const a = (i / 16) * TAU; return [Math.cos(a) * R, 0, Math.sin(a) * R, r]; });
const ring = (R, r) => Array.from({ length: 10 }, (_, i) => { const a = (i / 10) * TAU; return [Math.cos(a) * R, 0, Math.sin(a) * R, r]; });
export const TOYS = [
  { kind: 'flamingo', spheres: ring(0.3, 0.103), rho: 0.12, at: [-0.5 * P.K, P.LU + 0.02, -0.55 * P.K] },
  { kind: 'palmring', spheres: ring(0.28, 0.11), rho: 0.12, at: [0.6 * P.K, P.LU + 0.02, -0.2 * P.K] },
  { kind: 'ball', spheres: [[0, 0, 0, 0.165]], rho: 0.25, at: [-0.925 * P.K, P.LAWN + 0.17, 1.6 * P.K] },
];

// One spot per catalogue item, in its order: all in the part of the big pool the pool chair looks over (its seated view
// and the standing overview, tests/seat-view.test.mjs), at least 0.6 from each other and clear of the floating toys'
// starting places. The sea chair faces the sea with the big pool behind it: a summon made there is seen on standing up.
const SUMMON_SPOTS = [[-1.9, -0.3], [0.3, 0.6], [-0.7, -0.5], [-2, -2], [-1.7, -1.2], [-1.7, 0.4], [-1, 0.6], [-0.4, 0.2], [-1.2, -0.1], [-2.5, 0.6], [-2.5, -1.1], [-2.5, -0.1]];
const SUMMON_RADIUS = 0.12, SUMMON_DENSITY = 0.25, SUMMON_CLEAR = 0.05;   // clear: the water kept between a summoned item and what already floats there
// Send it back: a gull comes down from high over the sea to just above the item (IN seconds), takes it out of the water
// (GRAB) and flies off the other way with it hanging below, fading out of sight (OUT). FAR and HIGH: where it comes from,
// beside and above the pool; HOVER: how high over the item it takes it; HANG: the item below the gull; CLEAR: the least
// it flies over the ground; FLAP: wing beats a second.
const FETCH_IN = 2.4, FETCH_GRAB = 0.6, FETCH_OUT = 2.8, FETCH_FAR = 12, FETCH_HIGH = 5, FETCH_HOVER = 0.2, FETCH_HANG = 0.14, FETCH_CLEAR = 0.35, FETCH_FLAP = 2.2;
const FETCH_HOLD = 8;   // while the book lies open over the pool (W.holdGulls) a gull waits to set out, so that it is seen; but not longer than this
// Where else a summoned item may go when its own spot is taken: open water in the big pool on a half-unit grid, deep
// enough (not the steps), clear of the slide's mouth and the ladder.
const SUMMON_GRID = (() => {
  const out = [];
  for (let x = P.MAIN[0]; x <= P.MAIN[2]; x += 0.5) for (let z = P.MAIN[1]; z <= P.MAIN[3]; z += 0.5)
    if (P.mainD(x, z) < -(SUMMON_RADIUS + 0.1) && P.terrainH(x, z) < P.LU - SUMMON_RADIUS - 0.02
      && Math.hypot(x - P.MOUTH[0], z - P.MOUTH[1]) > 0.6 && Math.hypot(x - P.MAIN[2], z + 0.6 * P.K) > 0.7) out.push([x, z]);
  return out;
})();

export function createWorld(opts = {}) {
  const R = P.rng(opts.seed || 14), dress = P.rng((opts.seed || 14) ^ 0x4a7);   // dress: what the ducks that come have on
  const T = terrainGrid(P.GN, P.HALF, P.terrainH);
  const water = createShallowWater({ N: P.GN, half: P.HALF, terrain: T, regions: regionMap(P.GN, P.HALF, T, P.regionSeed), levels: [P.LU, P.LL] });
  const block = createBlock({ half: P.HALF, tiltMax: P.TILT_MAX, g: P.G });
  block.kick = () => {};   // the terrace is stone: a hard landing never wobbles it
  const bubbles = createBubbles({ water, rand: R, terrainH: P.terrainH, decor: 40, max: 300 });
  const foam = createFoam(P.GN, P.HALF);
  const events = [];
  let selected = null;
  const W = { water, block, bubbles, foam, events, time: 0, firm: 0.5, reduced: !!opts.reduced, currentK: 1, ducks: [], toys: [],
    get selected() { return selected && W.ducks.includes(selected) ? selected : (selected = null); },
    set selected(d) { selected = d && W.ducks.includes(d) ? d : null; },
    slides: 0, returns: 0, made: 0, next: { colour: 0, hat: 0 }, rand: R };
  const cur = (x, z, out) => { P.current(x, z, out); out[0] *= SPEED * W.currentK; out[1] *= SPEED * W.currentK; return out; };
  // things thrown or carried out of the courtyard land on the island round it (its ground, out to ISLE_HALF) and stop at
  // its coast, as at a wall: they never go into the sea (only a flyer does)
  const inYard = (x, z) => Math.abs(x) <= P.HALF && Math.abs(z) <= P.HALF;
  const groundN = (x, z, out) => (inYard(x, z) ? P.terrainNormal(x, z, out) : isleNormal(x, z));
  const coast = (x, y, z, r, n) => {
    if (inYard(x, z)) return 0;
    const pen = isleSd(x, z) + r;
    if (pen <= 0) return 0;
    const e = 0.02, gx = isleSd(x + e, z) - isleSd(x - e, z), gz = isleSd(x, z + e) - isleSd(x, z - e), gl = Math.hypot(gx, gz) || 1;
    n[0] = -gx / gl; n[1] = 0; n[2] = -gz / gl;
    return pen;
  };
  // and they land on the props, knock against them and slide off them as they are drawn (solids.js)
  // (the lid each cooler shows, the hourglass as it stands or turns over)
  const solids = createSolids({ isOpen: (i) => W.coolers.isOpen(i), glass: () => W.glass || { turn: 0 } });
  // A thing asleep on a prop is not woken by the prop it lies on (floaters.js wakes a sleeper whose whole round
  // touches a solid): onProps wakes it when the prop moves from under it.
  const resting = [];
  const collide = (x, y, z, r, n) => coast(x, y, z, r, n) || (resting.some((b) => b.p[0] === x && b.p[2] === z) ? 0 : solids.collide(x, y, z, r, n));
  const floaters = createFloaters({ water, block, terrainH: isleH, terrainNormal: groundN, half: ISLE_HALF, rand: R, bubbles, wake: 0.35, current: cur, collide });
  /** A prop's top is ground to what stands on it (floaters.js counts only the terrain): it stops rolling there as on the
   * stone, rather than rolling off the seat it landed on. onProp tells that ground from the terrain's, which the swan's
   * settling on the deck takes for the terrain under it. A rubber thing grips a prop's top (a chair's canvas sloping to
   * its front, a cooler's lid) more than the floaters' own friction does: GRIP more, so it stays where it was put. */
  const tN = [0, 0, 0], GRIP = 0.5, SOAK = 0.6, SPIN = 4;
  /** The first of b's spheres that stands on a prop's top (its normal then in tN), or -1. */
  const onTop = (b) => {
    for (let i = 0; i < b.x.length; i++) { const X = b.x[i]; if (solids.collide(X[0], X[1] - 0.01, X[2], b.r[i], tN) > 0 && tN[1] > 0.5) return i; }
    return -1;
  };
  let coolerOpen = COOLER_SITES.map(() => false);
  const onProps = (dt) => {
    const open = W.coolers.open, turned = open.flatMap((v, i) => (v !== coolerOpen[i] ? [i] : [])), moved = turned.length > 0;
    for (const i of turned) events.push({ type: open[i] ? 'coolerOpen' : 'coolerShut', x: COOLER_SITES[i].at[0], y: COOLER_SITES[i].at[1], z: COOLER_SITES[i].at[2] });
    coolerOpen = open;
    resting.length = 0;
    for (const b of floaters.bodies) {
      if (b.state === 'held') { b.onProp = false; continue; }
      if (b.sleep) {   // asleep on a prop: woken when a cooler changes, the hourglass turns or its prop is gone
        if (b.onProp) { if (moved || W.glass.turn || onTop(b) < 0) { b.sleep = false; b.still = 0; } else resting.push(b); }
        continue;
      }
      if (b.ground <= 0.02 && !b.onProp) continue;   // on the terrain
      b.onProp = onTop(b) >= 0;
      if (!b.onProp) continue;
      b.ground = 0;
      const vn = b.v[0] * tN[0] + b.v[1] * tN[1] + b.v[2] * tN[2], t = [b.v[0] - vn * tN[0], b.v[1] - vn * tN[1], b.v[2] - vn * tN[2]], vt = Math.hypot(...t);
      const k = vt > 1e-9 ? Math.min(vt, GRIP * P.G * tN[1] * dt) / vt : 0;
      const up = vn > 0 ? vn * SOAK : 0;   // and it bounces off less
      for (let j = 0; j < 3; j++) { b.v[j] -= t[j] * k + tN[j] * up; b.w[j] *= 1 - SPIN * dt; }   // nor rocks and spins on there
    }
  };
  W.floaters = floaters;
  const summoned = [];   // { id, kind, body (null once a gull has it), fetch?: the gull on its way or carrying it, carry?: where it hangs }
  const floating = () => summoned.flatMap(item => item.body ? [item.body] : []);
  W.summons = {
    /** [{ id, kind, at: [x, z], state: 'floating' | 'taken' }]: 'taken' from Send it back until the gull has gone with it. */
    get list() { return summoned.map(({id,kind,body,carry,fetch}) => { const p = carry ?? body.p; return {id,kind,at:[p[0],p[2]],state:fetch ? 'taken' : 'floating'}; }); },
    has(id) { return summoned.some(item => item.id === id); },
    leaving(id) { return summoned.some(item => item.id === id && !!item.fetch); },
    /** Where a carried item hangs under its gull: { p, q, alpha } (copies), or null while it floats or is not there. */
    carried(id) { const item = summoned.find(s => s.id === id && s.carry); return item ? { p: item.carry.slice(), q: item.q.slice(), alpha: item.fetch.alpha } : null; },
    /** The gulls sent for items: [{ id, p: [x, y, z], flap: 0..1, alpha }], drawn as the island's gulls are. */
    get gulls() { return summoned.filter(s => s.fetch?.t > 0).map(({id,fetch:f}) => ({id,p:f.gull.slice(),flap:f.flap,alpha:f.alpha})); },
  };
  W.summon = (id, { restore } = {}) => {
    const i = COLLECTIBLES.findIndex(item => item.id === id);
    if (i < 0) return false;
    if (W.summons.has(id)) return 'present';
    // its own spot, else the other fixed spots, else the grid nearest it first: the first with clear water round it; if
    // none has, the one with the most room
    const own = SUMMON_SPOTS[i], room = ([sx,sz]) => Math.min(Infinity, ...floaters.bodies.map(b => Math.hypot(b.p[0] - sx, b.p[2] - sz) - b.rad - SUMMON_RADIUS));
    const spots = [own, ...SUMMON_SPOTS.filter((_, k) => k !== i), ...[...SUMMON_GRID].sort((a, b) => Math.hypot(a[0]-own[0], a[1]-own[1]) - Math.hypot(b[0]-own[0], b[1]-own[1]))];
    // in sight of the pool chair, not behind a float
    const [ex,,ez] = P.SEATS[0].eye, seen = ([sx,sz]) => { const dx = sx - ex, dz = sz - ez, l2 = dx*dx + dz*dz; return !W.inflatables.some(b => { const t = ((b.p[0]-ex)*dx + (b.p[2]-ez)*dz) / l2; return t > 0 && t < 1 && Math.hypot(b.p[0]-ex-dx*t, b.p[2]-ez-dz*t) < (b.reach ?? P.SWAN.R + P.SWAN.r) + SUMMON_RADIUS; }); };
    const {kind} = COLLECTIBLES[i], [x,z] = spots.find(s => room(s) >= SUMMON_CLEAR && seen(s)) ?? spots.find(s => room(s) >= SUMMON_CLEAR) ?? spots.reduce((best, s) => room(s) > room(best) ? s : best);
    const body = floaters.add({ spheres: [[0,0,0,SUMMON_RADIUS]], rho: SUMMON_DENSITY, p: [x,P.LU+0.02,z], mu: 0.3, e: 0.5 });
    body.summonId = id; body.reach = SUMMON_RADIUS;
    summoned.push({id,kind,body});
    if (!restore) events.push({type:'summoned',id,x,z});
    return 'placed';
  };
  /** Send it back: 'sent' (a gull is on its way), 'leaving' (one already is), 'absent' (not in the pool). */
  W.sendBack = id => {
    const item = summoned.find(s => s.id === id);
    if (!item) return 'absent';
    if (item.fetch) return 'leaving';
    if (item.body.state === 'held') floaters.throw(item.body, [0, 0, 0]);
    const a = R() * TAU, [x,,z] = item.body.p;
    item.fetch = { t: 0, held: 0, away: a + Math.PI * (0.6 + 0.8 * R()), from: [x + FETCH_FAR * Math.cos(a), P.LU + FETCH_HIGH, z + FETCH_FAR * Math.sin(a)], gull: null, alpha: 0, flap: R() };
    events.push({type:'sendBack',id});
    return 'sent';
  };
  const overGround = p => { p[1] = Math.max(p[1], isleH(p[0], p[2]) + FETCH_CLEAR); return p; };
  function stepFetches(dt) {
    for (const item of [...summoned]) {
      const f = item.fetch;
      if (!f || (W.holdGulls && f.t === 0 && (f.held += dt) < FETCH_HOLD)) continue;
      f.t += dt; f.flap = (f.flap + dt * FETCH_FLAP) % 1;
      if (f.t < FETCH_IN) {   // coming down, slowing, onto the item where it floats now
        const u = f.t / FETCH_IN, h = 1 - (1 - u) ** 2, [x,y,z] = item.body.p, top = y + FETCH_HOVER;
        f.gull = overGround([f.from[0] + (x - f.from[0]) * h, top + (f.from[1] - top) * (1 - u), f.from[2] + (z - f.from[2]) * h]);
        f.alpha = Math.min(1, u / 0.15);
        continue;
      }
      if (item.body) {   // taken: out of the water, so nothing floats into it or pushes it now
        f.low = f.gull.slice(); f.rise = item.body.p.slice(); item.carry = f.rise.slice(); item.q = item.body.q.slice();
        floaters.remove(item.body); item.body = null;
      }
      const g = f.t - FETCH_IN;
      if (g < FETCH_GRAB) {   // a dip to take it, and it comes up under the gull
        const v = g / FETCH_GRAB, s = v * v * (3 - 2 * v);
        f.gull = [f.low[0], f.low[1] - 0.06 * Math.sin(Math.PI * v), f.low[2]];
        item.carry = [f.low[0], f.rise[1] + (f.gull[1] - FETCH_HANG - f.rise[1]) * s, f.low[2]];
      } else if (g < FETCH_GRAB + FETCH_OUT) {   // up and away, faster and faster, fading
        const u = (g - FETCH_GRAB) / FETCH_OUT, d = 1.4 * FETCH_FAR * u * u;
        f.gull = overGround([f.low[0] + d * Math.cos(f.away), f.low[1] + (FETCH_HIGH + 1) * (1 - (1 - u) ** 2), f.low[2] + d * Math.sin(f.away)]);
        f.alpha = Math.min(1, (1 - u) / 0.2);
        item.carry = [f.gull[0], f.gull[1] - FETCH_HANG, f.gull[2]];
      } else { summoned.splice(summoned.indexOf(item), 1); events.push({type:'sentBack',id:item.id}); }
    }
  }
  // ----- the ducks -----
  const freeSlot = () => { for (let s = 0; s < MAX_DUCKS; s++) if (!W.ducks.some((d) => d.slot === s)) return s; return -1; };
  function makeDuck(p, colour, hat, v = [0, 0, 0]) {
    const slot = freeSlot();
    if (slot < 0) return null;
    const a = R() * TAU, body = floaters.add({ ...DUCK_FLOAT, p, q: [0, Math.sin(a / 2), 0, Math.cos(a / 2)] });
    body.v = v.slice(); body.w = [(R() - 0.5) * 2, (R() - 0.5) * 2, (R() - 0.5) * 2];
    const d = { slot, body, colour, hat: wearable(colour, hat), state: 'float', s: 0, vs: 0, wait: 0, laps: 0, id: ++W.made, inRound: 0 };
    d.stats = { slides: 0, lifts: 0, laps: 0, bestLap: null, lastLap: null, flights: 0, seaTrips: 0, rescued: 0 };
    d.name = nameOf(d.id);
    body.duck = d;
    W.ducks.push(d);
    return d;
  }
  /** Dropped in from above the middle of the big pool, tumbling a little. */
  function dropIn(d, spread = 1) {
    const b = d.body;
    b.p = [P.DROP[0] + (R() - 0.5) * 1.2 * spread, P.DROP[1], P.DROP[2] + (R() - 0.5) * 0.9 * spread];
    b.pickable = false; floaters.throw(b, [0, -0.2, 0]);
    b.w = [(R() - 0.5) * 3, (R() - 0.5) * 3, (R() - 0.5) * 3];
    d.state = 'float';
    if (d.hat === PROPELLER) d.flyT = FLY_WAIT * (0.6 + 0.8 * R());
  }
  /** It hops and spins, with its design's burst and voice. */
  function cheer(d) {
    const b = d.body;
    b.v[1] = 2 * DESIGNS[d.colour].hop; b.w = [b.w[0], (R() < 0.5 ? -1 : 1) * (6 + 6 * R()), b.w[2]];
    events.push({ type: 'voice', colour: d.colour, id: d.id, x: b.p[0], y: b.p[1], z: b.p[2] });
  }
  const LOOK = 1.6;   // seconds from a gift brought home to what comes of it, so that the player's eyes are there first (index.js chase)
  let brought = null;   // that gift: { hat: the hat it is, 0 for a new duck, id: the duck it is for, null till there is one, t: seconds left }
  const giveTo = (hat, { id }) => { brought = { hat, id, t: LOOK }; events.push({ type: 'gifted', id }); };
  /** The hat lands on a duck that wears none, the one being watched if it can, else the nearest to the sea chair, where it is
   * seen best (with none to be had it waits for one); or the new duck shows itself. */
  function stepGift(dt) {
    const { hat, id } = brought, able = (d) => d.state === 'float' && d.body.state !== 'held' && (!hat || (!d.hat && wearable(d.colour, hat))) && water.isWet(d.body.p[0], d.body.p[2]) && d.body.p[1] < P.LU + 0.2;
    if (id === null) {
      const [x, , z] = P.SEATS[1].eye, off = (d) => (d === W.selected ? 0 : Math.hypot(d.body.p[0] - x, d.body.p[2] - z)), [d] = W.ducks.filter(able).sort((a, b) => off(a) - off(b));
      if (d) giveTo(hat, d);
    } else if ((brought.t -= dt) <= 0) {
      const d = W.ducks.find((q) => q.id === id), can = d && able(d);
      if (can) { d.hat = hat || d.hat; cheer(d); }
      brought = can || !hat ? null : { hat, id: null };
    }
  }
  /** The two gifts of a visit with every page found: the reply the player waits for, or a bottle of any kind, and a hat that no duck wears and one without could. */
  function offer(random) {
    const pick = (list) => list[Math.floor(random() * list.length)], hats = GIFTS.filter((g) => g.kind === 'hat'), free = hats.filter((g) => !W.ducks.some((d) => d.hat === g.of)), fits = free.filter((g) => W.ducks.some((d) => !d.hat && wearable(d.colour, g.of)));
    return [giftOf(`reply-${W.house.promise() ?? pick(KINDS)}`), pick([fits, free, hats].find((list) => list.length))];
  }
  /** What comes of a gift the boat brought home (rescue.js); the duck it is for is in a 'gifted' event. */
  function bring(id, away) {
    const g = giftOf(id);
    if (g?.kind === 'hat' && !away) brought = { hat: g.of, id: null };
    const d = g?.kind === 'reply' && W.house.answer(g.of, away);
    if (d) giveTo(0, d);
  }
  let rescue, pending = new Set();
  function endRace() {
    W.race.running = false; W.race.endedAt = W.time;
    W.race.results.sort((a,b)=>(a.place ?? Infinity)-(b.place ?? Infinity));
    events.push({type:'raceEnd', results: W.race.results.map(r=>({...r}))});
  }
  function outOfRace(d) {
    if (!W.race.running || !pending.delete(d.id)) return;
    if (!pending.size) endRace();
  }
  W.startRace = ids => {
    const ducks=[...new Set(ids)].map(id=>W.ducks.find(d=>d.id===id)).filter(d=>d && d.hat!==PROPELLER && d.state==='float' && d.body.state!=='held' && water.isWet(d.body.p[0],d.body.p[2]));
    if (ducks.length<2 || ducks.length>4) return false;
    W.race={running:true,ids:ducks.map(d=>d.id),t:0,results:ducks.map(d=>({id:d.id,place:null,time:null}))};
    pending=new Set(W.race.ids);
    ducks.forEach((d,i)=>{ d.lapStart=null; d.lapLift=false; d.body.ghost=false; d.body.p=[P.DROP[0]+(i-(ducks.length-1)/2)*.35,P.DROP[1],P.DROP[2]]; floaters.throw(d.body,[0,-.2,0]); d.body.w=[0,0,0]; });
    events.push({type:'raceStart',ids:W.race.ids.slice()}); return true;
  };
  function slideStart(d) {
    d.stats.slides++;
    if (d.lapStart != null && d.lapLift) {
      const time=W.time-d.lapStart; d.stats.laps++; d.stats.lastLap=time; d.stats.bestLap=Math.min(d.stats.bestLap ?? Infinity,time);
      events.push({type:'lap',id:d.id,time});
      if (W.race.running && pending.delete(d.id)) {
        const place=W.race.results.filter(r=>r.place!==null).length+1, result=W.race.results.find(r=>r.id===d.id);
        result.place=place; result.time=W.race.t; events.push({type:'raceFinish',id:d.id,place,time:result.time});
        if (!pending.size) endRace();
      }
    }
    d.lapStart=W.time; d.lapLift=false;
  }
  let queue = 0, queueT = 0;
  /** n more ducks dropped in, one after another. Returns how many will come. */
  W.addDucks = (n = 1) => { const k = Math.max(0, Math.min(n, MAX_DUCKS - W.ducks.length - queue)); queue += k; return k; };
  /** Take a duck away: the one picked last, or the newest. */
  W.removeDuck = () => {
    const d = W.selected || W.ducks[W.ducks.length - 1];
    if (!d) return false;
    outOfRace(d);
    floaters.remove(d.body);
    W.ducks.splice(W.ducks.indexOf(d), 1);
    if (selected === d) selected = null;
    return true;
  };
  /** Colour or dress the chosen duck (or the ones to come, with none chosen). */
  W.setColour = (i) => { const d = W.selected; if (!d) W.next.colour = i; else if (d.hat !== PROPELLER || wearable(i, PROPELLER)) { d.colour = i; d.hat = wearable(i, d.hat); } };   // a flyer needs its head bare
  W.setHat = (i) => { if (W.selected) W.selected.hat = wearable(W.selected.colour, i); else W.next.hat = i; };
  W.mixUp = () => { for (const d of W.ducks) { const flyer = d.hat === PROPELLER; do d.colour = pickDesign(R); while (flyer && !wearable(d.colour, PROPELLER)); if (!flyer) d.hat = wearable(d.colour, Math.floor(R() * PROPELLER)); } };   // a flyer keeps its propeller
  /** A flyer: a duck in a propeller cap, dropped into the big pool. Now and then it takes off; some flights take it out to sea. */
  W.addFlyer = () => {
    const d = makeDuck(P.DROP.slice(), wearable(W.next.colour, PROPELLER) ? W.next.colour : 0, PROPELLER);
    if (!d) return null;
    dropIn(d); d.flyT = FLY_WAIT * (0.6 + 0.8 * R());
    events.push({ type: 'arrive', x: P.DROP[0], z: P.DROP[2], colour: d.colour, id: d.id });
    return d;
  };
  W.setCurrent = (k) => { W.currentK = Math.max(0, k); };
  W.setDamp = (d) => { water.damp = d; };
  const gone = b => !b || !floaters.bodies.includes(b) || W.summons.leaving(b.summonId);
  /** The hand the view picks things up with: a duck taken up becomes the chosen one, off the slide. */
  W.hand = {
    grab(b) {
      if (gone(b)) return;
      if (b.duck) { b.duck.lapStart=null; outOfRace(b.duck); W.selected = b.duck; if (['fly','slide','pump','tube','hop'].includes(b.duck.state)){if(b.duck.state==='fly')b.duck.flyT=FLY_WAIT*(0.6+0.8*R());b.duck.state='float';b.ghost=false;} events.push({ type: 'squeak', x: b.p[0], z: b.p[2], id: b.duck.id, colour: b.duck.colour }); }
      b.pickable = false;
      floaters.grab(b); W.hand.hold(b, b.p.slice());   // picked at the shore, it is on land from the first frame
    },
    hold: (b, p) => {
      if (gone(b)) return;
      const q = p.slice(), n = [0, 0, 0];
      for (let attempt = 0; attempt < 2; attempt++) {
        for (let k = 0, pen; k < 64 && (pen = coast(q[0], q[1], q[2], b.rad, n)) > 0; k++) { q[0] += n[0] * pen; q[2] += n[2] * pen; }
        if (coast(q[0], q[1], q[2], b.rad, n) <= .005) break;
        q[0] = b.p[0]; q[2] = b.p[2];
      }
      if (coast(q[0], q[1], q[2], b.rad, n) > .005) q[0] = q[2] = 0;
      floaters.hold(b, q);
    },   // never out over the sea
    throw: (b, v) => {
      if (gone(b)) return;
      if (b.duck && b.state === 'held') {
        const S = P.slide; let best = Infinity, along = 0, distance = 0, point = null;
        for (let i = 1; i < S.pts.length; i++) {
          const a = S.pts[i - 1], z = S.pts[i], dx = z[0] - a[0], dz = z[2] - a[2];
          const len = Math.hypot(dx, z[1] - a[1], dz), t = P.clamp(((b.p[0] - a[0]) * dx + (b.p[2] - a[2]) * dz) / (dx * dx + dz * dz || 1), 0, 1);
          const p = a.map((v, k) => v + (z[k] - v) * t), side = Math.hypot(b.p[0] - p[0], b.p[2] - p[2]);
          if (side < best) { best = side; along = distance + len * t; point = p; }
          distance += len;
        }
        // over a pool it goes back into the water: the upper pool's current takes it to the intake to wait its turn, and the round pool keeps it where the slide comes down
        if (!water.isWet(b.p[0], b.p[2]) && best <= .11 && b.p[1] >= point[1] - .11 && b.p[1] <= point[1] + .2) {
          // never into a rider: at the nearest place there is room, and by one at its pace
          const riders = W.ducks.filter((o) => o.state === 'slide'), dry = (s) => { const [x, , z] = S.at(s); return s > 0 && s < S.len && !water.isWet(x, z); };
          const s = [along, ...riders.flatMap((o) => [o.s - RIDE_GAP, o.s + RIDE_GAP]).filter(dry)].filter((q) => riders.every((o) => Math.abs(o.s - q) > RIDE_GAP - 1e-6)).reduce((m, q) => (Math.abs(q - along) < Math.abs(m - along) ? q : m), Infinity);
          if (s < Infinity) {
            b.duck.state = 'slide'; b.duck.s = s; b.duck.vs = riders.find((o) => Math.abs(o.s - s) < 2 * RIDE_GAP)?.vs ?? 0;
            const p = S.at(s), a = S.at(s - 0.03), yaw = Math.atan2(p[2] - a[2], p[0] - a[0]);
            b.p = [p[0], p[1] + .006, p[2]]; b.q = [0, Math.sin(-yaw / 2), 0, Math.cos(-yaw / 2)];
            floaters.grab(b); b.ghost = false; b.pickable = true; return;
          }
        }
      }
      floaters.throw(b, v);
    },
    /** A tap: a duck hops and spins with its design's visual burst ('voice' event: fx.js); a float bobs. */
    tap(b) {
      if (gone(b)) return;
      const d = b.duck;
      if (!d || d.state !== 'float') { b.v[1] += 0.8; events.push({ type: 'plop', x: b.p[0], z: b.p[2] }); return; }
      W.selected = d; cheer(d);
    },
  };

  /** A flyer takes off: to somewhere else in the pools, or (FLY_OUT of the time) out over the open side or the beach to the sea. */
  function takeOff(d) {
    const b = d.body, out = R() < FLY_OUT;
    let to = null, dir = null;
    if (out) {
      const front = R() < 0.5, along = (R() * 2 - 1) * (P.HALF - 0.5), off = offshore(front, along) + 0.6 * R();   // past the island's shore
      dir = front ? [0, 1] : [1, 0];
      to = front ? [along, P.SEA - 0.02, off] : [off, P.SEA - 0.02, along];
    } else {
      for (let k = 0; k < 30 && !to; k++) {
        const x = (R() * 2 - 1) * (P.HALF - 0.2), z = (R() * 2 - 1) * (P.HALF - 0.2);
        if (water.isWet(x, z) && Math.hypot(x - b.p[0], z - b.p[2]) > 0.5) to = [x, water.surface(x, z) + 0.02, z];
      }
      if (!to) { d.flyT = 5; return; }
    }
    const dist = Math.hypot(to[0] - b.p[0], to[2] - b.p[2]);
    floaters.grab(b); b.ghost = true; b.pickable = true; d.state = 'fly'; d.s = 0;
    d.fly = { a: b.p.slice(), b: to, T: 1.2 + dist / FLY_SPEED, H: 0.55 + 0.15 * dist, out, dir };
    d.lapStart=null; d.stats.flights++; events.push({type:'takeoff',id:d.id});
    events.push({ type: 'whee', x: b.p[0], z: b.p[2] });
  }

  /** Duck d thrown through the air from a to b, T seconds and H high. */
  function toss(d, a, b, T, H) {
    const l = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1;
    if (d.body.state !== 'held') floaters.grab(d.body);
    d.body.p = a.slice(); d.body.ghost = true; d.state = 'fly'; d.s = 0; d.lapStart = null;
    d.fly = { a: a.slice(), b, T, H, out: false, dir: [(b[0] - a[0]) / l, (b[2] - a[2]) / l], tossed: true };
    events.push({ type: 'whee', x: a[0], z: a[2] });
  }
  /** The floating ducks nearest (x, z), at most n of them, in the big pool. */
  const nearest = (x, z, n) => W.ducks.filter((d) => d.state === 'float' && d.body.state !== 'held' && d.hat !== PROPELLER && water.isWet(d.body.p[0], d.body.p[2]) && water.regionAt(d.body.p[0], d.body.p[2]) === P.UP)
    .sort((p, q) => Math.hypot(p.body.p[0] - x, p.body.p[2] - z) - Math.hypot(q.body.p[0] - x, q.body.p[2] - z)).slice(0, n);
  /** What the pool house's valves do out here (house.js): soap bubbles off both pools, the slide in a rush, the round pool turning. */
  let rushT = 0, called = false;
  function stepValves(dt) {
    const H = W.house, [rx, rz, rr] = P.ROUND;
    if (H.soap > 0) for (let i = 0; i < 2; i++) if (R() < dt * 34) {
      const round = R() < 0.35, a = R() * TAU, k = Math.sqrt(R()) * 0.9, x = round ? rx + Math.cos(a) * rr * k : (R() * 2 - 1) * P.HALF, z = round ? rz + Math.sin(a) * rr * k : (R() * 2 - 1) * P.HALF;
      if (water.isWet(x, z)) { const y = water.surface(x, z); events.push({ type: 'puff', kind: 'soap', at: [x, y, z], n: 1 + Math.floor(R() * 3) }); foam.add(x, z, 0.5, 0.05); }
    }
    if (H.boost > 0) {
      foam.add(P.MOUTH[0] + (R() - 0.5) * 0.2, P.MOUTH[1] - 0.05, 0.4, 0.05);
      if (H.boost > 2 && (rushT -= dt) < 0) { rushT = 1.5; const [d] = nearest(P.MOUTH[0], P.MOUTH[1], 1); if (d) toss(d, d.body.p, [P.MOUTH[0], P.LU + 0.03, P.MOUTH[1]], 0.75, 0.42); }
    } else rushT = 0;
    if (!(H.whirl > 0)) { called = false; return; }
    if (!called) {   // a few ducks and the beach ball are thrown in
      called = true; const inside = W.ducks.filter((d) => d.state === 'float' && d.inRound > 0).length;
      nearest(rx, rz, Math.max(0, 3 - inside)).forEach((d, i) => { const a = 2.1 * i + 0.4; toss(d, d.body.p, [rx + Math.cos(a) * rr * 0.55, P.LL + 0.03, rz + Math.sin(a) * rr * 0.55], 0.95 + 0.25 * i, 0.55); });
      const ball = W.toys.find((b) => b.toy === 'ball');
      if (ball && ball.state !== 'held') { const T = 1.0, q = [ball.p[0], ball.p[1] + 0.12, ball.p[2]], to = [rx - rr * 0.4, P.LL + 0.1, rz - rr * 0.3]; ball.p = q; floaters.throw(ball, [(to[0] - q[0]) / T, (to[1] - q[1]) / T + 0.5 * P.G * T, (to[2] - q[2]) / T]); }
    }
    for (let k = 0; k < 3; k++) { const q = rr * (0.12 + 0.82 * R()), a = W.time * 2.6 * (0.35 / (q / rr + 0.25)) + (k * TAU) / 3 - 3.2 * Math.log(q / rr + 0.12); foam.add(rx + Math.cos(a) * q, rz + Math.sin(a) * q, 0.12, 0.035); }
    water.addVolume(rx, rz, -0.0011, 0.13); { const a = R() * TAU; water.addVolume(rx + Math.cos(a) * rr * 0.8, rz + Math.sin(a) * rr * 0.8, 0.0011, 0.13); }
    if (R() < dt * 30) { const a = R() * TAU; bubbles.emit(rx + Math.cos(a) * 0.08, P.LL - 0.06 - 0.2 * R(), rz + Math.sin(a) * 0.08, 0.004 + 0.007 * R()); }
    const swirl = Math.min(1, H.whirl / 2);
    for (const b of [...W.ducks.filter((d) => d.state === 'float').map((d) => d.body), ...W.toys]) {
      const dx = b.p[0] - rx, dz = b.p[2] - rz, q = Math.hypot(dx, dz);
      if (b.state === 'held' || q > rr || b.p[1] > P.LL + 0.12) continue;
      const v = 1.05 * swirl * Math.min(1, q / 0.18), k = Math.min(1, dt * 5), n = q || 1;
      b.v[0] += ((-dz / n) * v - (dx / n) * 0.10 - b.v[0]) * k; b.v[2] += ((dx / n) * v - (dz / n) * 0.10 - b.v[2]) * k; b.sleep = false;
    }
  }

  // ----- the slide, the drain, the tube back up -----
  let drainT = 3;
  /** On a ride (the slide, the clear tube) a duck is drawn nose down or up along it, and leaning into its bends, more the
   * faster (bank): d.lean, which the body itself, upright and facing its way, knows nothing of. about: how high up the duck
   * it turns: at its foot on a ride, where it stands on the bed; thrown, at its middle, so that turned over it is still where
   * its body is and not in the duck beside it. */
  function lean(d, path, dt, bank) {
    const at = (s) => path.at(Math.max(0, Math.min(path.len, s))), a = at(d.s - 0.07), m = at(d.s), c = at(d.s + 0.07), k = 1 - Math.exp(-dt * 9);
    const ends = Math.min(Math.hypot(m[0] - a[0], m[2] - a[2]), Math.hypot(c[0] - m[0], c[2] - m[2])), turn = Math.atan2(c[2] - m[2], c[0] - m[0]) - Math.atan2(m[2] - a[2], m[0] - a[0]);
    const bend = ends > 0.03 ? Math.atan2(Math.sin(turn), Math.cos(turn)) / 0.07 : 0, up = Math.atan2(c[1] - a[1], Math.hypot(c[0] - a[0], c[2] - a[2]));
    const l = d.lean ??= { up: 0, roll: 0, about: 0 };
    l.up += (Math.max(-0.9, Math.min(0.9, up)) - l.up) * k; l.roll += (Math.max(-0.5, Math.min(0.5, bend * d.vs * d.vs * bank)) - l.roll) * k; l.about -= l.about * k;
  }
  function stepRides(dt) {
    const S = P.slide;
    for (const d of W.ducks) {
      const b = d.body;
      if (b.state === 'free' && d.state === 'float' && Math.min(b.airT, b.ground) > 0.05 && Math.hypot(b.v[0], b.v[2]) > 1.1) {   // thrown, it turns over in the air the way it goes, the faster the more; the body stays upright, this is only drawn
        const l = d.lean ??= { up: 0, roll: 0, about: 0 }, [x, y, z, w] = b.q, turn = Math.min(9, 2.4 * Math.hypot(b.v[0], b.v[2])) * dt, way = Math.atan2(b.v[0] * 2 * (x * z + w * y) + b.v[2] * (1 - 2 * (x * x + y * y)), b.v[0] * (1 - 2 * (y * y + z * z)) + b.v[2] * 2 * (x * z - w * y));
        l.up -= turn * Math.cos(way); l.roll += turn * Math.sin(way); l.about = Math.min(DUCK_MID, l.about + dt);
      } else if (d.lean && d.state !== 'slide' && d.state !== 'tube') {
        const near = (v) => Math.atan2(Math.sin(v), Math.cos(v)); d.lean.up = near(d.lean.up); d.lean.roll = near(d.lean.roll);
        const k = Math.exp(-dt * 7); d.lean.up *= k; d.lean.roll *= k; if (Math.abs(d.lean.up) + Math.abs(d.lean.roll) < 0.005) d.lean = null;   // off the ride, or down in the water, it comes level
      }
      if (d.state === 'fly') {   // in the air under its propeller: up, across, down
        const f = d.fly, k = d.s * d.s * (3 - 2 * d.s);
        d.s = Math.min(1, d.s + dt / f.T); d.spin = (d.spin || 0) + dt * 45;
        b.p = [0, 1, 2].map((i) => f.a[i] + (f.b[i] - f.a[i]) * k + (i === 1 ? f.H * Math.sin(Math.PI * d.s) + 0.015 * Math.sin(W.time * 7) : 0));
        b.pickable = isleSd(b.p[0], b.p[2]) <= 0;
        const yaw = Math.atan2(f.b[2] - f.a[2], f.b[0] - f.a[0]);
        b.q = [0, Math.sin(-yaw / 2), 0, Math.cos(-yaw / 2)]; b.v = [0, 0, 0]; b.w = [0, 0, 0];
        if (d.s >= 1) {
          b.pickable = false;
          if (f.out) { d.state = 'sea'; d.seaT = 0; W.escaped++; d.stats.seaTrips++; events.push({ type: 'escaped', id:d.id, x: b.p[0], z: b.p[2] }); }
          else if (f.tossed) {
            d.state = 'float'; b.ghost = false; floaters.throw(b, [f.dir[0] * 0.55, (-Math.PI * f.H) / f.T, f.dir[1] * 0.55]); b.w = [0, 0, 0];
            events.push({ type: 'splash', x: b.p[0], z: b.p[2], speed: 1.6 }); if (d.look?.kind === 2) { d.hiss = 3.2; events.push({ type: 'house', what: 'hiss', id: d.id, x: b.p[0], z: b.p[2] }); }
          } else { d.state = 'float'; b.ghost = false; floaters.throw(b, [0, -0.2, 0]); b.w = [0, 0, 0]; d.flyT = FLY_WAIT * (0.6 + 0.8 * R()); }
        }
        continue;
      }
      if (d.state === 'sea') {   // stranded just offshore, riding the swell until rescued
        b.pickable = false;
        d.seaT += dt; d.spin = (d.spin || 0) + dt * 2;
        const t = d.fly.b, [ux, uz] = d.fly.dir, x = t[0], z = t[2], [h, gx, gz] = oceanAt(x, z, W.time);
        b.p = [x, P.SEA + h - 0.02, z];
        // tilted with the wave under it, still facing the way it flew
        const n = [-gx, 1, -gz], nl = Math.hypot(...n), c = Math.sqrt((1 + n[1] / nl) / 2), s = Math.sqrt((1 - n[1] / nl) / 2) / (Math.hypot(n[0], n[2]) || 1);
        const yaw = Math.atan2(uz, ux), qy = [0, Math.sin(-yaw / 2), 0, Math.cos(-yaw / 2)], qt = [n[2] * s, 0, -n[0] * s, c];
        b.q = [qt[3] * qy[0] + qt[0] * qy[3] + qt[1] * qy[2] - qt[2] * qy[1], qt[3] * qy[1] - qt[0] * qy[2] + qt[1] * qy[3] + qt[2] * qy[0], qt[3] * qy[2] + qt[0] * qy[1] - qt[1] * qy[0] + qt[2] * qy[3], qt[3] * qy[3] - qt[0] * qy[0] - qt[1] * qy[1] - qt[2] * qy[2]];

        continue;
      }
      if (d.state === 'aboard' || d.state === 'house') { b.pickable = false; continue; }
      if (d.state === 'slide') {   // down the flume: faster as it goes, facing the way it is going
        const rush = W.house.boost > 0; d.vs = rush ? Math.min(2.6, d.vs + 3.2 * dt) : d.vs > 0.9 ? Math.max(0.9, d.vs - 2 * dt) : Math.min(0.9, d.vs + 0.9 * dt);
        for (const o of W.ducks) if (o.state === 'slide' && o.s > d.s) d.vs = Math.max(0, Math.min(d.vs, o.vs + (o.s - d.s - RIDE_GAP) * RIDE_EASE));
        d.s += d.vs * dt;
        const a = S.at(d.s - 0.03), p = S.at(d.s), yaw = Math.atan2(p[2] - a[2], p[0] - a[0]); lean(d, S, dt, 0.45);
        b.p = [p[0], p[1] + 0.006, p[2]]; b.v = [0, 0, 0]; b.w = [0, 0, 0]; b.q = [0, Math.sin(-yaw / 2), 0, Math.cos(-yaw / 2)];
        if (d.vs > 0.45 && Math.floor(W.time * 14) !== Math.floor((W.time - dt) * 14)) { const c = Math.cos(yaw), s = Math.sin(yaw); events.push({ type: 'puff', kind: 'bow', at: [p[0] + c * 0.07, p[1] + 0.015, p[2] + s * 0.07], n: 2, along: [c * d.vs, s * d.vs] }); }
        if (d.s >= S.len) {
          d.state = 'float'; b.pickable = false; W.slides++;
          const end=S.at(S.len),back=S.at(S.len-.08),direction=end.map((v,i)=>v-back[i]),length=Math.hypot(...direction)||1;
          floaters.throw(b, d.vs > 1.4 ? [direction[0]/length*d.vs*.42, 2.3, direction[2]/length*d.vs*.42] : [direction[0]/length*d.vs*.8, -0.05, direction[2]/length*d.vs*.8]);   // in a rush it is thrown up off the end
          events.push({ type: 'splash', x: b.p[0], z: b.p[2], speed: 1.2, slide: true });
        }
        continue;
      }
      if (d.state === 'hop') {   // over the swan's rim, in an arc
        const h = d.hop, sw = W.swan.p;
        if (h.inRing) h.b = [sw[0] + h.inRing[0], water.surface(sw[0], sw[2]) + 0.01, sw[2] + h.inRing[1]];   // into the ring wherever it has drifted
        d.s = Math.min(1, d.s + dt / HOP_TIME);
        b.p = [0, 1, 2].map((k) => h.a[k] + (h.b[k] - h.a[k]) * d.s + (k === 1 ? 0.16 * Math.sin(Math.PI * d.s) : 0)); b.v = [0, 0, 0]; b.w = [0, 0, 0];
        if (d.s >= 1) { d.state = 'float'; b.ghost = false; b.pickable = false; floaters.throw(b, [0, -0.1, 0]); b.w = [0, 0, 0]; }
        continue;
      }
      if (d.state === 'pump') {
        d.s=Math.min(1,d.s+dt/.6);const a=d.pumpFrom,t=P.tube.at(0),k=d.s*d.s*(3-2*d.s);
        const over=Math.min(1,k*1.6),far=Math.hypot(t[0]-a[0],t[2]-a[2]);   // drawn under the tube's rim, then up inside it
        b.p=[a[0]+(t[0]-a[0])*over,a[1]+(t[1]-a[1])*k-Math.min(.17,far)*Math.sin(Math.PI*k),a[2]+(t[2]-a[2])*over];b.v=[0,0,0];b.w=[0,0,0];
        if(d.s>=1){b.pickable=true;d.state='tube';d.s=0;d.vs=.8;}
        continue;
      }
      if (d.state === 'tube') {   // pumped up the clear tube, facing the way it is going; out of its mouth into the big pool
        const T = P.tube;
        const atOutlet = T.len - d.s < .65;
        d.vs = Math.min(atOutlet ? TUBE_EXIT_SPEED : TUBE_SPEED, d.vs + (atOutlet ? 18 : 2) * dt);
        d.s += d.vs * dt;
        const a = T.at(d.s - 0.03), p = T.at(d.s), yaw = Math.atan2(p[2] - a[2], p[0] - a[0]); lean(d, T, dt, 0.03);
        const tangent=T.at(Math.min(T.len,d.s+.03)).map((v,i)=>v-a[i]),len=Math.hypot(...tangent)||1;
        const floorOffset=(-P.TUBE_R+.025)*Math.sqrt(Math.max(0,1-(tangent[1]/len)**2));
        b.p = [p[0], p[1] + floorOffset, p[2]]; b.v = [0, 0, 0]; b.w = [0, 0, 0]; b.q = [0, Math.sin(-yaw / 2), 0, Math.cos(-yaw / 2)];
        if (d.s >= T.len) {
          d.state = 'float'; W.returns++; d.laps++; b.ghost = false; b.pickable = false;
          // Keep the speed and full mouth direction; no separate upward kick or animated flight path.
          const end=T.at(T.len),back=T.at(T.len-.08),direction=end.map((v,i)=>v-back[i]),length=Math.hypot(...direction)||1;
          floaters.throw(b, direction.map(v=>v/length*d.vs));
          events.push({ type: 'pop', x: b.p[0], z: b.p[2] });
        }
        continue;
      }
      if (b.state === 'held') continue;
      if (d.hat === PROPELLER && (d.flyT = (d.flyT ?? FLY_WAIT) - dt) < 0) { takeOff(d); continue; }
      const reg = water.isWet(b.p[0], b.p[2]) ? water.regionAt(b.p[0], b.p[2]) : -1;
      if (d.bounce > 0 && reg >= 0 && b.v[1] < -0.5 && b.p[1] < water.surface(b.p[0], b.p[2]) + 0.035) {   // pumped just right (house.js), it bounces off the water
        b.v[1] *= -0.80; water.addVolume(b.p[0], b.p[2], -0.0006, 0.07); foam.add(b.p[0], b.p[2], 0.5, 0.05); events.push({ type: 'plop', x: b.p[0], z: b.p[2] }, { type: 'squeak', id: d.id, colour: d.colour, x: b.p[0], z: b.p[2] });
      }
      // A duck touching the shallow entry step is carried back toward deep water, rather than left on the tile.
      if(reg===P.UP&&P.terrainH(b.p[0],b.p[2])>P.LU-.10){
        const dx=P.DROP[0]-b.p[0],dz=P.DROP[2]-b.p[2],len=Math.hypot(dx,dz)||1;
        b.v[0]+=dx/len*.65*W.currentK*dt;b.v[2]+=dz/len*.65*W.currentK*dt;
      }
      if (reg === P.UP) {
        easeOffTube(b, 0.10, dt);
        const x = b.p[0] - 0.4, z = b.p[2] + 0.66, l = Math.hypot(x, z); if (l < 0.6) { const k = 0.07 * W.currentK * dt * (1 - l / 0.6) / (l + 0.02); b.v[0] += (x + 0.01) * k; b.v[2] += z * k; }   // the eye of the big pool's round, where nothing moves: a duck slips off it
      }
      // near the slide's mouth, the outflow draws a duck in; one at a time onto the slide
      const dm = Math.hypot(b.p[0] - P.MOUTH[0], b.p[2] - P.MOUTH[1]);
      if (reg === P.UP && dm < INTAKE_REACH) {
        const k = 0.25 * W.currentK * dt * (1 - dm / INTAKE_REACH);
        b.v[0] += ((P.MOUTH[0] - b.p[0]) / (dm + 1e-3)) * k; b.v[2] += ((P.MOUTH[1] - b.p[2]) / (dm + 1e-3)) * k;
        const atIntake=dm<.11||(Math.abs(b.p[0]-P.MOUTH[0])<.14&&b.p[2]>P.MOUTH[1]);
        if(atIntake){
          if(!W.ducks.some(o=>o.state==='slide'&&o.s<.3)){
            floaters.grab(b);b.pickable=true;d.state='slide';d.s=0;d.vs=.15; slideStart(d);
            events.push({type:'whee',x:b.p[0],z:b.p[2],slide:true});
          }else{
            // The intake gate holds the next duck in the pool until the preceding rider clears the flume.
            b.p[2]=Math.min(b.p[2],P.MOUTH[1]);b.v[2]=Math.min(0,b.v[2]);
          }
        }
      }
      d.inRound = reg === P.LO ? d.inRound + dt : 0;
    }
    for (const b of [...W.toys, ...floating()]) {   // the toys float clear of the slide's mouth and the rim; one that ends up in the round pool comes back out of the fountain
      const dm = Math.hypot(b.p[0] - P.MOUTH[0], b.p[2] - P.MOUTH[1]);
      if (b.state !== 'held' && water.isWet(b.p[0], b.p[2]) && water.regionAt(b.p[0], b.p[2]) === P.UP) { easeOffRim(b, b.reach, dt); easeOffTube(b, b.reach, dt); }
      const inLo = b.state !== 'held' && b.toy !== 'ball' && water.isWet(b.p[0], b.p[2]) && water.regionAt(b.p[0], b.p[2]) === P.LO;
      b.inRound = inLo ? (b.inRound || 0) + dt : 0;
      if (b.inRound > 15) { b.inRound = 0; b.p = [P.LANDING[0],P.LU+.12,P.LANDING[1]]; floaters.throw(b, [0, 0.1, 0.15]); events.push({ type: 'pop', x: b.p[0], z: b.p[2] }); }
      if (dm < 0.6 && b.state !== 'held') { const k = 0.3 * dt * (1 - dm / 0.6); b.v[0] += ((b.p[0] - P.MOUTH[0]) / (dm + 1e-3)) * k; b.v[2] += ((b.p[2] - P.MOUTH[1]) / (dm + 1e-3)) * k; }
    }
    // the drain: now and then it takes a duck that has come round to the middle of the round pool; the more
    // there are in the round pool, the oftener, so they don't pile up there while the big pool empties
    if ((drainT -= dt) < 0) {
      const crowd = W.ducks.reduce((n, x) => n + (x.state === 'float' && x.inRound > 0 ? 1 : 0), 0);
      drainT = 2.5 / Math.max(0.3, W.currentK) / Math.max(1, crowd / 6);
      let d = null, best = P.ROUND[2] * 0.7;
      for (const x of W.ducks) { const r = Math.hypot(x.body.p[0] - P.PUMP.at[0], x.body.p[2] - P.PUMP.at[1]); if (x.state === 'float' && x.body.state !== 'held' && x.inRound > 6 && r < best) { best = r; d = x; } }
      // a duck in the tube touches nothing outside it (ghost) until it drops out of the mouth
      if (d) { d.stats.lifts++; d.lapLift=true; floaters.grab(d.body); d.body.ghost = true; d.body.pickable = true; d.pumpFrom=d.body.p.slice();d.state = 'pump'; d.s = 0; d.inRound = 0; events.push({ type: 'gurgle', x: P.PUMP.at[0], z: P.PUMP.at[1] }); }
    }
  }

  /** The big pool's rim stands only 0.05 above its water: a float reaching within a hand of it (reach: its outer
   * radius) is eased back toward the middle before it touches, so the current never holds it against the rim, where
   * it shook on the stone (or washes it over). */
  /** The tube's mouth dips to the water: what floats goes round it, not through its glass. */
  function easeOffTube(b, reach, dt) {
    const x = b.p[0] + 2.17, z = b.p[2] + 0.15, l = Math.hypot(x, z) || 1, over = P.TUBE_R + 0.03 + reach - l;
    if (z > 0 && x < 0.7) b.v[0] += 0.22 * W.currentK * dt;   // out of the corner behind it
    if (over <= 0 || b.p[1] > P.LU + 0.12) return;
    const nx = x / l + (z > 0 ? 0.7 : 0), nz = z / l, into = Math.min(0, b.v[0] * nx + b.v[2] * nz), push = over * 60 * dt - into * Math.min(1, dt * 12);
    b.v[0] += nx * push * 0.4; b.v[2] += nz * push * 0.4;
  }
  function easeOffRim(b, reach, dt) {
    const e = 0.02, over = reach + 0.06 + P.mainD(b.p[0], b.p[2]);
    if (over <= 0) return;
    const gx = P.mainD(b.p[0] + e, b.p[2]) - P.mainD(b.p[0] - e, b.p[2]), gz = P.mainD(b.p[0], b.p[2] + e) - P.mainD(b.p[0], b.p[2] - e), gl = Math.hypot(gx, gz) || 1;
    const out = (b.v[0] * gx + b.v[2] * gz) / gl;
    const push = (over * 3 + Math.max(0, out) * 0.4) * dt * 60;
    b.v[0] -= (gx / gl) * push; b.v[2] -= (gz / gl) * push;
  }

  // ----- the swan: on dry stone it creeps toward the big pool a hop at a time, then leaps in; afloat there it is a float
  // like any other (it can sit in the slide's mouth, or hold a duck in its ring); anywhere else (lifted out onto the stone,
  // washed over the rim into the round pool) it makes its way back -----
  /** A duck hops in an arc to 'to', or into the swan's ring at inRing [x, z] from its middle (its body carried, passing through things). */
  function hopDuck(d, to, inRing = null) {
    const sw = W.swan.p;
    if (inRing) to = [sw[0] + inRing[0], water.surface(sw[0], sw[2]) + 0.01, sw[2] + inRing[1]];
    floaters.grab(d.body); d.body.ghost = true; d.body.pickable = true; d.state = 'hop'; d.s = 0; d.hop = { a: d.body.p.slice(), b: to, inRing };
    events.push({ type: 'squeak', x: to[0], z: to[2], id: d.id, colour: d.colour });
  }
  /** Afloat, the swan scoops in a duck it drifts into (two at most), and now and then one inside hops out. */
  function scoop(dt) {
    const s = W.swan, c = s.p, S = P.SWAN, inner = S.R - S.r;
    const near = W.ducks.filter((d) => d.state === 'float' && d.body.state !== 'held').map((d) => ({ d, dx: d.body.p[0] - c[0], dz: d.body.p[2] - c[2] }));
    let inside = near.filter((q) => Math.hypot(q.dx, q.dz) < inner).length;
    for (const { d, dx, dz } of near) {
      const r = Math.hypot(dx, dz) || 1e-6, ux = dx / r, uz = dz / r;
      if (r < inner) {
        if (R() >= SWAN_OUT * dt) continue;
        for (const turn of [0, 1.6, -1.6, Math.PI]) {   // out over the rim the way it faces, else to the side or back: wherever there is water
          const ax = ux * Math.cos(turn) - uz * Math.sin(turn), az = ux * Math.sin(turn) + uz * Math.cos(turn), to = [c[0] + ax * (S.R + S.r + 0.12), 0, c[2] + az * (S.R + S.r + 0.12)];
          if (!water.isWet(to[0], to[2]) || water.regionAt(to[0], to[2]) !== P.UP) continue;
          to[1] = water.surface(to[0], to[2]) + 0.01; hopDuck(d, to); events.push({ type: 'swanOut', x: to[0], z: to[2] });
          break;
        }
      } else if (r < S.R + S.r + 0.1 && inside < 2) {
        const coming = (s.v[0] - d.body.v[0]) * ux + (s.v[2] - d.body.v[2]) * uz;   // the swan drifting into it
        if (coming > 0.01 && R() < SWAN_IN * dt) { hopDuck(d, null, [ux * 0.05, uz * 0.05]); inside++; events.push({ type: 'swanScoop', x: c[0], z: c[2] }); }
      }
    }
  }
  function stepSwan(dt) {
    const b = W.swan, S = P.SWAN;
    if (b.state === 'held') return;
    const wet = b.submerged > 0 && water.isWet(b.p[0], b.p[2]), home = wet && water.regionAt(b.p[0], b.p[2]) === P.UP;
    if (home) {
      if (W.swanAway > 1.5) events.push({ type: 'swanIn', x: b.p[0], z: b.p[2] });   // back after a real absence, not a bob
      W.swanAway = 0;
      easeOffRim(b, S.R + S.r, dt);
      scoop(dt);
      return;
    }
    W.swanAway += dt;
    if ((!wet && b.ground > 0.05) || (W.swanT -= dt) > 0) return;   // a hop from standing on the ground, or a leap out of the round pool
    W.swanT = SWAN_WAIT * (0.7 + 0.6 * R());
    const dx = S.into[0] - b.p[0], dz = S.into[1] - b.p[2], d = Math.hypot(dx, dz) || 1;
    const moved = W.swanLast ? Math.hypot(b.p[0] - W.swanLast[0], b.p[2] - W.swanLast[1]) : 1;
    W.swanLast = [b.p[0], b.p[2]];
    const leap = wet || P.mainD(b.p[0], b.p[2]) < S.R + 0.2 || moved < 0.02;   // out of the round pool, at the edge, or stuck at a step: a leap
    const k = wet ? 1.1 : leap ? SWAN_LEAP : SWAN_HOP, up = wet ? 2.5 : leap ? 1.5 : 0.9;   // up out of the round pool it has 0.2 more to climb
    floaters.throw(b, [(dx / d) * k, up, (dz / d) * k]);
    b.w = [0, 0, 0];   // a hop, not a tumble
    events.push({ type: leap ? 'leap' : 'hop', x: b.p[0], z: b.p[2] });
  }

  // The ring's many ground contacts can keep trading tiny angular impulses forever on a flat deck.
  // Settle that passive contact only; thrown/held bodies, slopes and buoyancy keep the full solver.
  function settleSwanOnDeck(dt) {
    const b=W.swan;
    if(b.state==='held'||b.sleep||b.submerged>0||b.ground>.02||b.onProp||Math.hypot(...b.v)>.16||Math.hypot(...b.w)>1.2||floaters.up(b)[1]<.98) { b.deckQuiet=0;return; }
    const heights=b.x.map(p=>isleH(p[0],p[2]));
    if(Math.max(...heights)-Math.min(...heights)>.004) { b.deckQuiet=0;return; }
    b.deckQuiet=(b.deckQuiet||0)+dt;
    if(b.deckQuiet<.2)return;
    const yaw=2*Math.atan2(b.q[1],b.q[3]);
    b.q=[0,Math.sin(yaw/2),0,Math.cos(yaw/2)];
    b.p[1]=Math.max(...heights)+P.SWAN.r+.0005;
    b.v=[0,0,0];b.w=[0,0,0];b.sleep=true;b.still=1;b.wetSleep=false;b.hSleep=-9;
  }

  // ----- the hourglass (a minute of sand; when it has run out it is turned over, or when clicked) and the radio -----
  const GLASS_RUN = 60, GLASS_TURN = 1.4;
  W.turnGlass = () => { if (W.glass.turn) return false; W.glass.turn = 1e-3; events.push({ type: 'turn', x: P.HOURGLASS[0], z: P.HOURGLASS[1] }); return true; };
  /** The time of day: set the hour (0 to 24), or stop and start the clock. */
  W.setHour = (h) => { W.day.hour = ((h % 24) + 24) % 24; };
  W.setDayRun = (v) => { W.day.run = !!v; };
  /** Turn the radio's dial to the next station, or off after the last. Returns the station (0: off). */
  W.tuneRadio = () => { W.station = (W.station + 1) % (STATIONS.length + 1); W.radio = W.station > 0; events.push({ type: 'radio', x: P.RADIO[0], z: P.RADIO[1] }); return W.station; };
  function stepGlass(dt) {   // s: the share of the sand run down; turn: 0 standing, else how far over it is; turns: how often it was
    const g = W.glass;
    if (g.turn) { if ((g.turn += dt / GLASS_TURN) >= 1) { g.turn = 0; g.s = 1 - g.s; g.wait = 0; g.turns++; } }
    else if (g.s < 1) g.s = Math.min(1, g.s + dt / GLASS_RUN);
    else if ((g.wait += dt) > 4) W.turnGlass();
  }
  W.coolers = createCoolerState(COOLER_SITES.length);

  let acc = 0, shimmer = 0.4, collectibles;
  function stepTick() {
    const dt = 1 / 120;
    block.step(dt, W.firm, W.reduced);
    if (queue > 0 && (queueT -= dt) < 0) {   // new ducks dropped into the big pool
      queueT = 0.45; queue--;
      const d = makeDuck(P.DROP.slice(), W.next.colour, W.next.hat);
      if (d) { dropIn(d); events.push({ type: 'arrive', x: P.DROP[0], z: P.DROP[2], colour: d.colour, id: d.id }); }
    }
    if (W.arrivals && (W.arriveT -= dt) < 0) {   // now and then a duck of a design not in the pools yet drops in (ducks.js arrivalDesign)
      W.arriveT = ARRIVE[0] + (ARRIVE[1] - ARRIVE[0]) * R();
      const due = collectibles.due();   // what the boat may yet bring does not come by itself first
      const colour = arrivalDesign(R, new Set([...W.ducks.map((d) => d.colour), ...due.flatMap((g) => (g.kind === 'reply' ? ANSWERS[g.of] : []))]));
      const d = colour === null ? null : makeDuck(P.DROP.slice(), colour, arrivalHat(dress, colour, new Set([...W.ducks.map((q) => q.hat), ...due.filter((g) => g.kind === 'hat').map((g) => g.of), brought?.hat])));
      if (d) { dropIn(d); events.push({ type: 'arrive', x: d.body.p[0], z: d.body.p[2], colour: d.colour, id: d.id }); }
    }
    // the inflatables (the rings and the swan): held, pressed or carried, the air goes out of them; let go, they fill again
    for (const b of W.inflatables) {
      const held = b.state === 'held';
      b.deflate = held ? Math.min(1, b.deflate + dt / DEFLATE) : Math.max(0, b.deflate - dt / REFILL);
    }
    if (W.day.run) W.day.hour = (W.day.hour + (dt * 24) / DAY_SECONDS) % 24;
    if (W.race.running) { W.race.t+=dt; if (W.race.t>=RACE_TIMEOUT) endRace(); }
    stepRides(dt);
    W.house.step(dt); stepValves(dt);
    collectibles.step(W.time + dt); if (brought) stepGift(dt);
    rescue.step(dt);
    stepSwan(dt);
    stepGlass(dt); solids.pose();
    floaters.feed();
    for (let k = 0; k < 2; k++) { floaters.step(dt / 2); onProps(dt / 2); }
    settleSwanOnDeck(dt);
    if (!W.reduced) for (const d of W.ducks) give(d, dt, d.body.state === 'held');
    for (const e of floaters.events) if (e.type === 'splash' || e.type === 'knock' || e.type === 'land') events.push({ type: e.type, x: e.x, z: e.z, speed: e.speed });
    for (const e of events) if (e.type === 'splash' && e.speed >= 0.7) for (let k = 0; k < 12; k++) foam.add(e.x + 0.12 * Math.cos(k * TAU / 12), e.z + 0.12 * Math.sin(k * TAU / 12), 0.30 * Math.min(1.6, e.speed), 0.085);   // the white it leaves
    floaters.events.length = 0;
    stepFetches(dt);
    for (const x of [...W.ducks.filter((d) => d.state === 'float').map((d) => d.body), ...W.toys, ...floating(), W.swan]) {   // anything lost off the edge comes back into the big pool
      if (x.state !== 'held' && (x.p[1] < 0.4 || !x.p.every(Number.isFinite))) { if (x.duck) dropIn(x.duck); else Object.assign(x, { p: [P.LANDING[0], P.LU + 0.1, P.LANDING[1]], v: [0, 0, 0], w: [0, 0, 0] }); }
    }
    const f = (0.6 * water.g()) / P.G;
    water.step(dt, block.g[0] * f, block.g[2] * f);
    if (!W.reduced && (shimmer -= dt) < 0) {   // idle shimmer: the water is never dead flat
      shimmer = 0.25 + R() * 0.5;
      for (let t = 0; t < 10; t++) {
        const x = (R() * 2 - 1) * (P.HALF - 0.1), z = (R() * 2 - 1) * (P.HALF - 0.1);
        if (water.isWet(x, z)) { water.addVolume(x, z, (R() < 0.5 ? -1 : 1) * 0.00012, 0.05); break; }
      }
    }
    // the slide's water running out onto the round pool
    const end = P.SLIDE[P.SLIDE.length - 1];
    foam.add(end[0] - 0.04, end[2] + (R() - 0.5) * 0.06, 0.35, 0.04);
    if (R() < 0.3) bubbles.emit(end[0] - 0.05 - R() * 0.08, P.LL - 0.03 - R() * 0.08, end[2] + (R() - 0.5) * 0.08, 0.003 + 0.006 * R());
    bubbles.step(dt, W.time);
    foam.step(dt);
    if (events.length > 300) events.splice(0, events.length - 300);
    W.time += dt;
  }
  W.reset = (resetOpts = {}) => {
    water.flat(); block.reset(); foam.clear(); bubbles.reset();
    for (const b of [...floaters.bodies]) floaters.remove(b);
    summoned.length = 0;
    W.race={running:false,ids:[],t:0,results:[]}; pending=new Set();
    const collected = [...(opts.collected ?? []), ...(collectibles?.api.list.filter(item=>item.state==='collected').map(item=>item.id) ?? [])];
    collectibles=createCollectibles(resetOpts.visit ?? opts.visit ?? opts.seed ?? 14, () => W.time, collected, opts.occluders, offer); W.collectibles=collectibles.api;
    rescue=createRescue(W,dropIn,collectibles,bring); brought=null; W.boat=rescue.boat;
    const kept = W.house?.saved() ?? opts.house;   // the bottles on its shelf outlast the visit
    W.house = createHouse(W, { rand: R, fly: toss, grab: (d) => { outOfRace(d); floaters.grab(d.body); d.body.ghost = true; d.body.pickable = false; d.lapStart = null; },
      arrive: (colour, spread) => { const d = makeDuck(P.DROP.slice(), colour, 0); if (d) { dropIn(d, spread); events.push({ type: 'arrive', x: d.body.p[0], z: d.body.p[2], colour: d.colour, id: d.id }); } return d; },
      waits: () => W.collectibles.full });
    W.house.restore(kept);
    W.ducks = []; W.selected = null; W.slides = 0; W.returns = 0; W.made = 0; W.escaped = 0; queue = 0; W.leaving = false;   // leaving: the player has said Go home, and what the boat lands now is kept for the next visit (rescue.js)
    W.glass = { s: 0.35, turn: 0, wait: 0, turns: 0 }; W.radio = false; W.station = 0; W.day = { hour: 15, run: true }; W.coolers.reset();
    W.toys = TOYS.map((t) => { const b = floaters.add({ spheres: t.spheres, rho: t.rho, p: t.at.slice(), mu: 0.3, e: 0.5 }); b.toy = t.kind; b.reach = Math.max(...t.spheres.map(([x, , z, r]) => Math.hypot(x, z) + r)); return b; });
    const S = P.SWAN, yaw = Math.atan2(-(S.into[1] - S.at[1]), S.into[0] - S.at[0]);   // facing the pool
    W.swan = floaters.add({ spheres: ring16(S.R, S.r), rho: 0.1, p: [S.at[0], P.TER + S.r + 0.004, S.at[1]], q: [0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)], mu: 0.6, e: 0.2 });
    if (opts.swanAfloat) W.swan.p = [2.12, P.LU + 0.02, 0.12];   // the page's, already in the water, by the slide's end of the pool
    W.swan.toy = 'swan'; W.swanT = SWAN_WAIT * 0.5; W.swanAway = 9; W.swanLast = null;
    W.inflatables = [...W.toys.filter((b) => b.toy !== 'ball'), W.swan];
    for (const b of W.inflatables) b.deflate = 0;   // 0 full of air, 1 flat
    // the ducks already in the water: one (ducks.js FIRST), in the open water before the floats, where a visit's first look
    // falls; or as many as asked for, most in the big pool, every fourth in the round one;
    // the first ten each an everyday design of its own; then more come in their own time (arrivals), some unexpected
    const designs = COMMON.slice();
    for (let i = designs.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [designs[i], designs[j]] = [designs[j], designs[i]]; }
    const lone = opts.ducks === undefined;
    for (let i = 0; i < (opts.ducks ?? 1); i++) {
      const a = R() * TAU, colour = lone ? FIRST : i < designs.length ? designs[i] : pickDesign(R), hat = i < 6 ? 0 : wearable(colour, Math.floor(R() * PROPELLER));   // any hat but the propeller (that is a flyer's)
      if (i % 4 === 3) makeDuck([P.ROUND[0] + Math.cos(a) * P.ROUND[2] * 0.6, P.LL + 0.04, P.ROUND[1] + Math.sin(a) * P.ROUND[2] * 0.6], colour, hat);
      else { const p = P.loop.at((lone ? 0.64 : (i * 0.618) % 1) * P.loop.len); makeDuck([p[0] + (R() - 0.5) * 0.15, P.LU + 0.04, p[1] + (R() - 0.5) * 0.15], colour, hat); }
    }
    W.arrivals = opts.arrivals !== false; W.arriveT = ARRIVE[0] + (ARRIVE[1] - ARRIVE[0]) * R();
    events.length = 0;
  };
  W.advance = (dt) => {
    acc += Math.min(dt, 0.1);
    let n = 0;
    while (acc >= 1 / 120 && n < 6) { stepTick(); acc -= 1 / 120; n++; }
    if (n === 6) acc %= 1 / 120;   // behind: drop the whole ticks it could not run, keep the part of one it owes
  };
  W.step = (n = 1) => { for (let i = 0; i < n; i++) stepTick(); };
  // a floating thing or a prop to use (the hourglass, the radio, a cooler, a seat), whichever is nearer, else the open water;
  // the ground is not picked (a drag there looks round), nor is anything behind a prop that is only scenery (a parasol's
  // canopy, a post). The seat sat in is not: the seated eye looks out past it
  /** A hand put in the water at (x, z): a little splash, its rings, and what floats near is pushed off. */
  W.dabble = (x, z) => {
    if (!water.isWet(x, z)) return;
    water.addVolume(x, z, -0.0022, 0.11); foam.add(x, z, 0.5, 0.07);
    events.push({ type: 'splash', x, z, speed: 0.9 });
    for (const b of [...W.ducks.filter((d) => d.state === 'float').map((d) => d.body), ...W.toys]) {
      const dx = b.p[0] - x, dz = b.p[2] - z, far = Math.hypot(dx, dz); if (b.state === 'held' || far > 1 || far < 1e-4 || Math.abs(b.p[1] - water.surface(x, z)) > 0.3) continue;
      const push = 0.45 * (1 - far) ** 2; b.v[0] += dx / far * push; b.v[2] += dz / far * push;
    }
  };
  const GIFT_REACH = .3;   // how near its middle a press on one counts, by the largest of them and a fingertip
  /** The gift adrift that the ray from o along d meets. */
  const pickGift = (o, d) => W.collectibles.adrift.filter((item) => giftOf(item.id)).map(({ id, at }) => {
    const c = [at[0] - o[0], P.SEA + .15 - o[1], at[1] - o[2]], l2 = d[0] ** 2 + d[1] ** 2 + d[2] ** 2, t = (c[0] * d[0] + c[1] * d[1] + c[2] * d[2]) / l2;
    return { kind: 'gift', id, t, off: Math.hypot(...c.map((v, k) => v - d[k] * t)) };
  }).filter((g) => g.t > 0 && g.off < GIFT_REACH).sort((a, b) => a.off - b.off)[0];
  W.pick = (o, d, seated = null) => {
    const raw = floaters.pick(o, d), hit = raw && !W.summons.leaving(raw.body.summonId) ? raw : null;
    solids.pose();
    const prop = solids.ray(o, d, (use) => use.kind === 'seat' && use.seat === seated);
    const gift = pickGift(o, d);
    if (gift && !(prop?.t < gift.t) && !(hit?.t < gift.t)) return gift;
    if (prop && (!hit || prop.t < hit.t)) return prop.use ? { ...prop.use, t: prop.t } : null;
    if (hit) return hit;
    const g = pickBlock(o, d, { half: P.HALF, top: P.PORCH + 0.1, terrainH: P.terrainH, water });
    return g && g.kind === 'water' ? g : null;
  };
  W.tally = () => ({ ducks: W.ducks.length, slides: W.slides, returns: W.returns, escaped: W.escaped });
  W.reset();
  return W;
}
