// The things for people and the island's dressing, drawn from the models made in Blender (tools/resort/:
// public/props/resort.bin, its table in resort-shapes.js): where each stands, the one mesh the props layer draws (each
// vertex knowing its placement), and each placement's transform and tint written into inst every frame. The floats,
// the swan, the radio and the boat by the jetty follow the world; the rest stand where they are put: by hand round the
// pools (clear of the ducks' circuit and the swan's way), scattered over the island beyond (rocks along the rocky
// shores, shrubs on the turf, dune grass on the beach), so that the same few models make a varied place.
import { unpack } from './weave.js';
import { hatMesh } from './hats.js';
import { MeshoptSimplifier } from 'three/addons/libs/meshopt_simplifier.module.js';
import { A } from '@lid/diorama/parts.js';
import { srgbToLinear } from '@lid/diorama/math.js';
import { RESORT_SHAPES } from './resort-shapes.js';
import { COOLER_SITES, LID_OPEN } from './cooler-sites.js';
import { LID_MODELS, lidModels, lidPose } from './lid.js';
import { COLOUR, HOUSE_PARTS, MODEL_OF, housePose } from './house.js';
import { HOUSE } from './house-plan.js';
import { COLONNADE } from './scenery.js';
import { STATIONS } from './radio.js';
import { P } from './layout.js';
import { isleH, isleSd, isleCover, shoreCalm, JETTY } from './island.js';
import { oceanAt } from './ocean.js';
import { SIGN, written } from './title.js';
import { HATS } from './ducks.js';
import { COLLECTIBLES, GIFTS } from './collectibles.js';

export const PROP_FLOATS = 16;   // four vec4 a placement: its 3x4 transform as rows, then its tint
const k = (v) => v * P.K;
export const SHAPES = RESORT_SHAPES.models;
const CLEAT = [JETTY.x1 - 0.42, JETTY.y + 0.045, JETTY.z + 0.37];   // where the boat's line is made fast (tools/resort/buildings.py pier)
const PLANTS = new Set(['palm', 'palm2', 'palm3', 'urnflower', 'shrub', 'shrub2', 'flowerbush', 'oleander', 'fern', 'agave', 'tuft', 'potpalm', 'potflower', 'potshrub']);
/** The lowest ground under a plant's roots (a ring round its foot), where it is seated so that no root shows on a slope. */
const soil = (model, x, z, scale) => { const r = (model.startsWith('palm') ? 0.12 : 0.16) * scale; return Math.min(isleH(x, z), ...Array.from({ length: 8 }, (_, i) => isleH(x + r * Math.cos(i * Math.PI / 4), z + r * Math.sin(i * Math.PI / 4)))); };
/** Where a placement stands: turned by its yaw, then leaning with the ground if it lies on a slope (lean: how much the ground rises a unit of x and of z). */
export const poseOf = ({ at, yaw, scale, lean: [gx, gz] = [0, 0] }) => A.mul(A.t(...at), A.rz(Math.atan(gx)), A.rx(-Math.atan(gz)), A.ry(yaw), A.s(scale));
/** The placement of a long thing standing on the ground on four feet, l by w apart: on the plane that fits the ground under them, a little sunk. */
const laid = (model, x, z, yaw, tint, l, w) => {
  const at = []; for (const i of [-0.5, 0.5]) for (const j of [-0.5, 0.5]) { const a = i * l, b = j * w, X = a * Math.cos(yaw) + b * Math.sin(yaw), Z = b * Math.cos(yaw) - a * Math.sin(yaw); at.push([X, Z, isleH(x + X, z + Z)]); }
  const sum = (f) => at.reduce((s, p) => s + f(p), 0), xx = sum((p) => p[0] ** 2), zz = sum((p) => p[1] ** 2), xz = sum((p) => p[0] * p[1]), xy = sum((p) => p[0] * p[2]), zy = sum((p) => p[1] * p[2]), d = xx * zz - xz * xz;
  const lean = [(xy * zz - zy * xz) / d, (zy * xx - xy * xz) / d];
  return { model, at: [x, Math.max(...at.map(([X, Z, h]) => h - lean[0] * X - lean[1] * Z)) - 0.01, z], yaw, scale: 1, tint, lean };
};
const TEAL = '#36a9a4', MAGENTA = '#dc2f86', CORAL = '#ef5148', PINK = '#ff8fa8', MILK = '#fff4dc';   // the resort's cloth and its blooms
const STEEP = 0.12;   // the most a plant may be seated below the ground at its centre: past that it stands on a drop, its foot in the air

/** What a gift adrift (GIFTS) is made of, its front along x and its waterline at y 0: the pool house's bottle, its glass dyed,
 * with the thing standing in it, big enough to be told from the sea chair; or a hat on a lifebuoy. fit: where the part sits. */
const BOTTLE = { scale: 4.6, draft: .075, thing: { shell: .78, star: .52, gem: 2.35, fruit: 1.55 } }, BUOY_DRAFT = .005, HAT_ACROSS = .36;   // (the party hat from its brim up: its elastic hangs through the ring)
export const BOTTLE_LINE = BOTTLE.draft / BOTTLE.scale;   // where the sea stands on that bottle (its own lengths)
function giftParts({ kind, of }) {
  if (kind === 'reply') {
    const [thing] = MODEL_OF[of], fit = A.mul(A.t(0, -BOTTLE.draft, 0), A.s(BOTTLE.scale)), [lo, hi] = SHAPES[thing].bounds;
    return [{ model: 'hs_bottle', fit, dye: COLOUR[of] }, { model: thing, fit: A.mul(fit, A.t(0, .044, 0), A.rz(-Math.PI / 2), A.s(BOTTLE.thing[of]), A.t(...lo.map((v, i) => -(v + hi[i]) / 2))) }];
  }
  const model = `hat_${HATS[of].id}`, [at, hi] = SHAPES[model].bounds, lo = [at[0], model === 'hat_party' ? .04 : at[1], at[2]], size = HAT_ACROSS / Math.max(...hi.map((v, i) => v - lo[i]));
  return [{ model: 'lifebuoy', fit: A.t(0, -BUOY_DRAFT, 0) }, { model, fit: A.mul(A.t(0, .04 - BUOY_DRAFT, 0), A.s(size), A.t(-(lo[0] + hi[0]) / 2, -lo[1], -(lo[2] + hi[2]) / 2)) }];
}

/** Every placement: { model, tint?, follow? ('toy0' 'toy1' 'toy2' 'swan' 'radio': posed each frame) or at, yaw, scale }; an
 * inflatable's ring [R, r, side] (its tube's radius and thickness, the side its neck or palm stands on) lets the props
 * layer let the air out of it (the world's deflate, in place of a tint). */
export const PLACEMENTS = (() => {
  const R = P.rng(11), list = [{ model: 'flamingo', follow: 'toy0', ring: [0.3, 0.103, 1] }, { model: 'palmring', follow: 'toy1', ring: [0.28, 0.11, -1] }, { model: 'ball', follow: 'toy2' },
    { model: 'swan', follow: 'swan', ring: [P.SWAN.R, P.SWAN.r, 1] }, { model: 'radio', follow: 'radio' }];
  // Each collectible is its own model (tools/resort/finds.py): adrift or aboard, and in the pool once summoned.
  for (const {id} of COLLECTIBLES) list.push({ model: `collectible-${id}`, follow: 'collectible', collectibleId: id });
  for (const g of GIFTS) for (const part of giftParts(g)) list.push({ ...part, follow: 'collectible', collectibleId: g.id });
  for (const {id} of COLLECTIBLES) list.push({ model: `collectible-${id}`, follow: 'summon', summonId: id });
  const put = (model, x, z, y, yaw = 0, scale = 1, tint) => list.push({ model, at: [x, y ?? P.terrainH(x, z), z], yaw, scale, tint });
  for (const [s, tint] of [[P.SEATS[0], TEAL], [P.SEATS[1], TEAL]]) put('chair', s.at[0], s.at[1], s.y, s.yaw, 1, tint);   // the seats (P.SEATS)
  COOLER_SITES.forEach((s, coolerIndex) => {
    list.push({ model: 'cooler', ...s, coolerIndex });
    list.push({ model: 'cooler_lid', ...s, coolerIndex });
  });
  put('chair', 2.35, 2.75, P.LAWN, 1.9, 1, TEAL);
  put('parasol', -3.2, 1.15, P.LAWN, 0.3, 1, TEAL);   // behind the sea chair's shoulder: out of its view and of the look down at the cooler
  for (const [x, z, yaw, tint] of P.TOWELS) put('towel', x, z, isleH(x, z), yaw, 1, tint);   // (draped over the ground when the mesh is made: loadProps)
  // in the planters: the left one's against the mural wall, far enough off it that neither trunk nor frond goes into it
  for (const [m, x, z, yaw, s] of [['palm', -4.15, -2.6, 0.1, 1.12], ['palm3', -4.15, -1.8, 0.6, 1.0], ['palm3', 4.6, -2.5, 2.6, 1.05], ['palm2', 4.55, -1.1, 0.4, 1.0]]) put(m, x, z, P.TER + 0.08, yaw, s);
  put('palm', 3.05, 3.2, P.LAWN, 2.4, 0.98);   // at the lawn's corner
  for (const x of COLONNADE.xs) put('uplight', x, P.PORCH_Z + 0.07, undefined);   // a lamp at each column's foot, lighting it up by night
  list.push({ model: 'architecture', at: [0, 0, 0], yaw: 0, scale: 1 });   // the walls and the colonnade, in the block's own coordinates
  for (const model of LID_MODELS) list.push({ model, follow: 'lid' });   // the things on the cooler's lid (lid.js)
  for (const part of HOUSE_PARTS) list.push({ ...part, follow: 'house' });   // the pool house's front and all that is inside (house.js)
  dress(list);
  // Seat the root geometry, including models whose lowest leaf starts above their origin, into the soil.
  for (const p of list) if (p.at && PLANTS.has(p.model)) p.at[1] = soil(p.model, p.at[0], p.at[2], p.scale) - SHAPES[p.model].bounds[0][1] * p.scale - 0.025;
  return list;
})();

/** Where a lamp's light comes from in its model (x, y, z) and how strong it is. */
const LIGHT = { lantern: [[0, 0.56, 0], 1.0], hanglamp: [[0, -0.27, 0], 0.8], sconce: [[0.11, 0.05, 0], 0.8], torch: [[0, 0.98, 0], 1.0], uplight: [[0, 0.32, 0], 0.7] };

/** The island's dressing (appended to list): the colonnade's lounge, pots and lamps round the pools, the pool house and
 * the jetty on the headland, the beach's things, then rocks and plants scattered where they belong. */
function dress(list) {
  const Q = P.rng(12), TAU = Math.PI * 2, H = P.HALF;
  const taken = [];   // [x, z, r]: kept clear (what stands there, and the ways through)
  const built = [];   // [x, z, r]: the pool house, the jetty's deck, the beach's belongings; a scattered thing keeps its whole footprint off them, not just its spacing
  const reach = (m) => { const [lo, hi] = SHAPES[m].bounds; return Math.hypot(Math.max(-lo[0], hi[0]), Math.max(-lo[2], hi[2])); };
  const walls = [[-H - 0.04, -H - 0.04, P.WALL_L + 0.04, P.FRONT], [-H - 0.04, -H - 0.04, H, P.WALL_B + 0.04]];   // [x0, z0, x1, z1]: the left and back walls with their coping; kept clear like built
  const free = (x, z, r, R = r) => taken.every(([a, b, q]) => Math.hypot(x - a, z - b) > r + q) && built.every(([a, b, q]) => Math.hypot(x - a, z - b) > R + q)
    && walls.every(([x0, z0, x1, z1]) => Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(z0 - z, 0, z - z1)) > R);
  const put = (model, x, z, y, yaw = 0, scale = 1, tint, keep = 0) => { const p = { model, at: [x, y ?? isleH(x, z), z], yaw, scale, tint }; list.push(p); if (keep) taken.push([x, z, keep]); return p; };
  // where a stone lies: on a slope it has settled in, most of the way down to the lowest ground under it
  const bed = (m, x, z, s) => { const r = 0.62 * reach(m) * s, h = isleH(x, z); return h + 0.7 * (Math.max(P.SEA - 0.12, Math.min(h, ...Array.from({ length: 8 }, (_, i) => isleH(x + r * Math.cos(i * Math.PI / 4), z + r * Math.sin(i * Math.PI / 4))))) - h); };
  const own = (p) => built.push([p.at[0], p.at[2], reach(p.model) * p.scale]);   // nothing scattered under it
  const out = (x, z, m = 0.05) => Math.abs(x) > H + m || Math.abs(z) > H + m;   // beyond the courtyard
  const bays = COLONNADE.xs.slice(1).map((x, i) => (x + COLONNADE.xs[i]) / 2), wallZ = P.WALL_B + 0.27;
  bays.forEach((x, i) => {
    if (i % 2) put('daybed', x, wallZ, P.PORCH, 0, 1, TEAL);
    else put(['potpalm', 'potflower', 'potshrub', 'potpalm'][(i >> 1) % 4], x, wallZ + 0.06, P.PORCH, Q() * TAU, 1.0, [MILK, MAGENTA, CORAL, MILK][(i >> 1) % 4]);
    put('hanglamp', x, COLONNADE.z, COLONNADE.lintel - 0.06);
  });
  // over the parapet either side of the gable, as the finished picture has it, and along the left wall's coping
  const roof = COLONNADE.lintel + 0.40, face = COLONNADE.z + 0.19;
  for (const [x, dy, s] of [[-3.65, 0, 1.15], [-2.95, 0.03, 1.25], [-2.3, -0.02, 1.05], [2.35, -0.02, 1.05], [3.0, 0.03, 1.25], [3.7, 0, 1.15]]) put('bougain', x, face, roof + dy, -Math.PI / 2, s, MAGENTA);
  for (const x of [-4.67, 4.67]) put('urnflower', x, COLONNADE.z + 0.36, P.TER, x, 1, MAGENTA);
  const wallTop = P.TER + 1.66, wallIn = P.WALL_L + 0.03;
  for (const [z, s] of [[3.34, 0.95], [2.98, 0.7]]) put('bougain', wallIn, z, wallTop, 0, s, MAGENTA);   // only at its end: the rest is the duck mural's sky
  put('mural', P.WALL_L + 0.002, -0.3, P.TER + 0.18);
  // The authored backing extends behind its origin; bring its back face just inside the wall.
  // These fitted models carry block-local coordinates, compiled from this same layout.
  for (const model of ['pool_structure','whirlpool_bowl','return_glass','return_fittings','slide_flume','flume_water','architecture_lights','pool_ladder','planters','crag']) put(model,0,0,0);
  for (const model of ['glass_frame', 'glass_bulbs']) list.push({ model, follow: 'glass', at: [P.HOURGLASS[0], P.TER, P.HOURGLASS[1]], yaw: 0, scale: P.SIZE.glass });
  put('lifebuoy', 2.98, 0.3, P.TER + .005);
  put('sconce', P.WALL_L, -4.55, 2.3);
  for (const z of [2.15, 0.45, -1.2, -3.35]) put('uplight', P.WALL_L + 0.19, z, undefined);   // the mural is lit from its foot
  // and over the walls' outer faces, seen from the sea (between the round windows and the palms behind)
  for (const [x, c] of [[-4.3, MAGENTA], [-1.6, MAGENTA], [2.2, MAGENTA], [4.7, MAGENTA]]) put('bougain', x, -H - 0.04, wallTop, Math.PI / 2, 1.1, c);
  for (const [z, c] of [[-4.45, MAGENTA], [1.35, MAGENTA]]) put('bougain', -H - 0.04, z, wallTop, Math.PI, 1, c);
  // ----- round the pools: pots on the stone and lanterns at the lawn's corners, clear of the swan's way and the toys -----
  put('potflower', 3.05, -3.35, P.TER, 0.4, 1.1, MILK);
  put('potflower', 4.55, -0.22, P.TER, 1.3, 1.0, CORAL);
  put('potpalm', 4.86, 1.66, P.TER, 2.0, 1.15);
  put('potshrub', 3.86, 1.52, P.TER, 0.7, 1.0);
  for (const [x, z] of [[-4.72, 3.36], [3.22, 3.4], [4.96, 3.36]]) own(put('lantern', x, z));   // the outer two by the edge: no planting over its foot
  // Pool gear on the stone: noodles by the back corner, folded towels beside the pool chair.
  put('noodles', 3.4, -3.0, P.terrainH(3.4, -3.0));
  const tw = [P.SEATS[0].at[0] + 0.5, P.SEATS[0].at[1] + 0];   // beside the pool chair, wherever it stands
  put('towels', tw[0], tw[1], P.terrainH(tw[0], tw[1]), 27 * Math.PI / 16);
  // ----- the headland: a gate in the planting, a stepping-stone path to the pool house and the jetty -----
  for (const z of [-0.15, 1.75]) put('lantern', H + 0.22, z, undefined, 0, 1, undefined, 0.3);
  const house = [HOUSE.at[0], HOUSE.at[2]];
  put('poolhouse', house[0], house[1], HOUSE.at[1], 0, 1);
  for (const dx of [-0.6, 0, 0.6]) built.push([house[0] + dx, house[1] + 0.125, 1.0]);   // its plinth, 2.1 by 1.75: the corners too
  taken.push([house[0], -1.5, 0.45]);
  for (const s of [-1, 1]) for (const p of [put('sconce', house[0] + s * 0.40, house[1] + 0.672, P.TER + 0.66, -Math.PI / 2, 1.15), put('potflower', house[0] + s * 0.66, house[1] + 0.98, undefined, s, 1.1, s < 0 ? MILK : CORAL)]) p.front = true;   // gone with its front while one looks in
  const path = (pts, step, from = 0) => {   // from: stones to leave out at its start (a branch starts on a stone already laid)
    for (let i = 0; i + 1 < pts.length; i++) {
      const [a, b] = [pts[i], pts[i + 1]], n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / step));
      for (let j = i ? 0 : from; j < n; j++) {
        const t = j / n, x = a[0] + (b[0] - a[0]) * t + (Q() - 0.5) * 0.05, z = a[1] + (b[1] - a[1]) * t + (Q() - 0.5) * 0.05;
        put('stepstone', x, z, isleH(x, z) + 0.002, Math.atan2(b[1] - a[1], b[0] - a[0]) + (Q() - 0.5) * 0.5, 0.95 + 0.15 * Q(), ['#fff3e2', '#f1e4d2', '#fff9ee'][(i + j) % 3], 0.38);
      }
    }
  };
  path([[H + 0.3, 0.8], [6.1, 0.85], [6.8, 1.0], [JETTY.x0 - 0.15, JETTY.z]], 0.36);
  path([[6.1, 0.72], [6.45, 0.0], [6.55, -0.75], [house[0], -1.42]], 0.36, 1);
  const stones = list.filter((p) => p.model === 'stepstone');   // turf shows between any two: where they would touch both are smaller
  for (const a of stones) for (const b of stones) if (a !== b) { const k = Math.hypot(a.at[0] - b.at[0], a.at[2] - b.at[2]) / (0.15 * (a.scale + b.scale) + 0.025); if (k < 1) { a.scale *= k; b.scale *= k; } }
  // the jetty: steps down onto the deck, three bays, the end with its ladder; lanterns along it; a rowing boat tied up
  put('pier', 0, 0, 0);   // in the block's own coordinates
  for (const [x, s] of [[JETTY.x0 + 1.5, 1], [JETTY.x1 - 0.34, 1]]) put('lantern', x, JETTY.z - s * 0.36, JETTY.y);
  list.push({ model: 'boat', follow: 'boat', at: [JETTY.x1 - 0.55, P.SEA, JETTY.z + 0.84], yaw: 0.05, scale: 1 });
  for (const side of [-1, 1]) list.push({ model: 'boat_oar', follow: 'oar', side, scale: 1 });
  list.push({ model: 'mooring', follow: 'mooring', at: [CLEAT[0], CLEAT[1], CLEAT[2]], yaw: 0, scale: 1 });   // its line
  for (let x = JETTY.x0 + 0.3; x < JETTY.x1 + 0.2; x += 0.35) built.push([x, JETTY.z, 0.5]);   // the deck, steps to end: no rock through its planks
  taken.push([JETTY.x0-.2,JETTY.z,.85]);   // the steps and their landing stay clear of coastal shrubs and rocks
  // ----- the beach, after the site plan: the cabana in the middle facing the sea, a parasol and its loungers on either side -----
  const sand = (m, x, z, yaw, tint, keep, dy = 0) => put(m, x, z, isleH(x, z) + dy, yaw, 1, tint, keep);
  // (up on its flat top: from z 5.6 the sand falls away to the water)
  sand('cabana', 0.35, 5.1, 0.06, TEAL, 0.95, -0.045); put('hanglamp', 0.35, 5.1, isleH(0.35, 5.1) + 0.99, 0.06, 0.62);   // a small lamp under its roof
  sand('parasol', -2.35, 4.65, 0.4, TEAL, 0.3); sand('parasol', 2.75, 4.6, 1.4, TEAL, 0.3);
  for (const [x, z, yaw] of [[-2.95, 4.9, Math.PI / 2 - 0.32], [...P.SEATS[2].at, P.SEATS[2].yaw], [3.25, 5.35, Math.PI / 2 - 0.55]]) { list.push(laid('lounger', x, z, yaw, TEAL, 0.86, 0.34)); taken.push([x, z, 0.55]); }   // the one by the cooler is a seat
  sand('table', -2.35, 5.08, 0.2, undefined, 0.2);
  sand('lantern', -0.62, 6.08, 0, undefined, 0.2, -0.01); sand('lantern', 1.38, 6.0, 0, undefined, 0.2, -0.01);   // (at three its head's shadow falls clear of the cooler)
  for (const [x, z] of [[-3.55, 6.2], [4.6, 6.3]]) sand('torch', x, z, 0, undefined, 0.2);   // clear of the palms' leaves
  own(sand('signpost', ...SIGN.at, 0, undefined, 0.3, -0.01));
  // a log lies along the slope it is on (the yaw that does, nearest the one asked), not across it: on the spit's ridge it
  // was buried at one end and in the air at the other
  const along = (x, z, yaw) => { const e = 0.05, a = Math.atan2(isleH(x - e, z) - isleH(x + e, z), isleH(x, z - e) - isleH(x, z + e)); return a + Math.PI * Math.round((yaw - a) / Math.PI); };
  put('driftwood', -6.2, 8.0, undefined, along(-6.2, 8.0, 0.5), 1.3, undefined, 0.5);
  put('driftwood', 3.7, 7.05, undefined, along(3.7, 7.05, 2.6), 1.0, undefined, 0.4);
  // the rock pools, where the lower beach is flattest: on the spit's ridge half their stones hung in the air
  own(put('rockpool', -4.3, 7.45, isleH(-4.3, 7.45) - 0.05, 0.9, 1.25, '#ffffff')); own(put('rockpool', 4.7, 7.2, isleH(4.7, 7.2) - 0.03, 2.2, 1.0, '#ffffff'));
  // A child's castle and bucket on the lower beach, inland of the foam; small enough to sit on its gentle contour.
  const toy = (p) => Object.assign(p, { toy: true });
  own(toy(put('sandcastle', -3.35, 7.45, isleH(-3.35, 7.45) - 0.0004, 7 * Math.PI / 8, 0.8)));
  own(toy(put('bucket', -3.1, 7.2, isleH(-3.1, 7.2) - 0.001, 7 * Math.PI / 8, 0.75)));   // the pail and its spade lie on the slope: a flatter spot, a pail's own size
  // Boards at the beach's right end face the sea; lift their authored tails to the sand's surface.
  own(put('surfboards', 4.7, 5.0, isleH(4.7, 5.0) - SHAPES.surfboards.bounds[0][1], 25 * Math.PI / 16));
  // ----- palms: tall ones behind the walls (their crowns over the colonnade and the window wall, leaning out; a short one's
  // would sit in the wall), some on the headland -----
  // (on the flat between a wall and the bank's drop: at the drop's lip they sank by its height, the foot hanging in the air;
  // smaller there, so that their tops stay where they were)
  for (const [x, z, yaw, s, m] of [[-2.15, -5.8, 1.9, 2.1, 'palm3'], [-0.75, -6.05, 1.2, 1.62, 'palm'], [1.0, -5.8, 1.9, 1.9, 'palm'], [2.2, -6.1, 1.5, 1.9, 'palm3'], [3.7, -5.85, 1.0, 2.2, 'palm3'], [4.7, -5.8, 2.0, 1.6, 'palm'], [5.98, -5.55, 1.2, 1.45, 'palm'], [7.4, -3.9, -0.5, 1.15, 'palm3'], [7.5, -0.75, 0.5, 1.05, 'palm3'],
    [-5.75, 0.4, 3.3, 1.2, 'palm3'], [-6.0, 3.2, 3.0, 1.1, 'palm2'], [-5.2, 4.7, 2.7, 0.92, 'palm3'], [-4.6, 4.3, 0.5, 1.25, 'palm2'], [5.35, 4.6, -0.5, 1.0, 'palm3'], [7.2, 2.3, 0.2, 1.05, 'palm2']]) put(m, x, z, isleH(x, z) - 0.02, yaw, s, undefined, 0.35);
  for (const [x, z, r] of [[-6.4, -5.9, 1.1], [-6.7, -4.6, 1.0], [-5.1, -6.2, 0.9], [-3.8, -6.1, 0.7], [-6.3, -3.4, 0.8], [-6.1, -2.4, 0.6], [-6.5, -1.6, 0.5], [-2.9, -6.3, 0.5], [-6.8, -0.4, 0.8], [-7.0, 1.0, 0.75], [-6.65, 2.2, 0.7], [-6.9, 3.4, 0.7], [-6.2, 4.2, 0.5]]) taken.push([x, z, r]);   // under the rocky hill (tools/resort/coast.py)
  // ----- scattered: what grows and lies where -----
  // each scatter draws from its own stream, so a change to one no longer redraws the others; what it places still keeps
  // later ones off (taken), which ripples through their packing, mostly nearby (four hedge plants fewer: 9 of 361 move)
  for (const [x, z] of P.TOWELS) taken.push([x, z, 0.5]);
  let streams = 0;
  // nothing lies where the title is written (title.js)
  const scatter = (models, n, box, ok, { r = 0.25, scale = [0.8, 1.2], sink = 0, tints, steep = STEEP } = {}) => {
    const q = P.rng(1000 + streams++), one = (a) => a[Math.floor(q() * a.length)];
    for (let i = 0, t = 0; i < n && t < n * 200; t++) {
      const x = box[0] + q() * (box[2] - box[0]), z = box[1] + q() * (box[3] - box[1]), s = scale[0] + q() * (scale[1] - scale[0]), m = one(models);
      if (!ok(x, z) || written(x, z) || !free(x, z, r * s, Math.max(r, reach(m)) * s) || (PLANTS.has(m) && isleH(x, z) - soil(m, x, z, s) > steep)) continue;
      taken.push([x, z, r * s]);
      put(m, x, z, tints ? bed(m, x, z, s) - sink * s : isleH(x, z) - sink * s, q() * TAU, s, tints ? one(tints) : undefined);
      i++;
    }
  };
  const ISLE = [-9.4, -8.0, 9.4, 10.0], sd = isleSd, cover = isleCover;
  const sandy = (x, z) => z > 4.2 && x > -7.4 && x < 6.4;   // the beach and the spit (but its tip)
  const turf = (x, z) => out(x, z, 0.12) && cover(x, z)[1] > 0.8;
  const bank = (x, z) => turf(x, z) || (out(x, z) && cover(x, z)[2] > 0.5 && sd(x, z) < -0.25);
  const stone = ['#ffffff', '#e2dcdc', '#cfccd2', '#f4ebe2', '#c4c1c8', '#dad2ce'];   // warm beside grey, as the plan and the finished picture have them
  const ring = (lo, hi) => (x, z) => out(x, z, 0.1) && !sandy(x, z) && sd(x, z) > lo && sd(x, z) < hi;
  // the coast's boulders, the big ones first, then what lies between them and at their feet
  const banked = P.rng(77);   // the bank under the pool house, too close to it for the scatter: its boulders one by one along the shore
  for (let z = -3.75; z < -0.1; z += 0.34) {
    let x = 9; while (sd(x, z) > 0) x -= 0.02;
    const beside = Math.abs(z - house[1]) < 1.35, room = (x + 0.16 - house[0] - 1.13) / 0.42;   // clear of the house's plinth
    const s = Math.min(1.25 + 0.6 * banked(), beside ? room : 2), m = banked() < 0.5 ? 'ledge' : 'rock';
    const X = x + (beside ? 0.16 : -0.2 * banked());
    put(m, X, z, Math.max(bed(m, X, z, s), P.SEA - 0.1) - 0.02 * s, banked() * TAU, s, stone[Math.floor(banked() * stone.length)], 0.17 * s);
  }
  scatter(['ledge', 'rock', 'ledge', 'rock'], 40, ISLE, ring(-0.55, 0.05), { r: 0.17, scale: [1.4, 2.2], sink: 0.07, tints: stone });
  // the planting: flowers toward the paths, leaves behind them
  const flowers = (n, box, ok, o) => { scatter(['flowerbush'], n, box, ok, { ...o, tints: [CORAL, CORAL, MILK] }); scatter(['oleander'], n, box, ok, { ...o, tints: [PINK, MILK, PINK] }); };
  flowers(4, [H + 0.1, -4.6, H + 0.9, 3.6], (x, z) => turf(x, z) && (z < 0.05 || z > 2.0), { r: 0.22, scale: [0.9, 1.15] });
  flowers(4, [H, -5.0, 8.6, 5.4], turf, { r: 0.24, scale: [0.9, 1.2] });
  scatter(['shrub', 'fern', 'shrub2', 'fern', 'agave'], 40, [H, -5.0, 8.6, 5.4], turf, { r: 0.16, scale: [0.9, 1.6] });
  flowers(8, [-7.0, -7.4, 7.4, -5.2], bank, { r: 0.17, scale: [1.1, 1.8] });
  scatter(['shrub', 'fern', 'shrub2', 'fern', 'agave'], 60, [-7.0, -7.4, 7.4, -5.2], bank, { r: 0.15, scale: [1.0, 1.9] });
  flowers(6, [-7.4, -5.2, -5.2, 5.0], bank, { r: 0.17, scale: [1.1, 1.7] });
  scatter(['shrub', 'fern', 'shrub2', 'fern', 'agave'], 40, [-7.4, -5.2, -5.2, 5.0], bank, { r: 0.15, scale: [1.0, 1.8] });
  // the smaller stones, in what room is left
  scatter(['ledge', 'rock', 'rock2'], 60, ISLE, (x, z) => out(x, z, 0.1) && cover(x, z)[2] > 0.45 && sd(x, z) < -0.3 && sd(x, z) > -1.3, { r: 0.13, scale: [1.0, 1.8], sink: 0.06, tints: stone });   // up the banks, so they are stone on stone
  scatter(['rock', 'rock2', 'ledge', 'rock2'], 60, ISLE, ring(-0.75, 0.30), { r: 0.15, scale: [0.9, 1.7], sink: 0.05, tints: stone });
  scatter(['rock2', 'pebbles', 'rock'], 60, ISLE, ring(-0.8, 0.55), { r: 0.13, scale: [0.5, 1.1], sink: 0.03, tints: stone });
  scatter(['ledge', 'rock2', 'pebbles', 'rock'], 12, [-9.2, 6.2, -4.6, 9.8], (x, z) => sd(x, z) > -0.45 && sd(x, z) < 0.3, { r: 0.24, scale: [0.8, 1.7], sink: 0.05, tints: stone });
  scatter(['rock2', 'pebbles'], 8, [5.4, -4.5, 8.4, 4.0], (x, z) => out(x, z, 0.3) && cover(x, z)[1] > 0.9, { r: 0.4, scale: [0.8, 1.4], sink: 0.05, tints: stone });
  // the beach's grass in clumps, big in the middle and small about it, and the sand bare between them; the lawn's outliers keep to its edge
  for (const [x, z, n] of [[-5.45, 5.35, 6], [-3.35, 5.95, 4], [1.75, 6.05, 4], [4.75, 5.55, 6], [6.0, 6.0, 4], [-7.2, 8.2, 5], [-5.6, 8.0, 4]])
    for (const [k, R, size] of [[1, 0.1, [1.3, 1.6]], [n - 1, 0.34, [0.45, 1.0]]]) scatter(['tuft'], k, [x - R, z - R, x + R, z + R], (a, b) => out(a, b, 0.02) && sd(a, b) < -0.3, { r: 0.075, scale: size, steep: 0.06 });
  for (const [x, z] of [[-3.6, 3.75], [-2.2, 3.95], [-0.75, 3.8], [1.4, 3.85], [2.6, 3.75]]) scatter(['tuft'], 3, [x - 0.22, z - 0.12, x + 0.22, z + 0.2], () => true, { r: 0.07, scale: [0.3, 0.7] });
  scatter(['shell', 'shell', 'starfish', 'shell'], 34, [-8.0, 5.9, 6.0, 8.6], (x, z) => sandy(x, z) && sd(x, z) < -0.12 && sd(x, z) > -1.2, { r: 0.12, scale: [1.0, 1.8] });
  scatter(['pebbles'], 9, [-8.0, 5.6, 6.0, 8.6], (x, z) => sandy(x, z) && sd(x, z) < -0.15 && sd(x, z) > -1.6, { r: 0.16, scale: [0.35, 0.7], tints: stone });
}

const LIN = Array.from({ length: 256 }, (_, b) => { const c = b / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
/** A props file's bytes (an ArrayBuffer) against its shape table as V (ten floats a vertex: position, unit normal, linear
 * colour, kind), H (how closed in each vertex is, 0 to 255: where dirt gathers; on a leaf, which side vein it lies on, in
 * eighths: kit.py, vein) and I (each model's indices from its first
 * vertex): 20 bytes a vertex in it (position float32 x3, normal snorm8 x3, kind, colour as sRGB bytes x3, H: tools/resort/pack.py). */
export function decodeProps(bin, shapes, file = 'props') {
  const nv = shapes.vertices, ni = shapes.indices;
  if (bin.byteLength !== nv * 20 + ni * 4) throw new Error(`${file} does not match its shape table; rebuild assets (npm run assets:resort)`);
  const D = new DataView(bin), V = new Float32Array(nv * 10), H = new Uint8Array(nv);
  for (let q = 0; q < nv; q++) {
    const o = q * 20, w = q * 10, n = [0, 1, 2].map((k) => D.getInt8(o + 12 + k)), l = Math.hypot(...n) || 1;
    for (let k = 0; k < 3; k++) { V[w + k] = D.getFloat32(o + 4 * k, true); V[w + 3 + k] = n[k] / l; V[w + 6 + k] = LIN[D.getUint8(o + 16 + k)]; }
    V[w + 9] = D.getUint8(o + 15); H[q] = D.getUint8(o + 19);
  }
  return { V, H, I: new Uint32Array(bin, bin.byteLength - ni * 4, ni) };
}

/** A props file as fetched (an ArrayBuffer): a build sends it woven and gzipped (vite.config.js), the dev server as it is. */
export const unpackProps = (bin, { vertices, indices }) => unpack(bin, { vertices, stride: 20, indices });

const ERR = 0.003, SUB = 0.7;   // how far a lighter mesh may lie from its model (units: 6 mm), and how many pixels of the picture that may be
const clear = (k) => k >= 13 && k <= 14;   // acrylic: a layer of its own, with no shadow
/** A model's opaque triangles (from its first vertex) three ways: as built; far, with the flat and the finely round parts in
 * fewer triangles, their shade, colour and stuff kept (a stripe is told from the next by its stuff alone), for where the difference is under a pixel; and shade, only its shape, for
 * the sun's map. simplify: three's copy of meshoptimizer. */
export function lighten({ V, I, vertex, vertices, index, indices }, simplify) {
  const near = [], glass = [];
  for (let i = index; i < index + indices; i += 3) (clear(V[(vertex + I[i]) * 10 + 9]) ? glass : near).push(I[i], I[i + 1], I[i + 2]);
  const ix = new Uint32Array(near), at = new Float32Array(vertices * 3), look = new Float32Array(vertices * 7);
  for (let q = 0; q < vertices; q++) { const o = (vertex + q) * 10; at.set(V.subarray(o, o + 3), q * 3); look.set(V.subarray(o + 3, o + 10), q * 7); }
  if (!ix.length) return { near: ix, far: ix, shade: ix, glass };
  return { near: ix, glass, far: simplify.simplifyWithAttributes(ix, at, 3, look, 7, [0.1, 0.1, 0.1, 0.3, 0.3, 0.3, 1], null, 0, ERR, ['ErrorAbsolute'])[0], shade: simplify.simplify(ix, at, 3, 0, ERR, ['ErrorAbsolute'])[0] };
}

/** How loose a thing hangs at a place on its model (0: held fast, 1: free): the cabana's curtains, between the rail and the tie and
 * below it, and the edge of its roof; a parasol's hem and the pool house's awning's; the bougainvillea where it falls from the wall. The wind takes these (renderer.js vsProp). */
const HANGS = {
  cabana(x, y, z) {
    const a = Math.abs(x), b = Math.abs(z);
    if (y < 0.81 && ((a > 0.17 && Math.abs(b - 0.47) < 0.045) || (Math.abs(a - 0.53) < 0.030 && b > 0.17))) return y > 0.36 ? 0.45 * Math.sin(Math.PI * (y - 0.36) / 0.45) : (0.36 - y) / 0.31;
    return a > 0.61 || b > 0.55 ? 0.16 * Math.min(1, Math.max(0, (0.872 - y) / 0.06)) : 0;
  },
  parasol: (x, y, z) => (Math.hypot(x, z) > 0.44 ? 0.20 * Math.min(1, Math.max(0, (0.835 - y) / 0.05)) : 0),
  poolhouse_front: (x, y, z) => (z > 0.99 && Math.abs(x) < 0.5 ? 0.35 * Math.min(1, Math.max(0, (0.974 - y) / 0.075)) : 0),
  bougain: (x, y) => Math.min(1, Math.max(0, (-0.03 - y) / 0.34)),
};
/** The kinds with a shader each: one that does them all is slow at every one of them. */
export const OWN = [5, 8, 6];
/** The props' models (public/props, fetched next to the page) as the one mesh the layer draws: position, normal, colour,
 * kind and the placement's number (its fraction: how closed in it is there), 11 floats a vertex; its index holds every placement near, then every one far, then in
 * shade (lighten), and runs says where each lies in the three: [first, count] of each, the triangles of each of the OWN kinds
 * together and those of all the others last: cuts says where each of these ends. */
export async function loadProps() {
  const read = async (file, shapes) => {
    const r = await fetch(new URL(`props/${file}`, document.baseURI));
    if (!r.ok) throw new Error(`props/${file}: ${r.status}`);
    const D = decodeProps(await unpackProps(await r.arrayBuffer(), shapes), shapes, `props/${file}`);
    return Object.fromEntries(Object.entries(shapes.models).map(([k, m]) => [k, { ...m, ...D }]));
  };
  const [resort] = await Promise.all([read('resort.bin', RESORT_SHAPES), MeshoptSimplifier.ready]);
  const models = { ...resort, ...lidModels() };
  const ms = PLACEMENTS.map((p) => models[p.model]);
  const vert = new Float32Array(ms.reduce((n, m) => n + m.vertices, 0) * 11), light = new Map();
  for (const m of new Set(ms)) { light.set(m, lighten(m, MeshoptSimplifier)); if (light.size % 6 === 0) await new Promise((go) => setTimeout(go)); }   // 0.4 s of work: the loading picture draws on between
  const LODS = ['near', 'far', 'shade'], sizes = LODS.map((k) => ms.reduce((n, m) => n + light.get(m)[k].length, 0)), next = [0, sizes[0], sizes[0] + sizes[1]];
  const index = new Uint32Array(next[2] + sizes[2]), glass = [];
  let v = 0;
  const runs = [];   // each placement's own stretches of the index, and the ball its model fits in
  ms.forEach((m, pi) => {
    for (let q = 0; q < m.vertices; q++) { vert.set(m.V.subarray((m.vertex + q) * 10, (m.vertex + q + 1) * 10), (v + q) * 11); vert[(v + q) * 11 + 10] = pi + (m.H?.[m.vertex + q] ?? 0) / 256; }
    const hangs = HANGS[PLACEMENTS[pi].model];
    if (hangs) for (let q = v * 11; q < (v + m.vertices) * 11; q += 11) if ([3, 5, 7].includes(vert[q + 9])) vert[q + 9] += 0.4 * Math.min(1, Math.max(0, hangs(vert[q], vert[q + 1], vert[q + 2])));   // cloth, leaves and what is dyed: in the kind's fraction
    if (PLACEMENTS[pi].model === 'towel') {   // cloth lies as the ground does
      const p = PLACEMENTS[pi], M = poseOf(p);
      for (let q = v; q < v + m.vertices; q++) { const w = A.apply(M, [vert[q * 11], vert[q * 11 + 1], vert[q * 11 + 2]]); vert[q * 11 + 1] += isleH(w[0], w[2]) - p.at[1]; }
    }
    const l = light.get(m), cuts = [], lods = LODS.map((k, j) => {
      const first = next[j], tris = [...OWN, 0].map(() => []);
      for (let q = 0; q < l[k].length; q += 3) { const own = OWN.indexOf(Math.floor(vert[(l[k][q] + v) * 11 + 9])); tris[own < 0 ? OWN.length : own].push(q); }
      cuts[j] = tris.map((of) => { for (const q of of) for (let c = 0; c < 3; c++) index[next[j]++] = l[k][q + c] + v; return next[j] - first; });
      return [first, l[k].length];
    });
    for (const q of l.glass) glass.push(q + v);
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (let q = v; q < v + m.vertices; q++) for (let k = 0; k < 3; k++) { const u = vert[q * 11 + k]; if (u < lo[k]) lo[k] = u; if (u > hi[k]) hi[k] = u; }
    runs.push({ at: lo.map((u, k) => (u + hi[k]) / 2), r: Math.hypot(...lo.map((u, k) => hi[k] - u)) / 2, lods, cuts });
    v += m.vertices;
  });
  // Acrylic has its own compact non-shadow-casting mesh.
  const remap=new Map(), glassVert=[],glassIndex=glass.map(i=>{
    if(!remap.has(i)){remap.set(i,remap.size);glassVert.push(...vert.subarray(i*11,(i+1)*11));}
    return remap.get(i);
  });
  return { vert, index, runs, hats: hatMesh(models), glassVert:new Float32Array(glassVert), glassIndex:new Uint32Array(glassIndex) };
}
const SIDES = new Float32Array(20), SEEN = [];
/** The stretches [first, count, first, count, ...] of the props' index to draw: the placements poseProps wrote into inst from
 * base that are not hidden and whose ball reaches into the view. vp, m: the view's and the block's matrices (columns), each
 * from its offset. tall: the picture's height in pixels, by which one far enough for its lighter mesh to look the same is
 * drawn with that; 0 for the sun's map: the shapes only. own: of each only the triangles of that one of the OWN kinds
 * (OWN.length: of the others); without it all of them. The list is the same array every time. */
export function seenRuns(runs, inst, base, vp, vpAt, m, mAt, tall = 0, own = -1) {
  const row = (r, c) => { let s = 0; for (let k = 0; k < 4; k++) s += vp[vpAt + 4 * k + r] * m[mAt + 4 * c + k]; return s; };
  for (let c = 0; c < 4; c++) { const x = row(0, c), y = row(1, c), w = row(3, c); SIDES[c] = w + x; SIDES[4 + c] = w - x; SIDES[8 + c] = w + y; SIDES[12 + c] = w - y; SIDES[16 + c] = w; }
  const px = tall * Math.hypot(row(1, 0), row(1, 1), row(1, 2)) / (Math.hypot(row(3, 0), row(3, 1), row(3, 2)) || 1) / 2;   // a unit's height in the picture at a distance of 1
  for (let p = 0; p < 20; p += 4) { const l = Math.sqrt(SIDES[p] ** 2 + SIDES[p + 1] ** 2 + SIDES[p + 2] ** 2) || 1; for (let c = 0; c < 4; c++) SIDES[p + c] /= l; }
  SEEN.length = 0;
  for (let i = 0; i < runs.length; i++) {
    const b = runs[i], o = base + PROP_FLOATS * i, [x, y, z] = b.at;
    const size = Math.max(Math.sqrt(inst[o] ** 2 + inst[o + 4] ** 2 + inst[o + 8] ** 2), Math.sqrt(inst[o + 1] ** 2 + inst[o + 5] ** 2 + inst[o + 9] ** 2), Math.sqrt(inst[o + 2] ** 2 + inst[o + 6] ** 2 + inst[o + 10] ** 2));
    if (size < 1e-6) continue;
    const at = (r) => inst[o + r] * x + inst[o + r + 1] * y + inst[o + r + 2] * z + inst[o + r + 3], X = at(0), Y = at(4), Z = at(8), r = b.r * size + 0.05;   // and what bends in the shader
    let out = false;
    for (let p = 0; p < 20 && !out; p += 4) out = SIDES[p] * X + SIDES[p + 1] * Y + SIDES[p + 2] * Z + SIDES[p + 3] < -r;
    if (out) continue;
    const away = SIDES[16] * X + SIDES[17] * Y + SIDES[18] * Z + SIDES[19] - r, lod = !tall ? 2 : away * SUB > px * ERR * size ? 1 : 0;
    const from = own > 0 ? b.cuts[lod][own - 1] : 0, first = b.lods[lod][0] + from, count = (own < 0 ? b.lods[lod][1] : b.cuts[lod][own]) - from;
    if (!count) continue;
    if (SEEN.length && SEEN[SEEN.length - 2] + SEEN[SEEN.length - 1] === first) SEEN[SEEN.length - 1] += count; else SEEN.push(first, count);
  }
  return SEEN;
}
/** Where each lamp's light comes from (block-local x, y, z) and how strong it is: the renderer lights the ground, the grass
 * and the props round them by night. */
export const LAMPS = PLACEMENTS.filter((p) => LIGHT[p.model]).map((p) => [...A.apply(poseOf(p), LIGHT[p.model][0]), LIGHT[p.model][1] * (p.model === 'torch' ? -1 : 1)]);   // (below 0: a flame's, which wavers)
/** The torches' flames: [x, y, z, how tall], from the oil in the bowl up. */
export const FLAMES = PLACEMENTS.filter((p) => p.model === 'torch').map((p) => { const m = poseOf(p), at = A.apply(m, [0, 0.855, 0]); return [...at, 1.55 * (A.apply(m, [0, 0.98, 0])[1] - at[1])]; });

/** The palms' crowns, which the gulls fly over (block-local x, z, radius, top): each one's drawn footprint as a disc. */
const PALMS = PLACEMENTS.filter((p) => p.at && p.model.startsWith('palm') && PLANTS.has(p.model));
export const CROWNS = PALMS.map((p) => {
  const [lo, hi] = SHAPES[p.model].bounds, M = poseOf(p), a = A.apply(M, [lo[0], 0, lo[2]]), b = A.apply(M, [hi[0], 0, hi[2]]);
  return [(a[0] + b[0]) / 2, (a[2] + b[2]) / 2, Math.hypot(a[0] - b[0], a[2] - b[2]) / 2, p.at[1] + hi[1] * p.scale];
});

/** What hides the sea from the sea chair (block-local x, z, radius, and for a crown the height its fronds hang down to):
 * palm trunks, torch and lamp posts and parasol poles, the palms' crowns, and the loungers' backs ([x, z, radius, , the
 * height of their top]). The world keeps what a visit sets adrift out from behind them (world.js inSight). */
// ponytail: each post counts at its foot; a palm that leans far would need its trunk as a segment.
const POST = { palm: .1, palm2: .07, palm3: .08, torch: .04, lantern: .05, parasol: .03 };
// Each palm model's fronds (its leaves in resort.bin, model units; tests/props-place.test.mjs checks them against the file): the lowest tip's
// height, and the farthest tip from the centre of its footprint.
export const FRONDS = Object.fromEntries(['palm', 'palm2', 'palm3'].map((m) => [m, SHAPES[m].fronds]));
export const SEA_VIEW_OCCLUDERS = [...PLACEMENTS.filter((p) => p.at && POST[p.model]).map((p) => [p.at[0], p.at[2], POST[p.model] * p.scale]),
  ...PALMS.map((p, i) => [CROWNS[i][0], CROWNS[i][1], FRONDS[p.model].reach * p.scale, p.at[1] + FRONDS[p.model].low * p.scale]),
  ...PLACEMENTS.filter((p) => p.model === 'lounger').map((p) => { const M = poseOf(p), [x, , z] = A.apply(M, [0.35, 0, 0]); return [x, z, 0.16, undefined, A.apply(M, [0.45, SHAPES.lounger.bounds[1][1], 0])[1]]; })];

// What a camera must not fly through: the parasols' and the cabana's canopies, the palms' crowns and trunks, lamps and poles, the slide's tube: [x, z, radius, foot, top].
const CANOPIES = [...PLACEMENTS.filter((p) => p.at && /^(parasol|cabana)$/.test(p.model)).map((p) => { const [lo, hi] = SHAPES[p.model].bounds; return [p.at[0], p.at[2], hi[0] * p.scale, p.at[1] + 0.7 * hi[1] * p.scale, p.at[1] + hi[1] * p.scale]; }),
  ...PALMS.map((p, i) => [CROWNS[i][0], CROWNS[i][1], CROWNS[i][2], p.at[1] + FRONDS[p.model].low * p.scale, CROWNS[i][3]]),
  ...PLACEMENTS.filter((p) => p.at && POST[p.model]).map((p) => [p.at[0], p.at[2], POST[p.model] * p.scale, p.at[1], p.at[1] + 0.9 * SHAPES[p.model].bounds[1][1] * p.scale]), ...P.tube.pts.filter((_, i) => i % 6 === 0).map(([x, y, z]) => [x, z, P.TUBE_R, y - P.TUBE_R, y + P.TUBE_R])];
// the walls and the walk's roof, as boxes: [x0, x1, y0, y1, z0, z1]
const WALLS = [[-P.HALF, P.WALL_L, 0, P.TER + 1.66, -P.HALF, P.FRONT], [-P.HALF, P.HALF, 0, COLONNADE.lintel + 0.4, -P.HALF, P.WALL_B], [-P.HALF, P.HALF, COLONNADE.lintel, COLONNADE.lintel + 0.4, -P.HALF, COLONNADE.z + 0.19]];
/** How far a place ([x, y, z]) is from the nearest of them; 0 inside one. */
export const clearance = ([x, y, z]) => Math.min(...WALLS.map(([a, b, c, d, e, f]) => Math.hypot(Math.max(a - x, 0, x - b), Math.max(c - y, 0, y - d), Math.max(e - z, 0, z - f))),
  ...CANOPIES.map(([a, b, r, lo, hi]) => Math.hypot(Math.max(0, Math.hypot(x - a, z - b) - r), Math.max(0, lo - y, y - hi))));

const TINTS = PLACEMENTS.map((p) => p.dye ?? (p.tint ? srgbToLinear(p.tint) : [1, 1, 1]));
const FIXED = PLACEMENTS.map((p) => (p.at ? poseOf(p) : null));
// In the pool an item is a toy among the ducks; out at sea, ten units off, it is drawn larger so it can be seen from the sea
// chair, and floats with its lowest DRAFT (model units) under the surface: an island's rim, a bottle up to the sea inside it.
const COLLECTIBLE_SCALE = .8, COLLECTIBLE_SEA_SCALE = 1.3, COLLECTIBLE_DRAFT = { diorama: .024, bottle: .058 }, COLLECTIBLE_BOB = .004, COLLECTIBLE_BOB_RATE = 1.5, COLLECTIBLE_ABOARD_HEIGHT = .3, COLLECTIBLE_ABOARD_OFFSET = .5;
const BOTTLED = PLACEMENTS.map((p) => (/-bottle/.test(p.model) ? -1 : p.collectibleId?.startsWith('reply') ? -2 : p.collectibleId?.startsWith('hat') ? -3 : 0));   // what is in a bottle stays dry; -2: a gift's bottle, -3: a gift's hat, both of which keep their colour by night (renderer.js)
const LIFT = PLACEMENTS.map((p) => (p.follow === 'collectible' && !p.fit ? (-SHAPES[p.model].bounds[0][1] - COLLECTIBLE_DRAFT[p.model.split('-')[1]]) * COLLECTIBLE_SEA_SCALE : 0));
const SEA_FIT = PLACEMENTS.map((p) => (p.follow === 'collectible' ? p.fit ?? A.s(COLLECTIBLE_SEA_SCALE) : null)), EYE = P.SEATS[1].eye;
const BOAT_PLACEMENT = PLACEMENTS.find((p) => p.follow === 'boat');
const HIDDEN = A.s(0); // Degenerate geometry casts no shadow and covers no pixels.

/** The boat's line, from the jetty's cleat to where its stem is now. */
function lineTo(q) {
  const v = q.map((x, k) => x - CLEAT[k]), l = Math.hypot(v[0], v[2]) || 1;
  return [v[0], v[1], v[2], 0, 0, 1, 0, 0, -v[2] / l, 0, v[0] / l, 0, ...CLEAT, 1];
}
/** The sea as it is drawn at (x, z): oceanAt's height and slopes, calmed as the shallows calm them. */
function seaAt(x, z, t, size = 0.08) {
  if (last[0] === x && last[1] === z && last[2] === t) return last[3];   // the boat, its oars and its line ask one after another
  const calm = shoreCalm(x, z), q = oceanAt(x, z, t, size); for (let k = 0; k < 3; k++) q[k] *= calm; last = [x, z, t, q]; return q;
}
let last = [];
/** The boat by the jetty, riding the sea as it is drawn there (seaAt), sunk in it by its own weight. */
export const BOAT_DRAFT = 0.055, boatSway = (t) => 0.04 * Math.sin(t * 0.3);
function boatAt(p, t, boat) {
  const [x, , z] = boat && boat.state !== 'moored' ? boat.p : p.at, [h, gx, gz] = seaAt(x, z, t, 0.3);
  return A.mul(A.t(x, P.SEA + h - BOAT_DRAFT, z), A.ry((boat && boat.state !== 'moored' ? boat.yaw : p.yaw) + boatSway(t)), A.rz(Math.atan(gx)), A.rx(-Math.atan(gz)));
}

/** An oar in the boat: laid along the thwarts (row 0) or in its oarlock and rowing (row 1): its blade enters ahead, is drawn aft
 * through the water, turned flat it comes back over it. */
const mix = (a, b, t) => a + (b - a) * t;
export const OAR_RATE = 0.8;   // strokes a second
export function oarAt(side, row, t) {
  const w = t * 2 * Math.PI * OAR_RATE, s = row * row * (3 - 2 * row), deep = Math.sin(w), lift = Math.sin(Math.PI * s);
  const at = [mix(0.14, 0.13, s), mix(0.164, 0.233, s) + 0.05 * lift, side * mix(0.066, 0.236, s)];
  const swing = mix(-Math.PI / 2 + 0.05, 0.46 * Math.cos(w), s), down = mix(0.006, 0.44 + 0.15 * deep, s) - 0.30 * lift;   // ahead of the beam; the blade under its lock
  const edge = Math.PI / 2 * s * Math.min(1, Math.max(0, 0.5 + deep * 2.2));   // on edge while it pulls, flat in the air
  return A.mul(A.t(...at), A.ry(side > 0 ? swing : Math.PI - swing), A.rx(down), A.rz(edge));
}
/** The duck that keeps the boat, on its stern bench: it nods with the swell at its mooring and leans to its oars. */
export function skipperAt(W) {
  const row = W.boat.row, w = W.time * 2 * Math.PI * OAR_RATE, out = W.boat.state !== 'moored';
  return A.mul(boatAt(BOAT_PLACEMENT, W.time, W.boat), A.t(-0.27 + 0.012 * row * Math.cos(w), 0.19, 0), A.ry(out ? 0 : 0.35 * Math.sin(W.time * 0.23)), A.rz(row * 0.13 * Math.cos(w) - (1 - row) * 0.02 * Math.sin(W.time * 1.1)));
}
/** The hourglass: lifted a little and turned end over end about its middle (its sand is scene.js's). */
export function glassAt({ glass: { turn } }) {
  const G = P.SIZE.glass;
  return A.mul(A.t(P.HOURGLASS[0], P.TER + G * (0.25 + 0.06 * Math.sin(Math.PI * turn)), P.HOURGLASS[1]), A.s(G), A.rx(Math.PI * turn * turn * (3 - 2 * turn)), A.t(0, -0.25, 0));
}

/** The tops of the items adrift in the world W, where poseProps draws them now: [[x, y, z]] (for their glints, fx.js). */
export function adriftTops(W) {
  return (W.collectibles?.adrift ?? []).map(({ id, at: [x, z] }) => {
    const i = PLACEMENTS.findIndex(p => p.follow === 'collectible' && p.collectibleId === id), [h] = seaAt(x, z, W.time);
    const top = Math.max(...PLACEMENTS.flatMap((p, k) => (p.collectibleId === id && p.follow === 'collectible' ? [A.apply(SEA_FIT[k], [0, SHAPES[p.model].bounds[1][1], 0])[1]] : [])));
    return [x, P.SEA + h + LIFT[i] + COLLECTIBLE_BOB * Math.sin(W.time * COLLECTIBLE_BOB_RATE) + top, z];
  });
}

/** Write every placement's transform and tint into buf from base (floats), the moving ones from the world W. */
export function poseProps(buf, base, W) {
  const F = W.floaters, o = [0, 0, 0];
  const bpm = W.station ? STATIONS[W.station - 1].bpm : 0, bob = bpm ? Math.abs(Math.sin(W.time * Math.PI * (bpm / 60))) : 0;
  const collectibles = new Map(), summons = new Map();
  for (const c of W.collectibles?.list ?? []) if (!collectibles.has(c.id)) collectibles.set(c.id, c);
  for (const b of F.bodies) if (b.summonId) summons.set(b.summonId, b);
  PLACEMENTS.forEach((p, i) => {
    let m = FIXED[i], body = null;
    if (p.model === 'cooler_lid' && W.coolers?.isOpen(p.coolerIndex))
      m = A.mul(m, LID_OPEN);
    if (p.toy) m = A.mul(m, A.s(W.beachToys ?? 1));   // the child's castle: not there while the title's wave may come
    if (p.front && W.house?.inside) m = HIDDEN;
    if (p.follow === 'swan') { body = W.swan; m = A.q(W.swan.q, F.origin(W.swan, o), 1); }
    else if (p.follow === 'radio') m = A.mul(A.t(P.RADIO[0], P.TER + 0.012 * bob, P.RADIO[1]), A.ry(0.4 + 0.03 * Math.sin(W.time * Math.PI * (bpm / 120))), A.s(1, 1 + 0.03 * bob, 1));   // bobbing to its station's beat
    else if (p.follow === 'glass') m = glassAt(W);
    else if (p.follow === 'boat') m = boatAt(p, W.time, W.boat);
    else if (p.follow === 'oar') m = A.mul(boatAt(BOAT_PLACEMENT, W.time, W.boat), oarAt(p.side, W.boat?.row ?? 0, W.time));
    else if (p.follow === 'mooring') m = !W.boat || W.boat.state === 'moored' ? lineTo(A.apply(boatAt(BOAT_PLACEMENT, W.time, W.boat), [0.622, 0.300, 0])) : HIDDEN;
    else if (p.follow === 'lid') m = lidPose(p.model, W);
    else if (p.follow === 'house') m = housePose(p, W);
    else if (p.follow === 'collectible') {
      const item = collectibles.get(p.collectibleId);
      if (item?.state === 'adrift' || item?.state === 'drifting') {
        const [x,z] = item.at, [h, gx, gz] = seaAt(x,z,W.time);
        m = A.mul(A.t(x, P.SEA + h + LIFT[i] + COLLECTIBLE_BOB * Math.sin(W.time * COLLECTIBLE_BOB_RATE), z), A.rz(Math.atan(gx) * 0.9 + 0.03 * Math.sin(W.time * 1.1)), A.rx(-Math.atan(gz) * 0.9 + 0.05 * Math.sin(W.time * 0.8 + 1)),   // leaning with the wave under it
          p.fit ? A.ry(Math.atan2(z - EYE[2], EYE[0] - x) + 0.3 * Math.sin(W.time * 0.31)) : A.id(), A.s(item.size ?? 1), SEA_FIT[i]);   // a gift keeps its front to the sea chair
      } else if (item?.state === 'aboard') {
        m = A.mul(boatAt(BOAT_PLACEMENT, W.time, W.boat), A.t((W.boat.aboard.indexOf(item.id) - (W.boat.aboard.length - 1) / 2) * COLLECTIBLE_ABOARD_OFFSET, COLLECTIBLE_ABOARD_HEIGHT, 0), SEA_FIT[i]);
      } else m = HIDDEN;
    }
    else if (p.follow === 'summon') {
      body = summons.get(p.summonId);
      const carried = body ? null : W.summons?.carried(p.summonId);   // under the gull sent for it, fading with it
      m = body ? A.q(body.q, F.origin(body, o), COLLECTIBLE_SCALE) : carried ? A.q(carried.q, carried.p, COLLECTIBLE_SCALE * carried.alpha) : HIDDEN;
    }
    else if (p.follow) { body = W.toys[+p.follow.slice(3)]; m = A.q(body.q, F.origin(body, o), 1); }
    const out = base + PROP_FLOATS * i, c = p.ring || (p.model === 'hs_mix' && W.house ? W.house.blend.col : TINTS[i]);
    buf.set(m, out);
    buf[out + 12] = c[0]; buf[out + 13] = c[1]; buf[out + 14] = c[2]; buf[out + 15] = p.ring ? body.deflate : BOTTLED[i];
  });
}
